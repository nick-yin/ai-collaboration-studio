const fs=require('node:fs'),path=require('node:path');
const bytes=Buffer.from(fs.readFileSync(path.join(__dirname,'app-icon.png.b64'),'utf8').trim(),'base64');
if(bytes.toString('hex',0,8)!=='89504e470d0a1a0a')throw Error('Invalid PNG icon');
fs.writeFileSync(path.join(__dirname,'app-icon.png'),bytes);
