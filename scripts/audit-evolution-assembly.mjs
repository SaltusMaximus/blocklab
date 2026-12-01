import fs from 'node:fs';
import {staticCheck,insertionCheck,geometryCheck} from '../src/validation.js';
const data=JSON.parse(fs.readFileSync('examples/evolution-25-proof.json','utf8'));
const report=[];
for(const rejected of data.rejected.filter(r=>r.reason==='assembly-unproven')){
 const v=rejected.validation,ids=new Set(v.assembly.steps.map(s=>s.instanceId)),placed=v.settled.filter(p=>ids.has(p.id)),remaining=v.settled.filter(p=>!ids.has(p.id)),checks=[];
 for(const p of remaining){
  const path=insertionCheck(p,placed,data.catalog,data.settings),statics=staticCheck([...placed,p],data.catalog,data.settings),geometry=await geometryCheck([...placed,p],data.catalog,{...data.settings,penetrationMm:Math.max(data.settings.penetrationMm,.25)});
  checks.push({id:p.id,type:p.type,position:p.position,insertion:path.passed,obstacles:path.obstacles,static:statics.passed,staticErrors:statics.errors,geometry:geometry.passed,geometryErrors:geometry.errors});
 }
 report.push({id:rejected.id,prefix:placed.length,checks});
}
fs.writeFileSync('docs/evolution-assembly-audit.json',JSON.stringify({diagnosticOnly:true,source:'examples/evolution-25-proof.json',report},null,2));
console.log(JSON.stringify(report,null,2));
