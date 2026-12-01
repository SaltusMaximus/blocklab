import fs from 'node:fs';
import crypto from 'node:crypto';
import assert from 'node:assert/strict';
import {runEvolution} from '../src/evolution.js';
import {DEFAULT_CATALOG} from '../src/catalog.js';
import {DEFAULT_PHYSICS} from '../src/physics.js';
import {inventoryCheck} from '../src/inventory.js';
import {constructionKey} from '../src/uniqueness.js';
import {validateConstruction,physicalFingerprint} from '../src/validation.js';

// One sequential authoring process. Each result is a separate alternative using
// the same available physical inventory, not a simultaneous allocation group.
const jobs=[
 {count:5,seed:101,name:'Pocket constellation',style:'compact',weights:[30,10,25,20,5,10,25],maxHeightMm:240},
 {count:8,seed:211,name:'Low landscape',style:'wide',weights:[10,50,20,20,10,20,35],maxHeightMm:180},
 {count:8,seed:307,name:'Rising study',style:'vertical',weights:[70,0,35,15,0,10,25],maxHeightMm:320},
 {count:10,seed:419,name:'Layered arrangement',style:'layered',weights:[35,15,35,25,5,15,30],maxHeightMm:260},
 {count:10,seed:523,name:'Wide composition',style:'wide',weights:[5,70,10,40,0,30,35],maxHeightMm:150},
 {count:12,seed:631,name:'Mirror study',style:'balanced',weights:[25,15,30,25,80,10,25],maxHeightMm:240},
 {count:12,seed:743,name:'Vertical rhythm',style:'vertical',weights:[60,0,35,25,5,20,40],maxHeightMm:300},
 {count:15,seed:853,name:'Open landscape',style:'wide',weights:[15,45,25,40,5,20,35],maxHeightMm:200},
 {count:15,seed:967,name:'Tiered collection',style:'layered',weights:[45,20,45,20,10,10,40],maxHeightMm:280},
 {count:20,seed:1087,name:'Twenty-piece skyline',style:'mixed',weights:[35,20,35,35,15,15,45],maxHeightMm:320}
];
const features=['height','width','stacking','shapeVariety','symmetry','novelty','stability'];
const args=process.argv.slice(2),output=args.includes('--output')?args[args.indexOf('--output')+1]:'examples/library-new.json';
assert.ok(output,'--output requires a file path.');
const sha=value=>crypto.createHash('sha256').update(typeof value==='string'?value:JSON.stringify(value)).digest('hex');
const moduleSha256=sha(fs.readFileSync('src/evolution.js','utf8'));
const sourceFiles=['public/examples.json','examples/evolution-25-proof.json','examples/evolution-50-proof.json'];
const excluded=[];
for(const file of sourceFiles){const data=JSON.parse(fs.readFileSync(file,'utf8'));for(const r of data.results||[])if(!/^library-new-\d+$/.test(r.id))excluded.push({id:r.id,instances:r.instances,source:file});}
const exactKey=instances=>constructionKey(instances,DEFAULT_CATALOG,{level:'geometry',mirrorEquivalent:true});
const coarseKey=instances=>constructionKey(instances,DEFAULT_CATALOG,{level:'geometry',precisionMm:1,mirrorEquivalent:true});
const seenExact=new Set(excluded.map(r=>exactKey(r.instances))),seenCoarse=new Set(excluded.map(r=>coarseKey(r.instances)));
const fresh=args.includes('--fresh'),state=!fresh&&fs.existsSync(output)?JSON.parse(fs.readFileSync(output,'utf8')):{schema:'blocklab-validated-library-v1',inventoryVersion:'2.0',catalog:DEFAULT_CATALOG,settings:DEFAULT_PHYSICS,independentAlternatives:true,results:[],runs:[],generation:{moduleSha256,requestedCounts:jobs.map(j=>j.count),sourceFiles,excludedIds:excluded.map(r=>r.id),startedAt:new Date().toISOString()},complete:false};
assert.deepEqual(state.settings,DEFAULT_PHYSICS,'Saved authoring settings changed; use a new output file.');
function completeProof(r,count){assert.equal(r.instances.length,count);assert.equal(r.validation.passed,true);assert.equal(r.validation.gates.length,8);assert.ok(r.validation.gates.every(g=>g.passed===true));assert.deepEqual(r.validation.settings,DEFAULT_PHYSICS);assert.equal(r.validation.robustness.trials,3);assert.equal(r.validation.robustness.passedTrials,3);assert.ok(r.validation.nominal.metrics.elapsed>=10-1e-9);assert.equal(r.validation.assembly.steps.length,count);assert.ok(r.validation.assembly.steps.every(s=>s.prefixDurationSeconds>=10-1e-9));assert.equal(inventoryCheck(r.instances,DEFAULT_CATALOG).passed,true);}
for(const r of state.results){completeProof(r,r.instances.length);assert.ok(!seenExact.has(exactKey(r.instances))&&!seenCoarse.has(coarseKey(r.instances)),'Saved result duplicates a reference or earlier library geometry.');seenExact.add(exactKey(r.instances));seenCoarse.add(coarseKey(r.instances));}
const save=()=>{state.updatedAt=new Date().toISOString();state.acceptedCount=state.results.length;fs.writeFileSync(output,JSON.stringify(state,null,2));};
save();
for(let index=0;index<jobs.length;index++){
 const job=jobs[index],id=`library-new-${String(index+1).padStart(2,'0')}`;
 if(state.results.some(r=>r.id===id))continue;
 let accepted=false;
 for(let attempt=0;attempt<4&&!accepted;attempt++){
  const seed=job.seed+attempt*1009,weights=Object.fromEntries(features.map((k,i)=>[k,job.weights[i]])),input={count:job.count,targetResults:1,seed,effort:'quick',physicsBudget:3,weights,maxHeightMm:job.maxHeightMm};
  const runIndex=state.runs.length+1,checks=[];let phase='';
  console.log(JSON.stringify({start:true,job:index+1,totalJobs:jobs.length,name:job.name,count:job.count,seed,attempt:attempt+1}));
  const run=await runEvolution(input,DEFAULT_CATALOG,DEFAULT_PHYSICS,{
   onProgress:p=>{const next=[p.phase,p.generation,p.physicalChecks].join(':');if(next!==phase){phase=next;console.log(JSON.stringify({job:index+1,phase:p.phase,generation:p.generation,proposals:p.candidates,probes:p.probeChecks,probeInsertionRejected:p.probeInsertionRejected,physicalChecks:p.physicalChecks,stage:p.stage}));}},
   onResult:r=>{
    completeProof(r,job.count);
    const exact=exactKey(r.instances),coarse=coarseKey(r.instances);
    if(seenExact.has(exact)||seenCoarse.has(coarse)){console.log(JSON.stringify({duplicate:true,job:index+1,resultId:r.id}));return;}
    const result={...r,id,name:job.name,tags:[job.style,'evolution',`${job.count} pieces`],librarySource:{job:index+1,attempt:attempt+1,runIndex,seed,originalResultId:r.id,independentAlternative:true,moduleSha256},geometryKey:exact};
    state.results.push(result);seenExact.add(exact);seenCoarse.add(coarse);accepted=true;save();
    console.log(JSON.stringify({accepted:true,id,name:job.name,count:job.count,totalAccepted:state.results.length,generation:r.evolution.generation,origin:r.evolution.origin,heightMm:r.fitness.features.details.heightMm,all8:true,robustTrials:3,prefixes:job.count}));
   },
   validate:async(instances,catalog,settings,onProgress)=>{
    const signature=physicalFingerprint(instances,catalog,settings),validation=await validateConstruction(instances,catalog,settings,onProgress);
    checks.push({initialPhysicalSignatureSha256:sha(signature),status:validation.status,passed:validation.passed,prefixes:validation.assembly.steps.length});
    console.log(JSON.stringify({job:index+1,fullCheck:checks.length,status:validation.status,prefixes:validation.assembly.steps.length}));
    return validation;
   }
  });
  state.runs.push({job:index+1,attempt:attempt+1,config:run.config,stats:run.stats,checks,rejected:run.rejected.map(r=>({id:r.id,reason:r.reason,gates:r.validation?.gates})),acceptedIds:accepted?[id]:[]});save();
 }
 if(!accepted)throw Error(`No distinct fully validated result for job ${index+1} after four bounded seeded runs. Partial evidence was saved.`);
}
assert.equal(state.results.length,10);state.complete=true;state.completedAt=new Date().toISOString();save();
console.log(JSON.stringify({complete:true,file:output,count:state.results.length,counts:state.results.map(r=>r.instances.length),actualFullChecks:state.runs.reduce((n,r)=>n+r.checks.length,0),elapsedMs:state.runs.reduce((n,r)=>n+r.stats.elapsedMs,0),results:state.results.map(r=>({id:r.id,name:r.name,count:r.instances.length,heightMm:r.fitness.features.details.heightMm,generation:r.evolution.generation,origin:r.evolution.origin}))}));
