import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {migrateTasks} from '../migration.mjs';
import {backupBeforeUpgrade,acquireLock} from '../runtime.mjs';
import {makeHandoff} from '../handoff.mjs';
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
function temp(t){const dir=fs.mkdtempSync(path.join(os.tmpdir(),'studio-iteration-'));t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));return dir}
async function launch(t,env,script='server.mjs'){
 const child=spawn(process.execPath,[script],{env:{...process.env,...env},stdio:['ignore','pipe','pipe']});
 let stdout='',stderr='';child.stderr.on('data',x=>stderr+=x);
 const url=await new Promise((resolve,reject)=>{const timer=setTimeout(()=>reject(Error('startup timeout '+stderr)),7000);child.stdout.on('data',x=>{stdout+=x;const m=stdout.match(/AI Collaboration Studio: (http:\/\/127\.0\.0\.1:\d+)/);if(m){clearTimeout(timer);resolve(m[1])}});child.once('exit',c=>{clearTimeout(timer);reject(Error('startup failed '+c+' '+stderr))})});
 t.after(async()=>{if(child.exitCode===null&&child.signalCode===null){child.kill('SIGTERM');await once(child,'exit')}});
 return {child,url};
}
async function close(c){if(c.exitCode===null&&c.signalCode===null){c.kill('SIGTERM');await once(c,'exit')}}
async function mockServer(t){
 const calls=[],fail=new Set();
 const mock=http.createServer(async(req,res)=>{let body='';for await(const x of req)body+=x;const b=JSON.parse(body);calls.push({model:b.model,prompt:JSON.stringify(b.messages)});
  if(fail.has(b.model)){fail.delete(b.model);res.writeHead(500,{'Content-Type':'application/json'});res.end(JSON.stringify({error:'temporary failure'}));return}
  res.setHeader('Content-Type','application/json');res.end(JSON.stringify({choices:[{message:{content:'OK '+b.model}}]}))
 });mock.listen(0,'127.0.0.1');await once(mock,'listening');t.after(()=>mock.close());
 return {calls,fail,endpoint:'http://127.0.0.1:'+mock.address().port+'/v1'};
}
async function client(url){
 const html=await (await fetch(url)).text(),token=html.match(/name="studio-token" content="([^"]+)"/)[1];
 return async(p,method='GET',data)=>{const r=await fetch(url+'/api/'+p,{method,headers:{'X-Studio-Token':token,'Content-Type':'application/json'},body:data===undefined?undefined:JSON.stringify(data)});return {status:r.status,body:await r.json()}};
}
async function until(api,id,status){for(let i=0;i<160;i++){const x=(await api('tasks/'+id)).body;if(x.status===status&&!x.active)return x;await sleep(35)}throw Error('timeout: '+status+' '+JSON.stringify((await api('tasks/'+id)).body))}
test('handoff includes all user text and full transcript; excludes underlying credentials and paths',()=>{
 const early='early requirement '+ 'x'.repeat(70000);const t={id:'abc',title:'task',brief:'original',status:'waiting_user',lead:'Codex',mode:'deep',members:['Codex','Muse'],workspace:'/private/home',providers:{key:'DO_NOT_EXPORT'},messages:[{agent:'User',phase:'reply',content:early},{agent:'Codex',content:'old response'},{agent:'Codex',content:'latest response'},{agent:'Muse',content:'test next'}],questions:[{agent:'Muse',text:'unresolved'}],plan:'draft plan'};
 const compact=makeHandoff(t,{full:false,assets:[{path:'references/a.txt'}]});const full=makeHandoff(t);
 assert(compact.includes(early));assert(compact.includes('latest response'));assert(!compact.includes('old response'));assert(full.includes('old response'));assert(full.includes('unresolved'));assert(!full.includes('DO_NOT_EXPORT'));assert(!full.includes('/private/home'));assert(full.includes('not a new approval'));
});
test('duplicate launch reuses existing Studio and occupied port falls back; lock persists until exit',async t=>{
 const dir=temp(t), occupied=http.createServer((_q,r)=>r.end('other'));occupied.listen(0,'127.0.0.1');await once(occupied,'listening');t.after(()=>occupied.close());
 const port=occupied.address().port;
 const first=await launch(t,{STUDIO_DATA:dir,PORT:String(port),STUDIO_NO_OPEN:'1'},'launcher.mjs');
 assert.notEqual(first.url,'http://127.0.0.1:'+port);
 const second=await launch(t,{STUDIO_DATA:dir,PORT:String(port),STUDIO_NO_OPEN:'1'},'launcher.mjs');
 assert.equal(first.url,second.url);
 assert.equal((await fetch(first.url+'/health')).status,200);
 assert.throws(()=>acquireLock(dir),/already in use/);
 await close(first.child);assert(!fs.existsSync(path.join(dir,'.studio-lock')));
});
test('V4 migration preserves records and assets, creates backup, rejects duplicate and symlink without partial import',t=>{
 const root=temp(t),src=path.join(root,'v4'),dst=path.join(root,'new');fs.mkdirSync(src);fs.mkdirSync(dst);const id='abc-123';
 const old={id,title:'Original',brief:'old',messages:[{agent:'User',content:'original content'}]};
 fs.writeFileSync(path.join(src,id+'.json'),JSON.stringify(old));fs.mkdirSync(path.join(src,'workspaces',id),{recursive:true});fs.writeFileSync(path.join(src,'workspaces',id,'file.txt'),'hello');fs.writeFileSync(path.join(src,'providers.json'),'secret not copied');
 const result=migrateTasks(src,dst);assert.equal(result.tasks,1);assert.deepEqual(JSON.parse(fs.readFileSync(path.join(dst,id+'.json'))),old);assert.equal(fs.readFileSync(path.join(result.backup,'workspaces',id,'file.txt'),'utf8'),'hello');assert(!fs.existsSync(path.join(dst,'providers.json')));
 assert.throws(()=>migrateTasks(src,dst),/Duplicate/);assert.deepEqual(JSON.parse(fs.readFileSync(path.join(src,id+'.json'))),old);
 const dest2=path.join(root,'other');fs.mkdirSync(dest2);fs.symlinkSync('/tmp',path.join(src,'workspaces',id,'link'));assert.throws(()=>migrateTasks(src,dest2),/Symbolic link/);assert(!fs.existsSync(path.join(dest2,id+'.json')));
 const snapshot=backupBeforeUpgrade(dst,'new');assert(fs.existsSync(path.join(snapshot,id+'.json')));assert.equal(backupBeforeUpgrade(dst,'new'),null);
});
test('HTTP: multiple @, full handoff, short prompt, failed discussion retries only failed agent, execution resumes',async t=>{
 const dir=temp(t),mock=await mockServer(t),srv=await launch(t,{STUDIO_DATA:dir,PORT:'0'}),api=await client(srv.url);
 for(const name of ['One','Two','Three'])assert.equal((await api('providers','POST',{name,kind:'api',model:name,endpoint:mock.endpoint,key:'test-secret-'+name})).status,200);
 const created=await api('tasks','POST',{brief:'original requirement',mode:'standard',lead:'One',members:['One','Two','Three'],discussionLimit:200,start:false});const id=created.body.id;mock.fail.add('Two');
 await api('tasks/'+id+'/start','POST',{});await until(api,id,'failed');
 assert.equal(mock.calls.length,3);await api('tasks/'+id+'/resume','POST',{});await until(api,id,'waiting_user');assert.equal(mock.calls.length,4);assert.equal(mock.calls.at(-1).model,'Two');assert(mock.calls.at(-1).prompt.includes('200'));
 const n=mock.calls.length;assert.equal((await api('tasks/'+id+'/message','POST',{target:'all',text:'@One @Unknown test'})).status,400);const sent=await api('tasks/'+id+'/message','POST',{target:'all',text:'@One @Three please review'});assert.deepEqual(sent.body.targets,['One','Three']);await until(api,id,'waiting_user');assert.deepEqual(mock.calls.slice(n).map(x=>x.model).sort(),['One','Three']);assert(mock.calls.at(-1).prompt.includes('please review'));
 const sync=await api('tasks/'+id+'/handoff','POST',{localSync:true});assert.equal(sync.status,200);assert(fs.readFileSync(sync.body.localPath,'utf8').includes('@One @Three please review'));assert.equal(fs.statSync(sync.body.localPath).mode&0o777,0o600);const handoff=await api('tasks/'+id+'/handoff');assert.equal(handoff.status,200);assert(handoff.body.text.includes('original requirement'));assert(handoff.body.text.includes('@One @Three please review'));assert(handoff.body.text.includes('Complete chronological record'));assert(!handoff.body.text.includes('test-secret-'));assert.equal((await fetch(srv.url+'/api/tasks/'+id+'/handoff')).status,403);
 await api('tasks/'+id+'/resume','POST',{});await until(api,id,'awaiting_approval');
 mock.fail.add('Two');const begin=mock.calls.length;await api('tasks/'+id+'/approve','POST',{plan:'approved plan'});await until(api,id,'failed');assert.deepEqual(mock.calls.slice(begin).map(x=>x.model),['One','Two']);
 const beforeRetry=mock.calls.length;await api('tasks/'+id+'/retry','POST',{});const done=await until(api,id,'completed');assert.equal(mock.calls[beforeRetry].model,'Two');assert.equal(done.executionCheckpoint.done.filter(x=>x==='实施 / One').length,1);assert(fs.readFileSync(sync.body.localPath,'utf8').includes('Status: completed'));
});
