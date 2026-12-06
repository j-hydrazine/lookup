import {GREEN_CARE_MS,greenCareAge} from '../shared/green-care-timing.js';
const smooth=v=>{v=Math.max(0,Math.min(1,v));return v*v*(3-2*v);};
function line(ctx,x,y,a,b,width,color){ctx.strokeStyle=color;ctx.lineWidth=width;ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(a,b);ctx.stroke();}
// Reuse the artist's existing tree stages; only care feedback is drawn here.
export function drawGreen(ctx,image,stages,level,effect,age){
 const caring=['water','feed'].includes(effect?.kind)&&effect.before<6&&age<GREEN_CARE_MS/1000;
 age=greenCareAge(age);
 const g=caring?effect.before+(Math.min(6,level)-effect.before)*smooth((age-.8)/1.8):Math.min(6,level);
 ctx.save();ctx.scale(480/350,480/350);ctx.translate(-240,-365);
 const phase=g/2,from=Math.floor(phase),blend=smooth(phase-from);
 const draw=(stage,alpha)=>{if(alpha<.005)return;ctx.save();ctx.globalAlpha*=alpha;
  if(stage===0){const h=216,w=h*image.naturalWidth/image.naturalHeight;ctx.drawImage(image,240-w/2,365-h,w,h);}
  else{const size=stage===1?360:stage===2?400:390;ctx.drawImage(stages.get(stage===3?'mature':'young'),240-size/2,365-425*size/480,size,size);}
  ctx.restore();};
 draw(from,1-blend);if(from<3)draw(from+1,blend);
 if(caring){
  const water='#71adbe',soil='#795638',sack='#c6a478',seam='#896747',label='#eee0c4';
  if(effect.kind==='water'){
   if(age<1.9){ctx.fillStyle=water;ctx.fillRect(100,112,31,23);line(ctx,102,111,110,102,4,water);line(ctx,110,102,126,109,4,water);line(ctx,128,124,149,140,7,water);
    for(let i=0;i<12;i++){const f=(age*.85+i/12)%1,x=150+80*f+Math.sin(i*7.1)*12*f,y=143+216*f;line(ctx,x,y,x-2,y-7,3,water);}}
   if(age>.7){const r=10+(age*.7%1)*30;line(ctx,225-r,369,225+r,369,2,water);}
  }else{
   if(age<1.8){
    // Gathered paper sack, folded rim and a label showing fertilizer granules.
    ctx.fillStyle=seam;ctx.fillRect(320,246,24,7);ctx.fillRect(317,253,30,5);ctx.fillRect(312,258,40,34);ctx.fillRect(316,292,32,4);
    ctx.fillStyle=sack;ctx.fillRect(323,247,18,4);ctx.fillRect(320,255,24,5);ctx.fillRect(315,260,34,30);ctx.fillRect(319,290,26,3);
    ctx.fillStyle=label;ctx.fillRect(321,265,22,18);
    ctx.fillStyle=soil;ctx.fillRect(326,269,4,4);ctx.fillRect(334,271,4,4);ctx.fillRect(329,277,4,3);
    for(let i=0;i<10;i++){const f=(age*.85+i*.1)%1;ctx.fillRect(314-82*f+i%3*5,294+69*f,4+i%2,3+i%3);}}
   if(age>1){ctx.save();ctx.globalAlpha*=Math.min(1,(3-age)/.6);ctx.fillStyle=soil;
    for(let i=0;i<7;i++)ctx.fillRect(200+i*9,362+i%3*3,4+i%2,3);
    ctx.restore();}
  }
 }
 ctx.restore();
}
