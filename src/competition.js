import {DEFAULT_CATALOG} from './catalog.js';
import {ORIGINAL_INVENTORY,INVENTORY_COLORS,effectiveCatalog,inventoryTotals,allocationSummary} from './inventory.js';
import {DEFAULT_PHYSICS,normalizedSettings} from './physics.js';
import {reusePhysicalValidation} from './validation.js';
import {constructionKey} from './uniqueness.js';

const clone=value=>structuredClone(value);
const record=value=>value!==null&&typeof value==='object'&&!Array.isArray(value);
const total=row=>Object.values(row).reduce((sum,n)=>sum+n,0);
const original=ORIGINAL_INVENTORY.inventory;
const gates=['inventory','geometry','support','static','dynamic','robustness','assembly','reproducibility'];
const identifier=(type,color,serial)=>`${type}-${color.toUpperCase()}-${String(serial).padStart(3,'0')}`;
const originalIds=(type,color)=>Array.from({length:original[type][color]},(_,index)=>identifier(type,color,index+1));
export const COMPETITION_MODES=Object.freeze(['symmetry','non-symmetry']);
export const MAX_COMPETITION_OPPONENTS=19;
export const DEFAULT_COMPETITION_CONFIG=Object.freeze({opponents:1,mode:'symmetry',count:25,seed:42,effort:'quick'});

/**
 * Intersect enabled, unreserved physical identities with the original 100-piece
 * set. Extra sets and custom types cannot create competition stock. Callers may
 * supply an already-effective pool, or a full catalog plus explicit reservations.
 * Current geometry/calibration definitions are retained without changing catalog.
 */
export function competitionPool(catalog=DEFAULT_CATALOG,reservations=[]){
  const available=effectiveCatalog(catalog,reservations);
  return available.filter(type=>Object.hasOwn(original,type.id)).map(type=>{
    const colorInventory={},availablePhysicalIds={},unavailable=[];
    for(const color of INVENTORY_COLORS){
      const allowed=new Set(originalIds(type.id,color));
      const ids=(type.availablePhysicalIds?.[color]??[]).filter(id=>allowed.has(id));
      availablePhysicalIds[color]=ids;colorInventory[color]=ids.length;
      unavailable.push(...[...allowed].filter(id=>!ids.includes(id)));
    }
    return {...clone(type),quantity:total(colorInventory),colorInventory,colorEnabled:{...colorInventory},colors:[...INVENTORY_COLORS],enabled:true,inventoryScope:'effective',inventorySource:'competition-original-set-intersection',physicalQuantity:total(Object.fromEntries(INVENTORY_COLORS.map(color=>[color,original[type.id][color]]))),physicalColorInventory:Object.fromEntries(INVENTORY_COLORS.map(color=>[color,original[type.id][color]])),availablePhysicalIds,reservedPhysicalIds:unavailable};
  });
}

/** A design from this pool can be repeated with the same paint for every player. */
export function identicalCompetitionPool(pool,totalPlayers){
  if(!Number.isSafeInteger(totalPlayers)||totalPlayers<2||totalPlayers>MAX_COMPETITION_OPPONENTS+1)throw Error('A competition needs between 2 and 20 players.');
  const available=competitionPool(pool);
  return available.map(type=>{
    const colorInventory={},availablePhysicalIds={},reserved=new Set(type.reservedPhysicalIds??[]);
    for(const color of INVENTORY_COLORS){const n=Math.floor(type.colorInventory[color]/totalPlayers);colorInventory[color]=n;availablePhysicalIds[color]=type.availablePhysicalIds[color].slice(0,n);for(const id of type.availablePhysicalIds[color].slice(n))reserved.add(id);}
    return {...type,quantity:total(colorInventory),colorInventory,colorEnabled:{...colorInventory},availablePhysicalIds,reservedPhysicalIds:[...reserved]};
  });
}

function normalized(input,pool){
  if(!record(input))throw Error('Competition settings must be an object.');
  const opponents=input.opponents===undefined?DEFAULT_COMPETITION_CONFIG.opponents:input.opponents;
  if(!Number.isSafeInteger(opponents)||opponents<1||opponents>MAX_COMPETITION_OPPONENTS)throw Error('Choose between 1 and 19 opponents (2 to 20 total players).');
  const mode=input.mode===undefined?DEFAULT_COMPETITION_CONFIG.mode:input.mode;
  if(!COMPETITION_MODES.includes(mode))throw Error('Choose Symmetry (same build) or Non-symmetry (different builds).');
  const effort=input.effort===undefined?DEFAULT_COMPETITION_CONFIG.effort:input.effort;
  if(!['quick','balanced','thorough'].includes(effort))throw Error('Choose quick, balanced or thorough competition search.');
  const seed=input.seed===undefined?DEFAULT_COMPETITION_CONFIG.seed:input.seed;
  if(!Number.isSafeInteger(seed)||seed<0||seed>0xffffffff)throw Error('Competition seed must be an integer from 0 to 4294967295.');
  const totalPlayers=opponents+1,availableTotal=inventoryTotals(pool,{enabled:true}).totalPieces;
  const capacity=mode==='symmetry'?inventoryTotals(identicalCompetitionPool(pool,totalPlayers),{enabled:true}).totalPieces:Math.floor(availableTotal/totalPlayers);
  // Only an omitted initial default adapts. An explicit requested count is never
  // silently reduced, even when it cannot fit the selected number of players.
  const count=input.count===undefined?Math.max(1,Math.min(DEFAULT_COMPETITION_CONFIG.count,capacity)):input.count;
  if(!Number.isSafeInteger(count)||count<1||count>1000)throw Error('Pieces per player must be an integer from 1 to 1000.');
  return {opponents,totalPlayers,mode,count,seed,effort};
}
export function normalizeCompetitionConfig(input={},catalog=DEFAULT_CATALOG){
  return normalized(input,competitionPool(catalog,input?.reservations??[]));
}

export function competitionPreflight(input={},catalog=DEFAULT_CATALOG,reservations=input?.reservations??[]){
  try{
    const pool=competitionPool(catalog,reservations),config=normalized(input,pool),totalPlayers=config.totalPlayers;
    const available=inventoryTotals(pool,{enabled:true}),availableTotal=available.totalPieces;
    const playerPool=config.mode==='symmetry'?identicalCompetitionPool(pool,totalPlayers):clone(pool);
    const repeatablePerPlayer=inventoryTotals(identicalCompetitionPool(pool,totalPlayers),{enabled:true}).totalPieces;
    const maxPiecesPerPlayer=config.mode==='symmetry'?repeatablePerPlayer:Math.floor(availableTotal/totalPlayers),totalRequested=config.count*totalPlayers,errors=[];
    if(totalRequested>availableTotal)errors.push(`${totalPlayers} players need ${totalRequested} pieces; only ${availableTotal} enabled, unreserved original pieces are available.`);
    if(config.count>maxPiecesPerPlayer&&config.mode==='symmetry')errors.push(`The same geometry and colors can use at most ${maxPiecesPerPlayer} pieces per player after dividing every type-color cell among ${totalPlayers} players.`);
    const passed=errors.length===0;
    return {passed,errors,config,totalPlayers,requestedPerPlayer:config.count,totalRequested,originalTotal:100,availableTotal,maxPiecesPerPlayer,repeatablePerPlayer,pool,playerPool,remainingIfReady:availableTotal-totalRequested,stock:available,summary:passed?`${totalPlayers} players × ${config.count} pieces share ${totalRequested} of ${availableTotal} available original pieces. ${config.mode==='symmetry'?'Everyone receives the same build and colors.':'Each player receives a different geometry with an equal piece count.'}`:errors.join(' ')};
  }catch(error){return {passed:false,errors:[error.message],config:null,totalPlayers:null,requestedPerPlayer:null,totalRequested:null,originalTotal:100,availableTotal:0,maxPiecesPerPlayer:0,repeatablePerPlayer:0,pool:[],playerPool:[],remainingIfReady:null,stock:null,summary:error.message};}
}

function proofErrors(player,settings){
  const errors=[],v=player?.validation,instances=player?.instances??[],label=player?.name??'Player';
  if(!record(v)||v.passed!==true||v.evidenceTrust!=='local'||v.physicalEvidence?.trust!=='local'||v.physicalEvidence?.passed!==true||v.imported||v.historicalOnly||player.imported||player.historicalOnly||player.stale||player.referenceId&&!player.locallyRevalidated)errors.push(`${label}: fresh local physical validation is required.`);
  if(!Array.isArray(v?.gates)||v.gates.length!==8||!gates.every(id=>v.gates.filter(g=>g?.id===id&&g.passed===true).length===1))errors.push(`${label}: all eight physical and inventory gates must pass.`);
  const duration=settings.duration;
  if(duration<10||settings.robustTrials<3)errors.push('Competition requires at least a 10-second release and three uncertainty trials.');
  if(!v?.nominal?.passed||!Number.isFinite(v.nominal.metrics?.elapsed)||v.nominal.metrics.elapsed<duration-1e-6)errors.push(`${label}: the nominal release proof is incomplete.`);
  if(!v?.robustness?.passed||v.robustness.trials!==settings.robustTrials||v.robustness.passedTrials!==settings.robustTrials||!Array.isArray(v.robustness.runs)||v.robustness.runs.length!==settings.robustTrials||v.robustness.runs.some(run=>!run?.passed||!Number.isFinite(run.metrics?.elapsed)||run.metrics.elapsed<duration-1e-6))errors.push(`${label}: the uncertainty release proofs are incomplete.`);
  const steps=v?.assembly?.steps,ids=new Set(instances.map(p=>p?.id));
  if(!v?.assembly?.passed||!Array.isArray(steps)||steps.length!==instances.length||new Set(steps.map(s=>s?.instanceId)).size!==instances.length||steps.some(s=>!s||!ids.has(s.instanceId)||!Number.isFinite(s.prefixDurationSeconds)||s.prefixDurationSeconds<duration-1e-6))errors.push(`${label}: a settled assembly proof is required for every piece.`);
  return errors;
}
function assess(players,config,pool,settings,{requireIds=false}={}){
  const errors=[],geometryKeys=[],colorKeys=[];let physics;
  try{physics=normalizedSettings(settings);}catch(error){return {errors:[error.message],jointInventory:{passed:false,errors:[error.message]},remainingCatalog:null,geometryKeys,colorKeys};}
  if(players.length!==config.totalPlayers)errors.push(`The match needs ${config.totalPlayers} completed players; ${players.length} are available.`);
  for(const [index,player]of players.entries()){
    if(!record(player)||!Array.isArray(player.instances)){errors.push(`Player ${index+1} has no construction.`);continue;}
    if(player.instances.length!==config.count)errors.push(`Player ${index+1} needs exactly ${config.count} pieces.`);
    if(requireIds&&player.instances.some(p=>typeof p?.physicalId!=='string'||!p.physicalId))errors.push(`Player ${index+1} is missing allocated physical identities.`);
    errors.push(...proofErrors(player,physics));
    try{
      const fresh=reusePhysicalValidation(player.validation,player.instances,pool,physics);if(!fresh.passed)errors.push(`Player ${index+1}: ${fresh.reuse?.reason??fresh.status??'current validation failed'}`);
      geometryKeys.push(constructionKey(player.instances,pool,{level:'geometry',mirrorEquivalent:true}));
      // Identical play allows a whole-build rotation, not a separately mirrored
      // colored design. Different play also excludes mirrored geometry copies.
      colorKeys.push(constructionKey(player.instances,pool,{level:'color',mirrorEquivalent:false}));
    }catch(error){errors.push(`Player ${index+1}: ${error.message}`);}
  }
  if(config.mode==='symmetry'&&new Set(colorKeys).size>1)errors.push('Symmetry mode requires the same geometry, placement and colors for every player.');
  if(config.mode==='non-symmetry'&&new Set(geometryKeys).size!==geometryKeys.length)errors.push('Non-symmetry mode requires different geometries; recolors and rotated or mirrored copies do not count.');
  let allocation;
  try{allocation=allocationSummary(pool,players.filter(p=>Array.isArray(p?.instances)).map((p,index)=>({id:p.id??`competition-player-${index+1}`,name:p.name??`Player ${index+1}`,instances:p.instances})));}catch(error){allocation={passed:false,errors:[error.message],remainingCatalog:null};}
  if(!allocation.passed)errors.push(...allocation.errors);
  return {errors:[...new Set(errors)],jointInventory:allocation,allocation,remainingCatalog:allocation.remainingCatalog,geometryKeys,colorKeys};
}

/** Allocate generated prototypes as one simultaneous match. Partial valid players
 * are retained with unique identities, but never form a ready partial match. */
export function allocateCompetitionPlayers(players,input={},catalog=DEFAULT_CATALOG,settings=DEFAULT_PHYSICS){
  const preflight=competitionPreflight(input,catalog),config=preflight.config;
  if(!preflight.passed||!Array.isArray(players))return {passed:false,ready:false,complete:false,partial:true,errors:preflight.passed?['Competition players must be an array.']:preflight.errors,players:[],config,jointInventory:{passed:false,errors:preflight.errors},allocation:{passed:false,errors:preflight.errors},remainingCatalog:null};
  const records=players.map((player,index)=>({...clone(player),id:typeof player?.id==='string'&&player.id?player.id:`competition-player-${index+1}`,name:typeof player?.name==='string'?player.name:`Player ${index+1}`,playerIndex:index,instances:Array.isArray(player?.instances)?player.instances.map(piece=>{const p=clone(piece);if(record(p))delete p.physicalId;return p;}):[]}));
  // Keep source proof failures visible before the inventory gate is refreshed.
  // Certificate IDs can differ from the generated clone's IDs; the established
  // physical-signature remapper below verifies that unchanged geometry matches.
  let sourceErrors=[];
  try{const physics=normalizedSettings(settings);for(const p of records)sourceErrors.push(...proofErrors({...p,instances:p.validation?.physicalEvidence?.instances??p.instances},physics));}catch(error){sourceErrors.push(error.message);}
  let assigned;try{assigned=allocationSummary(preflight.pool,records.map(p=>({id:p.id,name:p.name,instances:p.instances})));}catch(error){assigned={passed:false,errors:[error.message]};}
  if(assigned.passed)for(let index=0;index<records.length;index++){
    records[index].instances=assigned.allocations[index].instances;
    try{records[index].validation=reusePhysicalValidation(records[index].validation,records[index].instances,preflight.pool,settings);}catch(error){records[index].validation={passed:false,status:'physical-revalidation-required',reuse:{passed:false,reason:error.message}};}
  }
  const result=assess(records,config,preflight.pool,settings,{requireIds:true});result.errors=[...new Set([...sourceErrors,...result.errors,...(assigned.passed?[]:assigned.errors)])];const passed=preflight.passed&&result.errors.length===0;
  return {...result,passed,ready:passed,complete:passed,partial:!passed,players:records,config,preflight,totalPlayers:config.totalPlayers,totalPieces:records.reduce((n,p)=>n+p.instances.length,0),reason:passed?'Every player has a complete, jointly allocated and locally validated construction.':result.errors.join(' ')};
}

/** Never trust saved/imported ready flags: recheck present stock and physical
 * fingerprints. Existing physical identities must stay disjoint and available. */
export function competitionReadiness(match,catalog=DEFAULT_CATALOG,settings=DEFAULT_PHYSICS){
  const errors=[];
  if(!record(match)||match.passed!==true||match.ready!==true||match.complete!==true||match.partial||match.stale||match.historicalOnly||match.imported||match.cancelled)errors.push('The complete match needs fresh local verification.');
  const preflight=competitionPreflight(match?.config??{},catalog);
  if(!preflight.passed)errors.push(...preflight.errors);
  if(!Array.isArray(match?.players))errors.push('The match has no completed players.');
  const result=preflight.config&&Array.isArray(match?.players)?assess(match.players,preflight.config,preflight.pool,settings,{requireIds:true}):{errors:[],jointInventory:{passed:false,errors},remainingCatalog:null};
  errors.push(...result.errors);
  return {...result,passed:errors.length===0,ready:errors.length===0,errors:[...new Set(errors)],config:preflight.config,preflight};
}
