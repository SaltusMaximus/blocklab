import definition from './inventory.json' with {type:'json'};
import {pieceProperties} from './geometry.js';
import {DEFAULT_CATALOG} from './catalog.js';

const clone=v=>structuredClone(v),record=v=>v!==null&&typeof v==='object'&&!Array.isArray(v);
const sum=v=>Object.values(v).reduce((a,b)=>a+b,0);
const deepFreeze=v=>{for(const child of Object.values(v))if(record(child)||Array.isArray(child))deepFreeze(child);return Object.freeze(v)};
export const ORIGINAL_INVENTORY=deepFreeze(clone(definition));
export const INVENTORY_VERSION=definition.inventoryVersion;
export const INVENTORY_COLORS=Object.freeze([...definition.colors]);
const zero=()=>Object.fromEntries(INVENTORY_COLORS.map(c=>[c,0]));
const count=n=>Number.isSafeInteger(n)&&n>=0&&n<=100000;
const cells=t=>Object.fromEntries(INVENTORY_COLORS.map(c=>[c,t.colorInventory?.[c]??0]));
const enabledCell=(t,c)=>t.enabled===false||(Array.isArray(t.colors)&&!t.colors.includes(c))?0:(t.colorEnabled?.[c]??t.colorInventory?.[c]??0);
const hasStock=t=>record(t.colorInventory)&&INVENTORY_COLORS.every(c=>count(t.colorInventory[c]));
const idFor=(type,color,serial)=>`${type}-${color.toUpperCase()}-${String(serial).padStart(3,'0')}`;
const legacyCatalog=catalog=>catalog.some(t=>!hasStock(t));
function canonicalPhysicalId(type,color,id,stock){const prefix=`${type}-${color.toUpperCase()}-`;if(typeof id!=='string'||!id.startsWith(prefix))return false;const suffix=id.slice(prefix.length),serial=Number(suffix);return /^\d{3,}$/.test(suffix)&&Number.isSafeInteger(serial)&&serial>=1&&serial<=stock&&id===idFor(type,color,serial);}

export function validateInventory(catalog,{legacy=false}={}){
  const errors=[];if(!Array.isArray(catalog))return {passed:false,errors:['Inventory catalog must be an array.']};
  const ids=new Set();
  for(const t of catalog){
    if(!record(t)||typeof t.id!=='string'||!t.id.trim()||ids.has(t.id)){errors.push('Geometry IDs must be nonempty and unique.');continue}ids.add(t.id);
    if(!count(t.quantity))errors.push(`${t.id}: physical quantity must be a nonnegative safe integer ≤100000.`);
    if(!hasStock(t)){
      if(!legacy)errors.push(`${t.id}: all four explicit geometry-color stock counts are required.`);
      if(t.colorInventory!=null&&(!record(t.colorInventory)||Object.entries(t.colorInventory).some(([c,n])=>!INVENTORY_COLORS.includes(c)||!count(n))))errors.push(`${t.id}: malformed legacy color stock.`);
      continue;
    }
    if(Object.keys(t.colorInventory).some(c=>!INVENTORY_COLORS.includes(c)))errors.push(`${t.id}: unsupported physical color category.`);
    if(sum(cells(t))!==t.quantity)errors.push(`${t.id}: physical row total ${t.quantity} differs from color-cell sum ${sum(cells(t))}.`);
    if(t.colorEnabled!=null&&(!record(t.colorEnabled)||Object.keys(t.colorEnabled).some(c=>!INVENTORY_COLORS.includes(c))))errors.push(`${t.id}: malformed enabled color pool.`);
    for(const c of INVENTORY_COLORS){const n=t.colorEnabled?.[c]??t.colorInventory[c];if(!count(n)||n>t.colorInventory[c])errors.push(`${t.id} ${c}: enabled quantity must lie between 0 and physical stock ${t.colorInventory[c]}.`);}
    if(t.colors!=null&&(!Array.isArray(t.colors)||t.colors.some(c=>!INVENTORY_COLORS.includes(c))))errors.push(`${t.id}: unsupported enabled color.`);
    if(t.availablePhysicalIds!=null){
      if(!record(t.availablePhysicalIds))errors.push(`${t.id}: malformed physical availability list.`);
      else for(const c of INVENTORY_COLORS){const list=t.availablePhysicalIds[c],physical=t.physicalColorInventory?.[c]??t.colorInventory[c];if(list!=null&&(!Array.isArray(list)||new Set(list).size!==list.length||list.some(id=>!canonicalPhysicalId(t.id,c,id,physical))))errors.push(`${t.id} ${c}: available physical identities must be distinct existing pieces.`);}
    }
  }
  return {passed:errors.length===0,errors};
}

function requireInventory(catalog){const check=validateInventory(catalog);if(!check.passed)throw Error(check.errors.join(' '));}
export function inventoryTotals(catalog,{enabled=false}={}){
  requireInventory(catalog);const colors=zero(),geometry={};let categories=0;
  for(const t of catalog){let n=0;for(const c of INVENTORY_COLORS){const value=enabled?enabledCell(t,c):t.colorInventory[c];colors[c]+=value;n+=value;if(value>0)categories++;}geometry[t.id]=n;}
  return {totalPieces:sum(colors),colors,geometry,categories,geometryTypes:Object.values(geometry).filter(n=>n>0).length};
}

function availableIds(t,color){
  if(Array.isArray(t.availablePhysicalIds?.[color])){
    const stock=t.physicalColorInventory?.[color]??t.colorInventory[color],reserved=new Set(t.reservedPhysicalIds??[]),preferred=t.availablePhysicalIds[color],all=Array.from({length:stock},(_,i)=>idFor(t.id,color,i+1));
    return [...new Set([...preferred,...all])].filter(id=>canonicalPhysicalId(t.id,color,id,stock)&&!reserved.has(id)).slice(0,enabledCell(t,color));
  }
  return Array.from({length:enabledCell(t,color)},(_,i)=>idFor(t.id,color,i+1));
}
function validPhysicalId(t,color,id,{enabled=true}={}){
  const stock=t.physicalColorInventory?.[color]??t.colorInventory?.[color];
  if(!count(stock))return false;
  if(!canonicalPhysicalId(t.id,color,id,stock))return false;
  return !enabled||availableIds(t,color).includes(id);
}
export function inventoryCheck(instances,catalog,options={}){
  const legacy=options.legacy===true,enabled=options.enabled!==false,check=validateInventory(catalog,{legacy}),errors=[...check.errors],deficits=[],colors=zero(),used={totalPieces:0,geometry:{},colors,cells:{}};
  if(!Array.isArray(instances))return {passed:false,errors:[...errors,'Construction instances must be an array.'],used,colors,deficits};
  if(!Array.isArray(catalog))return {passed:false,errors,used,colors,deficits};
  const map=new Map(catalog.filter(record).map(t=>[t.id,t])),logicalIds=new Set(),physicalIds=new Set();
  const deficit=(scope,requested,available,extra={})=>{if(requested<=available)return;const d={scope,requested,available,deficit:requested-available,...extra};d.message=`Requested ${requested} ${extra.color?extra.color+' ':''}${extra.type??(scope==='total'?'pieces':scope+' pieces')}; available ${available}; deficit ${d.deficit}.`;deficits.push(d);errors.push(d.message)};
  for(const p of instances){
    if(!record(p)){errors.push('Malformed placed instance.');continue;}
    if(typeof p.id!=='string'||!p.id.trim()||logicalIds.has(p.id))errors.push(`Duplicate or missing instance ID: ${p.id??'(missing)'}.`);logicalIds.add(p.id);
    const t=map.get(p.type);if(!t){errors.push(`Unknown geometry ${p.type}.`);continue;}
    if(!INVENTORY_COLORS.includes(p.color)){errors.push(`Unknown color ${p.color} for ${p.id}.`);continue;}
    used.totalPieces++;used.geometry[p.type]=(used.geometry[p.type]??0)+1;colors[p.color]++;used.cells[p.type]??=zero();used.cells[p.type][p.color]++;
    if(p.physicalId!=null){if(physicalIds.has(p.physicalId))errors.push(`Physical piece ${p.physicalId} is assigned more than once.`);physicalIds.add(p.physicalId);if(hasStock(t)&&!validPhysicalId(t,p.color,p.physicalId,{enabled}))errors.push(`Physical piece ${p.physicalId} does not match an available ${p.type} ${p.color} piece.`);}
    if(enabled&&(t.enabled===false||Array.isArray(t.colors)&&!t.colors.includes(p.color)))errors.push(`${p.type} ${p.color} is excluded from the enabled pool.`);
  }
  let totalCapacity=0;const colorCap=zero();let allExplicit=true;
  for(const t of catalog){
    if(!record(t))continue;
    if(hasStock(t)){
      let row=0;for(const c of INVENTORY_COLORS){const capacity=enabled?enabledCell(t,c):t.colorInventory[c];row+=capacity;colorCap[c]+=capacity;deficit('cell',used.cells[t.id]?.[c]??0,capacity,{type:t.id,color:c});}
      totalCapacity+=row;deficit('geometry',used.geometry[t.id]??0,row,{type:t.id});
    }else if(legacy){allExplicit=false;totalCapacity+=count(t.quantity)?t.quantity:0;deficit('geometry',used.geometry[t.id]??0,t.quantity??0,{type:t.id});for(const c of INVENTORY_COLORS){const known=t.colorInventory?.[c];if(count(known))deficit('cell',used.cells[t.id]?.[c]??0,known,{type:t.id,color:c});}}
  }
  deficit('total',used.totalPieces,totalCapacity);
  if(allExplicit)for(const c of INVENTORY_COLORS)deficit('color',colors[c],colorCap[c],{color:c});
  return {passed:errors.length===0,errors:[...new Set(errors)],used,colors,deficits,inventoryVersion:legacy&&legacyCatalog(catalog)?'legacy-explicitly-permitted':INVENTORY_VERSION};
}

function normalizedProjects(projects){
  if(!Array.isArray(projects))throw Error('Simultaneous projects must be an array.');const ids=new Set();
  return projects.map((p,index)=>{const projectId=p?.projectId??p?.id??`project-${index+1}`;if(typeof projectId!=='string'||!projectId.trim()||ids.has(projectId))throw Error('Simultaneous project IDs must be nonempty and unique.');ids.add(projectId);if(!Array.isArray(p?.instances))throw Error(`${projectId}: missing construction instances.`);return {id:projectId,projectId,name:typeof p.name==='string'?p.name:projectId,instances:clone(p.instances)}});
}
function allocateProjects(catalog,projects){
  const errors=[];let normalized;
  try{requireInventory(catalog);normalized=normalizedProjects(projects)}catch(e){return {passed:false,errors:[e.message],allocations:[]};}
  for(const p of normalized){const local=inventoryCheck(p.instances,catalog);errors.push(...local.errors.map(e=>`${p.projectId}: ${e}`));}
  const aggregate=normalized.flatMap(p=>p.instances.map(i=>({...i,id:JSON.stringify([p.projectId,i.id])})));
  const combined=inventoryCheck(aggregate,catalog);errors.push(...combined.errors);
  if(errors.length)return {passed:false,errors:[...new Set(errors)],allocations:normalized};
  const reserved=new Set(aggregate.filter(p=>p.physicalId!=null).map(p=>p.physicalId)),byType=new Map(catalog.map(t=>[t.id,t]));
  // Reserve all explicit identities first, then fill unlabelled slots. This avoids
  // rejecting a feasible project because an earlier automatic choice took a later lock.
  for(const project of normalized)for(const p of project.instances){
    if(p.physicalId!=null)continue;const candidates=availableIds(byType.get(p.type),p.color),id=candidates.find(id=>!reserved.has(id));
    if(!id)errors.push(`No unallocated physical identity remains for ${p.type} ${p.color}.`);else{p.physicalId=id;reserved.add(id);}
  }
  return {passed:errors.length===0,errors,allocations:normalized};
}
export function allocatePhysicalIds(instances,catalog,reservations=[],projectId='active'){
  const result=allocateProjects(catalog,[...reservations,{id:projectId,name:projectId,instances}]);
  return {...result,instances:result.passed?result.allocations.at(-1).instances:clone(instances)};
}
function remainingFromAllocations(catalog,allocations){
  const placed=allocations.flatMap(p=>p.instances),reserved=new Set(placed.map(p=>p.physicalId));
  return catalog.map(t=>{const available=Object.fromEntries(INVENTORY_COLORS.map(c=>[c,enabledCell(t,c)-placed.filter(p=>p.type===t.id&&p.color===c).length]));if(Object.values(available).some(n=>n<0))throw Error('Reservation exceeds enabled inventory.');const identities=Object.fromEntries(INVENTORY_COLORS.map(c=>[c,availableIds(t,c).filter(id=>!reserved.has(id))]));return {...clone(t),quantity:sum(available),colorInventory:available,colorEnabled:{...available},inventoryScope:'effective',physicalQuantity:t.physicalQuantity??t.quantity,physicalColorInventory:clone(t.physicalColorInventory??t.colorInventory),physicalColorEnabled:clone(t.physicalColorEnabled??Object.fromEntries(INVENTORY_COLORS.map(c=>[c,enabledCell(t,c)]))),availablePhysicalIds:identities,reservedPhysicalIds:[...new Set([...(t.reservedPhysicalIds??[]),...placed.filter(p=>p.type===t.id).map(p=>p.physicalId)])]};});
}
export function effectiveCatalog(catalog,reservations=[]){
  const allocated=allocateProjects(catalog,reservations);if(!allocated.passed)throw Error(allocated.errors.join(' '));return remainingFromAllocations(catalog,allocated.allocations);
}
export function allocationSummary(catalog,projects){
  const result=allocateProjects(catalog,projects);
  if(!result.passed)return {...result,remainingCatalog:null,totals:null};
  const remainingCatalog=remainingFromAllocations(catalog,result.allocations),all=result.allocations.flatMap(p=>p.instances.map(i=>({...i,id:JSON.stringify([p.projectId,i.id])})));
  return {...result,remainingCatalog,totals:inventoryCheck(all,catalog).used,remainingTotals:inventoryTotals(remainingCatalog)};
}

export function physicalPieceRegister(catalog,settings={},allocations=[]){
  requireInventory(catalog);let projects;
  if(allocations.every(p=>Array.isArray(p?.instances)))projects=allocations;
  else{const groups=new Map();for(const p of allocations){const id=p.projectId??'active';if(!groups.has(id))groups.set(id,{id,instances:[]});groups.get(id).instances.push(p);}projects=[...groups.values()];}
  const result=allocateProjects(catalog,projects);if(!result.passed)throw Error(result.errors.join(' '));
  const assigned=new Map(result.allocations.flatMap(p=>p.instances.map(i=>[i.physicalId,{...i,projectId:p.projectId}]))),records=[];
  for(const t of catalog){const props=pieceProperties(t,settings.density??650);for(const color of INVENTORY_COLORS){const stock=t.physicalColorInventory?.[color]??t.colorInventory[color],enabled=new Set(availableIds(t,color));for(let serial=1;serial<=stock;serial++){
    const physicalId=idFor(t.id,color,serial),placed=assigned.get(physicalId),override=t.physicalOverrides?.[physicalId]??{};
    const dimensions={...t.dimensions,...override.dimensions},material={kind:'painted wood',densityKgM3:settings.density??650,friction:settings.friction??.45,tableFriction:settings.tableFriction??.4,restitution:settings.restitution??.02,...t.material,...override.material};
    const model=override.dimensions||override.material?.densityKgM3?pieceProperties({...t,dimensions},material.densityKgM3):props,massKg=override.massKg??(override.massGrams!=null?override.massGrams/1000:model.massKg);
    if(!Number.isFinite(massKg)||massKg<=0)throw Error(`${physicalId}: measured mass must be finite and positive.`);
    records.push({physicalId,type:t.id,color,geometryReference:t.geometryReference??t.id,dimensions:clone(dimensions),massKg,material,availability:placed?'allocated':enabled.has(physicalId)?'available':t.reservedPhysicalIds?.includes(physicalId)?'reserved':'disabled',enabled:enabled.has(physicalId),position:placed?clone(placed.position):null,rotation:placed?clone(placed.rotation):null,projectId:placed?.projectId??null,instanceId:placed?.id??null,physicalOverrides:record(override)&&Object.keys(override).length?clone(override):null});
  }}}
  return records;
}

export function exportInventory(catalog,metadata={}){
  requireInventory(catalog);const totals=inventoryTotals(catalog),inventory=Object.fromEntries(catalog.map(t=>[t.id,{name:t.name,...cells(t),enabled:Object.fromEntries(INVENTORY_COLORS.map(c=>[c,enabledCell(t,c)])),availablePhysicalIds:Object.fromEntries(INVENTORY_COLORS.map(c=>[c,availableIds(t,c)])),quantity:t.quantity,geometryReference:t.geometryReference??t.id}]));
  return {inventoryVersion:INVENTORY_VERSION,profileVersion:INVENTORY_VERSION,name:metadata.name??'BlockLab inventory profile',totalPieces:totals.totalPieces,colors:[...INVENTORY_COLORS],inventory,metadata:clone(metadata),exportedAt:new Date().toISOString()};
}
export function importInventory(data,catalog){
  const profile=typeof data==='string'?JSON.parse(data):clone(data);if(!record(profile)||profile.inventoryVersion!==INVENTORY_VERSION||!record(profile.inventory))throw Error('Expected an inventoryVersion 2.0 profile with an inventory matrix.');
  if(profile.colors!=null&&(!Array.isArray(profile.colors)||profile.colors.length!==INVENTORY_COLORS.length||new Set(profile.colors).size!==4||profile.colors.some(c=>!INVENTORY_COLORS.includes(c))))throw Error('Inventory profile must use exactly red, green, yellow and blue.');
  const known=new Set(catalog.map(t=>t.id));for(const id of Object.keys(profile.inventory))if(!known.has(id))throw Error(`No geometry definition exists for profile type ${id}; add it to the library before importing stock.`);
  const next=catalog.map(t=>{const hasRow=Object.hasOwn(profile.inventory,t.id),row=profile.inventory[t.id];if(hasRow&&!record(row))throw Error(`Invalid inventory row ${t.id}.`);const stock=hasRow?Object.fromEntries(INVENTORY_COLORS.map(c=>[c,row[c]])):zero();if(Object.values(stock).some(n=>!count(n)))throw Error(`${t.id}: all four stock counts must be nonnegative integers.`);const quantity=sum(stock);if(row?.quantity!=null&&row.quantity!==quantity)throw Error(`${t.id}: declared row total differs from cell sum.`);const enabled=row?.enabled??row?.colorEnabled??stock;return {...clone(t),quantity,colorInventory:stock,colorEnabled:clone(enabled),colors:[...INVENTORY_COLORS],enabled:true,inventoryVersion:INVENTORY_VERSION,inventoryScope:'physical',inventorySource:'imported-profile',physicalQuantity:undefined,physicalColorInventory:undefined,physicalColorEnabled:undefined,availablePhysicalIds:row?.availablePhysicalIds?clone(row.availablePhysicalIds):undefined,reservedPhysicalIds:undefined};});
  requireInventory(next);if(profile.totalPieces!=null&&profile.totalPieces!==inventoryTotals(next).totalPieces)throw Error('Declared profile total differs from geometry-color matrix.');return next;
}
function withOriginalGeometryDefinitions(catalog){return [...clone(catalog),...DEFAULT_CATALOG.filter(t=>!catalog.some(p=>p.id===t.id)).map(t=>({...clone(t),quantity:0,colorInventory:zero(),colorEnabled:zero()}))];}
export function restoreOriginalInventory(catalog){return importInventory(ORIGINAL_INVENTORY,withOriginalGeometryDefinitions(catalog)).map(t=>({...t,inventorySource:ORIGINAL_INVENTORY.inventory[t.id]?'original-user-verified-v2':'custom-geometry-disabled'}));}
export function combineInventories(catalog,additions){
  requireInventory(catalog);const profiles=Array.isArray(additions)?(additions.every(p=>p?.id&&p?.dimensions)?[additions]:additions):[additions];let result=clone(catalog);
  for(const profile of profiles){
    let incoming;if(Array.isArray(profile)){requireInventory(profile);for(const t of profile){const original=result.find(p=>p.id===t.id);if(!original)throw Error(`Add a geometry definition for ${t.id} before combining stock.`);if(t.kind!==original.kind||JSON.stringify(t.dimensions)!==JSON.stringify(original.dimensions)||t.massGrams!==original.massGrams)throw Error(`${t.id}: differing physical definitions cannot share one inventory category.`);}incoming=profile;}else incoming=importInventory(profile,result);
    result=result.map(t=>{const add=incoming.find(p=>p.id===t.id);if(!add)return t;const stock=Object.fromEntries(INVENTORY_COLORS.map(c=>[c,t.colorInventory[c]+add.colorInventory[c]])),enabled=Object.fromEntries(INVENTORY_COLORS.map(c=>[c,enabledCell(t,c)+enabledCell(add,c)])),identities=Object.fromEntries(INVENTORY_COLORS.map(c=>[c,[...availableIds(t,c),...availableIds(add,c).map(id=>idFor(t.id,c,Number(id.slice(`${t.id}-${c.toUpperCase()}-`.length))+t.colorInventory[c]))]]));return {...t,quantity:sum(stock),colorInventory:stock,colorEnabled:enabled,colors:[...INVENTORY_COLORS],enabled:true,inventoryVersion:INVENTORY_VERSION,inventorySource:'combined-user-declared-sets',inventoryScope:'physical',physicalQuantity:undefined,physicalColorInventory:undefined,physicalColorEnabled:undefined,availablePhysicalIds:identities,reservedPhysicalIds:undefined};});requireInventory(result);
  }
  return result;
}
export function addPhysicalSets(catalog,additionalSets=1){if(!Number.isInteger(additionalSets)||additionalSets<1||additionalSets>1000)throw Error('Additional set count must be an integer from 1 to 1000.');return combineInventories(withOriginalGeometryDefinitions(catalog),Array.from({length:additionalSets},()=>ORIGINAL_INVENTORY));}

const expected=Object.values(ORIGINAL_INVENTORY.inventory).reduce((n,row)=>n+INVENTORY_COLORS.reduce((s,c)=>s+row[c],0),0);
if(expected!==ORIGINAL_INVENTORY.totalPieces||expected!==100||Object.keys(ORIGINAL_INVENTORY.inventory).length!==9||Object.values(ORIGINAL_INVENTORY.inventory).some(row=>INVENTORY_COLORS.some(c=>!count(row[c])||row[c]===0)))throw Error('Authoritative inventory integrity check failed.');
requireInventory(DEFAULT_CATALOG);
