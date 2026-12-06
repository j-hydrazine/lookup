const {test}=require('node:test');
const assert=require('node:assert/strict');
const {Hardware}=require('../desktop/hardware.cjs');
test('touch result is sent before sensors and is not dispatched twice',async()=>{
 const {readFileSync}=require('node:fs'),vm=require('node:vm');
 const {promisify}=require('node:util');
 const packets=[],actions=[];
 const reply={schema:1,event:1,action:6,canopy:2,ambient:1,gestures:3,presence:2,scene_mode:0};
 const execFile=()=>{throw new Error('test RPC must use the promise adapter');};
 execFile[promisify.custom]=async(_file,args)=>{
  packets.push(args);
  return {stdout:JSON.stringify({ok:true,response:{payload_text:JSON.stringify(reply)}})};
 };
 const module={exports:{}};
 vm.runInNewContext(`(function(require,module){${readFileSync(require.resolve('../desktop/hardware.cjs'),'utf8')}\n})`,{Buffer,Date,setTimeout})(
  name=>name==='node:child_process'?{execFile}:require(name),module);
 const state={owner:'device',revision:1,growth:7,edge:'left',ambient:{event:null}};
 const h=new module.exports.Hardware({workspace:'/test',project:'/test/tree',deviceId:'test'},()=>state,()=>{},async name=>{
  actions.push(name);state.ambient.event={kind:'shake',ageMs:0,manual:true};
 });
 h.connected=true;h.primed=true;h.last={...reply,event:0};
 let sensors=0;h.motionRPC=async()=>{sensors++;return {};};
 assert.equal(await h.exchange(),true);
 assert.deepEqual(actions,['ambient-next']);assert.equal(sensors,0);
 assert.equal(await h.exchange(),false);
 const payload=packets[1][packets[1].indexOf('--payload')+1].split(' ');
 assert.equal(payload[0],'v3');assert.equal(payload[5],'1');assert.equal(payload[10],'1');
 assert.equal(sensors,1);assert.deepEqual(actions,['ambient-next']);
 reply.event=2;reply.action=11;
 assert.equal(await h.exchange(),true);
 assert.deepEqual(actions,['ambient-next','reset'],'confirmed device reset reaches the existing desktop reset flow');
});
test('a touch flush skips idle delay then resumes normal heartbeat pacing',async(t)=>{
 t.mock.timers.enable({apis:['setTimeout']});
 const h=new Hardware({},()=>({}),()=>{},()=>{});h.connected=true;
 let calls=0;
 h.exchange=async()=>{calls++;if(calls===1)return true;if(calls===3)h.stop();return false;};
 const done=h.start();
 await new Promise(setImmediate);assert.equal(calls,2);
 t.mock.timers.tick(249);await new Promise(setImmediate);assert.equal(calls,2);
 t.mock.timers.tick(1);await done;assert.equal(calls,3);
});
test('one transient RPC failure preserves scene capabilities and retries without a false disconnect',async()=>{
 const status=[],h=new Hardware({},()=>({}),(...s)=>status.push(s),()=>{});
 h.connected=true;h.last={canopy:2,scene_id:123,scene_mode:2};
 let calls=0;
 h.exchange=async()=>{calls++;if(calls===1)throw new Error('temporary timeout');h.stop();};
 await h.start();assert.equal(calls,2);assert.equal(h.connected,true);
 assert.equal(h.last.scene_id,123);assert.deepEqual(status,[]);
});
test('consecutive RPC failures do report a real connection loss',async()=>{
 const status=[],h=new Hardware({},()=>({}),(...s)=>status.push(s),()=>{});
 h.connected=true;h.last={canopy:2};let calls=0;
 h.exchange=async()=>{if(++calls===2)h.stop();throw new Error('offline');};
 await h.start();assert.equal(h.connected,false);assert.equal(h.last,null);
 assert.equal(status.length,1);assert.equal(status[0][0],false);
});
test('visibility confirmation survives a slow bridge exchange and stops cleanly',async(t)=>{
 t.mock.timers.enable({apis:['setTimeout','Date'],now:1000});
 const h=new Hardware({},()=>({}),()=>{},()=>{});h.connected=true;h.last={visible:1};
 let settled=false;const pending=h.ensureVisibility(false).then(v=>{settled=true;return v;});
 t.mock.timers.tick(5000);await Promise.resolve();
 assert.equal(settled,false);assert.equal(h.override,false);
 h.last={visible:0};t.mock.timers.tick(50);assert.equal(await pending,true);assert.equal(h.override,null);
 h.last={visible:1};const stopped=h.ensureVisibility(false);h.stop();t.mock.timers.tick(50);
 assert.equal(await stopped,false);assert.equal(h.override,null);
});

test('bird handoff requires the matching presented landing, and cancels when journey disappears',async(t)=>{
 t.mock.timers.enable({apis:['setTimeout','Date'],now:1000});
 const state={restJourney:{wireId:42}};
 const h=new Hardware({},()=>state,()=>{},()=>{});h.connected=true;
 h.last={bird:1,bird_id:41,bird_landed:1};
 let settled=false;const pending=h.waitBirdLanded(42).then(v=>{settled=true;return v;});
 t.mock.timers.tick(500);await Promise.resolve();assert.equal(settled,false);
 h.last={bird:1,bird_id:42,bird_landed:0};
 t.mock.timers.tick(500);await Promise.resolve();assert.equal(settled,false);
 h.last.bird_landed=1;t.mock.timers.tick(50);assert.equal(await pending,true);
 h.last.bird_landed=0;const canceled=h.waitBirdLanded(42);state.restJourney=null;
 t.mock.timers.tick(50);assert.equal(await canceled,false);
});

test('only the current live device landing can skip canopy preparation',()=>{
 const h=new Hardware({},()=>({}),()=>{},()=>{});
 h.connected=true;h.last={canopy:2,bird:1,bird_id:42,bird_landed:1};
 assert.equal(h.canContinueFromBird(42),true);
 for(const id of [0,41,undefined])assert.equal(h.canContinueFromBird(id),false);
 h.last.bird_landed=0;assert.equal(h.canContinueFromBird(42),false);
 h.last.bird_landed=1;h.connected=false;assert.equal(h.canContinueFromBird(42),false);
 h.connected=true;h.stop();assert.equal(h.canContinueFromBird(42),false);
});
test('confirmed bird continuation starts growth immediately while ordinary canopy retains its lead',()=>{
 const {Garden}=require('../shared/model.cjs');
 const g=new Garden({growth:9},()=>1000);
 let scene=g.prepareCanopy(true);assert.ok(g.startCanopy(scene.id,0));assert.equal(scene.startedAt,1000);
 g.finishCanopy(scene.id);scene=g.prepareCanopy(true);assert.ok(g.startCanopy(scene.id));assert.equal(scene.startedAt,1600);
});
