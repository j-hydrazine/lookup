import {test} from 'node:test';
import assert from 'node:assert/strict';
import {restView,restLayout,restTreeBounds,birdView,BIRD_DURATION,BIRD_TIMING} from '../shared/rest-view.js';
import {desktopBirdPose} from '../shared/bird-flight.js';
import {deviceCanopyView} from '../shared/canopy-view.js';
const state=(kind,ageMs,phase='inviting',extra={})=>({owner:'device',edge:'left',wellbeing:{phase,visual:{kind,ageMs,fromInvite:true}},...extra});
test('small screen leads; computer invitation follows and remains still',()=>{
 assert.equal(restView(state('invite',1500)).desktop,0);
 assert.ok(restView(state('invite',1500)).device>0);
 assert.equal(restView(state('invite',4400)).ready,false);
 assert.equal(restView(state('invite',4500)).ready,true);
 assert.equal(restView(state('invite',4500)).card,false);
 assert.equal(restView(state('invite',4500)).desktop,1);
 assert.deepEqual(restView(state('invite',4500)),{...restView(state('invite',30000)),age:4500});
});
test('accept unfolds buds then withdraws; completion is brief and blockers hide every surface',()=>{
 const accepted=restView(state('accept',800,'waiting'));assert.ok(accepted.buds>0);assert.equal(accepted.desktop,1);
 const quiet=restView(state('accept',3300,'resting'));assert.equal(quiet.card,false);assert.equal(quiet.desktop,0);assert.equal(quiet.device,0);
 assert.equal(restView(state('complete',5000,'recovering')).card,false);
 for(const extra of [{scene:{}},{transfer:{}},{busy:true},{restBlocked:true}]){
  const view=restView(state('invite',9000,'inviting',extra));assert.equal(view.card,false);assert.equal(view.desktop,0);assert.equal(view.device,0);
 }
});
test('edge layouts keep controls within the viewport, independent of tree ownership',()=>{
 for(const width of [360,900,1920])for(const edge of ['left','right','bottom']){
  const l=restLayout(width,600,edge);assert.ok(l.x>=16);assert.ok(l.x+l.width<=width-16);assert.ok(l.y>=16);
 }
 assert.equal(restView(state('invite',2500,'inviting',{owner:'desktop'})).ready,true);
});
test('one bird crosses screens, lands, then yields to projection; no simultaneous copies',()=>{
 for(let ageMs=0;ageMs<BIRD_DURATION;ageMs+=50){
  const bird=birdView({ageMs});assert.equal([bird.desktop,bird.home,bird.perched].filter(Boolean).length,1);
 }
 assert.equal(birdView({ageMs:0}).desktop,true);
 assert.equal(birdView({ageMs:BIRD_TIMING.desktop+100}).home,true);
 assert.equal(birdView({ageMs:BIRD_TIMING.desktop+BIRD_TIMING.home+100}).perched,true);
 assert.equal(birdView({ageMs:BIRD_DURATION+5000}).perched,true);
 assert.equal(birdView(null),null);
 const view=restView(state('accept',0,'waiting',{restJourney:{ageMs:1500,edge:'left'}}));
 assert.equal(view.kind,'bird');assert.equal(view.ready,false);assert.equal(view.card,false);
 for(const edge of ['left','right','bottom']){
  const b=restTreeBounds(900,520,edge);assert.ok(b.x>=0&&b.y>=0&&b.x+b.w<=900&&b.y+b.h<=520);
  assert.ok(b.w>400&&b.h>320,'larger branch has a matching clickable area');
  const launch=desktopBirdPose(900,520,edge,0);
  assert.ok(launch.x>=b.x&&launch.x<=b.x+b.w&&launch.y>=b.y&&launch.y<=b.y+b.h,'bird starts on the extended branch');
 }
});
test('bird travels away from its home edge before turning back with a continuous tangent',()=>{
 for(const edge of ['left','right','bottom']){
  const start=desktopBirdPose(900,520,edge,0),far=desktopBirdPose(900,520,edge,.5),end=desktopBirdPose(900,520,edge,1);
  assert.ok(Math.hypot(far.x-start.x,far.y-start.y)>300);
  const a=desktopBirdPose(900,520,edge,.5-1e-6),b=desktopBirdPose(900,520,edge,.5+1e-6);
  assert.ok(Math.hypot(a.x-b.x,a.y-b.y)<.01);assert.ok(Math.hypot(a.dx-b.dx,a.dy-b.dy)<.02);
  if(edge==='left')assert.ok(end.x<0);else if(edge==='right')assert.ok(end.x>900);else assert.ok(end.y>520);
 }
});
test('device height advances evenly across phase boundary while trunk widens gently',()=>{
 const scene={initialGrowth:9,status:'playing',startedAt:0,stopAt:null,durations:{grow:4800,breakout:2200,spread:6000,retreat:2200}};
 const frames=[0,1000,2000,3000,4000,5000,6000,7000].map(t=>deviceCanopyView(scene,t));
 for(let i=1;i<frames.length;i++)assert.ok(Math.abs(frames[i].extension-frames[i-1].extension-91)<1e-8);
 assert.equal(frames[0].trunkWidth,1);assert.equal(frames.at(-1).trunkWidth,1.18);
 assert.ok(frames.every(v=>v.size===350&&v.rootY===365));
});
test('manual REST starts both surfaces immediately and becomes interactive within 700ms',()=>{
 const manual=age=>state('invite',age,'inviting',{wellbeing:{phase:'inviting',visual:{kind:'invite',ageMs:age,manual:true}}});
 assert.ok(restView(manual(100)).desktop>0);assert.ok(restView(manual(100)).device>0);
 assert.equal(restView(manual(700)).desktop,1);assert.equal(restView(manual(700)).ready,true);
 assert.equal(restView(state('invite',1500)).desktop,0); // Automatic reminders retain their original choreography.
});
