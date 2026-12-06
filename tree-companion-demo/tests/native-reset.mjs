import {chromium} from 'playwright';
import assert from 'node:assert/strict';
const browser=await chromium.launch({channel:'chrome',headless:true});
try{
 const page=await browser.newPage({viewport:{width:1200,height:900}});let state;
 page.on('response',r=>{const header=r.headers()['x-mosaico-state'];if(header)state=JSON.parse(header);});
 const wait=async predicate=>{const end=Date.now()+12000;while(!predicate()){assert.ok(Date.now()<end,JSON.stringify(state));await page.waitForTimeout(50);}};
 await page.goto(process.env.TREE_SIM_URL||'http://127.0.0.1:8798');
 await page.waitForFunction(()=>document.querySelector('#screen').naturalWidth===480);
 const screen=page.locator('#screen');
 if(state.simulation.paused)await page.locator('#pause').click();
 await page.locator('#reset').click();await page.waitForTimeout(650);
 async function tap(x,y){const b=await screen.boundingBox();await screen.click({position:{x:(479-y)*b.width/480,y:x*b.height/480},delay:90});}
 async function plant(){
  await tap(240,380);await wait(()=>state.intro_step===1);await page.waitForTimeout(600);
  await tap(240,380);await wait(()=>state.intro_step===2);await page.waitForTimeout(600);
  await tap(240,405);await wait(()=>state.intro_step===3);
 }
 await plant();assert.equal(state.reset_available,false);
 for(let growth=2;growth<=6;growth+=2){await tap(120,445);await wait(()=>state.growth===growth);assert.equal(state.reset_available,false);await page.waitForTimeout(3300);}
 await wait(()=>state.reset_available);
 await screen.screenshot({path:'test-results/native-reset-mature.png'});
 await tap(422,50);await wait(()=>state.reset_confirm);
 await screen.screenshot({path:'test-results/native-reset-confirm.png'});
 await tap(120,445);await page.waitForTimeout(500);
 assert.equal(state.scene_mode,0);assert.equal(state.reset_confirm,true);assert.equal(state.ambient_kind,0);
 await tap(130,286);await wait(()=>!state.reset_confirm);assert.equal(state.growth,6);assert.equal(state.intro_step,3);
 await tap(422,50);await wait(()=>state.reset_confirm);
 await tap(330,286);await wait(()=>state.intro_step===0);
 assert.equal(state.growth,0);assert.equal(state.reset_available,false);assert.equal(state.reset_confirm,false);
 await screen.screenshot({path:'test-results/native-reset-opening.png'});
 await page.waitForTimeout(600);await plant();
 assert.equal(state.growth,0);assert.equal(state.reset_available,false);
 console.log(JSON.stringify({ok:true,checks:['hidden during nursery and care','visible at maturity','confirmation blocks background','cancel retains growth','confirm returns to opening','new planting starts from zero']}));
}finally{await browser.close();}
