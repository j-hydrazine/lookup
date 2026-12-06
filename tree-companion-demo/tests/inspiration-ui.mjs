import {_electron as electron} from 'playwright';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
const root=path.resolve(import.meta.dirname,'..'),data=path.join(root,'.data','test-inspiration-'+Date.now());
const practice=path.join(data,'practice'),collection=path.join(data,'collection');
await fs.mkdir(practice,{recursive:true});await fs.mkdir(collection,{recursive:true});
const fixtures=Array.from({length:22},(_,i)=>path.join(practice,`idea-${i+1}.txt`));
for(const [i,file]of fixtures.entries())await fs.writeFile(file,`inspiration ${i+1}`);
const launch=()=>electron.launch({args:[root],env:{...process.env,TREE_DEMO_DATA:data},timeout:60000});
async function getPanel(app){for(let i=0;i<100;i++){const page=app.windows().find(p=>p.url().endsWith('index.html'));if(page){await page.waitForSelector('#inspiration-count');return page;}await new Promise(r=>setTimeout(r,100));}throw Error('No panel');}
let app=await launch();
try{
 const page=await getPanel(app),errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.waitForFunction(()=>document.querySelector('#stage').textContent.includes('香樟'));
 assert.match(await page.locator('#inspiration-path').textContent(),/先设置/);
 const input=await page.evaluateHandle(()=>{const el=document.createElement('input');el.type='file';el.multiple=true;el.id='test-files';document.body.appendChild(el);return el;});
 async function drop(files){await input.setInputFiles(files);await page.evaluate(async()=>{const dt=new DataTransfer();for(const file of document.querySelector('#test-files').files)dt.items.add(file);await document.querySelector('#inspiration-drop').ondrop({preventDefault(){},dataTransfer:dt});});}
 await app.evaluate(({dialog})=>{dialog.showOpenDialog=async()=>({canceled:true,filePaths:[]});});
 await drop([fixtures[0]]);
 assert.ok(await fs.stat(fixtures[0]));assert.match(await page.locator('#inspiration-count').textContent(),/已收集 0 份/);
 await app.evaluate(({dialog},folder)=>{dialog.showOpenDialog=async()=>({canceled:false,filePaths:[folder]});},collection);
 await drop([fixtures[0]]);
 await page.waitForFunction(()=>document.querySelector('#inspiration-count').textContent.includes('已收集 1 份'));
 await assert.rejects(fs.stat(fixtures[0]),{code:'ENOENT'});
 assert.equal(await fs.readFile(path.join(collection,'idea-1.txt'),'utf8'),'inspiration 1');
 await drop(fixtures.slice(1,20));await drop(fixtures.slice(20));
 await page.waitForFunction(()=>document.querySelector('#inspiration-count').textContent==='19 / 19 颗果子 · 已收集 22 份灵感');
 assert.equal((await fs.readdir(collection)).length,22);assert.equal((await fs.readdir(practice)).length,0);
 assert.equal(await page.locator('#inspiration-list button').count(),6);
 assert.match(await page.locator('#inspiration-feedback').textContent(),/继续收集/);
 assert.equal(JSON.parse(await fs.readFile(path.join(data,'inspiration.json'),'utf8')).folder,collection);
 // Render untouched source fruit paths at full size; count must saturate visually at 19.
 const art=await page.evaluate(async()=>{
  const {drawPlant}=await import('./plant.js'),{fruitReady}=await import('./fruit.js');await fruitReady;
  const c=document.createElement('canvas');c.width=c.height=480;const ctx=c.getContext('2d',{willReadFrequently:true}),frames=[];
  for(const fruits of [1,2,8,19,22]){
   ctx.clearRect(0,0,480,480);drawPlant(ctx,{x:240,y:425,size:480,time:0,fruits});const pixels=ctx.getImageData(0,0,480,480).data;let orange=0;
   for(let i=0;i<pixels.length;i+=4)if(pixels[i]===255&&pixels[i+1]===138&&pixels[i+2]===65&&pixels[i+3]>128)orange++;
   frames.push({fruits,orange,png:c.toDataURL()});
  }
  const actual=ctx.getImageData(0,0,480,480).data,image=new Image();image.src=new URL('../assets/trees/camphor/fruiting.svg',location.href).href;await image.decode();ctx.clearRect(0,0,480,480);ctx.drawImage(image,0,0);const expected=ctx.getImageData(0,0,480,480).data;let differences=0;for(let i=0;i<actual.length;i++)if(actual[i]!==expected[i])differences++;
  const sheet=document.createElement('canvas');sheet.width=1440;sheet.height=550;const out=sheet.getContext('2d');out.fillStyle='#faf9f2';out.fillRect(0,0,1440,550);
  for(const [i,frame]of [frames[0],frames[2],frames[3]].entries()){const im=new Image();im.src=frame.png;await im.decode();out.drawImage(im,i*480,0);out.fillStyle='#8b724c';out.font='20px sans-serif';out.textAlign='center';out.fillText(`${frame.fruits} 颗果子`,i*480+240,515);}
  return {differences,frames,preview:sheet.toDataURL().split(',')[1]};
 });
 assert.ok(art.frames[0].orange>0);assert.ok(art.frames[1].orange>art.frames[0].orange);assert.ok(art.frames[2].orange>art.frames[1].orange);assert.ok(art.frames[3].orange>art.frames[2].orange);assert.equal(art.frames[3].png,art.frames[4].png);assert.equal(art.differences,0,'Full tree matches supplied fruit artwork');
 await fs.writeFile(path.join(root,'test-results/inspiration-fruits.png'),Buffer.from(art.preview,'base64'));
 await page.locator('#inspiration-panel').screenshot({path:path.join(root,'test-results/inspiration-panel.png')});
 assert.deepEqual(errors,[]);
 await app.close();app=await launch();const restored=await getPanel(app);
 await restored.waitForFunction(()=>document.querySelector('#inspiration-count').textContent==='19 / 19 颗果子 · 已收集 22 份灵感');
 assert.match(await restored.locator('#inspiration-path').textContent(),/collection/);
 console.log(JSON.stringify({ok:true,checks:['first-use cancel keeps original','first-use folder selection','DOM drag and drop moves originals','22 files persist as 22 records','visual cap 19','source artwork exact match','restart restores folder and records'],orangePixels:art.frames.map(({fruits,orange})=>({fruits,orange})),data}));
}finally{await app.close();}
