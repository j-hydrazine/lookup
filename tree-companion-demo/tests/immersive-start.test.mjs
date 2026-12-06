import {test} from 'node:test';
import assert from 'node:assert/strict';
import {canopyTap} from '../shared/canopy-play.js';
import {canStartImmersive,startImmersive,immersiveView,canopyControlHit} from '../shared/canopy-immersive.js';
const scene=()=>({id:1,status:'playing',startedAt:1000,stopAt:null,durations:{grow:4800,breakout:2200,spread:6000,retreat:2200}});
test('rest waits for a completed apple and starts a fresh 30-second clock only once',()=>{
 const s=scene();assert.equal(immersiveView(s,90000).amount,0);assert.equal(canStartImmersive(s,90000),false);
 [13000,13100,13200].forEach(t=>canopyTap(s,t));const complete=1000+s.play.fallAt+5200;
 assert.equal(canopyControlHit(s,130,444,complete-1),null);assert.equal(canopyControlHit(s,347,444,complete-1),'canopy-stop');
 assert.equal(startImmersive(s,complete-1),false);assert.equal(canStartImmersive(s,complete),true);
 assert.equal(canopyControlHit(s,133,444,complete),'canopy-immersive');assert.equal(startImmersive(s,90000),true);
 assert.equal(immersiveView(s,90000).seconds,0);assert.equal(immersiveView(s,119999).seconds,29.999);
 assert.equal(startImmersive(s,91000),false);assert.equal(s.immersiveAt,90000);assert.equal(canopyTap(s,92000),false);
 s.status='leaving';s.stopAt=117800;assert.equal(canStartImmersive(s,118000),false);
});
test('once unlocked, another tree tap does not lose the rest button',()=>{
 const s=scene();s.play={serial:3,count:3,tapAt:12000,fallAt:13600};canopyTap(s,21000);
 assert.equal(s.play.count,1);assert.equal(canStartImmersive(s,21000),true);
 const next=scene();assert.equal(canStartImmersive(next,90000),false);
});
