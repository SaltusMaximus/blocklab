import {libraryAvailability,validateLibraryManifest,filterLibraryItems} from './construction-library.js';

const clone=value=>structuredClone(value);
const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const viewLabels={isometric:'Isometric',front:'Front',side:'Side'};
const millimeters=value=>Number.isFinite(value)?`${Number(value.toFixed(1))} mm`:'Not recorded';
const countEntries=value=>Object.entries(value||{}).filter(([,count])=>Number.isInteger(count)&&count>0);

/** Browse bundled references without replacing the workspace or claiming local acceptance. */
export function createConstructionLibraryUI({modal,toast=()=>{},onOpen=()=>false,getPool=()=>[],getBusy=()=>false,fetcher=globalThis.fetch,baseUrl}){
  const base=new URL(baseUrl??'./',globalThis.location?.href??import.meta.url);
  if(!base.pathname.endsWith('/'))base.pathname+='/';
  const state={search:'',pieces:'all',category:'all',selected:null,view:'isometric',scroll:0,opening:false,message:''};
  let manifestPromise,items=[],dialog,root,session=0,selection=0,timer;
  const projects=new Map();
  const connected=()=>!!dialog&&dialog.isConnected!==false;
  const scrollHost=()=>dialog?.querySelector('.modal')||root;
  const busy=()=>{try{return !!getBusy()}catch{return true}};
  function assetUrl(value){
    if(typeof value!=='string'||!value.trim())throw Error('A library asset URL is missing.');
    const url=new URL(value,base);
    if(!['http:','https:'].includes(url.protocol)||url.origin!==base.origin||!url.pathname.startsWith(base.pathname)||url.username||url.password)throw Error('A library asset is outside the application folder.');
    return url.href;
  }
  async function fetchJson(url){
    if(typeof fetcher!=='function')throw Error('The library could not be loaded in this browser.');
    const response=await fetcher(url);
    if(!response?.ok)throw Error(`A library file could not be loaded${response?.status?` (${response.status})`:''}.`);
    return response.json();
  }
  function loadManifest(){
    manifestPromise??=fetchJson(new URL('library/index.json',base).href).then(manifest=>{
      const checked=validateLibraryManifest(manifest);
      if(!checked.passed)throw Error(checked.errors?.join(' ')||'The library index is invalid.');
      const entries=checked.items||manifest.items;
      for(const item of entries){for(const view of Object.keys(viewLabels))assetUrl(item.views?.[view]);for(const key of ['projectUrl','bomUrl','assemblyUrl'])assetUrl(item[key]);}
      return entries;
    }).catch(error=>{manifestPromise=undefined;throw error});
    return manifestPromise;
  }
  function availability(item){
    try{return libraryAvailability(item,getPool())}catch(error){return {passed:false,available:false,summary:'Current inventory could not be checked.',errors:[error.message]}};
  }
  function stockText(item){const result=availability(item);return {result,text:result.summary||(result.passed?'Available in current inventory.':'Current inventory does not cover this build.')};}
  function card(item){
    const stock=stockText(item);
    return `<article class="library-card"><button type="button" class="library-card-button" data-library-action="detail" data-library-id="${esc(item.id)}" aria-label="View ${esc(item.name)}"><img src="${esc(assetUrl(item.views.isometric))}" alt="${esc(item.name)} isometric view" loading="lazy" width="800" height="600"><span class="library-card-copy"><strong>${esc(item.name)}</strong><span>${item.pieceCount} pieces · Height ${esc(millimeters(item.heightMm))}</span><span class="library-card-tags">${(item.tags||[]).map(esc).join(' · ')}</span><span class="library-stock ${stock.result.passed?'available':'unavailable'}">${esc(stock.text)}</span></span></button></article>`;
  }
  function filtered(){return filterLibraryItems(items,{search:state.search,pieces:state.pieces,category:state.category});}
  function listResults(){const shown=filtered();return {shown,html:shown.length?shown.map(card).join(''):'<p class="library-empty">No builds match these filters. Try a different name, tag or piece count.</p>'};}
  function updateList(){
    if(state.selected||!connected())return;
    const {shown,html}=listResults(),grid=root.querySelector('[data-library-grid]'),count=root.querySelector('[data-library-results]');
    if(grid)grid.innerHTML=html;
    if(count)count.textContent=`${shown.length} of ${items.length} builds`;
  }
  function renderList(){
    const previous=state.selected;state.selected=null;state.message='';state.opening=false;selection++;
    const categories=[...new Set(items.map(item=>item.category).filter(Boolean))].sort(),{shown,html}=listResults();
    root.innerHTML=`<div class="library-intro"><p class="library-note">Each build opens as an independent draft that requires local validation.</p></div><div class="library-filters"><label>Search builds<input type="search" data-library-filter="search" value="${esc(state.search)}" placeholder="Name or tag"></label><label>Pieces per build<select data-library-filter="pieces">${[['all','All piece counts'],['1-12','1–12 pieces'],['13-24','13–24 pieces'],['25','25 pieces'],['50','50 pieces']].map(([value,label])=>`<option value="${value}" ${state.pieces===value?'selected':''}>${label}</option>`).join('')}</select></label>${categories.length>1?`<label>Category<select data-library-filter="category"><option value="all">All categories</option>${categories.map(category=>`<option value="${esc(category)}" ${state.category===category?'selected':''}>${esc(category)}</option>`).join('')}</select></label>`:''}</div><p class="library-result-count" data-library-results role="status">${shown.length} of ${items.length} builds</p><div class="library-grid" data-library-grid>${html}</div>`;
    if(previous)Array.from(root.querySelectorAll('[data-library-id]')).find(button=>button.dataset.libraryId===previous)?.focus({preventScroll:true});
    scrollHost().scrollTop=state.scroll;
  }
  function evidenceText(item){
    const proof=item.evidence||{};
    if(proof.passed!==true)return 'The bundled reference does not include a completed proof.';
    return `Recorded reference evidence: ${proof.gates} gates passed, ${proof.durationSeconds}-second releases, ${proof.robustTrials} robustness trials and ${proof.prefixCount} assembly prefixes.`;
  }
  function typeTable(item){
    let pool=[];try{pool=getPool()}catch{}
    const names=new Map((pool||[]).map(type=>[type.id,type.name]));
    return `<table class="library-parts"><thead><tr><th>Geometry</th><th>Pieces</th></tr></thead><tbody>${countEntries(item.typeCounts).map(([id,count])=>`<tr><td>${esc(id)}${names.get(id)?` · ${esc(names.get(id))}`:''}</td><td>${count}</td></tr>`).join('')}</tbody></table>`;
  }
  function renderDetail(item){
    const stock=stockText(item),isBusy=busy(),view=state.view;
    root.innerHTML=`<button class="library-back" type="button" data-library-action="back">Back to builds</button><div class="library-detail"><div class="library-views"><div class="library-view-buttons" role="group" aria-label="Construction view">${Object.entries(viewLabels).map(([key,label])=>`<button type="button" data-library-action="view" data-library-view="${key}" aria-pressed="${view===key}">${label}</button>`).join('')}</div><img class="library-detail-image" data-library-image src="${esc(assetUrl(item.views[view]))}" alt="${esc(item.name)} ${viewLabels[view].toLowerCase()} view" width="1200" height="900"><div class="library-image-downloads"><span>Download images</span>${Object.entries(viewLabels).map(([key,label])=>`<a href="${esc(assetUrl(item.views[key]))}" download="${esc(item.id+'-'+key+'.png')}">${label}</a>`).join('')}</div></div><div class="library-description"><h3>${esc(item.name)}</h3><p class="library-category">${esc(item.category||'Reference build')}${item.tags?.length?' · '+item.tags.map(esc).join(' · '):''}</p><dl class="library-dimensions"><div><dt>Pieces</dt><dd>${item.pieceCount}</dd></div><div><dt>Height</dt><dd>${esc(millimeters(item.heightMm))}</dd></div><div><dt>Width</dt><dd>${esc(millimeters(item.widthMm))}</dd></div><div><dt>Depth</dt><dd>${esc(millimeters(item.depthMm))}</dd></div></dl><h4>Parts</h4>${typeTable(item)}<p class="library-colors">${countEntries(item.colorCounts).map(([color,count])=>`${esc(color)}: ${count}`).join(' · ')}</p><div class="library-reference"><p>${esc(evidenceText(item))}</p><strong>Local validation required</strong><p>Opening this reference creates a draft. Its recorded checks do not make it locally accepted in your workspace.</p></div><p class="library-stock ${stock.result.passed?'available':'unavailable'}" data-library-availability role="status">${esc(stock.text)}</p><p class="library-note" data-library-busy>${isBusy?'A search is running. You can inspect or download this build; wait for the search to finish before opening it.':''}</p><p class="library-feedback" data-library-feedback role="status">${esc(state.message)}</p><button type="button" class="primary library-open" data-library-action="open" ${isBusy||!stock.result.passed||state.opening?'disabled':''} aria-busy="${state.opening}">${state.opening?'Opening build…':'Open in workspace'}</button><div class="library-downloads" aria-label="Construction files"><a href="${esc(assetUrl(item.projectUrl))}" download>Project JSON</a><a href="${esc(assetUrl(item.bomUrl))}" download>Parts CSV</a><a href="${esc(assetUrl(item.assemblyUrl))}" download>Assembly HTML</a></div></div></div>`;
  }
  function currentItem(){return items.find(item=>item.id===state.selected);}
  function refreshDetailStatus(){
    if(!connected()){clearInterval(timer);return}
    const item=currentItem();if(!item)return;
    const stock=stockText(item),isBusy=busy(),status=root.querySelector('[data-library-availability]'),busyText=root.querySelector('[data-library-busy]'),button=root.querySelector('[data-library-action="open"]');
    if(status){status.textContent=stock.text;status.className='library-stock '+(stock.result.passed?'available':'unavailable');}
    if(busyText)busyText.textContent=isBusy?'A search is running. You can inspect or download this build; wait for the search to finish before opening it.':'';
    if(button){button.disabled=isBusy||state.opening||!stock.result.passed;button.textContent=state.opening?'Opening build…':'Open in workspace';button.setAttribute('aria-busy',String(state.opening));}
  }
  function feedback(message){state.message=message;const node=root?.querySelector('[data-library-feedback]');if(node)node.textContent=message;}
  function projectFor(item){
    if(!projects.has(item.id))projects.set(item.id,fetchJson(assetUrl(item.projectUrl)).then(project=>{
      if(!project||!Array.isArray(project.instances))throw Error('The project file does not contain a construction.');
      if(project.instances.length!==item.pieceCount)throw Error('The project piece count does not match this reference.');
      return project;
    }).catch(error=>{projects.delete(item.id);throw error}));
    return projects.get(item.id);
  }
  async function openWorkspace(item){
    if(state.opening)return;
    if(busy()){feedback('Wait for the current search to finish before opening a build.');refreshDetailStatus();return}
    if(!availability(item).passed){feedback('The current inventory does not cover this reference. Its download files remain available.');refreshDetailStatus();return}
    const startedSession=session,startedSelection=selection;state.opening=true;feedback('Loading project…');refreshDetailStatus();
    try{
      const project=await projectFor(item);
      if(!connected()||session!==startedSession||selection!==startedSelection)return;
      if(busy()){feedback('A search started while the project was loading. Open it again after the search finishes.');return}
      if(!availability(item).passed){feedback('The available inventory changed while the project was loading. Review inventory before opening it.');return}
      const opened=await onOpen(item,clone(project));
      if(!connected()||session!==startedSession||selection!==startedSelection)return;
      if(opened===false){feedback('The build could not be opened. Your current workspace has been kept.');return}
      dialog.remove();clearInterval(timer);
    }catch(error){if(connected()&&session===startedSession&&selection===startedSelection){feedback(error.message||'This build could not be opened.');toast(error.message||'This build could not be opened.');}}
    finally{if(session===startedSession&&selection===startedSelection){state.opening=false;refreshDetailStatus();}}
  }
  function bind(){
    root.addEventListener('input',event=>{const key=event.target?.dataset?.libraryFilter;if(key==='search'){event.stopPropagation();state.search=event.target.value;state.scroll=0;updateList();}});
    root.addEventListener('change',event=>{const key=event.target?.dataset?.libraryFilter;if(['pieces','category'].includes(key)){event.stopPropagation();state[key]=event.target.value;state.scroll=0;updateList();}});
    root.addEventListener('keydown',event=>{if(event.key!=='Escape')event.stopPropagation();});
    root.addEventListener('click',event=>{
      const button=event.target?.closest?.('[data-library-action]');if(!button)return;event.stopPropagation();
      const action=button.dataset.libraryAction;
      if(action==='back'){renderList();return}
      if(action==='detail'){
        const item=items.find(entry=>entry.id===button.dataset.libraryId);if(!item)return;
        state.scroll=scrollHost().scrollTop||0;state.selected=item.id;state.view='isometric';state.message='';state.opening=false;selection++;renderDetail(item);scrollHost().scrollTop=0;root.querySelector('[data-library-action="back"]')?.focus();return;
      }
      if(action==='view'&&Object.hasOwn(viewLabels,button.dataset.libraryView)){
        const item=currentItem();if(!item)return;state.view=button.dataset.libraryView;renderDetail(item);root.querySelector(`[data-library-view="${state.view}"]`)?.focus();return;
      }
      if(action==='open'){const item=currentItem();if(item)void openWorkspace(item);}
      if(action==='retry')void loadIntoDialog(session);
    });
  }
  async function loadIntoDialog(startedSession){
    root.innerHTML='<p class="library-loading" role="status">Loading construction library…</p>';
    try{items=await loadManifest();if(!connected()||session!==startedSession)return;renderList();}
    catch(error){if(connected()&&session===startedSession)root.innerHTML=`<div class="library-load-error" role="status"><p>${esc(error.message||'The construction library could not be loaded.')}</p><button type="button" data-library-action="retry">Try loading again</button></div>`;}
  }
  async function open(){
    if(connected()){refreshDetailStatus();dialog.querySelector('[data-library-action="back"], [data-library-filter="search"], [data-close]')?.focus();return}
    clearInterval(timer);session++;selection++;state.selected=null;state.opening=false;
    dialog=modal('Construction library','Browse reference builds, inspect their parts and open a draft in your workspace.','<div class="construction-library" data-construction-library></div>');
    dialog.classList.add('construction-library-dialog');root=dialog.querySelector('[data-construction-library]');
    if(!root)throw Error('The construction library dialog could not be created.');
    bind();timer=setInterval(refreshDetailStatus,500);timer.unref?.();
    await loadIntoDialog(session);
  }
  return {open};
}
