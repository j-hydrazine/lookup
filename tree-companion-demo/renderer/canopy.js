import {canopyView, deviceCanopyView, ease} from '../shared/canopy-view.js';
import {drawPlant,drawGroundLeaves} from './plant.js';
import art from '../shared/canopy-art.generated.js';
import {canopyPlayView,canopyFeedback,CANOPY_PLAY} from '../shared/canopy-play.js';
import {drawCanopyShadow,drawCanopyApple} from './canopy-apple.js';
import {drawLookUp,drawLookDown,drawTouchPrompt} from './canopy-guidance.js';
import {drawImmersiveCanopy} from './canopy-immersive.js';
import {immersiveView,canStartImmersive} from '../shared/canopy-immersive.js';

const companionArt=new Image();
companionArt.src=new URL('../assets/trees/camphor/seated-companion.svg',import.meta.url).href;
await companionArt.decode();

export function drawDeviceCanopy(ctx, scene, time, now = Date.now(), plantState = {}) {
  const view = deviceCanopyView(scene, now);
  const feedback = canopyFeedback(scene, now);
  ctx.save(); ctx.beginPath(); ctx.rect(0, 0, 480, 480); ctx.clip();
  ctx.fillStyle = '#faf9f2'; ctx.fillRect(0, 0, 480, 480);
  const paintTree=()=>{
    ctx.save();
    if(feedback)ctx.transform(1,0,feedback.shear,1,-view.rootY*feedback.shear,0);
    drawPlant(ctx, {x:240, y:view.rootY, size:view.size, growth:view.level,
      wellbeing:plantState.wellbeing, fruits:plantState.fruits, ground:false, swayScale:0, time, opacity:view.fade});
    ctx.restore();
  };
  // Extend the bare trunk, keeping both the root and the leaf shapes unchanged.
  paintTree();
  if(view.extension){
    ctx.fillRect(0,0,480,view.fixedBaseTop);
    const crownY=view.crownBottom-view.extension;
    ctx.save();ctx.beginPath();ctx.rect(0,Math.max(0,crownY),480,view.fixedBaseTop-Math.max(0,crownY));ctx.clip();
    ctx.translate(240,view.fixedBaseTop);ctx.scale(view.trunkWidth,1+view.extension/(view.fixedBaseTop-view.crownBottom));ctx.translate(-240,-view.fixedBaseTop);
    paintTree();ctx.restore();
    if(crownY>0){
      ctx.save();ctx.beginPath();ctx.rect(0,0,480,crownY);ctx.clip();
      ctx.translate(0,-view.extension);paintTree();ctx.restore();
    }
  }
  if(plantState.wellbeing)drawGroundLeaves(ctx,time);
  // The larger figure keeps its feet on the same fixed root line.
  if(view.seated){
    ctx.save();
    ctx.globalAlpha*=view.seated * view.fade;
    const scale=1.6;
    const {duck}=canopyPlayView(scene,now);
    // Keep the original rest pose and position; only the impact briefly dips it.
    if(duck){ctx.translate(259,325);ctx.rotate(duck*.045);ctx.scale(1,1-duck*.035);ctx.translate(-259,-325);}
    ctx.drawImage(companionArt,238,view.rootY-90*scale-(1-view.seated)*10,72*scale,92*scale);
    ctx.restore();
  }
  drawCanopyApple(ctx,canopyPlayView(scene,now).fallAge);
  if(feedback){
    ctx.save();ctx.globalAlpha*=feedback.alpha*view.fade;ctx.fillStyle='#8da35e';
    for(const [dx,dy] of [[-1,-.6],[1,-.8],[-.8,.7],[1,.5]]){
      const distance=30+24*feedback.progress,x=240+dx*distance,y=190+dy*distance;
      ctx.beginPath();ctx.moveTo(x-6,y);ctx.lineTo(x,y-4);ctx.lineTo(x+6,y);ctx.lineTo(x,y+4);ctx.closePath();ctx.fill();
    }
    ctx.restore();
  }
  if(scene.status==='playing')drawLookUp(ctx,view.age);
  drawTouchPrompt(ctx,scene,now);
  if(scene.status==='playing'){
   const button=(x,label)=>{
    ctx.fillStyle='#a5b08e';ctx.fillRect(x+3,427,194,40);
    ctx.fillStyle='#38422c';ctx.fillRect(x,424,194,40);
    ctx.fillStyle='#c6ff35';ctx.fillRect(x+2,426,190,36);
    ctx.fillStyle='#303928';ctx.font='24px "Tree Pixel"';ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText(label,x+97,444);
   };
   if(canStartImmersive(scene,now))button(36,'沉浸休息');
   button(250,'EXIT');
  }
  ctx.restore();
}

// Intermediate geometry is taken directly from the user's four-tree artwork.
// At completion we draw the untouched SVG, rather than an approximation of it.
const finalArt=new Image(),backgroundArt=new Image();
finalArt.src=new URL('../assets/trees/camphor/canopy/final.svg',import.meta.url).href;
backgroundArt.src=new URL('../assets/trees/camphor/canopy/background.svg',import.meta.url).href;
export const canopyReady=Promise.all([finalArt.decode(),backgroundArt.decode()]);
await canopyReady;
const trunks=art.trees.map(tree=>({...tree,path:new Path2D(tree.d),radius:Math.max(...[
 [tree.bounds[0],tree.bounds[1]],[tree.bounds[0]+tree.bounds[2],tree.bounds[1]],
 [tree.bounds[0],tree.bounds[1]+tree.bounds[3]],[tree.bounds[0]+tree.bounds[2],tree.bounds[1]+tree.bounds[3]],
].map(([x,y])=>Math.hypot(x-tree.anchor[0],y-tree.anchor[1])))+20}));
const leaves=art.leaves.map(leaf=>({...leaf,path:new Path2D(leaf.d)}));
// Connected strokes share a pivot, so a split leaf cannot tear apart while twisting.
const leafGroups=[...Map.groupBy(leaves,leaf=>`${leaf.tree}:${leaf.reveal}`).values()].map(group=>({
 leaves:group,x:group.reduce((n,l)=>n+l.cx,0)/group.length,y:group.reduce((n,l)=>n+l.cy,0)/group.length
}));

export class CanopyRenderer {
 draw(ctx,width,height,scene,_time,now=Date.now()){
  const view=canopyView(scene,now);if(!view||!view.fade)return;
  const start=scene.durations.grow;
  const duration=scene.durations.breakout*.5+scene.durations.spread;
  const progress=Math.max(0,Math.min(1,(view.age-start)/duration));
  if(progress<=0)return;
  // Stretch to the output dimensions, as requested: keep every tree and fill both edges.
  const scaleX=width/art.width,scaleY=height/art.height;
  ctx.save();ctx.globalAlpha*=view.fade;
  ctx.fillStyle='#fff';ctx.fillRect(0,0,width,height);
  ctx.scale(scaleX,scaleY);
  ctx.beginPath();ctx.rect(0,0,art.width,art.height);ctx.clip();
  ctx.imageSmoothingEnabled=true;ctx.imageSmoothingQuality='high';
  const play=canopyPlayView(scene,now);
  const finishWithShadow=()=>{
   ctx.restore();ctx.save();ctx.globalAlpha*=view.fade;
   // Draw in output pixels so a wide projector cannot stretch the circular shadow.
   drawCanopyShadow(ctx,width,height,play.fallAge);
   drawLookDown(ctx,width,height,play.fallAge);ctx.restore();
  };
  if(progress===1&&immersiveView(scene,now).amount>0){
   if(immersiveView(scene,now).amount<1)ctx.drawImage(finalArt,0,0,art.width,art.height);
   if(drawImmersiveCanopy(ctx,scene,now,play)){finishWithShadow();return;}
  }
  if(progress===1&&play.shakeAge<0){
   ctx.drawImage(finalArt,0,0,art.width,art.height);
   finishWithShadow();return;
  }
  ctx.drawImage(backgroundArt,0,0,art.width,art.height);
  const growth=trunks.map((_,i)=>Math.max(0,Math.min(1,(progress-i*.15)/.55)));
  for(const [i,tree]of trunks.entries()){
   const reveal=ease(growth[i]/.45);if(!reveal)continue;
   ctx.save();ctx.beginPath();ctx.arc(tree.anchor[0],tree.anchor[1],tree.radius*reveal,0,Math.PI*2);ctx.clip();
   ctx.fillStyle=tree.color;ctx.fill(tree.path);ctx.restore();
  }
  if(progress===1&&play.shakeAge>=0){
   const t=play.shakeAge/CANOPY_PLAY.shake,envelope=Math.pow(1-t,1.5);
   for(const [i,group]of leafGroups.entries()){
    const angle=.34*envelope*Math.sin(t*Math.PI*6)*(i%2?1:-1);
    ctx.save();ctx.translate(group.x,group.y+14);ctx.rotate(angle);ctx.translate(-group.x,-group.y-14);
    for(const leaf of group.leaves){ctx.strokeStyle=leaf.color;ctx.lineWidth=leaf.width;ctx.lineJoin='miter';ctx.lineCap='butt';ctx.stroke(leaf.path);}
    ctx.restore();
   }
   finishWithShadow();return;
  }
  // Each original leaf appears whole at its final size; only opacity changes.
  for(const leaf of leaves){
   const reveal=ease((growth[leaf.tree]-.18-leaf.reveal*.64)/.18);if(!reveal)continue;
   ctx.save();ctx.globalAlpha*=reveal;
   ctx.strokeStyle=leaf.color;ctx.lineWidth=leaf.width;ctx.lineJoin='miter';ctx.lineCap='butt';ctx.stroke(leaf.path);ctx.restore();
  }
  ctx.restore();
 }
}
