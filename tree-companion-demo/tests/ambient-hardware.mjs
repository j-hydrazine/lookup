import {_electron as electron} from 'playwright';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
const run=promisify(execFile),root=path.resolve(import.meta.dirname,'..');
const config=JSON.parse(await fs.readFile(path.join(root,'.data/hardware.json'),'utf8'));
const saved=JSON.parse(await fs.readFile(path.join(root,'.data/plant.json'),'utf8'));
const data=await fs.mkdtemp(path.join(root,'.data/test-ambient-hardware-'));
await fs.writeFile(path.join(data,'plant.json'),JSON.stringify(saved));
await fs.writeFile(path.join(data,'hardware.json'),JSON.stringify(config));
async function cli(args){
  const {stdout}=await run(path.join(config.workspace,'.venv/bin/python'),[path.join(config.workspace,'mosaico.py'),'iris',...args,'--project',config.project,'--device-id',config.deviceId,'--json'],{cwd:config.workspace,timeout:30000});
  const value=JSON.parse(stdout.trim().split('\n').at(-1));assert.equal(value.ok,true);return value;
}
async function tap(){
  for(const kind of [0,2]){
    const bytes=Buffer.alloc(12);bytes[0]=kind;bytes.writeInt16LE(279,2);bytes.writeInt16LE(240,4);
    await cli(['rpc','0x1001','1','--payload-hex',bytes.toString('hex')]);
  }
}
const before=await cli(['device-status']);
const app=await electron.launch({args:[root],env:{...process.env,TREE_DEMO_DATA:data,TREE_DEMO_HARDWARE:'1'}});
const captures=[];
try{
  let panel;
  for(let i=0;i<100&&!panel;i++){panel=app.windows().find(p=>/\/(device-intro|index)\.html$/.test(p.url()));if(!panel)await new Promise(r=>setTimeout(r,100));}
  assert.ok(panel);await panel.waitForFunction(()=>window.tree);
  await panel.evaluate(async()=>{window.live=await window.tree.ready('device');window.tree.onState(s=>window.live=s);});
  await panel.waitForFunction(()=>window.live.hardware.connected,null,{timeout:25000});
  for(const kind of ['shake','stretch','peek','dance','listen','rain',null]){
    await tap();
    await panel.waitForFunction(kind=>(window.live.ambient.event?.kind??null)===kind,kind,{timeout:15000});
    await panel.waitForTimeout(1800); // Allow the serialized host ACK/pose exchange.
    if(kind==='listen'||kind==='rain'){
      await panel.waitForTimeout(1400);
      captures.push(await cli(['screenshot',path.join(root,`test-results/ambient-hardware-${kind}.png`)]));
    }
  }
  assert.equal(await panel.evaluate(()=>window.live.growth),saved.growth);
  const after=await cli(['device-status']);
  assert.equal(after.device.boot_id_text,before.device.boot_id_text);
  assert.equal(after.device.lifecycle_state,2);
  const result={ok:true,deviceId:config.deviceId,bootId:after.device.boot_id_text,checks:['seven physical-screen input states','listening and rain captured','growth preserved','no firmware reboot'],captures,after};
  await fs.writeFile(path.join(root,'test-results/ambient-hardware.json'),JSON.stringify(result,null,2));
  console.log(JSON.stringify({ok:true,checks:result.checks}));
}finally{await app.close();}
