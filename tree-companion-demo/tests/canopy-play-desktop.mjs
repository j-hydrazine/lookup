import {_electron as electron} from 'playwright';
import fs from 'node:fs/promises';
import path from 'node:path';
import assert from 'node:assert/strict';
const root=path.resolve(import.meta.dirname,'..'),data=path.join(root,'.data','test-apple-'+Date.now());
await fs.mkdir(data,{recursive:true});await fs.writeFile(path.join(data,'plant.json'),JSON.stringify({growth:9}));
const app=await electron.launch({args:[root],env:{...process.env,TREE_DEMO_DATA:data}});const errors=[];
try{
 let panel;for(let i=0;i<100;i++){panel=app.windows().find(p=>p.url().endsWith('index.html'));if(panel)break;await new Promise(r=>setTimeout(r,100));}
 panel.on('pageerror',e=>errors.push(e.message));await panel.waitForSelector('#projection-play');
 const target=await app.evaluate(({screen})=>{
  const primary=screen.getPrimaryDisplay(),bounds={x:primary.bounds.x+primary.bounds.width+40,y:primary.bounds.y,width:640,height:360};
  const fake={...primary,id:99002,label:'Apple test',internal:false,bounds,workArea:bounds,scaleFactor:1};
  const original=screen.getAllDisplays.bind(screen);screen.getAllDisplays=()=>[...original(),fake];screen.emit('display-added',{},fake);return fake;
 });
 await panel.evaluate(async()=>{window.testState=await window.tree.ready('device');window.tree.onState(s=>window.testState=s);});
 await panel.selectOption('#projection-display',String(target.id));await panel.waitForFunction(()=>window.testState.projection.ready);
 await panel.click('#projection-play');await panel.waitForFunction(()=>window.testState.scene?.status==='playing'&&Date.now()-window.testState.scene.startedAt>12000,null,{timeout:20000});
 const device=panel.locator('#device'),box=await device.boundingBox();const tap=()=>device.click({position:{x:box.width*.5,y:box.height*.42}});
 await tap();await panel.waitForFunction(()=>window.testState.scene?.play?.count===1);
 await tap();await tap();await panel.waitForFunction(()=>window.testState.scene?.play?.count===3);
 const sceneId=await panel.evaluate(()=>window.testState.scene.id);
 await tap();assert.equal(await panel.evaluate(()=>window.testState.scene.play.serial),3);
 const projection=app.windows().find(p=>p.url().endsWith('projection.html'));
 assert.equal(await projection.locator('#projection').evaluate(c=>getComputedStyle(c).transform),'matrix(-1, 0, 0, -1, 0, 0)','entire projection is rotated 180 degrees');
 await projection.waitForTimeout(1600);await projection.screenshot({path:path.join(root,'test-results/canopy-apple-projection.png')});
 await panel.click('#projection-play');await panel.waitForFunction(()=>!window.testState.scene);
 await panel.waitForTimeout(3500);assert.equal(await panel.evaluate(()=>window.testState.scene),null);
 assert.equal(await panel.evaluate(()=>window.testState.growth),9);assert.deepEqual(errors,[]);
 console.log(JSON.stringify({ok:true,sceneId,checks:['studio clicks reach main process','one shared projection event','no travel or repeated fruit','exit cancels and preserves growth'],hardware:false,simulatedDisplay:true}));
}finally{await app.close();}
