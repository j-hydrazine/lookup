// Uses the configured existing Iris Gateway. Quit the regular desktop app first
// so only one coordinator sends tree state. No firmware installation is performed.
import {_electron as electron} from 'playwright';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
const run=promisify(execFile),root=path.resolve(import.meta.dirname,'..');
const config=JSON.parse(await fs.readFile(path.join(root,'.data/hardware.json'),'utf8'));
const saved=JSON.parse(await fs.readFile(path.join(root,'.data/plant.json'),'utf8'));
const data=path.join(root,'.data','projection-hardware-'+Date.now());
await fs.mkdir(data,{recursive:true});
await fs.writeFile(path.join(data,'hardware.json'),JSON.stringify(config));
await fs.writeFile(path.join(data,'plant.json'),JSON.stringify(saved));
async function cli(args){
 const {stdout}=await run(path.join(config.workspace,'.venv/bin/python'),[path.join(config.workspace,'mosaico.py'),'iris',...args,'--project',config.project,'--device-id',config.deviceId,'--json'],{cwd:config.workspace,timeout:20000});
 const result=JSON.parse(stdout.trim());assert.ok(result.ok,JSON.stringify(result));return result;
}
async function tap(x,y){
 for(const kind of [0,2]){
  const payload=Buffer.alloc(12);payload[0]=kind;payload.writeInt16LE(x,2);payload.writeInt16LE(y,4);
  await cli(['rpc','0x1001','1','--payload-hex',payload.toString('hex')]);await new Promise(r=>setTimeout(r,150));
 }
}
const before=await cli(['device-status']);
assert.equal(before.device.project_name,'tree_companion_demo');assert.equal(before.device.firmware_mode,'normal');
const app=await electron.launch({args:[root],env:{...process.env,TREE_DEMO_DATA:data,TREE_DEMO_HARDWARE:'1'},timeout:60000});
try{
 let panel;
 for(let i=0;i<100;i++){panel=app.windows().find(p=>p.url().endsWith('index.html'));if(panel)break;await new Promise(r=>setTimeout(r,100));}
 await panel.waitForSelector('#projection-display');
 await panel.evaluate(async()=>{window.tree.onState(s=>{window.testTreeState=s;});window.testTreeState=await window.tree.ready('device');});
 await panel.waitForFunction(()=>window.testTreeState.hardware.connected,null,{timeout:20000});
 const target=await app.evaluate(({screen})=>screen.getAllDisplays().find(d=>!d.internal&&d.id!==screen.getPrimaryDisplay().id&&d.label==='LONTIUM'));
 assert.ok(target,'Expected the configured LONTIUM projector in extended mode');
 await panel.selectOption('#projection-display',String(target.id));
 await panel.waitForFunction(()=>window.testTreeState.projection.ready);
 await tap(350,445);
 await panel.waitForFunction(()=>{const s=window.testTreeState;return s.scene?.hardware&&s.scene.output==='projection'&&s.scene.status==='playing';},null,{timeout:15000});
 // Device screenshots use the same control transport and may exceed the live
 // RPC deadline. Capture the device after the interaction, not during playback.
 await panel.waitForFunction(()=>{const s=window.testTreeState;return s.scene&&Date.now()-s.scene.startedAt>13500;},null,{timeout:20000});
 const projection=app.windows().find(p=>p.url().endsWith('projection.html'));
 // Read the canvas directly: OS compositor screenshots can stall background
 // control subprocesses during this hardware timing test.
 const canvasImage=await projection.evaluate(()=>document.querySelector('canvas').toDataURL('image/png').split(',')[1]);
 await fs.writeFile(path.join(root,'test-results/projection-hardware-canopy.png'),Buffer.from(canvasImage,'base64'));
 const during=await panel.evaluate(()=>window.tree.ready('device'));
 assert.equal(during.scene?.status,'playing');assert.equal(during.scene.output,'projection');
 assert.ok(await projection.evaluate(()=>{
  const c=document.querySelector('canvas'),p=c.getContext('2d').getImageData(0,0,c.width,c.height).data;
  let lit=0;for(let i=0;i<p.length;i+=4)if(p[i]||p[i+1]||p[i+2])lit++;
  return lit>c.width*c.height*.5;
 }));
 await tap(240,240);
 await panel.waitForFunction(()=>!window.testTreeState.scene,null,{timeout:12000});
 const after=await panel.evaluate(()=>window.tree.ready('device'));
 assert.ok(!after.log.some(entry=>entry.text.includes('连接中断')),'A disconnect must not masquerade as a successful touch stop.');
 assert.equal(after.growth,saved.growth);assert.equal(after.plantId,saved.plantId);assert.equal(after.owner,'device');
 await projection.waitForFunction(()=>{
  const c=document.querySelector('canvas'),p=c.getContext('2d').getImageData(0,0,c.width,c.height).data;
  for(let i=0;i<p.length;i+=4)if(p[i]||p[i+1]||p[i+2])return false;return true;
 });
 let reconciled=false;
 for(let i=0;i<60;i++){
  const live=await panel.evaluate(()=>window.tree.ready('device'));
  if(live.hardware.connected&&live.hardware.sceneMode===0){reconciled=true;break;}
  await new Promise(r=>setTimeout(r,250));
 }
 assert.ok(reconciled,'The device must acknowledge return to the daily tree before acceptance.');
 const events=(await fs.readFile(path.join(data,'window-events.jsonl'),'utf8')).trim().split('\n').map(line=>JSON.parse(line));
 assert.ok(events.findIndex(e=>e.event==='hardware-action'&&e.name==='canopy-stop')>=0);
 assert.ok(events.findIndex(e=>e.event==='hardware-action'&&e.name==='canopy-stop')<events.findIndex(e=>e.event==='canopy-finished'));
 const returned=await cli(['screenshot',path.join(root,'test-results/projection-hardware-return.png')]);
 const device=await cli(['device-status']);
 assert.equal(device.device.boot_id_text,before.device.boot_id_text);
 const result={ok:true,checks:['实机 CANOPY 指针输入触发独立投影','小屏准备握手后同步播放','HDMI 画布实际显示树冠','实机指针输入收起后投影全黑','实机确认恢复日常小树','保留原树身份和成长','固件与启动未改变'],before,device,during,after,returned,data};
 await fs.writeFile(path.join(root,'test-results/projection-hardware.json'),JSON.stringify(result,null,2));
 console.log(JSON.stringify({ok:true,deviceId:device.device_id,bootId:device.device.boot_id_text,growth:after.growth,checks:result.checks}));
}finally{await app.close();}
