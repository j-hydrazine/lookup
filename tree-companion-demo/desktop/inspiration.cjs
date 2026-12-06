const fs=require('node:fs/promises');
const path=require('node:path');
const {randomUUID}=require('node:crypto');

// Copy first, verify the source stayed stable, then remove its original directory entry.
// The exclusively reserved destination prevents overwrites and works across volumes.
async function collectFiles(inputs,folder,appRoot,practiceRoot,collected=[]){
 if(!Array.isArray(inputs)||!inputs.length||inputs.length>20)throw Error('每次请收集 1—20 个文件。');
 if(typeof folder!=='string'||!path.isAbsolute(folder))throw Error('请先设置灵感文件夹。');
 const target=await fs.realpath(folder);
 if(!(await fs.stat(target)).isDirectory())throw Error('灵感保存位置不是文件夹。');
 appRoot=await fs.realpath(appRoot).catch(()=>path.resolve(appRoot));
 practiceRoot=await fs.realpath(practiceRoot).catch(()=>path.resolve(practiceRoot));
 const registered=new Set(await Promise.all(collected.map(item=>fs.realpath(item.path).catch(()=>item.path))));
 const result={success:[],failed:[]},seen=new Set(),seenInputs=new Set();
 for(const input of inputs){
  const name=typeof input==='string'?path.basename(input):'文件';let destination=null,created=false;
  try{
   if(typeof input!=='string'||!path.isAbsolute(input))throw Error('需要本地文件');
   const normalized=path.resolve(input);if(seenInputs.has(normalized))continue;seenInputs.add(normalized);
   if(!(await fs.lstat(input)).isFile())throw Error('暂时只接受普通文件');
   const actual=await fs.realpath(input);if(seen.has(actual))continue;seen.add(actual);
   if((actual===appRoot||actual.startsWith(appRoot+path.sep))&&!actual.startsWith(practiceRoot+path.sep))throw Error('不能移动小树应用自身的文件');
   if(registered.has(actual))throw Error('这份灵感已经收集过了');
   const before=await fs.stat(actual),id=randomUUID();
   // Files already in the selected folder can be collected without moving again.
   if(path.dirname(actual)===target){
    result.success.push({id,name,path:actual,size:before.size,collectedAt:Date.now()});
    continue;
   }
   // Reserve the original filename first; a collision gets a unique suffix.
   const parsed=path.parse(name);
   for(let attempt=0;attempt<2;attempt++){
    destination=path.join(target,attempt?`${parsed.name}-${id}${parsed.ext}`:name);
    try{const handle=await fs.open(destination,'wx');created=true;await handle.close();break;}
    catch(error){if(error.code!=='EEXIST'||attempt)throw error;}
   }
   await fs.copyFile(actual,destination);
   const [after,copy]=await Promise.all([fs.stat(actual),fs.stat(destination)]);
   if(before.dev!==after.dev||before.ino!==after.ino||before.size!==after.size||before.mtimeMs!==after.mtimeMs||copy.size!==before.size)throw Error('文件正在变化，请保存完成后再收集');
   await fs.unlink(actual);
   result.success.push({id,name,path:destination,size:copy.size,collectedAt:Date.now()});
  }catch(error){
   if(created&&destination)await fs.unlink(destination).catch(()=>{});
   result.failed.push({name,reason:error.code==='ENOENT'?'文件或保存位置已不存在':error.code==='EACCES'||error.code==='EPERM'?'没有权限移动这个文件':error.message});
  }
 }
 return result;
}
module.exports={collectFiles};
