const {performance}=require('node:perf_hooks');
const INVITE_TIMEOUT=30_000;
const WINDOW=5*60_000, REST=3*60_000, RECOVER=90_000, MIN_FOLIAGE=.12;
class Wellbeing {
 constructor(saved={},clock=()=>performance.now()){
  this.clock=clock;this.foliage=Number.isFinite(saved.foliage)?Math.max(MIN_FOLIAGE,Math.min(1,saved.foliage)):1;
  this.ignored=Number.isInteger(saved.ignored)?Math.max(0,saved.ignored):0;
  this.phase='observing';this.cycles=0;this.windowMs=0;this.hasUse=false;this.elapsed=0;this.last=null;this.sample=null;this.pirKey=null;this.pirAt=-Infinity;this.reason='开启电脑检测后开始观察';this.serial=0;this.restMs=0;this.inviteMs=0;this.visual=null;this.presented=false;this.manualInvite=false;
 }
 resetCycle(){this.cycles=0;this.windowMs=0;this.hasUse=false;this.inviteMs=0;}
 reset(){Object.assign(this,new Wellbeing({},this.clock));}
 animate(kind,fromInvite=false){this.visual={kind,at:this.clock(),fromInvite,manual:this.manualInvite};}
 invite(manual=false){
  if(this.phase==='inviting'||!manual&&!['observing','deferred'].includes(this.phase))return false;
  if(manual){this.resetCycle();this.restMs=0;}
  this.manualInvite=manual;this.phase='inviting';this.serial++;this.inviteMs=0;this.presented=false;this.animate('invite');return true;
 }
 presentedInvite(serial){if(this.phase!=='inviting'||serial!==this.serial)return false;this.presented=true;return true;}
 ignore(){
  if(this.phase!=='inviting')return false;
  this.ignored++;this.foliage=Math.max(MIN_FOLIAGE,this.foliage-Math.min(.24,.06+.03*(this.ignored-1)));
  this.phase='observing';this.reason='几片叶子落下了，连续忽略会掉得更多；休息就会长回来';this.animate('ignore');this.resetCycle();return true;
 }
 accept(){
  if(!['observing','inviting','deferred'].includes(this.phase))return false;
  this.animate('accept',this.phase==='inviting');this.phase='waiting';this.acceptedAt=this.clock();this.restMs=0;this.foliage=Math.min(1,this.foliage+.06);this.restStartFoliage=this.foliage;this.reason='先长一点新叶；放下键鼠后，叶子会继续展开';return true;
 }
 complete(){this.phase='recovering';this.animate('complete');this.recoveryFrom=this.foliage;this.recoveryMs=0;this.ignored=0;this.restMs=REST;this.resetCycle();this.completed=(this.completed||0)+1;this.reason='休息完成，新叶正在一点点展开';}
 confirm(){if(!['waiting','resting'].includes(this.phase)||this.clock()-this.acceptedAt<REST)return false;this.complete();return true;}
 cancel(){if(!['waiting','resting'].includes(this.phase))return false;this.phase='observing';this.visual=null;this.restMs=0;this.resetCycle();this.reason='这次先到这里，下次再一起休息';return true;}
 tick(detection,blocked=false){
  const now=this.clock(),gap=this.last===null?0:now-this.last;this.last=now;
  const dt=gap>0&&gap<=2500?gap:0,c=detection.computer||{},raw=detection.motion?.raw;
  if(this.phase==='recovering'){
   this.recoveryMs+=dt;const t=Math.min(1,this.recoveryMs/RECOVER);this.foliage=this.recoveryFrom+(1-this.recoveryFrom)*t;
   if(t===1){this.phase='observing';this.reason='叶子舒展开了，慢慢回到日常';}return;
  }
  const newSample=c.sampledAt!==this.sample;this.sample=c.sampledAt;
  const fresh=c.enabled&&c.nativeHealth==='ready'&&newSample&&Number.isFinite(c.idleSeconds);
  if(['waiting','resting'].includes(this.phase)){
   if(fresh&&!c.suspended&&(c.locked===true||c.idleSeconds>=15)){
    this.phase='resting';this.restMs+=dt;this.foliage=Math.max(this.foliage,Math.min(1,this.restStartFoliage+.24*this.restMs/REST));this.reason='正在安静休息，新叶逐渐展开';if(this.restMs>=REST)this.complete();
   }else if(fresh&&!c.suspended&&c.locked===false&&c.idleSeconds<15){this.phase='waiting';this.restMs=0;this.reason='检测到电脑操作，准备好再放下键鼠';}
   else this.reason='休息计时暂停；回来后也可以主动确认已休息';
   return;
  }
  if(c.locked===true||c.suspended){this.resetCycle();this.phase='observing';this.reason='锁屏或休眠，本轮重新开始';return;}
  if(this.phase==='inviting'){
   if(!blocked&&this.presented)this.inviteMs+=dt;
   if(this.inviteMs>=INVITE_TIMEOUT)this.ignore();return;
  }
  if(!fresh||c.locked!==false){this.reason=c.enabled?'等待有效电脑状态，暂停累计':'开启电脑检测后开始观察';return;}
  if(detection.motion?.requested){
   const key=raw?`${raw.session}:${raw.sampleSeq}`:null;if(key&&key!==this.pirKey){this.pirKey=key;this.pirAt=now;}
   if(!raw?.enabled||raw.health!==2||!raw.sampleSeq||raw.sampleAgeMs>5000||now-this.pirAt>5000){this.reason='红外数据待确认，暂停累计';return;}
  }
  const input=c.idleSeconds<60,pir=detection.motion?.requested&&raw?.motionAgeMs<=60_000;
  if(c.idleSeconds>=180&&!pir){this.reason='近期缺少活动证据，暂停累计';return;}
  const use=input||Boolean(pir&&(c.native?.audioOutputActive||c.native?.audioInputActive));
  if(this.phase==='deferred'){if(!blocked)this.invite();return;}
  this.windowMs+=dt;this.hasUse ||= use;this.reason='观察使用节奏，每 5 分钟评估一次';
  if(this.windowMs>=WINDOW){this.windowMs-=WINDOW;this.cycles=this.hasUse?this.cycles+1:0;this.hasUse=false;
   if(this.cycles>=6){this.phase='deferred';if(!blocked)this.invite();}
  }
 }
 snapshot(){return {phase:this.phase,foliage:this.foliage,ignored:this.ignored,cycles:this.cycles,windowMs:this.windowMs,restMs:this.restMs,restTarget:REST,canConfirm:['waiting','resting'].includes(this.phase)&&this.clock()-this.acceptedAt>=REST,reason:this.reason,serial:this.serial,completed:this.completed||0,visual:this.visual?{kind:this.visual.kind,fromInvite:this.visual.fromInvite,manual:this.visual.manual,ageMs:Math.max(0,this.clock()-this.visual.at)}:null};}
 save(){return {foliage:this.foliage,ignored:this.ignored};}
}
module.exports={Wellbeing,WINDOW,REST,RECOVER,MIN_FOLIAGE,INVITE_TIMEOUT};
