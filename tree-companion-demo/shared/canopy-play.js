// Scene-local milliseconds, shared by the studio, standalone preview and projection.
// Projection begins before the native apple clock reaches zero. The device
// shares the handoff, impact and finish times in app_game.h.
// Invite touch as soon as the look-up cue finishes; leaves may keep filling in.
export const CANOPY_PLAY = Object.freeze({shade:8200, shake:2800, lead:1600, shadowStart:-1000, shadowEnd:1500, appleStart:2100, impact:3600, bounceEnd:4250, fadeAt:4800, end:5200});
export function canopyTap(scene, now=Date.now()) {
  if(!scene || scene.status!=='playing' || scene.startedAt===null)return false;
  scene.feedbackAt=now-scene.startedAt;
  if(scene.immersiveAt!=null)return false;
  const age=now-scene.startedAt;
  if(age<CANOPY_PLAY.shade)return false;
  const previous=scene.play;
  if(previous?.fallAt!=null && age-previous.fallAt<CANOPY_PLAY.end)return false;
  if(previous?.fallAt!=null)scene.restUnlocked=true;
  const count=previous?.fallAt!=null?1:(previous?.count||0)+1;
  scene.play={serial:(previous?.serial||0)+1,count,tapAt:age,fallAt:count===3?age+CANOPY_PLAY.lead:null};
  return true;
}
export const CANOPY_FEEDBACK_MS = 650;
export function canopyFeedback(scene, now=Date.now()) {
  if(scene?.status!=='playing'||scene.feedbackAt==null)return null;
  const age=now-scene.startedAt-scene.feedbackAt;
  if(age<0||age>=CANOPY_FEEDBACK_MS)return null;
  const progress=age/CANOPY_FEEDBACK_MS;
  return {progress,alpha:1-progress,shear:Math.sin(progress*Math.PI*4)*.045*(1-progress)};
}
export function canopyPlayView(scene, now=Date.now()) {
  if(!scene?.play || scene.status!=='playing')return {shakeAge:-1,fallAge:null,duck:0};
  const age=now-scene.startedAt,shakeAge=age-scene.play.tapAt;
  const fallAge=scene.play.fallAt==null?null:age-scene.play.fallAt;
  const hit=fallAge==null?-1:fallAge-CANOPY_PLAY.impact;
  return {shakeAge:shakeAge>=0&&shakeAge<CANOPY_PLAY.shake?shakeAge:-1,fallAge,
    duck:hit>=0&&hit<460?Math.sin(Math.PI*hit/460):0};
}
export function canopyTouchPrompt(scene,now=Date.now()){
 return Boolean(scene?.status==='playing'&&scene.startedAt!=null&&now-scene.startedAt>=CANOPY_PLAY.shade&&!scene.play&&scene.immersiveAt==null);
}
export function canopyTreeHit(x,y,scene=null,now=Date.now()){
 return x>=175&&x<=275&&y>=20&&y<=375||canopyTouchPrompt(scene,now)&&x>=276&&x<=444&&y>=120&&y<=184;
}
