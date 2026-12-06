import art from '../shared/canopy-art.generated.js';
import {immersiveView} from '../shared/canopy-immersive.js';
import {CANOPY_PLAY} from '../shared/canopy-play.js';

const day=new Image(),night=new Image();
day.src=new URL('../assets/trees/camphor/immersive/day.svg',import.meta.url).href;
night.src=new URL('../assets/trees/camphor/immersive/night.svg',import.meta.url).href;
// Failure leaves the original canopy usable; this layer never blocks its startup.
let ready=false;
export const immersiveReady=Promise.all([day.decode(),night.decode()]).then(()=>ready=true).catch(()=>false);
const trees=art.trees.map(t=>({...t,path:new Path2D(t.d)}));
const groups=[...Map.groupBy(art.leaves,l=>`${l.tree}:${l.reveal}`).values()].map(ls=>({
 x:ls.reduce((s,l)=>s+l.cx,0)/ls.length,y:ls.reduce((s,l)=>s+l.cy,0)/ls.length,
 leaves:ls.map(l=>({...l,path:new Path2D(l.d)}))
}));
const tau=Math.PI*2;
const fract=n=>n-Math.floor(n), seed=i=>fract(Math.sin(i*127.1+311.7)*43758.5453);
const mix=(a,b,t)=>a.map((v,i)=>Math.round(v+(b[i]-v)*t));
const color=rgb=>`rgb(${rgb.join(',')})`;
const palettes=[[169,198,103],[102,166,72],[213,156,65],[230,239,232]];

export function drawImmersiveCanopy(ctx,scene,now,play){
 const v=immersiveView(scene,now);if(!ready||v.amount===0)return false;
 const t=v.seconds,w=1470,h=956;
 ctx.save();ctx.globalAlpha*=v.amount;
 ctx.fillStyle='#b8d6e9';ctx.fillRect(0,0,w,h);
 // Overscan lets the original painted clouds drift without exposing an edge.
 const dx=Math.sin(t*tau/120)*19,dy=Math.cos(t*tau/60)*10;
 ctx.drawImage(day,-45+dx,-30+dy,w+90,h+60);
 ctx.fillStyle=`rgba(255,188,132,${v.dusk*.43})`;ctx.fillRect(0,0,w,h);
 ctx.save();ctx.globalAlpha*=v.night;
 // Rotate only the sky, with sufficient overscan to keep all corners covered.
 // The trees remain rooted; half a degree per second is easy to notice without spinning fast.
 ctx.save();ctx.translate(w/2,h/2);ctx.rotate(t*Math.PI/360);
 const cover=1.46;ctx.drawImage(night,-w*cover/2,-h*cover/2,w*cover,h*cover);ctx.restore();
 ctx.fillStyle='#101b49';ctx.globalAlpha*=.2;ctx.fillRect(0,0,w,h);ctx.restore();
 // Small stars brighten slowly against the supplied painted star field.
 for(let i=0;i<28;i++){
  ctx.fillStyle=`rgba(255,247,202,${v.night*(.2+.35*(.5+.5*Math.sin(t*.65+i)))})`;
  ctx.beginPath();ctx.arc(100+seed(i)*1270,50+seed(i+90)*800,1+seed(i+20)*2,0,tau);ctx.fill();
 }
 drawBirds(ctx,t,1-v.night);
 const trunk=color(mix([115,81,57],[25,32,48],v.night));
 ctx.fillStyle=trunk;for(const tree of trees)ctx.fill(tree.path);
 const base=palettes[0].map((_,c)=>palettes.reduce((s,p,i)=>s+p[c]*v.weights[i],0));
 const leafColor=color(mix(base,[192,212,220],v.night*.72));
 const shake=play.shakeAge<0?0:play.shakeAge/CANOPY_PLAY.shake;
 for(const [i,g]of groups.entries()){
  const sparse=seed(i+501)<.55?1-v.weights[3]*.85:1;
  const breeze=.018*Math.sin(t*.65+i*.91)+.009*Math.sin(t*.31+i*.3);
  const tap=play.shakeAge<0?0:.34*Math.pow(1-shake,1.5)*Math.sin(shake*Math.PI*6)*(i%2?1:-1);
  ctx.save();ctx.globalAlpha*=sparse;ctx.translate(g.x,g.y+14);ctx.rotate(breeze+tap);ctx.translate(-g.x,-g.y-14);
  ctx.strokeStyle=leafColor;ctx.lineJoin='miter';ctx.lineCap='butt';
  for(const leaf of g.leaves){ctx.lineWidth=leaf.width;ctx.stroke(leaf.path)}ctx.restore();
 }
 drawParticles(ctx,t,v);
 ctx.restore();return true;
}

function drawBirds(ctx,t,visibility){
 const cycle=t%40;if(cycle>15)return;
 const fade=Math.sin(Math.PI*cycle/15)*visibility;
 ctx.save();ctx.globalAlpha*=fade*.7;ctx.strokeStyle='#485e64';ctx.lineWidth=3;ctx.lineCap='round';
 for(let i=0;i<3;i++){
  const x=400+cycle*38-i*35,y=420-Math.sin(cycle/15*Math.PI)*95+i*25,wing=7+Math.sin(t*3+i)*6;
  ctx.beginPath();ctx.moveTo(x-12,y-wing);ctx.quadraticCurveTo(x-5,y-4,x,y);ctx.quadraticCurveTo(x+5,y-4,x+12,y-wing);ctx.stroke();
 }ctx.restore();
}

function drawParticles(ctx,t,v){
 const autumn=v.weights[2],winter=v.weights[3],spring=v.weights[0],summer=v.weights[1];
 for(let i=0;i<36;i++){
  const p=seed(i+800),fall=fract(t/(19+p*17)+p),x=seed(i+900)*1600-60+Math.sin(t*.35+i)*35,y=fall*1120-80;
  const edge=Math.min(1,fall*12,(1-fall)*12);
  ctx.save();ctx.translate(x,y);ctx.globalAlpha*=edge;
  if(winter>.001){ctx.save();ctx.globalAlpha*=winter*.8;ctx.fillStyle='#fffdf2';ctx.beginPath();ctx.arc(0,0,2+p*3.5,0,tau);ctx.fill();ctx.restore()}
  if(autumn>.001&&i<14){
   ctx.save();ctx.globalAlpha*=autumn*.9;ctx.rotate(t*.35+i);ctx.scale(.5+p*.65,.6+Math.sin(t*.6+i)*.3);
   ctx.strokeStyle=i%2?'#c57a37':'#e5b752';ctx.lineWidth=3;
   ctx.beginPath();ctx.moveTo(-12,0);ctx.lineTo(-1,-9);ctx.lineTo(14,-1);ctx.lineTo(2,8);ctx.closePath();ctx.stroke();ctx.restore();
  }
  if(spring>.001&&i<12){ctx.save();ctx.globalAlpha*=spring*.55;ctx.rotate(t*.4+i);ctx.fillStyle='#fff0de';ctx.beginPath();ctx.ellipse(0,0,5,2.5,0,0,tau);ctx.fill();ctx.restore()}
  ctx.restore();
 }
 // Butterflies stay in the central clearing; fireflies visit only summer nights.
 for(let i=0;i<2;i++){
  const a=(spring+summer*.4)*(1-v.night),x=640+Math.sin(t*.12+i*3)*180,y=430+Math.sin(t*.2+i*2)*100;
  ctx.save();ctx.globalAlpha*=a*.8;ctx.translate(x,y);ctx.rotate(Math.sin(t*.25+i)*.4);
  const wing=3+Math.abs(Math.sin(t*4+i))*9;ctx.fillStyle=i?'#f6d07b':'#f7e9d7';
  ctx.beginPath();ctx.ellipse(-wing*.55,0,wing*.65,7,-.3,0,tau);ctx.ellipse(wing*.55,0,wing*.65,7,.3,0,tau);ctx.fill();ctx.restore();
 }
 for(let i=0;i<14;i++){
  const a=summer*v.night*(.15+.6*Math.pow(.5+.5*Math.sin(t*.8+i),3));if(a<.001)continue;
  const x=240+seed(i+60)*1000+Math.sin(t*.25+i)*24,y=160+seed(i+70)*660+Math.cos(t*.18+i)*18;
  const glow=ctx.createRadialGradient(x,y,0,x,y,12);glow.addColorStop(0,`rgba(255,242,142,${a})`);glow.addColorStop(1,'rgba(255,242,142,0)');
  ctx.fillStyle=glow;ctx.fillRect(x-12,y-12,24,24);
 }
}
