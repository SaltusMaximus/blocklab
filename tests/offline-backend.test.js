import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import vm from 'node:vm';
import crypto from 'node:crypto';
import {buildOfflineManifest,offlineBuildId,OFFLINE_MANIFEST} from '../scripts/build-offline.mjs';

const worker=await fs.readFile(new URL('../public/blocklab-sw.js',import.meta.url),'utf8');
const scope='https://example.test/blocklab/',metadataURL=scope+OFFLINE_MANIFEST,markerURL=scope+'__blocklab_offline_complete__';
const hash=value=>crypto.createHash('sha256').update(value).digest('hex');
function build(version='1'){
 const files=new Map([['index.html','<html>build '+version+'</html>'],['blocklab-sw.js','// worker '+version],['assets/search-worker-'+version+'.js','// search and inline Rapier '+version],['library/projects/example.json',JSON.stringify({build:version})],['library/documents/instructions.html','<html>Instructions '+version+'</html>']]);
 const assets=[...files].map(([url,body])=>({url,bytes:Buffer.byteLength(body),sha256:hash(body)}));const manifest={schema:'blocklab-offline-v1',version,assets,totalFiles:assets.length,totalBytes:assets.reduce((n,a)=>n+a.bytes,0)};manifest.buildId=offlineBuildId(version,assets);return {manifest,files};
}
class MemoryCaches{
 constructor(){this.stores=new Map();this.failPut=null;}
 async keys(){return [...this.stores.keys()];}
 async delete(name){return this.stores.delete(name);}
 async open(name){if(!this.stores.has(name))this.stores.set(name,new Map());const values=this.stores.get(name),owner=this;return {async put(key,response){key=typeof key==='string'?key:key.url;if(owner.failPut?.(name,key))throw Object.assign(Error('Quota exceeded'),{name:'QuotaExceededError'});values.set(key,response.clone());},async match(key){return values.get(typeof key==='string'?key:key.url)?.clone();},async delete(key){return values.delete(key);},async keys(){return [...values.keys()].map(url=>({url}));}};}
}
function harness({storage=new MemoryCaches(),timerCap=Infinity}={}){
 const listeners={},requests=[],network=new Map();let online=true;
 const fakeFetch=async(input,options={})=>{const url=typeof input==='string'?input:input.url;requests.push(url);if(!online)throw TypeError('Server stopped');const result=network.get(url);if(result==='hang')return new Promise((resolve,reject)=>options.signal?.addEventListener('abort',()=>reject(Object.assign(Error('Aborted'),{name:'AbortError'})),{once:true}));if(result instanceof Error)throw result;return result?.clone()??new Response('Not found',{status:404});};
 const self={registration:{scope},clients:{claim:async()=>{}},skipWaiting:async()=>{},addEventListener(type,fn){listeners[type]=fn;}};
 vm.runInNewContext(worker,{self,caches:storage,fetch:fakeFetch,crypto:crypto.webcrypto,URL,Response,Request,TextEncoder,TextDecoder,AbortController,setTimeout:(fn,delay)=>setTimeout(fn,Math.min(delay,timerCap)),clearTimeout,console},{filename:'blocklab-sw.js'});
 return {storage,requests,network,set online(value){online=value;},installBuild(value){network.clear();network.set(metadataURL,new Response(JSON.stringify(value.manifest),{headers:{'Content-Type':'application/json'}}));for(const [url,body]of value.files)network.set(new URL(url,scope).href,new Response(body));network.set(scope,new Response(value.files.get('index.html')));},async lifecycle(type){const waits=[];listeners[type]({waitUntil:p=>waits.push(p)});await Promise.all(waits);},async message(type,{sourceId='client-old',sourceURL=scope}={}){const messages=[],waits=[];listeners.message({data:{type,requestId:'request-1'},ports:[{postMessage:data=>messages.push(JSON.parse(JSON.stringify(data)))}],source:{id:sourceId,url:sourceURL},waitUntil:p=>waits.push(p)});await Promise.all(waits);return messages;},async request(relative,{mode='cors',clientId='client-old',resultingClientId='new-client',method='GET'}={}){let response;listeners.fetch({request:{url:new URL(relative,scope).href,method,mode},clientId,resultingClientId,respondWith:p=>{response=p;}});return await response;}};
}
const ready=messages=>messages.find(m=>m.type==='offline-ready');
const error=messages=>messages.find(m=>m.type==='offline-error');

test('install, activation and initial status never bulk-cache the app',async()=>{
 const h=harness(),b=build();h.installBuild(b);await h.lifecycle('install');await h.lifecycle('activate');assert.deepEqual(h.requests,[]);assert.deepEqual(await h.storage.keys(),[]);
 const [status]=await h.message('OFFLINE_STATUS');assert.equal(status.ready,false);assert.equal(status.complete,false);assert.equal(status.filesDone,0);assert.equal(status.filesTotal,b.manifest.assets.length);assert.deepEqual(h.requests,[metadataURL]);assert.deepEqual(await h.storage.keys(),[]);
});

test('explicit save verifies every byte, emits bounded progress and writes the marker last',async()=>{
 const h=harness(),b=build();h.installBuild(b);const messages=await h.message('OFFLINE_SAVE'),result=ready(messages);assert.ok(result);assert.equal(result.complete,true);assert.equal(result.scope,scope);assert.equal(result.buildId,b.manifest.buildId);assert.equal(result.filesDone,result.filesTotal);assert.equal(result.bytesDone,result.bytesTotal);assert.equal(result.requestId,'request-1');
 const progress=messages.filter(m=>m.type==='offline-progress');assert.equal(progress.length,b.manifest.assets.length+1);assert.equal(progress[0].filesDone,0);assert.equal(progress.at(-1).bytesDone,b.manifest.totalBytes);for(let i=1;i<progress.length;i++)assert.ok(progress[i].bytesDone>=progress[i-1].bytesDone);
 const keys=await h.storage.keys();assert.equal(keys.length,1);const cache=await h.storage.open(keys[0]);assert.ok(await cache.match(markerURL));assert.ok(await cache.match(metadataURL));for(const a of b.manifest.assets)assert.equal(hash(Buffer.from(await (await cache.match(scope+a.url)).arrayBuffer())),a.sha256);
});

test('Go FileServer canonical index redirect is avoided without permitting asset redirects',async()=>{
 const h=harness(),b=build();h.installBuild(b);h.network.set(scope+'index.html',new Response('',{status:301,headers:{Location:'./'}}));
 assert.ok(ready(await h.message('OFFLINE_SAVE')));assert.ok(h.requests.includes(scope));assert.ok(!h.requests.includes(scope+'index.html'));const cache=await h.storage.open((await h.storage.keys())[0]);assert.equal(await (await cache.match(scope+'index.html')).text(),b.files.get('index.html'));
 const rejected=harness();rejected.installBuild(b);rejected.network.set(scope+'assets/search-worker-1.js',new Response('',{status:301,headers:{Location:'/outside'}}));assert.ok(error(await rejected.message('OFFLINE_SAVE')));assert.deepEqual(await rejected.storage.keys(),[]);
});

test('a restarted worker cold-loads shell, search worker and library downloads after server stops',async()=>{
 const first=harness(),b=build();first.installBuild(b);await first.message('OFFLINE_SAVE');const cold=harness({storage:first.storage});cold.online=false;
 assert.equal(await (await cold.request('./',{mode:'navigate'})).text(),b.files.get('index.html'));
 for(const name of ['assets/search-worker-1.js','library/projects/example.json','library/documents/instructions.html'])assert.equal(await (await cold.request(name,{clientId:'new-client'})).text(),b.files.get(name));
 const [status]=await cold.message('OFFLINE_STATUS');assert.equal(status.ready,true);assert.equal(status.currentBuildAvailable,false);assert.equal(status.currentComplete,null);assert.equal(status.complete,true);
});

test('missing, altered and failed assets never produce ready or keep a partial cache',async()=>{
 for(const mode of ['missing','hash','fetch','quota','marker']){
  const h=harness(),b=build();h.installBuild(b);const asset=scope+'library/projects/example.json';if(mode==='missing')h.network.delete(asset);if(mode==='hash')h.network.set(asset,new Response('wrong'));if(mode==='fetch')h.network.set(asset,Error('Connection lost'));if(mode==='quota')h.storage.failPut=(name,key)=>key===asset;if(mode==='marker')h.storage.failPut=(name,key)=>key===markerURL;
  const messages=await h.message('OFFLINE_SAVE');assert.equal(ready(messages),undefined,mode);assert.ok(error(messages),mode);assert.deepEqual(await h.storage.keys(),[],mode);const [status]=await h.message('OFFLINE_STATUS');assert.equal(status.ready,false,mode);
 }
});

test('a failed new build preserves the complete prior build, unknown caches and old cold navigation',async()=>{
 const h=harness(),old=build('old');h.installBuild(old);await h.message('OFFLINE_SAVE');await (await h.storage.open('unrelated-user-cache')).put('https://other.test/',new Response('untouched'));
 const newer=build('new');h.installBuild(newer);h.network.set(scope+'assets/search-worker-new.js',new Response('wrong hash'));
 const messages=await h.message('OFFLINE_SAVE');assert.equal(ready(messages),undefined);assert.equal(error(messages).previousReady,true);assert.equal((await h.storage.keys()).length,2);h.online=false;
 assert.equal(await (await h.request('index.html',{mode:'navigate'})).text(),old.files.get('index.html'));assert.equal(await (await h.request('assets/search-worker-old.js')).text(),old.files.get('assets/search-worker-old.js'));await h.lifecycle('activate');assert.ok((await h.storage.keys()).includes('unrelated-user-cache'));
});

test('successful update keeps old hashed workers and old-page data readable while new navigation gets new shell',async()=>{
 const h=harness(),old=build('old'),newer=build('new');h.installBuild(old);await h.message('OFFLINE_SAVE');await h.request('./',{mode:'navigate',resultingClientId:'client-old'});h.installBuild(newer);assert.ok(ready(await h.message('OFFLINE_SAVE')));h.online=false;
 assert.equal((await h.storage.keys()).length,2);assert.equal(await (await h.request('./',{mode:'navigate',resultingClientId:'client-new'})).text(),newer.files.get('index.html'));
 assert.equal(await (await h.request('assets/search-worker-old.js',{clientId:'client-old'})).text(),old.files.get('assets/search-worker-old.js'));
 assert.equal(await (await h.request('library/projects/example.json',{clientId:'client-old'})).text(),old.files.get('library/projects/example.json'));
 assert.equal(await (await h.request('library/projects/example.json',{clientId:'client-new'})).text(),newer.files.get('library/projects/example.json'));
});

test('exact index navigation and status reject an evicted newer cache and fall back to intact prior build',async()=>{
 const h=harness(),old=build('old'),newer=build('new');h.installBuild(old);await h.message('OFFLINE_SAVE');h.installBuild(newer);await h.message('OFFLINE_SAVE');
 const name=(await h.storage.keys()).find(n=>n.includes(newer.manifest.buildId));await (await h.storage.open(name)).delete(scope+'assets/search-worker-new.js');
 const [status]=await h.message('OFFLINE_STATUS');assert.equal(status.ready,true);assert.equal(status.buildId,old.manifest.buildId);assert.equal(status.currentComplete,false);assert.equal(status.previousComplete,true);assert.equal(status.updateAvailable,true);
 h.online=false;assert.equal(await (await h.request('index.html',{mode:'navigate'})).text(),old.files.get('index.html'));
});

test('an incomplete marker-free cache never makes status ready or supplies a cold shell',async()=>{
 const h=harness(),b=build();await (await h.storage.open('blocklab-offline-v1:'+encodeURIComponent(scope)+':partial')).put(scope+'index.html',new Response('partial'));h.online=false;
 assert.equal((await h.message('OFFLINE_STATUS'))[0].ready,false);await assert.rejects(h.request('index.html',{mode:'navigate'}),/Server stopped/);
});

test('build allowlist rejects cross-origin, traversal, encoded escapes and query-bearing assets before fetching',async()=>{
 for(const url of ['https://evil.test/a.js','../private.json','/outside.js','assets/%2e%2e/secret','assets/%252e%252e/secret','assets/a.js?token=private']){
  const h=harness(),b=build();b.manifest.assets.push({url,bytes:1,sha256:hash('a')});b.manifest.totalFiles++;b.manifest.totalBytes++;b.manifest.buildId=offlineBuildId(b.manifest.version,b.manifest.assets);h.installBuild(b);const messages=await h.message('OFFLINE_SAVE');assert.ok(error(messages),url);assert.equal(ready(messages),undefined,url);assert.deepEqual(h.requests,[metadataURL],url);assert.deepEqual(await h.storage.keys(),[],url);
 }
});

test('runtime user exports and unrelated resources are never added to build caches',async()=>{
 const h=harness(),b=build();h.installBuild(b);await h.message('OFFLINE_SAVE');h.network.set(scope+'exports/user-project.json',new Response('private project'));
 assert.equal(await (await h.request('exports/user-project.json')).text(),'private project');for(const name of await h.storage.keys())assert.equal(await (await h.storage.open(name)).match(scope+'exports/user-project.json'),undefined);
 assert.deepEqual(await h.message('OFFLINE_SAVE',{sourceURL:'https://evil.test/'}),[]);
});

test('a hanging optional update probe cannot prevent status for an intact saved copy',async()=>{
 const h=harness({timerCap:25}),b=build();h.installBuild(b);await h.message('OFFLINE_SAVE');h.network.set(metadataURL,'hang');const start=Date.now(),[status]=await h.message('OFFLINE_STATUS');assert.equal(status.ready,true);assert.equal(status.currentBuildAvailable,false);assert.ok(Date.now()-start<1000);
});

test('build inventory is deterministic, hashes every static file and excludes only its self-referential metadata',async t=>{
 const directory=await fs.mkdtemp(path.join(os.tmpdir(),'blocklab-offline-test-'));
 t.after(async()=>{const absolute=path.resolve(directory);assert.ok(absolute.startsWith(path.resolve(os.tmpdir())+path.sep+'blocklab-offline-test-'));assert.equal(await fs.realpath(directory),absolute);await fs.rm(directory,{recursive:true,force:true});});
 for(const [name,body]of build().files){await fs.mkdir(path.dirname(path.join(directory,name)),{recursive:true});await fs.writeFile(path.join(directory,name),body);}
 const first=await buildOfflineManifest(directory,{version:'2.3.0'}),raw=await fs.readFile(path.join(directory,OFFLINE_MANIFEST),'utf8');const second=await buildOfflineManifest(directory,{version:'2.3.0'});assert.deepEqual(first,second);assert.equal(await fs.readFile(path.join(directory,OFFLINE_MANIFEST),'utf8'),raw);assert.equal(first.totalFiles,5);assert.ok(!first.assets.some(a=>a.url===OFFLINE_MANIFEST));
 for(const a of first.assets){const bytes=await fs.readFile(path.join(directory,decodeURIComponent(a.url)));assert.equal(a.bytes,bytes.length);assert.equal(a.sha256,hash(bytes));}
 await fs.writeFile(path.join(directory,'index.html'),'new');assert.notEqual((await buildOfflineManifest(directory,{version:'2.3.0'})).buildId,first.buildId);
});

test('install manifest uses relative scope/start and real correctly-sized local PNG icons',async()=>{
 const manifest=JSON.parse(await fs.readFile(new URL('../public/manifest.webmanifest',import.meta.url),'utf8'));assert.equal(manifest.scope,'./');assert.equal(manifest.start_url,'./');assert.equal(manifest.display,'standalone');
 for(const icon of manifest.icons){const bytes=await fs.readFile(new URL('../public/'+icon.src,import.meta.url)),size=Number(icon.sizes.split('x')[0]);assert.equal(bytes.subarray(1,4).toString(),'PNG');assert.equal(bytes.readUInt32BE(16),size);assert.equal(bytes.readUInt32BE(20),size);}
});
