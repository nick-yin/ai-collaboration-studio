// Provider API presets are editable examples, not bundled accounts or credentials.
const apiPresets={
 doubao:{name:'Doubao',endpoint:'https://ark.cn-beijing.volces.com/api/v3',model:'doubao-seed-2-2-turbo-261215'},
 'kimi-cn':{name:'Kimi',endpoint:'https://api.moonshot.cn/v1',model:'kimi-k3.1-pro'},
 'kimi-global':{name:'Kimi International',endpoint:'https://api.moonshot.ai/v1',model:'kimi-k3.1-pro'},
 deepseek:{name:'DeepSeek',endpoint:'https://api.deepseek.com',model:'deepseek-flash'},
 qwen:{name:'Qwen',endpoint:'https://dashscope.aliyuncs.com/compatible-mode/v1',model:'qwen-plus'},
 glm:{name:'GLM',endpoint:'https://open.bigmodel.cn/api/paas/v4',model:''}
};
function selectApiPreset(){
 const p=apiPresets[$('providerPreset').value];if(!p)return;
 // Do not overwrite an existing provider or silently switch its endpoint/key.
 const existing=services.find(s=>s.name===p.name);
 if(existing){$('providerName').value=existing.name;$('providerKind').value=existing.kind;$('providerEndpoint').value=existing.endpoint||'';$('providerModel').value=existing.model||'';$('providerCommand').value=existing.command||'';$('providerArgs').value=JSON.stringify(existing.args||['{prompt}']);$('providerRole').value=existing.role||''}
 else{$('providerName').value=p.name;$('providerKind').value='api';$('providerEndpoint').value=p.endpoint;$('providerModel').value=p.model;$('providerRole').value='';}
 $('providerKey').value='';$('clearKey').checked=false;providerKindUI();$('providerKey').focus();
}
let services=[],teamSelection=new Set(),teamInitialized=false;
function availableNames(){return services.filter(s=>s.enabled&&s.installed).map(s=>s.name)}
function hasMedia(name,kind){return !!services.find(s=>s.name===name)?.media?.includes(kind)}
function chosenTeam(){return currentMode()==='single'?[$('leadAgent').value]:[...teamSelection].filter(n=>availableNames().includes(n))}
function setServices(info){services=info;if(!teamInitialized&&availableNames().length){teamSelection=new Set(availableNames().slice(0,3));teamInitialized=true}renderTeam();renderServices();$('toolCapabilities').replaceChildren(...services.filter(s=>s.enabled).map(s=>{const row=el('div','','tool-row');row.append(el('b',s.name),el('span',s.kind==='api'?tr('文本 API（无本地工具）'):'CLI · '+(s.media?.length?s.media.join(', '):tr('本地执行，依实际沙箱'))));return row}));modeUI()}
function renderTeam(){const names=availableNames();if(names.length===1){document.querySelector('input[name=mode][value=single]').checked=true;teamSelection=new Set(names)}const solo=currentMode()==='single',old=$('leadAgent').value;teamSelection=new Set([...teamSelection].filter(n=>names.includes(n)));const box=$('teamPicker');box.replaceChildren();for(const n of names){const l=el('label',n,'team-chip'),c=document.createElement('input');c.type='checkbox';c.checked=teamSelection.has(n);c.disabled=solo;c.onchange=()=>{if(c.checked&&teamSelection.size>=8){c.checked=false;notify(tr('最多8个成员'));return}if(c.checked)teamSelection.add(n);else teamSelection.delete(n);renderTeam();modeUI()};l.prepend(c);box.append(l)}const leads=solo?names:names.filter(n=>teamSelection.has(n));$('leadAgent').replaceChildren(...leads.map(n=>new Option(n,n)));if(leads.includes(old))$('leadAgent').value=old;if(!names.length)box.append(el('p',tr('请先在 AI 服务管理中配置服务。'),'muted'));$('createSubmit').disabled=!leads.length||!solo&&leads.length<2;$('createSubmit').title=!leads.length?(window.uiLanguage==='zh'?'请先连接一个 AI':'Connect at least one AI first'):!solo&&leads.length<2?(window.uiLanguage==='zh'?'选择至少两个成员，或切换单人模式':'Select two members or choose Solo mode'):''}
function refreshProductionAgents(){const select=$('productionAgent'),old=select.value,k=$('productionKind').value;const names=availableNames().filter(n=>k==='local'||hasMedia(n,k));select.replaceChildren(...names.map(n=>new Option(n,n)));if(names.includes(old))select.value=old;$('productionSend').disabled=!names.length}
function button(label,fn){const b=el('button',label,'light');b.type='button';b.onclick=async()=>{try{await fn()}catch(e){$('serviceFeedback').textContent=e.message}};return b}
const verifiedAccounts=new Set();
let setupBusy=false;
function editService(s){$('advancedServices').open=true;$('providerPreset').value='';$('providerName').value=s.name;$('providerKind').value=s.kind;$('providerRole').value=s.role||'';$('providerEndpoint').value=s.endpoint||'';$('providerModel').value=s.model||'';$('providerCommand').value=s.command||'';$('providerArgs').value=JSON.stringify(s.args||['{prompt}']);$('providerKey').value='';$('clearKey').checked=false;providerKindUI();$('providerName').focus()}
async function connectAccount(s){
 if(setupBusy)return;
 if(!s.enabled){await api('providers','POST',{...s,enabled:true});await connections()}
 await startTerminal(s.preset,s.detected?'login':'install');
}
function renderServices(){const box=$('serviceList');box.replaceChildren();for(const s of services){
 const row=el('div','','service-row'),label=el('div',s.name),actions=el('div','','service-actions');
 const verified=verifiedAccounts.has(s.name)&&s.enabled&&s.installed;
 label.append(el('small',verified?tr('连接已验证'):!s.enabled?tr('未启用'):s.installed?tr('等待验证'):tr('未连接'),'muted'));
 if(window.studioDesktop&&s.preset){const b=button(tr(verified?'重新登录':'连接账户'),()=>connectAccount(s));b.disabled=setupBusy;actions.append(b)}
 else if(s.preset&&s.docs){actions.append(button(tr('官方安装说明'),()=>window.open(s.docs,'_blank','noopener,noreferrer')))}
 else{actions.append(button(tr('配置'),()=>editService(s)))}
 if(s.enabled&&s.installed)actions.append(button(tr('测试连接'),async()=>{if(!confirm(tr('调用 ')+s.name+tr(' 进行一次最小文本测试，可能消耗额度。继续？')))return;$('serviceFeedback').textContent=tr('正在测试 ')+s.name+'…';const result=await api('providers/test','POST',{name:s.name});verifiedAccounts.add(s.name);$('serviceFeedback').textContent=s.name+tr(' 已成功返回：')+result.reply;renderServices()}));
 const more=el('details','','service-more'),summary=el('summary',tr('更多'));more.append(summary);
 more.append(button(s.enabled?tr('停用'):tr('启用'),async()=>{verifiedAccounts.delete(s.name);await api('providers','POST',{...s,enabled:!s.enabled});await connections()}));
 if(s.preset&&window.studioDesktop){more.append(button(tr('安装 / 更新'),()=>startTerminal(s.preset,'install')),button(tr('官方安装说明'),()=>window.studioDesktop.docs(s.preset)))}
 more.append(button(tr('配置'),()=>editService(s)));actions.append(more);row.append(label,actions);box.append(row);
}}
function providerKindUI(){const apiMode=$('providerKind').value==='api';$('apiFields').hidden=!apiMode;$('cliFields').hidden=apiMode}
let terminal;
async function startTerminal(preset,kind){if(setupBusy)return;setupBusy=true;renderServices();$('desktopTerminal').hidden=false;if(!terminal){terminal=new window.Terminal({convertEol:false,fontSize:13,rows:19,theme:{background:'#182729'}});terminal.open($('terminalSurface'));terminal.onData(x=>window.studioDesktop.terminalInput(x));window.studioDesktop.onTerminal(x=>terminal.write(x))}terminal.clear();try{const started=await window.studioDesktop.terminalStart(preset,kind);if(!started){setupBusy=false;$('desktopTerminal').hidden=true;renderServices();return}terminal.focus()}catch(e){setupBusy=false;renderServices();throw e}}
function bindProviders(){
 $('providerPreset').onchange=selectApiPreset;
 $('manageServices').onclick=()=>{$('servicesDialog').showModal();connections()};$('closeServices').onclick=()=>{$('servicesDialog').close()};$('providerKind').onchange=providerKindUI;
 $('providerForm').onsubmit=async e=>{e.preventDefault();try{const kind=$('providerKind').value,b={name:$('providerName').value,kind,role:$('providerRole').value,enabled:true};if(kind==='api')Object.assign(b,{endpoint:$('providerEndpoint').value,model:$('providerModel').value,key:$('providerKey').value,clearKey:$('clearKey').checked});else Object.assign(b,{command:$('providerCommand').value,args:JSON.parse($('providerArgs').value)});await api('providers','POST',b);$('providerKey').value='';$('serviceFeedback').textContent=tr('已保存；连接可用性仍需实际测试。');await connections()}catch(e){$('serviceFeedback').textContent=e.message}};
 if(window.studioDesktop){$('desktopTools').hidden=false;$('terminalStop').onclick=async()=>{await window.studioDesktop.terminalStop();setupBusy=false;$('desktopTerminal').hidden=true;await connections()};window.studioDesktop.onTerminalExit(async({preset,kind,exitCode})=>{setupBusy=false;await connections();if(kind==='install'&&exitCode===0&&services.some(s=>s.preset===preset&&s.detected)){try{await startTerminal(preset,'login')}catch(e){$('serviceFeedback').textContent=e.message}}else if(kind==='login'&&exitCode===0){$('serviceFeedback').textContent=tr('登录流程已结束，请测试连接。')}});$('importData').onclick=async()=>{try{await window.studioDesktop.importData()}catch(e){notify(e.message)}};$('releasePage').onclick=()=>window.studioDesktop.releases()}
}
