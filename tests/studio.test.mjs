import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
test('real HTTP flow: provider registry, selected two-member team, solo API, rename, no secret exposure',async t=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'studio-test-'));t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
 let calls=[];const mock=http.createServer(async(req,res)=>{let body='';for await(const x of req)body+=x;calls.push({model:JSON.parse(body).model,auth:req.headers.authorization});res.setHeader('Content-Type','application/json');res.end(JSON.stringify({choices:[{message:{content:'Mock result '+JSON.parse(body).model}}]}))});
 mock.listen(0,'127.0.0.1');await once(mock,'listening');t.after(()=>mock.close());
 const child=spawn(process.execPath,['server.mjs'],{env:{...process.env,STUDIO_DATA:dir,PORT:'0'},stdio:['ignore','pipe','pipe']});t.after(()=>child.kill());
 const [chunk]=await once(child.stdout,'data');const base=String(chunk).match(/http:\/\/127\.0\.0\.1:\d+/)[0];const html=await (await fetch(base)).text();const token=html.match(/name="studio-token" content="([^"]+)"/)[1];
 async function api(p,method='GET',data){const r=await fetch(base+'/api/'+p,{method,headers:{'X-Studio-Token':token,'Content-Type':'application/json'},body:data?JSON.stringify(data):undefined});return {status:r.status,body:await r.json()}}
 assert.match(html,/<html lang="en">/);assert.match(html,/Choose how to collaborate/);assert.equal((await api('language','GET')).body.language,'en');assert.equal((await api('language','POST',{language:'zh'})).status,200);assert.match(await (await fetch(base)).text(),/<html lang="zh-CN">/);assert.equal(JSON.parse(fs.readFileSync(path.join(dir,'ui-language.json'))).language,'zh');assert.equal((await api('language','POST',{language:'en'})).status,200);assert.match(await (await fetch(base)).text(),/<html lang="en">/);
 const endpoint='http://127.0.0.1:'+mock.address().port+'/v1';
 for(const name of ['One','Two','Three'])assert.equal((await api('providers','POST',{name,kind:'api',model:name,endpoint,key:'test-secret-'+name})).status,200);
 const providers=await api('providers');assert(!JSON.stringify(providers).includes('test-secret'));assert(providers.body.find(x=>x.name==='One').hasKey);
 const bad=await api('tasks','POST',{brief:'test',mode:'light',lead:'One',members:['One']});assert.equal(bad.status,400);
 const created=await api('tasks','POST',{brief:'test',mode:'light',lead:'One',members:['One','Two'],start:false});assert.equal(created.status,201);assert.deepEqual(created.body.executionTeam,['One','Two']);const id=created.body.id;
 const start=await api('tasks/'+id+'/start','POST',{});assert.equal(start.status,200);
 async function wait(id,status){for(let i=0;i<100;i++){const r=(await api('tasks/'+id)).body;if(r.status===status)return r;if(r.status==='failed')throw Error(JSON.stringify(r));await sleep(50)}throw Error('timeout waiting '+status)}
 await wait(id,'waiting_user');assert.deepEqual(calls.map(x=>x.model),['Two']);
 assert.equal((await api('tasks/'+id+'/resume','POST',{})).status,200);await wait(id,'awaiting_approval');
 assert.equal((await api('tasks/'+id+'/approve','POST',{plan:'go'})).status,200);const done=await wait(id,'completed');assert.deepEqual(calls.map(x=>x.model),['Two','One','One']);assert(done.jobs[0].files[0].endsWith('.md'));assert(calls.every(x=>x.auth==='Bearer test-secret-'+x.model));
 assert.equal((await api('tasks/'+id+'/rename','POST',{title:'Renamed'})).status,200);assert.equal((await api('tasks/'+id)).body.title,'Renamed');
 const direct=await api('tasks','POST',{brief:'solo',mode:'single',lead:'Three',direct:true});assert.equal(direct.status,201);await wait(direct.body.id,'completed');assert.equal(calls.at(-1).model,'Three');
 assert.equal((await api('tasks','POST',{brief:'media',mode:'single',lead:'Three',direct:true,permissions:{image:true}})).status,400);
 assert.equal((await fetch(base+'/api/providers')).status,403);
});
