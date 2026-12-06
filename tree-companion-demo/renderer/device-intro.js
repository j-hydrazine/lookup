import {createTreeArt,setTreeArt} from './tree-art-layout.js';
import {treeChoices} from '../shared/tree-choices.js?v=english-names-1';
const $=id=>document.getElementById(id),pages=['splash','welcome','choose','planted','companion'];
// Desktop enrollment uses the persistent garden. Completed gardens can replay
// this introduction without replacing their tree or losing their progress.
const saved=window.tree?await window.tree.ready('device'):null;
const enrolling=Boolean(saved&&saved.onboarding.step!=='complete');
const storageKey='tree-small-screen-preview-v1';
let previewSaved=null,replaying=false;
try{previewSaved=JSON.parse(localStorage.getItem(storageKey));}catch{/* Preview works in memory if storage is unavailable. */}
function remember(){
 if(window.tree)return;
 try{localStorage.setItem(storageKey,JSON.stringify({step,choice:treeChoices[index].id}));}
 catch{$('intro-error').textContent='当前浏览器无法保存进度，刷新后会重新开始。';$('intro-error').hidden=false;}
}
let step='splash',index=1,press=null,suppressClick=false,planting=false,busy=false,transitionTimer;
for(const [i,tree] of treeChoices.entries()){
 const card=document.createElement('button');card.className='tree-card';card.dataset.tree=tree.id;card.type='button';card.setAttribute('aria-label',`${tree.name}，${tree.color}`);
 const img=createTreeArt(tree.id,tree.color);card.append(img);
 card.onclick=()=>{if(!suppressClick)choose(i);};$('trees').append(card);
}
function render(focus=false){
 for(const id of pages)$(id).hidden=id!==step;
 $('device-screen').dataset.step=step;$('device-screen').dataset.choice=treeChoices[index].id;
 const tree=treeChoices[index];
 [...$('trees').children].forEach((card,i)=>{card.dataset.position=String(i-index);card.setAttribute('aria-pressed',String(i===index));card.tabIndex=Math.abs(i-index)>1?-1:0;});
 $('previous').disabled=index===0;$('next').disabled=index===2;
 $('tree-name').textContent=tree.name;
 for(const id of ['planted-art']){setTreeArt($(id),tree.id);$(id).setAttribute('aria-label',tree.color);}
 document.querySelector('.preview-main').hidden=step==='companion';
 // Embed the original page without altering its controls, artwork or timeline.
 // Leaving it unloads its animation loop; returning starts the original preview.
 const host=$('companion');
 if(step==='companion'){
  host.dataset.choice=tree.id;
  if(!host.firstElementChild){
   const frame=document.createElement('iframe');frame.id='original-flow';
   frame.title='原有枝叶、小鸟与投影预览';frame.src='rest-preview.html';host.append(frame);
  }
 }else host.replaceChildren();
 if(focus)$(step).querySelector('h1')?.focus({preventScroll:true});
}
function go(next){if(!pages.includes(next))return;clearTimeout(transitionTimer);step=next;press=null;remember();render(true);const button=$(next).querySelector('.primary,.intro-forward');if(button){button.disabled=true;transitionTimer=setTimeout(()=>{button.disabled=false;},550);}}
function sync(state){
 if(replaying)return;
 const species=treeChoices.some(t=>t.id===state.species)?state.species:state.onboarding.choice;
 index=Math.max(0,treeChoices.findIndex(t=>t.id===(state.onboarding.step==='complete'?species:state.onboarding.choice)));
 const next=state.onboarding.step==='complete'?'companion':state.onboarding.step;
 if(step!==next)go(next);else render();
}
async function act(action,choice){
 if(busy)return false;
 busy=true;$('device-screen').inert=true;$('intro-error').hidden=true;
 try{sync(await window.tree.introduce(action,choice));return true;}
 catch{
  $('intro-error').textContent='这一步还没保存好，请再试一次。';$('intro-error').hidden=false;
  return false;
 }finally{busy=false;$('device-screen').inert=false;}
}
async function choose(next){
 if(busy||step!=='choose'||next<0||next>=treeChoices.length)return;
 const focusedCard=document.activeElement?.closest('.tree-card');
 if(enrolling&&!replaying)await act('browse',treeChoices[next].id);else{index=next;remember();render();}
 if(focusedCard)$('trees').children[index].focus({preventScroll:true});
}
$('enter').onclick=()=>enrolling&&!replaying?act('enter'):go('welcome');
$('meet').onclick=()=>enrolling&&!replaying?act('browse',treeChoices[index].id):go('choose');
$('back').onclick=()=>enrolling&&!replaying?act('back'):go('welcome');
$('previous').onclick=()=>choose(index-1);$('next').onclick=()=>choose(index+1);
$('plant').onclick=async()=>{
 if(step!=='choose'||planting||busy)return;
 planting=true;
 try{
  if(enrolling&&!replaying){if(await act('plant'))await act('finish');}
  else go('companion');
 }finally{planting=false;}
};
// This recovery button is shown only when planting was saved but finishing failed.
$('start').onclick=()=>enrolling&&!replaying?act('finish'):go('companion');
$('restart').onclick=()=>{replaying=true;index=1;planting=false;$('intro-error').hidden=true;go('splash');};
const trees=$('trees');
trees.onpointerdown=e=>{if(e.button===0)press={x:e.clientX,y:e.clientY};};
trees.onpointermove=e=>{if(press&&Math.abs(e.clientX-press.x)>12&&Math.abs(e.clientX-press.x)>Math.abs(e.clientY-press.y))trees.setPointerCapture(e.pointerId);};
trees.onpointerup=e=>{if(!press)return;const dx=e.clientX-press.x,dy=e.clientY-press.y;press=null;const scale=$('device-screen').getBoundingClientRect().width/480;
 if(Math.abs(dx)>40*scale&&Math.abs(dx)>Math.abs(dy)){suppressClick=true;choose(index+(dx<0?1:-1));setTimeout(()=>{suppressClick=false;},0);}
};
trees.onpointercancel=()=>{press=null;};
$('device-screen').addEventListener('keydown',e=>{if(step==='choose'&&['ArrowLeft','ArrowRight','Home','End'].includes(e.key)){e.preventDefault();choose(e.key==='Home'?0:e.key==='End'?2:index+(e.key==='ArrowLeft'?-1:1));}});
for(const image of document.querySelectorAll('#planted-art')){
 const id='green';
 const svg=createTreeArt(id,image.alt||'');svg.id=image.id;svg.classList.add(...image.classList);image.replaceWith(svg);
}
$('restart').hidden=enrolling;
$('start').replaceChildren(document.createTextNode('开始我们的日常 ↗'));
if(window.tree){
 document.querySelector('.preview-help').textContent='选好小树，继续原来的枝叶、小鸟与树荫体验。';
 window.tree.onState(sync);sync(saved);
}else if(previewSaved&&pages.includes(previewSaved.step)&&treeChoices.some(t=>t.id===previewSaved.choice)){
 index=treeChoices.findIndex(t=>t.id===previewSaved.choice);step=previewSaved.step;
 if(step==='planted')step='companion';
}
render();document.body.classList.remove('intro-loading');
