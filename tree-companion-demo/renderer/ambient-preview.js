import {drawPlant} from './plant.js';
import {ambientNames,ambientDurations,ambientDescriptions} from './ambient-art.js';

const canvas=document.getElementById('ambient-preview'),ctx=canvas.getContext('2d');
const label=document.getElementById('ambient-preview-label'),stage=document.getElementById('ambient-stage');
const toggle=document.getElementById('ambient-enabled'),status=document.getElementById('ambient-status');
let event=null,startedAt=0;
function select(kind){
  event=kind?{kind,duration:ambientDurations[kind],ageMs:0}:null;startedAt=performance.now();
  canvas.dataset.action=kind||'idle';
  label.textContent=kind?ambientDescriptions[kind]:'回到轻轻摇摆的日常';
  for(const button of document.querySelectorAll('[data-ambient-preview]'))button.setAttribute('aria-pressed',String(button.dataset.ambientPreview===kind));
}
for(const button of document.querySelectorAll('[data-ambient-preview]'))button.onclick=()=>select(button.dataset.ambientPreview);
document.getElementById('ambient-stop').onclick=()=>select(null);
stage.onchange=()=>select(event?.kind||null);
if(toggle)toggle.onchange=async()=>{toggle.disabled=true;try{await window.tree.action('ambient-enabled',toggle.checked);}finally{toggle.disabled=false;}};
export function renderAmbientSettings(state){
  if(!toggle||!status)return;
  const ambient=state.ambient;if(!ambient)return;
  toggle.checked=ambient.enabled;
  status.textContent=ambient.blocked?'小树先安静陪着你，空闲时再活动':ambient.event?.manual?`正在${ambientNames[ambient.event.kind]} · 拍一下切换`:!ambient.enabled?'自动小动作已关闭，仍可拍一下切换':ambient.event?ambientNames[ambient.event.kind]:'每五分钟随机活动一次，也可拍一下切换';
}
function frame(time){
  const elapsed=time-startedAt;
  if(event&&elapsed>=event.duration)select(null);
  ctx.clearRect(0,0,480,480);ctx.fillStyle='#faf9f2';ctx.fillRect(0,0,480,480);
  drawPlant(ctx,{x:240,y:425,size:400,growth:stage.value==='fruit'?9:Number(stage.value),fruits:stage.value==='fruit'?9:0,time:time/1000,ambient:event,ambientElapsed:elapsed,ground:false});
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
