import {chromium} from 'playwright';
import fs from 'node:fs/promises';
import path from 'node:path';
import http from 'node:http';
import assert from 'node:assert/strict';
import {immersiveView,IMMERSIVE_CYCLE} from '../shared/canopy-immersive.js';
const root=path.resolve(import.meta.dirname,'..');
const out=path.resolve(root,'../output/immersive-canopy');
const scene={status:'playing',startedAt:0,immersiveAt:11900,stopAt:null,durations:{grow:4800,breakout:2200,spread:6000,retreat:2200}};
assert.equal(IMMERSIVE_CYCLE,30);
for(let seconds=0;seconds<180;seconds+=.05){const v=immersiveView(scene,11900+seconds*1000);assert.ok(Math.abs(v.weights.reduce((a,b)=>a+b,0)-1)<1e-9);assert.ok(v.night>=0&&v.night<=1)}
for(const boundary of [7.5,15,22.5,30,60]){
 const a=immersiveView(scene,11900+boundary*1000-.01),b=immersiveView(scene,11900+boundary*1000+.01);
 assert.ok(Math.abs(a.night-b.night)<.0001);a.weights.forEach((v,i)=>assert.ok(Math.abs(v-b.weights[i])<.0001));
}
assert.deepEqual(immersiveView({...scene,stopAt:21000},30000),immersiveView({...scene,stopAt:21000},60000));
const server=http.createServer(async(req,res)=>{try{const name=path.resolve(root,'.'+decodeURIComponent(new URL(req.url,'http://localhost').pathname));if(!name.startsWith(root+path.sep))throw Error();res.setHeader('Content-Type',({'.html':'text/html','.js':'text/javascript','.css':'text/css','.svg':'image/svg+xml'})[path.extname(name)]||'application/octet-stream');res.end(await fs.readFile(name))}catch{res.writeHead(404);res.end()}});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const browser=await chromium.launch({channel:'chrome',headless:true});
try{
 const page=await browser.newPage({viewport:{width:1280,height:720}}),errors=[];
 page.on('pageerror',e=>errors.push(e.message));
 await page.clock.install();
 await page.goto(`http://127.0.0.1:${server.address().port}/renderer/immersive-preview.html`);
 await page.waitForFunction(()=>document.querySelector('#label').textContent.includes('白昼'));
 const result=await page.evaluate(async()=>{
  const {CanopyRenderer,canopyReady}=await import('./canopy.js');const {immersiveReady}=await import('./canopy-immersive.js');await canopyReady;if(!await immersiveReady)throw Error('New art failed to load');
  const scene={status:'playing',startedAt:0,immersiveAt:11900,stopAt:null,durations:{grow:4800,breakout:2200,spread:6000,retreat:2200}},renderer=new CanopyRenderer();
  const c=document.createElement('canvas');c.width=1280;c.height=720;const ctx=c.getContext('2d',{willReadFrequently:true});
  const sheet=document.createElement('canvas');sheet.width=1280;sheet.height=4*390;const sc=sheet.getContext('2d');sc.fillStyle='#f5f2e9';sc.fillRect(0,0,sheet.width,sheet.height);
  const frames=[],names=['春 · 日间','春 · 星夜','夏 · 日间','夏 · 萤火','秋 · 落叶','秋 · 星夜','冬 · 雪','冬 · 星夜'];
  for(let i=0;i<8;i++){
   const seconds=Math.floor(i/2)*7.5+(i%2?4.75:2);ctx.clearRect(0,0,1280,720);renderer.draw(ctx,1280,720,scene,0,11900+seconds*1000);
   frames.push(c.toDataURL());sc.drawImage(c,(i%2)*640,Math.floor(i/2)*390,640,360);sc.fillStyle='#405044';sc.font='16px sans-serif';sc.fillText(names[i],(i%2)*640+18,Math.floor(i/2)*390+381);
  }
  // The reveal still lands exactly on the original art before the new layer begins.
  ctx.clearRect(0,0,1280,720);renderer.draw(ctx,1280,720,scene,0,11900);const before=ctx.getImageData(0,0,1280,720).data;
  const im=new Image();im.src='../assets/trees/camphor/canopy/final.svg';await im.decode();ctx.fillStyle='#fff';ctx.fillRect(0,0,1280,720);ctx.drawImage(im,0,0,1280,720);const after=ctx.getImageData(0,0,1280,720).data;let difference=0;for(let i=0;i<after.length;i++)if(before[i]!==after[i])difference++;
  let elapsed=performance.now();for(let i=0;i<120;i++)renderer.draw(ctx,1280,720,scene,i/60,30000+i*16.67);elapsed=performance.now()-elapsed;
  // Preserve cross-screen apple feedback within the immersive presentation.
  scene.play={count:3,serial:3,shakeAt:18000,fallAt:18000};renderer.draw(ctx,1280,720,scene,0,31000);
  return {frames,sheet:sheet.toDataURL(),difference,msPerFrame:elapsed/120};
 });
 assert.equal(result.difference,0,'The original full canopy remains the exact reveal endpoint');
 await fs.mkdir(out,{recursive:true});await fs.writeFile(path.join(out,'四季体验总览.png'),Buffer.from(result.sheet.split(',')[1],'base64'));
 for(let i=0;i<result.frames.length;i++)await fs.writeFile(path.join(out,`frame-${i}.png`),Buffer.from(result.frames[i].split(',')[1],'base64'));
 await page.mouse.move(640,650);await page.click('[data-season="3"]');await page.waitForFunction(()=>document.querySelector('#label').textContent.startsWith('冬'));
 await page.click('#night');await page.waitForFunction(()=>document.querySelector('#label').textContent.includes('星夜'));
 await page.click('#pause');await page.waitForFunction(()=>document.querySelector('#pause').textContent==='继续');await page.click('#pause');
 await page.clock.runFor(5000);
 await page.waitForFunction(()=>document.querySelector('#label').textContent==='已结束');
 assert.ok(await page.evaluate(()=>{const c=document.querySelector('canvas'),p=c.getContext('2d').getImageData(0,0,c.width,c.height).data;return p.every((v,i)=>i%4===3||v===0)}),'Ends on black, without desktop or automatic replay');
 await page.clock.runFor(1000);assert.equal(await page.locator('#label').textContent(),'已结束');
 assert.deepEqual(errors,[]);console.log(JSON.stringify({ok:true,cycleSeconds:IMMERSIVE_CYCLE,checks:['continuous season transitions','exit freezes environment','original reveal endpoint unchanged','all eight day/night frames','season/night/pause controls','ends on black and stays black','no browser errors'],msPerFrame:result.msPerFrame}));
}finally{await browser.close();await new Promise(r=>server.close(r))}
