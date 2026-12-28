import * as THREE from 'three';
import { loadGLTF } from '../core/assets.js';
import { V3, Q4, clamp, lerp, S, damp, wrap, X, Y, q, eul, turn } from './knight.js';

/**
 * Biscuit. There is not much left of him, and all of it is dog. Every bone is stiff and turns where it met the next one
 * (tools/make_bones.py found the places); at rest none of them is turned, so here a bone's turn is simply its turn.
 * Nothing is played back: four paws are put down one after the other and stay where they were put, the legs reach for them,
 * and the rest follows. y up, z the way he faces, x his left.
 */
const NK = [0, 1, 2, 3, 4, 5, 6].map((k) => 'n' + k), LU = ['l4', 'l3', 'l2', 'l1', 'l0'], TL = [0, 1, 2, 3, 4, 5, 6].map((k) => 't' + k), I4 = new Q4(), fr = (x) => x - Math.floor(x);

export class Hound {
  constructor(engine) {
    this.engine = engine; this.root = new THREE.Group(); this.root.name = 'Hound'; this.t = 0; this.heading = this.turnTo = 0; this.v = 0; this.stride = 0; this.phase = 0; this.sit = this.sitTo = 0; this.wag = this.wagTo = 0.25; this.w = 0; this.jaw = this.jawTo = 0; this.pant = 0; this.dip = this.dipTo = 0; this.tilt = this.tiltTo = 0; this.shake = 0; this.nod = 0; this.up = 0.35; this.gaze = { yaw: 0, pitch: 0 }; this.lookAt = null; this.blink = 0; this.next = 2; this.swing = { a: 0, v: 0 }; this.floor = null; this.onStep = this.onRattle = null; this.path = null; this.clear = null;
  }
  async load() {
    const g = this.body = (await loadGLTF('/assets/models/dog.glb')).scene; this.root.add(g); this.B = {}; g.traverse((o) => { if (o.isBone) this.B[o.name] = o; }); g.updateMatrixWorld(true); const inv = g.matrixWorld.clone().invert(); this.J = {}; this.R = {}; this.P = {}; this.par = {};
    for (const k in this.B) { this.J[k] = this.B[k].getWorldPosition(new V3()).applyMatrix4(inv); this.R[k] = new Q4(); this.P[k] = new V3(); this.par[k] = this.B[k].parent?.isBone ? this.B[k].parent.name : null; }
    g.traverse((o) => { if (!o.isMesh) return; o.castShadow = o.receiveShadow = true; o.frustumCulled = false; o.userData.cloth = true; o.raycast = () => {}; const m = o.material; m.envMapIntensity = 0.9; if (m.name === 'EYE') { m.roughness = 0.82; m.envMapIntensity = 0.25; o.castShadow = false; } });
    this.feet = [['L', 1, 1, 0.25], ['R', -1, 1, 0.75], ['L', 1, 0, 0], ['R', -1, 0, 0.5]].map(([s, gg, front, at]) => ({ s, g: gg, front, at, toe: (front ? 'toe' : 'toeb') + s, p: new V3(), a: new V3(), yaw: 0, ya: 0, t: 1, h: 0, lift: 0 })); this.place(new V3(), 0); this.update(1 / 60); return this;
  }

  // ---------------------------------------------------------------- where he is
  _home(f, ahead = 0) { const j = this.J[f.toe], u = this.sit, c = Math.cos(this.heading), n = Math.sin(this.heading), x = lerp(j.x, f.front ? j.x * 0.86 : f.g * 0.108, u), z = lerp(j.z, f.front ? 0.135 : -0.085, u) + ahead; return new V3(this.root.position.x + x * c + z * n, 0, this.root.position.z - x * n + z * c); }
  _y(p) { return this.floor ? this.floor(p) : this.root.position.y; }
  place(p, yaw, sit = 0) { this.root.position.copy(p); this.heading = this.turnTo = yaw; this.v = this.stride = 0; this.sit = this.sitTo = sit; this.path = this.track = null; this.ground = this._y(p); for (const f of this.feet) { f.p.copy(this._home(f)); f.p.y = this._y(f.p); f.yaw = yaw; f.t = 1; f.h = f.lift = 0; } }
  /** along these points at a trot. Resolves when he is there */
  walk(pts, { speed = 0.9, yaw = null, sit = false } = {}) { this._res?.(); return new Promise((res) => { this.sitTo = 0; this.track = null; this.path = pts.map((p) => p.clone()); this.speed = speed; this.endYaw = yaw; this._res = () => { this._res = null; if (sit) this.sitTo = 1; res(); }; }); }
  /** in somebody's steps: `at()` where they are now, `lag` how far behind */
  heel(at, lag = 0.85, speed = 0.95) { this.path = null; this._res?.(); this.sitTo = 0; this.track = { at, lag, speed, pts: [at().clone()] }; }
  /** all of it, from the nose to the tip of the tail */
  rattle(t = 1.1) { this.shake = t; this.onRattle?.(1); }
  bark() { this.nod = 0.22; this.jaw = 0.75; this.jawTo = 0; }

  update(dt) {
    dt = Math.min(dt, 0.05); this.t += dt; const { root, R, J, P, feet, t } = this; this.jaw = damp(this.jaw, Math.max(this.jawTo, this.pant * (0.20 + 0.10 * Math.sin(t * 15))), 13, dt); this.dip = damp(this.dip, this.dipTo, 5, dt); this.tilt = damp(this.tilt, this.tiltTo, 6, dt); this.wag = damp(this.wag, this.wagTo, 4, dt); this.shake = Math.max(0, this.shake - dt); this.nod = Math.max(0, this.nod - dt); this.w += dt * (7 + 9 * this.wag);
    // ---- where to
    if (this.track) { const T = this.track, n = T.at(), l = T.pts[T.pts.length - 1]; if (l.distanceTo(n) > 0.06) T.pts.push(n.clone()); let d = n.distanceTo(l); for (let i = T.pts.length - 1; i > 0; i--) d += T.pts[i].distanceTo(T.pts[i - 1]); d += T.pts[0].distanceTo(root.position); this.far = d - T.lag; }
    const list = this.path || this.track?.pts; let go = 0; if (list?.length && (this.path || this.far > (this.v > 0.05 ? 0.02 : 0.22))) {
      let to = list[0]; const d = new V3().subVectors(to, root.position).setY(0); let l = d.length(); while (l < (this.track ? 0.16 : 0.12) && list.length > 1) { list.shift(); to = list[0]; d.subVectors(to, root.position).setY(0); l = d.length(); }
      if (this.path && l < 0.02) { this.path = null; if (this.endYaw != null) this.turnTo = this.endYaw; this._res?.(); }
      else if (this.sit < 0.15) { const want = Math.atan2(d.x, d.z), off = Math.abs(wrap(want - this.heading)), ok = !this.clear || this.clear(); if (l > 0.08) this.turnTo = want; const sp = this.track ? clamp(this.far * 2.2, 0, this.track.speed) : this.speed; go = ok ? sp * (1 - S(off, 0.5, 1.6)) * Math.min(1, l / 0.18 + 0.2) : 0; this.v = damp(this.v, go, 6, dt); root.position.addScaledVector(d.normalize(), Math.min(l, this.v * dt)); }
    } if (!go) this.v = damp(this.v, 0, 9, dt);
    { const off = wrap(this.turnTo - this.heading); this.spin = damp(this.spin || 0, clamp(off * 5, -2.8, 2.8) * (1 - 0.9 * this.sit), 8, dt); this.heading += this.spin * dt; root.rotation.y = this.heading; }
    this.sit = this.sitTo > this.sit ? Math.min(1, this.sit + dt / 0.75) : Math.max(0, this.sit - dt / 0.6); const u = this.sit * this.sit * (3 - 2 * this.sit); this.stride = damp(this.stride, Math.min(1, this.v / 0.55), 7, dt);
    // ---- four paws, one after the other: near hind, near fore, far hind, far fore
    const late = feet.some((f) => f.t < 1 || f.p.clone().setY(0).distanceTo(this._home(f)) > 0.045), hz = 1.35 + 1.15 * Math.min(1.2, this.v), sw = lerp(0.40, 0.46, this.stride); if (this.v > 0.03 || Math.abs(this.spin) > 0.12 || late) this.phase += dt * hz; const lead = this.v * (1 - sw) / hz * 0.5;
    for (const f of feet) {
      const x = fr(this.phase - f.at), on = x < sw && (f.t < 1 || f.p.clone().setY(0).distanceTo(this._home(f, lead)) > 0.030); if (on && f.t >= 1 && x < 0.2) { f.t = 0; f.a.copy(f.p); f.ya = f.yaw; f.x0 = x; } if (f.t < 1) {
        f.t = Math.min(1, f.t + dt * hz / sw); const k = S(f.t, 0.06, 0.90), b = this._home(f, lead + this.v * (1 - f.t) * sw / hz), y = this._y(b); f.p.lerpVectors(f.a, b, k); f.p.y = lerp(f.a.y, y, S(f.t, 0.05, 0.6)); const far = Math.min(1, f.a.distanceTo(b) / 0.22), up = Math.abs(y - f.a.y); f.h = Math.sin(Math.min(1, f.t / 0.92) * Math.PI) * (0.018 + 0.030 * far + up * 0.55); f.lift = Math.sin(Math.min(1, f.t * 1.05) * Math.PI) * (0.35 + 0.65 * far); f.yaw = f.ya + wrap(this.heading - f.ya) * k; if (f.t >= 1) { f.h = f.lift = 0; this.onStep?.(f, 0.4 + 0.6 * far); }
      }
    }
    // ---- his weight, his back
    const gy = feet.map((f) => f.p.y), fy = (gy[0] + gy[1]) / 2, hy = (gy[2] + gy[3]) / 2; this.gf = damp(this.gf ?? fy, fy, 9, dt); this.gh = damp(this.gh ?? hy, hy, 9, dt); root.position.y = 0; const c1 = Math.cos(this.phase * Math.PI * 4), s1 = Math.sin(this.phase * Math.PI * 2), slope = Math.atan2(this.gf - this.gh, 0.46), shk = Math.min(1, this.shake * 3), rl = (o) => 0.30 * shk * Math.sin(t * 34 - o), br = Math.sin(t * 2.1), hap = this.wag * Math.sin(this.w);
    const pr = lerp(0.03 * this.stride * Math.sin(this.phase * Math.PI * 4 + 1) - slope, -0.84 - slope * 0.5, u); P.root.set(0.010 * s1 * this.stride, lerp(J.root.y - 0.010 * this.stride + 0.007 * c1 * this.stride, 0.128, u) + this.gh + 0.0015 * br, J.root.z + 0.045 * u); R.root.copy(eul(pr, 0.05 * s1 * this.stride + 0.10 * hap * (1 - u), 0.05 * s1 * this.stride + rl(2.2) * 0.8)); const cr = eul(pr * lerp(1, 0.80, u) + 0.02 * br * (1 - this.stride), -0.05 * s1 * this.stride - 0.04 * hap, -0.05 * s1 * this.stride + rl(1.1)); LU.forEach((k, i) => R[k].copy(R.root).slerp(cr, (i + 1) / 6)); R.chest.copy(cr);
    const at = (k) => { const p = this.par[k]; return P[k].subVectors(J[k], J[p]).applyQuaternion(R[p]).add(P[p]); }; [...LU, 'chest'].forEach(at);
    // ---- neck and head: he looks with all of it
    const G = this.gaze; { let yaw = 0.25 * Math.sin(t * 0.37) + 0.12 * Math.sin(t * 0.91), pitch = 0.05 + 0.05 * Math.sin(t * 0.6); const w = this.lookAt?.(); if (w) { const c = Math.cos(-this.heading), n = Math.sin(-this.heading), x = w.x - root.position.x, z = w.z - root.position.z, lx = x * c + z * n, lz = -x * n + z * c - 0.40; yaw = clamp(Math.atan2(lx, lz), -1.7, 1.7); pitch = clamp(-Math.atan2(w.y - (this.B.head.getWorldPosition(this._hw ||= new V3()).y), Math.hypot(lx, lz)), -0.95, 0.9); } G.yaw = damp(G.yaw, yaw, 5, dt); G.pitch = damp(G.pitch, pitch, 5, dt); }
    const nod = Math.sin(clamp(this.nod / 0.22, 0, 1) * Math.PI) * -0.30, bob = 0.05 * Math.sin(this.phase * Math.PI * 4 + 0.6) * this.stride, hd = eul(G.pitch * (1 - this.dip) + 0.55 * this.dip + nod + 0.12 + bob * 0.5, G.yaw, this.tilt + rl(0) * 1.3 + 0.03 * hap), nk = eul(G.pitch * 0.5 + 1.05 * this.dip + bob - 0.10 * u, G.yaw * 0.75, this.tilt * 0.4 + rl(0.5)); NK.forEach((k, i) => { R[k].copy(R.chest).slerp(nk, S((i + 1) / 7, 0, 1) * 0.92); at(k); }); R.head.copy(hd); at('head'); R.jaw.copy(hd).multiply(eul(this.jaw * 0.62)); at('jaw'); for (const k of ['eyeL', 'eyeR']) R[k].copy(hd);
    this.next -= dt; if (this.next < 0) { this.blink = 1; this.next = 1.5 + Math.random() * 4; } this.blink = Math.max(0, this.blink - dt / 0.17); const bl = 1 - 0.92 * Math.sin(this.blink * Math.PI); this.B.eyeL.scale.set(1.18, 1.18 * bl, 1.18); this.B.eyeR.scale.set(1.18, 1.18 * bl, 1.18);
    // ---- the collar slides a little, the tag hangs
    R.collar.copy(R.n3).slerp(R.n2, 0.5); at('collar'); { const W = this.swing, a = -this.v * 0.5 - this.spin * 0.2 + rl(0) * 2 + (this._pp || 0) - G.pitch; this._pp = G.pitch; W.v += (-90 * W.a - 5 * W.v + a * 30) * dt; W.a = clamp(W.a + W.v * dt, -0.9, 0.9); } R.tag.copy(eul(this.swing.a, G.yaw * 0.6, this.swing.a * 0.5)); at('tag'); P.tag.lerp(P.collar, 0.32);
    // ---- the tail says what the rest cannot
    { let r = R.root, p = P.root, pk = 'root'; const lift = (this.up + 0.55 * this.wag) * (1 - u) * 1.5 + u * 1.25, y0 = this.gh + 0.016; TL.forEach((k, i) => { at(k); const am = this.wag * (0.30 + 0.06 * i), yw = am * Math.sin(this.w - i * 0.42); R[k].copy(R[pk]).multiply(eul(i < 4 ? lift * [0.55, 0.25, 0.12, 0.08][i] : lift * 0.03, 0, 0)).premultiply(q(Y, yw)); const n = TL[i + 1] || null, e = n ? J[n] : new V3(0, J.t6.y - 0.02, J.t6.z - 0.05); for (let m = 0; m < 6; m++) { const y = P[k].y + new V3().subVectors(e, J[k]).applyQuaternion(R[k]).y; if (y > y0) break; R[k].multiply(q(X, 0.16)); } pk = k; }); }
    // ---- legs
    const loc = (w) => { const c = Math.cos(-this.heading), n = Math.sin(-this.heading), x = w.x - root.position.x, z = w.z - root.position.z; return new V3(x * c + z * n, w.y, -x * n + z * c); }, two = (A, C, a, b, pole) => { const d = C.clone().sub(A), l = clamp(d.length(), Math.abs(a - b) + 0.004, a + b - 0.0008); d.normalize(); const e = A.clone().addScaledVector(d, l), c = (a * a - b * b + l * l) / (2 * l), h = Math.sqrt(Math.max(0, a * a - c * c)), n = pole.clone().addScaledVector(d, -pole.dot(d)).normalize(); return [A.clone().addScaledVector(d, c).addScaledVector(n, h), e]; };
    for (const f of feet) {
      const { s, g } = f, w = loc(f.p); w.y += f.h + J[f.toe].y; const yaw = q(Y, wrap(f.yaw - this.heading));
      if (f.front) {
        const sc = 'scap' + s, hu = 'hum' + s, ra = 'rad' + s, ca = 'can' + s; const reach = clamp((w.z - P.chest.z - 0.29) * 1.6, -0.5, 0.5) * (1 - u); at(sc); R[sc].copy(R.chest).multiply(q(X, -reach * 0.45 - 0.10 * u)); at(hu); const cq = yaw.clone().multiply(q(X, clamp(0.9 * f.lift + 0.25 * Math.max(0, -reach), 0, 1.3))), W = J[ca].clone().sub(J[f.toe]).applyQuaternion(cq).add(w); if (f.lift) W.y += 0.02 * f.lift; const [el, wr] = two(P[hu], W, J[hu].distanceTo(J[ra]), J[ra].distanceTo(J[ca]), new V3(g * 0.10, 0, -1));
        R[hu].copy(turn(J[ra].clone().sub(J[hu]), X, el.clone().sub(P[hu]), X)); R[ra].copy(turn(J[ca].clone().sub(J[ra]), X, wr.clone().sub(el), X)); P[ra].copy(el); P[ca].copy(wr); R[ca].copy(turn(J[f.toe].clone().sub(J[ca]), X, w.clone().sub(wr), new V3(1, 0, 0).applyQuaternion(yaw))); R[f.toe].copy(yaw).multiply(q(X, 0.75 * f.lift));
      } else {
        const fe = 'fem' + s, ti = 'tib' + s, me = 'met' + s; at(fe); const back = clamp((P[fe].z - w.z) * 2.2 - 0.15, -0.3, 0.9) * (1 - u), mq = yaw.clone().multiply(q(X, lerp(0.30 * back + 0.45 * f.lift, -1.36, u))), H = J[me].clone().sub(J[f.toe]).applyQuaternion(mq).add(w), [kn, hk] = two(P[fe], H, J[fe].distanceTo(J[ti]), J[ti].distanceTo(J[me]), new V3(g * lerp(0.12, 0.42, u), lerp(0, 0.7, u), 1));
        R[fe].copy(turn(J[ti].clone().sub(J[fe]), X, kn.clone().sub(P[fe]), X)); R[ti].copy(turn(J[me].clone().sub(J[ti]), X, hk.clone().sub(kn), X)); P[ti].copy(kn); P[me].copy(hk); R[me].copy(turn(J[f.toe].clone().sub(J[me]), X, w.clone().sub(hk), new V3(1, 0, 0).applyQuaternion(yaw))); R[f.toe].copy(yaw).multiply(q(X, 0.6 * f.lift));
      }
    }
    const inv = new Q4(); for (const k in this.B) { const p = this.par[k]; if (!p) { this.B[k].position.copy(P[k]); this.B[k].quaternion.copy(R[k]); } else this.B[k].quaternion.copy(inv.copy(R[p]).invert().multiply(R[k])); } { const g = this.B.tag; g.position.copy(P.tag).sub(P.collar).applyQuaternion(inv.copy(R.collar).invert()); }
  }
  /** a place on him, in the world */
  at(k, x = 0, y = 0, z = 0) { this.B[k].updateWorldMatrix(true, false); return this.B[k].localToWorld(new V3(x, y, z)); }
  /** between his teeth */
  mouth(out = 0) { return this.at('head', 0, -0.052 - 0.02 * this.jaw, 0.165 + out); }
  dispose() { this.root.removeFromParent(); }
}
