import art from '../shared/fruit-art.generated.js';
import {fruitCapacity} from '../shared/inspiration-view.js';
export {fruitCapacity};
const base=new Image(),full=new Image();
base.src=new URL('../assets/trees/camphor/fruiting-base.svg',import.meta.url).href;
full.src=new URL('../assets/trees/camphor/fruiting.svg',import.meta.url).href;
export const fruitReady=Promise.all([base.decode(),full.decode()]);
const paths=art.fruit.map(fruit=>({...fruit,path:new Path2D(fruit.d)}));
export function drawFruitTree(ctx,count,effect,drawSparseBase){
 const visible=Math.min(fruitCapacity,Math.max(0,Math.floor(count)));
 const age=effect?.kind==='fruit'?(Date.now()-effect.at)/1000:100;
 const before=effect?.kind==='fruit'?effect.before:visible;
 if(!drawSparseBase&&visible===fruitCapacity&&age>3){ctx.drawImage(full,-240,-425);return;}
 if(drawSparseBase)drawSparseBase();else ctx.drawImage(base,-240,-425);
 ctx.save();ctx.translate(-240-art.offset[0],-425-art.offset[1]);
 for(let i=0;i<visible;i++){
  const fruit=paths[i];ctx.save();
  // One original fruit per collected file, unfolding at its full size in source order.
  if(i>=before)ctx.globalAlpha*=Math.max(0,Math.min(1,(age-(i-before)*.12)/.7));
  ctx.strokeStyle=fruit.color;ctx.lineWidth=fruit.width;ctx.lineJoin='miter';ctx.lineCap='butt';ctx.stroke(fruit.path);ctx.restore();
 }
 ctx.restore();
}
