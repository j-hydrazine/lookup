import {_electron as electron} from 'playwright';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
const root=path.resolve(import.meta.dirname,'..');
const data=path.join(root,'.data','detection-test-'+Date.now());
await fs.mkdir(data,{recursive:true});
const app=await electron.launch({args:[root],env:{...process.env,TREE_DEMO_DATA:data},timeout:60000});
async function nativeReady(panel){
 for(let i=0;i<60;i++){
  const state=await panel.evaluate(()=>window.tree.getDetection());
  if(state.computer.nativeHealth==='ready')return state;
  await new Promise(r=>setTimeout(r,250));
 }
 throw new Error('Native sampler did not become ready');
}
try {
 let panel;
 for(let i=0;i<100;i++){panel=app.windows().find(p=>p.url().endsWith('index.html'));if(panel)break;await new Promise(r=>setTimeout(r,100));}
 const errors=[];panel.on('pageerror',e=>errors.push(e.message));
 await panel.waitForSelector('#monitor-computer');
 let initial=await panel.evaluate(()=>window.tree.getDetection());
 assert.equal(initial.computer.enabled,false);assert.equal(initial.motion.requested,false);
 await panel.locator('#monitor-computer').click();
 const running=await nativeReady(panel);
 assert.ok(Number.isFinite(running.computer.idleSeconds));
 assert.equal(typeof running.computer.native.audioOutputActive,'boolean');
 assert.ok(running.computer.native.foreground?.bundleId);
 await panel.locator('#detection-panel').screenshot({path:path.join(root,'test-results/detection-panel.png')});
 await panel.locator('#monitor-computer').click();
 const stopped=await panel.evaluate(()=>window.tree.getDetection());
 assert.equal(stopped.computer.enabled,false);assert.equal(stopped.computer.native,null);
 await panel.locator('#monitor-motion').click();
 const disconnected=await panel.evaluate(()=>window.tree.getDetection());
 assert.equal(disconnected.presence.state,'unknown');
 await panel.locator('#monitor-motion').click();
 assert.equal((await panel.evaluate(()=>window.tree.getDetection())).presence.state,'disabled');
 // Quick off/on must not allow the previous child's exit to erase its successor.
 await panel.locator('#monitor-computer').click();
 await nativeReady(panel);
 await panel.locator('#monitor-computer').click();
 assert.deepEqual(errors,[]);
 await fs.writeFile(path.join(root,'test-results/detection.json'),JSON.stringify({ok:true,running,disconnected,checks:['default off','native live readings','stop clears state','disconnected PIR unknown','restart']},null,2));
 console.log('Detection UI and native integration passed.');
}finally{await app.close();}
