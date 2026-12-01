import * as THREE from 'three';

export const ARC_SEGMENTS=64;
const v=(x=0,y=0,z=0)=>({x,y,z});

export function validateDimensions(type){
  const d=type?.dimensions||{};const errors=[];
  if(!['box','cylinder','triangle','semicircle','arch'].includes(type?.kind))errors.push('Unknown geometry kind.');
  for(const key of ['x','y','z'])if(!Number.isFinite(d[key])||d[key]<=0||d[key]>2000)errors.push(`${key} must be >0 and ≤2000 mm.`);
  if(type?.kind==='cylinder'||type?.kind==='semicircle'){
    if(!Number.isFinite(d.radius)||d.radius<=0)errors.push('Radius must be positive.');
    if(Math.abs(d.x-2*d.radius)>1e-6)errors.push('Circular diameter X must equal 2×radius.');
    if(type.kind==='cylinder'&&Math.abs(d.z-2*d.radius)>1e-6)errors.push('Circular diameter Z must equal 2×radius.');
    if(type.kind==='semicircle'&&Math.abs(d.y-d.radius)>1e-6)errors.push('Semicircle height Y must equal radius.');
  }
  if(type?.kind==='arch'&&(!Number.isFinite(d.openingRadius)||d.openingRadius<=0||d.openingRadius>=d.x/2||d.openingRadius>=d.y))errors.push('Arch radius must be positive and smaller than both half width and height.');
  if(type?.massGrams!==null&&type?.massGrams!==undefined&&(!Number.isFinite(type.massGrams)||type.massGrams<=0))errors.push('Measured mass must be positive or empty.');
  return {valid:errors.length===0,errors};
}

function assertDimensions(type){const check=validateDimensions(type);if(!check.valid)throw new Error(`${type?.id||'Piece'}: ${check.errors.join(' ')}`);}

export function profilePolygon(type,segments=ARC_SEGMENTS){
  assertDimensions(type);const {x:w,y:h,radius:r,openingRadius:ir}=type.dimensions;
  if(type.kind==='box')return [[-w/2,-h/2],[w/2,-h/2],[w/2,h/2],[-w/2,h/2]];
  if(type.kind==='triangle')return [[-w/2,-h/2],[w/2,-h/2],[-w/2,h/2]];
  if(type.kind==='semicircle')return Array.from({length:segments+1},(_,i)=>{const a=i*Math.PI/segments;return [r*Math.cos(a),r*Math.sin(a)-h/2];});
  if(type.kind==='arch')return [[-w/2,-h/2],...Array.from({length:segments+1},(_,i)=>{const a=Math.PI-i*Math.PI/segments;return [ir*Math.cos(a),ir*Math.sin(a)-h/2];}),[w/2,-h/2],[w/2,h/2],[-w/2,h/2]];
  throw new Error('Cylinder has a circular section in the XZ plane.');
}

// Exact planar polygon integrals for the same segmented profile used by mesh and colliders.
export function polygonIntegrals(points){
  let a2=0,mx=0,my=0,ix=0,iy=0,ixy=0;
  for(let i=0;i<points.length;i++){
    const [x,y]=points[i],[u,v]=points[(i+1)%points.length],c=x*v-u*y;
    a2+=c;mx+=(x+u)*c;my+=(y+v)*c;
    ix+=(y*y+y*v+v*v)*c;iy+=(x*x+x*u+u*u)*c;
    ixy+=(2*x*y+x*v+u*y+2*u*v)*c;
  }
  const sign=Math.sign(a2)||1,area=a2/2,cx=mx/(3*a2),cy=my/(3*a2);
  return {area:area*sign,cx,cy,ix:sign*(ix/12-area*cy*cy),iy:sign*(iy/12-area*cx*cx),ixy:sign*(ixy/24-area*cx*cy)};
}

export function pieceProperties(type,density=650){
  assertDimensions(type);if(!Number.isFinite(density)||density<=0)throw new Error('Density must be positive.');
  const d=type.dimensions;let volumeMm3,com=v(),ix,iy,iz,ixy=0;
  if(type.kind==='cylinder'){
    volumeMm3=Math.PI*d.radius*d.radius*d.y;
    ix=iz=(3*d.radius*d.radius+d.y*d.y)/12;iy=d.radius*d.radius/2;
  }else{
    const p=polygonIntegrals(profilePolygon(type));volumeMm3=p.area*d.z;com=v(p.cx,p.cy,0);
    ix=p.ix/p.area+d.z*d.z/12;iy=p.iy/p.area+d.z*d.z/12;iz=(p.ix+p.iy)/p.area;ixy=-p.ixy/p.area;
  }
  const massKg=type.massGrams!=null?type.massGrams/1000:volumeMm3*1e-9*density;
  return {volumeMm3,massKg,centerOfMassMm:com,inertiaKgM2:{x:ix*massKg*1e-6,y:iy*massKg*1e-6,z:iz*massKg*1e-6,xy:ixy*massKg*1e-6,xz:0,yz:0},bounds:v(d.x,d.y,d.z),densityKgM3:massKg/(volumeMm3*1e-9),massSource:type.massGrams!=null?'measured override':'estimated density × idealized volume',geometryModel:'sharp idealized edges; segmented curves64'};
}

function extrudeVertices(points,depth){const out=[];for(const z of [-depth/2,depth/2])for(const [x,y]of points)out.push(x/1000,y/1000,z/1000);return out;}

export function colliderParts(type){
  assertDimensions(type);const d=type.dimensions;
  if(type.kind==='box')return [{kind:'cuboid',halfExtents:v(d.x/2000,d.y/2000,d.z/2000),position:v()}];
  if(type.kind==='cylinder')return [{kind:'cylinder',halfHeight:d.y/2000,radius:d.radius/1000,position:v()}];
  if(type.kind==='triangle'||type.kind==='semicircle')return [{kind:'convex',vertices:extrudeVertices(profilePolygon(type),d.z),position:v()}];
  // Two full-height legs plus disjoint convex trapezoids above the opening.
  // The polygonal opening and visual mesh share exactly the same arc vertices.
  const r=d.openingRadius,leg=(d.x/2-r),parts=[-1,1].map(s=>({kind:'cuboid',halfExtents:v(leg/2000,d.y/2000,d.z/2000),position:v(s*(r+leg/2)/1000,0,0)}));
  const points=Array.from({length:ARC_SEGMENTS+1},(_,i)=>{const a=Math.PI-i*Math.PI/ARC_SEGMENTS;return [r*Math.cos(a),r*Math.sin(a)-d.y/2];});
  for(let i=0;i<ARC_SEGMENTS;i++){
    const [x0,y0]=points[i],[x1,y1]=points[i+1];
    parts.push({kind:'convex',vertices:extrudeVertices([[x0,y0],[x1,y1],[x1,d.y/2],[x0,d.y/2]],d.z),position:v()});
  }
  return parts;
}

export function createGeometry(type){
  assertDimensions(type);const d=type.dimensions;
  if(type.kind==='box')return new THREE.BoxGeometry(d.x,d.y,d.z);
  if(type.kind==='cylinder')return new THREE.CylinderGeometry(d.radius,d.radius,d.y,64);
  const p=profilePolygon(type),shape=new THREE.Shape();shape.moveTo(...p[0]);for(const point of p.slice(1))shape.lineTo(...point);shape.closePath();
  const geometry=new THREE.ExtrudeGeometry(shape,{depth:d.z,bevelEnabled:false,steps:1,curveSegments:ARC_SEGMENTS});geometry.translate(0,0,-d.z/2);geometry.computeVertexNormals();return geometry;
}

const rect=(a,b,c,d)=>[[a,c],[b,c],[b,d],[a,d]];
export function supportFootprints(type){
  assertDimensions(type);const d=type.dimensions,full=rect(-d.x/2,d.x/2,-d.z/2,d.z/2);
  if(type.kind==='cylinder'){
    const circle=Array.from({length:64},(_,i)=>[d.radius*Math.cos(i*Math.PI/32),d.radius*Math.sin(i*Math.PI/32)]);return {bottom:[circle],top:[circle]};
  }
  if(type.kind==='arch')return {bottom:[rect(-d.x/2,-d.openingRadius,-d.z/2,d.z/2),rect(d.openingRadius,d.x/2,-d.z/2,d.z/2)],top:[full]};
  return {bottom:[full],top:type.kind==='box'?[full]:[]};
}

export function candidateRestingOrientations(type){
  const identity={x:0,y:0,z:0,w:1};
  if(type.kind==='box')return [identity,{x:Math.SQRT1_2,y:0,z:0,w:Math.SQRT1_2},{x:0,y:0,z:Math.SQRT1_2,w:Math.SQRT1_2}];
  if(type.kind==='cylinder')return [identity,{x:Math.SQRT1_2,y:0,z:0,w:Math.SQRT1_2}];
  return [identity,{x:Math.SQRT1_2,y:0,z:0,w:Math.SQRT1_2},{x:-Math.SQRT1_2,y:0,z:0,w:Math.SQRT1_2}];
}
