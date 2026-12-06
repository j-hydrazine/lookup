const {test}=require('node:test');
const assert=require('node:assert/strict');
const {projectionDisplays,resolveProjection}=require('../desktop/projection.cjs');
const laptop={id:1,label:'Color LCD',internal:true,bounds:{x:0,y:0,width:1470,height:956}};
const projector={id:3,label:'LONTIUM',internal:false,bounds:{x:-1280,y:0,width:1280,height:720}};
test('selects an independent external screen including negative coordinates',()=>{
 assert.deepEqual(projectionDisplays([laptop,projector],1),[projector]);
 assert.equal(resolveProjection({id:3,label:'LONTIUM'},[laptop,projector],1),projector);
});
test('unplugged, mirrored, internal, primary and unrelated displays cannot receive projection',()=>{
 const selected={id:3,label:'LONTIUM'};
 assert.equal(resolveProjection(selected,[laptop],1),null);
 assert.equal(resolveProjection(selected,[laptop,{...projector,bounds:laptop.bounds}],1),null);
 assert.equal(resolveProjection(selected,[laptop,{...projector,internal:true}],1),null);
 assert.equal(resolveProjection(selected,[laptop,projector],3),null);
 assert.equal(resolveProjection(selected,[laptop,{...projector,label:'Another monitor'}],1),null);
});
test('reconnect accepts a unique name but never guesses between duplicate names',()=>{
 const selected={id:3,label:'LONTIUM'},reconnected={...projector,id:8};
 assert.equal(resolveProjection(selected,[laptop,reconnected],1),reconnected);
 assert.equal(resolveProjection(selected,[laptop,reconnected,{...projector,id:9}],1),null);
 assert.equal(resolveProjection(null,[laptop,projector],1),null);
});
