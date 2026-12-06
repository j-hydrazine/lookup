import {_electron as electron} from 'playwright';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import {BIRD_DURATION} from '../shared/rest-view.js';
const root=path.resolve(import.meta.dirname,'..'),data=path.join(root,'.data','test-rest-cross-screen-'+Date.now()),out=path.join(root,'test-results');
await fs.mkdir(data,{recursive:true});await fs.mkdir(out,{recursive:true});
await fs.writeFile(path.join(data,'plant.json'),JSON.stringify({growth:9,wellbeing:{foliage:.7,ignored:1}}));
const app=await electron.launch({args:[root],env:{...process.env,TREE_DEMO_DATA:data}}),errors=[],checks=[];
app.on('window',p=>p.on('pageerror',e=>{errors.push(e.message);console.error(e.message);}));
const trigger=()=>app.evaluate((_electron,root)=>{
 const require=process.getBuiltinModule('module').createRequire(root+'/package.json');
 const {Wellbeing}=require(root+'/shared/wellbeing.cjs'),tick=Wellbeing.prototype.tick;
 Wellbeing.prototype.tick=function(...args){Wellbeing.prototype.tick=tick;this.invite();return tick.apply(this,args);};
},root);
try{
 let panel,desktop;for(let i=0;i<100;i++){panel=app.windows().find(p=>p.url().endsWith('index.html'));desktop=app.windows().find(p=>p.url().endsWith('desktop.html'));if(panel&&desktop)break;await new Promise(r=>setTimeout(r,100));}
 assert.ok(panel);assert.ok(desktop);
 await panel.waitForFunction(()=>window.tree&&document.querySelector('#rest-preview-device'));
 await panel.evaluate(async()=>{window.testTreeState=await window.tree.ready('device');window.tree.onState(s=>{window.testTreeState=s;});});
 const getState=()=>panel.evaluate(()=>window.tree.ready('device'));
 const before=await getState();
 await panel.locator('#rest-preview [data-rest-preview="invite"]').click();await panel.locator('#rest-preview-tree-hit').waitFor({state:'visible'});
 for(const edge of ['right','bottom','left']){
  await panel.locator('#rest-preview-edge').selectOption(edge);await panel.locator('#rest-preview-tree-hit').waitFor({state:'visible'});
  assert.equal(await panel.locator('#rest-preview').getAttribute('data-edge'),edge);
 }
 const after=await getState();assert.equal(after.growth,before.growth);assert.equal(after.wellbeing.phase,before.wellbeing.phase);assert.equal(after.wellbeing.foliage,before.wellbeing.foliage);
 checks.push('three directions and isolated preview');
 await app.evaluate(async({BrowserWindow},root)=>{const win=new BrowserWindow({width:1220,height:1100,show:false,webPreferences:{backgroundThrottling:false}});await win.loadFile(root+'/renderer/rest-preview.html');},root);
 const preview=app.windows().find(p=>p.url().endsWith('rest-preview.html'));
 await preview.locator('[data-rest-preview="invite"]').click();await preview.locator('#rest-preview-tree-hit').waitFor({state:'visible'});
 assert.equal(await preview.locator('.rest-preview-invite,.rest-preview-note').count(),0);
 await preview.locator('#rest-preview').screenshot({path:path.join(out,'rest-bird-leaves.png')});
 await preview.locator('#rest-preview-tree-hit').click();await preview.waitForTimeout(150);
 assert.equal(await preview.locator('#rest-preview').getAttribute('data-phase'),'inviting');
 await preview.locator('#rest-preview-tree-hit').dblclick();
 await preview.waitForFunction(()=>document.querySelector('#rest-preview').dataset.phase==='bird-home');
 await preview.waitForTimeout(450);
 await preview.locator('#rest-preview').screenshot({path:path.join(out,'rest-bird-home.png')});
 await preview.waitForFunction(()=>document.querySelector('#rest-preview').dataset.phase==='projection');
 await preview.waitForTimeout(14000);
 await preview.locator('#rest-preview').screenshot({path:path.join(out,'rest-bird-projection.png')});
 checks.push('no on-screen text or buttons, single click does nothing, bird arrives before canopy');
 await trigger();await desktop.locator('#rest-tree-hit').waitFor({state:'visible'});
 assert.equal(await desktop.locator('#rest-card').count(),0);
 const serial=(await getState()).wellbeing.serial;
 await desktop.locator('#rest-tree-hit').dblclick();
 await panel.evaluate(serial=>Promise.all([window.tree.action('rest-bird',serial),window.tree.action('rest-bird',serial)]),serial);
 let accepted=await getState();assert.equal(accepted.growth,10);assert.equal(accepted.wellbeing.restMs,0);assert.ok(accepted.restJourney);assert.equal(accepted.scene,null);
 await panel.waitForTimeout(BIRD_DURATION+300);accepted=await getState();assert.equal(accepted.restJourney,null);assert.equal(accepted.scene,null);
 assert.ok(accepted.log[0].text.includes('请连接小屏后继续播放树木生长动画'));
 checks.push('double-click deduplicated, no fabricated rest, no fullscreen fallback without projector');
 await panel.evaluate(()=>window.tree.action('rest-cancel'));
 const displays=await app.evaluate(({screen})=>({all:screen.getAllDisplays(),primary:screen.getPrimaryDisplay()}));
 const realTarget=displays.all.find(d=>d.id!==displays.primary.id&&!d.internal&&d.label==='LONTIUM')||displays.all.find(d=>d.id!==displays.primary.id&&!d.internal);
 let target=realTarget;
 if(!target){
  // Simulate only this isolated process's display inventory. The OS display
  // configuration and the user's saved projection selection are untouched.
  target=await app.evaluate(({screen})=>{
   const primary=screen.getPrimaryDisplay(),bounds={x:primary.bounds.x+primary.bounds.width+40,y:primary.bounds.y,width:640,height:360};
   const fake={...primary,id:99001,label:'测试投影',internal:false,bounds,workArea:bounds,scaleFactor:1};
   const original=screen.getAllDisplays.bind(screen);screen.getAllDisplays=()=>[...original(),fake];screen.emit('display-added',{},fake);return fake;
  });
 }
 if(target){
  await panel.selectOption('#projection-display',String(target.id));await panel.waitForFunction(()=>window.testTreeState.projection.ready);
  await trigger();await desktop.locator('#rest-tree-hit').waitFor({state:'visible'});await desktop.locator('#rest-tree-hit').dblclick();
  await panel.waitForTimeout(1700);assert.ok((await getState()).restJourney);assert.equal((await getState()).scene,null);
  await panel.waitForFunction(()=>window.testTreeState.scene?.status==='playing');assert.equal((await getState()).scene.output,'projection');
  const projection=app.windows().find(p=>p.url().endsWith('projection.html'));assert.ok(projection);
  await panel.waitForFunction(()=>window.testTreeState.scene&&Date.now()-window.testTreeState.scene.startedAt>13500,null,{timeout:20000});
  const lit=await projection.evaluate(()=>{const c=document.querySelector('canvas'),p=c.getContext('2d').getImageData(0,0,c.width,c.height).data;let n=0;for(let i=0;i<p.length;i+=4)if(p[i]+p[i+1]+p[i+2]>0)n++;return n;});assert.ok(lit>10000);
  await projection.screenshot({path:path.join(out,realTarget?'rest-bird-real-projection.png':'rest-bird-test-projection.png')});
  await panel.evaluate(()=>window.tree.action('canopy-stop'));await panel.waitForFunction(()=>!window.testTreeState.scene);
  checks.push((realTarget?'real extended projector':'simulated projection output')+' starts only after bird lands, then returns to standby');
 }
 await panel.evaluate(()=>window.tree.action('rest-cancel'));
 await trigger();await desktop.locator('#rest-tree-hit').waitFor({state:'visible'});await desktop.locator('#rest-tree-hit').dblclick();
 await panel.evaluate(()=>window.tree.action('rest-cancel'));await panel.waitForTimeout(BIRD_DURATION+300);
 const canceled=await getState();assert.equal(canceled.restJourney,null);assert.equal(canceled.scene,null);assert.equal(canceled.wellbeing.phase,'observing');
 checks.push('cancellation prevents delayed projection');
 assert.deepEqual(errors,[]);
 const result={ok:true,checks,projector:realTarget?{id:realTarget.id,label:realTarget.label}:null,simulatedProjector:!realTarget,hardware:false};
 await fs.writeFile(path.join(out,'rest-bird-verification.json'),JSON.stringify(result,null,2));console.log(JSON.stringify(result));
}finally{await app.close();}
