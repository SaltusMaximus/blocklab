import {DEFAULT_CATALOG} from './catalog.js';
import {pieceProperties,supportFootprints,validateDimensions,colliderParts} from './geometry.js';
import {DEFAULT_PHYSICS,normalizedSettings,instanceBounds,rotate,quat} from './physics.js';
import {validateConstruction,staticCheck,runDynamicValidation,intersectPolygons,convexHull,marginToPolygon,insertionCheck} from './validation.js';
import {effectiveCatalog,inventoryCheck,allocatePhysicalIds,INVENTORY_COLORS} from './inventory.js';
import {assignColors} from './colors.js';
import {constructionKey} from './uniqueness.js';
import {seededRandom} from './search.js';

export const EVOLUTION_VERSION='1.0.1';
export const EVOLUTION_LIMITS=Object.freeze({count:1000,targetResults:50,population:64,generations:50,physicsBudget:100});
export const EVOLUTION_EFFORTS=Object.freeze({quick:{population:8,generations:3,physicsBudget:3,proofsPerRequested:2},balanced:{population:12,generations:6,physicsBudget:6,proofsPerRequested:2},thorough:{population:20,generations:10,physicsBudget:10,proofsPerRequested:3}});
export const DEFAULT_EVOLUTION_CONFIG=Object.freeze({count:25,targetResults:3,seed:42,effort:'quick',probeSeconds:1,weights:{height:20,width:10,stacking:20,shapeVariety:15,symmetry:5,novelty:20,stability:10}});
const FEATURES=Object.keys(DEFAULT_EVOLUTION_CONFIG.weights),GATES=['inventory','geometry','support','static','dynamic','robustness','assembly','reproducibility'];
const clone=value=>structuredClone(value),clamp=(v,a=0,b=1)=>Math.min(b,Math.max(a,v)),tick=()=>new Promise(resolve=>setTimeout(resolve,0));
const yawQuaternion=yaw=>({x:0,y:Math.sin(yaw*Math.PI/360),z:0,w:Math.cos(yaw*Math.PI/360)});
function integer(value,label,min,max){const n=Number(value);if(!Number.isSafeInteger(n)||n<min||n>max)throw Error(`${label} must be an integer from ${min} to ${max}.`);return n;}
function capacity(type){return Math.min(type.quantity,INVENTORY_COLORS.reduce((n,c)=>n+Number(type.colorEnabled?.[c]??type.colorInventory?.[c]??0),0));}
export function normalizeEvolutionConfig(input={},catalog=DEFAULT_CATALOG){
  if(input.checkpoint!=null)throw Error('Evolution version 1 does not resume checkpoints. Validated partial results are retained; start a new seeded search.');
  const effort=input.effort??DEFAULT_EVOLUTION_CONFIG.effort,preset=EVOLUTION_EFFORTS[effort];if(!preset)throw Error('Choose quick, balanced or thorough evolution.');
  const count=integer(input.count??25,'Exact piece count',1,1000),targetResults=integer(input.targetResults??3,'Requested different builds',1,50),total=catalog.reduce((n,t)=>n+capacity(t),0);
  if(count>total)throw Error(`Requested exactly ${count} pieces; only ${total} are enabled in the available physical pool.`);
  const weights={...DEFAULT_EVOLUTION_CONFIG.weights,...input.weights};
  for(const key of Object.keys(weights)){if(!FEATURES.includes(key))throw Error(`Unknown evolution preference ${key}.`);weights[key]=integer(weights[key],`${key} preference`,0,100);}
  const population=integer(input.population??preset.population,'Population size',4,64),generations=integer(input.generations??preset.generations,'Generation budget',1,50);
  const physicsBudget=integer(input.physicsBudget??Math.min(100,Math.max(preset.physicsBudget,targetResults*preset.proofsPerRequested)),'Full physics budget',1,100);
  if(physicsBudget<targetResults)throw Error(`A full physics budget of ${physicsBudget} cannot supply ${targetResults} requested builds. Increase the budget or reduce the requested count.`);
  const footprint=Math.max(400,Math.ceil(Math.sqrt(count))*60),config={count,targetResults,seed:integer(input.seed??42,'Random seed',0,4294967295),effort,weights,population,generations,physicsBudget,probeSeconds:Number(input.probeSeconds??1),maxHeightMm:Number(input.maxHeightMm??500),maxWidthMm:Number(input.maxWidthMm??footprint),maxDepthMm:Number(input.maxDepthMm??footprint),mutationRate:Number(input.mutationRate??.28),crossoverRate:Number(input.crossoverRate??.85),eliteCount:Math.max(1,Math.round(population*.15)),immigrantCount:Math.max(1,Math.round(population*.2)),resumable:false};
  for(const key of ['maxHeightMm','maxWidthMm','maxDepthMm'])if(!Number.isFinite(config[key])||config[key]<=0||config[key]>10000)throw Error(`${key} must be positive and no more than 10,000 mm.`);
  for(const key of ['mutationRate','crossoverRate'])if(!Number.isFinite(config[key])||config[key]<0||config[key]>1)throw Error(`${key} must lie between zero and one.`);
  if(!Number.isFinite(config.probeSeconds)||config.probeSeconds<.25||config.probeSeconds>3)throw Error('The rejection probe must run between 0.25 and 3 seconds.');
  for(const type of catalog){const v=validateDimensions(type);if(!v.valid)throw Error(`${type.id}: ${v.errors.join(' ')}`);}
  return config;
}
function stockTypes(catalog){return catalog.filter(t=>capacity(t)>0);}
function chooseWeighted(types,remaining,value,weights){
  const options=types.filter(t=>(remaining[t.id]??0)>0);if(!options.length)return null;
  const total=options.reduce((n,t)=>n+(weights?.[t.id]??remaining[t.id]),0);let rank=clamp(value)*Math.max(0,total-1e-10);
  for(const t of options){rank-=weights?.[t.id]??remaining[t.id];if(rank<0)return t.id;}return options.at(-1).id;
}
function repairGenome(genome,config,catalog,rng){
  const g=clone(genome),types=stockTypes(catalog),remaining=Object.fromEntries(types.map(t=>[t.id,capacity(t)]));
  g.slots=g.slots.slice(0,config.count);while(g.slots.length<config.count)g.slots.push(randomSlot(types,rng));
  // A symmetry allele evolves paired type counts, rather than painting asymmetric shapes alike.
  if(g.symmetry>.72){
    const desired=Object.fromEntries(types.map(t=>[t.id,0])),weights=Object.fromEntries(types.map(t=>[t.id,1+g.slots.filter(s=>s.type===t.id).length]));
    for(let i=0;i<Math.floor(config.count/2);i++){
      const pairTypes=types.filter(t=>remaining[t.id]>=2),id=chooseWeighted(pairTypes,remaining,rng(),weights);if(!id){g.symmetry=.5;break;}desired[id]+=2;remaining[id]-=2;
    }
    if(g.symmetry>.72&&config.count%2){const id=chooseWeighted(types,remaining,rng(),weights);if(id){desired[id]++;remaining[id]--;}else g.symmetry=.5;}
    if(g.symmetry>.72){for(const slot of g.slots){const id=desired[slot.type]>0?slot.type:chooseWeighted(types,desired,slot.repair);slot.type=id;desired[id]--;}}
  }
  const limits=Object.fromEntries(types.map(t=>[t.id,capacity(t)]));
  for(const slot of g.slots){if(!limits[slot.type])slot.type=chooseWeighted(types,limits,slot.repair);if(!slot.type)return null;limits[slot.type]--;slot.yaw=((Math.round(slot.yaw)%4)+4)%4;for(const key of ['priority','anchor','placement','side','offsetX','offsetZ','repair'])slot[key]=clamp(Number.isFinite(slot[key])?slot[key]:rng());}
  for(const key of ['stackBias','spread','flatBias','symmetry','randomKey'])g[key]=clamp(Number.isFinite(g[key])?g[key]:rng());
  return g;
}
function randomSlot(types,rng){return {type:types[Math.floor(rng()*types.length)]?.id,yaw:Math.floor(rng()*4),priority:rng(),anchor:rng(),placement:rng(),side:rng(),offsetX:rng(),offsetZ:rng(),repair:rng()};}
export function createGenome(config,catalog,rng=seededRandom(config.seed),id='genome-0'){
  const types=stockTypes(catalog),g={id,parents:[],origin:'random',mutationCount:0,stackBias:rng(),spread:rng(),flatBias:.35+rng()*.6,symmetry:rng(),randomKey:rng(),slots:Array.from({length:config.count},()=>randomSlot(types,rng))};
  return repairGenome(g,config,catalog,rng);
}
export function crossoverGenomes(a,b,rng=seededRandom(42),id='offspring'){
  if(a.slots.length!==b.slots.length)throw Error('Crossover needs parents with the same exact piece count.');
  const n=a.slots.length,left=Math.floor(rng()*n),right=left+1+Math.floor(rng()*Math.max(1,n-left));
  const g={id,parents:[a.id,b.id],origin:'crossover',mutationCount:0,crossover:{left,right},slots:a.slots.map((slot,i)=>clone(i>=left&&i<right?b.slots[i]:slot))};
  for(const key of ['stackBias','spread','flatBias','symmetry','randomKey'])g[key]=rng()<.5?a[key]:b[key];return g;
}
export function mutateGenome(genome,config,catalog,rng=seededRandom(config.seed),id=genome.id){
  const g=clone(genome),types=stockTypes(catalog);g.id=id;g.mutationCount=0;
  for(const slot of g.slots)if(rng()<config.mutationRate){
    const mutation=Math.floor(rng()*5);
    if(mutation===0)slot.type=types[Math.floor(rng()*types.length)].id;
    if(mutation===1)slot.yaw=(slot.yaw+1+Math.floor(rng()*3))%4;
    if(mutation===2){slot.priority=rng();slot.anchor=rng();}
    if(mutation===3){slot.placement=rng();slot.side=rng();}
    if(mutation===4){slot.offsetX=rng();slot.offsetZ=rng();}
    g.mutationCount++;
  }
  for(const key of ['stackBias','spread','flatBias','symmetry'])if(rng()<config.mutationRate){g[key]=clamp(g[key]+(rng()-.5)*.7);g.mutationCount++;}
  if(g.slots.length>1&&rng()<config.mutationRate){const a=Math.floor(rng()*g.slots.length),b=Math.floor(rng()*g.slots.length);[g.slots[a].priority,g.slots[b].priority]=[g.slots[b].priority,g.slots[a].priority];g.mutationCount++;}
  if(g.mutationCount){g.randomKey=rng();g.origin=g.origin==='crossover'?'crossover+mutation':'mutation';}return repairGenome(g,config,catalog,rng);
}
// Concave arch tops can generate sensitive compound contacts under upper loads.
// Evolution conservatively uses arches as caps; advanced/manual validation remains unchanged.
const flatTop=type=>['box','cylinder'].includes(type.kind);
function rotatedXZ(x,z,yaw){const a=yaw*Math.PI/180;return [Math.cos(a)*x+Math.sin(a)*z,-Math.sin(a)*x+Math.cos(a)*z];}
function footprintAt(regions,pose,yaw){return regions.map(poly=>poly.map(([x,z])=>{const p=rotatedXZ(x,z,yaw);return [p[0]+pose.x,p[1]+pose.z];}));}
function profileInfo(type,density){const p=pieceProperties(type,density);return {mass:p.massKg,com:p.centerOfMassMm,footprints:supportFootprints(type)};}
function boundsOf(instances,catalog){
  const byId=new Map(catalog.map(t=>[t.id,t])),boxes=instances.map(p=>instanceBounds(p,byId.get(p.type)));
  if(!boxes.length)return {min:{x:0,y:0,z:0},max:{x:0,y:0,z:0},x:0,y:0,z:0};
  const min={},max={};for(const k of ['x','y','z']){min[k]=Math.min(...boxes.map(b=>b.min[k]));max[k]=Math.max(...boxes.map(b=>b.max[k]));}return {min,max,x:max.x-min.x,y:max.y-min.y,z:max.z-min.z};
}
function includeBounds(bounds,box){const min={},max={};for(const k of ['x','y','z']){min[k]=bounds?Math.min(bounds.min[k],box.min[k]):box.min[k];max[k]=bounds?Math.max(bounds.max[k],box.max[k]):box.max[k];}return {min,max,x:max.x-min.x,y:max.y-min.y,z:max.z-min.z};}
function withinBounds(b,config){return b.min.y>=-.00001&&b.max.y<=config.maxHeightMm-.25&&b.x<=config.maxWidthMm-.25&&b.z<=config.maxDepthMm-.25;}
function placeOne(state,type,slot,yaw,pose,parent,context){
  const {catalog,settings,config,info,byId}=context,instance={id:`ev-piece-${state.instances.length+1}`,type:type.id,color:INVENTORY_COLORS[Math.floor(slot.repair*4)%4],position:pose,rotation:yawQuaternion(yaw)},box=instanceBounds(instance,type);
  for(let i=0;i<state.boxes.length;i++){const b=state.boxes[i];if(['x','y','z'].every(k=>Math.min(box.max[k],b.max[k])-Math.max(box.min[k],b.min[k])>.001))return null;}
  const bounds=includeBounds(state.bounds,box);if(!withinBounds(bounds,config))return null;
  if(!insertionCheck(instance,state.instances,catalog,settings).passed)return null;
  const p=info.get(type.id),bottom=footprintAt(p.footprints.bottom,pose,yaw);let patches=bottom;
  if(parent>=0){const lower=state.instances[parent],lowerType=byId.get(lower.type),lowerYaw=state.nodes[parent].yaw,top=footprintAt(info.get(lowerType.id).footprints.top,lower.position,lowerYaw);patches=[];for(const a of bottom)for(const b of top){const hit=intersectPolygons(a,b);if(hit.length>=3)patches.push(hit);}}
  // Use the same conservative contact-vertex subset as the independent static model.
  const sampled=patches.flatMap(patch=>{const p=convexHull(patch),step=Math.max(1,Math.ceil(p.length/8));return p.filter((_,i)=>i%step===0);});
  const polygon=convexHull(sampled);if(polygon.length<3)return null;
  const relative=rotatedXZ(p.com.x,p.com.z,yaw),cx=pose.x+relative[0],cz=pose.z+relative[1],minimum=Math.max(settings.minimumMarginMm,.5);
  const margin=marginToPolygon([cx,cz],polygon);if(margin<minimum)return null;
  const nodes=state.nodes.map(n=>({...n}));
  // Each piece has one certified supporting parent. Propagate its new load through
  // every ancestor now, so future counterweights cannot rescue an unstable prefix.
  for(let at=parent;at>=0;at=nodes[at].parent){const n=nodes[at];n.loadMass+=p.mass;n.loadX+=p.mass*cx;n.loadZ+=p.mass*cz;n.margin=marginToPolygon([n.loadX/n.loadMass,n.loadZ/n.loadMass],n.polygon);if(n.margin<minimum)return null;}
  nodes.push({parent,yaw,mass:p.mass,loadMass:p.mass,loadX:p.mass*cx,loadZ:p.mass*cz,polygon,margin});
  return {instances:[...state.instances,instance],boxes:[...state.boxes,box],nodes,bounds};
}
function posesForSingle(state,type,slot,yaw,genome,context,axisOnly=false){
  const {catalog,info,byId}=context,gap=.02,dy=type.dimensions.y,relative=rotatedXZ(info.get(type.id).com.x,info.get(type.id).com.z,yaw),dummy={type:type.id,position:{x:0,y:dy/2,z:0},rotation:yawQuaternion(yaw)},extent=instanceBounds(dummy,type),w=extent.max.x-extent.min.x,d=extent.max.z-extent.min.z;
  const supports=state.instances.map((p,i)=>({p,i,t:byId.get(p.type),b:state.boxes[i]})).filter(s=>flatTop(s.t)&&(!axisOnly||Math.abs(s.p.position.x)<.01));
  supports.sort((a,b)=>genome.spread<.5?b.b.max.y-a.b.max.y:(b.b.max.x-b.b.min.x)*(b.b.max.z-b.b.min.z)-(a.b.max.x-a.b.min.x)*(a.b.max.z-a.b.min.z));
  const stacked=[];if(supports.length){const start=Math.floor(slot.anchor*supports.length)%supports.length;for(let k=0;k<supports.length;k++){const s=supports[(start+k)%supports.length],sx=s.b.max.x-s.b.min.x,sz=s.b.max.z-s.b.min.z;for(const offset of [1,0])stacked.push({pose:{x:axisOnly?0:s.p.position.x-relative[0]+(slot.offsetX-.5)*Math.min(w,sx)*.16*offset,y:s.b.max.y+dy/2+gap,z:s.p.position.z-relative[1]+(slot.offsetZ-.5)*Math.min(d,sz)*.16*offset},parent:s.i});}}
  const ground=[];
  if(!state.instances.length)ground.push({pose:{x:0,y:dy/2,z:0},parent:-1});
  for(let i=0;i<state.instances.length;i++){const p=state.instances[i],b=state.boxes[i];ground.push({pose:{x:axisOnly?0:b.max.x+w/2+gap,y:dy/2,z:axisOnly?b.max.z+d/2+gap:p.position.z},parent:-1},{pose:{x:axisOnly?0:b.min.x-w/2-gap,y:dy/2,z:axisOnly?b.min.z-d/2-gap:p.position.z},parent:-1},{pose:{x:axisOnly?0:p.position.x,y:dy/2,z:b.max.z+d/2+gap},parent:-1},{pose:{x:axisOnly?0:p.position.x,y:dy/2,z:b.min.z-d/2-gap},parent:-1});}
  const groundCost=o=>{const p=o.pose,bx=includeBounds(state.bounds,{min:{x:p.x-w/2,y:0,z:p.z-d/2},max:{x:p.x+w/2,y:dy,z:p.z+d/2}});return genome.spread<.5?bx.x*bx.z:bx.z*bx.z*.8+bx.x*.1;};
  const rankedGround=ground.map(option=>({option,cost:groundCost(option)})).sort((a,b)=>a.cost-b.cost).map(x=>x.option);ground.splice(0,ground.length,...rankedGround);
  if(ground.length){const prefix=Math.min(ground.length,6),start=Math.floor(slot.side*prefix)%prefix;ground.splice(0,prefix,...ground.slice(start,prefix),...ground.slice(0,start));}
  return slot.placement<genome.stackBias?[...stacked,...ground]:[...ground,...stacked];
}
function placeSingle(state,type,slot,genome,context,axisOnly=false){
  const yaw=axisOnly&&type.kind==='triangle'?(slot.yaw%2?90:270):slot.yaw*90;
  for(const option of posesForSingle(state,type,slot,yaw,genome,context,axisOnly)){const next=placeOne(state,type,slot,yaw,option.pose,option.parent,context);if(next)return next;}return null;
}
function placePair(state,type,a,b,genome,context){
  const yaw=a.yaw*90,other=(180-yaw+360)%360,dy=type.dimensions.y,dummy={type:type.id,position:{x:0,y:dy/2,z:0},rotation:yawQuaternion(yaw)},bound=instanceBounds(dummy,type),w=bound.max.x-bound.min.x,d=bound.max.z-bound.min.z,gap=.02,options=[];
  const single=posesForSingle(state,type,a,yaw,genome,context);
  for(const option of single){let x=-Math.max(Math.abs(option.pose.x),w/2+gap/2);if(option.parent<0)options.push({left:{x,y:dy/2,z:option.pose.z},right:{x:-x,y:dy/2,z:option.pose.z},pa:-1,pb:-1});}
  for(let i=0;i<state.instances.length;i++){
    const lower=state.instances[i],box=state.boxes[i];if(!flatTop(context.byId.get(lower.type)))continue;
    if(Math.abs(lower.position.x)<.01&&box.max.x-box.min.x>=w*2+gap){const x=-(w/2+gap/2);options.unshift({left:{x,y:box.max.y+dy/2+gap,z:lower.position.z},right:{x:-x,y:box.max.y+dy/2+gap,z:lower.position.z},pa:i,pb:i});}
    if(lower.position.x<-.01){const j=state.instances.findIndex((p,k)=>k!==i&&flatTop(context.byId.get(p.type))&&Math.abs(p.position.x+lower.position.x)<.05&&Math.abs(p.position.z-lower.position.z)<.05&&Math.abs(state.boxes[k].max.y-box.max.y)<.05);if(j>=0)options.unshift({left:{x:lower.position.x,y:box.max.y+dy/2+gap,z:lower.position.z},right:{x:-lower.position.x,y:box.max.y+dy/2+gap,z:lower.position.z},pa:i,pb:j});}
  }
  // Symmetric ground rows expand together; they are not forced onto an unsafe narrow support.
  const whole=state.bounds??boundsOf([],context.catalog),edge=Math.max(Math.abs(whole.min.x),Math.abs(whole.max.x));
  options.push({left:{x:-(edge+w/2+gap),y:dy/2,z:0},right:{x:edge+w/2+gap,y:dy/2,z:0},pa:-1,pb:-1});
  for(const z of [whole.max.z+d/2+gap,whole.min.z-d/2-gap])options.push({left:{x:-(w/2+gap/2),y:dy/2,z},right:{x:w/2+gap/2,y:dy/2,z},pa:-1,pb:-1});
  if(a.placement>=genome.stackBias)options.sort((x,y)=>Number(x.pa>=0)-Number(y.pa>=0));
  for(const o of options){const left=placeOne(state,type,a,yaw,o.left,o.pa,context);if(!left)continue;const right=placeOne(left,type,b,other,o.right,o.pb,context);if(right)return right;}return null;
}
export function decodeGenome(genome,catalog,config,settings=DEFAULT_PHYSICS){
  const physics=normalizedSettings(settings),byId=new Map(catalog.map(t=>[t.id,t])),info=new Map(catalog.map(t=>[t.id,profileInfo(t,physics.density)])),context={catalog,settings:physics,config,byId,info};
  const slots=genome.slots.map((s,i)=>({...s,index:i})).sort((a,b)=>(b.priority+(flatTop(byId.get(b.type))?genome.flatBias:0))-(a.priority+(flatTop(byId.get(a.type))?genome.flatBias:0))||a.index-b.index);
  let state={instances:[],boxes:[],nodes:[]};
  if(genome.symmetry>.72){
    const groups=new Map();for(const slot of slots){if(!groups.has(slot.type))groups.set(slot.type,[]);groups.get(slot.type).push(slot);}
    for(const [id,group]of groups)if(group.length%2){const next=placeSingle(state,byId.get(id),group.pop(),genome,context,true);if(!next)return {passed:false,reason:'No certified placement for a mirror-plane piece.',instances:state.instances};state=next;}
    const pairs=[];for(const [id,group]of groups)while(group.length)pairs.push({type:byId.get(id),a:group.pop(),b:group.pop()});pairs.sort((a,b)=>b.a.priority-a.a.priority);
    for(const pair of pairs){const next=placePair(state,pair.type,pair.a,pair.b,genome,context);if(!next)return {passed:false,reason:'No certified mirrored support/ground pair fits the workspace.',instances:state.instances};state=next;}
  }else for(const slot of slots){const next=placeSingle(state,byId.get(slot.type),slot,genome,context);if(!next)return {passed:false,reason:'No collision-free, accessible placement with stable loaded ancestors fits.',instances:state.instances};state=next;}
  const assignment=assignColors(state.instances,catalog,{mode:'geometry',objective:'minChanges',budget:100000});if(!assignment.passed)return {passed:false,reason:`Exact color stock: ${assignment.reason}`,instances:state.instances};
  state.instances=assignment.instances;return {passed:true,...state,minimumMarginMm:Math.min(...state.nodes.map(n=>n.margin)),model:'Conservative vertical support tree: exact planar footprint intersections, loaded ancestor margins, collision-free envelopes and downward insertion for every decoded prefix.'};
}
export function screenEvolutionCandidate(instances,catalog,settings,config,decoded){
  const inventory=inventoryCheck(instances,catalog);if(!inventory.passed)return {passed:false,reason:inventory.errors.join(' ')};
  if(instances.length!==config.count)return {passed:false,reason:'Exact piece count changed.'};
  if(!decoded?.passed||decoded.nodes?.length!==instances.length)return {passed:false,reason:'No conservative prefix support-tree certificate.'};
  if(Math.abs(settings.tableInclineDeg??0)>.01)return {passed:false,reason:'The analytic planar certificate requires a horizontal table.'};
  if(!withinBounds(decoded.bounds,config))return {passed:false,reason:'Workspace limits exceeded.'};
  const independentStatic=staticCheck(instances,catalog,settings);
  if(!independentStatic.passed)return {passed:false,reason:'Independent static model: '+independentStatic.errors.join(' '),static:independentStatic};
  return {passed:true,minimumMarginMm:Math.min(decoded.minimumMarginMm,independentStatic.minimumMarginMm),nodes:decoded.nodes,bounds:decoded.bounds,model:decoded.model,static:independentStatic,physicalValidationPerformed:false};
}
function componentInfo(instances,screen){
  const parents=screen?.nodes?.map(n=>n.parent)??instances.map(()=>-1),root=i=>parents[i]<0?i:root(parents[i]),counts=new Map();
  for(let i=0;i<instances.length;i++){const r=root(i);counts.set(r,(counts.get(r)||0)+1);}
  return {stacked:parents.filter(i=>i>=0).length/Math.max(1,instances.length),cohesion:Math.max(0,...counts.values())/Math.max(1,instances.length),components:counts.size};
}
function descriptorFor(instances,catalog,screen){
  const b=boundsOf(instances,catalog),n=Math.max(1,instances.length),c=componentInfo(instances,screen);
  const width=Math.max(b.x,b.z),depth=Math.min(b.x,b.z);return [...catalog.map(t=>instances.filter(p=>p.type===t.id).length/n),b.y/(b.y+60),width/(width+120),depth/(depth+120),c.stacked,c.cohesion,c.components/n];
}
const orientationCache=new Map();
function orientationPoints(type){const points=[];for(const part of colliderParts(type)){const p=part.position??{x:0,y:0,z:0};if(part.kind==='cuboid')for(const x of [-part.halfExtents.x,part.halfExtents.x])for(const y of [-part.halfExtents.y,part.halfExtents.y])for(const z of [-part.halfExtents.z,part.halfExtents.z])points.push({x:(x+p.x)*1000,y:(y+p.y)*1000,z:(z+p.z)*1000});else if(part.kind==='convex')for(let i=0;i<part.vertices.length;i+=3)points.push({x:(part.vertices[i]+p.x)*1000,y:(part.vertices[i+1]+p.y)*1000,z:(part.vertices[i+2]+p.z)*1000});else if(part.kind==='cylinder')for(let i=0;i<64;i++)for(const y of [-part.halfHeight,part.halfHeight])points.push({x:(Math.cos(i*Math.PI/32)*part.radius+p.x)*1000,y:(y+p.y)*1000,z:(Math.sin(i*Math.PI/32)*part.radius+p.z)*1000});}return points;}
function orientationSignature(instance,type,axis){
  let q=quat(instance.rotation),up=rotate({x:0,y:1,z:0},q),cacheKey;
  const yaw=Math.atan2(2*(q.w*q.y+q.x*q.z),1-2*(q.y*q.y+q.z*q.z))*180/Math.PI,quarter=Math.round(yaw/90)*90;
  if(up.y>Math.cos(.2*Math.PI/180)&&Math.abs(yaw-quarter)<.2){q=yawQuaternion(quarter);cacheKey=JSON.stringify([type.kind,type.dimensions,((quarter%360)+360)%360,axis??'none']);if(orientationCache.has(cacheKey))return orientationCache.get(cacheKey);}
  const signature=[...new Set(orientationPoints(type).map(p=>{const r=rotate(p,q);if(axis)r[axis]*=-1;return ['x','y','z'].map(k=>Math.round(r[k]*10)/10).join(',');}))].sort().join(';');
  if(cacheKey){if(orientationCache.size>500)orientationCache.clear();orientationCache.set(cacheKey,signature);}return signature;
}
function mirrorAgreement(instances,catalog,bounds,axis){const map=new Map(catalog.map(t=>[t.id,t])),center=(bounds.min[axis]+bounds.max[axis])/2;return instances.filter(p=>instances.some(q=>q.type===p.type&&['x','y','z'].every(k=>Math.abs(q.position[k]-(k===axis?2*center-p.position[k]:p.position[k]))<.5)&&orientationSignature(p,map.get(p.type),axis)===orientationSignature(q,map.get(q.type)))).length/Math.max(1,instances.length);}
function noveltyOf(descriptor,archive,key){
  const others=archive.filter(x=>x.geometryKey!==key);if(!others.length)return .25;
  return clamp(Math.min(...others.map(other=>descriptor.reduce((n,v,i)=>n+Math.abs(v-(other.descriptor[i]??0)),0)/descriptor.length))*4);
}
export function evolutionFeatures(instances,catalog,options={}){
  const screen=options.screen,b=boundsOf(instances,catalog),n=instances.length,connections=componentInfo(instances,screen),types=new Set(instances.map(p=>p.type)).size,width=Math.max(b.x,b.z),depth=Math.min(b.x,b.z);
  const mirrored=Math.abs(b.x-b.z)<.001?Math.max(mirrorAgreement(instances,catalog,b,'x'),mirrorAgreement(instances,catalog,b,'z')):mirrorAgreement(instances,catalog,b,b.x>b.z?'x':'z');
  const validation=options.validation,margin=validation?.settledStatic?.minimumMarginMm??validation?.static?.minimumMarginMm??screen?.minimumMarginMm??0;
  let stability=clamp(margin/(margin+5));if(validation){const rate=validation.robustness?.passRate??1,motion=1-clamp((validation.nominal?.metrics.maxDisplacementMm??0)/Math.max(.001,validation.settings?.displacementMm??1.5));stability*=.5+.25*rate+.25*motion;}
  else if(screen?.probe?.metrics){const m=screen.probe.metrics,l=screen.probe.limits,motion=1-clamp(Math.max(m.maxDisplacementMm/Math.max(.001,l.displacementMm),m.maxRotationDeg/Math.max(.001,l.rotationDeg)));stability*=.65+.35*motion;}
  return {height:b.y/(b.y+60),width:width/(width+120),stacking:.5*connections.stacked+.5*connections.cohesion,shapeVariety:types/Math.max(1,Math.min(catalog.filter(t=>capacity(t)>0).length,n)),symmetry:mirrored,novelty:clamp(options.novelty??0),stability,details:{heightMm:b.y,widthMm:width,depthMm:depth,stackedFraction:connections.stacked,largestConnectedFraction:connections.cohesion,cohesionModel:'Certified support-tree component, not all physical contacts',components:connections.components,types,minimumMarginMm:margin}};
}
export function scoreEvolutionFitness(features,weights=DEFAULT_EVOLUTION_CONFIG.weights,options={}){
  const normalized=Object.fromEntries(FEATURES.map(k=>[k,Number(weights[k]??0)]));for(const [k,v]of Object.entries(normalized))if(!Number.isFinite(v)||v<0||v>100)throw Error(`Invalid ${k} fitness weight.`);
  const sum=Object.values(normalized).reduce((a,b)=>a+b,0),total=sum?FEATURES.reduce((n,k)=>n+clamp(Number(features[k]??0))*normalized[k],0)/sum:.5*clamp(options.randomValue??.5)+.5*clamp(features.novelty??0);
  return {total,features:clone(features),weights:normalized,weightTotal:sum,mode:sum?'weighted-mean':'seeded-random-diverse',optimal:false};
}
export function dynamicProbeDecision(metrics,settings=DEFAULT_PHYSICS){
  const reasons=[];
  if(metrics?.diverged)reasons.push('Numerical divergence during the rejection probe.');
  if((metrics?.maxDisplacementMm??Infinity)>settings.displacementMm)reasons.push(`Released displacement ${metrics?.maxDisplacementMm?.toFixed(3)} mm exceeds ${settings.displacementMm} mm.`);
  if((metrics?.maxRotationDeg??Infinity)>settings.rotationDeg)reasons.push(`Released rotation ${metrics?.maxRotationDeg?.toFixed(3)} degrees exceeds ${settings.rotationDeg} degrees.`);
  return {passed:!reasons.length,reasons,scope:'Rejection probe only. Only persistent trajectory motion maxima/divergence reject; transient tail speed, angular speed and end-contact penetration are not acceptance criteria here.'};
}
export function probeInsertionDecision(settled,catalog,settings=DEFAULT_PHYSICS){
  const placed=[],blocked=[];
  // The probe preserves decoder order. Never treat future upper pieces as obstacles.
  for(const active of settled){const path=insertionCheck(active,placed,catalog,settings);if(!path.passed)blocked.push({instanceId:active.id,obstacles:path.obstacles});placed.push(active);}
  return {passed:!blocked.length,blocked,scope:'Conservative sampler heuristic using short-probe settled targets in decoder-order prefixes. A rejection is not proof of final unassemblability; complete assembly validation is still required.'};
}
function refreshFitness(candidate,archive,catalog,config){const novelty=noveltyOf(candidate.descriptor,archive,candidate.geometryKey);candidate.features=evolutionFeatures(candidate.instances,catalog,{screen:candidate.screen,novelty});candidate.fitness=scoreEvolutionFitness(candidate.features,config.weights,{randomValue:candidate.genome.randomKey});return candidate;}
function tournament(population,rng){let winner=population[Math.floor(rng()*population.length)];for(let i=1;i<3;i++){const candidate=population[Math.floor(rng()*population.length)];if(candidate.fitness.total>winner.fitness.total)winner=candidate;}return winner;}
async function pauseIfNeeded(hooks){while(hooks.isPaused?.()&&!hooks.isCancelled?.())await new Promise(resolve=>setTimeout(resolve,25));}
export async function planEvolution(input,catalog=DEFAULT_CATALOG,settings=DEFAULT_PHYSICS,hooks={}){
  const pool=effectiveCatalog(catalog,input.reservations??[]),config=normalizeEvolutionConfig(input,pool),physics=normalizedSettings(settings),rng=seededRandom(config.seed),archive=new Map(),failedScreenCache=new Map(),rejections={},history=[];
  const stats={algorithmVersion:EVOLUTION_VERSION,phase:'planning',generation:0,generations:config.generations,candidates:0,generated:0,evaluated:0,screened:0,screenRejected:0,decodeRejected:0,duplicates:0,actualStaticChecks:0,staticCacheHits:0,probeChecks:0,probeRejected:0,probeInsertionRejected:0,probeCacheHits:0,probeSeconds:config.probeSeconds,crossovers:0,mutations:0,immigrants:0,physicalChecks:0,accepted:0,validated:0,bestScore:0,stage:'Preparing evolutionary population',complete:false,partial:true,cancelled:false,resumable:false,elapsedMs:0};
  const started=Date.now(),report=()=>{stats.elapsedMs=Date.now()-started;stats.generated=stats.candidates;hooks.onProgress?.({...stats});};
  let population=[],serial=0;
  for(let generation=1;generation<=config.generations;generation++){
    await pauseIfNeeded(hooks);if(hooks.isCancelled?.()){stats.cancelled=true;break;}stats.generation=generation;stats.stage=`Evolving generation ${generation}/${config.generations}`;
    const genomes=[];
    if(generation===1){for(let i=0;i<config.population;i++){const g=createGenome(config,pool,rng,`ev-${config.seed}-${++serial}`);if(i===0){g.stackBias=.95;g.flatBias=.9;g.symmetry=.2;}if(i===1){g.stackBias=.65;g.spread=.15;g.symmetry=.2;}if(i===2){g.stackBias=.3;g.spread=.8;g.symmetry=.2;}genomes.push(g);}}
    else{
      const sorted=[...population].sort((a,b)=>b.fitness.total-a.fitness.total),elites=sorted.slice(0,config.eliteCount);for(const elite of elites)genomes.push({...clone(elite.genome),origin:'elite'});
      const immigrants=Math.min(config.immigrantCount,config.population-genomes.length);
      while(genomes.length<config.population-immigrants){
        if(!population.length){genomes.push(createGenome(config,pool,rng,`ev-${config.seed}-${++serial}`));stats.immigrants++;continue;}
        const a=tournament(population,rng),b=tournament(population,rng),id=`ev-${config.seed}-${++serial}`;let child;
        if(rng()<config.crossoverRate){child=crossoverGenomes(a.genome,b.genome,rng,id);stats.crossovers++;}else child={...clone(a.genome),id,parents:[a.genome.id],origin:'offspring'};
        child=mutateGenome(child,config,pool,rng,id);stats.mutations+=child?.mutationCount??0;if(child)genomes.push(child);
      }
      while(genomes.length<config.population){const g=createGenome(config,pool,rng,`ev-${config.seed}-${++serial}`);g.origin='immigrant';genomes.push(g);stats.immigrants++;}
    }
    const candidates=[];
    for(const genome of genomes){
      await pauseIfNeeded(hooks);if(hooks.isCancelled?.()){stats.cancelled=true;break;}stats.candidates++;
      let decoded;try{decoded=decodeGenome(genome,pool,config,physics);}catch(error){decoded={passed:false,reason:error.message};}
      if(!decoded.passed){stats.decodeRejected++;const reason=decoded.reason||'No decoded candidate';rejections[reason]=(rejections[reason]||0)+1;report();await tick();continue;}
      stats.evaluated++;
      const geometryKey=constructionKey(decoded.instances,pool,{level:'geometry'}),existing=archive.get(geometryKey);
      if(existing){stats.duplicates++;stats.staticCacheHits++;stats.probeCacheHits++;stats.screened++;candidates.push(existing);report();await tick();continue;}
      if(failedScreenCache.has(geometryKey)){stats.staticCacheHits++;const failure=failedScreenCache.get(geometryKey);if(failure.kind==='probe'){stats.probeCacheHits++;stats.probeRejected++;}else if(failure.kind==='probe-insertion'){stats.probeCacheHits++;stats.probeInsertionRejected++;}else stats.screenRejected++;rejections[failure.reason]=(rejections[failure.reason]||0)+1;report();await tick();continue;}
      stats.actualStaticChecks++;
      let screen=await(hooks.screen??screenEvolutionCandidate)(decoded.instances,pool,physics,config,decoded);
      if(!screen?.passed){stats.screenRejected++;const reason=screen?.reason||'Cheap static/geometric screening failed';failedScreenCache.set(geometryKey,{reason,kind:'static'});rejections[reason]=(rejections[reason]||0)+1;report();await tick();continue;}
      stats.probeChecks++;stats.stage=`Generation ${generation}/${config.generations}: ${config.probeSeconds}s rejection probe ${stats.probeChecks}`;report();
      const probe=await runDynamicValidation(decoded.instances,pool,{...physics,duration:config.probeSeconds,robustTrials:0}),decision=dynamicProbeDecision(probe.metrics,physics);
      if(!decision.passed){stats.probeRejected++;const reason='Released-motion rejection probe: '+decision.reasons.join(' ');failedScreenCache.set(geometryKey,{reason,kind:'probe'});rejections[reason]=(rejections[reason]||0)+1;report();await tick();continue;}
      const insertion=probeInsertionDecision(probe.settled,pool,physics);
      if(!insertion.passed){stats.probeInsertionRejected++;const reason='Probe-settled insertion heuristic rejected a blocked decoder prefix.';failedScreenCache.set(geometryKey,{reason,kind:'probe-insertion'});rejections[reason]=(rejections[reason]||0)+1;report();await tick();continue;}
      screen={...screen,probe:{metrics:probe.metrics,nominalProbePassed:probe.passed,limits:{displacementMm:physics.displacementMm,rotationDeg:physics.rotationDeg},decision,insertion},dynamicProbePerformed:true,fullPhysicalValidationPerformed:false};
      stats.stage=`Evolving generation ${generation}/${config.generations}`;
      stats.screened++;
      const candidate={id:genome.id,genome:clone(genome),generation,instances:decoded.instances,screen,geometryKey,layoutKey:constructionKey(decoded.instances,pool,{level:'geometry',precisionMm:10}),descriptor:descriptorFor(decoded.instances,pool,screen),provisional:true};
      archive.set(geometryKey,candidate);candidates.push(candidate);report();await tick();
    }
    const all=[...archive.values()];for(const candidate of all)refreshFitness(candidate,all,pool,config);
    population=uniqueCandidates([...candidates,...population]).sort((a,b)=>b.fitness.total-a.fitness.total).slice(0,config.population);
    stats.bestScore=population[0]?.fitness.total??0;stats.uniqueGeometries=archive.size;
    history.push({generation,bestScore:stats.bestScore,screenedPopulation:population.length,archiveSize:archive.size,meanStacking:population.reduce((n,c)=>n+c.features.stacking,0)/Math.max(1,population.length),meanHeightMm:population.reduce((n,c)=>n+c.features.details.heightMm,0)/Math.max(1,population.length)});report();if(stats.cancelled)break;
  }
  const candidates=[...archive.values()].sort((a,b)=>b.fitness.total-a.fitness.total||a.id.localeCompare(b.id));
  stats.complete=!stats.cancelled&&stats.generation===config.generations;stats.partial=!stats.complete;stats.stage=stats.cancelled?'Evolution planning cancelled':'Bounded evolutionary planning complete';report();
  return {results:[],candidates,population,stats,config,catalog:pool,history,rejections,checkpoint:null,scope:'Independent statics and short released-motion rejection probes only. No candidate receives a complete physical or assembly certificate from planning.'};
}
function uniqueCandidates(candidates){const map=new Map();for(const c of candidates)if(c&&!map.has(c.geometryKey))map.set(c.geometryKey,c);return [...map.values()];}
function selectPromising(candidates,limit){
  const selected=[],layouts=new Set();for(const candidate of candidates)if(!layouts.has(candidate.layoutKey)&&selected.every(other=>candidate.descriptor.reduce((n,v,i)=>n+Math.abs(v-(other.descriptor[i]??0)),0)/candidate.descriptor.length>=.012)){selected.push(candidate);layouts.add(candidate.layoutKey);if(selected.length===limit)return selected;}
  // Do not spend a proof on a nearly identical layout just to fill the numerical budget.
  return selected;
}
function completePhysicalProof(validation,count){return validation?.passed===true&&GATES.every(id=>validation.gates?.find(g=>g.id===id)?.passed===true)&&validation.nominal?.passed===true&&validation.assembly?.passed===true&&validation.assembly.steps?.length===count&&new Set(validation.assembly.steps.map(s=>s.instanceId)).size===count;}
export async function runEvolution(input,catalog=DEFAULT_CATALOG,settings=DEFAULT_PHYSICS,hooks={}){
  const started=Date.now(),plan=await planEvolution(input,catalog,settings,{...hooks,onProgress:progress=>hooks.onProgress?.({...progress,phase:'planning',planningComplete:progress.complete,complete:false})}),{config,catalog:pool}=plan,stats={...plan.stats},validated=[],validatedPlans=[],rejected=[],seen=new Set(),choices=plan.candidates;
  stats.phase='screening';stats.complete=false;stats.partial=true;stats.requestedResults=config.targetResults;stats.physicsBudget=config.physicsBudget;stats.planningBestScore=stats.bestScore;stats.diverseProofCandidates=choices.length;stats.staticChecks=0;stats.staticRejected=0;stats.diversitySkipped=0;
  const report=()=>{stats.elapsedMs=Date.now()-started;hooks.onProgress?.({...stats});};
  for(const candidate of choices){
    await pauseIfNeeded(hooks);if(hooks.isCancelled?.()){stats.cancelled=true;break;}
    if(validated.length>=config.targetResults||stats.physicalChecks>=config.physicsBudget)break;
    if(validatedPlans.some(other=>other.layoutKey===candidate.layoutKey||candidate.descriptor.reduce((n,v,i)=>n+Math.abs(v-(other.descriptor[i]??0)),0)/candidate.descriptor.length<.012)){stats.diversitySkipped++;continue;}
    stats.phase='screening';stats.staticChecks++;stats.stage=`Independent static screening ${stats.staticChecks}/${choices.length}`;report();
    const actualStatic=candidate.screen.static?.passed?candidate.screen.static:staticCheck(candidate.instances,pool,settings);
    if(!actualStatic.passed){stats.staticRejected++;rejected.push({id:candidate.id,reason:'Independent static model rejected the provisional plan.',static:actualStatic});await tick();continue;}
    const allocated=allocatePhysicalIds(candidate.instances,pool,[],candidate.id);if(!allocated.passed){rejected.push({id:candidate.id,reason:allocated.errors.join(' ')});continue;}
    stats.phase='physics';stats.physicalChecks++;stats.stage=`Full physics ${stats.physicalChecks}/${config.physicsBudget}`;report();
    let validation;try{validation=await(hooks.validate??validateConstruction)(allocated.instances,pool,settings,progress=>{stats.stage=`Physics ${stats.physicalChecks}/${config.physicsBudget}: ${progress?.stage??progress}`;report();});}catch(error){rejected.push({id:candidate.id,reason:`Physical validation error: ${error.message}`});await tick();continue;}
    if(!completePhysicalProof(validation,config.count)){rejected.push({id:candidate.id,reason:validation?.status??'Incomplete physical validation',validation});continue;}
    const instances=validation.settled??allocated.instances,inventory=inventoryCheck(instances,pool),b=boundsOf(instances,pool);
    if(instances.length!==config.count||!inventory.passed||b.max.y>config.maxHeightMm||b.x>config.maxWidthMm||b.z>config.maxDepthMm){rejected.push({id:candidate.id,reason:'Settled exact count, inventory or workspace constraint failed.',validation});continue;}
    const key=constructionKey(instances,pool,{level:'geometry'});if(seen.has(key)){stats.duplicates++;continue;}seen.add(key);
    const novelty=noveltyOf(candidate.descriptor,plan.candidates,candidate.geometryKey),features=evolutionFeatures(instances,pool,{screen:candidate.screen,validation,novelty}),fitness=scoreEvolutionFitness(features,config.weights,{randomValue:candidate.genome.randomKey});
    const result={id:`evolution-${config.seed}-${candidate.id}`,name:`Evolved ${config.count}-piece construction ${validated.length+1}`,instances,validation,score:fitness.total,fitness,geometryKey:key,seed:config.seed,inventoryVersion:'2.0',evolution:{version:EVOLUTION_VERSION,generation:candidate.generation,parents:clone(candidate.genome.parents),origin:candidate.genome.origin,mutationCount:candidate.genome.mutationCount,genome:clone(candidate.genome),planningFitness:clone(candidate.fitness),bounded:true,globalOptimal:false},layoutKey:candidate.layoutKey};
    validated.push(result);validatedPlans.push(candidate);stats.validated=validated.length;stats.accepted=validated.length;stats.bestScore=Math.max(...validated.map(r=>r.score));report();await hooks.onResult?.(result);await tick();
  }
  const results=validated.sort((a,b)=>b.score-a.score||a.id.localeCompare(b.id)).slice(0,config.targetResults);
  stats.phase='complete';stats.accepted=results.length;stats.complete=!stats.cancelled&&plan.stats.complete;stats.partial=stats.cancelled||results.length<config.targetResults;stats.stage=stats.cancelled?'Evolution cancelled; validated results preserved':`Bounded evolution finished: ${results.length}/${config.targetResults} different builds`;report();
  return {results,stats,config,checkpoint:null,history:plan.history,rejected,planningRejections:plan.rejections,reason:stats.cancelled?'Cancelled; completed physical proofs retained.':results.length<config.targetResults?'Requested result count was not reached within the explicit evolutionary and physics budgets. This is not proof of impossibility.':'Completed the configured bounded search; no global optimum or exhaustive completeness is claimed.'};
}
