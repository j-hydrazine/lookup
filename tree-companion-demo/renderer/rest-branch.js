import art from '../shared/canopy-art.generated.js';
import foliage from '../shared/foliage.generated.js';
import {restLayout} from '../shared/rest-view.js';
import {treeStage} from '../shared/tree-art.js';
import {inspirationCount} from '../shared/inspiration-view.js';
import {drawDesktopBird,drawDeviceBird} from './rest-bird.js';

// Original lower-left branch from 香樟-大屏, plus complete leaf layers
// from 香樟-成树. No generic leaf icons or replacement tree geometry.
const branch = new Path2D(art.trees[1].d);
const leaves = await Promise.all(foliage.mature.slice(1, 17).map(async entry => {
  const image = new Image(); image.src = new URL('../assets/trees/camphor/' + entry.file, import.meta.url).href;
  await image.decode(); return {...entry, image};
}));
const tips = [
 [282,575,-.4],[259,555,-.8],[304,555,.3],[280,598,.6],
 [527,629,-.15],[503,607,-.6],[552,612,.2],[540,652,.5],
 [486,725,.3],[464,706,-.5],[511,712,.2],[496,749,.7],
 [219,682,-.5],[192,665,-.9],[235,657,.2],[226,705,.6],
 [399,674,.2],[375,650,-.8],[415,646,.1],[422,690,.5],
 [154,755,-.7],[181,749,.5],[340,750,-.4],[363,734,.3],
 [310,615,-.2],[450,675,.3],[242,744,-.6],[365,700,.4]
];

// Locate the original twig ends in each stage's stem layer. The small screen
// only extends an existing tip; the large canopy branch stays on the desktop.
const deviceTips = new Map(await Promise.all(Object.entries(foliage).map(async ([id, entries]) => {
  const base = entries.find(entry => entry.base), image = new Image();
  image.src = new URL('../assets/trees/camphor/' + base.file, import.meta.url).href;
  await image.decode();
  const canvas = document.createElement('canvas'); canvas.width = base.w; canvas.height = base.h;
  const ctx = canvas.getContext('2d'); ctx.drawImage(image, 0, 0);
  const pixels = ctx.getImageData(0, 0, base.w, base.h).data, points = [];
  // Exclude the wide root so it cannot be mistaken for a branch tip.
  for (let y = 0; y < base.h * .65; y++) for (let x = 0; x < base.w; x++) {
    const i = (y * base.w + x) * 4;
    if (pixels[i + 3] >= 240) points.push({x:x + base.x, y:y + base.y, color:`rgb(${pixels[i]},${pixels[i+1]},${pixels[i+2]})`});
  }
  const find = score => points.reduce((best, p) => !best || score(p) < score(best) ? p : best, null);
  return [id, {left:find(p => p.x), right:find(p => -p.x), top:find(p => p.y)}];
})));

function drawDeviceTip(ctx, state, view, time) {
  const stage = treeStage(inspirationCount(state) ? 9 : state.growth);
  const side = state.edge === 'bottom' ? 'top' : state.edge === 'right' ? 'left' : 'right';
  const tip = deviceTips.get(stage.id)?.[side]; if (!tip) return;
  const [dx, dy] = side === 'top' ? [.12, -1] : side === 'left' ? [-1, -.3] : [1, -.6];
  const length = 38 * view.device, norm = Math.hypot(dx, dy), ux = dx / norm, uy = dy / norm;
  const age = state.effect ? (Date.now() - state.effect.at) / 1000 : 100;
  const wind = state.effect?.kind === 'wind' ? Math.max(0, 1 - age / 5) : 0;
  const pet = state.effect?.kind === 'pet' ? Math.max(0, 1 - age / 1.6) : 0;
  const sway = Math.sin(time * 1.1) * .014 + Math.sin(time * 6) * (.055 * wind + .03 * pet);
  ctx.save(); ctx.translate(240, 365); ctx.rotate(sway); ctx.scale(350 / 480, 350 / 480);
  ctx.translate(tip.x - 240, tip.y - 425);
  // About 28 screen pixels long and less than 2 pixels wide. No new fork.
  const halfWidth = 1.2 * view.device;
  ctx.fillStyle = tip.color; ctx.beginPath();
  ctx.moveTo(-ux * 2 - uy * halfWidth, -uy * 2 + ux * halfWidth);
  ctx.lineTo(ux * length, uy * length);
  ctx.lineTo(-ux * 2 + uy * halfWidth, -uy * 2 - ux * halfWidth);
  ctx.closePath(); ctx.fill(); ctx.restore();
}

function drawBranch(ctx, progress, buds, time) {
  if (progress <= 0) return;
  ctx.save();
  // Reveal from the root while preserving the source's angular silhouettes.
  ctx.beginPath(); ctx.arc(0, 0, 720 * progress, 0, Math.PI * 2); ctx.clip();
  ctx.translate(0, -956); ctx.fillStyle = art.trees[1].color; ctx.fill(branch);
  for (const [i, tip] of tips.entries()) {
    const leaf=leaves[i%leaves.length];
    const [x, y, angle] = tip, amount = i < 24 ? 1 : buds;
    if (!amount) continue;
    ctx.save(); ctx.translate(x, y); ctx.rotate(angle + Math.sin(time * 1.1 + i) * .018);
    ctx.scale(amount * 1.55, amount * 1.55);
    ctx.drawImage(leaf.image, -leaf.w * .5, -leaf.h * .6); ctx.restore();
  }
  ctx.restore();
}

export function drawRestDesktop(ctx, width, height, state, view, time) {
  if(view.desktop){
    const layout = restLayout(width, height, state.restJourney?.edge||state.edge);
    ctx.save(); ctx.translate(layout.anchorX, layout.anchorY); ctx.scale(layout.mirror * layout.branchScale, layout.branchScale);
    drawBranch(ctx, view.desktop, view.buds, time); ctx.restore();
  }
  drawDesktopBird(ctx,width,height,state,view,time);
}

export function drawRestDevice(ctx, state, view, time) {
  if (view.blocked) return;
  if (view.device && state.owner === 'device') {
    drawDeviceTip(ctx, state, view, time);
  }
  drawDeviceBird(ctx,state,view,time);
}
