const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs/promises');
const path=require('node:path');
const os=require('node:os');
const {collectFiles}=require('../desktop/inspiration.cjs');
const {Garden}=require('../shared/model.cjs');
async function fixture(fn){const dir=await fs.mkdtemp(path.join(os.tmpdir(),'tree-inspiration-'));try{const source=path.join(dir,'source'),target=path.join(dir,'target');await fs.mkdir(source);await fs.mkdir(target);await fn({source,target,dir});}finally{await fs.rm(dir,{recursive:true,force:true});}}
test('each successful file moves to collection; duplicates count once and collisions preserve existing contents',async()=>fixture(async({source,target,dir})=>{
 const a=path.join(source,'idea.txt'),b=path.join(source,'other.txt');await fs.writeFile(a,'first idea');await fs.writeFile(b,'second idea');await fs.writeFile(path.join(target,'idea.txt'),'already collected');
 const result=await collectFiles([a,a,b],target,path.join(dir,'app'),path.join(dir,'practice'));
 assert.equal(result.success.length,2);assert.equal(result.failed.length,0);assert.equal(await fs.readFile(path.join(target,'idea.txt'),'utf8'),'already collected');
 assert.equal(await fs.readFile(result.success[0].path,'utf8'),'first idea');assert.equal(await fs.readFile(result.success[1].path,'utf8'),'second idea');await assert.rejects(fs.stat(a),{code:'ENOENT'});await assert.rejects(fs.stat(b),{code:'ENOENT'});
}));
test('partial failures leave sources intact and create no fruit records',async()=>fixture(async({source,target,dir})=>{
 const a=path.join(source,'good.txt'),link=path.join(source,'link.txt');await fs.writeFile(a,'idea');await fs.symlink(a,link);
 const result=await collectFiles([link,source,path.join(source,'missing'),a],target,path.join(dir,'app'),path.join(dir,'practice'));
 assert.equal(result.success.length,1);assert.equal(result.failed.length,3);assert.ok((await fs.lstat(link)).isSymbolicLink());assert.ok((await fs.stat(source)).isDirectory());
}));
test('files already in the inspiration folder are registered once without being moved or rewritten',async()=>fixture(async({target,dir})=>{
 const file=path.join(target,'existing.txt');await fs.writeFile(file,'existing inspiration');const before=await fs.stat(file);
 const result=await collectFiles([file,file],target,path.join(dir,'app'),path.join(dir,'practice'));
 assert.equal(result.success.length,1);assert.equal(result.failed.length,0);assert.equal(result.success[0].path,await fs.realpath(file));
 const after=await fs.stat(file);assert.equal(after.ino,before.ino);assert.equal(after.mtimeMs,before.mtimeMs);assert.equal(await fs.readFile(file,'utf8'),'existing inspiration');
 const duplicate=await collectFiles([file],target,path.join(dir,'app'),path.join(dir,'practice'),result.success);
 assert.equal(duplicate.success.length,0);assert.match(duplicate.failed[0].reason,/已经收集/);assert.deepEqual(await fs.readdir(target),['existing.txt']);
}));
test('failed source removal rolls back only the new destination',async t=>fixture(async({source,target,dir})=>{
 const a=path.join(source,'keep.txt');await fs.writeFile(a,'keep original');const actual=await fs.realpath(a),unlink=fs.unlink;
 const mock=t.mock.method(fs,'unlink',async p=>{if(p===actual)throw Object.assign(Error('denied'),{code:'EACCES'});return unlink(p);});
 const result=await collectFiles([a],target,path.join(dir,'app'),path.join(dir,'practice'));mock.mock.restore();
 assert.equal(result.success.length,0);assert.equal(result.failed.length,1);assert.equal(await fs.readFile(a,'utf8'),'keep original');assert.deepEqual(await fs.readdir(target),[]);
}));
test('missing configuration never moves files; application sources remain protected',async()=>fixture(async({source,target,dir})=>{
 const a=path.join(source,'app.js');await fs.writeFile(a,'important source');await assert.rejects(collectFiles([a],null,source,path.join(dir,'practice')));
 const result=await collectFiles([a],target,source,path.join(dir,'practice'));assert.equal(result.success.length,0);assert.equal(await fs.readFile(a,'utf8'),'important source');
}));
test('one fruit record per file, persists beyond nineteen without changing growth, reset keeps the collection',()=>{
 const garden=new Garden({growth:12});const records=Array.from({length:22},(_,i)=>({id:'idea-'+i,name:i+'.txt',path:'/collection/'+i+'.txt'}));
 assert.equal(garden.collect([...records,records[0]]),22);assert.equal(garden.collect(records),0);assert.equal(garden.state.growth,12);assert.equal(garden.state.inspirations.length,22);
 const restored=new Garden(garden.snapshot());assert.equal(restored.state.inspirations.length,22);restored.state.fruitStart=22;
 assert.equal(new Garden(restored.snapshot()).state.fruitStart,22);assert.equal(restored.state.inspirations.length,22);
});
