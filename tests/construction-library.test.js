import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {validateLibraryManifest,filterLibraryItems,libraryAvailability,prepareLibrarySelection,isLibraryAssetPath} from '../src/construction-library.js';
import {INVENTORY_COLORS,allocatePhysicalIds,effectiveCatalog} from '../src/inventory.js';
import {isAcceptedRecord,recheckGalleryRecord} from '../src/phase2-ui.js';
import {reusePhysicalValidation} from '../src/validation.js';

const clone=value=>structuredClone(value);
// Reuse a saved, fully simulated reference. These data-boundary tests do not run
// a substitute simulator or generate a fresh physical certificate.
const reference=JSON.parse(readFileSync(new URL('../examples/validated-examples.json',import.meta.url),'utf8'));
const zero=()=>Object.fromEntries(INVENTORY_COLORS.map(color=>[color,0]));
function fixture(){
 const result=clone(reference.results[0]),typeCounts={},colorCounts=zero(),typeColorCounts={};
 for(const p of result.instances){typeCounts[p.type]=(typeCounts[p.type]??0)+1;colorCounts[p.color]++;typeColorCounts[p.type]??=zero();typeColorCounts[p.type][p.color]++;}
 const id='two-piece-stack',item={id,name:'Two-piece stack',pieceCount:result.instances.length,category:'Tower',tags:['stack','compact'],heightMm:60,widthMm:30,depthMm:30,typeCounts,colorCounts,typeColorCounts,views:Object.fromEntries(['isometric','front','side'].map(view=>[view,`library/previews/${id}-${view}.png`])),projectUrl:`library/projects/${id}.json`,bomUrl:`library/parts/${id}.csv`,assemblyUrl:`library/assembly/${id}.html`,evidence:{passed:true,gates:8,durationSeconds:10,robustTrials:3,prefixCount:result.instances.length}};
 const project={version:'2.2.0',inventoryVersion:'2.0',title:item.name,catalog:clone(reference.catalog),settings:clone(result.validation.settings),instances:result.instances,validation:result.validation};
 return {item,project,currentCatalog:clone(reference.catalog),currentSettings:clone(reference.settings)};
}
const manifest=items=>({version:'1.0',inventoryVersion:'2.0',items});

test('manifest validates its schema and exact joint stock counts without trusting extra fields',()=>{
 const {item}=fixture(),input=manifest([item]);input.items[0].trustedLocal=true;
 const checked=validateLibraryManifest(input);assert.equal(checked.passed,true,checked.errors.join(' '));assert.equal(checked.items[0].trustedLocal,undefined);
 checked.items[0].tags.push('new');assert.deepEqual(item.tags,['stack','compact']);
 assert.equal(validateLibraryManifest({...input,version:'2.0'}).passed,false);
 assert.equal(validateLibraryManifest({...input,inventoryVersion:'1.0'}).passed,false);
 assert.equal(validateLibraryManifest(manifest([item,clone(item)])).passed,false);
 const bad=clone(item),type=Object.keys(bad.typeCounts)[0];bad.typeColorCounts[type].red++;
 assert.equal(validateLibraryManifest(manifest([bad])).passed,false);
 assert.deepEqual(validateLibraryManifest(manifest([bad])).items,[],'Invalid manifests cannot partly render trusted summaries.');
 for(const patch of [{pieceCount:2.5},{heightMm:Infinity},{evidence:{...item.evidence,gates:7}},{evidence:{...item.evidence,prefixCount:0}},{evidence:{...item.evidence,durationSeconds:1}}])assert.equal(validateLibraryManifest(manifest([{...item,...patch}])).passed,false);
});

test('library assets remain in the bundled path and reject external, traversal and encoded paths',()=>{
 assert.equal(isLibraryAssetPath('library/previews/stack-front.png'),true);
 for(const path of ['https://evil.test/library/a.png','javascript:alert(1)','/library/a.png','library/../a.png','library/./a.png','library//a.png','library/%2e%2e/a.png','library/a.png?x=1','library\\a.png','library/a.png#fragment']){
  assert.equal(isLibraryAssetPath(path),false,path);const {item}=fixture();item.projectUrl=path;assert.equal(validateLibraryManifest(manifest([item])).passed,false,path);
 }
});

test('search and count buckets combine deterministically across names, categories and tags',()=>{
 const {item}=fixture(),items=[{...item,id:'garden',name:'Jardín pavilion',pieceCount:8,category:'Pavilion',tags:['garden']},{...item,id:'bridge',name:'Bridge',pieceCount:25,category:'Bridge',tags:['wide']},{...item,id:'tower',name:'Tower',pieceCount:50,category:'Tower',tags:['tall']},{...item,id:'wall',pieceCount:20,category:'Wall',tags:['long']}],before=clone(items);
 assert.deepEqual(filterLibraryItems(items,{search:'JARDIN garden',pieces:'1-12',category:'pavilion'}).map(i=>i.id),['garden']);
 assert.deepEqual(filterLibraryItems(items,{pieces:'13-24'}).map(i=>i.id),['wall']);
 assert.deepEqual(filterLibraryItems(items,{pieces:'25',search:'wide bridge'}).map(i=>i.id),['bridge']);
 assert.deepEqual(filterLibraryItems(items,{pieces:'50'}).map(i=>i.id),['tower']);
 assert.deepEqual(filterLibraryItems(items,{pieces:'25-1'}),[]);assert.deepEqual(items,before);
});

test('availability distinguishes type-color combinations with identical marginal totals',()=>{
 const {currentCatalog}=fixture(),types=currentCatalog.slice(0,2).map((type,index)=>({...type,quantity:2,colorInventory:{...zero(),red:1,blue:1},colorEnabled:{...zero(),[index?'red':'blue']:1}}));
 const item={pieceCount:2,typeCounts:{[types[0].id]:1,[types[1].id]:1},colorCounts:{red:1,blue:1},typeColorCounts:{[types[0].id]:{red:1},[types[1].id]:{blue:1}}};
 const unavailable=libraryAvailability(item,types);assert.equal(unavailable.passed,false);assert.equal(unavailable.available,false);assert.ok(unavailable.deficits.some(d=>d.scope==='cell'&&d.type===types[0].id&&d.color==='red'));
 const available=libraryAvailability({...item,typeColorCounts:{[types[0].id]:{blue:1},[types[1].id]:{red:1}}},types);assert.equal(available.passed,true,available.errors.join(' '));assert.equal(available.available,true);assert.equal(available.remaining.totalPieces,0);assert.match(available.summary,/Local validation is required/);
 const disabled=clone(types);disabled[0].enabled=false;assert.equal(libraryAvailability({...item,typeColorCounts:{[types[0].id]:{blue:1},[types[1].id]:{red:1}}},disabled).passed,false);
 assert.equal(libraryAvailability(item,[]).passed,false);assert.ok(libraryAvailability(item,[]).deficits.some(d=>d.scope==='geometry'&&d.available===0));assert.equal(libraryAvailability(item,null).passed,false);
});

test('opening retains source evidence as history and preserves current settings and calibrated stock',()=>{
 const {item,project,currentCatalog,currentSettings}=fixture();currentSettings.friction=.81;currentSettings.density=720;currentCatalog.find(t=>t.id===project.instances[0].type).massGrams=73;
 const before=clone({project,currentCatalog,currentSettings});project.trustedLocal=true;project.migrationTrust='local';
 const prepared=prepareLibrarySelection(item,project,currentCatalog,currentSettings);
 assert.deepEqual(currentCatalog,before.currentCatalog);assert.deepEqual(currentSettings,before.currentSettings);assert.deepEqual(project.validation,before.project.validation);
 assert.equal(prepared.catalog,undefined);assert.equal(prepared.settings,undefined);assert.equal(prepared.record.referenceCatalog,undefined);assert.equal(prepared.record.referenceSettings,undefined);
 assert.equal(prepared.record.referenceId,item.id);assert.equal(prepared.record.locallyRevalidated,false);assert.equal(prepared.validation.passed,false);assert.equal(prepared.validation.evidenceTrust,'imported');assert.equal(prepared.validation.historicalOnly,true);
 assert.deepEqual(prepared.validation.nominal.metrics,project.validation.nominal.metrics);assert.deepEqual(prepared.validation.assembly,project.validation.assembly);
 assert.deepEqual(prepared.record.librarySource.catalog,project.catalog);assert.deepEqual(prepared.record.librarySource.settings,project.settings);assert.equal(prepared.record.provenance.usesCurrentSettings,true);
 assert.equal(isAcceptedRecord(prepared.record),false);assert.equal(reusePhysicalValidation(prepared.validation,prepared.instances,currentCatalog,currentSettings).passed,false);assert.equal(isAcceptedRecord(recheckGalleryRecord(prepared.record,currentCatalog,currentSettings)),false);
 prepared.record.instances[0].position.x+=100;assert.notEqual(prepared.record.instances[0].position.x,prepared.instances[0].position.x);assert.deepEqual(project.validation,before.project.validation);
});

test('effective reserved stock controls opening and source physical identities are never reused',()=>{
 const {item,project,currentCatalog,currentSettings}=fixture(),first=project.instances[0];
 first.physicalId=`${first.type}-${first.color.toUpperCase()}-001`;first.metadata={trusted:true};
 const reservation={id:'another-build',instances:[{...clone(first),id:'reserved-block'}]},pool=effectiveCatalog(currentCatalog,[reservation]);
 const prepared=prepareLibrarySelection(item,project,pool,currentSettings);assert.ok(prepared.instances.every(p=>!Object.hasOwn(p,'physicalId')&&!Object.hasOwn(p,'metadata')));assert.ok(prepared.record.instances.every(p=>!Object.hasOwn(p,'physicalId')));
 const allocated=allocatePhysicalIds(prepared.instances,currentCatalog,[reservation],'library-draft');assert.equal(allocated.passed,true,allocated.errors.join(' '));assert.ok(allocated.instances.every(p=>p.physicalId!==first.physicalId));assert.equal(new Set(allocated.allocations.flatMap(p=>p.instances.map(i=>i.physicalId))).size,allocated.allocations.flatMap(p=>p.instances).length);
 const type=currentCatalog.find(t=>t.id===first.type),allReserved={id:'all-required-cell',instances:Array.from({length:type.colorEnabled[first.color]},(_,index)=>({...clone(first),id:`lock-${index}`,physicalId:`${first.type}-${first.color.toUpperCase()}-${String(index+1).padStart(3,'0')}`}))},empty=effectiveCatalog(currentCatalog,[allReserved]);
 assert.equal(libraryAvailability(item,empty).passed,false);assert.throws(()=>prepareLibrarySelection(item,project,empty,currentSettings),/available|deficit|excluded/i);
});

test('same geometry ID with incompatible dimensions or kind cannot import a different stock shape',()=>{
 const {item,project,currentCatalog,currentSettings}=fixture(),used=project.instances[0].type;
 const changed=clone(currentCatalog);changed.find(t=>t.id===used).dimensions.x+=1;assert.throws(()=>prepareLibrarySelection(item,project,changed,currentSettings),/geometry differs/);
 const kind=clone(currentCatalog);kind.find(t=>t.id===used).kind='wedge';assert.throws(()=>prepareLibrarySelection(item,project,kind,currentSettings),/geometry differs/);
 assert.throws(()=>prepareLibrarySelection(item,project,currentCatalog.filter(t=>t.id!==used),currentSettings),/missing|Unknown geometry/);
 const additional=clone(currentCatalog);additional.push({...clone(currentCatalog[0]),id:'custom-unused',dimensions:{x:91,y:15,z:30}});assert.equal(prepareLibrarySelection(item,project,additional,currentSettings).availability.passed,true);
});

test('source transforms, counts and incomplete proof snapshots are rejected without local acceptance',()=>{
 const changes=[
  p=>{p.instances[0].position.x=NaN;},p=>{p.instances[0].rotation.w=2;},p=>{p.instances[1].id=p.instances[0].id;},p=>{p.instances[0].color=p.instances[0].color==='red'?'blue':'red';},
  p=>{p.validation.settings.duration=9;},p=>{p.validation.assembly.steps[0].prefixDurationSeconds=1;},p=>{p.validation.nominal.metrics.elapsed=1;},p=>{p.validation.robustness.runs[0].passed=false;},p=>{p.validation.settled[0].position.x+=1;},p=>{p.validation.gates[0].passed=false;},p=>{p.instances[0].physicalOverrides={massGrams:1};}
 ];
 for(const change of changes){const {item,project,currentCatalog,currentSettings}=fixture();change(project);assert.throws(()=>prepareLibrarySelection(item,project,currentCatalog,currentSettings));}
});
