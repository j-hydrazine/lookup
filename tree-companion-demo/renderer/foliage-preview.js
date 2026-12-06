import {drawPlant,resetFoliage} from './plant.js';
const canvas=document.getElementById('foliage-preview');
if(canvas){
 const ctx=canvas.getContext('2d'),label=document.getElementById('foliage-preview-label');
 let density=1,target=1,ignored=0,restoring=false,last=0;
 for(const button of document.querySelectorAll('[data-foliage-preview]'))button.onclick=()=>{
  const mode=button.dataset.foliagePreview;restoring=false;
  if(mode==='invite'){label.textContent='收到邀请 · 叶片轻轻摇动，等你回应';}
  if(mode==='ignore'){ignored++;target=Math.max(.12,target-Math.min(.24,.06+.03*(ignored-1)));label.textContent=`第 ${ignored} 次忽略 · 落叶逐次增多`;}
  if(mode==='rest'){restoring=true;ignored=0;target=1;label.textContent='接受休息 · 新叶开始展开，休息时继续长（加速预览）';}
  if(mode==='reset'){resetFoliage(ctx);density=target=1;ignored=0;label.textContent='仅预览外观，不改变你的树或休息记录';}
 };
 function frame(time){const dt=Math.min(.05,(time-last)/1000||0);last=time;
  density=target<density?Math.max(target,density-dt*.09):Math.min(target,density+dt*.07);
  ctx.clearRect(0,0,480,480);ctx.fillStyle='#faf9f2';ctx.fillRect(0,0,480,480);
  drawPlant(ctx,{x:240,y:435,size:460,growth:9,time:time/1000,wellbeing:{foliage:density,ignored}});
  if(restoring&&density===1){restoring=false;label.textContent='叶子重新舒展开了 · 可以继续预览';}
  requestAnimationFrame(frame);
 }requestAnimationFrame(frame);
}
