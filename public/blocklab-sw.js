/* BlockLab offline storage. No files are downloaded on install or activation.
 * Only an explicit OFFLINE_SAVE downloads the deterministic build allowlist. */
'use strict';
const SCOPE=new URL(self.registration.scope),MANIFEST_URL=new URL('blocklab-offline-manifest.json',SCOPE).href;
const MARKER_URL=new URL('__blocklab_offline_complete__',SCOPE).href;
const PREFIX='blocklab-offline-v1:'+encodeURIComponent(SCOPE.href)+':';
const encoder=new TextEncoder(),clientCaches=new Map();
let saveOperation=null;
const hex=buffer=>Array.from(new Uint8Array(buffer),b=>b.toString(16).padStart(2,'0')).join('');
const digest=async bytes=>hex(await crypto.subtle.digest('SHA-256',bytes));
const fail=message=>{throw new Error(message);};
function assetURL(relative){
  if(typeof relative!=='string'||!relative||relative.startsWith('/')||relative.includes('\\')||/[?#\u0000]/.test(relative))fail('Unsafe offline asset URL.');
  let parts;try{parts=relative.split('/').map(decodeURIComponent);}catch{fail('Malformed offline asset URL.');}
  if(parts.some(p=>!p||p==='.'||p==='..'||p.includes('/')||p.includes('\\')||/[%:]/.test(p)||p.startsWith('.')||p.startsWith('__blocklab_')))fail('Offline asset escapes its allowed scope.');
  const url=new URL(relative,SCOPE);
  if(url.origin!==SCOPE.origin||!url.pathname.startsWith(SCOPE.pathname)||url.search||url.hash)fail('Offline asset is outside this app.');
  return url.href;
}
async function validateManifest(value){
  if(value?.schema!=='blocklab-offline-v1'||typeof value.version!=='string'||!Array.isArray(value.assets)||!value.assets.length||value.assets.length>10000)fail('Invalid offline build metadata.');
  const urls=new Set();let bytes=0;
  for(const entry of value.assets){const url=assetURL(entry.url);if(url===MANIFEST_URL||url===MARKER_URL||urls.has(url))fail('Duplicate or reserved offline asset.');urls.add(url);if(!Number.isSafeInteger(entry.bytes)||entry.bytes<0||!/^[a-f0-9]{64}$/.test(entry.sha256))fail('Invalid offline asset integrity metadata.');bytes+=entry.bytes;}
  if(!urls.has(new URL('index.html',SCOPE).href)||!urls.has(new URL('blocklab-sw.js',SCOPE).href)||bytes!==value.totalBytes||value.assets.length!==value.totalFiles||!Number.isSafeInteger(bytes))fail('Incomplete offline build metadata.');
  const id=await digest(encoder.encode(JSON.stringify({version:value.version,assets:value.assets})));
  if(value.buildId!==id)fail('Offline build ID does not match its asset list.');return value;
}
async function network(url,timeoutMs=60000){
  const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),timeoutMs);
  try{const response=await fetch(url,{cache:'no-store',credentials:'same-origin',mode:'same-origin',redirect:'error',signal:controller.signal});if(!response.ok||response.status!==200||response.type==='opaque')fail('Cannot download offline asset: '+new URL(url).pathname);if(response.url&&response.url!==url)fail('An offline asset redirected unexpectedly.');const body=await response.arrayBuffer();return new Response(body,{status:200,headers:response.headers});}finally{clearTimeout(timer);}
}
async function loadManifest(){const response=await network(MANIFEST_URL,4000),bytes=await response.arrayBuffer();let manifest;try{manifest=JSON.parse(new TextDecoder().decode(bytes));}catch{fail('Offline build metadata is not valid JSON.');}await validateManifest(manifest);return {manifest,bytes,sha256:await digest(bytes)};}
async function verifyResponse(response,entry){if(!response||response.status!==200)fail('A saved offline file is missing.');const bytes=await response.arrayBuffer();if(bytes.byteLength!==entry.bytes||await digest(bytes)!==entry.sha256)fail('Offline integrity check failed: '+entry.url);return bytes;}
function counts(manifest,done=manifest.totalFiles,bytes=manifest.totalBytes){return {filesDone:done,filesTotal:manifest.totalFiles,bytesDone:bytes,bytesTotal:manifest.totalBytes,completed:done,total:manifest.totalFiles,bytes,totalBytes:manifest.totalBytes};}
function metadata(record){return {complete:true,buildId:record.manifest.buildId,cacheId:record.manifest.buildId,version:record.manifest.version,scope:SCOPE.href,...counts(record.manifest)};}
async function committedCaches(){
  const records=[];
  for(const name of await caches.keys()){
    if(!name.startsWith(PREFIX))continue;
    try{
      const cache=await caches.open(name),response=await cache.match(MARKER_URL);if(!response)continue;
      const marker=await response.json();if(marker.schema!=='blocklab-offline-commit-v1'||marker.scope!==SCOPE.href||marker.complete!==true||!Number.isFinite(marker.completedAt))continue;
      const stored=await cache.match(MANIFEST_URL);if(!stored)continue;const bytes=await stored.arrayBuffer();if(await digest(bytes)!==marker.manifestSha256)continue;
      const manifest=await validateManifest(JSON.parse(new TextDecoder().decode(bytes)));if(marker.buildId!==manifest.buildId)continue;
      records.push({name,cache,manifest,completedAt:marker.completedAt});
    }catch{/* Unknown, incomplete or corrupt caches are never served or deleted here. */}
  }
  return records.sort((a,b)=>b.completedAt-a.completedAt||b.name.localeCompare(a.name));
}
async function verifyCache(record){for(const entry of record.manifest.assets)await verifyResponse(await record.cache.match(assetURL(entry.url)),entry);return record;}
async function verifiedPrevious(){for(const record of await committedCaches()){try{return await verifyCache(record);}catch{/* Try a previous complete version. */}}return null;}
async function status(send){
  const previous=await verifiedPrevious();let current=null;try{current=(await loadManifest()).manifest;}catch{/* Saved builds remain valid when the server is unavailable. */}
  const currentComplete=!!(previous&&current&&previous.manifest.buildId===current.buildId);
  if(previous)send({type:'offline-status',ready:true,...metadata(previous),currentBuildAvailable:!!current,currentBuildId:current?.buildId??null,currentComplete:current?currentComplete:null,previousComplete:!!current&&!currentComplete,updateAvailable:current?!currentComplete:null});
  else send({type:'offline-status',ready:false,complete:false,scope:SCOPE.href,currentBuildAvailable:!!current,currentBuildId:current?.buildId??null,currentComplete:false,previousComplete:false,updateAvailable:false,...(current?counts(current,0,0):{filesDone:0,filesTotal:0,bytesDone:0,bytesTotal:0,completed:0,total:0,bytes:0,totalBytes:0})});
}
async function save(send,sourceId){
  let name=null,previous=null;
  try{
    previous=await verifiedPrevious();if(previous&&sourceId&&!clientCaches.has(sourceId))clientCaches.set(sourceId,previous.name);
    const current=await loadManifest(),manifest=current.manifest;
    for(const record of await committedCaches())if(record.manifest.buildId===manifest.buildId){try{await verifyCache(record);send({type:'offline-ready',...metadata(record),alreadySaved:true,currentComplete:true,previousComplete:false,updateAvailable:false});return;}catch{/* Rebuild a corrupt current version in a fresh cache. */}}
    name=PREFIX+manifest.buildId+':'+(crypto.randomUUID?.()??Date.now()+'-'+Math.random());
    const cache=await caches.open(name);let done=0,bytes=0;send({type:'offline-progress',scope:SCOPE.href,buildId:manifest.buildId,...counts(manifest,0,0)});
    // Go FileServer (including Tailscale Serve) redirects /index.html to ./.
    // Fetch only this logical asset at the canonical scope URL, without allowing
    // redirects, then verify and store it under its normal index.html cache key.
    for(const entry of manifest.assets){const url=assetURL(entry.url),response=await network(entry.url==='index.html'?SCOPE.href:url);await verifyResponse(response.clone(),entry);await cache.put(url,response);done++;bytes+=entry.bytes;send({type:'offline-progress',scope:SCOPE.href,buildId:manifest.buildId,...counts(manifest,done,bytes)});}
    await cache.put(MANIFEST_URL,new Response(current.bytes,{headers:{'Content-Type':'application/json'}}));
    const record={name,cache,manifest,completedAt:Date.now()};await verifyCache(record);
    await cache.put(MARKER_URL,new Response(JSON.stringify({schema:'blocklab-offline-commit-v1',scope:SCOPE.href,buildId:manifest.buildId,complete:true,completedAt:record.completedAt,manifestSha256:current.sha256}),{headers:{'Content-Type':'application/json'}}));
    const committed=(await committedCaches()).find(r=>r.name===name);if(!committed)fail('Offline completion marker was not durably stored.');await verifyCache(committed);
    send({type:'offline-ready',...metadata(committed),currentComplete:true,previousComplete:false,updateAvailable:false});
  }catch(error){if(name)await caches.delete(name).catch(()=>{});send({type:'offline-error',message:error?.name==='QuotaExceededError'?'Not enough browser storage for a complete offline copy. The previous saved version was preserved.':String(error?.message??error),previousReady:!!previous,scope:SCOPE.href});}
}
async function serve(event){
  const request=event.request,url=new URL(request.url);
  if(request.method!=='GET'||url.origin!==SCOPE.origin||!url.pathname.startsWith(SCOPE.pathname))return fetch(request);
  const records=await committedCaches(),bound=clientCaches.get(event.clientId);if(bound)records.sort((a,b)=>(b.name===bound)-(a.name===bound));
  const navigation=request.mode==='navigate',requested=url.href;
  if(navigation){
    // New navigations always select a fully verified build, including index.html
    // requests. An old page's bindings never affect its replacement document.
    for(const record of await committedCaches()){
      try{await verifyCache(record);const asset=record.manifest.assets.find(a=>assetURL(a.url)===requested),response=await record.cache.match(asset?requested:new URL('index.html',SCOPE).href);const id=event.resultingClientId||event.clientId;if(id)clientCaches.set(id,record.name);return response;}catch{/* Fall back to a previous complete build. */}
    }
    return fetch(request);
  }
  for(const record of records){
    const asset=record.manifest.assets.find(a=>assetURL(a.url)===requested);
    if(asset){try{const response=await record.cache.match(requested);await verifyResponse(response?.clone(),asset);if(event.clientId&&!clientCaches.has(event.clientId))clientCaches.set(event.clientId,record.name);return response;}catch{/* Never serve an incomplete/corrupt response. */}}
  }
  return fetch(request);
}
self.addEventListener('install',event=>event.waitUntil(self.skipWaiting()));
self.addEventListener('activate',event=>event.waitUntil(self.clients.claim()));
self.addEventListener('message',event=>{
  if(!['OFFLINE_STATUS','OFFLINE_SAVE'].includes(event.data?.type))return;
  if(event.source?.url){const url=new URL(event.source.url);if(url.origin!==SCOPE.origin||!url.pathname.startsWith(SCOPE.pathname))return;}
  const port=event.ports?.[0],send=data=>{const value={...data,...(event.data.requestId!=null?{requestId:event.data.requestId}:{})};try{if(port)port.postMessage(value);else event.source?.postMessage(value);}catch{/* A closed tab must not interrupt an atomic save. */}};
  if(event.data.type==='OFFLINE_STATUS')event.waitUntil(status(send).catch(error=>send({type:'offline-error',message:String(error.message??error)})));
  else if(saveOperation)send({type:'offline-error',message:'An offline save is already running. Wait for it to finish, then check offline status.',scope:SCOPE.href});
  else{saveOperation=save(send,event.source?.id);event.waitUntil(saveOperation.finally(()=>{saveOperation=null;}));}
});
self.addEventListener('fetch',event=>event.respondWith(serve(event)));
