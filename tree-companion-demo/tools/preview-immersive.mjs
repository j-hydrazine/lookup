import http from 'node:http';
import fs from 'node:fs/promises';
import path from 'node:path';
import {execFile} from 'node:child_process';
const root=path.resolve(import.meta.dirname,'..');
const server=http.createServer(async(req,res)=>{
 try{
  const name=path.resolve(root,'.'+decodeURIComponent(new URL(req.url,'http://localhost').pathname));
  if(!name.startsWith(root+path.sep))throw Error();
  res.setHeader('Content-Type',({'.html':'text/html','.js':'text/javascript','.css':'text/css','.svg':'image/svg+xml'})[path.extname(name)]||'application/octet-stream');
  res.end(await fs.readFile(name));
 }catch{res.writeHead(404);res.end()}
});
server.listen(0,'127.0.0.1',()=>{const url=`http://127.0.0.1:${server.address().port}/renderer/immersive-preview.html`;console.log('四季体验：'+url+'\n播放 30 秒后保持黑屏。关闭此终端即可停止预览服务。');execFile('/usr/bin/open',[url]);});
