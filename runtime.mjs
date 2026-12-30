import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import os from 'node:os';

export const defaultData = () => process.platform==='darwin'
  ? path.join(os.homedir(),'Library','Application Support','AI Collaboration Studio','source-data')
  : path.join(os.homedir(),'.local','share','ai-collaboration-studio','source-data');
export const minNode = 22;
export function lockInfo(dir) {
  try { const f=path.join(dir,'.studio-lock'); const st=fs.lstatSync(f); if(!st.isFile()||st.isSymbolicLink())return null;
    const info=JSON.parse(fs.readFileSync(f,'utf8'));return Number.isSafeInteger(info.pid)&&info.pid>0&&typeof info.instance==='string'?info:null;
  }catch{return null}
}
function alive(pid){try{process.kill(pid,0);return true}catch(e){return e.code!=='ESRCH'}}
export function acquireLock(dir){
  fs.mkdirSync(dir,{recursive:true,mode:0o700});
  const file=path.join(dir,'.studio-lock'), instance=crypto.randomUUID();
  for(let i=0;i<3;i++){
    try{
      const fd=fs.openSync(file,'wx',0o600);
      const info={pid:process.pid,instance,port:null};fs.writeFileSync(fd,JSON.stringify(info));fs.closeSync(fd);
      const owns=()=>lockInfo(dir)?.instance===instance;
      return {instance, setPort(port){if(owns())fs.writeFileSync(file,JSON.stringify({...info,port}),{mode:0o600})},release(){if(owns())try{fs.unlinkSync(file)}catch{}}};
    } catch(e){
      if(e.code!=='EEXIST')throw e;
      const old=lockInfo(dir);if(!old || alive(old.pid))throw Error('Studio data is already in use (or startup is in progress). Open the running Studio, or stop it before retrying.');
      // Never remove a lock that changed between reads or a symlink.
      try{if(lockInfo(dir)?.instance===old.instance)fs.unlinkSync(file)}catch(x){if(x.code!=='ENOENT')throw x}
    }
  }
  throw Error('Could not acquire Studio data lock; retry after the previous instance stops.');
}


// Before a new version loads and normalizes saved jobs, retain a task-only rollback copy.
export function backupBeforeUpgrade(dir,version){
 const marker=path.join(dir,'.studio-version');
 let old='';try{old=fs.readFileSync(marker,'utf8').trim()}catch{}
 if(old===version)return null;
 const files=fs.readdirSync(dir,{withFileTypes:true}).filter(f=>f.isFile()&&/^[a-f0-9-]+\.json$/.test(f.name));
 let backup=null, stage=null;
 try{
  if(files.length){
   const folder=path.join(dir,'.upgrade-backups');fs.mkdirSync(folder,{recursive:true,mode:0o700});
   stage=path.join(folder,'.staging-'+crypto.randomUUID());fs.mkdirSync(stage,{mode:0o700});
   for(const f of files)fs.copyFileSync(path.join(dir,f.name),path.join(stage,f.name),fs.constants.COPYFILE_EXCL);
   for(const kind of ['workspaces','discussion'])if(fs.existsSync(path.join(dir,kind)))fs.cpSync(path.join(dir,kind),path.join(stage,kind),{recursive:true,force:false,errorOnExist:true,filter:p=>!fs.lstatSync(p).isSymbolicLink()});
   backup=path.join(folder,new Date().toISOString().replace(/[:.]/g,'-')+'-'+crypto.randomUUID());fs.renameSync(stage,backup);stage=null;
  }
  const tmp=marker+'.tmp';fs.writeFileSync(tmp,version,{mode:0o600});fs.renameSync(tmp,marker);
  return backup;
 }finally{if(stage)fs.rmSync(stage,{recursive:true,force:true})}
}
