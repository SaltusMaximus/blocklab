import test from 'node:test';
import assert from 'node:assert/strict';
import {DEFAULT_CATALOG} from '../src/catalog.js';
import {competitionConfigForPersistence,restoreCompetitionMatch,competitionJobSignature,competitionRequestMatches,competitionResultForState} from '../src/competition-state.js';
import {prepareImportedProject,loadProjectV2,saveProjectV2,STORAGE_KEY} from '../src/project-store.js';
import {readFileSync} from 'node:fs';
import {allocateCompetitionPlayers,competitionReadiness} from '../src/competition.js';

const piece={id:'game-piece',type:'P04',color:'green',position:{x:0,y:15,z:0},rotation:{x:0,y:0,z:0,w:1}};
const forged=()=>({ready:true,passed:true,complete:true,locallyVerified:true,players:[{id:'player-1',instances:[structuredClone(piece)],validation:{passed:true,evidenceTrust:'local',physicalEvidence:{trust:'local',passed:true},gates:[{id:'inventory',passed:true}]}}]});

test('competition preferences retain valid edits without reducing a requested count to fit stock',()=>{
 const previous={opponents:3,mode:'non-symmetry',count:25,seed:99,effort:'balanced',repeatSeed:true};
 const next=competitionConfigForPersistence({opponents:NaN,count:1000,mode:'invalid',seed:-1},previous);
 assert.equal(next.opponents,3);assert.equal(next.mode,'non-symmetry');assert.equal(next.count,1000);assert.equal(next.seed,99);assert.equal(next.repeatSeed,true);
});
test('restored player evidence and match readiness are demoted without mutating the saved source',()=>{
 const source=forged(),restored=restoreCompetitionMatch(source,DEFAULT_CATALOG);
 assert.equal(restored.ready,false);assert.equal(restored.passed,false);assert.equal(restored.locallyVerified,false);assert.equal(restored.historical,true);assert.equal(restored.players[0].validation.passed,false);assert.equal(restored.players[0].validation.physicalEvidence.trust,'historical');assert.equal(source.players[0].validation.passed,true);assert.deepEqual(restored.players[0].instances,[piece]);
});
test('malformed saved competition cannot poison an otherwise usable project',()=>{
 const match=forged();match.players[0].instances[0].position.x=Infinity;
 assert.equal(restoreCompetitionMatch(match,DEFAULT_CATALOG),null);
});
test('project import and local reload cannot promote serialized competition readiness',()=>{
 const project={catalog:DEFAULT_CATALOG,instances:[piece],inventoryVersion:'2.0',competitionConfig:{opponents:1,count:5,mode:'symmetry'},competitionMatch:forged()};
 const imported=prepareImportedProject(project);assert.equal(imported.competitionMatch.ready,false);assert.equal(imported.competitionMatch.players[0].validation.passed,false);
 const values=new Map(),storage={getItem:key=>values.get(key)??null,setItem:(key,value)=>values.set(key,value)};
 saveProjectV2(project,storage);assert.ok(values.has(STORAGE_KEY));const loaded=loadProjectV2(storage);assert.equal(loaded.competitionMatch.locallyVerified,false);assert.equal(loaded.competitionMatch.historical,true);assert.equal(loaded.competitionConfig.count,5);
});
test('competition job identity changes when physical settings, stock, reservations or the game brief change',()=>{
 const config={opponents:1,count:5,mode:'symmetry'},settings={duration:10},signature=competitionJobSignature(config,DEFAULT_CATALOG,settings,[]);
 for(const other of [competitionJobSignature({...config,opponents:2},DEFAULT_CATALOG,settings,[]),competitionJobSignature(config,DEFAULT_CATALOG,{duration:11},[]),competitionJobSignature(config,[],settings,[]),competitionJobSignature(config,DEFAULT_CATALOG,settings,[{id:'reserved'}])])assert.notEqual(other,signature);
 const defaults={opponents:1,count:25,mode:'symmetry',seed:42};const original=competitionJobSignature(defaults,DEFAULT_CATALOG,settings,[]);
 for(const invalid of [null,0,NaN,undefined])assert.notEqual(competitionJobSignature({...defaults,count:invalid},DEFAULT_CATALOG,settings,[]),original,'Incomplete live edits cannot fall back to a valid default job identity.');
});
test('only a current, completely verified worker match may become locally ready',()=>{
 const summary=forged();assert.equal(competitionResultForState(summary,{readiness:{passed:true}}).locallyVerified,true);
 for(const options of [{stale:true,readiness:{passed:true}},{readiness:{passed:false,errors:['Shared stock conflict']}}]){const match=competitionResultForState(summary,options);assert.equal(match.locallyVerified,false);assert.equal(match.ready,false);assert.equal(match.passed,false);}
 assert.equal(competitionResultForState({...summary,ready:false,partial:true},{readiness:{passed:true}}).locallyVerified,false);
 const config={opponents:1,mode:'symmetry',count:5,seed:42,effort:'quick'};assert.equal(competitionRequestMatches(config,{...config}),true);for(const key of ['opponents','mode','count','seed','effort'])assert.equal(competitionRequestMatches(config,{...config,[key]:'different'}),false);
});
test('a genuine unchanged local match survives reload, while imports and changed physical settings stay historical',()=>{
 const reference=JSON.parse(readFileSync(new URL('../examples/validated-examples.json',import.meta.url),'utf8'));
 const config={opponents:1,mode:'symmetry',count:2,seed:42,effort:'quick'};
 const players=[0,1].map(index=>({...structuredClone(reference.results[0]),id:'stored-player-'+index}));
 const match={...allocateCompetitionPlayers(players,config,reference.catalog,reference.settings),locallyVerified:true};assert.equal(match.ready,true);
 const project={catalog:reference.catalog,instances:[],inventoryVersion:'2.0',settings:reference.settings,competitionConfig:config,competitionMatch:match};
 const values=new Map(),storage={getItem:key=>values.get(key)??null,setItem:(key,value)=>values.set(key,value)};
 saveProjectV2(project,storage);const loaded=loadProjectV2(storage);assert.equal(loaded.competitionMatch.ready,true);assert.equal(loaded.competitionMatch.locallyVerified,true);assert.equal(competitionReadiness(loaded.competitionMatch,loaded.catalog,loaded.settings).passed,true);
 assert.equal(prepareImportedProject(project).competitionMatch.ready,false);
 const conflict=restoreCompetitionMatch(match,reference.catalog,{trustedLocal:true,settings:reference.settings,reservations:[{id:'invalid-reservation',instances:[{...piece,type:'UNKNOWN'}]}]});assert.ok(conflict);assert.equal(conflict.ready,false);assert.equal(conflict.players.length,2);
 saveProjectV2({...project,settings:{...reference.settings,friction:reference.settings.friction+.01}},storage);assert.equal(loadProjectV2(storage).competitionMatch.ready,false);
 saveProjectV2({...project,competitionMatch:{...match,partial:true}},storage);assert.equal(loadProjectV2(storage).competitionMatch.ready,false);
});
