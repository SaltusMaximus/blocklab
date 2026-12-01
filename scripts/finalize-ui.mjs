import fs from 'node:fs';
const path=new URL('../src/main.js',import.meta.url);let source=fs.readFileSync(path,'utf8');
const fixes=[
 ["$('.rail button').forEach","$$('.rail button').forEach"],
 ['m.position.copy(mesh.position);m.quaternion.copy(mesh.quaternion);group.add(m)','const p=state.instances.find(p=>p.id===mesh.userData.id);m.position.set(p.position.x,p.position.y,p.position.z);m.quaternion.set(p.rotation.x,p.rotation.y,p.rotation.z,p.rotation.w);group.add(m)'],
 ["if(e.key==='Delete')", "if(e.key==='Enter'&&e.target.matches('[data-add]')){e.target.click();return}if(e.key==='Delete')"],
 ["document.addEventListener('input',e=>{if(e.target.id==='explode')", "document.addEventListener('input',e=>{const field=e.target;if(field.dataset.config&&field.value!==''){state.config[field.dataset.config]=field.type==='checkbox'?field.checked:field.tagName==='SELECT'?field.value:Number(field.value);if(field.dataset.config==='count'){delete state.config.minCount;delete state.config.maxCount}state.checkpoint=null}if(e.target.id==='explode')"]
];
for(const [before,after]of fixes){if(source.includes(before))source=source.replace(before,after);else if(!source.includes(after))throw Error('Expected UI fragment missing: '+before)}
fs.writeFileSync(path,source);
