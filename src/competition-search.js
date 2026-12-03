import {DEFAULT_CATALOG} from './catalog.js';
import {DEFAULT_PHYSICS,normalizedSettings} from './physics.js';
import {runEvolution,screenEvolutionCandidate} from './evolution.js';
import {effectiveCatalog,inventoryCheck} from './inventory.js';
import {validateConstruction,physicalFingerprint} from './validation.js';
import {constructionKey} from './uniqueness.js';
import {competitionPreflight,allocateCompetitionPlayers,competitionReadiness} from './competition.js';

export const COMPETITION_SEARCH_VERSION='1.0.0';
const clone=value=>structuredClone(value),tick=()=>new Promise(resolve=>setTimeout(resolve,0));
const GATES=['inventory','geometry','support','static','dynamic','robustness','assembly','reproducibility'];
const EVOLUTION_FIELDS=['weights','population','generations','physicsBudget','maxHeightMm','maxWidthMm','maxDepthMm','probeSeconds','mutationRate','crossoverRate'];
function completeProof(validation,count,catalog,settings){
 const v=validation,steps=v?.assembly?.steps,runs=v?.robustness?.runs,elapsed=m=>(m?.elapsed??m?.time??0)>=settings.duration-1e-8;
 if(v?.passed!==true||v.gates?.length!==8||new Set(v.gates.map(g=>g.id)).size!==8||!GATES.every(id=>v.gates.find(g=>g.id===id)?.passed===true)||v.nominal?.passed!==true||!elapsed(v.nominal.metrics)||v.robustness?.passed!==true||v.robustness.trials!==settings.robustTrials||v.robustness.passedTrials!==settings.robustTrials||!Array.isArray(runs)||runs.length!==settings.robustTrials||!runs.every(r=>r.passed===true&&elapsed(r.metrics))||v.assembly?.passed!==true||steps?.length!==count||new Set(steps.map(s=>s.instanceId)).size!==count||!steps.every(s=>s.prefixDurationSeconds>=settings.duration-1e-8)||v.evidenceTrust!=='local'||v.physicalEvidence?.trust!=='local'||v.physicalEvidence.passed!==true||v.imported||v.historicalOnly||v.settled?.length!==count)return false;
 try{const fingerprint=physicalFingerprint(v.settled,catalog,settings);return fingerprint===v.physicalFingerprint&&fingerprint===v.physicalEvidence.fingerprint&&inventoryCheck(v.settled,catalog).passed;}catch{return false;}
}
function attempts(value){const n=Number(value??3);if(!Number.isSafeInteger(n)||n<1||n>6)throw Error('Competitive attempts per player must be an integer from 1 to 6.');return n;}
async function checkpoint(hooks){while(hooks.isPaused?.()&&!hooks.isCancelled?.())await new Promise(resolve=>setTimeout(resolve,25));await tick();return !hooks.isCancelled?.();}

/** Generate a whole match from one capped physical pool. No historical/library
 * result enters this path, and only this call's freshly executed proofs may seed
 * exact symmetry copies. Every player remains a separate construction frame. */
export async function runCompetition(input={},catalog=DEFAULT_CATALOG,settings=DEFAULT_PHYSICS,hooks={}){
 const started=Date.now(),stats={version:COMPETITION_SEARCH_VERSION,phase:'preflight',stage:'Checking the original shared inventory',totalPlayers:0,completedPlayers:0,requestedPerPlayer:0,totalRequested:0,searchRuns:0,candidates:0,evaluated:0,physicalChecks:0,fullValidationFallbacks:0,duplicateGeometries:0,failedAttempts:0,identicalCopiesReused:0,complete:false,finished:false,cancelled:false,elapsedMs:0};
 let config=null,preflight=null,allocation=null,players=[],rawPlayers=[],reason='',s,limit;
 const rejected=[],runs=[],freshProofs=new WeakSet();
 const report=extra=>{stats.elapsedMs=Date.now()-started;hooks.onProgress?.({...stats,...extra,complete:false});};
 const finalize=()=>{
  const cancelled=!!hooks.isCancelled?.();let readiness=null;
  if(allocation)try{readiness=competitionReadiness({...allocation,cancelled,freshlyGenerated:true},catalog,s);}catch(error){reason||=error.message;}
  const certified=readiness===true||readiness?.ready===true||readiness?.passed===true;
  const ready=!cancelled&&allocation?.passed===true&&allocation?.ready===true&&allocation?.complete===true&&players.length===config?.totalPlayers&&certified;
  stats.cancelled=cancelled;stats.complete=ready;stats.finished=true;stats.completedPlayers=players.length;stats.phase=cancelled?'cancelled':ready?'complete':'partial';stats.stage=ready?'All players validated and jointly allocated':cancelled?'Competitive generation cancelled; verified players preserved':'Competitive match is not complete';stats.elapsedMs=Date.now()-started;
  const summary={...(allocation??{}),passed:ready,ready,complete:ready,partial:!ready,cancelled,config,players,allocation,jointInventory:allocation?.jointInventory??null,preflight,stats:{...stats},runs,rejected,freshlyGenerated:true,version:COMPETITION_SEARCH_VERSION,reason:ready?`${players.length} players share the original inventory; every construction passed all eight gates.`:reason||'The bounded search did not complete the requested match. This is not proof of impossibility.'};
  hooks.onProgress?.({...stats});return summary;
 };
 try{
  s=normalizedSettings(settings);if(s.duration<10||s.robustTrials<3||s.robustPassRate<1)throw Error('Competitive matches require at least 10 seconds, at least 3 robustness trials and a 100% sampled pass requirement. Current physical settings were not changed.');
  limit=attempts(input.attemptsPerPlayer);preflight=competitionPreflight(input,catalog,input.reservations??[]);config=preflight.config;
  stats.totalPlayers=config?.totalPlayers??preflight.totalPlayers??0;stats.requestedPerPlayer=config?.count??0;stats.totalRequested=stats.totalPlayers*stats.requestedPerPlayer;report();
  if(!preflight.passed){reason=preflight.errors?.join(' ')||'The requested match exceeds the available original shared inventory.';return finalize();}
  const pool=preflight.pool,mode=config.mode,keys=new Set(),matchId=`competition-${config.seed}-${mode}-${config.count}-${config.totalPlayers}`;
  const validateFresh=async(instances,available,physics,onProgress)=>{
   if(!await checkpoint(hooks))throw Error('Competitive generation cancelled.');stats.physicalChecks++;report();
   const validation=await(hooks.validate??validateConstruction)(instances,available,physics,p=>{if(hooks.isCancelled?.())throw Error('Competitive generation cancelled.');onProgress?.(p);});
   if(completeProof(validation,config.count,available,s))freshProofs.add(validation);return validation;
  };
  async function append(raw){
   const proposal=[...rawPlayers,raw];let next=allocateCompetitionPlayers(proposal,input,catalog,s);
   // Normally only IDs change and reuse succeeds. A model that cannot reuse a
   // proof gets one genuine full revalidation, never a fabricated acceptance.
   if(next.jointInventory?.passed&&next.players?.length===proposal.length){
    let changed=false;
    for(let i=0;i<next.players.length;i++)if(!completeProof(next.players[i].validation,config.count,pool,s)){
     if(!await checkpoint(hooks))return false;stats.fullValidationFallbacks++;const validation=await validateFresh(next.players[i].instances,pool,s,p=>report({stage:`Revalidating player ${i+1}: ${p.stage}`}));
     if(!freshProofs.has(validation))return false;proposal[i]={...proposal[i],instances:validation.settled,validation};changed=true;
    }
    if(changed)next=allocateCompetitionPlayers(proposal,input,catalog,s);
   }
   const domainErrors=(next.errors??[]).filter(message=>!/^The match needs \d+ completed players; \d+ are available\.$/.test(message));
   if(domainErrors.length||!next.jointInventory?.passed||next.players?.length!==proposal.length||!next.players.every(p=>completeProof(p.validation,config.count,pool,s))){rejected.push({stage:'allocation',errors:domainErrors.length?domainErrors:next.errors??['Joint allocation or proof remapping failed.']});return false;}
   rawPlayers=proposal;allocation=next;players=next.players;stats.completedPlayers=players.length;if(mode==='symmetry')stats.identicalCopiesReused=Math.max(0,players.length-1);report({phase:'allocating',stage:`Player ${players.length}/${config.totalPlayers} verified and allocated`});await tick();return true;
  }
  const sources=mode==='symmetry'?1:config.totalPlayers;
  for(let index=0;index<sources;index++){
   if(!await checkpoint(hooks)){reason='Competitive generation cancelled; verified players are preserved.';return finalize();}
   let accepted=false;
   for(let attempt=0;attempt<limit&&!accepted;attempt++){
    if(!await checkpoint(hooks)){reason='Competitive generation cancelled; verified players are preserved.';return finalize();}
    const available=mode==='symmetry'?preflight.playerPool:effectiveCatalog(pool,players.map(p=>({id:p.id,name:p.name,instances:p.instances})));
    const seed=(Number(config.seed)+index*1009+attempt*9176)>>>0,evInput={count:config.count,targetResults:1,seed,effort:config.effort,reservations:[]};for(const field of EVOLUTION_FIELDS)if(input[field]!=null)evInput[field]=clone(input[field]);
    stats.phase='searching';stats.searchRuns++;report({playerIndex:index,attempt:attempt+1,attemptsPerPlayer:limit,stage:`Generating player ${index+1}/${config.totalPlayers}`});
    let result;
    try{
     const run=await(hooks.evolve??runEvolution)(evInput,available,s,{isCancelled:hooks.isCancelled,isPaused:hooks.isPaused,validate:validateFresh,screen:(instances,currentPool,physics,evolutionConfig,decoded)=>{if(mode!=='symmetry'&&keys.has(constructionKey(instances,pool,{level:'geometry',mirrorEquivalent:true}))){stats.duplicateGeometries++;return {passed:false,reason:'Geometry already assigned to an earlier competitive player.'};}return(hooks.screen??screenEvolutionCandidate)(instances,currentPool,physics,evolutionConfig,decoded);},onProgress:p=>report({playerIndex:index,attempt:attempt+1,attemptsPerPlayer:limit,candidatePhase:p.phase,playerPhysicalChecks:p.physicalChecks,stage:`Player ${index+1}/${config.totalPlayers}: ${p.stage}`})});
     stats.candidates+=run.stats?.candidates??0;stats.evaluated+=run.stats?.evaluated??0;runs.push({playerIndex:index,attempt:attempt+1,config:run.config,stats:run.stats,reason:run.reason});result=run.results?.[0];
    }catch(error){rejected.push({playerIndex:index,attempt:attempt+1,reason:error.message});stats.failedAttempts++;continue;}
    if(!result||!freshProofs.has(result.validation)||!completeProof(result.validation,config.count,available,s)){stats.failedAttempts++;rejected.push({playerIndex:index,attempt:attempt+1,reason:'No new complete in-run physical proof was returned.'});continue;}
    const key=constructionKey(result.instances,pool,{level:'geometry',mirrorEquivalent:true});if(mode!=='symmetry'&&keys.has(key)){stats.duplicateGeometries++;rejected.push({playerIndex:index,attempt:attempt+1,reason:'Duplicate geometry; color changes, rotations and mirrored copies do not count as a different construction.'});continue;}
    const playerId=`${matchId}-player-${index+1}`,instances=result.instances.map((p,i)=>{const next={...clone(p),id:`${playerId}-piece-${i+1}`};delete next.physicalId;return next;}),raw={...result,id:playerId,name:index===0?'You':`Opponent ${index}`,playerIndex:index,instances,freshlyGenerated:true,competitionFresh:true,sourceResultId:result.id};
    if(!await append(raw)){stats.failedAttempts++;continue;}keys.add(key);accepted=true;
    if(mode==='symmetry'){
     for(let copy=1;copy<config.totalPlayers;copy++){
      if(!await checkpoint(hooks)){reason='Competitive generation cancelled; verified players are preserved.';return finalize();}
      const id=`${matchId}-player-${copy+1}`,duplicate={...raw,id,name:`Opponent ${copy}`,playerIndex:copy,instances:raw.instances.map((p,i)=>({...clone(p),id:`${id}-piece-${i+1}`})),identicalSourcePlayer:raw.id};
      if(!await append(duplicate)){reason='A symmetry copy could not be jointly allocated and independently certified.';return finalize();}
     }
    }
   }
   if(!accepted){reason=hooks.isCancelled?.()?'Competitive generation cancelled; verified players are preserved.':`No new valid ${mode==='symmetry'?'repeatable':'distinct'} construction was found for player ${index+1} within ${limit} bounded attempts. Earlier verified players are preserved; this is not proof of impossibility.`;return finalize();}
  }
  if(!allocation?.ready)reason=allocation?.errors?.join(' ')||'The complete match did not pass final joint readiness checks.';
  return finalize();
 }catch(error){reason=error.message??String(error);rejected.push({stage:stats.phase,reason});return finalize();}
}
