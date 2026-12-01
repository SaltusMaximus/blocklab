import test from 'node:test';
import assert from 'node:assert/strict';
import {DEFAULT_CATALOG} from '../src/catalog.js';
import {DEFAULT_PHYSICS} from '../src/physics.js';
import {insertionCheck,validateAssembly,validateConstruction} from '../src/validation.js';
const q={x:0,y:0,z:0,w:1};
const b=(id,type,x,y,z=0)=>({id,type,color:'blue',position:{x,y,z},rotation:q});
const settings={...DEFAULT_PHYSICS,duration:1,robustTrials:0};
test('vertical insertion is continuously clear above a supporting face',()=>{
  assert.equal(insertionCheck(b('upper','P04',0,45),[b('base','P04',0,15)],DEFAULT_CATALOG,settings).passed,true);
});
test('blocked vertical insertion is rejected even when final bounding boxes do not overlap',()=>{
  const target=b('target','P04',0,15),overhead=b('ceiling','P01',0,67.5);const result=insertionCheck(target,[overhead],DEFAULT_CATALOG,settings);assert.equal(result.passed,false);assert.deepEqual(result.obstacles,['ceiling']);
});
test('bridge assembly validates each independently standing prefix',async()=>{
  const result=await validateAssembly([b('beam','P01',0,37.5),b('l','P04',-30,15),b('r','P04',30,15)],DEFAULT_CATALOG,settings);assert.equal(result.passed,true,result.detail);assert.equal(result.steps.length,3);assert.equal(result.steps.at(-1).instanceId,'beam');assert.ok(result.steps.every(s=>s.prefixDurationSeconds>=1-1e-9));
});
test('an assembly requiring support from a future piece is not accepted',async()=>{
  const result=await validateAssembly([b('high','P04',0,100)],DEFAULT_CATALOG,settings);assert.equal(result.passed,false);assert.equal(result.steps.length,0);
});
test('arch is placed as a hollow rigid body without temporary support',async()=>{
  const result=await validateConstruction([b('arch','P08',0,15)],DEFAULT_CATALOG,settings);assert.equal(result.passed,true,JSON.stringify(result.gates));assert.equal(result.assembly.steps[0].instanceId,'arch');
});
