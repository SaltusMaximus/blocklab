import test from 'node:test';
import assert from 'node:assert/strict';
import {DEFAULT_CATALOG} from '../src/catalog.js';
import {DEFAULT_PHYSICS} from '../src/physics.js';
import {validateConstruction} from '../src/validation.js';
import {INVENTORY_COLORS} from '../src/inventory.js';
import {colorBillOfMaterials,colorAssemblySteps,colorPrintableHTML} from '../src/color-exports.js';

const clone=v=>structuredClone(v),q={x:0,y:0,z:0,w:1};
const piece=(id='a',type='P04',color='red',x=0)=>({id,type,color,position:{x,y:15,z:0},rotation:{...q}});
const settings={...DEFAULT_PHYSICS,duration:1,robustTrials:0};
const actual=await validateConstruction([piece()],DEFAULT_CATALOG,settings);assert.equal(actual.passed,true);

test('all 36 geometry/color categories have exact physical stock, enabled and remaining quantities',()=>{
  let serial=0;const all=DEFAULT_CATALOG.flatMap(t=>INVENTORY_COLORS.flatMap(color=>Array.from({length:t.colorInventory[color]},()=>piece('stock'+serial++,t.id,color,serial*50)))),rows=colorBillOfMaterials(all,DEFAULT_CATALOG);
  assert.equal(rows.length,36);assert.equal(rows.reduce((n,r)=>n+r.quantity,0),100);assert.equal(rows.reduce((n,r)=>n+r.available,0),100);assert.ok(rows.every(r=>r.remaining===0));
  for(const r of rows){const t=DEFAULT_CATALOG.find(t=>t.id===r.id);assert.equal(r.quantity,t.colorInventory[r.color]);assert.equal(r.available,t.colorInventory[r.color]);assert.equal(r.enabled,t.colorEnabled[r.color]);assert.equal(r.symbol,r.color[0].toUpperCase());}
  const empty=colorBillOfMaterials([],DEFAULT_CATALOG,{includeAll:true});assert.equal(empty.length,36);assert.equal(empty.reduce((n,r)=>n+r.quantity,0),0);assert.equal(empty.reduce((n,r)=>n+r.remaining,0),100);
});
test('BOM subtracts reservations and enabled stock while displaying deficits without clamping',()=>{
  const catalog=clone(DEFAULT_CATALOG);catalog.find(t=>t.id==='P04').colorEnabled.blue=4;
  const instances=[piece('a','P04','blue'),piece('b','P04','blue')],reservations=[{id:'other',instances:[piece('reserved','P04','blue')]}],row=colorBillOfMaterials(instances,catalog,{reservations})[0];
  assert.equal(row.available,5);assert.equal(row.enabled,4);assert.equal(row.quantity,2);assert.equal(row.reserved,1);assert.equal(row.remaining,1);
  const over=colorBillOfMaterials(Array.from({length:6},(_,i)=>piece('over'+i,'P04','blue')),DEFAULT_CATALOG)[0];assert.equal(over.remaining,-1);
});
test('assembly labels and category balances use current recolors instead of old strings',()=>{
  const instances=[piece('a','P04','blue'),piece('b','P04','blue')];instances[0].physicalId='P04-BLUE-001';instances[1].position.y=45;
  const validation={assembly:{passed:true,steps:[{instanceId:'b',description:'Old red piece text',direction:{x:0,y:-1,z:0}},{instanceId:'a',description:'Old yellow piece text',direction:{x:0,y:-1,z:0}}]}},snapshot=clone(validation),steps=colorAssemblySteps(instances,DEFAULT_CATALOG,validation);
  assert.deepEqual(steps.map(s=>s.instanceId),['b','a']);assert.ok(steps.every(s=>s.description.includes('B · blue Cube')));assert.ok(steps.every(s=>!s.description.includes('Old red')&&!s.description.includes('yellow')));assert.deepEqual(steps.map(s=>s.remainingOfCategory),[4,3]);assert.equal(steps[1].physicalId,'P04-BLUE-001');assert.deepEqual(validation,snapshot);
  const reserved=colorAssemblySteps(instances,DEFAULT_CATALOG,validation,{reservations:[{instances:[piece('c','P04','blue')]}]});assert.deepEqual(reserved.map(s=>s.remainingOfCategory),[3,2]);
});
test('nonvertical draft insertion directions are represented honestly and step references are checked',()=>{
  const source=[piece()],horizontal=colorAssemblySteps(source,DEFAULT_CATALOG,{assembly:{steps:[{instanceId:'a',direction:{x:1,y:0,z:0}}]}});assert.ok(horizontal[0].description.includes('insertion vector X 1.00'));assert.ok(!horizontal[0].description.includes('Lower vertically'));
  assert.throws(()=>colorAssemblySteps(source,DEFAULT_CATALOG,{assembly:{steps:[{instanceId:'missing'}]}}),/unknown instance/);
  assert.throws(()=>colorAssemblySteps(source,DEFAULT_CATALOG,{assembly:{steps:[{instanceId:'a'},{instanceId:'a'}]}}),/repeat/);
});
test('printable color labels remain useful in black-and-white and all external text is escaped',()=>{
  const catalog=clone(DEFAULT_CATALOG),payload='</td><script>alert("x")</script><img src=x onerror=alert(1)>';catalog.find(t=>t.id==='P04').name=payload;
  const source=INVENTORY_COLORS.map((color,i)=>piece('c'+i,'P04',color,i*40));source[0].physicalId=payload;
  const validation={passed:false,status:payload,gates:[{detail:payload}],assembly:{passed:false,steps:source.map(p=>({instanceId:p.id,description:payload}))}},html=colorPrintableHTML(source,catalog,validation,payload);
  assert.ok(!html.includes('<script>'));assert.ok(!html.includes('<img'));assert.ok(html.includes('&lt;script&gt;'));assert.ok(html.includes('R=red, G=green, Y=yellow, B=blue'));
  for(const color of INVENTORY_COLORS)assert.ok(html.includes(color[0].toUpperCase()+' · '+color));assert.ok(html.includes('DRAFT / INVENTORY-INVALID'));assert.ok(html.includes('No real-world experimental verification'));
});
test('certified printed instructions require actual unchanged trusted physical evidence',()=>{
  const instances=clone(actual.settled),genuine=colorPrintableHTML(instances,DEFAULT_CATALOG,actual,'Actual tested in simulation');assert.ok(genuine.includes('Passed the configured physical and assembly gates'));
  instances[0].color='blue';const recolored=colorPrintableHTML(instances,DEFAULT_CATALOG,actual,'Available recolor');assert.ok(recolored.includes('Passed the configured physical and assembly gates'));assert.ok(recolored.includes('B · blue Cube'));
  instances[0].position.x+=1;const changed=colorPrintableHTML(instances,DEFAULT_CATALOG,actual,'Changed pose');assert.ok(changed.includes('DRAFT / INVENTORY-INVALID'));
  const forged={passed:true,gates:['inventory','geometry','support','static','dynamic','robustness','assembly','reproducibility'].map(id=>({id,passed:true})),assembly:{passed:true,steps:[{instanceId:'a'}]}};
  assert.ok(colorPrintableHTML([piece()],DEFAULT_CATALOG,forged,'Forged report').includes('DRAFT / INVENTORY-INVALID'));
  const imported=clone(actual);imported.evidenceTrust='imported';imported.physicalEvidence.trust='imported';assert.ok(colorPrintableHTML(actual.settled,DEFAULT_CATALOG,imported,'Imported report').includes('DRAFT / INVENTORY-INVALID'));
});
test('unknown current or reserved categories cannot silently enter a bill of materials',()=>{
  assert.throws(()=>colorBillOfMaterials([piece('bad','unknown')],DEFAULT_CATALOG),/Unknown/);
  assert.throws(()=>colorBillOfMaterials([piece()],DEFAULT_CATALOG,{reservations:[{instances:[piece('bad','unknown')]}]}),/Unknown reserved/);
});
