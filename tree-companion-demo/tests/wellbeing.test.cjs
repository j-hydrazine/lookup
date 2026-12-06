const {test}=require('node:test');
const assert=require('node:assert/strict');
const {Wellbeing,REST}=require('../shared/wellbeing.cjs');
function fixture(saved={}){
 let now=0;const w=new Wellbeing(saved,()=>now);
 const sample=(options={})=>({computer:{enabled:true,nativeHealth:'ready',sampledAt:now,idleSeconds:0,locked:false,suspended:false,native:{},...options},motion:{requested:false}});
 w.tick(sample());
 return {w,sample,advance(seconds,options={},blocked=false){for(let i=0;i<seconds;i++){now+=1000;w.tick(sample(options),blocked);}},jump(ms,options={}){now+=ms;w.tick(sample(options));},now:()=>now};
}
test('six complete windows invite at 30 minutes, once; deferred reminders do not shed',()=>{
 const f=fixture();f.advance(25*60);assert.equal(f.w.cycles,5);assert.equal(f.w.phase,'observing');
 f.advance(5*60,{},true);assert.equal(f.w.phase,'deferred');f.advance(300,{},true);assert.equal(f.w.ignored,0);
 f.advance(1);assert.equal(f.w.phase,'inviting');assert.equal(f.w.serial,1);f.w.presentedInvite(1);
 f.advance(29);assert.equal(f.w.phase,'inviting');f.advance(1);assert.equal(f.w.phase,'observing');assert.equal(f.w.ignored,1);
});
test('unshown invitations never count as ignored; acknowledgement belongs to this invitation',()=>{
 const f=fixture();f.w.invite();f.advance(180);assert.equal(f.w.ignored,0);
 assert.equal(f.w.presentedInvite(0),false);f.advance(120);assert.equal(f.w.phase,'inviting');
 assert.equal(f.w.presentedInvite(f.w.serial),true);f.advance(120,{},true);assert.equal(f.w.ignored,0);
 f.advance(30);assert.equal(f.w.ignored,1);
 assert.equal(f.w.snapshot().visual.kind,'ignore');f.w.reset();assert.equal(f.w.snapshot().visual,null);
});
test('first ignore sheds and consecutive ignores shed progressively more; no growth level is touched',()=>{
 const f=fixture(),losses=[];for(let i=0;i<3;i++){f.w.invite();const before=f.w.foliage;assert.ok(f.w.ignore());losses.push(before-f.w.foliage);assert.equal(f.w.ignore(),false);}
 assert.ok(losses[0]>0&&losses[1]>losses[0]&&losses[2]>losses[1]);assert.equal('growth' in f.w,false);
});
test('acceptance immediately sprouts, actual rest keeps growing, completion recovers, repeated accepts are ignored',()=>{
 const f=fixture({foliage:.5,ignored:3});assert.ok(f.w.accept());assert.ok(f.w.foliage>.5);assert.equal(f.w.accept(),false);
 const accepted=f.w.foliage;f.advance(30,{idleSeconds:45});assert.ok(f.w.foliage>accepted);assert.equal(f.w.phase,'resting');
 f.advance(1,{idleSeconds:0});assert.equal(f.w.restMs,0);assert.equal(f.w.phase,'waiting');
 f.advance(180,{idleSeconds:200});assert.equal(f.w.phase,'recovering');assert.equal(f.w.ignored,0);
 f.advance(90);assert.equal(f.w.foliage,1);assert.equal(f.w.phase,'observing');assert.equal(f.w.completed,1);
 assert.ok(f.w.accept());f.advance(180,{idleSeconds:200});assert.equal(f.w.completed,2);
});
test('disabled, stale, quiet audio and clock gaps do not fabricate work or rest',()=>{
 const f=fixture();f.advance(1800,{enabled:false});assert.equal(f.w.cycles,0);
 f.advance(1800,{idleSeconds:300,native:{audioOutputActive:true}});assert.equal(f.w.cycles,0);
 f.advance(60);const before=f.w.windowMs;f.jump(3600_000);assert.equal(f.w.windowMs,before);
 f.w.accept();f.jump(REST,{enabled:false});assert.equal(f.w.restMs,0);assert.equal(f.w.phase,'waiting');assert.ok(f.w.confirm());
});
test('locked resets work; unknown motion freezes progress; saved leaf state persists without old timer',()=>{
 const f=fixture({foliage:.6,ignored:2});f.advance(300);assert.equal(f.w.cycles,1);f.advance(1,{locked:true});assert.equal(f.w.cycles,0);
 f.w.tick({...f.sample(),motion:{requested:true,raw:null}});assert.equal(f.w.windowMs,0);
 const restored=new Wellbeing(f.w.save());assert.equal(restored.foliage,.6);assert.equal(restored.ignored,2);assert.equal(restored.cycles,0);assert.equal(restored.phase,'observing');
 restored.reset();assert.equal(restored.foliage,1);assert.equal(restored.ignored,0);
});

test('visible invitation expires without sensors, input, or PIR; never immediately reinvites',()=>{
 for(const options of [{enabled:false},{nativeHealth:'unavailable'},{idleSeconds:600}]){
  const f=fixture();f.w.invite();f.w.presentedInvite(f.w.serial);
  f.advance(29,options);assert.equal(f.w.phase,'inviting');
  f.advance(1,options);assert.equal(f.w.phase,'observing');assert.equal(f.w.ignored,1);
  f.advance(1799);assert.equal(f.w.phase,'observing');assert.equal(f.w.serial,1);
 }
});
test('manual REST reopens after a previous bird/rest cycle without dropping leaves or duplicating an active invite',()=>{
 const f=fixture();f.w.invite();f.w.accept();const foliage=f.w.foliage;
 assert.equal(f.w.phase,'waiting');assert.equal(f.w.invite(),false);
 assert.equal(f.w.invite(true),true);assert.equal(f.w.phase,'inviting');assert.equal(f.w.snapshot().visual.manual,true);
 const serial=f.w.serial;assert.equal(f.w.invite(true),false);assert.equal(f.w.serial,serial);assert.equal(f.w.foliage,foliage);
 for(const phase of ['resting','recovering']){f.w.phase=phase;assert.equal(f.w.invite(true),true);assert.equal(f.w.presented,false);}
});
