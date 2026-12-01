import {validateDimensions} from './geometry.js';
import {COLORS} from './catalog.js';

export const VERSION='2.2.0';
const KEY='blocklab-project-v1';
const COLOR_NAMES=['red','yellow','green','blue'];
const escaped=s=>String(s??'').replace(/[<>&"']/g,c=>({'<':'&lt;','>':'&gt;','&':'&amp;','"':'&quot;',"'":'&#39;'}[c]));
const record=v=>v!==null&&typeof v==='object'&&!Array.isArray(v);

export function loadProject(){
  try{
    const value=JSON.parse(localStorage.getItem(KEY)||'null');if(!value)return null;
    const safe=sanitizeProject(value);
    // Cached records are drafts on reload, just as imported records are.
    safe.gallery=(Array.isArray(value.gallery)?value.gallery:[]).slice(0,500).flatMap(r=>{
      try{const draft=sanitizeProject({...value,instances:r.instances});return [{...r,instances:draft.instances,validation:{...(record(r.validation)?r.validation:{}),passed:false,status:'Saved record · revalidation required'}}]}catch{return []}
    });
    safe.checkpoint=record(value.checkpoint)?value.checkpoint:null;
    return safe;
  }catch{return null}
}
export function saveProject(data){localStorage.setItem(KEY,JSON.stringify({...data,version:VERSION,savedAt:new Date().toISOString()}))}
export function download(name,data,mime='application/json'){const b=data instanceof Blob?data:new Blob([typeof data==='string'?data:JSON.stringify(data,null,2)],{type:mime});const a=document.createElement('a');a.href=URL.createObjectURL(b);a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),2000)}

function checkOptionalInputs(value){
  if(value.quickConfig!=null){
    const q=value.quickConfig;if(!record(q))throw Error('Quick generator preferences must be an object.');
    for(const k of ['count','targetResults','seed','population','generations','physicsBudget'])if(q[k]!=null&&(typeof q[k]!=='number'||!Number.isFinite(q[k])))throw Error(`Quick generator ${k} must be a finite number.`);
    if(q.effort!=null&&!['quick','balanced','thorough'].includes(q.effort))throw Error('Unknown quick generator effort.');
    if(q.repeatSeed!=null&&typeof q.repeatSeed!=='boolean')throw Error('Repeat seed must be a checkbox value.');
    if(q.weights!=null&&(!record(q.weights)||Object.values(q.weights).some(n=>typeof n!=='number'||!Number.isFinite(n)||n<0||n>100)))throw Error('Preference weights must be numbers from 0 to 100.');
  }
  if(value.title!=null&&(typeof value.title!=='string'||value.title.length>1000))throw Error('Invalid project title.');
  if(value.settings!=null&&(!record(value.settings)||Object.values(value.settings).some(n=>typeof n!=='number'||!Number.isFinite(n))))throw Error('Physics settings must be finite numbers.');
  if(value.config!=null){
    const c=value.config;if(!record(c))throw Error('Search configuration must be an object.');
    for(const k of ['count','minCount','maxCount','targetResults','budget','seed','maxHeightMm','maxWidthMm','maxDepthMm','gridMm','workspaceCells'])if(c[k]!=null&&(typeof c[k]!=='number'||!Number.isFinite(c[k])))throw Error(`Search ${k} must be a finite number.`);
    if(c.mode!=null&&!['procedural','exhaustive','optimize'].includes(c.mode))throw Error('Unknown search mode.');
    if(c.category!=null&&!['tower','bridge','wall','explore'].includes(c.category))throw Error('Unknown construction category.');
    if(c.objective!=null&&!['height','stability','span','width','inventory','unused','colorUtilization','geometryUtilization','balanced','diversity','colorSymmetry'].includes(c.objective))throw Error('Unknown optimization objective.');
    if(c.symmetry!=null&&typeof c.symmetry!=='boolean')throw Error('Symmetry setting must be boolean.');
    if(c.allowedTypes!=null&&(!Array.isArray(c.allowedTypes)||c.allowedTypes.some(t=>typeof t!=='string')))throw Error('Allowed types must be an array of IDs.');
    if(c.allowedColors!=null&&(!Array.isArray(c.allowedColors)||c.allowedColors.some(c=>!COLOR_NAMES.includes(c))))throw Error('Unknown allowed color.');
    if(c.allowedYaw!=null&&(!Array.isArray(c.allowedYaw)||c.allowedYaw.some(n=>typeof n!=='number'||!Number.isFinite(n))))throw Error('Yaw angles must be finite numbers.');
    if(c.typeRules!=null){if(!record(c.typeRules))throw Error('Type rules must be an object.');for(const rule of Object.values(c.typeRules)){if(!record(rule))throw Error('Invalid piece rule.');for(const k of ['exact','min','max'])if(rule[k]!=null&&(!Number.isInteger(rule[k])||rule[k]<0))throw Error('Piece rule quantities must be nonnegative integers.');for(const k of ['mandatory','excluded'])if(rule[k]!=null&&typeof rule[k]!=='boolean')throw Error('Piece rule flags must be boolean.');}}
  }
  for(const k of ['calibration','records'])if(value[k]!=null&&!Array.isArray(value[k]))throw Error(`${k} must be an array.`);
}
export function sanitizeProject(value){
  if(!record(value)||!Array.isArray(value.catalog)||!Array.isArray(value.instances))throw Error('A project needs catalog and instances arrays.');
  if(value.catalog.length>100||value.instances.length>1000)throw Error('This build supports at most 100 piece types and 1000 placed pieces.');
  checkOptionalInputs(value);
  const ids=new Set();
  for(const p of value.catalog){
    if(!record(p)||typeof p.id!=='string'||!p.id.trim()||p.id.length>100||ids.has(p.id))throw Error('Piece type IDs must be nonempty and unique.');ids.add(p.id);
    if(typeof p.name!=='string'||p.name.length>500)throw Error('Piece names must be text.');
    if(!Number.isInteger(p.quantity)||p.quantity<0||p.quantity>1000)throw Error('Invalid quantity.');
    const dimensions=validateDimensions(p);if(!dimensions.valid)throw Error(`Invalid dimensions for ${p.id}: ${dimensions.errors.join(' ')}`);
    if(p.uncertaintyMm!=null&&(!Number.isFinite(p.uncertaintyMm)||p.uncertaintyMm<0))throw Error('Dimensional uncertainty must be nonnegative.');
    if(p.colors!=null&&(!Array.isArray(p.colors)||p.colors.some(c=>!COLOR_NAMES.includes(c))))throw Error('Unknown piece color.');
    if(p.colorInventory!=null&&(!record(p.colorInventory)||Object.entries(p.colorInventory).some(([c,n])=>!COLOR_NAMES.includes(c)||!Number.isInteger(n)||n<0)))throw Error('Color quantities must be nonnegative integers for supported colors.');
  }
  const instanceIds=new Set();
  const instances=value.instances.map(p=>{
    if(!record(p)||typeof p.id!=='string'||!p.id.trim()||p.id.length>200||instanceIds.has(p.id))throw Error('Instance IDs must be nonempty and unique.');instanceIds.add(p.id);
    if(!ids.has(p.type))throw Error('Unknown type in construction.');
    if(!COLOR_NAMES.includes(p.color))throw Error('Unknown instance color.');
    const pos=p.position,rot=p.rotation;
    if(!record(pos)||!record(rot)||!['x','y','z'].every(k=>Number.isFinite(pos[k])&&Math.abs(pos[k])<=10000)||!['x','y','z','w'].every(k=>Number.isFinite(rot[k])))throw Error('Invalid transform.');
    const norm=Math.hypot(rot.x,rot.y,rot.z,rot.w);if(Math.abs(norm-1)>1e-5)throw Error('Rotation quaternion must be normalized.');
    // Preserve accepted transform components exactly: normalizing again can change
    // their last bits and invalidate an unchanged local physical certificate.
    return {...p,position:{x:pos.x,y:pos.y,z:pos.z},rotation:{x:rot.x,y:rot.y,z:rot.z,w:rot.w}};
  });
  return structuredClone({...value,instances,validation:null,gallery:[],checkpoint:null});
}

export function billOfMaterials(instances,catalog){
  const known=new Set(catalog.map(t=>t.id));if(instances.some(p=>!known.has(p.type)))throw Error('Cannot export a bill of materials containing an unknown piece type.');
  return catalog.flatMap(p=>{const used=instances.filter(i=>i.type===p.id);if(!used.length)return [];const counts=new Map();for(const instance of used)counts.set(instance.color,(counts.get(instance.color)||0)+1);return [{id:p.id,name:p.name,quantity:used.length,available:p.quantity,colors:[...counts].sort(([a],[b])=>a.localeCompare(b)).map(([c,n])=>`${c}: ${n}`).join(' / '),dimensions:`${p.dimensions.x} × ${p.dimensions.y} × ${p.dimensions.z} mm`}]});
}
export function csv(rows){
  if(!rows.length)return '';const keys=Object.keys(rows[0]);
  const escape=v=>{let s=String(v??'');if(typeof v==='string'&&/^[=+@\-\t\r]/.test(s))s="'"+s;return '"'+s.replaceAll('"','""')+'"'};
  return [keys.map(escape).join(','),...rows.map(r=>keys.map(k=>escape(r[k])).join(','))].join('\r\n');
}

function rotatedBounds(p,d){
  const q=p.rotation??{x:0,y:0,z:0,w:1},n=Math.hypot(q.x,q.y,q.z,q.w);if(!Number.isFinite(n)||n<1e-9)throw Error('Invalid diagram rotation.');
  const x=q.x/n,y=q.y/n,z=q.z/n,w=q.w/n,points=[];
  for(const a of [-d.x/2,d.x/2])for(const b of [-d.y/2,d.y/2])for(const c of [-d.z/2,d.z/2]){
    const tx=2*(y*c-z*b),ty=2*(z*a-x*c),tz=2*(x*b-y*a);points.push({x:p.position.x+a+w*tx+y*tz-z*ty,y:p.position.y+b+w*ty+z*tx-x*tz,z:p.position.z+c+w*tz+x*ty-y*tx});
  }
  return Object.fromEntries(['x','y','z'].map(k=>[k,{min:Math.min(...points.map(p=>p[k])),max:Math.max(...points.map(p=>p[k]))}]));
}
export function diagramSVG(instances,catalog,{title='BlockLab construction',view='front'}={}){
  if(!['front','side','top'].includes(view))throw Error('Diagram view must be front, side or top.');
  const axes=view==='front'?['x','y']:view==='side'?['z','y']:['x','z'],types=new Map(catalog.map(t=>[t.id,t]));
  const all=instances.map(p=>{const t=types.get(p.type);if(!t)throw Error('Unknown piece type in diagram.');const b=rotatedBounds(p,t.dimensions);return {p,left:b[axes[0]].min,right:b[axes[0]].max,bottom:b[axes[1]].min,top:b[axes[1]].max}});
  const minU=Math.min(0,...all.map(b=>b.left)),maxU=Math.max(100,...all.map(b=>b.right)),minV=Math.min(0,...all.map(b=>b.bottom)),maxV=Math.max(60,...all.map(b=>b.top));
  const width=maxU-minU+40,height=maxV-minV+70,colors=COLORS;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="900" height="${Math.round(900*height/width)}"><rect width="100%" height="100%" fill="#fafbf7"/><text x="12" y="15" font-family="sans-serif" font-size="6" fill="#304933">${escaped(title)} · ${view.toUpperCase()} BOUNDING ENVELOPES / mm</text><g transform="translate(${20-minU},${maxV+28}) scale(1,-1)">${all.map((b,i)=>`<g><rect x="${b.left}" y="${b.bottom}" width="${b.right-b.left}" height="${b.top-b.bottom}" fill="${colors[b.p.color]||colors.green}" fill-opacity=".7" stroke="#38513c" stroke-width=".3"/><text transform="translate(${(b.left+b.right)/2},${(b.bottom+b.top)/2}) scale(1,-1)" text-anchor="middle" font-size="4" font-family="sans-serif">${i+1}</text></g>`).join('')}${view!=='top'?`<line x1="${minU}" y1="0" x2="${maxU}" y2="0" stroke="#304933" stroke-width=".5"/>`:''}</g><text x="12" y="${height-18}" font-family="sans-serif" font-size="4" fill="#66725b">Rotated external bounding boxes only; rectangles do not show solid profiles or contacts.</text><text x="12" y="${height-9}" font-family="sans-serif" font-size="4" fill="#66725b">Use the 3D workspace for openings, orientation and assembly clearance. Axes: ${axes.map(a=>a.toUpperCase()).join(' / ')}.</text></svg>`;
}
export function printableHTML(instances,catalog,validation,title){
  const bom=billOfMaterials(instances,catalog),certified=validation?.passed===true&&Array.isArray(validation.gates)&&validation.gates.length>=8&&validation.gates.every(g=>g.passed===true)&&validation.assembly?.passed===true;
  return `<!doctype html><html lang="en"><meta charset="utf-8"><title>${escaped(title)} — assembly</title><style>body{font:14px system-ui;max-width:900px;margin:40px auto;color:#24382b}h1{font-size:30px}table{border-collapse:collapse;width:100%}td,th{text-align:left;padding:9px;border-bottom:1px solid #ddd}svg{width:100%;height:270px}li{padding:8px 0;break-inside:avoid}.note{background:#f1eddf;padding:15px}@media print{button{display:none}body{margin:15mm}}</style><button onclick="print()">Print / save as PDF</button><h1>${escaped(title)}</h1><p>BlockLab ${VERSION} · ${new Date().toISOString()} · ${escaped(validation?.status||'UNVALIDATED')}</p><p class="note">${certified?'Passed the configured simulation and conservative vertical assembly checks.':'This construction has NOT passed all documented acceptance gates. These are draft placement notes.'} Photo-derived dimensions remain estimates. No real-world test is claimed. Use the actual 3D model for solid profiles and orientation.</p>${diagramSVG(instances,catalog,{title})}<h2>Bill of materials</h2><table><tr><th>Type</th><th>Quantity</th><th>Colors</th><th>Dimensions</th></tr>${bom.map(r=>`<tr><td>${escaped(r.id+' '+r.name)}</td><td>${r.quantity}</td><td>${escaped(r.colors)}</td><td>${escaped(r.dimensions)}</td></tr>`).join('')}</table><h2>Placement sequence</h2><p>X is left/right, Z is front/back, Y is height. All measurements are mm from the workspace origin. Align marked centers; maintain the displayed orientation. Insertion is vertically downward for certified sequences. Envelopes above are not assembly clearance drawings.</p><ol>${(validation?.assembly?.steps||instances.map(p=>({instanceId:p.id}))).map(s=>{const p=instances.find(i=>i.id===s.instanceId);return `<li>${escaped(s.description||`Place ${p?.type||s.instanceId}`)}${p?`<br><small>Center: X ${p.position.x.toFixed(1)}, Y ${p.position.y.toFixed(1)}, Z ${p.position.z.toFixed(1)} mm. Color: ${escaped(p.color)}. Quaternion: ${['x','y','z','w'].map(k=>p.rotation[k].toFixed(4)).join(', ')}.</small>`:''}</li>`}).join('')}</ol><h2>Validation record</h2><pre style="white-space:pre-wrap">${escaped(JSON.stringify(validation?.gates||'No validation',null,2))}</pre></html>`;
}
