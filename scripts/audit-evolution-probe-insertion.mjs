import fs from 'node:fs';
import {planEvolution} from '../src/evolution.js';
import {runDynamicValidation,insertionCheck,physicalFingerprint} from '../src/validation.js';
const source=JSON.parse(fs.readFileSync('examples/evolution-25-proof-continued.json','utf8'));
let lastGeneration=0;
const plan=await planEvolution(source.config,source.catalog,source.settings,{onProgress:p=>{if(p.generation!==lastGeneration){lastGeneration=p.generation;console.log(JSON.stringify({reconstructGeneration:p.generation,total:p.generations}));}}});
fs.writeFileSync('docs/evolution-plan-25-before-insertion-pruning.json',JSON.stringify({diagnosticOnly:true,catalog:plan.catalog,config:plan.config,settings:source.settings,candidates:plan.candidates,stats:plan.stats},null,2));
const expected=new Map(source.rejected.map(r=>[r.id,r.validation]));
for(const r of source.results)expected.set(r.evolution.genome.id,r.validation);
const report=[];
for(const c of plan.candidates.filter(c=>expected.has(c.id))){
 const probe=await runDynamicValidation(c.instances,plan.catalog,{...source.settings,duration:1,robustTrials:0});
 const byId=new Map(probe.settled.map(p=>[p.id,p])),placed=[],blocked=[];
 for(const original of c.instances){const active=byId.get(original.id),path=insertionCheck(active,placed,plan.catalog,source.settings);if(!path.passed)blocked.push({id:active.id,type:active.type,obstacles:path.obstacles});placed.push(active);}
 const actual=expected.get(c.id),row={id:c.id,actualStatus:actual.status,actualPassed:actual.passed,actualAssemblyPrefix:actual.assembly.steps.length,probeInsertionPassed:!blocked.length,blocked,initialPhysicalSignature:physicalFingerprint(c.instances,plan.catalog,source.settings),probeMetrics:{maxDisplacementMm:probe.metrics.maxDisplacementMm,maxRotationDeg:probe.metrics.maxRotationDeg,maxPenetrationMm:probe.metrics.maxPenetrationMm}};
 report.push(row);console.log(JSON.stringify({...row,initialPhysicalSignature:undefined}));
}
fs.writeFileSync('docs/evolution-probe-insertion-audit.json',JSON.stringify({diagnosticOnly:true,method:'One-second unmodified released dynamics; insertionCheck on its settled poses in original decoder order. A search pruning heuristic, not an acceptance certificate or proof of impossibility.',sourceFile:'examples/evolution-25-proof-continued.json',report},null,2));
console.log(JSON.stringify({final:true,candidates:report.length,acceptedRetained:report.filter(r=>r.actualPassed&&r.probeInsertionPassed).length,acceptedTotal:report.filter(r=>r.actualPassed).length,assemblyFailuresRejected:report.filter(r=>r.actualStatus==='assembly-unproven'&&!r.probeInsertionPassed).length,assemblyFailuresTotal:report.filter(r=>r.actualStatus==='assembly-unproven').length}));
