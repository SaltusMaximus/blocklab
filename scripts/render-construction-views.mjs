import fs from 'node:fs';
import path from 'node:path';
import {createRequire} from 'node:module';
import {fileURLToPath} from 'node:url';
import * as THREE from 'three';
import {createGeometry} from '../src/geometry.js';
import {DEFAULT_CATALOG,COLORS} from '../src/catalog.js';
import {DEFAULT_PHYSICS} from '../src/physics.js';
import {inventoryCheck,inventoryTotals} from '../src/inventory.js';
import {reusePhysicalValidation} from '../src/validation.js';
import {colorPrintableHTML,colorBillOfMaterials} from '../src/color-exports.js';
import {csv} from '../src/persistence.js';

const esc=s=>String(s??'').replace(/[<>&"']/g,c=>({'<':'&lt;','>':'&gt;','&':'&amp;','"':'&quot;',"'":'&#39;'}[c]));
const views={isometric:{label:'Isometric view',direction:new THREE.Vector3(1,1,1).normalize(),project:p=>[(p.x-p.z)/Math.sqrt(2),(p.x+p.z-2*p.y)/Math.sqrt(6)],axis:'X / Y up / Z · equal-axis orthographic'},front:{label:'Front view',direction:new THREE.Vector3(0,0,1),project:p=>[p.x,-p.y],axis:'Looking along −Z · X right / Y up'},side:{label:'Right-side view',direction:new THREE.Vector3(1,0,0),project:p=>[-p.z,-p.y],axis:'Looking along −X · −Z right / Y up'}};
const light=new THREE.Vector3(-.4,1,.7).normalize();
const key=v=>[v.x,v.y,v.z].map(n=>n.toFixed(5)).join(',');
function modelMesh(instances,catalog){
 const triangles=[],points=[];const types=new Map(catalog.map(t=>[t.id,t]));
 for(const instance of instances){const type=types.get(instance.type);if(!type)throw Error('Unknown geometry '+instance.type);const geometry=createGeometry(type),position=geometry.getAttribute('position'),indices=geometry.index?.array||Array.from({length:position.count},(_,i)=>i),q=new THREE.Quaternion(instance.rotation.x,instance.rotation.y,instance.rotation.z,instance.rotation.w),translation=new THREE.Vector3(instance.position.x,instance.position.y,instance.position.z),faces=[],edges=new Map();
  for(let i=0;i<indices.length;i+=3){const ps=[0,1,2].map(k=>new THREE.Vector3().fromBufferAttribute(position,indices[i+k]).applyQuaternion(q).add(translation)),normal=new THREE.Vector3().crossVectors(ps[1].clone().sub(ps[0]),ps[2].clone().sub(ps[0])).normalize();if(normal.lengthSq()<.1)continue;const face={points:ps,normal,color:instance.color,edges:[]};faces.push(face);points.push(...ps);for(let k=0;k<3;k++){const a=ps[k],b=ps[(k+1)%3],id=[key(a),key(b)].sort().join('|');if(!edges.has(id))edges.set(id,[]);edges.get(id).push(face);face.edges.push(id)}}
  for(const face of faces){face.featureEdges=face.edges.map(id=>{const neighbors=edges.get(id);return neighbors.length<2||neighbors.some(other=>other.normal.dot(face.normal)<.96)});triangles.push(face)}geometry.dispose();
 }
 return {triangles,points};
}
function colorFor(face){const color=new THREE.Color(COLORS[face.color]||'#8b9c82'),brightness=.69+.28*Math.max(0,face.normal.dot(light));color.multiplyScalar(brightness);return '#'+color.getHexString(THREE.SRGBColorSpace)}
async function depthBufferedModel(mesh,view,screen,width,height,sharp){
 const factor=2,w=width*factor,h=height*factor,rgba=Buffer.alloc(w*h*4),depths=new Float32Array(w*h);depths.fill(-Infinity);
 const visible=mesh.triangles.filter(f=>f.normal.dot(view.direction)>1e-7),rasterFaces=visible.map(face=>({face,p:face.points.map(v=>{const p=screen(v);return [p[0]*factor,p[1]*factor,v.dot(view.direction)]})}));
 for(const {face,p}of rasterFaces){const [a,b,c]=p,den=(b[1]-c[1])*(a[0]-c[0])+(c[0]-b[0])*(a[1]-c[1]);if(Math.abs(den)<1e-8)continue;const minX=Math.max(0,Math.floor(Math.min(a[0],b[0],c[0]))),maxX=Math.min(w-1,Math.ceil(Math.max(a[0],b[0],c[0]))),minY=Math.max(0,Math.floor(Math.min(a[1],b[1],c[1]))),maxY=Math.min(h-1,Math.ceil(Math.max(a[1],b[1],c[1]))),hex=colorFor(face),r=parseInt(hex.slice(1,3),16),g=parseInt(hex.slice(3,5),16),blue=parseInt(hex.slice(5,7),16);
  for(let y=minY;y<=maxY;y++)for(let x=minX;x<=maxX;x++){const px=x+.5,py=y+.5,u=((b[1]-c[1])*(px-c[0])+(c[0]-b[0])*(py-c[1]))/den,v=((c[1]-a[1])*(px-c[0])+(a[0]-c[0])*(py-c[1]))/den,t=1-u-v;if(u<-.000001||v<-.000001||t<-.000001)continue;const z=u*a[2]+v*b[2]+t*c[2],index=y*w+x;if(z<depths[index]-.000001)continue;depths[index]=z;const offset=index*4;rgba[offset]=r;rgba[offset+1]=g;rgba[offset+2]=blue;rgba[offset+3]=255;}
 }
 const drawn=new Set();for(const {face,p}of rasterFaces)for(let edge=0;edge<3;edge++){if(!face.featureEdges[edge]||drawn.has(face.edges[edge]))continue;drawn.add(face.edges[edge]);const a=p[edge],b=p[(edge+1)%3],steps=Math.ceil(Math.hypot(b[0]-a[0],b[1]-a[1])*1.5);for(let i=0;i<=steps;i++){const t=i/Math.max(1,steps),x=Math.round(a[0]+(b[0]-a[0])*t),y=Math.round(a[1]+(b[1]-a[1])*t),z=a[2]+(b[2]-a[2])*t;for(let dx=-1;dx<=1;dx++)for(let dy=-1;dy<=1;dy++){const xx=x+dx,yy=y+dy;if(xx<0||xx>=w||yy<0||yy>=h)continue;const index=yy*w+xx;if(depths[index]>z+.35)continue;const offset=index*4;rgba[offset]=42;rgba[offset+1]=61;rgba[offset+2]=46;rgba[offset+3]=160;}}}
 return sharp(rgba,{raw:{width:w,height:h,channels:4}}).resize(width,height).png().toBuffer();
}
export async function renderViewSVG(result,catalog,viewName,sharp){
 const view=views[viewName];if(!view)throw Error('Unknown view');const mesh=modelMesh(result.instances,catalog),projected=mesh.points.map(view.project),minX=Math.min(...projected.map(p=>p[0])),maxX=Math.max(...projected.map(p=>p[0])),minY=Math.min(...projected.map(p=>p[1])),maxY=Math.max(...projected.map(p=>p[1]));
 const width=1800,height=1350,pad=140,top=235,bottom=height-190,scale=Math.min((width-pad*2)/Math.max(1,maxX-minX),(bottom-top)/Math.max(1,maxY-minY)),tx=width/2-(minX+maxX)/2*scale,ty=(top+bottom)/2-(minY+maxY)/2*scale,screen=p=>{const [x,y]=view.project(p);return [x*scale+tx,y*scale+ty]};
 const bounds={};for(const axis of ['x','y','z'])bounds[axis]=Math.max(...mesh.points.map(p=>p[axis]))-Math.min(...mesh.points.map(p=>p[axis]));
 const raster=await depthBufferedModel(mesh,view,screen,width,height,sharp),paths=`<image x="0" y="0" width="${width}" height="${height}" href="data:image/png;base64,${raster.toString('base64')}"/>`;
 const counts=Object.fromEntries(Object.keys(COLORS).map(c=>[c,result.instances.filter(p=>p.color===c).length]));
 return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}"><rect width="100%" height="100%" fill="#f7f9f3"/><text x="80" y="72" font-family="Arial,sans-serif" font-size="20" font-weight="700" letter-spacing="3" fill="#718367">BLOCKLAB · REAL PIECE CONSTRUCTIONS</text><text x="80" y="131" font-family="Arial,sans-serif" font-size="43" font-weight="700" fill="#213e2e">${esc(result.name)}</text><text x="80" y="179" font-family="Arial,sans-serif" font-size="25" fill="#607558">${view.label} · ${result.instances.length} pieces · approximate model dimensions ${Math.round(bounds.x)} × ${Math.round(bounds.y)} × ${Math.round(bounds.z)} mm</text><line x1="80" y1="205" x2="1720" y2="205" stroke="#d8e2cd"/>${paths}<line x1="80" y1="1195" x2="1720" y2="1195" stroke="#d8e2cd"/><text x="80" y="1241" font-family="Arial,sans-serif" font-size="23" fill="#496245">${view.axis}</text><text x="80" y="1285" font-family="Arial,sans-serif" font-size="21" fill="#75856c">All configured simulation / assembly gates passed. Dimensions remain estimates; no real-world test is claimed.</text>${Object.entries(counts).map(([color,count],i)=>`<rect x="${1060+i*165}" y="1222" width="20" height="20" rx="3" fill="${COLORS[color]}"/><text x="${1090+i*165}" y="1240" font-family="Arial,sans-serif" font-size="20" fill="#496245">${color[0].toUpperCase()} ${count}</text>`).join('')}</svg>`;
}

export async function exportExampleViews(input,out,modules){
 const data=JSON.parse(fs.readFileSync(input,'utf8')),catalog=data.catalog||DEFAULT_CATALOG,settings=data.settings||DEFAULT_PHYSICS,results=data.results||[];if(results.length!==3)throw Error('Exactly three completed examples are required for this export.');
 const require=createRequire(import.meta.url);let sharp;try{sharp=modules?require(path.join(modules,'sharp')):require('sharp')}catch{throw Error('PNG rendering needs sharp. Supply --modules PATH or install sharp for export authoring. The web app does not require it.');}
 fs.mkdirSync(out,{recursive:true});const links=[];
 for(const [index,result]of results.entries()){
  const inventory=inventoryCheck(result.instances,catalog),validation=reusePhysicalValidation(result.validation,result.instances,catalog,settings);if(!inventory.passed||!validation.passed||!validation.gates.every(g=>g.passed))throw Error('Cannot export an unvalidated construction: '+result.name);
  const slug=`example-${index+1}-${result.instances.length}-pieces`,files={};
  for(const viewName of Object.keys(views)){const svg=await renderViewSVG(result,catalog,viewName,sharp),file=slug+'-'+viewName;fs.writeFileSync(path.join(out,file+'.svg'),svg);await sharp(Buffer.from(svg)).png().toFile(path.join(out,file+'.png'));files[viewName]=file+'.png';}
  fs.writeFileSync(path.join(out,slug+'.json'),JSON.stringify({version:'2.0.0',inventoryVersion:'2.0',title:result.name,catalog,settings,instances:result.instances,validation:result.validation},null,2));
  fs.writeFileSync(path.join(out,slug+'-bom.csv'),csv(colorBillOfMaterials(result.instances,catalog)));
  fs.writeFileSync(path.join(out,slug+'-assembly.html'),colorPrintableHTML(result.instances,catalog,result.validation,result.name));
  links.push({name:result.name,pieces:result.instances.length,slug,files});console.log(JSON.stringify({example:index+1,name:result.name,pieces:result.instances.length,exportedViews:Object.keys(files)}));
 }
 const page=`<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Three ${results[0].instances.length}-piece examples · BlockLab</title><style>body{font:16px/1.6 system-ui;background:#f4f7ee;color:#233e2d;max-width:1250px;margin:40px auto;padding:0 25px}h1{font-size:35px}h2{margin-top:40px}section{background:white;border:1px solid #dbe4d0;border-radius:8px;padding:20px;margin-bottom:20px}.views{display:grid;grid-template-columns:repeat(3,1fr);gap:15px}img{width:100%;border-radius:5px}a{color:#376b49}.links{display:flex;gap:20px;flex-wrap:wrap;font-size:13px}.note{background:#ede7d7;padding:15px}@media(max-width:700px){.views{grid-template-columns:1fr}}</style><h1>Three ${results[0].instances.length}-piece constructions</h1><p>Each is an independent alternative using the exact photographed-set inventory. Download PNG for easy viewing, SVG copies with scalable labels, JSON to load into BlockLab, or printable assembly notes.</p><p class="note">All configured physical and assembly gates passed at the recorded settings. Dimensions/materials remain estimates. These are simulation results, not real-world experimental verification.</p>${links.map((r,index)=>`<section><h2>${index+1}. ${esc(r.name)} · ${r.pieces} pieces</h2><div class="views">${Object.entries(r.files).map(([view,file])=>`<div><a href="${file}" download><img src="${file}" alt="${esc(r.name+' '+view)}"></a><div class="links"><a href="${file}" download>${view} PNG</a><a href="${file.replace('.png','.svg')}" download>SVG</a></div></div>`).join('')}</div><p class="links"><a href="${r.slug}.json" download>Project JSON</a><a href="${r.slug}-bom.csv" download>Color bill of materials</a><a href="${r.slug}-assembly.html">Assembly notes / print to PDF</a></p></section>`).join('')}</html>`;
 fs.writeFileSync(path.join(out,'index.html'),page);fs.writeFileSync(path.join(out,'views-manifest.json'),JSON.stringify({createdAt:new Date().toISOString(),independentAlternatives:true,inventory:inventoryTotals(catalog),examples:links},null,2));
 const thumbnails=await Promise.all(links.map(async r=>({input:await sharp(path.join(out,r.files.isometric)).resize(900,675).png().toBuffer(),left:links.indexOf(r)*900,top:0})));await sharp({create:{width:2700,height:675,channels:3,background:'#f7f9f3'}}).composite(thumbnails).png().toFile(path.join(out,'three-examples-isometric.png'));
 return links;
}
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url)){const args=process.argv.slice(2),value=flag=>args[args.indexOf(flag)+1];await exportExampleViews(path.resolve(value('--input')),path.resolve(value('--out')),args.includes('--modules')?value('--modules'):undefined)}
