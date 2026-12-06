const {test}=require('node:test');
const assert=require('node:assert/strict');
const {Ambient,INTERVAL,ACTIONS,RAIN}=require('../shared/ambient.cjs');
function setup(random=()=>.99){
  let now=0;const ambient=new Ambient({},()=>now,random);
  return {ambient,advance(ms,blocked=false){const end=now+ms;while(now<end){now=Math.min(end,now+1000);ambient.tick(blocked);}},jump(ms){now+=ms;ambient.tick();}};
}
test('first act at five minutes, ends, next cycle never repeats the previous act',()=>{
  const {ambient,advance}=setup();advance(INTERVAL-1);assert.equal(ambient.snapshot().event,null);
  advance(1);assert.equal(ambient.snapshot().event.kind,'listen');
  advance(ACTIONS.listen.duration);assert.equal(ambient.snapshot().event,null);
  advance(INTERVAL-ACTIONS.listen.duration);assert.notEqual(ambient.snapshot().event.kind,'listen');
});
test('blocked opportunity is skipped, never queued; blocking interrupts a running act',()=>{
  const {ambient,advance}=setup();advance(INTERVAL,true);assert.equal(ambient.snapshot().event,null);
  advance(1000);assert.equal(ambient.snapshot().event,null);
  advance(INTERVAL-1000);assert.ok(ambient.snapshot().event);
  assert.equal(ambient.snapshot(true).event,null);
  advance(1000,true);assert.equal(ambient.snapshot().event,null);
});
test('interaction restarts quiet time; suspend never replays missed opportunities',()=>{
  const {ambient,advance,jump}=setup();advance(INTERVAL-1000);ambient.interrupt();
  advance(INTERVAL-1);assert.equal(ambient.snapshot().event,null);advance(1);assert.ok(ambient.snapshot().event);
  jump(60*60_000);assert.equal(ambient.snapshot().event,null);
  advance(INTERVAL-1);assert.equal(ambient.snapshot().event,null);advance(1);assert.ok(ambient.snapshot().event);
});
test('disabling interrupts and persists only preference; restart begins a fresh cycle',()=>{
  const {ambient,advance}=setup();advance(INTERVAL);ambient.setEnabled(false);assert.equal(ambient.snapshot().event,null);
  advance(INTERVAL*2);assert.equal(ambient.snapshot().event,null);
  const restored=new Ambient(ambient.save(),()=>0);assert.equal(restored.snapshot().enabled,false);
  ambient.setEnabled(true);advance(INTERVAL-1);assert.equal(ambient.snapshot().event,null);
  advance(1);assert.ok(ambient.snapshot().event);assert.deepEqual(ambient.save(),{enabled:true});
});
test('every pose starts and finishes at rest, with finite bounded transforms',async()=>{
  const {ambientPose}=await import('../renderer/ambient-art.js');
  for(const [kind,{duration}] of Object.entries(ACTIONS)){
    const start=ambientPose({kind,duration,ageMs:0});assert.ok(start.angle===0);assert.equal(start.envelope,0);
    for(let ageMs=0;ageMs<duration;ageMs+=37){
      const p=ambientPose({kind,duration,ageMs});
      assert.ok(Math.abs(p.angle)<.1&&p.scaleY<=1.2&&p.scaleX>=.95&&p.lift<=34&&Math.abs(p.shift)<=24&&Math.abs(p.shear)<=.22);
    }
    assert.deepEqual(ambientPose({kind,duration,ageMs:duration}),ambientPose(null));
  }
});
test('acts use distinct motion channels: leaves, vertical reach, rooted lean, stepping, listening',async()=>{
  const {ambientPose}=await import('../renderer/ambient-art.js');
  const pose=(kind,ageMs)=>ambientPose({kind,ageMs});
  const shake=pose('shake',650);assert.ok(shake.leafShake>.9);assert.equal(shake.angle,0);assert.equal(shake.shear,0);assert.equal(shake.lift,0);
  const stretch=pose('stretch',2400);assert.ok(stretch.scaleY>1.18&&stretch.leafSpread>.08);assert.equal(stretch.shift,0);assert.equal(stretch.lift,0);
  const peek=pose('peek',1500);assert.ok(Math.abs(peek.shear)>.2);assert.equal(peek.angle,0);assert.equal(peek.lift,0);
  const dance=pose('dance',1917);assert.ok(dance.lift>30&&Math.abs(dance.shift)>15);
  const listen=pose('listen',3500);assert.equal(listen.leafShake,0);assert.equal(listen.shift,0);assert.ok(Math.abs(listen.angle)<.024);
});
test('playful leaves return before the act ends; main and renderer durations agree',async()=>{
  const {ambientLeafTrip,ambientDurations}=await import('../renderer/ambient-art.js');
  for(const [kind,{duration}]of Object.entries(ACTIONS))assert.equal(ambientDurations[kind],duration);
  for(let index=0;index<3;index++){
    assert.equal(ambientLeafTrip({time:0},index,-200),null);
    assert.ok(ambientLeafTrip({time:2.7},index,-200).y>140);
    assert.ok(ambientLeafTrip({time:4.7},index,-200).y<50);
    assert.equal(ambientLeafTrip({time:5.5},index,-200),null);
  }
});
test('manual taps cycle all daily states, loop and work with automatic scheduling disabled',()=>{
  const {ambient,advance}=setup();ambient.setEnabled(false);
  for(const kind of [...Object.keys(ACTIONS),'rain',null]){
    ambient.next();assert.equal(ambient.snapshot().event?.kind??null,kind);
    if(kind){advance((kind==='rain'?RAIN:ACTIONS[kind]).duration+1000);assert.equal(ambient.snapshot().event.kind,kind);assert.equal(ambient.snapshot().event.manual,true);}
  }
  ambient.next(true);assert.equal(ambient.snapshot().event,null);
  ambient.next();ambient.interrupt();assert.equal(ambient.snapshot().event,null);
});
