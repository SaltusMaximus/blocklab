const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const integer=value=>Number.isSafeInteger(value)&&value>=0;
const byteLabel=value=>Number.isFinite(value)?`${(value/1048576).toFixed(1)} MB`:'Unknown size';
function counts(message){return {filesDone:message.filesDone??message.completed,filesTotal:message.filesTotal??message.total,bytesDone:message.bytesDone??message.bytes,bytesTotal:message.bytesTotal??message.totalBytes};}

/** A saved preference or an active worker alone is not proof of a complete cache. */
export function completeOfflineStatus(message,scope){
  if(!message||message.complete!==true||!['offline-ready','offline-status'].includes(message.type)||message.type==='offline-status'&&message.ready!==true)return false;
  const c=counts(message),id=message.cacheId??message.buildId;
  if(!Object.values(c).every(integer)||c.filesTotal<1||c.bytesTotal<1||c.filesDone!==c.filesTotal||c.bytesDone!==c.bytesTotal||typeof id!=='string'||!id)return false;
  try{return new URL(message.scope).href===new URL(scope).href}catch{return false}
}

export function createOfflineUI({modal,toast=()=>{},onBackup=()=>{},baseUrl,serviceWorker=globalThis.navigator?.serviceWorker,storageManager=globalThis.navigator?.storage,localStorage,secureContext=globalThis.isSecureContext,platform=globalThis.navigator,matchMedia=globalThis.matchMedia,Channel=globalThis.MessageChannel,statusTimeoutMs=15000,saveTimeoutMs=120000,activationTimeoutMs=20000}){
  const base=new URL(baseUrl??'./',globalThis.location?.href??import.meta.url);if(!base.pathname.endsWith('/'))base.pathname+='/';
  let recordStorage=localStorage;if(recordStorage===undefined){try{recordStorage=globalThis.localStorage}catch{}}
  const recordKey='blocklab-offline:'+base.href,state={mode:'idle',busy:false,ready:false,error:'',filesDone:0,filesTotal:0,bytesDone:0,bytesTotal:0,cacheId:null,confirmed:false,persistent:null,updateAvailable:false};
  let dialog,root,sequence=0;
  const connected=()=>!!dialog&&dialog.isConnected!==false;
  const standalone=()=>platform?.standalone===true||!!matchMedia?.('(display-mode: standalone)')?.matches;
  const appleMobile=()=>/iPhone|iPad|iPod/i.test(platform?.userAgent||'')||platform?.platform==='MacIntel'&&platform?.maxTouchPoints>1;
  function stored(){try{const value=JSON.parse(recordStorage?.getItem(recordKey)||'null');return value&&typeof value==='object'?value:null}catch{return null}}
  function remember(){try{recordStorage?.setItem(recordKey,JSON.stringify({scope:base.href,cacheId:state.cacheId,verifiedAt:new Date().toISOString(),testedAt:state.confirmed?stored()?.testedAt||new Date().toISOString():null}))}catch{}}
  function installInstructions(){return `<section class="offline-install"><h3>On iPhone: install first, then save</h3><ol><li>Open this page in Safari, tap Share, then Add to Home Screen. Keep Open as Web App enabled if offered.</li><li>Launch BlockLab from its new Home Screen icon.</li><li>Open Menu, choose Save for offline use, then save from that Home Screen app.</li></ol><p>Save in the Home Screen app itself. Its storage can differ from the Safari tab.</p></section>`;}
  function render(){
    if(!connected())return;
    const panel=root.querySelector('[data-offline-state]');if(!panel)return;
    const homeRequired=appleMobile()&&!standalone(),supported=secureContext===true&&!!serviceWorker&&typeof Channel==='function';
    const heading=state.mode==='saving'?'Saving app and full library':state.mode==='checking'?'Checking saved files':state.ready?(state.updateAvailable?'An older saved copy is verified':'Saved files verified on this device'):state.mode==='error'?'Offline save needs attention':'This device is not ready for offline use';
    const c=counts(state),hasTotals=integer(c.filesTotal)&&c.filesTotal>0&&integer(c.bytesTotal)&&c.bytesTotal>0,percent=hasTotals?Math.min(100,Math.max(0,100*c.bytesDone/c.bytesTotal)):0;
    panel.innerHTML=`<div class="offline-status ${state.ready?'verified':''}"><h3>${heading}</h3><p>${standalone()?'You are using the Home Screen app.':'You are using a browser tab.'}</p>${homeRequired?'<p class="offline-warning">Install and launch the Home Screen app before saving on this iPhone.</p>':''}${hasTotals?`<p class="offline-counts">${c.filesDone} of ${c.filesTotal} files · ${byteLabel(c.bytesDone)} of ${byteLabel(c.bytesTotal)}</p><p class="offline-counts">${new Intl.NumberFormat('en').format(c.bytesDone)} of ${new Intl.NumberFormat('en').format(c.bytesTotal)} bytes</p><progress max="100" value="${percent}" aria-label="Offline files saved"></progress>`:''}${state.mode==='saving'&&percent===100?'<p>Verifying the saved files. Keep this app open.</p>':''}${state.error?`<p class="offline-error" role="alert">${esc(state.error)}</p>`:''}${state.updateAvailable?'<p>A newer copy is available while online. Saving again updates the complete offline copy.</p>':''}</div><div class="offline-actions"><button type="button" class="primary" data-offline-action="save" ${!supported||homeRequired||state.busy?'disabled':''}>${state.mode==='saving'?'Saving…':'Save for offline use'}</button><button type="button" data-offline-action="check" ${!supported||state.busy?'disabled':''}>Check saved files</button><button type="button" data-offline-action="backup">Export project backup</button></div>${state.ready?`<section class="offline-test"><h3>Test before temporary access is closed</h3><ol><li>Turn on Airplane Mode and turn off Wi-Fi, so the phone cannot reach this server.</li><li>Close BlockLab, then reopen it from the Home Screen icon.</li><li>Open a construction from the library and try a small new build.</li><li>Return here and confirm the test below. Tell the person hosting this setup that the test succeeded before they close public access.</li></ol><button type="button" data-offline-action="tested" ${homeRequired?'disabled':''}>${state.confirmed?'Offline test marked successful':'I tested offline successfully'}</button>${state.confirmed?'<p>You marked the test successful. This is your confirmation; it is not an automatic network test.</p>':''}</section>`:''}<p class="offline-storage-note">Saved web storage can be cleared or evicted. ${state.persistent===true?'This browser granted persistent storage; ':''}Keep exported project JSON backups. If the saved app is removed, temporary access will be needed to install it again.</p>`;
  }
  function waitForActive(registration){
    if(registration.active?.state==='activated'||registration.active&&!registration.active.state)return Promise.resolve(registration.active);
    return new Promise((resolve,reject)=>{
      let timer;const watched=new Set();
      const finish=(error,worker)=>{clearTimeout(timer);registration.removeEventListener?.('updatefound',check);for(const item of watched)item.removeEventListener?.('statechange',check);error?reject(error):resolve(worker)};
      const check=()=>{const active=registration.active;if(active?.state==='activated'||active&&!active.state){finish(null,active);return}const worker=registration.installing||registration.waiting||active;if(worker?.state==='activated'){finish(null,worker);return}if(worker&&!watched.has(worker)){watched.add(worker);worker.addEventListener?.('statechange',check)}};
      timer=setTimeout(()=>finish(Error('The offline worker did not activate. Reopen the app while temporary access is available.')),activationTimeoutMs);registration.addEventListener?.('updatefound',check);check();
    });
  }
  async function worker(){
    if(secureContext!==true)throw Error('Offline saving needs an HTTPS connection. Open the secure installation link.');
    if(!serviceWorker||typeof serviceWorker.register!=='function'||typeof Channel!=='function')throw Error('This browser does not support the required offline features. Use Safari outside Private Browsing and install the Home Screen app.');
    let existing;try{existing=await serviceWorker.getRegistration?.(base.href)}catch{}
    const correct=registration=>registration&&new URL(registration.scope).href===base.href;
    if(correct(existing)&&existing.active){
      // An unavailable server must not prevent checking an existing offline app.
      try{Promise.resolve(serviceWorker.register(new URL('blocklab-sw.js',base).href,{scope:base.pathname,updateViaCache:'none'})).catch(()=>{})}catch{}
      return waitForActive(existing);
    }
    let registration;try{registration=await serviceWorker.register(new URL('blocklab-sw.js',base).href,{scope:base.pathname,updateViaCache:'none'})}catch(error){if(correct(existing)&&existing.active)return waitForActive(existing);throw Error('The offline worker could not be registered. Keep temporary access open and try again.');}
    if(!correct(registration))throw Error('The offline worker has an unexpected application scope.');
    return waitForActive(registration);
  }
  async function exchange(type){
    const active=await worker(),requestId='offline-'+Date.now()+'-'+(++sequence);
    return new Promise((resolve,reject)=>{
      const channel=new Channel();let timer,finished=false;
      const finish=(error,message)=>{if(finished)return;finished=true;clearTimeout(timer);channel.port1.close?.();channel.port2.close?.();error?reject(error):resolve(message)};
      const arm=()=>{clearTimeout(timer);timer=setTimeout(()=>finish(Error(type==='OFFLINE_SAVE'?'Saving stopped responding. Keep the app open and try again; use Check saved files to verify any existing copy.':'The offline worker did not confirm its status. Reload while temporary access is available and try again.')),type==='OFFLINE_SAVE'?saveTimeoutMs:statusTimeoutMs)};
      channel.port1.onmessage=event=>{
        const message=event.data;if(!message||message.requestId&&message.requestId!==requestId)return;arm();
        if(message.type==='offline-progress'){Object.assign(state,counts(message));render();return}
        if(message.type==='offline-error'){finish(Error(message.message||'The offline files could not be saved.'));return}
        if(message.type==='offline-ready'||message.type==='offline-status'){finish(null,message);return}
        finish(Error('This offline worker did not understand the request. Reload while temporary access is available.'));
      };
      channel.port1.start?.();arm();try{active.postMessage({type,requestId},[channel.port2])}catch(error){finish(Error('The offline worker could not receive the request. Reload and try again.'))}
    });
  }
  async function run(type){
    if(state.busy)return;
    if(type==='OFFLINE_SAVE'&&appleMobile()&&!standalone()){state.error='Launch the Home Screen app first, then save the offline copy there.';render();return}
    state.busy=true;state.ready=false;state.error='';state.mode=type==='OFFLINE_SAVE'?'saving':'checking';render();
    try{
      if(type==='OFFLINE_SAVE'){try{state.persistent=await storageManager?.persist?.()}catch{state.persistent=false}}
      const result=await exchange(type);Object.assign(state,counts(result));state.updateAvailable=result.updateAvailable===true;
      if(completeOfflineStatus(result,base.href)){
        state.ready=true;state.mode='ready';state.cacheId=result.cacheId??result.buildId;const previous=stored();state.confirmed=previous?.scope===base.href&&previous.cacheId===state.cacheId&&typeof previous.testedAt==='string';remember();
      }else if(result.type==='offline-status'&&result.ready===false){state.mode='idle';state.confirmed=false;}
      else throw Error('The worker did not verify every required file and byte. This device is not yet ready for offline use.');
    }catch(error){state.mode='error';state.error=error.message||'Offline preparation failed.';state.ready=false;}
    finally{state.busy=false;render();}
  }
  async function open(){
    if(connected())return;
    dialog=modal('Use BlockLab offline','Save the generator and the complete construction library on this device.',`<div class="offline-ui" data-offline-root>${installInstructions()}<div data-offline-state aria-live="polite"></div></div>`);dialog.classList.add('offline-dialog');root=dialog.querySelector('[data-offline-root]');
    if(!root)throw Error('The offline dialog could not be created.');
    root.addEventListener('click',event=>{const button=event.target?.closest?.('[data-offline-action]');if(!button)return;event.stopPropagation();const action=button.dataset.offlineAction;if(action==='save')void run('OFFLINE_SAVE');if(action==='check')void run('OFFLINE_STATUS');if(action==='backup'){try{onBackup()}catch(error){toast(error.message)}}if(action==='tested'&&state.ready&&!state.busy&&(!appleMobile()||standalone())){state.confirmed=true;remember();render();toast('Offline test marked successful. Tell the person hosting this setup before they close temporary access.');}});
    root.addEventListener('keydown',event=>{if(event.key!=='Escape')event.stopPropagation()});render();if(!state.busy)await run('OFFLINE_STATUS');
  }
  return {open};
}
