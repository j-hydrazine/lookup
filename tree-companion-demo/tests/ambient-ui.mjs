import {_electron as electron} from 'playwright';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
const root=path.resolve(import.meta.dirname,'..'),data=path.join(root,'.data','test-ambient-'+Date.now()),out=path.join(root,'test-results');
await fs.mkdir(data,{recursive:true});await fs.mkdir(out,{recursive:true});
await fs.writeFile(path.join(data,'plant.json'),JSON.stringify({growth:9}));
const app=await electron.launch({args:[root],env:{...process.env,TREE_DEMO_DATA:data}}),errors=[];
app.on('window',p=>p.on('pageerror',e=>errors.push(e.message)));
try{
  let panel,desktop;
  for(let i=0;i<100;i++){panel=app.windows().find(p=>p.url().endsWith('index.html'));desktop=app.windows().find(p=>p.url().endsWith('desktop.html'));if(panel&&desktop)break;await new Promise(r=>setTimeout(r,100));}
  assert.ok(panel&&desktop);await panel.waitForFunction(()=>window.tree&&document.querySelector('#ambient-preview').dataset.action!==undefined||window.tree&&document.querySelector('#stage').textContent.includes('成树'));
  const getState=()=>panel.evaluate(()=>window.tree.ready('device'));
  await panel.evaluate(async()=>{window.ambientTestState=await window.tree.ready('device');window.tree.onState(state=>{window.ambientTestState=state;});});
  const baseline=await getState();
  await panel.locator('[data-ambient-preview="shake"]').click();await panel.waitForTimeout(2600);
  await panel.locator('#ambient-panel').screenshot({path:path.join(out,'ambient-leaves-return.png')});
  await panel.waitForFunction(()=>document.querySelector('#ambient-preview').dataset.action==='idle');
  assert.equal((await getState()).wellbeing.foliage,baseline.wellbeing.foliage);
  assert.deepEqual((await getState()).residues,baseline.residues);
  await panel.locator('[data-ambient-preview="dance"]').click();await panel.waitForTimeout(2300);
  await panel.locator('#ambient-panel').screenshot({path:path.join(out,'ambient-dance-ribbons.png')});
  for(const kind of ['shake','stretch','peek','dance','listen']){
    await panel.locator(`[data-ambient-preview="${kind}"]`).click();
    assert.equal(await panel.locator('#ambient-preview').getAttribute('data-action'),kind);
    await panel.waitForTimeout(200);
  }
  await panel.waitForTimeout(1900);
  await panel.locator('#ambient-panel').screenshot({path:path.join(out,'ambient-listening.png')});
  const after=await getState();assert.equal(after.growth,baseline.growth);assert.deepEqual(after.wellbeing,baseline.wellbeing);assert.equal(after.ambient.event,null);
  await panel.locator('#ambient-stop').click();assert.equal(await panel.locator('#ambient-preview').getAttribute('data-action'),'idle');
  await panel.locator('#ambient-enabled').uncheck();assert.equal((await getState()).ambient.enabled,false);
  assert.equal(JSON.parse(await fs.readFile(path.join(data,'plant.json'),'utf8')).ambient.enabled,false);
  await panel.locator('#ambient-enabled').check();
  // Advance only the next scheduler opportunity in this isolated process.
  const trigger=()=>app.evaluate((_electron,root)=>{
    const require=process.getBuiltinModule('module').createRequire(root+'/package.json');
    const {Ambient}=require(root+'/shared/ambient.cjs'),tick=Ambient.prototype.tick;
    Ambient.prototype.tick=function(...args){Ambient.prototype.tick=tick;this.nextAt=this.clock();this.random=()=>.999;this.previous=null;return tick.apply(this,args);};
  },root);
  await trigger();await panel.waitForFunction(()=>Boolean(window.ambientTestState.ambient.event));
  assert.equal((await getState()).ambient.event.kind,'listen');
  await panel.evaluate(()=>window.tree.action('water'));assert.equal((await getState()).ambient.event,null);
  await panel.locator('#travel').click();await panel.waitForFunction(()=>window.ambientTestState.owner==='desktop');
  await trigger();await panel.waitForFunction(()=>Boolean(window.ambientTestState.ambient.event));
  await panel.waitForTimeout(1800);
  const box=await desktop.locator('#pet').boundingBox(),viewport=await desktop.evaluate(()=>({w:innerWidth,h:innerHeight}));
  const clip={x:Math.max(0,box.x-24),y:Math.max(0,box.y-24),width:Math.min(box.width+48,viewport.w-Math.max(0,box.x-24)),height:Math.min(box.height+24,viewport.h-Math.max(0,box.y-24))};
  await desktop.screenshot({path:path.join(out,'ambient-desktop.png'),omitBackground:true,clip});
  await desktop.locator('#pet').click({position:{x:130,y:125}});await panel.waitForTimeout(500);assert.equal((await getState()).ambient.event.kind,'rain');
  await panel.locator('[data-rest-action="rest-accept"]').click();
  await trigger();await panel.waitForTimeout(1200);assert.equal((await getState()).ambient.event,null);
  await panel.locator('[data-rest-action="rest-cancel"]').click();
  await app.evaluate(({powerMonitor})=>{powerMonitor.emit('lock-screen');powerMonitor.emit('suspend');powerMonitor.emit('resume');});
  assert.equal((await getState()).ambient.blocked,true,'waking up does not unlock the screen');
  await trigger();await panel.waitForTimeout(1200);assert.equal((await getState()).ambient.event,null);
  await app.evaluate(({powerMonitor})=>powerMonitor.emit('unlock-screen'));
  assert.equal((await getState()).ambient.blocked,false);
  // Render every stage at a fixed musical moment for visual inspection.
  await panel.evaluate(async()=>{
    const {drawPlant}=await import('./plant.js');
    const gallery=document.createElement('section');gallery.id='ambient-gallery';
    // Style via CSSOM because the app intentionally blocks inline style attributes.
    document.styleSheets[0].insertRule('#ambient-gallery {display:grid;grid-template-columns:repeat(3,300px);background:#f5f3eb;padding:24px;gap:12px;width:972px;}');
    document.styleSheets[0].insertRule('#ambient-gallery figure {margin:0;text-align:center;font-size:13px;color:#63764c;}');
    document.styleSheets[0].insertRule('#ambient-gallery canvas {width:300px;height:300px;}');
    for(const [growth,name] of [[0,'嫩芽'],[3,'抽条'],[6,'幼树'],[9,'成树'],[12,'开花'],[15,'结果']]){
      const figure=document.createElement('figure'),c=document.createElement('canvas');c.width=c.height=480;
      const ctx=c.getContext('2d');ctx.fillStyle='#faf9f2';ctx.fillRect(0,0,480,480);
      drawPlant(ctx,{x:240,y:425,size:400,growth:growth===15?9:growth,fruits:growth===15?9:0,time:3,ground:false,ambient:{kind:'listen',ageMs:3500,duration:11000}});
      const caption=document.createElement('figcaption');caption.textContent=name;figure.append(c,caption);gallery.append(figure);
    }
    document.querySelector('main').prepend(gallery);
  });
  await panel.locator('#ambient-gallery').screenshot({path:path.join(out,'ambient-stages.png')});
  assert.deepEqual(errors,[]);
  console.log(JSON.stringify({ok:true,checks:['five preview controls','isolated preview','persistent toggle','scheduled playback in both renderers','water and touch interruption','rest priority','six growth appearances'],data}));
}finally{await app.close();}
