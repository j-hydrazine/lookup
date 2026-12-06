import {desktopBirdPose} from '../shared/bird-flight.js';

// A small angular bird uses the tree's olive, pale green and bark palette.
// Wings are separate shapes, so the same bird can flap and settle on both screens.
function drawBird(ctx,x,y,scale,direction,time,perched=false,tilt=0){
 ctx.save();ctx.translate(x,y);ctx.rotate(tilt);ctx.scale(scale*direction,scale);
 const flap=perched?4:Math.sin(time*24)*15;
 ctx.fillStyle='#b4c47b';ctx.beginPath();ctx.moveTo(-5,1);ctx.lineTo(-23,-6-flap);ctx.lineTo(-15,-11-flap*.5);ctx.lineTo(5,-3);ctx.closePath();ctx.fill();
 ctx.fillStyle='#71864e';ctx.beginPath();ctx.moveTo(-15,5);ctx.lineTo(-4,-3);ctx.lineTo(8,-8);ctx.lineTo(17,-3);ctx.lineTo(15,7);ctx.lineTo(1,13);ctx.lineTo(-11,9);ctx.lineTo(-24,15);ctx.lineTo(-19,5);ctx.closePath();ctx.fill();
 ctx.fillStyle='#d9e2b5';ctx.beginPath();ctx.moveTo(-10,5);ctx.lineTo(10,6);ctx.lineTo(1,11);ctx.closePath();ctx.fill();
 ctx.fillStyle='#735139';ctx.beginPath();ctx.moveTo(16,-2);ctx.lineTo(24,1);ctx.lineTo(16,4);ctx.closePath();ctx.fill();
 ctx.fillStyle='#35412c';ctx.beginPath();ctx.arc(12,-2,1.5,0,Math.PI*2);ctx.fill();
 ctx.fillStyle='#8da35e';ctx.beginPath();ctx.moveTo(-5,3);ctx.lineTo(-20,-9+flap);ctx.lineTo(-10,-14+flap*.65);ctx.lineTo(5,1);ctx.closePath();ctx.fill();
 if(perched){ctx.strokeStyle='#735139';ctx.lineWidth=1.5;ctx.beginPath();ctx.moveTo(0,12);ctx.lineTo(0,17);ctx.lineTo(5,17);ctx.stroke();}
 ctx.restore();
}
export function drawDesktopBird(ctx,width,height,state,view,time){
 const bird=view.bird;if(!bird?.desktop)return;
 const pose=desktopBirdPose(width,height,state.restJourney.edge,bird.away);
 const direction=pose.dx<0?-1:1,tilt=Math.max(-.45,Math.min(.45,Math.atan2(pose.dy,Math.abs(pose.dx))*direction));
 drawBird(ctx,pose.x,pose.y,.83,direction,time,false,tilt);
}
export function drawDeviceBird(ctx,state,view,time){
 const bird=view.bird;if(!bird||(!bird.home&&!bird.perched))return;
 const edge=state.restJourney.edge,p=bird.arrival;
 const sx=edge==='left'?510:edge==='right'?-30:265,sy=edge==='bottom'?-30:140;
 const green=state.species==='green';
 const ex=green?(state.growth>=12?340.75:346.4375):310,ey=green?138.04375:202,x=sx+(ex-sx)*p,y=sy+(ey-sy)*p-Math.sin(p*Math.PI)*32;
 drawBird(ctx,x,y,.9,ex<sx?-1:1,time,bird.perched);
}
