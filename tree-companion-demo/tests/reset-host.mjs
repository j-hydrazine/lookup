import {_electron as electron} from 'playwright';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
const root=path.resolve(import.meta.dirname,'..'),data=await fs.mkdtemp(path.join(root,'.data/test-reset-'));
const inspiration={id:'saved',name:'idea.txt',path:'/collection/idea.txt'};
await fs.writeFile(path.join(data,'plant.json'),JSON.stringify({growth:9,inspirations:[inspiration]}));
const app=await electron.launch({args:[root],env:{...process.env,TREE_DEMO_DATA:data}});
try{
 let panel;
 for(let i=0;i<100&&!panel;i++){panel=app.windows().find(p=>p.url().endsWith('/index.html'));if(!panel)await new Promise(r=>setTimeout(r,100));}
 assert.ok(panel);await panel.waitForFunction(()=>window.tree);
 await panel.evaluate(async()=>{window.resetState=await window.tree.ready('device');window.tree.onState(s=>window.resetState=s);});
 await panel.waitForTimeout(500);
 await panel.evaluate(()=>window.tree.action('device-travel'));
 await panel.waitForFunction(()=>window.resetState.transfer!==null);
 await panel.evaluate(()=>window.tree.action('reset','device'));
 await panel.waitForFunction(()=>window.resetState.growth===0&&window.resetState.transfer===null);
 await panel.waitForTimeout(2200);
 const state=await panel.evaluate(()=>window.resetState);
 assert.equal(state.owner,'device');assert.equal(state.growth,0);
 assert.deepEqual(state.inspirations,[inspiration]);assert.equal(state.fruitStart,1);
 assert.equal(state.scene,null);assert.equal(state.restJourney,null);
 console.log(JSON.stringify({ok:true,checks:['device reset cancels transfer','stale travel timer does not restore tree','growth resets','collected files retained']}));
}finally{await app.close();}
