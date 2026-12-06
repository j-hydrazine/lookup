const clamp = n => Math.max(0, Math.min(1, n));
const smooth = n => { const t = clamp(n); return t * t * (3 - 2 * t); };

export const ambientNames = { shake: '抖抖叶子', stretch: '伸个懒腰', peek: '探头看看', dance: '跳一小段舞', listen: '戴耳机听歌', rain: '下雨' };
export const ambientDescriptions = { shake:'抖落几片叶子，再轻轻飘回枝头',stretch:'先收一收，再向上伸展，打开枝叶',peek:'向一侧探身停留，再回头看看',dance:'踩着小舞步，让彩带一起飘起来',listen:'戴上耳机，轻轻律动，音符飘散' };
export const ambientDurations = { shake: 5600, stretch: 4800, peek: 4200, dance: 7200, listen: 11000, rain: 6000 };

// A reversible visual excursion, independent of health-related ground leaves.
export function ambientLeafTrip(pose, index, centerY) {
  const p=clamp((pose.time-.7-index*.14)/4.25);
  if(p<=0||p>=1)return null;
  const arc=Math.sin(Math.PI*p),side=index%2?-1:1;
  const fall=p<.55?smooth(p/.55):1-smooth((p-.55)/.45);
  return {x:side*(22+index*8)*arc+Math.sin(p*8+index)*10*arc,
    y:Math.min(175,Math.max(20,-centerY-18))*fall,
    angle:Math.sin(p*9+index)*.75*arc};
}

function keys(progress, frames) {
  for(let i=1;i<frames.length;i++)if(progress<=frames[i][0]){
    const [a,x]=frames[i-1],[b,y]=frames[i];return x+(y-x)*smooth((progress-a)/(b-a));
  }
  return frames.at(-1)[1];
}

export function ambientPose(event, elapsed = 0) {
  const pose = { angle: 0, scaleX: 1, scaleY: 1, lift: 0, shift: 0, shear: 0, leafShake: 0, leafSpread: 0, leafLook: 0, envelope: 0, time: 0, kind: null };
  if (!event || !ambientDurations[event.kind]) return pose;
  const duration = event.duration || ambientDurations[event.kind];
  const age = Math.max(0, event.ageMs + elapsed) % (event.manual ? duration : Infinity);
  if (age >= duration) return pose;
  const t = age / 1000, e = smooth(age / 650) * smooth((duration - age) / 950);
  pose.kind = event.kind; pose.time = t; pose.envelope = e;
  const progress=age/duration;
  // Two ripples through individual leaves; the trunk stays still.
  if(event.kind==='shake')pose.leafShake=(Math.exp(-(((t-.65)/.3)**2))+Math.exp(-(((t-1.65)/.4)**2)))*e;
  // Crouch, reach high, hold, release. Root remains on the ground throughout.
  if(event.kind==='stretch'){
    const reach=keys(progress,[[0,0],[.16,-.32],[.4,1],[.65,1],[.86,.15],[1,0]]);
    pose.scaleY+=.19*reach;pose.scaleX-=.045*reach;pose.leafSpread=.085*Math.max(0,reach);
  }
  // Lean to one side, pause to look, glance the other way, then come home.
  if(event.kind==='peek'){
    const look=keys(progress,[[0,0],[.23,1],[.48,1],[.7,-.55],[.82,-.55],[1,0]]);
    pose.shear=-.22*look;pose.leafLook=look;
  }
  // Four clear steps with a crouch before each hop. Horizontal motion returns to zero.
  if(event.kind==='dance'){
    const beat=t/1.35,cycle=beat%1,step=Math.floor(beat);
    const hop=keys(cycle,[[0,0],[.2,-.25],[.42,1],[.67,0],[.79,-.15],[1,0]]);
    pose.lift=34*Math.max(0,hop)*e;
    pose.scaleY+=.22*Math.min(0,hop)*e;
    pose.scaleX-=.16*Math.min(0,hop)*e;
    pose.shift=24*Math.sin(beat*Math.PI)*e;
    pose.angle=(step%2?-1:1)*.085*Math.max(0,hop)*e;
    pose.leafShake=.22*Math.max(0,-hop)*e;
  }
  if (event.kind === 'listen') { pose.angle = .023 * Math.sin(t * 3.6) * e; pose.scaleY += .009 * Math.sin(t * 7.2) * e; }
  return pose;
}

function line(ctx, points, close = false) {
  ctx.beginPath(); points.forEach(([x, y], i) => i ? ctx.lineTo(x, y) : ctx.moveTo(x, y));
  if (close) ctx.closePath(); ctx.stroke();
}

// All coordinates use the same 480-unit, root-anchored space as the user's art.
// A separate fit for each growth stage keeps the headphones on the crown.
const fits = {
  seedling: { x: 4, y: -70, w: 72 }, sapling: { x: 0, y: -148, w: 134 },
  young: { x: 0, y: -250, w: 298 }, mature: { x: 0, y: -255, w: 348 },
  flowering: { x: 0, y: -255, w: 348 }
};
export function drawAmbientAccessories(ctx, pose, stage) {
  if(pose.kind==='dance'){drawDanceRibbons(ctx,pose,stage);return;}
  if (pose.kind !== 'listen' || !pose.envelope) return;
  const fit = fits[stage] || fits.mature, unit = fit.w / 300;
  ctx.save(); ctx.globalAlpha *= pose.envelope;
  ctx.translate(fit.x, fit.y - (1 - pose.envelope) * 16); ctx.scale(unit, unit);
  ctx.lineJoin = 'miter'; ctx.lineCap = 'round'; ctx.strokeStyle = '#7d603f'; ctx.lineWidth = 6;
  // Angular headband echoes the branching tree; double line leaves its centre open.
  line(ctx, [[-151, 17], [-153, -55], [-116, -113], [-52, -143], [39, -146], [110, -113], [151, -54], [153, 17]]);
  ctx.strokeStyle = '#bdcf6b'; ctx.lineWidth = 4;
  line(ctx, [[-144, -42], [-109, -103], [-49, -132], [36, -135], [102, -103], [142, -42]]);
  for (const side of [-1, 1]) {
    ctx.save(); ctx.scale(side, 1); ctx.translate(148, 0);
    ctx.fillStyle = '#f5f3e9'; ctx.strokeStyle = '#7d603f'; ctx.lineWidth = 5;
    ctx.beginPath(); [[-13, -32], [8, -39], [26, -19], [25, 21], [8, 37], [-13, 28]].forEach(([x,y],i)=>i?ctx.lineTo(x,y):ctx.moveTo(x,y));
    ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.strokeStyle = '#91a64f'; ctx.lineWidth = 4;
    line(ctx, [[-3, 18], [1, -18], [16, -7], [-3, 18], [14, 7]]);
    ctx.restore();
  }
  // At most three hand-drawn notes; no text glyphs or audio playback.
  for (let i = 0; i < 3; i++) {
    const travel = (pose.time * .29 + i / 3) % 1, side = i % 2 ? -1 : 1;
    const alpha = Math.sin(travel * Math.PI) ** 2;
    ctx.save(); ctx.globalAlpha *= alpha;
    ctx.translate(side * (175 + 22 * travel + Math.sin(travel * 5 + i) * 8), -38 - travel * 106);
    ctx.rotate(side * .15); ctx.strokeStyle = i === 1 ? '#7d603f' : '#91a64f'; ctx.lineWidth = 3.5;
    line(ctx, [[0, 5], [2, -20], [15, -16], [21, -8]]);
    line(ctx, [[0, 2], [-10, 0], [-16, 7], [-9, 12], [0, 6]], true);
    ctx.restore();
  }
  ctx.restore();
}

function drawDanceRibbons(ctx,pose,stage){
  if(!pose.envelope)return;
  const fit=fits[stage]||fits.mature,unit=fit.w/300;
  ctx.save();ctx.translate(fit.x,fit.y);ctx.scale(unit,unit);
  ctx.globalAlpha*=pose.envelope;ctx.lineCap='butt';ctx.lineJoin='bevel';
  // Four short folded streamers, kept beside the crown rather than across it.
  const colors=['#dca75b','#91a64f','#c67e6d','#86a9a2'];
  for(let i=0;i<4;i++){
    const side=i%2?-1:1,row=Math.floor(i/2),phase=pose.time*3.2+i*1.7;
    ctx.save();ctx.translate(side*(163+row*10),-78+row*104+Math.sin(phase)*13);
    ctx.rotate(side*.18+Math.sin(phase*.7)*.14);
    const points=Array.from({length:7},(_,j)=>[side*(j*5+Math.sin(phase-j*.85)*9),j*8]);
    ctx.strokeStyle=colors[i];ctx.lineWidth=5;line(ctx,points);
    // A narrow highlight gives the angular stroke a folded-ribbon feel.
    ctx.globalAlpha*=.45;ctx.strokeStyle='#faf4db';ctx.lineWidth=1.3;
    line(ctx,points.map(([x,y])=>[x-1.2,y]));ctx.restore();
  }
  ctx.restore();
}
