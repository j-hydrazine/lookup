import {_electron as electron} from 'playwright';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
const root=path.resolve(import.meta.dirname,'..'),data=path.join(root,'.data','projection-test-'+Date.now());
await fs.mkdir(data,{recursive:true});await fs.writeFile(path.join(data,'plant.json'),JSON.stringify({growth:8}));
const launch=()=>electron.launch({args:[root],env:{...process.env,TREE_DEMO_DATA:data},timeout:60000});
let app=await launch();
const errors=[];
app.on('window',p=>p.on('pageerror',e=>errors.push(e.message)));
async function pages(){
 let panel,overlay;
 for(let i=0;i<100;i++){
  panel=app.windows().find(p=>p.url().endsWith('index.html'));overlay=app.windows().find(p=>p.url().endsWith('desktop.html'));
  if(panel&&overlay)break;await new Promise(r=>setTimeout(r,100));
 }
 await panel.waitForSelector('#projection-display');
 await panel.evaluate(async()=>{window.tree.onState(s=>{window.testTreeState=s;});window.testTreeState=await window.tree.ready('device');});
 return {panel,overlay};
}
async function state(panel){return panel.evaluate(()=>window.tree.ready('device'));}
async function ready(panel){await panel.waitForFunction(()=>Boolean(window.testTreeState?.projection.ready));}
async function projectionPage(){
 for(let i=0;i<100;i++){
  const page=app.windows().find(p=>p.url().endsWith('projection.html'));
  if(page)return page;
  await new Promise(r=>setTimeout(r,50));
 }
 throw new Error('Projection page did not become available');
}
const checks=[];
try{
 let {panel,overlay}=await pages();
 const displays=await app.evaluate(({screen})=>({all:screen.getAllDisplays(),primary:screen.getPrimaryDisplay()}));
 const target=displays.all.find(d=>d.id!==displays.primary.id&&!d.internal&&d.label==='LONTIUM')||displays.all.find(d=>d.id!==displays.primary.id&&!d.internal);
 assert.ok(target,'This integration test requires a real extended external display.');
 await panel.selectOption('#projection-display',String(target.id));await ready(panel);
 let projection=await projectionPage();
 for(const p of [panel,overlay,projection])p.on('pageerror',e=>errors.push(e.message));
 const bounds=await app.evaluate(({BrowserWindow})=>BrowserWindow.getAllWindows().find(w=>w.webContents.getURL().endsWith('projection.html')).getBounds());
 assert.deepEqual(bounds,target.bounds);
 const sample=()=>projection.evaluate(()=>{
  const canvas=document.querySelector('canvas'),pixels=canvas.getContext('2d').getImageData(0,0,canvas.width,canvas.height).data;
  let lit=0;for(let i=0;i<pixels.length;i+=4)if(pixels[i]+pixels[i+1]+pixels[i+2]>0)lit++;
  return lit;
 });
 await projection.waitForFunction(()=>document.querySelector('canvas').width>0);
 assert.equal(await sample(),0);checks.push('真实扩展屏窗口位置与黑底待机');
 await panel.click('#projection-play');
 await panel.waitForFunction(()=>{const s=window.testTreeState;return s.scene?.status==='playing'&&Date.now()-s.scene.startedAt>13500;},null,{timeout:20000});
 await projection.screenshot({path:path.join(root,'test-results/projection-canopy.png')});
 assert.ok(await sample()>target.bounds.width*target.bounds.height*.5,JSON.stringify({lit:await sample(),errors,state:await state(panel),canvas:await projection.evaluate(()=>({width:innerWidth,height:innerHeight,hidden:document.hidden,dataset:{...document.querySelector('canvas').dataset},size:[document.querySelector('canvas').width,document.querySelector('canvas').height]}))}));
 assert.equal((await state(panel)).scene.output,'projection');
 assert.equal(await overlay.locator('#canopy-ui').isVisible(),false);
 assert.equal(await overlay.evaluate(()=>{
  const c=document.querySelector('canvas'),p=c.getContext('2d').getImageData(0,0,c.width,c.height).data;
  for(let i=3;i<p.length;i+=4)if(p[i])return false;return true;
 }),true);
 await projection.screenshot({path:path.join(root,'test-results/projection-canopy.png')});
 await panel.screenshot({path:path.join(root,'test-results/projection-panel.png')});
 checks.push('真实 HDMI 树冠展开，电脑桌面不被覆盖');
 await panel.click('#projection-play');
 await panel.waitForFunction(()=>!window.testTreeState.scene);
 await projection.waitForTimeout(100);assert.equal(await sample(),0);
 assert.equal((await state(panel)).growth,8);checks.push('收起回到黑底并保留成长');
 // Simulate display events without modifying the user's OS display settings.
 await panel.click('#projection-play');
 await app.evaluate(({screen})=>{
  global.__projectionOriginalDisplays=screen.getAllDisplays.bind(screen);
  screen.getAllDisplays=()=>[screen.getPrimaryDisplay()];screen.emit('display-removed',{},{});
 });
 assert.equal((await state(panel)).scene,null);assert.equal((await state(panel)).projection.connected,false);
 assert.equal(await app.evaluate(({BrowserWindow})=>BrowserWindow.getAllWindows().some(w=>w.webContents.getURL().endsWith('projection.html'))),false);
 await panel.evaluate(()=>window.tree.action('canopy'));assert.equal((await state(panel)).scene,null);
 checks.push('模拟拔线立即停止且不会回退覆盖电脑屏幕');
 await app.evaluate(({screen})=>{screen.getAllDisplays=global.__projectionOriginalDisplays;screen.emit('display-added',{},{});});
 await ready(panel);assert.equal((await state(panel)).scene,null);checks.push('模拟重连恢复黑底待机');
 await panel.click('#projection-play');
 projection=await projectionPage();
 await app.evaluate(({BrowserWindow})=>BrowserWindow.getAllWindows().find(w=>w.webContents.getURL().endsWith('projection.html')).webContents.forcefullyCrashRenderer());
 await panel.waitForFunction(()=>!window.testTreeState.scene);
 await ready(panel);checks.push('投影渲染进程故障结束场景并恢复待机');
 const stored=JSON.parse(await fs.readFile(path.join(data,'projection.json'),'utf8'));assert.equal(stored.id,target.id);
 await app.close();app=await launch();({panel,overlay}=await pages());await ready(panel);
 assert.equal((await state(panel)).projection.displayId,target.id);assert.equal((await state(panel)).scene,null);
 checks.push('重启记住投影屏且不自动重播');
 await panel.selectOption('#projection-display','desktop');
 assert.equal((await state(panel)).projection.selection,null);
 await panel.click('#projection-play');
 await overlay.waitForSelector('#canopy-ui',{state:'visible'});
 await overlay.click('#canopy-exit');
 await panel.waitForFunction(()=>!window.testTreeState.scene);
 checks.push('仍可切回原电脑树荫预览');
 assert.deepEqual(errors,[]);
 const result={ok:true,display:{id:target.id,label:target.label,bounds:target.bounds},checks,data};
 await fs.writeFile(path.join(root,'test-results/projection.json'),JSON.stringify(result,null,2));
 console.log(JSON.stringify(result));
}finally{await app.close();}
