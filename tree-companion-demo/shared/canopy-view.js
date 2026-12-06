export const clamp01 = value => Math.max(0, Math.min(1, value));
export const ease = value => { const t = clamp01(value); return t * t * (3 - 2 * t); };

// Both browser views use this timeline; firmware uses the same millisecond milestones.
export function canopyView(scene, now = Date.now()) {
  if (!scene) return null;
  const age = scene.startedAt === null ? 0 : Math.max(0, (scene.stopAt ?? now) - scene.startedAt);
  const { grow, breakout, spread, retreat } = scene.durations;
  const growth = ease(age / grow), breach = ease((age - grow) / breakout);
  const cover = ease((age - grow - breakout * .5) / spread);
  const fade = scene.stopAt === null ? 1 : 1 - ease((now - scene.stopAt) / retreat);
  const phase = scene.status === 'preparing' ? 'preparing' : scene.status === 'leaving' ? 'leaving'
    : age < grow ? 'growing' : age < grow + breakout ? 'breaking' : cover < 1 ? 'spreading' : 'shade';
  return { age, growth, breach, cover, fade, phase,
    label: { preparing:'小树准备好了', growing:'小屏里，小树继续向上生长', breaking:'小屏盛不下这一树绿意了',
      spreading:'顺着枝叶，走进树下', shade:'在树荫里，待一会儿', leaving:'把这片树荫，收回叶子里' }[phase] };
}

export function deviceCanopyView(scene, now = Date.now()) {
  const view = canopyView(scene, now);
  const level=scene.initialGrowth ?? 9;
  // Lowest leaf coordinates from foliage.generated.js, in the 480px source artboard.
  const leafBottom=level>=9?288:level>=6?314:level>=3?377:372;
  const crownBottom=Math.ceil(365+(leafBottom-425)*350/480+4);
  // One continuous rate across grow/breakout instead of a second, much faster
  // stretch. Preserve the final height and keep the leaf artwork unchanged.
  const rise=clamp01(view.age/(scene.durations.grow+scene.durations.breakout));
  return {...view, size:350, extension:637*rise, trunkWidth:1+.18*rise,
    rootY:365, crownBottom, fixedBaseTop:Math.max(315,crownBottom+12), level,
    seated:ease((view.age - scene.durations.grow - scene.durations.breakout * .55) / 1400)};
}
