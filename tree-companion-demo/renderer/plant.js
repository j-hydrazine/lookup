import {drawGreen} from './green-growth.js';
import {treeChoices,choiceAsset} from '../shared/tree-choices.js';
import {treeStage,treeStages,treeColors} from '../shared/tree-art.js';
import {drawFoliage,drawGroundLeaves,foliageReady} from './foliage.js';
import {drawFruitTree,fruitReady} from './fruit.js';
import {ambientPose,drawAmbientAccessories} from './ambient-art.js';
export {drawGroundLeaves,resetFoliage} from './foliage.js';
const images=new Map();
export const plantReady=Promise.all(treeStages.map(async stage=>{
  const image=new Image();
  image.src=new URL(`../assets/trees/camphor/${stage.id}.svg`,import.meta.url).href;
  await image.decode();images.set(stage.id,image);
}));
const choiceImages=new Map();
await Promise.all(treeChoices.map(async tree=>{const img=new Image();img.src=choiceAsset(tree.id);await img.decode();choiceImages.set(tree.id,img);}));
await plantReady;
await foliageReady;
await fruitReady;
export function drawPlant(ctx,{x,y,size,growth=0,species='camphor',time=0,effect=null,opacity=1,wellbeing=null,fruits=0,ground=true,swayScale=1,ambient=null,ambientElapsed=0}){
  const age=effect?(Date.now()-effect.at)/1000:100;
  const wind=effect?.kind==='wind'?Math.max(0,1-age/5):0;
  const pet=effect?.kind==='pet'?Math.max(0,1-age/1.6):0;
  const pose=ambientPose(ambient,ambientElapsed);
  const sway=(Math.sin(time*1.1)*.014*(pose.kind&&pose.kind!=='listen'?1-pose.envelope:1)+Math.sin(time*6)*(.055*wind+.03*pet))*swayScale+pose.angle;
  ctx.save();ctx.globalAlpha*=opacity;ctx.translate(x+pose.shift*size/480,y-pose.lift*size/480);ctx.rotate(sway);ctx.scale(size/480*pose.scaleX,size/480*pose.scaleY);ctx.transform(1,0,pose.shear,1,0,0);
  ctx.imageSmoothingEnabled=true;ctx.imageSmoothingQuality='high';
  const selected=choiceImages.get(species);
  if(species==='green'&&selected&&(growth<6||['water','feed'].includes(effect?.kind)&&effect.before<6&&age<3))drawGreen(ctx,selected,images,growth,effect,age);
  else if(selected&&species!=='green'){const height=355,width=height*selected.naturalWidth/selected.naturalHeight;ctx.drawImage(selected,-width/2,-height,width,height);}
  else {
  const visualGrowth=species==='green'?(growth>=12?12:9):growth;
  if(species==='green')ctx.scale(390/350,390/350);
  if(fruits>0&&wellbeing&&wellbeing.foliage===1&&!wellbeing.ignored)drawFoliage(ctx,'mature',1,0,time,100,{x,y,size,sway},false);
  if(fruits>0)drawFruitTree(ctx,fruits,effect,pose.kind||wellbeing&&(wellbeing.foliage<1||wellbeing.ignored)?()=>drawFoliage(ctx,'mature',wellbeing?.foliage??1,wellbeing?.ignored??0,time,100,{x,y,size,sway},true,pose):null);
  else if(wellbeing||pose.kind)drawFoliage(ctx,treeStage(visualGrowth).id,wellbeing?.foliage??1,wellbeing?.ignored??0,time,effect?.kind==='rest'?age:100,{x,y,size,sway},true,pose);
  else ctx.drawImage(images.get(treeStage(visualGrowth).id),-240,-425);
  drawAmbientAccessories(ctx,pose,fruits>0?'mature':treeStage(visualGrowth).id);
  }
  ctx.restore();
  if(wellbeing&&ground)drawGroundLeaves(ctx,time);
  if(ambient?.kind==='rain'||species!=='green'&&age<3&&['water','feed','eat'].includes(effect?.kind)){
    const rain=ambient?.kind==='rain',fallTime=rain?time:age;
    ctx.save();ctx.globalAlpha*=opacity*(rain ? .8 : Math.max(0,1-age/3));
    for(let i=0;i<9;i++){
      const px=x+Math.sin(i*5.3)*size*.3,py=y-size*.8+((fallTime*.5+i*.13)%1)*size*.7;
      ctx.fillStyle=rain||effect?.kind==='water'?'#8dbebd':'#bbcd69';ctx.fillRect(px,py,4,7);
    }ctx.restore();
  }
}
export function drawLeaf(ctx,x,y,size=15){ctx.save();ctx.strokeStyle=treeColors[0];ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(x+size*.35,y-size*.4);ctx.lineTo(x+size,y-size*.55);ctx.lineTo(x+size*.65,y+size*.2);ctx.closePath();ctx.stroke();ctx.restore();}
export function placement(state,role,now=Date.now()){
  const t=state.transfer;
  if(!t)return {visible:state.owner===role,progress:1,offset:0,alpha:1};
  const p=Math.max(0,Math.min(1,(now-t.start)/t.duration));
  if(role===t.from)return {visible:p<.5,progress:p,offset:p*2,alpha:1-p*2};
  return {visible:p>=.5,progress:p,offset:(1-p)*2,alpha:(p-.5)*2};
}
