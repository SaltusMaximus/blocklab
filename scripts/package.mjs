import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import {fileURLToPath} from 'node:url';
const releaseName=process.argv[2]||'BlockLab-Phase-II';
if(!['BlockLab-Phase-II','BlockLab-Evolution','BlockLab-Library','BlockLab-Competition-2.4.0'].includes(releaseName))throw Error('Unknown release folder.');
const root=fileURLToPath(new URL('../',import.meta.url)),out=fileURLToPath(new URL('../../../outputs/'+releaseName+'/',import.meta.url));
if(releaseName==='BlockLab-Competition-2.4.0'){
  if(fs.existsSync(out)||fs.existsSync(path.resolve(out,'..',releaseName+'.zip')))throw Error('Refusing to replace an existing competition release folder or ZIP.');
  // An exclusive mkdir also closes the check/create race for this fresh release.
  fs.mkdirSync(out,{recursive:false});
}else fs.mkdirSync(out,{recursive:true});
// Only replace this task's generated distribution, after checking its exact target.
const generatedDist=path.resolve(out,'dist'),expectedDist=path.resolve(root,'../../outputs',releaseName,'dist');
if(generatedDist!==expectedDist||fs.realpathSync(out)!==path.resolve(out))throw Error('Unexpected package destination.');
if(fs.existsSync(generatedDist)){if(fs.lstatSync(generatedDist).isSymbolicLink())throw Error('Refusing a linked distribution destination.');fs.rmSync(generatedDist,{recursive:true,force:true});}
for(const name of ['dist','src','tests','docs','examples','public','package.json','package-lock.json','vite.config.js','index.html','README.md','THIRD_PARTY_NOTICES.md','Start-BlockLab.cmd','Start-BlockLab.ps1'])fs.cpSync(path.join(root,name),path.join(out,name),{recursive:true});
fs.cpSync(path.join(root,'scripts'),path.join(out,'scripts'),{recursive:true});
const files=[];function walk(dir){for(const entry of fs.readdirSync(dir,{withFileTypes:true})){const file=path.join(dir,entry.name);if(entry.isDirectory())walk(file);else if(entry.name!=='MANIFEST.sha256')files.push(file)}}walk(out);const manifest=files.sort().map(f=>crypto.createHash('sha256').update(fs.readFileSync(f)).digest('hex')+'  '+path.relative(out,f).replaceAll('\\','/')).join('\n')+'\n';fs.writeFileSync(path.join(out,'MANIFEST.sha256'),manifest);
console.log(JSON.stringify({folder:out,files:files.length,totalBytes:files.reduce((s,f)=>s+fs.statSync(f).size,0)},null,2));
