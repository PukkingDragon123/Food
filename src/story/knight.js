import * as THREE from 'three';
import { loadGLTF } from '../core/assets.js';

/**
 * Sir Osric, in all of his armour. He was made by tools/make_knight.py, standing straight with every bone unrotated, so
 * here a bone's turn is simply its turn, measured in his own space (y up, z the way he faces, x his left).
 * Nothing is played back: his feet are put down in the room and stay there, his hands are sent to places, and every plate
 * between two limbs turns by its own share of the bend, as the armourer meant it to.
 */
const V3 = THREE.Vector3, Q4 = THREE.Quaternion, clamp = THREE.MathUtils.clamp, lerp = THREE.MathUtils.lerp, S = THREE.MathUtils.smoothstep, damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt)), wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const X = new V3(1, 0, 0), Y = new V3(0, 1, 0), Z = new V3(0, 0, 1), q = (ax, a) => new Q4().setFromAxisAngle(ax, a), eul = (x, y = 0, z = 0, o = 'YXZ') => new Q4().setFromEuler(new THREE.Euler(x, y, z, o));
export { V3, Q4, clamp, lerp, S, damp, wrap, X, Y, Z, q, eul };
/** the turn that brings two directions of the resting body onto two in the pose: `y` exactly, `x` as near as it can */
const basis = (y, x) => { const a = y.clone().normalize(), b = x.clone().addScaledVector(a, -x.dot(a)).normalize(), c = new V3().crossVectors(b, a); return new THREE.Matrix4().makeBasis(b, a, c); }, turn = (y0, x0, y1, x1) => new Q4().setFromRotationMatrix(basis(y1, x1).multiply(basis(y0, x0).transpose())); export { turn };

export class Knight {
  constructor(engine) {
    this.engine = engine; this.root = new THREE.Group(); this.root.name = 'Knight'; this.t = 0; this.heading = this.turnTo = 0; this.v = 0; this.stride = 0; this.phase = 0; this.kneel = 0; this.kneelTo = 0; this.visor = this.visorTo = 0; this.munch = 0; this.bow = this.bowTo = 0; this.nod = 0; this.shake = 0; this.pleased = this.pleasedTo = 0; this.talk = 0; this.settle = 0; this.jolt = 0;
    this.size = 0.925; this.wide = 0.105; this.sole = { heel: -0.075, toe: 0.145, ankle: -0.057 }; this.palm = [0.030, -0.105, 0.012]; this.rest = [[0, -1, 0.2], [-1, 0, 0]]; this.file = 'knight';
    this.look = new V3(0, 1.4, 3); this.lookAt = null; this.gaze = { yaw: 0, pitch: 0 }; this.hands = [1, -1].map((g) => ({ g, w: 0, to: 0, at: new V3(), rot: new Q4(), curl: 0.35, curlTo: 0.35, pinch: 0, get: null, p: new V3(), q: new Q4() })); this.onStep = this.onClank = null;
  }

  /** how a hand is held, for these hands: rest is where fingers and palm point in the model */
  hold(g, fingers, palm) { const [f, p] = this.rest; return turn(new V3(f[0] * g, f[1], f[2]), new V3(p[0] * g, p[1], p[2]), new V3(...fingers), new V3(...palm)); }

  async load() {
    const g = (await loadGLTF(`/assets/models/${this.file}.glb`)).scene, body = this.body = g.getObjectByName('Knight') || g; this.root.add(body); body.scale.setScalar(this.size); this.B = {}; body.traverse((o) => { if (o.isBone) this.B[o.name] = o; });
    this.J = {}; body.updateMatrixWorld(true); const inv = body.matrixWorld.clone().invert(); for (const k in this.B) this.J[k] = this.B[k].getWorldPosition(new V3()).applyMatrix4(inv);                 // every joint at rest, in his space
    this.R = {}; for (const k in this.B) this.R[k] = new Q4(); this.up = {}; for (const k in this.B) this.up[k] = this.B[k].parent?.isBone ? this.B[k].parent.name : null;
    for (const k of ['visor', 'tassetF', ...['cop', 'copin', 'cuff', 'cuffin', 'lame', 'knee', 'tasset', 'side'].flatMap((x) => [x + 'L', x + 'R'])]) { this.R[k] ??= new Q4(); this.J[k] ??= this.J.pelvis.clone(); }                 // somebody else may not have plates there
    this._dress(body); const J = this.J, d = (a, b) => J[a].distanceTo(J[b]); this.L = { arm: d('armL', 'foreL'), fore: d('foreL', 'handL'), thigh: d('thighL', 'calfL'), calf: d('calfL', 'footL'), ankle: J.footL.y, hip: J.thighL.y };
    this.feet = [1, -1].map((g_) => ({ g: g_, s: g_ > 0 ? 'L' : 'R', p: new V3(), yaw: 0, a: new V3(), b: new V3(), ya: 0, t: 1, h: 0, tilt: 0 })); this._kneels(); this.place(new V3(), 0); this.update(1 / 60); return this;
  }

  /** what he is made of */
  _dress(body) {
    const helm = this.J.head; body.traverse((o) => {
      if (!o.isMesh) return; o.castShadow = o.receiveShadow = true; o.frustumCulled = false; o.userData.cloth = true; o.raycast = () => {}; const m = o.material; m.envMapIntensity = m.name === 'metal' ? 1.15 : 1; if (m.name === 'cloth') m.side = THREE.DoubleSide;
      // it is dark in there. Nobody has seen his face, he included
      m.onBeforeCompile = (sh) => { sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\n varying vec3 vRest;').replace('#include <begin_vertex>', '#include <begin_vertex>\n vRest = (bindMatrix * vec4(position, 1.)).xyz;'); sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\n varying vec3 vRest; float DARK = 0.;').replace('#include <color_fragment>', `#include <color_fragment>
          { vec3 h = (vRest - vec3(0., ${(helm.y + 0.110).toFixed(4)}, ${(helm.z + 0.034).toFixed(4)})) / vec3(.086, .150, .106); DARK = max(smoothstep(1.02, .88, length(h)), gl_FrontFacing ? 0. : .80); diffuseColor.rgb *= 1. - .97 * DARK; }`).replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\n material.specularColor *= 1. - DARK; material.diffuseColor *= 1. - DARK;'); };
      m.customProgramCacheKey = () => 'knight' + m.name;
    });
  }

  // ---------------------------------------------------------------- where he stands
  _home(g, ahead = 0, side = this.wide) { const c = Math.cos(this.heading), n = Math.sin(this.heading), x = g * side; return new V3(this.root.position.x + x * c + ahead * n, this.root.position.y, this.root.position.z - x * n + ahead * c); }
  place(p, yaw) { this.root.position.copy(p); this.heading = this.turnTo = yaw; this.v = this.stride = 0; for (const f of this.feet) { f.p.copy(this._home(f.g)); f.yaw = yaw + f.g * 0.11; f.t = 1; f.h = f.tilt = 0; } this.path = null; }
  /** along these points (world) at an armoured stroll. `clear()` false: he waits. Resolves when he is there */
  walk(pts, { speed = 0.62, yaw = null, clear = null } = {}) { return new Promise((res) => { this.path = pts.map((p) => p.clone()); this.speed = speed; this.endYaw = yaw; this.clear = clear; this._res?.(); this._res = res; }); }
  turn(yaw) { this.turnTo = yaw; return new Promise((r) => { this._turned = r; }); }
  /** down on both knees, as one sits here (true), or up again */
  sit(on = true) { this.kneelTo = on ? 1 : 0; return new Promise((r) => { this._knelt = r; }); }
  /** a hand (0 his left, 1 his right) to a place: `get()` gives it each frame as { p: world point for the palm, fingers, palm } or null to let it hang */
  reach(i, get, { speed = 3.2, curl = null } = {}) { const h = this.hands[i]; if (get) h.get = get; h.to = get ? 1 : 0; h.speed = speed; if (curl != null) h.curlTo = curl; else if (!get) h.curlTo = 0.35; }

  // ---------------------------------------------------------------- kneeling, worked out once: which joint carries him, so nothing slides
  _legs(u) {                                                                                    // [thigh forward, knee bent, foot pointed] for right and left, and how far his back leans
const K = [[0, 0.06, 0.12, -0.06, 0.06, 0.12, -0.06, 0], [0.26, 0.02, 1.10, -0.55, 0.95, 1.12, -0.17, 0.20], [0.44, 0.05, 1.92, -0.66, 1.84, 1.80, 0.04, 0.13], [0.50, 0.05, 1.92, -0.66, 1.84, 1.80, 0.04, 0.10], [0.72, 0.04, 1.92, -0.66, 0.04, 1.92, -0.66, 0.12], [0.80, 0.10, 1.68, 1.15, 0.10, 1.68, 1.15, 0.10], [1, 1.38, 2.78, 1.42, 1.38, 2.78, 1.42, 0.03]]; let i = 0; while (i < K.length - 2 && u > K[i + 1][0]) i++;
    const a = K[i], b = K[i + 1], k = S(u, a[0], b[0]); return a.slice(1).map((x, j) => lerp(x, b[j + 1], k));
  }
  _kneels() {
    const { L, J } = this, chain = ([t, k]) => { const kn = new V3(0, -Math.cos(t), Math.sin(t)).multiplyScalar(L.thigh), c = t - k, an = kn.clone().add(new V3(0, -Math.cos(c), Math.sin(c)).multiplyScalar(L.calf)); return { kn, an, c }; }, N = 160; this.K = []; let z = 0, was = null;
    for (let i = 0; i <= N; i++) {
      const u = i / N, a = this._legs(u), r = chain(a), l = chain(a.slice(3)), toe = (o, p) => { const f = p - o.c, c = Math.cos(f), n = Math.sin(f); return o.an.y + Math.min(-L.ankle * c - 0.150 * n, -L.ankle * c + 0.075 * n, 0.050 * c, 0.050 * c - 0.130 * n); }, low = Math.min(r.kn.y - 0.068, l.kn.y - 0.068, toe(r, a[2]), toe(l, a[5]));
      const hold_ = u < 0.45 ? { k: 'l', p: l.an } : { k: 'r', p: r.kn }; if (was && was.k === hold_.k) z += was.z - hold_.p.z; was = { k: hold_.k, z: hold_.p.z }; this.K.push([-low, z]);
    }
    this.sitZ = this.K[N][1] * this.size; this.seat = this.K[N][0] * this.size; for (let i = 1; i < N; i++) this.K[i].s = (this.K[i - 1][0] + this.K[i][0] + this.K[i + 1][0]) / 3; for (let i = 1; i < N; i++) this.K[i][0] = this.K[i].s;
  }
  _down(u) { const x = clamp(u, 0, 1) * (this.K.length - 1), i = Math.min(this.K.length - 2, Math.floor(x)), f = x - i; return [lerp(this.K[i][0], this.K[i + 1][0], f), lerp(this.K[i][1], this.K[i + 1][1], f)]; }

  // ---------------------------------------------------------------- every frame
  update(dt) {
    dt = Math.min(dt, 0.05); this.t += dt; const { root, R, J, L, feet, t } = this, P = {}; this.visor = damp(this.visor, this.visorTo, 9, dt); this.bow = damp(this.bow, this.bowTo, 3.5, dt); this.pleased = damp(this.pleased, this.pleasedTo, 4, dt); this.munch = Math.max(0, this.munch - dt); this.nod = Math.max(0, this.nod - dt); this.shake = Math.max(0, this.shake - dt); this.jolt = damp(this.jolt, 0, 11, dt);
    // ---- where to
    let go = 0; if (this.path) {
      let to = this.path[0]; const d = new V3().subVectors(to, root.position).setY(0); let l = d.length(); while (l < 0.09 && this.path.length > 1) { this.path.shift(); to = this.path[0]; d.subVectors(to, root.position).setY(0); l = d.length(); }
      if (l < 0.012) { this.path = null; if (this.endYaw != null) this.turnTo = this.endYaw; const r = this._res; this._res = null; r?.(); }
      else { const want = Math.atan2(d.x, d.z), off = Math.abs(wrap(want - this.heading)), ok = !this.clear || this.clear(); if (l > 0.07) this.turnTo = want; go = ok ? this.speed * (1 - S(off, 0.30, 1.1)) * Math.min(1, l / 0.16 + 0.22) : 0; this.held = !ok; this.v = damp(this.v, go, 5, dt); root.position.addScaledVector(d.normalize(), Math.min(l, this.v * dt)); root.position.y = damp(root.position.y, to.y, 7, dt); }
    } else this.v = damp(this.v, 0, 8, dt);
    { const off = wrap(this.turnTo - this.heading); this.spin = damp(this.spin || 0, clamp(off * 4, -1.9, 1.9), 7, dt); this.heading += this.spin * dt; root.rotation.y = this.heading; if (Math.abs(off) < 0.05 && this._turned) { const r = this._turned; this._turned = null; r(); } }
    // ---- his feet: one at a time, and each stays where it was put
    if (this.kneel !== this.kneelTo) { this.kneel = this.kneelTo > this.kneel ? Math.min(1, this.kneel + dt / 3.0) : Math.max(0, this.kneel - dt / 3.2); for (const x of [0.44, 0.72, 0.97]) if ((this.kneel - x) * (this._k0 - x) < 0) { this.jolt = 1; this.onClank?.(x < 0.9 ? 1 : 0.7); } if (this.kneel === this.kneelTo) { const r = this._knelt; this._knelt = null; r?.(); } } this._k0 = this.kneel;
    const u = this.kneel, down = S(u, 0, 0.07), span = 0.50, time = 0.50, lead = Math.min(1, this.v / 0.4) * span * 0.42; this.stride = damp(this.stride, Math.min(1, this.v / 0.45), 6, dt);
    if (u <= 0) {
      if (feet.every((f) => f.t >= 1)) { let far = null, fd = 0; for (const f of feet) { const d = this._home(f.g, lead).distanceTo(f.p) + 0.16 * Math.abs(wrap(this.heading + f.g * 0.11 - f.yaw)) - (f === this._last ? 0.05 : 0); if (d > fd) { fd = d; far = f; } } if (far && fd > (this.v > 0.06 ? span * 0.62 : 0.045)) { this._last = far; far.t = 0; far.a.copy(far.p); far.ya = far.yaw; far.from = far.tilt; } }
      for (const f of feet) if (f.t < 1) { f.b.copy(this._home(f.g, lead + this.v * time * (1 - f.t) * 0.9)); const was = f.t; f.t = Math.min(1, f.t + dt / time); const k = S(f.t, 0.10, 0.84), far = f.a.distanceTo(f.b); f.p.lerpVectors(f.a, f.b, k); f.h = Math.sin(Math.min(1, f.t / 0.88) * Math.PI) * (0.030 + 0.075 * Math.min(1, far / 0.4)); f.tilt = lerp(f.from || 0, 0, S(f.t, 0.10, 0.5)) - 0.30 * Math.min(1, far / 0.35) * S(f.t, 0.45, 0.75) * (1 - S(f.t, 0.84, 1)); f.yaw = f.ya + wrap(this.heading + f.g * 0.11 - f.ya) * k; if (was < 0.86 && f.t >= 0.86) { this.phase++; this.jolt = 0.35 + 0.65 * Math.min(1, far / 0.4); this.onStep?.(f, this.jolt); } }
    } else for (const f of feet) { f.t = 1; f.h = 0; if (u > 0.95) { f.p.copy(this._home(f.g)); f.yaw = this.heading + f.g * 0.11; } }
    // ---- his weight: over the foot that carries it, a little low in the knees, and down with every step
    const sw = feet.find((f) => f.t < 1), over = sw ? -sw.g * Math.sin(Math.min(1, sw.t) * Math.PI) : 0; this.sway = damp(this.sway || 0, over * 0.034 * Math.min(1, 0.35 + this.stride), 7, dt); const breath = Math.sin(t * 1.55), a = this._legs(u), [ky, kz] = this._down(u), local = (w) => { const c = Math.cos(-this.heading), n = Math.sin(-this.heading), x = w.x - root.position.x, z = w.z - root.position.z; return new V3(x * c + z * n, w.y - root.position.y, -x * n + z * c).divideScalar(this.size); };
    const hy = L.hip - 0.020 - 0.026 * this.stride - 0.016 * this.jolt * (1 - down) + (sw ? 0.012 * Math.sin(sw.t * Math.PI) * this.stride : 0), pel = new V3(this.sway * (1 - down), lerp(hy, ky, down) + 0.003 * breath, J.pelvis.z + lerp(0, kz, down) + 0.02 * this.stride);
    const lean = lerp(0.045 * this.stride, a[6], down), rp = eul(lean * 0.35, sw ? sw.g * -0.05 * this.stride : 0, -this.sway * 0.9 * (1 - down)); R.pelvis.copy(rp); P.pelvis = pel; const at = (k, from) => P[from].clone().add(J[k].clone().sub(J[from]).applyQuaternion(R[from]));
    // ---- chest, neck, head
    const ch = Math.sin(t * 11.5) * Math.min(1, this.munch * 3), look = this._look(dt, pel); P.chest = at('chest', 'pelvis'); R.chest.copy(eul(lean * 0.65 + 0.012 * breath + this.bow * 0.55 + 0.020 * this.jolt + look.pitch * 0.10 - 0.03 * this.pleased, look.yaw * 0.22 + (sw ? sw.g * 0.07 * this.stride : 0), this.sway * 1.1 * (1 - down) + 0.05 * this.pleased * Math.sin(t * 2.0))).premultiply(new Q4());
    const nod = Math.sin(clamp(this.nod / 0.7, 0, 1) * Math.PI) * 0.20, no = Math.sin(this.shake * 13) * Math.min(1, this.shake * 2) * 0.24, tk = this.talk * 0.035 * Math.sin(t * 13) * (0.6 + 0.4 * Math.sin(t * 4.1)); P.neck = at('neck', 'chest'); R.neck.copy(R.chest).multiply(eul(look.pitch * 0.35 + this.bow * 0.12, look.yaw * 0.32)); P.head = at('head', 'neck'); R.head.copy(R.neck).multiply(eul(look.pitch * 0.55 + nod + tk + 0.030 * ch + this.bow * 0.10 - 0.05 * this.pleased, look.yaw * 0.46 + no, 0.012 * ch + 0.07 * this.pleased * Math.sin(t * 2.0 + 0.4)));
    R.visor.copy(R.head).multiply(this.hinge ? eul(0, this.hinge * this.visor) : eul(-0.30 * this.visor)); P.visor = at('visor', 'head'); this._more?.(dt, P, R, at);
    // ---- legs
    for (const [i, f] of feet.entries()) {
      const s = f.s, g = f.g, hip = P['thigh' + s] = at('thigh' + s, 'pelvis'); let kn, an, foot;
      { const behind = clamp((pel.z - local(f.p).z - 0.10) / 0.28, 0, 1); if (f.t >= 1 && u <= 0) f.tilt = damp(f.tilt, behind * 0.80 * this.stride, 14, dt); const p = local(f.p), yaw = wrap(f.yaw - this.heading); f.fz = p.z - pel.z; const roll = Math.max(0, f.tilt), piv = new V3(0, 0, roll > 0 ? this.sole.toe : this.sole.heel), fq = eul(f.tilt, yaw); an = new V3(0, L.ankle, this.sole.ankle).sub(piv).applyQuaternion(fq).add(piv.clone().applyQuaternion(eul(0, yaw))).add(p); an.y += f.h / this.size; foot = fq; if (u > 0 && this.sitFoot) foot = this.sitFoot(u, g, an, fq, pel); }
      const dir = new V3().subVectors(an, hip), len = clamp(dir.length(), 0.3, L.thigh + L.calf - 0.0015); dir.normalize(); if (dir.length() > 0) an = hip.clone().addScaledVector(dir, len); { const c = (L.thigh ** 2 - L.calf ** 2 + len * len) / (2 * len), h = Math.sqrt(Math.max(0, L.thigh ** 2 - c * c)), pole = new V3(g * 0.16, this.kneeUp || 0, 1); pole.addScaledVector(dir, -pole.dot(dir)).normalize(); kn = hip.clone().addScaledVector(dir, c).addScaledVector(pole, h); }
      P['calf' + s] = kn; let tq = turn(new V3().subVectors(J['calf' + s], J['thigh' + s]), X, kn.clone().sub(hip), new V3(1, 0, -g * 0.16)), cq = turn(new V3().subVectors(J['foot' + s], J['calf' + s]), X, an.clone().sub(kn), new V3(1, 0, -g * 0.16));
      if (down > 0 && !this.sitFoot) { const o = g > 0 ? 3 : 0, out = 0.17 * S(u, 0.3, 1) * g, t2 = eul(-a[o], out, 0), c2 = eul(-a[o] + a[o + 1], out + 0.05 * g * S(u, 0.5, 1), 0), f2 = c2.clone().multiply(eul(a[o + 2])); tq = tq.slerp(t2, down); cq = cq.slerp(c2, down); foot = foot.slerp(f2, down); }
      R['thigh' + s].copy(tq); R['calf' + s].copy(cq); R['foot' + s].copy(foot); R['knee' + s].copy(tq).slerp(cq, 0.6);
      const fwd = 2 * Math.atan2(-tq.x, tq.w); f.up = fwd; R['tasset' + s].copy(R.pelvis).multiply(eul(-Math.max(0, fwd - 0.10) * 0.80 - 0.02 * this.jolt, 0, g * 0.05 * S(fwd, 0.6, 1.4))); R['side' + s].copy(R.pelvis).multiply(eul(-Math.max(0, fwd) * 0.12, 0, g * 0.10 * S(fwd, 0.5, 1.3)));
    }
    { const m = Math.max(feet[0].up, feet[1].up), n = Math.min(feet[0].up, feet[1].up); R.tassetF.copy(R.pelvis).multiply(eul(-Math.max(0, m - 0.22) * 0.42 - Math.max(0, n - 0.22) * 0.36 - 0.03 * this.jolt, 0, 0)); }
    // ---- arms
    this.chestAt = P.chest; this.headAt = P.head; if (this.meal) { this.meal.k = damp(this.meal.k, this.bring || 0, 4.2, dt); if (this.meal.on) this.meal.up = Math.min(1, this.meal.up + dt / 1.1); if (this.meal.obj?.parent && this.meal.on) { const f = this.food(); this.meal.obj.position.copy(f.pos); this.meal.obj.quaternion.copy(f.quat); } }
    for (const [i, h] of this.hands.entries()) this._arm(i, h, P, at, dt, down, breath);
    // ---- and into the bones, parents first
    const inv = new Q4(); for (const k in this.B) { const p = this.up[k]; if (!R[k]) continue; if (k[0] === 'f' && k[1] >= '0' && k[1] <= '9') continue; if (!p) { this.B[k].quaternion.copy(R[k]); this.B[k].position.copy(P.pelvis); } else this.B[k].quaternion.copy(inv.copy(R[p]).invert().multiply(R[k])); }
  }

  /** his eyes are a slit, so he turns all of his head */
  _look(dt, pel) {
    const G = this.gaze; let w = this.lookAt ? this.lookAt() : null; let yaw = 0.10 * Math.sin(this.t * 0.31) + 0.06 * Math.sin(this.t * 0.83 + 1), pitch = 0.03 * Math.sin(this.t * 0.47); if (w) { const c = Math.cos(-this.heading), n = Math.sin(-this.heading), x = w.x - this.root.position.x, z = w.z - this.root.position.z, lx = x * c + z * n, lz = -x * n + z * c - pel.z * this.size, y = w.y - this.root.position.y - (pel.y + 0.76) * this.size; yaw = clamp(Math.atan2(lx, lz), -1.35, 1.35); pitch = clamp(-Math.atan2(y, Math.hypot(lx, lz)), -0.7, 0.85); }
    G.yaw = damp(G.yaw, yaw, 3.4, dt); G.pitch = damp(G.pitch, pitch, 3.8, dt); return G;
  }

  _arm(i, h, P, at, dt, down, breath) {
    const { R, J, L, t } = this, g = h.g, s = g > 0 ? 'L' : 'R', sh = P['arm' + s] = at('arm' + s, 'chest'); h.w = damp(h.w, h.to, h.speed || 3.2, dt); h.curl = damp(h.curl, h.curlTo, 7, dt); if (h.to === 0 && h.w < 0.004) h.w = 0;
    // hanging: elbows a little out because of the plates, swinging against the legs
    const lead = clamp((this.feet[i].fz ?? 0) / 0.30, -1, 1); h.swing = damp(h.swing || 0, 0.30 * lead * this.stride, 9, dt); const swing = h.swing, aq = R.chest.clone().multiply(eul(swing - 0.02 + 0.02 * breath, 0, g * (0.10 + 0.02 * this.stride))), fq = aq.clone().multiply(eul(-0.12 - 0.08 * this.stride - Math.max(0, -swing) * 0.55)), idle = sh.clone().add(J['fore' + s].clone().sub(J['arm' + s]).applyQuaternion(aq)); idle.add(J['hand' + s].clone().sub(J['fore' + s]).applyQuaternion(fq)); let hq = fq.clone(), p = idle;
    if (down > 0) { const k = S(this.kneel, 0.78, 1), lap = this.lap ? this.lap(g, P, breath) : new V3(g * 0.150, 0.345 + 0.003 * breath, P.pelvis.z + 0.300), l2 = this.lapHand ? this.hold(g, ...this.lapHand(g)) : this.hold(g, [-g * 0.38, -0.32, 0.86], [-g * 0.10, -0.95, -0.25]); const mid = S(this.kneel, 0.1, 0.4) * (1 - S(this.kneel, 0.75, 1)); p = idle.clone().lerp(lap, k); hq.slerp(l2, k); if (g > 0 && mid > 0 && !this.sitFoot) { const knee = new V3(0.10, 0.62, P.pelvis.z + 0.36); p.lerp(knee, mid * 0.8); hq.slerp(this.hold(1, [-0.3, -0.25, 0.9], [0, -1, -0.2]), mid * 0.8); } }        // on his thighs when he sits; on his own knee on the way
    if (h.w > 0 && h.get) { const o = h.to ? h.get(this, h) : null; if (o) { const w = o.p.clone().sub(this.root.position).applyQuaternion(q(Y, -this.heading)).divideScalar(this.size), wq = this.hold(g, o.fingers, o.palm); h.rot.copy(wq); const palm = new V3(-g * this.palm[0], this.palm[1], this.palm[2]).applyQuaternion(wq); h.at.copy(w).sub(palm); } const k = S(h.w, 0, 1), arc = Math.sin(k * Math.PI) * 0.05; p = p.clone().lerp(h.at, k); p.z += arc; hq = hq.slerp(h.rot, k); }
    const d = new V3().subVectors(p, sh), len = clamp(d.length(), 0.12, L.arm + L.fore - 0.002); d.normalize(); const wr = sh.clone().addScaledVector(d, len), c = (L.arm ** 2 - L.fore ** 2 + len * len) / (2 * len), hh = Math.sqrt(Math.max(0, L.arm ** 2 - c * c)), pole = this.elbow ? this.elbow(g) : new V3(g * lerp(0.35, 0.62, Math.max(h.w, down * 0.6)), -0.55, -0.75).applyQuaternion(R.chest); pole.addScaledVector(d, -pole.dot(d)).normalize(); const el = sh.clone().addScaledVector(d, c).addScaledVector(pole, hh), hinge = new V3().crossVectors(new V3().subVectors(wr, el), new V3().subVectors(el, sh)); if (hinge.length() < 1e-4) hinge.copy(X); hinge.normalize();
    R['arm' + s].copy(turn(new V3().subVectors(J['fore' + s], J['arm' + s]), X, new V3().subVectors(el, sh), hinge)); const f0 = turn(new V3().subVectors(J['hand' + s], J['fore' + s]), X, new V3().subVectors(wr, el), hinge);
    { const ax = new V3().subVectors(wr, el).normalize(), rel = hq.clone().multiply(f0.clone().invert()), tw = 2 * Math.atan2(rel.x * ax.x + rel.y * ax.y + rel.z * ax.z, rel.w); f0.premultiply(q(ax, wrap(tw) * 0.55)); }              // half of a hand's turning happens in the forearm
    R['fore' + s].copy(f0); R['hand' + s].copy(hq); P['hand' + s] = wr; h.p.copy(new V3(-g * this.palm[0], this.palm[1], this.palm[2]).applyQuaternion(hq).add(wr).multiplyScalar(this.size).applyQuaternion(q(Y, this.heading)).add(this.root.position)); h.q.copy(q(Y, this.heading)).multiply(hq);
    R['cop' + s].copy(R['arm' + s]).slerp(f0, 0.5); R['copin' + s].copy(R['arm' + s]).slerp(f0, 0.4); R['cuff' + s].copy(f0).slerp(hq, 0.26); R['cuffin' + s].copy(f0).slerp(hq, 0.5); R['lame' + s].copy(R.chest).slerp(R['arm' + s], 0.9);
    if (!this.B['f00' + s]) return;
    for (let j = 0; j < 4; j++) { const c_ = h.curl * (1 + 0.10 * (j - 1.5)) + 0.03 * Math.sin(t * 1.3 + j + i); this.B[`f${j}0${s}`].quaternion.copy(eul(0, 0, -g * c_ * 0.95)); this.B[`f${j}1${s}`].quaternion.copy(eul(0, 0, -g * c_ * 1.10)); this.B[`f${j}2${s}`].quaternion.copy(eul(0, 0, -g * c_ * 0.75)); }
    { const c_ = h.curl; this.B['f40' + s].quaternion.copy(eul(0.55 * c_, -g * 0.55 * c_, 0)); this.B['f41' + s].quaternion.copy(eul(0.35 * c_, -g * 0.45 * c_, 0)); this.B['f42' + s].quaternion.copy(eul(0.30 * c_, -g * 0.40 * c_, 0)); }
  }

  /** something round to eat, held in the tips of very large fingers: `r` its radius. `this.bring` 0: before his chest, 1: at the crack under the faceplate */
  take(obj, r) { this.meal = { obj, r, k: 0, up: 0, from: obj.getWorldPosition(new V3()), turned: obj.getWorldQuaternion(new Q4()) }; this.bring = 0; for (const i of [0, 1]) this.reach(i, (me, h) => { const f = me.food(), d = new V3(h.g, 0, 0).applyAxisAngle(Y, me.heading); return { p: f.pos.clone().addScaledVector(d, r + 0.068).add(new V3(0, -0.016, 0)), fingers: [-h.g * 0.86, 0.10, 0.42], palm: [0, 0.86, -0.45] }; }, { speed: 3.4, curl: 0.30 }); }
  /** it leaves the plate and is his */
  lift() { this.meal.on = true; }
  letGo() { const m = this.meal; this.meal = null; this.visorTo = 0; for (const i of [0, 1]) this.reach(i, null); return m?.obj; }
  /** where what he eats is, in the world: its -z side is the side he bites */
  food() { const k = this.meal?.k ?? 0, r = this.meal?.r ?? 0.04, at = this.chestAt, a = new V3(0, 0.125, 0.345), c = this.headAt.clone().add(new V3(0, -0.055, 0.118 + r * 0.55 / this.size).applyQuaternion(this.R.neck)); a.add(at); const p = a.lerp(c, S(k, 0, 1)).multiplyScalar(this.size).applyAxisAngle(Y, this.heading).add(this.root.position), rot = q(Y, this.heading).multiply(q(X, -0.10 - 0.42 * k)), m = this.meal; if (m && m.up < 1) { const e = S(m.up, 0, 1); p.lerpVectors(m.from, p, e); p.y += 0.05 * Math.sin(e * Math.PI); rot.slerpQuaternions(m.turned, rot.clone(), e); } return { pos: p, quat: rot }; }

  /** just in front of the crack under his faceplate, in the world */
  mouth(out = 0) { const b = this.B.head; b.updateWorldMatrix(true, false); return b.localToWorld(new V3(0, -0.010, 0.128 + out / this.size)); }
  helmet() { const b = this.B.head; b.updateWorldMatrix(true, false); return b.localToWorld(new V3(0, 0.11, 0.05)); }
  dispose() { this.root.removeFromParent(); }
}
