import fs from 'node:fs';
const file=new URL('../src/main.js',import.meta.url);let s=fs.readFileSync(file,'utf8');
const start=s.indexOf(" else if(state.bottomTab==='gallery')"),end=s.indexOf("\n else if(state.bottomTab==='assembly')",start);if(start<0||end<0)throw Error('Gallery fragment missing');
s=s.slice(0,start)+` else if(state.bottomTab==='gallery'){
 const drafts=state.galleryView==='drafts',visible=state.gallery.map((r,i)=>({r,i})).filter(({r})=>drafts?!r.validation?.passed:r.validation?.passed);
 el.innerHTML='<div class="statusbar" style="padding-top:0;padding-bottom:10px"><div class="inline-actions"><button class="compact" data-action="gallery-accepted">Accepted ('+state.gallery.filter(r=>r.validation?.passed).length+')</button><button class="compact" data-action="gallery-drafts">Saved drafts / references ('+state.gallery.filter(r=>!r.validation?.passed).length+')</button></div><button class="subtle compact" data-action="load-examples">Load reference examples</button></div>';
 el.innerHTML+=visible.length?'<div class="cards">'+visible.map(({r,i})=>'<button class="result-card" data-result="'+i+'"><div class="mini">'+r.instances.slice(0,11).map((p,j)=>'<i style="--c:'+PALETTE[p.color]+';--h:'+(12+j%4*5)+'px"></i>').join('')+'</div><strong>'+esc(r.name)+'</strong><p>'+r.instances.length+' pieces · '+(r.validation?.passed?'All gates passed':'Draft · revalidation required')+'</p><p>Seed '+esc(r.seed)+' · score '+Number(r.score||0).toFixed(2)+'</p></button>').join('')+'</div>':'<div class="empty">'+(drafts?'No saved drafts or reference designs. Load the bundled examples to inspect them.':'Accepted constructions appear here only after all mandatory gates pass. Rejected and incomplete candidates are in the search report.')+'</div>';
 }
`+s.slice(end);
const fixes=[
 ["$('#gallery-count').textContent=state.gallery.length", "$('#gallery-count').textContent=state.gallery.filter(r=>r.validation?.passed).length"],
 ["function generate(resume=false){if(state.busy)", "function generate(resume=false){state.galleryView='accepted';if(state.busy)"],
 ["state.bottomTab='gallery';renderBottom();persist();toast(added", "state.bottomTab='gallery';state.galleryView='drafts';renderBottom();persist();toast(added"],
 ["if(action==='load-examples')", "if(action==='gallery-accepted'){state.galleryView='accepted';renderBottom()}if(action==='gallery-drafts'){state.galleryView='drafts';renderBottom()}if(action==='load-examples')"],
 ["function typeDetails(draft,index,onSave){const t=draft[index],props=pieceProperties(t,state.settings.density);", "function typeDetails(draft,index,onSave){const t=draft[index];const check=validateDimensions(t);if(!check.valid){toast(check.errors.join('; '));return}const props=pieceProperties(t,state.settings.density);"],
 ["draft.push({id,name:'Custom box'", "const pendingDraft=clone(draft);pendingDraft.push({id,name:'Custom box'"],
 ["typeDetails(draft,draft.length-1,()=>{state.catalog=draft;", "typeDetails(pendingDraft,pendingDraft.length-1,()=>{draft=pendingDraft;state.catalog=draft;"],
 ["state.validation=m.validation;if(m.validation.settled", "state.validation=m.validation;if(m.validation.passed){const acceptedInstances=clone(m.validation.settled||state.instances),hash=canonicalHash(acceptedInstances,state.catalog);if(!state.gallery.some(r=>r.validation?.passed&&canonicalHash(r.instances,state.catalog)===hash))state.gallery.push({id:crypto.randomUUID(),name:state.title,instances:acceptedInstances,validation:clone(m.validation),seed:state.settings.seed,score:0})}if(m.validation.settled"]
];
for(const [before,after]of fixes){if(!s.includes(before))throw Error('Missing fragment '+before);s=s.replace(before,after)}fs.writeFileSync(file,s);
