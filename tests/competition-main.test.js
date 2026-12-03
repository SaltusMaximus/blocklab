import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {competitionPreflight,allocateCompetitionPlayers,competitionReadiness} from '../src/competition.js';
import {competitionJobSignature,competitionRequestMatches,competitionResultForState} from '../src/competition-state.js';
import {reusePhysicalValidation} from '../src/validation.js';

const source=readFileSync(new URL('../src/main.js',import.meta.url),'utf8'),reference=JSON.parse(readFileSync(new URL('../examples/validated-examples.json',import.meta.url),'utf8'));
const clone=value=>structuredClone(value),config={opponents:1,mode:'symmetry',count:2,seed:42,effort:'quick',repeatSeed:true};
function fixture(){const players=[0,1].map(index=>({...clone(reference.results[0]),id:'match-player-'+index}));return {...allocateCompetitionPlayers(players,config,reference.catalog,reference.settings),stats:{complete:true,finished:true,totalPlayers:2,completedPlayers:2}};}
function state(){return {catalog:clone(reference.catalog),settings:clone(reference.settings),competitionConfig:clone(config),instances:[],gallery:[],reservations:[],revision:0,busy:false,paused:false};}
function functionSource(name,next){const first=source.indexOf('function '+name+'('),last=source.indexOf('function '+next+'(',first);assert.ok(first>=0&&last>first);return source.slice(first,last);}
function doneHarness(current,brief=config){
 const first=source.indexOf("if(m.type==='competition-done'){"),last=source.indexOf(" if(m.type==='evolution-progress')",first),handler=source.slice(first,last),messages=[];
 const context={competitionParameters:competitionJobSignature(brief,current.catalog,current.settings,current.reservations),competitionConfig:competitionPreflight(brief,current.catalog).config};
 const run=new Function('state','jobContext','clone','competitionJobSignature','competitionRequestMatches','competitionReadiness','competitionResultForState','getPool','activeReservations','renderAll','persist','toast','return function(m){'+handler+'}')(current,context,clone,competitionJobSignature,competitionRequestMatches,competitionReadiness,competitionResultForState,()=>current.catalog,()=>current.reservations,()=>{},()=>{},text=>messages.push(text));
 return {run,messages,context};
}
test('actual Competitive launch snapshots the full shared-pool request and preserves workspace, gallery and reservations',()=>{
 const current=state(),before=clone(current),sent=[],messages=[];
 const launch=new Function('state','clone','getPool','competitionPreflight','competitionJobSignature','activeReservations','parameterSignature','stopSimulation','worker','renderAll','renderSidebar','persist','toast','let jobId=0,jobContext;'+functionSource('generateCompetition','openCompetitionPlayer')+';return {run:generateCompetition,context:()=>jobContext};')(current,clone,()=>current.catalog,competitionPreflight,competitionJobSignature,()=>current.reservations,()=>'<physical signature>',()=>{},{postMessage:value=>sent.push(value)},()=>{},()=>{},()=>{},text=>messages.push(text));
 launch.run(clone(config));assert.equal(sent.length,1);assert.equal(sent[0].action,'competition');assert.equal(sent[0].config.count,2);assert.equal(sent[0].config.totalPlayers,2);assert.equal(sent[0].catalog.reduce((n,t)=>n+t.quantity,0),100);assert.equal(current.busy,true);assert.deepEqual(current.instances,before.instances);assert.deepEqual(current.gallery,before.gallery);assert.deepEqual(current.reservations,before.reservations);
 current.competitionConfig.count=null;assert.notEqual(launch.context().competitionParameters,competitionJobSignature(current.competitionConfig,current.catalog,current.settings,current.reservations));
});
test('actual completed-match handler accepts only the requested current joint proof without replacing the workspace',()=>{
 const current=state(),summary=fixture(),harness=doneHarness(current);current.busy=true;harness.run({type:'competition-done',summary});assert.equal(current.competitionMatch.locallyVerified,true);assert.equal(current.competitionMatch.ready,true);assert.equal(current.busy,false);assert.deepEqual(current.instances,[]);assert.deepEqual(current.gallery,[]);assert.equal(summary.locallyVerified,undefined);
});
test('actual completed-match handler marks results and counters historical after an incomplete live brief edit',()=>{
 const current=state(),harness=doneHarness(current);current.competitionConfig.count=null;harness.run({type:'competition-done',summary:fixture()});assert.equal(current.competitionMatch.ready,false);assert.equal(current.competitionMatch.stale,true);assert.equal(current.competitionStats.stale,true);assert.equal(current.competitionStats.historical,true);
});
test('actual failed-match handler retains the requested brief and the specific failure reason',()=>{
 const current=state(),harness=doneHarness(current),reason='Competitive matches require at least 10 seconds.';harness.run({type:'competition-done',summary:{passed:false,ready:false,partial:true,config:null,players:[],stats:{finished:true},reason}});assert.equal(current.competitionMatch.stale,false);assert.equal(current.competitionMatch.ready,false);assert.equal(current.competitionMatch.config.count,2);assert.equal(current.competitionMatch.reason,reason);
});
test('a ready worker payload without its requested brief cannot acquire acceptance',()=>{
 const current=state(),harness=doneHarness(current);harness.run({type:'competition-done',summary:{...fixture(),config:null}});assert.equal(current.competitionMatch.locallyVerified,false);assert.equal(current.competitionMatch.ready,false);
});
test('actual opening clones a certified player and cannot overwrite a same-named unrelated reservation',()=>{
 const current=state(),match={...fixture(),locallyVerified:true},before=clone(match),player=match.players[0],calls=[];current.competitionMatch=match;current.reservations=[{id:player.id,instances:[]}];
 const reserved=clone(current.reservations),viewport={setStep:value=>calls.push(['step',value]),setInstances:()=>calls.push(['instances']),frame:()=>calls.push(['frame'])};
 const open=new Function('state','clone','competitionReadiness','reusePhysicalValidation','getPool','toast','remember','stopSimulation','viewport','renderAll','persist','setMobileDrawer','setMobileMenu',functionSource('openCompetitionPlayer','exportCompetitionMatch')+';return openCompetitionPlayer;')(current,clone,competitionReadiness,reusePhysicalValidation,()=>current.catalog,()=>{},()=>{},()=>{},viewport,()=>{},()=>{},()=>{},()=>{});
 assert.equal(open(player,0,match),true);assert.deepEqual(current.instances,player.instances);assert.notEqual(current.instances,player.instances);assert.notEqual(current.activeRecordId,player.id);assert.match(current.activeRecordId,/^competitive-view-/);assert.deepEqual(current.reservations,reserved);assert.deepEqual(match,before);assert.equal(current.validation.passed,true);assert.ok(calls.some(call=>call[0]==='frame'));
});
