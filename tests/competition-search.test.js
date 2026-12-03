import test from 'node:test';
import assert from 'node:assert/strict';
import {runCompetition} from '../src/competition-search.js';
import {DEFAULT_CATALOG} from '../src/catalog.js';
import {DEFAULT_PHYSICS} from '../src/physics.js';
import {validateConstruction,physicalFingerprint} from '../src/validation.js';
import {competitionReadiness} from '../src/competition.js';
import {inventoryCheck,INVENTORY_COLORS} from '../src/inventory.js';
import {constructionKey} from '../src/uniqueness.js';

const clone=value=>structuredClone(value),q={x:0,y:0,z:0,w:1};
const small={opponents:1,count:2,seed:42,effort:'quick',population:4,generations:2,physicsBudget:3,attemptsPerPlayer:3};
const piece=(id,type='P04',x=0,z=0,color='red',rotation=q)=>({id,type,color,position:{x,y:DEFAULT_CATALOG.find(t=>t.id===type).dimensions.y/2,z},rotation:{...rotation}});
function scriptedEvolution(make){let calls=0;const availableCounts=[];const evolve=async(input,catalog,settings,hooks)=>{const call=calls++;availableCounts.push(catalog.reduce((n,t)=>n+t.quantity,0));const instances=make(call,catalog),validation=await hooks.validate(instances,catalog,settings,()=>{});return {results:validation.passed?[{id:'source-'+call,name:'Source',instances:validation.settled,validation}]:[],config:input,stats:{candidates:1,evaluated:1,physicalChecks:1}};};return {evolve,get calls(){return calls;},availableCounts};}
function assertReady(match){assert.equal(match.ready,true,match.reason+' '+JSON.stringify(match.rejected));assert.equal(match.passed,true);assert.equal(match.complete,true);assert.equal(match.partial,false);assert.equal(match.players.length,match.config.totalPlayers);assert.equal(match.jointInventory.passed,true);assert.equal(competitionReadiness(match,DEFAULT_CATALOG,DEFAULT_PHYSICS).ready,true);const serials=match.players.flatMap(p=>p.instances.map(i=>i.physicalId));assert.equal(new Set(serials).size,serials.length);for(const p of match.players){assert.equal(p.instances.length,match.config.count);assert.equal(p.validation.gates.length,8);assert.ok(p.validation.gates.every(g=>g.passed===true));assert.equal(p.validation.nominal.passed,true);assert.ok(p.validation.nominal.metrics.elapsed>=10-1e-8);assert.equal(p.validation.robustness.passedTrials,3);assert.equal(p.validation.assembly.steps.length,p.instances.length);assert.ok(p.validation.assembly.steps.every(s=>s.prefixDurationSeconds>=10-1e-8));assert.deepEqual(new Set(p.validation.assembly.steps.map(s=>s.instanceId)),new Set(p.instances.map(i=>i.id)));assert.equal(inventoryCheck(p.instances,DEFAULT_CATALOG).passed,true);}}

test('real symmetry evolution produces two identical painted builds from one freshly validated design',async()=>{
 const match=await runCompetition({...small,mode:'symmetry'},DEFAULT_CATALOG,DEFAULT_PHYSICS);assertReady(match);assert.equal(new Set(match.players.map(p=>constructionKey(p.instances,DEFAULT_CATALOG,{level:'color'}))).size,1);assert.equal(new Set(match.players.map(p=>physicalFingerprint(p.instances,DEFAULT_CATALOG,DEFAULT_PHYSICS))).size,1);assert.equal(match.stats.identicalCopiesReused,1);assert.equal(match.runs.length,1);assert.ok(match.stats.physicalChecks>=1);assert.notEqual(match.players[0].instances[0].id,match.players[1].instances[0].id);
});

test('real non-symmetry evolution produces equal exact counts with distinct geometry and disjoint stock',async()=>{
 const match=await runCompetition({...small,mode:'non-symmetry'},DEFAULT_CATALOG,DEFAULT_PHYSICS);assertReady(match);assert.equal(new Set(match.players.map(p=>constructionKey(p.instances,DEFAULT_CATALOG,{level:'geometry',mirrorEquivalent:true}))).size,2);assert.ok(match.stats.physicalChecks>=2);assert.equal(match.stats.identicalCopiesReused,0);assert.equal(match.stats.totalRequested,4);
});

test('non-symmetry recolors do not count as new builds and are retried against unchanged remaining stock',async()=>{
 const fake=scriptedEvolution(call=>[piece('p',call<2?'P04':'P09',0,0,call===1?'green':'red')]);
 const match=await runCompetition({opponents:1,count:1,mode:'non-symmetry',attemptsPerPlayer:2},DEFAULT_CATALOG,DEFAULT_PHYSICS,{evolve:fake.evolve});assertReady(match);assert.equal(fake.calls,3);assert.deepEqual(fake.availableCounts,[100,99,99]);assert.equal(match.stats.duplicateGeometries,1);assert.equal(match.players[1].instances[0].type,'P09');
});

test('already assigned geometry is excluded during cheap planning before another full proof is spent',async()=>{
 let calls=0,excluded=false;const evolve=async(input,catalog,settings,hooks)=>{const index=calls++;if(index===1){const screen=await hooks.screen([piece('duplicate')],catalog,settings,input,null);assert.equal(screen.passed,false);assert.match(screen.reason,/already assigned/);excluded=true;}const instances=[piece('p',index===0?'P04':'P09')],validation=await hooks.validate(instances,catalog,settings,()=>{});return {results:[{id:'fresh-'+index,instances:validation.settled,validation}],stats:{candidates:1,evaluated:1}};};
 const match=await runCompetition({opponents:1,count:1,mode:'non-symmetry'},DEFAULT_CATALOG,DEFAULT_PHYSICS,{evolve});assertReady(match);assert.equal(excluded,true);assert.equal(match.stats.physicalChecks,2);assert.equal(calls,2);
});

test('mirrored structures are retried before appending a player rather than finalizing an invalid partial match',async()=>{
 const fake=scriptedEvolution(call=>{const reflected=call===1;return [piece('a','P04'),piece('b','P02',reflected?-90:90),piece('c','P09',0,call===2?100:70,'red',reflected?{x:0,y:1,z:0,w:0}:q)];});
 const match=await runCompetition({opponents:1,count:3,mode:'non-symmetry',attemptsPerPlayer:2},DEFAULT_CATALOG,DEFAULT_PHYSICS,{evolve:fake.evolve});assertReady(match);assert.equal(fake.calls,3);assert.equal(match.stats.duplicateGeometries,1);
});

test('bounded duplicate shortfall preserves validated first player without claiming impossibility or readiness',async()=>{
 const fake=scriptedEvolution(()=>[piece('p')]);const match=await runCompetition({opponents:1,count:1,mode:'non-symmetry',attemptsPerPlayer:2},DEFAULT_CATALOG,DEFAULT_PHYSICS,{evolve:fake.evolve});assert.equal(match.ready,false);assert.equal(match.complete,false);assert.equal(match.partial,true);assert.equal(match.players.length,1);assert.equal(match.players[0].validation.passed,true);assert.equal(fake.calls,3);assert.match(match.reason,/not proof of impossibility/);assert.equal(competitionReadiness(match,DEFAULT_CATALOG,DEFAULT_PHYSICS).ready,false);
});

test('a supplied old local certificate cannot be used as this run\'s fresh generated prototype',async()=>{
 const instances=[piece('old')],validation=await validateConstruction(instances,DEFAULT_CATALOG,DEFAULT_PHYSICS);assert.equal(validation.passed,true);
 const match=await runCompetition({opponents:1,count:1,mode:'symmetry',attemptsPerPlayer:1},DEFAULT_CATALOG,DEFAULT_PHYSICS,{evolve:async()=>({results:[{id:'old',freshlyGenerated:true,instances:validation.settled,validation}],stats:{}})});assert.equal(match.ready,false);assert.equal(match.players.length,0);assert.equal(match.stats.physicalChecks,0);assert.match(JSON.stringify(match.rejected),/in-run/);
});

test('weaker settings and inflated imported stock cannot bypass strict competitive preflight',async()=>{
 let calls=0;const evolve=async()=>{calls++;throw Error('Must not generate.');};
 for(const settings of [{...DEFAULT_PHYSICS,duration:1},{...DEFAULT_PHYSICS,robustTrials:0},{...DEFAULT_PHYSICS,robustPassRate:.5}]){const match=await runCompetition({...small,mode:'symmetry'},DEFAULT_CATALOG,settings,{evolve});assert.equal(match.ready,false);assert.match(match.reason,/require/);}
 const inflated=DEFAULT_CATALOG.map(t=>({...clone(t),quantity:t.quantity*10,colorInventory:Object.fromEntries(INVENTORY_COLORS.map(c=>[c,t.colorInventory[c]*10])),colorEnabled:Object.fromEntries(INVENTORY_COLORS.map(c=>[c,t.colorInventory[c]*10]))}));const match=await runCompetition({opponents:1,count:51,mode:'non-symmetry'},inflated,DEFAULT_PHYSICS,{evolve});assert.equal(match.ready,false);assert.equal(match.preflight.availableTotal,100);assert.equal(calls,0);
});

test('reservations stay unavailable to all symmetry copies and exact serial assignments remain original',async()=>{
 const reserved={id:'existing',name:'Existing',instances:[{...piece('reserved'),physicalId:'P04-RED-001'}]},fake=scriptedEvolution(()=>[piece('p')]);
 const match=await runCompetition({opponents:1,count:1,mode:'symmetry',reservations:[reserved]},DEFAULT_CATALOG,DEFAULT_PHYSICS,{evolve:fake.evolve});assertReady(match);const serials=match.players.flatMap(p=>p.instances.map(i=>i.physicalId));assert.deepEqual(serials,['P04-RED-002','P04-RED-003']);assert.equal(match.preflight.availableTotal,99);assert.equal(fake.calls,1);assert.equal(match.stats.physicalChecks,1);
});

test('pause yields, then cancellation preserves an allocated partial without advertising a match ready',async()=>{
 for(const mode of ['symmetry','non-symmetry']){
  let paused=true,cancelled=false;setTimeout(()=>{paused=false;},10);const fake=scriptedEvolution(()=>[piece('p')]);const match=await runCompetition({opponents:1,count:1,mode},DEFAULT_CATALOG,DEFAULT_PHYSICS,{evolve:fake.evolve,isPaused:()=>paused,isCancelled:()=>cancelled,onProgress:p=>{if(p.completedPlayers===1)cancelled=true;}});assert.equal(paused,false);assert.equal(match.cancelled,true);assert.equal(match.ready,false);assert.equal(match.players.length,1);assert.equal(match.players[0].validation.passed,true);assert.equal(match.stats.completedPlayers,1);
 }
});
