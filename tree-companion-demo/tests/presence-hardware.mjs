import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {createRequire} from 'node:module';
const require=createRequire(import.meta.url),{decode}=require('../desktop/hardware.cjs');
const run=promisify(execFile),root=path.resolve(import.meta.dirname,'..');
const config=JSON.parse(await fs.readFile(path.join(root,'.data/hardware.json'),'utf8'));
if(process.env.TREE_PRESENCE_PROJECT)config.project=process.env.TREE_PRESENCE_PROJECT;
const resultName=process.env.TREE_PRESENCE_RESULT||'presence-hardware.json';
assert.equal(path.basename(resultName),resultName,'result must be a filename');
async function rpc(command){
 const {stdout}=await run(path.join(config.workspace,'.venv/bin/python'),[path.join(config.workspace,'mosaico.py'),'iris','rpc','0x2401','1','--payload',`p1 ${command}`,'--project',config.project,'--device-id',config.deviceId,'--deadline-ms','2500','--json'],{cwd:config.workspace,timeout:10000});
 const envelope=JSON.parse(stdout.trim().split('\n').at(-1));assert.equal(envelope.ok,true);return decode(envelope);
}
const samples=[],wait=ms=>new Promise(r=>setTimeout(r,ms));
try{
 for(let i=0;i<30;i++){
  const raw=await rpc('1');samples.push(raw);
  if(i%5===0)console.log(JSON.stringify(raw));
  await wait(1000);
 }
 const healthy=samples.filter(s=>s.health===2);
 // No more renewal: the firmware must shut capture down on its own.
 await wait(10500);
 const expired=await rpc('?');samples.push({check:'lease-expired',...expired});
 assert.equal(expired.enabled,false);assert.equal(expired.health,0);
 assert.ok(healthy.length>=5,'at least five healthy frame samples');
 assert.ok(new Set(healthy.map(s=>s.frameSeq)).size>=5,'frames are fresh');
 console.log(JSON.stringify({ok:true,healthy:healthy.length,faceSamples:healthy.filter(s=>s.faces>0).length,expired}));
}finally{
 try{await rpc('0');}catch{}
 await fs.writeFile(path.join(root,'test-results',resultName),JSON.stringify(samples,null,2));
}
