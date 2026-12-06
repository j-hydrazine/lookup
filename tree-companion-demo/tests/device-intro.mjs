import {chromium} from 'playwright';
import assert from 'node:assert/strict';
const browser=await chromium.launch({channel:'chrome',headless:true});
const errors=[];
try{
 const page=await browser.newPage({viewport:{width:900,height:780},deviceScaleFactor:1});
 page.on('pageerror',e=>errors.push(e.message));
 await page.goto('http://127.0.0.1:8797/renderer/device-intro.html');
 const screen=page.locator('#device-screen');await page.waitForTimeout(500);
 assert.equal((await screen.boundingBox()).width,480);assert.equal((await screen.boundingBox()).height,480);
 assert.equal(await screen.getAttribute('data-step'),'splash');
 await screen.screenshot({path:'test-results/device-intro-splash.png'});
 await page.locator('#enter').click();
 assert.equal(await screen.getAttribute('data-step'),'welcome');
 await page.waitForTimeout(600);await screen.screenshot({path:'test-results/device-intro-welcome.png'});
 await page.locator('#meet').click();
 assert.equal(await screen.getAttribute('data-step'),'choose');
 assert.equal(await page.locator('.tree-card').count(),3);
 // All primary targets must fit inside the actual R60 screen, including corners.
 const safe=await page.evaluate(()=>{
  const s=document.querySelector('#device-screen').getBoundingClientRect();
  return [...document.querySelectorAll('#choose button')].filter(b=>b.getBoundingClientRect().width&&getComputedStyle(b).visibility!=='hidden').every(b=>{
   const r=b.getBoundingClientRect();
   return [[r.left-s.left,r.top-s.top],[r.right-s.left,r.top-s.top],[r.left-s.left,r.bottom-s.top],[r.right-s.left,r.bottom-s.top]].every(([x,y])=>{
    if(x<0||y<0||x>480||y>480)return false;
    const dx=Math.max(60-x,0,x-420),dy=Math.max(60-y,0,y-420);return dx*dx+dy*dy<=3600;
   });
  });
 });assert.equal(safe,true,'controls stay within R60 physical outline');
 await page.waitForTimeout(600);await screen.screenshot({path:'test-results/device-intro-choose.png'});
 await page.locator('[data-tree=pink]').click();assert.equal(await screen.getAttribute('data-choice'),'pink');assert.equal(await page.locator('#previous').isDisabled(),true);
 await page.keyboard.press('End');assert.equal(await screen.getAttribute('data-choice'),'gold');assert.equal(await page.locator('#next').isDisabled(),true);
 await page.keyboard.press('ArrowLeft');assert.equal(await screen.getAttribute('data-choice'),'green');
 const b=await page.locator('#trees').boundingBox();await page.mouse.move(b.x+290,b.y+70);await page.mouse.down();await page.mouse.move(b.x+175,b.y+70,{steps:12});await page.mouse.up();
 assert.equal(await screen.getAttribute('data-choice'),'gold');
 await page.locator('#back').click();await page.locator('#meet').click();assert.equal(await screen.getAttribute('data-choice'),'gold');
 await page.locator('#plant').dblclick();assert.equal(await screen.getAttribute('data-step'),'companion');
 assert.equal(page.url(),'http://127.0.0.1:8797/renderer/device-intro.html','choosing a tree never navigates away');
 assert.equal(await page.locator('#original-flow').getAttribute('src'),'rest-preview.html','uses the original page');
 assert.equal(await page.locator('#companion').getAttribute('data-choice'),'gold');
 const flow=page.frameLocator('#original-flow');
 await flow.getByRole('button',{name:'播放跨屏提醒',exact:true}).click();
 const treeHit=flow.getByRole('button',{name:'双击枝叶，让小鸟飞回小屏并展开投影',exact:true});
 await treeHit.waitFor({state:'visible'});await treeHit.click();
 assert.equal(await flow.locator('#rest-preview').getAttribute('data-phase'),'inviting');
 await treeHit.dblclick();
 await flow.locator('#rest-preview[data-phase="projection"]').waitFor({state:'visible'});
 await page.screenshot({path:'test-results/device-original-flow.png'});
 await page.reload();await page.waitForFunction(()=>document.querySelector('#device-screen').dataset.step==='companion');
 assert.equal(await page.locator('#companion').getAttribute('data-choice'),'gold','refresh preserves selection');
 await page.locator('#restart').click();assert.equal(await page.locator('#original-flow').count(),0,'restart unloads the original animation');
 await page.setViewportSize({width:390,height:740});await page.locator('#enter').click();await page.locator('#meet').click();
 assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
 assert.equal(Math.round((await screen.boundingBox()).height),338);
 assert.equal(await screen.evaluate(el=>getComputedStyle(el).backgroundColor),'rgb(250, 249, 242)');
 assert.equal(await page.evaluate(()=>getComputedStyle(document.body).backgroundColor),'rgb(240, 241, 232)');
 await page.locator('#previous').click();await page.locator('#plant').click();
 assert.equal(await page.locator('#companion').getAttribute('data-choice'),'pink');
 await flow.getByRole('button',{name:'播放跨屏提醒',exact:true}).waitFor({state:'visible'});
 assert.deepEqual(errors,[]);console.log(JSON.stringify({ok:true,checks:['480 square','R60 control safe area','3 original saplings','click swipe keyboard','bounded selection','back retains choice','same preview URL','original page reused','single click ignored','double click bird and projection','refresh persists choice','restart unloads original page','original backgrounds','scaled 390px viewport','no renderer errors']}));
}finally{await browser.close();}
