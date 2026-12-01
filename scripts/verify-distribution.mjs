import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {fileURLToPath} from 'node:url';
import {DEFAULT_CATALOG} from '../src/catalog.js';
import {inventoryTotals,inventoryCheck} from '../src/inventory.js';
import {DEFAULT_EVOLUTION_CONFIG,EVOLUTION_VERSION,normalizeEvolutionConfig} from '../src/evolution.js';
import {constructionKey} from '../src/uniqueness.js';
import {verifyConstructionLibrary} from './verify-construction-library.mjs';
const root=fileURLToPath(new URL('../',import.meta.url));
const dist=path.join(root,'dist');const html=fs.readFileSync(path.join(dist,'index.html'),'utf8');
assert(!/<(?:script|link)[^>]+(?:src|href)=["']https?:/i.test(html),'Distribution must not request remote scripts/styles.');
const files=fs.readdirSync(path.join(dist,'assets'));assert(files.some(f=>f.startsWith('search-worker-')&&f.endsWith('.js')),'Bundled search worker missing');
const entryScript=files.find(f=>f.startsWith('index-')&&f.endsWith('.js')),workerScript=files.find(f=>f.startsWith('search-worker-')&&f.endsWith('.js'));
assert(fs.readFileSync(path.join(dist,'assets',entryScript),'utf8').includes('Quick create'),'Quick create interface missing from compiled application.');
assert(fs.readFileSync(path.join(dist,'assets',workerScript),'utf8').includes('evolution-done'),'Evolution action missing from compiled worker.');
for(const asset of [...html.matchAll(/(?:src|href)="(\.\/[^\"]+)"/g)])assert(fs.existsSync(path.join(dist,asset[1])),'Missing asset '+asset[1]);
const examples=JSON.parse(fs.readFileSync(path.join(dist,'examples.json'),'utf8'));
assert.equal(examples.inventoryVersion,'2.0');assert.equal(examples.results.length,10);for(const result of examples.results){assert(result.validation.passed);assert(result.validation.gates.every(g=>g.passed));assert.equal(result.validation.assembly.steps.length,result.instances.length);assert(inventoryCheck(result.instances,DEFAULT_CATALOG).passed)}
assert(examples.colorVariations.complete);assert(examples.colorVariations.results.every(r=>r.validation.passed));assert(examples.simultaneous.passed);
assert.equal(inventoryTotals(DEFAULT_CATALOG).totalPieces,100);
const evolved25=JSON.parse(fs.readFileSync(path.join(root,'examples/evolution-25-proof.json'),'utf8'));
const proof50=JSON.parse(fs.readFileSync(path.join(root,'examples/evolution-50-proof.json'),'utf8'));
assert(proof50.complete&&proof50.fullPhysicalValidationPerformed);
const evolved50={catalog:DEFAULT_CATALOG,results:proof50.runs.flatMap(run=>run.bestCandidates)};
assert.deepEqual(evolved25.config,normalizeEvolutionConfig(DEFAULT_EVOLUTION_CONFIG,DEFAULT_CATALOG),'The measured 25-piece campaign must match the shipped default configuration.');
assert.equal(evolved25.stats.algorithmVersion,EVOLUTION_VERSION);
assert.equal(evolved25.results.length,3);assert.equal(evolved50.results.length,1);
const keys=new Set();
for(const [campaign,count] of [[evolved25,25],[evolved50,50]])for(const result of campaign.results){
 const v=result.validation;assert.equal(result.instances.length,count);assert(inventoryCheck(result.instances,campaign.catalog).passed);
 assert(v.passed&&v.gates.length===8&&v.gates.every(g=>g.passed));assert(v.nominal.passed&&v.nominal.metrics.time>=10);
 assert(v.robustness.passed&&v.robustness.trials===3&&v.robustness.passedTrials===3&&v.robustness.runs.every(r=>r.passed&&r.metrics.time>=10));
 assert(v.assembly.passed&&v.assembly.steps.length===count&&v.assembly.steps.every(s=>s.prefixDurationSeconds>=10));
 if(count===25)keys.add(constructionKey(result.instances,campaign.catalog,{level:'geometry'}));
}
assert.equal(keys.size,3,'The default campaign must contain three distinct geometries.');
const constructionLibrary=await verifyConstructionLibrary(dist);
console.log(JSON.stringify({builtEntry:true,localAssets:files,offlineDependencyReferences:true,validatedReferenceCounts:examples.results.map(r=>r.instances.length),evolutionEvidence:{algorithmVersion:EVOLUTION_VERSION,defaultConfigurationMatches:true,distinct25PieceBuilds:keys.size,accepted50PieceBuilds:evolved50.results.length},constructionLibrary,totalBytes:files.reduce((s,f)=>s+fs.statSync(path.join(dist,'assets',f)).size,0)},null,2));
