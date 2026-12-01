import {colliderParts} from './geometry.js';

const IDENTITY={x:0,y:0,z:0,w:1};
const rounded=(v,p)=>{const n=Math.round(v/p)*p;return Object.is(n,-0)?0:Number(n.toFixed(8));};
const typesOf=catalog=>Array.isArray(catalog)?catalog:Object.values(catalog||{});
function matrix(q){const{x,y,z,w}=q;const n=Math.hypot(x,y,z,w)||1,a=x/n,b=y/n,c=z/n,d=w/n;return [1-2*(b*b+c*c),2*(a*b-c*d),2*(a*c+b*d),2*(a*b+c*d),1-2*(a*a+c*c),2*(b*c-a*d),2*(a*c-b*d),2*(b*c+a*d),1-2*(a*a+b*b)];}
function rotated(p,m){return{x:m[0]*p.x+m[1]*p.y+m[2]*p.z,y:m[3]*p.x+m[4]*p.y+m[5]*p.z,z:m[6]*p.x+m[7]*p.y+m[8]*p.z};}
function transformed(p,yaw,mirror){const a=yaw*Math.PI/180,c=Math.cos(a),s=Math.sin(a);return {x:(mirror?-1:1)*(c*p.x+s*p.z),y:p.y,z:-s*p.x+c*p.z};}
const shapeCache=new Map();
function shapePoints(type){
  const key=JSON.stringify([type?.kind,type?.dimensions]);if(shapeCache.has(key))return shapeCache.get(key);
  const points=[];
  for(const part of colliderParts(type)){
    const o=part.position||{x:0,y:0,z:0};
    if(part.kind==='convex')for(let n=0;n<part.vertices.length;n+=3)points.push({x:(part.vertices[n]+o.x)*1000,y:(part.vertices[n+1]+o.y)*1000,z:(part.vertices[n+2]+o.z)*1000});
    if(part.kind==='cuboid')for(const x of [-part.halfExtents.x,part.halfExtents.x])for(const y of [-part.halfExtents.y,part.halfExtents.y])for(const z of [-part.halfExtents.z,part.halfExtents.z])points.push({x:(x+o.x)*1000,y:(y+o.y)*1000,z:(z+o.z)*1000});
  }
  if(shapeCache.size>500)shapeCache.clear();shapeCache.set(key,points);return points;
}
function orientationKey(instance,type,yaw,mirror,precision){
  const m=matrix(instance.rotation||IDENTITY);
  if(type?.kind==='cylinder'){
    const a=transformed(rotated({x:0,y:1,z:0},m),yaw,mirror),v=[a.x,a.y,a.z];
    const sign=v.find(x=>Math.abs(x)>1e-7)<0?-1:1;return 'cylinder:'+v.map(x=>rounded(sign*x,0.0001)).join(',');
  }
  if(type){
    const points=shapePoints(type);
    if(points.length)return [...new Set(points.map(p=>{const r=transformed(rotated(p,m),yaw,mirror);return [r.x,r.y,r.z].map(x=>rounded(x,precision)).join(',');}))].sort().join(';');
  }
  // Unknown geometry has no known intrinsic symmetry; preserve its full basis.
  return [[1,0,0],[0,1,0],[0,0,1]].map(([x,y,z])=>{const r=transformed(rotated({x,y,z},m),yaw,mirror);return [r.x,r.y,r.z].map(v=>rounded(v,.0001)).join(',');}).join(';');
}
function candidateKeys(instances,catalog,options={}){
  const byId=Object.fromEntries(typesOf(catalog).map(t=>[t.id,t])),precision=options.precisionMm??.1;
  if(!Number.isFinite(precision)||precision<=0)throw new Error('Uniqueness precision must be positive.');
  const keys=[];
  for(const mirror of options.mirrorEquivalent?[false,true]:[false])for(const yaw of [0,90,180,270]){
    const positions=instances.map(p=>transformed(p.position,yaw,mirror));
    const origin={x:Math.min(...positions.map(p=>p.x)),y:Math.min(...positions.map(p=>p.y)),z:Math.min(...positions.map(p=>p.z))};
    const entries=instances.map((p,i)=>[p.type,options.colorsDistinct===false?'':p.color??'',...['x','y','z'].map(k=>rounded(positions[i][k]-origin[k],precision)),orientationKey(p,byId[p.type],yaw,mirror,precision),p.physicalOverrides?JSON.stringify(p.physicalOverrides):''].join('|'));
    keys.push({layout:[...entries].sort().join(' / '),entries});
  }
  return keys;
}
/** Relative translation, global quarter-turn yaw, intrinsic piece symmetry and interchangeable IDs are quotiented.
 * General continuous yaw is deliberately outside this finite equivalence domain. Mirrors are opt-in. */
export function canonicalHash(instances,catalog=[],options={}){
  if(!instances?.length)return 'empty';
  return candidateKeys(instances,catalog,options).map(c=>c.layout).sort()[0];
}
export function constructionKey(instances,catalog=[],options={}){
  const level=options.level||'color';
  if(!['geometry','color','assembly'].includes(level))throw new Error(`Unknown uniqueness level ${level}`);
  if(!instances?.length)return level==='assembly'?'empty::assembly::':'empty';
  const choices=candidateKeys(instances,catalog,{...options,colorsDistinct:level!=='geometry'});
  if(level!=='assembly')return choices.map(c=>c.layout).sort()[0];
  const indices=new Map(instances.map((p,i)=>[p.id,i]));
  const order=(options.steps||[]).map(s=>typeof s==='string'?s:s.instanceId);
  if(order.some(id=>!indices.has(id)))throw new Error('Assembly uniqueness references an unknown instance.');
  return choices.map(c=>c.layout+'::assembly::'+order.map(id=>c.entries[indices.get(id)]).join(' > ')).sort()[0];
}
