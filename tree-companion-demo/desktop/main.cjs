const { app, BrowserWindow, ipcMain, screen, shell, dialog, Menu, Tray, nativeImage, powerMonitor, globalShortcut } = require('electron');
const fs = require('node:fs');
const path = require('node:path');
const { randomUUID, randomInt } = require('node:crypto');
const { Garden, travelTarget } = require('../shared/model.cjs');
const { collectFiles } = require('./inspiration.cjs');
const { Hardware } = require('./hardware.cjs');
const { ActivityMonitor } = require('./activity-monitor.cjs');
const { classify } = require('../shared/presence.cjs');
const { MotionFilter } = require('../shared/motion.cjs');
const { Wellbeing } = require('../shared/wellbeing.cjs');
const { Ambient } = require('../shared/ambient.cjs');
const { overlayOptions, configureOverlay, revealOverlay, retainPanelOnClose } = require('./window-presence.cjs');
const { projectionDisplays, resolveProjection } = require('./projection.cjs');
const {performance}=require('node:perf_hooks');
const restVisuals=import('../shared/rest-view.js');
const canopyPlay=import('../shared/canopy-play.js');
const canopyImmersive=import('../shared/canopy-immersive.js');
const ROOT = path.resolve(__dirname, '..');
const DATA = process.env.TREE_DEMO_DATA || path.join(ROOT, '.data');
fs.mkdirSync(DATA, { recursive: true });
app.setPath('userData', path.join(DATA, 'electron'));
app.setName('抬头见树');
const primaryInstance=app.requestSingleInstanceLock();
if(!primaryInstance){app.quit();return;}
let saved = {};
try { saved = JSON.parse(fs.readFileSync(path.join(DATA, 'plant.json'), 'utf8')); } catch {}
const garden = new Garden(saved);
const wellbeing = new Wellbeing(saved.wellbeing);
const ambient = new Ambient(saved.ambient);
let ambientSuspended = false, ambientLocked = false;
let inspirationFolder=null;
try{const config=JSON.parse(fs.readFileSync(path.join(DATA,'inspiration.json'),'utf8'));if(typeof config.folder==='string'&&path.isAbsolute(config.folder))inspirationFolder=config.folder;}catch{}

let panel, overlay, areas = [], interactive = false, shuttingDown = false;
let projection = null, projectionDisplayId = null, projectionSelection = null;
try {
  const value=JSON.parse(fs.readFileSync(path.join(DATA,'projection.json'),'utf8'));
  if(Number.isInteger(value?.id)&&typeof value.label==='string')projectionSelection={id:value.id,label:value.label};
} catch {}
let hardware = null, tray = null;
let restJourney=null;
let activity=null, motionEnabled=false, sensor={supported:false,raw:null}, computer={enabled:false,native:null,idleSeconds:null};
const presenceFilter=new MotionFilter();
function detectionSnapshot(){
  const presence=presenceFilter.read(motionEnabled,computer.idleSeconds,Boolean(hardware?.connected));
  if(sensor.error&&motionEnabled){presence.state='unknown';presence.reason=sensor.error;}
  return {computer,motion:{...sensor,requested:motionEnabled},presence,context:classify(computer,presence)};
}
function publishDetection(){if(panel&&!panel.isDestroyed())panel.webContents.send('detection',detectionSnapshot());}
function restBlocked(manual=wellbeing.manualInvite){return Boolean(garden.nursery()||garden.state.onboarding.step!=='complete'||garden.state.transfer||garden.state.scene||garden.state.busy||(!manual&&detectionSnapshot().context.kind==='meeting-likely'));}
function ambientBlocked(){
  const w=wellbeing.snapshot();
  return Boolean(garden.nursery()||restBlocked()||restJourney||ambientSuspended||ambientLocked||computer.locked===true||computer.suspended||w.phase!=='observing'||(w.visual?.kind==='ignore'&&w.visual.ageMs<2000));
}
const ready = new Set();
const timers = new Set();
function later(fn, ms) { const timer = setTimeout(() => { timers.delete(timer); fn(); }, ms); timers.add(timer); }
function persist() {
  const temporary = path.join(DATA, 'plant.tmp');
  fs.writeFileSync(temporary, JSON.stringify({...garden.snapshot(),wellbeing:wellbeing.save(),ambient:ambient.save()}, null, 2));
  fs.renameSync(temporary, path.join(DATA, 'plant.json'));
}
function projectionTarget() { return resolveProjection(projectionSelection,screen.getAllDisplays(),screen.getPrimaryDisplay().id); }
function snapshot() {
  const target=projectionTarget();
  const state={...garden.snapshot(),wellbeing:wellbeing.snapshot(),restJourney:restJourney?{id:restJourney.id,edge:restJourney.edge,timing:restJourney.timing,ageMs:Math.max(0,performance.now()-restJourney.startedAt)}:null,restBlocked:restBlocked(),inspiration:{folder:inspirationFolder}};
  return {...state,ambient:ambient.snapshot(ambientBlocked()),hardware:{...state.hardware,sceneId:hardware?.last?.scene_id??null,sceneMode:hardware?.last?.scene_mode??null},projection:{selection:projectionSelection,connected:Boolean(target),ready:Boolean(target&&ready.has('projection')),
    displayId:target?.id??null,displays:projectionDisplays(screen.getAllDisplays(),screen.getPrimaryDisplay().id).map(d=>({id:d.id,label:d.label||`显示器 ${d.id}`,width:d.bounds.width,height:d.bounds.height}))}};
}
function publish() {
  const state=snapshot();
  for (const win of [panel, overlay, projection]) if (win && !win.isDestroyed()) win.webContents.send('state', state);
  updateTray();
}
function record(event, details = {}) {
  const filename = path.join(DATA, 'window-events.jsonl');
  try {
    if (fs.existsSync(filename) && fs.statSync(filename).size > 256 * 1024) fs.renameSync(filename, filename + '.previous');
    fs.appendFileSync(filename, JSON.stringify({ at: new Date().toISOString(), event, owner: garden.state.owner, transfer: garden.state.transfer?.id || null, ...details }) + '\n');
  } catch { /* Diagnostics must not interrupt rendering. */ }
}
function showPanel() {
  if (!panel || panel.isDestroyed()) return;
  panel.restore(); panel.show(); panel.focus();
}
function showOverlay() {
  revealOverlay(overlay);
  if(garden.state.scene?.output!=='projection' && garden.state.scene && overlay && !overlay.isDestroyed())overlay.setAlwaysOnTop(true,'screen-saver');
}
function updateTray() {
  if (!tray || tray.isDestroyed()) return;
  tray.setContextMenu(Menu.buildFromTemplate([
    { label: garden.state.transfer ? '小树正在两端之间移动' : garden.state.owner === 'desktop' ? '小树在电脑桌面' : '小树在硬件小屏', enabled: false },
    { type: 'separator' },
    { label: garden.state.scene ? '收起树荫' : '长成一片树荫', click: () => { void performAction(garden.state.scene ? 'canopy-stop' : 'canopy'); } },
    { label: '找回桌面小树', click: () => { void performAction('locate'); } },
    { label: '打开控制面板', click: showPanel },
    { label: '送回硬件小屏', enabled: garden.state.owner === 'desktop' && !garden.state.transfer, click: () => { void performAction('travel'); } },
    { type: 'separator' },
    { label: '退出抬头见树', click: () => app.quit() }
  ]));
}
function createTray() {
  const pixels = Buffer.alloc(18 * 18 * 4);
  const paint = (x,y,w,h) => { for(let yy=y;yy<y+h;yy++)for(let xx=x;xx<x+w;xx++)pixels[(yy*18+xx)*4+3]=255; };
  paint(8,7,2,9); paint(5,7,3,2); paint(3,4,4,3); paint(10,4,3,2); paint(12,2,4,3);
  const icon = nativeImage.createFromBitmap(pixels, { width: 18, height: 18 });
  icon.setTemplateImage(true);
  tray = new Tray(icon);
  tray.setToolTip('抬头见树 · 小树仍在陪伴你');
  updateTray();
}
function change() { persist(); publish(); }
function notice(message) { garden.note(message); publish(); }
function allowed(event) { return [panel,overlay].some(w => w && !w.isDestroyed() && w.webContents.id === event.sender.id); }
function options() { return { preload: path.join(__dirname,'preload.cjs'), contextIsolation:true, nodeIntegration:false, sandbox:true }; }
function protect(win) {
  win.webContents.setWindowOpenHandler(() => ({action:'deny'}));
  win.webContents.on('will-navigate', (event, url) => {
    // Only the panel may switch between its two bundled views. External and
    // overlay navigation remain blocked.
    const localPanelView = win === panel && ['index.html', 'device-intro.html'].some(file =>
      url === require('node:url').pathToFileURL(path.join(ROOT, 'renderer', file)).href);
    if (!localPanelView) event.preventDefault();
  });
  win.webContents.on('render-process-gone', (_, details) => {
    cancelRestBird();
    finishCanopy();
    ready.delete(win === panel ? 'device' : win === overlay ? 'desktop' : 'projection');
    if(garden.state.transfer) garden.cancel();
    record('renderer-gone', { role: win === panel ? 'panel' : win === overlay ? 'overlay' : 'projection', reason: details.reason });
    publish();
    later(() => { if(!shuttingDown && !win.isDestroyed()) win.webContents.reload(); }, 300);
  });
}
function syncProjection() {
  const target=projectionTarget();
  if(restJourney?.projectionId&&target?.id!==restJourney.projectionId)cancelRestBird();
  if(!target || (projectionDisplayId!==null && projectionDisplayId!==target.id)) {
    // Hide before finishing: macOS may move an unplugged screen's window to the laptop.
    if(projection&&!projection.isDestroyed())projection.hide();
    if(garden.state.scene?.output==='projection'&&!garden.state.scene.deviceOnly)finishCanopy();
    const old=projection;projection=null;projectionDisplayId=null;ready.delete('projection');
    if(old&&!old.isDestroyed())old.destroy();
  }
  if(!target || shuttingDown){publish();return;}
  if(!projection || projection.isDestroyed()) {
    projectionDisplayId=target.id;
    projection=new BrowserWindow({...overlayOptions(target.bounds,options()),enableLargerThanScreen:true,transparent:false,backgroundColor:'#000000',title:'抬头见树 · 头顶投影'});
    const win=projection;
    win.setVisibleOnAllWorkspaces(true,{visibleOnFullScreen:true});
    win.setAlwaysOnTop(true,'screen-saver');
    protect(win);
    win.on('closed',()=>{
      if(projection!==win)return;
      projection=null;projectionDisplayId=null;ready.delete('projection');
      if(garden.state.scene?.output==='projection'&&!garden.state.scene.deviceOnly)finishCanopy();
      publish();
    });
    win.once('ready-to-show',()=>{
      const current=projectionTarget();
      if(win===projection&&current?.id===projectionDisplayId){win.setBounds(current.bounds);win.showInactive();}
    });
    win.loadFile(path.join(ROOT,'renderer/projection.html'));
  } else {
    projection.setBounds(target.bounds);
    if(ready.has('projection'))projection.showInactive();
  }
  publish();
}
function createWindows() {
  const work = screen.getPrimaryDisplay().workArea;
  panel = new BrowserWindow({ width: Math.min(1050,work.width-80), height: Math.min(790,work.height-40), x:work.x+24,y:work.y+20, title:'抬头见树 · 小树工作室', backgroundColor:'#f5f3eb', titleBarStyle:'hiddenInset', webPreferences:options() });
  overlay = new BrowserWindow(overlayOptions(work, options()));
  configureOverlay(overlay);
  protect(panel); protect(overlay);
  const useStudio=garden.state.onboarding.step==='complete'&&garden.state.species==='camphor';
  panel.loadFile(path.join(ROOT,'renderer',useStudio?'index.html':'device-intro.html'));
  overlay.loadFile(path.join(ROOT,'renderer/desktop.html'));
  overlay.once('ready-to-show',showOverlay);
  retainPanelOnClose(panel, () => shuttingDown, () => record('panel-hidden'));
  overlay.on('hide', () => record('overlay-hidden'));
  overlay.on('show', () => record('overlay-shown'));
  const track = setInterval(()=>{
    if (!overlay || overlay.isDestroyed()) return;
    const cursor = screen.getCursorScreenPoint(), bounds=overlay.getBounds();
    const x=cursor.x-bounds.x,y=cursor.y-bounds.y;
    const hit = areas.some(r=>x>=r.x&&x<=r.x+r.w&&y>=r.y&&y<=r.y+r.h);
    if(Boolean(hit)!==interactive){interactive=Boolean(hit);overlay.setIgnoreMouseEvents(!interactive,{forward:true});}
  },30);
  app.once('before-quit',()=>clearInterval(track));
  const reflow = () => {
    if(overlay.isDestroyed() || shuttingDown)return;
    syncProjection();
    overlay.setBounds(garden.state.scene && garden.state.scene.output!=='projection' ? screen.getPrimaryDisplay().bounds : screen.getPrimaryDisplay().workArea);
    showOverlay();
    record('display-reflow');
  };
  screen.on('display-metrics-changed',reflow);
  screen.on('display-added',reflow);
  screen.on('display-removed',reflow);
  powerMonitor.on('suspend',()=>{cancelRestBird();publish();});
  powerMonitor.on('lock-screen',()=>{cancelRestBird();publish();});
  powerMonitor.on('resume',()=>{cancelRestBird();finishCanopy();reflow();});
  powerMonitor.on('unlock-screen',showOverlay);
  app.on('activate',()=>{if(!shuttingDown){showOverlay();showPanel();}});
  app.on('browser-window-focus',()=>{if(!shuttingDown)showOverlay();});
}
app.on('second-instance',showPanel);
ipcMain.handle('ready',(event,role)=>{
  if(!allowed(event) && event.sender.id!==projection?.webContents.id)return null;
  const expected=event.sender.id===panel.webContents.id?'device':event.sender.id===overlay.webContents.id?'desktop':'projection';
  if(role===expected)ready.add(role);
  if(expected==='desktop')showOverlay();
  if(expected==='projection')publish();
  return snapshot();
});
ipcMain.handle('introduce',(event,action,choice)=>{
  if(event.sender.id!==panel?.webContents.id)return null;
  const before=garden.snapshot();
  if(garden.introduce(action,choice)){
    try{persist();}catch(error){garden.state=before;throw error;}
    publish();
  }
  return snapshot();
});
ipcMain.handle('projection-set',(event,id)=>{
  if(event.sender.id!==panel?.webContents.id || garden.state.scene || restJourney)return snapshot();
  const target=id===null?null:projectionDisplays(screen.getAllDisplays(),screen.getPrimaryDisplay().id).find(d=>d.id===id);
  if(id!==null&&!target){notice('这个屏幕暂不可用，请先将投影设为扩展显示。');return snapshot();}
  const selection=target?{id:target.id,label:target.label||''}:null;
  try {
    const file=path.join(DATA,'projection.json');
    fs.writeFileSync(file+'.tmp',JSON.stringify(selection,null,2));fs.renameSync(file+'.tmp',file);
    projectionSelection=selection;syncProjection();
    record('projection-selected',{selection});
  } catch {notice('投影设置未保存，请重试。');}
  return snapshot();
});
ipcMain.on('hit-areas',(event,value)=>{
  if(event.sender.id!==overlay?.webContents.id || !Array.isArray(value))return;
  areas=value.slice(0,16).filter(r=>['x','y','w','h'].every(k=>Number.isFinite(r[k]))&&r.w>0&&r.h>0);
});
async function configureInspiration(){
 const result=await dialog.showOpenDialog(panel,{title:'设置灵感文件夹',buttonLabel:'保存到这里',message:'拖入的文件将移动到这里，原位置不保留。每成功收集一个文件，小树长出一颗果子。',properties:['openDirectory','createDirectory'],...(inspirationFolder?{defaultPath:inspirationFolder}:{})});
 if(result.canceled||!result.filePaths[0])return false;
 const selected=fs.realpathSync(result.filePaths[0]);
 const filename=path.join(DATA,'inspiration.json');fs.writeFileSync(filename+'.tmp',JSON.stringify({folder:selected},null,2));fs.renameSync(filename+'.tmp',filename);
 inspirationFolder=selected;publish();return true;
}
async function feed(paths) {
  if(garden.state.onboarding.step!=='complete')return {error:'先种下小树，再来收集灵感。'};
  if(garden.state.scene || garden.state.transfer||garden.state.busy||restJourney) return {error:'等当前互动结束后，再收集灵感。'};
  ambient.interrupt();
  garden.state.busy=true;publish();
  try {
    if(!inspirationFolder&&!await configureInspiration())return {canceled:true,success:[],failed:[]};
    // Replanting resets fruitStart while retaining the file archive. Only files
    // collected by this plant should prevent it from growing another fruit.
    const result=await collectFiles(paths,inspirationFolder,ROOT,path.join(DATA,'practice'),garden.state.inspirations.slice(garden.state.fruitStart));
    if(result.success.length)garden.collect(result.success);
    if(result.failed.length)notice(`${result.failed.length} 个文件未收集：${result.failed[0].reason}`);
    return result;
  } catch(error){notice(error.message);return {error:error.message};}
  finally {garden.state.busy=false;change();}
}
ipcMain.handle('feed',(event,paths)=>allowed(event)?feed(paths):null);
function finishCanopy(id = garden.state.scene?.id) {
  if(!garden.finishCanopy(id))return;
  // Ending the visual rest also ends its waiting/resting session. Without
  // computer detection that session cannot advance and blocks every daily tap.
  wellbeing.cancel();
  globalShortcut.unregister('Escape');
  if(overlay && !overlay.isDestroyed()){overlay.setBounds(screen.getPrimaryDisplay().workArea);showOverlay();}
  record('canopy-finished');change();
}
async function startCanopy({projectionOnly=false,landedBirdId=0}={}) {
  if(!ready.has('desktop'))return;
  const projectionReady=Boolean(projectionTarget()&&ready.has('projection'));
  const deviceOnly=projectionOnly&&!projectionReady&&Boolean(hardware?.connected);
  if(projectionOnly&&!projectionReady&&!deviceOnly){notice('请连接小屏后继续播放树木生长动画。');return;}
  if(!projectionOnly&&projectionSelection&&!projectionReady){notice('投影屏尚未就绪，请检查 HDMI、扩展显示和投影屏选择。');return;}
  const scene=garden.prepareCanopy(Boolean(hardware?.connected));
  if(!scene)return;
  scene.output=projectionOnly||projectionSelection?'projection':'desktop';
  scene.deviceOnly=deviceOnly;
  if(scene.output==='projection')scene.edge='bottom';
  overlay.setBounds(scene.output==='projection'?screen.getPrimaryDisplay().workArea:screen.getPrimaryDisplay().bounds);showOverlay();change();record('canopy-preparing',{output:scene.output,deviceOnly});
  // Escape is temporary and supplementary; an on-screen and tray exit always remain.
  globalShortcut.register('Escape',()=>{void performAction('canopy-stop');});
  // The presented landing already confirms this device and renderer are ready.
  // Reusing that acknowledgement avoids two extra bridge exchanges after the perch.
  const continuingBird=scene.hardware && hardware.canContinueFromBird(landedBirdId);
  if(scene.hardware && !continuingBird && !await hardware.prepareCanopy(scene.id)) {
    if(garden.state.scene?.id!==scene.id)return;
    record('canopy-prepare-failed',{connected:hardware.connected,last:hardware.last});
    finishCanopy(scene.id);notice('小屏尚未准备好树荫动画，请检查连接或更新小屏程序。');return;
  }
  if(!garden.startCanopy(scene.id,continuingBird?0:600))return;
  if(scene.output==='desktop'){
    if(scene.hardware)panel.hide();
    else later(()=>{if(garden.state.scene?.id===scene.id && garden.state.scene.status==='playing')panel.hide();},scene.durations.grow+600);
  }
  record('canopy-started',{continuingBird});change();
  // Stay in the original canopy until the apple finishes and the user chooses rest.
}
function cancelRestBird(){
  if(!restJourney)return;
  record('rest-bird-canceled',{id:restJourney.id});restJourney=null;
  if(!garden.state.scene)globalShortcut.unregister('Escape');
}
async function startRestBird(serial){
  const {BIRD_TIMING,BIRD_DURATION}=await restVisuals;
  if(restJourney||restBlocked()||wellbeing.phase!=='inviting'||!wellbeing.presented||wellbeing.serial!==serial)return;
  if(hardware?.connected&&hardware.last?.bird!==1){notice('小屏固件需要更新才能播放小鸟回程。');return;}
  if(!wellbeing.accept())return;
  garden.grow(randomUUID(),'rest');
  const journey={id:randomUUID(),wireId:randomInt(1,0x7fffffff),edge:garden.state.edge,timing:BIRD_TIMING,startedAt:performance.now(),projectionId:projectionTarget()?.id??null,hardware:Boolean(hardware?.connected)};
  restJourney=journey;showOverlay();record('rest-bird-started',{id:journey.id,wireId:journey.wireId});change();
  globalShortcut.register('Escape',()=>{cancelRestBird();publish();});
  later(async()=>{
    if(restJourney?.id!==journey.id||shuttingDown)return;
    const landed=!journey.hardware||await hardware.waitBirdLanded(journey.wireId);
    if(restJourney?.id!==journey.id||shuttingDown)return;
    if(!landed){
      record('rest-bird-unconfirmed',{id:journey.id,last:hardware?.last});
      cancelRestBird();publish();notice('小屏尚未确认小鸟落枝，树木生长已暂停。');return;
    }
    restJourney=null;globalShortcut.unregister('Escape');
    record('rest-bird-arrived',{id:journey.id,wireId:journey.wireId,deviceAck:journey.hardware});publish();
    if(restBlocked()||!ready.has('desktop')||!['waiting','resting'].includes(wellbeing.phase))return;
    try{await startCanopy({projectionOnly:true,landedBirdId:journey.hardware?journey.wireId:0});}catch(error){finishCanopy();notice('树荫暂未展开，请检查小屏与投影连接。');record('rest-canopy-failed',{message:error.message});}
  },BIRD_DURATION);
}
async function performAction(name,value){
  if(shuttingDown)return garden.snapshot();
  if(name==='new-tree'){
    if(garden.state.busy)throw new Error('文件处理完成后再开始新树');
    if(garden.state.deviceSession===value?.deviceSession)return snapshot();
    const before=garden.snapshot(),previousWellbeing=wellbeing.save();
    cancelRestBird();finishCanopy();
    for(const timer of timers)clearTimeout(timer);timers.clear();
    wellbeing.reset();ambient.interrupt();ambient.previous=null;
    if(!garden.startFresh(value?.species,value?.deviceSession))throw new Error('新树信息无效');
    for(const win of [panel,overlay,projection])if(win&&!win.isDestroyed())win.webContents.send('notice',{kind:'reset-ground'});
    try{persist();}catch(error){garden.state=before;Object.assign(wellbeing,new Wellbeing(previousWellbeing));throw error;}
    publish();return snapshot();
  }
  if(garden.state.onboarding.step!=='complete'&&name!=='hide-panel')return snapshot();
  if(name==='device-travel'||name==='desktop-travel'){
    if(!travelTarget(garden.state,name)||restJourney)return snapshot();
    return performAction('travel');
  }
  if(name==='ambient-next'){
    if(value && value!==garden.state.owner)return snapshot();
    ambient.next(ambientBlocked());publish();return snapshot();
  }
  if(name==='ambient-enabled'){
    if(typeof value==='boolean'){ambient.setEnabled(value);change();}
    return snapshot();
  }
  if(name==='ambient-interact'){ambient.interrupt();publish();return snapshot();}
  // A confirmed small-screen reset may arrive during a travel heartbeat.
  // Cancel that transfer before the ordinary reset guard; its timer checks its ID.
  if(name==='reset'&&value==='device'&&garden.state.transfer)garden.cancel();
  if(['travel','locate','water','fertilize','wind','pet','food','clean','reset','canopy','canopy-stop','rest-invite','rest-accept','rest-bird','rest-later','rest-cancel','rest-confirm'].includes(name))ambient.interrupt();
  if(['rest-cancel','reset','travel','locate','canopy-stop'].includes(name))cancelRestBird();
  if(restJourney&&!['hide-panel','clean'].includes(name))return garden.snapshot();
  if(name==='rest-invite'){
    const blocked=restBlocked(true);
    record('rest-invite-request',{phase:wellbeing.phase,blocked,rpcMs:value?.rpcMs});
    if(blocked)return snapshot();
    const fresh=wellbeing.invite(true);showOverlay();change();
    record('rest-invite-published',{serial:wellbeing.serial,fresh});return snapshot();
  }
  if(name==='rest-drawn'){
    if(value===wellbeing.serial&&wellbeing.phase==='inviting')record('rest-first-frame',{serial:value,ageMs:Math.round(wellbeing.snapshot().visual?.ageMs||0)});
    return snapshot();
  }
  if(['rest-accept','rest-later','rest-presented'].includes(name)&&restBlocked())return garden.snapshot();
  if(name==='canopy-immersive'){
    const scene=garden.state.scene;
    const {startImmersive,IMMERSIVE_CYCLE}=await canopyImmersive;
    if(startImmersive(scene)){
      publish();record('canopy-immersive-started');
      later(()=>{if(garden.state.scene?.id===scene.id&&scene.status==='playing')void performAction('canopy-stop');},IMMERSIVE_CYCLE*1000-scene.durations.retreat);
    }
    return snapshot();
  }
  if(name==='canopy-tap'){
    const scene=garden.state.scene;
    if(scene?.hardware&&hardware?.last?.canopy_play!==1)return snapshot();
    const {canopyTap}=await canopyPlay;
    if(canopyTap(scene))record('canopy-tap',{count:scene.play.count,serial:scene.play.serial});
    publish();
    return snapshot();
  }
  if(garden.state.scene && !['canopy-stop','hide-panel','locate','travel','reset'].includes(name))return garden.snapshot();
  switch(name){
    case 'rest-bird': await startRestBird(value);break;
    case 'rest-presented': if(!restBlocked()&&!wellbeing.presented&&wellbeing.presentedInvite(value))record('rest-interactive',{serial:value,ageMs:Math.round(wellbeing.snapshot().visual?.ageMs||0)});break;
    case 'inspiration-folder':
      if(garden.state.busy||garden.state.transfer)break;
      garden.state.busy=true;publish();
      try{await configureInspiration();}catch(error){notice(`灵感文件夹未设置：${error.message}`);}
      finally{garden.state.busy=false;publish();}
      break;
    case 'inspiration-open': if(inspirationFolder){const error=await shell.openPath(inspirationFolder);if(error)notice('灵感文件夹暂时无法打开，请检查保存位置。');}break;
    case 'inspiration-reveal': {const item=garden.state.inspirations.find(r=>r.id===value);if(item)shell.showItemInFolder(item.path);break;}
    case 'rest-accept': if(wellbeing.accept()){garden.grow(randomUUID(),'rest');garden.note('好呀，先长一点新叶，陪你一起休息。');showOverlay();change();}break;
    case 'rest-later': if((value===undefined||value===wellbeing.serial)&&wellbeing.ignore())change();break;
    case 'rest-confirm': if(wellbeing.confirm())change();break;
    case 'rest-cancel': if(wellbeing.cancel())change();break;
    case 'canopy': await startCanopy();break;
    case 'canopy-stop': {
      const scene=garden.stopCanopy();
      if(scene){change();later(()=>finishCanopy(scene.id),scene.durations.retreat);}
      break;
    }
    case 'hide-panel': panel.hide();record('panel-hidden');break;
    case 'locate':
      finishCanopy();
      if(garden.state.transfer)garden.cancel();
      showOverlay();
      overlay.webContents.send('notice',{kind:'locate'});
      record('locate-requested');
      if(garden.state.owner==='device')return performAction('travel');
      notice('小树在桌面右下角。关闭控制面板也会继续陪伴你。');
      change();break;
    case 'travel': {
      finishCanopy();
      const target=garden.state.owner==='device'?'desktop':'device';
      const move=garden.begin(target,ready.has(target));
      if(move){move.hardware=Boolean(hardware?.connected);showOverlay();record('travel-start',{to:target});change();later(async()=>{
        if(garden.state.transfer?.id!==move.id)return;
        const deviceReady=!move.hardware || (hardware?.connected && await hardware.ensureVisibility(target==='device'));
        if(garden.state.transfer?.id!==move.id)return;
        if(ready.has(target)&&deviceReady)garden.commit(move.id);else garden.cancel();record('travel-finished',{to:target,deviceReady,rendererReady:ready.has(target),connected:hardware?.connected,visible:hardware?.last?.visible});change();
      },move.duration+150);}
      break;
    }
    case 'water': if(!garden.state.transfer&&!garden.state.busy){if(garden.nursery())garden.nurture(randomUUID(),'water');else garden.grow(randomUUID(),'water');change();} break;
    case 'fertilize': if(garden.nurture(randomUUID(),'feed'))change();break;
    case 'wind': garden.state.effect={kind:'wind',at:Date.now()};notice('借你一阵风，慢慢就停了。');break;
    case 'pet': garden.state.effect={kind:'pet',at:Date.now()};notice('小树轻轻晃了晃。');break;
    case 'food':
      if(garden.state.owner==='desktop'&&!garden.state.transfer&&!garden.state.busy){garden.grow(randomUUID());notice('这是练习养分，没有操作真实文件。');change();later(()=>{garden.residue();change();},2200);}break;
    case 'clean': garden.clean(value);change();break;
    case 'edge': if(['left','right','bottom'].includes(value)&&!garden.state.transfer){garden.state.edge=value;change();}break;
    case 'practice': {
      const dir=path.join(DATA,'practice');fs.mkdirSync(dir,{recursive:true});
      const filename=path.join(dir,`可以喂给小树-${Date.now()}.txt`);
      fs.writeFileSync(filename,'这是抬头见树的灵感收集练习文件，可拖入小树，移动到你设置的灵感文件夹。\n');
      shell.showItemInFolder(filename);notice('练习文件已准备好，把它拖到桌面小树，收集一份灵感。');return filename;
    }
    case 'reset':
      finishCanopy();
      if(garden.state.busy||garden.state.transfer)break;
      wellbeing.reset();
      garden.state.fruitStart=garden.state.inspirations.length;
      for(const win of [panel,overlay])if(win&&!win.isDestroyed())win.webContents.send('notice',{kind:'reset-ground'});
      garden.state.growth=0;garden.state.owner='device';garden.state.residues=[];garden.state.effect=null;garden.state.revision++;notice('回到一株小嫩芽。灵感文件和收集记录仍然保留。');change();break;
    default: break;
  }
  return garden.snapshot();
}
ipcMain.handle('action',(event,name,value)=>allowed(event)?performAction(name,value):null);
ipcMain.handle('detection-get',event=>allowed(event)?detectionSnapshot():null);
ipcMain.handle('detection-set',(event,kind,enabled)=>{
  if(!allowed(event)||typeof enabled!=='boolean')return null;
  if(kind==='computer'){if(enabled)activity?.start();else activity?.stop();}
  if(kind==='motion'){motionEnabled=enabled;presenceFilter.reset();hardware?.setMotion(enabled);}
  publishDetection();return detectionSnapshot();
});
app.whenReady().then(()=>{
  if(!primaryInstance)return;
  Menu.setApplicationMenu(Menu.buildFromTemplate([{label:'抬头见树',submenu:[{role:'about'},{type:'separator'},{role:'quit'}]},{label:'编辑',submenu:[{role:'copy'},{role:'paste'},{role:'selectAll'}]},{label:'窗口',submenu:[{role:'minimize'},{label:'找回桌面小树',click:()=>{void performAction('locate');}},{label:'打开控制面板',click:showPanel}]}]));
  createWindows();
  syncProjection();
  createTray();
  activity=new ActivityMonitor(powerMonitor,value=>{computer=value;publishDetection();});
  powerMonitor.on('suspend',()=>{ambientSuspended=true;ambient.interrupt();publish();});
  powerMonitor.on('resume',()=>{ambientSuspended=false;ambient.interrupt();publish();});
  powerMonitor.on('lock-screen',()=>{ambientLocked=true;ambient.interrupt();publish();});
  powerMonitor.on('unlock-screen',()=>{ambientLocked=false;ambient.interrupt();publish();});
  const detectionTick=setInterval(()=>{
    publishDetection();
    const before=wellbeing.snapshot(),detection=detectionSnapshot();
    wellbeing.tick(detection,Boolean(garden.state.onboarding.step!=='complete'||garden.state.transfer||garden.state.scene||garden.state.busy||detection.context.kind==='meeting-likely'||!ready.has('desktop')||!overlay?.isVisible()));
    const after=wellbeing.snapshot();
    ambient.tick(ambientBlocked());
    if(after.phase==='inviting'&&before.phase!=='inviting')showOverlay();
    if(after.completed>before.completed)garden.note('休息完成了，新叶继续舒展。');
    if(before.phase!==after.phase||before.foliage!==after.foliage||before.ignored!==after.ignored)persist();
    publish();
  },1000);app.once('before-quit',()=>clearInterval(detectionTick));
  record('started');
  if(!process.env.TREE_DEMO_DATA || process.env.TREE_DEMO_HARDWARE==='1'){
    try{
      const config=JSON.parse(fs.readFileSync(path.join(DATA,'hardware.json'),'utf8'));
      hardware=new Hardware(config,()=>({...garden.snapshot(),restJourney:restJourney?{wireId:restJourney.wireId,edge:restJourney.edge,ageMs:Math.max(0,performance.now()-restJourney.startedAt)}:null,ambient:ambient.snapshot(ambientBlocked())}),(connected,message)=>{
        if(!connected&&restJourney?.hardware)cancelRestBird();
        if(!connected&&garden.state.scene?.hardware){finishCanopy();notice('小屏连接中断，树荫已收起。');}
        if(!connected&&garden.state.transfer?.hardware)garden.cancel();
        garden.state.hardware={connected,mode:connected?'hardware':'preview',message};publish();
      },(name,value)=>{record('hardware-action',{name});if(name==='new-tree')return performAction(name,value);void performAction(name,name==='ambient-next'?'device':value);},value=>{sensor=value;if(value.raw)presenceFilter.accept(value.raw);publishDetection();});
      void hardware.start();
    }catch{}
  }
});
app.on('before-quit',event=>{
  cancelRestBird();
  activity?.stop();motionEnabled=false;hardware?.setMotion(false);
  finishCanopy();
  if(!shuttingDown&&hardware?.connected){
    event.preventDefault();shuttingDown=true;
    garden.state.owner='device';garden.state.transfer=null;garden.state.revision++;persist();
    void hardware.stopMotion().then(()=>hardware.ensureVisibility(true)).finally(()=>{hardware.stop();app.quit();});
    return;
  }
  shuttingDown=true;hardware?.stop();for(const t of timers)clearTimeout(t);persist();
});
// The tray keeps the app alive; closing the control panel only hides it.
app.on('window-all-closed',()=>{});
