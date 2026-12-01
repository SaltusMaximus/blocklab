import {INVENTORY_COLORS} from './inventory.js';
import {constructionKey} from './uniqueness.js';

const VERSION='color-csp-2.0';
const clone=value=>structuredClone(value);
const tick=()=>new Promise(resolve=>setTimeout(resolve,0));
const catalogRows=catalog=>Array.isArray(catalog)?catalog:Object.values(catalog||{});
const unique=values=>[...new Set(values)];
const colorSet=new Set(INVENTORY_COLORS);
const stable=value=>value===undefined?'null':value===null||typeof value!=='object'?JSON.stringify(value):Array.isArray(value)?'['+value.map(stable).join(',')+']':'{'+Object.keys(value).sort().map(k=>JSON.stringify(k)+':'+stable(value[k])).join(',')+'}';
function hash(value){const text=stable(value);let a=2166136261,b=5381;for(let i=0;i<text.length;i++){a=Math.imul(a^text.charCodeAt(i),16777619);b=Math.imul(b,33)^text.charCodeAt(i);}return(a>>>0).toString(16)+'-'+(b>>>0).toString(16);}
function integer(value,label,fallback){if(value==null||value==='')return fallback;const n=Number(value);if(!Number.isSafeInteger(n)||n<0)throw new Error(`${label} must be a nonnegative integer.`);return n;}
function normalizeRule(rule={},label){
  if(typeof rule!=='object'||Array.isArray(rule))throw new Error(`${label} must be a constraint object.`);
  return {min:integer(rule.min,`${label} minimum`,0),max:integer(rule.max,`${label} maximum`,Number.MAX_SAFE_INTEGER),exact:integer(rule.exact,`${label} exact`,null),mandatory:!!rule.mandatory,excluded:!!rule.excluded};
}
export function largestRemainderCounts(ratios,n){
  if(!Number.isSafeInteger(n)||n<0)throw new Error('Ratio rounding needs an exact nonnegative total piece count.');
  const weights=INVENTORY_COLORS.map(color=>{const v=Number(ratios[color]??0);if(!Number.isFinite(v)||v<0)throw new Error(`Invalid ratio for ${color}.`);return v;});
  for(const key of Object.keys(ratios))if(!colorSet.has(key))throw new Error(`Unknown ratio color ${key}.`);
  const sum=weights.reduce((a,b)=>a+b,0);if(sum<=0)throw new Error('At least one color ratio must be positive.');
  const raw=weights.map(w=>n*w/sum),counts=raw.map(Math.floor),remaining=n-counts.reduce((a,b)=>a+b,0);
  const order=raw.map((v,i)=>({i,remainder:v-counts[i]})).sort((a,b)=>b.remainder-a.remainder||a.i-b.i);
  for(let i=0;i<remaining;i++)counts[order[i].i]++;
  return Object.fromEntries(INVENTORY_COLORS.map((c,i)=>[c,counts[i]]));
}
export function normalizeColorConfig(config={},n){
  const c={mode:'geometry',allowedColors:[...INVENTORY_COLORS],excludedColors:[],monochromeColor:'red',colorRules:{},cellRules:{},pattern:'none',sequence:[],lockedColors:{},positionColors:{},preferredColors:[],adjacency:'none',objective:'minChanges',objectiveColor:'red',limit:20,budget:100000,mirrorEquivalent:false,uniqueness:'color',patternStepMm:30,adjacencyToleranceMm:0.5,symmetryToleranceMm:0.1,rotationalOrder:4,...clone(config)};
  if(!['geometry','constrained','monochrome','multicolor','pattern'].includes(c.mode))throw new Error(`Unknown color mode ${c.mode}.`);
  for(const key of ['allowedColors','excludedColors','sequence','preferredColors']){
    if(!Array.isArray(c[key])||c[key].some(color=>!colorSet.has(color)))throw new Error(`${key} must contain only the four logical inventory colors.`);
    if(key!=='sequence')c[key]=unique(c[key]);
  }
  if(!colorSet.has(c.monochromeColor)||!colorSet.has(c.objectiveColor))throw new Error('Select a known monochrome/objective color.');
  c.allowedColors=c.allowedColors.filter(color=>!c.excludedColors.includes(color)&&(c.mode!=='monochrome'||color===c.monochromeColor));
  if(!c.sequence.length)c.sequence=c.allowedColors.length?[...c.allowedColors]:[...INVENTORY_COLORS];
  if(!['none','alternating','horizontal','vertical','gradient','sequence','checkerboard','mirror','rotational','contrast','functional'].includes(c.pattern))throw new Error(`Unknown color pattern ${c.pattern}.`);
  if(c.pattern==='alternating'&&unique(c.sequence.slice(0,2)).length<2)throw new Error('An alternating pattern requires two distinct sequence colors.');
  if(!['none','different','same'].includes(c.adjacency))throw new Error('Unknown color adjacency rule.');
  if(!['minChanges','balanced','diversity','symmetry','colorUse'].includes(c.objective))throw new Error('Unknown color optimization objective.');
  if(!['geometry','color','assembly'].includes(c.uniqueness))throw new Error('Unknown color uniqueness level.');
  c.limit=integer(c.limit,'Color page size',20);c.budget=integer(c.budget,'Color search budget',100000);
  if(c.limit<1||c.limit>10000||c.budget<1||c.budget>10000000)throw new Error('Color page size must be 1–10,000 and node budget 1–10,000,000.');
  for(const key of ['patternStepMm','adjacencyToleranceMm','symmetryToleranceMm'])if(!Number.isFinite(Number(c[key]))||Number(c[key])<0||(key==='patternStepMm'&&Number(c[key])===0))throw new Error(`${key} must be finite and nonnegative.`);else c[key]=Number(c[key]);
  c.rotationalOrder=integer(c.rotationalOrder,'Rotational symmetry order',4);if(c.rotationalOrder<2||c.rotationalOrder>12)throw new Error('Rotational symmetry order must be 2–12.');
  const rules={};for(const color of INVENTORY_COLORS)rules[color]=normalizeRule(c.colorRules[color],`${color} count`);
  for(const color of Object.keys(c.colorRules))if(!colorSet.has(color))throw new Error(`Unknown constrained color ${color}.`);c.colorRules=rules;
  const cells={};for(const [id,row]of Object.entries(c.cellRules)){cells[id]={};for(const [color,rule]of Object.entries(row)){if(!colorSet.has(color))throw new Error(`Unknown cell color ${color}.`);cells[id][color]=normalizeRule(rule,`${id}/${color}`);}}c.cellRules=cells;
  if(c.ratios!=null){if(typeof c.ratios!=='object'||Array.isArray(c.ratios))throw new Error('Color ratios must be an object.');c.ratioCounts=n==null?null:largestRemainderCounts(c.ratios,n);if(n==null)largestRemainderCounts(c.ratios,1);}else c.ratioCounts=null;
  return c;
}
function conflict(list,code,message,details={}){list.push({code,message,...details});}
function ruleBounds(rule,capacity,label,conflicts,details={}){
  const r=rule||normalizeRule(),min=Math.max(r.min,r.mandatory?1:0,r.exact??0),max=Math.min(capacity,r.max,r.excluded?0:Number.MAX_SAFE_INTEGER,r.exact??Number.MAX_SAFE_INTEGER);
  if(r.exact!=null&&(r.exact<r.min||r.exact>r.max))conflict(conflicts,'contradictory-exact',`${label}: exact ${r.exact} conflicts with minimum ${r.min} / maximum ${r.max}.`,details);
  if(min>max)conflict(conflicts,'capacity-deficit',`${label}: requested at least ${min}, available/permitted ${max}; deficit ${min-max}.`,{...details,requested:min,available:max,deficit:min-max,suggestedChange:{maximumFeasible:max}});
  return {min,max};
}
/** Integer lower-bound circulation. Integral capacities make a successful witness an exact integer feasibility proof. */
function inventoryFlow(rows,globalBounds,n,counts){
  const source=0,sink=1,typeStart=2,colorStart=typeStart+rows.length,superSource=colorStart+4,superSink=superSource+1,N=superSink+1;
  const graph=Array.from({length:N},()=>[]),balance=new Int32Array(N),cells=[];
  function edge(u,v,capacity){const a={to:v,capacity,reverse:graph[v].length,original:capacity},b={to:u,capacity:0,reverse:graph[u].length,original:0};graph[u].push(a);graph[v].push(b);return a;}
  function lowerEdge(u,v,lo,hi){if(lo>hi)return null;balance[u]-=lo;balance[v]+=lo;const e=edge(u,v,hi-lo);return {edge:e,lo};}
  for(let i=0;i<rows.length;i++){
    const row=rows[i],fixed=counts?(counts[row.id]??0):undefined;if(!lowerEdge(source,typeStart+i,fixed??row.minimum??0,fixed??row.capacity))return {passed:false};
    for(let j=0;j<4;j++){const bounds=row.bounds[INVENTORY_COLORS[j]],e=lowerEdge(typeStart+i,colorStart+j,bounds.min,bounds.max);if(!e)return {passed:false};cells.push({type:row.id,color:INVENTORY_COLORS[j],...e});}
  }
  for(let j=0;j<4;j++){const b=globalBounds[INVENTORY_COLORS[j]];if(!lowerEdge(colorStart+j,sink,b.min,b.max))return {passed:false};}
  lowerEdge(sink,source,n,n);let demand=0;
  for(let i=0;i<superSource;i++)if(balance[i]>0){edge(superSource,i,balance[i]);demand+=balance[i];}else if(balance[i]<0)edge(i,superSink,-balance[i]);
  let flow=0;
  while(true){
    const level=new Int32Array(N).fill(-1),queue=[superSource];level[superSource]=0;for(let k=0;k<queue.length;k++)for(const e of graph[queue[k]])if(e.capacity>0&&level[e.to]<0){level[e.to]=level[queue[k]]+1;queue.push(e.to);}
    if(level[superSink]<0)break;const cursor=new Int32Array(N);
    const augment=(u,amount)=>{if(u===superSink)return amount;for(;cursor[u]<graph[u].length;cursor[u]++){const e=graph[u][cursor[u]];if(e.capacity>0&&level[e.to]===level[u]+1){const pushed=augment(e.to,Math.min(amount,e.capacity));if(pushed){e.capacity-=pushed;graph[e.to][e.reverse].capacity+=pushed;return pushed;}}}return 0;};
    let pushed;while((pushed=augment(superSource,Number.MAX_SAFE_INTEGER))>0)flow+=pushed;
  }
  return {passed:flow===demand,flow,demand,witness:Object.fromEntries(cells.map(c=>[`${c.type}/${c.color}`,c.lo+c.edge.original-c.edge.capacity]))};
}
function baseProblem(instancesOrCount,catalog,config){
  const fixed=Array.isArray(instancesOrCount),instances=fixed?clone(instancesOrCount):null,n=fixed?instances.length:Number(instancesOrCount),conflicts=[];
  if(!Number.isSafeInteger(n)||n<0||n>10000)throw new Error('Color feasibility needs an exact count from 0 to 10,000.');
  const c=normalizeColorConfig(config,n),types=catalogRows(catalog),typeIds=new Set(types.map(t=>t.id)),counts={};
  if(typeIds.size!==types.length)conflict(conflicts,'duplicate-type','Inventory geometry identifiers must be unique.');
  for(const id of Object.keys(c.cellRules))if(!typeIds.has(id))conflict(conflicts,'unknown-type',`Color constraints reference unknown geometry ${id}.`,{type:id});
  for(const id of Object.keys(c.typeRules||{}))if(!typeIds.has(id))conflict(conflicts,'unknown-type',`Geometry constraints reference unknown geometry ${id}.`,{type:id});
  if(c.allowedTypes!=null&&(!Array.isArray(c.allowedTypes)||c.allowedTypes.some(id=>!typeIds.has(id))))conflict(conflicts,'unknown-type','Allowed geometry types must reference configured inventory geometries.');
  if(fixed){const ids=new Set();for(const p of instances){if(!p.id||ids.has(p.id))conflict(conflicts,'duplicate-position','Every colored position needs a unique instance ID.');ids.add(p.id);if(!typeIds.has(p.type))conflict(conflicts,'unknown-type',`Unknown geometry ${p.type}.`,{type:p.type});counts[p.type]=(counts[p.type]||0)+1;}}
  const rows=types.map(t=>{
    const physical=integer(t.quantity,`${t.id} inventory quantity`,0),bounds={},stock={};
    for(const color of INVENTORY_COLORS){
      let available=t.colorInventory?.[color];
      if(available==null){if(c.legacyUnknownColors)available=physical;else{available=0;conflict(conflicts,'unknown-stock',`${t.id}/${color} has no explicit physical stock; configure its inventory before solving.`,{type:t.id,color});}}
      available=integer(available,`${t.id}/${color} stock`,0);
      if(t.colorEnabled?.[color]!=null)available=Math.min(available,integer(t.colorEnabled[color],`${t.id}/${color} enabled stock`,0));
      if(t.enabled===false||(Array.isArray(c.allowedTypes)&&!c.allowedTypes.includes(t.id))||!c.allowedColors.includes(color)||(Array.isArray(t.colors)&&!t.colors.includes(color)))available=0;
      stock[color]=available;bounds[color]=ruleBounds(c.cellRules[t.id]?.[color],available,`${t.id} ${color}`,conflicts,{type:t.id,color});
    }
    const typeBounds=ruleBounds(normalizeRule(c.typeRules?.[t.id],`${t.id} geometry`),Math.min(physical,Object.values(stock).reduce((a,b)=>a+b,0)),`${t.id} geometry`,conflicts,{type:t.id});
    const capacity=typeBounds.max;
    if(fixed&&(counts[t.id]||0)>capacity)conflict(conflicts,'geometry-deficit',`${t.id}: requested ${counts[t.id]}, available in permitted colors ${capacity}; deficit ${counts[t.id]-capacity}.`,{type:t.id,requested:counts[t.id],available:capacity,deficit:counts[t.id]-capacity});
    if(fixed&&(counts[t.id]||0)<typeBounds.min)conflict(conflicts,'geometry-minimum',`${t.id}: required at least ${typeBounds.min}, selected ${counts[t.id]||0}.`,{type:t.id,requested:typeBounds.min,available:counts[t.id]||0,deficit:typeBounds.min-(counts[t.id]||0)});
    return {id:t.id,type:t,capacity,minimum:typeBounds.min,bounds,stock};
  });
  const globalBounds={};
  for(const color of INVENTORY_COLORS){
    const capacity=rows.reduce((v,r)=>v+Math.min(r.bounds[color].max,fixed?(counts[r.id]||0):r.capacity),0),rule=c.colorRules[color];
    globalBounds[color]=ruleBounds(rule,capacity,`${color} total`,conflicts,{color});
    if(c.ratioCounts){const ratio=c.ratioCounts[color],b=globalBounds[color];if(ratio<b.min||ratio>b.max)conflict(conflicts,'ratio-conflict',`${color}: rounded ratio requires exactly ${ratio}, conflicting with permitted ${b.min}–${b.max}. Exact quantities are unchanged.`,{color,requested:ratio,available:b.max});globalBounds[color]={min:Math.max(b.min,ratio),max:Math.min(b.max,ratio)};}
  }
  const total=rows.reduce((a,r)=>a+r.capacity,0),min=Object.values(globalBounds).reduce((a,b)=>a+b.min,0),max=Object.values(globalBounds).reduce((a,b)=>a+b.max,0);
  if(n>total)conflict(conflicts,'total-deficit',`Requested ${n} pieces, but only ${total} are enabled in permitted colors; deficit ${n-total}.`,{requested:n,available:total,deficit:n-total});
  if(min>n||max<n)conflict(conflicts,'total-color-conflict',`Color requirements permit totals ${min}–${max}; the requested total is ${n}.`,{requested:n,minimum:min,maximum:max});
  const flow=conflicts.length?{passed:false}:inventoryFlow(rows,globalBounds,n,fixed?counts:null);
  if(!conflicts.length&&!flow.passed)conflict(conflicts,'integer-flow-infeasible','No integer assignment satisfies the geometry totals, global colors and geometry-color minima/maxima simultaneously.');
  return {fixed,instances,n,c,types,rows,counts,globalBounds,conflicts,flow};
}
function extents(instance,type){const q=instance.rotation||{x:0,y:0,z:0,w:1},n=Math.hypot(q.x,q.y,q.z,q.w)||1,x=q.x/n,y=q.y/n,z=q.z/n,w=q.w/n,d=type.dimensions||{x:0,y:0,z:0};return{x:Math.abs(1-2*(y*y+z*z))*d.x+Math.abs(2*(x*y-z*w))*d.y+Math.abs(2*(x*z+y*w))*d.z,y:Math.abs(2*(x*y+z*w))*d.x+Math.abs(1-2*(x*x+z*z))*d.y+Math.abs(2*(y*z-x*w))*d.z,z:Math.abs(2*(x*z-y*w))*d.x+Math.abs(2*(y*z+x*w))*d.y+Math.abs(1-2*(x*x+y*y))*d.z};}
function adjacencyPairs(instances,types,c){
  const byId=Object.fromEntries(types.map(t=>[t.id,t])),pairs=[];
  if(Array.isArray(c.adjacencyEdges)){const lookup=new Map(instances.map((p,i)=>[p.id,i]));for(const edge of c.adjacencyEdges){if(!Array.isArray(edge)||edge.length!==2||!lookup.has(edge[0])||!lookup.has(edge[1]))throw new Error('Explicit adjacency edges must reference two existing instance IDs.');if(edge[0]!==edge[1])pairs.push([lookup.get(edge[0]),lookup.get(edge[1])]);}return pairs;}
  const size=instances.map(p=>extents(p,byId[p.type]));
  for(let i=0;i<instances.length;i++)for(let j=i+1;j<instances.length;j++){
    const gaps=['x','y','z'].map(k=>Math.abs(instances[i].position[k]-instances[j].position[k])-(size[i][k]+size[j][k])/2);
    if(gaps.every(v=>v<=c.adjacencyToleranceMm)&&gaps.some(v=>v>=-c.adjacencyToleranceMm))pairs.push([i,j]);
  }
  return pairs;
}
function symmetryPairs(instances,c,pattern,conflicts){
  if(!instances.length)return [];
  const cx=(Math.min(...instances.map(p=>p.position.x))+Math.max(...instances.map(p=>p.position.x)))/2,cz=(Math.min(...instances.map(p=>p.position.z))+Math.max(...instances.map(p=>p.position.z)))/2,pairs=[];
  for(let i=0;i<instances.length;i++){
    const p=instances[i].position,angle=pattern==='rotational'?2*Math.PI/c.rotationalOrder:0,x=pattern==='mirror'?2*cx-p.x:cx+Math.cos(angle)*(p.x-cx)+Math.sin(angle)*(p.z-cz),z=pattern==='mirror'?p.z:cz-Math.sin(angle)*(p.x-cx)+Math.cos(angle)*(p.z-cz);
    const matches=instances.map((other,j)=>({j,d:Math.hypot(other.position.x-x,other.position.y-p.y,other.position.z-z)})).filter(v=>v.d<=c.symmetryToleranceMm).sort((a,b)=>a.d-b.d||a.j-b.j);
    if(!matches.length)conflict(conflicts,'missing-symmetry-position',`${instances[i].id} has no ${pattern} counterpart within ${c.symmetryToleranceMm} mm.`,{instanceId:instances[i].id});else pairs.push([i,matches[0].j]);
  }
  return pairs;
}
function inferredRole(instance,type){if(instance.role)return String(instance.role);if(['arch','triangle','semicircle'].includes(type.kind))return 'accent';const d=type.dimensions;if(type.kind==='box'&&d.x>1.7*d.y)return 'beam';return 'support';}
function prepareCsp(base){
  const {instances,c,rows,conflicts}=base;if(!base.fixed)throw new Error('Position-dependent assignment needs actual instances.');
  const ids=new Set(instances.map(p=>p.id)),byType=Object.fromEntries(rows.map(r=>[r.id,r]));
  for(const field of ['lockedColors','positionColors'])for(const id of Object.keys(c[field]||{}))if(!ids.has(id))conflict(conflicts,'unknown-position',`${field} references unknown instance ${id}.`,{instanceId:id});
  for(const p of instances)if(!p.position||!['x','y','z'].every(k=>Number.isFinite(p.position[k])))conflict(conflicts,'invalid-position',`Invalid coordinates at ${p.id}.`,{instanceId:p.id});
  if(conflicts.length)return null;
  const sorted=instances.map((_,i)=>i).sort((i,j)=>instances[i].position.y-instances[j].position.y||instances[i].position.x-instances[j].position.x||instances[i].position.z-instances[j].position.z||instances[i].type.localeCompare(instances[j].type)||i-j),rank=new Map(sorted.map((v,i)=>[v,i]));
  const band=(axis,index)=>{const tolerance=Math.max(c.symmetryToleranceMm,1e-8),coordinate=p=>Math.round(p.position[axis]/tolerance),values=unique(instances.map(coordinate)).sort((a,b)=>a-b);return values.indexOf(coordinate(instances[index]));};
  const roles=unique(instances.map(p=>inferredRole(p,byType[p.type].type))).sort();
  const domains=instances.map((p,i)=>{
    let domain=c.allowedColors.filter(color=>byType[p.type].bounds[color].max>0);
    const restriction=c.positionColors?.[p.id];if(restriction!=null){if(!Array.isArray(restriction)||restriction.some(color=>!colorSet.has(color)))throw new Error(`Position restrictions for ${p.id} must be a color list.`);domain=domain.filter(color=>restriction.includes(color));}
    const locked=c.lockedColors?.[p.id];if(locked!=null){if(!colorSet.has(locked))throw new Error(`Unknown locked color at ${p.id}.`);domain=domain.filter(color=>color===locked);}
    let forced;
    const pattern=c.pattern;
    if(pattern==='alternating')forced=c.sequence[rank.get(i)%Math.min(2,c.sequence.length)];
    if(pattern==='sequence')forced=c.sequence[rank.get(i)%c.sequence.length];
    if(pattern==='horizontal')forced=c.sequence[band('y',i)%c.sequence.length];
    if(pattern==='vertical')forced=c.sequence[band('x',i)%c.sequence.length];
    if(pattern==='gradient')forced=c.sequence[Math.min(c.sequence.length-1,Math.floor(rank.get(i)*c.sequence.length/Math.max(1,instances.length)))];
    if(pattern==='checkerboard')forced=c.sequence[(band('x',i)+band('y',i)+band('z',i))%c.sequence.length];
    if(pattern==='contrast'){const role=inferredRole(p,byType[p.type].type);forced=c.sequence[({beam:0,support:1,accent:2}[role]??roles.indexOf(role))%c.sequence.length];}
    if(pattern==='functional')forced=c.sequence[roles.indexOf(inferredRole(p,byType[p.type].type))%c.sequence.length];
    if(forced!=null)domain=domain.filter(color=>color===forced);
    if(!domain.length)conflict(conflicts,'empty-position-domain',`${p.id} (${p.type}) has no color satisfying stock, restrictions, lock and pattern simultaneously.`,{instanceId:p.id,type:p.type,lockedColor:locked,patternColor:forced});
    return domain;
  });
  const parent=instances.map((_,i)=>i),find=i=>parent[i]===i?i:(parent[i]=find(parent[i])),unite=(i,j)=>{const a=find(i),b=find(j);if(a!==b)parent[Math.max(a,b)]=Math.min(a,b);};
  const adj=c.adjacency==='none'?[]:adjacencyPairs(instances,base.types,c),sym=['mirror','rotational'].includes(c.pattern)?symmetryPairs(instances,c,c.pattern,conflicts):[];
  for(const [a,b]of sym)unite(a,b);if(c.adjacency==='same')for(const [a,b]of adj)unite(a,b);
  const grouped=new Map();instances.forEach((_,i)=>{const root=find(i);if(!grouped.has(root))grouped.set(root,[]);grouped.get(root).push(i);});
  const groups=[...grouped.values()].map(members=>({members,domain:c.allowedColors.filter(color=>members.every(i=>domains[i].includes(color))),types:members.reduce((o,i)=>(o[instances[i].type]=(o[instances[i].type]||0)+1,o),{}),neighbors:[],size:members.length}));
  const memberGroup=new Map();groups.forEach((g,i)=>g.members.forEach(m=>memberGroup.set(m,i)));
  if(c.adjacency==='different')for(const [a,b]of adj){const i=memberGroup.get(a),j=memberGroup.get(b);if(i===j)conflict(conflicts,'symmetry-adjacency-conflict','A same-color symmetry group contains positions required to have different adjacent colors.',{instances:[instances[a].id,instances[b].id]});else{groups[i].neighbors.push(j);groups[j].neighbors.push(i);}}
  groups.forEach(g=>{g.neighbors=unique(g.neighbors);if(!g.domain.length)conflict(conflicts,'symmetry-domain-conflict',`No shared color is available for symmetry group ${g.members.map(i=>instances[i].id).join(', ')}.`);});
  if(conflicts.length)return null;
  const order=groups.map((_,i)=>i).sort((a,b)=>groups[a].domain.length-groups[b].domain.length||groups[b].size-groups[a].size||groups[b].neighbors.length-groups[a].neighbors.length||Math.min(...groups[a].members)-Math.min(...groups[b].members));
  const oldToNew=new Map(order.map((old,i)=>[old,i])),ordered=order.map(old=>({...groups[old],neighbors:groups[old].neighbors.map(i=>oldToNew.get(i))}));
  const resources=[],resourceIndex=new Map();
  for(const color of INVENTORY_COLORS){resourceIndex.set(color,resources.length);resources.push({key:color,...base.globalBounds[color]});}
  for(const row of rows)for(const color of INVENTORY_COLORS){resourceIndex.set(`${row.id}/${color}`,resources.length);resources.push({key:`${row.id}/${color}`,...row.bounds[color]});}
  for(const g of ordered){g.contributions={};for(const color of g.domain)g.contributions[color]=[[resourceIndex.get(color),g.size],...Object.entries(g.types).map(([type,n])=>[resourceIndex.get(`${type}/${color}`),n])];g.domain.sort((a,b)=>{
      const matches=color=>g.members.filter(i=>instances[i].color===color).length,preferred=color=>{const j=c.preferredColors.indexOf(color);return j<0?100:j;};
      return (c.objective==='minChanges'?matches(b)-matches(a):c.objective==='colorUse'?Number(b===c.objectiveColor)-Number(a===c.objectiveColor):0)||preferred(a)-preferred(b)||INVENTORY_COLORS.indexOf(a)-INVENTORY_COLORS.indexOf(b);
    });}
  const fingerprintConfig={...c};delete fingerprintConfig.checkpoint;delete fingerprintConfig.limit;delete fingerprintConfig.budget;
  return {...base,groups:ordered,resources,resourceIndex,fingerprint:hash({instances:instances.map(p=>({id:p.id,type:p.type,color:p.color,position:p.position,rotation:p.rotation,role:p.role})),rows:rows.map(r=>({id:r.id,capacity:r.capacity,minimum:r.minimum,bounds:r.bounds})),config:fingerprintConfig})};
}
function suggestionsFor(conflicts){return conflicts.slice(0,12).map(c=>c.deficit>0?{message:`Reduce ${c.type?c.type+' ':''}${c.color||'piece'} requirement by at least ${c.deficit}, or explicitly change the enabled inventory.`,type:c.type,color:c.color,deficit:c.deficit,applied:false}:{message:`Review constraint: ${c.message}`,applied:false});}
function prepare(instancesOrCount,catalog,config){try{const base=baseProblem(instancesOrCount,catalog,config);if(base.conflicts.length)return {base,problem:null};return {base,problem:base.fixed?prepareCsp(base):null};}catch(error){return {base:{conflicts:[{code:'invalid-configuration',message:error.message}],c:{ratioCounts:null}},problem:null};}}
function makeCursor(problem,checkpoint){
  if(checkpoint){
    if(checkpoint.version!==VERSION||checkpoint.fingerprint!==problem.fingerprint)throw new Error('Color checkpoint does not match the current geometry, stock or constraints.');
    const cursor=clone(checkpoint);if(cursor.finished!==false||!Number.isInteger(cursor.depth)||cursor.depth<0||cursor.depth>problem.groups.length||!Array.isArray(cursor.assignment)||cursor.assignment.length!==problem.groups.length||!Array.isArray(cursor.next)||cursor.next.length!==problem.groups.length+1||!Array.isArray(cursor.seen)||cursor.seen.some(k=>typeof k!=='string')||!cursor.stats||Object.values(cursor.stats).some(v=>!Number.isSafeInteger(v)||v<0))throw new Error('Malformed color checkpoint.');
    if(cursor.next.some((v,i)=>!Number.isInteger(v)||v<0||v>(problem.groups[i]?.domain.length??0)))throw new Error('Malformed color checkpoint branch cursor.');
    cursor.used=new Float64Array(problem.resources.length);cursor.seenSet=new Set(cursor.seen);
    for(let i=0;i<cursor.depth;i++){const color=cursor.assignment[i],g=problem.groups[i];if(!g.domain.includes(color)||g.domain[cursor.next[i]-1]!==color||!canAssign(problem,cursor,i,color))throw new Error('Malformed color checkpoint assignment.');for(const [r,n]of g.contributions[color])cursor.used[r]+=n;}
    if(cursor.assignment.slice(cursor.depth).some(v=>v!==null))throw new Error('Malformed color checkpoint trailing assignments.');
    return cursor;
  }
  return {version:VERSION,fingerprint:problem.fingerprint,depth:0,assignment:Array(problem.groups.length).fill(null),next:Array(problem.groups.length+1).fill(0),used:new Float64Array(problem.resources.length),seen:[],seenSet:new Set(),finished:false,stats:{nodes:0,feasibleAssignments:0,uniqueAssignments:0,duplicates:0,pruned:0}};
}
function serializeCursor(cursor){const {used,seenSet,...json}=cursor;return {...clone(json),seen:[...seenSet]};}
function canAssign(problem,cursor,index,color){
  const group=problem.groups[index];
  if(group.neighbors.some(j=>j<index&&cursor.assignment[j]===color))return false;
  return group.contributions[color].every(([r,n])=>cursor.used[r]+n<=problem.resources[r].max);
}
function apply(problem,cursor,index,color,sign){for(const [r,n]of problem.groups[index].contributions[color])cursor.used[r]+=n*sign;cursor.assignment[index]=sign>0?color:null;}
function canReachMinima(problem,cursor,from){
  for(let r=0;r<problem.resources.length;r++){
    const requirement=problem.resources[r];if(cursor.used[r]>=requirement.min)continue;
    let possible=cursor.used[r];
    for(let i=from;i<problem.groups.length&&possible<requirement.min;i++){
      const g=problem.groups[i];let most=0;for(const color of g.domain)if(!g.neighbors.some(j=>j<from&&cursor.assignment[j]===color))most=Math.max(most,g.contributions[color].find(([k])=>k===r)?.[1]||0);possible+=most;
    }
    if(possible<requirement.min)return false;
  }
  return true;
}
function assignmentInstances(problem,cursor){const instances=clone(problem.instances);problem.groups.forEach((g,i)=>g.members.forEach(m=>{instances[m].color=cursor.assignment[i];delete instances[m].physicalId;}));return instances;}
export function scoreColorAssignment(instances,catalog,config={}){
  const c=normalizeColorConfig(config,instances.length),counts=Object.fromEntries(INVENTORY_COLORS.map(color=>[color,instances.filter(p=>p.color===color).length])),changes=instances.reduce((n,p,i)=>n+Number(p.color!==(c.originalColors?.[p.id]??config.originalInstances?.[i]?.color??p.color)),0),distinct=Object.values(counts).filter(n=>n>0).length,mean=instances.length/Math.max(1,c.allowedColors.length),imbalance=c.allowedColors.reduce((n,color)=>n+(counts[color]-mean)**2,0);
  const mirrorPairs=symmetryPairs(instances,c,'mirror',[]),matching=mirrorPairs.filter(([a,b])=>instances[a].color===instances[b].color).length,symmetry=mirrorPairs.length?matching/mirrorPairs.length:0;
  const components={changes,distinctColors:distinct,imbalance,mirrorAgreement:symmetry,colorUse:counts[c.objectiveColor]||0,counts};
  const value={minChanges:-changes,balanced:-imbalance,diversity:distinct,symmetry,colorUse:counts[c.objectiveColor]||0}[c.objective];
  return {objective:c.objective,value,components,optimal:false,scope:'Score of this assignment; no global optimality claim.'};
}
function nextAssignment(problem,cursor,allowNode=true){
  while(!cursor.finished){
    if(cursor.depth===problem.groups.length){
      if(problem.resources.some((r,i)=>cursor.used[i]<r.min)){cursor.stats.pruned++;}else{
        const instances=assignmentInstances(problem,cursor);cursor.stats.feasibleAssignments++;
        const key=constructionKey(instances,problem.types,{level:problem.c.uniqueness==='geometry'?'color':problem.c.uniqueness,steps:problem.c.steps,mirrorEquivalent:problem.c.mirrorEquivalent});
        const isNew=!cursor.seenSet.has(key);
        if(isNew){cursor.seenSet.add(key);cursor.stats.uniqueAssignments++;}else cursor.stats.duplicates++;
        if(!problem.groups.length)cursor.finished=true;else{cursor.depth--;apply(problem,cursor,cursor.depth,cursor.assignment[cursor.depth],-1);}
        if(isNew){const originalColors=Object.fromEntries(problem.instances.map(p=>[p.id,p.color]));return {kind:'result',result:{instances,key,score:scoreColorAssignment(instances,problem.types,{...problem.c,originalColors})}};}
        continue;
      }
      if(!problem.groups.length){cursor.finished=true;break;}cursor.depth--;apply(problem,cursor,cursor.depth,cursor.assignment[cursor.depth],-1);continue;
    }
    const index=cursor.depth,g=problem.groups[index];
    if(cursor.next[index]>=g.domain.length){cursor.next[index]=0;if(index===0){cursor.finished=true;break;}cursor.depth--;apply(problem,cursor,cursor.depth,cursor.assignment[cursor.depth],-1);continue;}
    if(!allowNode)return {kind:'budget'};
    const color=g.domain[cursor.next[index]++];cursor.stats.nodes++;
    if(!canAssign(problem,cursor,index,color)){cursor.stats.pruned++;return {kind:'node'};}
    apply(problem,cursor,index,color,1);
    if(!canReachMinima(problem,cursor,index+1)){apply(problem,cursor,index,color,-1);cursor.stats.pruned++;return {kind:'node'};}
    cursor.depth++;cursor.next[cursor.depth]=0;return {kind:'node'};
  }
  return {kind:'done'};
}
function decision(problem,budget,hooks={}){
  const cursor=makeCursor(problem);let start=cursor.stats.nodes;
  while(!cursor.finished){if(hooks.isCancelled?.())return {passed:false,complete:false,reason:'cancelled',cursor};const event=nextAssignment(problem,cursor,cursor.stats.nodes-start<budget);if(event.kind==='result')return {passed:true,complete:true,reason:'feasible-witness',instances:event.result.instances,score:event.result.score,cursor};if(event.kind==='budget')break;}
  return {passed:false,complete:cursor.finished,reason:cursor.finished?'infeasible-proven':'budget-exhausted',cursor};
}
export function analyzeColorFeasibility(instancesOrCount,catalog,config={}){
  const {base,problem}=prepare(instancesOrCount,catalog,config),conflicts=base.conflicts;
  if(conflicts.length)return {passed:false,complete:true,errors:conflicts.map(c=>c.message),conflicts,suggestions:suggestionsFor(conflicts),ratioCounts:base.c.ratioCounts??null,scope:'Exact inventory and color constraints; physical feasibility is separate.'};
  if(!base.fixed){const positionsNeeded=base.c.pattern!=='none'||base.c.adjacency!=='none'||Object.keys(base.c.lockedColors||{}).length>0||Object.keys(base.c.positionColors||{}).length>0;return {passed:true,complete:!positionsNeeded,errors:[],conflicts:[],suggestions:[],ratioCounts:base.c.ratioCounts,countsWitness:base.flow.witness,scope:positionsNeeded?'Aggregate integer inventory flow passed; position-dependent constraints await a geometric candidate.':'Exact integer geometry/color inventory flow is feasible; no physical feasibility is implied.'};}
  const found=decision(problem,Math.min(base.c.budget,base.c.feasibilityBudget??25000));
  if(!found.passed&&found.complete)conflict(conflicts,'assignment-infeasible','All assignments in the finite position/color domain were eliminated; the requested stock, locks, pattern, symmetry or adjacency constraints are incompatible.');
  return {passed:found.passed||!found.complete,complete:found.complete,errors:conflicts.map(c=>c.message),conflicts,suggestions:suggestionsFor(conflicts),ratioCounts:base.c.ratioCounts,reason:found.reason,stats:found.cursor.stats,scope:found.passed?'An exact feasible assignment was found. This is inventory feasibility only.':found.complete?'Finite color assignment domain exhausted.':'No contradiction proved, but the bounded assignment check reached its node limit.'};
}
export function assignColors(instances,catalog,config={},hooks={}){
  const {base,problem}=prepare(instances,catalog,config),conflicts=base.conflicts;
  if(conflicts.length)return {passed:false,instances:clone(instances),complete:true,reason:'constraints-infeasible',conflicts,suggestions:suggestionsFor(conflicts),stats:{nodes:0},score:null,ratioCounts:base.c.ratioCounts??null};
  const result=decision(problem,base.c.budget,hooks);
  if(!result.passed&&result.complete)conflict(conflicts,'assignment-infeasible','The finite color assignment domain is exhausted: no assignment satisfies every hard constraint.');
  return {passed:result.passed,instances:result.instances||clone(instances),complete:result.complete,reason:result.reason,conflicts,suggestions:suggestionsFor(conflicts),stats:{...result.cursor.stats,enumerationComplete:result.cursor.finished},score:result.score||null,ratioCounts:base.c.ratioCounts};
}
export async function enumerateColorAssignments(instances,catalog,config={},hooks={}){
  const {base,problem}=prepare(instances,catalog,config),results=[];
  if(base.conflicts.length)return {results,stats:{nodes:0,uniqueAssignments:0},complete:true,checkpoint:null,reason:'constraints-infeasible',conflicts:base.conflicts,suggestions:suggestionsFor(base.conflicts),ratioCounts:base.c.ratioCounts??null};
  let cursor;
  try{cursor=makeCursor(problem,config.checkpoint);}catch(e){return {results,stats:{nodes:0},complete:false,checkpoint:null,reason:'invalid-checkpoint',conflicts:[{code:'invalid-checkpoint',message:e.message}]};}
  const startNodes=cursor.stats.nodes,started=Date.now();let reason='exhausted',iterations=0;
  while(!cursor.finished){
    if(hooks.isCancelled?.()){reason='cancelled';break;}
    while(hooks.isPaused?.()){if(hooks.isCancelled?.())break;await new Promise(resolve=>setTimeout(resolve,20));}
    if(hooks.isCancelled?.()){reason='cancelled';break;}
    const event=nextAssignment(problem,cursor,cursor.stats.nodes-startNodes<base.c.budget);
    if(event.kind==='budget'){reason='budget-exhausted';break;}
    if(event.kind==='result'){results.push(event.result);await hooks.onResult?.(event.result);if(results.length>=base.c.limit){reason='page-limit';break;}}
    if(++iterations%100===0){hooks.onProgress?.({...cursor.stats,pageResults:results.length,elapsedMs:Date.now()-started,stage:'Color assignment'});await tick();}
  }
  if(cursor.finished)reason=cursor.stats.uniqueAssignments?'exhausted':'infeasible-proven';
  const stats={...cursor.stats,pageNodes:cursor.stats.nodes-startNodes,pageResults:results.length,elapsedMs:Date.now()-started,exhaustiveDomain:'Fixed positions and orientations; selected color domains, hard constraints and quarter-turn symmetry equivalence.'};
  hooks.onProgress?.({...stats,complete:cursor.finished,stage:'Color assignment'});
  return {results,stats,complete:cursor.finished,checkpoint:cursor.finished?null:serializeCursor(cursor),reason,conflicts:[],suggestions:[],ratioCounts:base.c.ratioCounts};
}
