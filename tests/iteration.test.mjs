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
import {makeHandoff,needsPlanReview,handoffNeedsDecision,discussionContext} from '../handoff.mjs';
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

test('dev.2: handoff excludes superseded plan, preserves user-selected decision and earlier acceptance criteria',()=>{
 const t={id:'abc',title:'Task',brief:'original',status:'waiting_user',plan:'SUPERSEDED V1',planNeedsReview:true,messages:[{agent:'Codex',phase:'拟定方案',content:'SUPERSEDED V1'},{agent:'Codex',phase:'回复用户',content:'ITERATION LIST and acceptance gates'},{agent:'Codex',phase:'回复用户',content:'received'}],handoffDecision:'Implement only P0 and test',handoffSelected:[1]};
 const compact=makeHandoff(t,{full:false});assert(compact.includes('ITERATION LIST'));assert(compact.includes('Implement only P0'));assert(!compact.includes('SUPERSEDED V1'));assert(makeHandoff(t).includes('SUPERSEDED V1'));
 const newer=makeHandoff({...t,status:'awaiting_approval',handoffDecision:'',handoffSelected:[],planNeedsReview:false,draft:'NEW DRAFT'},{full:false});assert(newer.includes('NEW DRAFT'));assert(!newer.includes('SUPERSEDED V1'));
});
test('dev.2 HTTP: invite, directed production, selected handoff and safe migration',async t=>{
 const root=temp(t),dir=path.join(root,'dest'),src=path.join(root,'old');fs.mkdirSync(src);fs.mkdirSync(dir);
 const legacy={id:'abc-123',title:'Legacy task',brief:'Old request',status:'waiting_user',members:['Codex'],lead:'Codex',mode:'single',messages:[{agent:'Nick',phase:'发言',content:'preserve me'}]};fs.writeFileSync(path.join(src,legacy.id+'.json'),JSON.stringify(legacy));fs.mkdirSync(path.join(src,'workspaces',legacy.id),{recursive:true});fs.writeFileSync(path.join(src,'workspaces',legacy.id,'artifact.txt'),'original');fs.writeFileSync(path.join(src,'providers.json'),'secret');
 const mock=await mockServer(t),srv=await launch(t,{STUDIO_DATA:dir,PORT:'0'}),api=await client(srv.url);
 assert.equal((await api('migration','POST',{source:src})).status,400);assert.equal((await api('migration','POST',{source:src,stopped:true})).status,200);assert.equal((await api('tasks/'+legacy.id)).body.messages[0].content,'preserve me');assert.equal((await api('tasks/'+legacy.id+'/assets')).body[0].path,'artifact.txt');assert(!fs.existsSync(path.join(dir,'providers.json')));assert.equal((await api('migration','POST',{source:src,stopped:true})).status,400);
 for(const name of ['One','Two'])assert.equal((await api('providers','POST',{name,kind:'api',model:name,endpoint:mock.endpoint,key:'test-secret'})).status,200);
 const id=(await api('tasks','POST',{brief:'solo task',mode:'single',lead:'One',members:['One'],start:false})).body.id;
 await api('tasks/'+id+'/start','POST',{});await until(api,id,'awaiting_approval');
 assert.equal((await api('tasks/'+id+'/invite','POST',{agent:'Two',text:'Review evidence'})).status,202);const afterInvite=await until(api,id,'waiting_user');assert(afterInvite.members.includes('Two'));assert(afterInvite.messages.some(m=>m.agent==='Two'&&m.content.includes('OK Two')));
 assert.equal((await api('tasks/'+id+'/produce','POST',{agent:'One',text:'Create an artifact'})).status,202);const afterProduce=await until(api,id,'waiting_user');assert(afterProduce.messages.some(m=>m.phase==='定向制作'&&m.agent==='One'));assert((await api('tasks/'+id+'/assets')).body.some(f=>f.path.endsWith('.md')));
 assert.equal((await api('tasks/'+id+'/handoff','POST',{decision:'Use revised requirements',selectedMessages:[0]})).status,200);const h=(await api('tasks/'+id+'/handoff?full=0')).body.text;assert(h.includes('Use revised requirements'));assert(h.includes('Selected source messages'));
});

test('dev.2 UI: one connected AI automatically selects solo and enables task creation',async()=>{
 const {runInNewContext}=await import('node:vm');
 const elements={leadAgent:{value:'',replaceChildren(...opts){this.value=opts[0]?.value||''}},teamPicker:{replaceChildren(){},append(){}},createSubmit:{disabled:true,title:''}};
 let mode='light';const radio={set checked(v){if(v)mode='single'}};
 const context={$:id=>elements[id],currentMode:()=>mode,document:{querySelector:()=>radio,createElement:()=>({})},el:()=>({prepend(){}}),Option:function(_label,value){this.value=value},window:{uiLanguage:'en'},tr:x=>x};
 // Only execute the pure team chooser; the rest of provider UI is unrelated to this regression.
 const script=fs.readFileSync(new URL('../public/providers-ui.js',import.meta.url),'utf8');
 const excerpt=script.slice(script.indexOf('let services='),script.indexOf('function renderServices'));
 runInNewContext(excerpt+"\nservices=[{name:'One',enabled:true,installed:true}]; renderTeam();",context);
 assert.equal(mode,'single');assert.equal(elements.leadAgent.value,'One');assert.equal(elements.createSubmit.disabled,false);
 for(const page of ['index.html','index.en.html']){
  const html=fs.readFileSync(new URL('../public/'+page,import.meta.url),'utf8');assert(html.indexOf('id="migrationDialog"')<html.indexOf('<script src="/app.js"'));for(const id of ['migrationNotice','importData','handoffDecision','handoffChoices','handoffSave'])assert(html.includes('id="'+id+'"'));
 }
});

test('dev.3 non-HTTP: unmarked V4 proposal with later feedback requires review; approved and new proposal controls',()=>{
 const old={id:'abc-321',title:'V4 discussion',brief:'Development',status:'awaiting_approval',mode:'standard',lead:'Codex',members:['Codex','Claude'],draft:'V1.0 SUPERSEDED',plan:'',messages:[
 {agent:'Codex',phase:'拟定方案',content:'V1.0 SUPERSEDED'},
 {agent:'Nick',phase:'发言 · 全体',content:'Cancel V1.0; implement the next iteration only'},
 {agent:'Codex',phase:'回复 Nick',content:'CURRENT ITERATION CHECKLIST'},
 {agent:'Codex',phase:'回复 Nick',content:'acknowledged'}
 ]};
 assert.equal(needsPlanReview(old),true);
 const compact=makeHandoff(old,{full:false});
 assert(compact.includes('WARNING: previous proposal needs review'));
 assert(!compact.includes('V1.0 SUPERSEDED'));assert(makeHandoff(old).includes('V1.0 SUPERSEDED'));
 const chosen={...old,handoffSelected:[2]};assert.equal(handoffNeedsDecision(chosen),false);assert(makeHandoff(chosen,{full:false}).includes('CURRENT ITERATION CHECKLIST'));
 const fresh={...old,draft:'NEW PROPOSAL',messages:[...old.messages,{agent:'Codex',phase:'拟定方案',content:'NEW PROPOSAL'}]};
 assert.equal(needsPlanReview(fresh),false);assert(makeHandoff(fresh,{full:false}).includes('NEW PROPOSAL'));
 assert.equal(needsPlanReview({...old,status:'completed',plan:'APPROVED',draft:'',messages:[...old.messages,{agent:'System',phase:'审批',content:'用户已批准方案。'}]}),false);
 assert.equal(needsPlanReview({...old,draft:'UNKNOWN PROVENANCE',messages:[]}),true);
});
test('dev.3 non-HTTP: actual discussion context preserves the full stale proposal and clearly marks it unapproved',()=>{
 const plan='BEGIN PLAN '+('detailed plan section '.repeat(2500))+' END-OF-LONG-PLAN';
 const old={status:'waiting_user',plan,draft:'',members:['Codex'],planNeedsReview:true,messages:[{agent:'Codex',phase:'待审批方案',content:plan},{agent:'Nick',phase:'发言',content:'Change the last section'}]};
 const context=discussionContext(old);
 assert(context.includes(plan));assert(context.includes('STALE / UNAPPROVED'));assert(context.includes('Change the last section'));
 assert(!makeHandoff(old,{full:false}).includes('END-OF-LONG-PLAN'));assert(handoffNeedsDecision(old));
});
test('dev.3 HTTP: imported V4 task is flagged, stale approval rejected, user feedback keeps full context and resumes revised synthesis',async t=>{
 const root=temp(t),dest=path.join(root,'new'),src=path.join(root,'old');fs.mkdirSync(src);fs.mkdirSync(dest);
 const mock=await mockServer(t),srv=await launch(t,{STUDIO_DATA:dest,PORT:'0'}),api=await client(srv.url);
 for(const name of ['One','Two'])assert.equal((await api('providers','POST',{name,kind:'api',model:name,endpoint:mock.endpoint,key:'test-secret'})).status,200);
 const oldPlan='V4 OLD PLAN '+('x'.repeat(3500))+' UNIQUE_END_OF_OLD_PLAN';
 const old={id:'abc-321',title:'Old draft',brief:'Old request',status:'awaiting_approval',mode:'standard',lead:'One',members:['One','Two'],executionTeam:['One','Two'],draft:oldPlan,plan:'',step:3,messages:[{agent:'One',phase:'拟定方案',content:oldPlan},{agent:'Nick',phase:'发言',content:'Replace the old scope'},{agent:'One',phase:'回复 Nick',content:'New scope checklist'},{agent:'One',phase:'回复 Nick',content:'Acknowledged'}]};
 const oldRecord=JSON.stringify(old);fs.writeFileSync(path.join(src,old.id+'.json'),oldRecord);
 const migration=(await api('migration','POST',{source:src,stopped:true}));assert.equal(migration.status,200);
 const loaded=(await api('tasks/'+old.id)).body;assert.equal(loaded.status,'waiting_user');assert.equal(loaded.planNeedsReview,true);assert.equal(loaded.meetingHold,true);
 assert.equal(fs.readFileSync(path.join(src,old.id+'.json'),'utf8'),oldRecord);assert.equal(JSON.parse(fs.readFileSync(path.join(dest,old.id+'.json'),'utf8')).planNeedsReview,true);
 const h=(await api('tasks/'+old.id+'/handoff?full=0')).body;assert.equal(h.needsDecision,true);assert(!h.text.includes('UNIQUE_END_OF_OLD_PLAN'));
 assert.equal((await api('tasks/'+old.id+'/approve','POST',{plan:oldPlan})).status,409);
 assert.equal((await api('tasks/'+old.id+'/handoff','POST',{decision:'Proceed with new scope',selectedMessages:[2]})).status,200);
 const chosen=(await api('tasks/'+old.id+'/handoff?full=0')).body;assert.equal(chosen.needsDecision,false);assert(chosen.text.includes('New scope checklist'));
 assert.equal((await api('tasks/'+old.id+'/message','POST',{target:'Two',text:'Explain the final part of the old draft'})).status,200);
 await until(api,old.id,'waiting_user');assert(mock.calls.at(-1).prompt.includes('UNIQUE_END_OF_OLD_PLAN'));assert(mock.calls.at(-1).prompt.includes('STALE / UNAPPROVED'));
 const n=mock.calls.length;assert.equal((await api('tasks/'+old.id+'/resume','POST',{})).status,200);await until(api,old.id,'awaiting_approval');
 assert(mock.calls[n].prompt.includes('综合真实意见'));assert(mock.calls[n].prompt.includes('UNIQUE_END_OF_OLD_PLAN'));assert(!mock.calls[n+1].prompt.includes('UNIQUE_END_OF_OLD_PLAN')||!mock.calls[n+1].prompt.includes('当前保存方案（如有）：\\nSTALE'));
});
test('dev.3 UI: distinct import IDs and both bindings, no desktop override; confirmation guard',()=>{
 for(const name of ['index.html','index.en.html']){
  const html=fs.readFileSync(new URL('../public/'+name,import.meta.url),'utf8');const ids=[...html.matchAll(/\bid="([^"]+)"/g)].map(m=>m[1]);
  assert.equal(ids.filter(x=>x==='importData').length,1);assert.equal(ids.filter(x=>x==='importDataDesktop').length,1);assert(ids.includes('handoffWarning'));assert(ids.includes('migrationPortWarning'));
 }
 const script=fs.readFileSync(new URL('../public/app.js',import.meta.url),'utf8'),provider=fs.readFileSync(new URL('../public/providers-ui.js',import.meta.url),'utf8');
 assert(script.includes("$('importData').onclick"));assert(script.includes("$('importDataDesktop').onclick"));assert(!provider.includes("$('importData').onclick"));
 assert(script.includes('if(handoffNeedsDecision)'));assert(script.includes('JSON.stringify(handoffSelection())!==handoffSavedKey'));
});
