import {_electron as electron} from 'playwright';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
const root=path.resolve(import.meta.dirname,'..'),data=path.join(root,'.data','test-rest-'+Date.now());
await fs.mkdir(data,{recursive:true});await fs.writeFile(path.join(data,'plant.json'),JSON.stringify({growth:9,wellbeing:{foliage:.5,ignored:3}}));
const app=await electron.launch({args:[root],env:{...process.env,TREE_DEMO_DATA:data}});
const errors=[];
try{
 let panel,pet;for(let i=0;i<100;i++){panel=app.windows().find(p=>p.url().endsWith('index.html'));pet=app.windows().find(p=>p.url().endsWith('desktop.html'));if(panel&&pet)break;await new Promise(r=>setTimeout(r,100));}
 panel.on('pageerror',e=>errors.push(e.message));pet.on('pageerror',e=>errors.push(e.message));
 await panel.locator('#foliage-preview').waitFor();await panel.waitForFunction(()=>document.querySelector('#stage').textContent.includes('成树'));
 const before=await panel.evaluate(()=>window.tree.ready('device'));
 await panel.locator('[data-foliage-preview="ignore"]').click();await panel.waitForTimeout(1500);
 await panel.locator('[data-foliage-preview="ignore"]').click();await panel.waitForTimeout(1800);
 await panel.locator('.foliage-preview-panel').screenshot({path:path.join(root,'test-results/rest-leaf-loss.png')});
 const afterPreview=await panel.evaluate(()=>window.tree.ready('device'));assert.equal(afterPreview.growth,before.growth);assert.equal(afterPreview.wellbeing.foliage,before.wellbeing.foliage);
 await panel.locator('[data-foliage-preview="rest"]').click();await panel.waitForTimeout(1200);
 await panel.locator('.foliage-preview-panel').screenshot({path:path.join(root,'test-results/rest-leaf-return.png')});
 await panel.locator('[data-rest-action="rest-accept"]').click();
 assert.equal(await pet.locator('#rest-card').count(),0);
 await panel.waitForFunction(()=>document.querySelector('#rest-card h3').textContent.includes('新叶开始'));
 const accepted=await panel.evaluate(()=>window.tree.ready('device'));
 assert.equal(accepted.growth,10);assert.ok(accepted.wellbeing.foliage>.5);assert.equal(accepted.wellbeing.restMs,0);
 assert.equal(await panel.locator('[data-rest-action="rest-confirm"]').isDisabled(),true);
 await panel.locator('#rest-card').screenshot({path:path.join(root,'test-results/rest-invitation-accepted.png')});
 await panel.locator('[data-rest-action="rest-cancel"]').click();
 await panel.waitForFunction(()=>document.querySelector('[data-rest-action="rest-accept"]').hidden===false);
 const images=await panel.evaluate(async()=>{
  const {drawPlant}=await import('./plant.js');const c=document.createElement('canvas');c.width=1800;c.height=400;const ctx=c.getContext('2d');ctx.fillStyle='#faf9f2';ctx.fillRect(0,0,1800,400);
  const levels=[1,.94,.73,.4,.65,1],labels=['日常 · 枝叶舒展','第一次忽略 · 少量落叶','连续忽略 · 落叶增加','多次忽略 · 枝叶稀疏','接受并休息 · 逐渐长叶','每次休息 · 继续舒展'];
  for(let i=0;i<levels.length;i++){const tile=document.createElement('canvas');tile.width=480;tile.height=480;drawPlant(tile.getContext('2d'),{x:240,y:430,size:460,growth:9,time:0,wellbeing:{foliage:levels[i],ignored:i>0&&i<4?i:0}});ctx.drawImage(tile,i*300,15,300,300);ctx.font='16px sans-serif';ctx.fillStyle='#607344';ctx.textAlign='center';ctx.fillText(labels[i],i*300+150,355);}
  // The green stem of the seedling must never be mistaken for a falling leaf.
  let stem;
  for(const density of [1,.12]){const t=document.createElement('canvas');t.width=t.height=480;const x=t.getContext('2d');drawPlant(x,{x:240,y:425,size:480,growth:0,time:0,wellbeing:{foliage:density,ignored:0}});const bytes=Array.from(x.getImageData(0,400,480,25).data);if(stem&&JSON.stringify(bytes)!==JSON.stringify(stem))throw Error('Seedling stem changed with foliage');stem=bytes;}
  return c.toDataURL().split(',')[1];
 });
 await fs.writeFile(path.join(root,'test-results/rest-leaf-states.png'),Buffer.from(images,'base64'));
 assert.deepEqual(errors,[]);console.log(JSON.stringify({ok:true,checks:['preview is isolated','actual rest acceptance sprouts immediately','completed rest is not assumed','no desktop text card','cancel','six foliage intermediate states']}));
}finally{await app.close();}
