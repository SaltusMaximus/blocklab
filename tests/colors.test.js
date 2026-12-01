import test from 'node:test';
import assert from 'node:assert/strict';
import {DEFAULT_CATALOG} from '../src/catalog.js';
import {INVENTORY_COLORS,inventoryCheck,effectiveCatalog} from '../src/inventory.js';
import {normalizeColorConfig,largestRemainderCounts,analyzeColorFeasibility,assignColors,enumerateColorAssignments,scoreColorAssignment} from '../src/colors.js';
import {canonicalHash,constructionKey} from '../src/uniqueness.js';

const q={x:0,y:0,z:0,w:1};
const piece=(id,type='P04',x=0,y=15,z=0,color='red')=>({id,type,color,position:{x,y,z},rotation:{...q}});
const column=(n,type='P04')=>Array.from({length:n},(_,i)=>piece(`p${i}`,type,0,15+45*i));
const copy=value=>structuredClone(value);
const counts=instances=>Object.fromEntries(INVENTORY_COLORS.map(color=>[color,instances.filter(p=>p.color===color).length]));
const common={allowedColors:['red','blue'],limit:1000,budget:100000};
// Independent reference: enumerate every string and check integer constraints directly.
// Test positions have distinct heights, so no global yaw permutes positions: color strings are distinct equivalence classes.
function bruteForce(instances,catalog,config){
  const types=Object.fromEntries(catalog.map(t=>[t.id,t])),results=[];
  function rulePass(value,rule={}){return value>=(rule.min??(rule.mandatory?1:0))&&value<=(rule.max??Infinity)&&(rule.exact==null||value===rule.exact)&&(!rule.excluded||value===0);}
  function recurse(i,colors){
    if(i<instances.length){for(const color of config.allowedColors)recurse(i+1,[...colors,color]);return;}
    const global={},cell={};colors.forEach((color,j)=>{global[color]=(global[color]||0)+1;const key=instances[j].type+'/'+color;cell[key]=(cell[key]||0)+1;});
    for(const color of INVENTORY_COLORS)if(!rulePass(global[color]||0,config.colorRules?.[color]))return;
    for(const [type,t]of Object.entries(types))for(const color of INVENTORY_COLORS){const used=cell[type+'/'+color]||0;if(used>Math.min(t.colorInventory[color],t.colorEnabled?.[color]??Infinity)||!rulePass(used,config.cellRules?.[type]?.[color]))return;}
    for(let j=0;j<colors.length;j++){const p=instances[j];if(config.lockedColors?.[p.id]&&config.lockedColors[p.id]!==colors[j])return;if(config.positionColors?.[p.id]&&!config.positionColors[p.id].includes(colors[j]))return;}
    if(config.adjacency==='different')for(const [a,b]of config.adjacencyEdges||[]){const ia=instances.findIndex(p=>p.id===a),ib=instances.findIndex(p=>p.id===b);if(colors[ia]===colors[ib])return;}
    results.push(colors.join('/'));
  }
  recurse(0,[]);return new Set(results);
}

test('authoritative monochrome cell limits are enforced before assignment',()=>{
  for(const [type,color,valid,invalid]of [['P01','yellow',1,2],['P06','red',1,2],['P06','green',3,4],['P04','blue',5,6],['P02','green',1,2],['P07','yellow',2,3]]){
    assert.equal(assignColors(column(valid,type),DEFAULT_CATALOG,{mode:'monochrome',monochromeColor:color}).passed,true,`${type}/${color} valid`);
    const result=assignColors(column(invalid,type),DEFAULT_CATALOG,{mode:'monochrome',monochromeColor:color});assert.equal(result.passed,false,`${type}/${color} invalid`);assert.equal(result.complete,true);
  }
});
test('aggregate analyzer proves original color totals and all-100 inventory feasibility',()=>{
  assert.equal(analyzeColorFeasibility(23,DEFAULT_CATALOG,{mode:'monochrome',monochromeColor:'yellow'}).passed,true);
  assert.equal(analyzeColorFeasibility(24,DEFAULT_CATALOG,{mode:'monochrome',monochromeColor:'yellow'}).passed,false);
  assert.equal(analyzeColorFeasibility(100,DEFAULT_CATALOG).passed,true);assert.equal(analyzeColorFeasibility(101,DEFAULT_CATALOG).passed,false);
});
test('largest remainder has deterministic ties and never changes exact requirements',()=>{
  assert.deepEqual(largestRemainderCounts({red:50,blue:50},5),{red:3,green:0,yellow:0,blue:2});
  assert.deepEqual(largestRemainderCounts({red:1,green:1,yellow:1,blue:1},3),{red:1,green:1,yellow:1,blue:0});
  const config={...common,ratios:{red:50,blue:50},colorRules:{red:{exact:2}}},snapshot=copy(config),r=assignColors(column(5),DEFAULT_CATALOG,config);
  assert.equal(r.passed,false);assert.ok(r.conflicts.some(c=>c.code==='ratio-conflict'));assert.deepEqual(config,snapshot);
  const valid=assignColors(column(5),DEFAULT_CATALOG,{...common,ratios:{red:50,blue:50}});assert.equal(valid.passed,true);assert.deepEqual(counts(valid.instances),valid.ratioCounts);
});
test('source instances and geometry are immutable; explicit recolor drops physical allocation IDs',()=>{
  const source=column(2);source[0].physicalId='P04-RED-001';const before=copy(source),result=assignColors(source,DEFAULT_CATALOG,{...common,lockedColors:{p0:'blue'},positionColors:{p1:['red']}});
  assert.equal(result.passed,true);assert.deepEqual(source,before);assert.equal(result.instances[0].color,'blue');assert.equal(result.instances[1].color,'red');assert.equal(result.instances[0].physicalId,undefined);
  assert.deepEqual(result.instances.map(p=>({id:p.id,type:p.type,position:p.position,rotation:p.rotation})),source.map(p=>({id:p.id,type:p.type,position:p.position,rotation:p.rotation})));
});
test('geometry/color flow incorporates exact, minimum and excluded geometry constraints',()=>{
  assert.equal(analyzeColorFeasibility(8,DEFAULT_CATALOG,{...common,allowedTypes:['P04'],typeRules:{P04:{exact:8}},colorRules:{blue:{exact:8}}}).passed,false);
  assert.equal(analyzeColorFeasibility(2,DEFAULT_CATALOG,{mode:'monochrome',monochromeColor:'yellow',allowedTypes:['P01'],typeRules:{P01:{exact:2}}}).passed,false);
  assert.equal(analyzeColorFeasibility(3,DEFAULT_CATALOG,{...common,allowedTypes:['P04'],typeRules:{P04:{min:3,max:3}}}).passed,true);
  assert.equal(assignColors(column(2),DEFAULT_CATALOG,{...common,typeRules:{P04:{min:3}}}).passed,false);
  assert.equal(assignColors(column(2),DEFAULT_CATALOG,{...common,typeRules:{P04:{excluded:true}}}).passed,false);
});
test('small exhaustive color solutions match an independent brute-force reference',async()=>{
  const cases=[
    {instances:column(3),config:{...common,colorRules:{red:{min:1,max:2},blue:{min:1}}}},
    {instances:[piece('a','P01',0,15),piece('b','P04',0,60),piece('c','P06',0,120)],config:{...common,cellRules:{P01:{red:{exact:1}},P06:{blue:{mandatory:true}}}}},
    {instances:column(4),config:{...common,colorRules:{red:{exact:2}},lockedColors:{p0:'red'},positionColors:{p2:['blue']}}},
    {instances:column(4),config:{...common,adjacency:'different',adjacencyEdges:[['p0','p1'],['p1','p2'],['p2','p3']]}}
  ];
  for(const {instances,config}of cases){const expected=bruteForce(instances,DEFAULT_CATALOG,config),actual=await enumerateColorAssignments(instances,DEFAULT_CATALOG,config);assert.equal(actual.complete,true);assert.deepEqual(new Set(actual.results.map(r=>r.instances.map(p=>p.color).join('/'))),expected);for(const r of actual.results)assert.equal(inventoryCheck(r.instances,DEFAULT_CATALOG).passed,true);}
});
test('mandatory/prohibited cells, contradictory bounds, unknown and locked positions fail explicitly',()=>{
  for(const config of [{cellRules:{P04:{red:{mandatory:true,excluded:true}}}},{colorRules:{red:{min:3,max:1}}},{colorRules:{red:{exact:1,min:2}}},{lockedColors:{absent:'red'}},{positionColors:{p0:['purple']}},{lockedColors:{p0:'yellow'},allowedColors:['red','blue']}]){
    const result=assignColors(column(2),DEFAULT_CATALOG,config);assert.equal(result.passed,false);assert.equal(result.complete,true);assert.ok(result.conflicts.length);
  }
});
test('symmetry is an equality constraint and incompatible parity is proven impossible',()=>{
  const source=[piece('l','P04',-30),piece('r','P04',30)];
  const invalid=assignColors(source,DEFAULT_CATALOG,{...common,pattern:'mirror',colorRules:{red:{exact:1},blue:{exact:1}}});assert.equal(invalid.passed,false);assert.equal(invalid.complete,true);assert.equal(invalid.reason,'infeasible-proven');
  const valid=assignColors(source,DEFAULT_CATALOG,{...common,pattern:'mirror'});assert.equal(valid.passed,true);assert.equal(valid.instances[0].color,valid.instances[1].color);
  const missing=assignColors([piece('a','P04',0),piece('b','P04',30),piece('c','P04',90)],DEFAULT_CATALOG,{...common,pattern:'mirror'});assert.equal(missing.passed,false);assert.ok(missing.conflicts.some(c=>c.code==='missing-symmetry-position'));
});
test('rotational color equality works on four centered positions without changing geometry',()=>{
  const source=[piece('a','P04',30,15,0),piece('b','P04',0,15,30),piece('c','P04',-30,15,0),piece('d','P04',0,15,-30)];
  assert.equal(assignColors(source,DEFAULT_CATALOG,{...common,pattern:'rotational',colorRules:{red:{exact:2},blue:{exact:2}}}).passed,false);
  const valid=assignColors(source,DEFAULT_CATALOG,{...common,pattern:'rotational'});assert.equal(valid.passed,true);assert.equal(new Set(valid.instances.map(p=>p.color)).size,1);
});
test('adjacency is solved as a real graph constraint, including odd-cycle infeasibility',()=>{
  const source=column(3),edges=[['p0','p1'],['p1','p2'],['p2','p0']];
  const invalid=assignColors(source,DEFAULT_CATALOG,{...common,adjacency:'different',adjacencyEdges:edges});assert.equal(invalid.passed,false);assert.equal(invalid.complete,true);
  const same=assignColors(source,DEFAULT_CATALOG,{...common,adjacency:'same',adjacencyEdges:[['p0','p1'],['p1','p2']],colorRules:{red:{exact:1},blue:{exact:2}}});assert.equal(same.passed,false);assert.equal(same.complete,true);
  const touching=[piece('a','P04',0),piece('b','P04',30)];const valid=assignColors(touching,DEFAULT_CATALOG,{...common,adjacency:'different'});assert.equal(valid.passed,true);assert.notEqual(valid.instances[0].color,valid.instances[1].color);
});
test('all coordinate patterns have deterministic documented assignments',()=>{
  const grid=[piece('a','P04',0,15),piece('b','P04',30,15),piece('c','P04',0,45),piece('d','P04',30,45)];
  for(const [pattern,expected]of [['horizontal',['red','red','blue','blue']],['vertical',['red','blue','red','blue']],['checkerboard',['red','blue','blue','red']],['alternating',['red','blue','red','blue']]]){const r=assignColors(grid,DEFAULT_CATALOG,{...common,pattern,sequence:['red','blue']});assert.equal(r.passed,true,pattern);assert.deepEqual(r.instances.map(p=>p.color),expected);}
  const sequence=assignColors(grid,DEFAULT_CATALOG,{...common,pattern:'sequence',sequence:['red','red','blue']});assert.equal(sequence.passed,true);assert.deepEqual(sequence.instances.map(p=>p.color),['red','red','blue','red']);
  const gradient=assignColors(grid,DEFAULT_CATALOG,{allowedColors:['red','green','blue'],pattern:'gradient',sequence:['red','green','blue']});assert.equal(gradient.passed,true);assert.deepEqual(gradient.instances.map(p=>p.color),['red','red','green','blue']);
  const zeroTolerance=assignColors(grid,DEFAULT_CATALOG,{...common,pattern:'horizontal',symmetryToleranceMm:0});assert.equal(zeroTolerance.passed,true);
  const nearBands=[piece('low','P04',0,15),piece('high','P04',0,15.1)];const distinctBands=assignColors(nearBands,DEFAULT_CATALOG,{...common,pattern:'horizontal',symmetryToleranceMm:0.1});assert.equal(distinctBands.passed,true);assert.deepEqual(distinctBands.instances.map(p=>p.color),['red','blue']);
});
test('contrast and functional role patterns obey cell stock',()=>{
  const source=[piece('beam','P01',0,15),piece('cube','P04',0,60),piece('arch','P08',0,120)];
  const r=assignColors(source,DEFAULT_CATALOG,{allowedColors:['red','blue','green'],pattern:'contrast',sequence:['red','blue','green']});assert.equal(r.passed,true);assert.deepEqual(r.instances.map(p=>p.color),['red','blue','green']);
  source[0].role='roof';source[1].role='foundation';source[2].role='roof';const f=assignColors(source,DEFAULT_CATALOG,{...common,pattern:'functional',sequence:['red','blue']});assert.equal(f.passed,true);assert.deepEqual(f.instances.map(p=>p.color),['blue','red','blue']);
});
test('enabled stock, prohibited colors and explicit legacy stock are honored',()=>{
  const custom=copy(DEFAULT_CATALOG);custom.find(t=>t.id==='P04').colorEnabled.blue=1;
  assert.equal(assignColors(column(2),custom,{mode:'monochrome',monochromeColor:'blue'}).passed,false);
  assert.equal(assignColors(column(2),effectiveCatalog(custom),{mode:'monochrome',monochromeColor:'blue'}).passed,false);
  assert.equal(assignColors(column(1),DEFAULT_CATALOG,{allowedColors:['red'],excludedColors:['red']}).passed,false);
  const legacy=[{id:'L',kind:'box',name:'legacy',dimensions:{x:30,y:30,z:30},quantity:2,colorInventory:null}];
  assert.equal(assignColors(column(2,'L'),legacy,common).passed,false);assert.equal(assignColors(column(2,'L'),legacy,{...common,legacyUnknownColors:true}).passed,true);
});
test('bounded feasibility never presents a node limit as an impossibility proof',()=>{
  const result=assignColors(column(3),DEFAULT_CATALOG,{...common,budget:1});assert.equal(result.passed,false);assert.equal(result.complete,false);assert.equal(result.reason,'budget-exhausted');
  const analysis=analyzeColorFeasibility(column(3),DEFAULT_CATALOG,{...common,budget:1});assert.equal(analysis.passed,true);assert.equal(analysis.complete,false);
  assert.equal(assignColors(column(1),DEFAULT_CATALOG,{...common,budget:1}).passed,true);
});
test('exhaustive variants quotient interchangeable IDs and quarter-turn symmetry',async()=>{
  const source=[piece('a','P04',0),piece('b','P04',30)];const all=await enumerateColorAssignments(source,DEFAULT_CATALOG,common);
  assert.equal(all.complete,true);assert.equal(all.results.length,3);assert.equal(all.stats.feasibleAssignments,4);assert.equal(all.stats.duplicates,1);
});
test('pagination and a JSON-round-tripped DFS checkpoint return every variant exactly once',async()=>{
  const source=column(3),keys=new Set();let checkpoint=null,done=false,pages=0;
  while(!done){const page=await enumerateColorAssignments(source,DEFAULT_CATALOG,{...common,limit:2,checkpoint});for(const r of page.results){assert.equal(keys.has(r.key),false);keys.add(r.key);}done=page.complete;checkpoint=page.checkpoint?JSON.parse(JSON.stringify(page.checkpoint)):null;assert.ok(++pages<20);}
  assert.equal(keys.size,8);assert.equal(checkpoint,null);
});
test('node-budget checkpoints recover even when a page has no complete assignment',async()=>{
  const source=column(3),keys=new Set();let checkpoint=null,done=false,pages=0;
  while(!done){const page=await enumerateColorAssignments(source,DEFAULT_CATALOG,{...common,budget:1,checkpoint});for(const r of page.results)keys.add(r.key);if(!page.complete)assert.ok(['budget-exhausted','page-limit'].includes(page.reason));done=page.complete;checkpoint=page.checkpoint;assert.ok(++pages<50);}
  assert.equal(keys.size,8);
});
test('cancellation returns a resumable state and pause yields to the event loop',async()=>{
  let cancelled=false,paused=true;const source=column(3);
  setTimeout(()=>{paused=false;},10);
  const first=await enumerateColorAssignments(source,DEFAULT_CATALOG,common,{isPaused:()=>paused,isCancelled:()=>cancelled,onResult:()=>{cancelled=true;}});
  assert.equal(first.reason,'cancelled');assert.equal(first.complete,false);assert.equal(first.results.length,1);
  const rest=await enumerateColorAssignments(source,DEFAULT_CATALOG,{...common,checkpoint:first.checkpoint});assert.equal(rest.complete,true);assert.equal(rest.results.length,7);
});
test('changed stock and malformed branch cursors invalidate a checkpoint without resetting silently',async()=>{
  const source=column(3),first=await enumerateColorAssignments(source,DEFAULT_CATALOG,{...common,limit:1});
  const altered=copy(DEFAULT_CATALOG);altered.find(t=>t.id==='P04').colorEnabled.red=4;
  assert.equal((await enumerateColorAssignments(source,altered,{...common,checkpoint:first.checkpoint})).reason,'invalid-checkpoint');
  const checkpoint=copy(first.checkpoint);checkpoint.next[0]=999;
  assert.equal((await enumerateColorAssignments(source,DEFAULT_CATALOG,{...common,checkpoint})).reason,'invalid-checkpoint');
});
test('score components are explicit and preferred colors never override hard constraints',()=>{
  const source=column(2);source[1].color='blue';const result=assignColors(source,DEFAULT_CATALOG,{...common,preferredColors:['blue'],objective:'minChanges'});assert.equal(result.passed,true);assert.equal(result.score.components.changes,0);assert.equal(result.score.optimal,false);
  const colored=assignColors(source,DEFAULT_CATALOG,{...common,preferredColors:['red'],lockedColors:{p0:'blue'}});assert.equal(colored.instances[0].color,'blue');
  const score=scoreColorAssignment(colored.instances,DEFAULT_CATALOG,{...common,objective:'colorUse',objectiveColor:'blue'});assert.equal(score.value,colored.instances.filter(p=>p.color==='blue').length);
});
test('normalization rejects invalid percentages, counts and unsupported logical colors',()=>{
  for(const c of [{ratios:{red:0}},{ratios:{red:-1}},{ratios:{purple:1}},{colorRules:{red:{exact:1.2}}},{allowedColors:['purple']},{limit:0},{budget:0}])assert.throws(()=>normalizeColorConfig(c,3));
});
test('three uniqueness levels ignore interchangeable logical and physical IDs',()=>{
  const source=column(2),renamed=source.map((p,i)=>({...copy(p),id:'different'+i,physicalId:`P04-RED-00${2-i}`})),recolored=copy(source);recolored[0].color='blue';
  assert.equal(constructionKey(source,DEFAULT_CATALOG,{level:'geometry'}),constructionKey(recolored,DEFAULT_CATALOG,{level:'geometry'}));
  assert.notEqual(constructionKey(source,DEFAULT_CATALOG,{level:'color'}),constructionKey(recolored,DEFAULT_CATALOG,{level:'color'}));
  assert.equal(canonicalHash(source,DEFAULT_CATALOG),canonicalHash(renamed.reverse(),DEFAULT_CATALOG));
  assert.notEqual(constructionKey(source,DEFAULT_CATALOG,{level:'assembly',steps:['p0','p1']}),constructionKey(source,DEFAULT_CATALOG,{level:'assembly',steps:['p1','p0']}));
  assert.equal(constructionKey(source,DEFAULT_CATALOG,{level:'assembly',steps:['p0','p1']}),constructionKey(renamed.reverse(),DEFAULT_CATALOG,{level:'assembly',steps:['different0','different1']}));
});
test('translation, intrinsic block symmetry, global yaw and optional mirrors use actual geometry',()=>{
  const source=[piece('a','P04',0,15,0),piece('b','P09',40,60,20),piece('c','P06',80,30,0)];
  const yawed=source.map(p=>({...copy(p),position:{x:p.position.z+100,y:p.position.y+20,z:-p.position.x-50},rotation:{x:0,y:Math.SQRT1_2,z:0,w:Math.SQRT1_2}}));
  assert.equal(canonicalHash(source,DEFAULT_CATALOG),canonicalHash(yawed,DEFAULT_CATALOG));
  const mirrored=source.map(p=>({...copy(p),position:{...p.position,x:-p.position.x},rotation:{x:0,y:1,z:0,w:0}}));
  assert.notEqual(canonicalHash(source,DEFAULT_CATALOG),canonicalHash(mirrored,DEFAULT_CATALOG));
  assert.equal(canonicalHash(source,DEFAULT_CATALOG,{mirrorEquivalent:true}),canonicalHash(mirrored,DEFAULT_CATALOG,{mirrorEquivalent:true}));
  for(const type of ['P04','P07','P08']){const a=[piece('s',type)],b=copy(a);b[0].rotation={x:0,y:1,z:0,w:0};assert.equal(canonicalHash(a,DEFAULT_CATALOG),canonicalHash(b,DEFAULT_CATALOG),type);}
});
