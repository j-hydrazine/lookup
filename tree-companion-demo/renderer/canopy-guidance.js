import {CANOPY_PLAY,canopyTouchPrompt} from '../shared/canopy-play.js';
const clamp=t=>Math.max(0,Math.min(1,t));
const cueFont=new FontFace('Tree Pixel',`url("${new URL('../assets/fonts/fusion-pixel-12px-proportional-zh_hans.woff2',import.meta.url).href}")`);
await cueFont.load();document.fonts.add(cueFont);
const cueColor='#18283b';

export function drawTouchPrompt(ctx,scene,now=Date.now()){
 if(!canopyTouchPrompt(scene,now))return;
 ctx.save();ctx.fillStyle=ctx.strokeStyle=cueColor;
 ctx.font='48px "Tree Pixel"';ctx.textAlign='center';ctx.textBaseline='middle';
 ctx.fillText('碰碰我',350,152);
 ctx.lineWidth=4;ctx.lineCap='butt';ctx.lineJoin='miter';
 ctx.beginPath();ctx.moveTo(340,190);ctx.lineTo(250,190);ctx.moveTo(260,180);ctx.lineTo(250,190);ctx.lineTo(260,200);ctx.stroke();
 ctx.restore();
}

export function drawLookUp(ctx,age){
 const alpha=clamp((age-800)/400)*clamp((8200-age)/800);
 if(!alpha)return;
 ctx.save();ctx.globalAlpha*=alpha;
 ctx.fillStyle=ctx.strokeStyle='#18283b';ctx.lineWidth=4;ctx.lineCap='butt';ctx.lineJoin='miter';
 ctx.beginPath();ctx.moveTo(240,190);ctx.lineTo(240,166);ctx.moveTo(230,176);ctx.lineTo(240,166);ctx.lineTo(250,176);ctx.stroke();
 ctx.font='72px "Tree Pixel"';ctx.textAlign='center';ctx.textBaseline='middle';
 ctx.fillText('抬头看看',240,240);ctx.restore();
}

export function drawLookDown(ctx,width,height,age){
 if(age==null||age<CANOPY_PLAY.shadowEnd||age>=CANOPY_PLAY.end)return;
 const alpha=clamp((age-CANOPY_PLAY.shadowEnd)/150)*clamp((CANOPY_PLAY.end-age)/400);
 const scale=Math.min(width/1280,height/720);
 ctx.save();ctx.translate(width-48*scale,height-48*scale);ctx.scale(scale,scale);ctx.globalAlpha*=alpha;
 ctx.fillStyle=ctx.strokeStyle=cueColor;ctx.font='60px "Tree Pixel"';
 ctx.textAlign='right';ctx.textBaseline='bottom';ctx.fillText('看看小树',-42,0);
 ctx.lineWidth=4;ctx.lineCap='butt';ctx.lineJoin='miter';
 ctx.beginPath();ctx.moveTo(-14,-40);ctx.lineTo(-14,-10);ctx.moveTo(-25,-21);ctx.lineTo(-14,-10);ctx.lineTo(-3,-21);ctx.stroke();
 ctx.restore();
}
