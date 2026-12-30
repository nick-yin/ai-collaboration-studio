import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import {acquireLock} from './runtime.mjs';

// Import a stopped V4/V1 task folder, never provider credentials. Keep source untouched.
// Destination may be active in the desktop process; caller must ensure it is idle.
export function migrateTasks(source,dest){
 const src=fs.realpathSync(source), dst=fs.realpathSync(dest);
 if(src===dst||src.startsWith(dst+path.sep)||dst.startsWith(src+path.sep))throw Error('Choose a separate source data folder.');
 const lock=acquireLock(src);
 const stage=path.join(dst,'.migration-'+crypto.randomUUID()), committed=[];
 try{
  for(const kind of ['workspaces','discussion'])for(const dir of [src,dst]){const p=path.join(dir,kind);if(fs.existsSync(p)&&fs.lstatSync(p).isSymbolicLink())throw Error('Symbolic link in task directory.')}
  const files=fs.readdirSync(src,{withFileTypes:true}).filter(f=>f.isFile()&&/^[a-f0-9-]+\.json$/.test(f.name));
  if(!files.length)throw Error('No task records in source data folder.');
  const taskHash=f=>crypto.createHash('sha256').update(fs.readFileSync(path.join(src,f.name))).digest('hex');const before=new Map(files.map(f=>[f.name,taskHash(f)]));
  for(const f of files){const parsed=JSON.parse(fs.readFileSync(path.join(src,f.name),'utf8')); if(parsed.id!==f.name.slice(0,-5)||!Array.isArray(parsed.messages))throw Error('Invalid task record: '+f.name);if(fs.existsSync(path.join(dst,f.name)))throw Error('Duplicate task ID; nothing imported: '+f.name);
   for(const kind of ['workspaces','discussion']){const from=path.join(src,kind,parsed.id),to=path.join(dst,kind,parsed.id);if(fs.existsSync(to))throw Error('Existing task files; nothing imported: '+parsed.id);if(fs.existsSync(from)&&fs.lstatSync(from).isSymbolicLink())throw Error('Symbolic link in source.');}}
  fs.mkdirSync(stage,{mode:0o700});
  const copy=(a,b)=>fs.cpSync(a,b,{recursive:true,errorOnExist:true,force:false,filter:f=>{if(fs.lstatSync(f).isSymbolicLink())throw Error('Symbolic link in source task.');return true}});
  for(const f of files){const id=f.name.slice(0,-5);
   for(const kind of ['workspaces','discussion']){const from=path.join(src,kind,id);if(fs.existsSync(from)){const to=path.join(stage,kind,id);fs.mkdirSync(path.dirname(to),{recursive:true});copy(from,to)}}
   fs.copyFileSync(path.join(src,f.name),path.join(stage,f.name),fs.constants.COPYFILE_EXCL)
  }
  const check=fs.readdirSync(src,{withFileTypes:true}).filter(f=>f.isFile()&&/^[a-f0-9-]+\.json$/.test(f.name));if(check.length!==files.length||check.some(f=>before.get(f.name)!==taskHash(f)))throw Error('Source tasks changed during import. Stop the old Studio and retry.');
  // Backup staging is a full import snapshot. Keep it on success for rollback.
  const backup=path.join(dst,'.migration-backups',new Date().toISOString().replace(/[:.]/g,'-')+'-'+crypto.randomUUID());
  fs.mkdirSync(path.dirname(backup),{recursive:true,mode:0o700});copy(stage,backup);
  for(const f of files){const id=f.name.slice(0,-5); for(const kind of ['workspaces','discussion']){const from=path.join(stage,kind,id),to=path.join(dst,kind,id);if(fs.existsSync(from)){fs.mkdirSync(path.dirname(to),{recursive:true});if(fs.existsSync(to))throw Error('Destination changed during import');fs.renameSync(from,to);committed.push(to)}}const to=path.join(dst,f.name);fs.copyFileSync(path.join(stage,f.name),to,fs.constants.COPYFILE_EXCL);committed.push(to)}
  return {tasks:files.length,backup};
 }catch(e){for(const file of committed.reverse())fs.rmSync(file,{recursive:true,force:true});throw e}
 finally{fs.rmSync(stage,{recursive:true,force:true});lock.release()}
}
