const {spawn}=require('node:child_process');
const path=require('node:path');
const {performance}=require('node:perf_hooks');
class ActivityMonitor {
 constructor(powerMonitor,onUpdate){this.power=powerMonitor;this.onUpdate=onUpdate;this.child=null;this.timer=null;this.enabled=false;this.latest=null;this.received=0;this.error=null;this.listeners=[];this.nextLaunch=0;this.locked=null;this.suspended=false;}
 start(){
  if(this.enabled)return;this.enabled=true;
  const events={'lock-screen':()=>this.locked=true,'unlock-screen':()=>this.locked=false,'suspend':()=>this.suspended=true,'resume':()=>{this.suspended=false;this.latest=null;},'user-did-resign-active':()=>this.locked=true,'user-did-become-active':()=>this.locked=null};
  for(const [name,fn]of Object.entries(events)){this.power.on(name,fn);this.listeners.push([name,fn]);}
  this.tick();this.timer=setInterval(()=>this.tick(),1000);
 }
 launch(){
  this.nextLaunch=performance.now()+5000;
  const child=spawn(path.join(__dirname,'../native/macos-status/bin/macos-status'),['--watch'],{stdio:['ignore','pipe','pipe']});this.child=child;
  let buffer='';
  child.stdout.on('data',chunk=>{if(this.child!==child||!this.enabled)return;buffer+=chunk.toString();if(buffer.length>128*1024){buffer='';this.error='原生状态数据异常';return;}
   let end;while((end=buffer.indexOf('\n'))>=0){const line=buffer.slice(0,end);buffer=buffer.slice(end+1);try{const value=JSON.parse(line);if(value.schema===1){this.latest=value;this.received=performance.now();this.error=null;}}catch{this.error='原生状态解析失败';}}
  });
  child.stderr.on('data',()=>{this.error='原生采集返回诊断错误';});
  child.on('error',error=>{this.error=`原生采集无法启动：${error.code||'unknown'}`;});
  child.on('exit',()=>{if(this.child===child){this.child=null;this.latest=null;}});
  child.on('close',()=>{if(this.child===child)this.child=null;});
 }
 tick(){
  if(!this.enabled)return;
  if(!this.child&&performance.now()>=this.nextLaunch)this.launch();
  let idleSeconds=null,idleState='unknown';
  try{idleSeconds=this.power.getSystemIdleTime();idleState=this.power.getSystemIdleState(60);}catch{this.error='无法读取系统闲置状态';}
  if(idleState==='locked')this.locked=true;
  else if(this.locked===null&&['active','idle'].includes(idleState))this.locked=false;
  const fresh=this.latest&&performance.now()-this.received<=4000;
  const value={enabled:true,idleSeconds,idleState,locked:this.locked,suspended:this.suspended,
   native:fresh?this.latest:null,nativeHealth:fresh?'ready':'unknown',error:this.error||(!fresh?'等待原生状态数据':null),sampledAt:Date.now()};
  this.onUpdate(value);
 }
 stop(){
  this.enabled=false;clearInterval(this.timer);this.timer=null;
  for(const [name,fn]of this.listeners)this.power.removeListener(name,fn);this.listeners=[];
  this.child?.kill('SIGTERM');this.child=null;this.latest=null;this.error=null;this.nextLaunch=0;this.locked=null;this.suspended=false;
  this.onUpdate({enabled:false,native:null,nativeHealth:'disabled',idleSeconds:null,locked:null,suspended:false});
 }
}
module.exports={ActivityMonitor};
