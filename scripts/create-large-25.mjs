import fs from 'node:fs/promises';
import {DEFAULT_CATALOG} from '../src/catalog.js';
import {DEFAULT_PHYSICS,instanceBounds} from '../src/physics.js';
import {validateConstruction} from '../src/validation.js';
import {assignColors} from '../src/colors.js';
import {allocatePhysicalIds,inventoryCheck,INVENTORY_COLORS,INVENTORY_VERSION} from '../src/inventory.js';

const q={x:0,y:0,z:0,w:1};let serial=0;
const p=(type,x,y,z=0,rotation=q)=>({id:`large25-${++serial}`,type,color:INVENTORY_COLORS[serial%4],position:{x,y,z},rotation:{...rotation}});
const viaduct=[];
for(const x of [-120,-60,0,60,120]){viaduct.push(p('P04',x,15),p('P04',x,45.02));}
for(const x of [-90,-30,30,90])viaduct.push(p('P02',x,75.04),p('P03',x,97.56),p('P04',x,120.08));
for(const x of [-90,-30,30])viaduct.push(p('P07',x,145.1));

const ziggurat=[];
const yaw90={x:0,y:Math.SQRT1_2,z:0,w:Math.SQRT1_2},yaw180={x:0,y:1,z:0,w:0};
for(const x of [-60,-30,0,30,60])ziggurat.push(p('P03',x,7.5,0,yaw90));
for(let level=0;level<5;level++){const count=5-level;for(let j=0;j<count;j++)ziggurat.push(p('P04',(j-(count-1)/2)*30,30.02+level*30.02));}
for(let level=0;level<4;level++)ziggurat.push(p('P09',-75+15*level,60.04+level*30.02,0,yaw180));
ziggurat.push(p('P09',0,180.12));

const wall=[];
for(const x of [-120,-60,0,60,120])wall.push(p('P02',x,15),p('P04',x,45.02),p('P04',x,75.04),p('P03',x,97.56),p('P08',x,120.08));

const designs=[
 {id:'large25-viaduct',name:'Four-bay viaduct',category:'bridge',description:'Five two-block piers carry a four-bay deck, raised parapet blocks and three semicircular markers.',instances:viaduct},
 {id:'large25-ziggurat',name:'Stepped ziggurat',category:'stepped monument',description:'A broad five-plate plinth supports five receding cube tiers, with four outward-pointing triangular ledge caps and a summit cap.',instances:ziggurat},
 {id:'large25-arcaded-wall',name:'Arcaded civic wall',category:'arcaded wall',description:'Five solid plinths and five two-block piers support a continuous narrow deck crowned by five open arches.',instances:wall}
];
await fs.mkdir('examples',{recursive:true});
const output={schema:'blocklab-large-examples-v2',inventoryVersion:INVENTORY_VERSION,catalog:DEFAULT_CATALOG,settings:DEFAULT_PHYSICS,independentAlternatives:true,requestedPiecesPerConstruction:25,physicalTesting:'No real-world experiments recorded. Every accepted result has only computational validation under the documented conservative model.',results:[],rejected:[]};
const persist=()=>fs.writeFile('examples/large-25.json',JSON.stringify(output,null,2));
await persist();
for(const design of designs){
 if(design.instances.length!==25)throw Error(`${design.name}: expected exactly25 pieces, received${design.instances.length}.`);
 const color=assignColors(design.instances,DEFAULT_CATALOG,{mode:'geometry',objective:'minChanges',budget:100000});if(!color.passed)throw Error(`${design.name}: color assignment ${color.reason}`);
 const allocated=allocatePhysicalIds(color.instances,DEFAULT_CATALOG,[],design.id);if(!allocated.passed)throw Error(allocated.errors.join('; '));
 let lastStage='';
 console.log(JSON.stringify({event:'started',id:design.id,name:design.name,pieces:25}));
 const validation=await validateConstruction(allocated.instances,DEFAULT_CATALOG,DEFAULT_PHYSICS,progress=>{
   if(progress.stage!==lastStage){lastStage=progress.stage;console.log(JSON.stringify({event:'progress',id:design.id,stage:progress.stage,placed:progress.placed,total:progress.total}));}
 });
 const finalInventory=inventoryCheck(validation.settled,DEFAULT_CATALOG);
 const summary={event:'completed',id:design.id,name:design.name,pieces:25,passed:validation.passed&&finalInventory.passed&&validation.gates.length===8&&validation.gates.every(g=>g.passed===true),status:validation.status,maximumDisplacementMm:validation.nominal?.metrics.maxDisplacementMm,minimumTippingMarginMm:validation.static?.minimumMarginMm,robustTrials:validation.robustness?.trials,robustPassed:validation.robustness?.passedTrials,assemblyPrefixes:validation.assembly?.steps.length,failed:validation.gates.filter(g=>g.passed!==true).map(g=>({id:g.id,detail:g.detail}))};
 const boxes=validation.settled.map(i=>instanceBounds(i,DEFAULT_CATALOG.find(t=>t.id===i.type))),dimensions=Object.fromEntries(['x','y','z'].map(axis=>[axis,Math.max(...boxes.map(b=>b.max[axis]))-Math.min(...boxes.map(b=>b.min[axis]))]));
 const record={...design,instances:validation.settled,validation,seed:DEFAULT_PHYSICS.seed,score:0,inventoryVersion:INVENTORY_VERSION,pieceCount:25,dimensionsMm:dimensions,inventory:finalInventory,colorConfig:{mode:'geometry',objective:'minChanges'},computationalSummary:summary};
 if(summary.passed)output.results.push(record);else output.rejected.push(record);
 await persist();console.log(JSON.stringify(summary));
}
if(output.results.length!==3){process.exitCode=1;console.log(JSON.stringify({event:'incomplete',accepted:output.results.length,rejected:output.rejected.length}));}
else console.log(JSON.stringify({event:'complete',accepted:3,path:'examples/large-25.json'}));
