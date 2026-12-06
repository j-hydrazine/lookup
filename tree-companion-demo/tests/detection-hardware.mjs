import {_electron as electron} from 'playwright';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
const root=path.resolve(import.meta.dirname,'..'),data=path.join(root,'.data','sense-hardware-'+Date.now());
await fs.mkdir(data,{recursive:true});
await fs.copyFile(path.join(root,'.data/hardware.json'),path.join(data,'hardware.json'));
await fs.writeFile(path.join(data,'plant.json'),JSON.stringify({growth:12}));
const app=await electron.launch({args:[root],env:{...process.env,TREE_DEMO_DATA:data,TREE_DEMO_HARDWARE:'1'},timeout:60000});
const samples=[];
try{
 let panel;
 for(let i=0;i<100;i++){panel=app.windows().find(p=>p.url().endsWith('index.html'));if(panel)break;await new Promise(r=>setTimeout(r,100));}
 await panel.waitForSelector('#monitor-camera');
 await panel.waitForFunction(()=>document.querySelector('#device-status').textContent.includes('实机已连接'),null,{timeout:20000});
 await panel.locator('#monitor-computer').click();
 await panel.locator('#monitor-camera').click();
 for(let i=0;i<90;i++){
  const state=await panel.evaluate(()=>window.tree.getDetection());samples.push(state);
  if(i%5===0)console.log(JSON.stringify({second:i,presence:state.presence.state,health:state.presence.health,faces:state.camera.raw?.faces,seq:state.camera.raw?.frameSeq}));
  if(i===25||i===60)await panel.locator('#detection-panel').screenshot({path:path.join(root,`test-results/detection-hardware-${i}.png`)});
  await new Promise(r=>setTimeout(r,1000));
 }
 assert.ok(samples.some(s=>s.presence.state==='present'),'confirmed face presence reaches the UI');
 await panel.locator('#monitor-camera').click();
 for(let i=0;i<12;i++){const s=await panel.evaluate(()=>window.tree.getDetection());if(s.camera.raw?.health===0)break;await new Promise(r=>setTimeout(r,1000));}
 const stopped=await panel.evaluate(()=>window.tree.getDetection());
 assert.equal(stopped.presence.state,'disabled');assert.equal(stopped.camera.raw.health,0);
 console.log(JSON.stringify({ok:true,present:samples.filter(s=>s.presence.state==='present').length,away:samples.filter(s=>s.presence.state==='away').length,stopped:true}));
}finally{
 await fs.writeFile(path.join(root,'test-results/detection-hardware.json'),JSON.stringify(samples,null,2));
 await app.close();
}
