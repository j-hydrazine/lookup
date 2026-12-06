const {performance}=require('node:perf_hooks');
const HEALTH=['off','starting','ready','no-camera','frame-error','low-light','flat-frame','stale-frame','model-error','stopping'];
class PresenceFilter {
 constructor(clock=()=>performance.now()){this.clock=clock;this.reset();}
 reset(){this.key=null;this.lastSeq=null;this.lastFresh=0;this.samples=[];this.emptySince=null;this.raw=null;this.confirmedOnce=false;}
 accept(raw){
  if(!raw||raw.schema!==1||!Number.isFinite(raw.frameSeq))return;
  if(this.key!==raw.session){this.reset();this.key=raw.session;}
  this.raw=raw;
  if(raw.frameSeq!==this.lastSeq){
   this.lastSeq=raw.frameSeq;this.lastFresh=this.clock();
   if(raw.health===2&&raw.sampleAgeMs<=5000){
    this.samples.push({at:this.clock(),found:raw.faces>0});this.samples=this.samples.slice(-5);
    if(raw.faces>0)this.emptySince=null;else if(this.emptySince===null)this.emptySince=this.clock();
   }else{this.samples=[];this.emptySince=null;}
  }
  if(raw.health!==2){this.samples=[];this.emptySince=null;}
 }
 read(enabled,idleSeconds=null,connected=true){
  const raw=this.raw,now=this.clock();
  const base={raw,health:raw?HEALTH[raw.health]||'unknown':'unknown'};
  if(!enabled)return {...base,state:'disabled',reason:'摄像头检测已关闭'};
  if(!connected)return {...base,state:'unknown',reason:'小屏连接中断'};
  if(!raw||!raw.enabled)return {...base,state:'unknown',reason:'等待设备启动摄像头'};
  if(raw.health!==2)return {...base,state:'unknown',reason:({1:'摄像头启动中',3:'未发现可用的左槽摄像头',4:'摄像头取帧失败',5:'光线过暗或过曝',6:'画面缺少有效细节',7:'画面可能冻结',8:'检测模型不可用',9:'摄像头停止中'})[raw.health]||'等待有效画面'};
  if(!raw.frameSeq||raw.sampleAgeMs>5000||now-this.lastFresh>5000){this.samples=[];this.emptySince=null;return {...base,state:'unknown',reason:'没有新鲜画面'};}
  const recent=this.samples.filter(s=>now-s.at<=6000);
  if(recent.filter(s=>s.found).length>=3){this.confirmedOnce=true;return {...base,state:'present',reason:'最近有效画面持续检测到桌前人脸'};}
  if(!this.confirmedOnce)return {...base,state:'unknown',reason:'尚未确认过桌前人脸，请检查镜头朝向与光线'};
  if(this.emptySince!==null&&now-this.emptySince>=20000&&Number.isFinite(idleSeconds)&&idleSeconds>=20)return {...base,state:'away',reason:'连续未检出桌前人脸，且近期没有电脑输入'};
  return {...base,state:'unknown',reason:raw.faces>0?'正在确认在场状态':Number.isFinite(idleSeconds)&&idleSeconds<20?'有电脑输入，摄像头暂未确认在场':'暂未检出，等待稳定判断'};
 }
}
function classify(snapshot,presence){
 if(presence.state==='away')return {kind:'away',label:'暂时离开',reason:presence.reason};
 if(snapshot.locked===true||snapshot.suspended)return {kind:'paused',label:'电脑暂停使用',reason:'锁屏或休眠'};
 const audio=snapshot.native?.audioProcesses||[],front=snapshot.native?.foreground;
 const meeting=/zoom|tencent[._-]?meeting|voov|teams|webex|facetime/i;
 if(audio.some(p=>meeting.test(p.bundleId)&& (p.inputActive||p.outputActive)))return {kind:'meeting-likely',label:'疑似会议',reason:'会议应用存在活动音频流'};
 if(snapshot.native?.audioInputActive)return {kind:'audio-input',label:'音频输入活动中',reason:'存在输入音频流，可能为通话或录制'};
 const busy=Number.isFinite(snapshot.idleSeconds)&&snapshot.idleSeconds<60;
 if(busy)return {kind:'interactive',label:snapshot.native?.audioOutputActive?'正在操作 · 伴随音频':'正在操作电脑',reason:front?.name?`最近有输入，前台为 ${front.name}`:'最近有输入'};
 if(snapshot.native?.audioOutputActive)return {kind:'media-likely',label:'疑似观看或收听',reason:'有音频输出流，近期输入较少'};
 return {kind:'unknown',label:presence.state==='present'?(presence.source==='pir'?'近期有人活动 · 场景待确认':'在场 · 静态阅读或思考'):'使用场景待确认',reason:'信号不足，保留未知'};
}
module.exports={PresenceFilter,classify};
