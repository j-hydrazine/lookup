// Run with the regular coordinator stopped. Input uses the supported Iris RPC.
import {_electron as electron} from 'playwright';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
const run=promisify(execFile),root=path.resolve(import.meta.dirname,'..');
const config=JSON.parse(await fs.readFile(path.join(root,'.data/hardware.json'),'utf8'));
const saved=JSON.parse(await fs.readFile(path.join(root,'.data/plant.json'),'utf8'));
const data=path.join(root,'.data','simple-controls-hardware-'+Date.now());await fs.mkdir(data,{recursive:true});
await fs.writeFile(path.join(data,'hardware.json'),JSON.stringify(config));await fs.writeFile(path.join(data,'plant.json'),JSON.stringify(saved));
async function cli(args){const {stdout}=await run(path.join(config.workspace,'.venv/bin/python'),[path.join(config.workspace,'mosaico.py'),'iris',...args,'--project',config.project,'--device-id',config.deviceId,'--json'],{cwd:config.workspace,timeout:20000});const result=JSON.parse(stdout.trim());assert.ok(result.ok);return result;}
async function pointer(kind,x,y){const b=Buffer.alloc(12);b[0]=kind;b.writeInt16LE(x,2);b.writeInt16LE(y,4);await cli(['rpc','0x1001','1','--payload-hex',b.toString('hex')]);}
async function tap(x,y){await pointer(0,x,y);await pointer(2,x,y);}
const before=await cli(['device-status']);assert.equal(before.device.project_name,'tree_companion_demo');assert.equal(before.device.firmware_mode,'normal');
const app=await electron.launch({args:[root],env:{...process.env,TREE_DEMO_DATA:data,TREE_DEMO_HARDWARE:'1'}}),errors=[];
app.on('window',p=>p.on('pageerror',e=>errors.push(e.message)));
try{
 let panel,desktop;
 for(let i=0;i<100;i++){panel=app.windows().find(p=>p.url().endsWith('index.html'));desktop=app.windows().find(p=>p.url().endsWith('desktop.html'));if(panel&&desktop)break;await new Promise(r=>setTimeout(r,100));}
 await panel.waitForSelector('#device-rest');
 await panel.evaluate(async()=>{window.hwState=await window.tree.ready('device');window.tree.onState(s=>window.hwState=s);});
 await panel.waitForFunction(()=>window.hwState.hardware.connected,null,{timeout:20000});
 await tap(130,445);await panel.waitForFunction(()=>window.hwState.wellbeing.phase==='inviting');
 await desktop.locator('#rest-tree-hit').waitFor({state:'visible'});
 await pointer(0,240,220);await pointer(1,240,300);await pointer(2,240,300);
 await panel.waitForFunction(()=>window.hwState.wellbeing.phase==='observing');
 assert.equal(await panel.evaluate(()=>window.hwState.wellbeing.ignored),(saved.wellbeing?.ignored||0)+1);
 await panel.waitForTimeout(2100);
 for(const kind of ['shake','stretch','peek','dance','listen','rain']){
  await tap(240,240);await panel.waitForFunction(kind=>window.hwState.ambient.event?.kind===kind,kind);
 }
 await panel.waitForTimeout(1000);
 const rainCapture=await cli(['screenshot',path.join(root,'test-results/simple-controls-hardware-rain.png')]);
 await tap(350,445);await panel.waitForFunction(()=>window.hwState.scene?.status==='playing',null,{timeout:20000});
 await tap(240,240);await panel.waitForFunction(()=>!window.hwState.scene,null,{timeout:15000});
 await panel.locator('#device').dblclick({delay:80});await panel.waitForFunction(()=>window.hwState.owner==='desktop'&&!window.hwState.transfer,null,{timeout:15000});
 assert.equal(await desktop.locator('#pet-tools button').count(),2);
 await desktop.locator('#pet-refresh').click();await panel.waitForFunction(()=>window.hwState.ambient.event===null);
 await desktop.locator('#pet').dblclick({position:{x:130,y:125},delay:80});
 await panel.waitForFunction(()=>window.hwState.owner==='device'&&!window.hwState.transfer,null,{timeout:15000});
 const state=await panel.evaluate(()=>window.hwState);assert.equal(state.growth,saved.growth);assert.deepEqual(errors,[]);
 const after=await cli(['device-status']);assert.equal(after.device.boot_id_text,before.device.boot_id_text);assert.equal(after.device.stale,false);
 const result={ok:true,checks:['hardware rest button','hardware downward swipe rejects','hardware six animated daily states including rain','hardware canopy start and stop','preview to desktop with hardware visibility','desktop double tap returns to physical device','growth unchanged'],before,after,rainCapture,data};
 await fs.writeFile(path.join(root,'test-results/simple-controls-hardware.json'),JSON.stringify(result,null,2));console.log(JSON.stringify({ok:true,checks:result.checks,deviceId:after.device_id,bootId:after.device.boot_id_text}));
}finally{await app.close();}
