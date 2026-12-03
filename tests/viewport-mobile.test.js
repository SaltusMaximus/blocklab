import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import * as THREE from 'three';
import {Viewport} from '../src/viewport.js';
import {createGeometry} from '../src/geometry.js';

function actualViewport(){
  const data=JSON.parse(readFileSync(new URL('../public/library/projects/library-large50-courtyard.json',import.meta.url),'utf8'));
  const viewport=Object.create(Viewport.prototype);viewport.holder={clientWidth:328,clientHeight:400};viewport.renderer={setSize(){}};
  viewport.perspective=new THREE.PerspectiveCamera(36,1,1,5000);viewport.ortho=new THREE.OrthographicCamera(-190,190,190,-190,1,5000);viewport.camera=viewport.ortho;viewport.group=new THREE.Group();viewport.instances=data.instances;
  for(const piece of data.instances){const mesh=new THREE.Mesh(createGeometry(data.catalog.find(type=>type.id===piece.type)));mesh.position.copy(piece.position);mesh.quaternion.copy(piece.rotation);viewport.group.add(mesh);}
  viewport.group.updateMatrixWorld(true);const center=new THREE.Box3().setFromObject(viewport.group).getCenter(new THREE.Vector3());
  viewport.controls={target:center,object:viewport.camera,update(){viewport.camera.lookAt(this.target);viewport.camera.updateMatrixWorld(true)}};viewport.gizmo={camera:viewport.camera};return viewport;
}
function assertVisible(viewport){
  viewport.group.updateMatrixWorld(true);viewport.camera.updateMatrixWorld(true);let count=0;
  for(const mesh of viewport.group.children){const vertices=mesh.geometry.getAttribute('position');for(let i=0;i<vertices.count;i++){const point=new THREE.Vector3().fromBufferAttribute(vertices,i).applyMatrix4(mesh.matrixWorld).project(viewport.camera);assert.ok(Math.abs(point.x)<=1+1e-10&&Math.abs(point.y)<=1+1e-10&&Math.abs(point.z)<=1+1e-10,`Vertex is outside the fitted camera: ${point.toArray()}`);count++;}}
  assert.ok(count>1000,'Actual fifty-piece mesh vertices must be checked.');
}

test('actual Viewport view/frame/resize paths retain the entire fifty-piece courtyard on a tall phone canvas',()=>{
  const viewport=actualViewport(),original=JSON.stringify(viewport.instances);
  viewport.setView('isometric');assertVisible(viewport);
  viewport.ortho.zoom=5;viewport.ortho.updateProjectionMatrix();viewport.holder.clientHeight=600;viewport.fit();assert.equal(viewport.ortho.zoom,1);assertVisible(viewport);
  viewport.setView('front');const direction=viewport.camera.position.clone().sub(viewport.controls.target).normalize();viewport.frame();assertVisible(viewport);assert.ok(direction.distanceTo(viewport.camera.position.clone().sub(viewport.controls.target).normalize())<1e-10,'Frame should retain the selected orthographic view direction.');
  viewport.holder.clientWidth=600;viewport.holder.clientHeight=328;viewport.setView('side');assertVisible(viewport);assert.equal(JSON.stringify(viewport.instances),original,'Camera fitting must not alter construction transforms or proof data.');
  for(const mesh of viewport.group.children)mesh.geometry.dispose();
});

test('Quick noneditable mode prevents a selected block from attaching edit gizmos and Advanced can restore editing',()=>{
  const viewport=Object.create(Viewport.prototype),mesh=new THREE.Mesh(new THREE.BoxGeometry(1,1,1),new THREE.MeshStandardMaterial());let attachments=0,detachments=0;
  viewport.meshes=new Map([['piece',mesh]]);viewport.mode='translate';viewport.explode=0;viewport.stepIndex=Infinity;viewport.gizmo={attach(){attachments++},detach(){detachments++},setMode(){}};
  viewport.setEditable(false);viewport.select('piece');assert.equal(attachments,0);assert.ok(detachments>0);viewport.setEditable(true);assert.equal(attachments,1);viewport.setEditable(false);viewport.select('piece');assert.equal(attachments,1);mesh.geometry.dispose();mesh.material.dispose();
});

test('actual Play to Reset handler keeps Quick noneditable while restoring Advanced editing',()=>{
  const main=readFileSync(new URL('../src/main.js',import.meta.url),'utf8'),start=main.indexOf('function stopSimulation(){'),end=main.indexOf('\nfunction frame(',start);
  assert.ok(start>=0&&end>start,'The actual simulation reset handler must be present.');
  const handler=main.slice(start,end);
  for(const tab of ['quick','competitive','setup','pieces']){
    let disposed=0,updated=0;const editStates=[],playButton={innerHTML:''},state={tab,instances:[],simRunning:true,sim:{dispose(){disposed++}}};
    const viewport={updatePoses(instances){assert.equal(instances,state.instances);updated++},setEditable(value){editStates.push(value)}};
    const reset=new Function('state','viewport','$','icon',`let simElapsed=3,simAccum=1;${handler};return {run:stopSimulation,elapsed:()=>simElapsed,accum:()=>simAccum};`)(state,viewport,()=>playButton,()=>'Play');
    reset.run();assert.deepEqual(editStates,[!['quick','competitive'].includes(tab)]);assert.equal(disposed,1);assert.equal(updated,1);assert.equal(state.sim,null);assert.equal(state.simRunning,false);assert.equal(reset.elapsed(),0);assert.equal(reset.accum(),0);assert.equal(playButton.innerHTML,'Play');
  }
});

test('real courtyard stays below the view toolbar and above the caption on phone and desktop canvases',()=>{
  const viewport=actualViewport();
  for(const [width,height,toolbarBottom,captionHeight]of [[328,220,62,50],[328,400,62,50],[328,600,62,50],[900,500,52,34]]){
    viewport.holder.clientWidth=width;viewport.holder.clientHeight=height;
    viewport.holder.getBoundingClientRect=()=>({top:100,bottom:100+height,width,height});
    const captionTop=height-12-captionHeight;
    viewport.holder.parentElement={querySelector(selector){return {getBoundingClientRect:()=>selector==='.view-toolbar'?{top:108,bottom:100+toolbarBottom,height:toolbarBottom-8}:{top:100+captionTop,bottom:100+height-12,height:captionHeight}}}};
    for(const view of ['isometric','front','side']){
      viewport.setView(view);viewport.frame();assertVisible(viewport);
      for(const mesh of viewport.group.children){const positions=mesh.geometry.getAttribute('position');for(let index=0;index<positions.count;index++){
        const point=new THREE.Vector3().fromBufferAttribute(positions,index).applyMatrix4(mesh.matrixWorld).project(viewport.camera),pixelY=(1-point.y)*height/2;
        assert.ok(pixelY>=toolbarBottom+10-1e-8&&pixelY<=captionTop-10+1e-8,`${view} at ${width}×${height}: model overlaps a toolbar or caption at Y ${pixelY}.`);
      }}
    }
  }
  for(const mesh of viewport.group.children)mesh.geometry.dispose();
});
