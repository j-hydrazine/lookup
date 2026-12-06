const { performance } = require('node:perf_hooks');

const INTERVAL = 5 * 60_000;
const RAIN = { duration: 6000 };
const ACTIONS = {
  shake: { duration: 5600, weight: 30 },
  stretch: { duration: 4800, weight: 25 },
  peek: { duration: 4200, weight: 25 },
  dance: { duration: 7200, weight: 10 },
  listen: { duration: 11000, weight: 10 }
};

// One main-process clock owns the schedule. Renderers only interpolate the pose.
class Ambient {
  constructor(saved = {}, clock = () => performance.now(), random = Math.random) {
    this.clock = clock; this.random = random;
    this.enabled = saved.enabled !== false;
    this.event = null; this.previous = null; this.serial = 0;
    this.last = clock(); this.nextAt = this.last + INTERVAL;
  }
  interrupt() { this.event = null; this.nextAt = this.clock() + INTERVAL; }
  setEnabled(value) { this.enabled = value; this.interrupt(); }
  next(blocked = false) {
    if (blocked) return;
    const kinds = [null, ...Object.keys(ACTIONS), 'rain'];
    const kind = kinds[(kinds.indexOf(this.previous) + 1) % kinds.length];
    this.interrupt(); this.previous = kind;
    this.event = kind ? {kind, duration: (kind === 'rain' ? RAIN : ACTIONS[kind]).duration, at: this.clock(), id: ++this.serial, manual: true} : null;
  }
  tick(blocked = false) {
    const now = this.clock(), gap = now - this.last;
    this.last = now;
    // Resume from sleep / a stalled event loop without catching up missed acts.
    if (gap > 5000 || gap < 0) { this.interrupt(); return; }
    if (this.event && (blocked || (!this.event.manual && now - this.event.at >= this.event.duration))) this.event = null;
    if (this.event?.manual) return;
    if (!this.enabled || now < this.nextAt) return;
    this.nextAt = now + INTERVAL;
    if (blocked) return;
    const choices = Object.entries(ACTIONS).filter(([kind]) => kind !== this.previous);
    let pick = this.random() * choices.reduce((sum, [, action]) => sum + action.weight, 0);
    const [kind, action] = choices.find(([, action]) => (pick -= action.weight) < 0) || choices.at(-1);
    this.previous = kind;
    this.event = { kind, duration: action.duration, at: now, id: ++this.serial };
  }
  snapshot(blocked = false) {
    const event = (this.enabled || this.event?.manual) && !blocked && this.event;
    return { enabled: this.enabled, blocked, nextInMs: Math.max(0, this.nextAt - this.clock()),
      event: event ? { kind: event.kind, duration: event.duration, id: event.id, manual: Boolean(event.manual), ageMs: Math.max(0, this.clock() - event.at) % (event.manual ? event.duration : Infinity) } : null };
  }
  save() { return { enabled: this.enabled }; }
}
module.exports = { Ambient, INTERVAL, ACTIONS, RAIN };
