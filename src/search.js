import {validateConstruction,reusePhysicalValidation,physicalFingerprint} from './validation.js';
import {inventoryCheck as exactInventoryCheck,allocatePhysicalIds,effectiveCatalog} from './inventory.js';
import {normalizeColorConfig,analyzeColorFeasibility,assignColors} from './colors.js';
import {canonicalHash,constructionKey} from './uniqueness.js';
export {canonicalHash} from './uniqueness.js';

export const SEARCH_VERSION = '2.0.1';
const IDENTITY = {x:0,y:0,z:0,w:1};
const COLORS = ['red','yellow','green','blue'];
const clone = value => JSON.parse(JSON.stringify(value));
const pauseTick = () => new Promise(resolve => setTimeout(resolve,0));

/** Mulberry32 with explicit resumable state; deterministic across workers/Node. */
export function seededRandom(seed=42) {
  let state = typeof seed === 'number' ? seed >>> 0 : [...String(seed)].reduce((a,c)=>(Math.imul(a,31)+c.charCodeAt(0))>>>0,0);
  const random = () => { state=(state+0x6D2B79F5)>>>0; let t=state; t=Math.imul(t^(t>>>15),t|1); t^=t+Math.imul(t^(t>>>7),t|61); return ((t^(t>>>14))>>>0)/4294967296; };
  random.getState=()=>state;
  random.setState=value=>{state=value>>>0;};
  return random;
}
export const seededRng = seededRandom;
function shuffle(values,rng) { const a=[...values]; for(let i=a.length-1;i>0;i--){const j=Math.floor(rng()*(i+1));[a[i],a[j]]=[a[j],a[i]];} return a; }
const round = (v,precision=.1)=>Math.round(v/precision)*precision;
const yawQuaternion = degrees => ({x:0,y:Math.sin(degrees*Math.PI/360),z:0,w:Math.cos(degrees*Math.PI/360)});
function quaternionMultiply(a,b){return {x:a.w*b.x+a.x*b.w+a.y*b.z-a.z*b.y,y:a.w*b.y-a.x*b.z+a.y*b.w+a.z*b.x,z:a.w*b.z+a.x*b.y-a.y*b.x+a.z*b.w,w:a.w*b.w-a.x*b.x-a.y*b.y-a.z*b.z};}
function quaternionMatrix(q) {const{x,y,z,w}=q;return [1-2*(y*y+z*z),2*(x*y-z*w),2*(x*z+y*w),2*(x*y+z*w),1-2*(x*x+z*z),2*(y*z-x*w),2*(x*z-y*w),2*(y*z+x*w),1-2*(x*x+y*y)];}
function rotate(v,q){const m=quaternionMatrix(q);return{x:m[0]*v.x+m[1]*v.y+m[2]*v.z,y:m[3]*v.x+m[4]*v.y+m[5]*v.z,z:m[6]*v.x+m[7]*v.y+m[8]*v.z};}
function normalizedQuaternion(q) {let a=[q.x,q.y,q.z,q.w];if(a[3]<0 || (Math.abs(a[3])<1e-8 && a.find(v=>Math.abs(v)>1e-8)<0))a=a.map(v=>-v);return a.map(v=>round(v,.0001));}
function orientationKey(instance,type,globalQ){
  const q=quaternionMultiply(globalQ,instance.rotation??IDENTITY);
  const d=type?.dimensions;
  if(!d)return normalizedQuaternion(q).join(',');
  const kind=String(type.kind).toLowerCase();
  if(kind.includes('cylinder')) {const a=rotate({x:0,y:1,z:0},q);const sign=['x','y','z'].map(k=>a[k]).find(v=>Math.abs(v)>1e-8)<0?-1:1;return ['cyl',...['x','y','z'].map(k=>round(a[k]*sign,.0001))].join(',');}
  if(['box','cuboid','cube','rectangular','prism'].includes(kind) || type.id==='P01'||type.id==='P02'||type.id==='P03'||type.id==='P04') {
    const vertices=[];for(const x of [-d.x/2,d.x/2])for(const y of [-d.y/2,d.y/2])for(const z of [-d.z/2,d.z/2]){const p=rotate({x,y,z},q);vertices.push([round(p.x),round(p.y),round(p.z)].join(','));}return vertices.sort().join(';');
  }
  return normalizedQuaternion(q).join(',');
}
function catalogArray(catalog){return Array.isArray(catalog)?catalog:Object.values(catalog);}
function colorCapacity(type,colors){const permitted=colors.filter(c=>!Array.isArray(type.colors)||type.colors.includes(c));if(!permitted.length)return 0;if(!type.colorInventory||permitted.some(c=>type.colorInventory[c]==null))return Math.max(0,Math.floor(type.quantity));return Math.min(type.quantity,permitted.reduce((a,c)=>a+Math.max(0,Math.floor(type.colorInventory[c])),0));}
function cellLimits(type,config){let min=0,max=0;for(const color of config.allowedColors){const r=config.color?.cellRules?.[type.id]?.[color]??{},available=type.colorInventory?.[color]??(config.legacyUnknownColors?type.quantity:0);min+=Math.max(Number(r.min??0),r.mandatory?1:0,Number(r.exact??0));max+=Math.min(available,Number(r.max??Infinity),r.excluded?0:Infinity,Number(r.exact??Infinity));}return {min,max:Math.min(type.quantity,max)};}

export function normalizeSearchConfig(input,catalog) {
  input=Object.fromEntries(Object.entries(input).filter(([,value])=>value!==undefined));
  const all=catalogArray(catalog); const inputCount=input.count;
  const config={mode:'procedural',category:'explore',objective:'stability',targetResults:6,budget:40,seed:42,allowedTypes:all.map(t=>t.id),typeRules:{},allowedColors:COLORS,maxHeightMm:500,maxWidthMm:400,maxDepthMm:400,symmetry:false,gridMm:30,workspaceCells:2,allowedYaw:[0,90],...input};
  config.allowedTypes=[...new Set(config.allowedTypes??all.map(t=>t.id))];
  config.allowedColors=[...new Set(config.allowedColors??COLORS)].filter(c=>COLORS.includes(c));
  const colorInput={mode:'geometry',allowedColors:config.allowedColors,legacyUnknownColors:config.legacyUnknownColors===true,...input.color};
  colorInput.allowedColors=(colorInput.allowedColors??config.allowedColors).filter(c=>config.allowedColors.includes(c));
  colorInput.allowedTypes=config.allowedTypes;colorInput.typeRules=config.typeRules;
  config.color=normalizeColorConfig(colorInput,input.useAll?all.reduce((n,t)=>n+t.quantity,0):inputCount==null?undefined:Number(inputCount));
  config.allowedColors=config.color.allowedColors;
  if(!config.allowedColors.length)throw new Error('Select at least one permitted, available color.');
  const count=input.useAll?all.reduce((n,t)=>n+t.quantity,0):inputCount==null?null:Number(inputCount);
  config.count=count;config.minCount=count??Number(input.minCount??2);config.maxCount=count??Number(input.maxCount??config.minCount);
  if(!Number.isInteger(config.minCount)||!Number.isInteger(config.maxCount)||config.minCount<1||config.maxCount<config.minCount||config.maxCount>300)throw new Error('Piece count must be an integer from 1 to 300; minimum cannot exceed maximum.');
  for(const key of ['budget','targetResults','workspaceCells'])if(!Number.isInteger(Number(config[key]))||Number(config[key])<1)throw new Error(`${key} must be a positive integer.`);
  if(Number(config.budget)>1000000)throw new Error('Candidate budget is limited to 1,000,000 per search.');
  if(Number(config.workspaceCells)>8)throw new Error('The finite ground-grid domain supports at most eight cells per axis.');
  config.budget=Number(config.budget);config.targetResults=Number(config.targetResults);config.workspaceCells=Number(config.workspaceCells);
  for(const key of ['maxHeightMm','maxWidthMm','maxDepthMm','gridMm'])if(!Number.isFinite(Number(config[key]))||Number(config[key])<=0)throw new Error(`${key} must be positive.`);
  if(!['procedural','exhaustive','optimize'].includes(config.mode))throw new Error('Unknown search mode.');
  if(!Array.isArray(config.allowedYaw)||!config.allowedYaw.length||config.allowedYaw.some(a=>!Number.isFinite(Number(a))))throw new Error('At least one finite yaw angle is required.');
  config.allowedYaw=[...new Set(config.allowedYaw.map(Number))];
  const types=all.filter(t=>config.allowedTypes.includes(t.id)&&!config.typeRules[t.id]?.excluded);
  if(!types.length)throw new Error('No piece types are permitted.');
  for(const [id,rule] of Object.entries(config.typeRules)){
    if(!all.some(t=>t.id===id))throw new Error(`Unknown piece type ${id}.`);
    for(const key of ['exact','max','min'])if(rule[key]!=null&&(!Number.isInteger(Number(rule[key]))||Number(rule[key])<0))throw new Error(`${id} ${key} must be a nonnegative integer.`);
    if((rule.exact>0||rule.min>0||rule.mandatory)&&(!types.some(t=>t.id===id)))throw new Error(`${id} is required and excluded.`);
    if(rule.exact!=null&&rule.max!=null&&Number(rule.exact)>Number(rule.max))throw new Error(`${id} exact quantity exceeds its maximum.`);
    if(rule.min!=null&&rule.max!=null&&Number(rule.min)>Number(rule.max))throw new Error(`${id} minimum quantity exceeds its maximum.`);
    if(rule.exact!=null&&Number(rule.exact)<Number(rule.min??0))throw new Error(`${id} exact quantity is below its minimum.`);
  }
  let min=0,max=0;
  for(const t of types){const r=config.typeRules[t.id]??{},cells=cellLimits(t,config);const available=Math.max(0,Math.floor(Math.min(colorCapacity(t,config.allowedColors),cells.max)));const lo=Math.max(Number(r.min??0),r.exact!=null?Number(r.exact):(r.mandatory?1:0),cells.min);const hi=Math.min(available,r.max==null?available:Number(r.max),r.exact==null?available:Number(r.exact));if(lo>hi)throw new Error(`${t.id} requirement exceeds available inventory/color quantities: minimum ${lo}, available ${hi}.`);min+=lo;max+=hi;}
  if(min>config.maxCount||max<config.minCount)throw new Error(`Requested counts conflict with inventory: feasible totals ${min}–${max}.`);
  if(config.mode==='exhaustive'&&config.maxCount>6)throw new Error('Finite ground-grid enumeration is limited to six pieces. Use procedural search for larger requests.');
  config.feasibleCounts=[];let conflict=[];
  for(let n=config.minCount;n<=config.maxCount;n++){const analysis=analyzeColorFeasibility(n,all,config.color);if(analysis.passed)config.feasibleCounts.push(n);else conflict=analysis.errors??analysis.conflicts?.map(c=>c.message)??[];}
  if(!config.feasibleCounts.length){const error=new Error('Inventory/color preflight failed: '+conflict.join(' '));error.conflicts=conflict;throw error;}
  return config;
}

export function selectCombination(config,catalog,rng=seededRandom(config.seed)) {
  const types=shuffle(catalogArray(catalog).filter(t=>config.allowedTypes.includes(t.id)&&!config.typeRules[t.id]?.excluded),rng);
  const countsAllowed=config.feasibleCounts??Array.from({length:config.maxCount-config.minCount+1},(_,i)=>config.minCount+i),target=countsAllowed[Math.floor(rng()*countsAllowed.length)];
  let states=0,witness=null;
  const ranges=types.map(t=>{const r=config.typeRules[t.id]??{},cell=cellLimits(t,config);return {min:Math.max(Number(r.min??0),r.exact==null?(r.mandatory?1:0):Number(r.exact),cell.min),max:Math.min(colorCapacity(t,config.allowedColors),cell.max,r.max??Infinity,r.exact??Infinity)};});
  const selectionColor={...config.color,pattern:'none',adjacency:'none',lockedColors:{},positionColors:{},adjacencyEdges:undefined,objective:'minChanges',limit:1};
  function choose(i,remaining,selected){
    if(++states>10000)return false;
    if(i===types.length){if(remaining!==0)return false;const instances=[];for(const {type,count}of selected)for(let j=0;j<count;j++){const colors=config.allowedColors.filter(c=>(type.colorInventory?.[c]??(config.legacyUnknownColors?type.quantity:0))>0);instances.push({id:`piece-${instances.length+1}`,type:type.id,color:colors[Math.floor(rng()*colors.length)]??config.allowedColors[0],position:{x:instances.length*100,y:type.dimensions.y/2,z:0},rotation:{...IDENTITY}});}const colored=assignColors(instances,catalog,selectionColor);if(!colored.passed)return false;witness=colored.instances.map(p=>({...p,position:{x:0,y:0,z:0}}));return true;}
    const t=types[i],tail=ranges.slice(i+1),lo=Math.max(ranges[i].min,remaining-tail.reduce((n,r)=>n+r.max,0));
    const hi=Math.min(remaining-tail.reduce((n,r)=>n+r.min,0),ranges[i].max);
    const options=[];for(let n=lo;n<=hi;n++)options.push(n);
    for(const n of shuffle(options,rng))if(choose(i+1,remaining-n,[...selected,{type:t,count:n}]))return true;return false;
  }
  return choose(0,target,[])?shuffle(witness,rng):null;
}
const dimensions=(p,byId)=>byId[p.type].dimensions;
function extents(p,byId){const d=dimensions(p,byId),m=quaternionMatrix(p.rotation??IDENTITY);return{x:Math.abs(m[0])*d.x+Math.abs(m[1])*d.y+Math.abs(m[2])*d.z,y:Math.abs(m[3])*d.x+Math.abs(m[4])*d.y+Math.abs(m[5])*d.z,z:Math.abs(m[6])*d.x+Math.abs(m[7])*d.y+Math.abs(m[8])*d.z};}
function flatTop(type){return !/triang|wedge|semi/i.test(type.kind)&&!['P05','P07','P09'].includes(type.id);}
export function constructionBounds(instances,catalog){const byId=Object.fromEntries(catalogArray(catalog).map(t=>[t.id,t]));const min={x:Infinity,y:Infinity,z:Infinity},max={x:-Infinity,y:-Infinity,z:-Infinity};for(const p of instances){const d=extents(p,byId);for(const k of ['x','y','z']){min[k]=Math.min(min[k],p.position[k]-d[k]/2);max[k]=Math.max(max[k],p.position[k]+d[k]/2);}}return{min,max,x:max.x-min.x,y:max.y-min.y,z:max.z-min.z};}
function aabbOverlaps(p,others,byId){const a=extents(p,byId);return others.some(q=>{const b=extents(q,byId);return ['x','y','z'].every(k=>Math.abs(p.position[k]-q.position[k])<(a[k]+b[k])/2-.05);});}
function mirroredRotation(p,type){const q=p.rotation??IDENTITY;const reflected={x:q.x,y:-q.y,z:-q.z,w:q.w};return /triangle|wedge/i.test(type.kind)?quaternionMultiply(reflected,yawQuaternion(180)):reflected;}
function yawAllowed(instance,type,config){const q=instance.rotation??IDENTITY;const yaw=Math.atan2(2*(q.w*q.y+q.x*q.z),1-2*(q.y*q.y+q.z*q.z))*180/Math.PI;if(type.kind==='cylinder')return true;const period=/triangle|wedge/i.test(type.kind)?360:type.kind==='box'&&Math.abs(type.dimensions.x-type.dimensions.z)<1e-6?90:180;return config.allowedYaw.some(angle=>{const d=((yaw-angle)%period+period)%period;return Math.min(d,period-d)<=.2;});}
function hasSymmetry(instances,byId){const b=constructionBounds(instances,Object.values(byId)),cx=(b.min.x+b.max.x)/2;return instances.every(p=>{const reflected={...p,rotation:mirroredRotation(p,byId[p.type])},key=orientationKey(reflected,byId[p.type],IDENTITY);return instances.some(q=>q.type===p.type&&Math.abs(q.position.x-(2*cx-p.position.x))<.1&&Math.abs(q.position.y-p.position.y)<.1&&Math.abs(q.position.z-p.position.z)<.1&&orientationKey(q,byId[q.type],IDENTITY)===key);});}
export function checkSearchConstraints(instances,config,catalog){
 const all=catalogArray(catalog),byId=Object.fromEntries(all.map(t=>[t.id,t])),counts={};
 if(instances.length<config.minCount||instances.length>config.maxCount)return 'Piece count requirement failed.';
 const colors={};for(const p of instances){if(!byId[p.type]||!config.allowedTypes.includes(p.type)||config.typeRules[p.type]?.excluded)return 'Excluded/unknown type.';if(!config.allowedColors.includes(p.color)||Array.isArray(byId[p.type].colors)&&!byId[p.type].colors.includes(p.color))return 'Excluded color.';if(!yawAllowed(p,byId[p.type],config))return 'Orientation restriction failed.';counts[p.type]=(counts[p.type]??0)+1;const key=`${p.type}/${p.color}`;colors[key]=(colors[key]??0)+1;if(byId[p.type].colorInventory?.[p.color]!=null&&colors[key]>byId[p.type].colorInventory[p.color])return 'Color inventory exceeded.';}
 for(const t of all){const n=counts[t.id]??0,r=config.typeRules[t.id]??{};if(n>t.quantity||n>(r.max??Infinity)||n<Number(r.min??0)||(r.exact!=null&&n!==Number(r.exact))||(r.mandatory&&n===0))return `${t.id} quantity constraint failed.`;}
 const b=constructionBounds(instances,all);if(b.max.y>config.maxHeightMm+.01||b.x>config.maxWidthMm+.01||b.z>config.maxDepthMm+.01)return 'Construction exceeds configured dimensions.';
 if(config.symmetry&&!hasSymmetry(instances,byId))return 'Mirror symmetry requirement failed.';
 return null;
}

/** Contact candidate sampler. Conservative AABB placement never fills an arch opening. */
export function proceduralCandidate(config,catalog,rng=seededRandom(config.seed)){
  const selected=selectCombination(config,catalog,rng);if(!selected)return null;
  const byId=Object.fromEntries(catalogArray(catalog).map(t=>[t.id,t]));
  const placed=[];const gap=.02;
  const sorted=shuffle(selected,rng).sort((a,b)=>Number(flatTop(byId[b.type]))-Number(flatTop(byId[a.type])));
  if(config.symmetry){
    const groups=new Map();for(const p of sorted){const k=p.type;if(!groups.has(k))groups.set(k,[]);groups.get(k).push(p);}
    let layer=0,left=0,right=0,rowZ=0;
    const odd=[...groups.values()].filter(g=>g.length%2);
    for(const group of odd){const p=group.pop(),type=byId[p.type];const yaw=config.allowedYaw.find(angle=>{const candidate={...p,rotation:yawQuaternion(angle)};return orientationKey(candidate,type,IDENTITY)===orientationKey({...candidate,rotation:mirroredRotation(candidate,type)},type,IDENTITY)});if(yaw==null)return null;p.rotation=yawQuaternion(yaw);const d=extents(p,byId);const z=placed.length?constructionBounds(placed,Object.values(byId)).max.z+d.z/2+gap:0;p.position={x:0,y:d.y/2,z};placed.push(p);left=Math.min(left,-d.x/2);right=Math.max(right,d.x/2);layer=d.y;}
    for(const group of groups.values())while(group.length){const a=group.pop(),b=group.pop();if(!b)return null;const type=byId[a.type],yaw=config.allowedYaw.find(angle=>yawAllowed({...a,rotation:mirroredRotation({...a,rotation:yawQuaternion(angle)},type)},type,config));if(yaw==null)return null;a.rotation=yawQuaternion(yaw);b.rotation=mirroredRotation(a,type);const d=extents(a,byId);if(config.category==='tower'&&placed.length&&flatTop(byId[placed[placed.length-1].type])&&d.x*2<=right-left+.1){a.position={x:-d.x/2-gap/2,y:layer+d.y/2+gap,z:rowZ};b.position={x:d.x/2+gap/2,y:layer+d.y/2+gap,z:rowZ};layer+=d.y+gap;}else{if((right-left)+d.x*2+gap*2>config.maxWidthMm){rowZ=placed.length?constructionBounds(placed,Object.values(byId)).max.z+d.z/2+gap:0;left=0;right=0;}a.position={x:left-d.x/2-gap,y:d.y/2,z:rowZ};b.position={x:right+d.x/2+gap,y:d.y/2,z:rowZ};left=a.position.x-d.x/2;right=b.position.x+d.x/2;}placed.push(a,b);}
    return placed;
  }
  if(config.category==='bridge'&&sorted.length>=3){
    const pillars=[];outer:for(let i=0;i<sorted.length;i++)for(let j=i+1;j<sorted.length;j++){const a=dimensions(sorted[i],byId),b=dimensions(sorted[j],byId);if(flatTop(byId[sorted[i].type])&&flatTop(byId[sorted[j].type])&&Math.abs(a.y-b.y)<.1){pillars.push(...sorted.splice(j,1),...sorted.splice(i,1));break outer;}}
    if(pillars.length===2&&sorted.length){const beamIndex=sorted.reduce((best,p,i)=>dimensions(p,byId).x>dimensions(sorted[best],byId).x?i:best,0);const beam=sorted.splice(beamIndex,1)[0],a=pillars[0],b=pillars[1],da=dimensions(a,byId),db=dimensions(b,byId),dc=dimensions(beam,byId);const opening=Math.min(dc.x*.25,Math.min(da.x,db.x));a.position={x:-opening/2-da.x/2,y:da.y/2,z:0};b.position={x:opening/2+db.x/2,y:db.y/2,z:0};beam.position={x:0,y:da.y+dc.y/2+gap,z:0};placed.push(a,b,beam);}else sorted.push(...pillars);
  }
  for(const p of sorted){
    const yaws=config.allowedYaw;const yaw=yaws[Math.floor(rng()*yaws.length)];p.rotation=yawQuaternion(yaw);const d=extents(p,byId);
    if(!placed.length){p.position={x:0,y:d.y/2,z:0};placed.push(p);continue;}
    const supports=placed.filter(q=>flatTop(byId[q.type]));
    const candidates=[];
    for(const q of shuffle(supports,rng)){const s=extents(q,byId);const inset=Math.min(s.x,d.x)*.12;
      for(const offset of [0,-inset,inset])candidates.push({x:q.position.x+(config.category==='tower'?0:offset),y:q.position.y+s.y/2+d.y/2+gap,z:q.position.z});
    }
    const bounds=constructionBounds(placed,Object.values(byId));
    const ground=[{x:bounds.max.x+d.x/2+gap,y:d.y/2,z:0},{x:bounds.min.x-d.x/2-gap,y:d.y/2,z:0},{x:0,y:d.y/2,z:bounds.max.z+d.z/2+gap}];
    const options=config.category==='wall'? [...ground,...candidates]:config.category==='explore'?shuffle([...candidates,...ground],rng):[...candidates,...ground];
    let found=false;for(const position of options){p.position=position;const b=constructionBounds([...placed,p],Object.values(byId));if(!aabbOverlaps(p,placed,byId)&&b.max.y<=config.maxHeightMm&&b.x<=config.maxWidthMm&&b.z<=config.maxDepthMm){found=true;break;}}
    if(!found)return null;placed.push(p);
  }
  return placed;
}

/** Finite enumerator: all type/color choices, upright yaw, one piece per ground grid cell.
 * It does not enumerate stacks, tilt angles, hand paths, or continuous positions. */
export function* enumerateGroundDomain(config,catalog){
  const types=catalogArray(catalog).filter(t=>config.allowedTypes.includes(t.id)&&!config.typeRules[t.id]?.excluded);
  const options=[];for(const type of types)for(const color of config.allowedColors)if((!Array.isArray(type.colors)||type.colors.includes(color))&&(type.colorInventory?.[color]==null||type.colorInventory[color]>0))for(const yaw of config.allowedYaw)options.push({type,color,yaw});
  const cells=[];for(let x=0;x<config.workspaceCells;x++)for(let z=0;z<config.workspaceCells;z++)cells.push({x:x*config.gridMm,z:z*config.gridMm});
  for(let target=config.minCount;target<=config.maxCount;target++){
    if(target>cells.length)continue;
    const placed=[],counts={},colorCounts={};
    function* walk(start){if(placed.length===target){yield clone(placed);return;}if(cells.length-start<target-placed.length)return;
      for(let ci=start;ci<cells.length;ci++)for(const o of options){const id=o.type.id,r=config.typeRules[id]??{},key=`${id}/${o.color}`;if((counts[id]??0)>=Math.min(o.type.quantity,r.max??Infinity,r.exact??Infinity)||(o.type.colorInventory?.[o.color]!=null&&(colorCounts[key]??0)>=o.type.colorInventory[o.color]))continue;const p={id:`piece-${placed.length+1}`,type:id,color:o.color,position:{...cells[ci],y:o.type.dimensions.y/2},rotation:yawQuaternion(o.yaw)};counts[id]=(counts[id]??0)+1;colorCounts[key]=(colorCounts[key]??0)+1;placed.push(p);yield*walk(ci+1);placed.pop();counts[id]--;colorCounts[key]--;}
    }
    yield*walk(0);
  }
}
export function describeSearchDomain(config){return config.mode==='exhaustive'?`Finite ground grid: ${config.workspaceCells} × ${config.workspaceCells} cells, ${config.gridMm} mm spacing; upright pieces; yaw {${config.allowedYaw.join(', ')}}°; ${config.minCount}–${config.maxCount} pieces; one piece per cell. Stacks, tilt and continuous placements are outside this domain.`:`Seeded ${config.mode==='optimize'?'best-of-budget Monte Carlo optimization':'contact-based randomized search'}; no finite global completion or global optimum claim.`;}
function scoreConstruction(instances,validation,catalog,objective,config={},colorScore){const b=constructionBounds(instances,catalog),total=catalog.reduce((n,t)=>n+t.quantity,0),margin=validation.settledStatic?.minimumMarginMm??validation.static?.minimumMarginMm??validation.metrics?.minimumTippingMarginMm??0,rate=validation.robustness?.passRate??1,counts=Object.fromEntries(COLORS.map(c=>[c,instances.filter(p=>p.color===c).length])),distinct=Object.values(counts).filter(n=>n>0).length,mean=instances.length/Math.max(1,config.allowedColors?.length??4),imbalance=(config.allowedColors??COLORS).reduce((n,c)=>n+(counts[c]-mean)**2,0),targetColor=config.color?.objectiveColor??'red',targetType=config.objectiveType??'P04';let value;
 if(objective==='height')value=b.y;else if(objective==='span'||objective==='width')value=b.x;else if(objective==='inventory')value=instances.length/Math.max(1,total);else if(objective==='unused')value=instances.length-total;else if(objective==='colorUtilization')value=counts[targetColor]/Math.max(1,catalog.reduce((n,t)=>n+(t.colorInventory?.[targetColor]??0),0));else if(objective==='geometryUtilization')value=instances.filter(p=>p.type===targetType).length/Math.max(1,catalog.find(t=>t.id===targetType)?.quantity??0);else if(objective==='balanced')value=-imbalance;else if(objective==='diversity')value=distinct;else if(objective==='colorSymmetry')value=colorScore?.components?.mirrorAgreement??0;else value=rate*1000+margin-b.y*.01;
 return {value,components:{pieces:instances.length,available:total,unused:total-instances.length,heightMm:b.y,widthMm:b.x,minimumMarginMm:margin,robustPassRate:rate,counts,distinctColors:distinct,imbalance,targetColor,targetType},objective,optimal:false,scope:'Best scored accepted candidate found in the sampled search budget.'};}
function cachedSettled(cached,candidate){const byPose=new Map();for(const p of candidate){const key=JSON.stringify([p.type,p.position,p.rotation]);if(!byPose.has(key))byPose.set(key,[]);byPose.get(key).push(p);}const mapped=new Map();for(const old of cached.initial){const current=byPose.get(JSON.stringify([old.type,old.position,old.rotation]))?.shift();if(!current)return null;mapped.set(old.id,current);}return cached.validation.settled.map(old=>{const current=mapped.get(old.id);if(!current)return null;const p={...clone(old),id:current.id,type:current.type,color:current.color};delete p.physicalId;return p;}).filter(Boolean);}

export async function runSearch(input,catalog,settings,hooks={}){
  if(!input.legacyUnknownColors)catalog=effectiveCatalog(catalog,input.reservations??[]);
  const config=normalizeSearchConfig(input,catalog),rng=seededRandom(config.seed),prior=input.checkpoint;
  if(prior&&(prior.version!==SEARCH_VERSION||prior.configSignature!==JSON.stringify({...config,checkpoint:undefined})))throw new Error('Checkpoint does not match this search configuration/version.');
  const parameterSignature=JSON.stringify({catalog,settings});
  if(prior&&prior.parameterSignature!==parameterSignature)throw new Error('Checkpoint geometry, inventory or physics parameters changed. Start a new search and revalidate previous results.');
  const results=prior?.results?clone(prior.results):[],rejected=prior?.rejected?clone(prior.rejected):[];
  const stats={evaluated:0,rejected:0,accepted:0,duplicates:0,generated:0,colorRejected:0,physicalReuses:0,elapsedMs:0,domainComplete:false,stage:'Inventory/color preflight passed',domain:describeSearchDomain(config),...prior?.stats};
  const seen=new Set(prior?.seen??[]);let cursor=prior?.cursor??0;if(prior?.rngState!=null)rng.setState(prior.rngState);
  // This entry point generates new physical layouts. Paint constraints restrict a layout,
  // but paint-only variants belong to enumerateColorAssignments / the colors worker action.
  const geometryKey=instances=>constructionKey(instances,catalog,{level:'geometry',mirrorEquivalent:config.color.mirrorEquivalent});
  const physicsCache=new Map(),acceptedKeys=new Set(results.map(r=>geometryKey(r.instances)));
  const started=Date.now(),elapsedBefore=stats.elapsedMs;
  const report=()=>{stats.elapsedMs=elapsedBefore+Date.now()-started;stats.speed=stats.evaluated/(stats.elapsedMs/1000||1);hooks.onProgress?.({...stats});};
  const reject=(reason,candidate,validation)=>{stats.rejected++;if(rejected.length<100)rejected.push({reason,instances:candidate??[],validation});};
  const domain=config.mode==='exhaustive'?enumerateGroundDomain(config,catalog):null;
  let yielded=0,done=false;
  while(!done&&stats.generated<config.budget){
    if(hooks.isCancelled?.()){stats.stage='Cancelled';break;}
    while(hooks.isPaused?.()&&!hooks.isCancelled?.()){stats.stage='Paused';report();await new Promise(resolve=>setTimeout(resolve,40));}
    if(hooks.isCancelled?.()){stats.stage='Cancelled';break;}
    let candidate;
    if(domain){const entry=domain.next();if(entry.done){stats.domainComplete=true;done=true;break;}if(yielded++<cursor)continue;candidate=entry.value;cursor++;}
    else {candidate=proceduralCandidate(config,catalog,rng);cursor++;}
    stats.generated++;stats.stage='Constraint screening';
    if(!candidate){reject('No admissible contact placement/combination found in this attempt.');report();await pauseTick();continue;}
    const assignment=assignColors(candidate,catalog,config.color,{isCancelled:hooks.isCancelled});
    if(!assignment.passed){stats.colorRejected++;reject(`Color constraints: ${assignment.reason}`,candidate,{colorFeasibility:assignment});report();await pauseTick();continue;}
    candidate=assignment.instances;
    const violation=checkSearchConstraints(candidate,config,catalog);if(violation){reject(violation,candidate);report();await pauseTick();continue;}
    const hash=geometryKey(candidate);if(seen.has(hash)){stats.duplicates++;report();await pauseTick();continue;}seen.add(hash);
    stats.stage='Physics + assembly validation';report();
    const physicalKey=physicalFingerprint(candidate,catalog,settings),cached=physicsCache.get(physicalKey);let validation;
    if(cached){const settled=cachedSettled(cached,candidate);if(settled)validation=reusePhysicalValidation(cached.validation,settled,catalog,settings);if(validation?.passed)stats.physicalReuses++;else validation=null;}
    if(!validation){validation=await (hooks.validate??validateConstruction)(candidate,catalog,settings,progress=>{stats.stage=typeof progress==='string'?progress:progress?.stage??'Validating';report();});stats.evaluated++;if(validation.passed&&validation.physicalEvidence)physicsCache.set(physicalKey,{initial:clone(candidate),validation:clone(validation)});}
    if(validation.passed&&validation.gates?.every(g=>g.passed)){
      let settled=validation.settled??candidate;const finalColors=assignColors(settled,catalog,config.color,{isCancelled:hooks.isCancelled});if(!finalColors.passed){stats.colorRejected++;reject(`Settled color constraints: ${finalColors.reason}`,settled,{colorFeasibility:finalColors});report();await pauseTick();continue;}settled=finalColors.instances;
      if(!config.legacyUnknownColors){const allocation=allocatePhysicalIds(settled,catalog,[],`result-${config.seed}-${cursor}`);if(!allocation.passed){reject(allocation.errors.join(' '),settled);report();await pauseTick();continue;}settled=allocation.instances;}
      const inventory=exactInventoryCheck(settled,catalog,{legacy:config.legacyUnknownColors===true});if(!inventory.passed){reject(inventory.errors.join(' '),settled,validation);report();await pauseTick();continue;}
      if(validation.physicalEvidence)validation=reusePhysicalValidation(validation,settled,catalog,settings);
      else if(settled.some(p=>candidate.find(old=>old.id===p.id)?.color!==p.color)){reject('Physical evidence was unavailable for a color change.',settled,validation);report();await pauseTick();continue;}
      if(!validation.passed){reject(validation.status,settled,validation);report();await pauseTick();continue;}
      const settledViolation=checkSearchConstraints(settled,config,catalog);
      if(settledViolation){reject(`Settled configuration: ${settledViolation}`,settled,validation);}
      else {const key=geometryKey(settled);if(acceptedKeys.has(key)){stats.duplicates++;}else{acceptedKeys.add(key);const scored=scoreConstruction(settled,validation,catalog,config.objective,config,finalColors.score),result={id:`result-${config.seed}-${cursor}`,name:`${config.category[0].toUpperCase()+config.category.slice(1)} study ${results.length+1}`,instances:settled,validation,score:scored.value,scoreBreakdown:scored,colorScore:finalColors.score,colorConfig:config.color,colorAssignment:{passed:true,ratioCounts:finalColors.ratioCounts,enumerationComplete:false},geometryKey:key,key,seed:config.seed,searchConfig:{...config,checkpoint:undefined},createdAt:new Date().toISOString()};results.push(result);stats.accepted++;hooks.onResult?.(result);}}
    }else reject(validation.status??'Validation failed',candidate,validation);
    report();await pauseTick();
    if(config.mode!=='optimize'&&config.mode!=='exhaustive'&&stats.accepted>=config.targetResults)break;
  }
  if(domain&&!stats.domainComplete&&stats.generated>=config.budget){const entry=domain.next();if(entry.done)stats.domainComplete=true;}
  if(stats.stage!=='Cancelled')stats.stage=stats.domainComplete?'Finite domain complete':stats.generated>=config.budget?'Search budget reached': 'Result target reached';
  if(config.mode==='optimize')results.sort((a,b)=>b.score-a.score);
  report();
  const checkpoint={version:SEARCH_VERSION,configSignature:JSON.stringify({...config,checkpoint:undefined}),parameterSignature,config:{...config,checkpoint:undefined},settings:clone(settings),cursor,rngState:rng.getState(),stats:{...stats},seen:[...seen],results:clone(results),rejected:clone(rejected)};
  return{results,rejected,stats,checkpoint};
}
