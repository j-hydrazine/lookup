const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs/promises');
const os=require('node:os');
const path=require('node:path');
const {Garden}=require('../shared/model.cjs');
const {feedFiles}=require('../desktop/files.cjs');
test('canopy handshake and cancellation preserve plant progress and reject stale completions',()=>{
 let now=1000;const g=new Garden({growth:8},()=>now);
 assert.equal(g.finishCanopy(),false);
 const scene=g.prepareCanopy(true);assert.equal(scene.status,'preparing');assert.equal(g.startCanopy(scene.id+1),false);
 assert.equal(scene.initialGrowth,8,'Canopy starts with the current tree stage');
 assert.equal(g.begin('desktop',true),null);assert.equal(g.prepareCanopy(),null);
 assert.equal(g.startCanopy(scene.id),true);assert.equal(scene.startedAt,1600);
 now=9000;assert.equal(g.stopCanopy().stopAt,9000);assert.equal(g.stopCanopy(),null);
 assert.equal(g.finishCanopy(scene.id),true);assert.equal(g.state.growth,8);assert.equal(g.state.owner,'device');
 const next=g.prepareCanopy();assert.equal(g.finishCanopy(scene.id),false);assert.equal(g.state.scene.id,next.id);
 g.stopCanopy();assert.equal(g.startCanopy(next.id),false);
});
test('transfer requires a ready destination and only matching commit changes ownership',()=>{
 const g=new Garden();assert.equal(g.begin('desktop',false),null);
 const t=g.begin('desktop',true);assert.equal(g.state.owner,'device');assert.equal(g.commit('old'),false);
 assert.equal(g.begin('desktop',true),null);assert.equal(g.commit(t.id),true);assert.equal(g.commit(t.id),false);
 g.begin('device',true);g.cancel();assert.equal(g.state.owner,'desktop');
});
test('growth deduplicates, survives restart and is bounded',()=>{
 const g=new Garden();assert.equal(g.grow('same'),true);assert.equal(g.grow('same'),false);
 const restored=new Garden(g.snapshot());assert.equal(restored.state.growth,1);assert.equal(restored.grow('same'),false);
 for(let i=0;i<30;i++)restored.grow('g'+i);assert.equal(restored.state.growth,12);
 for(let i=0;i<8;i++)restored.residue();assert.equal(restored.state.residues.length,5);
 restored.clean(restored.state.residues[0].id);assert.equal(restored.state.residues.length,4);
});
test('partial trash failure preserves failed files and never falls back to deletion',async()=>{
 const root=await fs.mkdtemp(path.join(os.tmpdir(),'tree-files-'));
 try{await fs.writeFile(path.join(root,'a.txt'),'practice');await fs.writeFile(path.join(root,'b.txt'),'practice');
 const calls=[];const result=await feedFiles([path.join(root,'a.txt'),path.join(root,'a.txt'),path.join(root,'b.txt'),root],async p=>{calls.push(p);if(p.endsWith('b.txt'))throw new Error('cannot trash');},'/app', '/practice');
 assert.equal(calls.length,2);assert.deepEqual(result.success,['a.txt']);assert.equal(result.failed.length,2);assert.equal(await fs.readFile(path.join(root,'b.txt'),'utf8'),'practice');
 }finally{await fs.rm(root,{recursive:true,force:true});}
});
