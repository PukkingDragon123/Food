import * as THREE from 'three';
import { wake } from '../core/activity.js';

/** Small tween runtime driven by the engine loop; every animation is a promise. */
const active = new Set();
export const ease = {
  linear: (t) => t,
  out: (t) => 1 - (1 - t) ** 3,
  inOut: (t) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2),
  back: (t) => { const c = 1.6; return 1 + (c + 1) * (t - 1) ** 3 + c * (t - 1) ** 2; },
  in: (t) => t * t * t,
};

export function updateTweens(dt) {
  if (active.size) wake();
  for (const tw of [...active]) {
    tw.t = Math.min(1, tw.t + dt / tw.dur);
    tw.fn(tw.ease(tw.t), tw.t, dt);
    if (tw.t >= 1) { active.delete(tw); tw.res(); }
  }
}

export function tween(dur, fn, e = ease.inOut) {
  let tw;
  const p = new Promise((res) => { tw = { t: 0, dur: Math.max(1e-3, dur), fn, ease: e, res }; active.add(tw); fn(0, 0, 0); });
  p.stop = () => { if (active.delete(tw)) tw.res(); };      // cut it short where it stands
  return p;
}

/** Walked away mid-step: drop every running animation without telling whoever awaited it. */
export function clearTweens() { active.clear(); }

export const wait = (s) => tween(s, () => {}, ease.linear);

const _q = new THREE.Quaternion();

/**
 * Carry an object through the air along a lifted arc (world space). `to` may be a function returning
 * {pos, quat} so the target can move (e.g. a basket held by the camera). Lands with a soft squash.
 * The object is re-parented to the scene root for the flight; callers attach() it where it lands.
 */
/** Told about everything that is picked up or put somewhere (play/hands.js listens). */
export const moving = { on: null, swing: null };        // on: something is being carried · swing: a door is being opened or shut
export function arc(obj, to, { dur = 0.7, height = 0.12, spin = 0, squash = 0.07, onLand } = {}) {
  moving.on?.(obj, dur);
  obj.userData.body?.free();                  // physics lets go of what a hand takes
  obj.updateMatrixWorld(true);
  const p0 = obj.getWorldPosition(new THREE.Vector3());
  const q0 = obj.getWorldQuaternion(new THREE.Quaternion());
  let root = obj; while (root.parent) root = root.parent;
  root.attach(obj);
  const s0 = obj.scale.clone();
  const tgt = typeof to === 'function' ? to : () => to;
  const up = new THREE.Vector3(0, 1, 0);
  return tween(dur, (k) => {
    const { pos, quat } = tgt();
    obj.position.lerpVectors(p0, pos, k).y += Math.sin(Math.PI * k) * height;
    _q.slerpQuaternions(q0, quat, ease.inOut(k));
    if (spin) _q.multiply(new THREE.Quaternion().setFromAxisAngle(up, spin * Math.sin(Math.PI * k)));
    obj.quaternion.copy(_q);
  }).then(() => {
    onLand?.();
    if (!squash) return obj;
    return tween(0.28, (k, t) => {
      const s = 1 - Math.sin(Math.PI * t) * squash * (1 - t);
      obj.scale.set(s0.x * (2 - s), s0.y * s, s0.z * (2 - s));
    }, ease.linear).then(() => { obj.scale.copy(s0); return obj; });
  });
}

/** Critically damped spring for smooth follow (value, velocity, target). */
export function spring(state, target, dt, freq = 9, damp = 1) {
  // sub-stepped: a stiff spring integrated in one step blows up when the frame rate drops (a 17 fps frame sent
  // hovered props flying out of the kitchen); 240 Hz steps keep it stable and feel the same on any machine
  const w = 2 * Math.PI * freq, k = w * w, c = 2 * damp * w;
  const n = Math.min(32, Math.max(1, Math.ceil(dt * 240))), h = dt / n;
  for (let i = 0; i < n; i++) {
    state.v += ((target - state.x) * k - state.v * c) * h;
    state.x += state.v * h;
  }
  return state.x;
}
