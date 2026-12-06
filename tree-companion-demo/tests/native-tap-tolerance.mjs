import {chromium} from 'playwright';
import assert from 'node:assert/strict';

const browser=await chromium.launch({channel:'chrome',headless:true});
try {
 const page=await browser.newPage({viewport:{width:1200,height:900}});
 let state;
 const errors=[];
 page.on('pageerror',error=>errors.push(error.message));
 page.on('response',response=>{
  const header=response.headers()['x-mosaico-state'];
  if(header)state=JSON.parse(header);
 });
 const wait=async predicate=>{
  const deadline=Date.now()+10000;
  while(!predicate()){
   assert.ok(Date.now()<deadline,`native state timed out: ${JSON.stringify(state)}`);
   await page.waitForTimeout(50);
  }
 };
 await page.goto(process.env.TREE_SIM_URL||'http://127.0.0.1:8798');
 await page.waitForFunction(()=>document.querySelector('#screen').naturalWidth===480);
 const screen=page.locator('#screen');
 if(state.simulation.paused)await page.locator('#pause').click();
 await page.locator('#reset').click();await page.waitForTimeout(650);
 const point=async(x,y)=>{
  const b=await screen.boundingBox();
  return {x:b.x+(479-y)*b.width/480,y:b.y+x*b.height/480};
 };
 async function tap(x,y,dx=0,dy=0){
  const start=await point(x,y),end=await point(x+dx,y+dy);
  await page.mouse.move(start.x,start.y);await page.mouse.down();
  await page.waitForTimeout(60);
  if(dx||dy){await page.mouse.move(end.x,end.y,{steps:2});await page.waitForTimeout(50);}
  await page.mouse.up();
 }
 await tap(240,380);await wait(()=>state.intro_step===1);await page.waitForTimeout(600);
 await tap(240,380);await wait(()=>state.intro_step===2);await page.waitForTimeout(600);
 await tap(240,405);await wait(()=>state.intro_step===3);
 for(let growth=2;growth<=6;growth+=2){
  await tap(120,445);await wait(()=>state.growth===growth);await page.waitForTimeout(3300);
 }
 for(let kind=1;kind<=7;kind++){
  await tap(240,240,7,6);
  await wait(()=>state.ambient_kind===kind%7);
  assert.equal(state.growth,6);assert.equal(state.visible,1);
 }
 await tap(240,240,18,0);await wait(()=>state.ambient_kind===1);
 const before=state.tick;
 await tap(240,240,40,0);await wait(()=>state.tick>before+20);
 assert.equal(state.ambient_kind,1,'drag does not cycle the state');
 const p=await point(240,240);
 await page.mouse.dblclick(p.x,p.y,{delay:80});await wait(()=>state.visible===0);
 assert.equal(state.ambient_kind,1,'double tap does not add a single-tap action');
 await page.waitForTimeout(500);
 await page.mouse.dblclick(p.x,p.y,{delay:80});await wait(()=>state.visible===1);
 assert.equal(state.ambient_kind,1);
 assert.deepEqual(errors,[]);
 await screen.screenshot({path:'test-results/native-tap-tolerance.png'});
 console.log(JSON.stringify({ok:true,checks:['green tree introduction and care','seven states with finger wobble','18px movement accepted','40px drag rejected','double tap travels and returns without cycling','growth preserved']}));
} finally {await browser.close();}
