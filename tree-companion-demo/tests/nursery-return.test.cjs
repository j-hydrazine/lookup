const test=require('node:test');const assert=require('node:assert/strict');
const {Garden,travelTarget}=require('../shared/model.cjs');
test('three care actions grow a new sapling to the daily stage; duplicate actions do not grow twice',(t)=>{
 t.mock.timers.enable({apis:['Date'],now:Date.now()});
 const g=new Garden();g.startFresh('green','board:1');assert.equal(g.nursery(),true);
 assert.equal(g.nurture('one','water'),true);assert.equal(g.state.growth,2);
 assert.equal(g.nurture('one','water'),false);assert.equal(g.state.growth,2);
 assert.equal(g.begin('desktop',true),null);assert.equal(travelTarget(g.state,'device-travel'),null);assert.equal(g.prepareCanopy(),null);
 assert.equal(g.nurture('early','feed'),false);t.mock.timers.tick(2599);
 assert.equal(g.nurture('still-settling','feed'),false);t.mock.timers.tick(1);
 g.nurture('two','feed');assert.equal(g.state.growth,4);assert.equal(g.state.effect.kind,'feed');
 t.mock.timers.tick(2600);g.nurture('three','water');assert.equal(g.state.growth,6);assert.equal(g.nursery(),true);assert.equal(travelTarget(g.state,'device-travel'),null);t.mock.timers.tick(2600);assert.equal(g.nursery(),false);assert.equal(travelTarget(g.state,'device-travel'),'desktop');
 assert.equal(g.nurture('four','feed'),false);assert.equal(g.state.growth,6);
 g.startFresh('pink','board:2');assert.equal(g.state.growth,0);assert.equal(g.nursery(),true);
});
test('the small screen toggles travel in both directions, including after the tree leaves it',()=>{
 const g=new Garden({growth:6,species:'green'});
 const go=g.begin(travelTarget(g.state,'device-travel'),true);assert.equal(go.to,'desktop');
 assert.equal(travelTarget(g.state,'device-travel'),null);g.commit(go.id);
 const back=g.begin(travelTarget(g.state,'device-travel'),true);assert.equal(back.to,'device');g.commit(back.id);
 assert.equal(g.state.owner,'device');assert.equal(g.state.growth,6);
 assert.equal(travelTarget(g.state,'desktop-travel'),null);
 const again=g.begin('desktop',true);g.commit(again.id);assert.equal(travelTarget(g.state,'desktop-travel'),'device');
 g.state.busy=true;assert.equal(travelTarget(g.state,'device-travel'),null);
});
