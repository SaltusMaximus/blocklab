import test from 'node:test';
import assert from 'node:assert/strict';
import {DEFAULT_CATALOG} from '../src/catalog.js';
import {DEFAULT_PHYSICS} from '../src/physics.js';
import {effectiveCatalog,inventoryCheck} from '../src/inventory.js';
import {staticCheck,validateConstruction} from '../src/validation.js';
import {constructionKey} from '../src/uniqueness.js';
import {seededRandom} from '../src/search.js';
import {DEFAULT_EVOLUTION_CONFIG,EVOLUTION_EFFORTS,EVOLUTION_LIMITS,normalizeEvolutionConfig,createGenome,crossoverGenomes,mutateGenome,decodeGenome,screenEvolutionCandidate,dynamicProbeDecision,probeInsertionDecision,evolutionFeatures,scoreEvolutionFitness,planEvolution,runEvolution} from '../src/evolution.js';

const clone=x=>structuredClone(x),q={x:0,y:0,z:0,w:1},zeroWeights=()=>Object.fromEntries(Object.keys(DEFAULT_EVOLUTION_CONFIG.weights).map(k=>[k,0]));
const cubes=()=>effectiveCatalog(DEFAULT_CATALOG.filter(t=>t.id==='P04'));
const fast={...DEFAULT_PHYSICS,duration:1,robustTrials:0};
const piece=(id,x,y,z=0,type='P04',rotation=q)=>({id,type,color:'red',position:{x,y,z},rotation:{...rotation}});
const small={count:6,targetResults:1,population:4,generations:3,physicsBudget:1,seed:42};

test('defaults, effort budgets and exported UI limits are explicit and scale with requested results',()=>{
  const c=normalizeEvolutionConfig({},DEFAULT_CATALOG);assert.equal(c.count,25);assert.equal(c.targetResults,3);assert.equal(c.effort,'quick');assert.equal(c.population,8);assert.equal(c.generations,3);assert.equal(c.physicsBudget,6);assert.deepEqual(c.weights,DEFAULT_EVOLUTION_CONFIG.weights);assert.equal(EVOLUTION_LIMITS.targetResults,50);assert.equal(normalizeEvolutionConfig({targetResults:1},DEFAULT_CATALOG).physicsBudget,3);assert.equal(normalizeEvolutionConfig({targetResults:10},DEFAULT_CATALOG).physicsBudget,20);
  for(const effort of Object.keys(EVOLUTION_EFFORTS)){const r=normalizeEvolutionConfig({count:25,targetResults:10,effort},DEFAULT_CATALOG);assert.ok(r.physicsBudget>=10);assert.equal(r.population,EVOLUTION_EFFORTS[effort].population);}
  assert.throws(()=>normalizeEvolutionConfig({count:25,targetResults:3,physicsBudget:2},DEFAULT_CATALOG),/cannot supply/);assert.throws(()=>normalizeEvolutionConfig({count:101},DEFAULT_CATALOG),/only 100/);
});
test('invalid preferences, dimensions, seeds, effort and unsupported resume never silently change a request',()=>{
  for(const bad of [{count:2.5},{targetResults:51},{weights:{height:-1}},{weights:{height:101}},{weights:{paint:5}},{effort:'unlimited'},{seed:-1},{population:3},{generations:0},{maxWidthMm:0},{checkpoint:{cursor:3}}])assert.throws(()=>normalizeEvolutionConfig(bad,DEFAULT_CATALOG));
});
test('genomes are seeded and repaired to exact legal geometry quantities',()=>{
  for(const count of [25,50,100]){const config=normalizeEvolutionConfig({count,targetResults:1},DEFAULT_CATALOG),a=createGenome(config,DEFAULT_CATALOG,seededRandom(42),'same'),b=createGenome(config,DEFAULT_CATALOG,seededRandom(42),'same');assert.deepEqual(a,b);assert.equal(a.slots.length,count);for(const t of DEFAULT_CATALOG)assert.ok(a.slots.filter(s=>s.type===t.id).length<=t.quantity);}
});
test('crossover genuinely inherits a bounded locus from both parents without mutating them',()=>{
  const catalog=cubes(),config=normalizeEvolutionConfig(small,catalog),a=createGenome(config,catalog,seededRandom(1),'a'),b=createGenome(config,catalog,seededRandom(2),'b');a.slots.forEach(s=>s.parentMarker='a');b.slots.forEach(s=>s.parentMarker='b');const before=[clone(a),clone(b)],child=crossoverGenomes(a,b,seededRandom(4),'child');
  assert.deepEqual(child.parents,['a','b']);assert.equal(child.origin,'crossover');assert.ok(child.crossover.right>child.crossover.left);for(let i=0;i<child.slots.length;i++)assert.equal(child.slots[i].parentMarker,i>=child.crossover.left&&i<child.crossover.right?'b':'a');assert.deepEqual([a,b],before);
});
test('mutation evolves layout/type/order genes, while a zero mutation rate preserves them',()=>{
  const config=normalizeEvolutionConfig({count:25,targetResults:1},DEFAULT_CATALOG),g=createGenome(config,DEFAULT_CATALOG,seededRandom(42),'a');g.symmetry=.2;
  const untouched=mutateGenome(g,{...config,mutationRate:0},DEFAULT_CATALOG,seededRandom(7),'same');assert.deepEqual(untouched.slots,g.slots);assert.equal(untouched.randomKey,g.randomKey);assert.equal(untouched.mutationCount,0);
  const changed=mutateGenome(g,{...config,mutationRate:1},DEFAULT_CATALOG,seededRandom(7),'mutated');assert.ok(changed.mutationCount>=25);assert.notDeepEqual(changed.slots,g.slots);assert.equal(changed.slots.length,25);for(const t of DEFAULT_CATALOG)assert.ok(changed.slots.filter(s=>s.type===t.id).length<=t.quantity);
});
test('decoded prefixes use real planar supports, legal colors, clear envelopes and exact counts',()=>{
  const catalog=cubes(),config=normalizeEvolutionConfig(small,catalog),g=createGenome(config,catalog,seededRandom(42),'g');g.symmetry=.2;const decoded=decodeGenome(g,catalog,config,DEFAULT_PHYSICS);assert.equal(decoded.passed,true,decoded.reason);assert.equal(decoded.instances.length,6);assert.equal(inventoryCheck(decoded.instances,catalog).passed,true);assert.ok(decoded.nodes.every(n=>n.margin>=DEFAULT_PHYSICS.minimumMarginMm));
  for(let n=1;n<=6;n++)assert.equal(staticCheck(decoded.instances.slice(0,n),catalog,DEFAULT_PHYSICS).passed,true,`prefix ${n}`);
  const screen=screenEvolutionCandidate(decoded.instances,catalog,DEFAULT_PHYSICS,config,decoded);assert.equal(screen.passed,true,screen.reason);assert.equal(screen.static.passed,true);assert.equal(screen.physicalValidationPerformed,false);
});
test('weighted fitness is a normalized mean; zero disables a feature and all-zero is seeded random/diverse',()=>{
  const a={height:.9,width:.1,stacking:.8,shapeVariety:.5,symmetry:0,novelty:.1,stability:.8},b={...a,height:.2,width:.9};
  assert.ok(scoreEvolutionFitness(a,{...zeroWeights(),height:100}).total>scoreEvolutionFitness(b,{...zeroWeights(),height:100}).total);assert.ok(scoreEvolutionFitness(a,{...zeroWeights(),width:100}).total<scoreEvolutionFitness(b,{...zeroWeights(),width:100}).total);
  const disabled={...zeroWeights(),width:50};assert.equal(scoreEvolutionFitness(a,disabled).total,scoreEvolutionFitness({...a,height:0},disabled).total);
  const random=scoreEvolutionFitness(a,zeroWeights(),{randomValue:.3});assert.equal(random.mode,'seeded-random-diverse');assert.ok(Number.isFinite(random.total));assert.equal(random.total,scoreEvolutionFitness(a,zeroWeights(),{randomValue:.3}).total);
});
test('short rejection probes use only sticky trajectory limits, never transient settling or penetration',()=>{
  const unsettled={diverged:false,maxDisplacementMm:.1,maxRotationDeg:.1,speedMmS:999,angularSpeed:999,tailMaxSpeedMmS:999,maxPenetrationMm:2};
  assert.equal(dynamicProbeDecision(unsettled,DEFAULT_PHYSICS).passed,true);
  assert.equal(dynamicProbeDecision({...unsettled,maxDisplacementMm:1.51},DEFAULT_PHYSICS).passed,false);assert.equal(dynamicProbeDecision({...unsettled,maxRotationDeg:2.01},DEFAULT_PHYSICS).passed,false);assert.equal(dynamicProbeDecision({...unsettled,diverged:true},DEFAULT_PHYSICS).passed,false);
});

test('probe insertion checks decoder-order prefixes without future upper blocks as obstacles',()=>{
  const stack=[piece('base',0,15),piece('middle',0,45.02),piece('cap',0,75.04)],decision=probeInsertionDecision(stack,DEFAULT_CATALOG,DEFAULT_PHYSICS);
  assert.equal(decision.passed,true);assert.deepEqual(decision.blocked,[]);assert.ok(decision.scope.includes('not proof'));
});

test('probe insertion conservatively prunes compressed settled target access before full proof',()=>{
  const compressed=[piece('base',0,15),piece('upper',0,44.9)],decision=probeInsertionDecision(compressed,DEFAULT_CATALOG,DEFAULT_PHYSICS);
  assert.equal(decision.passed,false);assert.deepEqual(decision.blocked,[{instanceId:'upper',obstacles:['base']}]);
  assert.equal(dynamicProbeDecision({diverged:false,maxDisplacementMm:.12,maxRotationDeg:.01},DEFAULT_PHYSICS).passed,true,'This is a separate conservative sampler heuristic, not sticky-motion rejection.');
});
test('evolution keeps arches available as caps without creating concave arch bearing parents',()=>{
  const config=normalizeEvolutionConfig({count:25,targetResults:1},DEFAULT_CATALOG),genome=createGenome(config,DEFAULT_CATALOG,seededRandom(42),'arch-cap');genome.symmetry=.2;genome.stackBias=.95;const decoded=decodeGenome(genome,DEFAULT_CATALOG,config,DEFAULT_PHYSICS);assert.equal(decoded.passed,true,decoded.reason);assert.ok(decoded.instances.some(p=>p.type==='P08'));assert.ok(decoded.nodes.every(n=>n.parent<0||decoded.instances[n.parent].type!=='P08'));
});
test('height preferences reward taller layouts and width is invariant under a global quarter-turn',()=>{
  const row=[piece('a',0,15),piece('b',30,15)],tower=[piece('a',0,15),piece('b',0,45)],t=evolutionFeatures(tower,DEFAULT_CATALOG),r=evolutionFeatures(row,DEFAULT_CATALOG);assert.ok(t.height>r.height);
  const rotated=row.map(p=>({...p,position:{x:p.position.z,y:p.position.y,z:-p.position.x},rotation:{x:0,y:Math.SQRT1_2,z:0,w:Math.SQRT1_2}}));assert.equal(evolutionFeatures(rotated,DEFAULT_CATALOG).width,r.width);
});
test('symmetry scores require mirrored geometry orientation, not only matching triangle centers',()=>{
  const wrong=[piece('left',-30,15,0,'P09'),piece('right',30,15,0,'P09')],correct=clone(wrong);correct[1].rotation={x:0,y:1,z:0,w:0};const a=evolutionFeatures(wrong,DEFAULT_CATALOG),b=evolutionFeatures(correct,DEFAULT_CATALOG);assert.equal(a.symmetry,0);assert.equal(b.symmetry,1);
});
test('support-tree cohesion distinguishes a stack from disconnected flat pieces',()=>{
  const instances=[piece('a',0,15),piece('b',0,45),piece('c',0,75)],stack=evolutionFeatures(instances,DEFAULT_CATALOG,{screen:{nodes:[{parent:-1},{parent:0},{parent:1}],minimumMarginMm:15}}),flat=evolutionFeatures(instances.map((p,i)=>({...p,position:{x:i*45,y:15,z:0}})),DEFAULT_CATALOG,{screen:{nodes:[{parent:-1},{parent:-1},{parent:-1}],minimumMarginMm:15}});assert.ok(stack.stacking>flat.stacking);assert.equal(stack.details.largestConnectedFraction,1);assert.ok(stack.details.cohesionModel.includes('not all physical contacts'));
});
test('planning performs real selection, crossover, mutation, elitism and immigrants over every generation',async()=>{
  const catalog=cubes(),config={...small,generations:4,crossoverRate:1,mutationRate:1},plan=await planEvolution(config,catalog,fast);assert.equal(plan.stats.generation,4);assert.equal(plan.stats.candidates,16);assert.ok(plan.stats.crossovers>0);assert.ok(plan.stats.mutations>0);assert.ok(plan.stats.immigrants>0);assert.ok(plan.stats.staticCacheHits>0);assert.ok(plan.stats.probeChecks>0);assert.ok(plan.candidates.length>1);assert.equal(plan.stats.physicalChecks,0);assert.deepEqual(plan.results,[]);assert.ok(plan.candidates.every(c=>c.provisional&&c.screen.static.passed&&c.screen.probe.decision.passed&&c.screen.probe.insertion.passed));
});
test('fixed seeds reproduce the evolved candidate geometry and single-height elitism retains its best fitness',async()=>{
  const catalog=cubes(),config={...small,weights:{...zeroWeights(),height:100}},a=await planEvolution(config,catalog,fast),b=await planEvolution(config,catalog,fast);assert.deepEqual(a.candidates.map(c=>[c.geometryKey,c.fitness.total]),b.candidates.map(c=>[c.geometryKey,c.fitness.total]));for(let i=1;i<a.history.length;i++)assert.ok(a.history[i].bestScore>=a.history[i-1].bestScore-1e-12);
});
test('screen failures cannot enter parent populations or cause unnecessary physical validation',async()=>{
  let calls=0;const run=await runEvolution({...small,generations:2},cubes(),fast,{screen:()=>({passed:false,reason:'Explicit test screening rejection'}),validate:()=>{calls++;throw Error('Must not run');}});assert.equal(calls,0);assert.equal(run.results.length,0);assert.equal(run.stats.accepted,0);assert.equal(run.stats.screened,0);assert.equal(run.stats.complete,true);assert.equal(run.stats.partial,true);
});
test('pause yields and cancellation preserves honest partial planning without resume claims',async()=>{
  let paused=true,cancelled=false;setTimeout(()=>{paused=false;},5);const plan=await planEvolution(small,cubes(),fast,{isPaused:()=>paused,isCancelled:()=>cancelled,onProgress:p=>{if(p.candidates>=2)cancelled=true;}});assert.equal(paused,false);assert.equal(plan.stats.cancelled,true);assert.equal(plan.stats.complete,false);assert.equal(plan.checkpoint,null);assert.equal(plan.stats.resumable,false);assert.deepEqual(plan.results,[]);
});
test('full proof emits only complete actual default-physics results after all planning generations',async()=>{
  const emitted=[],progress=[];let validationCalls=0;const run=await runEvolution({count:2,targetResults:1,population:4,generations:2,physicsBudget:3,seed:42},DEFAULT_CATALOG,DEFAULT_PHYSICS,{onProgress:p=>progress.push(p),validate:async(instances,catalog,settings,update)=>{validationCalls++;assert.equal(settings.duration,10);assert.equal(settings.robustTrials,3);assert.equal(progress.at(-1).generation,2);return validateConstruction(instances,catalog,settings,update);},onResult:r=>emitted.push(clone(r))});
  assert.equal(run.results.length,1,JSON.stringify(run.rejected.map(r=>r.reason)));assert.equal(emitted.length,1);assert.equal(validationCalls,run.stats.physicalChecks);assert.ok(validationCalls<=3);assert.equal(run.stats.generation,2);assert.ok(progress.filter(p=>p.phase==='planning').every(p=>p.complete===false));
  const result=run.results[0],v=result.validation;assert.equal(result.instances.length,2);assert.equal(v.gates.length,8);assert.ok(v.gates.every(g=>g.passed===true));assert.equal(v.robustness.passedTrials,3);assert.equal(v.assembly.steps.length,2);assert.ok(v.assembly.steps.every(s=>s.prefixDurationSeconds>=10-1e-9));assert.equal(inventoryCheck(result.instances,DEFAULT_CATALOG).passed,true);assert.equal(new Set(result.instances.map(p=>p.physicalId)).size,2);assert.equal(emitted[0].id,result.id);assert.equal(emitted[0].name,result.name);assert.equal(result.fitness.optimal,false);
});
test('cancel after one physical proof keeps that accepted build and emits it exactly once',async()=>{
  let cancelled=false;const emitted=[];const run=await runEvolution({count:1,targetResults:3,population:4,generations:2,physicsBudget:3,seed:42},DEFAULT_CATALOG,fast,{isCancelled:()=>cancelled,validate:async(...args)=>{const v=await validateConstruction(...args);if(v.passed)cancelled=true;return v;},onResult:r=>emitted.push(r.id)});assert.equal(run.stats.cancelled,true);assert.equal(run.results.length,1);assert.deepEqual(emitted,run.results.map(r=>r.id));assert.equal(run.results[0].validation.passed,true);assert.equal(run.stats.partial,true);
});
test('an incomplete or forged partial acceptance object never becomes an evolutionary result',async()=>{
  const run=await runEvolution({count:1,targetResults:1,population:4,generations:1,physicsBudget:1,seed:42},DEFAULT_CATALOG,fast,{validate:async instances=>({passed:true,gates:[],nominal:{passed:true},assembly:{passed:true,steps:instances.map(p=>({instanceId:p.id}))},settled:instances})});assert.equal(run.results.length,0);assert.equal(run.stats.accepted,0);assert.equal(run.stats.partial,true);
});
test('bounded result shortfall and physical errors remain explicit without changing counts or limits',async()=>{
  const run=await runEvolution({count:1,targetResults:1,population:4,generations:2,physicsBudget:1,seed:42},DEFAULT_CATALOG,fast,{validate:async()=>{throw Error('Explicit test physical failure')}});assert.equal(run.results.length,0);assert.equal(run.config.count,1);assert.equal(run.config.physicsBudget,1);assert.equal(run.stats.physicalChecks,1);assert.ok(run.rejected.some(r=>r.reason.includes('Explicit test physical failure')));assert.ok(run.reason.includes('not proof of impossibility'));
});
