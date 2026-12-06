import {drawPlant,resetFoliage} from './plant.js';
import {drawRestDesktop,drawRestDevice} from './rest-branch.js';
import {restView,restTreeBounds,BIRD_TIMING,BIRD_DURATION} from '../shared/rest-view.js';
import {CanopyRenderer,drawDeviceCanopy} from './canopy.js';
import {canopyTap,canopyTreeHit,CANOPY_PLAY} from '../shared/canopy-play.js';
import {canopyControlHit,startImmersive,canStartImmersive,IMMERSIVE_CYCLE} from '../shared/canopy-immersive.js';

const root=document.getElementById('rest-preview');
if(root){
 root.innerHTML=`<div class="rest-preview-heading"><div><span class="rest-eyebrow">A LITTLE PAUSE</span><h2>双击枝叶，让小鸟带你走进树荫。</h2><p>小屏细枝轻轻延长，电脑长出一簇新叶。小鸟回到小屏后，树荫在投影上展开。</p></div><span class="rest-preview-badge">三屏动效预览</span></div>
 <div class="rest-preview-stage">
  <div class="rest-mini-projection"><div class="rest-projection-frame"><canvas id="rest-preview-projection" width="960" height="540" aria-label="投影树荫预览"></canvas></div><span>03 / 投影</span></div>
  <div class="rest-mini-device"><div class="rest-device-frame"><canvas id="rest-preview-device" width="480" height="480" aria-label="小屏枝条与小鸟预览"></canvas></div><span>01 / 桌边的小屏</span></div>
  <div class="rest-mini-desktop"><div class="rest-desktop-frame"><div class="rest-fake-toolbar"><i></i><i></i><i></i></div><div class="rest-work-lines"><i></i><i></i><i></i></div><canvas id="rest-preview-desktop" width="900" height="520" aria-label="电脑边缘枝叶与小鸟预览"></canvas><button id="rest-preview-tree-hit" hidden aria-label="双击枝叶，让小鸟飞回小屏并展开投影"></button></div><span>02 / 电脑屏幕</span></div>
 </div>
 <div class="rest-preview-steps"><span data-step="1">01 枝叶轻邀</span><b>→</b><span data-step="2">02 小鸟回家</span><b>→</b><span data-step="3">03 投影展开</span></div>
 <div class="rest-preview-controls"><button data-rest-preview="invite">播放跨屏提醒</button><button data-rest-preview="reset">还原预览</button><label>小屏位置 <select id="rest-preview-edge"><option value="left">左侧</option><option value="right">右侧</option><option value="bottom">下方</option></select></label></div>
 <p id="rest-preview-status" role="status">独立预览，不改变你的树和休息记录。枝叶出现后，直接双击电脑里的树。</p>`;
 const device=root.querySelector('#rest-preview-device'),desktop=root.querySelector('#rest-preview-desktop'),projector=root.querySelector('#rest-preview-projection');
 const dc=device.getContext('2d'),pc=desktop.getContext('2d'),sc=projector.getContext('2d'),canopy=new CanopyRenderer();
 const target=root.querySelector('#rest-preview-tree-hit'),status=root.querySelector('#rest-preview-status'),select=root.querySelector('select');
 let state,eventAt=performance.now(),journeyAt=0;
 function reset(){state={owner:'device',edge:select.value,growth:9,wellbeing:{phase:'observing',foliage:.85,ignored:0,visual:null},restJourney:null,scene:null};resetFoliage(dc);resetFoliage(pc);}
 function event(kind){eventAt=performance.now();state.wellbeing.visual={kind,ageMs:0,fromInvite:true};}
 function invite(){reset();state.wellbeing.phase='inviting';event('invite');status.textContent='双击电脑上长出的枝叶。画面中不出现提醒文字或按钮。';}
 function fly(){
  if(!restView(state).ready||state.restJourney||state.scene)return;
  state.wellbeing.phase='waiting';state.wellbeing.foliage=Math.min(1,state.wellbeing.foliage+.06);event('accept');
  journeyAt=performance.now();state.restJourney={id:'preview-bird',edge:state.edge,timing:BIRD_TIMING,ageMs:0};
  status.textContent='小鸟飞回小屏、停留片刻，再接续原有的小屏到投影动画。';
 }
 target.ondblclick=fly;target.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();fly();}};
 root.querySelector('[data-rest-preview="invite"]').onclick=invite;
 root.querySelector('[data-rest-preview="reset"]').onclick=()=>{reset();status.textContent='独立预览，不改变你的树和休息记录。';};
 select.onchange=()=>{root.dataset.edge=select.value;invite();};
 reset();root.dataset.edge=state.edge;
 let devicePress=null;
 device.addEventListener('pointerdown',e=>{devicePress={x:e.clientX,y:e.clientY};});
 device.addEventListener('pointercancel',()=>{devicePress=null;});
 device.addEventListener('click',e=>{
  const press=devicePress;devicePress=null;
  if(press&&Math.hypot(e.clientX-press.x,e.clientY-press.y)>12)return;
  const r=device.getBoundingClientRect(),x=(e.clientX-r.left)*480/r.width,y=(e.clientY-r.top)*480/r.height;
  const control=canopyControlHit(state.scene,x,y);
  if(control==='canopy-immersive'){if(startImmersive(state.scene))status.textContent='沉浸休息 30 秒，结束后投影保持黑屏。';return;}
  if(control==='canopy-stop'){state.scene.status='leaving';state.scene.stopAt=Date.now();return;}
  if(canopyTreeHit(x,y,state.scene)&&canopyTap(state.scene))status.textContent=state.scene.play.count===3?'抬头看看，有什么正在落下来。':'叶子在回应你，再点点小树。';
 });
 function frame(t){
  const w=state.wellbeing;if(w.visual)w.visual.ageMs=t-eventAt;
  if(state.restJourney){
   state.restJourney.ageMs=t-journeyAt;
   if(state.restJourney.ageMs>=BIRD_DURATION){
    state.restJourney=null;
    state.scene={id:'preview-canopy',initialGrowth:state.growth,status:'playing',edge:'bottom',output:'projection',startedAt:Date.now(),stopAt:null,durations:{grow:4800,breakout:2200,spread:6000,retreat:2200}};
   }
  }
  if(state.scene){
   const scene=state.scene;
   if(scene.status==='playing'&&scene.immersiveAt!=null&&Date.now()-scene.immersiveAt>=IMMERSIVE_CYCLE*1000-scene.durations.retreat){scene.status='leaving';scene.stopAt=scene.immersiveAt+IMMERSIVE_CYCLE*1000-scene.durations.retreat;}
   if(scene.status==='leaving'&&Date.now()-scene.stopAt>scene.durations.retreat){state.scene=null;w.phase='observing';w.visual=null;}
  }
  const view=restView(state);
  dc.clearRect(0,0,480,480);dc.fillStyle='#faf9f2';dc.fillRect(0,0,480,480);
  pc.clearRect(0,0,900,520);sc.fillStyle='#000';sc.fillRect(0,0,960,540);
  if(state.scene){
   drawDeviceCanopy(dc,state.scene,t/1000,Date.now(),{wellbeing:w});canopy.draw(sc,960,540,state.scene,t/1000);
  }else{
   drawPlant(dc,{x:240,y:365,size:350,growth:state.growth,time:t/1000,wellbeing:w});drawRestDevice(dc,state,view,t/1000);
   drawRestDesktop(pc,900,520,state,view,t/1000);
  }
  const bounds=restTreeBounds(900,520,state.edge);
  target.style.left=bounds.x/9+'%';target.style.top=bounds.y/5.2+'%';target.style.width=bounds.w/9+'%';target.style.height=bounds.h/5.2+'%';target.hidden=!view.ready;
  const phase=state.scene?'projection':view.bird?(view.bird.desktop?'bird-desktop':'bird-home'):view.ready?'inviting':w.phase==='inviting'?'growing':'idle';
  root.dataset.phase=phase;
  root.dataset.canopyTaps=String(state.scene?.play?.count||0);
  root.dataset.canopyPlay=state.scene?.play?.fallAt!=null?'falling':'idle';
  root.dataset.immersive=state.scene?.immersiveAt!=null?'playing':canStartImmersive(state.scene)?'ready':'waiting';
  const step=state.scene?'3':view.bird?'2':w.phase==='inviting'?'1':'0';
  for(const el of root.querySelectorAll('[data-step]'))el.classList.toggle('active',el.dataset.step===step);
  requestAnimationFrame(frame);
 }requestAnimationFrame(frame);
}
