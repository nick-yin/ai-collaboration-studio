import fs from 'node:fs';
import path from 'node:path';
import {spawnSync} from 'node:child_process';
export const defaults=[
 {name:'Codex',kind:'cli',preset:'codex',command:'codex',role:'项目统筹、信息架构与实施',media:['image'],enabled:true,docs:'https://developers.openai.com/codex/cli/'},
 {name:'Claude',kind:'cli',preset:'claude',command:'claude',role:'需求、逻辑与质量审查',media:[],enabled:true,docs:'https://code.claude.com/docs/en/quickstart'},
 {name:'Muse',kind:'cli',preset:'muse',command:'muse',role:'替代方案、技术与媒体制作',media:['image','video','model'],enabled:true,docs:'https://dev.meta.ai/docs/muse-code'},
 {name:'Gemini',kind:'cli',preset:'gemini',command:'gemini',role:'研究与实施',media:[],enabled:false,docs:'https://geminicli.com/docs/'},
 {name:'Kimi Code',kind:'cli',preset:'kimi',command:'kimi',role:'独立分析及交付',media:[],enabled:false,docs:'https://www.kimi.com/code'}
];
export function registry(data){
 const file=path.join(data,'providers.json');let custom=[];
 try{custom=JSON.parse(fs.readFileSync(file,'utf8'));if(!Array.isArray(custom))custom=[]}catch{}
 const all=new Map(defaults.map(x=>[x.name,{...x}]));
 for(const x of custom)if(x&&typeof x.name==='string')all.set(x.name,x);
 function persist(){fs.writeFileSync(file+'.tmp',JSON.stringify([...all.values()].map(x=>x.key&&globalThis.studioSecretCodec&&!x.key.startsWith('enc:')?{...x,key:globalThis.studioSecretCodec.encrypt(x.key)}:x),null,2),{mode:0o600});fs.renameSync(file+'.tmp',file)}
 function list(){return [...all.values()].map(({key,...x})=>({...x,hasKey:!!key}))}
 function update(b){
  const name=String(b.name||'').trim();if(!/^[\w\p{L}][\w\p{L} .-]{0,39}$/u.test(name)||['all','System','Nick','User'].includes(name))throw Error('Invalid member name');
  const old=all.get(name),builtin=defaults.find(x=>x.name===name);
  const role=String(b.role??old?.role??'独立分析及交付').slice(0,200),enabled=b.enabled!==false;
  if(builtin){all.set(name,{...builtin,role,enabled});persist();return list()}
  const kind=b.kind==='api'?'api':'cli';
  if(old&&old.kind!==kind)throw Error('Use a new name to change adapter type');
  let x;
  if(kind==='api'){
   const endpoint=new URL(String(b.endpoint||old?.endpoint||''));if(endpoint.username||endpoint.password||endpoint.search||endpoint.hash||!(endpoint.protocol==='https:'||endpoint.protocol==='http:'&&['localhost','127.0.0.1','[::1]'].includes(endpoint.hostname)))throw Error('Use HTTPS or local HTTP, without credentials in URL');
   const model=String(b.model||old?.model||'').trim();if(!model||model.length>200)throw Error('Model required');
   x={name,kind,endpoint:endpoint.href,model,role,enabled,media:[],key:b.clearKey?'':String(b.key||old?.key||'').slice(0,4096)};
  }else{
   const command=String(b.command||old?.command||'').trim();if(!command||command.length>500||/[\r\n\0]/.test(command))throw Error('Executable required');
   const args=b.args??old?.args;if(!Array.isArray(args)||args.length>40||!args.every(a=>typeof a==='string'&&a.length<=1000)||!args.some(a=>a.includes('{prompt}')))throw Error('Arguments must be a JSON string array containing {prompt}');
   x={name,kind,command,args,role,enabled,media:[]};
  }
  all.set(name,x);persist();return list()
 }
 function status(names=[...all.keys()]){return names.map(name=>{const x=all.get(name);if(!x)return {agent:name,installed:false};if(x.kind==='api')return {...list().find(y=>y.name===name),agent:name,installed:x.enabled,version:'API configured; not authenticated'};const p=spawnSync(x.command,['--version'],{encoding:'utf8',timeout:2500,windowsHide:true});return {...list().find(y=>y.name===name),agent:name,detected:!p.error&&p.status===0,installed:x.enabled&&!p.error&&p.status===0,version:String(p.stdout||p.stderr||'').trim().slice(0,160)}})}
 return {all,list,update,status}
}
export function cliArgs(p,prompt,write){
 switch(p.preset){
 case 'codex':return ['exec','--skip-git-repo-check','--sandbox',write?'workspace-write':'read-only','--color','never',prompt];
 case 'claude':return ['-p','--output-format','text','--permission-mode',write?'acceptEdits':'plan','--permission-prompts','none',prompt];
 case 'muse':return ['exec','--max-model-steps','20','--approval-mode','on-request','--approval-judge','off',prompt];
 case 'kimi':return write?['-p',prompt]:['--plan','-p',prompt];
 case 'gemini':return ['--prompt',prompt,'--approval-mode',write?'auto_edit':'plan'];
 default:return p.args.map(a=>a.replaceAll('{prompt}',()=>prompt).replaceAll('{mode}',write?'write':'read-only'));
 }
}
export async function apiAnswer(p,prompt,signal){
 const url=p.endpoint.replace(/\/$/,'');const endpoint=url.endsWith('/chat/completions')?url:url+'/chat/completions';
 const key=p.key?.startsWith('enc:')?(globalThis.studioSecretCodec?.decrypt(p.key)||''):p.key;if(p.key?.startsWith('enc:')&&!key)throw Error('Encrypted key unavailable; re-enter in desktop app');
 const response=await fetch(endpoint,{method:'POST',redirect:'error',signal,headers:{'Content-Type':'application/json',...(key?{Authorization:'Bearer '+key}:{})},body:JSON.stringify({model:p.model,messages:[{role:'user',content:prompt}]})});
 if(!response.ok)throw Error(p.name+' API HTTP '+response.status);
 const answer=(await response.json()).choices?.[0]?.message?.content;if(typeof answer!=='string'||!answer.trim())throw Error('No text response');return answer.slice(0,120000)
}
