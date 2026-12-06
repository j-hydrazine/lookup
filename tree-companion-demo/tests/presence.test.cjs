const test=require('node:test'),assert=require('node:assert/strict');
const {PresenceFilter,classify}=require('../shared/presence.cjs');
test('requires fresh repeated detections; repeated RPC snapshots and darkness cannot prove presence',()=>{
 let now=1000;const filter=new PresenceFilter(()=>now);
 const frame={schema:1,session:7,frameSeq:1,sampleAgeMs:30,enabled:true,health:2,faces:1};
 filter.accept(frame);for(let i=0;i<5;i++)filter.accept(frame);
 assert.equal(filter.read(true,0).state,'unknown');
 for(let i=2;i<=3;i++){now+=1000;filter.accept({...frame,frameSeq:i});}
 assert.equal(filter.read(true,0).state,'present');
 now+=6000;assert.equal(filter.read(true,0).state,'unknown');
 filter.accept({...frame,frameSeq:4,health:5});assert.equal(filter.read(true,60).state,'unknown');
 filter.accept({...frame,session:8});assert.equal(filter.read(true,0).state,'unknown');
 assert.equal(filter.read(false,0).state,'disabled');assert.equal(filter.read(true,0,false).state,'unknown');
});
test('healthy no-face observations require sustained time and idle input before away',()=>{
 let now=0;const f=new PresenceFilter(()=>now);
 for(let i=0;i<22;i++){now=i*1000;f.accept({schema:1,session:1,frameSeq:i+1,enabled:true,health:2,faces:0,sampleAgeMs:10});}
 assert.equal(f.read(true,1).state,'unknown');assert.equal(f.read(true,25).state,'unknown');
 for(let i=23;i<26;i++){now+=1000;f.accept({schema:1,session:1,frameSeq:i,enabled:true,health:2,faces:1,sampleAgeMs:10});}
 assert.equal(f.read(true,0).state,'present');
 for(let i=26;i<48;i++){now+=1000;f.accept({schema:1,session:1,frameSeq:i,enabled:true,health:2,faces:0,sampleAgeMs:10});}
 assert.equal(f.read(true,25).state,'away');
 f.accept({schema:1,session:1,frameSeq:23,enabled:true,health:4,faces:0,sampleAgeMs:10});
 assert.equal(f.read(true,25).state,'unknown');
});
test('background music does not turn active work into a meeting or viewing session',()=>{
 const c={idleSeconds:2,native:{foreground:{name:'Figma'},audioOutputActive:true,audioProcesses:[{bundleId:'com.apple.Music',outputActive:true}]}};
 assert.equal(classify(c,{state:'present'}).kind,'interactive');
 c.native.audioProcesses.push({bundleId:'us.zoom.xos',inputActive:true});
 assert.equal(classify(c,{state:'present'}).kind,'meeting-likely');
 assert.equal(classify(c,{state:'away'}).kind,'away');
 c.native.audioProcesses=[{bundleId:'com.tencent.meeting',outputActive:true}];
 assert.equal(classify(c,{state:'present'}).kind,'meeting-likely');
});
