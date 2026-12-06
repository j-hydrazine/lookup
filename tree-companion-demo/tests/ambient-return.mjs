import {_electron as electron} from 'playwright';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';

const root=path.resolve(import.meta.dirname,'..');
const data=path.join(root,'.data','test-ambient-return-'+Date.now());
await fs.mkdir(data,{recursive:true});
await fs.writeFile(path.join(data,'plant.json'),JSON.stringify({growth:9}));
const app=await electron.launch({args:[root],env:{...process.env,TREE_DEMO_DATA:data}});
try {
  let panel;
  for(let i=0;i<100&&!panel;i++) {
    panel=app.windows().find(page=>page.url().endsWith('index.html'));
    if(!panel)await new Promise(resolve=>setTimeout(resolve,100));
  }
  assert.ok(panel);
  await panel.evaluate(async()=>{
    window.live=await window.tree.ready('device');
    window.tree.onState(state=>window.live=state);
  });
  // Reproduce the accepted rest invitation with computer detection disabled.
  await panel.locator('#device-rest').click();
  const desktop=app.windows().find(page=>page.url().endsWith('desktop.html'));
  await desktop.locator('#rest-tree-hit').waitFor({state:'visible'});
  await desktop.locator('#rest-tree-hit').dblclick();
  await panel.waitForFunction(()=>window.live.wellbeing.phase==='waiting');
  await panel.waitForFunction(()=>!window.live.restJourney,null,{timeout:15000});
  await panel.evaluate(()=>window.tree.action('canopy'));
  await panel.waitForFunction(()=>window.live.scene?.status==='playing');
  await panel.evaluate(()=>window.tree.action('canopy-stop'));
  await panel.waitForFunction(()=>!window.live.scene);
  assert.equal(await panel.evaluate(()=>window.live.wellbeing.phase),'observing',
    'leaving the canopy must release the accepted rest state');
  await panel.waitForTimeout(1000); // Let the retiring desktop overlay release focus.
  await panel.bringToFront();
  const growth=await panel.evaluate(()=>window.live.growth);
  for(const kind of ['shake','stretch','peek','dance','listen','rain',null]) {
    await panel.locator('#device').click();
    await panel.waitForFunction(kind=>(window.live.ambient.event?.kind??null)===kind,kind,{timeout:5000});
  }
  assert.equal(await panel.evaluate(()=>window.live.growth),growth);
  console.log(JSON.stringify({ok:true,checks:['accepted rest then canopy exit','seven single-tap states after exit','growth preserved'],data}));
} finally { await app.close(); }
