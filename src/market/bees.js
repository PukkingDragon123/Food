import * as THREE from 'three';
import { loadGLTF, loadTex } from '../core/assets.js';

/**
 * Kuma's bees. Each one knows where it is going: a cell in the comb, the rim of a pot, a jar on the counter, the top of
 * his hat; it lands, walks about, washes, and goes on. A few carry pails. Now and then one comes to see who you are.
 * tools/make_bee.py (what they carry: tools/blender/build_bee.py); they fly +X up the street's own coordinates (metres, Y up), forward is -Z of the model.
 */
const V3 = THREE.Vector3, Q4 = THREE.Quaternion, M4 = THREE.Matrix4, rand = (a, b) => a + Math.random() * (b - a), damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt)), UP = new V3(0, 1, 0), pick = (l) => l[Math.floor(Math.random() * l.length)];
const N = 56, A = new V3(), B = new V3(), C = new V3(), Q = new Q4(), P = new Q4(), M = new M4(), ONE = new V3(1, 1, 1), X = new V3(1, 0, 0), Z = new V3(0, 0, 1);

/** the turn that puts `up` up and `fwd` (-Z) as near to where it wants to look as that allows */
const frame = (out, fwd, up) => { B.copy(up).normalize(); A.copy(fwd).addScaledVector(B, -fwd.dot(B)); if (A.lengthSq() < 1e-6) A.set(B.y, -B.x, B.z); A.normalize(); C.crossVectors(A, B); return out.setFromRotationMatrix(M.makeBasis(C, B, A.negate())); };

/** A real bee's fur and skin (tools/make_bee.py). _paint: a colour of its own over the photograph, whose light and dark stay. */
export function beeSkin() {
  const pic = (n, srgb = true) => { const t = loadTex(`/assets/bee/${n}.webp`, { srgb }); t.flipY = false; return t; }, warm = (sh, k = 1) => { sh.fragmentShader = sh.fragmentShader.replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>\n { float r_ = 1. - abs(dot(normal, normalize(vViewPosition))); totalEmissiveRadiance += diffuseColor.rgb * (vec3(.17, .12, .075) + vec3(.75, .46, .22) * r_ * r_ * r_ * ${k.toFixed(2)}); }`); };
  const body = new THREE.MeshStandardMaterial({ map: pic('body_c'), normalMap: pic('body_n', false), roughness: 0.62, metalness: 0, envMapIntensity: 0.9 });
  body.onBeforeCompile = (sh) => { sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\n attribute vec4 _paint; varying vec4 vPaint;').replace('#include <begin_vertex>', '#include <begin_vertex>\n vPaint = vec4(pow(_paint.rgb, vec3(2.2)), pow(_paint.a, 2.2));'); sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\n varying vec4 vPaint;').replace('#include <map_fragment>', '#include <map_fragment>\n { float l_ = dot(diffuseColor.rgb, vec3(.3, .6, .1)); diffuseColor.rgb = mix(diffuseColor.rgb, vPaint.rgb * clamp(.62 + l_ * 5.5, .5, 1.5), vPaint.a); }'); warm(sh, 0.6); }; body.customProgramCacheKey = () => 'beebody';
  const bits = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.72, metalness: 0, envMapIntensity: 0.8, side: THREE.DoubleSide }); bits.onBeforeCompile = (sh) => warm(sh, 1); bits.customProgramCacheKey = () => 'beebits';
  const felt = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 0, envMapIntensity: 0.9 }); felt.onBeforeCompile = (sh) => warm(sh, 0.8); felt.customProgramCacheKey = () => 'beefelt';
  // a wing is a window: mostly you see what is behind it, and a little of every colour when it turns
  const wing = new THREE.MeshStandardMaterial({ map: pic('wing'), transparent: true, depthWrite: false, side: THREE.DoubleSide, roughness: 0.42, metalness: 0, envMapIntensity: 0.45 });
  wing.onBeforeCompile = (sh) => { sh.fragmentShader = sh.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n { float c_ = abs(dot(normal, normalize(vViewPosition))); vec3 f_ = .5 + .5 * cos(6.2832 * (c_ * 1.6 + vMapUv.x * .9 + vMapUv.y * 1.4 + vec3(0., .33, .67))); totalEmissiveRadiance += diffuseColor.rgb * .20 + f_ * vec3(.075, .06, .07) * (1. - c_ * .6) * diffuseColor.r; diffuseColor.a = clamp(diffuseColor.a + (1. - c_) * .12 * step(.01, diffuseColor.a), 0., 1.); }'); }; wing.customProgramCacheKey = () => 'beewing';
  return { body, bits, felt, wing };
}

export class Bees {
  /** cells: places on the comb [x, y, z]; rims: over the pots; keeper: whose hat it is */
  constructor(scene, { cells, rims, jars, keeper, room }) { Object.assign(this, { scene, cells, rims, jars, keeper, room }); this.list = []; this.t = 0; this.next = 7; this.guest = null; }

  async load() {
    const [g, real] = await Promise.all([loadGLTF('/assets/models/bee.glb'), loadGLTF('/assets/models/bee_body.glb')]), geo = {}; for (const q of [g, real]) { q.scene.updateMatrixWorld(true); q.scene.traverse((o) => { if (o.isMesh) geo[o.name] = o.geometry; }); } this.geo = geo;
    const M = beeSkin(), inst = (name, m) => { const o = new THREE.InstancedMesh(geo[name], m, N); o.instanceMatrix.setUsage(THREE.DynamicDrawUsage); o.frustumCulled = false; o.raycast = () => {}; o.name = name; this.scene.add(o); return o; };
    this.body = inst('Body', M.body); this.bits = inst('Bits', M.bits); this.fur = inst('Fur', M.bits); this.wings = [inst('WingL', M.wing), inst('WingR', M.wing)]; this.pail = inst('Bee_Pail', M.felt); this.pail.count = 0; for (const w of this.wings) w.renderOrder = 4;
    this.shoulder = [new V3(-0.36, 0.33, -0.40), new V3(0.36, 0.33, -0.40)];
    // the top of his hat, and a few places on its slope
    this.hat = []; const G = []; this.keeper.root.traverse((o) => { if (o.isMesh && o.geometry.attributes.position && /Cloth|Hat|Kasa/i.test(o.name)) G.push(o.geometry); }); let top = null;
    for (const q of G) { const p = q.attributes.position, n = q.attributes.normal; for (let i = 0; i < p.count; i++) { if (!top || p.getY(i) > top.p.y) top = { p: new V3().fromBufferAttribute(p, i), n: new V3(0, 1, 0) }; } if (top) for (let i = 0, k = 0; i < p.count && k < 40; i += 7) if (p.getY(i) > top.p.y - 0.13 && n.getY(i) > 0.5) { this.hat.push({ p: new V3().fromBufferAttribute(p, i), n: new V3().fromBufferAttribute(n, i) }); k++; } }
    if (top) this.hat.unshift(top);
    const carry = 6; for (let i = 0; i < N; i++) { const b = { i, pos: this._somewhere(new V3()), vel: new V3(), q: new Q4(), face: new V3(rand(-1, 1), 0, rand(-1, 1)).normalize(), size: rand(0.0160, 0.0200), phase: Math.random() * 9, seed: Math.random() * 100, load: i < carry, bank: 0, beat: 1 }; this.list.push(b); this._go(b); if (i >= carry && Math.random() < 0.55 && b.goal.sit) { this._at(b, b.pos); this._sit(b); } }
    this.pail.count = carry; this.update(0.016, new V3(0, -9, 0), false); return this;
  }

  _somewhere(v) { const [a, b] = this.room; return v.set(rand(a.x, b.x), rand(a.y, b.y), rand(a.z, b.z)); }
  /** what next? */
  _go(b) {
    b.sit = false; b.wait = 0; const r = Math.random();
    if (b.load) { b.to = !b.to; const p = b.to ? pick(this.rims) : pick(this.cells); b.goal = { p: new V3(...p), n: b.to ? UP : X.clone().negate(), sit: false, off: b.to ? 0.17 : 0.10, stay: rand(1.0, 2.2) }; return; }
    if (r < 0.50) b.goal = { p: new V3(...pick(this.cells)), n: new V3(-1, 0.05, 0), sit: true, stay: rand(3, 12) };
    else if (r < 0.62) b.goal = { p: new V3(...pick(this.rims)), n: UP, sit: true, stay: rand(3, 8) };
    else if (r < 0.70 && this.hat.length && !this.list.some((o) => o !== b && o.goal?.hat && o.goal.at === undefined)) { const h = pick(this.hat.slice(0, 1 + Math.floor(Math.random() * this.hat.length))); b.goal = { hat: h, p: new V3(), n: UP, sit: true, stay: rand(6, 16) }; }
    else if (r < 0.78 && this.jars.length) b.goal = { p: new V3(...pick(this.jars)), n: UP, sit: true, stay: rand(3, 7) };
    else b.goal = { p: this._somewhere(new V3()), n: UP, sit: false, off: 0, stay: rand(0.1, 1.2) };
  }
  /** the place itself, now (his hat goes where his head goes) */
  _at(b, out) {
    const g = b.goal; if (!g.hat) return out.copy(g.p); const k = this.keeper, H = k.U.uHead.value, a = H.length(), neck = k.U.uNeck.value; out.copy(g.hat.p).sub(neck); g.n = g.hat.n.clone(); if (a > 1e-4) { Q.setFromAxisAngle(A.copy(H).divideScalar(a), a); out.applyQuaternion(Q); g.n.applyQuaternion(Q); } out.add(neck); g.n.applyQuaternion(k.root.quaternion); return k.root.localToWorld(out);
  }
  _sit(b) { b.sit = true; b.wait = b.goal.stay; b.vel.set(0, 0, 0); b.walk = new V3(); b.stepT = rand(0.3, 1.5); b.step = 0; b.turn = 0; }

  /** somebody new at the counter: one of them comes over */
  visit(cam) {
    const near = this.list.filter((b) => !b.load && !b.sit).sort((p, q) => p.pos.distanceToSquared(cam.position) - q.pos.distanceToSquared(cam.position))[0]; if (!near) return; const s = Math.random() < 0.5 ? -1 : 1;
    near.goal = { you: cam, side: s * rand(0.10, 0.17), p: new V3(), n: UP, sit: false, off: 0, stay: rand(2.4, 3.6) }; near.wait = 0; this.guest = near; this.said = false;
  }

  /** eye: where you are; here: whether you are in the street at all */
  update(dt, eye, here, cam) {
    this.t += dt; const t = this.t, hx = this.keeper.root.position; dt = Math.min(dt, 0.05);
    if (here && cam) { this.next -= dt; if (this.next < 0) { this.next = rand(15, 28); if (Math.hypot(eye.x - hx.x, eye.z - hx.z) < 2.9) this.visit(cam); } }
    this.eye = eye; this.hairy = 0;                                              // one cannot see hairs from across the street
    for (const b of this.list) {
      const g = b.goal, s = b.seed, at = this._at(b, new V3());
      if (g.you) { const f = g.you.getWorldDirection(new V3()), r = new V3().crossVectors(f, UP).normalize(); at.copy(g.you.position).addScaledVector(f, 0.56).addScaledVector(r, g.side); at.y += 0.015; }
      if (b.sit) {
        // walking about on it: a few steps, a stop, a turn
        b.stepT -= dt; if (b.stepT < 0) { b.step = b.step ? 0 : 1; b.stepT = b.step ? rand(0.3, 1.1) : rand(0.5, 2.4); b.turn = rand(-2.2, 2.2); }
        if (b.step) { P.setFromAxisAngle(g.n, b.turn * dt); b.face.applyQuaternion(P); B.copy(b.face).addScaledVector(g.n, -b.face.dot(g.n)).normalize(); b.walk.addScaledVector(B, 0.024 * dt); if (b.walk.length() > (g.hat ? 0.012 : 0.034)) { b.walk.setLength(g.hat ? 0.012 : 0.034); b.face.addScaledVector(b.walk, -9 * dt); } }
        b.pos.copy(at).add(b.walk).addScaledVector(g.n, b.size * 0.72); frame(Q, b.face, g.n); b.q.slerp(Q, 1 - Math.exp(-9 * dt)); b.beat = damp(b.beat, 0, 9, dt); b.wait -= dt; if (b.wait < 0) { b.vel.copy(g.n).multiplyScalar(0.28); this._go(b); }
      } else {
        const goal = A.copy(at); let d = goal.distanceTo(b.pos); if (g.sit) { if (d > 0.13) goal.addScaledVector(g.n, 0.12); } else goal.addScaledVector(g.n, g.off || 0);
        const want = new V3().subVectors(goal, b.pos); d = want.length(); const fast = (g.you ? 0.75 : 0.5 + 0.35 * Math.sin(s)) * (b.load ? 0.7 : 1), sp = Math.min(fast, d * (g.sit && d < 0.13 ? 2.4 : 2.9) + 0.03); want.multiplyScalar(sp / Math.max(d, 1e-4));
        const w = Math.min(1, d * 3 + (g.sit ? 0 : 0.16)) * 0.26; want.x += w * (Math.sin(t * 2.3 + s) + Math.sin(t * 5.1 + s * 3) * 0.6); want.y += w * (Math.sin(t * 3.1 + s * 2) * 0.7 + Math.sin(t * 6.7 + s) * 0.35); want.z += w * (Math.cos(t * 2.7 + s * 1.7) + Math.sin(t * 4.3 + s * 5) * 0.6);
        // not through him, not into your face, not into the comb
        if (!g.hat) { const top = b.pos.y > 1.38, r = top ? 0.40 : 0.47, dx = b.pos.x - hx.x, dz = b.pos.z - hx.z, h = Math.hypot(dx, dz) || 1; if (h < r && b.pos.y < 2.02) { want.x += dx / h * (r - h) * 7; want.z += dz / h * (r - h) * 7; } }
        if (here) { B.subVectors(b.pos, eye); const e = B.length(); const r = g.you ? 0.42 : 0.62; if (e < r) want.addScaledVector(B, (r - e) * 6 / Math.max(e, 0.05)); }
        if (d > 0.16 && b.pos.x > this.room[1].x) want.x -= (b.pos.x - this.room[1].x) * 6;
        const vx = b.vel.x, vz = b.vel.z; b.vel.lerp(want, 1 - Math.exp(-(g.sit && d < 0.13 ? 7 : 3.4) * dt)); b.pos.addScaledVector(b.vel, dt); b.beat = damp(b.beat, 1, 14, dt);
        const v = Math.hypot(b.vel.x, b.vel.z); if (g.you && d < 0.3) { B.subVectors(g.you.position, b.pos); b.face.lerp(B.normalize(), 1 - Math.exp(-5 * dt)); } else if (v > 0.05) b.face.lerp(B.set(b.vel.x / v, THREE.MathUtils.clamp(b.vel.y * 0.4, -0.3, 0.3), b.vel.z / v), 1 - Math.exp(-4.5 * dt)); if (b.face.lengthSq() < 0.01) b.face.set(1, 0, 0.1);
        b.bank = damp(b.bank, THREE.MathUtils.clamp(((b.vel.x - vx) * b.face.z - (b.vel.z - vz) * b.face.x) / Math.max(dt, 1e-3) * 0.22, -0.55, 0.55), 5, dt); frame(Q, b.face, UP); Q.multiply(P.setFromAxisAngle(Z, b.bank + (g.you ? Math.sin(t * 2.6) * 0.30 : 0))).multiply(P.setFromAxisAngle(X, 0.16)); b.q.slerp(Q, 1 - Math.exp(-10 * dt));
        if (g.sit) { if (this._at(b, B).distanceTo(b.pos) < 0.022) this._sit(b); } else if (d < 0.11 || b.wait) { if (g.you && !this.said) { this.said = true; this.onvisit?.(b); } b.wait += dt; if (b.wait > g.stay) { if (g.you) { this.guest = null; b.vel.y += 0.2; } this._go(b); } }
      }
      b.phase += dt * (150 + 20 * Math.sin(s)); this._draw(b);
    }
    this.fur.count = this.hairy; for (const m of [this.body, this.bits, this.fur, ...this.wings, this.pail]) m.instanceMatrix.needsUpdate = true;
  }

  _draw(b) {
    const S = B.setScalar(b.size), p = b.pos; this.body.setMatrixAt(b.i, M.compose(p, b.q, S)); this.bits.setMatrixAt(b.i, M); if (p.distanceToSquared(this.eye || p) < 4) this.fur.setMatrixAt(this.hairy++, M); const root = M.clone(), k = b.beat, fl = Math.sin(b.phase) * 1.0 * k + 0.12 + 0.10 * (1 - k);
    for (const s of [0, 1]) { const e = s ? 1 : -1; Q.setFromAxisAngle(UP, e * (-0.05 - 1.24 * (1 - k))); P.setFromAxisAngle(Z, e * fl); Q.multiply(P); this.wings[s].setMatrixAt(b.i, M.compose(this.shoulder[s], Q, ONE).premultiply(root)); }
    if (b.load) { const t = this.t + b.seed; P.setFromEuler(new THREE.Euler(b.vel.z * 0.9 + Math.sin(t * 3.1) * 0.10, b.seed, -b.vel.x * 0.9 + Math.cos(t * 2.7) * 0.10)); A.copy(p); A.y -= b.size * 0.95; this.pail.setMatrixAt(b.i, M.compose(A, P, S.setScalar(b.size * 1.5))); }
  }
  show(on) { for (const m of [this.body, this.bits, this.fur, ...this.wings, this.pail]) m.visible = on; }
}
