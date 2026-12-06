import {_electron as electron} from 'playwright';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
const run=promisify(execFile),root=path.resolve(import.meta.dirname,'..');
const config=JSON.parse(await fs.readFile(path.join(root,'.data/hardware.json'),'utf8'));
const data=path.join(root,'.data','canopy-hardware-'+Date.now());
await fs.mkdir(data,{recursive:true});await fs.writeFile(path.join(data,'hardware.json'),JSON.stringify(config));
await fs.writeFile(path.join(data,'plant.json'),JSON.stringify({growth:8}));
async function cli(args){const {stdout}=await run(path.join(config.workspace,'.venv/bin/python'),[path.join(config.workspace,'mosaico.py'),'iris',...args,'--project',config.project,'--device-id',config.deviceId,'--json'],{cwd:config.workspace,timeout:20000});return JSON.parse(stdout.trim());}
async function tap(x,y){for(const kind of [0,2]){const payload=Buffer.alloc(12);payload[0]=kind;payload.writeInt16LE(x,2);payload.writeInt16LE(y,4);await cli(['rpc','0x1001','1','--payload-hex',payload.toString('hex')]);await new Promise(r=>setTimeout(r,150));}}
const app=await electron.launch({args:[root],env:{...process.env,TREE_DEMO_DATA:data,TREE_DEMO_HARDWARE:'1'},timeout:60000});
try {
 let panel,overlay;
 for(let i=0;i<100;i++){panel=app.windows().find(p=>p.url().endsWith('index.html'));overlay=app.windows().find(p=>p.url().endsWith('desktop.html'));if(panel&&overlay)break;await new Promise(r=>setTimeout(r,100));}
 await panel.waitForFunction(()=>document.querySelector('#device-status').textContent.includes('实机已连接'),null,{timeout:20000});
 await tap(350,445);
 await overlay.waitForFunction(()=>document.querySelector('#canopy-label').textContent.includes('小屏里'),null,{timeout:12000});
 const sprout=await cli(['screenshot',path.join(root,'test-results/canopy-hardware-sprout.png')]);
 await overlay.waitForFunction(()=>document.querySelector('#canopy-label').textContent.includes('在树荫里'),null,{timeout:20000});
 const trunk=await cli(['screenshot',path.join(root,'test-results/canopy-hardware-trunk.png')]);
 await overlay.screenshot({path:path.join(root,'test-results/canopy-hardware-desktop.png'),omitBackground:true});
 const during=await overlay.evaluate(()=>window.tree.ready('desktop'));
 assert.equal(during.scene.status,'playing');assert.equal(during.scene.hardware,true);
 await tap(240,240);await overlay.waitForSelector('#canopy-ui',{state:'hidden',timeout:12000});
 const after=await overlay.evaluate(()=>window.tree.ready('desktop'));
 assert.equal(after.growth,8);assert.equal(after.scene,null);assert.equal(after.owner,'device');
 await overlay.waitForTimeout(1000);
 const returned=await cli(['screenshot',path.join(root,'test-results/canopy-hardware-return.png')]);
 const device=await cli(['device-status']);
 await fs.writeFile(path.join(root,'test-results/canopy-hardware.json'),JSON.stringify({ok:true,checks:['实机CANOPY触摸触发','准备确认后两端播放','实机留根、桌面树荫','实机触摸收起','成长保留'],sprout,trunk,returned,device},null,2));
 console.log(JSON.stringify({ok:true,deviceId:config.deviceId,bootId:device.boot_id,growth:after.growth}));
} finally {await app.close();}
