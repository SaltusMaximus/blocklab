import {sanitizeProject} from './persistence.js';
import {competitionReadiness} from './competition.js';
import {effectiveCatalog} from './inventory.js';

export const DEFAULT_COMPETITION_PREFERENCES=Object.freeze({opponents:1,mode:'symmetry',count:25,effort:'quick',seed:42,repeatSeed:false});
const clone=value=>structuredClone(value);
const record=value=>value!==null&&typeof value==='object'&&!Array.isArray(value);

/** Keep the last valid preference while a numeric field is being edited. */
export function competitionConfigForPersistence(draft={},previous={}){
 const integer=(value,min,max)=>Number.isSafeInteger(value)&&value>=min&&value<=max;
 const rules={opponents:v=>integer(v,1,19),mode:v=>['symmetry','non-symmetry'].includes(v),count:v=>integer(v,1,1000),effort:v=>['quick','balanced','thorough'].includes(v),seed:v=>integer(v,0,4294967295),repeatSeed:v=>typeof v==='boolean'};
 return Object.fromEntries(Object.entries(rules).map(([key,valid])=>[key,valid(draft?.[key])?draft[key]:valid(previous?.[key])?previous[key]:DEFAULT_COMPETITION_PREFERENCES[key]]));
}

/** Imported flags never grant trust; unchanged locally saved proofs are rechecked. */
export function restoreCompetitionMatch(value,catalog,{trustedLocal=false,settings={},reservations=[]}={}){
 if(!record(value)||!Array.isArray(value.players)||value.players.length>20)return null;
 try{
  const match=clone(value);
  match.players=value.players.map((player,index)=>{
   if(!record(player)||!Array.isArray(player.instances)||player.instances.length>100)throw Error('Invalid saved player.');
   const checked=sanitizeProject({catalog,instances:player.instances});
   const validation=record(player.validation)?clone(player.validation):null;
   return {...clone(player),id:typeof player.id==='string'?player.id:'saved-player-'+(index+1),instances:checked.instances,validation};
  });
  if(trustedLocal&&match.locallyVerified===true&&match.ready===true&&match.passed===true&&!match.historical&&!match.stale&&!match.partial&&!match.cancelled&&!match.imported){
   try{const pool=effectiveCatalog(catalog,reservations);if(competitionReadiness(match,pool,settings).passed)return match;}catch{}
  }
  for(const player of match.players){player.historicalOnly=true;const validation=player.validation;if(validation){validation.legacyPassed??=validation.passed;validation.passed=false;validation.evidenceTrust='historical';validation.historicalOnly=true;validation.status='Historical competitive evidence; generate and validate a new match.';if(validation.physicalEvidence)validation.physicalEvidence.trust='historical';}}
  match.locallyVerified=false;match.historical=true;match.ready=false;match.passed=false;
  match.historicalReason=match.reason;match.reason='Competitive match needs revalidation: imported evidence or changed stock/settings. Generate a new match.';
  return match;
 }catch{return null;}
}

export function competitionJobSignature(config,catalog,settings,reservations=[]){
 return JSON.stringify({config,catalog,settings,reservations});
}

export function competitionRequestMatches(expected,actual){
 return !!expected&&!!actual&&['opponents','mode','count','seed','effort'].every(key=>expected[key]===actual[key]);
}

export function competitionResultForState(summary,{stale=false,readiness={passed:false}}={}){
 const match=clone(summary);
 match.locallyVerified=!stale&&summary.passed===true&&summary.ready===true&&readiness.passed===true;
 match.stale=stale;match.historical=stale;
 if(!match.locallyVerified){match.ready=false;match.passed=false;if(stale)match.reason='The competitive brief, stock or physics settings changed during generation. Results are retained as history; generate again.';else if(summary.ready===true)match.reason=(readiness.errors||['The full competitive match could not be verified.']).join(' ');}
 return match;
}
