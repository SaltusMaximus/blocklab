import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import assert from 'node:assert/strict';
import sharp from 'sharp';
import {DEFAULT_CATALOG} from '../src/catalog.js';
import {DEFAULT_PHYSICS} from '../src/physics.js';
import {VERSION,csv} from '../src/persistence.js';
import {inventoryCheck,INVENTORY_COLORS} from '../src/inventory.js';
import {constructionBounds} from '../src/search.js';
import {constructionKey} from '../src/uniqueness.js';
import {reusePhysicalValidation} from '../src/validation.js';
import {colorBillOfMaterials,colorPrintableHTML} from '../src/color-exports.js';
import {renderViewSVG} from './render-construction-views.mjs';

const root=fileURLToPath(new URL('../',import.meta.url));
const output=path.join(root,'public/library');
const read=file=>JSON.parse(fs.readFileSync(path.join(root,file),'utf8'));
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const categories={
 'example-1':'Stacks','example-2':'Bridges','example-3':'Arches','example-4':'Pavilions',
 'large25-viaduct':'Bridges','large25-ziggurat':'Stepped forms','large25-arcaded-wall':'Arches',
 'large50-courtyard':'Walls','large50-stepped-wall':'Walls','large50-pavilion':'Pavilions',
};
const evolvedNames={'evolution-42-ev-42-15':'Mixed skyline','evolution-42-ev-42-17':'Low skyline','evolution-42-ev-42-12':'Tiered skyline','evolution-42-ev-42-54':'Tall mixed skyline'};

function sourceRecords(){
 const sources=[{file:'examples/all-examples.json',group:'Original collection'},{file:'examples/evolution-25-proof.json',group:'Evolved studies'},{file:'examples/evolution-50-proof.json',group:'Evolved studies'}];
 if(fs.existsSync(path.join(root,'examples/library-new.json')))sources.push({file:'examples/library-new.json',group:'New library'});
 return sources.flatMap(source=>{const data=read(source.file);return (data.results||data.runs?.flatMap(r=>r.bestCandidates)||[]).map(result=>({result,catalog:data.catalog||DEFAULT_CATALOG,settings:{...DEFAULT_PHYSICS,...data.settings,...result.validation?.settings},...source}));});
}

function assertRecordedProof(record){
 const {result:r,catalog,settings}=record,v=r.validation;
 assert(r.instances?.length&&v?.passed,'A library entry needs a complete recorded proof.');
 assert(inventoryCheck(r.instances,catalog).passed,'A library entry exceeds source stock.');
 assert(reusePhysicalValidation(v,r.instances,catalog,settings).passed,'Recorded physical signatures no longer match: '+r.id);
 assert.equal(v.gates.length,8);assert(v.gates.every(g=>g.passed));
 assert(v.nominal.passed&&v.nominal.metrics.time>=10);
 assert(v.robustness.passed&&v.robustness.trials===3&&v.robustness.passedTrials===3);
 assert(v.robustness.runs.every(run=>run.passed&&run.metrics.time>=10));
 assert(v.assembly.passed&&v.assembly.steps.length===r.instances.length&&v.assembly.steps.every(step=>step.prefixDurationSeconds>=10));
}

function makeItem(record){
 const {result:r,catalog,group,file}=record;
 const id='library-'+r.id.toLowerCase().replace(/[^a-z0-9-]+/g,'-'),name=evolvedNames[r.id]||r.name||'Mixed construction';
 const bounds=constructionBounds(r.instances,catalog),typeColorCounts={},typeCounts={},colorCounts=Object.fromEntries(INVENTORY_COLORS.map(c=>[c,0]));
 for(const p of r.instances){typeCounts[p.type]=(typeCounts[p.type]||0)+1;colorCounts[p.color]++;typeColorCounts[p.type]??={};typeColorCounts[p.type][p.color]=(typeColorCounts[p.type][p.color]||0)+1;}
 const category=categories[r.id]||'Mixed forms',tags=[group,r.instances.length+' pieces'];
 if(typeCounts.P08)tags.push('arches');if(typeCounts.P06)tags.push('cylinders');if(typeCounts.P05||typeCounts.P09)tags.push('triangles');
 if(r.fitness?.features?.details?.stackedFraction>.5)tags.push('stacked');
 const views=Object.fromEntries(['isometric','front','side'].map(view=>[view,'library/views/'+id+'-'+view+'.png']));
 return {id,name,pieceCount:r.instances.length,category,tags,heightMm:Math.round(bounds.y*10)/10,widthMm:Math.round(bounds.x*10)/10,depthMm:Math.round(bounds.z*10)/10,typeCounts,colorCounts,typeColorCounts,views,
  projectUrl:'library/projects/'+id+'.json',bomUrl:'library/parts/'+id+'.csv',assemblyUrl:'library/assembly/'+id+'.html',
  evidence:{passed:true,gates:8,durationSeconds:10,robustTrials:3,prefixCount:r.instances.length},
  source:{group,file,recordId:r.id,seed:r.seed??record.settings.seed,algorithm:r.evolution?.version||null},
 };
}

export async function buildConstructionLibrary({allowPartial=false}={}){
 const records=sourceRecords();
 if(!allowPartial)assert.equal(records.length,24,'The complete library requires 24 verified constructions.');
 const seen=new Set(),items=[],proofs=[];
 for(const record of records){assertRecordedProof(record);const key=constructionKey(record.result.instances,record.catalog,{level:'geometry',precisionMm:1,mirrorEquivalent:true});assert(!seen.has(key),'Paint-only or mirrored duplicate: '+record.result.id);seen.add(key);}
 for(const directory of ['views','projects','parts','assembly'])fs.mkdirSync(path.join(output,directory),{recursive:true});
 for(const record of records){
  const item=makeItem(record),r={...record.result,name:item.name};
  const write=(relative,data)=>fs.writeFileSync(path.join(root,'public',relative),data);
  const project={version:VERSION,inventoryVersion:'2.0',title:item.name,catalog:record.catalog,settings:record.settings,instances:r.instances,validation:r.validation,libraryReference:{id:item.id,source:item.source},evolution:r.evolution,fitness:r.fitness};
  write(item.projectUrl,JSON.stringify(project));
  write(item.bomUrl,csv(colorBillOfMaterials(r.instances,record.catalog)));
  write(item.assemblyUrl,colorPrintableHTML(r.instances,record.catalog,r.validation,item.name));
  for(const view of ['isometric','front','side']){
   const imagePath=path.join(root,'public',item.views[view]);
   if(!fs.existsSync(imagePath)){
    const svg=await renderViewSVG(r,record.catalog,view,sharp);
    write(item.views[view].replace('.png','.svg'),svg);
    const raster=svg.match(/href="data:image\/png;base64,([^"]+)"/);
    assert(raster,'The engineering renderer must return its exact mesh raster.');
    await sharp(Buffer.from(raster[1],'base64')).trim().resize(1140,740,{fit:'contain',background:'#eef2ed'}).extend({top:30,bottom:30,left:30,right:30,background:'#eef2ed'}).png().toFile(imagePath);
   }
   const metadata=await sharp(imagePath).metadata();
   if(metadata.hasAlpha||metadata.width!==1200||metadata.height!==800)fs.writeFileSync(imagePath,await sharp(imagePath).resize(1200,800,{fit:'contain',background:'#eef2ed'}).flatten({background:'#eef2ed'}).png().toBuffer());
  }
  items.push(item);proofs.push({id:item.id,count:item.pieceCount,source:item.source,nominalSeconds:r.validation.nominal.metrics.time,robustnessTrials:r.validation.robustness.trials,prefixes:r.validation.assembly.steps.length,minimumPrefixSeconds:Math.min(...r.validation.assembly.steps.map(s=>s.prefixDurationSeconds)),allEightGates:true,physicalSignatureMatched:true});
  console.log(JSON.stringify({libraryEntry:item.id,pieces:item.pieceCount,views:3}));
 }
 items.sort((a,b)=>a.pieceCount-b.pieceCount||a.name.localeCompare(b.name));
 const manifest={version:'1.0',inventoryVersion:'2.0',title:'BlockLab construction library',independentAlternatives:true,recordedEvidenceOnly:true,items};
 fs.writeFileSync(path.join(output,'index.json'),JSON.stringify(manifest,null,2));
 const thumbnails=await Promise.all(items.map(async(item,index)=>({input:await sharp(path.join(root,'public',item.views.isometric)).resize(280,180,{fit:'contain',background:'#eef2ed'}).png().toBuffer(),left:10+(index%4)*300,top:100+Math.floor(index/4)*250})));
 const labels=items.map((item,index)=>{const words=item.name.split(' '),lines=[''];for(const word of words){const last=lines.length-1;if((lines[last]+' '+word).trim().length>34)lines.push(word);else lines[last]=(lines[last]+' '+word).trim();}const x=18+(index%4)*300,y=303+Math.floor(index/4)*250;return lines.slice(0,2).map((line,n)=>`<text x="${x}" y="${y+n*18}" font-size="15" font-weight="600">${esc(line)}</text>`).join('')+`<text x="${x}" y="${y+40}" font-size="14" fill="#5c6f62">${item.pieceCount} pieces · ${item.heightMm} mm high</text>`;}).join('');
 const overlay=Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="1600"><g font-family="Arial,sans-serif" fill="#203e2e"><text x="20" y="43" font-size="30" font-weight="700">BlockLab construction library</text><text x="20" y="73" font-size="17">${items.length} different constructions · source simulations verified · independent alternatives</text>${labels}</g></svg>`);
 await sharp({create:{width:1200,height:1600,channels:3,background:'#ffffff'}}).composite([...thumbnails,{input:overlay,left:0,top:0}]).png().toFile(path.join(output,'overview.png'));
 const rel=file=>file.replace(/^library\//,'');
 const cards=items.map(item=>`<article><img src="${rel(item.views.isometric)}" alt="${esc(item.name)} isometric view"><h2>${esc(item.name)}</h2><p>${item.pieceCount} pieces · ${item.heightMm} mm high · ${esc(item.category)}</p><nav>${Object.entries(item.views).map(([view,file])=>`<a href="${rel(file)}" download>${view} PNG</a> <a href="${rel(file.replace('.png','.svg'))}" download>SVG</a>`).join(' ')}</nav><p><a href="${rel(item.projectUrl)}" download>Project JSON</a> · <a href="${rel(item.bomUrl)}" download>Parts CSV</a> · <a href="${rel(item.assemblyUrl)}">Assembly instructions</a></p></article>`).join('');
 fs.writeFileSync(path.join(output,'catalog.html'),`<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>BlockLab construction library</title><style>body{font:16px/1.6 system-ui;color:#213b30;background:#f0f4ef;margin:35px auto;padding:0 24px;max-width:1200px}h1{font-size:36px}.grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(280px,1fr));gap:20px}article{padding:18px;border:1px solid #cbd8cc;background:#fff;border-radius:10px}img{width:100%;aspect-ratio:3/2;object-fit:contain;background:#eef2ed}h2{font-size:20px}a{color:#235c45;margin-right:8px}nav{font-size:14px}</style><h1>Construction library</h1><p>${items.length} different constructions, including ten new designs. Each is an independent alternative using the original set.</p><p>All recorded source simulations passed eight gates, three uncertainty trials and every assembly step. Dimensions remain estimates; no real-world test is claimed. Open a project in BlockLab and validate under your current stock and settings.</p><div class="grid">${cards}</div></html>`);
 const report={createdAt:new Date().toISOString(),entries:items.length,distinctGeometries:seen.size,newDesigns:items.filter(i=>i.source.group==='New library').length,counts:items.reduce((out,i)=>(out[i.pieceCount]=(out[i.pieceCount]||0)+1,out),{}),views:items.length*3,proofs};
 fs.writeFileSync(path.join(root,'docs/library-verification.json'),JSON.stringify(report,null,2));
 console.log(JSON.stringify({libraryComplete:!allowPartial,entries:items.length,newDesigns:report.newDesigns,counts:report.counts,views:report.views}));
 return manifest;
}

if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url))await buildConstructionLibrary({allowPartial:process.argv.includes('--allow-partial')});
