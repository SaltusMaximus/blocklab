import fs from 'node:fs';
import crypto from 'node:crypto';
import {runEvolution} from '../src/evolution.js';
import {DEFAULT_CATALOG} from '../src/catalog.js';
import {DEFAULT_PHYSICS} from '../src/physics.js';
import {validateConstruction,physicalFingerprint} from '../src/validation.js';

const input={count:25,targetResults:3,seed:42,effort:'quick',physicsBudget:6};
const file='examples/evolution-25-quick-proof.json',accepted=[],checks=[];
const sha=value=>crypto.createHash('sha256').update(typeof value==='string'?value:JSON.stringify(value)).digest('hex');
const moduleSha256=sha(fs.readFileSync('src/evolution.js','utf8'));
const experiment={kind:'Prospective fresh Quick25 target-three validation after probe-settled insertion pruning',moduleSha256,cachedFullProofs:0,newFullProofs:0,settingsUnchanged:true};
let last='';
const result=await runEvolution(input,DEFAULT_CATALOG,DEFAULT_PHYSICS,{
 onProgress:p=>{const key=[p.phase,p.generation,p.physicalChecks,p.validated].join(':');if(key!==last){last=key;console.log(JSON.stringify({phase:p.phase,generation:p.generation,generations:p.generations,candidates:p.candidates,probeChecks:p.probeChecks,probeRejected:p.probeRejected,probeInsertionRejected:p.probeInsertionRejected,uniqueGeometries:p.uniqueGeometries,physicalChecks:p.physicalChecks,accepted:p.accepted,stage:p.stage}));}},
 onResult:r=>{accepted.push(r);fs.writeFileSync(file,JSON.stringify({schema:'blocklab-evolution-proof-v1',catalog:DEFAULT_CATALOG,settings:DEFAULT_PHYSICS,results:accepted,experiment:{...experiment,inProgress:true,fullProofChecks:checks}},null,2));console.log(JSON.stringify({accepted:true,id:r.id,pieces:r.instances.length,generation:r.evolution.generation,origin:r.evolution.origin,heightMm:r.fitness.features.details.heightMm,all8:r.validation.gates.every(g=>g.passed===true),robust:r.validation.robustness.passedTrials,prefixes:r.validation.assembly.steps.length}));},
 validate:async(instances,catalog,settings,onProgress)=>{
  experiment.newFullProofs++;
  const n=experiment.newFullProofs,initialPhysicalSignature=physicalFingerprint(instances,catalog,settings);
  const validation=await validateConstruction(instances,catalog,settings,p=>{onProgress(p);if(p.stage==='Assembly'&&(p.placed===1||p.placed%5===0))console.log(JSON.stringify({freshProof:n,assemblyPrefix:p.placed,total:p.total}));});
  checks.push({number:n,initialPhysicalSignature,initialPhysicalSignatureSha256:sha(initialPhysicalSignature),status:validation.status,passed:validation.passed,prefixes:validation.assembly.steps.length});
  console.log(JSON.stringify({freshProof:n,status:validation.status,passed:validation.passed,prefixes:validation.assembly.steps.length}));
  return validation;
 }
});
const output={schema:'blocklab-evolution-proof-v1',catalog:DEFAULT_CATALOG,settings:DEFAULT_PHYSICS,...result,experiment:{...experiment,fullProofChecks:checks}};
fs.writeFileSync(file,JSON.stringify(output,null,2));
if(result.results.length===3)fs.writeFileSync('examples/evolution-25-proof.json',JSON.stringify(output,null,2));
console.log(JSON.stringify({final:true,config:result.config,stats:result.stats,experiment:{...experiment,fullProofChecks:checks.map(c=>({...c,initialPhysicalSignature:undefined}))},results:result.results.map(r=>({id:r.id,pieces:r.instances.length,generation:r.evolution.generation,origin:r.evolution.origin,all8:r.validation.gates.every(g=>g.passed===true),robust:r.validation.robustness.passedTrials,prefixes:r.validation.assembly.steps.length,score:r.score,heightMm:r.fitness.features.details.heightMm})),rejected:result.rejected.map(r=>({id:r.id,reason:r.reason}))}));
