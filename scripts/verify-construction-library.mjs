import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {fileURLToPath} from 'node:url';
import sharp from 'sharp';
import {DEFAULT_CATALOG} from '../src/catalog.js';
import {DEFAULT_PHYSICS} from '../src/physics.js';
import {validateLibraryManifest,prepareLibrarySelection} from '../src/construction-library.js';
import {constructionKey} from '../src/uniqueness.js';
import {reusePhysicalValidation} from '../src/validation.js';

export async function verifyConstructionLibrary(directory){
 const base=path.resolve(directory),manifest=JSON.parse(fs.readFileSync(path.join(base,'library/index.json'),'utf8'));
 const checked=validateLibraryManifest(manifest);assert(checked.passed,checked.errors.join('; '));
 assert.equal(manifest.items.length,24);assert.equal(manifest.items.filter(i=>i.source.group==='New library').length,10);
 const geometries=new Set(),counts={};let images=0,prefixes=0;
 for(const item of manifest.items){
  const read=relative=>{const file=path.resolve(base,relative);assert(file.startsWith(base+path.sep));assert(fs.statSync(file).size>0);return fs.readFileSync(file);};
  const project=JSON.parse(read(item.projectUrl));
  assert.equal(project.instances.length,item.pieceCount);
  assert(reusePhysicalValidation(project.validation,project.instances,project.catalog,project.settings).passed,'Source proof mismatch: '+item.id);
  const selection=prepareLibrarySelection(item,project,DEFAULT_CATALOG,DEFAULT_PHYSICS);
  assert.equal(selection.instances.length,item.pieceCount);assert.equal(selection.validation.passed,false);assert.equal(selection.validation.historicalOnly,true);
  assert(selection.instances.every(p=>!p.physicalId));assert(!selection.record.referenceCatalog&&!selection.record.referenceSettings);
  geometries.add(constructionKey(project.instances,project.catalog,{level:'geometry',precisionMm:1,mirrorEquivalent:true}));
  prefixes+=project.validation.assembly.steps.length;counts[item.pieceCount]=(counts[item.pieceCount]||0)+1;
  read(item.bomUrl);read(item.assemblyUrl);
  for(const view of ['isometric','front','side']){const info=await sharp(read(item.views[view])).metadata();assert.equal(info.width,1200);assert.equal(info.height,800);assert.equal(info.format,'png');assert.equal(info.hasAlpha,false);assert(read(item.views[view].replace('.png','.svg')).toString().includes('<svg'));images++;}
 }
 assert.equal(geometries.size,24);assert.equal(images,72);assert.equal(prefixes,488);
 assert(readOnlyAsset(base,'library/catalog.html').includes('24 different constructions'));readOnlyAsset(base,'library/overview.png');
 return {entries:manifest.items.length,newDesigns:10,distinctGeometries:geometries.size,views:images,assemblyPrefixes:prefixes,sourceProofsMatched:true,opensAsHistoricalDraft:true,counts};
}
function readOnlyAsset(base,relative){const file=path.resolve(base,relative);assert(file.startsWith(base+path.sep));assert(fs.statSync(file).size>0);return fs.readFileSync(file).toString();}
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 const directory=process.argv[2]||fileURLToPath(new URL('../public/',import.meta.url));console.log(JSON.stringify(await verifyConstructionLibrary(directory),null,2));
}
