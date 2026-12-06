import {chromium} from 'playwright';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
const root=path.resolve(import.meta.dirname,'..'),out=path.join(root,'test-results');
const browser=await chromium.launch({channel:'chrome',headless:true});
try{
 const page=await browser.newPage({viewport:{width:1300,height:1000}}),errors=[];
 page.on('pageerror',e=>{errors.push(e.message);console.error('PAGE ERROR:',e.message);});
 await page.route('http://tree-preview.local/**',async route=>{
  const file=path.resolve(root,'.'+decodeURIComponent(new URL(route.request().url()).pathname));
  if(!file.startsWith(root+'/'))return route.fulfill({status:403});
  try{await route.fulfill({path:file,contentType:file.endsWith('.js')?'text/javascript':file.endsWith('.css')?'text/css':file.endsWith('.svg')?'image/svg+xml':file.endsWith('.png')?'image/png':'text/html'});}catch{await route.fulfill({status:404});}
 });
 await page.goto('http://tree-preview.local/renderer/rest-preview.html');await page.waitForFunction(()=>document.querySelector('#rest-preview').dataset.phase==='idle');await page.clock.install();
 await page.locator('[data-rest-preview=invite]').click();await page.clock.fastForward(5000);
 await page.locator('#rest-preview-tree-hit').dblclick();await page.clock.fastForward(6000);await page.clock.fastForward(13000);
 const device=page.locator('#rest-preview-device'),box=await device.boundingBox();
 const tap=()=>device.click({position:{x:box.width/2,y:box.height*.42}});
 const responsePixels=()=>device.evaluate(c=>{
  const d=c.getContext('2d').getImageData(180,140,120,80).data;
  let n=0;for(let i=0;i<d.length;i+=4)if(d[i]<230&&d[i+1]-d[i]>3&&d[i]-d[i+2]>15)n++;
  return n;
 });
 const beforeTap=await responsePixels();
 const promptInk=()=>device.evaluate(c=>{
  const d=c.getContext('2d').getImageData(250,120,200,105).data;let n=0;
  for(let i=0;i<d.length;i+=4)if(d[i]<40&&d[i+1]>=30&&d[i+1]<55&&d[i+2]>=45&&d[i+2]<80)n++;
  return n;
 });
 assert.ok(await promptInk()>100,'touch prompt visible after projection reveal');
 await device.screenshot({path:path.join(out,'canopy-touch-prompt.png')});
 await device.click({position:{x:310*box.width/480,y:150*box.height/480}});
 await page.clock.runFor(30);assert.equal(await page.locator('#rest-preview').getAttribute('data-canopy-taps'),'1');
 assert.equal(await promptInk(),0,'clicking prompt itself dismisses it and counts as a tree tap');
 assert.notDeepEqual(await responsePixels(),beforeTap,'small screen visibly responds to first tap');
 await page.clock.runFor(80);await device.screenshot({path:path.join(out,'canopy-tap-feedback.png')});
 await page.clock.runFor(600);assert.deepEqual(await responsePixels(),beforeTap,'response settles back to the same tree');
 await tap();await tap();await page.clock.runFor(30);assert.equal(await page.locator('#rest-preview').getAttribute('data-canopy-taps'),'3');
 await page.clock.runFor(700);await tap();await page.clock.runFor(30);assert.equal(await page.locator('#rest-preview').getAttribute('data-canopy-taps'),'3');
 assert.notDeepEqual(await responsePixels(),beforeTap,'locked apple still acknowledges touch');
 await page.clock.fastForward(7000);await tap();await page.clock.runFor(30);assert.equal(await page.locator('#rest-preview').getAttribute('data-canopy-taps'),'1');
 const images=await page.evaluate(async()=>{
  const {CanopyRenderer,drawDeviceCanopy}=await import('./canopy.js');const renderer=new CanopyRenderer();
  const scene={id:5,initialGrowth:9,status:'playing',startedAt:0,stopAt:null,durations:{grow:4800,breakout:2200,spread:6000,retreat:2200}};
  const guidance=document.createElement('canvas');guidance.width=1280;guidance.height=720;const gc=guidance.getContext('2d');
  scene.play={serial:3,count:3,tapAt:13500,fallAt:15100};renderer.draw(gc,1280,720,scene,0,16850);
  const guidanceImage=guidance.toDataURL();scene.play=null;
  const lookUp=document.createElement('canvas');lookUp.width=lookUp.height=480;drawDeviceCanopy(lookUp.getContext('2d'),scene,0,4000,{});
  const lookUpImage=lookUp.toDataURL();
  const sheet=document.createElement('canvas');sheet.width=1600;sheet.height=640;const s=sheet.getContext('2d');s.fillStyle='#f0f1e8';s.fillRect(0,0,1600,640);
  scene.play={serial:1,count:1,tapAt:0,fallAt:null};
  const base=document.createElement('canvas');base.width=base.height=480;drawDeviceCanopy(base.getContext('2d'),scene,0,14000,{});const idle=base.toDataURL();
  const phases=[{label:'01 叶片左右扭动',now:14000,play:{serial:1,count:1,tapAt:13880,fallAt:null}},{label:'02 暗红小影缓慢落下',now:14850,play:{serial:3,count:3,tapAt:13500,fallAt:14100}},{label:'03 苹果轻敲头顶',now:17700,play:{serial:3,count:3,tapAt:13500,fallAt:14100}},{label:'04 弹落，再安静下来',now:18500,play:{serial:3,count:3,tapAt:13500,fallAt:14100}}];
  for(const [i,p]of phases.entries()){
   scene.play=p.play;const projection=document.createElement('canvas');projection.width=960;projection.height=540;renderer.draw(projection.getContext('2d'),960,540,scene,0,p.now);
   const device=document.createElement('canvas');device.width=device.height=480;drawDeviceCanopy(device.getContext('2d'),scene,0,p.now,{});
   s.drawImage(projection,i*400+10,45,380,214);s.drawImage(device,i*400+60,285,280,280);
   s.fillStyle='#52623a';s.font='18px sans-serif';s.textAlign='center';s.fillText(p.label,i*400+200,27);
  }
  s.fillText('程序实绘关键帧 · 落果后引导看小屏 · 人物保持原位置',800,613);
  scene.play={serial:3,count:3,tapAt:13500,fallAt:14100};const after=document.createElement('canvas');after.width=after.height=480;drawDeviceCanopy(after.getContext('2d'),scene,0,20000,{});
  const originalPixels=base.getContext('2d').getImageData(0,0,480,420).data,restoredPixels=after.getContext('2d').getImageData(0,0,480,420).data;
  return {guidanceImage,lookUpImage,sheet:sheet.toDataURL(),idle,unchanged:originalPixels.every((v,i)=>v===restoredPixels[i])};
 });
 assert.equal(images.unchanged,true,'original person and trunk exactly restored after impact');
 await fs.writeFile(path.join(out,'canopy-apple-keyframes.png'),Buffer.from(images.sheet.split(',')[1],'base64'));
 await fs.writeFile(path.join(out,'canopy-apple-idle.png'),Buffer.from(images.idle.split(',')[1],'base64'));
 await fs.writeFile(path.join(out,'canopy-look-down.png'),Buffer.from(images.guidanceImage.split(',')[1],'base64'));
 await fs.writeFile(path.join(out,'canopy-look-up.png'),Buffer.from(images.lookUpImage.split(',')[1],'base64'));
 assert.equal(await page.locator('#rest-preview').getAttribute('data-immersive'),'ready');
 await device.click({position:{x:133*box.width/480,y:444*box.height/480}});await page.clock.runFor(30);
 assert.equal(await page.locator('#rest-preview').getAttribute('data-immersive'),'playing');
 await page.clock.fastForward(31000);await page.clock.runFor(30);
 assert.equal(await page.locator('#rest-preview').getAttribute('data-phase'),'idle');
 assert.equal(await page.evaluate(()=>{const c=document.querySelector('#rest-preview-projection'),d=c.getContext('2d').getImageData(0,0,c.width,c.height).data;return d.every((v,i)=>i%4===3||v===0)}),true);
 await page.locator('[data-rest-preview=reset]').click();await page.clock.fastForward(6000);
 assert.equal(await page.locator('#rest-preview').getAttribute('data-phase'),'idle');assert.deepEqual(errors,[]);
 console.log(JSON.stringify({ok:true,checks:['real clicks through invitation and canopy','three taps and overlap lock','repeat cycle','cancel','unchanged resting person','rest button after apple','30-second playback ends black'],image:path.join(out,'canopy-apple-keyframes.png')}));
}finally{await browser.close();}
