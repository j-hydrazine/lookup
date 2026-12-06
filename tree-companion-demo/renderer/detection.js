const $=id=>document.getElementById(id);
let state=await window.tree.getDetection();
const active=value=>value===true?'有活动音频流':value===false?'没有活动音频流':'暂时无法读取';
function render(next){
 state=next;if(!state)return;
 const c=state.computer,n=c.native,p=state.presence,r=state.motion.raw;
 $('monitor-computer').textContent=c.enabled?'停止电脑检测':'开启电脑检测';
 $('monitor-motion').textContent=state.motion.requested?'关闭红外检测':'开启红外检测';
 $('detect-idle').textContent=!c.enabled?'未开启':Number.isFinite(c.idleSeconds)?`${c.idleSeconds} 秒未操作`:'输入状态待确认';
 $('detect-power').textContent=!c.enabled?'未开启':c.suspended?'休眠':c.locked===true?'已锁屏':c.locked===false?'清醒 · 未锁屏':'锁屏状态待确认';
 $('detect-app').textContent=!c.enabled?'未开启':n?.foreground?.name||'前台应用暂不可读';
 $('detect-output').textContent=c.enabled?active(n?.audioOutputActive):'未开启';
 $('detect-input').textContent=c.enabled?active(n?.audioInputActive):'未开启';
 $('detect-audio-apps').textContent=n?.audioProcesses?.map(a=>`${a.name||a.bundleId||`进程 ${a.pid}`}（${a.inputActive?'输入':''}${a.inputActive&&a.outputActive?' / ':''}${a.outputActive?'输出':''}）`).join('、')||'音频流状态不代表实际声音大小';
 $('detect-presence').textContent=({present:'近期有人活动',away:'暂时离开',unknown:'等待确认',disabled:'已关闭'})[p.state];
 $('detect-reason').textContent=p.reason;
 $('detect-context').textContent=state.context.label;
 $('detect-context-reason').textContent=state.context.reason;
 $('detect-motion').textContent=!state.motion.requested?'未开启':r?.slot===0?'左侧交互模块':r?.slot===1?'右侧交互模块':'等待识别交互模块';
 $('detect-motion-detail').textContent=!state.motion.requested?'仅检测人体活动，不采集图像':r?.health===2?`当前${r.motion?'有':'无'}活动 · 已触发 ${r.eventCount} 次 · ${r.motionAgeMs<4294967295?`距上次活动 ${Math.floor(r.motionAgeMs/1000)} 秒`:'尚无活动记录'}`:p.reason;
 $('detect-error').textContent=[c.enabled?c.error:'',c.enabled&&n?.errors?.length?`音频属性读取异常：${n.errors.length} 项`:'',state.motion.requested?state.motion.error:'',state.motion.requested&&r?.error?`红外错误码：${r.error}`:''].filter(Boolean).join(' · ');
 $('detection-panel').dataset.presence=p.state;
}
$('monitor-computer').onclick=async()=>render(await window.tree.setDetection('computer',!state.computer.enabled));
$('monitor-motion').onclick=async()=>render(await window.tree.setDetection('motion',!state.motion.requested));
window.tree.onDetection(render);render(state);
