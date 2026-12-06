import {CANOPY_PLAY} from '../shared/canopy-play.js';
const clamp=t=>Math.max(0,Math.min(1,t));
export function drawCanopyShadow(ctx,width,height,age){
 if(age==null||age<CANOPY_PLAY.shadowStart||age>=CANOPY_PLAY.shadowEnd)return;
 const t=(age-CANOPY_PLAY.shadowStart)/(CANOPY_PLAY.shadowEnd-CANOPY_PLAY.shadowStart),p=t*t;
 const radius=Math.min(width,height)*(.012+.033*p);
 const alpha=clamp(t/.08)*clamp((1-t)/.08);
 ctx.save();ctx.translate(width*(.49+.025*p),height*(.43+.045*p));
 ctx.globalAlpha*=alpha;ctx.fillStyle='#782f32';
 ctx.beginPath();ctx.arc(0,0,radius,0,Math.PI*2);ctx.fill();ctx.restore();
}
export function applePose(age){
 if(age==null||age<CANOPY_PLAY.appleStart||age>=CANOPY_PLAY.end)return null;
 let x=259,y,angle=.12;
 if(age<CANOPY_PLAY.impact){const t=(age-CANOPY_PLAY.appleStart)/(CANOPY_PLAY.impact-CANOPY_PLAY.appleStart);y=-14+234*t*t;}
 else if(age<CANOPY_PLAY.bounceEnd){const t=(age-CANOPY_PLAY.impact)/(CANOPY_PLAY.bounceEnd-CANOPY_PLAY.impact);x+=68*t;y=220-180*t+314*t*t;angle+=t*2.8;}
 else {const t=clamp((age-CANOPY_PLAY.bounceEnd)/300);x=327+10*t;y=354-8*Math.sin(Math.PI*t);angle=2.92+t*.5;}
 return {x,y,angle,alpha:1-clamp((age-CANOPY_PLAY.fadeAt)/(CANOPY_PLAY.end-CANOPY_PLAY.fadeAt))};
}
export function drawCanopyApple(ctx,age){
 const p=applePose(age);if(!p)return;
 ctx.save();ctx.translate(p.x,p.y);ctx.rotate(p.angle);ctx.globalAlpha*=p.alpha;
 ctx.fillStyle='#aa5942';ctx.beginPath();ctx.moveTo(0,-6);ctx.lineTo(-4,-8);ctx.lineTo(-8,-6);ctx.lineTo(-10,-1);ctx.lineTo(-8,5);ctx.lineTo(-4,9);ctx.lineTo(0,8);ctx.lineTo(4,9);ctx.lineTo(8,5);ctx.lineTo(10,-1);ctx.lineTo(8,-6);ctx.lineTo(4,-8);ctx.closePath();ctx.fill();
 ctx.strokeStyle='#735139';ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(0,-6);ctx.lineTo(1,-12);ctx.stroke();
 ctx.fillStyle='#bdcf6b';ctx.beginPath();ctx.moveTo(1,-10);ctx.lineTo(6,-15);ctx.lineTo(11,-14);ctx.lineTo(7,-10);ctx.closePath();ctx.fill();ctx.restore();
}
