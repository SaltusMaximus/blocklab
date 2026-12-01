import {runSearch} from './search.js';
import {effectiveCatalog,allocationSummary} from './inventory.js';

/** Sequential shared-stock search. Accepted members never lend pieces to later members. */
export async function runSimultaneousSearch(config,catalog,settings,hooks={}){
 const requests=config.groupRequests||Array.from({length:config.simultaneousCount||3},()=>({category:config.category,count:config.count}));
 if(!Array.isArray(requests)||!requests.length||requests.length>20)throw Error('Request between 1 and 20 simultaneous constructions.');
 const originalReservations=structuredClone(config.reservations||[]),results=[],stats={evaluated:0,accepted:0,rejected:0,requested:requests.length,stage:'Shared inventory preflight'};
 let allocations=allocationSummary(catalog,originalReservations);if(!allocations.passed)return {passed:false,results,allocations:[],stats,reason:allocations.errors.join('; ')};
 const minimum=requests.reduce((n,r)=>n+Number(r.count??r.minCount??config.count??config.minCount??1),0),remaining=effectiveCatalog(catalog,originalReservations).reduce((n,t)=>n+t.quantity,0);
 if(minimum>remaining)return {passed:false,results,allocations:allocations.allocations,stats,reason:`Requested at least ${minimum} pieces across ${requests.length} constructions; ${remaining} remain. Deficit: ${minimum-remaining}.`};
 for(let index=0;index<requests.length;index++){
  if(hooks.isCancelled?.())return {passed:false,results,allocations:allocations.allocations,stats,reason:'Simultaneous search cancelled; completed members preserved.'};
  while(hooks.isPaused?.()){if(hooks.isCancelled?.())break;await new Promise(r=>setTimeout(r,0))}
  const pool=effectiveCatalog(catalog,[...originalReservations,...results.map(r=>({id:r.id,name:r.name,instances:r.instances}))]);
  const memberConfig={...config,...requests[index],simultaneousCount:undefined,groupRequests:undefined,reservations:undefined,targetResults:1,seed:Number(config.seed||42)+index,checkpoint:undefined};
  const summary=await runSearch(memberConfig,pool,settings,{...hooks,onResult:undefined,onProgress:p=>hooks.onProgress?.({...p,stage:`Construction ${index+1}/${requests.length}: ${p.stage}`,groupIndex:index,groupCount:requests.length,completed:results.length})});
  stats.evaluated+=summary.stats?.evaluated||0;stats.rejected+=summary.stats?.rejected||0;
  const result=summary.results?.[0];if(!result)return {passed:false,results,allocations:allocations.allocations,stats,reason:`No valid construction found for member ${index+1} within its search domain/budget. Earlier members remain available; this is not a proof of physical impossibility.`};
  result.id=`group-${index+1}-${result.id}`;result.name=`${index+1}. ${result.name}`;
  // Physical serials from independent alternatives can be reassigned during explicit group allocation.
  const proposal=[...originalReservations,...results.map(r=>({id:r.id,name:r.name,instances:r.instances})),{id:result.id,name:result.name,instances:result.instances.map(p=>{const next={...p};delete next.physicalId;return next})}];
  allocations=allocationSummary(catalog,proposal);if(!allocations.passed)return {passed:false,results,allocations:[],stats,reason:allocations.errors.join('; ')};
  const assigned=allocations.allocations.find(p=>(p.projectId||p.id)===result.id);if(!assigned)throw Error('Shared inventory allocation did not return the new member.');
  result.instances=assigned.instances;result.simultaneousGroup=true;results.push(result);stats.accepted++;hooks.onResult?.(result);
 }
 stats.stage='All requested members validated and jointly allocated';return {passed:true,results,allocations:allocations.allocations,stats,reason:`${results.length} constructions share the enabled physical inventory without duplicate physical IDs.`};
}
