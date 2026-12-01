import fs from 'node:fs';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import {planEvolution,runEvolution} from '../src/evolution.js';
import {physicalFingerprint,runDynamicValidation,validateConstruction} from '../src/validation.js';
import {normalizedSettings} from '../src/physics.js';

// Authoring experiment only. UI evolution deliberately has no checkpoint resume.
// Six previously executed full proofs are reused only after a fresh nominal
// replay exactly reproduces their recorded terminal poses and dynamic metrics.
const sourceFile='examples/evolution-25-proof.json';
const priorFile='docs/evolution-25-six-proof-run.json';
const source=JSON.parse(fs.readFileSync(fs.existsSync(priorFile)?priorFile:sourceFile,'utf8'));
assert.equal(source.stats.physicalChecks,6);
if(!fs.existsSync(priorFile))fs.writeFileSync(priorFile,JSON.stringify(source,null,2));
const sha=value=>crypto.createHash('sha256').update(typeof value==='string'?value:JSON.stringify(value)).digest('hex');
const moduleSha256=sha(fs.readFileSync('src/evolution.js','utf8'));
const input={...source.config,physicsBudget:9};
let last='';
const progress=p=>{const state=[p.phase,p.generation,p.physicalChecks,p.validated].join(':');if(state!==last){last=state;console.log(JSON.stringify({phase:p.phase,generation:p.generation,physicalChecks:p.physicalChecks,accepted:p.accepted,validated:p.validated,stage:p.stage}));}};
console.log(JSON.stringify({experiment:'Explicit nine-proof continuation',sourceFile:priorFile,sourceFullProofs:6,sourceAccepted:source.results.length,moduleSha256}));
const planning=await planEvolution(input,source.catalog,source.settings,{onProgress:progress});
assert.equal(planning.candidates.length,source.stats.uniqueGeometries);
const previous=new Map(source.rejected.map(r=>[r.id,r.validation]));
for(const result of source.results)previous.set(result.evolution.genome.id,result.validation);
const expected=['ev-42-57','ev-42-50','ev-42-12','ev-42-47','ev-42-45','ev-42-53'];
assert.deepEqual(planning.candidates.slice(0,6).map(c=>c.id),expected,'The replayed deterministic proof order changed.');
const cache=new Map(),manifest=[];
for(const candidate of planning.candidates.slice(0,6)){
 const validation=previous.get(candidate.id);assert.ok(validation?.nominal);
 assert.deepEqual(validation.settings,normalizedSettings(source.settings));
 const initialPhysicalSignature=physicalFingerprint(candidate.instances,planning.catalog,source.settings);
 const entry={id:candidate.id,initialPhysicalSignature,initialPhysicalSignatureSha256:sha(initialPhysicalSignature),initialInstances:candidate.instances,sourceStatus:validation.status,sourceCreatedAt:validation.createdAt,recordedNominalPosesSha256:sha(validation.nominal.settled),recordedNominalMetricsSha256:sha(validation.nominal.metrics),settings:normalizedSettings(source.settings)};
 manifest.push(entry);cache.set(initialPhysicalSignature,{entry,validation});
}
fs.writeFileSync('docs/evolution-25-continuation-cache.json',JSON.stringify({sourceFile:priorFile,moduleSha256,manifest},null,2));
let cachedFullProofs=0,newFullProofs=0,nominalReplayChecks=0;
const ledger=[];
const result=await runEvolution(input,source.catalog,source.settings,{
 onProgress:progress,
 onResult:r=>console.log(JSON.stringify({accepted:true,id:r.id,generation:r.evolution.generation,origin:r.evolution.origin,pieces:r.instances.length,allGates:r.validation.gates.every(g=>g.passed===true)})),
 validate:async(instances,catalog,settings,onProgress)=>{
  const signature=physicalFingerprint(instances,catalog,settings),found=cache.get(signature);
  if(found){
   assert.equal(signature,found.entry.initialPhysicalSignature);
   assert.deepEqual(normalizedSettings(settings),found.entry.settings);
   nominalReplayChecks++;
   const replay=await runDynamicValidation(instances,catalog,settings,onProgress);
   const posesMatch=sha(replay.settled)===found.entry.recordedNominalPosesSha256,metricsMatch=sha(replay.metrics)===found.entry.recordedNominalMetricsSha256;
   ledger.push({id:found.entry.id,signatureSha256:sha(signature),nominalReplaySeconds:replay.metrics.elapsed,posesMatch,metricsMatch,fullProofRepeated:!(posesMatch&&metricsMatch)});
   if(posesMatch&&metricsMatch){cachedFullProofs++;console.log(JSON.stringify({cachedProof:found.entry.id,nominalReplayMatched:true,status:found.validation.status}));return structuredClone(found.validation);}
   console.log(JSON.stringify({cacheMiss:found.entry.id,posesMatch,metricsMatch,action:'Running a fresh full proof'}));
  }
  newFullProofs++;
  const validation=await validateConstruction(instances,catalog,settings,onProgress);
  console.log(JSON.stringify({freshFullProof:newFullProofs,status:validation.status,passed:validation.passed,prefixes:validation.assembly.steps.length}));
  return validation;
 }
});
const experiment={kind:'Explicit nine-proof continuation; no UI checkpoint or default-budget change',sourceFile:priorFile,moduleSha256,sourceElapsedMs:source.stats.elapsedMs,cachedFullProofs,newFullProofs,nominalReplayChecks,cacheLedger:ledger,settingsUnchanged:true};
const output={schema:'blocklab-evolution-proof-v1',catalog:source.catalog,settings:source.settings,...result,experiment};
fs.writeFileSync('examples/evolution-25-proof-continued.json',JSON.stringify(output,null,2));
if(result.results.length===3)fs.writeFileSync(sourceFile,JSON.stringify(output,null,2));
console.log(JSON.stringify({final:true,stats:result.stats,experiment,results:result.results.map(r=>({id:r.id,score:r.score,generation:r.evolution.generation,pieces:r.instances.length,all8:r.validation.gates.every(g=>g.passed===true),robust:r.validation.robustness.passedTrials,prefixes:r.validation.assembly.steps.length})),rejected:result.rejected.map(r=>({id:r.id,reason:r.reason}))}));
