const {execFile}=require('node:child_process');
const {promisify}=require('node:util');
const path=require('node:path');
const run=promisify(execFile);
function decode(value){
 if(value?.payload_base64)return JSON.parse(Buffer.from(value.payload_base64,'base64').toString());
 if(value?.payload_hex)return JSON.parse(Buffer.from(value.payload_hex,'hex').toString());
 if(value?.payload_text)return JSON.parse(value.payload_text);
 if(value?.response)return decode(value.response);
 throw new Error('设备未返回植物协议');
}
class Hardware {
 constructor(config,getState,onStatus,onAction,onSensor=()=>{}){this.config=config;this.getState=getState;this.onStatus=onStatus;this.onAction=onAction;this.onSensor=onSensor;this.motionEnabled=false;this.sensorNext=0;this.ack=0;this.stopped=false;this.connected=false;this.last=null;this.override=null;this.primed=false;}
 async acceptPlanting(result){
  if(result.session_sync!==1||result.intro_step!==3||!Number.isInteger(result.plant_session)||result.plant_session<=0||result.plant_session>0xffffffff)return;
  const species=['pink','green','gold'][result.tree_choice];if(!species)throw new Error('设备树种无效');
  const key=`${this.config.deviceId}:${result.plant_session}`;
  if(this.getState().deviceSession!==key){
   await this.onAction('new-tree',{species,deviceSession:key});
   if(this.getState().deviceSession!==key)throw new Error('新树状态尚未保存');
  }
  if(this.activePlantSession!==key){this.activePlantSession=key;this.ack=result.event;this.primed=true;}
 }
 async exchange(){
  const s=this.getState(),t=s.transfer;
  let visible=s.owner==='device';
  if(t)visible=t.to==='device'&&Date.now()>=t.start+t.duration/2;
  if(this.override!==null)visible=this.override;
  if(s.scene||s.restJourney)visible=true;
  const effect=Date.now()-(s.effect?.at||0)<3000?({water:1,wind:2,feed:3}[s.effect?.kind]||0):0;
  let payload=`v1 ${s.revision} ${s.growth} ${visible?1:0} ${effect} ${this.ack}`;
  if(this.last?.canopy===2){
   const scene=s.scene,mode=!scene?0:scene.status==='preparing'?1:scene.status==='playing'?2:3;
   const elapsed=!scene||mode===1?0:Math.min(3600000,Date.now()-(mode===3?scene.stopAt:scene.startedAt));
   payload=`v2 ${s.revision} ${s.growth} ${visible?1:0} ${effect} ${this.ack} ${scene?.id||0} ${mode} ${elapsed} ${['left','right','bottom'].indexOf(scene?.edge||s.edge)}`;
  }
  if(this.last?.ambient===1){
   const event=s.ambient?.event;
   const kind=event?.kind==='rain'&&this.last.gestures<3?0:['shake','stretch','peek','dance','listen','rain'].indexOf(event?.kind)+1;
   payload=payload.replace(/^v2 /,'v3 ')+` ${kind} ${Math.floor(event?.ageMs||0)} ${event?.manual?1:0}`;
  }
  if(this.last?.session_sync===1){
   const token=this.last.plant_session||0;
   const accepted=s.deviceSession===`${this.config.deviceId}:${token}`?token:0;
   payload=payload.replace(/^v3 /,'v4 ')+` ${accepted}`;
  }
  if(this.last?.bird===1 && payload.startsWith('v4 ')){
   const bird=s.restJourney;
   payload=payload.replace(/^v4 /,'v5 ')+` ${bird?.wireId||0} ${Math.floor(bird?.ageMs||0)} ${['left','right','bottom'].indexOf(bird?.edge||s.edge)}`;
  }
  if(this.last?.canopy_play===1 && payload.startsWith('v5 ')){
   const play=s.scene?.status==='playing'?s.scene.play:null;
   const age=s.scene?Date.now()-s.scene.startedAt:0;
   payload=payload.replace(/^v5 /,'v6 ')+` ${play?.serial||0} ${play?Math.min(3600000,Math.floor(age-play.tapAt)):0} ${play?.fallAt==null?-10000:Math.min(3600000,Math.floor(age-play.fallAt))}`;
  }
  if(this.last?.immersive_rest===1 && payload.startsWith('v6 ')){
   payload=payload.replace(/^v6 /,'v7 ')+` ${s.scene?.status==='playing'&&s.scene.immersiveAt!=null?1:0}`;
  }
  const args=[path.join(this.config.workspace,'mosaico.py'),'iris','rpc','0x2400' ,'1','--project',this.config.project,'--device-id',this.config.deviceId,'--payload',payload,'--deadline-ms','1200','--json'];
  const started=Date.now();
  const {stdout}=await run(path.join(this.config.workspace,'.venv/bin/python'),args,{cwd:this.config.workspace,timeout:5000,maxBuffer:128*1024});
  const lines=stdout.trim().split('\n');const envelope=JSON.parse(lines[lines.length-1]);
  if(!envelope.ok)throw new Error(envelope.message||'RPC 失败');
  const result=decode(envelope);if(result.schema!==1)throw new Error('植物协议版本不匹配');
  this.last=result;
  await this.acceptPlanting(result);
  let actionReceived=false;
  if(!this.primed){this.ack=result.event;this.primed=true;}
  else if(result.event!==this.ack){
   actionReceived=true;
   this.ack=result.event;
   const liveScene=this.getState().scene;
   const currentTap=![10,12].includes(result.action)||(liveScene?.status==='playing'&&liveScene.id===result.scene_id&&result.scene_mode===2);
   if(currentTap&&result.action>=1&&result.action<=12)await this.onAction(['','device-travel','water','wind','canopy','canopy-stop','ambient-next','rest-invite','rest-later','fertilize','canopy-tap','reset','canopy-immersive'][result.action],result.action===7?{rpcMs:Date.now()-started}:result.action===11?'device':undefined);
  }
  if(!this.connected){this.connected=true;this.sensorNext=0;this.onStatus(true,'Mosaico 实机已连接 · 状态同步中');}
  // Keep scene heartbeats ahead of independent sensor RPCs, including the final
  // return acknowledgement. The device considers the host offline after 5 seconds;
  // back-to-back CLI calls otherwise risk exceeding that limit during playback.
  // Echo a touch result back before spending another CLI round trip on sensors.
  if(!actionReceived && !this.getState().scene && !this.getState().restJourney && !result.scene_mode && Date.now()>=this.sensorNext){
   this.sensorNext=Date.now()+1000;
   if(result.presence===2){
    try{
     const requested=this.motionEnabled;
     this.onSensor({supported:true,raw:await this.motionRPC(requested)});
     // A disabled sensor needs one confirmed stop, not a second CLI process on
     // every heartbeat. setMotion() and reconnection explicitly refresh it.
     if(!requested&&!this.motionEnabled)this.sensorNext=Infinity;
    }
    catch(error){this.onSensor({supported:true,raw:null,error:'红外状态请求失败'});}
   }else this.onSensor({supported:false,raw:null,error:'小屏固件尚不支持红外检测'});
  }
  return actionReceived;
 }
 async start(){
  let failures=0;
  while(!this.stopped){
   let flushAction=false;
   try{flushAction=await this.exchange();failures=0;}catch(error){
    // One CLI timeout can occur while another legitimate control request is
    // queued. Retry the same v2 state once; dropping capabilities immediately
    // would send v1 and reset a live scene on the next successful exchange.
    failures++;
    if(!this.connected || failures>=2){
     this.last=null;
     if(this.connected){this.connected=false;this.onStatus(false,'实机连接中断 · 重试连接中');}
     else this.onStatus(false,'实机尚未就绪 · 可继续使用小屏预览');
    }
   }
   // A new event needs its updated pose and ACK immediately. Idle heartbeats
   // retain their normal interval; exchanges remain strictly serial.
   if(!this.stopped && !flushAction)await new Promise(resolve=>setTimeout(resolve,this.connected?250:2000));
  }
 }
 async ensureVisibility(visible){
  this.override=visible;
  const start=Date.now();
  // A bridge response reports the previous device frame. Allow two 5 s CLI
  // calls plus their heartbeat intervals before declaring the destination offline.
  try{while(!this.stopped && Date.now()-start<12000){if(this.last&&Boolean(this.last.visible)===visible&&this.connected)return true;await new Promise(r=>setTimeout(r,50));}return false;}
  finally{this.override=null;}
 }
 async waitBirdLanded(id){
  const start=Date.now();
  while(!this.stopped && Date.now()-start<8000){
   if(this.getState().restJourney?.wireId!==id || !this.connected || this.last?.bird!==1)return false;
   if(this.last.bird_id===id && this.last.bird_landed===1)return true;
   await new Promise(resolve=>setTimeout(resolve,50));
  }
  return false;
 }
 canContinueFromBird(id){
  return Boolean(id && !this.stopped && this.connected && this.last?.canopy===2 &&
   this.last.bird===1 && this.last.bird_id===id && this.last.bird_landed===1);
 }
 async prepareCanopy(id){
  const start=Date.now();
  while(!this.stopped && Date.now()-start<12000){
   if(this.getState().scene?.id!==id || this.getState().scene?.status!=='preparing')return false;
   if(!this.connected || this.last?.canopy!==2)return false;
   if(this.last.scene_id===id && this.last.scene_mode===1)return true;
   await new Promise(resolve=>setTimeout(resolve,50));
  }
  return false;
 }
 setMotion(enabled){this.motionEnabled=Boolean(enabled);this.sensorNext=0;}
 async motionRPC(enabled){
  const args=[path.join(this.config.workspace,'mosaico.py'),'iris','rpc','0x2401','1','--project',this.config.project,'--device-id',this.config.deviceId,'--payload',`m1 ${enabled?1:0}`,'--deadline-ms','1200','--json'];
  const {stdout}=await run(path.join(this.config.workspace,'.venv/bin/python'),args,{cwd:this.config.workspace,timeout:5000,maxBuffer:128*1024});
  const envelope=JSON.parse(stdout.trim().split('\n').at(-1));if(!envelope.ok)throw new Error('motion RPC failed');
  return decode(envelope);
 }
 async stopMotion(){this.motionEnabled=false;this.sensorNext=0;if(this.last?.presence===2&&this.connected){try{await this.motionRPC(false);}catch{}}}
 stop(){this.stopped=true;}
}
module.exports={Hardware,decode};
