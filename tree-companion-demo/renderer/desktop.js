import {initInspirationUI,renderInspiration} from './inspiration-ui.js';
import {inspirationCount} from '../shared/inspiration-view.js';
initInspirationUI();
import {drawPlant,placement,drawGroundLeaves,resetFoliage} from './plant.js';
import {CanopyRenderer} from './canopy.js';
import {canopyView} from '../shared/canopy-view.js';
import {restView,restTreeBounds} from '../shared/rest-view.js';
import {drawRestDesktop} from './rest-branch.js';
import {tapGesture} from '../shared/tap-gesture.js';
const canopy=new CanopyRenderer(),sceneUI=document.getElementById('canopy-ui'),sceneLabel=document.getElementById('canopy-label');
document.getElementById('canopy-exit').onclick=()=>window.tree.action('canopy-stop');
const canvas=document.getElementById('world'),ctx=canvas.getContext('2d'),pet=document.getElementById('pet'),residues=document.getElementById('residues');
const restTarget=document.getElementById('rest-tree-hit');
let restDrag=null;
restTarget.ondblclick=()=>window.tree.action('rest-bird',state.wellbeing.serial);
restTarget.onpointerdown=e=>{
 if(e.button!==0)return;
 restDrag={x:e.clientX,y:e.clientY,dx:0,dy:0,serial:state.wellbeing.serial};restTarget.setPointerCapture(e.pointerId);
};
restTarget.onpointermove=e=>{if(restDrag){restDrag.dx=e.clientX-restDrag.x;restDrag.dy=e.clientY-restDrag.y;}};
restTarget.onpointerup=()=>{
 if(!restDrag)return;
 const {dx,dy,serial}=restDrag,push=state.edge==='bottom'?dy:state.edge==='right'?dx:-dx;
 const across=state.edge==='bottom'?Math.abs(dx):Math.abs(dy);
 restDrag=null;
 if(push>=48&&push>across)void window.tree.action('rest-later',serial);
};
restTarget.onpointercancel=()=>{restDrag=null;};
restTarget.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();void window.tree.action('rest-bird',state.wellbeing.serial);}};
let state=await window.tree.ready('desktop'),receivedAt=performance.now(),presentedSerial=null,drawnSerial=null,position={x:innerWidth-285,y:innerHeight-325},drag=null,lastArea='';
// Leave room around the hit box for the headband and drifting music notes.
function clamp(){position.x=Math.max(24,Math.min(innerWidth-284,position.x));position.y=Math.max(24,Math.min(innerHeight-298,position.y));}
function resize(){const ratio=devicePixelRatio;canvas.width=innerWidth*ratio;canvas.height=innerHeight*ratio;canvas.style.width=innerWidth+'px';canvas.style.height=innerHeight+'px';ctx.setTransform(ratio,0,0,ratio,0,0);clamp();}onresize=resize;resize();
function update(next){if(next.wellbeing.phase!=='inviting'||next.wellbeing.serial!==state.wellbeing.serial||next.restBlocked)restDrag=null;state=next;receivedAt=performance.now();renderInspiration(state);
 residues.replaceChildren();for(const [i,r]of state.residues.entries()){const b=document.createElement('button');b.className='residue';b.textContent='❧';b.setAttribute('aria-label','拾起这片落叶');b.dataset.id=r.id;b.style.left=Math.max(5,Math.min(innerWidth-40,position.x+25+i*40))+'px';b.style.top=Math.min(innerHeight-30,position.y+286)+'px';b.onclick=()=>window.tree.action('clean',r.id);residues.appendChild(b);}
}window.tree.onState(update);update(state);
window.tree.onNotice(message=>{if(message?.kind==='reset-ground')resetFoliage(ctx);});
window.tree.onNotice(message=>{if(message?.kind==='locate'){position={x:innerWidth-285,y:innerHeight-325};drag=null;clamp();update(state);}});
const taps=tapGesture(()=>window.tree.action('ambient-next','desktop'),()=>window.tree.action('desktop-travel'));
window.tree.onState(next=>{if(next.owner!=='desktop'||next.transfer||next.scene||next.restJourney)taps.cancel();});
window.addEventListener('blur',()=>{taps.cancel();restDrag=null;drag=null;});
pet.onpointerdown=e=>{if(e.button!==0||e.target.closest('button')){taps.cancel();return;}drag={x:e.clientX,y:e.clientY,px:position.x,py:position.y,moved:false};pet.setPointerCapture(e.pointerId);};
pet.onpointermove=e=>{if(!drag)return;const dx=e.clientX-drag.x,dy=e.clientY-drag.y;if(!drag.moved&&Math.abs(dx)+Math.abs(dy)>5){drag.moved=true;taps.cancel();void window.tree.action('ambient-interact');}if(drag.moved){position={x:drag.px+dx,y:drag.py+dy};clamp();}};
pet.onpointerup=()=>{if(drag&&!drag.moved)taps.tap();drag=null;update(state);};pet.onpointercancel=()=>{drag=null;taps.cancel();};
document.getElementById('pet-home').onclick=()=>{taps.cancel();window.tree.action('desktop-travel');};document.getElementById('pet-refresh').onclick=()=>{taps.cancel();window.tree.action('ambient-next','desktop');};
pet.ondragover=e=>{e.preventDefault();e.dataTransfer.dropEffect='move';pet.classList.add('dragover');};pet.ondragleave=e=>{if(!pet.contains(e.relatedTarget))pet.classList.remove('dragover');};
const feedFeedback=document.createElement('div');feedFeedback.id='feed-feedback';feedFeedback.role='status';feedFeedback.hidden=true;pet.appendChild(feedFeedback);
let feedbackTimer;
function showFeedFeedback(message=''){
 clearTimeout(feedbackTimer);feedFeedback.textContent=message;feedFeedback.hidden=!message;
 if(message)feedbackTimer=setTimeout(()=>{feedFeedback.hidden=true;feedFeedback.textContent='';},6000);
}
pet.ondrop=async e=>{
 e.preventDefault();pet.classList.remove('dragover');taps.cancel();showFeedFeedback();
 try{
  const result=await window.tree.feed(Array.from(e.dataTransfer.files));
  showFeedFeedback(result?.error||(result?.failed?.length?`${result.failed.length} 个文件未收集：${result.failed[0].reason}`:''));
 }catch{showFeedFeedback('文件暂时未收集，请稍后再试。');}
};
function frame(t){ctx.clearRect(0,0,innerWidth,innerHeight);const p=placement(state,'desktop');
 const rest=restView(state,Math.max(0,t-receivedAt));
 if(rest.desktop>.02&&state.wellbeing.phase==='inviting'&&drawnSerial!==state.wellbeing.serial){drawnSerial=state.wellbeing.serial;void window.tree.action('rest-drawn',drawnSerial);}
 const target=restTreeBounds(innerWidth,innerHeight,state.edge);
 restTarget.hidden=!rest.ready;restTarget.style.left=target.x+'px';restTarget.style.top=target.y+'px';restTarget.style.width=target.w+'px';restTarget.style.height=target.h+'px';
 if(rest.ready&&state.wellbeing.phase==='inviting'&&presentedSerial!==state.wellbeing.serial){
  presentedSerial=state.wellbeing.serial;void window.tree.action('rest-presented',presentedSerial);
 }
 if(state.wellbeing.phase!=='inviting')presentedSerial=null;
 if(state.scene){
  if(state.scene.output==='projection'){
   pet.style.display='none';residues.style.display='none';sceneUI.hidden=true;
   if(lastArea!=='[]'){window.tree.hitAreas([]);lastArea='[]';}
   requestAnimationFrame(frame);return;
  }
  const view=canopyView(state.scene);canopy.draw(ctx,innerWidth,innerHeight,state.scene,t/1000);
  pet.style.display='none';residues.style.display='none';sceneUI.hidden=false;
  sceneUI.style.opacity=String(view.fade);sceneLabel.textContent=view.label;
  document.getElementById('canopy-exit').disabled=state.scene.status==='leaving';
  const r=document.getElementById('canopy-exit').getBoundingClientRect(),serialized=JSON.stringify([{x:r.x,y:r.y,w:r.width,h:r.height}]);
  if(serialized!==lastArea){window.tree.hitAreas(JSON.parse(serialized));lastArea=serialized;}
  requestAnimationFrame(frame);return;
 }
 sceneUI.hidden=true;
 pet.style.left=position.x+'px';pet.style.top=position.y+'px';pet.style.display=p.visible?'block':'none';pet.style.opacity=String(Math.max(0,p.alpha));residues.style.display=state.owner==='desktop'?'block':'none';
 if(p.visible){let x=position.x+130,y=position.y+240;
  if(state.transfer){const edge=state.edge;const sx=edge==='left'?-100:edge==='right'?innerWidth+100:x;const sy=edge==='bottom'?innerHeight+180:y;x=x+(sx-x)*p.offset;y=y+(sy-y)*p.offset;}
  drawPlant(ctx,{x,y,size:270,growth:state.growth,species:state.species,fruits:inspirationCount(state),wellbeing:state.wellbeing,time:t/1000,effect:state.effect,opacity:Math.max(0,p.alpha),ambient:state.ambient?.event,ambientElapsed:Math.max(0,t-receivedAt)});
 }
 if(!p.visible)drawGroundLeaves(ctx,t/1000);
 ctx.save();
 if(restDrag){
  const push=state.edge==='bottom'?restDrag.dy:state.edge==='right'?restDrag.dx:-restDrag.dx;
  const offset=Math.max(0,Math.min(80,push));
  ctx.translate(state.edge==='bottom'?0:state.edge==='right'?offset:-offset,state.edge==='bottom'?offset:0);
 }
 drawRestDesktop(ctx,innerWidth,innerHeight,state,rest,t/1000);ctx.restore();
 const areas=[];if(!restTarget.hidden)areas.push(target);if(p.visible&&!state.transfer)areas.push({x:position.x,y:position.y,w:260,h:290});
 if(state.owner==='desktop')for(const el of residues.children){const r=el.getBoundingClientRect();areas.push({x:r.x,y:r.y,w:r.width,h:r.height});}
 const serialized=JSON.stringify(areas);if(serialized!==lastArea){window.tree.hitAreas(areas);lastArea=serialized;}
 requestAnimationFrame(frame);
}requestAnimationFrame(frame);
