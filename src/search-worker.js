import {runSearch} from './search.js';
import {validateConstruction,reusePhysicalValidation} from './validation.js';
import {enumerateColorAssignments,normalizeColorConfig} from './colors.js';
import {allocatePhysicalIds,effectiveCatalog} from './inventory.js';
import {constructionKey} from './uniqueness.js';
import {runSimultaneousSearch} from './groups.js';
import {runEvolution} from './evolution.js';
import {runCompetition} from './competition-search.js';

/** Single active task controller; exported so the actual message protocol can be tested in Node. */
export function createWorkerController(postMessage){
 let active=null;
 return async message=>{
  if(['pause','resume','cancel'].includes(message.action)){if(active&&(!message.jobId||active.jobId===message.jobId)){if(message.action==='cancel')active.cancelled=true;else active.paused=message.action==='pause';}return;}
  if(active){postMessage({type:'error',jobId:message.jobId,error:'A worker task is already active.'});return;}
  const job=active={jobId:message.jobId,cancelled:false,paused:false};
  const emit=(type,payload)=>postMessage({type,jobId:job.jobId,...payload});
  const hooks={isCancelled:()=>job.cancelled,isPaused:()=>job.paused};
  try{
   if(message.action==='validate'){
    const validation=await validateConstruction(message.instances,message.catalog,message.settings,progress=>emit('progress',{progress}));emit('validated',{validation});
   }else if(message.action==='search'){
    const summary=await runSearch(message.config,message.catalog,message.settings,{...hooks,onProgress:progress=>emit('progress',{progress}),onResult:result=>emit('result',{result})});emit('done',{summary});
   }else if(message.action==='evolve'){
    const summary=await runEvolution(message.config,message.catalog,message.settings,{...hooks,onProgress:progress=>emit('evolution-progress',{progress}),onResult:result=>emit('evolution-result',{result})});emit('evolution-done',{summary});
   }else if(message.action==='competition'){
    const summary=await runCompetition(message.config,message.catalog,message.settings,{...hooks,onProgress:progress=>emit('competition-progress',{progress})});emit('competition-done',{summary});
   }else if(message.action==='simultaneous'){
    const summary=await runSimultaneousSearch(message.config,message.catalog,message.settings,{...hooks,onProgress:progress=>emit('progress',{progress}),onResult:result=>emit('group-result',{result})});emit('group-done',{summary});
   }else if(message.action==='colors'||message.action==='recolor'){
    const catalog=effectiveCatalog(message.catalog,message.reservations??[]),config=normalizeColorConfig({...message.colorConfig,...(message.action==='recolor'?{limit:1}:null)},message.instances.length),results=[],allocationConflicts=[];
    const summary=await enumerateColorAssignments(message.instances,catalog,config,{...hooks,onProgress:progress=>emit('color-progress',{progress}),onResult:variant=>{
      const allocation=allocatePhysicalIds(variant.instances,catalog,[],`color-${job.jobId}-${results.length+1}`);if(!allocation.passed){allocationConflicts.push(...allocation.errors);return;}
      const instances=allocation.instances,validation=reusePhysicalValidation(message.record,instances,catalog,message.settings),result={...variant,instances,validation,id:`color-${job.jobId}-${results.length+1}`,name:message.record?.name??'Color variation',geometryKey:constructionKey(instances,catalog,{level:'geometry'}),colorConfig:config,colorAssignment:{passed:true,enumerationComplete:false},inventoryVersion:'2.0'};
      results.push(result);emit('color-result',{result});
    }});
    emit('colors-done',{summary:{...summary,results,allocationConflicts,physicsReusedCount:results.filter(r=>r.validation?.passed&&r.validation.reuse?.passed).length,physicalRevalidationRequired:results.filter(r=>!r.validation?.passed).length,passed:results.length>0&&!allocationConflicts.length}});
   }else throw Error('Unknown worker action.');
  }catch(error){emit('error',{error:error.message??String(error),conflicts:error.conflicts});}
  finally{if(active===job)active=null;}
 };
}
if(typeof self!=='undefined'&&typeof self.postMessage==='function'){
 const handle=createWorkerController(message=>self.postMessage(message));self.onmessage=event=>handle(event.data);
}
