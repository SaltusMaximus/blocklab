import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import assert from 'node:assert/strict';
import {fileURLToPath} from 'node:url';
import {OFFLINE_MANIFEST,offlineBuildId} from './build-offline.mjs';

const root=fileURLToPath(new URL('../',import.meta.url)),directory=path.resolve(process.argv[2]??path.join(root,'dist'));
const manifest=JSON.parse(await fs.readFile(path.join(directory,OFFLINE_MANIFEST),'utf8')),pkg=JSON.parse(await fs.readFile(path.join(root,'package.json'),'utf8')),files=[];
async function walk(dir){for(const item of await fs.readdir(dir,{withFileTypes:true})){const file=path.join(dir,item.name);assert.ok(!item.isSymbolicLink());if(item.isDirectory())await walk(file);else if(item.isFile())files.push(path.relative(directory,file).split(path.sep).join('/'));}}
await walk(directory);
assert.equal(manifest.schema,'blocklab-offline-v1');assert.equal(manifest.version,pkg.version);assert.equal(manifest.buildId,offlineBuildId(manifest.version,manifest.assets));
assert.deepEqual(manifest.assets.map(a=>decodeURIComponent(a.url)).sort(),files.filter(f=>f!==OFFLINE_MANIFEST).sort(),'Every static distribution asset must be listed exactly once.');
assert.equal(manifest.totalFiles,manifest.assets.length);let bytes=0;
for(const asset of manifest.assets){const body=await fs.readFile(path.join(directory,decodeURIComponent(asset.url)));assert.equal(body.length,asset.bytes);assert.equal(crypto.createHash('sha256').update(body).digest('hex'),asset.sha256);bytes+=body.length;}
assert.equal(bytes,manifest.totalBytes);
for(const name of ['index.html','blocklab-sw.js','manifest.webmanifest','apple-touch-icon.png','icons/blocklab-192.png','icons/blocklab-512.png'])assert.ok(manifest.assets.some(a=>a.url===name),'Missing install asset '+name);
assert.ok(manifest.assets.some(a=>/^assets\/search-worker-.+\.js$/.test(a.url)),'The offline search/physics worker must be saved.');
const libraryProjects=manifest.assets.filter(a=>a.url.startsWith('library/projects/')&&a.url.endsWith('.json'));
assert.equal(libraryProjects.length,24,'All 24 curated construction downloads must be present.');
console.log(JSON.stringify({passed:true,version:manifest.version,buildId:manifest.buildId,assets:manifest.totalFiles,totalBytes:bytes,curatedProjects:libraryProjects.length,allDistFilesListed:true,allHashesVerified:true,metadataSelfHashExcluded:true},null,2));
