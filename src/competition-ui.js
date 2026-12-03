import {competitionPreflight,competitionReadiness} from './competition.js';
import {INVENTORY_COLORS,inventoryCheck} from './inventory.js';

const clone=value=>structuredClone(value);
const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const defaults=Object.freeze({opponents:1,mode:'symmetry',count:25,effort:'quick',seed:42,repeatSeed:false});
const number=value=>Number.isFinite(value)?new Intl.NumberFormat('en',{maximumFractionDigits:0}).format(value):'—';
const modeLabel=mode=>mode==='symmetry'?'Same build':'Different builds';
const title=value=>String(value).charAt(0).toUpperCase()+String(value).slice(1);
function freshSeed(){const values=new Uint32Array(1);if(globalThis.crypto?.getRandomValues){globalThis.crypto.getRandomValues(values);return values[0]}return Math.floor(Math.random()*4294967296);}

/** A match shares one physical set; it never changes the other generation briefs. */
export function createCompetitionUI({state,onGenerate=()=>{},onOpenPlayer=()=>false,onChange=()=>{},getCatalog=()=>state.catalog||[],getPool=getCatalog,getSettings=()=>state.settings,toast=()=>{},onExport,randomSeed=freshSeed}){
  state.competitionConfig={...defaults,...clone(state.competitionConfig||{})};
  let opening=false;
  const config=()=>state.competitionConfig;
  function preflight(){
    try{return competitionPreflight(clone(config()),getPool())}
    catch(error){return {passed:false,errors:[error.message||'Current inventory could not be checked.'],totalPlayers:Number.isInteger(config().opponents)?config().opponents+1:null,totalRequested:null,originalTotal:100,availableTotal:null,maxPiecesPerPlayer:null,pool:[],playerPool:[]};}
  }
  function errors(){
    const check=preflight(),issues=[...(check.errors||[])],c=config();
    if(!check.passed&&!issues.length)issues.push('This exact match does not fit the current inventory.');
    if(!Number.isInteger(c.opponents)||c.opponents<1||c.opponents>19)issues.push('Enter between 1 and 19 opponents.');
    if(!Number.isInteger(c.count)||c.count<1||c.count>1000)issues.push('Enter a whole piece count between 1 and 1,000.');
    if(!['symmetry','non-symmetry'].includes(c.mode))issues.push('Choose Same build or Different builds.');
    if(!['quick','balanced','thorough'].includes(c.effort))issues.push('Choose Quick, Balanced or Thorough effort.');
    if(typeof c.repeatSeed!=='boolean')issues.push('Choose whether to repeat the search seed.');
    if(c.repeatSeed&&(!Number.isInteger(c.seed)||c.seed<0||c.seed>4294967295))issues.push('Use a whole seed from 0 to 4,294,967,295.');
    return [...new Set(issues)];
  }
  function matchReadiness(match=state.competitionMatch){
    if(!match||match.locallyVerified!==true||match.historical||match.historicalOnly||match.imported||match.stale||match.partial||match.cancelled)return {passed:false,errors:['The complete match needs current local validation.']};
    try{return competitionReadiness(match,getPool(),getSettings())}
    catch(error){return {passed:false,errors:[error.message||'The match could not be checked against current settings.']};}
  }
  const notify=()=>onChange(clone(config()));
  function rememberOpen(root){if(root?.querySelector)state.competitionUi={...(state.competitionUi||{}),optionsOpen:!!root.querySelector('[data-competition-options]')?.open};}
  function sync(root){
    if(!root?.querySelectorAll)return;
    const c=config();
    for(const input of root.querySelectorAll('[data-competition-field]')){
      const key=input.dataset.competitionField;
      if(input.type==='checkbox')input.checked=!!c[key];
      else if(input.type==='radio')input.checked=input.value===c[key];
      else if(input!==globalThis.document?.activeElement)input.value=c[key]??'';
      if(key==='seed')input.disabled=!c.repeatSeed;
    }
    const pool=preflight(),issues=errors();
    const total=root.querySelector('[data-competition-total-players]');if(total)total.textContent=Number.isInteger(c.opponents)?`You + ${number(c.opponents)} ${c.opponents===1?'opponent':'opponents'} = ${number(c.opponents+1)} players`:'Enter the number of opponents.';
    const stock=root.querySelector('[data-competition-stock]');if(stock)stock.innerHTML=renderStock(pool);
    const feedback=root.querySelector('[data-competition-feedback]');if(feedback){feedback.textContent=issues.join(' ');feedback.hidden=!issues.length;}
    for(const button of root.querySelectorAll('[data-competition-action="generate"]'))button.disabled=!!state.busy||opening||issues.length>0;
    for(const button of root.querySelectorAll('[data-competition-action="open"]'))button.disabled=!!state.busy||opening||!matchReadiness().passed;
  }
  function handleChange(target){
    const field=target?.dataset?.competitionField;if(!Object.hasOwn(defaults,field))return false;
    if(target.type==='radio'&&!target.checked)return true;
    const c=config();c[field]=field==='repeatSeed'?!!target.checked:['mode','effort'].includes(field)?target.value:target.value===''?null:Number(target.value);
    const root=target.closest?.('[data-competition-ui]');rememberOpen(root);sync(root);notify();return true;
  }
  function handleClick(target){
    const button=target?.closest?.('[data-competition-action]')||target,action=button?.dataset?.competitionAction;if(!action)return false;
    const root=button.closest?.('[data-competition-ui]');rememberOpen(root);
    if(action==='generate'){
      if(state.busy||opening){toast('Another action is running. Finish or cancel it before creating a match.');return true;}
      const issues=errors();if(issues.length){sync(root);toast(issues.join(' '));return true;}
      if(!config().repeatSeed)config().seed=Number(randomSeed())>>>0;
      const request=clone(config());sync(root);notify();onGenerate(request);return true;
    }
    if(action==='open'){
      const match=state.competitionMatch,index=Number(button.dataset.competitionPlayer),player=match?.players?.[index],ready=matchReadiness(match);
      if(state.busy||opening){toast('Finish or cancel the current action before opening a player build.');return true;}
      if(!player||!Number.isInteger(index)||index<0||!ready.passed){toast('This complete match needs current validation before its builds can be opened.');sync(root);return true;}
      opening=true;sync(root);
      Promise.resolve().then(()=>{
        if(state.competitionMatch!==match||state.busy||!matchReadiness(match).passed){toast('The match or available stock changed. Check the complete match before opening it.');return false;}
        return onOpenPlayer(player,index,match);
      }).catch(error=>toast(error.message||'The player build could not be opened.')).finally(()=>{
        opening=false;
        // Opening a build can replace the entire sidebar. Restore the mounted
        // controls and readiness label, rather than only the detached click root.
        const mounted=globalThis.document?.querySelector?.('[data-competition-ui]')||root;
        if(mounted?.isConnected===false)return;
        sync(mounted);
        const results=mounted?.querySelector?.('#competition-results');if(results)results.innerHTML=renderMatch();
      });
      return true;
    }
    if(action==='export'&&typeof onExport==='function'){
      if(!state.competitionMatch){toast('Create a match before exporting it.');return true;}
      try{onExport(clone(state.competitionMatch))}catch(error){toast(error.message||'The match could not be exported.');}return true;
    }
    return false;
  }
  function stockCells(pool){
    const catalog=Array.isArray(pool)?pool:[],rows=catalog.filter(type=>type.quantity>0||Object.values(type.colorEnabled||{}).some(value=>value>0));
    if(!rows.length)return '<p class="competition-note">No enabled pieces are available.</p>';
    return `<div class="competition-table-scroll"><table class="competition-parts"><thead><tr><th scope="col">Part</th>${INVENTORY_COLORS.map(color=>`<th scope="col">${title(color)}</th>`).join('')}</tr></thead><tbody>${rows.map(type=>`<tr><th scope="row" title="${esc(type.name||type.id)}">${esc(type.id)}</th>${INVENTORY_COLORS.map(color=>`<td>${number(type.enabled===false?0:type.colorEnabled?.[color]??type.colorInventory?.[color]??0)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
  }
  function renderStock(pool){
    const c=config(),requested=pool.totalRequested,available=pool.availableTotal,remaining=Number.isFinite(requested)&&Number.isFinite(available)?available-requested:null;
    return `<section class="competition-stock ${pool.passed?'available':'blocked'}" aria-label="Shared physical inventory"><h3>One shared physical set</h3><p>${number(pool.originalTotal??100)} physical pieces in the original set. Enabled pieces and existing reservations determine what is available.</p><dl class="competition-stock-totals"><div><dt>Needed</dt><dd>${number(requested)}</dd></div><div><dt>Available</dt><dd>${number(available)}</dd></div><div><dt>${remaining<0?'Short by':'Remaining'}</dt><dd>${number(remaining<0?-remaining:remaining)}</dd></div></dl><p class="competition-note">${c.mode==='symmetry'?'Each part and color must be available once for every player.':'All player builds together must fit the same part and color stock.'} Current capacity: ${number(pool.maxPiecesPerPlayer)} pieces per player. Your requested count is never reduced automatically.</p><details class="competition-stock-details"><summary>${c.mode==='symmetry'?'Parts and colors available to each player':'Parts and colors available to the whole match'}</summary>${stockCells(c.mode==='symmetry'?pool.playerPool:pool.pool)}</details></section>`;
  }
  function renderProgress(stats=state.competitionStats){
    if(!stats)return '<p class="competition-note">The full match appears after every player and the shared stock pass the checks.</p>';
    const run=state.competitionRunConfig||state.competitionMatch?.config||config(),total=stats.totalPlayers??(Number.isInteger(run.opponents)?run.opponents+1:null),completed=stats.completedPlayers??0;
    const previous=stats.historical||stats.stale||stats.error;
    const finished=stats.finished===true||stats.complete===true,incomplete=finished&&(stats.partial===true||stats.phase==='partial'||Number.isFinite(total)&&completed<total);
    const label=stats.error?'Match search interrupted':stats.stale?'Match settings changed':stats.historical?'Previous match search':stats.cancelled?'Stopped · incomplete match':incomplete?'Search limit reached · incomplete match':finished?'Match search finished':stats.pauseRequested?'Pause requested':'Creating the full match';
    const phases={preflight:'Checking the shared pieces',planning:'Exploring player builds',searching:'Exploring player builds',screening:'Reviewing promising layouts',physics:'Checking complete builds',allocation:'Checking the shared pieces',complete:'Finished'};
    const phase=previous?'':finished?'Finished':phases[stats.candidatePhase]||phases[stats.phase]||phases[stats.stage]||'';
    return `<section class="competition-progress-card" aria-label="Competitive search progress"><h3>${esc(label)}</h3>${phase?`<p class="competition-note">${phase}${stats.pauseRequested&&!finished?' · The current check will finish before pausing.':''}</p>`:''}<dl class="competition-progress-metrics"><div><dt>${previous?'Previously checked players':'Players checked'}</dt><dd>${number(completed)} / ${number(total)}</dd></div><div><dt>Build checks</dt><dd>${number(stats.physicalChecks??stats.checked)}</dd></div></dl><p class="competition-note">${previous?'These counts are history. Only a complete match validated with the current inventory and settings can be ready.':incomplete?`${number(completed)} of ${number(total)} players completed. The match is incomplete; try another seed or more effort.`:'All players share one physical set. An individual result does not make the full match ready.'}</p></section>`;
  }
  function playerBOM(player){
    const counts=new Map();for(const part of player.instances||[]){const key=`${part.type}\u0000${part.color}`;counts.set(key,(counts.get(key)||0)+1)}
    if(!counts.size)return '<p class="competition-note">No parts recorded.</p>';
    return `<table class="competition-parts"><thead><tr><th scope="col">Part</th><th scope="col">Color</th><th scope="col">Count</th></tr></thead><tbody>${[...counts].sort(([a],[b])=>a.localeCompare(b)).map(([key,count])=>{const [type,color]=key.split('\u0000');return `<tr><th scope="row">${esc(type)}</th><td>${esc(title(color))}</td><td>${number(count)}</td></tr>`}).join('')}</tbody></table>`;
  }
  function renderMatch(match=state.competitionMatch){
    if(!match)return '';
    const readiness=matchReadiness(match),ready=readiness.passed&&!state.busy&&!opening,players=Array.isArray(match.players)?match.players:[],c=match.config||{},total=Number.isInteger(c.opponents)?c.opponents+1:players.length;
    const historical=match.historical||match.historicalOnly||match.imported;
    const label=historical?'Saved match · validation required':match.stale?'Match needs revalidation':match.cancelled?'Stopped · incomplete match':match.partial?'Incomplete match':ready?'Ready for all players':state.busy&&readiness.passed?'Previous complete match':'Match needs validation';
    const joint=match.jointInventory,used=joint?.used?.totalPieces??players.reduce((sum,player)=>sum+(player.instances?.length||0),0);
    let available;try{available=competitionPreflight({...defaults,...c},getPool()).availableTotal}catch{}
    const remaining=Number.isFinite(available)?available-used:null;
    return `<section class="competition-match" aria-label="Player builds"><header class="competition-match-heading"><h3>${esc(label)}</h3>${typeof onExport==='function'?'<button type="button" data-competition-action="export">Export match JSON</button>':''}</header><p class="competition-note">${number(total)} players · ${esc(modeLabel(c.mode))} · ${number(c.count)} pieces per player${Number.isInteger(c.seed)?` · Seed ${number(c.seed)}`:''}</p><p class="competition-joint">${number(used)} pieces assigned from the same ${number(available)} available · ${remaining<0?`${number(-remaining)} over stock`:`${number(remaining)} remaining`}</p><p class="competition-note">${historical?'Recorded evidence is retained as history. It is not current local acceptance.':ready?'Every player build and the joint part/color allocation passed with the current settings.':esc(match.reason||readiness.errors?.[0]||'Every player and the shared physical stock must pass before this match is ready.')}</p><div class="competition-players">${players.map((player,index)=>{
      let availability;try{availability=inventoryCheck(player.instances||[],getPool())}catch{availability={passed:false}}
      return `<article class="competition-player"><h4>${index===0?'You':`Opponent ${number(index)}`}</h4><p class="competition-player-name">${esc(player.name||`Player ${index+1}`)}</p><div class="competition-player-facts"><strong>${number(player.instances?.length||0)} pieces</strong><span>${availability.passed?'Parts available in the shared pool':'Parts unavailable in the current pool'}</span></div><details><summary>Parts for this player</summary>${playerBOM(player)}</details><button type="button" data-competition-action="open" data-competition-player="${index}" ${ready?'':'disabled'}>Open in workspace</button></article>`;
    }).join('')}</div></section>`;
  }
  function render(){
    const c=config(),pool=preflight(),issues=errors(),total=Number.isInteger(c.opponents)?c.opponents+1:null;
    return `<div class="competition-create" data-competition-ui><section class="competition-intro"><h2>Build a fair match</h2><p>Choose how many people play and give every player the same exact number of pieces from one shared set.</p></section><section class="competition-main-fields"><div class="competition-number-fields"><label for="competition-opponents">Opponents<input id="competition-opponents" data-competition-field="opponents" type="number" min="1" max="19" step="1" inputmode="numeric" value="${esc(c.opponents)}" aria-describedby="competition-total-players"></label><label for="competition-count">Pieces per player<input id="competition-count" data-competition-field="count" type="number" min="1" max="1000" step="1" inputmode="numeric" value="${esc(c.count)}"></label></div><p class="competition-players-note" id="competition-total-players" data-competition-total-players>${Number.isInteger(c.opponents)?`You + ${number(c.opponents)} ${c.opponents===1?'opponent':'opponents'} = ${number(total)} players`:'Enter the number of opponents.'}</p><fieldset class="competition-modes"><legend>How should player builds match?</legend><div>${[['symmetry','Symmetry','Same build'],['non-symmetry','Non-symmetry','Different builds']].map(([key,label,description])=>`<label><input type="radio" name="competition-mode" data-competition-field="mode" value="${key}" ${c.mode===key?'checked':''}><span><strong>${label}</strong><small>${description}</small></span></label>`).join('')}</div><p class="competition-note">Symmetry means all players receive identical geometry and colors. Non-symmetry gives each player different geometry with the same piece count. These choices compare players; they do not require a mirrored shape.</p></fieldset></section><div data-competition-stock>${renderStock(pool)}</div><details class="competition-options" data-competition-options ${state.competitionUi?.optionsOpen?'open':''}><summary>Search options <span>Optional</span></summary><div><label for="competition-effort">Search effort<select id="competition-effort" data-competition-field="effort">${[['quick','Quick'],['balanced','Balanced'],['thorough','Thorough']].map(([key,label])=>`<option value="${key}" ${c.effort===key?'selected':''}>${label}</option>`).join('')}</select></label><p class="competition-note">More effort tries more possibilities. Larger matches can take several minutes; a limited search may finish without a complete match.</p><label class="competition-repeat"><input data-competition-field="repeatSeed" type="checkbox" ${c.repeatSeed?'checked':''}> Repeat seed</label><label for="competition-seed">Search seed<input id="competition-seed" data-competition-field="seed" type="number" min="0" max="4294967295" step="1" inputmode="numeric" value="${esc(c.seed)}" ${c.repeatSeed?'':'disabled'}></label><p class="competition-note">A fresh seed is chosen each run unless Repeat seed is enabled.</p></div></details><div class="competition-launch"><p class="competition-feedback" data-competition-feedback role="status" ${issues.length?'':'hidden'}>${esc(issues.join(' '))}</p><button class="primary" type="button" data-competition-action="generate" ${state.busy||opening||issues.length?'disabled':''}>Create player builds</button><p class="competition-note">All players use the same stock together. No player is assigned a smaller build to make a request fit.</p></div><div id="competition-progress" aria-live="polite">${renderProgress()}</div><div id="competition-results">${renderMatch()}</div></div>`;
  }
  return {render,renderProgress,renderMatch,handleChange,handleClick,getConfig:()=>clone(config()),validationErrors:errors};
}
