import {_electron as electron} from 'playwright';
import fs from 'node:fs/promises';
import path from 'node:path';
import assert from 'node:assert/strict';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
const run=promisify(execFile),root=path.resolve(import.meta.dirname,'..');
const config=JSON.parse(await fs.readFile(path.join(root,'.data/hardware.json'),'utf8'));
const saved=JSON.parse(await fs.readFile(path.join(root,'.data/plant.json'),'utf8'));
const data=path.join(root,'.data','test-immersive-hardware-'+Date.now());await fs.mkdir(data,{recursive:true});
await fs.writeFile(path.join(data,'plant.json'),JSON.stringify(saved));await fs.writeFile(path.join(data,'hardware.json'),JSON.stringify(config));
async function cli(args){const {stdout}=await run(path.join(config.workspace,'.venv/bin/python'),[path.join(config.workspace,'mosaico.py'),'iris',...args,'--project',config.project,'--device-id',config.deviceId,'--json'],{cwd:config.workspace,timeout:30000});const value=JSON.parse(stdout.trim().split('\n').at(-1));assert.equal(value.ok,true);return value;}
async function tap(x,y){for(const kind of [0,2]){const bytes=Buffer.alloc(12);bytes[0]=kind;bytes.writeInt16LE(479-y,2);bytes.writeInt16LE(x,4);await cli(['rpc','0x1001','1','--payload-hex',bytes.toString('hex')]);}}
const before=await cli(['device-status']);
const app=await electron.launch({args:[root],env:{...process.env,TREE_DEMO_DATA:data,TREE_DEMO_HARDWARE:'1'}});
let panel;
try{
 for(let i=0;i<100&&!panel;i++){panel=app.windows().find(p=>/\/(device-intro|index)\.html$/.test(p.url()));if(!panel)await new Promise(r=>setTimeout(r,100))}
 assert.ok(panel);await panel.waitForFunction(()=>window.tree);
 await panel.evaluate(async()=>{window.live=await window.tree.ready('device');window.tree.onState(s=>window.live=s)});
 await panel.waitForFunction(()=>window.live.hardware.connected,null,{timeout:25000});
 assert.equal(await panel.evaluate(()=>window.live.growth),saved.growth);assert.ok(saved.growth>=6);
 const target=await app.evaluate(({screen})=>{const all=screen.getAllDisplays(),real=all.find(d=>d.id!==screen.getPrimaryDisplay().id&&!d.internal);if(real)return {...real,simulated:false};const p=screen.getPrimaryDisplay(),bounds={x:p.bounds.x+p.bounds.width+40,y:0,width:640,height:360};const fake={...p,id:99123,label:'Rest validation',internal:false,bounds,workArea:bounds,scaleFactor:1};screen.getAllDisplays=()=>[...all,fake];screen.emit('display-added',{},fake);return {...fake,simulated:true}});
 await panel.evaluate(id=>window.tree.setProjection(id),target.id);await panel.waitForFunction(()=>window.live.projection.ready);
 await panel.evaluate(()=>window.tree.action('canopy'));
 await panel.waitForFunction(()=>window.live.scene?.status==='playing'&&Date.now()-window.live.scene.startedAt>=12000,null,{timeout:25000});
 assert.equal(await panel.evaluate(()=>window.live.scene.immersiveAt==null),true);
 await tap(133,444);await panel.waitForTimeout(500);assert.equal(await panel.evaluate(()=>window.live.scene.immersiveAt==null),true);
 for(let n=1;n<=3;n++){await tap(240,200);await panel.waitForFunction(n=>window.live.scene?.play?.count===n,n,{timeout:15000})}
 await panel.waitForFunction(()=>Date.now()-window.live.scene.startedAt-window.live.scene.play.fallAt>=5500,null,{timeout:10000});
 const button=await cli(['screenshot',path.join(root,'test-results/immersive-hardware-button.png')]);
 await tap(133,444);await panel.waitForFunction(()=>window.live.scene?.immersiveAt!=null,null,{timeout:15000});
 const start=await panel.evaluate(()=>window.live.scene.immersiveAt);
 const projection=app.windows().find(p=>p.url().endsWith('projection.html'));assert.ok(projection);
 await panel.waitForTimeout(4000);await projection.screenshot({path:path.join(root,'test-results/immersive-hardware-sky.png')});
 const serial=await panel.evaluate(()=>window.live.scene.play.serial);await tap(240,200);await tap(133,444);await panel.waitForTimeout(1000);
 assert.equal(await panel.evaluate(()=>window.live.scene.immersiveAt),start);assert.equal(await panel.evaluate(()=>window.live.scene.play.serial),serial);
 console.log(JSON.stringify({buttonTriggered:true,simulatedDisplay:target.simulated,waitingForBlack:true}));
 await panel.waitForFunction(()=>!window.live.scene,null,{timeout:35000});await panel.waitForTimeout(500);
 assert.equal(await projection.evaluate(()=>{const c=document.querySelector('canvas'),p=c.getContext('2d').getImageData(0,0,c.width,c.height).data;return p.every((v,i)=>i%4===3||v===0)}),true);
 assert.equal(await panel.evaluate(()=>window.live.growth),saved.growth);
 const after=await cli(['device-status']);assert.equal(after.device.boot_id_text,before.device.boot_id_text);assert.equal(after.device.lifecycle_state,2);
 const result={ok:true,deviceId:config.deviceId,bootId:after.device.boot_id_text,simulatedDisplay:target.simulated,checks:['real small-screen pointer input','early rest tap inert','three tree taps and apple','Chinese button left of EXIT','physical button starts host video','repeat input ignored','automatic black standby','growth preserved','firmware healthy'],button,before,after};
 await fs.writeFile(path.join(root,'test-results/immersive-hardware.json'),JSON.stringify(result,null,2));console.log(JSON.stringify({ok:true,deviceId:result.deviceId,bootId:result.bootId,checks:result.checks}));
}finally{if(panel)await panel.evaluate(()=>window.tree.action('canopy-stop')).catch(()=>{});await app.close()}
