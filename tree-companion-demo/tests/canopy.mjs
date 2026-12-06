import {_electron as electron} from 'playwright';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
const root=path.resolve(import.meta.dirname,'..'),data=path.join(root,'.data','canopy-test-'+Date.now());
await fs.mkdir(data,{recursive:true});await fs.writeFile(path.join(data,'plant.json'),JSON.stringify({growth:8}));
const app=await electron.launch({args:[root],env:{...process.env,TREE_DEMO_DATA:data},timeout:60000});
try {
 let panel,overlay;
 for(let i=0;i<100;i++){panel=app.windows().find(p=>p.url().endsWith('index.html'));overlay=app.windows().find(p=>p.url().endsWith('desktop.html'));if(panel&&overlay)break;await new Promise(r=>setTimeout(r,100));}
 await panel.waitForFunction(()=>document.querySelector('#stage').textContent.includes('香樟'));
 const proof=await panel.evaluate(async()=>{
  const {drawDeviceCanopy}=await import('./canopy.js');
  const {drawPlant}=await import('./plant.js');
  const {deviceCanopyView}=await import('../shared/canopy-view.js');
  const scene={initialGrowth:9,status:'playing',startedAt:0,stopAt:null,edge:'bottom',durations:{grow:4800,breakout:2200,spread:6000,retreat:2200}};
  const c=Object.assign(document.createElement('canvas'),{width:480,height:480}),ctx=c.getContext('2d',{willReadFrequently:true});
  const contact=Object.assign(document.createElement('canvas'),{width:1440,height:520}),out=contact.getContext('2d');
  out.fillStyle='#faf9f2';out.fillRect(0,0,1440,520);
  const frames=[0,4000,8500].map((age,i)=>{
   drawDeviceCanopy(ctx,scene,0,age);out.drawImage(c,i*480,0);out.fillStyle='#607344';out.font='20px sans-serif';out.fillText(['正常大小起步','原来的树继续生长','树冠伸向投影 · 人坐在树下'][i],i*480+30,510);
   return {view:deviceCanopyView(scene,age),pixels:ctx.getImageData(0,0,480,480).data};
  });
  ctx.fillStyle='#faf9f2';ctx.fillRect(0,0,480,480);drawPlant(ctx,{x:240,y:365,size:350,growth:9,time:0});
  const normal=ctx.getImageData(0,0,480,480).data;
  const sameStart=normal.every((v,i)=>v===frames[0].pixels[i]);
  const skin=(pixels)=>{let count=0;for(let y=210;y<370;y++)for(let x=238;x<355;x++){const i=(y*480+x)*4;if(pixels[i]===250&&pixels[i+1]===205&&pixels[i+2]===184)count++;}return count;};
  const fixedBase=frames.every(f=>{for(let y=315;y<375;y++)for(let x=0;x<238;x++){const i=(y*480+x)*4;for(let k=0;k<4;k++)if(f.pixels[i+k]!==frames[0].pixels[i+k])return false;}return true;});
  const edgesFixed=['left','right'].every(edge=>{
   drawDeviceCanopy(ctx,{...scene,edge},7,8500);
   return ctx.getImageData(0,0,480,480).data.every((v,i)=>v===frames[2].pixels[i]);
  });
  return {sameStart,fixedBase,edgesFixed,skin:frames.map(f=>skin(f.pixels)),views:frames.map(f=>f.view),png:contact.toDataURL().split(',')[1]};
 });
 assert.ok(proof.sameStart,'Canopy first frame exactly matches normal size and tree stage');
 assert.deepEqual(proof.views.map(v=>v.level),[9,9,9],'Existing tree continues growing without restarting at a seedling');
 assert.equal(proof.skin[0],0);assert.ok(proof.skin[2]>200,'Enlarged seated person appears by the root');
 assert.ok(proof.fixedBase,'Root outline remains pixel-identical throughout growth');
 assert.ok(proof.edgesFixed,'Side outputs do not rotate or move the tree base');
 assert.deepEqual(proof.views.map(v=>v.rootY),[365,365,365]);
 await fs.writeFile(path.join(root,'test-results/canopy-companion-keyframes.png'),Buffer.from(proof.png,'base64'));
 await panel.locator('#canopy').click();
 await overlay.waitForFunction(()=>document.querySelector('#canopy-label').textContent.includes('小屏里'));
 await panel.locator('#device').screenshot({path:path.join(root,'test-results/canopy-sprout.png')});
 await overlay.waitForFunction(()=>document.querySelector('#canopy-label').textContent.includes('在树荫里'),null,{timeout:20000});
 await overlay.screenshot({path:path.join(root,'test-results/canopy-desktop.png'),omitBackground:true});
 await panel.locator('#device').screenshot({path:path.join(root,'test-results/canopy-device-root.png')});
 assert.equal(await overlay.locator('#pet').isVisible(),false);
 await overlay.locator('#canopy-exit').click();
 await overlay.waitForSelector('#canopy-ui',{state:'hidden'});
 const state=await overlay.evaluate(()=>window.tree.ready('desktop'));
 assert.equal(state.scene,null);assert.equal(state.growth,8);assert.equal(state.owner,'device');
 await app.evaluate(({BrowserWindow})=>BrowserWindow.getAllWindows().find(w=>w.webContents.getURL().endsWith('index.html')).show());
 await panel.locator('#canopy').click();
 await overlay.waitForSelector('#canopy-exit',{state:'visible'});
 await overlay.locator('#canopy-exit').click();
 await overlay.waitForSelector('#canopy-ui',{state:'hidden'});
 assert.equal((await overlay.evaluate(()=>window.tree.ready('desktop'))).growth,8);
 console.log(JSON.stringify({ok:true,checks:['正常树形与尺寸无缝起步','原稿人物留在树根旁','屏幕按钮可退出','早期取消后不继续播放','保留成长与原归属']}));
} finally {await app.close();}
