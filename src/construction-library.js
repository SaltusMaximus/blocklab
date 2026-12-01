import {sanitizeProject} from './persistence.js';
import {INVENTORY_COLORS,inventoryCheck,inventoryTotals,validateInventory} from './inventory.js';
import {DEFAULT_PHYSICS,normalizedSettings} from './physics.js';
import {historicalValidation} from './phase2-ui.js';
import {unsupportedPhysicalOverrides} from './validation.js';

// Data-only helpers. The import graph is acyclic: phase2-ui does not import the
// library. Reuse its provenance boundary so reference reports cannot become local
// certificates through a different opening path.
const clone=value=>structuredClone(value);
const record=value=>value!==null&&typeof value==='object'&&!Array.isArray(value);
const own=(value,key)=>Object.prototype.hasOwnProperty.call(value,key);
const GATES=['inventory','geometry','support','static','dynamic','robustness','assembly','reproducibility'];
const forbidden=new Set([...Object.getOwnPropertyNames(Object.prototype),'prototype']);
const count=value=>Number.isSafeInteger(value)&&value>=0&&value<=1000;
const text=(value,max=200)=>typeof value==='string'&&!!value.trim()&&value.length<=max&&!/[\u0000-\u001f\u007f]/.test(value);
const typeId=value=>text(value,100)&&!forbidden.has(value);
const sum=values=>Object.values(values).reduce((n,v)=>n+v,0);
const zeroColors=()=>Object.fromEntries(INVENTORY_COLORS.map(color=>[color,0]));

function countMap(value,label,errors,{colors=false}={}){
 if(!record(value)){errors.push(`${label} must be a count map.`);return {};}
 const result={};
 for(const [key,n]of Object.entries(value)){
  if((colors?!INVENTORY_COLORS.includes(key):!typeId(key))||!count(n)){errors.push(`${label}: invalid ${key} count.`);continue;}
  Object.defineProperty(result,key,{value:n,enumerable:true,writable:true,configurable:true});
 }
 return result;
}
function requirements(item){
 const errors=[];
 if(!record(item))return {errors:['Library entry must be an object.']};
 if(!Number.isSafeInteger(item.pieceCount)||item.pieceCount<1||item.pieceCount>1000)errors.push('Library piece count must be an integer from 1 to 1000.');
 const typeCounts=countMap(item.typeCounts,'Type counts',errors),colorCounts={...zeroColors(),...countMap(item.colorCounts,'Color counts',errors,{colors:true})},typeColorCounts={};
 if(!record(item.typeColorCounts))errors.push('Exact type-color counts are required.');
 else for(const [id,row]of Object.entries(item.typeColorCounts)){
  if(!typeId(id)||!own(typeCounts,id)){errors.push(`Type-color matrix contains unknown type ${id}.`);continue;}
  typeColorCounts[id]={...zeroColors(),...countMap(row,`${id} type-color counts`,errors,{colors:true})};
 }
 if(sum(typeCounts)!==item.pieceCount)errors.push('Type counts do not sum to the declared piece count.');
 if(sum(colorCounts)!==item.pieceCount)errors.push('Color counts do not sum to the declared piece count.');
 const actualColors=zeroColors();
 for(const [id,n]of Object.entries(typeCounts)){
  const row=typeColorCounts[id]??zeroColors();
  if(sum(row)!==n)errors.push(`${id}: type-color row does not match its type count.`);
  for(const color of INVENTORY_COLORS)actualColors[color]+=row[color];
 }
 for(const color of INVENTORY_COLORS)if(actualColors[color]!==colorCounts[color])errors.push(`${color}: matrix total does not match its color count.`);
 return {errors,typeCounts,colorCounts,typeColorCounts};
}

export function isLibraryAssetPath(value){
 if(typeof value!=='string'||value.length>500||!/^library\/[A-Za-z0-9_./-]+$/.test(value))return false;
 return value.split('/').every(part=>!!part&&part!=='.'&&part!=='..');
}
function checkedItem(item,index=0){
 const prefix=`Library item ${index+1}`,r=requirements(item),errors=[...r.errors];
 if(!record(item))return {errors};
 if(!text(item.id,160)||!/^[A-Za-z0-9][A-Za-z0-9._-]*$/.test(item.id)||forbidden.has(item.id))errors.push('Library ID must be a safe nonempty identifier.');
 if(!text(item.name,300))errors.push('Library name must be nonempty text.');
 if(!text(item.category,80))errors.push('Library category must be nonempty text.');
 if(!Array.isArray(item.tags)||item.tags.length>30||item.tags.some(tag=>!text(tag,80)))errors.push('Library tags must be a short text array.');
 for(const key of ['heightMm','widthMm','depthMm'])if(!Number.isFinite(item[key])||item[key]<=0||item[key]>22000)errors.push(`${key} must be a positive finite model dimension.`);
 if(!record(item.views))errors.push('Library views are required.');
 for(const view of ['isometric','front','side'])if(!isLibraryAssetPath(item.views?.[view]))errors.push(`${view} view must use a safe app-relative library path.`);
 for(const key of ['projectUrl','bomUrl','assemblyUrl'])if(!isLibraryAssetPath(item[key]))errors.push(`${key} must use a safe app-relative library path.`);
 const e=item.evidence;
 if(!record(e)||e.passed!==true||e.gates!==8||!Number.isFinite(e.durationSeconds)||e.durationSeconds<10||e.durationSeconds>120||!Number.isSafeInteger(e.robustTrials)||e.robustTrials<3||e.robustTrials>100||e.prefixCount!==item.pieceCount)errors.push('Library evidence must summarize all eight gates, at least 10 seconds, three trials and every prefix.');
 if(errors.length)return {errors:errors.map(error=>`${prefix}: ${error}`)};
 const value={id:item.id,name:item.name,pieceCount:item.pieceCount,category:item.category,tags:[...item.tags],heightMm:item.heightMm,widthMm:item.widthMm,depthMm:item.depthMm,typeCounts:r.typeCounts,colorCounts:r.colorCounts,typeColorCounts:r.typeColorCounts,views:{isometric:item.views.isometric,front:item.views.front,side:item.views.side},projectUrl:item.projectUrl,bomUrl:item.bomUrl,assemblyUrl:item.assemblyUrl,evidence:{passed:true,gates:8,durationSeconds:e.durationSeconds,robustTrials:e.robustTrials,prefixCount:e.prefixCount}};
 return {errors:[],value};
}

/** Validates metadata only. A source summary never establishes local acceptance. */
export function validateLibraryManifest(manifest){
 const errors=[],items=[];
 if(!record(manifest)||!Array.isArray(manifest.items)||manifest.items.length<1||manifest.items.length>1000)return {passed:false,errors:['A library manifest needs between 1 and 1000 items.'],items:[]};
 if(manifest.version!=='1.0')errors.push('Unsupported construction library manifest version.');
 if(manifest.inventoryVersion!=null&&manifest.inventoryVersion!=='2.0')errors.push('Unsupported library inventory version.');
 const ids=new Set();
 manifest.items.forEach((item,index)=>{const checked=checkedItem(item,index);errors.push(...checked.errors);if(checked.value){if(ids.has(checked.value.id))errors.push(`Duplicate library ID ${checked.value.id}.`);ids.add(checked.value.id);items.push(checked.value)}});
 return {passed:errors.length===0,errors,items:errors.length?[]:items};
}

const searchable=value=>String(value??'').normalize('NFKD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
export function filterLibraryItems(items,{search='',pieces='all',category='all'}={}){
 if(!Array.isArray(items))return [];
 let min=0,max=Infinity;
 if(pieces!=null&&pieces!==''&&String(pieces).toLowerCase()!=='all'){
  const match=String(pieces).match(/^(\d+)(?:-(\d+))?$/);if(!match)return [];
  min=Number(match[1]);max=Number(match[2]??match[1]);if(!Number.isSafeInteger(min)||!Number.isSafeInteger(max)||min<1||max<min||max>1000)return [];
 }
 const terms=searchable(search).trim().split(/\s+/).filter(Boolean),wanted=searchable(category);
 return items.filter(item=>item.pieceCount>=min&&item.pieceCount<=max&&(!wanted||wanted==='all'||searchable(item.category)===wanted)&&terms.every(term=>searchable([item.id,item.name,item.category,...(item.tags??[])].join(' ')).includes(term)));
}

function requirementInstances(r){
 const instances=[];
 for(const [type,row]of Object.entries(r.typeColorCounts))for(const color of INVENTORY_COLORS)for(let i=0;i<row[color];i++)instances.push({id:`library-stock-${instances.length+1}`,type,color});
 return instances;
}
/** Pass an effective pool when reservations apply. This checks counts, not physics. */
export function libraryAvailability(item,pool){
 const r=requirements(item);
 if(r.errors.length)return {passed:false,available:false,errors:r.errors,deficits:[],remaining:null,summary:'Library entry count metadata is invalid.'};
 const check=inventoryCheck(requirementInstances(r),pool),errors=[...check.errors],deficits=[...check.deficits],byId=new Map((Array.isArray(pool)?pool:[]).filter(record).map(type=>[type.id,type]));
 for(const [type,n]of Object.entries(r.typeCounts))if(n>0&&!byId.has(type))deficits.push({scope:'geometry',type,requested:n,available:0,deficit:n,message:`Required ${n} ${type} pieces; this geometry is missing from the current stock.`});
 let remaining=null;
 try{const totals=inventoryTotals(pool,{enabled:true});remaining={totalPieces:totals.totalPieces-item.pieceCount,geometry:Object.fromEntries(Object.entries(totals.geometry).map(([id,n])=>[id,n-(r.typeCounts[id]??0)])),colors:Object.fromEntries(INVENTORY_COLORS.map(color=>[color,totals.colors[color]-r.colorCounts[color]]))};}catch{}
 const passed=check.passed&&deficits.length===0;
 return {passed,available:passed,errors:[...new Set([...errors,...deficits.map(d=>d.message)])],deficits,remaining,summary:passed?`${item.pieceCount} pieces fit the current enabled stock. Local validation is required.`:deficits[0]?.message??errors[0]??'Required pieces are unavailable.'};
}

function sameMap(a,b){return [...new Set([...Object.keys(a),...Object.keys(b)])].every(key=>(a[key]??0)===(b[key]??0));}
function countsFor(instances){const typeCounts={},colorCounts=zeroColors(),typeColorCounts={};for(const p of instances){typeCounts[p.type]=(typeCounts[p.type]??0)+1;colorCounts[p.color]++;typeColorCounts[p.type]??=zeroColors();typeColorCounts[p.type][p.color]++;}return {typeCounts,colorCounts,typeColorCounts};}
function compatibleGeometry(source,current){
 if(source.kind!==current.kind)return false;
 const keys=['x','y','z',...(['cylinder','semicircle'].includes(source.kind)?['radius']:[]),...(source.kind==='arch'?['openingRadius']:[])];
 return keys.every(key=>Number.isFinite(source.dimensions[key])&&Number.isFinite(current.dimensions?.[key])&&Math.abs(source.dimensions[key]-current.dimensions[key])<=1e-8);
}
function samePose(a,b){
 if(a.type!==b.type||a.color!==b.color||['x','y','z'].some(k=>Math.abs(a.position[k]-b.position[k])>1e-6))return false;
 const same=['x','y','z','w'].every(k=>Math.abs(a.rotation[k]-b.rotation[k])<=1e-6),opposite=['x','y','z','w'].every(k=>Math.abs(a.rotation[k]+b.rotation[k])<=1e-6);return same||opposite;
}
function sourceEvidence(validation,instances,sourceSettings,item){
 if(!record(validation)||validation.passed!==true||!Array.isArray(validation.gates)||validation.gates.length!==8||!GATES.every(id=>validation.gates.filter(g=>g.id===id&&g.passed===true).length===1))throw Error('Library source proof is incomplete.');
 if(!validation.nominal?.passed||!validation.robustness?.passed||!Number.isSafeInteger(validation.robustness.trials)||validation.robustness.trials<3||validation.robustness.trials>100||validation.robustness.passedTrials!==validation.robustness.trials||!validation.assembly?.passed)throw Error('Library source release, robustness or assembly evidence is incomplete.');
 if(!record(validation.settings))throw Error('Library source physics snapshot is missing.');
 const settings=normalizedSettings(validation.settings);if(settings.duration<10||settings.robustTrials<3||validation.robustness.trials!==settings.robustTrials||Object.keys(DEFAULT_PHYSICS).some(key=>settings[key]!==sourceSettings[key]))throw Error('Library source settings do not match its recorded proof.');
 if(settings.duration+1e-6<item.evidence.durationSeconds||validation.robustness.trials<item.evidence.robustTrials)throw Error('Library manifest overstates its source proof.');
 const steps=validation.assembly.steps;
 if(!Array.isArray(steps)||steps.length!==instances.length||new Set(steps.map(s=>s.instanceId)).size!==instances.length||steps.some(s=>!instances.some(p=>p.id===s.instanceId)||!Number.isFinite(s.prefixDurationSeconds)||s.prefixDurationSeconds<settings.duration-1e-6))throw Error('Library source assembly proof does not cover every piece at the required duration.');
 if(!Number.isFinite(validation.nominal.metrics?.elapsed)||validation.nominal.metrics.elapsed<settings.duration-1e-6)throw Error('Library source nominal release was shorter than the required duration.');
 if(!Array.isArray(validation.robustness.runs)||validation.robustness.runs.length!==settings.robustTrials||validation.robustness.runs.some(run=>run.passed!==true||!Number.isFinite(run.metrics?.elapsed)||run.metrics.elapsed<settings.duration-1e-6))throw Error('Library source uncertainty releases are incomplete.');
 const settled=validation.settled;
 if(!Array.isArray(settled)||settled.length!==instances.length)throw Error('Library source settled layout is missing.');
 return validation;
}

/**
 * Returns a draft and source provenance without importing source inventory or
 * settings. currentCatalog should be the effective pool if reservations apply.
 * The caller must allocate fresh physical IDs before committing the selection.
 */
export function prepareLibrarySelection(item,project,currentCatalog,currentSettings){
 const checked=checkedItem(item);if(checked.errors.length)throw Error(checked.errors.join(' '));const entry=checked.value;
 if(!record(project)||project.inventoryVersion!=='2.0'||!text(project.version,50))throw Error('A library project must be a versioned inventory-2.0 project.');
 const source=sanitizeProject({version:project.version,inventoryVersion:project.inventoryVersion,title:project.title,catalog:project.catalog,settings:project.settings,instances:project.instances});
 const sourceInventory=validateInventory(source.catalog),currentInventory=validateInventory(currentCatalog);if(!sourceInventory.passed||!currentInventory.passed)throw Error([...sourceInventory.errors,...currentInventory.errors].join(' '));
 const sourceSettings=normalizedSettings(source.settings??{});normalizedSettings(currentSettings??{});
 const overrides=unsupportedPhysicalOverrides(source.instances,source.catalog);if(overrides.length)throw Error('Library source contains unsupported physical overrides: '+overrides.join(' '));
 const instances=source.instances.map(p=>({id:p.id,type:p.type,color:p.color,position:clone(p.position),rotation:clone(p.rotation)})),actual=countsFor(instances);
 if(instances.length!==entry.pieceCount||!sameMap(actual.typeCounts,entry.typeCounts)||!sameMap(actual.colorCounts,entry.colorCounts)||Object.keys(entry.typeCounts).some(type=>!sameMap(actual.typeColorCounts[type]??zeroColors(),entry.typeColorCounts[type]??zeroColors())))throw Error('Library project piece counts do not match its manifest.');
 const sourceCheck=inventoryCheck(instances,source.catalog);if(!sourceCheck.passed)throw Error('Library source inventory is inconsistent: '+sourceCheck.errors.join(' '));
 const sourceTypes=new Map(source.catalog.map(t=>[t.id,t])),currentTypes=new Map(currentCatalog.map(t=>[t.id,t]));
 for(const [type,n]of Object.entries(entry.typeCounts))if(n>0&&currentTypes.has(type)&&!compatibleGeometry(sourceTypes.get(type),currentTypes.get(type)))throw Error(`${type} geometry differs from this library design. Keep the current inventory or use a compatible design.`);
 const availability=libraryAvailability(entry,currentCatalog);if(!availability.passed)throw Error(availability.errors.join(' '));
 sourceEvidence(project.validation,instances,sourceSettings,entry);
 const settled=sanitizeProject({catalog:source.catalog,instances:project.validation.settled}).instances,byId=new Map(settled.map(p=>[p.id,p]));if(instances.some(p=>!byId.has(p.id)||!samePose(p,byId.get(p.id))))throw Error('Library project layout does not match its source proof.');
 const validation=historicalValidation(project.validation,'Library reference · local validation required');
 const provenance={kind:'bundled-construction-library',libraryId:entry.id,projectUrl:entry.projectUrl,historical:true,usesCurrentInventory:true,usesCurrentSettings:true};
 const resultRecord={id:`library-${entry.id}`,name:entry.name,referenceId:entry.id,locallyRevalidated:false,imported:true,historicalOnly:true,inventoryVersion:'2.0',instances:clone(instances),validation:clone(validation),provenance,librarySource:{item:clone(entry),catalog:clone(source.catalog),settings:clone(source.settings??sourceSettings),evidence:clone(entry.evidence)}};
 return {instances,validation,record:resultRecord,availability};
}
