const test=require('node:test');
const assert=require('node:assert/strict');
const {Garden}=require('../shared/model.cjs');
const {Hardware}=require('../desktop/hardware.cjs');
test('a new device planting starts from a sapling and keeps collected files out of its fruit count',()=>{
 const record={id:'file',name:'idea.txt',path:'/collection/idea.txt'};
 const garden=new Garden({plantId:'old',growth:12,inspirations:[record],deviceSession:'board:1'});
 Object.assign(garden.state,{owner:'desktop',transfer:{id:'move'},scene:{id:12},effect:{kind:'water'},residues:[{}]});
 assert.equal(garden.startFresh('pink','board:2'),true);
 const s=garden.snapshot();assert.equal(s.growth,0);assert.equal(s.owner,'device');assert.equal(s.species,'pink');
 assert.notEqual(s.plantId,'old');assert.equal(s.scene,null);assert.equal(s.transfer,null);assert.equal(s.effect,null);
 assert.deepEqual(s.inspirations,[record]);assert.equal(s.fruitStart,1);assert.deepEqual(s.residues,[]);
 garden.grow('new-water','water');assert.equal(garden.startFresh('pink','board:2'),false);assert.equal(garden.state.growth,1);
 const restored=new Garden(garden.snapshot());assert.equal(restored.startFresh('pink','board:2'),false);assert.equal(restored.state.growth,1);
 assert.equal(restored.startFresh('gold','board:3'),true);assert.equal(restored.state.growth,0);
});
test('hardware enrollment resets even on first contact, but not on reconnect or a repeated response',async()=>{
 const garden=new Garden({growth:10}),calls=[];
 const handler=async(name,value)=>{calls.push(name);garden.startFresh(value.species,value.deviceSession);};
 let h=new Hardware({deviceId:'board'},()=>garden.snapshot(),()=>{},handler);
 const response={session_sync:1,intro_step:3,plant_session:123,tree_choice:0,event:0};
 await h.acceptPlanting(response);assert.equal(garden.state.growth,0);assert.deepEqual(calls,['new-tree']);
 garden.grow('water');await h.acceptPlanting(response);assert.equal(garden.state.growth,1);
 h=new Hardware({deviceId:'board'},()=>garden.snapshot(),()=>{},handler);
 await h.acceptPlanting(response);assert.equal(garden.state.growth,1);assert.equal(calls.length,1);
 await h.acceptPlanting({...response,plant_session:456,tree_choice:2});assert.equal(garden.state.growth,0);assert.equal(garden.state.species,'gold');
});
test('unconfirmed selection and failed enrollment cannot acknowledge old host state',async()=>{
 const garden=new Garden({growth:8});let fail=true;
 const h=new Hardware({deviceId:'board'},()=>garden.snapshot(),()=>{},async(_name,value)=>{if(fail)throw new Error('disk full');garden.startFresh(value.species,value.deviceSession);});
 const r={session_sync:1,intro_step:2,plant_session:0,tree_choice:1,event:0};
 await h.acceptPlanting(r);assert.equal(garden.state.growth,8);assert.equal(h.primed,false);
 const planted={...r,intro_step:3,plant_session:10};await assert.rejects(h.acceptPlanting(planted),/disk full/);assert.equal(h.primed,false);
 fail=false;await h.acceptPlanting(planted);assert.equal(garden.state.growth,0);assert.equal(h.primed,true);
});
