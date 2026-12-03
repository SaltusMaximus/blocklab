import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {DEFAULT_CATALOG} from '../src/catalog.js';
import {DEFAULT_PHYSICS} from '../src/physics.js';
import {ORIGINAL_INVENTORY,INVENTORY_COLORS,inventoryTotals,effectiveCatalog,addPhysicalSets,allocationSummary} from '../src/inventory.js';
import {reusePhysicalValidation,validateConstruction} from '../src/validation.js';
import {DEFAULT_COMPETITION_CONFIG,MAX_COMPETITION_OPPONENTS,normalizeCompetitionConfig,competitionPool,identicalCompetitionPool,competitionPreflight,allocateCompetitionPlayers,competitionReadiness} from '../src/competition.js';

const clone=value=>structuredClone(value);
const reference=JSON.parse(readFileSync(new URL('../examples/validated-examples.json',import.meta.url),'utf8'));
const settings=clone(reference.settings),catalog=clone(reference.catalog),original=ORIGINAL_INVENTORY.inventory;
const config=(patch={})=>({opponents:1,mode:'symmetry',count:2,seed:42,effort:'quick',...patch});
function player(index=0){return {...clone(reference.results[0]),id:`player-${index+1}`,name:`Player ${index+1}`,generatedAt:'2026-12-03T12:00:00.000Z',freshlyGenerated:true};}
function match(patch={}){return allocateCompetitionPlayers([player(),player(1)],config(patch),catalog,settings);}

test('normalization preserves explicit counts and zero seed, and rejects authored invalid values',()=>{
 assert.equal(MAX_COMPETITION_OPPONENTS,19);assert.equal(DEFAULT_COMPETITION_CONFIG.count,25);
 assert.deepEqual(normalizeCompetitionConfig({}),{opponents:1,totalPlayers:2,mode:'symmetry',count:25,seed:42,effort:'quick'});
 assert.equal(normalizeCompetitionConfig({count:1000,seed:0}).count,1000);
 assert.equal(normalizeCompetitionConfig({count:1,seed:0}).seed,0);
 for(const patch of [{opponents:0},{opponents:20},{opponents:1.5},{opponents:null},{mode:'mirror'},{mode:null},{count:0},{count:2.5},{count:null},{count:'25'},{count:1001},{seed:-1},{seed:2**32},{seed:null},{effort:'infinite'},{effort:null}]){
  assert.throws(()=>normalizeCompetitionConfig(patch),undefined,JSON.stringify(patch));assert.equal(competitionPreflight(patch).passed,false);
 }
 assert.throws(()=>normalizeCompetitionConfig(null));
 const empty=clone(DEFAULT_CATALOG).map(t=>({...t,enabled:false}));assert.equal(normalizeCompetitionConfig({},empty).count,1);assert.equal(competitionPreflight({},empty).passed,false);
});

test('preflight distinguishes total capacity from identical type-color sharing capacity',()=>{
 const same=competitionPreflight(config({count:50})),different=competitionPreflight(config({count:50,mode:'non-symmetry'}));
 assert.equal(same.availableTotal,100);assert.equal(same.totalRequested,100);assert.equal(same.maxPiecesPerPlayer,37);assert.equal(same.passed,false);assert.match(same.summary,/geometry and colors|type-color/);
 assert.equal(different.passed,true);assert.equal(different.maxPiecesPerPlayer,50);assert.equal(different.remainingIfReady,0);
 const three=competitionPreflight(config({opponents:2,count:25}));assert.equal(three.config.count,25);assert.equal(three.totalPlayers,3);assert.equal(three.totalRequested,75);assert.equal(three.passed,false);
 const explicit=competitionPreflight(config({count:51,mode:'non-symmetry'}));assert.equal(explicit.config.count,51);assert.equal(explicit.passed,false);
});

test('the competition pool retains calibration but excludes added sets and custom geometry',()=>{
 const expanded=addPhysicalSets(catalog,2);expanded.find(t=>t.id==='P04').dimensions.x=31;
 const custom={...clone(expanded[0]),id:'CUSTOM',quantity:100,colorInventory:{red:100,green:0,yellow:0,blue:0},colorEnabled:{red:100,green:0,yellow:0,blue:0}};for(const key of ['availablePhysicalIds','reservedPhysicalIds','physicalQuantity','physicalColorInventory','physicalColorEnabled','inventoryScope'])delete custom[key];expanded.push(custom);
 const before=clone(expanded),pool=competitionPool(expanded);
 assert.equal(inventoryTotals(pool).totalPieces,100);assert.equal(pool.some(t=>t.id==='CUSTOM'),false);assert.equal(pool.find(t=>t.id==='P04').dimensions.x,31);assert.deepEqual(expanded,before);
 for(const type of pool)for(const color of INVENTORY_COLORS){assert.equal(type.colorInventory[color],original[type.id][color]);assert.ok(type.availablePhysicalIds[color].every(id=>Number(id.split('-').at(-1))<=original[type.id][color]));}
 assert.deepEqual(competitionPool(pool),pool,'Capping already-effective original stock is idempotent.');
 const missing=catalog.filter(t=>t.id!=='P04');assert.equal(inventoryTotals(competitionPool(missing)).totalPieces,80);
});

test('disabled cells and original reservations survive capping without inventing replacement serials',()=>{
 const reduced=clone(catalog),cube=reduced.find(t=>t.id==='P04');cube.colorEnabled.red=2;cube.colors=cube.colors.filter(c=>c!=='blue');reduced.find(t=>t.id==='P01').enabled=false;
 assert.equal(inventoryTotals(competitionPool(reduced)).totalPieces,82);
 const piece={...clone(reference.results[0].instances[0]),id:'lock',color:'red',physicalId:'P04-RED-001'};
 const reservations=[{id:'other-project',instances:[piece]}],full=competitionPool(catalog,reservations),effective=competitionPool(effectiveCatalog(catalog,reservations));
 assert.deepEqual(effective,full);assert.equal(inventoryTotals(full).totalPieces,99);assert.equal(full.find(t=>t.id==='P04').availablePhysicalIds.red.includes(piece.physicalId),false);
 const reallocation=allocationSummary(full,[{id:'new',instances:[{...piece,id:'new',physicalId:undefined}]}]);assert.equal(reallocation.passed,true);assert.notEqual(reallocation.allocations[0].instances[0].physicalId,piece.physicalId);
 const expanded=addPhysicalSets(catalog,1),outside={...piece,physicalId:'P04-RED-010'};
 assert.equal(inventoryTotals(competitionPool(expanded,[{id:'extra-set-lock',instances:[outside]}])).totalPieces,100,'An extra-set reservation does not consume a different original piece.');
});

test('identical prototype floors every cell and can be repeated for all players without overdraw',()=>{
 for(const n of [2,3,5,20]){
  const pool=competitionPool(catalog),shared=identicalCompetitionPool(pool,n),instances=[];
  for(const type of shared)for(const color of INVENTORY_COLORS){assert.equal(type.colorInventory[color],Math.floor(original[type.id][color]/n));for(let i=0;i<type.colorInventory[color];i++)instances.push({id:`${type.id}-${color}-${i}`,type:type.id,color});}
  const allocation=allocationSummary(pool,Array.from({length:n},(_,i)=>({id:`p-${i}`,instances:clone(instances)})));assert.equal(allocation.passed,true,allocation.errors.join(' '));
  assert.equal(new Set(allocation.allocations.flatMap(p=>p.instances.map(i=>i.physicalId))).size,n*instances.length);
 }
 assert.throws(()=>identicalCompetitionPool(catalog,1));assert.throws(()=>identicalCompetitionPool(catalog,21));
});

test('identical members reuse an unchanged real proof while allocating disjoint original pieces',()=>{
 const players=[player(),player(1)],before=clone(players);players[0].instances[0].physicalId='P04-YELLOW-999';const authored=clone(players);
 const result=allocateCompetitionPlayers(players,config(),catalog,settings);
 assert.equal(result.passed,true,result.errors.join(' '));assert.equal(result.ready,true);assert.equal(result.complete,true);assert.equal(result.partial,false);assert.equal(result.allocation.passed,true);assert.equal(result.jointInventory.passed,true);assert.equal(competitionReadiness(result,catalog,settings).passed,true);
 const ids=result.players.flatMap(p=>p.instances.map(i=>i.physicalId));assert.equal(new Set(ids).size,4);assert.ok(ids.every(id=>!id.endsWith('999')));assert.deepEqual(players,authored);
 assert.deepEqual(result.players.map(p=>p.playerIndex),[0,1]);assert.equal(result.players[0].freshlyGenerated,true);assert.equal(result.players[0].generatedAt,before[0].generatedAt);
 for(const p of result.players){assert.equal(p.validation.gates.filter(g=>g.passed).length,8);assert.equal(p.validation.reuse.physicalSimulationRepeated,false);assert.deepEqual(p.validation.assembly.steps.map(s=>s.physicalId),p.instances.map(i=>i.physicalId));}
 assert.equal(result.remainingCatalog.reduce((n,t)=>n+t.quantity,0),96);
});

test('partial progress retains allocated proven members but cannot claim readiness',()=>{
 const result=allocateCompetitionPlayers([player()],config(),catalog,settings);assert.equal(result.passed,false);assert.equal(result.ready,false);assert.equal(result.complete,false);assert.equal(result.partial,true);assert.equal(result.players.length,1);assert.equal(result.players[0].validation.passed,true);assert.equal(result.jointInventory.passed,true);assert.match(result.reason,/2 completed players/);assert.ok(result.players[0].instances.every(p=>p.physicalId));
 const none=allocateCompetitionPlayers([],config(),catalog,settings);assert.equal(none.ready,false);assert.equal(none.players.length,0);
});

test('same mode requires matching paint and different mode rejects recolored geometry copies',()=>{
 const a=player(),b=player(1);b.instances[0].color='red';delete b.instances[0].physicalId;b.validation=reusePhysicalValidation(b.validation,b.instances,catalog,settings);assert.equal(b.validation.passed,true);
 const same=allocateCompetitionPlayers([a,b],config(),catalog,settings);assert.equal(same.passed,false);assert.match(same.reason,/same geometry.*colors/);
 const different=allocateCompetitionPlayers([a,b],config({mode:'non-symmetry'}),catalog,settings);assert.equal(different.passed,false);assert.match(different.reason,/different geometries/);
});

test('different mode accepts equal-size genuinely different constructions after actual full validation',async()=>{
 // One small fresh physical proof supplies the positive control. All boundary
 // cases elsewhere reuse the saved full proof; no mock simulator certifies them.
 const instances=[-30,30].map((x,i)=>({id:`ground-${i}`,type:'P04',color:'red',position:{x,y:15,z:0},rotation:{x:0,y:0,z:0,w:1}}));
 const validation=await validateConstruction(instances,catalog,DEFAULT_PHYSICS);assert.equal(validation.passed,true,validation.status);
 const flat={id:'ground-pair',name:'Ground pair',instances:validation.settled,validation};
 const result=allocateCompetitionPlayers([player(),flat],config({mode:'non-symmetry'}),catalog,settings);assert.equal(result.passed,true,result.reason);assert.equal(new Set(result.geometryKeys).size,2);assert.equal(competitionReadiness(result,catalog,settings).passed,true);
 const same=allocateCompetitionPlayers([player(),flat],config(),catalog,settings);assert.equal(same.passed,false);
});

test('a separately mirrored colored design is neither the identical clone nor a new different geometry',async()=>{
 const input=[[0,0],[90,0],[0,60]].map(([x,z],i)=>({id:`corner-${i}`,type:'P04',color:['red','green','yellow'][i],position:{x,y:15,z},rotation:{x:0,y:0,z:0,w:1}})),reflected=clone(input);for(const p of reflected)p.position.x=-p.position.x;
 const players=[];for(const [i,instances]of [input,reflected].entries()){const validation=await validateConstruction(instances,catalog,DEFAULT_PHYSICS);assert.equal(validation.passed,true);players.push({id:`reflection-${i}`,instances:validation.settled,validation});}
 const same=allocateCompetitionPlayers(players,config({count:3}),catalog,settings);assert.equal(same.passed,false);assert.match(same.reason,/same geometry.*colors/);
 const different=allocateCompetitionPlayers(players,config({count:3,mode:'non-symmetry'}),catalog,settings);assert.equal(different.passed,false);assert.match(different.reason,/different geometries/);
});

test('count, logical identity, shared physical identity and unavailable color errors block readiness',()=>{
 for(const change of [players=>players[1].instances.pop(),players=>players[1].id=players[0].id,players=>players[0].instances[1].id=players[0].instances[0].id]){const players=[player(),player(1)];change(players);assert.equal(allocateCompetitionPlayers(players,config(),catalog,settings).ready,false);}
 const result=match();result.players[1].instances[0].physicalId=result.players[0].instances[0].physicalId;assert.equal(competitionReadiness(result,catalog,settings).passed,false);
 const enabled=clone(catalog);enabled.find(t=>t.id==='P04').colorEnabled.yellow=0;assert.equal(allocateCompetitionPlayers([player(),player(1)],config(),enabled,settings).ready,false);
});

test('imported, historical and stale flags cannot become local match acceptance',()=>{
 for(const flag of ['imported','historicalOnly','stale']){
  const players=[player(),player(1)];players[0][flag]=true;assert.equal(allocateCompetitionPlayers(players,config(),catalog,settings).ready,false,flag);
  const result=match();result[flag]=true;assert.equal(competitionReadiness(result,catalog,settings).passed,false,flag);
 }
 for(const change of [v=>{v.evidenceTrust='imported';},v=>{v.physicalEvidence.trust='imported';},v=>{v.historicalOnly=true;},v=>{v.imported=true;}]){const p=player();change(p.validation);assert.equal(allocateCompetitionPlayers([p,player(1)],config(),catalog,settings).ready,false);}
 const forged={...match(),passed:true,ready:true,complete:true,partial:false,players:[]};assert.equal(competitionReadiness(forged,catalog,settings).passed,false);
 const cancelled=match();cancelled.cancelled=true;assert.equal(competitionReadiness(cancelled,catalog,settings).passed,false);
});

test('every gate and all ten-second release and prefix records are required',()=>{
 const changes=[
  v=>{v.gates.pop();},v=>{v.gates[7]=clone(v.gates[6]);},v=>{v.gates[0].passed=false;},v=>{v.nominal.metrics.elapsed=9;},v=>{v.robustness.runs.pop();},v=>{v.robustness.runs[0].passed=false;},v=>{v.robustness.runs[0].metrics.elapsed=1;},v=>{v.robustness.passedTrials=2;},v=>{v.assembly.steps.pop();},v=>{v.assembly.steps[0].prefixDurationSeconds=1;},v=>{v.assembly.steps[1].instanceId=v.assembly.steps[0].instanceId;}
 ];
 for(const change of changes){const p=player();change(p.validation);assert.equal(allocateCompetitionPlayers([p,player(1)],config(),catalog,settings).ready,false);}
 const short={...settings,duration:1,robustTrials:1};assert.equal(allocateCompetitionPlayers([player(),player(1)],config(),catalog,short).ready,false);
});

test('current poses, calibrated geometry, material settings and stock reservations invalidate old readiness',()=>{
 const result=match(),moved=clone(result);moved.players[0].instances[0].position.x+=1;assert.equal(competitionReadiness(moved,catalog,settings).passed,false);
 const resized=clone(catalog);resized.find(t=>t.id==='P04').dimensions.x+=1;assert.equal(competitionReadiness(result,resized,settings).passed,false);
 assert.equal(competitionReadiness(result,catalog,{...settings,friction:.9}).passed,false);
 const reserved=effectiveCatalog(catalog,[{id:'new-lock',instances:[{...clone(result.players[0].instances[0]),id:'lock'}]}]);assert.equal(competitionReadiness(result,reserved,settings).passed,false);
 const p=player();p.instances[0].physicalOverrides={massGrams:1};assert.equal(allocateCompetitionPlayers([p,player(1)],config(),catalog,settings).ready,false);
});

test('malformed data fails closed without throwing or changing supplied records',()=>{
 for(const players of [null,[null],[{instances:[null]}],[{...player(),validation:{gates:'passed'}}],[{...player(),validation:{...player().validation,gates:[null]}}],[{...player(),validation:{...player().validation,assembly:{passed:true,steps:[null,null]}}}]]){
  const before=clone(players);assert.doesNotThrow(()=>{assert.equal(allocateCompetitionPlayers(players,config(),catalog,settings).ready,false);});assert.deepEqual(players,before);
 }
 assert.equal(competitionReadiness(null,catalog,settings).passed,false);assert.equal(competitionPreflight(config(),null).passed,false);
});
