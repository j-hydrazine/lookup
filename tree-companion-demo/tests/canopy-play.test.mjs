import test from 'node:test';
import assert from 'node:assert/strict';
import {canopyTap,canopyPlayView,canopyFeedback,canopyTouchPrompt,CANOPY_PLAY,canopyTreeHit} from '../shared/canopy-play.js';
import {applePose} from '../renderer/canopy-apple.js';
const scene=()=>({id:1,startedAt:1000,status:'playing',stopAt:null});
test('touch prompt appears when shade is ready and dismisses for the rest of the scene after the first tap',()=>{
 const s=scene();assert.equal(canopyTouchPrompt(s,9199),false);assert.equal(canopyTouchPrompt(s,9200),true);
 assert.equal(canopyTreeHit(310,150,s,9200),true);assert.equal(canopyTreeHit(310,150,s,9199),false);
 assert.equal(canopyTouchPrompt(s,90000),true);
 canopyTap(s,9200);assert.equal(canopyTouchPrompt(s,9200),false);assert.equal(canopyTreeHit(310,150,s,13000),false);
 assert.equal(canopyTouchPrompt(s,90000),false);
 const next=scene();assert.equal(canopyTouchPrompt(next,9200),true);next.status='leaving';assert.equal(canopyTouchPrompt(next,9200),false);
});
test('every tree tap responds immediately without restarting an apple or immersive playback',()=>{
 const s=scene();
 assert.equal(canopyFeedback(s,13000),null);
 for(let i=0;i<3;i++)canopyTap(s,13000+i*100);
 const play={...s.play};
 assert.equal(canopyTap(s,13400),false);
 assert.deepEqual(s.play,play);
 assert.equal(canopyFeedback(s,13400).alpha,1);
 assert.notEqual(canopyFeedback(s,13480).shear,0);
 assert.equal(canopyFeedback(s,14050),null);
 s.immersiveAt=15000;canopyTap(s,15020);
 assert.equal(s.immersiveAt,15000);assert.ok(canopyFeedback(s,15020));
 s.status='leaving';assert.equal(canopyFeedback(s,15020),null);
});
test('three independent taps after shade, never double-tap travel, replay or overlapping apples',()=>{
 const s=scene();assert.equal(canopyTap(s,9199),false);assert.equal(canopyTap(s,9200),true);
 assert.equal(s.play.count,1);assert.equal(s.play.fallAt,null);
 assert.equal(canopyTap(s,16000),true);assert.equal(canopyTap(s,16080),true);
 assert.equal(s.play.count,3);const fallAt=s.play.fallAt;assert.equal(fallAt,16680);
 assert.equal(canopyTap(s,16090),false);assert.equal(s.play.serial,3);
 assert.equal(canopyTap(s,1000+fallAt+CANOPY_PLAY.end),true);assert.equal(s.play.count,1);assert.equal(s.play.fallAt,null);
});
test('cancellation removes all effects, new scene does not inherit tap count',()=>{
 const s=scene();for(let i=0;i<3;i++)canopyTap(s,13000+i*100);
 assert.ok(canopyPlayView(s,13280).shakeAge>=0);s.status='leaving';
 assert.deepEqual(canopyPlayView(s,15000),{shakeAge:-1,fallAge:null,duck:0});assert.equal(canopyTap(s,15000),false);
 const next=scene();canopyTap(next,13000);assert.equal(next.play.count,1);
});
test('single fruit handoff, head contact, bounce and return to unchanged rest pose',()=>{
 assert.equal(applePose(2099),null);assert.ok(applePose(2100).y<0);
 assert.ok(applePose(2850).y>0&&applePose(2850).y<220,'apple is still falling halfway through the longer descent');
 const impact=applePose(3600);assert.equal(impact.x,259);assert.equal(impact.y,220);
 assert.ok(applePose(3800).y<220);assert.equal(applePose(5200),null);
 const s=scene();s.play={tapAt:12000,fallAt:12600};
 assert.equal(canopyPlayView(s,1000+12000+2100).shakeAge,2100,'tree keeps shaking after the old 1.45s cutoff');
 assert.equal(canopyPlayView(s,1000+12000+2800).shakeAge,-1);
 assert.equal(canopyPlayView(s,1000+12600+3599).duck,0);
 assert.ok(canopyPlayView(s,1000+12600+3750).duck>0);
 assert.equal(canopyPlayView(s,1000+12600+4100).duck,0);
 assert.ok(canopyTreeHit(240,220));assert.equal(canopyTreeHit(400,220),false);
});
