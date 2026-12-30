import {spawn} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import path from 'node:path';
import fs from 'node:fs';
import {defaultData,lockInfo,minNode} from './runtime.mjs';

const root=path.dirname(fileURLToPath(import.meta.url));
const data=path.resolve(process.env.STUDIO_DATA || (fs.existsSync(path.join(root,'data')) ? path.join(root,'data') : defaultData()));
if(Number(process.versions.node.split('.')[0])<minNode){console.error('Node.js 22+ is required. / 需要 Node.js 22 或更高版本。');process.exit(1)}
const delay=ms=>new Promise(r=>setTimeout(r,ms));
async function existing(){
 const info=lockInfo(data);if(!info?.port)return null;
 if(!Number.isInteger(info.port)||info.port<1||info.port>65535)return null;
 try{const base='http://127.0.0.1:'+info.port;const r=await fetch(base+'/health',{signal:AbortSignal.timeout(700)});const x=await r.json();
  return r.ok&&x.app==='AI Collaboration Studio'&&x.instance===info.instance?base:null;
 }catch{return null}
}
function open(url){
 console.log('AI Collaboration Studio: '+url);
 if(process.env.STUDIO_NO_OPEN==='1')return;
 const cmd=process.platform==='darwin'?'open':process.platform==='win32'?'explorer':'xdg-open';
 const child=spawn(cmd,[url],{stdio:'ignore',detached:true});child.on('error',()=>console.error('Open the address in your browser: '+url));child.unref();
}
const old=await existing();
if(old){open(old);process.exit(0)}
const child=spawn(process.execPath,[path.join(root,'server.mjs')],{env:{...process.env,STUDIO_DATA:data,PORT:process.env.PORT||'8765',STUDIO_PORT_FALLBACK:'1'},stdio:['ignore','pipe','inherit']});
let opened=false, buffer='';
child.stdout.on('data',chunk=>{buffer+=chunk;const match=buffer.match(/AI Collaboration Studio: (http:\/\/127\.0\.0\.1:\d+)/);if(match&&!opened){opened=true;open(match[1])}if(buffer.length>32768)buffer=buffer.slice(-8192)});
child.on('error',e=>{console.error(e.message);process.exitCode=1});
for(const sig of ['SIGINT','SIGTERM','SIGHUP'])process.on(sig,()=>{try{child.kill('SIGTERM')}catch{}});
child.on('close',async code=>{if(!opened&&code!==0){for(let i=0;i<15;i++){const url=await existing();if(url){open(url);return}await delay(200)}console.error('Studio startup failed. Review the error above. / 启动失败，请查看上面的错误。');process.exitCode=code||1}else process.exitCode=code||0});
