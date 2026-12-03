import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as THREE from 'three';
import {computeOrthographicFit} from '../src/viewport-fit.js';
import {createGeometry} from '../src/geometry.js';
import {DEFAULT_CATALOG} from '../src/catalog.js';

const epsilon=1e-9;
function worldVertices(instances,catalog){
  const points=[];
  for(const p of instances){
    const geometry=createGeometry(catalog.find(t=>t.id===p.type)),positions=geometry.getAttribute('position'),matrix=new THREE.Matrix4().compose(new THREE.Vector3(p.position.x,p.position.y,p.position.z),new THREE.Quaternion(p.rotation.x,p.rotation.y,p.rotation.z,p.rotation.w),new THREE.Vector3(1,1,1));
    for(let i=0;i<positions.count;i++)points.push(new THREE.Vector3().fromBufferAttribute(positions,i).applyMatrix4(matrix));
    geometry.dispose();
  }
  return points;
}
function cameraFor(points,direction=new THREE.Vector3(1,.8,1)){
  const box=new THREE.Box3().setFromPoints(points),center=box.getCenter(new THREE.Vector3()),distance=Math.max(box.getSize(new THREE.Vector3()).length(),1)*3,camera=new THREE.OrthographicCamera(-1,1,1,-1,.01,100000);
  camera.position.copy(center).addScaledVector(direction.clone().normalize(),distance);camera.lookAt(center);camera.updateMatrixWorld(true);return camera;
}
function assertFits(points,camera,aspect,{padding=1.15,useBox=false}={}){
  const beforePoints=points.map(p=>p.toArray()),beforeView=camera.matrixWorldInverse.toArray(),beforePose=camera.position.toArray(),fit=computeOrthographicFit(useBox?new THREE.Box3().setFromPoints(points):points,camera.matrixWorldInverse,{aspect,padding});
  Object.assign(camera,{left:fit.left,right:fit.right,top:fit.top,bottom:fit.bottom,zoom:fit.zoom});camera.updateProjectionMatrix();
  assert.ok(Math.abs(fit.width/fit.height-aspect)<epsilon);assert.equal(fit.zoom,1);
  for(const p of points){const ndc=p.clone().project(camera);assert.ok(Math.abs(ndc.x)<=1/padding+epsilon,`Horizontal clipping: ${ndc.x} at aspect ${aspect}`);assert.ok(Math.abs(ndc.y)<=1/padding+epsilon,`Vertical clipping: ${ndc.y} at aspect ${aspect}`);assert.ok(Math.abs(ndc.z)<=1+epsilon,`Depth clipping: ${ndc.z}`);}
  assert.deepEqual(points.map(p=>p.toArray()),beforePoints);assert.deepEqual(camera.matrixWorldInverse.toArray(),beforeView);assert.deepEqual(camera.position.toArray(),beforePose);
  return fit;
}
const courtyard=JSON.parse(fs.readFileSync(new URL('../public/library/projects/library-large50-courtyard.json',import.meta.url),'utf8'));
const courtyardProject=courtyard.project??courtyard;
const ev50=JSON.parse(fs.readFileSync(new URL('../examples/evolution-50-proof.json',import.meta.url),'utf8'));

test('real 50-piece courtyard fits narrow and tall phone canvases in all orthographic directions',()=>{
  const points=worldVertices(courtyardProject.instances,courtyardProject.catalog??DEFAULT_CATALOG);
  assert.equal(courtyardProject.instances.length,50);
  for(const [w,h] of [[328,300],[328,400],[328,600],[600,328],[1024,600]])for(const direction of [new THREE.Vector3(1,.8,1),new THREE.Vector3(0,0,1),new THREE.Vector3(1,0,0),new THREE.Vector3(0,1,.0001)])assertFits(points,cameraFor(points,direction),w/h,{useBox:true});
});

test('real evolved 50-piece geometry fits phone aspects using exact world vertices',()=>{
  const result=ev50.results?.[0]??ev50.runs[0].bestCandidates[0],points=worldVertices(result.instances,ev50.catalog??DEFAULT_CATALOG);assert.equal(result.instances.length,50);
  for(const [w,h] of [[328,300],[328,400],[328,600],[1200,250]])assertFits(points,cameraFor(points,new THREE.Vector3(-1,.65,1.3)),w/h);
});

test('off-center, rotated asymmetric geometry centers in camera space without moving the camera',()=>{
  const rotation=new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(.23,.67,-.19)),translation=new THREE.Vector3(1200,-85,-740),points=[[-250,-10,-20],[430,25,-15],[70,170,40],[-40,12,180]].map(a=>new THREE.Vector3(...a).applyMatrix4(rotation).add(translation)),camera=cameraFor(points);
  camera.position.add(new THREE.Vector3(150,-55,0));camera.lookAt(translation.clone().add(new THREE.Vector3(130,60,30)));camera.updateMatrixWorld(true);camera.zoom=5;camera.updateProjectionMatrix();
  const fit=assertFits(points,camera,328/600);assert.ok(Math.abs(fit.center.x)+Math.abs(fit.center.y)>1,'The frustum must retain the off-axis projected center.');
  const center=new THREE.Vector3(fit.center.x,fit.center.y,(fit.projectedBounds.min.z+fit.projectedBounds.max.z)/2).applyMatrix4(camera.matrixWorld);const ndc=center.project(camera);assert.ok(Math.abs(ndc.x)<epsilon&&Math.abs(ndc.y)<epsilon);
});

test('single points and edge-on flat bounds produce finite aspect-correct frustums',()=>{
  for(const points of [[new THREE.Vector3(3,4,5)],[new THREE.Vector3(-400,0,0),new THREE.Vector3(400,0,0)]])for(const aspect of [.01,328/600,10]){const fit=assertFits(points,cameraFor(points,new THREE.Vector3(0,0,1)),aspect);assert.ok(fit.width>0&&fit.height>0&&Number.isFinite(fit.width)&&Number.isFinite(fit.height));}
});

test('Box3 projection conservatively contains every corner under arbitrary camera roll',()=>{
  const box=new THREE.Box3(new THREE.Vector3(-180,-40,-90),new THREE.Vector3(270,360,130)),points=[];for(const x of [box.min.x,box.max.x])for(const y of [box.min.y,box.max.y])for(const z of [box.min.z,box.max.z])points.push(new THREE.Vector3(x,y,z));
  const camera=cameraFor(points,new THREE.Vector3(1,1,-1));camera.rotateZ(.71);camera.updateMatrixWorld(true);for(const aspect of [328/400,328/600,2.5])assertFits(points,camera,aspect,{useBox:true});
});

test('invalid or empty inputs are rejected clearly instead of returning a broken projection',()=>{
  const points=[new THREE.Vector3(0,0,0)],view=new THREE.Matrix4();
  for(const aspect of [0,-1,NaN,Infinity])assert.throws(()=>computeOrthographicFit(points,view,{aspect}),/aspect/);
  assert.throws(()=>computeOrthographicFit(points,view,{padding:.99}),/padding/);assert.throws(()=>computeOrthographicFit(points,view,{minSpan:0}),/minimum/);assert.throws(()=>computeOrthographicFit([],view),/At least/);assert.throws(()=>computeOrthographicFit(new THREE.Box3(),view),/nonempty/);assert.throws(()=>computeOrthographicFit([[NaN,0,0]],view),/finite/);assert.throws(()=>computeOrthographicFit(points,[1,2,3]),/matrix/);
});
