import {CanopyRenderer,canopyReady} from './canopy.js';
import {immersiveReady} from './canopy-immersive.js';
import {immersiveView,IMMERSIVE_SEASON} from '../shared/canopy-immersive.js';
await Promise.all([canopyReady,immersiveReady]);
const canvas=document.querySelector('canvas'),ctx=canvas.getContext('2d'),renderer=new CanopyRenderer();
const scene={status:'playing',startedAt:0,immersiveAt:11900,stopAt:null,durations:{grow:4800,breakout:2200,spread:6000,retreat:2200}};
let age=11900,last=performance.now(),paused=false,ended=false;
function resize(){const d=Math.min(devicePixelRatio,2);canvas.width=Math.round(innerWidth*d);canvas.height=Math.round(innerHeight*d);ctx.setTransform(d,0,0,d,0,0)}
addEventListener('resize',resize);resize();
function frame(t){
 if(!paused&&!ended)age+=Math.min(t-last,1000);last=t;
 if(age>=39700&&scene.stopAt===null){scene.stopAt=39700;scene.status='leaving'}
 if(age>=41900&&!ended){ended=true;nav.classList.add('quiet')}
 ctx.fillStyle='#000';ctx.fillRect(0,0,innerWidth,innerHeight);
 if(!ended)renderer.draw(ctx,innerWidth,innerHeight,scene,t/1000,age);
 const v=immersiveView(scene,age);document.querySelector('#label').textContent=ended?'已结束':['春','夏','秋','冬'][v.season]+' · '+(v.night>.65?'星夜':v.dusk>.3?'黄昏':'白昼');
 document.querySelector('#pause').textContent=ended?'重播':paused?'继续':'暂停';requestAnimationFrame(frame)
}
requestAnimationFrame(frame);
function seek(ms){ended=false;scene.stopAt=null;scene.status='playing';age=ms}
document.querySelector('#pause').onclick=()=>{if(ended){seek(11900);paused=false}else paused=!paused};
document.querySelectorAll('[data-season]').forEach(b=>b.onclick=()=>seek(11900+Number(b.dataset.season)*IMMERSIVE_SEASON*1000+1500));
document.querySelector('#night').onclick=()=>seek(11900+immersiveView(scene,age).season*IMMERSIVE_SEASON*1000+4750);
document.querySelector('#fullscreen').onclick=()=>{if(document.fullscreenElement)document.exitFullscreen();else document.documentElement.requestFullscreen().catch(()=>{})};
const nav=document.querySelector('nav');let hide;
function reveal(){nav.classList.remove('quiet');clearTimeout(hide);hide=setTimeout(()=>{if(!nav.matches(':hover')&&!nav.contains(document.activeElement))nav.classList.add('quiet')},3500)}
addEventListener('pointermove',reveal);addEventListener('pointerdown',reveal);addEventListener('keydown',reveal);reveal();
