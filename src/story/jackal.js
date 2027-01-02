import * as THREE from 'three';
import { Knight, V3, Q4, clamp, lerp, S, damp, q, Y, X } from './knight.js';
import { misty } from './soldier.js';

/**
 * Anubis. He walks and kneels the way Sir Osric does (knight.js), barefoot and with very good posture. What is new: ears that hear things
 * before you do, a jaw, a tail he would rather not discuss, and eyes that are painted on the way they were painted on walls.
 * Made by tools/blender/build_anubis.py, build_anubis2.py and tools/make_anubis.py.
 */
const e3 = new THREE.Euler(), eul = (x, y = 0, z = 0) => new Q4().setFromEuler(e3.set(x, y, z, 'YXZ')), TAIL = [0, 1, 2, 3, 4, 5, 6];
// no light on them and none in them: gold leaf, a round of ink, and a lid
const EYE = /* glsl */`{ vec2 p = (vMapUv - .5) * 2., g = uGaze; float lid = 1.05 - 1.95 * uLid - .16 * p.x * p.x, low = -1.02 + 1.02 * uGlad + .30 * uGlad * (1. - p.x * p.x * 1.4); float w = fwidth(p.x) + fwidth(p.y) + .012, ink = 1. - smoothstep(-w, w, length((p - g) * vec2(1., .92)) - .53), ring = smoothstep(.10, .0, abs(length(p - g) - .74)); vec3 gold = mix(vec3(.60, .375, .085), vec3(.34, .185, .030), ring * .55) * (.94 + .12 * sin(atan(p.y - g.y, p.x - g.x) * 23.)); vec3 c = mix(gold, vec3(.010, .008, .009), ink), fur = vec3(.016, .014, .015); float shut = max(smoothstep(-w, w, p.y - lid), smoothstep(w, -w, p.y - low)); c *= 1. - .45 * smoothstep(.42, 0., lid - p.y); diffuseColor.rgb = mix(c, fur, shut); }`;

const CUP = [0.040, -0.022, 0.014, 0.42, 0.30];   // how his hands lie under it: aside, back, below, tilt, toe-in
export class Jackal extends Knight {
  constructor(engine) {
    super(engine); this.root.name = 'Anubis'; this.file = 'anubis'; this.size = 0.90; this.wide = 0.100; this.sole = { heel: -0.072, toe: 0.150, ankle: -0.036 }; this.palm = [0.022, -0.088, 0.010]; this.rest = [[0, -1, 0.10], [-1, 0, 0]];
    this.u = { uGaze: { value: new THREE.Vector2() }, uLid: { value: 0 }, uGlad: { value: 0 } }; this.blink = 0; this.next = 2; this.sleepy = this.sleepyTo = 0; this.ears = [1, -1].map((g) => ({ g, yaw: 0, pitch: 0, roll: 0, to: [0, 0, 0], t: 1 + g })); this.droop = this.droopTo = 0; this.hear = null; this.jaw = this.jawTo = 0; this.wag = this.wagTo = 0; this.tail = TAIL.map(() => ({ a: 0, b: 0, v: 0 })); this.gift = null; this.give = this.giveTo = 0; this.shy = [new V3(), new V3()]; this.shyTo = [new V3(), new V3()];
  }
  async load() { await super.load(); this.L.hip += 0.015; return this; }
  _dress(body) {
    body.traverse((o) => {
      if (!o.isMesh) return; o.castShadow = o.receiveShadow = true; o.frustumCulled = false; o.userData.cloth = true; o.raycast = () => {}; const m = o.material, n = m.name; m.envMapIntensity = n === 'GEAR' ? 1.1 : 0.85; if (n === 'GEAR') m.side = THREE.DoubleSide;
      if (n === 'EYES') { o.castShadow = o.receiveShadow = false; o.material = this._eyes(m); } else { if (n === 'HEAD' || n === 'BODY') this._coat(m); misty(o.material, 'anubis'); }
    });
  }
  /** black, but not a hole: short hair catches light along its edge */
  _coat(m) { m.onBeforeCompile = (sh) => { sh.fragmentShader = sh.fragmentShader.replace('#include <opaque_fragment>', `{ float f = pow(1. - saturate(dot(normalize(vViewPosition), normal)), 2.4); outgoingLight += f * (.25 + 2.2 * diffuseColor.rgb) * vec3(.115, .098, .088) * dot(irradiance, vec3(.33)) * .9; }\n#include <opaque_fragment>`); }; }
  _eyes() { const m = new THREE.MeshLambertMaterial({ map: blank(), color: 0xffffff }); m.name = 'EYES'; m.onBeforeCompile = (sh) => { Object.assign(sh.uniforms, this.u); sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\n uniform vec2 uGaze; uniform float uLid, uGlad;').replace('#include <color_fragment>', `#include <color_fragment>\n ${EYE}`); }; return misty(m, 'anubis'); }

  _home(g, ahead = 0, side = this.wide) { const p = super._home(g, ahead, side), s = this.shy[g > 0 ? 0 : 1]; return s.lengthSq() > 1e-8 ? p.add(s.clone().applyAxisAngle(Y, this.heading)) : p; }
  /** the foot that hides something: slid there along the floor, never lifted. `to`: his left, 0, ahead (null: back where it belongs) */
  slide(i, to) { this.shyTo[i].copy(to || new V3()); }
  /** both hands on a thing for the table: where the palms go, in the world */
  both(get, curl = 0.4) { for (const i of [0, 1]) this.reach(i, (me, h) => get(h.g, h), { speed: 3, curl }); }
  /** where an elbow wants to be: behind him and out of the way; in front of him, low, when his hands are at his mouth */
  elbow(g) { const n = this.near || 0, w = this.hands[g > 0 ? 0 : 1].w; return new V3(g * lerp(lerp(0.35, 0.62, w), 1.05, n), lerp(-0.55, -1, n), lerp(-0.75, 0.25, n)).applyQuaternion(this.R.chest); }
  _look(dt, pel) { this.near = damp(this.near || 0, this.meal?.k ?? 0, 9, dt); const G = super._look(dt, pel); G.pitch = clamp(G.pitch, -0.55, 0.62); return G; }

  _more(dt, P, R, at) {
    const t = this.t, u = this.kneel, G = this.gaze; for (const i of [0, 1]) { const s = this.shy[i], a = this.shyTo[i]; if (s.distanceToSquared(a) > 1e-9) { s.lerp(a, 1 - Math.exp(-dt * 3.2)); if (s.distanceToSquared(a) < 1e-7) s.copy(a); const f = this.feet[i]; if (f.t >= 1 && this.v < 0.05) f.p.copy(this._home(f.g)); } }
    this.give = damp(this.give, this.giveTo, 3.0, dt);
    // ---- eyes
    this.next -= dt; if (this.next < 0) { this.blink = 1; this.next = 2.4 + Math.random() * 4; } this.blink = Math.max(0, this.blink - dt / 0.22); this.sleepy = damp(this.sleepy, this.sleepyTo, 4, dt); this.u.uLid.value = Math.max(Math.sin(this.blink * Math.PI), this.sleepy); this.u.uGlad.value = damp(this.u.uGlad.value, this.pleased, 6, dt); this._e = (this._e ?? 0) - dt; if (this._e < 0) { this._e = 0.5 + Math.random() * 2.2; this._eye = [(Math.random() - 0.5) * 0.22, (Math.random() - 0.5) * 0.16]; } const g = this.u.uGaze.value, [ex, ey] = this._eye; g.x = damp(g.x, clamp(ex + this.spinEye(G.yaw), -0.34, 0.34), 16, dt); g.y = damp(g.y, clamp(ey - 0.25 * G.pitch, -0.28, 0.24), 16, dt);
    // ---- ears: each by itself, towards whatever made a noise
    this.droop = damp(this.droop, this.droopTo, 2.6, dt); const src = this.hear?.(); for (const e of this.ears) {
      e.t -= dt; if (src) { const c = Math.cos(-this.heading), n = Math.sin(-this.heading), x = src.x - this.root.position.x, z = src.z - this.root.position.z, a = Math.atan2(x * c + z * n, -x * n + z * c) - G.yaw; e.to = [clamp(Math.atan2(Math.sin(a), Math.cos(a)), -0.5, e.g > 0 ? 1.5 : 0.5), 0.10, 0]; if (e.g < 0) e.to[0] = clamp(Math.atan2(Math.sin(a), Math.cos(a)), -1.5, 0.5); } else if (e.t < 0) { e.t = 0.8 + Math.random() * 3.6; e.to = [e.g * (Math.random() * 0.75 - 0.12), (Math.random() - 0.4) * 0.12, e.g * (Math.random() * 0.10)]; }
      e.flick = Math.max(0, (e.flick || 0) - dt); const fl = e.flick > 0 ? Math.sin(e.flick * 46) * e.flick * 1.6 : 0; e.yaw = damp(e.yaw, e.to[0], 11, dt); e.pitch = damp(e.pitch, e.to[1], 9, dt); e.roll = damp(e.roll, e.to[2], 8, dt); const d = S(this.droop, 0, 1), glad = this.pleased * (1 - d);
      R['ear' + (e.g > 0 ? 'L' : 'R')].copy(R.head).multiply(eul(e.pitch - 0.30 * d - 0.16 * glad - 0.02 * Math.sin(t * 1.55), 0, -e.g * (0.98 * d + 0.10 * glad + 0.02 * this.jolt) + fl * 0.3)).multiply(q(Y, e.yaw * (1 - 0.6 * d)));
    }
    // ---- jaw
    this.jaw = damp(this.jaw, this.jawTo, 13, dt); const ch = this.munch > 0 ? (0.5 - 0.5 * Math.cos(t * 15.5)) * Math.min(1, this.munch * 3) * 0.17 : 0, tk = this.talk * (0.5 + 0.5 * Math.sin(t * 17)) * (0.6 + 0.4 * Math.sin(t * 5.3)) * 0.13; R.jaw.copy(R.head).multiply(eul(0.46 * this.jaw + ch + tk - 0.045));
    // ---- tail: it hangs, it follows, it lies down when he sits, and it tells everybody how he feels
    this.wag = damp(this.wag, this.wagTo, 3, dt); let p = P.tail0 = at('tail0', 'pelvis'); const J = this.J, sit = S(u, 0.45, 0.95), sw = Math.sin(t * (4 + 5 * this.wag)) * this.wag; const spin = this.spin || 0; for (const i of TAIL) {
      const a = J['tail' + i], b = J['tail' + (i + 1)] || this._tip || (this._tip = J.tail6.clone().multiplyScalar(2).sub(J.tail5)), rest = b.clone().sub(a), l = rest.length(), s = this.tail[i], k = i / 6; const want = 0.10 * Math.sin(t * 0.9 - i * 0.55) * (0.3 + k) + sw * (0.16 + 0.24 * k) * (1 + 0.6 * sit) - clamp(spin, -1.5, 1.5) * 0.14 * k - this.sway * 2.2 * k; s.v += ((want - s.a) * 90 - s.v * 11) * dt; s.a += s.v * dt;
      const d = rest.clone().normalize().applyQuaternion(R.pelvis); d.z -= 0.16 * this.stride * (0.4 + k); if (sit > 0) { const lie = new V3(Math.sin(0.25 + 1.5 * k) * 0.95 * k + 0.05, clamp(-(p.y - 0.03) / l * 0.9, -1.4, 0.1), -1 + 0.5 * k).normalize(); d.lerp(lie, sit); } d.normalize().applyQuaternion(sit > 0.5 ? q(Y, s.a * 1.2) : eul(0, s.a * 0.5, s.a)); const rad = 0.030 - 0.018 * S(k, 0.75, 1), floor = rad + (sit > 0 ? 0.075 * sit * (1 - S(-(p.z - P.pelvis.z), 0.26, 0.40)) * (i < 4 ? 1 : 0) : 0), y = p.y + d.y * l; if (y < floor) { const h = clamp((floor - p.y) / l, -0.95, 0.95), f = Math.hypot(d.x, d.z) || 1e-3, r = Math.sqrt(1 - h * h) / f; d.set(d.x * r, h, d.z * r); }
      R['tail' + i].setFromUnitVectors(rest.normalize(), d); p = p.clone().addScaledVector(d, l);
    }
  }
  spinEye(yaw) { return 0.10 * yaw; }
  sitFoot = null;
  /** hands on his thighs, like a statue of himself */
  lap(g, P, breath) { return new V3(g * 0.112, 0.305 + 0.003 * breath, P.pelvis.z + 0.215); }
  lapHand(g) { return [[-g * 0.05, -0.20, 0.97], [0, -0.98, -0.20]]; }

  food() {
    const k = this.meal?.k ?? 0, r = this.meal?.r ?? 0.04, a = new V3(0, 0.060, 0.330).add(this.chestAt), c = this.headAt.clone().add(new V3(0, -0.054, 0.160 + r / this.size - (this.meal?.in || 0)).applyQuaternion(this.R.head)), p = a.lerp(c, S(k, 0, 1)).multiplyScalar(this.size).applyAxisAngle(Y, this.heading).add(this.root.position), rot = q(Y, this.heading).multiply(q(X, -0.10).slerp(this.R.head, S(k, 0.2, 1))), m = this.meal; if (this.gift && this.give > 0.001) { const e = S(this.give, 0, 1), g = this.gift(); p.lerp(g, e); p.y += 0.05 * Math.sin(e * Math.PI); rot.slerp(q(Y, this.heading), e); } if (m && m.up < 1) { const e = S(m.up, 0, 1); p.lerpVectors(m.from, p, e); p.y += 0.05 * Math.sin(e * Math.PI); rot.slerpQuaternions(m.turned, rot.clone(), e); } return { pos: p, quat: rot };
  }
  /** hands stay on this side of a table top */
  /** he lifts it by its sides, and then it lies in both his hands, like something that was found in a tomb */
  take(obj, r) {
    super.take(obj, r); const m0 = this.meal, top = m0.from.y - 0.004; obj.updateMatrixWorld(true); const low = clamp(m0.from.y - new THREE.Box3().setFromObject(obj).min.y, 0.004, 0.08);
    for (const i of [0, 1]) {
      const h = this.hands[i], g = h.get; h.get = (me, w) => {
        const o = g(me, w), m = me.meal; if (!m) return o; const e = 1 - S(m.up, 0.15, 0.85), f = me.food(), side = new V3(w.g, 0, 0).applyAxisAngle(Y, me.heading), on = new V3(0, 0, 1).applyAxisAngle(Y, me.heading);
        if (e > 0) { o.p.y = Math.max(o.p.y, top + 0.030); o.p.addScaledVector(side, 0.012); }
        const c = f.pos.clone().addScaledVector(side, Math.max(CUP[0], r * 0.62)).addScaledVector(on, CUP[1]); c.y -= low + CUP[2]; o.p.lerp(c, 1 - e);
        o.palm = [lerp(-w.g * CUP[3], -w.g * 0.75, e), lerp(0.92, -0.10, e), lerp(-0.12, -0.35, e)]; o.fingers = [lerp(-w.g * CUP[4], -w.g * 0.36, e), lerp(0.10, -0.20, e), lerp(0.92, 0.87, e)]; return o;
      };
    }
  }
  mouth(out = 0) { const b = this.B.head; b.updateWorldMatrix(true, false); return b.localToWorld(new V3(0, -0.062, 0.200 + out / this.size)); }
  helmet() { const b = this.B.head; b.updateWorldMatrix(true, false); return b.localToWorld(new V3(0, 0.055, 0.06)); }
}
let _b = null; const blank = () => { if (_b) return _b; _b = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1); _b.needsUpdate = true; return _b; };
