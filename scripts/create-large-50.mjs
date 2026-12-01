import fs from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {DEFAULT_CATALOG} from '../src/catalog.js';
import {DEFAULT_PHYSICS,ENGINE_VERSION} from '../src/physics.js';
import {geometryCheck,staticCheck,validateConstruction,physicalFingerprint} from '../src/validation.js';
import {INVENTORY_COLORS,INVENTORY_VERSION,inventoryCheck,allocatePhysicalIds,inventoryTotals} from '../src/inventory.js';
import {constructionKey} from '../src/uniqueness.js';

const directory=path.dirname(fileURLToPath(import.meta.url)),output=path.resolve(directory,'../examples/large-50.json');
const catalog=structuredClone(DEFAULT_CATALOG),settings={...DEFAULT_PHYSICS,duration:10,robustTrials:3,seed:42},gap=.02;
const byId=new Map(catalog.map(t=>[t.id,t]));
const yaw=degrees=>({x:0,y:Math.sin(degrees*Math.PI/360),z:0,w:Math.cos(degrees*Math.PI/360)});
function builder(prefix){
  const instances=[],used={},rotors={};
  function add(type,x,y,z,angle=0){
    const entry=byId.get(type);if(!entry)throw Error('Unknown geometry '+type);
    used[type]??=Object.fromEntries(INVENTORY_COLORS.map(c=>[c,0]));
    let chosen;
    for(let n=0;n<INVENTORY_COLORS.length;n++){const index=((rotors[type]??0)+n)%INVENTORY_COLORS.length,c=INVENTORY_COLORS[index];if(used[type][c]<entry.colorInventory[c]){chosen=c;rotors[type]=(index+1)%INVENTORY_COLORS.length;break}}
    if(!chosen)throw Error('Physical stock exhausted for '+type);
    used[type][chosen]++;instances.push({id:`${prefix}-${String(instances.length+1).padStart(3,'0')}`,type,color:chosen,position:{x,y,z},rotation:yaw(angle)});
  }
  return {add,instances};
}

function courtyard(){
  const b=builder('courtyard50'),columns=[-136.5,-45.5,45.5,136.5],rows=[-61.5,61.5];
  for(const z of rows)for(const x of columns)b.add('P02',x,15,z);
  for(const x of [-181.5,181.5])b.add('P02',x,15,0,90);
  for(const z of rows)for(const x of columns)b.add('P03',x,30+gap+7.5,z);
  for(const x of [-181.5,181.5])b.add('P03',x,30+gap+7.5,0,90);
  const firstBeam=45+2*gap+7.5;
  for(const z of rows)for(const x of [-91,0,91])b.add('P01',x,firstBeam,z);
  for(const x of [-181.5,181.5])for(let level=0;level<2;level++)b.add('P01',x,firstBeam+level*(15+gap),0,90);
  for(const z of rows)for(const x of [-115,-69,-23,23,69,115])b.add('P04',x,60+3*gap+15,z);
  for(const x of [-181.5,181.5]){for(const z of [-31,0,31])b.add('P04',x,75+4*gap+15,z);b.add('P04',x,105+5*gap+15,0);}
  return {name:'Courtyard fortress · 50 pieces',category:'courtyard',description:'Two crenellated walls and two raised side gates enclose an open courtyard. Ten solid plinths support thin courses, broad lintels and twenty square battlements.',instances:b.instances};
}
function steppedWall(){
  const b=builder('stepped50'),tiers=[0,0,1,1,2,2,3,3,4,4],centers=tiers.map((_,i)=>(i-4.5)*61);
  for(const x of centers)b.add('P02',x,15,0);
  for(const x of centers)b.add('P03',x,30+gap+7.5,0);
  for(const x of centers)b.add('P01',x,45+2*gap+7.5,0,90);
  for(let column=0;column<centers.length;column++)for(let level=0;level<tiers[column];level++)b.add('P04',centers[column],60+3*gap+15+level*(30+gap),0);
  return {name:'Stepped city wall · 50 pieces',category:'stepped wall',description:'A continuous low wall rises through paired one-, two-, three- and four-cube towers. Perpendicular flat lintels form projecting roof beams along the stepped skyline.',instances:b.instances};
}
function pavilion(){
  const b=builder('pavilion50'),columns=[-91.5,-30.5,30.5,91.5],rows=[-45.5,45.5];
  for(const z of rows)for(const x of columns)b.add('P02',x,15,z);
  for(const z of rows)for(const x of columns)b.add('P03',x,30+gap+7.5,z);
  for(const z of rows)for(const x of columns)b.add('P06',x,45+2*gap+30,z);
  for(const z of [-78,78])for(const x of [-61,61])b.add('P08',x,15,z);
  for(const z of [-78,78])for(const x of [-61,61])b.add('P04',x,30+gap+15,z);
  const beam=105+3*gap+7.5;
  for(const z of rows)for(const x of [-61,61])b.add('P01',x,beam,z);
  for(const z of rows)b.add('P01',0,beam+15+gap,z);
  for(const x of [-61,61])for(let layer=1;layer<=2;layer++)b.add('P01',x,beam+layer*(15+gap),0,90);
  for(const x of [-61,61])for(const z of [-30.5,30.5])for(let layer=0;layer<2;layer++)b.add('P04',x,150+6*gap+15+layer*(30+gap),z);
  return {name:'Columned garden pavilion · 50 pieces',category:'pavilion',description:'Eight cylindrical columns on plinths carry a layered timber-style roof frame and four square roof finials. Four freestanding arches mark the front and rear entrances.',instances:b.instances};
}

const designs=[courtyard,steppedWall,pavilion],only=process.argv.find(a=>a.startsWith('--only='))?.slice(7),force=process.argv.includes('--force');
await fs.mkdir(path.dirname(output),{recursive:true});let document;
try{document=JSON.parse(await fs.readFile(output,'utf8'))}catch{}
document={version:'2.0.0',inventoryVersion:INVENTORY_VERSION,engineVersion:ENGINE_VERSION,createdAt:document?.createdAt??new Date().toISOString(),updatedAt:new Date().toISOString(),independentAlternatives:true,physicalTested:false,validationScope:'Default 10-second released dynamics; three default-uncertainty trials; each of 50 assembly prefixes independently released for 10 seconds. No real-world test is claimed.',catalog,settings,results:document?.results??[],failedAttempts:document?.failedAttempts??[]};
const write=async()=>{document.updatedAt=new Date().toISOString();await fs.writeFile(output,JSON.stringify(document,null,2),'utf8')};
for(const make of designs){
  const design=make(),slug=design.category.replaceAll(' ','-'),id='large50-'+slug;if(only&&!id.includes(only)&&!make.name.includes(only))continue;
  if(design.instances.length!==50)throw Error(`${design.name}: expected 50 pieces, got ${design.instances.length}.`);
  const inventory=inventoryCheck(design.instances,catalog);if(!inventory.passed)throw Error(inventory.errors.join(' '));
  const allocated=allocatePhysicalIds(design.instances,catalog,[],id);if(!allocated.passed)throw Error(allocated.errors.join(' '));design.instances=allocated.instances;
  const fingerprint=physicalFingerprint(design.instances,catalog,settings),previous=document.results.find(r=>r.id===id);
  if(!force&&previous?.designFingerprint===fingerprint&&previous.validation?.passed&&previous.validation.robustness?.passedTrials===3&&previous.validation.assembly?.steps?.length===50&&previous.validation.assembly.steps.every(s=>s.prefixDurationSeconds>=9.999)&&inventoryCheck(previous.instances,catalog).passed){console.log(JSON.stringify({stage:'Already fully validated',name:design.name,pieces:50}));continue;}
  const started=Date.now();console.log(JSON.stringify({stage:'Starting',name:design.name,pieces:50,inventory:inventory.used,settings}));
  const geometry=await geometryCheck(design.instances,catalog,settings),statics=staticCheck(design.instances,catalog,settings);
  if(!geometry.passed||!statics.passed){const failure={id,name:design.name,at:new Date().toISOString(),geometry,static:statics};document.failedAttempts.push(failure);await write();throw Error(`${design.name} initial screen failed: ${[...geometry.errors,...statics.errors].join(' ')}`);}
  let lastPrinted='';const validation=await validateConstruction(design.instances,catalog,settings,progress=>{
    let label;if(progress.stage==='Assembly'&&progress.placed%10===0)label=`Assembly ${progress.placed}/50`;else if(progress.stage==='Robustness'&&progress.completed)label=`Robustness ${progress.completed}/3`;else if(['Inventory','Geometry','Static equilibrium'].includes(progress.stage))label=progress.stage;
    if(label&&label!==lastPrinted){lastPrinted=label;console.log(JSON.stringify({name:design.name,stage:label,elapsedSeconds:+((Date.now()-started)/1000).toFixed(1)}));}
  });
  if(!validation.passed||!validation.gates.every(g=>g.passed===true)||validation.robustness.passedTrials!==3||validation.assembly.steps.length!==50||validation.assembly.steps.some(s=>s.prefixDurationSeconds<9.999)){
    document.failedAttempts.push({id,name:design.name,at:new Date().toISOString(),initialInstances:design.instances,validation});await write();console.error(JSON.stringify({name:design.name,status:validation.status,error:validation.error,gates:validation.gates,nominal:validation.nominal?.metrics,robustness:validation.robustness?.runs?.map(r=>({passed:r.passed,metrics:r.metrics})),assemblySteps:validation.assembly.steps.length}));throw Error(design.name+' did not pass every actual check.');
  }
  const result={id,name:design.name,description:design.description,category:design.category,independentAlternative:true,instances:validation.settled,designedInstances:design.instances,designFingerprint:fingerprint,validation,referenceCatalog:structuredClone(catalog),referenceSettings:{...settings},seed:settings.seed,geometryKey:constructionKey(validation.settled,catalog,{level:'geometry'}),createdAt:new Date().toISOString(),validationWallSeconds:+((Date.now()-started)/1000).toFixed(2),score:validation.metrics.minimumTippingMarginMm??validation.static?.minimumMarginMm??0,physicalTested:false};
  document.results=document.results.filter(r=>r.id!==id);document.results.push(result);await write();console.log(JSON.stringify({stage:'VALIDATED',name:design.name,pieces:result.instances.length,gates:validation.gates.map(g=>({id:g.id,passed:g.passed})),robustness:validation.robustness.passedTrials+'/'+validation.robustness.trials,assemblySteps:validation.assembly.steps.length,minimumPrefixSeconds:Math.min(...validation.assembly.steps.map(s=>s.prefixDurationSeconds)),elapsedSeconds:result.validationWallSeconds,output}));
}
console.log(JSON.stringify({stage:'Finished',results:document.results.map(r=>({name:r.name,pieces:r.instances.length,passed:r.validation.passed})),stock:inventoryTotals(catalog),output}));
