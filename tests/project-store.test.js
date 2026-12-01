import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createEvolutionUI,quickConfigForPersistence} from '../src/evolution-ui.js';
import {DEFAULT_CATALOG} from '../src/catalog.js';
import {DEFAULT_PHYSICS,normalizedSettings} from '../src/physics.js';
import {validateConstruction,validationFingerprint,physicalFingerprint} from '../src/validation.js';
import {STORAGE_KEY,LEGACY_STORAGE_KEY,loadProjectV2,saveProjectV2,prepareImportedProject,originalBackup} from '../src/project-store.js';

const clone=v=>structuredClone(v),q={x:0,y:0,z:0,w:1};
const piece=(id='a',color='red',x=0)=>({id,type:'P04',color,position:{x,y:15,z:0},rotation:{...q}});
const settings={...DEFAULT_PHYSICS,duration:1,robustTrials:0};
const actual=await validateConstruction([piece()],DEFAULT_CATALOG,settings);
assert.equal(actual.passed,true,'Persistence regression fixture must come from an executed physical validation.');
function memory(initial={}){const values=new Map(Object.entries(initial));return {values,writes:[],deletes:[],getItem(k){return values.get(k)??null},setItem(k,v){this.writes.push(k);values.set(k,String(v))},removeItem(k){this.deletes.push(k);values.delete(k)}};}
function project(){return {version:'2.0.0',inventoryVersion:'2.0',title:'Preserved design',catalog:clone(DEFAULT_CATALOG),settings:clone(settings),instances:clone(actual.settled),validation:clone(actual),config:{mode:'procedural',category:'tower',count:1,objective:'stability',color:{mode:'geometry'}},gallery:[{id:'saved',name:'Saved actual design',instances:clone(actual.settled),validation:clone(actual)}],records:[{outcome:'user reported',notes:'keep me'}],reservations:[],colorCollections:{family:{complete:false,checkpoint:{cursor:7}}}};}
function legacyProject(){const p=project();p.version='1.0.0';p.inventoryVersion='1.0';p.catalog.forEach(t=>{t.colorInventory=null;delete t.colorEnabled;delete t.inventoryVersion});for(const r of [p,...p.gallery]){delete r.validation.physicalEvidence;delete r.validation.physicalFingerprint;delete r.validation.evidenceTrust;r.validation.fingerprint=validationFingerprint(p.catalog,normalizedSettings(settings));delete r.validation.inventoryVersion;}p.checkpoint={cursor:12,version:'1.0'};return p;}

test('v1 load writes an additive exact raw backup and never overwrites or deletes the old key',()=>{
  const raw=JSON.stringify(legacyProject(),null,2),storage=memory({[LEGACY_STORAGE_KEY]:raw}),loaded=loadProjectV2(storage);
  assert.equal(storage.getItem(LEGACY_STORAGE_KEY),raw);assert.equal(storage.getItem('blocklab-phase1-backup'),raw);assert.equal(originalBackup(storage),raw);assert.equal(loaded.inventoryVersion,'2.0');assert.equal(loaded.migrationBackupKey,'blocklab-phase1-backup');assert.deepEqual(storage.deletes,[]);assert.equal(storage.getItem(STORAGE_KEY),null);
  loadProjectV2(storage);assert.equal(storage.writes.filter(k=>k==='blocklab-phase1-backup').length,1);
});
test('trusted legacy physical evidence, transforms, assembly and history survive stock migration',()=>{
  const raw=legacyProject(),storage=memory({[LEGACY_STORAGE_KEY]:JSON.stringify(raw)}),loaded=loadProjectV2(storage);
  assert.equal(loaded.recovery,undefined);assert.equal(loaded.validation.passed,true,JSON.stringify(loaded.validation.reuse));assert.equal(loaded.validation.reuse.passed,true);assert.deepEqual(loaded.instances.map(p=>p.position),raw.instances.map(p=>p.position));assert.deepEqual(loaded.validation.nominal.metrics,raw.validation.nominal.metrics);assert.deepEqual(loaded.validation.assembly.steps.map(s=>s.instanceId),raw.validation.assembly.steps.map(s=>s.instanceId));assert.equal(loaded.gallery.length,1);assert.deepEqual(loaded.records,raw.records);assert.equal(loaded.checkpoint,null);assert.ok(loaded.historicalCheckpoints.some(c=>c.cursor===12));assert.equal(loaded.migrationReport.deleted,0);
});
test('inventory-invalid saved color layouts remain unchanged with repair proposals',()=>{
  const p=legacyProject();p.instances=Array.from({length:6},(_,i)=>piece('b'+i,'blue',i*30));p.validation=null;p.gallery.push({id:'invalid',name:'Six unavailable blue cubes',instances:clone(p.instances),validation:null});
  const storage=memory({[LEGACY_STORAGE_KEY]:JSON.stringify(p)}),loaded=loadProjectV2(storage);
  assert.equal(loaded.instances.length,6);assert.ok(loaded.instances.every(p=>p.color==='blue'));assert.equal(loaded.inventoryStatus,'inventory-invalid');assert.equal(loaded.inventoryRepairProposal.passed,true);assert.equal(loaded.gallery.length,2);assert.ok(loaded.gallery.find(r=>r.id==='invalid').instances.every(p=>p.color==='blue'));assert.equal(loaded.migrationReport.deleted,0);
});
test('bad gallery entries are quarantined while valid siblings and their raw storage remain available',()=>{
  const p=project();p.gallery.push({id:'bad',name:'Malformed retained record',instances:[{...piece('bad'),position:{x:'unsafe',y:15,z:0}}],validation:null});
  const raw=JSON.stringify(p),storage=memory({[STORAGE_KEY]:raw}),loaded=loadProjectV2(storage);
  assert.equal(loaded.recovery,undefined);assert.equal(loaded.gallery.length,1);assert.equal(loaded.quarantinedRecords.length,1);assert.equal(loaded.quarantinedRecords[0].record.id,'bad');assert.equal(storage.getItem(STORAGE_KEY),raw);assert.deepEqual(storage.deletes,[]);
});
test('forged and genuine imported reports remain untrusted, including after save/reload',()=>{
  const p=project();p.trustedLocal=true;p.migrationTrust='local';p.validation.passed=true;p.validation.evidenceTrust='local';p.validation.physicalEvidence.trust='local';p.checkpoint={cursor:999};
  const snapshot=clone(p),imported=prepareImportedProject(p);assert.deepEqual(p,snapshot);assert.equal(imported.validation.passed,false);assert.equal(imported.validation.historicalOnly,true);assert.equal(imported.validation.evidenceTrust,'imported');assert.equal(imported.gallery[0].validation.passed,false);assert.equal(imported.checkpoint,null);
  const storage=memory();saveProjectV2(imported,storage);const reloaded=loadProjectV2(storage);assert.equal(reloaded.validation.passed,false);assert.equal(reloaded.gallery[0].validation.passed,false);assert.ok(reloaded.validation.reuse?.passed!==true);
});
test('a v2 save/reload reuses actual unchanged physical evidence and retains current checkpoints',()=>{
  const p=project();p.checkpoint={version:'2',modelFingerprint:'worker-will-check',cursor:4};
  const storage=memory();saveProjectV2(p,storage);const once=loadProjectV2(storage);assert.equal(once.validation.passed,true,JSON.stringify(once.validation.reuse));assert.equal(once.validation.reuse.physicalSimulationRepeated,false);assert.equal(once.gallery[0].validation.passed,true);assert.deepEqual(once.checkpoint,p.checkpoint);assert.deepEqual(once.colorCollections,p.colorCollections);
  saveProjectV2(once,storage);const twice=loadProjectV2(storage);assert.equal(twice.validation.passed,true,JSON.stringify(twice.validation.reuse));assert.equal(twice.gallery[0].validation.passed,true);assert.deepEqual(twice.checkpoint,p.checkpoint);
});

test('actual 25-piece settled quaternions and accepted physical proof survive three save/reload cycles exactly',()=>{
  const fixture=JSON.parse(readFileSync(new URL('../examples/generated-search-25.json',import.meta.url),'utf8')),result=fixture.results[0];
  assert.equal(result.instances.length,25);assert.equal(result.validation.passed,true);
  assert.equal(physicalFingerprint(result.instances,fixture.catalog,fixture.settings),result.validation.physicalFingerprint,'Fixture must contain an unchanged actual physical proof.');
  const originalTransforms=result.instances.map(p=>({position:clone(p.position),rotation:clone(p.rotation)}));
  const storage=memory();let p={version:'2.1.0',inventoryVersion:'2.0',catalog:clone(fixture.catalog),settings:clone(fixture.settings),config:clone(fixture.config),instances:clone(result.instances),validation:clone(result.validation),gallery:[clone(result)],reservations:[]};
  for(let cycle=1;cycle<=3;cycle++){
    saveProjectV2(p,storage);p=loadProjectV2(storage);
    assert.equal(p.recovery,undefined);assert.equal(p.validation.passed,true,`Active proof failed on cycle ${cycle}: ${JSON.stringify(p.validation.reuse)}`);
    assert.equal(p.gallery[0].validation.passed,true,`Gallery proof failed on cycle ${cycle}: ${JSON.stringify(p.gallery[0].validation.reuse)}`);
    for(const record of [p,p.gallery[0]]){
      assert.deepEqual(record.instances.map(piece=>({position:piece.position,rotation:piece.rotation})),originalTransforms,`Transform components changed on cycle ${cycle}.`);
      assert.equal(physicalFingerprint(record.instances,p.catalog,p.settings),record.validation.physicalFingerprint);
      assert.equal(record.validation.reuse.passed,true);assert.equal(record.validation.reuse.physicalSimulationRepeated,false);
    }
  }
});

test('invalid live Quick weight drafts save valid preferences and retain the accepted gallery on reload',()=>{
  for(const value of ['', '101']){
    const p=project(),state={quickConfig:{count:25,targetResults:3,effort:'thorough',weights:{height:37}}},ui=createEvolutionUI({state,getPool:()=>DEFAULT_CATALOG});
    ui.handleChange({dataset:{quickWeight:'height'},value,closest:()=>null});
    assert.ok(ui.validationErrors().length);assert.equal(state.quickConfig.weights.height,value===''?null:101);
    p.quickConfig=quickConfigForPersistence(state.quickConfig,state.quickSavedConfig);
    const storage=memory();saveProjectV2(p,storage);const loaded=loadProjectV2(storage);
    assert.equal(loaded.recovery,undefined);assert.equal(loaded.quickConfig.weights.height,37);assert.equal(loaded.quickConfig.effort,'thorough');assert.equal(loaded.gallery[0].id,p.gallery[0].id);assert.equal(loaded.gallery[0].validation.passed,true);
    assert.equal(state.quickConfig.weights.height,value===''?null:101,'Saving must not hide the invalid live draft.');
    assert.throws(()=>prepareImportedProject({...p,quickConfig:clone(state.quickConfig)}),/Preference weights must be numbers from 0 to 100/,'Authored malformed JSON remains rejected.');
  }
});
test('changed geometry, pose or material settings cannot retain saved acceptance',()=>{
  for(const alter of [p=>p.instances[0].position.x+=1,p=>p.catalog.find(t=>t.id==='P04').dimensions.x+=1,p=>p.settings.friction+=0.1]){const p=project();alter(p);const storage=memory();saveProjectV2(p,storage);const loaded=loadProjectV2(storage);assert.equal(loaded.validation.passed,false);assert.ok(loaded.validation.reuse?.passed!==true);assert.ok(loaded.validation.nominal.passed,'Historical results are retained rather than deleted.');}
});
test('corrupt current storage returns recoverable raw text and preserves both source keys',()=>{
  const storage=memory({[STORAGE_KEY]:'{broken json',[LEGACY_STORAGE_KEY]:'legacy bytes'}),loaded=loadProjectV2(storage);
  assert.equal(loaded.recovery.originalJSON,'{broken json');assert.equal(loaded.recovery.key,STORAGE_KEY);assert.equal(loaded.migrationBackupKey,STORAGE_KEY);assert.equal(storage.getItem(STORAGE_KEY),'{broken json');assert.equal(storage.getItem(LEGACY_STORAGE_KEY),'legacy bytes');assert.deepEqual(storage.deletes,[]);
});
test('unavailable browser storage and backup quota failures do not erase data or prevent a usable state',()=>{
  const unavailable={getItem(){throw Error('Storage access denied')}};assert.equal(loadProjectV2(unavailable).recovery.reason,'Storage access denied');
  const raw=JSON.stringify(legacyProject()),storage=memory({[LEGACY_STORAGE_KEY]:raw}),set=storage.setItem;storage.setItem=function(k,v){if(k==='blocklab-phase1-backup')throw Error('Quota full');set.call(this,k,v)};
  const loaded=loadProjectV2(storage);assert.equal(loaded.instances.length,1);assert.equal(loaded.migrationBackupKey,LEGACY_STORAGE_KEY);assert.equal(storage.getItem(LEGACY_STORAGE_KEY),raw);assert.equal(originalBackup(storage),raw);
});
