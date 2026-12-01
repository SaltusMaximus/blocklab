import {validateDimensions,pieceProperties,supportFootprints} from './geometry.js';
import {ENGINE_VERSION,DEFAULT_PHYSICS,initPhysics,createSimulation,normalizedSettings,quat,rotate,multiplyQuat,instanceBounds} from './physics.js';
import {inventoryCheck as centralInventoryCheck,INVENTORY_VERSION} from './inventory.js';

const sleep=()=>new Promise(resolve=>setTimeout(resolve,0));
const clone=value=>structuredClone(value);
const cross=(o,a,b)=>(a[0]-o[0])*(b[1]-o[1])-(a[1]-o[1])*(b[0]-o[0]);
export function convexHull(points){
  const ps=[...new Map(points.map(p=>[p.map(x=>x.toFixed(6)).join(','),p])).values()].sort((a,b)=>a[0]-b[0]||a[1]-b[1]);
  if(ps.length<3)return ps;
  const lower=[],upper=[];
  for(const p of ps){while(lower.length>1&&cross(lower.at(-2),lower.at(-1),p)<=1e-8)lower.pop();lower.push(p);}
  for(const p of [...ps].reverse()){while(upper.length>1&&cross(upper.at(-2),upper.at(-1),p)<=1e-8)upper.pop();upper.push(p);}
  lower.pop();upper.pop();return lower.concat(upper);
}
export function intersectPolygons(subject,clip){
  let out=convexHull(subject);const boundary=convexHull(clip);
  for(let i=0;i<boundary.length&&out.length;i++){
    const a=boundary[i],b=boundary[(i+1)%boundary.length],input=out;out=[];
    for(let j=0;j<input.length;j++){
      const p=input[j],q=input[(j+1)%input.length],dp=cross(a,b,p),dq=cross(a,b,q),pin=dp>=-1e-8,qin=dq>=-1e-8;
      if(pin)out.push(p);
      if(pin!==qin){const t=dp/(dp-dq);out.push([p[0]+t*(q[0]-p[0]),p[1]+t*(q[1]-p[1])]);}
    }
  }
  return convexHull(out);
}
function polygonArea(p){return Math.abs(p.reduce((s,a,i)=>s+a[0]*p[(i+1)%p.length][1]-a[1]*p[(i+1)%p.length][0],0))/2;}
export function marginToPolygon(point,p){
  if(p.length<3)return -Infinity;
  return Math.min(...p.map((a,i)=>{const b=p[(i+1)%p.length];return cross(a,b,point)/Math.hypot(b[0]-a[0],b[1]-a[1]);}));
}
export function validationFingerprint(catalog,settings){
  const str=JSON.stringify({engine:ENGINE_VERSION,catalog,settings});let h=2166136261;
  for(let i=0;i<str.length;i++)h=Math.imul(h^str.charCodeAt(i),16777619);
  return (h>>>0).toString(16).padStart(8,'0');
}
export function inventoryCheck(instances,catalog,options={}){
  const result=centralInventoryCheck(instances,catalog,options),errors=[...(result.errors||[])],map=new Map(catalog.map(t=>[t.id,t]));
  if(!Array.isArray(instances)||instances.length===0)return {...result,passed:false,errors:['A construction must contain at least one piece.']};
  if(instances.length>1000)return {...result,passed:false,errors:['The supported validation limit is 1,000 pieces.']};
  for(const i of instances){
    const t=map.get(i.type);if(!t){errors.push(`Unknown piece type ${i.type}`);continue;}
    if(!['red','yellow','green','blue'].includes(i.color)||Array.isArray(t.colors)&&!t.colors.includes(i.color))errors.push(`Unavailable color ${i.color} for ${i.type}`);
    if(!i.position||!['x','y','z'].every(k=>Number.isFinite(i.position[k])&&Math.abs(i.position[k])<10000))errors.push(`Invalid position for ${i.id}.`);
    try{quat(i.rotation);}catch(e){errors.push(e.message);}
  }
  return {...result,passed:!errors.length,errors};
}
const PHYSICAL_GATES=['geometry','support','static','dynamic','robustness','assembly'];
function stable(value){if(Array.isArray(value))return value.map(stable);if(value&&typeof value==='object')return Object.fromEntries(Object.keys(value).sort().filter(k=>value[k]!==undefined).map(k=>[k,stable(value[k])]));return value;}
function physicalDescriptor(instance,catalog){
 const type=catalog.find(t=>t.id===instance.type);if(!type)throw Error(`Unknown geometry ${instance.type}.`);
 const q=quat(instance.rotation);const sign=[q.w,q.x,q.y,q.z].find(v=>Math.abs(v)>1e-14)<0?-1:1;
 return stable({geometry:{kind:type.kind,dimensions:type.dimensions,massGrams:type.massGrams??null,material:type.material??null,physicalOverrides:type.physicalOverrides??null,colorPhysicalProperties:type.colorPhysicalProperties??null,colorMassGrams:type.colorMassGrams??null,colorMaterials:type.colorMaterials??null},position:instance.position,rotation:{x:q.x*sign,y:q.y*sign,z:q.z*sign,w:q.w*sign},physicalOverrides:instance.physicalOverrides??null,measuredMassGrams:instance.massGrams??null,measuredMassKg:instance.massKg??null,material:instance.material??null,dimensions:instance.dimensions??null});
}
/** Full canonical physical signature. Deliberately excludes paint, stocks and all IDs.
 * Absolute transforms stay included: translation is a physical edit for evidence reuse. */
export function physicalFingerprint(instances,catalog,settings={}){
 const s=normalizedSettings(settings),physics=Object.fromEntries(Object.keys(DEFAULT_PHYSICS).map(k=>[k,s[k]]));
 const pieces=instances.map(i=>JSON.stringify(physicalDescriptor(i,catalog))).sort();
 return 'blocklab-physical-v2:'+JSON.stringify(stable({engine:ENGINE_VERSION,physics,pieces}));
}
export function unsupportedPhysicalOverrides(instances,catalog){
 const errors=[];const nonempty=v=>v!=null&&(typeof v!=='object'||Object.keys(v).length>0);
 const instanceKeys=['physicalOverrides','massGrams','massKg','material','dimensions','friction','density','restitution'];
 for(const p of instances)for(const key of instanceKeys)if(nonempty(p[key]))errors.push(`${p.id}: per-instance ${key} is not implemented by this physics model.`);
 const typeKeys=['physicalOverrides','material','colorPhysicalProperties','colorMassGrams','colorMaterials','materialByColor','massByColor','physicalByColor','colorOverrides'];
 const used=new Set(instances.map(p=>p.type));for(const t of catalog)if(used.has(t.id))for(const key of typeKeys)if(nonempty(t[key]))errors.push(`${t.id}: ${key} requires physical revalidation with a model that implements it.`);
 return errors;
}
export function attachPhysicalEvidence(validation,instances,catalog,settings,trust='local'){
 const fingerprint=physicalFingerprint(instances,catalog,settings);
 validation.physicalFingerprint=fingerprint;validation.inventoryVersion=INVENTORY_VERSION;validation.evidenceTrust=trust;
 validation.physicalEvidence={schema:'blocklab-physical-evidence-v2',passed:PHYSICAL_GATES.every(id=>validation.gates?.find(g=>g.id===id)?.passed===true)&&validation.nominal?.passed===true&&validation.assembly?.passed===true,fingerprint,engineVersion:ENGINE_VERSION,instances:clone(instances),createdAt:validation.createdAt||new Date().toISOString(),trust};
 return validation;
}
export function reusePhysicalValidation(record,instances,catalog,settings={}){
 const source=record?.validation??record;
 if(!source)return {passed:false,status:'physical-revalidation-required',reuse:{passed:false,reason:'No physical validation record.'}};
 const result=clone(source),inv=inventoryCheck(instances,catalog);result.inventory=inv;result.inventoryVersion=INVENTORY_VERSION;
 result.gates??=[];let inventoryGate=result.gates.find(g=>g.id==='inventory');if(!inventoryGate){inventoryGate={id:'inventory',name:'Inventory'};result.gates.unshift(inventoryGate);}Object.assign(inventoryGate,{passed:inv.passed,detail:inv.passed?'Exact current geometry-color inventory passed.':inv.errors.join(' ')});
 const fail=reason=>{result.passed=false;result.status=inv.passed?'physical-revalidation-required':'inventory-invalid';result.reuse={passed:false,reason};return result;};
 const evidence=source.physicalEvidence;
 if(source.evidenceTrust!=='local'||evidence?.trust!=='local'||source.imported||source.historicalOnly)return fail('Imported or untrusted historical evidence must be physically revalidated.');
 if(!evidence?.passed||evidence.engineVersion!==ENGINE_VERSION||!source.nominal?.passed||!source.assembly?.passed||!PHYSICAL_GATES.every(id=>source.gates?.find(g=>g.id===id)?.passed===true))return fail('No complete trusted physical and assembly certificate is available.');
 const overrides=unsupportedPhysicalOverrides(instances,catalog);if(overrides.length)return fail(overrides.join(' '));
 let fingerprint;try{fingerprint=physicalFingerprint(instances,catalog,settings);}catch(e){return fail(e.message);}
 if(fingerprint!==source.physicalFingerprint||fingerprint!==evidence.fingerprint)return fail('Geometry, pose, mass, material, engine or physical validation settings changed.');
 const byDescriptor=new Map();for(const p of instances){const key=JSON.stringify(physicalDescriptor(p,catalog));if(!byDescriptor.has(key))byDescriptor.set(key,[]);byDescriptor.get(key).push(p);}
 const idMap=new Map();for(const old of evidence.instances||[]){let key;try{key=JSON.stringify(physicalDescriptor(old,catalog));}catch{return fail('Assembly geometry references no longer match.');}const p=byDescriptor.get(key)?.shift();if(!p)return fail('Physical certificate cannot be mapped to current pieces.');idMap.set(old.id,p.id);}
 const byId=new Map(instances.map(p=>[p.id,p]));
 const steps=[];for(const old of source.assembly.steps||[]){const id=idMap.get(old.instanceId)??old.instanceId,p=byId.get(id);if(!p)return fail('The old assembly sequence cannot be mapped to the recolored construction.');const t=catalog.find(t=>t.id===p.type);steps.push({...old,instanceId:id,color:p.color,type:p.type,physicalId:p.physicalId??null,description:`Lower ${t.name} (${p.color}) vertically at its marked placement. Align the center at X ${p.position.x.toFixed(1)}, Z ${p.position.z.toFixed(1)} mm; preserve the shown orientation and release before the next piece.`});}
 if(steps.length!==instances.length)return fail('Assembly steps do not cover every current piece.');
 result.assembly={...result.assembly,steps};result.settled=clone(instances);result.physicalFingerprint=fingerprint;result.physicalEvidence={...evidence,instances:clone(instances)};
 result.fingerprint=validationFingerprint(catalog,normalizedSettings(settings));result.reuse={passed:true,physicalSimulationRepeated:false,fromCreatedAt:source.createdAt,checkedAt:new Date().toISOString(),detail:'Unchanged physical signature; fresh exact inventory gate and color-specific assembly instructions.'};
 result.passed=inv.passed&&result.gates.every(g=>g.passed===true);result.status=result.passed?(settings.robustTrials??source.settings?.robustTrials??0)>0?'robust-and-assembly-validated':'nominal-and-assembly-validated':'inventory-invalid';
 return result;
}
export async function geometryCheck(instances,catalog,settings={}){
  await initPhysics();const s=normalizedSettings(settings),errors=[],map=new Map(catalog.map(t=>[t.id,t]));
  for(const t of catalog){const check=validateDimensions(t);if(!check.valid)errors.push(...check.errors.map(e=>`${t.id}: ${e}`));}
  if(errors.length)return {passed:false,errors,maxPenetrationMm:0};
  let sim;
  try{
    sim=createSimulation(instances,catalog,s);let maxPenetrationMm=0;
    const bounds=instances.map(i=>instanceBounds(i,map.get(i.type)));
    for(let a=0;a<instances.length;a++){
      const ia=instances[a],ca=sim.colliders.get(ia.id);
      for(const c of ca){const hit=c.contactCollider(sim.ground,0);if(hit&&hit.distance<-s.penetrationMm/1000){maxPenetrationMm=Math.max(maxPenetrationMm,-hit.distance*1000);errors.push(`${ia.id} penetrates the table by ${(-hit.distance*1000).toFixed(3)} mm.`);break;}}
      for(let b=a+1;b<instances.length;b++){
        const ba=bounds[a],bb=bounds[b];if(['x','y','z'].some(k=>ba.max[k]<bb.min[k]||bb.max[k]<ba.min[k]))continue;
        let overlap=0;
        for(const c1 of ca)for(const c2 of sim.colliders.get(instances[b].id)){
          const hit=c1.contactCollider(c2,0);if(hit)overlap=Math.max(overlap,-hit.distance*1000);
        }
        if(overlap>s.penetrationMm){errors.push(`${ia.id} intersects ${instances[b].id} by ${overlap.toFixed(3)} mm.`);maxPenetrationMm=Math.max(maxPenetrationMm,overlap);}
      }
    }
    return {passed:!errors.length,errors,maxPenetrationMm,toleranceMm:s.penetrationMm,method:'Rapier convex/native narrow-phase; compound arch opening preserved'};
  }catch(e){return {passed:false,errors:[`Geometry check failed: ${e.message}`],maxPenetrationMm:Infinity};}
  finally{sim?.dispose();}
}
function projectedRegions(instance,type){
  const q=quat(instance.rotation),up=rotate({x:0,y:1,z:0},q);
  if(up.y<Math.cos(0.2*Math.PI/180))return null;
  const fp=supportFootprints(type),project=regions=>regions.map(poly=>convexHull(poly.map(([x,z])=>{const v=rotate({x,y:0,z},q);return [v.x+instance.position.x,v.z+instance.position.z];})));
  const com=rotate(pieceProperties(type).centerOfMassMm,q);
  return {bottom:project(fp.bottom),top:project(fp.top),bottomY:instance.position.y-type.dimensions.y/2,topY:instance.position.y+type.dimensions.y/2,com:{x:com.x+instance.position.x,y:com.y+instance.position.y,z:com.z+instance.position.z}};
}
export function staticCheck(instances,catalog,settings={}){
  const s=normalizedSettings(settings),map=new Map(catalog.map(t=>[t.id,t])),errors=[];
  if(Math.abs(s.tableInclineDeg)>0.01)return {passed:false,supported:false,errors:['Static certification currently requires a horizontal table.'],minimumMarginMm:null};
  const regions=instances.map(i=>projectedRegions(i,map.get(i.type)));
  if(regions.some(r=>!r))return {passed:false,supported:false,errors:['Static force certification supports upright pieces with yaw rotations; tilted, inverted and side-resting pieces remain unproven.'],minimumMarginMm:null};
  const masses=instances.map(i=>pieceProperties(map.get(i.type),s.density).massKg),scale=Math.max(...catalog.map(t=>Math.max(t.dimensions.x,t.dimensions.z)),30),totalWeight=masses.reduce((a,b)=>a+b,0)*s.gravity;
  const contacts=[],supports=instances.map(()=>[]);
  const add=(upper,lower,poly)=>{
    if(poly.length<3||polygonArea(poly)<0.02)return;
    supports[upper].push(...poly);
    // All retained points are in the real contact patch; reducing vertices is conservative.
    const sampled=poly.filter((_,i)=>i%Math.max(1,Math.ceil(poly.length/8))===0);
    for(const p of sampled)contacts.push({upper,lower,p});
  };
  for(let a=0;a<instances.length;a++){
    const r=regions[a];
    if(Math.abs(r.bottomY)<=s.contactToleranceMm)for(const p of r.bottom)add(a,-1,p);
    for(let b=0;b<instances.length;b++)if(a!==b&&Math.abs(r.bottomY-regions[b].topY)<=s.contactToleranceMm&&regions[b].com.y<r.com.y){
      for(const p of r.bottom)for(const q of regions[b].top)add(a,b,intersectPolygons(p,q));
    }
    if(!supports[a].length)errors.push(`${instances[a].id} has no certified planar support.`);
  }
  if(errors.length)return {passed:false,supported:true,errors,minimumMarginMm:null,contacts:[]};
  const rows=instances.length*3,b=new Float64Array(rows),residual=new Float64Array(rows);
  masses.forEach((m,i)=>{b[3*i]=m*s.gravity/totalWeight;residual[3*i]=-b[3*i];});
  const columns=contacts.map(c=>{
    const list=[];
    for(const [i,sign]of [[c.upper,1],[c.lower,-1]])if(i>=0){const co=regions[i].com;list.push([3*i,sign],[3*i+1,sign*(c.p[0]-co.x)/scale],[3*i+2,sign*(c.p[1]-co.z)/scale]);}
    return {list,norm:list.reduce((v,[,x])=>v+x*x,0)};
  });
  const forces=new Float64Array(columns.length);let iterations=0,maxResidual=Infinity;
  for(;iterations<20000;iterations++){
    for(let k=0;k<columns.length;k++){
      const c=columns[k],gradient=c.list.reduce((v,[j,a])=>v+a*residual[j],0),next=Math.max(0,forces[k]-gradient/c.norm),delta=next-forces[k];
      if(delta){forces[k]=next;for(const [j,a]of c.list)residual[j]+=a*delta;}
    }
    if(iterations%20===0){maxResidual=Math.max(...residual.map(Math.abs));if(maxResidual<2e-7)break;}
  }
  const equilibrium=maxResidual<2e-6;
  if(!equilibrium)errors.push(`Nonnegative vertical contact-force equilibrium was not found (normalized residual ${maxResidual.toExponential(2)}).`);
  let minimumMarginMm=Infinity;
  const reactionPoints=instances.map((_,i)=>({weight:masses[i]*s.gravity,x:masses[i]*s.gravity*regions[i].com.x,z:masses[i]*s.gravity*regions[i].com.z}));
  contacts.forEach((c,k)=>{if(c.lower>=0){const load=forces[k]*totalWeight,r=reactionPoints[c.lower];r.weight+=load;r.x+=load*c.p[0];r.z+=load*c.p[1];}});
  const supportPolygons=supports.map(convexHull);
  reactionPoints.forEach((r,i)=>{const m=marginToPolygon([r.x/r.weight,r.z/r.weight],supportPolygons[i]);minimumMarginMm=Math.min(minimumMarginMm,m);if(m<s.minimumMarginMm)errors.push(`${instances[i].id} load projection has only ${m.toFixed(2)} mm tipping margin.`);});
  return {passed:!errors.length,supported:true,errors,minimumMarginMm,normalizedResidual:maxResidual,iterations,model:'Upright planar contacts; nonnegative vertical forces and two moment balances on every body. No friction needed by this certificate.',supportPolygons,centersOfMass:regions.map(r=>r.com),contacts:contacts.map((c,i)=>({...c,normalForceN:forces[i]*totalWeight})),totalMassKg:masses.reduce((a,b)=>a+b,0)};
}
function dynamicPass(m,s){return !m.diverged&&m.maxDisplacementMm<=s.displacementMm&&m.maxRotationDeg<=s.rotationDeg&&m.speedMmS<=s.velocityMmS&&m.angularSpeed<=s.angularVelocityRadS&&m.maxPenetrationMm<=Math.max(s.penetrationMm,0.25);}
export async function runDynamicValidation(instances,catalog,settings={},onProgress){
  await initPhysics();const s=normalizedSettings(settings),sim=createSimulation(instances,catalog,s),samples=Math.ceil(s.duration/s.dt);
  let tailMaxSpeed=0,tailMaxAngular=0;
  try{
    for(let n=0;n<samples;n++){
      const m=sim.step();
      if(n>=samples-Math.ceil(Math.min(1,s.duration/2)/s.dt)){tailMaxSpeed=Math.max(tailMaxSpeed,m.speedMmS);tailMaxAngular=Math.max(tailMaxAngular,m.angularSpeed);}
      if(m.displacementMm>s.displacementMm*5||m.rotationDeg>Math.max(30,s.rotationDeg*5)||!Number.isFinite(m.speedMmS))break;
      if(n%120===0){onProgress?.({stage:'Dynamics',simulatedSeconds:m.time,duration:s.duration});await sleep();}
    }
    const metrics=sim.metrics();metrics.tailMaxSpeedMmS=tailMaxSpeed;metrics.tailMaxAngularSpeed=tailMaxAngular;
    const passed=dynamicPass(metrics,s)&&tailMaxSpeed<=s.velocityMmS&&tailMaxAngular<=s.angularVelocityRadS;
    return {passed,metrics,settled:sim.poses(),detail:passed?`All pieces released for ${metrics.elapsed.toFixed(2)} s; motion and final settling-window limits passed.`:`Released simulation exceeded motion, settling, penetration, or numerical limits.`,engine:ENGINE_VERSION};
  }finally{sim.dispose();}
}
export function insertionCheck(active,placed,catalog,settings={}){
  const s=normalizedSettings(settings),map=new Map(catalog.map(t=>[t.id,t])),b=instanceBounds(active,map.get(active.type)),obstacles=[];
  for(const other of placed){
    const o=instanceBounds(other,map.get(other.type));
    const x=Math.min(b.max.x,o.max.x)-Math.max(b.min.x,o.min.x),z=Math.min(b.max.z,o.max.z)-Math.max(b.min.z,o.min.z);
    if(x>s.penetrationMm&&z>s.penetrationMm&&o.max.y>b.min.y+s.penetrationMm)obstacles.push(other.id);
  }
  return {passed:!obstacles.length,obstacles,direction:{x:0,y:-1,z:0},clearanceModel:'Conservative continuous swept external box along a vertical insertion ray. No hand/gripper model.',start:{...active.position,y:Math.max(active.position.y,...placed.map(i=>instanceBounds(i,map.get(i.type)).max.y))+map.get(active.type).dimensions.y+50}};
}
export async function validateAssembly(instances,catalog,settings={},onProgress){
  const s=normalizedSettings(settings),map=new Map(catalog.map(t=>[t.id,t]));
  const remaining=[...instances].sort((a,b)=>instanceBounds(a,map.get(a.type)).min.y-instanceBounds(b,map.get(b.type)).min.y),placed=[],steps=[];
  while(remaining.length){
    let chosen=-1,proof;
    for(let k=0;k<remaining.length;k++){
      const active=remaining[k],path=insertionCheck(active,placed,catalog,s);
      if(!path.passed)continue;
      const prefix=[...placed,active],statics=staticCheck(prefix,catalog,s);
      if(!statics.passed)continue;
      const geometry=await geometryCheck(prefix,catalog,{...s,penetrationMm:Math.max(s.penetrationMm,0.25)});if(!geometry.passed)continue;
      const dynamics=await runDynamicValidation(prefix,catalog,s,p=>onProgress?.({...p,stage:`Assembly ${placed.length+1}/${instances.length}`}));
      if(!dynamics.passed)continue;
      chosen=k;proof={path,statics,dynamics};break;
    }
    if(chosen<0)return {passed:false,steps,detail:'No supported vertical insertion with an independently stable prefix was found. Other paths or assembly orders may exist; impossibility is not proven.'};
    const [active]=remaining.splice(chosen,1),type=map.get(active.type),previous=placed.at(-1);
    placed.push(active);
    steps.push({instanceId:active.id,direction:proof.path.direction,start:proof.path.start,position:clone(active.position),rotation:clone(active.rotation),description:`Lower ${type.name} (${active.color}) vertically ${previous?`at the marked alignment relative to ${previous.id}`:'onto the table'}. Align its center at X ${active.position.x.toFixed(1)}, Z ${active.position.z.toFixed(1)} mm; release before the next piece.`,prefixDurationSeconds:proof.dynamics.metrics.elapsed,minimumMarginMm:proof.statics.minimumMarginMm});
    onProgress?.({stage:'Assembly',placed:placed.length,total:instances.length});await sleep();
  }
  return {passed:true,steps,detail:'Every vertical swept-box insertion and released intermediate assembly passed. One active piece at a time; no temporary supports. Simplified point-access model; human hand clearance is not certified.'};
}
function rng(seed){let a=Number(seed)>>>0;return()=>{a+=0x6D2B79F5;let t=a;t=Math.imul(t^(t>>>15),t|1);t^=t+Math.imul(t^(t>>>7),t|61);return((t^(t>>>14))>>>0)/4294967296;};}
export async function robustnessCheck(instances,catalog,settings={},onProgress){
  const s=normalizedSettings(settings),random=rng(s.seed),runs=[];
  for(let n=0;n<s.robustTrials;n++){
    const signed=()=>random()*2-1,types=clone(catalog);
    for(const t of types){
      if(t.kind==='cylinder'){t.dimensions.radius+=signed()*s.dimensionErrorMm/2;t.dimensions.x=t.dimensions.z=2*t.dimensions.radius;t.dimensions.y+=signed()*s.dimensionErrorMm;}
      else if(t.kind==='semicircle'){t.dimensions.radius+=signed()*s.dimensionErrorMm/2;t.dimensions.x=2*t.dimensions.radius;t.dimensions.y=t.dimensions.radius;t.dimensions.z+=signed()*s.dimensionErrorMm;}
      else for(const k of ['x','y','z'])t.dimensions[k]+=signed()*s.dimensionErrorMm;
      t.massGrams=pieceProperties(t,s.density).massKg*1000*(1+signed()*s.massVariation);
    }
    const posed=clone(instances);
    for(const i of posed){i.position.x+=signed()*s.positionErrorMm;i.position.z+=signed()*s.positionErrorMm;const ax=signed()*s.rotationErrorDeg*Math.PI/180,az=signed()*s.rotationErrorDeg*Math.PI/180;i.rotation=multiplyQuat(multiplyQuat(i.rotation,{x:Math.sin(ax/2),y:0,z:0,w:Math.cos(ax/2)}),{x:0,y:0,z:Math.sin(az/2),w:Math.cos(az/2)});}
    const trialSettings={...s,friction:Math.max(0.05,s.friction*(1+signed()*s.frictionVariation)),tableFriction:Math.max(0.05,s.tableFriction*(1+signed()*s.frictionVariation)),density:s.density*(1+signed()*s.massVariation),tableInclineDeg:s.tableInclineDeg+signed()*0.05,robustTrials:0};
    const result=await runDynamicValidation(posed,types,trialSettings,p=>onProgress?.({...p,stage:`Robustness ${n+1}/${s.robustTrials}`}));
    runs.push({passed:result.passed,metrics:result.metrics,friction:trialSettings.friction,tableFriction:trialSettings.tableFriction,tableInclineDeg:trialSettings.tableInclineDeg});
    onProgress?.({stage:'Robustness',completed:n+1,total:s.robustTrials});await sleep();
  }
  const passedTrials=runs.filter(r=>r.passed).length,passRate=runs.length?passedTrials/runs.length:null;
  return {passed:!runs.length||passRate>=s.robustPassRate,trials:runs.length,passedTrials,passRate,runs,detail:runs.length?`${passedTrials}/${runs.length} sampled perturbations passed; finite sample, not a reliability guarantee.`:'Robustness not requested; no uncertainty claim.',coverage:'Random x/z placement, x/z tilt, type dimensions, density/mass, friction and ±0.05° table tilt. No vibration or arbitrary disturbances.'};
}
export async function validateConstruction(instances,catalog,settings={},onProgress){
  const s=normalizedSettings(settings),fingerprint=validationFingerprint(catalog,s),gates=[['inventory','Inventory'],['geometry','Geometry'],['support','Structural support'],['static','Static equilibrium'],['dynamic','Released dynamics'],['robustness','Robustness'],['assembly','Assembly feasibility'],['reproducibility','Reproducibility']].map(([id,name])=>({id,name,passed:null,detail:'Not run'}));
  const result={passed:false,status:'unvalidated',gates,settings:s,fingerprint,inventoryVersion:INVENTORY_VERSION,engineVersion:ENGINE_VERSION,createdAt:new Date().toISOString(),settled:clone(instances),nominal:null,robustness:null,assembly:{passed:false,steps:[],detail:'Not run'},metrics:{},limitations:['Photo measurements and material properties require physical calibration.','Conservative upright planar static model; arbitrary side-resting, interlocking, sloped and curved bearing contacts are not certified.','Vertical swept external-box insertion is conservative; human hand/gripper clearance is not modeled.','Rapier uses one Coulomb friction parameter per collider; separate static/dynamic coefficients, rolling resistance and compliant wood are not modeled.','No real-world experiment has been recorded by this validator.']};
  const gate=(id,passed,detail)=>Object.assign(gates.find(g=>g.id===id),{passed,detail});
  const reject=status=>{result.status=status;return result;};
  try{
    onProgress?.({stage:'Inventory'});const inv=inventoryCheck(instances,catalog);result.inventory=inv;gate('inventory',inv.passed,inv.passed?'All geometry and known color quantities respected.':inv.errors.join(' '));if(!inv.passed)return reject('inventory-rejected');
    const overrides=unsupportedPhysicalOverrides(instances,catalog);if(overrides.length){gate('geometry',false,overrides.join(' '));return reject('physical-overrides-unproven');}
    onProgress?.({stage:'Geometry'});const geo=await geometryCheck(instances,catalog,s);result.geometry=geo;gate('geometry',geo.passed,geo.passed?`Actual compound collision geometry; penetration tolerance ${s.penetrationMm} mm.`:geo.errors.join(' '));if(!geo.passed)return reject('geometry-rejected');
    result.status='geometrically-valid';onProgress?.({stage:'Static equilibrium'});const st=staticCheck(instances,catalog,s);result.static=st;
    gate('support',st.supported&&(!st.errors.some(e=>e.includes('no certified'))),st.supported?'Planar support graph constructed.':'Orientation/contact model outside certification domain.');
    gate('static',st.passed,st.passed?`Every body balances vertical force and two moments; minimum tipping margin ${st.minimumMarginMm.toFixed(2)} mm.`:st.errors.join(' '));if(!st.passed)return reject(st.supported?'static-rejected':'static-unproven');
    const nominal=await runDynamicValidation(instances,catalog,s,onProgress);result.nominal=nominal;result.metrics=nominal.metrics;result.settled=nominal.settled;gate('dynamic',nominal.passed,nominal.detail);if(!nominal.passed)return reject('dynamics-rejected');
    // A second check uses the settled pose rather than trusting the pre-settling geometry.
    const settledGeometry=await geometryCheck(result.settled,catalog,{...s,penetrationMm:Math.max(s.penetrationMm,0.25)});
    if(!settledGeometry.passed){gate('dynamic',false,'Settled geometry failed revalidation.');return reject('settled-geometry-rejected');}
    const settledStatic=staticCheck(result.settled,catalog,s);result.settledStatic=settledStatic;
    if(!settledStatic.passed){gate('static',false,`Settled configuration is not statically certified: ${settledStatic.errors.join(' ')}`);return reject('settled-static-unproven');}
    result.status='nominally-stable';result.robustness=await robustnessCheck(result.settled,catalog,s,onProgress);gate('robustness',result.robustness.passed,result.robustness.detail);if(!result.robustness.passed)return reject('robustness-rejected');
    if(s.robustTrials>0)result.status='robustly-stable';result.assembly=await validateAssembly(result.settled,catalog,s,onProgress);gate('assembly',result.assembly.passed,result.assembly.detail);if(!result.assembly.passed)return reject('assembly-unproven');
    gate('reproducibility',true,`${result.assembly.steps.length} ordered placements, bill of materials, dimensions and parameter revision available.`);result.passed=true;result.status=s.robustTrials>0?'robust-and-assembly-validated':'nominal-and-assembly-validated';return attachPhysicalEvidence(result,result.settled,catalog,s);
  }catch(e){result.error=e.message;return reject('validation-error');}
}
