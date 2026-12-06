import {_electron as electron} from 'playwright';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';

const root=path.resolve(import.meta.dirname,'..');
const data=await fs.mkdtemp(path.join(root,'.data','test-desktop-feed-'));
const practice=path.join(data,'practice'),collection=path.join(practice,'collection');
await fs.mkdir(collection,{recursive:true});
const archived=path.join(collection,'previous-tree.txt'),fresh=path.join(practice,'new-idea.txt');
await fs.writeFile(archived,'An inspiration from the previous tree.');
await fs.writeFile(fresh,'A new inspiration.');
const original=await fs.stat(archived);
await fs.writeFile(path.join(data,'plant.json'),JSON.stringify({
 plantId:'new-tree',species:'green',growth:7,onboarding:{step:'complete',choice:'green'},
 inspirations:[{id:'old-record',name:'previous-tree.txt',path:archived}],fruitStart:1
}));
await fs.writeFile(path.join(data,'inspiration.json'),JSON.stringify({folder:collection}));
const launch=()=>electron.launch({args:[root],env:{...process.env,TREE_DEMO_DATA:data},timeout:60000});
let app=await launch();const errors=[];
async function desktop(){
 for(let i=0;i<100;i++){
  const page=app.windows().find(p=>p.url().endsWith('/desktop.html'));
  if(page){await page.waitForFunction(()=>document.querySelector('#pet').ondrop);return page;}
  await new Promise(r=>setTimeout(r,100));
 }
 throw Error('No desktop window');
}
try{
 const pet=await desktop();pet.on('pageerror',e=>errors.push(e.message));
 await pet.evaluate(()=>window.tree.action('locate'));
 for(let i=0;i<100;i++){
  const state=await pet.evaluate(()=>window.tree.ready('desktop'));
  if(state.owner==='desktop'&&!state.transfer)break;
  await new Promise(r=>setTimeout(r,100));
 }
 assert.equal((await pet.evaluate(()=>window.tree.ready('desktop'))).owner,'desktop');
 await pet.locator('#pet').waitFor({state:'visible'});
 const input=await pet.evaluateHandle(()=>{const el=document.createElement('input');el.type='file';el.id='test-file';el.hidden=true;document.body.appendChild(el);return el;});
 const snapshot=()=>pet.evaluate(()=>window.tree.ready('desktop'));
 async function drop(file){
  await input.setInputFiles(file);
  await pet.evaluate(async()=>{
   const dt=new DataTransfer();dt.items.add(document.querySelector('#test-file').files[0]);
   await document.querySelector('#pet').ondrop({preventDefault(){},dataTransfer:dt});
  });
 }
 // Replanting retains the archive, but a file from that archive can feed this tree once.
 await drop(archived);
 let state=await snapshot();assert.equal(state.inspirations.length-state.fruitStart,1);
 assert.equal((await fs.stat(archived)).ino,original.ino);
 assert.equal((await fs.stat(archived)).mtimeMs,original.mtimeMs);
 assert.equal(await pet.locator('#feed-feedback').isVisible(),false);
 // The actual selected green tree must visibly gain fruit, not merely a saved record.
 const pixels=await pet.evaluate(async()=>{
  const {drawPlant}=await import('./plant.js');
  const c=document.createElement('canvas');c.width=c.height=480;const ctx=c.getContext('2d');
  return [0,1,2].map(fruits=>{
   ctx.clearRect(0,0,480,480);drawPlant(ctx,{x:240,y:425,size:400,species:'green',growth:7,fruits});
   const rgba=ctx.getImageData(0,0,480,480).data;let orange=0;
   for(let i=0;i<rgba.length;i+=4)if(rgba[i]===255&&rgba[i+1]===138&&rgba[i+2]===65&&rgba[i+3]>128)orange++;
   return orange;
  });
 });
 assert.equal(pixels[0],0);assert.ok(pixels[1]>0);assert.ok(pixels[2]>pixels[1]);
 await drop(archived);
 assert.equal((await snapshot()).inspirations.length,2);
 assert.match(await pet.locator('#feed-feedback').innerText(),/已经收集/);
 await pet.screenshot({path:path.join(root,'test-results/desktop-feed-duplicate.png'),omitBackground:true,clip:await pet.locator('#pet').boundingBox()});
 await drop(fresh);
 state=await snapshot();assert.equal(state.inspirations.length-state.fruitStart,2);assert.equal(state.growth,7);
 assert.equal(await fs.readFile(path.join(collection,'new-idea.txt'),'utf8'),'A new inspiration.');
 await assert.rejects(fs.stat(fresh),{code:'ENOENT'});
 assert.equal(await pet.locator('#feed-feedback').isVisible(),false);
 // A rejected feed during travel must explain the wait and leave files untouched.
 await pet.evaluate(()=>window.tree.action('desktop-travel'));
 await drop(archived);
 assert.match(await pet.locator('#feed-feedback').textContent(),/等当前互动结束/);
 assert.equal((await snapshot()).inspirations.length,3);
 await app.close();app=await launch();
 const restored=await desktop();
 const saved=await restored.evaluate(()=>window.tree.ready('desktop'));
 assert.equal(saved.inspirations.length-saved.fruitStart,2);
 const fileInput=await restored.evaluateHandle(()=>{const el=document.createElement('input');el.type='file';document.body.appendChild(el);return el;});
 await fileInput.setInputFiles(archived);
 const duplicate=await restored.evaluate(()=>window.tree.feed(Array.from(document.querySelector('input').files)));
 assert.equal(duplicate.success.length,0);assert.match(duplicate.failed[0].reason,/已经收集/);
 assert.equal(await fs.readFile(archived,'utf8'),'An inspiration from the previous tree.');
 assert.deepEqual(errors,[]);
 console.log(JSON.stringify({ok:true,checks:['previous tree file feeds new tree once','same-tree duplicates give visible feedback','green tree visibly grows fruit','new file moves safely','travel rejection gives feedback','restart preserves fruit and deduplication'],orangePixels:pixels,data}));
}finally{await app.close();}
