const test=require('node:test'),assert=require('node:assert/strict');
const {EventEmitter}=require('node:events');
const {performance}=require('node:perf_hooks');
const {ActivityMonitor}=require('../desktop/activity-monitor.cjs');
test('lock/sleep signals, stale readings and stopping preserve unknown semantics',()=>{
 const power=new EventEmitter();power.getSystemIdleTime=()=>12;power.getSystemIdleState=()=> 'active';
 let state;const monitor=new ActivityMonitor(power,value=>state=value);
 monitor.nextLaunch=Infinity;monitor.start();
 try{
  assert.equal(state.nativeHealth,'unknown');assert.equal(state.native,null);
  monitor.latest={schema:1,audioOutputActive:true};monitor.received=performance.now();monitor.tick();
  assert.equal(state.native.audioOutputActive,true);
  power.emit('lock-screen');monitor.tick();assert.equal(state.locked,true);
  power.emit('suspend');monitor.tick();assert.equal(state.suspended,true);
  power.emit('resume');monitor.tick();assert.equal(state.suspended,false);assert.equal(state.native,null);
  power.emit('unlock-screen');monitor.tick();assert.equal(state.locked,false);
  monitor.latest={schema:1,audioOutputActive:true};monitor.received=performance.now()-5000;monitor.tick();
  assert.equal(state.native,null);assert.equal(state.nativeHealth,'unknown');
 }finally{monitor.stop();}
 assert.equal(state.enabled,false);assert.equal(power.eventNames().length,0);assert.equal(monitor.timer,null);
});
