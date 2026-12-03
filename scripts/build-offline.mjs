import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';

export const OFFLINE_MANIFEST='blocklab-offline-manifest.json';
export function offlineBuildId(version,assets){return crypto.createHash('sha256').update(JSON.stringify({version,assets})).digest('hex');}
export async function buildOfflineManifest(directory,{version}={}){
  const root=path.resolve(directory),assets=[];
  async function walk(dir){
    for(const item of await fs.readdir(dir,{withFileTypes:true})){
      const file=path.join(dir,item.name);if(item.isSymbolicLink())throw Error('Offline assets cannot include symbolic links.');
      if(item.isDirectory())await walk(file);
      else if(item.isFile()){
        const relative=path.relative(root,file).split(path.sep).join('/');if(relative===OFFLINE_MANIFEST)continue;
        if(relative.split('/').some(p=>p.startsWith('.'))||relative.startsWith('__blocklab_'))throw Error('Unexpected hidden or reserved offline asset: '+relative);
        const body=await fs.readFile(file);assets.push({url:relative.split('/').map(encodeURIComponent).join('/'),bytes:body.byteLength,sha256:crypto.createHash('sha256').update(body).digest('hex')});
      }
    }
  }
  await walk(root);assets.sort((a,b)=>a.url.localeCompare(b.url,'en'));
  if(!assets.some(a=>a.url==='index.html')||!assets.some(a=>a.url==='blocklab-sw.js'))throw Error('Offline build requires index.html and blocklab-sw.js.');
  const manifest={schema:'blocklab-offline-v1',version:String(version??'unknown'),buildId:offlineBuildId(String(version??'unknown'),assets),assets,totalFiles:assets.length,totalBytes:assets.reduce((n,a)=>n+a.bytes,0),metadata:{url:OFFLINE_MANIFEST,excludedFromOwnHash:true,cachedAndVerifiedSeparately:true}};
  await fs.writeFile(path.join(root,OFFLINE_MANIFEST),JSON.stringify(manifest));return manifest;
}
export function offlineBundlePlugin(){
  let root,outDir;
  return {name:'blocklab-complete-offline-bundle',apply:'build',configResolved(config){root=config.root;outDir=path.resolve(root,config.build.outDir);},async closeBundle(){const pkg=JSON.parse(await fs.readFile(path.join(root,'package.json'),'utf8'));const manifest=await buildOfflineManifest(outDir,{version:pkg.version});console.log(`Offline bundle: ${manifest.totalFiles} verified build assets, ${manifest.totalBytes} bytes, ${manifest.buildId.slice(0,12)}`);}};
}
