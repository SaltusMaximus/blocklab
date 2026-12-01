import fs from 'node:fs/promises';
import {DEFAULT_CATALOG} from '../src/catalog.js';
import {DEFAULT_PHYSICS} from '../src/physics.js';
import {validateConstruction} from '../src/validation.js';
import {reusePhysicalValidation} from '../src/validation.js';
import {assignColors,enumerateColorAssignments} from '../src/colors.js';
import {allocatePhysicalIds,INVENTORY_VERSION} from '../src/inventory.js';
import {runSimultaneousSearch} from '../src/groups.js';
const q={x:0,y:0,z:0,w:1},colors=['red','yellow','green','blue'];
let serial=0;
const p=(type,x,y,z=0)=>({id:`e${++serial}`,type,color:colors[serial%4],position:{x,y,z},rotation:q});
const examples=[
  {name:'Two-piece stack',instances:[p('P04',0,15),p('P04',0,45.02)]},
  {name:'Three-piece bridge',instances:[p('P04',-30,15),p('P04',30,15),p('P01',0,37.52)]},
  {name:'Six-piece arch plinth',instances:[p('P04',-30,15),p('P04',0,15),p('P04',30,15),p('P01',0,37.52),p('P01',0,52.54),p('P08',0,75.06)]},
  {name:'Twelve-piece pavilion',instances:[...[-30,0,30].map(x=>p('P04',x,15)),p('P01',0,37.52),...[-30,0,30].map(x=>p('P04',x,60.04)),p('P01',0,82.56),...[-30,0,30].map(x=>p('P04',x,105.08)),p('P01',0,127.6)]}
];
const results=[];
for(const [index,example]of examples.entries()){
  const colors=assignColors(example.instances,DEFAULT_CATALOG,{mode:'geometry',objective:'minChanges'});if(!colors.passed)throw Error('Example color assignment failed: '+colors.reason);
  const allocation=allocatePhysicalIds(colors.instances,DEFAULT_CATALOG,[],`example-${index+1}`);if(!allocation.passed)throw Error(allocation.errors.join('; '));
  const validation=await validateConstruction(allocation.instances,DEFAULT_CATALOG,DEFAULT_PHYSICS);
  results.push({id:`example-${index+1}`,name:example.name,seed:42,instances:validation.settled,validation,score:0});
  console.log(JSON.stringify({name:example.name,pieces:example.instances.length,passed:validation.passed,status:validation.status,failed:validation.gates.filter(g=>g.passed===false).map(g=>g.detail),displacementMm:validation.nominal?.metrics.maxDisplacementMm,marginMm:validation.static?.minimumMarginMm,robustness:validation.robustness?.passRate}));
}
await fs.mkdir('examples',{recursive:true});
await fs.mkdir('public',{recursive:true});
const colorDomain=await enumerateColorAssignments(results[0].instances,DEFAULT_CATALOG,{limit:100,budget:10000,mode:'geometry'});
const colorVariations={complete:colorDomain.complete,stats:colorDomain.stats,results:colorDomain.results.map(v=>({...v,validation:reusePhysicalValidation(results[0].validation,v.instances,DEFAULT_CATALOG,DEFAULT_PHYSICS)}))};
const simultaneous=await runSimultaneousSearch({count:2,category:'tower',allowedTypes:['P04'],simultaneousCount:3,budget:12,targetResults:1,seed:42},DEFAULT_CATALOG,DEFAULT_PHYSICS);
if(!colorVariations.complete||colorVariations.results.some(r=>!r.validation.passed)||!simultaneous.passed)throw Error('Phase II example validation failed.');
console.log(JSON.stringify({colorVariations:colorVariations.results.length,colorDomainComplete:colorVariations.complete,simultaneousMembers:simultaneous.results.length,simultaneousPassed:simultaneous.passed}));
const output={schema:'blocklab-examples-v2',inventoryVersion:INVENTORY_VERSION,catalog:DEFAULT_CATALOG,settings:DEFAULT_PHYSICS,results,colorVariations,simultaneous,physicalTesting:'No real-world tests recorded.'};
await fs.writeFile('examples/validated-examples.json',JSON.stringify(output,null,2));
await fs.writeFile('public/examples.json',JSON.stringify(output));
if(results.some(r=>!r.validation.passed))process.exitCode=1;
