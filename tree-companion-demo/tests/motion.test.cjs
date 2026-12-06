const {test}=require('node:test');
const assert=require('node:assert/strict');
const {MotionFilter}=require('../shared/motion.cjs');
function fixture(){let now=0;return {filter:new MotionFilter(()=>now),advance:ms=>{now+=ms;}};}
const sample=(extra={})=>({schema:1,source:'pir',session:42,enabled:true,health:2,sampleSeq:1,sampleAgeMs:50,motionAgeMs:4294967295,motion:false,...extra});
test('quiet PIR cannot declare absence, even with no keyboard input',()=>{
 const {filter}=fixture();filter.accept(sample());assert.equal(filter.read(true,3600).state,'unknown');
 assert.equal(filter.read(false).state,'disabled');
});
test('motion is recent activity, then becomes unknown without claiming departure',()=>{
 const {filter,advance}=fixture();filter.accept(sample({motion:true,motionAgeMs:0}));
 assert.equal(filter.read(true).state,'present');advance(2000);
 filter.accept(sample({sampleSeq:21,motionAgeMs:2000}));assert.equal(filter.read(true).state,'present');
 advance(59000);filter.accept(sample({sampleSeq:611,motionAgeMs:61000}));assert.equal(filter.read(true).state,'unknown');
});
test('disconnect, warming up and frozen sequence cannot preserve presence',()=>{
 const {filter,advance}=fixture();filter.accept(sample({motion:true,motionAgeMs:0}));
 assert.equal(filter.read(true,null,false).state,'unknown');advance(5100);
 filter.accept(sample({motion:true,motionAgeMs:0}));assert.equal(filter.read(true).state,'unknown');
 filter.accept(sample({sampleSeq:2,health:5,motionAgeMs:0}));assert.equal(filter.read(true).state,'unknown');
});
test('expired samples, old camera protocol and new boot do not confirm presence',()=>{
 const {filter}=fixture();filter.accept({schema:1,frameSeq:22,faces:1});assert.equal(filter.read(true).state,'unknown');
 filter.accept(sample({sampleAgeMs:6000,motionAgeMs:0}));assert.equal(filter.read(true).state,'unknown');
 filter.accept(sample({session:43,sampleSeq:0,enabled:false,motionAgeMs:0}));assert.equal(filter.read(true).state,'unknown');
});
