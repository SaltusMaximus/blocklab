import fs from 'node:fs';
const file=process.argv[2]||'examples/evolution-25-proof.json',data=JSON.parse(fs.readFileSync(file,'utf8'));
const root=data.summary||data.result||data;
function* validations(value,path='root'){
 if(!value||typeof value!=='object')return;
 if(value.nominal?.metrics&&Array.isArray(value.gates)){yield{value,path};return}
 for(const [key,child]of Object.entries(value))if(child&&typeof child==='object'&&!['catalog','genome','instances','settled','physicalEvidence'].includes(key))yield*validations(child,path+'.'+key);
}
for(const {value:v,path}of validations(root)){
 const settings=v.settings,metrics=v.nominal.metrics,traces=metrics.traces||[],cross=traces.find(t=>t.displacementMm>settings.displacementMm||t.rotationDeg>settings.rotationDeg||t.speedMmS>settings.velocityMmS&&t.time>1);
 const motionCross=traces.find(t=>t.displacementMm>settings.displacementMm||t.rotationDeg>settings.rotationDeg);
 console.log(JSON.stringify({path,status:v.status,passed:v.passed,nominal:v.nominal.passed,displacement:metrics.maxDisplacementMm,rotation:metrics.maxRotationDeg,firstMotionLimitSeconds:motionCross?.time??null,firstMotionOrLateSpeedSeconds:cross?.time??null,oneSecond:traces.find(t=>t.time>=1),twoSeconds:traces.find(t=>t.time>=2)}));
}
