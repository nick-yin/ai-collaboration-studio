import fs from 'node:fs';
import path from 'node:path';
import {pipeline} from 'node:stream/promises';
import {Transform} from 'node:stream';
import crypto from 'node:crypto';
const types={'.png':'image/png','.jpg':'image/jpeg','.jpeg':'image/jpeg','.webp':'image/webp','.gif':'image/gif','.avif':'image/avif','.mp4':'video/mp4','.webm':'video/webm','.mov':'video/quicktime','.m4v':'video/mp4','.mp3':'audio/mpeg','.wav':'audio/wav','.ogg':'audio/ogg','.m4a':'audio/mp4','.pdf':'application/pdf','.html':'text/html','.htm':'text/html','.txt':'text/plain','.md':'text/plain','.json':'text/plain','.csv':'text/plain','.js':'text/plain','.css':'text/plain','.py':'text/plain','.xml':'text/plain','.stl':'application/octet-stream','.obj':'text/plain','.glb':'model/gltf-binary','.gltf':'text/plain'};
const excluded=new Set(['node_modules','__pycache__','credentials','credentials.json','secrets.json','id_rsa','id_ed25519']);
function safeComponent(x){return x&&x!=='.'&&x!=='..'&&!x.startsWith('.')&&!excluded.has(x.toLowerCase())&&!/[\\\x00-\x1f]/.test(x)&&!(/\.(pem|key|p12|pfx)$/i.test(x))}
export function assetKind(filename){let ext=path.extname(filename).toLowerCase(),type=types[ext]||'application/octet-stream';return {type,kind:type.startsWith('image/')?'image':type.startsWith('video/')?'video':type.startsWith('audio/')?'audio':type==='application/pdf'?'pdf':type==='text/html'?'html':['.stl','.obj','.glb'].includes(ext)?'model':type==='text/plain'?'text':'file'}}
export function inventory(dir,base=dir,depth=0){if(depth>8||!fs.existsSync(dir))return[];let result=[];for(const item of fs.readdirSync(dir,{withFileTypes:true})){if(!safeComponent(item.name))continue;const full=path.join(dir,item.name);if(item.isSymbolicLink())continue;if(item.isDirectory())result.push(...inventory(full,base,depth+1));else if(item.isFile()){let st=fs.statSync(full),relative=path.relative(base,full).split(path.sep).join('/');result.push({path:relative,size:st.size,mtime:st.mtimeMs,...assetKind(relative)})}if(result.length>=1000)break}return result.slice(0,1000)}
export function resolveAsset(root,relative){if(typeof relative!=='string'||relative.length>1200||relative.startsWith('/')||relative.split('/').some(x=>!safeComponent(x)))throw new Error('无效文件路径');let full=path.resolve(root,...relative.split('/'));if(!full.startsWith(path.resolve(root)+path.sep))throw new Error('文件路径越界');let cursor=root;for(const part of relative.split('/')){cursor=path.join(cursor,part);if(fs.lstatSync(cursor).isSymbolicLink())throw new Error('不支持符号链接')}if(!fs.statSync(full).isFile())throw new Error('不是文件');return full}
export function assetContext(t){let list=inventory(t.workspace).slice(0,100);return list.length?'\n共享素材/成果（相对项目目录）：\n'+list.map(f=>f.path+' ('+Math.round(f.size/1024)+' KB)').join('\n'):'\n当前没有共享文件。'}
export function copySnapshot(src,dst){fs.mkdirSync(dst,{recursive:true});for(const f of inventory(src)){let from=resolveAsset(src,f.path),to=path.join(dst,...f.path.split('/'));let cur=dst;for(const part of f.path.split('/').slice(0,-1)){cur=path.join(cur,part);if(fs.existsSync(cur)&&fs.lstatSync(cur).isSymbolicLink())throw new Error('禁止跟随快照中的链接');fs.mkdirSync(cur,{recursive:true})}if(fs.existsSync(to)){if(fs.lstatSync(to).isSymbolicLink())throw new Error('禁止跟随快照中的链接');let st=fs.statSync(to);if(st.size===f.size&&Math.abs(st.mtimeMs-f.mtime)<1)continue}fs.copyFileSync(from,to);fs.utimesSync(to,new Date(),new Date(f.mtime))}}
const max=100*1024*1024;
export async function upload(req,workspace,name){
 name=String(name||'').normalize('NFC').replace(/[/:\\\x00-\x1f]/g,'_').trim().slice(0,180);
 if(!safeComponent(name))throw new Error('无效附件名称');
 if(Number(req.headers['content-length']||0)>max)throw new Error('单个文件不能超过100 MB');
 const existing=inventory(path.join(workspace,'references')).reduce((a,b)=>a+b.size,0);if(existing>500*1024*1024)throw new Error('参考附件总量超过500 MB');
 let folder=path.join(workspace,'references');if(fs.existsSync(folder)&&fs.lstatSync(folder).isSymbolicLink())throw new Error('参考目录不是安全目录');fs.mkdirSync(folder,{recursive:true});
 const ext=path.extname(name),stem=path.basename(name,ext);let actual=name,i=2;
 let tmp=path.join(folder,'.upload-'+crypto.randomUUID()),size=0;
 try{await pipeline(req,new Transform({transform(chunk,enc,cb){size+=chunk.length;if(size>max||existing+size>500*1024*1024)cb(new Error('附件超过100 MB'));else cb(null,chunk)}}),fs.createWriteStream(tmp,{flags:'wx'}));while(fs.existsSync(path.join(folder,actual)))actual=stem+'-'+i+++ext;fs.renameSync(tmp,path.join(folder,actual));return {path:'references/'+actual,size,...assetKind(actual)}}catch(e){fs.rmSync(tmp,{force:true});throw e}
}
export function serveAsset(req,res,workspace,rel,download){
 let f;try{f=resolveAsset(workspace,rel)}catch{res.writeHead(404);return res.end('File not found')}
 const st=fs.statSync(f),{type,kind}=assetKind(f),size=st.size;
 const force=download||kind==='file';
 const headers={'Content-Type':force?'application/octet-stream':type,'Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer','Content-Security-Policy':"sandbox; default-src 'none'; style-src 'unsafe-inline'; img-src data:; media-src data:", 'Accept-Ranges':'bytes'};
 if(force)headers['Content-Disposition']="attachment; filename*=UTF-8''"+encodeURIComponent(path.basename(f));
 let start=0,end=size-1;const range=req.headers.range;if(range){let m=range.match(/^bytes=(\d*)-(\d*)$/);if(!m||(!m[1]&&!m[2])||size===0){res.writeHead(416,{'Content-Range':'bytes */'+size});return res.end()}if(!m[1])start=Math.max(0,size-Number(m[2]));else{start=Number(m[1]);end=m[2]?Math.min(end,Number(m[2])):end}if(start>end||start>=size){res.writeHead(416,{'Content-Range':'bytes */'+size});return res.end()}headers['Content-Range']='bytes '+start+'-'+end+'/'+size}
 headers['Content-Length']=size===0?0:end-start+1;res.writeHead(range?206:200,headers);if(req.method==='HEAD'||size===0)return res.end();fs.createReadStream(f,{start,end}).on('error',()=>res.destroy()).pipe(res);
}
