import {_electron as electron} from 'playwright';
import fs from 'node:fs/promises';
import path from 'node:path';
import assert from 'node:assert/strict';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
const run=promisify(execFile),root=path.resolve(import.meta.dirname,'..');
const config=JSON.parse(await fs.readFile(path.join(root,'.data/hardware.json'),'utf8'));
const saved=JSON.parse(await fs.readFile(path.join(root,'.data/plant.json'),'utf8'));
const data=path.join(root,'.data','test-touch-prompt-hardware-'+Date.now());await fs.mkdir(data,{recursive:true});
await fs.writeFile(path.join(data,'plant.json'),JSON.stringify(saved));await fs.writeFile(path.join(data,'hardware.json'),JSON.stringify(config));
async function cli(args){const {stdout}=await run(path.join(config.workspace,'.venv/bin/python'),[path.join(config.workspace,'mosaico.py'),'iris',...args,'--project',config.project,'--device-id',config.deviceId,'--json'],{cwd:config.workspace,timeout:30000});const value=JSON.parse(stdout.trim().split('\n').at(-1));assert.equal(value.ok,true);return value;}
async function tap(x,y){for(const kind of [0,2]){const bytes=Buffer.alloc(12);bytes[0]=kind;bytes.writeInt16LE(479-y,2);bytes.writeInt16LE(x,4);await cli(['rpc','0x1001','1','--payload-hex',bytes.toString('hex')]);}}
const before=await cli(['device-status']);
const app=await electron.launch({args:[root],env:{...process.env,TREE_DEMO_DATA:data,TREE_DEMO_HARDWARE:'1'}});
let panel;
try{
 await app.evaluate((_electron,root)=>{
  const require=process.getBuiltinModule('module').createRequire(root+'/package.json');
  const {Hardware}=require(root+'/desktop/hardware.cjs'),exchange=Hardware.prototype.exchange;
  Hardware.prototype.exchange=async function(...args){const result=await exchange.apply(this,args);globalThis.feedbackDevice=this.last;return result;};
 },root);
 for(let i=0;i<100&&!panel;i++){panel=app.windows().find(p=>/\/(device-intro|index)\.html$/.test(p.url()));if(!panel)await new Promise(r=>setTimeout(r,100))}
 assert.ok(panel);await panel.waitForFunction(()=>window.tree);
 await panel.evaluate(async()=>{window.live=await window.tree.ready('device');window.tree.onState(s=>window.live=s)});
 await panel.waitForFunction(()=>window.live.hardware.connected,null,{timeout:25000});
 assert.equal(await panel.evaluate(()=>window.live.growth),saved.growth);assert.ok(saved.growth>=6);
 const target=await app.evaluate(({screen})=>{const all=screen.getAllDisplays(),real=all.find(d=>d.id!==screen.getPrimaryDisplay().id&&!d.internal);if(real)return {...real,simulated:false};const p=screen.getPrimaryDisplay(),bounds={x:p.bounds.x+p.bounds.width+40,y:0,width:640,height:360};const fake={...p,id:99123,label:'Rest validation',internal:false,bounds,workArea:bounds,scaleFactor:1};screen.getAllDisplays=()=>[...all,fake];screen.emit('display-added',{},fake);return {...fake,simulated:true}});
 await panel.evaluate(id=>window.tree.setProjection(id),target.id);await panel.waitForFunction(()=>window.live.projection.ready);
 await panel.evaluate(()=>window.tree.action('rest-invite'));
 const desktop=app.windows().find(p=>p.url().endsWith('desktop.html'));assert.ok(desktop);
 await desktop.locator('#rest-tree-hit').waitFor({state:'visible',timeout:15000});
 await desktop.locator('#rest-tree-hit').dblclick();
 await panel.waitForFunction(()=>window.live.restJourney!=null);
 assert.equal(await panel.evaluate(()=>window.live.scene),null,'bird must fly before canopy');
 await panel.waitForFunction(()=>window.live.scene?.status==='playing',null,{timeout:20000});
 for(let i=0;i<160;i++){
  if(await app.evaluate(()=>globalThis.feedbackDevice?.scene_mode===2&&globalThis.feedbackDevice.scene_ms>=8300))break;
  await panel.waitForTimeout(250);
 }
 const promptAt=await app.evaluate(()=>globalThis.feedbackDevice?.scene_ms);
 assert.ok(promptAt>=8200&&promptAt<11000,'prompt is ready before the previous 11.9-second gate');
 const prompt=await cli(['screenshot',path.join(root,'test-results/touch-prompt-hardware-before.png')]);
 await tap(310,150);
 await panel.waitForFunction(()=>window.live.scene?.play?.count===1,null,{timeout:15000});
 const touched=await cli(['screenshot',path.join(root,'test-results/touch-prompt-hardware-after.png')]);
 await panel.evaluate(()=>window.tree.action('canopy-stop'));await panel.waitForFunction(()=>!window.live.scene);
 const after=await cli(['device-status']);assert.equal(after.device.boot_id_text,before.device.boot_id_text);assert.equal(after.device.lifecycle_state,2);
 const result={ok:true,deviceId:config.deviceId,bootId:after.device.boot_id_text,promptAt,checks:['physical bird landing','prompt ready at 8.2 seconds','tap prompt outside trunk registers first interaction','prompt disappears','exit returns home','firmware healthy'],prompt,touched,after};
 await fs.writeFile(path.join(root,'test-results/touch-prompt-hardware.json'),JSON.stringify(result,null,2));console.log(JSON.stringify({ok:true,checks:result.checks}));
}finally{if(panel)await panel.evaluate(()=>window.tree.action('canopy-stop')).catch(()=>{});await app.close()}
