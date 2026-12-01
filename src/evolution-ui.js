const clone=value=>structuredClone(value);
const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export const QUICK_WEIGHTS=Object.freeze({height:20,width:10,stacking:20,shapeVariety:15,symmetry:5,novelty:20,stability:10});
export const QUICK_PRESETS=Object.freeze({
  balanced:QUICK_WEIGHTS,
  tall:Object.freeze({height:45,width:3,stacking:25,shapeVariety:8,symmetry:4,novelty:5,stability:10}),
  wide:Object.freeze({height:3,width:45,stacking:8,shapeVariety:12,symmetry:7,novelty:15,stability:10}),
  surprise:Object.freeze({height:10,width:10,stacking:10,shapeVariety:25,symmetry:0,novelty:35,stability:10})
});
const preferences=[['height','Height'],['width','Width'],['stacking','Stacked layers'],['shapeVariety','Mix of shapes'],['symmetry','Symmetry'],['novelty','Different layouts'],['stability','Steadiness']];
const defaults={count:25,targetResults:3,repeatSeed:false,seed:42,effort:'quick'};
function freshSeed(){const values=new Uint32Array(1);if(globalThis.crypto?.getRandomValues){globalThis.crypto.getRandomValues(values);return values[0]}return Math.floor(Math.random()*4294967296);}
function configWithDefaults(config={}){return {...defaults,...clone(config),weights:{...QUICK_WEIGHTS,...clone(config.weights||{})}};}
/** Save valid preferences while incomplete form edits remain visible in the UI. */
export function quickConfigForPersistence(draft={},lastValid={}){
  const source=draft&&typeof draft==='object'&&!Array.isArray(draft)?draft:{},previous=lastValid&&typeof lastValid==='object'&&!Array.isArray(lastValid)?lastValid:{},saved={};
  const integer=(value,min,max)=>Number.isInteger(value)&&value>=min&&value<=max;
  const rules={count:v=>integer(v,1,1000),targetResults:v=>integer(v,1,50),seed:v=>integer(v,0,4294967295),repeatSeed:v=>typeof v==='boolean',effort:v=>['quick','balanced','thorough'].includes(v)};
  for(const [key,valid]of Object.entries(rules))saved[key]=valid(source[key])?source[key]:valid(previous[key])?previous[key]:defaults[key];
  saved.weights=Object.fromEntries(Object.keys(QUICK_WEIGHTS).map(key=>[key,integer(source.weights?.[key],0,100)?source.weights[key]:integer(previous.weights?.[key],0,100)?previous.weights[key]:QUICK_WEIGHTS[key]]));
  const optional={population:[4,64,true],generations:[1,50,true],physicsBudget:[1,100,true],maxHeightMm:[Number.MIN_VALUE,10000],maxWidthMm:[Number.MIN_VALUE,10000],maxDepthMm:[Number.MIN_VALUE,10000],mutationRate:[0,1],crossoverRate:[0,1]};
  for(const [key,[min,max,whole]]of Object.entries(optional)){
    const valid=value=>Number.isFinite(value)&&value>=min&&value<=max&&(!whole||Number.isInteger(value));
    if(valid(source[key]))saved[key]=source[key];else if(valid(previous[key]))saved[key]=previous[key];
  }
  return saved;
}
function number(value,fallback='—'){return Number.isFinite(value)?new Intl.NumberFormat('en',{maximumFractionDigits:0}).format(value):fallback;}
function preferencePreset(weights){return Object.keys(QUICK_PRESETS).find(key=>preferences.every(([name])=>weights[name]===QUICK_PRESETS[key][name]))||null;}

/** A separate brief: no writes to state.config, inventory or placed pieces. */
export function createEvolutionUI({state,onGenerate=()=>{},onChange=()=>{},getPool=()=>[],toast=()=>{},randomSeed=freshSeed}){
  state.quickConfig=configWithDefaults(state.quickConfig||{});
  state.quickSavedConfig=quickConfigForPersistence(state.quickConfig,state.quickSavedConfig);
  const config=()=>state.quickConfig;
  function poolInfo(){
    try{const pool=getPool();if(!Array.isArray(pool))return {total:0,error:'Open inventory to choose the pieces available for this search.'};return {total:pool.reduce((total,type)=>total+(Number.isFinite(type.quantity)?type.quantity:0),0),error:null};}
    catch(error){return {total:0,error:error.message};}
  }
  function errors(){
    const c=config(),pool=poolInfo(),issues=[];
    if(!Number.isInteger(c.count)||c.count<1||c.count>1000)issues.push('Enter a whole piece count between 1 and 1,000.');
    else if(c.count>pool.total)issues.push(`Requested ${c.count} pieces; ${pool.total} are available. Choose a smaller count or update inventory.`);
    if(!Number.isInteger(c.targetResults)||c.targetResults<1||c.targetResults>50)issues.push('Request between 1 and 50 different builds.');
    if(!['quick','balanced','thorough'].includes(c.effort))issues.push('Choose Quick, Balanced or Thorough effort.');
    if(preferences.some(([key])=>!Number.isInteger(c.weights[key])||c.weights[key]<0||c.weights[key]>100))issues.push('Preference weights must be whole numbers from 0 to 100.');
    if(c.repeatSeed&&(!Number.isInteger(c.seed)||c.seed<0||c.seed>4294967295))issues.push('Use a whole seed from 0 to 4,294,967,295.');
    if(pool.error)issues.unshift(pool.error);
    return issues;
  }
  function notify(){onChange(clone(config()));}
  function captureOpen(root){if(!root?.querySelector)return;state.quickUi={...(state.quickUi||{}),preferencesOpen:!!root.querySelector('[data-quick-preferences]')?.open,advancedOpen:!!root.querySelector('[data-quick-advanced]')?.open};}
  function sync(root){
    if(!root?.querySelectorAll)return;
    const c=config();
    for(const input of root.querySelectorAll('[data-quick-field]')){
      const key=input.dataset.quickField;if(input.type==='checkbox')input.checked=!!c[key];else if(input!==globalThis.document?.activeElement)input.value=c[key]??'';
      if(key==='seed')input.disabled=!c.repeatSeed;
    }
    for(const [key]of preferences){
      const value=c.weights[key],valid=Number.isInteger(value)&&value>=0&&value<=100;
      for(const input of root.querySelectorAll(`[data-quick-weight="${key}"]`)){
        if(input!==globalThis.document?.activeElement&&(input.type!=='range'||valid))input.value=value??'';
        if(input.type==='range')input.setAttribute('aria-valuetext',valid?`${value} out of 100`:'Enter a value from 0 to 100');
      }
      for(const output of root.querySelectorAll(`[data-quick-weight-value="${key}"]`))output.textContent=valid?String(value):'—';
    }
    const preset=preferencePreset(c.weights);
    for(const button of root.querySelectorAll('[data-quick-preset]'))button.setAttribute('aria-pressed',String(button.dataset.quickPreset===preset));
    const issues=errors(),feedback=root.querySelector('[data-quick-feedback]');
    if(feedback){feedback.textContent=issues.join(' ');feedback.hidden=!issues.length;}
    for(const button of root.querySelectorAll('[data-action="quick-generate"]'))button.disabled=!!state.busy||issues.length>0;
  }
  function handleChange(target){
    const field=target?.dataset?.quickField,weight=target?.dataset?.quickWeight;
    if(!field&&!weight)return false;
    captureOpen(target.closest?.('[data-quick-ui]'));
    const c=config();
    if(weight&&preferences.some(([key])=>key===weight))c.weights[weight]=target.value===''?null:Number(target.value);
    else if(field&&Object.hasOwn(defaults,field))c[field]=field==='repeatSeed'?!!target.checked:field==='effort'?target.value:target.value===''?null:Number(target.value);
    else return false;
    sync(target.closest?.('[data-quick-ui]'));notify();return true;
  }
  function handleClick(target){
    const button=target?.closest?.('[data-quick-action], [data-action="quick-generate"]')||target;
    captureOpen(button?.closest?.('[data-quick-ui]')||globalThis.document?.querySelector?.('[data-quick-ui]'));
    const action=button?.dataset?.quickAction||(button?.dataset?.action==='quick-generate'?'generate':null);
    if(!action)return false;
    const c=config();
    if(action==='preset'){
      const preset=button.dataset.quickPreset;if(!Object.hasOwn(QUICK_PRESETS,preset))return false;
      c.weights=clone(QUICK_PRESETS[preset]);sync(button.closest?.('[data-quick-ui]'));notify();return true;
    }
    if(action==='size'){
      const count=Number(button.dataset.quickCount);if(![25,50].includes(count))return false;
      c.count=count;sync(button.closest?.('[data-quick-ui]'));notify();return true;
    }
    if(action==='generate'){
      if(state.busy){toast('A search is already running. Pause or cancel it before starting another.');return true;}
      const issues=errors();if(issues.length){sync(button.closest?.('[data-quick-ui]'));toast(issues.join(' '));return true;}
      if(!c.repeatSeed)c.seed=Number(randomSeed())>>>0;
      const request=clone(c);sync(button.closest?.('[data-quick-ui]'));notify();onGenerate(request);return true;
    }
    return false;
  }
  function renderProgress(stats=state.quickStats){
    if(!stats)return '<p class="quick-empty">Your builds will appear as they pass the checks.</p>';
    const running=state.quickRunConfig||config(),generation=stats.generation,limit=stats.generations,score=typeof stats.bestScore==='object'?stats.bestScore?.value:stats.bestScore;
    const oldCounts=!!(stats.historical||stats.stale||stats.error);
    const completedPartial=stats.complete&&stats.partial&&!stats.cancelled;
    const label=stats.error?'Search interrupted':stats.stale?'Search settings changed':stats.historical?'Previous search':stats.cancelled?'Stopped · partial results':completedPartial?'Search limit reached · partial results':stats.complete?'Search budget finished':stats.pauseRequested?'Pause requested':'Exploring · partial results';
    const phase=oldCounts||stats.cancelled?'':stats.complete?'Finished':({planning:'Exploring and improving shapes',screening:'Reviewing promising builds',physics:'Checking complete builds'}[stats.phase]||'');
    const metrics=[['Generation',Number.isFinite(generation)?`${number(generation)}${Number.isFinite(limit)?' / '+number(limit):''}`:'—'],['Candidates',number(stats.candidates??stats.generated)],['Checked',number(stats.physicalChecks)],[oldCounts?'Previously accepted':'Accepted',`${number(stats.accepted, '0')} / ${running.targetResults}`]];
    const note=oldCounts?`${stats.error?'The search stopped before it finished. ':stats.stale?'Available pieces or physical settings changed. ':''}These counts are history from a previous search. Current gallery validation determines which builds are accepted.`:completedPartial?`${number(stats.accepted,'0')} of ${running.targetResults} builds passed. Completed builds are kept; try another seed or more effort.`:`${stats.cancelled?'Completed builds are kept.':'The best builds found within this search budget are kept.'} Each build still needs to pass every required check.`;
    return `<section class="quick-progress-card" aria-label="Build search progress"><div class="quick-progress-heading"><h3>${label}</h3><span class="quick-progress-dot ${oldCounts||stats.complete||stats.cancelled||stats.pauseRequested?'quiet':''}" aria-hidden="true"></span></div>${phase?`<p class="note quick-phase">${esc(phase)}${stats.pauseRequested&&!stats.complete?' · The current check will finish before pausing.':''}</p>`:''}<div class="quick-progress-metrics">${metrics.map(([key,value])=>`<div><small>${key}</small><strong>${esc(value)}</strong></div>`).join('')}</div><div class="quick-best"><span>Best preference score</span><strong>${Number.isFinite(score)?score.toFixed(3):'—'}</strong></div><p class="note">${esc(note)}</p></section>`;
  }
  function render(){
    const c=config(),pool=poolInfo(),issues=errors(),preset=preferencePreset(c.weights);
    return `<div class="quick-create" data-quick-ui><section class="quick-intro"><div class="quick-kicker">A fresh build, your way</div><h2>What shall we build?</h2><p>We’ll choose available pieces, try different layouts and keep the best matches.</p><span class="quick-stock">${number(pool.total)} pieces available</span></section><section class="quick-main-fields"><div class="quick-number-fields"><label for="quick-piece-count">Pieces per build<input id="quick-piece-count" data-quick-field="count" type="number" min="1" max="1000" step="1" inputmode="numeric" value="${esc(c.count)}" aria-describedby="quick-count-note"></label><label for="quick-build-count">Different builds<input id="quick-build-count" data-quick-field="targetResults" type="number" min="1" max="50" step="1" inputmode="numeric" value="${esc(c.targetResults)}"></label></div><div class="quick-sizes" aria-label="Piece count presets"><button data-quick-action="size" data-quick-count="25" type="button">25 pieces</button><button data-quick-action="size" data-quick-count="50" type="button">50 pieces</button></div><p id="quick-count-note" class="note">Each option is a separate alternative using the available set. Build them separately.</p></section><details class="quick-details" data-quick-preferences ${state.quickUi?.preferencesOpen?'open':''}><summary><span>Shape preferences</span><small>Optional</small></summary><div class="quick-details-content"><p>Higher weights nudge the search toward those qualities; every build must still pass the same physical checks.</p><div class="quick-presets" aria-label="Shape preference presets">${[['balanced','Balanced'],['tall','Tall'],['wide','Wide'],['surprise','Surprise me']].map(([key,label])=>`<button type="button" data-quick-action="preset" data-quick-preset="${key}" aria-pressed="${preset===key}">${label}</button>`).join('')}</div><div class="quick-weight-list">${preferences.map(([key,label])=>`<div class="quick-weight"><div class="quick-weight-heading"><label for="quick-weight-${key}">${label}</label><output for="quick-weight-${key}" data-quick-weight-value="${key}">${esc(c.weights[key]??'—')}</output></div><div class="quick-weight-controls"><input id="quick-weight-${key}" data-quick-weight="${key}" type="range" min="0" max="100" step="1" value="${esc(c.weights[key])}" aria-label="${label} weight" aria-valuetext="${esc(c.weights[key])} out of 100"><input data-quick-weight="${key}" class="quick-weight-number" type="number" min="0" max="100" step="1" value="${esc(c.weights[key])}" aria-label="${label} weight from 0 to 100"></div></div>`).join('')}</div></div></details><details class="quick-details" data-quick-advanced ${state.quickUi?.advancedOpen?'open':''}><summary><span>Search options</span><small>Optional</small></summary><div class="quick-details-content"><label for="quick-effort">Search effort<select id="quick-effort" data-quick-field="effort">${[['quick','Quick'],['balanced','Balanced'],['thorough','Thorough']].map(([key,label])=>`<option value="${key}" ${c.effort===key?'selected':''}>${label}</option>`).join('')}</select></label><p class="note">More effort explores more possibilities. Larger builds and higher effort can take several minutes. Results are the best found within the selected budget.</p><label class="quick-repeat"><input data-quick-field="repeatSeed" type="checkbox" ${c.repeatSeed?'checked':''}> Repeat seed</label><label for="quick-seed">Search seed<input id="quick-seed" data-quick-field="seed" type="number" min="0" max="4294967295" step="1" value="${esc(c.seed)}" ${c.repeatSeed?'':'disabled'}></label><p class="note">A new seed is chosen each run. Turn on Repeat seed to reproduce a search.</p></div></details><div class="quick-launch"><p class="quick-feedback" data-quick-feedback role="status" ${issues.length?'':'hidden'}>${esc(issues.join(' '))}</p><button class="primary quick-generate" type="button" data-action="quick-generate" ${state.busy||issues.length?'disabled':''}>Create different builds <span aria-hidden="true">↗</span></button><p class="note">Piece choices and layouts are randomized automatically. Only builds that pass all required checks are accepted.</p></div><div id="quick-progress" aria-live="polite">${renderProgress()}</div></div>`;
  }
  return {render,handleChange,handleClick,renderProgress,getConfig:()=>clone(config()),validationErrors:errors};
}
