import {_electron as electron} from 'playwright';
import fs from 'node:fs/promises';
import path from 'node:path';
import assert from 'node:assert/strict';
const root=path.resolve(import.meta.dirname,'..'),data=path.join(root,'.data','test-immersive-'+Date.now());
await fs.mkdir(data,{recursive:true});await fs.writeFile(path.join(data,'plant.json'),JSON.stringify({growth:9,onboarding:{step:'complete',choice:'green'},species:'camphor'}));
const app=await electron.launch({args:[root],env:{...process.env,TREE_DEMO_DATA:data}});
try{
 let panel;for(let i=0;i<100;i++){panel=app.windows().find(p=>p.url().endsWith('index.html'));if(panel)break;await new Promise(r=>setTimeout(r,100))}
 await panel.waitForSelector('#projection-play');
 const target=await app.evaluate(({screen})=>{const all=screen.getAllDisplays(),real=all.find(d=>d.id!==screen.getPrimaryDisplay().id&&!d.internal);if(real)return {...real,simulated:false};const primary=screen.getPrimaryDisplay(),fake={...primary,id:987654,label:'Test projector',internal:false,bounds:{x:primary.bounds.x+primary.bounds.width+40,y:0,width:640,height:360},workArea:{x:primary.bounds.x+primary.bounds.width+40,y:0,width:640,height:360}};screen.getAllDisplays=()=>[...all,fake];return {...fake,simulated:true}});
 await panel.evaluate(async()=>{window.tree.onState(s=>window.testState=s);window.testState=await window.tree.ready('device')});
 await panel.selectOption('#projection-display',String(target.id));await panel.waitForFunction(()=>window.testState?.projection.ready);
 await panel.click('#projection-play');await panel.waitForFunction(()=>window.testState?.scene?.status==='playing');
 assert.equal(await panel.evaluate(()=>window.testState.scene.immersiveAt==null),true);
 const projection=app.windows().find(p=>p.url().endsWith('projection.html'));assert.ok(projection);
 await panel.waitForFunction(()=>window.testState.scene&&Date.now()-window.testState.scene.startedAt>16000,null,{timeout:22000});
 const lit=()=>projection.evaluate(()=>{const c=document.querySelector('canvas'),p=c.getContext('2d').getImageData(0,0,c.width,c.height).data;let n=0;for(let i=0;i<p.length;i+=4)if(p[i]+p[i+1]+p[i+2])n++;return n});
 assert.ok(await lit()>10000);
 assert.equal(await panel.evaluate(()=>window.testState.scene.immersiveAt==null),true,'Never auto-starts after reveal');
 const device=panel.locator('#device'),box=await device.boundingBox();
 const clickAt=(x,y)=>device.click({position:{x:x*box.width/480,y:y*box.height/480}});
 await clickAt(133,444);assert.equal(await panel.evaluate(()=>window.testState.scene.immersiveAt==null),true,'Early button location is inert');
 for(let i=0;i<3;i++){await clickAt(240,200);await panel.waitForTimeout(100)}
 await panel.waitForFunction(()=>window.testState.scene.play?.count===3);
 await panel.waitForFunction(()=>Date.now()-window.testState.scene.startedAt-window.testState.scene.play.fallAt>=5200,null,{timeout:10000});
 await device.screenshot({path:path.resolve(root,'../output/immersive-canopy/沉浸休息按钮.png')});
 await clickAt(133,444);await panel.waitForFunction(()=>window.testState.scene.immersiveAt!=null);
 const startedAt=await panel.evaluate(()=>window.testState.scene.immersiveAt);
 await clickAt(133,444);assert.equal(await panel.evaluate(()=>window.testState.scene.immersiveAt),startedAt,'Repeated click does not restart');
 console.log(JSON.stringify({rendering:true,simulatedDisplay:target.simulated,message:'Waiting for automatic black standby'}));
 await panel.waitForFunction(()=>!window.testState.scene,null,{timeout:35000});
 const duration=Date.now()-startedAt;assert.ok(duration>=29900&&duration<33000,`30 seconds after rest button: ${duration}`);
 await projection.waitForTimeout(150);assert.equal(await lit(),0);assert.ok(!projection.isClosed());
 const visible=await app.evaluate(({BrowserWindow})=>BrowserWindow.getAllWindows().find(w=>w.webContents.getURL().endsWith('projection.html')).isVisible());assert.ok(visible,'Black projection window remains on top of desktop');
 await projection.screenshot({path:path.resolve(root,'../output/immersive-canopy/结束黑屏.png')});
 console.log(JSON.stringify({ok:true,simulatedDisplay:target.simulated,durationMs:duration,checks:['existing start button','projection window rendering','apple unlocks left rest button','30 seconds after button then black','black pixels','projection window remains visible; no desktop revealed']}));
}finally{await app.close()}
