const clamp = n => Math.max(0, Math.min(1, n));
const ease = n => { const t = clamp(n); return t * t * (3 - 2 * t); };
export const REST_TIMING = { device: 2000, desktop: 2200, invitation: 4500, retreat: 3000, completion: 4500 };
export const MANUAL_REST_TIMING = {device:700,desktop:700,ready:700};
export const BIRD_TIMING = { desktop: 3400, home: 1300, settle: 700 };
export const BIRD_DURATION = Object.values(BIRD_TIMING).reduce((a,b)=>a+b,0);

export function birdView(journey, elapsed = 0) {
  if (!journey) return null;
  const age = Math.max(0, journey.ageMs + elapsed), timing = journey.timing || BIRD_TIMING;
  const end = timing.desktop + timing.home;
  return {age, desktop:age < timing.desktop, home:age >= timing.desktop && age < end,
    perched:age >= end, // Keep the perch until the device confirms a presented frame.
    away:clamp(age / timing.desktop), arrival:clamp((age - timing.desktop) / timing.home)};
}

// ageMs comes from the main process's monotonic clock. The renderer only
// interpolates between snapshots; animation never advances the rest timer.
export function restView(state, elapsed = 0) {
  const w = state.wellbeing, event = w?.visual;
  const view = { kind: event?.kind || 'idle', age: 0, device: 0, desktop: 0, buds: 0,
    card: false, ready: false, bird: null, quiet: false, complete: false, blocked: Boolean(state.scene || state.transfer || state.busy || state.restBlocked) };
  if (state.restJourney && !view.blocked) {
    view.kind='bird';view.bird=birdView(state.restJourney,elapsed);view.age=view.bird.age;view.buds=1;
    view.desktop=1-ease((view.age-(state.restJourney.timing?.desktop||BIRD_TIMING.desktop)+300)/1100);view.device=0;return view;
  }
  if (!event || view.blocked) return view;
  const age = Math.max(0, event.ageMs + elapsed); view.age = age;
  const atHome = state.owner === 'device', delay = atHome ? REST_TIMING.device : 0;
  if (event.kind === 'invite' && w.phase === 'inviting') {
    view.device = atHome ? ease(age / (event.manual?MANUAL_REST_TIMING.device:REST_TIMING.device)) : 0;
    view.desktop = ease((age - (event.manual?0:delay)) / (event.manual?MANUAL_REST_TIMING.desktop:REST_TIMING.desktop));
    view.ready = age >= (event.manual?MANUAL_REST_TIMING.ready:delay + REST_TIMING.invitation - REST_TIMING.device);
  } else if (event.kind === 'accept' && ['waiting', 'resting'].includes(w.phase)) {
    view.buds = ease(age / 900);
    view.desktop = event.fromInvite ? 1 - ease((age - 900) / 1900) : 0;
    view.device = atHome && event.fromInvite ? 1 - ease((age - 1400) / 1600) : 0;
    view.quiet = age >= REST_TIMING.retreat;
  } else if (event.kind === 'ignore') {
    view.device = atHome ? 1 - ease(age / 1600) : 0;
    view.desktop = 1 - ease(age / 1400);
  } else if (event.kind === 'complete') {
    view.complete = age < REST_TIMING.completion;
  }
  return view;
}

export function restTreeBounds(width, height, edge='left') {
  const layout=restLayout(width,height,edge),w=Math.min(650*layout.branchScale,width),h=Math.min(525*layout.branchScale,height);
  return {x:Math.max(0,Math.min(width-w,layout.anchorX+(layout.mirror<0?-w:0))),
    y:Math.max(0,Math.min(height-h,layout.anchorY-500*layout.branchScale)),w,h};
}

export function restLayout(width, height, edge = 'left') {
  const cardWidth = Math.min(280, width - 32);
  const side = edge !== 'bottom';
  const branchScale = Math.min(.65, (width-24)/650, (height-24)/525);
  const x = edge === 'left' ? 210 : edge === 'right' ? width - 210 - cardWidth : width - 330;
  return { x: Math.max(16, Math.min(width - cardWidth - 16, x)),
    y: Math.max(16, height - (side ? 275 : 350)), width: cardWidth,
    branchScale,
    anchorX: edge === 'left' ? 0 : edge === 'right' ? width : Math.max(12, width - 680*branchScale),
    anchorY: side ? height - 48 : height + 8, mirror: edge === 'right' ? -1 : 1 };
}
