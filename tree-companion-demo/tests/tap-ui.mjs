import {_electron as electron} from 'playwright';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
const root=path.resolve(import.meta.dirname,'..'),data=path.join(root,'.data','test-taps-'+Date.now());
await fs.mkdir(data,{recursive:true});
await fs.writeFile(path.join(data,'plant.json'),JSON.stringify({growth:9}));
const app=await electron.launch({args:[root],env:{...process.env,TREE_DEMO_DATA:data}}),errors=[];
app.on('window',page=>page.on('pageerror',e=>errors.push(e.message)));
try{
 let panel,desktop;
 for(let i=0;i<100;i++){panel=app.windows().find(p=>p.url().endsWith('index.html'));desktop=app.windows().find(p=>p.url().endsWith('desktop.html'));if(panel&&desktop)break;await new Promise(r=>setTimeout(r,100));}
 assert.ok(panel&&desktop);
 await panel.waitForFunction(()=>document.querySelector('#stage').textContent.includes('成树'));
 await panel.evaluate(async()=>{window.tapState=await window.tree.ready('device');window.tree.onState(s=>window.tapState=s);});
 const state=()=>panel.evaluate(()=>window.tapState);
 const tree=panel.locator('#device');
 for(const kind of ['shake','stretch','peek','dance','listen','rain',null]){
  await tree.click();
  await panel.waitForFunction(kind=>(window.tapState.ambient.event?.kind??null)===kind,kind);
  assert.equal((await state()).owner,'device');assert.equal((await state()).growth,9);
 }
 await tree.dblclick({delay:90});
 await panel.waitForFunction(()=>window.tapState.transfer!==null);
 assert.equal((await state()).ambient.event,null,'double click did not switch daily state');
 await tree.dblclick({delay:90});
 await panel.waitForFunction(()=>window.tapState.owner==='desktop'&&!window.tapState.transfer);
 await desktop.locator('#pet').click({position:{x:130,y:125}});
 await panel.waitForFunction(()=>window.tapState.ambient.event?.kind==='shake');
 const box=await desktop.locator('#pet').boundingBox();
 await desktop.mouse.move(box.x+130,box.y+125);await desktop.mouse.down();await desktop.mouse.move(box.x+150,box.y+145,{steps:3});await desktop.mouse.up();
 await panel.waitForTimeout(600);assert.equal((await state()).ambient.event,null,'drag does not cycle');
 await desktop.locator('#pet-home').click();await panel.waitForFunction(()=>window.tapState.owner==='device'&&!window.tapState.transfer);
 await panel.locator('#ambient-enabled').uncheck();await tree.click();await panel.waitForFunction(()=>window.tapState.ambient.event?.kind==='stretch');
 await panel.waitForTimeout(5100);assert.equal((await state()).ambient.event.kind,'stretch','manual state loops');
 await tree.dblclick({delay:90});await panel.waitForFunction(()=>window.tapState.owner==='desktop'&&!window.tapState.transfer);
 await desktop.locator('#pet-refresh').click();await panel.waitForFunction(()=>window.tapState.ambient.event?.kind==='peek');
 assert.equal(await desktop.locator('#pet-tools button').count(),2);
 assert.equal(await panel.locator('.device-controls button').count(),2);
 await desktop.locator('#pet').dblclick({position:{x:130,y:125},delay:90});
 await panel.waitForFunction(()=>window.tapState.owner==='device'&&!window.tapState.transfer);
 assert.equal((await state()).ambient.event,null);
 await panel.locator('#device-rest').click();
 await panel.waitForFunction(()=>window.tapState.wellbeing.phase==='inviting');
 await desktop.locator('#rest-tree-hit').waitFor({state:'visible'});
 await desktop.locator('#rest-tree-hit').click();await panel.waitForTimeout(550);
 assert.equal((await state()).wellbeing.phase,'inviting','single click is not a rejection');
 const reject=async(edge)=>{
  const b=await desktop.locator('#rest-tree-hit').boundingBox(),x=b.x+b.width/2,y=b.y+b.height/2;
  await desktop.mouse.move(x,y);await desktop.mouse.down();
  await desktop.mouse.move(x+(edge==='left'?-65:edge==='right'?65:0),y+(edge==='bottom'?65:0),{steps:6});await desktop.mouse.up();
  await panel.waitForFunction(()=>window.tapState.wellbeing.phase==='observing');
 };
 await reject((await state()).edge);assert.equal((await state()).wellbeing.ignored,1);
 for(const edge of ['right','bottom']){
  await panel.selectOption('#edge',edge);await panel.locator('#device-rest').click();await desktop.locator('#rest-tree-hit').waitFor({state:'visible'});
  await reject(edge);
 }
 await panel.locator('#device-rest').click();await desktop.locator('#rest-tree-hit').waitFor({state:'visible'});
 const b=await tree.boundingBox(),x=b.x+b.width/2,y=b.y+b.height*.45;
 await panel.mouse.move(x,y);await panel.mouse.down();await panel.mouse.move(x,y+b.height*.2,{steps:6});await panel.mouse.up();
 await panel.waitForFunction(()=>window.tapState.wellbeing.phase==='observing');
 assert.equal((await state()).wellbeing.ignored,4);
 await panel.waitForTimeout(2100);
 await panel.locator('#device-rest').click();await desktop.locator('#rest-tree-hit').waitFor({state:'visible'});
 await panel.waitForFunction(()=>window.tapState.wellbeing.phase==='observing',null,{timeout:35000});
 assert.equal((await state()).wellbeing.ignored,5,'no-response timeout works with detection disabled');
 await panel.locator('#device-projection').click();await panel.waitForFunction(()=>window.tapState.scene?.status==='playing');
 await panel.locator('#device-projection').click();await panel.waitForFunction(()=>!window.tapState.scene);
 await panel.screenshot({path:path.join(root,'test-results/tap-interaction.png')});
 assert.deepEqual(errors,[]);
 console.log(JSON.stringify({ok:true,checks:['seven single-tap states including rain','double-tap without single','no transfer reversal','desktop single-tap','drag cancellation','return button','manual while auto disabled','loop','two buttons per surface','desktop refresh','desktop double tap home','manual rest reminder','single click does not dismiss','drag back to all three edges','device downward swipe','30 second timeout without sensors','direct canopy toggle'],data}));
}finally{await app.close();}
