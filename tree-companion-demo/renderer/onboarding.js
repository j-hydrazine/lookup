// One introduction, shared with the 480 × 480 device preview.
const studio=document.getElementById('studio');
function sync(state){
 if(state.onboarding.step!=='complete'){
  studio.inert=true;
  window.location.replace('device-intro.html');
  return;
 }
 studio.hidden=false;studio.inert=false;
 document.body.classList.remove('intro-loading');
}
window.tree.onState(sync);
sync(await window.tree.ready('device'));
document.getElementById('intro-replay').onclick=()=>{window.location.href='device-intro.html';};
