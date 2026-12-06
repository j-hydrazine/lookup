import {_electron as electron} from 'playwright';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
const root=path.resolve(import.meta.dirname,'..'),data=path.join(root,'.data','test-ground-'+Date.now());
await fs.mkdir(data,{recursive:true});
const app=await electron.launch({args:[root],env:{...process.env,TREE_DEMO_DATA:data}});
try{
 let page;for(let i=0;i<100;i++){page=app.windows().find(p=>p.url().endsWith('index.html'));if(page)break;await new Promise(r=>setTimeout(r,100));}
 await page.waitForFunction(()=>document.querySelector('#stage').textContent.includes('香樟'));
 const result=await page.evaluate(async()=>{
  const {drawPlant,drawGroundLeaves,resetFoliage}=await import('./plant.js');
  const c=document.createElement('canvas');c.width=c.height=480;
  const ctx=c.getContext('2d',{willReadFrequently:true});
  const frame=(time,density=.73,growth=9,x=240)=>{ctx.clearRect(0,0,480,480);drawPlant(ctx,{x,y:390,size:400,growth,time,wellbeing:{foliage:density,ignored:2}});return c.toDataURL();};
  frame(0,1);frame(.1,.73);
  // Check actual draw calls: no fall or partial canopy is made translucent.
  const alpha=[],draw=ctx.drawImage.bind(ctx);ctx.drawImage=(...args)=>{alpha.push(ctx.globalAlpha);draw(...args);};
  const falling=frame(1);ctx.drawImage=draw;
  const settled=frame(15),ground=Array.from(ctx.getImageData(0,396,480,60).data);
  frame(600);const later=Array.from(ctx.getImageData(0,396,480,60).data);
  frame(620,1,12,340);const grown=Array.from(ctx.getImageData(0,410,480,46).data);
  ctx.clearRect(0,0,480,480);drawGroundLeaves(ctx,630);const alone=Array.from(ctx.getImageData(0,410,480,46).data),groundOnly=c.toDataURL();
  const present=alone.filter((v,i)=>i%4===3&&v>0).length;
  resetFoliage(ctx);ctx.clearRect(0,0,480,480);drawGroundLeaves(ctx,640);
  const cleared=ctx.getImageData(0,0,480,480).data.every(v=>v===0);
  // Same canvas identity gets its settled leaves back after renderer reload/cache rehydration.
  const persistent=document.createElement('canvas');persistent.id='world';persistent.width=persistent.height=480;const p=persistent.getContext('2d');resetFoliage(p);
  const paint=(context,time,density)=>drawPlant(context,{x:240,y:390,size:400,growth:9,time,wellbeing:{foliage:density,ignored:2}});
  paint(p,0,1);paint(p,.1,.73);p.clearRect(0,0,480,480);drawGroundLeaves(p,15);
  const saved=Array.from(p.getImageData(0,0,480,480).data);
  const restored=document.createElement('canvas');restored.id='world';restored.width=restored.height=480;const r=restored.getContext('2d');drawGroundLeaves(r,0);
  const reloaded=Array.from(r.getImageData(0,0,480,480).data);resetFoliage(r);
  return {falling,settled,groundOnly,opaque:alpha.every(v=>v===1),stationary:JSON.stringify(ground)===JSON.stringify(later),retained:JSON.stringify(grown)===JSON.stringify(alone),present,cleared,persisted:JSON.stringify(saved)===JSON.stringify(reloaded)};
 });
 assert.ok(result.opaque,'Leaves stay fully opaque');assert.ok(result.stationary,'Landed leaves stay still after ten minutes');assert.ok(result.retained,'Recovery, stage changes and dragging keep the ground pile');assert.ok(result.present>20,'Ground pile remains while tree is absent');assert.ok(result.cleared,'Explicit reset clears ground');assert.ok(result.persisted,'Ground pile survives a new renderer context');
 for(const key of ['falling','settled','groundOnly'])await fs.writeFile(path.join(root,`test-results/leaves-${key}.png`),Buffer.from(result[key].split(',')[1],'base64'));
 console.log(JSON.stringify({ok:true,checks:['no fading','stable landing','persistent ground pile','independent of sway and dragging','retained through recovery/stage change','restored cache','explicit reset']}));
}finally{await app.close();}
