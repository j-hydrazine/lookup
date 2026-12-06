import {restLayout} from './rest-view.js';
const clamp=(value,min,max)=>Math.max(min,Math.min(max,value));
function cubic(points,t){
 const s=1-t;
 const position=[0,1].map(i=>s*s*s*points[0][i]+3*s*s*t*points[1][i]+3*s*t*t*points[2][i]+t*t*t*points[3][i]);
 const tangent=[0,1].map(i=>3*s*s*(points[1][i]-points[0][i])+6*s*t*(points[2][i]-points[1][i])+3*t*t*(points[3][i]-points[2][i]));
 return {x:position[0],y:position[1],dx:tangent[0],dy:tangent[1]};
}

// Fly into the desktop, round one broad arc, then return to the small screen.
// Matching tangents at the two curves' join avoids a sharp turn in mid-flight.
export function desktopBirdPose(width,height,edge,progress){
 const layout=restLayout(width,height,edge),p=clamp(progress,0,1);
 const sx=layout.anchorX+layout.mirror*175*layout.branchScale/.43,sy=layout.anchorY-123*layout.branchScale/.43;
 const direction=edge==='left'?1:-1;
 const farX=clamp(sx+direction*Math.min(340,width*.4),65,width-65);
 const turnY=Math.max(75,sy-155),turn=Math.min(110,Math.max(30,turnY-30));
 const far=[farX,turnY];
 const end=[edge==='left'?-32:edge==='right'?width+32:sx-20,edge==='bottom'?height+32:sy+50];
 const outward=[[sx,sy],[sx+direction*75,Math.max(35,sy-90)],[farX-direction*8,turnY+turn],far];
 const returning=[far,[farX+direction*8,turnY-turn],[sx+direction*20,Math.max(30,sy-230)],end];
 return p<.5?cubic(outward,p*2):cubic(returning,(p-.5)*2);
}
