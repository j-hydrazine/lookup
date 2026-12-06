import manifest from '../shared/foliage.generated.js';
import {ambientLeafTrip} from './ambient-art.js';
const stages=new Map(),tracking=new WeakMap();
export const foliageReady=Promise.all(Object.entries(manifest).map(async([id,entries])=>{
 const leaves=entries.filter(e=>!e.base&&!e.flower),order=leaves.map((_,i)=>i).sort((a,b)=>((a+1)*.61803398875%1)-((b+1)*.61803398875%1));
 const layers=await Promise.all(entries.map(async entry=>{
  const image=new Image();image.src=new URL('../assets/trees/camphor/'+entry.file,import.meta.url).href;await image.decode();
  return {...entry,image,rank:order.indexOf(leaves.indexOf(entry))};
 }));stages.set(id,{layers,count:leaves.length});
}));
function memoryFor(ctx){
 let memory=tracking.get(ctx);if(memory)return memory;
 const key=['device','world'].includes(ctx.canvas.id)?`tree-ground-v1:${ctx.canvas.id}`:null;
 memory={id:null,density:1,mode:'growing',falls:[],key};
 if(key)try{
  const saved=JSON.parse(localStorage.getItem(key)||'[]');
  if(Array.isArray(saved))for(const fall of saved){
   const layer=stages.get(fall.id)?.layers.find(l=>!l.base&&!l.flower&&l.rank===fall.rank);
   if(layer&&['landX','groundY','angle','scale'].every(k=>Number.isFinite(fall[k]))&&fall.scale>0&&fall.scale<10)memory.falls.push({...fall,layer,settled:true});
  }
 }catch{/* A damaged visual cache must not prevent the tree from rendering. */}
 tracking.set(ctx,memory);return memory;
}
function persistGround(memory){
 if(!memory.key)return;
 try{localStorage.setItem(memory.key,JSON.stringify(memory.falls.map(({id,rank,landX,groundY,angle,scale})=>({id,rank,landX,groundY,angle,scale}))));}catch{/* Keep the visible pile if local storage is unavailable. */}
}
export function resetFoliage(ctx){
 const memory=memoryFor(ctx);memory.falls=[];memory.id=null;persistGround(memory);
}
function detach(memory,layer,id,time,anchor){
 const scale=anchor.size/480,px=layer.x+layer.w/2-240,py=layer.y+layer.h/2-425;
 const angle=anchor.sway+(memory.ignored?Math.sin(layer.rank)*.055:0);
 const x=anchor.x+(px*Math.cos(anchor.sway)-py*Math.sin(anchor.sway))*scale;
 const y=anchor.y+(px*Math.sin(anchor.sway)+py*Math.cos(anchor.sway))*scale;
 const seed=layer.rank+memory.falls.length*7;
 const groundY=anchor.y+(17+Math.sin(seed*1.31)*4)*scale;
 const landX=x+Math.sin(seed*2.399)*45*scale;
 memory.falls.push({id,rank:layer.rank,layer,at:time,x,y,landX,groundY,scale,
  startAngle:angle,angle:Math.sin(seed*1.71)*.55,duration:2.1+Math.sqrt(Math.max(0,groundY-y)/Math.max(.01,scale))*.1,seed});
}
export function drawFoliage(ctx,id,density=1,ignored=0,time=0,restAge=100,anchor={x:0,y:0,size:480,sway:0},paint=true,pose=null){
 const {layers,count}=stages.get(id),memory=memoryFor(ctx);density=Math.max(.12,Math.min(1,density));
 if(memory.id!==id){memory.id=id;memory.density=density;memory.mode='growing';}
 const factor=(layer,value)=>layer.base?1:layer.flower?Math.max(0,Math.min(1,(value-.85)/.15)):Math.max(0,Math.min(1,value*count-layer.rank));
 memory.ignored=ignored;
 if(density<memory.density){
  memory.mode='shedding';
  // A leaf stays whole until it detaches. Never fade it or draw a ghost on the branch.
  for(const layer of layers)if(!layer.base&&!layer.flower&&factor(layer,memory.density)>0&&factor(layer,density)===0)detach(memory,layer,id,time,anchor);
  persistGround(memory);
 }else if(density>memory.density)memory.mode='growing';
 memory.density=density;
 if(!paint)return;
 const candidates=pose?.kind==='shake'?layers.filter(layer=>!layer.base&&!layer.flower&&layer.w*layer.h>40&&factor(layer,density)>0):[];
 const tripCount=candidates.length<=4?Math.min(1,candidates.length):3;
 const selected=Array.from({length:tripCount},(_,i)=>candidates[Math.floor((i+.5)*candidates.length/tripCount)]);
 const flying=[];
 function paintLayer(layer,amount,trip=null){
  ctx.save();
  ctx.translate(layer.x+layer.w/2-240+(trip?.x||0),layer.y+layer.h/2-425+(trip?.y||0));
  if(trip)ctx.rotate(trip.angle);
  if(!layer.base){
   if(pose&&!trip){
    const side=Math.sign(layer.x+layer.w/2-240)||1;
    const flutter=Math.sin(pose.time*30-layer.rank*.7)*pose.leafShake;
    ctx.rotate(flutter*.32+side*pose.leafSpread*1.4+pose.leafLook*.12);
    ctx.translate(side*pose.leafSpread*18,-Math.abs(flutter)*2);
    ctx.scale(1+pose.leafSpread,1+pose.leafSpread+flutter*.12);
   }
   ctx.rotate(ignored?Math.sin(layer.rank)*.055:0);
   const unfold=restAge<12?.88+.12*Math.min(1,Math.max(0,(restAge-layer.rank%6)/6)):1;
   const size=(memory.mode==='growing'?.12+.88*amount:1)*unfold;ctx.scale(size,size);
  }
  ctx.drawImage(layer.image,-layer.w/2,-layer.h/2);ctx.restore();
 }
 for(const layer of layers){
  const amount=factor(layer,density);if(amount<=0)continue;
  const index=selected.indexOf(layer),trip=index>=0?ambientLeafTrip(pose,index,layer.y+layer.h/2-425):null;
  if(trip)flying.push({layer,amount,trip});else paintLayer(layer,amount);
 }
 for(const {layer,amount,trip} of flying)paintLayer(layer,amount,trip);
}
// Detached leaves live in the screen's coordinates, outside the tree's sway/drag transform.
// Landed leaves stay at rest, including while new foliage grows or the tree changes stage.
export function drawGroundLeaves(ctx,time){
 const memory=memoryFor(ctx);
 for(const fall of memory.falls){
  const l=fall.layer,age=fall.settled?Infinity:Math.max(0,time-fall.at),p=Math.min(1,age/fall.duration);
  let x=fall.landX,y=fall.groundY,angle=fall.angle,flatten=.58;
  if(p<1){
   const flutter=Math.sin(p*Math.PI),travel=p*p*(3-2*p);
   x=fall.x+(fall.landX-fall.x)*travel+Math.sin(p*9+fall.seed)*18*fall.scale*flutter;
   y=fall.y+(fall.groundY-fall.y)*Math.pow(p,1.45);
   angle=fall.startAngle+(fall.angle-fall.startAngle)*travel+Math.sin(p*11+fall.seed)*.65*flutter;
   flatten=1-.42*Math.pow(p,5);
  }else if(!fall.settled){
   const contact=age-fall.duration;
   // One small, damped bounce, followed by a completely stationary resting pose.
   if(contact<.65)y-=Math.sin(contact/.65*Math.PI)*4*fall.scale*(1-contact/.65);
   else fall.settled=true;
  }
  ctx.save();ctx.translate(x,y);ctx.scale(fall.scale,fall.scale*flatten);ctx.rotate(angle);
  ctx.drawImage(l.image,-l.w/2,-l.h/2);ctx.restore();
 }
}
