import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {performance} from 'node:perf_hooks';
import crypto from 'node:crypto';
import {DEFAULT_CATALOG} from '../src/catalog.js';
import {DEFAULT_PHYSICS,instanceBounds} from '../src/physics.js';
import {staticCheck,runDynamicValidation,insertionCheck} from '../src/validation.js';
import {inventoryCheck} from '../src/inventory.js';
import {normalizeSearchConfig,proceduralCandidate,seededRandom,constructionBounds} from '../src/search.js';
import {constructionKey} from '../src/uniqueness.js';

const root=fileURLToPath(new URL('../',import.meta.url));
const args=process.argv.slice(2),option=(key,fallback)=>{const at=args.indexOf(key);return at<0?fallback:args[at+1]},csvNumbers=value=>String(value).split(',').map(Number);
const counts=csvNumbers(option('--counts','25,50')),seeds=csvNumbers(option('--seeds','11,42,137')),samples=Number(option('--samples',24));
const mean=values=>values.length?values.reduce((n,v)=>n+v,0)/values.length:null;
const median=values=>{if(!values.length)return null;const a=values.toSorted((a,b)=>a-b),i=Math.floor(a.length/2);return a.length%2?a[i]:(a[i-1]+a[i])/2};
const types=new Map(DEFAULT_CATALOG.map(t=>[t.id,t]));
function candidateDescriptor(instances,statics){
 const bounds=constructionBounds(instances,DEFAULT_CATALOG),parent=instances.map((_,i)=>i),find=i=>parent[i]===i?i:(parent[i]=find(parent[i]));
 for(const c of statics.contacts||[])if(c.lower>=0){const a=find(c.upper),b=find(c.lower);parent[a]=b}
 const groups=new Map();for(let i=0;i<instances.length;i++){const r=find(i);groups.set(r,(groups.get(r)||0)+1)}
 return {heightMm:bounds.y,widthMm:Math.max(bounds.x,bounds.z),stackedFraction:instances.filter(p=>instanceBounds(p,types.get(p.type)).min.y>.5).length/instances.length,largestContactComponentFraction:Math.max(0,...groups.values())/instances.length,minimumMarginMm:Number.isFinite(statics.minimumMarginMm)?statics.minimumMarginMm:null,distinctShapes:new Set(instances.map(p=>p.type)).size,independentStaticPassed:statics.passed,independentStaticErrors:statics.passed?[]:statics.errors};
}
function summarize(rows){
 const viable=rows.filter(r=>r.staticPassed),valid=rows.filter(r=>r.inventoryPassed);
 return {attempted:rows.length,placed:rows.filter(r=>r.placed).length,inventoryValid:valid.length,staticPassed:viable.length,uniqueGeometries:new Set(rows.filter(r=>r.geometryKey).map(r=>r.geometryKey)).size,meanPlanningMs:mean(rows.map(r=>r.elapsedMs)),medianStaticViableHeightMm:median(viable.map(r=>r.descriptor.heightMm)),meanStaticViableStackedFraction:mean(viable.map(r=>r.descriptor.stackedFraction)),meanStaticViableContactComponent:mean(viable.map(r=>r.descriptor.largestContactComponentFraction))};
}
function descriptorDiversity(descriptors){const distances=[];for(let i=0;i<descriptors.length;i++)for(let j=i+1;j<descriptors.length;j++){const a=descriptors[i],b=descriptors[j];distances.push((Math.abs(a.heightMm-b.heightMm)/500+Math.abs(a.widthMm-b.widthMm)/400+Math.abs(a.stackedFraction-b.stackedFraction)+Math.abs(a.largestContactComponentFraction-b.largestContactComponentFraction)+Math.abs(a.distinctShapes-b.distinctShapes)/9)/5)}return mean(distances)}
function evolutionDescriptor(candidate){const d=candidate.fitness?.features?.details;if(!d)throw Error('Evolution candidates need recorded feature details.');return {heightMm:d.heightMm,widthMm:Math.max(d.widthMm,d.depthMm),stackedFraction:d.stackedFraction,largestContactComponentFraction:d.largestConnectedFraction,minimumMarginMm:d.minimumMarginMm,distinctShapes:d.types,componentModel:d.cohesionModel??'Conservative supporting-parent tree, not all physical contacts',independentStaticPassed:null}}
function preferenceWithoutNovelty(candidate){const f=candidate.fitness,keys=Object.keys(f.weights).filter(k=>k!=='novelty'),sum=keys.reduce((n,k)=>n+f.weights[k],0);return sum?keys.reduce((n,k)=>n+f.weights[k]*f.features[k],0)/sum:null}
async function baseline(){
 const runs=[];
 for(const count of counts)for(const seed of seeds){const rng=seededRandom(seed),config=normalizeSearchConfig({count,category:'explore',budget:samples,targetResults:1,seed},DEFAULT_CATALOG),rows=[];
  for(let n=0;n<samples;n++){const start=performance.now(),instances=proceduralCandidate(config,DEFAULT_CATALOG,rng);if(!instances){rows.push({attempt:n+1,placed:false,inventoryPassed:false,staticPassed:false,elapsedMs:performance.now()-start});continue}const inventory=inventoryCheck(instances,DEFAULT_CATALOG),statics=staticCheck(instances,DEFAULT_CATALOG,DEFAULT_PHYSICS);rows.push({attempt:n+1,placed:true,inventoryPassed:inventory.passed,staticPassed:statics.passed,geometryKey:constructionKey(instances,DEFAULT_CATALOG,{level:'geometry'}),descriptor:candidateDescriptor(instances,statics),elapsedMs:performance.now()-start})}
  const run={count,seed,summary:summarize(rows),candidates:rows};runs.push(run);console.log(JSON.stringify({mode:'planning-baseline',count,seed,...run.summary}));
 }
 return {kind:'planning-only-baseline',createdAt:new Date().toISOString(),settings:DEFAULT_PHYSICS,counts,seeds,samples,physicalValidationPerformed:false,interpretation:'Inventory and planar static screening are real. No nominal, Monte Carlo or assembly release was executed by this benchmark. Static viability is not accepted physical evidence.',runs};
}

let report;
if(args.includes('--probe-insertion-audit')){
 const {decodeGenome}=await import('../src/evolution.js'),sourcePath=option('--probe-insertion-audit'),source=JSON.parse(fs.readFileSync(path.resolve(root,sourcePath),'utf8')),rows=[];
 for(const run of source.runs||[])for(const c of run.bestCandidates||[]){const genome=c.genome??c.evolution?.genome;if(!genome)continue;const decoded=decodeGenome(genome,DEFAULT_CATALOG,run.config,DEFAULT_PHYSICS);if(!decoded.passed)throw Error('Positive-control genome did not decode.');const probe=await runDynamicValidation(decoded.instances,DEFAULT_CATALOG,{...DEFAULT_PHYSICS,duration:1,robustTrials:0}),byId=new Map(probe.settled.map(p=>[p.id,p])),placed=[],failures=[];
  for(const [index,initial]of decoded.instances.entries()){const active=byId.get(initial.id),pathCheck=insertionCheck(active,placed,DEFAULT_CATALOG,DEFAULT_PHYSICS),parent=decoded.nodes[index].parent,parentId=parent>=0?decoded.instances[parent].id:null;if(!pathCheck.passed)failures.push({index:index+1,id:active.id,type:active.type,parentId,ownParentBlocks:parentId?pathCheck.obstacles.includes(parentId):false,obstacles:pathCheck.obstacles,position:active.position});placed.push(active);}
  const row={id:c.id,count:run.count,retained:failures.length===0,failures,priorFullProofPassed:c.validation?.passed===true,probePassed:probe.passed,probeMetrics:probe.metrics,geometryKey:constructionKey(decoded.instances,DEFAULT_CATALOG,{level:'geometry'})};rows.push(row);console.log(JSON.stringify({id:c.id,count:run.count,retained:row.retained,failures:failures.length,firstFailure:failures[0]??null,priorFullProofPassed:row.priorFullProofPassed,probeMaxDisplacementMm:probe.metrics.maxDisplacementMm}));
 }
 report={kind:'probe-settled-insertion-positive-control',createdAt:new Date().toISOString(),source:sourcePath,fullPhysicalValidationPerformed:false,scope:'One-second actual release and original decoder-order prefix insertion checks. Full acceptance is retained from the prior report; this audit does not perform or replace its complete proof.',rows};
}else if(args.includes('--support-audit')){
 const {decodeGenome}=await import('../src/evolution.js'),source=JSON.parse(fs.readFileSync(path.resolve(root,option('--support-audit')),'utf8')),rows=[];
 for(const run of source.runs||[])for(const c of run.bestCandidates||[]){const genome=c.genome??c.evolution?.genome;if(!genome)continue;const decoded=decodeGenome(genome,DEFAULT_CATALOG,run.config,DEFAULT_PHYSICS),bearing={};if(decoded.passed)for(const node of decoded.nodes)if(node.parent>=0){const type=types.get(decoded.instances[node.parent].type);bearing[type.kind]=(bearing[type.kind]||0)+1}const row={count:run.count,seed:run.seed,effort:run.effort,id:c.id,decoded:decoded.passed,bearingByKind:bearing,archBearingChildren:bearing.arch||0,heightMm:decoded.bounds?.y};rows.push(row);console.log(JSON.stringify(row));}
 report={kind:'support-parent-audit',createdAt:new Date().toISOString(),physicalValidationPerformed:false,source:option('--support-audit'),rows};
}else if(args.includes('--baseline'))report=await baseline();
else if(args.includes('--plan')||args.includes('--full')){
 const algorithmSourceSHA256=crypto.createHash('sha256').update(fs.readFileSync(new URL('../src/evolution.js',import.meta.url))).digest('hex');
 const {planEvolution,runEvolution,normalizeEvolutionConfig}=await import('../src/evolution.js');
 const full=args.includes('--full'),efforts=String(option('--efforts',full?'balanced':'quick,balanced,thorough')).split(','),runSeeds=args.includes('--seeds')?seeds:full?[42]:seeds,runs=[];
 for(const count of counts)for(const effort of efforts)for(const seed of runSeeds){
  const input={count,effort,seed,targetResults:Number(option('--results',full?1:3))};
  for(const [flag,key]of [['--population','population'],['--generations','generations'],['--physics-budget','physicsBudget']])if(args.includes(flag))input[key]=Number(option(flag));
  if(args.includes('--weights'))input.weights=JSON.parse(option('--weights'));
  let lastProgress='';const hooks=full?{onProgress:p=>{const assembly=Number(String(p.stage).match(/Assembly\s+(\d+)/i)?.[1]??0),key=[p.phase,p.generation,Math.floor((p.candidates??0)/4),p.physicalChecks,Math.floor(assembly/5),p.validated,String(p.stage).replace(/\d+(?:\.\d+)?/g,'#')].join('|');if(key!==lastProgress){lastProgress=key;console.log(JSON.stringify({progress:true,count,effort,seed,phase:p.phase,generation:p.generation,candidates:p.candidates,physicalChecks:p.physicalChecks,validated:p.validated,stage:p.stage}));}}}:{};
  const config=normalizeEvolutionConfig(input,DEFAULT_CATALOG),start=performance.now(),result=await (full?runEvolution:planEvolution)(config,DEFAULT_CATALOG,DEFAULT_PHYSICS,hooks);
  const candidates=full?result.results:result.candidates;if(!Array.isArray(candidates))throw Error('Evolution benchmark needs the candidates/results array.');
  if(full)for(const c of candidates){const v=c.validation;if(!v?.passed||v.gates?.length!==8||v.gates.some(g=>g.passed!==true)||!inventoryCheck(c.instances,DEFAULT_CATALOG).passed||c.instances.length!==count)throw Error('An accepted benchmark result lacks a complete exact-count certificate.');if(v.settings.duration!==10||v.robustness.passedTrials!==3||v.assembly.steps.length!==count||v.assembly.steps.some(s=>s.prefixDurationSeconds<9.99))throw Error('The benchmark must retain default 10-second/three-trial/all-prefix verification.');}
  const top=candidates.slice(0,Math.max(3,config.targetResults)),keys=candidates.map(c=>constructionKey(c.instances,DEFAULT_CATALOG,{level:'geometry'})),descriptors=top.map(evolutionDescriptor),auditLimit=Math.min(top.length,Number(option('--static-checks',full?0:1)));
  for(let i=0;i<auditLimit;i++){const actual=staticCheck(top[i].instances,DEFAULT_CATALOG,DEFAULT_PHYSICS);descriptors[i].independentStaticPassed=actual.passed;descriptors[i].independentStaticErrors=actual.passed?[]:actual.errors;descriptors[i].independentContactComponent=candidateDescriptor(top[i].instances,actual).largestContactComponentFraction;}
  const run={count,seed,effort,config,elapsedMs:performance.now()-start,stats:result.stats,candidateCount:candidates.length,uniqueGeometries:new Set(keys).size,bestFitness:candidates[0]?.fitness?.total??candidates[0]?.score??null,meanTopPreferenceScoreExcludingNovelty:mean(top.map(preferenceWithoutNovelty).filter(v=>v!=null)),medianTopHeightMm:median(descriptors.map(d=>d.heightMm)),meanTopStackedFraction:mean(descriptors.map(d=>d.stackedFraction)),meanTopSupportTreeComponent:mean(descriptors.map(d=>d.largestContactComponentFraction)),bestCandidates:top.map((c,i)=>({id:c.id,fitness:c.fitness,evolution:c.evolution,genome:c.genome,descriptor:descriptors[i],instances:c.instances,...(full?{validation:c.validation}:{})}))};
  run.meanTopDescriptorDistance=descriptorDiversity(descriptors);run.independentStaticAudits=auditLimit;run.topIndependentStaticPassRate=auditLimit?descriptors.filter(d=>d.independentStaticPassed).length/auditLimit:null;runs.push(run);console.log(JSON.stringify({mode:full?'full-eight-gate':'planning-only',count,seed,effort,elapsedMs:run.elapsedMs,candidateCount:run.candidateCount,uniqueGeometries:run.uniqueGeometries,bestFitness:run.bestFitness,meanTopPreferenceScoreExcludingNovelty:run.meanTopPreferenceScoreExcludingNovelty,medianTopHeightMm:run.medianTopHeightMm,meanTopSupportTreeComponent:run.meanTopSupportTreeComponent,meanTopDescriptorDistance:run.meanTopDescriptorDistance,topIndependentStaticPassRate:run.topIndependentStaticPassRate,stats:run.stats}));
  const interim=path.resolve(root,option('--out',full?'docs/evolution-benchmark-full.json':'docs/evolution-benchmark-plan.json'));fs.mkdirSync(path.dirname(interim),{recursive:true});fs.writeFileSync(interim,JSON.stringify({kind:full?'actual-eight-gate-evolution':'planning-only-evolution',complete:false,createdAt:new Date().toISOString(),algorithmSourceSHA256,settings:DEFAULT_PHYSICS,physicalValidationPerformed:full,runs},null,2));
 }
 report={kind:full?'actual-eight-gate-evolution':'planning-only-evolution',complete:true,createdAt:new Date().toISOString(),algorithmSourceSHA256,settings:DEFAULT_PHYSICS,physicalValidationPerformed:full,fullPhysicalValidationPerformed:full,interpretation:full?'Only returned complete accepted certificates are physical evidence. An empty run does not prove impossibility.':'These are real randomized evolutionary plans, conservative support-tree checks and the mandatory existing static screen. Short irreversible-motion rejection probes may also run. Additional top-candidate static audits are controlled by --static-checks. No complete 10-second, Monte Carlo and all-prefix acceptance proof was performed by this planning benchmark, and no candidate is physically accepted. Novelty depends on each run archive; cross-profile preference comparison excludes its contribution.',runs};
}else throw Error('Choose --baseline, --plan or --full.');
const fallback=args.includes('--baseline')?'docs/evolution-benchmark-baseline.json':args.includes('--full')?'docs/evolution-benchmark-full.json':'docs/evolution-benchmark-plan.json';
const output=path.resolve(root,option('--out',fallback));fs.mkdirSync(path.dirname(output),{recursive:true});fs.writeFileSync(output,JSON.stringify(report,null,2));console.log(JSON.stringify({output}));
