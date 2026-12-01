import fs from 'node:fs';
import assert from 'node:assert/strict';
const origin=process.argv[2]||'http://127.0.0.1:5175';
const entry=await fetch(origin+'/');assert.equal(entry.status,200);const html=await entry.text();
const paths=[...html.matchAll(/(?:src|href)="\.\/([^\"]+)"/g)].map(m=>'/'+m[1]);
const dist=new URL('../dist/assets/',import.meta.url);paths.push('/assets/'+fs.readdirSync(dist).find(f=>f.startsWith('search-worker-')),'/examples.json');
const assets=[];for(const path of paths){const response=await fetch(origin+path);assert.equal(response.status,200);const bytes=(await response.arrayBuffer()).byteLength;assert(bytes>0);assets.push({path,status:response.status,bytes,contentType:response.headers.get('content-type')})}
const missing=await fetch(origin+'/missing-file.json');assert.equal(missing.status,404);
const report={checkedAt:new Date().toISOString(),origin,entry:200,assets,missingFile:404};fs.writeFileSync(new URL('../docs/http-smoke.json',import.meta.url),JSON.stringify(report,null,2));console.log(JSON.stringify(report,null,2));
