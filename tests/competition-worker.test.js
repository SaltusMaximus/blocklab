import test from 'node:test';
import assert from 'node:assert/strict';
import {createWorkerController} from '../src/search-worker.js';
import {DEFAULT_CATALOG} from '../src/catalog.js';
import {DEFAULT_PHYSICS} from '../src/physics.js';
import {competitionReadiness} from '../src/competition.js';

const small={opponents:1,count:1,mode:'symmetry',seed:42,population:4,generations:1,physicsBudget:1,attemptsPerPlayer:1};

test('competition worker returns one whole ready match and recovers after a stock preflight failure',async()=>{
 const events=[],handle=createWorkerController(event=>events.push(event));
 await handle({action:'competition',jobId:1,config:{...small,count:51,mode:'non-symmetry'},catalog:DEFAULT_CATALOG,settings:DEFAULT_PHYSICS});
 assert.equal(events.find(e=>e.type==='competition-done'&&e.jobId===1).summary.ready,false);
 await handle({action:'competition',jobId:2,config:small,catalog:DEFAULT_CATALOG,settings:DEFAULT_PHYSICS});
 assert.equal(events.find(e=>e.type==='error'),undefined);const done=events.filter(e=>e.type==='competition-done'&&e.jobId===2);assert.equal(done.length,1);assert.equal(done[0].summary.ready,true);assert.equal(done[0].summary.players.length,2);assert.equal(competitionReadiness(done[0].summary,DEFAULT_CATALOG,DEFAULT_PHYSICS).ready,true);
 assert.ok(events.some(e=>e.type==='competition-progress'&&e.jobId===2));assert.ok(!events.some(e=>['competition-result','result','evolution-result','group-result'].includes(e.type)),'A partial player must not be published as an independently ready result.');
});

test('competition worker preserves pause/resume routing and rejects concurrent jobs',async()=>{
 const events=[];let handle,paused=false,resumed=false,requested=false;
 handle=createWorkerController(event=>{events.push(event);if(event.type==='competition-progress'&&event.jobId===3&&!requested){requested=true;paused=true;void handle({action:'pause',jobId:3});void handle({action:'competition',jobId:99,config:small,catalog:DEFAULT_CATALOG,settings:DEFAULT_PHYSICS});setTimeout(()=>{paused=false;resumed=true;void handle({action:'resume',jobId:3});},15);}if(event.type==='competition-progress'&&event.progress.physicalChecks>0)assert.equal(paused,false);});
 await handle({action:'competition',jobId:3,config:small,catalog:DEFAULT_CATALOG,settings:DEFAULT_PHYSICS});assert.equal(resumed,true);assert.match(events.find(e=>e.type==='error'&&e.jobId===99).error,/already active/);assert.equal(events.find(e=>e.type==='competition-done'&&e.jobId===3).summary.ready,true);
});

test('competition worker cancellation preserves verified partial players but never reports ready',async()=>{
 const events=[];let handle,cancelled=false;
 handle=createWorkerController(event=>{events.push(event);if(event.type==='competition-progress'&&event.progress.completedPlayers===1&&!cancelled){cancelled=true;void handle({action:'cancel',jobId:4});}});
 await handle({action:'competition',jobId:4,config:small,catalog:DEFAULT_CATALOG,settings:DEFAULT_PHYSICS});
 const summary=events.find(e=>e.type==='competition-done'&&e.jobId===4).summary;assert.equal(summary.cancelled,true);assert.equal(summary.ready,false);assert.equal(summary.complete,false);assert.equal(summary.partial,true);assert.equal(summary.players.length,1);assert.ok(summary.players[0].validation.gates.every(g=>g.passed===true));assert.equal(events.find(e=>e.type==='error'),undefined);
 await handle({action:'competition',jobId:5,config:{...small,count:51},catalog:DEFAULT_CATALOG,settings:DEFAULT_PHYSICS});assert.ok(events.find(e=>e.type==='competition-done'&&e.jobId===5),'The controller must release the cancelled job.');
});
