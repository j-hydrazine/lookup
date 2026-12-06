const { randomUUID, randomInt } = require('node:crypto');
const MAX_GROWTH = 12;
const NURSERY_GROWTH = 6;
const GREEN_CARE_MS = 2600; // Matches green-care-timing.js and native care duration.
function greenCaring(state,now=Date.now()){
  return state.species==='green'&&['water','feed'].includes(state.effect?.kind)&&state.effect.before<NURSERY_GROWTH&&now-state.effect.at<GREEN_CARE_MS;
}
function greenGrowing(state,now=Date.now()){return state.species==='green'&&(state.growth<NURSERY_GROWTH||greenCaring(state,now));}
function travelTarget(state,source){
  if(greenGrowing(state))return null;
  if(state.busy||state.transfer||state.scene)return null;
  if(source==='desktop-travel'&&state.owner!=='desktop')return null;
  if(!['device-travel','desktop-travel'].includes(source))return null;
  return state.owner==='device'?'desktop':'device';
}
class Garden {
  constructor(saved = {}, clock = Date.now) {
    this.clock = clock;
    this.state = {
      plantId: typeof saved.plantId === 'string' ? saved.plantId : randomUUID(),
      species: ['pink','green','gold'].includes(saved.species) ? saved.species : 'camphor',
      plantedAt: Number(saved.plantedAt) || null,
      deviceSession: typeof saved.deviceSession === 'string' ? saved.deviceSession : null,
      onboarding: {
        step: ['splash','welcome','choose','planted','complete'].includes(saved.onboarding?.step) ? saved.onboarding.step : (saved.plantId || Number.isFinite(saved.growth) ? 'complete' : 'splash'),
        choice: ['pink','green','gold'].includes(saved.onboarding?.choice) ? saved.onboarding.choice : 'green'
      },
      growth: Math.min(MAX_GROWTH, Math.max(0, Number(saved.growth) || 0)),
      owner: 'device', revision: Number(saved.revision) || 0,
      transfer: null, scene: null, effect: null, busy: false, residues: [],
      edge: ['left','right','bottom'].includes(saved.edge) ? saved.edge : 'left',
      processed: Array.isArray(saved.processed) ? saved.processed.slice(-128) : [],
      inspirations: Array.isArray(saved.inspirations) ? saved.inspirations.filter(r=>r&&typeof r.id==='string'&&typeof r.name==='string'&&typeof r.path==='string') : [],
      fruitStart: Math.max(0,Math.floor(Number(saved.fruitStart)||0)),
      log: [], hardware: { connected: false, mode: 'preview', message: '小屏模拟 · 尚未连接硬件' }
    };
    this.state.fruitStart=Math.min(this.state.fruitStart,this.state.inspirations.length);
    this.note('小树醒来了，点一下，去桌面走走。');
  }
  note(text) { this.state.log.unshift({ text, at: this.clock() }); this.state.log.length = Math.min(6,this.state.log.length); }
  introduce(action, choice) {
    const intro=this.state.onboarding;
    if(intro.step==='complete')return false;
    if(action==='enter'&&intro.step==='splash'){intro.step='welcome';return true;}
    if(action==='browse'&&['welcome','choose'].includes(intro.step)&&['pink','green','gold'].includes(choice)){
      intro.step='choose';intro.choice=choice;return true;
    }
    if(action==='back'&&intro.step==='choose'){intro.step='welcome';return true;}
    if(action==='plant'&&intro.step==='choose'){
      this.state.species=intro.choice;this.state.plantedAt=this.clock();intro.step='planted';
      this.state.revision++;this.note('从今天起，我们一起慢慢长大。');return true;
    }
    if(action==='finish'&&intro.step==='planted'){intro.step='complete';return true;}
    return false;
  }
  startFresh(species, deviceSession) {
    if(!['pink','green','gold'].includes(species)||typeof deviceSession!=='string'||!deviceSession)return false;
    if(this.state.deviceSession===deviceSession)return false;
    Object.assign(this.state,{
      plantId:randomUUID(),species,plantedAt:this.clock(),deviceSession,
      onboarding:{step:'complete',choice:species},growth:0,owner:'device',
      transfer:null,scene:null,effect:null,busy:false,residues:[],processed:[],
      fruitStart:this.state.inspirations.length,log:[],revision:this.state.revision+1
    });
    this.note('从一株小树苗开始，重新一起慢慢长大。');
    return true;
  }
  begin(target, ready) {
    if (greenGrowing(this.state,this.clock()) || !ready || this.state.busy || this.state.transfer || this.state.scene || target === this.state.owner || !['device','desktop'].includes(target)) return null;
    const move = { id: randomUUID(), from: this.state.owner, to: target, start: this.clock() + 100, duration: 1400 };
    this.state.transfer = move;
    this.note(target === 'desktop' ? '沿着叶子的方向，去桌面。' : '带着新长出的叶子，回家。');
    return move;
  }
  commit(id) {
    if (this.state.transfer?.id !== id) return false;
    this.state.owner = this.state.transfer.to; this.state.transfer = null; this.state.revision++;
    return true;
  }
  cancel() { this.state.transfer = null; this.note('目的地暂时离线，小树留在原处。'); }
  prepareCanopy(hardware = false) {
    if (greenGrowing(this.state,this.clock()) || this.state.busy || this.state.transfer || this.state.scene) return null;
    this.state.scene = { id: randomInt(1, 0x7fffffff), status: 'preparing', hardware,
      edge: this.state.edge, initialGrowth: this.state.growth, startedAt: null, stopAt: null,
      durations: { grow: 4800, breakout: 2200, spread: 6000, retreat: 2200 } };
    this.note('小树准备继续长成一片树荫。');
    return this.state.scene;
  }
  startCanopy(id, leadMs = 600) {
    const scene = this.state.scene;
    if (scene?.id !== id || scene.status !== 'preparing') return false;
    scene.status = 'playing'; scene.startedAt = this.clock() + leadMs;
    return true;
  }
  stopCanopy() {
    const scene = this.state.scene;
    if (!scene || scene.status === 'leaving') return null;
    scene.status = 'leaving'; scene.stopAt = this.clock();
    return scene;
  }
  finishCanopy(id) {
    if (!this.state.scene || this.state.scene.id !== id) return false;
    this.state.scene = null;
    this.note('树荫慢慢收起，小树回到日常。');
    return true;
  }
  nursery(){return ['pink','green','gold'].includes(this.state.species)&&(this.state.growth<NURSERY_GROWTH||greenCaring(this.state,this.clock()));}
  nurture(id,kind){
    if(!this.nursery()||this.state.growth>=NURSERY_GROWTH||greenCaring(this.state,this.clock())||!['water','feed'].includes(kind)||this.state.busy||this.state.transfer||this.state.scene)return false;
    return this.grow(id,kind,Math.min(2,NURSERY_GROWTH-this.state.growth));
  }
  grow(id, kind = 'feed', amount = 1) {
    if (typeof id !== 'string' || this.state.processed.includes(id)) return false;
    this.state.processed.push(id); this.state.processed = this.state.processed.slice(-128);
    const before = this.state.growth;
    this.state.growth = Math.min(MAX_GROWTH, before + amount); this.state.revision++;
    this.state.effect = { kind, at: this.clock(), before };
    this.note(kind === 'water' ? '水到了根部，一片叶子慢慢展开。' : '吃饱了，把这一点养分变成新叶。');
    return true;
  }
  residue() {
    if (this.state.residues.length >= 5) return;
    this.state.residues.push({ id: randomUUID(), at: this.clock(), slot: this.state.residues.length });
  }
  collect(records) {
    const before=this.state.inspirations.length-this.state.fruitStart,known=new Set(this.state.inspirations.map(r=>r.id));
    const added=records.filter(r=>r&&typeof r.id==='string'&&!known.has(r.id)&&(known.add(r.id),true));
    if(!added.length)return 0;
    this.state.inspirations.push(...added);this.state.revision++;
    this.state.effect={kind:'fruit',at:this.clock(),before,count:added.length};
    this.note(`收集了 ${added.length} 份灵感，小树结出了新果子。`);
    return added.length;
  }
  clean(id) { this.state.residues = this.state.residues.filter(r => r.id !== id); }
  snapshot() { return structuredClone(this.state); }
}
module.exports = { Garden, MAX_GROWTH, NURSERY_GROWTH, travelTarget };
