import {treePolygons, treeColors, treeStage} from './tree-art.js';
export const palette = treeColors;
const cross=(a,b,c)=>(b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0]);
function triangulate(points) {
  const remaining=points.map(p=>[...p]),triangles=[];
  const area=remaining.reduce((sum,p,i)=>{const q=remaining[(i+1)%remaining.length];return sum+p[0]*q[1]-q[0]*p[1];},0);
  if(area<0)remaining.reverse();
  while(remaining.length>3){
    let found=false;
    for(let i=0;i<remaining.length;i++){
      const a=remaining[(i+remaining.length-1)%remaining.length],b=remaining[i],c=remaining[(i+1)%remaining.length];
      if(cross(a,b,c)<=1e-8)continue;
      const occupied=remaining.some(p=>p!==a&&p!==b&&p!==c&&cross(a,b,p)>=-1e-8&&cross(b,c,p)>=-1e-8&&cross(c,a,p)>=-1e-8);
      if(occupied)continue;
      triangles.push([a,b,c]);remaining.splice(i,1);found=true;break;
    }
    if(!found)throw new Error('Invalid tree contour: cannot triangulate');
  }
  if(remaining.length===3)triangles.push(remaining);
  return triangles;
}
const cache = new Map();
// Hundredths of the existing 96-unit canvas preserve sharp details on both screens.
export function shape(growth) {
  const level=treeStage(growth).min;
  if(!cache.has(level))cache.set(level,treePolygons(level).flatMap(({points,color})=>
    triangulate(points).map(triangle=>[...triangle.flat().map(v=>Math.round(v*100)),color])));
  return cache.get(level);
}
