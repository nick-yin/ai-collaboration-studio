import fs from 'node:fs';
import path from 'node:path';
import {acquireLock,defaultData} from './runtime.mjs';
import {migrateTasks} from './migration.mjs';
const src=process.argv[2];if(!src){console.error('Usage: node migrate-data.mjs /path/to/old/data [destination]');process.exit(1)}
const dst=path.resolve(process.argv[3]||defaultData());
fs.mkdirSync(dst,{recursive:true,mode:0o700});
const lock=acquireLock(dst);
try{const r=migrateTasks(src,dst);console.log('Imported '+r.tasks+' tasks. Backup: '+r.backup)}finally{lock.release()}
