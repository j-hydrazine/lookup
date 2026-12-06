import {_electron as electron} from 'playwright';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import {shape} from '../shared/shape.js';
import {treePolygons,treeStage} from '../shared/tree-art.js';
const root=path.resolve(import.meta.dirname,'..');
assert.deepEqual(Array.from({length:13},(_,i)=>treeStage(i).id),
 ['seedling','seedling','seedling','sapling','sapling','sapling','young','young','young','mature','mature','mature','flowering']);
// Ensure export triangulation preserves contour area across every growth level.
const polygonArea=points=>Math.abs(points.reduce((sum,p,i)=>{const q=points[(i+1)%points.length];return sum+p[0]*q[1]-q[0]*p[1];},0))/2;
for(let level=0;level<=12;level++){
 const expected=treePolygons(level).reduce((sum,p)=>sum+polygonArea(p.points),0);
 const actual=shape(level).reduce((sum,t)=>sum+polygonArea([[t[0]/100,t[1]/100],[t[2]/100,t[3]/100],[t[4]/100,t[5]/100]]),0);
 assert.ok(Math.abs(actual-expected)/expected<.003,`Triangle area at growth ${level}`);
}
const data=path.join(root,'.data','test-art-'+Date.now());
await fs.mkdir(data,{recursive:true});await fs.writeFile(path.join(data,'plant.json'),JSON.stringify({growth:12,owner:'device'}));
const app=await electron.launch({args:[root],env:{...process.env,TREE_DEMO_DATA:data},timeout:60000});
try{
 let pages=[];for(let i=0;i<60;i++){pages=app.windows();if(pages.length===2)break;await new Promise(r=>setTimeout(r,100));}
 const panel=pages.find(p=>p.url().endsWith('index.html')),pet=pages.find(p=>p.url().endsWith('desktop.html'));
 await panel.waitForSelector('#travel');
 await panel.waitForFunction(()=>document.querySelector('#stage').textContent==='香樟 · 开花');
 await panel.locator('#device').screenshot({path:path.join(root,'test-results/camphor-preview.png')});
 const renders=await panel.evaluate(async()=>{
  const {drawPlant}=await import('./plant.js');
  const output=[];
  for(const growth of [0,3,6,9,12]){
   const c=document.createElement('canvas');c.width=480;c.height=480;
   const context=c.getContext('2d');drawPlant(context,{x:240,y:420,size:480,growth,time:0});
   const pixels=context.getImageData(0,0,480,480).data;
   let colored=0,white=0,yellow=0,bottom=0;
   for(let i=0;i<pixels.length;i+=4)if(pixels[i+3]){
    colored++;bottom=Math.max(bottom,Math.floor(i/4/480));
    // Canvas premultiplied-alpha rounding may yield white at alpha=1 (invisible fringe).
    if(pixels[i+3]>16&&pixels[i]>248&&pixels[i+1]>248&&pixels[i+2]>248)white++;
    if(pixels[i]>225&&pixels[i+1]>225&&pixels[i+2]<80)yellow++;
   }
   output.push({growth,colored,white,yellow,bottom,corner:context.getImageData(0,0,1,1).data[3],image:c.toDataURL()});
  }return output;
 });
 for(const render of renders){
  assert.equal(render.corner,0,'Transparent artboard');
  assert.equal(render.white,0,'No white matte inside foliage');
  assert.ok(Math.abs(render.bottom-420)<=1,'All stages share the root baseline');
 }
 for(let i=1;i<renders.length;i++)assert.ok(renders[i].colored>renders[i-1].colored,'New stage grows');
 assert.equal(renders[3].yellow,0);assert.ok(renders[4].yellow>200,'Flower overlay is retained');
 for(const render of renders)await fs.writeFile(path.join(root,`test-results/camphor-stage-${render.growth}.png`),Buffer.from(render.image.split(',')[1],'base64'));
 // A reviewable contact sheet, rendered by the same Canvas code used in the app.
 await panel.evaluate(async renders=>{
  const c=document.createElement('canvas');c.id='art-contact';c.width=1500;c.height=370;c.style.cssText='position:fixed;inset:0;z-index:99999;width:1500px;height:370px';
  document.body.appendChild(c);const ctx=c.getContext('2d');ctx.fillStyle='#faf9f2';ctx.fillRect(0,0,1500,370);
  for(let i=0;i<renders.length;i++){
   const img=new Image();img.src=renders[i].image;await img.decode();ctx.drawImage(img,i*300,20,300,300);
   ctx.fillStyle='#53613e';ctx.font='18px sans-serif';ctx.textAlign='center';ctx.fillText(['苗 · 0–2','抽条 · 3–5','幼树 · 6–8','成树 · 9–11','开花 · 12'][i],i*300+150,345);
  }
 },renders);
 await fs.writeFile(path.join(root,'test-results/camphor-stages.png'),Buffer.from((await panel.locator('#art-contact').evaluate(c=>c.toDataURL())).split(',')[1],'base64'));
 await panel.locator('#art-contact').evaluate(c=>c.remove());
 await panel.locator('#travel').click();await pet.waitForSelector('#pet',{state:'visible'});await panel.waitForFunction(()=>document.querySelector('#headline').textContent.includes('已经来到'));
 await pet.locator('#pet').screenshot({path:path.join(root,'test-results/camphor-desktop.png'),omitBackground:true});
 await panel.locator('#travel').click();await panel.waitForFunction(()=>document.querySelector('#headline').textContent.includes('准备去'));
 console.log(JSON.stringify({ok:true,checks:['13-level native geometry','five supplied stages','no white matte','aligned roots','flower overlay','transparent desktop','travel and return'],renders:renders.map(({image,...stats})=>stats)}));
}finally{await app.close();}
