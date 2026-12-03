import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'../dist');
const port=Number(process.env.BLOCKLAB_PORT||5175);
const mime={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.json':'application/json','.webmanifest':'application/manifest+json','.wasm':'application/wasm','.png':'image/png','.jpg':'image/jpeg','.svg':'image/svg+xml'};
export function safePath(url){let request;try{request=decodeURIComponent(new URL(url,'http://localhost').pathname)}catch{return null}const target=path.resolve(root,'.'+(request==='/'?'/index.html':request));return target.startsWith(root+path.sep)||target===root?target:null}
const server=http.createServer((req,res)=>{const file=safePath(req.url);if(!file){res.writeHead(400);res.end('Bad request');return}fs.stat(file,(error,stat)=>{if(error||!stat.isFile()){res.writeHead(404);res.end('Not found');return}res.writeHead(200,{'Content-Type':mime[path.extname(file)]||'application/octet-stream','Cache-Control':'no-cache','X-Content-Type-Options':'nosniff'});fs.createReadStream(file).pipe(res)})});
server.listen(port,'127.0.0.1',()=>console.log(`BlockLab is ready: http://127.0.0.1:${port}\nOpen this address in a desktop browser. Press Ctrl+C to stop. No internet is needed.`));
server.on('error',error=>{console.error(error.code==='EADDRINUSE'?`Port ${port} is in use. Set BLOCKLAB_PORT to another port.`:error.message);process.exitCode=1});
