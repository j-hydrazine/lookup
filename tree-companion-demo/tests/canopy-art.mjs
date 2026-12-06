import {_electron as electron} from 'playwright';
import fs from 'node:fs/promises';
import path from 'node:path';
import assert from 'node:assert/strict';
const root=path.resolve(import.meta.dirname,'..'),data=path.join(root,'.data','test-canopy-art-'+Date.now());
await fs.mkdir(data,{recursive:true});
const app=await electron.launch({args:[root],env:{...process.env,TREE_DEMO_DATA:data}});
try{
 let page;for(let i=0;i<100;i++){page=app.windows().find(p=>p.url().endsWith('index.html'));if(page)break;await new Promise(r=>setTimeout(r,100));}
 await page.waitForFunction(()=>document.querySelector('#stage').textContent.includes('香樟'));
 const result=await page.evaluate(async()=>{
  const {CanopyRenderer,canopyReady}=await import('./canopy.js');await canopyReady;
  const renderer=new CanopyRenderer(),c=document.createElement('canvas');c.width=1470;c.height=956;const ctx=c.getContext('2d',{willReadFrequently:true});
  const scene={id:1,status:'playing',startedAt:0,stopAt:null,edge:'bottom',durations:{grow:4800,breakout:2200,spread:6000,retreat:2200}};
  const frames=[],roots=[[8,450],[50,930],[1200,930],[1450,480]];
  for(const progress of [.12,.27,.42,.57,.8,1]){
   ctx.clearRect(0,0,c.width,c.height);renderer.draw(ctx,c.width,c.height,scene,0,4800+7100*progress);
   const pixels=ctx.getImageData(0,0,c.width,c.height).data;
   let leaves=0;for(let i=0;i<pixels.length;i+=4)if(Math.abs(pixels[i]-189)<3&&Math.abs(pixels[i+1]-207)<3&&Math.abs(pixels[i+2]-107)<3)leaves++;
   const present=roots.map(([x,y])=>{for(let yy=y-4;yy<=y+4;yy++)for(let xx=x-4;xx<=x+4;xx++){const i=(yy*1470+xx)*4;if(pixels[i]===115&&pixels[i+1]===81&&pixels[i+2]===57)return true;}return false;});
   frames.push({progress,leaves,present,png:c.toDataURL().split(',')[1]});
  }
  const image=new Image();image.src=new URL('../assets/trees/camphor/canopy/final.svg',location.href).href;await image.decode();
  const expected=document.createElement('canvas');expected.width=c.width;expected.height=c.height;const referenceContext=expected.getContext('2d',{willReadFrequently:true});referenceContext.imageSmoothingEnabled=true;referenceContext.imageSmoothingQuality='high';referenceContext.fillStyle='#fff';referenceContext.fillRect(0,0,c.width,c.height);referenceContext.drawImage(image,0,0,c.width,c.height);
  const actual=ctx.getImageData(0,0,c.width,c.height).data,reference=expected.getContext('2d').getImageData(0,0,c.width,c.height).data;
  let differing=0;for(let i=0;i<actual.length;i++)if(actual[i]!==reference[i])differing++;
  const wide=document.createElement('canvas');wide.width=1280;wide.height=720;const wideContext=wide.getContext('2d',{willReadFrequently:true}),wideScales=[],nativeWideScale=wideContext.scale.bind(wideContext);wideContext.scale=(x,y)=>{wideScales.push([x,y]);nativeWideScale(x,y);};renderer.draw(wideContext,1280,720,scene,0,11900);
  const wideReference=document.createElement('canvas');wideReference.width=1280;wideReference.height=720;const wrc=wideReference.getContext('2d',{willReadFrequently:true});wrc.imageSmoothingQuality='high';wrc.fillStyle='#fff';wrc.fillRect(0,0,1280,720);wrc.drawImage(image,0,0,1280,720);
  const wp=wideContext.getImageData(0,0,1280,720).data,wr=wrc.getImageData(0,0,1280,720).data;let wideDiffering=0;for(let i=0;i<wp.length;i++)if(wp[i]!==wr[i])wideDiffering++;
  const contact=document.createElement('canvas');contact.width=1470;contact.height=780;const out=contact.getContext('2d');out.fillStyle='#f4f5ed';out.fillRect(0,0,1470,780);
  for(let i=0;i<frames.length;i++){const im=new Image();im.src='data:image/png;base64,'+frames[i].png;await im.decode();const x=(i%3)*490,y=Math.floor(i/3)*390;out.drawImage(im,x,y,490,319);out.fillStyle='#607344';out.font='20px sans-serif';out.textAlign='center';out.fillText(['第一棵展开','第二棵加入','第三棵加入','第四棵加入','叶片逐渐长满','最终帧 · 用户原稿'][i],x+245,y+356);}
  const proof=document.createElement('canvas');proof.width=1470;proof.height=956;const proofContext=proof.getContext('2d'),scales=[],alphas=[];
  const nativeScale=proofContext.scale.bind(proofContext),nativeStroke=proofContext.stroke.bind(proofContext);
  proofContext.scale=(x,y)=>{scales.push([x,y]);nativeScale(x,y);};proofContext.stroke=(...args)=>{alphas.push(proofContext.globalAlpha);nativeStroke(...args);};
  renderer.draw(proofContext,1470,956,scene,0,4800+7100*.57);
  return {wideScales,wideDiffering,scales,hasFadingWholeLeaves:alphas.some(a=>a>0&&a<1),reference:expected.toDataURL().split(',')[1],frames,differing,contact:contact.toDataURL().split(',')[1],wide:wide.toDataURL().split(',')[1]};
 });
 await fs.writeFile(path.join(root,'test-results/canopy-reference.png'),Buffer.from(result.reference,'base64'));
 await fs.writeFile(path.join(root,'test-results/canopy-rendered-final.png'),Buffer.from(result.frames.at(-1).png,'base64'));
 assert.deepEqual(result.scales,[[1,1]],'Only fit the artboard; no individual leaf scaling');assert.ok(result.hasFadingWholeLeaves,'Whole leaves fade into full opacity');
 assert.deepEqual(result.wideScales,[[1280/1470,720/956]]);assert.equal(result.wideDiffering,0,'Wide output stretches original to fill both edges');
 assert.equal(result.differing,0,'Final rendered frame matches original SVG pixel for pixel');
 assert.deepEqual(result.frames.slice(0,4).map(f=>f.present),[[true,false,false,false],[true,true,false,false],[true,true,true,false],[true,true,true,true]]);
 for(let i=1;i<result.frames.length;i++)assert.ok(result.frames[i].leaves>result.frames[i-1].leaves,'Foliage becomes progressively denser');
 for(const [i,frame]of result.frames.entries())await fs.writeFile(path.join(root,`test-results/canopy-keyframe-${i+1}.png`),Buffer.from(frame.png,'base64'));
 await fs.writeFile(path.join(root,'test-results/canopy-keyframes.png'),Buffer.from(result.contact,'base64'));
 await fs.writeFile(path.join(root,'test-results/canopy-wide.png'),Buffer.from(result.wide,'base64'));
 console.log(JSON.stringify({ok:true,finalPixelDifferences:result.differing,frames:result.frames.map(({png,...stats})=>stats)}));
}finally{await app.close();}
