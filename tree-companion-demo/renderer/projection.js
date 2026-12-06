import {CanopyRenderer} from './canopy.js';
const canvas=document.getElementById('projection'),ctx=canvas.getContext('2d');
const canopy=new CanopyRenderer();
let state=null;
window.tree.onState(next=>{state=next;});
state=await window.tree.ready('projection');
function resize(){
  const ratio=devicePixelRatio;
  canvas.width=Math.round(innerWidth*ratio);canvas.height=Math.round(innerHeight*ratio);
  ctx.setTransform(ratio,0,0,ratio,0,0);
}
window.addEventListener('resize',resize);resize();
function frame(t){
  ctx.fillStyle='#000';ctx.fillRect(0,0,innerWidth,innerHeight);
  if(state?.scene?.output==='projection')canopy.draw(ctx,innerWidth,innerHeight,state.scene,t/1000);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
