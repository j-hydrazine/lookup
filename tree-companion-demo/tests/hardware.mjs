import {_electron as electron} from 'playwright';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {createRequire} from 'node:module';
const require=createRequire(import.meta.url),{decode}=require('../desktop/hardware.cjs');
const run=promisify(execFile),root=path.resolve(import.meta.dirname,'..');
const config=JSON.parse(await fs.readFile(path.join(root,'.data/hardware.json'),'utf8'));
const data=path.join(root,'.data','hardware-test-'+Date.now());await fs.mkdir(data,{recursive:true});await fs.writeFile(path.join(data,'hardware.json'),JSON.stringify(config));
const common=['--project',config.project,'--device-id',config.deviceId,'--json'];
async function cli(args){const {stdout}=await run(path.join(config.workspace,'.venv/bin/python'),[path.join(config.workspace,'mosaico.py'),'iris',...args,...common],{cwd:config.workspace,timeout:15000});return JSON.parse(stdout.trim());}
async function tap(x,y){for(const kind of [0,2]){const b=Buffer.alloc(12);b[0]=kind;b.writeInt16LE(x,2);b.writeInt16LE(y,4);await cli(['rpc','0x1001','1','--payload-hex',b.toString('hex')]);await new Promise(r=>setTimeout(r,150));}}
const app=await electron.launch({args:[root],env:{...process.env,TREE_DEMO_DATA:data,TREE_DEMO_HARDWARE:'1'},timeout:60000});
try{
 let panel;for(let i=0;i<100;i++){panel=app.windows().find(p=>p.url().endsWith('index.html'));if(panel)break;await new Promise(r=>setTimeout(r,100));}assert.ok(panel);await panel.waitForSelector('#travel');await panel.waitForFunction(()=>document.querySelector('#device-status').textContent.includes('实机已连接'),null,{timeout:20000});
 await tap(240,240);await panel.waitForFunction(()=>document.querySelector('#ambient-status').textContent.includes('拍一下切换'));
 await panel.locator('#device').dblclick({delay:80});await panel.waitForFunction(()=>document.querySelector('#headline').textContent.includes('已经来到'));
 await panel.evaluate(()=>window.tree.action('food'));await panel.waitForFunction(()=>document.querySelector('#growth').textContent==='第 1 次成长');
 await panel.locator('#travel').click();await panel.waitForFunction(()=>document.querySelector('#headline').textContent.includes('准备去'));
 const capture=await cli(['screenshot',path.join(root,'test-results/device-returned.png')]);
 await panel.screenshot({path:path.join(root,'test-results/04-hardware-connected.png')});
 const state=decode(await cli(['rpc','0x2400','1','--payload','v1 3 1 1 0 1']));assert.equal(state.growth,1);assert.equal(state.visible,1);
 await fs.writeFile(path.join(root,'test-results/hardware.json'),JSON.stringify({ok:true,state,capture,checks:['设备单拍切换日常状态、面板双击触发桌面迁移','桌面投喂成长','返回真实小屏保留成长'],data},null,2));
 console.log(JSON.stringify({ok:true,state,deviceId:config.deviceId}));
}finally{await app.close();}
