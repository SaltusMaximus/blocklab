import {INVENTORY_VERSION,inventoryCheck as exactInventoryCheck,validateInventory} from './inventory.js';
import {attachPhysicalEvidence,reusePhysicalValidation,validationFingerprint,physicalFingerprint,unsupportedPhysicalOverrides} from './validation.js';
import {normalizedSettings,ENGINE_VERSION} from './physics.js';
import {assignColors} from './colors.js';

const clone=value=>structuredClone(value);
const PHYSICAL=['geometry','support','static','dynamic','robustness','assembly'];
const isCustom=t=>t.customInventory===true||t.isCustom===true||t.stockCustomized===true||['custom','hypothetical','combined'].includes(t.inventoryOrigin)||['custom','hypothetical','combined'].includes(t.inventoryProfile?.kind);

/** Non-destructive, synchronous schema migration. Storage backups are written by the caller.
 * Only callers reading their own local store may set migrationTrust:'local'. */
export function migrateProject(data,defaultCatalog,settingsDefaults={}){
 if(!data||typeof data!=='object')throw Error('Migration needs a project object.');
 const backup=clone(data),project=clone(data),trusted=data.migrationTrust==='local'||data.trustedLocal===true;
 const report={fromVersion:data.inventoryVersion??'1.0',toVersion:INVENTORY_VERSION,trust:trusted?'local':'imported',changedStock:[],records:[],warnings:[],preserved:['geometry','positions','rotations','colors','physics metrics','assembly sequences','physical test records'],recolored:false,deleted:0};
 const defaults=new Map(defaultCatalog.map(t=>[t.id,t]));
 function migrateCatalog(catalog,scope){
   const original=Array.isArray(catalog)?catalog:defaultCatalog;
   const migrated=original.map(t=>{const next=clone(t),authoritative=defaults.get(t.id);if(authoritative&&!isCustom(t)&&data.inventoryVersion!==INVENTORY_VERSION){next.legacyInventory={quantity:t.quantity,colorInventory:clone(t.colorInventory??null),colorEnabled:clone(t.colorEnabled??null)};next.quantity=authoritative.quantity;next.colorInventory=clone(authoritative.colorInventory);next.colorEnabled=clone(authoritative.colorEnabled??authoritative.colorInventory);next.colors=clone(authoritative.colors);next.inventoryVersion=INVENTORY_VERSION;next.inventoryOrigin='original';report.changedStock.push({scope,type:t.id,before:next.legacyInventory,after:{quantity:next.quantity,colorInventory:clone(next.colorInventory)}});}else if(data.inventoryVersion!==INVENTORY_VERSION&&!validateInventory([next]).passed){next.historicalInventory={quantity:t.quantity,colorInventory:clone(t.colorInventory??null),colorEnabled:clone(t.colorEnabled??null)};next.quantity=0;next.colorInventory=Object.fromEntries(['red','green','yellow','blue'].map(c=>[c,0]));next.colorEnabled={...next.colorInventory};next.inventoryVersion=INVENTORY_VERSION;next.inventoryOrigin='unverified-custom';next.inventoryVerificationRequired=true;report.warnings.push(`${scope}: ${t.id} custom stock was incomplete or inconsistent; original counts are preserved in historicalInventory. Its enabled stock is zero until verified.`);}return next;});
   // Preserve a removed known category as disabled rather than lose its physical stock.
   if(original.some(t=>defaults.has(t.id))&&data.inventoryVersion!==INVENTORY_VERSION)for(const t of defaultCatalog)if(!migrated.some(p=>p.id===t.id))migrated.push({...clone(t),colorEnabled:Object.fromEntries(Object.keys(t.colorInventory||{}).map(c=>[c,0])),migrationNote:'Known physical category restored as disabled; previous catalog omission preserved as an exclusion.'});
   return migrated;
 }
 const oldCatalog=clone(Array.isArray(data.catalog)?data.catalog:defaultCatalog);
 project.catalog=migrateCatalog(oldCatalog,'project');project.settings={...settingsDefaults,...project.settings};project.inventoryVersion=INVENTORY_VERSION;project.version='2.0.0';
 const catalogValidation=validateInventory(project.catalog);if(!catalogValidation.passed)report.warnings.push(...catalogValidation.errors);
 function process(record,path,sourceCatalog=oldCatalog,currentCatalog=project.catalog){
   if(!Array.isArray(record.instances))return;
   if(path!=='active'&&Array.isArray(record.catalog)){sourceCatalog=clone(record.catalog);record.catalog=migrateCatalog(record.catalog,path+'.catalog');currentCatalog=record.catalog;}
   if(Array.isArray(record.referenceCatalog)){sourceCatalog=clone(record.referenceCatalog);record.referenceCatalog=migrateCatalog(record.referenceCatalog,path+'.referenceCatalog');currentCatalog=record.referenceCatalog;}
   const settings={...settingsDefaults,...project.settings,...record.referenceSettings,...record.settings};
   const check=exactInventoryCheck(record.instances,currentCatalog);
   record.inventoryVersion=INVENTORY_VERSION;record.inventoryValidation=check;record.inventoryStatus=check.passed?'valid':'inventory-invalid';
   let evidencePreserved=false,reuseEligible=false;
   if(record.validation){
     const v=record.validation;v.legacyStatus??=v.status;v.legacyPassed??=v.passed;v.legacyFingerprint??=v.fingerprint;v.previousInventoryGate??=clone(v.gates?.find(g=>g.id==='inventory')??null);
     evidencePreserved=!!(v.nominal||v.assembly||v.metrics);
     const baseline=v.settled?.length===record.instances.length?v.settled:record.instances;
     const actualEvidence=PHYSICAL.every(id=>v.gates?.find(g=>g.id===id)?.passed===true)&&v.nominal?.passed===true&&v.assembly?.passed===true&&v.engineVersion===ENGINE_VERSION;
     let legacyModelMatches=false;try{legacyModelMatches=v.legacyFingerprint===validationFingerprint(sourceCatalog,normalizedSettings(settings));}catch{}
     const overrides=unsupportedPhysicalOverrides(record.instances,currentCatalog);
     if(trusted&&actualEvidence&&!overrides.length&&(v.physicalEvidence||legacyModelMatches)){
       if(!v.physicalEvidence)attachPhysicalEvidence(v,baseline,currentCatalog,settings,'local');
       const reused=reusePhysicalValidation(v,record.instances,currentCatalog,settings);record.validation=reused;reuseEligible=reused.reuse?.passed===true;
     }else{
       v.passed=false;v.inventoryVersion=INVENTORY_VERSION;v.inventory=check;v.evidenceTrust=trusted?'historical':'imported';v.historicalOnly=!trusted;if(v.physicalEvidence&&!trusted)v.physicalEvidence.trust='imported';
       let gate=v.gates?.find(g=>g.id==='inventory');if(gate)Object.assign(gate,{passed:check.passed,detail:check.passed?'Current exact geometry-color inventory passed.':check.errors.join(' ')});
       v.status=check.passed?'Historical physical evidence · revalidation required':'inventory-invalid';
       v.migrationReason=!trusted?'Imported reports are retained as untrusted history.':overrides.length?overrides.join(' '):'The original physical parameter snapshot could not be proven unchanged.';
     }
   }
   let repair=null;
   if(!check.passed){try{const proposal=assignColors(record.instances,currentCatalog,{mode:'geometry',objective:'minChanges',budget:10000,limit:1});repair={passed:proposal.passed,complete:proposal.complete,reason:proposal.reason,conflicts:proposal.conflicts,suggestions:proposal.suggestions,instances:proposal.passed?proposal.instances:undefined};record.inventoryRepairProposal=repair;}catch(e){repair={passed:false,complete:false,reason:e.message};record.inventoryRepairProposal=repair;}}
   report.records.push({path,pieces:record.instances.length,status:record.inventoryStatus,deficits:clone(check.deficits??[]),errors:clone(check.errors??[]),physicalEvidencePreserved:evidencePreserved,physicalReuseEligible:reuseEligible,colorRepairFeasible:repair?.passed??null});
 }
 process(project,'active');
 const collectionNames=['gallery','constructions','results','savedProjects','collections'];
 function walk(owner,path){for(const name of collectionNames)if(Array.isArray(owner[name]))owner[name].forEach((record,index)=>{if(!record||typeof record!=='object')return;process(record,`${path}.${name}[${index}]`);walk(record,`${path}.${name}[${index}]`);});}
 walk(project,'project');
 // Saved checkpoints may retain historical evidence but must not silently re-accept v1 stock.
 if(project.checkpoint&&(!trusted||data.inventoryVersion!==INVENTORY_VERSION)){project.historicalCheckpoints??=[];project.historicalCheckpoints.push(clone(project.checkpoint));project.checkpoint=null;report.warnings.push('The old or imported search checkpoint was retained as history; start a new trusted search under exact inventory.');}
 delete project.migrationTrust;delete project.trustedLocal;
 project.migration={schema:'blocklab-migration-v2',inventoryVersion:INVENTORY_VERSION,at:new Date().toISOString(),trust:report.trust,fromInventoryVersion:report.fromVersion,records:report.records.length};
 return {project,report,backup};
}
