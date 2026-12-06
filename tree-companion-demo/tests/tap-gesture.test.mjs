import {test} from 'node:test';
import assert from 'node:assert/strict';
import {tapGesture,DOUBLE_TAP_MS} from '../shared/tap-gesture.js';
test('single waits; double cancels single; cancellation prevents delayed actions',()=>{
  let callback=null,delay=0,single=0,double=0;
  const taps=tapGesture(()=>single++,()=>double++,{schedule(fn,ms){callback=fn;delay=ms;return 1;},cancel(){callback=null;}});
  taps.tap();assert.equal(single,0);assert.equal(delay,DOUBLE_TAP_MS);callback();assert.equal(single,1);
  taps.tap();taps.tap();assert.equal(callback,null);assert.equal(single,1);assert.equal(double,1);
  taps.tap();taps.cancel();assert.equal(callback,null);
});
