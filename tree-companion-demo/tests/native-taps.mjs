import {chromium} from 'playwright';
import assert from 'node:assert/strict';
const browser=await chromium.launch({channel:'chrome',headless:true});
try {
 const page=await browser.newPage({viewport:{width:800,height:800}});let state;
 page.on('response',r=>{const h=r.headers()['x-mosaico-state'];if(h)state=JSON.parse(h);});
 await page.goto(process.env.TREE_SIM_URL||'http://127.0.0.1:8794');await page.waitForFunction(()=>document.querySelector('#screen').naturalWidth===480);
 await page.locator('#reset').click();await page.waitForTimeout(200);
 const tree=page.locator('#screen');
 for(let kind=1;kind<=7;kind++){
  await tree.click({position:{x:240,y:240}});await page.waitForTimeout(650);
  assert.equal(state.ambient_kind,kind%7);assert.equal(state.growth,0);
  if(kind===6){await page.waitForTimeout(1200);await tree.screenshot({path:'test-results/native-tap-rain.png'});}
 }
 await tree.dblclick({position:{x:240,y:240},delay:80});await page.waitForTimeout(650);
 assert.equal(state.ambient_kind,0);assert.equal(state.visible,1);
 const box=await tree.boundingBox();
 await page.mouse.move(box.x+240,box.y+240);await page.mouse.down();await page.mouse.move(box.x+300,box.y+240,{steps:3});await page.mouse.up();await page.waitForTimeout(650);
 assert.equal(state.ambient_kind,0);
 await tree.click({position:{x:130,y:445}});await page.waitForTimeout(650);
 assert.equal(state.growth,0,'rest does not water or grow the tree');assert.equal(state.scene_mode,0);
 await tree.click({position:{x:350,y:445}});await page.waitForTimeout(300);
 assert.equal(state.scene_mode,2,'bottom-right button starts canopy');
 await tree.click({position:{x:240,y:240}});await page.waitForTimeout(300);assert.equal(state.scene_mode,0);
 console.log(JSON.stringify({ok:true,checks:['native seven daily states including rain','native double tap suppresses single','offline keeps tree','drag cancelled','bottom rest does not grow tree','bottom canopy starts and stops']}));
} finally {await browser.close();}
