/**
 * Shadow casters only move when something animates or the player handles it. Anything that moves
 * them calls wake(); the engine re-renders shadow maps while awake and only now and then otherwise.
 */
let until = 0;
export function wake(sec = 0.35) {
  const t = performance.now() + sec * 1000;
  if (t > until) until = t;
}
export function isAwake() { return performance.now() < until; }
