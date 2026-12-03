import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {DEFAULT_CATALOG} from '../src/catalog.js';
import {createCompetitionUI} from '../src/competition-ui.js';
import {allocateCompetitionPlayers,competitionReadiness} from '../src/competition.js';

const clone=value=>structuredClone(value);
const pool=()=>clone(DEFAULT_CATALOG);
const input=(field,value,options={})=>({dataset:{competitionField:field},value,checked:true,closest(){return null},...options});
const action=(name,extra={})=>({dataset:{competitionAction:name,...extra},closest(selector){return selector.includes('[data-competition-action]')?this:null}});
const settle=()=>new Promise(resolve=>setImmediate(resolve));
const fixture=JSON.parse(readFileSync(new URL('../examples/validated-examples.json',import.meta.url),'utf8'));
function actualMatch(){
  const source=fixture.results[0],match=allocateCompetitionPlayers([{...clone(source),id:'player-one',name:'You'},{...clone(source),id:'player-two',name:'Opponent'}],{opponents:1,mode:'symmetry',count:2,effort:'quick',seed:42},fixture.catalog,fixture.settings);
  assert.equal(match.passed,true,match.reason);assert.equal(competitionReadiness(match,fixture.catalog,fixture.settings).passed,true);return {...match,locallyVerified:true};
}

test('Competitive keeps its own brief and explains player matching rather than mirrored geometry',()=>{
  const state={config:{count:6,category:'bridge'},quickConfig:{count:50,targetResults:3}},before=clone(state),ui=createCompetitionUI({state,getPool:pool});
  assert.deepEqual(ui.getConfig(),{opponents:1,mode:'symmetry',count:25,effort:'quick',seed:42,repeatSeed:false});
  assert.deepEqual(state.config,before.config);assert.deepEqual(state.quickConfig,before.quickConfig);
  const html=ui.render();assert.ok(html.includes('You + 1 opponent = 2 players'));assert.ok(html.includes('Symmetry'));assert.ok(html.includes('Non-symmetry'));assert.ok(html.includes('identical geometry and colors'));assert.ok(html.includes('do not require a mirrored shape'));assert.ok(html.includes('name="competition-mode"'));assert.ok(html.includes('One shared physical set'));
});

test('identical exact fifty-piece builds are blocked by color cells even when the total stock is one hundred',()=>{
  const requests=[],messages=[],state={competitionConfig:{count:50}},ui=createCompetitionUI({state,getPool:pool,onGenerate:request=>requests.push(request),toast:message=>messages.push(message),randomSeed:()=>10});
  assert.ok(ui.validationErrors().length>0);ui.handleClick(action('generate'));assert.equal(requests.length,0);assert.equal(state.competitionConfig.count,50);assert.ok(messages.length>0);
  assert.ok(ui.render().includes('Your requested count is never reduced automatically.'));
  ui.handleChange(input('mode','non-symmetry',{type:'radio'}));assert.deepEqual(ui.validationErrors(),[]);ui.handleClick(action('generate'));
  assert.equal(requests.length,1);assert.equal(requests[0].count,50);assert.equal(requests[0].mode,'non-symmetry');assert.equal(requests[0].opponents,1);
});

test('opponents change the per-cell sharing capacity without silently reducing a valid authored count',()=>{
  const state={competitionConfig:{opponents:2,count:25}},ui=createCompetitionUI({state,getPool:pool});
  assert.ok(ui.validationErrors().length>0);assert.equal(state.competitionConfig.count,25);assert.ok(ui.render().includes('You + 2 opponents = 3 players'));
  ui.handleChange(input('count','23'));assert.deepEqual(ui.validationErrors(),[]);assert.equal(state.competitionConfig.count,23);
});

test('effective enabled pools drive the same-stock summary and exact preflight rather than physical row totals',()=>{
  const catalog=pool();for(const type of catalog)for(const color of Object.keys(type.colorEnabled))type.colorEnabled[color]=0;
  catalog.find(type=>type.id==='P04').colorEnabled.red=4;
  const ui=createCompetitionUI({state:{competitionConfig:{count:3}},getPool:()=>catalog}),html=ui.render();
  assert.ok(ui.validationErrors().length>0);assert.ok(html.includes('100 physical pieces in the original set'));assert.ok(html.includes('<dt>Available</dt><dd>4</dd>'));assert.ok(html.includes('<dt>Short by</dt><dd>2</dd>'));
  ui.handleChange(input('count','2'));assert.deepEqual(ui.validationErrors(),[]);assert.ok(ui.render().includes('<dt>Remaining</dt><dd>0</dd>'));
});

test('fresh seeds produce independent request snapshots while a repeated zero seed is preserved',()=>{
  let seed=60;const requests=[],state={},ui=createCompetitionUI({state,getPool:pool,onGenerate:request=>requests.push(request),randomSeed:()=>++seed});
  ui.handleClick(action('generate'));ui.handleChange(input('count','12'));ui.handleClick(action('generate'));ui.handleChange(input('repeatSeed','',{type:'checkbox',checked:true}));ui.handleChange(input('seed','0'));ui.handleClick(action('generate'));
  assert.deepEqual(requests.map(request=>request.seed),[61,62,0]);assert.deepEqual(requests.map(request=>request.count),[25,12,12]);ui.handleChange(input('count','3'));assert.equal(requests[2].count,12);
});

test('invalid numeric drafts stay visible and cannot launch or shrink a match',()=>{
  const requests=[],state={},ui=createCompetitionUI({state,getPool:pool,onGenerate:request=>requests.push(request)});
  for(const [field,value]of [['opponents','0'],['opponents','20'],['opponents',''],['count','']]){
    state.competitionConfig.opponents=1;state.competitionConfig.count=25;ui.handleChange(input(field,value));ui.handleClick(action('generate'));assert.equal(requests.length,0);assert.ok(ui.validationErrors().length>0);assert.equal(state.competitionConfig[field],value===''?null:Number(value));
  }
  state.competitionConfig.opponents=1;state.competitionConfig.count=25;ui.handleChange(input('repeatSeed','',{type:'checkbox',checked:true}));ui.handleChange(input('seed','-1'));ui.handleClick(action('generate'));assert.equal(requests.length,0);
  assert.equal(ui.handleChange({dataset:{quickField:'count'},value:'1'}),false);
});

test('busy matches block a second launch but accept next-run edits without relabeling the running player target',()=>{
  const state={busy:true,competitionRunConfig:{opponents:1,count:25}},requests=[],ui=createCompetitionUI({state,getPool:pool,onGenerate:request=>requests.push(request)});
  ui.handleChange(input('opponents','3'));assert.equal(state.competitionConfig.opponents,3);ui.handleClick(action('generate'));assert.equal(requests.length,0);
  const html=ui.renderProgress({completedPlayers:1,phase:'physics',physicalChecks:4});assert.ok(html.includes('1 / 2'));assert.ok(!html.includes('1 / 4'));assert.ok(html.includes('Checking complete builds'));
  const partial=ui.renderProgress({completedPlayers:1,totalPlayers:2,complete:true,partial:true});assert.ok(partial.includes('Search limit reached · incomplete match'));assert.ok(partial.includes('1 of 2 players completed'));assert.ok(!partial.includes('Ready for all players'));
});

test('forged readiness flags and imported, stale or partial summaries never enable player opening',async()=>{
  for(const flags of [{},{historical:true},{stale:true},{partial:true},{locallyVerified:false}]){
    const match={config:{opponents:1,count:1,mode:'symmetry'},locallyVerified:true,passed:true,ready:true,complete:true,jointInventory:{passed:true},players:[{name:'Saved draft',instances:[{id:'a',type:'P04',color:'red'}],validation:{passed:true}}],...flags};
    const opened=[],ui=createCompetitionUI({state:{competitionMatch:match},getPool:pool,onOpenPlayer:player=>opened.push(player)}),html=ui.renderMatch();
    assert.ok(!html.includes('Ready for all players'));assert.ok(html.includes('data-competition-player="0" disabled'));ui.handleClick(action('open',{competitionPlayer:'0'}));await Promise.resolve();assert.equal(opened.length,0);
  }
});

test('player cards and history exports preserve full evidence while escaping external labels',()=>{
  const payload='<script>bad()</script>',match={historical:true,config:{opponents:1,count:2,mode:'symmetry'},players:[{name:payload,instances:[{id:'a',type:'P04',color:'red'},{id:'b',type:'P04',color:'red'}],validation:{nominal:{trace:['retained']}}}],reason:payload};
  const exported=[],ui=createCompetitionUI({state:{competitionMatch:match},getPool:pool,onExport:value=>exported.push(value)}),html=ui.renderMatch();
  assert.ok(html.includes('Saved match · validation required'));assert.ok(html.includes('2 pieces'));assert.ok(html.includes('Parts for this player'));assert.ok(!html.includes('<script>'));assert.ok(html.includes('&lt;script&gt;'));assert.ok(html.includes('<td>2</td>'));assert.ok(html.includes('Export match JSON'));
  ui.handleClick(action('export'));assert.deepEqual(exported[0],match);exported[0].players[0].validation.nominal.trace.length=0;assert.deepEqual(match.players[0].validation.nominal.trace,['retained']);
});

test('an actual complete match opens a player only while joint stock and physical settings remain current',async()=>{
  let catalog=clone(fixture.catalog),settings=clone(fixture.settings);const state={competitionMatch:actualMatch()},opened=[],ui=createCompetitionUI({state,getPool:()=>catalog,getSettings:()=>settings,onOpenPlayer:(player,index,match)=>opened.push({player,index,match})});
  assert.ok(ui.renderMatch().includes('Ready for all players'));ui.handleClick(action('open',{competitionPlayer:'1'}));await settle();assert.equal(opened.length,1);assert.equal(opened[0].index,1);assert.equal(opened[0].match,state.competitionMatch);assert.equal(opened[0].player.instances.length,2);
  for(const type of catalog)for(const color of Object.keys(type.colorEnabled))type.colorEnabled[color]=0;
  assert.ok(!ui.renderMatch().includes('Ready for all players'));ui.handleClick(action('open',{competitionPlayer:'0'}));await settle();assert.equal(opened.length,1);
  catalog=clone(fixture.catalog);settings.duration=20;assert.ok(!ui.renderMatch().includes('Ready for all players'));ui.handleClick(action('open',{competitionPlayer:'0'}));await settle();assert.equal(opened.length,1);
});

test('an inventory or match change between the click and asynchronous opening cannot replace the workspace',async()=>{
  const state={competitionMatch:actualMatch()},opened=[],ui=createCompetitionUI({state,getPool:()=>fixture.catalog,getSettings:()=>fixture.settings,onOpenPlayer:player=>opened.push(player)});
  ui.handleClick(action('open',{competitionPlayer:'0'}));state.competitionMatch={...state.competitionMatch,stale:true};await settle();assert.equal(opened.length,0);
  state.competitionMatch=actualMatch();ui.handleClick(action('open',{competitionPlayer:'0'}));state.busy=true;await settle();assert.equal(opened.length,0);
});

test('opening restores the newly mounted sidebar controls and readiness label after the workspace rerenders',async()=>{
  const previousDocument=globalThis.document,state={competitionMatch:actualMatch()};let mounted,opened=0;
  function root(){const results={innerHTML:''},button={disabled:true};return {isConnected:true,results,button,querySelectorAll:selector=>selector==='[data-competition-action="open"]'?[button]:[],querySelector:selector=>selector==='#competition-results'?results:null};}
  const original=root();mounted=original;
  const ui=createCompetitionUI({state,getPool:()=>fixture.catalog,getSettings:()=>fixture.settings,onOpenPlayer:()=>{opened++;original.isConnected=false;mounted=root();mounted.results.innerHTML=ui.renderMatch();return true}});
  globalThis.document={querySelector:selector=>selector==='[data-competition-ui]'?mounted:null};
  try{
    const button={dataset:{competitionAction:'open',competitionPlayer:'0'},closest(selector){return selector==='[data-competition-action]'?this:original}};
    ui.handleClick(button);assert.equal(original.button.disabled,true);await settle();assert.equal(opened,1);assert.notEqual(mounted,original);assert.equal(mounted.button.disabled,false);assert.ok(mounted.results.innerHTML.includes('Ready for all players'));assert.ok(!mounted.results.innerHTML.includes('data-competition-player="0" disabled'));
  }finally{if(previousDocument===undefined)delete globalThis.document;else globalThis.document=previousDocument;}
});

test('actual engine finished-but-not-complete progress exposes the shortfall and retains history precedence',()=>{
  const ui=createCompetitionUI({state:{competitionRunConfig:{opponents:2,count:25}},getPool:pool}),stats={finished:true,complete:false,phase:'partial',completedPlayers:1,totalPlayers:3,physicalChecks:8};
  const html=ui.renderProgress(stats);assert.ok(html.includes('Search limit reached · incomplete match'));assert.ok(html.includes('1 of 3 players completed. The match is incomplete'));assert.ok(html.includes('Finished'));assert.ok(!html.includes('Creating the full match'));assert.ok(!html.includes('Ready for all players'));
  for(const flag of ['historical','stale','error','cancelled']){const previous=ui.renderProgress({...stats,[flag]:true});assert.ok(!previous.includes('Search limit reached'));if(flag!=='cancelled')assert.ok(previous.includes('These counts are history'));}
  assert.ok(ui.renderProgress({...stats,phase:'complete',complete:true,completedPlayers:3}).includes('Match search finished'));
  assert.ok(ui.renderProgress({phase:'searching',candidatePhase:'physics',completedPlayers:0,totalPlayers:3}).includes('Checking complete builds'));
});
