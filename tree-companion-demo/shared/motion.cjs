const {performance}=require('node:perf_hooks');
const HEALTH=['off','starting','ready','no-module','error','warming-up','stopping'];
const FRESH_MS=5000, RECENT_MOTION_MS=60000;
class MotionFilter {
 constructor(clock=()=>performance.now()){this.clock=clock;this.reset();}
 reset(){this.session=null;this.lastSeq=null;this.lastFresh=0;this.receivedAt=0;this.raw=null;}
 accept(raw){
  if(!raw||raw.schema!==1||raw.source!=='pir'||!Number.isInteger(raw.session)||!Number.isInteger(raw.sampleSeq)||raw.sampleSeq<0||!Number.isFinite(raw.sampleAgeMs)||raw.sampleAgeMs<0||!Number.isFinite(raw.motionAgeMs)||raw.motionAgeMs<0||typeof raw.motion!=='boolean')return;
  if(raw.session!==this.session){this.reset();this.session=raw.session;}
  this.raw=raw;this.receivedAt=this.clock();
  if(raw.sampleSeq!==this.lastSeq){this.lastSeq=raw.sampleSeq;this.lastFresh=this.clock();}
 }
 read(enabled,_idleSeconds=null,connected=true){
  const raw=this.raw,now=this.clock();
  const base={source:'pir',raw,health:raw?HEALTH[raw.health]||'unknown':'unknown'};
  if(!enabled)return {...base,state:'disabled',reason:'红外活动检测已关闭'};
  if(!connected)return {...base,state:'unknown',reason:'小屏连接中断'};
  if(!raw||!raw.enabled)return {...base,state:'unknown',reason:'等待设备启动红外检测'};
  if(raw.health!==2)return {...base,state:'unknown',reason:({1:'正在识别交互模块',3:'未发现交互模块，请检查插槽',4:'红外读取异常',5:'红外启动稳定中（约 15 秒）',6:'正在停止红外检测'})[raw.health]||'等待有效信号'};
  if(!raw.sampleSeq||raw.sampleAgeMs+now-this.receivedAt>FRESH_MS||now-this.lastFresh>FRESH_MS)return {...base,state:'unknown',reason:'红外数据已过期，等待新采样'};
  if(raw.motionAgeMs+now-this.receivedAt<=RECENT_MOTION_MS)return {...base,state:'present',reason:raw.motion?'红外检测到人体活动；不识别身份':'最近 60 秒检测到人体活动；不代表持续在场'};
  return {...base,state:'unknown',reason:'未检测到近期活动；静坐仍可能在场'};
 }
}
module.exports={MotionFilter};
