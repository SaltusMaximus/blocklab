import test from 'node:test';
import assert from 'node:assert/strict';
import {DEFAULT_CATALOG} from '../src/catalog.js';
import {initPhysics,createSimulation,DEFAULT_PHYSICS} from '../src/physics.js';
import {geometryCheck,staticCheck,runDynamicValidation,validateConstruction,inventoryCheck,validationFingerprint} from '../src/validation.js';

const q={x:0,y:0,z:0,w:1};
const block=(id,type,x,y,z=0)=>({id,type,color:'red',position:{x,y,z},rotation:q});
const settings={...DEFAULT_PHYSICS,robustTrials:0,duration:1};
await initPhysics();

test('free fall follows Earth gravity before hitting table',()=>{
  const sim=createSimulation([block('a','P04',0,500)],DEFAULT_CATALOG,settings);
  try{for(let n=0;n<30;n++)sim.step();const y=sim.poses()[0].position.y;assert.ok(Math.abs(y-(500-0.5*9.81*0.25**2*1000))<12);assert.equal(sim.bodies.get('a').isDynamic(),true);assert.equal(sim.bodies.get('a').isSleeping(),false);}finally{sim.dispose();}
});
test('energy uses the actual off-center mass of a triangular prism',()=>{
  const sim=createSimulation([block('triangle','P09',0,15)],DEFAULT_CATALOG,settings);
  try{const body=sim.bodies.get('triangle');const expected=body.mass()*settings.gravity*body.worldCom().y;assert.ok(Math.abs(sim.metrics().potentialEnergyJ-expected)<1e-12);assert.ok(body.worldCom().y<0.015);}finally{sim.dispose();}
});
test('stable cube stack balances per-body contact forces and released dynamics',async()=>{
  const blocks=[block('a','P04',0,15),block('b','P04',0,45.02)];
  assert.equal(staticCheck(blocks,DEFAULT_CATALOG,settings).passed,true);
  const result=await validateConstruction(blocks,DEFAULT_CATALOG,settings);
  assert.equal(result.passed,true,JSON.stringify(result.gates));assert.equal(result.assembly.steps.length,2);assert.ok(result.nominal.metrics.elapsed>=1-1e-9);assert.ok(result.nominal.metrics.maxDisplacementMm<1.5);
});
test('overhang cannot pass a combined-ground-COM shortcut',()=>{
  const blocks=[block('a','P04',0,15),block('b','P04',24,45)];
  assert.equal(staticCheck(blocks,DEFAULT_CATALOG,settings).passed,false);
});
test('floating and interpenetrating cubes are rejected',async()=>{
  const floating=await validateConstruction([block('a','P04',0,100)],DEFAULT_CATALOG,settings);assert.equal(floating.passed,false);assert.equal(floating.gates.find(g=>g.id==='support').passed,false);
  const overlap=await geometryCheck([block('a','P04',0,15),block('b','P04',0,20)],DEFAULT_CATALOG,settings);assert.equal(overlap.passed,false);assert.ok(overlap.maxPenetrationMm>20);
});
test('arch collision opening remains hollow',async()=>{
  const catalog=structuredClone(DEFAULT_CATALOG);catalog.push({id:'tiny',name:'tiny',kind:'box',quantity:1,dimensions:{x:8,y:8,z:8},uncertaintyMm:0,massGrams:null,colorInventory:null});
  const result=await geometryCheck([block('arch','P08',0,15),block('insert','tiny',0,4)],catalog,settings);assert.equal(result.passed,true,result.errors.join(' '));
});
test('arch, bridge and triangular base have independent force certificates',()=>{
  assert.equal(staticCheck([block('arch','P08',0,15)],DEFAULT_CATALOG,settings).passed,true);
  const bridge=[block('l','P04',-30,15),block('r','P04',30,15),block('beam','P01',0,37.5)];assert.equal(staticCheck(bridge,DEFAULT_CATALOG,settings).passed,true);
  assert.equal(staticCheck([block('triangle','P09',0,15)],DEFAULT_CATALOG,settings).passed,true);
});
test('sloped bearing contacts remain unproven rather than accepted',()=>{
  const t=block('t','P09',0,15),b=block('b','P04',0,45);assert.equal(staticCheck([t,b],DEFAULT_CATALOG,settings).passed,false);
});
test('a cylinder on its side rolls when given angular velocity',()=>{
  const c=block('roll','P06',0,15);c.rotation={x:0,y:0,z:Math.sin(Math.PI/4),w:Math.cos(Math.PI/4)};
  const sim=createSimulation([c],DEFAULT_CATALOG,settings);try{sim.bodies.get('roll').setAngvel({x:2,y:0,z:0},true);for(let n=0;n<120;n++)sim.step();const p=sim.poses()[0];assert.ok(Math.abs(p.position.z)>2);assert.ok(sim.metrics().maxRotationDeg>5);}finally{sim.dispose();}
});
test('tilted support contact requires unsupported friction certificate',()=>{
  const b=block('a','P04',0,15);b.rotation={x:0,y:0,z:Math.sin(0.1),w:Math.cos(0.1)};assert.equal(staticCheck([b],DEFAULT_CATALOG,settings).supported,false);
});
test('mass/inventory/calibration revisions cannot preserve validation fingerprint',()=>{
  const a=validationFingerprint(DEFAULT_CATALOG,settings),changed=structuredClone(DEFAULT_CATALOG);changed[0].dimensions.x+=1;assert.notEqual(a,validationFingerprint(changed,settings));assert.notEqual(a,validationFingerprint(DEFAULT_CATALOG,{...settings,friction:0.2}));
  const many=Array.from({length:21},(_,i)=>block(String(i),'P04',i*30,15));assert.equal(inventoryCheck(many,DEFAULT_CATALOG).passed,false);
});
test('unstable multi-body stack actually collapses after release',async()=>{
  const result=await runDynamicValidation([block('a','P04',0,15),block('b','P04',24,45)],DEFAULT_CATALOG,{...settings,duration:2});assert.equal(result.passed,false);assert.ok(result.metrics.maxDisplacementMm>1.5||result.metrics.maxRotationDeg>2);
});
test('incline response depends on Coulomb friction at the measured slope',()=>{
  const theta=15*Math.PI/180,tilted=block('s','P04',-40*Math.sin(theta),-25+40*Math.cos(theta));tilted.rotation={x:0,y:0,z:Math.sin(theta/2),w:Math.cos(theta/2)};
  const displacements=[];
  for(const friction of [0.1,0.6]){const sim=createSimulation([tilted],DEFAULT_CATALOG,{...settings,friction,tableFriction:friction,tableInclineDeg:15});try{for(let n=0;n<120;n++)sim.step();displacements.push(sim.metrics().maxDisplacementMm);}finally{sim.dispose();}}
  assert.ok(displacements[0]>10,JSON.stringify(displacements));assert.ok(displacements[1]<1.5,JSON.stringify(displacements));
});
test('refining the time step preserves a stable stack result',async()=>{
  const blocks=[block('a','P04',0,15),block('b','P04',0,45.02)];
  const coarse=await runDynamicValidation(blocks,DEFAULT_CATALOG,{...settings,dt:1/120});const fine=await runDynamicValidation(blocks,DEFAULT_CATALOG,{...settings,dt:1/240});
  assert.equal(coarse.passed,true);assert.equal(fine.passed,true);assert.ok(Math.abs(coarse.settled[1].position.y-fine.settled[1].position.y)<0.2);
});
test('default ten-second validation executes three actual uncertainty trials',async()=>{
  const result=await validateConstruction([block('a','P04',0,15),block('b','P04',0,45.02)],DEFAULT_CATALOG,DEFAULT_PHYSICS);
  assert.equal(result.passed,true,JSON.stringify(result.gates));assert.equal(result.robustness.trials,3);assert.equal(result.robustness.passedTrials,3);assert.ok(result.robustness.runs.every(r=>r.metrics.elapsed>=10-1e-9));assert.ok(result.assembly.steps.every(s=>s.prefixDurationSeconds>=10-1e-9));
});
