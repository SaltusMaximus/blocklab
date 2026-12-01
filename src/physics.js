import RAPIER from '@dimforge/rapier3d-compat';
import {colliderParts, pieceProperties} from './geometry.js';

export const ENGINE_VERSION = 'blocklab-1.0.0 / rapier-0.19.3';
export const DEFAULT_PHYSICS = Object.freeze({
  gravity:9.81,density:650,friction:0.45,tableFriction:0.4,restitution:0.02,
  dt:1/120,duration:10,solverIterations:12,displacementMm:1.5,rotationDeg:2,
  velocityMmS:1,angularVelocityRadS:0.025,penetrationMm:0.08,contactToleranceMm:0.35,
  minimumMarginMm:0.3,robustTrials:3,robustPassRate:1,positionErrorMm:0.15,
  rotationErrorDeg:0.15,dimensionErrorMm:0.1,frictionVariation:0.15,massVariation:0.05,
  tableInclineDeg:0,seed:42
});
let initializing;
export async function initPhysics(){
  if(!initializing) initializing=RAPIER.init();
  await initializing;
  return RAPIER;
}
export function normalizedSettings(settings={}){
  const s={...DEFAULT_PHYSICS,...settings};
  for(const k of Object.keys(DEFAULT_PHYSICS))if(typeof s[k]!=='number'||!Number.isFinite(s[k]))throw new Error(`Invalid physics setting: ${k}`);
  if(s.gravity<=0||s.density<=0||s.dt<=0||s.dt>1/30||s.duration<0.1||s.duration>120||s.friction<0||s.tableFriction<0||s.restitution<0||s.restitution>1||s.robustTrials<0||s.robustTrials>100)throw new Error('Physics parameters are outside supported limits.');
  s.solverIterations=Math.max(4,Math.min(64,Math.round(s.solverIterations)));
  s.robustTrials=Math.round(s.robustTrials);
  return s;
}
export function quat(q={x:0,y:0,z:0,w:1}){
  const n=Math.hypot(q.x,q.y,q.z,q.w);
  if(!Number.isFinite(n)||n<1e-9)throw new Error('Invalid rotation quaternion.');
  return {x:q.x/n,y:q.y/n,z:q.z/n,w:q.w/n};
}
export function rotate(v,q){
  const tx=2*(q.y*v.z-q.z*v.y),ty=2*(q.z*v.x-q.x*v.z),tz=2*(q.x*v.y-q.y*v.x);
  return {x:v.x+q.w*tx+q.y*tz-q.z*ty,y:v.y+q.w*ty+q.z*tx-q.x*tz,z:v.z+q.w*tz+q.x*ty-q.y*tx};
}
export function multiplyQuat(a,b){return quat({x:a.w*b.x+a.x*b.w+a.y*b.z-a.z*b.y,y:a.w*b.y-a.x*b.z+a.y*b.w+a.z*b.x,z:a.w*b.z+a.x*b.y-a.y*b.x+a.z*b.w,w:a.w*b.w-a.x*b.x-a.y*b.y-a.z*b.z});}
export function angleBetween(a,b){return 2*Math.acos(Math.min(1,Math.abs(a.x*b.x+a.y*b.y+a.z*b.z+a.w*b.w)))*180/Math.PI;}
export function colliderDescriptor(part){
  let d;
  if(part.kind==='cuboid')d=RAPIER.ColliderDesc.cuboid(part.halfExtents.x,part.halfExtents.y,part.halfExtents.z);
  else if(part.kind==='cylinder')d=RAPIER.ColliderDesc.cylinder(part.halfHeight,part.radius);
  else if(part.kind==='convex')d=RAPIER.ColliderDesc.convexHull(new Float32Array(part.vertices));
  else throw new Error(`Unsupported collision part ${part.kind}`);
  if(!d)throw new Error('Degenerate convex collision geometry.');
  const p=part.position||{x:0,y:0,z:0};
  d.setTranslation(p.x,p.y,p.z);
  return d;
}
export function instanceBounds(instance,type){
  const q=quat(instance.rotation),p=instance.position,d=type.dimensions;
  const points=[];
  for(const x of [-d.x/2,d.x/2])for(const y of [-d.y/2,d.y/2])for(const z of [-d.z/2,d.z/2]){
    const v=rotate({x,y,z},q);points.push({x:v.x+p.x,y:v.y+p.y,z:v.z+p.z});
  }
  return {min:{x:Math.min(...points.map(v=>v.x)),y:Math.min(...points.map(v=>v.y)),z:Math.min(...points.map(v=>v.z))},max:{x:Math.max(...points.map(v=>v.x)),y:Math.max(...points.map(v=>v.y)),z:Math.max(...points.map(v=>v.z))}};
}
export function createSimulation(instances,catalog,settings={}){
  const s=normalizedSettings(settings),map=new Map(catalog.map(t=>[t.id,t]));
  const world=new RAPIER.World({x:0,y:-s.gravity,z:0});
  world.timestep=s.dt;
  world.numSolverIterations=s.solverIterations;
  world.numAdditionalFrictionIterations=4;
  world.lengthUnit=0.03;
  // Rapier's default soft-contact frequency permits visible compression at this small scale.
  // These settings bound numerical contact error to tens of micrometers without adding damping.
  world.integrationParameters.normalizedAllowedLinearError=0.0001;
  world.integrationParameters.normalizedPredictionDistance=0.004;
  world.integrationParameters.contact_natural_frequency=240;
  world.integrationParameters.numInternalPgsIterations=4;
  world.integrationParameters.maxCcdSubsteps=4;
  const groundBody=world.createRigidBody(RAPIER.RigidBodyDesc.fixed().setTranslation(0,-0.025,0));
  if(s.tableInclineDeg)groundBody.setRotation({x:0,y:0,z:Math.sin(s.tableInclineDeg*Math.PI/360),w:Math.cos(s.tableInclineDeg*Math.PI/360)},false);
  // Multiplication realizes independently configured wood/wood and wood/table pair coefficients.
  // A tiny positive factor keeps the zero-wood-friction limit numerically representable.
  const woodFactor=Math.sqrt(Math.max(1e-8,s.friction));
  const ground=world.createCollider(RAPIER.ColliderDesc.cuboid(10,0.025,10).setFriction(s.tableFriction/woodFactor).setRestitution(s.restitution).setFrictionCombineRule(RAPIER.CoefficientCombineRule.Multiply),groundBody);
  const bodies=new Map(),colliders=new Map(),source=structuredClone(instances);
  for(const instance of source){
    const type=map.get(instance.type);if(!type)throw new Error(`Unknown piece ${instance.type}`);
    const p=instance.position,q=quat(instance.rotation);
    const body=world.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setTranslation(p.x/1000,p.y/1000,p.z/1000).setRotation(q).setCanSleep(false).setCcdEnabled(true).setLinearDamping(0).setAngularDamping(0));
    const properties=pieceProperties(type,s.density);
    const density=properties.massKg/(properties.volumeMm3*1e-9);
    const cs=colliderParts(type).map(part=>world.createCollider(colliderDescriptor(part).setDensity(density).setFriction(woodFactor).setRestitution(s.restitution).setFrictionCombineRule(RAPIER.CoefficientCombineRule.Multiply),body));
    // Explicit scale to measured/analytic mass preserves collision-derived COM and inertia proportions.
    body.recomputeMassPropertiesFromColliders();
    const actual=body.mass();
    if(actual>0&&Math.abs(actual-properties.massKg)>1e-10)for(const c of cs)c.setDensity(c.density()*properties.massKg/actual);
    body.recomputeMassPropertiesFromColliders();
    bodies.set(instance.id,body);colliders.set(instance.id,cs);
  }
  let elapsed=0,maxDisplacementMm=0,maxRotationDeg=0,maxSpeedMmS=0,maxAngularSpeed=0,diverged=false;
  const traces=[];
  function poses(){return source.map(i=>{const b=bodies.get(i.id),p=b.translation();return {...i,position:{x:p.x*1000,y:p.y*1000,z:p.z*1000},rotation:{...b.rotation()}};});}
  function sample(){
    let speed=0,angular=0,ke=0,pe=0,displacement=0,rotation=0;
    for(const i of source){const b=bodies.get(i.id),p=b.translation(),v=b.linvel(),w=b.angvel(),m=b.mass(),dp=Math.hypot(p.x*1000-i.position.x,p.y*1000-i.position.y,p.z*1000-i.position.z);
      const sv=Math.hypot(v.x,v.y,v.z)*1000,av=Math.hypot(w.x,w.y,w.z);
      displacement=Math.max(displacement,dp);rotation=Math.max(rotation,angleBetween(quat(i.rotation),b.rotation()));speed=Math.max(speed,sv);angular=Math.max(angular,av);
      const ie=b.effectiveAngularInertia();
      ke+=0.5*m*(sv/1000)**2+0.5*(ie.m11*w.x*w.x+ie.m22*w.y*w.y+ie.m33*w.z*w.z+2*ie.m12*w.x*w.y+2*ie.m13*w.x*w.z+2*ie.m23*w.y*w.z);
      pe+=m*s.gravity*b.worldCom().y;
      if(!Number.isFinite(dp+sv+av)||Math.abs(p.x)>100||Math.abs(p.y)>100||Math.abs(p.z)>100)diverged=true;
    }
    maxDisplacementMm=Math.max(maxDisplacementMm,displacement);maxRotationDeg=Math.max(maxRotationDeg,rotation);maxSpeedMmS=Math.max(maxSpeedMmS,speed);maxAngularSpeed=Math.max(maxAngularSpeed,angular);
    return {time:elapsed,displacementMm:displacement,rotationDeg:rotation,speedMmS:speed,angularSpeed:angular,kineticEnergyJ:ke,potentialEnergyJ:pe};
  }
  let current=sample();
  function step(){world.step();elapsed+=s.dt;current=sample();if(traces.length===0||elapsed-traces[traces.length-1].time>=0.1)traces.push({...current});return current;}
  function metrics(){
    let contactCount=0,maxPenetrationMm=0;
    for(const cs of colliders.values())for(const c of cs)world.contactPairsWith(c,other=>world.contactPair(c,other,m=>{contactCount+=m.numContacts();for(let i=0;i<m.numContacts();i++)maxPenetrationMm=Math.max(maxPenetrationMm,-m.contactDist(i)*1000);}));
    return {...current,maxDisplacementMm,maxRotationDeg,maxSpeedMmS,maxAngularSpeed,maxPenetrationMm,contactCount,diverged,traces:[...traces],elapsed};
  }
  return {step,poses,metrics,world,bodies,colliders,ground,settings:s,dispose(){world.free();}};
}

export function makePhysicsPresets(){return {conservative:{friction:0.3,tableFriction:0.25,restitution:0.02},nominal:{friction:0.45,tableFriction:0.4,restitution:0.02},highFriction:{friction:0.6,tableFriction:0.55,restitution:0.02}};}
