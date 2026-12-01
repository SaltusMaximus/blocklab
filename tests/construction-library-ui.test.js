import test from 'node:test';
import assert from 'node:assert/strict';
import {DEFAULT_CATALOG} from '../src/catalog.js';
import {createConstructionLibraryUI} from '../src/construction-library-ui.js';

const clone=value=>structuredClone(value),baseUrl='https://example.test/blocklab/';
const sourcePieces=DEFAULT_CATALOG.flatMap(type=>Object.entries(type.colorInventory).flatMap(([color,count])=>Array.from({length:count},()=>({type:type.id,color,rotation:{x:0,y:0,z:0,w:1},position:{x:0,y:type.dimensions.y/2,z:0}}))));
function fixture(){
  const projects=new Map(),counts=[1,2,3,4,5,6,7,8,9,10,11,12,13,14,15,16,17,18,19,20,21,24,25,50];
  const items=counts.map((pieceCount,index)=>{
    const id='reference-'+(index+1),instances=sourcePieces.slice(0,pieceCount).map((p,i)=>({...clone(p),id:id+'-piece-'+i})),typeCounts={},colorCounts={},typeColorCounts={};
    for(const p of instances){typeCounts[p.type]=(typeCounts[p.type]||0)+1;colorCounts[p.color]=(colorCounts[p.color]||0)+1;typeColorCounts[p.type]??={};typeColorCounts[p.type][p.color]=(typeColorCounts[p.type][p.color]||0)+1;}
    const item={id,name:'Garden study '+(index+1),pieceCount,category:index%2?'pavilion':'wall',tags:[index%2?'shelter':'garden',pieceCount>=25?'large':'small'],heightMm:30,widthMm:pieceCount*30,depthMm:30,typeCounts,colorCounts,typeColorCounts,views:Object.fromEntries(['isometric','front','side'].map(view=>[view,'library/previews/'+id+'-'+view+'.png'])),projectUrl:'library/projects/'+id+'.json',bomUrl:'library/parts/'+id+'.csv',assemblyUrl:'library/assembly/'+id+'.html',evidence:{passed:true,gates:8,durationSeconds:10,robustTrials:3,prefixCount:pieceCount}};
    projects.set(new URL(item.projectUrl,baseUrl).href,{catalog:clone(DEFAULT_CATALOG),instances,settings:{},validation:{passed:true}});return item;
  });
  return {manifest:{version:'1.0',items},projects};
}
class FakeNode{
  constructor(){this.listeners=new Map();this.nodes=new Map();this.scrollTop=0;this.dataset={};this.textContent='';this.attributes={};this._html='';}
  set innerHTML(value){this._html=value;this.nodes=new Map();}
  get innerHTML(){return this._html;}
  addEventListener(name,handler){this.listeners.set(name,handler);}
  querySelector(selector){
    if(selector.includes(','))return selector.split(',').map(s=>this.querySelector(s.trim())).find(Boolean)||null;
    const match=/^\[([^=\]]+)(?:="([^"]*)")?\]$/.exec(selector);if(!match)return null;
    if(!this._html.includes(match[1]+(match[2]!==undefined?'="'+match[2]+'"':'')))return null;
    if(!this.nodes.has(selector)){const node=new FakeNode();if(selector==='[data-library-grid]')node.innerHTML=this._html.match(/data-library-grid>([\s\S]*)<\/div>$/)?.[1]||'';this.nodes.set(selector,node);}
    return this.nodes.get(selector);
  }
  querySelectorAll(selector){if(selector!=='[data-library-id]')return [];return [...this._html.matchAll(/data-library-id="([^"]*)"/g)].map(match=>({dataset:{libraryId:match[1]},focus(){}}));}
  setAttribute(key,value){this.attributes[key]=value;}
  focus(){}
}
function harness(options={}){
  const data=fixture(),calls=[],dialogs=[],messages=[];
  const fetcher=options.fetcher|| (async url=>{calls.push(String(url));return {ok:true,json:async()=>clone(String(url).endsWith('library/index.json')?data.manifest:data.projects.get(String(url)))};});
  const modal=()=>{const content=new FakeNode(),surface=new FakeNode(),dialog={isConnected:true,classList:{add(){}},querySelector(selector){if(selector==='[data-construction-library]')return content;if(selector==='.modal')return surface;return content.querySelector(selector);},remove(){this.isConnected=false},content,surface};dialogs.push(dialog);return dialog;};
  const ui=createConstructionLibraryUI({modal,toast:message=>messages.push(message),onOpen:options.onOpen||(()=>false),getPool:options.getPool||(()=>DEFAULT_CATALOG),getBusy:options.getBusy||(()=>false),fetcher,baseUrl});
  const current=()=>dialogs.at(-1);
  const event=(name,dataset,value)=>{const target={dataset,value,closest(){return this}};current().content.listeners.get(name)?.({target,stopPropagation(){}});};
  const click=(action,extra={})=>event('click',{libraryAction:action,...extra});
  return {ui,data,calls,dialogs,messages,current,event,click};
}
const settle=()=>new Promise(resolve=>setImmediate(resolve));

test('library loads lazily at the app base, renders 24 image cards and keeps filters on back navigation',async()=>{
  const h=harness();assert.equal(h.calls.length,0);await h.ui.open();assert.deepEqual(h.calls,[baseUrl+'library/index.json']);
  assert.equal((h.current().content.innerHTML.match(/class="library-card"/g)||[]).length,24);
  h.event('input',{libraryFilter:'search'},'LARGE');assert.equal((h.current().content.querySelector('[data-library-grid]').innerHTML.match(/class="library-card"/g)||[]).length,2);
  h.event('change',{libraryFilter:'pieces'},'25');assert.equal((h.current().content.querySelector('[data-library-grid]').innerHTML.match(/class="library-card"/g)||[]).length,1);
  h.current().surface.scrollTop=640;h.click('detail',{libraryId:'reference-23'});assert.ok(h.current().content.innerHTML.includes('Local validation required'));h.click('back');
  assert.ok(h.current().content.innerHTML.includes('value="LARGE"'));assert.ok(h.current().content.innerHTML.includes('value="25" selected'));assert.equal(h.current().surface.scrollTop,640);
  h.current().remove();await h.ui.open();assert.equal(h.calls.length,1);assert.ok(h.current().content.innerHTML.includes('value="LARGE"'));h.current().remove();
});

test('detail exposes three switchable views, counts, original evidence and all download formats',async()=>{
  const h=harness();await h.ui.open();h.click('detail',{libraryId:'reference-1'});
  let html=h.current().content.innerHTML;for(const label of ['Isometric','Front','Side','Project JSON','Parts CSV','Assembly HTML','Recorded reference evidence: 8 gates passed','Local validation required','Height','Width','Parts'])assert.ok(html.includes(label),label);
  assert.ok(!html.includes('All gates passed'));assert.ok(html.includes('download="reference-1-front.png"'));
  h.click('view',{libraryView:'front'});html=h.current().content.innerHTML;assert.ok(html.includes('data-library-image src="'+baseUrl+'library/previews/reference-1-front.png"'));assert.equal(h.calls.length,1,'Changing views must not fetch large project JSON.');h.current().remove();
});

test('busy or inventory-unavailable builds cannot fetch or open a workspace and downloads remain available',async()=>{
  let opened=0,busy=true;const h=harness({getBusy:()=>busy,onOpen:()=>{opened++}});await h.ui.open();h.click('detail',{libraryId:'reference-1'});h.click('open');await settle();assert.equal(opened,0);assert.equal(h.calls.length,1);assert.ok(h.current().content.querySelector('[data-library-feedback]').textContent.includes('current search'));h.current().remove();
  const empty=harness({getPool:()=>[],onOpen:()=>{opened++}});await empty.ui.open();empty.click('detail',{libraryId:'reference-1'});empty.click('open');await settle();assert.equal(opened,0);assert.equal(empty.calls.length,1);assert.ok(empty.current().content.innerHTML.includes('Project JSON'));empty.current().remove();
});

test('a search starting during lazy project fetch prevents opening until the user explicitly tries again',async()=>{
  const data=fixture();let busy=false,resolveProject,opened=0;
  const h=harness({getBusy:()=>busy,onOpen:()=>{opened++;return true},fetcher:async url=>String(url).endsWith('library/index.json')?{ok:true,json:async()=>data.manifest}:new Promise(resolve=>{resolveProject=()=>resolve({ok:true,json:async()=>data.projects.get(String(url))});})});
  await h.ui.open();h.click('detail',{libraryId:'reference-1'});h.click('open');busy=true;resolveProject();await settle();assert.equal(opened,0);assert.equal(h.current().isConnected,true);assert.ok(h.current().content.querySelector('[data-library-feedback]').textContent.includes('search started'));
  busy=false;h.click('open');await settle();assert.equal(opened,1);assert.equal(h.current().isConnected,false);
});

test('failed opening keeps detail and cached project intact, while a successful retry closes the dialog',async()=>{
  let attempts=0;const h=harness({onOpen:async(item,project)=>{attempts++;assert.equal(project.instances[0].position.x,0);project.instances[0].position.x=999;if(attempts===1)return false;if(attempts===2)throw Error('Current dimensions differ.');return true}});
  await h.ui.open();h.click('detail',{libraryId:'reference-1'});h.click('open');await settle();assert.equal(h.current().isConnected,true);assert.ok(h.current().content.querySelector('[data-library-feedback]').textContent.includes('workspace has been kept'));
  h.click('open');await settle();assert.equal(h.current().isConnected,true);assert.ok(h.messages.includes('Current dimensions differ.'));h.click('open');await settle();assert.equal(attempts,3);assert.equal(h.current().isConnected,false);assert.equal(h.calls.filter(url=>url.endsWith('reference-1.json')).length,1);
});

test('back or close during project loading never triggers a later automatic workspace replacement',async()=>{
  for(const action of ['back','close']){const data=fixture();let resolveProject,opened=0;const h=harness({onOpen:()=>{opened++;return true},fetcher:async url=>String(url).endsWith('library/index.json')?{ok:true,json:async()=>data.manifest}:new Promise(resolve=>{resolveProject=()=>resolve({ok:true,json:async()=>data.projects.get(String(url))});})});await h.ui.open();h.click('detail',{libraryId:'reference-1'});h.click('open');if(action==='back')h.click('back');else h.current().remove();resolveProject();await settle();assert.equal(opened,0);h.current().remove();}
});

test('manifest errors can retry, text is escaped and assets cannot point outside the app base',async()=>{
  const data=fixture();let calls=0;const h=harness({fetcher:async()=>{calls++;return calls===1?{ok:false,status:503}:{ok:true,json:async()=>data.manifest};}});await h.ui.open();assert.ok(h.current().content.innerHTML.includes('503'));h.click('retry');await settle();assert.ok(h.current().content.innerHTML.includes('library-grid'));h.current().remove();
  const escaped=fixture();escaped.manifest.items[0].name='<img src=x onerror=alert(1)>';const safe=harness({fetcher:async()=>({ok:true,json:async()=>escaped.manifest})});await safe.ui.open();assert.ok(safe.current().content.innerHTML.includes('&lt;img'));assert.ok(!safe.current().content.innerHTML.includes('<img src=x'));safe.current().remove();
  const outside=fixture();outside.manifest.items[0].projectUrl='https://other.test/private.json';const rejected=harness({fetcher:async()=>({ok:true,json:async()=>outside.manifest})});await rejected.ui.open();assert.ok(!rejected.current().content.innerHTML.includes('library-card-button'));assert.ok(rejected.current().content.innerHTML.includes('library-load-error'));rejected.current().remove();
});
