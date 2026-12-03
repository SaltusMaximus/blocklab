import test from 'node:test';
import assert from 'node:assert/strict';
import {createOfflineUI,completeOfflineStatus} from '../src/offline.js';

const baseUrl='https://example.test/apps/blocklab/';
const verified=(extra={})=>({type:'offline-ready',complete:true,scope:baseUrl,cacheId:'build-one',filesDone:2,filesTotal:2,bytesDone:20,bytesTotal:20,...extra});
class Channel{
  constructor(){this.port1={onmessage:null,start(){},close(){}};this.port2={send:message=>queueMicrotask(()=>this.port1.onmessage?.({data:message})),close(){}};}
}
function harness({reply,secureContext=true,supported=true,registrationFails=false,platform={},values=new Map(),getRegistration,statusTimeoutMs=1000,saveTimeoutMs=1000}={}){
  const calls=[],dialogs=[],messages=[];let backups=0;
  const active={state:'activated',postMessage(request,ports){calls.push(request.type);reply?.(request,message=>ports[0].send({requestId:request.requestId,...message}));}};
  const registration={scope:baseUrl,active};
  const registrations=[];
  const serviceWorker=supported?{getRegistration:async url=>{registrations.push({lookup:url});return getRegistration===undefined?registration:getRegistration},register:async(url,options)=>{registrations.push({url,options});if(registrationFails)throw Error('Network unavailable');return registration}}:undefined;
  const localStorage={getItem:key=>values.get(key)||null,setItem:(key,value)=>values.set(key,value)};
  const modal=()=>{const panel={innerHTML:''},root={listeners:new Map(),addEventListener(name,callback){this.listeners.set(name,callback)},querySelector(){return panel}},dialog={isConnected:true,classList:{add(){}},querySelector(){return root},remove(){this.isConnected=false},root,panel};dialogs.push(dialog);return dialog};
  const ui=createOfflineUI({modal,toast:message=>messages.push(message),onBackup:()=>backups++,baseUrl,secureContext,serviceWorker,localStorage,storageManager:{persist:async()=>true},platform,matchMedia:()=>({matches:platform.standalone===true}),Channel,statusTimeoutMs,saveTimeoutMs,activationTimeoutMs:1000});
  const current=()=>dialogs.at(-1),click=action=>current().root.listeners.get('click')({target:{dataset:{offlineAction:action},closest(){return this}},stopPropagation(){}});
  return {ui,current,click,calls,values,registrations,messages,backups:()=>backups};
}
const settle=()=>new Promise(resolve=>setImmediate(resolve));

test('readiness requires a complete worker-confirmed cache in the exact app scope',()=>{
  assert.equal(completeOfflineStatus(verified(),baseUrl),true);
  for(const alteration of [{complete:false},{filesDone:1},{bytesDone:19},{filesTotal:0},{scope:'https://example.test/other/'},{cacheId:''},{type:'offline-progress'},{type:'offline-status',ready:false}])assert.equal(completeOfflineStatus(verified(alteration),baseUrl),false);
  assert.equal(completeOfflineStatus(verified({type:'offline-status',ready:true}),baseUrl),true);
});

test('file/byte progress never claims readiness until the verified terminal reply and user confirmation is separate',async()=>{
  let sendSave;const h=harness({reply:(request,send)=>{if(request.type==='OFFLINE_STATUS')send({type:'offline-status',ready:false,complete:false});else sendSave=send;}});
  await h.ui.open();h.click('save');await settle();sendSave({type:'offline-progress',filesDone:2,filesTotal:2,bytesDone:20,bytesTotal:20});await settle();assert.ok(h.current().panel.innerHTML.includes('Verifying the saved files'));assert.ok(!h.current().panel.innerHTML.includes('Saved files verified'));
  sendSave(verified());await settle();assert.ok(h.current().panel.innerHTML.includes('Saved files verified'));assert.ok(h.current().panel.innerHTML.includes('2 of 2 files'));assert.ok(h.current().panel.innerHTML.includes('20 of 20 bytes'));assert.ok(!h.current().panel.innerHTML.includes('Offline test marked successful'));
  h.click('tested');assert.ok(h.current().panel.innerHTML.includes('Offline test marked successful'));const record=JSON.parse([...h.values.values()][0]);assert.ok(record.testedAt);assert.equal(record.scope,baseUrl);h.click('backup');assert.equal(h.backups(),1);h.current().remove();
});

test('a saved local test record cannot turn an incomplete or evicted cache into ready on reopening',async()=>{
  const values=new Map([['blocklab-offline:'+baseUrl,JSON.stringify({scope:baseUrl,cacheId:'build-one',testedAt:'yesterday'})]]),h=harness({values,reply:(request,send)=>send({type:'offline-status',ready:false,complete:false})});
  await h.ui.open();assert.ok(!h.current().panel.innerHTML.includes('Saved files verified'));assert.ok(!h.current().panel.innerHTML.includes('Offline test marked successful'));assert.deepEqual(h.calls,['OFFLINE_STATUS']);h.current().remove();await h.ui.open();assert.deepEqual(h.calls,['OFFLINE_STATUS','OFFLINE_STATUS']);h.current().remove();
});

test('offline reopening uses the existing active worker despite a failed registration update',async()=>{
  const h=harness({registrationFails:true,reply:(request,send)=>send(verified({type:'offline-status',ready:true,updateAvailable:true,currentComplete:false}))});await h.ui.open();
  assert.ok(h.current().panel.innerHTML.includes('An older saved copy is verified'));assert.ok(h.current().panel.innerHTML.includes('newer copy'));assert.equal(h.registrations[0].lookup,baseUrl);assert.equal(h.registrations[1].url,baseUrl+'blocklab-sw.js');assert.equal(h.registrations[1].options.scope,'/apps/blocklab/');assert.equal(h.registrations[1].options.updateViaCache,'none');h.current().remove();
});

test('iPhone Safari requires launching the Home Screen app before bulk saving or confirming its test',async()=>{
  const platform={userAgent:'iPhone Safari',standalone:false},h=harness({platform,reply:(request,send)=>send({type:'offline-status',ready:false,complete:false})});await h.ui.open();h.click('save');await settle();assert.deepEqual(h.calls,['OFFLINE_STATUS']);assert.ok(h.current().panel.innerHTML.includes('Launch the Home Screen app first'));assert.ok(h.current().root.listeners.has('click'));
  platform.standalone=true;h.current().remove();await h.ui.open();assert.ok(h.current().panel.innerHTML.includes('You are using the Home Screen app.'));h.current().remove();
});

test('unsupported, insecure, unknown and incomplete worker responses fail without an offline claim',async()=>{
  for(const options of [{secureContext:false},{supported:false},{reply:(request,send)=>send({type:'unknown-command'})},{reply:(request,send)=>send(verified({filesDone:1}))},{registrationFails:true,getRegistration:null}]){
    const h=harness(options);await h.ui.open();assert.ok(h.current().panel.innerHTML.includes('Offline save needs attention'));assert.ok(!h.current().panel.innerHTML.includes('Saved files verified'));h.current().remove();
  }
  const quiet=harness({statusTimeoutMs:20});await quiet.ui.open();assert.ok(quiet.current().panel.innerHTML.includes('did not confirm its status'));quiet.current().remove();
});

test('worker save errors keep the dialog open with a retry and do not overwrite its verified cache record',async()=>{
  const values=new Map([['blocklab-offline:'+baseUrl,JSON.stringify({scope:baseUrl,cacheId:'previous',testedAt:'yesterday'})]]),h=harness({values,reply:(request,send)=>send(request.type==='OFFLINE_STATUS'?{type:'offline-status',ready:false,complete:false}:{type:'offline-error',message:'Storage is full.'})});
  await h.ui.open();h.click('save');await settle();assert.equal(h.current().isConnected,true);assert.ok(h.current().panel.innerHTML.includes('Storage is full.'));assert.ok(!h.current().panel.innerHTML.includes('Saved files verified'));assert.equal(JSON.parse([...values.values()][0]).cacheId,'previous');h.current().remove();
});
