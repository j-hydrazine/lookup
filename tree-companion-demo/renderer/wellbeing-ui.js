const titles={observing:'和小树一起，留一点休息时间',deferred:'等当前互动结束，再邀请你休息',inviting:'用电脑有一会儿了，陪我休息一下？',waiting:'好呀，新叶开始长了',resting:'慢慢呼吸，小树陪你歇一会儿',recovering:'休息完成，新叶正慢慢展开'};
export function initWellbeingUI(action){for(const button of document.querySelectorAll('[data-rest-action]'))button.onclick=()=>action(button.dataset.restAction);}
export function renderWellbeing(state,view=null){
 const w=state.wellbeing;if(!w)return;
 const blocked=Boolean(state.scene||state.transfer||state.busy||state.restBlocked);
 for(const root of document.querySelectorAll('[data-rest-ui]')){
  const floating=root.dataset.restUi==='floating';root.hidden=floating&&(blocked||!view?.card);
  root.querySelector('[data-rest-title]').textContent=floating?(w.phase==='inviting'?'一起歇一会儿，\n让新叶长出来？':w.phase==='recovering'?'新叶长好了':'好呀，新叶开始长了'):titles[w.phase];
  root.querySelector('[data-rest-detail]').textContent=floating?(w.phase==='inviting'?'松开鼠标，把目光交给远一点的地方。':w.phase==='recovering'?'谢谢你，陪我慢下来。':'小树回到桌边，陪你慢慢歇一会儿。'):['waiting','resting'].includes(w.phase)?`${Math.floor(w.restMs/1000)} / 180 秒 · ${w.reason}`:w.phase==='observing'?`${w.cycles} / 6 个观察周期 · ${w.reason}`:w.phase==='inviting'?'拖回提醒枝条或在小屏向下划可拒绝；30 秒未回应会自动收起。双击枝条接受休息。':w.reason;
  for(const button of root.querySelectorAll('[data-rest-action]')){
   const kind=button.dataset.restAction;
   button.hidden=kind==='rest-accept'?!['observing','inviting'].includes(w.phase):kind==='rest-later'?w.phase!=='inviting':kind==='rest-confirm'?!['waiting','resting'].includes(w.phase):!['waiting','resting'].includes(w.phase);
   if(floating&&w.phase!=='inviting')button.hidden=true;
   button.disabled=blocked||(kind==='rest-confirm'&&!w.canConfirm);
   if(kind==='rest-accept')button.textContent=w.phase==='inviting'?'好，歇 3 分钟':'现在休息一会儿';
   if(kind==='rest-later')button.textContent='等我一下';
   if(floating){const [icon,label]={'rest-accept':['☾','接受休息'],'rest-later':['↷','稍后休息'],'rest-confirm':['✓','确认已休息三分钟'],'rest-cancel':['×','结束休息']}[kind];button.textContent=icon;button.setAttribute('aria-label',label);}
  }
 }
}
