import {_electron as electron} from 'playwright';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
const root=path.resolve(import.meta.dirname,'..');
await fs.mkdir(path.join(root,'test-results'),{recursive:true});
const data=path.join(root,'.data','test-'+Date.now());
const app=await electron.launch({args:[root],env:{...process.env,TREE_DEMO_DATA:data},timeout:60000});
try{
 let pages=[];for(let i=0;i<60;i++){pages=app.windows();if(pages.length===2)break;await new Promise(r=>setTimeout(r,100));}
 const panel=pages.find(p=>p.url().endsWith('index.html'))||pages[0];
 await panel.waitForSelector('#travel');
 const errors=[];for(const page of pages)page.on('pageerror',e=>errors.push(e.message));
 await panel.screenshot({path:path.join(root,'test-results','01-studio.png')});
 await panel.locator('#travel').click();await panel.waitForFunction(()=>document.querySelector('#headline').textContent.includes('已经来到'));
 const pet=pages.find(p=>p!==panel);await pet.waitForSelector('#pet',{state:'visible'});
 await panel.evaluate(()=>window.tree.action('food'));await panel.waitForFunction(()=>document.querySelector('#growth').textContent==='第 1 次成长');
 await pet.waitForSelector('.residue');await pet.locator('.residue').click();assert.equal(await pet.locator('.residue').count(),0);
 await panel.evaluate(()=>window.tree.action('water'));await panel.waitForFunction(()=>document.querySelector('#growth').textContent==='第 2 次成长');
 await panel.evaluate(()=>window.tree.action('wind'));
 // Exercise DOM drop + preload + moving a dedicated fixture into the configured folder.
 const collection=path.join(data,'practice','collection');await fs.mkdir(collection,{recursive:true});
 await app.evaluate(({dialog},folder)=>{dialog.showOpenDialog=async()=>({canceled:false,filePaths:[folder]});},collection);
 const practice=path.join(data,'practice');await fs.mkdir(practice,{recursive:true});const fixture=path.join(practice,'desktop-test-feed.txt');await fs.writeFile(fixture,'tree demo disposable fixture');
 const input=await pet.evaluateHandle(()=>{const el=document.createElement('input');el.type='file';el.id='test-file';document.body.appendChild(el);return el;});
 await input.setInputFiles(fixture);
 await pet.evaluate(()=>{const dt=new DataTransfer();dt.items.add(document.querySelector('#test-file').files[0]);document.querySelector('#pet').dispatchEvent(new DragEvent('drop',{dataTransfer:dt,bubbles:true,cancelable:true}));});
 await panel.waitForFunction(()=>document.querySelector('#inspiration-count').textContent.includes('已收集 1 份'));
 assert.equal(await fs.readFile(path.join(collection,'desktop-test-feed.txt'),'utf8'),'tree demo disposable fixture');
 await assert.rejects(fs.stat(fixture),{code:'ENOENT'});
 // Reproduce dragging a file that is already in the chosen inspiration folder.
 const existing=path.join(collection,'already-here.txt');await fs.writeFile(existing,'existing idea');const original=await fs.stat(existing);
 await input.setInputFiles(existing);
 await pet.evaluate(()=>{const dt=new DataTransfer();dt.items.add(document.querySelector('#test-file').files[0]);document.querySelector('#pet').dispatchEvent(new DragEvent('drop',{dataTransfer:dt,bubbles:true,cancelable:true}));});
 await panel.waitForFunction(()=>document.querySelector('#inspiration-count').textContent.includes('已收集 2 份'));
 assert.equal((await fs.stat(existing)).ino,original.ino);assert.equal(await fs.readFile(existing,'utf8'),'existing idea');
 assert.equal(await pet.locator('#bubble,#drop-zone,#pet-fruit-count').count(),0);
 assert.doesNotMatch(await pet.locator('body').innerText(),/[\u4e00-\u9fffA-Za-z]/,'Desktop has no visible text');
 await pet.evaluate(()=>document.querySelector('#test-file').remove());
 const box=await pet.locator('#pet').boundingBox();
 await pet.screenshot({path:path.join(root,'test-results','02-desktop-transparent.png'),omitBackground:true,clip:box});
 await panel.locator('#travel').click();await panel.waitForFunction(()=>document.querySelector('#headline').textContent.includes('准备去'));
 await panel.screenshot({path:path.join(root,'test-results','03-returned.png')});
 const saved=JSON.parse(await fs.readFile(path.join(data,'plant.json'),'utf8'));assert.equal(saved.growth,2);assert.equal(saved.inspirations.length,2);assert.equal(saved.owner,'device');assert.deepEqual(errors,[]);
 console.log(JSON.stringify({ok:true,checks:['往返','虚拟投喂','落叶清理','浇水','吹风','真实文件拖放到灵感文件夹','已在目标文件夹的文件也结实','桌面无文字','成长持久化'],data}));
}finally{await app.close();}
