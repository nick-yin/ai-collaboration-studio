const {app,BrowserWindow,ipcMain,shell,dialog,session,safeStorage}=require('electron');
const fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const {pathToFileURL}=require('node:url');
const pty=require('node-pty');
let win,term,origin,backend,data;
const tr=s=>backend?.tr(s)??s;
const docs={codex:'https://developers.openai.com/codex/cli/',claude:'https://code.claude.com/docs/en/quickstart',muse:'https://dev.meta.ai/docs/muse-code',gemini:'https://geminicli.com/docs/',kimi:'https://www.kimi.com/code'};
const packages={codex:'@openai/codex',claude:'@anthropic-ai/claude-code',gemini:'@google/gemini-cli',kimi:'@moonshot-ai/kimi-code'};
const releases='https://github.com/nick-yin/ai-collaboration-studio/releases';
function trusted(e){if(!win||e.sender!==win.webContents||e.senderFrame!==win.webContents.mainFrame||new URL(e.senderFrame.url).origin!==origin)throw Error('Untrusted sender')}
function handle(name,fn){ipcMain.handle(name,(e,...args)=>{trusted(e);return fn(...args)})}
function stop(){if(term){const p=term;term=null;try{p.kill()}catch{}}}
const quote=s=>"'"+String(s).replaceAll("'","'\\''")+"'";
function prepareRuntime(){
 const bin=path.join(data,'runtime-bin'),prefix=path.join(data,'cli-tools');fs.mkdirSync(bin,{recursive:true});fs.mkdirSync(prefix,{recursive:true});
 const npm=path.join(app.getAppPath().replace(/app\.asar$/,'app.asar.unpacked'),'node_modules/npm/bin/npm-cli.js');
 if(process.platform!=='win32'){
  for(const [name,parts] of [['node',[]],['npm',[npm]]])fs.writeFileSync(path.join(bin,name),'#!/bin/sh\nexport ELECTRON_RUN_AS_NODE=1\nexec '+[process.execPath,...parts].map(quote).join(' ')+' "$@"\n',{mode:0o700});
  process.env.PATH=[path.join(prefix,'bin'),path.join(os.homedir(),'.local/bin'),path.join(os.homedir(),'.npm-global/bin'),'/opt/homebrew/bin','/usr/local/bin',bin,process.env.PATH].join(path.delimiter);
 }else process.env.PATH=[prefix,process.env.PATH].join(path.delimiter);
 return {prefix,npm,bin}
}
function copyOldData(src){
 const files=fs.readdirSync(src,{withFileTypes:true}).filter(f=>f.isFile()&&/^[a-f0-9-]+\.json$/.test(f.name));
 if(!files.length)throw Error(tr('未找到旧任务记录，请选择 V4 的 data 文件夹。'));
 for(const f of files){const obj=JSON.parse(fs.readFileSync(path.join(src,f.name),'utf8'));if(obj.id!==f.name.slice(0,-5)||!/^[-a-f0-9]+$/.test(obj.id))throw Error(tr('任务 ID 无效'));if(fs.existsSync(path.join(data,f.name)))throw Error(tr('已有同名任务，请先备份，避免覆盖。'))}
 for(const f of files){const id=f.name.slice(0,-5);for(const kind of ['workspaces','discussion']){const from=path.join(src,kind,id),to=path.join(data,kind,id);if(fs.existsSync(from)){if(fs.lstatSync(from).isSymbolicLink())throw Error(tr('不支持符号链接'));fs.cpSync(from,to,{recursive:true,errorOnExist:true,force:false,filter:p=>!fs.lstatSync(p).isSymbolicLink()})}}fs.copyFileSync(path.join(src,f.name),path.join(data,f.name),fs.constants.COPYFILE_EXCL)}
}
if(!app.requestSingleInstanceLock())app.quit();else app.whenReady().then(async()=>{
 data=path.join(app.getPath('userData'),'data');fs.mkdirSync(data,{recursive:true});
 const runtime=prepareRuntime();process.env.STUDIO_DATA=data;process.env.PORT='0';process.env.STUDIO_DESKTOP='1';
 // Keychain protection when desktop encryption is available; web mode must use its own separate data directory.
 if(safeStorage.isEncryptionAvailable()&&(process.platform!=='linux'||safeStorage.getSelectedStorageBackend?.()!=='basic_text')){
  globalThis.studioSecretCodec={encrypt:s=>'enc:'+safeStorage.encryptString(s).toString('base64'),decrypt:s=>safeStorage.decryptString(Buffer.from(s.slice(4),'base64'))}
 }
 backend=await import(pathToFileURL(path.join(app.getAppPath(),'server.mjs')).href);const port=await backend.ready;origin='http://127.0.0.1:'+port;
 win=new BrowserWindow({width:1440,height:950,minWidth:940,minHeight:650,title:'AI Collaboration Studio',webPreferences:{preload:path.join(__dirname,'preload.cjs'),contextIsolation:true,nodeIntegration:false,sandbox:true}});
 win.webContents.setWindowOpenHandler(()=>({action:'deny'}));win.webContents.on('will-navigate',(event,url)=>{if(new URL(url).origin!==origin)event.preventDefault()});win.webContents.on('will-attach-webview',e=>e.preventDefault());
 session.defaultSession.setPermissionRequestHandler((_wc,_permission,callback)=>callback(false));
 handle('studio:docs',name=>{if(docs[name])return shell.openExternal(docs[name])});
 handle('studio:releases',()=>shell.openExternal(releases));
 handle('studio:term-start',async(name,kind)=>{
  if(!docs[name]||!['install','login'].includes(kind))throw Error('Unsupported setup action');
  if(kind==='install'&&name==='muse'&&process.platform==='win32'){await shell.openExternal(docs[name]);win.webContents.send('studio:term-data',tr('\r\nWindows 请参照 Muse 官方安装说明。\r\n'));return}
  const approved=await dialog.showMessageBox(win,{type:'question',buttons:[tr('继续'),tr('取消')],defaultId:1,cancelId:1,message:kind==='install'?tr('通过官方安装方式安装/更新 ')+name+'？':tr('启动 ')+name+tr(' 官方登录流程？'),detail:tr('工具将使用本机账户权限。请只在官方授权页面登录。')});if(approved.response!==0)return false;
  stop();const cwd=path.join(data,'setup');fs.mkdirSync(cwd,{recursive:true});
  let cmd,args,env={...process.env,TERM:'xterm-256color'};
  if(kind==='install'&&name==='muse'){cmd='/bin/bash';args=['-c','set -o pipefail; /usr/bin/curl -fsSL --proto =https https://dev.meta.ai/install.sh | /bin/bash']}
  else if(kind==='install'){cmd=process.execPath;args=[runtime.npm,'install','--global','--prefix',runtime.prefix,packages[name]];env.ELECTRON_RUN_AS_NODE='1'}
  else{cmd=name;args=['codex','kimi'].includes(name)?['login']:[]}
  if(process.platform==='win32'&&kind==='login'){throw Error(tr('Windows CLI 登录需要验证后再启用，请参照官方说明。'))}
  try{term=pty.spawn(cmd,args,{name:'xterm-256color',cols:100,rows:19,cwd,env});const active=term;active.onData(x=>{if(term===active&&!win.isDestroyed())win.webContents.send('studio:term-data',x)});active.onExit(({exitCode})=>{if(term===active){term=null;if(!win.isDestroyed()){win.webContents.send('studio:term-data',tr('\r\n进程退出 (')+exitCode+tr(')。请刷新连接。\r\n'));win.webContents.send('studio:term-exit',{preset:name,kind,exitCode})}}});return true}catch(e){throw Error(tr('无法启动：')+e.message)}
 });
 handle('studio:term-input',x=>{if(typeof x==='string'&&x.length<65536)term?.write(x)});handle('studio:term-stop',stop);
 handle('studio:import',async()=>{if(backend.isBusy())throw Error(tr('请先结束当前任务'));const r=await dialog.showOpenDialog(win,{properties:['openDirectory'],title:tr('选择旧版 data 文件夹')});if(r.canceled)return;copyOldData(r.filePaths[0]);await dialog.showMessageBox(win,{message:tr('任务已复制。应用将重启。')});app.relaunch();app.quit()});
 await win.loadURL(origin);
}).catch(e=>{dialog.showErrorBox('Startup failed',e.message);app.quit()});
app.on('second-instance',()=>{if(win){if(win.isMinimized())win.restore();win.focus()}});
app.on('before-quit',()=>{stop();backend?.shutdown()});app.on('window-all-closed',()=>app.quit());
