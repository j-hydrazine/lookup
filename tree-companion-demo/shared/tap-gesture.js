// Delay the single tap so a double tap produces exactly one action.
export const DOUBLE_TAP_MS = 400;
export function tapGesture(single, double, {schedule = setTimeout, cancel = clearTimeout} = {}) {
  let pending = null;
  return {
    tap() {
      if (pending !== null) { cancel(pending); pending = null; double(); }
      else pending = schedule(() => { pending = null; single(); }, DOUBLE_TAP_MS);
    },
    cancel() { if (pending !== null) cancel(pending); pending = null; }
  };
}
