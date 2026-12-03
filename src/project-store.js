import {sanitizeProject} from './persistence.js';
import {migrateProject} from './migration.js';
import {DEFAULT_CATALOG} from './catalog.js';
import {DEFAULT_PHYSICS} from './physics.js';
import {normalizeColorConfig} from './colors.js';
import {encodeStoredJSON,decodeStoredJSON} from './storage-codec.js';
import {competitionConfigForPersistence,restoreCompetitionMatch} from './competition-state.js';

export const STORAGE_KEY='blocklab-project-v2';
export const LEGACY_STORAGE_KEY='blocklab-project-v1';
const clone=v=>structuredClone(v);
function checkedProject(migrated){
 const p=migrated.project,safe=sanitizeProject(p);safe.validation=p.validation||null;safe.gallery=[];safe.quarantinedRecords=clone(p.quarantinedRecords||[]);
 for(const r of p.gallery||[]){try{const checked=sanitizeProject({...p,catalog:r.catalog||r.referenceCatalog||p.catalog,instances:r.instances,config:undefined});safe.gallery.push({...r,instances:checked.instances})}catch(error){safe.quarantinedRecords.push({record:clone(r),reason:error.message})}}
 safe.config??={};safe.config.color=normalizeColorConfig(safe.config.color||{mode:'geometry'});
 safe.competitionConfig=competitionConfigForPersistence(p.competitionConfig);
 safe.competitionMatch=restoreCompetitionMatch(p.competitionMatch,safe.catalog,{trustedLocal:migrated.report.trust==='local',settings:safe.settings,reservations:safe.constructionMode==='simultaneous'?safe.reservations||[]:[]});
 safe.inventoryVersion='2.0';safe.migrationReport=migrated.report;safe.historicalCheckpoints=p.historicalCheckpoints||[];
 // A v2 checkpoint is valid only for its own model and constraints; old checkpoints remain historical.
 safe.checkpoint=p.inventoryVersion==='2.0'&&migrated.report.fromVersion==='2.0'&&migrated.report.trust==='local'?clone(p.checkpoint||migrated.backup?.checkpoint||null):null;
 return safe;
}
export function prepareImportedProject(value){return checkedProject(migrateProject({...clone(value),migrationTrust:'imported',trustedLocal:false},DEFAULT_CATALOG,DEFAULT_PHYSICS))}
export function loadProjectV2(storage=globalThis.localStorage){
 if(!storage)return null;let current,legacy;
 try{current=storage.getItem(STORAGE_KEY);legacy=storage.getItem(LEGACY_STORAGE_KEY)}catch(error){return {catalog:clone(DEFAULT_CATALOG),instances:[],gallery:[],validation:null,title:'Project storage unavailable',inventoryVersion:'2.0',recovery:{reason:error.message,originalJSON:null,key:STORAGE_KEY},quarantinedRecords:[],migrationBackupKey:null}}
 const raw=current||legacy;if(!raw)return null;
 let backupKey;
 try{
  const data=decodeStoredJSON(raw);if(!current||data.inventoryVersion!=='2.0'){
   backupKey='blocklab-phase1-backup';
   // The original v1 key is never overwritten. The dedicated backup is additive.
   if(storage.getItem(backupKey)==null)try{storage.setItem(backupKey,raw)}catch{backupKey=LEGACY_STORAGE_KEY}
  }
  const result=checkedProject(migrateProject({...data,migrationTrust:'local'},DEFAULT_CATALOG,DEFAULT_PHYSICS));
  result.migrationBackupKey=backupKey||data.migrationBackupKey||null;return result;
 }catch(error){
  // Corrupt or unsupported data remains retrievable instead of being deleted.
  return {catalog:clone(DEFAULT_CATALOG),instances:[],gallery:[],validation:null,title:'Project recovery required',inventoryVersion:'2.0',recovery:{reason:error.message,originalJSON:raw,key:current?STORAGE_KEY:LEGACY_STORAGE_KEY},quarantinedRecords:[],migrationBackupKey:backupKey||(current?STORAGE_KEY:LEGACY_STORAGE_KEY)};
 }
}
export function saveProjectV2(data,storage=globalThis.localStorage){storage.setItem(STORAGE_KEY,encodeStoredJSON(JSON.stringify({...data,version:'2.4.0',inventoryVersion:'2.0',savedAt:new Date().toISOString()})))}
export function originalBackup(storage=globalThis.localStorage){return storage?.getItem('blocklab-phase1-backup')||storage?.getItem(LEGACY_STORAGE_KEY)||null}
