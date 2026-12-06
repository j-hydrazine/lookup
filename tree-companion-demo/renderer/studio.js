import {treeChoices} from '../shared/tree-choices.js';
import {initInspirationUI,renderInspiration} from './inspiration-ui.js';
import {inspirationCount} from '../shared/inspiration-view.js';
initInspirationUI();
import {initWellbeingUI,renderWellbeing} from './wellbeing-ui.js';
initWellbeingUI((name)=>window.tree.action(name));
import {drawPlant,placement,drawGroundLeaves,resetFoliage} from './plant.js';
import {drawDeviceCanopy} from './canopy.js';
import {treeStage} from '../shared/tree-art.js';
import {restView} from '../shared/rest-view.js';
import {drawRestDevice} from './rest-branch.js';
import {renderAmbientSettings} from './ambient-preview.js';
import {tapGesture} from '../shared/tap-gesture.js';
import {canopyTreeHit} from '../shared/canopy-play.js';
import {canopyControlHit} from '../shared/canopy-immersive.js';
import {GREEN_CARE_MS} from '../shared/green-care-timing.js';
const $=id=>document.getElementById(id),canvas=$('device'),ctx=canvas.getContext('2d');
let state=await window.tree.ready('device'),receivedAt=performance.now();
let displayListKey='';
const caring=()=>state.species==='green'&&['water','feed'].includes(state.effect?.kind)&&state.effect.before<6&&Date.now()-state.effect.at<GREEN_CARE_MS;
const nursery=()=>['pink','green','gold'].includes(state.species)&&(state.growth<6||caring());
function updateProjection(){
 const p=state.projection;if(!p)return;
 const select=$('projection-display'),key=JSON.stringify([p.displays,p.selection,p.displayId]);
 if(key!==displayListKey){
  displayListKey=key;select.replaceChildren(new Option('电脑主屏预览 · 停用投影','desktop'));
  for(const d of p.displays)select.add(new Option(`${d.label} · ${d.width} × ${d.height}`,String(d.id)));
  if(p.selection&&!p.connected){const option=new Option(`${p.selection.label||'已选投影屏'} · 等待连接`,'missing');option.disabled=true;select.add(option);}
 }
 select.value=p.selection?(p.connected?String(p.displayId):'missing'):'desktop';select.disabled=Boolean(state.scene||state.restJourney);
 const scene=state.scene;
 $('projection-status').textContent=!p.selection?'当前在电脑主屏预览；选择外接屏即可启用独立投影。':!p.connected?'未找到已选投影屏，请检查 HDMI 并关闭镜像显示。':!p.ready?'投影画面准备中…':scene?`投影树荫${scene.status==='leaving'?'正在收起':'正在展开'} · 可随时结束`:'投影已连接 · 黑底待机，等待小树展开';
 $('projection-play').textContent=scene?'收起树荫':'展开树荫';
 $('projection-play').disabled=scene?scene.status==='leaving':Boolean(state.transfer||state.busy||(p.selection&&!p.ready));
}
function update(next){state=next;receivedAt=performance.now();renderWellbeing(state);renderInspiration(state);const home=state.owner==='device',moving=Boolean(state.transfer||state.scene||state.restJourney);
  document.querySelector('.device-controls').hidden=Boolean(state.scene);
  updateProjection();renderAmbientSettings(state);
  $('canopy').disabled=moving||state.busy;
  $('stage').textContent=treeChoices.some(t=>t.id===state.species)?`${treeChoices.find(t=>t.id===state.species).name} · ${state.species==='green'&&!nursery()?'成树':'幼树'}`:inspirationCount(state)?'香樟 · 结果':`香樟 · ${treeStage(state.growth).name}`;$('growth').textContent=`第 ${state.growth} 次成长`;
  $('headline').textContent=moving?'小树正在路上…':home?'准备去桌面散个步？':'它已经来到你的桌面。';
  if(state.species==='green'&&nursery())$('headline').textContent='先陪小树长大';
  $('description').innerHTML=home?'小树会从边缘探出身子。<br>在那里收集灵感，再带着果子回来。':'看向桌面的右下角。<br>把文件拖到根部，收集一份灵感。';
  if(state.species==='green'&&nursery())$('description').textContent='浇水、施肥，让枝叶慢慢长满。成熟后就能去其他屏幕陪伴你。';
  $('travel').innerHTML=home?'去桌面走走 <span>↗</span>':'带着新叶回家 <span>↙</span>';
  $('travel').disabled=moving||state.busy||(state.species==='green'&&nursery());$('edge').disabled=moving;
  $('device-rest').disabled=moving||state.busy||caring()||(!nursery()&&(state.restBlocked||!['observing','deferred'].includes(state.wellbeing.phase)));
  $('device-projection').disabled=state.scene?state.scene.status==='leaving':moving||state.busy||caring();
  $('device-projection').textContent=state.scene?'收起树荫':'桌面旅游';
  $('edge').value=state.edge;$('screen-caption').textContent=home?'拍一下换个日常状态 · 连点两下去桌面':'小树出门了，等它带新叶回来';
  if(state.species==='green')$('screen-caption').textContent=nursery()?'浇水施肥，陪我长大':home?'长大啦，双击去桌面':'双击小屏，让小树回来';
  if(state.scene)$('screen-caption').textContent='根留在小屏，枝叶长到远处';
  $('home-caption').textContent=state.growth?`已经一起经历 ${state.growth} 次成长。`:'今天，从一片嫩芽开始。';
  $('route-home').classList.toggle('active',home);$('route-desktop').classList.toggle('active',!home);$('route-arrow').textContent=home?'··········→':'←··········';
  $('journal').textContent=state.log[0]?.text||'';
  $('device-rest').textContent=nursery()?'浇水':'休息一下';
  $('device-projection').textContent=state.scene?'收起树荫':nursery()?'施肥':'桌面旅游';
  $('device-status').textContent=state.hardware.connected?'实机已连接 · 480 × 480':'小屏模拟 · 480 × 480';
  $('hardware-note').textContent=state.hardware.message+' · 桌面为独立透明窗口';
}
window.tree.onState(update);update(state);
window.tree.onNotice(message=>{if(message?.kind==='reset-ground')resetFoliage(ctx);});
function action(name,value){return window.tree.action(name,value);}
const taps=tapGesture(()=>action('ambient-next','device'),()=>action('device-travel'));
window.tree.onState(next=>{if(next.transfer||next.scene||next.restJourney)taps.cancel();});
window.addEventListener('blur',()=>taps.cancel());
let devicePress=null,deviceSwiped=false;
canvas.onpointerdown=e=>{if(e.button===0){devicePress={x:e.clientX,y:e.clientY};deviceSwiped=false;canvas.setPointerCapture(e.pointerId);}};
canvas.onpointermove=e=>{if(devicePress&&Math.abs(e.clientX-devicePress.x)+Math.abs(e.clientY-devicePress.y)>12){deviceSwiped=true;taps.cancel();}};
canvas.onpointerup=e=>{
 if(devicePress){
  const dy=e.clientY-devicePress.y,dx=e.clientX-devicePress.x,threshold=canvas.getBoundingClientRect().height*.1;
  if(state.wellbeing.phase==='inviting'&&dy>=threshold&&dy>Math.abs(dx))action('rest-later',state.wellbeing.serial);
 }
 devicePress=null;
};
canvas.onpointercancel=()=>{devicePress=null;deviceSwiped=true;taps.cancel();};
document.addEventListener('pointerdown',event=>{if(event.target.closest('button,select,input'))taps.cancel();},true);
$('travel').onclick=()=>{taps.cancel();action('travel');};
canvas.onclick=e=>{if(deviceSwiped){deviceSwiped=false;return;}
 if(state.scene){const r=canvas.getBoundingClientRect(),x=(e.clientX-r.left)*480/r.width,y=(e.clientY-r.top)*480/r.height,control=canopyControlHit(state.scene,x,y);if(control)action(control);else if(canopyTreeHit(x,y,state.scene))action('canopy-tap');return;}
 if(!state.transfer&&!state.restJourney)taps.tap();};
$('device-rest').onclick=()=>action(nursery()?'water':'rest-invite');$('device-projection').onclick=()=>action(nursery()?'fertilize':state.scene?'canopy-stop':'device-travel');$('practice').onclick=()=>action('practice');$('reset').onclick=()=>action('reset');$('edge').onchange=e=>action('edge',e.target.value);
$('hide-panel').onclick=()=>action('hide-panel');$('locate').onclick=()=>action('locate');
$('canopy').onclick=()=>action('canopy');
$('projection-display').onchange=async e=>{const value=e.target.value;await window.tree.setProjection(value==='desktop'?null:Number(value));};
$('projection-play').onclick=()=>action(state.scene?'canopy-stop':'canopy');
function frame(t){ctx.clearRect(0,0,480,480);ctx.fillStyle='#faf9f2';ctx.fillRect(0,0,480,480);
 if(state.scene){drawDeviceCanopy(ctx,state.scene,t/1000,Date.now(),{wellbeing:state.wellbeing,fruits:inspirationCount(state)});requestAnimationFrame(frame);return;}
 const p=placement(state,'device');
 if(p.visible){const dx=state.edge==='bottom'?0:(state.edge==='left'?1:-1)*p.offset*290,dy=state.edge==='bottom'?-p.offset*300:0;
 drawPlant(ctx,{x:240+dx,y:365+dy,size:350,growth:state.growth,species:state.species,fruits:inspirationCount(state),wellbeing:state.wellbeing,time:t/1000,effect:state.effect,opacity:Math.max(0,p.alpha),ambient:state.ambient?.event,ambientElapsed:Math.max(0,t-receivedAt)});
 }else{ctx.fillStyle='#dfe4d0';ctx.fillRect(217,356,46,3);ctx.fillStyle='#d0d8bc';ctx.fillRect(235,346,10,10);drawGroundLeaves(ctx,t/1000);}
 const rest=restView(state,Math.max(0,t-receivedAt));drawRestDevice(ctx,state,rest,t/1000);
 if(rest.device||rest.bird||rest.kind==='accept')$('screen-caption').textContent='';
 requestAnimationFrame(frame);
}requestAnimationFrame(frame);
