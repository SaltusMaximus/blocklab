import fs from 'node:fs';
import assert from 'node:assert/strict';
import {DEFAULT_CATALOG} from '../src/catalog.js';
import {DEFAULT_PHYSICS} from '../src/physics.js';
import {inventoryCheck} from '../src/inventory.js';
import {constructionKey} from '../src/uniqueness.js';
import {physicalFingerprint,reusePhysicalValidation} from '../src/validation.js';

const file=process.argv[2]||'examples/library-new.json',data=JSON.parse(fs.readFileSync(file,'utf8')),counts=[5,8,8,10,10,12,12,15,15,20];
assert.equal(data.complete,true,'Authoring must have completed all ten jobs.');
assert.deepEqual(data.settings,DEFAULT_PHYSICS);assert.deepEqual(data.catalog,DEFAULT_CATALOG);
assert.deepEqual(data.results.map(r=>r.instances.length),counts);
const ids=new Set(data.results.map(r=>r.id)),keys=new Set(),distanceKeys=new Set(),expectedGates=['assembly','dynamic','geometry','inventory','reproducibility','robustness','static','support'];
assert.equal(ids.size,10);assert.equal(new Set(data.results.map(r=>r.name)).size,10);
const key=instances=>constructionKey(instances,DEFAULT_CATALOG,{level:'geometry',precisionMm:1,mirrorEquivalent:true});
// An independent translation/rotation/reflection invariant descriptor ignores
// colors and every ID, using types and each body's typed distance neighborhood.
const distances=instances=>instances.map(a=>a.type+':'+instances.filter(b=>b!==a).map(b=>b.type+':'+Math.round(Math.hypot(a.position.x-b.position.x,a.position.y-b.position.y,a.position.z-b.position.z))).sort().join(',')).sort().join('|');
for(const path of ['public/examples.json','examples/evolution-25-proof.json','examples/evolution-50-proof.json']){
 for(const r of JSON.parse(fs.readFileSync(path,'utf8')).results||[])if(!ids.has(r.id)){keys.add(key(r.instances));distanceKeys.add(distances(r.instances));}
}
let prefixCount=0;
for(const r of data.results){
 const v=r.validation;assert.equal(v.passed,true);assert.deepEqual(v.gates.map(g=>g.id).sort(),expectedGates);assert.ok(v.gates.every(g=>g.passed===true));assert.deepEqual(v.settings,DEFAULT_PHYSICS);
 assert.equal(v.nominal.passed,true);assert.ok(v.nominal.metrics.elapsed>=10-1e-9);assert.equal(v.robustness.trials,3);assert.equal(v.robustness.passedTrials,3);assert.ok(v.robustness.runs.every(run=>run.passed&&run.metrics.elapsed>=10-1e-9));
 assert.equal(v.assembly.passed,true);assert.equal(v.assembly.steps.length,r.instances.length);assert.equal(new Set(v.assembly.steps.map(s=>s.instanceId)).size,r.instances.length);assert.ok(v.assembly.steps.every(s=>s.prefixDurationSeconds>=10-1e-9));prefixCount+=v.assembly.steps.length;
 assert.equal(inventoryCheck(r.instances,DEFAULT_CATALOG).passed,true);assert.equal(new Set(r.instances.map(p=>p.physicalId)).size,r.instances.length);assert.ok(r.instances.every(p=>typeof p.physicalId==='string'));
 const signature=physicalFingerprint(r.instances,DEFAULT_CATALOG,DEFAULT_PHYSICS);assert.equal(signature,v.physicalFingerprint);assert.equal(signature,v.physicalEvidence.fingerprint);assert.equal(v.physicalEvidence.trust,'local');assert.equal(reusePhysicalValidation(r,r.instances,DEFAULT_CATALOG,DEFAULT_PHYSICS).passed,true);
 const geometry=key(r.instances),distance=distances(r.instances);assert.ok(!keys.has(geometry),r.id+' duplicates a coarse mirrored geometry.');assert.ok(!distanceKeys.has(distance),r.id+' duplicates a typed pair-distance structure.');keys.add(geometry);distanceKeys.add(distance);
}
console.log(JSON.stringify({passed:true,results:data.results.length,counts,prefixes:prefixCount,nominalSeconds:10,robustTrialsEach:3,everyPrefixSeconds:10,allEightGates:true,exactPhysicalSignatures:true,exactInventory:true,geometryUniqueAgainstReferencesAndEV:true,independentTypedDistanceCheck:true,fullProofChecks:data.runs.reduce((n,r)=>n+r.checks.length,0)},null,2));
