import fs from 'node:fs';
const data=JSON.parse(fs.readFileSync(process.argv[2]||'examples/evolution-25-proof.json','utf8'));
const result=data.summary||data.result||data;
function short(value){
 if(!value||typeof value!=='object')return value;
 if(Array.isArray(value))return value.slice(-5).map(short);
 return Object.fromEntries(Object.entries(value).filter(([k])=>!['traces','settled','instances','contacts','forces','steps','nodes','edges','support','physicalEvidence','catalog','byInstance','staticModel','patches'].includes(k)).map(([k,v])=>[k,short(v)]));
}
console.log(JSON.stringify({stats:result.stats,rejected:result.rejected.map(x=>({id:x.id,reason:x.reason,failedGates:x.validation?.gates?.filter(g=>g.passed!==true),assembly:short(x.validation?.assembly),assembledSteps:x.validation?.assembly?.steps?.length,robustness:short(x.validation?.robustness)}))},null,2));
