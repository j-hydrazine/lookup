import {chromium} from 'playwright';
import assert from 'node:assert/strict';
const browser=await chromium.launch({channel:'chrome',headless:false});
try{
 const page=await browser.newPage({viewport:{width:1200,height:900}});let state;
 page.on('response',r=>{const h=r.headers()['x-mosaico-state'];if(h)state=JSON.parse(h);});
 await page.goto(process.env.TREE_SIM_URL||'http://127.0.0.1:8801');await page.waitForFunction(()=>document.querySelector('#screen').naturalWidth===480);
 const screen=page.locator('#screen');if(state?.simulation?.paused)await page.locator('#pause').click();await page.locator('#reset').click();await page.waitForTimeout(700);
 async function tap(x,y){const b=await screen.boundingBox();await screen.click({position:{x:(479-y)*b.width/480,y:x*b.height/480},delay:110});await page.waitForTimeout(180);}
 await tap(240,380);await page.waitForTimeout(600);await tap(240,380);await page.waitForTimeout(600);await tap(240,405);
 assert.equal(state.intro_step,3);
 for(let i=0;i<3;i++){await tap(i%2?350:120,445);await page.waitForTimeout(2900);}
 assert.equal(state.growth,6);
 await tap(120,445);
 for(let i=0;i<200&&!(state.scene_mode===2&&state.scene_ms>1500);i++)await page.waitForTimeout(100);
 assert.ok(state.scene_mode===2&&state.scene_ms<7000,'look-up cue is visible during tree growth');
 const cueInk=await page.evaluate(()=>{
  const img=document.querySelector('#screen'),c=document.createElement('canvas');c.width=c.height=480;
  const ctx=c.getContext('2d');ctx.drawImage(img,0,0);const d=ctx.getImageData(190,80,100,320).data;
  let ink=0;for(let i=0;i<d.length;i+=4)if(d[i]<40&&d[i+1]>=30&&d[i+1]<55&&d[i+2]>=45&&d[i+2]<80)ink++;
  return ink;
 });
 assert.ok(cueInk>100,'native midnight-blue pixel text must actually be centered over the tree');
 await screen.screenshot({path:'test-results/canopy-look-up-native.png'});
 for(let i=0;i<200&&!(state.scene_mode===2&&state.scene_ms>12000);i++)await page.waitForTimeout(150);
 assert.ok(state.scene_mode===2&&state.scene_ms>12000);
 await screen.screenshot({path:'test-results/canopy-apple-native-idle.png'});
 await tap(230,190);assert.equal(state.canopy_taps,1);await tap(230,190);await tap(230,190);
 assert.equal(state.canopy_taps,3);assert.ok(state.apple_ms>-10000);
 const id=state.canopy_play_id;await tap(230,190);assert.equal(state.canopy_play_id,id);
 for(let i=0;i<200&&state.apple_ms<3600;i++)await page.waitForTimeout(100);
 assert.ok(state.apple_ms>=3600&&state.apple_ms<4250,'wait for native scene time, not wall time');
 await page.locator('#pause').click();await page.waitForTimeout(200);
 const captured=await page.evaluate(()=>{const img=document.querySelector('#screen'),c=document.createElement('canvas');c.width=c.height=480;const ctx=c.getContext('2d');ctx.drawImage(img,0,0);const d=ctx.getImageData(0,0,480,480).data;let red=0;for(let i=0;i<d.length;i+=4)if(d[i]>140&&d[i]<195&&d[i+1]>65&&d[i+1]<110&&d[i+2]<90)red++;return red;});
 console.log(JSON.stringify({impactMs:state.apple_ms,redPixels:captured}));assert.ok(captured>40,'native apple must actually be visible');
 await screen.screenshot({path:'test-results/canopy-apple-native-impact.png'});await page.locator('#pause').click();
 for(let i=0;i<150&&!state.rest_ready;i++)await page.waitForTimeout(100);
 assert.equal(state.rest_ready,1);
 await screen.screenshot({path:'test-results/immersive-native-button.png'});
 await tap(133,444);assert.equal(state.immersive,1);assert.equal(state.rest_ready,0);
 const restId=state.canopy_play_id;await tap(230,190);assert.equal(state.canopy_play_id,restId);
 await page.selectOption('#speed','2');
 for(let i=0;i<300&&state.scene_mode!==0;i++)await page.waitForTimeout(100);
 assert.equal(state.scene_mode,0,'30-second rest ends without repeating');
 await tap(340,445);assert.equal(state.scene_mode,0);
 console.log(JSON.stringify({ok:true,checks:['native introduction and growth','original rest-to-canopy journey','tree taps counted on release','three taps create one apple','Chinese rest button after apple','rest starts on left button only','30-second automatic end','no retrigger from tree taps']}));
}finally{await browser.close();}
