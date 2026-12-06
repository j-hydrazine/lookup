import {CANOPY_PLAY} from './canopy-play.js';
// Thirty-second experience. Absolute scene time keeps preview and projector in sync.
export const IMMERSIVE_CYCLE = 30;
export const IMMERSIVE_SEASON = IMMERSIVE_CYCLE/4;
export function canStartImmersive(scene,now=Date.now()){
 return Boolean(scene?.status==='playing'&&scene.immersiveAt==null&&
  (scene.restUnlocked||(scene.play?.fallAt!=null&&now-scene.startedAt-scene.play.fallAt>=CANOPY_PLAY.end)));
}
export function startImmersive(scene,now=Date.now()){
 if(!canStartImmersive(scene,now))return false;
 scene.restUnlocked=true;scene.immersiveAt=now;return true;
}
export function canopyControlHit(scene,x,y,now=Date.now()){
 if(!scene||scene.status==='leaving'||y<424||y>=464)return null;
 if(x>=250&&x<444)return 'canopy-stop';
 if(x>=36&&x<230&&canStartImmersive(scene,now))return 'canopy-immersive';
 return null;
}
const smooth = x => { x=Math.max(0,Math.min(1,x));return x*x*(3-2*x); };
export function immersiveView(scene, now=Date.now()) {
 const active=scene.immersiveAt!=null;
 const seconds=active?Math.max(0,((scene.stopAt??now)-scene.immersiveAt)/1000):0;
 const t=Math.min(seconds,IMMERSIVE_CYCLE-1e-6), season=Math.floor(t/IMMERSIVE_SEASON), phase=(t%IMMERSIVE_SEASON)/IMMERSIVE_SEASON*30;
 const blend=season===3?0:smooth((phase-24)/6);
 const weights=[0,0,0,0];weights[season]=1-blend;weights[(season+1)%4]=blend;
 // Day -> dusk -> night -> dawn, continuous at every seasonal boundary.
 const night=smooth((phase-8)/7)*(1-smooth((phase-23)/7));
 const dusk=smooth((phase-5)/4)*(1-smooth((phase-11)/4));
 return {seconds,t,season,weights,night,dusk,amount:active?smooth(seconds/2):0};
}
