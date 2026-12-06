import {_electron as electron} from 'playwright';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
const root=path.resolve(import.meta.dirname,'..'),data=await fs.mkdtemp(path.join(root,'.data','test-onboarding-')),out=path.join(root,'test-results');
let app;const errors=[];
async function launch(){
 app=await electron.launch({args:[root],env:{...process.env,TREE_DEMO_DATA:data}});
 app.on('window',p=>p.on('pageerror',e=>errors.push(e.message)));
 for(let i=0;i<100;i++){
  const p=app.windows().find(p=>/\/(index|device-intro)\.html$/.test(p.url()));
  if(p){await p.waitForFunction(()=>document.querySelector('#device-screen')?.dataset.step||document.querySelector('#studio')&&!document.body.classList.contains('intro-loading'));return p;}
  await new Promise(r=>setTimeout(r,100));
 }
 throw Error('Missing studio');
}
const snapshot=p=>p.evaluate(()=>window.tree.ready('device'));
try{
 let panel=await launch();
 assert.equal((await snapshot(panel)).onboarding.step,'splash');
 await panel.locator('#enter').click();
 await panel.screenshot({path:path.join(out,'onboarding-welcome.png')});
 const initial=await snapshot(panel);
 await panel.locator('#meet').click();
 await panel.locator('[data-tree=gold]').click();
 assert.equal((await snapshot(panel)).onboarding.choice,'gold');
 assert.equal((await snapshot(panel)).plantedAt,null);
 await app.close();panel=await launch();
 assert.equal((await snapshot(panel)).onboarding.step,'choose');
 assert.equal((await snapshot(panel)).onboarding.choice,'gold');
 await panel.locator('#choose-title').focus();
 await panel.keyboard.press('Home');
 await panel.waitForFunction(()=>document.querySelector('#tree-name').textContent==='Blossom');
 assert.equal(await panel.locator('#previous').isDisabled(),true);
 await panel.keyboard.press('ArrowRight');
 await panel.waitForFunction(()=>document.querySelector('#tree-name').textContent==='Sprout');
 await panel.waitForTimeout(700);assert.equal(await panel.evaluate(()=>document.documentElement.scrollHeight<=innerHeight),true,'default introduction fits the window');await panel.screenshot({path:path.join(out,'onboarding-choose.png')});
 const b=await panel.locator('#trees').boundingBox();
 await panel.mouse.move(b.x+b.width*.65,b.y+120);await panel.mouse.down();await panel.mouse.move(b.x+b.width*.35,b.y+120,{steps:12});await panel.mouse.up();
 await panel.waitForFunction(()=>document.querySelector('#tree-name').textContent==='Sunny');
 await panel.locator('#back').click();assert.equal((await snapshot(panel)).onboarding.step,'welcome');
 await panel.locator('#meet').click();
 // Save failure must keep the unplanted selection recoverable.
 await fs.mkdir(path.join(data,'plant.tmp'));
 await panel.locator('#plant').click();
 await panel.locator('#intro-error').filter({hasText:'请再试一次'}).waitFor();
 assert.equal((await snapshot(panel)).plantedAt,null);
 await fs.rmdir(path.join(data,'plant.tmp'));
 await panel.locator('#plant').click();
 await panel.locator('#companion').waitFor({state:'visible'});
 const planted=await snapshot(panel);assert.equal(planted.species,'gold');assert.ok(planted.plantedAt);assert.equal(planted.growth,0);assert.equal(planted.plantId,initial.plantId);
 assert.equal(planted.onboarding.step,'complete');assert.ok(panel.url().endsWith('device-intro.html'));
 await panel.evaluate(()=>window.tree.introduce('plant','pink'));
 assert.equal((await snapshot(panel)).plantedAt,planted.plantedAt);
 assert.equal(await panel.locator('#original-flow').getAttribute('src'),'rest-preview.html');
 await panel.frameLocator('#original-flow').getByRole('button',{name:'播放跨屏提醒',exact:true}).waitFor({state:'visible'});
 assert.equal((await snapshot(panel)).scene,null,'the original rehearsal does not open native projection');
 await app.close();panel=await launch();
 await panel.locator('#companion').waitFor({state:'visible'});assert.ok(panel.url().endsWith('device-intro.html'));
 assert.equal(await panel.locator('#device-screen').getAttribute('data-choice'),'gold');
 await panel.locator('#restart').click();await panel.locator('#enter').click();await panel.locator('#meet').click();await panel.locator('#previous').click();await panel.locator('#plant').click();
 await panel.locator('#companion').waitFor({state:'visible'});
 assert.equal((await snapshot(panel)).species,'gold');assert.equal((await snapshot(panel)).plantedAt,planted.plantedAt);
 await app.evaluate(({BrowserWindow})=>BrowserWindow.getAllWindows().find(w=>w.webContents.getURL().endsWith('device-intro.html')).setSize(560,720));
 await panel.waitForTimeout(500);
 assert.equal(await panel.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true,'narrow introduction has no horizontal overflow');
 await panel.screenshot({path:path.join(out,'onboarding-narrow.png')});
 // Resume and retry when planting succeeded but completing enrollment did not.
 await app.close();
 const pending=JSON.parse(await fs.readFile(path.join(data,'plant.json'),'utf8'));pending.onboarding.step='planted';
 await fs.writeFile(path.join(data,'plant.json'),JSON.stringify(pending));panel=await launch();
 await panel.locator('#planted').waitFor({state:'visible'});
 await fs.mkdir(path.join(data,'plant.tmp'));await panel.locator('#start').click();
 await panel.locator('#intro-error').filter({hasText:'请再试一次'}).waitFor();
 assert.equal((await snapshot(panel)).onboarding.step,'planted');
 await fs.rmdir(path.join(data,'plant.tmp'));await panel.locator('#start').click();
 await panel.locator('#companion').waitFor({state:'visible'});
 await app.close();await fs.writeFile(path.join(data,'plant.json'),JSON.stringify({plantId:'existing-tree',growth:9}));panel=await launch();
 assert.equal((await snapshot(panel)).onboarding.step,'complete');assert.equal((await snapshot(panel)).growth,9);assert.equal((await snapshot(panel)).plantId,'existing-tree');
 await panel.locator('#studio').waitFor({state:'visible'});
 assert.deepEqual(errors,[]);
 console.log(JSON.stringify({ok:true,checks:['splash and greeting','three choices','arrow keys and bounds','pointer swipe','resume selection','save failure and retry','single planting','resume planted screen','persistent identity','daily entry without navigation','original subsequent preview embedded unchanged','resume daily without studio','safe replay','no renderer errors'],data}));
}catch(error){console.error('Integration failure',await Promise.all(app.windows().map(async p=>({url:p.url(),step:await p.locator('#device-screen').getAttribute('data-step',{timeout:1000}).catch(()=>null)}))));throw error;}finally{await app?.close();}
