import * as THREE from 'three';
import { plush, EYES, KIDS } from './plush.js';

/**
 * How Claude moves, and the little ones with him: a plush cushion on four stubs. Feet are planted and stepped two and two, everything
 * soft hangs on a spring, a jump goes down first and lands flat. What he looks like is in plush.js; this only hands it a pose.
 */
export { KIDS };
const V3 = THREE.Vector3, Q4 = THREE.Quaternion, X = new V3(1, 0, 0), Y = new V3(0, 1, 0), DOWN = new V3(0, -1, 0), clamp = THREE.MathUtils.clamp, lerp = THREE.MathUtils.lerp, damp = THREE.MathUtils.damp, S = (x, a, b) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); }, fr = (x) => x - Math.floor(x), wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a)), eul = (x, y, z) => new Q4().setFromEuler(new THREE.Euler(x, y, z)), q = (ax, a) => new Q4().setFromAxisAngle(ax, a);
/** in his own units: hips, shoulders, how far up the eyes are, how low he sits */
const BUILD = { big: { size: 0.60, legs: [-0.335, -0.115, 0.115, 0.335], hip: 0.26, arm: [0.44, 0.575, 0], eye: 0.728, drop: 0.115, mouth: [0.585, 0.300] }, kid: { size: 0.155, legs: [-0.262, -0.088, 0.088, 0.262], hip: 0.20, arm: [0.34, 0.44, 0], eye: 0.610, drop: 0.115, mouth: [0.475, 0.330] } };

export class Clawd {
  constructor(engine, kid = null) {
    this.engine = engine; this.kid = kid; this.little = kid != null; this.root = new THREE.Group(); this.root.name = this.little ? kid.name : 'Clawd'; Object.assign(this, { t: Math.random() * 9, heading: 0, turnTo: 0, v: 0, stride: 0, phase: Math.random(), kneel: 0, kneelTo: 0, talk: 0, nod: 0, shake: 0, munch: 0, bow: 0, bowTo: 0, pleased: 0, pleasedTo: 0, bring: 0, meal: null, hold: 0, wave: 0, waveTo: 0, squeeze: 0, squeezeTo: 0, asleep: 0, blink: 0, next: 1 + Math.random() * 4, sq: 0, sv: 0, lx: 0, lz: 0, vx: 0, vz: 0, tx: 0, tz: 0, tvx: 0, tvz: 0, armL: 0, armR: 0, path: null, goal: null, air: null, side: null, clear: null, lookAt: null, onStep: null, onLand: null, glare: 0, sweep: 6 });
    this.gaze = { yaw: 0, pitch: 0 }; this.p0 = new V3(); this.vel = new V3(); const D = this.D = BUILD[this.little ? 'kid' : 'big'], s = D.size; this.feet = D.legs.map((x, i) => ({ i, at: [0, 0.5, 0.06, 0.56][i], x: x * s, z: 0, p: new V3(), a: new V3(), t: 1, h: 0 }));
  }
  async load() {
    this.look = await plush(this.kid); this.art = new THREE.Group(); this.art.add(this.look.G); this.art.scale.setScalar(this.D.size); this.root.add(this.art); this.body = this.art; this.sitZ = 0; this.root.traverse((o) => { if (o.isMesh) o.userData.keep = true; }); this.place(this.root.position.clone(), this.heading); this.update(1 / 60); return this;
  }
  /** a face, for as long as asked */
  face(mood, s = 1) { this.mood = mood; this.moodT = s; }

  // ---------------------------------------------------------------- where he is
  _home(f, ahead = 0) { const c = Math.cos(this.heading), n = Math.sin(this.heading), w = 1 + 0.10 * this.kneel, x = f.x * w, z = f.z * w, p = this.root.position; return new V3(p.x + x * c + z * n + this.dir_.x * ahead, p.y, p.z - x * n + z * c + this.dir_.z * ahead); }
  place(p, yaw) { this.dir_ ||= new V3(0, 0, 1); this.root.position.copy(p); this.p0.copy(p); this.vel.set(0, 0, 0); this.heading = this.turnTo = yaw; this.v = this.stride = this.sv = this.vx = this.vz = 0; this.path = this.air = this.goal = this.side = null; for (const f of this.feet) { f.p.copy(this._home(f)); f.t = 1; f.h = 0; } this.root.rotation.y = yaw; }
  walk(pts, { speed = 0.6, yaw = null, clear = null, side = null } = {}) { return new Promise((res) => { this._res?.(); this.goal = null; this.path = pts.map((p) => p.clone()); this.speed = speed; this.endYaw = yaw; this.clear = clear; this.side = side; this._res = res; }); }
  turn(yaw) { this.turnTo = yaw; return new Promise((r) => { this._turned = r; }); }
  sit(on = true) { this.kneelTo = on ? 1 : 0; if (this.kneel === this.kneelTo) return Promise.resolve(); return new Promise((r) => { this._knelt = r; }); }
  /** a hop, to there: down first, then up and over, and flat when he lands */
  jump(to, { h = 0.10, dur = null, yaw = null, wait = 0.13 } = {}) { this._res?.(); this._res = null; this.path = this.goal = null; this.kneelTo = this.kneel = 0; const a = this.root.position.clone(), top = Math.max(a.y, to.y) + h; return new Promise((res) => { this.air?.res?.(); this.air = { a, b: to.clone(), top, t: -wait, w: wait, dur: dur ?? 0.24 + 0.30 * Math.sqrt(Math.abs(to.y - a.y) + h * 1.6 + 0.15 * a.distanceTo(to)), yaw, res }; if (yaw != null) this.turnTo = yaw; else if (Math.hypot(to.x - a.x, to.z - a.z) > 0.05) this.turnTo = Math.atan2(to.x - a.x, to.z - a.z); }); }
  /** a push, from anybody */
  bump(k = 1) { this.sv -= 2.2 * k; }

  update(dt) {
    dt = Math.min(dt, 0.05); this.t += dt; const { root, D, feet, t, little: L } = this, G = L ? 0.24 : 1; if (!this.look) return; for (const k of ['nod', 'shake', 'munch']) this[k] = Math.max(0, this[k] - dt); this.bow = damp(this.bow, this.bowTo, 5, dt); this.pleased = damp(this.pleased, this.pleasedTo, 5, dt); this.hold = damp(this.hold, this.meal ? 1 : 0, 6, dt); this.wave = damp(this.wave, this.waveTo, 7, dt); this.squeeze = damp(this.squeeze, this.squeezeTo, 8, dt);
    // ---- where to
    let go = 0; const air = this.air, list = this.path || (this.goal && [this.goal]); if (air) {
      air.t += dt; if (air.t >= 0) { const k = Math.min(1, air.t / air.dur), { a, b, top } = air, up = top - a.y, dn = top - b.y, kt = Math.sqrt(up) / (Math.sqrt(up) + Math.sqrt(dn) + 1e-6); root.position.lerpVectors(a, b, k); root.position.y = k < kt ? top - up * (1 - k / kt) ** 2 : top - dn * ((k - kt) / (1 - kt)) ** 2; if (k >= 1) { root.position.copy(b); this.air = null; this.sv -= L ? 5.2 : 3.6; this.phase = 0; for (const f of feet) { f.p.copy(this._home(f)); f.t = 1; } this.onLand?.(1); air.res?.(); } }
    } else if (list?.length) {
      let to = list[0]; const d = new V3().subVectors(to, root.position).setY(0); let l = d.length(); while (this.path && l < (L ? 0.04 : 0.09) && list.length > 1) { list.shift(); to = list[0]; d.subVectors(to, root.position).setY(0); l = d.length(); }
      if (l < (this.path ? 0.012 : 0.02)) { if (this.path) { this.path = null; this.side = null; if (this.endYaw != null) this.turnTo = this.endYaw; const r = this._res; this._res = null; r?.(); } }
      else { const want = Math.atan2(d.x, d.z), off = Math.abs(wrap(want - this.heading)), ok = !this.clear || !this.path || this.clear(); if (this.side != null) this.turnTo = want + this.side; else if (l > 0.03) this.turnTo = want; const face = this.side != null ? 1 : 1 - S(off, 0.5, 1.6) * 0.92; go = ok ? (this.path ? this.speed * Math.min(1, l / (0.16 * G + 0.02) + 0.22) : clamp((l - 0.015) * 4.6, 0, this.fast || 1.5)) * face : 0; this.held = !ok; this.v = damp(this.v, go, L ? 11 : 6, dt); d.normalize(); this.dir_.copy(d); root.position.addScaledVector(d, Math.min(l, this.v * dt)); if (this.path || Math.abs(to.y - root.position.y) < 0.05) root.position.y = damp(root.position.y, to.y, 9, dt); }
    } if (!go) this.v = damp(this.v, 0, 10, dt);
    { const off = wrap(this.turnTo - this.heading); this.spin = damp(this.spin || 0, clamp(off * (L ? 9 : 4.5), L ? -9 : -2.4, L ? 9 : 2.4), 10, dt); this.heading += this.spin * dt; root.rotation.y = this.heading; if (Math.abs(off) < 0.06 && this._turned) { const r = this._turned; this._turned = null; r(); } }
    if (this.kneel !== this.kneelTo) { const was = this.kneel; this.kneel = this.kneelTo > was ? Math.min(1, was + dt / 0.55) : Math.max(0, was - dt / 0.5); if (this.kneel === 1) { this.sv -= 2.6; this.onLand?.(0.5); } if (this.kneel === this.kneelTo) { const r = this._knelt; this._knelt = null; r?.(); } } const u = this.kneel * this.kneel * (3 - 2 * this.kneel);
    // ---- four feet, two and two; quick when the legs are short
    this.stride = damp(this.stride, Math.min(1, this.v / (L ? 0.35 : 0.45)), 9, dt); const hz = L ? 3.2 + 4.2 * Math.min(1.3, this.v) : 1.25 + 1.9 * this.v, sw = 0.46, tol = 0.10 * G, late = feet.some((f) => f.t < 1 || f.p.distanceTo(this._home(f)) > tol * 0.5); if (this.v > 0.03 || Math.abs(this.spin) > 0.15 || late) this.phase += dt * hz; const lead = this.v * (1 - sw) / hz * 0.5;
    if (!air && u < 0.05) for (const f of feet) {
      const x = fr(this.phase - f.at); if (x < sw * 0.6 && f.t >= 1 && f.p.distanceTo(this._home(f, lead)) > tol * 0.28) { f.t = 0; f.a.copy(f.p); }
      if (f.t < 1) { f.t = Math.min(1, f.t + dt * hz / sw); const b = this._home(f, lead + this.v * (1 - f.t) * sw / hz), k = S(f.t, 0.05, 0.92); f.p.lerpVectors(f.a, b, k); f.h = Math.sin(f.t * Math.PI) * (0.045 * G + 0.12 * Math.min(0.25 * (L ? 0.4 : 1), f.a.distanceTo(b))); if (f.t >= 1) { f.h = 0; this.sv -= (L ? 0.5 : 0.42) * this.stride; this.onStep?.(f, 0.4 + 0.6 * this.stride); } }
    } else for (const f of feet) { f.t = 1; f.h = 0; f.p.copy(this._home(f)); }
    // ---- how tall he is just now
    { const v3 = new V3().subVectors(root.position, this.p0).divideScalar(Math.max(dt, 1e-4)); this.p0.copy(root.position); this.acc = new V3().subVectors(v3, this.vel).divideScalar(Math.max(dt, 1e-3)); this.vel.lerp(v3, 1 - Math.exp(-14 * dt)); }
    let st = 0.010 * Math.sin(t * (this.asleep ? 1.1 : 1.9)) * (this.asleep ? 2.4 : 1) + 0.05 * this.pleased * Math.sin(t * 9) + (this.talk ? 0.018 * Math.sin(t * 15) * (0.6 + 0.4 * Math.sin(t * 3.7)) : 0) + (this.munch ? 0.055 * Math.sin(t * 13) : 0) - 0.05 * this.asleep + 0.05 * this.squeeze; if (air) st += air.t < 0 ? -0.24 * (1 - S(-air.t / air.w, 0, 1)) : clamp(this.vel.y * (L ? 0.10 : 0.07), -0.10, 0.18); if (this.nod) st -= 0.06 * Math.sin(this.nod * 16);
    { const K = L ? 420 : 210, C = L ? 17 : 12; for (let i = 0; i < 2; i++) { this.sv += (K * (st - this.sq) - C * this.sv) * dt / 2; this.sq = clamp(this.sq + this.sv * dt / 2, -0.26, 0.24); } }
    // ---- and which way he leans: behind when he starts, on when he stops
    { const c = Math.cos(-this.heading), n = Math.sin(-this.heading), ax = this.acc.x * c + this.acc.z * n, az = -this.acc.x * n + this.acc.z * c, sway = Math.sin(this.phase * Math.PI * 2) * this.stride, tx = clamp(-az * 0.020, -0.16, 0.16) + 0.05 * this.stride * (this.side == null ? 1 : 0), tz = clamp(ax * 0.020, -0.16, 0.16) + sway * (L ? 0.11 : 0.055) + (this.shake ? 0.14 * Math.sin(t * 22) * Math.min(1, this.shake * 2) : 0) + (this.side != null ? 0.05 * this.stride : 0), K = L ? 260 : 120, C = L ? 14 : 9; this.vx += (K * (tx - this.lx) - C * this.vx) * dt; this.lx = clamp(this.lx + this.vx * dt, -0.4, 0.4); this.vz += (K * (tz - this.lz) - C * this.vz) * dt; this.lz = clamp(this.lz + this.vz * dt, -0.4, 0.4); }
    // ---- what he looks at: a cushion turns as a whole, a little, and the squares of his eyes slide the rest
    { let yaw = 0.16 * Math.sin(t * 0.43 + 1) + 0.08 * Math.sin(t * 1.07), pitch = 0.03 * Math.sin(t * 0.6); const w = !this.asleep && this.lookAt?.(); if (w) { const c = Math.cos(-this.heading), n = Math.sin(-this.heading), x = w.x - root.position.x, z = w.z - root.position.z, lx = x * c + z * n, lz = -x * n + z * c; yaw = Math.atan2(lx, lz); pitch = -Math.atan2(w.y - root.position.y - D.eye * D.size, Math.hypot(lx, lz)); if (Math.abs(yaw) > 0.85 && !list && !air && u < 0.5 && !this.still) this.turnTo = this.heading + yaw * 0.9; } this.gaze.yaw = damp(this.gaze.yaw, clamp(yaw, -0.75, 0.75), L ? 9 : 5, dt); this.gaze.pitch = damp(this.gaze.pitch, clamp(pitch, -0.55, 0.45), L ? 9 : 5, dt); }
    const { yaw: gy, pitch: gp } = this.gaze, U = this.look.U, P = U.uPose.value, G_ = this.art; G_.scale.set(D.size * (1 - 0.090 * this.squeeze), D.size, D.size * (1 + 0.06 * this.squeeze)); G_.position.set(0, (L ? 0.004 : 0.008) * Math.abs(Math.sin(this.phase * Math.PI * 2)) * this.stride - D.drop * D.size * u, 0);
    P.set(this.lz + 0.10 * this.asleep, gy * 0.42, this.lx + gp * (L ? 0.42 : 0.20) + 0.30 * this.bow + 0.12 * this.asleep, 1 + this.sq);
    // ---- legs: each turned about where it stands, so that the foot stays there
    const inv = q(Y, -this.heading), p = new V3(), M = new THREE.Matrix4(), T = new THREE.Matrix4(); for (const f of feet) {
      const x = D.legs[f.i]; p.subVectors(f.p, root.position).applyQuaternion(inv); p.y += f.h - G_.position.y * (1 - u); p.divideScalar(D.size); if (air) { const k = air.t < 0 ? 0 : clamp(this.vel.y * 0.25, -0.5, 0.7); p.set(x * (1 + 0.06 * Math.abs(k)), air.t < 0 ? 0 : 0.02, -0.16 * k * (f.i % 2 ? 1 : 0.6)); }
      if (u > 0) { const a = -1.25 * u + (this.asleep ? 0 : 0.10 * Math.sin(t * 2.1 + f.i * 2.1) * u * (L ? 1 : 0.3)); M.makeTranslation(lerp(p.x, x, u), lerp(p.y, 0, u) + D.hip, lerp(p.z, 0.10, u)).multiply(T.makeRotationX(a)).multiply(new THREE.Matrix4().makeTranslation(-x, -D.hip, 0)); }
      else { const d = new V3(p.x - x, p.y - D.hip, p.z).normalize(); M.makeRotationFromQuaternion(new Q4().setFromUnitVectors(DOWN, d)); M.setPosition(p); M.multiply(T.makeTranslation(-x, 0, 0)); } U.uLeg.value[f.i].copy(M);
    }
    // ---- arms
    { const h = this.hold, k = 1 - Math.exp(-(L ? 18 : 13) * dt); for (const [i, n] of [[0, 'armL'], [1, 'armR']]) { const x = i ? 1 : -1, w = this.wave * (i ? 1 : this.both ? 1 : 0), to = -w * (1.05 + 0.34 * Math.sin(t * 12 + i * 1.6)) - (air && air.t > 0 ? 0.95 : 0) * (1 - h) - 0.5 * clamp(-this.sq * 4, -0.4, 1) + 0.10 * Math.sin(t * 1.4 + i) + 0.22 * this.stride * Math.sin(this.phase * Math.PI * 2 + i * Math.PI) - 0.10 * h - (this.squeeze ? 0.25 * this.squeeze : 0); this[n] += (to * (1 - 0.8 * h) - this[n]) * k; const up = this[n], r = Math.max(0, -up), F = h * (L ? 1.10 : 1.45), [ax, ay] = D.arm; U.uArm.value[i].makeTranslation(x * (ax + (L ? 0.085 * r : 0) - (L ? 0.02 : 0.07) * h), ay + (L ? 0.10 * r : 0) + (L ? -0.04 : 0.03) * h + 0.07 * this.bring * h, (L ? 0.02 : 0.24) * h).multiply(M.makeRotationFromEuler(new THREE.Euler(0, -x * F, -up * x))).multiply(T.makeTranslation(-x * ax, -ay, 0)); } }
    // ---- a face of nine squares a side
    this.next -= dt; if (this.next < 0) { this.blink = 0.12; this.next = Math.random() < 0.2 ? 0.24 : 1.6 + Math.random() * 4; } this.blink = Math.max(0, this.blink - dt); this.moodT = Math.max(0, (this.moodT || 0) - dt); { const m = this.asleep > 0.5 ? 'blink' : this.moodT ? this.mood : this.munch || this.pleased > 0.5 ? 'happy' : this.meal && this.bring > 0.5 || air && air.t > 0 ? 'wide' : this.squeeze > 0.5 ? 'dizzy' : 'open', e = this.blink && (m === 'open' || m === 'wide') ? 'blink' : m; U.uEyes.value.set(...EYES[e]); if (['happy', 'blink', 'dizzy'].includes(e)) U.uGaze.value.multiplyScalar(0.7); else U.uGaze.value.set(clamp(gy * 0.075, -0.045, 0.045), clamp(-gp * 0.07, -0.032, 0.032)); }
    // ---- what stands on his head does not stretch, and does not stand very firmly either
    { this.tvx += (180 * (this.sv * 0.016 - this.lx * 0.3 - this.tx) - 9 * this.tvx) * dt; this.tx = clamp(this.tx + this.tvx * dt, -0.24, 0.24); this.tvz += (180 * (-this.lz * 0.5 - this.tz) - 9 * this.tvz) * dt; this.tz = clamp(this.tz + this.tvz * dt, -0.20, 0.20); const { top, face, crown, lens } = this.look; this._stick(top, crown); top.position.y += Math.max(0, this.tx) * 0.12 + (this.tip || 0) * 0.10; top.quaternion.multiply(eul(this.tx - (this.tip || 0) * 0.35, 0, this.tz)); if (lens) { this._stick(face, 0, 0.78); this.sweep -= dt; if (this.sweep < -0.7) this.sweep = 5 + Math.random() * 6; lens.uSweep.value = this.sweep < 0 ? -1.1 - this.sweep / 0.7 * 2.2 : -0.22; this.glare = Math.max(0, this.glare - dt * 0.9); lens.uFlash.value = Math.min(1, this.glare * 1.7); } }
    if (this.meal) { const m = this.meal; m.k = damp(m.k, this.bring || 0, 6, dt); if (m.on) m.up = Math.min(1, m.up + dt / 0.7); if (m.obj?.parent && m.on) { const f = this.food(); m.obj.position.copy(f.pos); m.obj.quaternion.copy(f.quat); } }
  }
  /** where a point of the soft body is just now, the way the shader bends it */
  _bent(v, hh = null) { const P = this.look.U.uPose.value, h = hh ?? clamp(v.y / this.look.tall, 0, 1.15), r = q(X, P.z * h).multiply(q(Y, P.y * h)).multiply(new Q4().setFromAxisAngle(new V3(0, 0, 1), P.x * h)); v.y *= P.w; v.x /= Math.sqrt(P.w); v.z /= Math.sqrt(P.w); return { v: v.applyQuaternion(r), r }; }
  _stick(g, y, hh = null) { const b = this._bent(new V3(0, y, 0), hh); g.position.copy(b.v); g.quaternion.copy(b.r); if (hh) { const w = this.look.U.uPose.value.w; g.scale.set(1 / Math.sqrt(w), w, 1 / Math.sqrt(w)); } }

  // ---------------------------------------------------------------- eating
  reach() {}
  take(obj, r) { this.meal = { obj, r, k: 0, up: 0, from: obj.getWorldPosition(new V3()), turned: obj.getWorldQuaternion(new Q4()) }; this.bring = 0; }
  lift() { this.meal.on = true; this.bump(0.6); }
  letGo() { const m = this.meal; this.meal = null; this.bring = 0; return m?.obj; }
  /** a point in metres, from where he stands */
  at(x, y, z) { return this.root.localToWorld(new V3(x, y, z)); }
  /** a point of his body, in his own units */
  spot(x, y, z) { this.root.updateMatrixWorld(true); return this.art.localToWorld(this._bent(new V3(x, y, z)).v); }
  /** the top of what he wears; somebody may be sitting there */
  crownAt(y = 0) { this.root.updateMatrixWorld(true); return this.look.top.localToWorld(new V3(0, y, 0)); }
  /** its -z side is the side he bites */
  food() { const m = this.meal, k = S(m?.k ?? 0, 0, 1), s = this.D.size, r = (m?.r ?? 0.04) / s, L = this.little, a = this.spot(0, L ? 0.36 : 0.53, (L ? 0.31 : 0.36) + r * 0.86), b = this.spot(0, L ? 0.44 : 0.60, (L ? 0.29 : 0.30) + r * 0.82), p = a.lerp(b, k), rot = q(Y, this.heading).multiply(q(X, -0.06 - 0.30 * k)); if (m && m.up < 1) { const e = S(m.up, 0, 1); p.lerpVectors(m.from, p, e); p.y += 0.05 * Math.sin(e * Math.PI); rot.slerpQuaternions(m.turned, rot.clone(), e); } return { pos: p, quat: rot }; }
  mouth(out = 0) { return this.spot(0, this.D.mouth[0], this.D.mouth[1] + out / this.D.size); }
  helmet() { return this.at(0, this.D.eye * this.D.size - this.D.drop * this.D.size * this.kneel, 0.05); }
  dispose() { this.look?.dispose(); this.root.removeFromParent(); }
}
