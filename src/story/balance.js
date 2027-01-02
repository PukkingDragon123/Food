import * as THREE from 'three';
import { loadGLTF, loadTex } from '../core/assets.js';

/**
 * What Anubis has with him: a brass balance that really swings, the feather, a scarab that knows the way, and sand.
 * Shapes by tools/blender/build_anubis3.py, the feather by tools/make_anubis_paper.py.
 */
const V3 = THREE.Vector3, Q4 = THREE.Quaternion, clamp = THREE.MathUtils.clamp, ARM = 0.1605, HOOK = -0.0075, PIVOT = 0.2635, DROP = 0.176, noop = () => {};
const UP = new V3(0, 1, 0), keep = (o) => { o.traverse((m) => { m.userData.keep = true; m.raycast = noop; if (m.isMesh) { m.castShadow = m.receiveShadow = true; m.userData.cloth = true; } }); return o; };
let _kit = null; const kit = () => (_kit ||= loadGLTF('/assets/models/anubis_kit.glb').then((g) => { const o = {}; g.scene.updateMatrixWorld(true); g.scene.traverse((m) => { if (/^(Scale|Scarab)/.test(m.name)) o[m.name] = m; }); return o; }));

export class Balance {
  async load() {
    const K = await kit(), g = this.root = new THREE.Group(); g.name = 'Prop_Balance'; const cp = (n) => { const o = K[n].clone(); o.position.set(0, 0, 0); return o; }; g.add(cp('Scale_Base')); this.beam = cp('Scale_Beam'); this.beam.position.y = PIVOT; g.add(this.beam);
    this.pans = [1, -1].map((s) => { const p = new THREE.Group(); p.add(cp('Scale_Pan')); p.children[0].rotation.y = s > 0 ? 0.5 : 2.6; g.add(p); return { s, g: p, a: 0, v: 0, b: 0, w: 0, x: 0, y: 0 }; }); this.th = 0; this.om = 0; this.to = 0; this.slow = 4.2; this.limp = 0.13; this.onTouch = null; this.was = new V3(); this.wv = new V3(); keep(g); this.update(1 / 60); return this;
  }
  /** the ring one carries it by */
  ring(out = new V3()) { return this.root.localToWorld(out.set(0, 0.2955, 0)); }
  /** the middle of a pan, in the world: 0 or 1 */
  pan(i, up = 0) { const p = this.pans[i].g; p.updateWorldMatrix(true, false); return p.localToWorld(new V3(0, -DROP - 0.0100 + up, 0)); }
  lay(i, o) { this.pans[i].g.attach(o); }
  /** the feather on its back across a pan, tip and quill over the rim. `f` is a child of whatever `o` is */
  bed(i, a = 2.75) { const y = new V3(Math.cos(a), 0.10, Math.sin(a)).normalize(), z = UP.clone().addScaledVector(y, -UP.dot(y)).normalize(), x = new V3().crossVectors(y, z); return { q: new Q4().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, z)), at: this.pan(i, 0.004).addScaledVector(y, -0.070) }; }
  /** somebody touched it: a push on the beam */
  push(k) { this.om += k; }
  update(dt) {
    const n = 2, h = Math.min(dt, 0.05) / n, V = this.root.position, acc = new V3().subVectors(V, this.was).divideScalar(Math.max(dt, 1e-3)); if (acc.length() > 4) acc.set(0, 0, 0); const jerk = acc.clone().sub(this.wv); this.was.copy(V); this.wv.copy(acc); const c = Math.cos(this.root.rotation.y), s_ = Math.sin(this.root.rotation.y), jx = clamp(jerk.x * c - jerk.z * s_, -0.5, 0.5), jz = clamp(jerk.x * s_ + jerk.z * c, -0.5, 0.5); this.om += jx * 0.25;
    for (let k = 0; k < n; k++) {
      this.om += ((this.to - this.th) * this.slow * this.slow - 2 * this.limp * this.slow * this.om) * h; this.th += this.om * h; const lim = 0.455; if (Math.abs(this.th) > lim) { const g = Math.sign(this.th); this.th = g * lim; if (this.om * g > 0.25) this.onTouch?.(Math.min(1, this.om * g / 2.5), g > 0 ? 1 : 0); this.om *= -0.28; }
      for (const p of this.pans) { const x = p.s * ARM * Math.cos(this.th) - HOOK * Math.sin(this.th), y = PIVOT + p.s * ARM * Math.sin(this.th) + HOOK * Math.cos(this.th), vy = (x - p.x) / h; p.v += (-p.a * 52 - p.v * 1.1) * h - (k ? 0 : jx * 4.5) - clamp(vy - (p.vx ?? vy), -0.2, 0.2) * 3; p.vx = vy; p.a += p.v * h; p.w += (-p.b * 52 - p.w * 1.1) * h + (k ? 0 : jz * 4.5); p.b += p.w * h; p.a = clamp(p.a, -0.5, 0.5); p.b = clamp(p.b, -0.5, 0.5); p.x = x; p.y = y; }
    }
    this.beam.rotation.z = this.th; for (const p of this.pans) { p.g.position.set(p.x, p.y, 0); p.g.rotation.set(p.b, 0, p.a); }
  }
}

/** the feather things are weighed against: a card with a bend in it. Its quill is at the origin, it points up */
export function plume() {
  const L = 0.150, W = L * 384 / 1024 * 1.02, g = new THREE.PlaneGeometry(W, L, 8, 20), p = g.attributes.position; g.translate(0, L / 2, 0); for (let i = 0; i < p.count; i++) { const x = p.getX(i), t = p.getY(i) / L; p.setZ(i, 0.020 * Math.sin(t * 2.0) * t + 0.030 * Math.max(0, t - 0.72) ** 1.5 * 4 - 9 * x * x); } g.computeVertexNormals();
  const tex = loadTex('/assets/anubis/feather.webp'); const m = new THREE.MeshStandardMaterial({ map: tex, alphaTest: 0.34, side: THREE.DoubleSide, roughness: 1, envMapIntensity: 1.3, emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: 0.20 }), o = new THREE.Mesh(g, m); o.customDepthMaterial = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map: tex, alphaTest: 0.34, side: THREE.DoubleSide }); o.name = 'Prop_Feather'; return keep(o);
}

/** blue glaze, gold legs. It walks by itself, three feet at a time */
export class Scarab {
  async load() { const K = await kit(), g = this.root = new THREE.Group(); g.name = 'Prop_Scarab'; const b = this.b = new THREE.Group(); g.add(b); for (const n of ['Scarab', 'Scarab_WingL', 'Scarab_WingR']) { const o = K[n].clone(); b.add(o); this[n.slice(7) || 'body'] = o; } this.legs = [0, 1, 2, 3, 4, 5].map((i) => { const o = K['Scarab_Leg' + i].clone(); b.add(o); return o; }); this.t = 0; this.go = 0; this.open = 0; this.tuck = 0; keep(g); g.scale.setScalar(1.15); this.pose(0); return this; }
  pose(dt) { this.t += dt * (this.go > 0.01 ? 22 * this.go : 0); this.legs.forEach((l, i) => { const s = i % 2 ? -1 : 1, a = this.t + ((i >> 1) + (i % 2)) % 2 * Math.PI; l.rotation.set(0, s * 0.42 * Math.sin(a) * this.go, s * (0.30 * Math.max(0, Math.cos(a)) * this.go + 0.55 * this.tuck)); }); this.b.position.y = 0.0006 * this.go * Math.abs(Math.sin(this.t)) - 0.0012 * this.tuck; for (const [o, s] of [[this.WingL, 1], [this.WingR, -1]]) { o.rotation.set(-0.20 * this.open, s * 0.95 * this.open, s * 0.55 * this.open); } }
}

/** It runs out of him, a little at a time. Grains fall, stay, and make heaps */
export class Sand {
  constructor(scene) {
    const N = this.N = 220, im = this.grains = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 0), new THREE.MeshStandardMaterial({ roughness: 1, flatShading: true }), N), c = new THREE.Color(); for (let i = 0; i < N; i++) im.setColorAt(i, c.setHSL(0.085 + 0.02 * Math.random(), 0.42, 0.36 + 0.22 * Math.random())); im.frustumCulled = false; im.name = 'Prop_Sand'; keep(im); im.castShadow = false; im.visible = false; scene.add(im); this.L = Array.from({ length: N }, () => ({ p: new V3(0, -9, 0), v: new V3(), f: 0, on: false, s: 0 })); this.i = 0; this.scene = scene; this.heaps = []; this.M = new THREE.Matrix4(); this.Q = new Q4(); this.C = new V3();
    const t = loadTex('/assets/anubis/sand.webp', { repeat: true }); this.mat = new THREE.MeshStandardMaterial({ map: t, roughness: 1, envMapIntensity: 0.9 });
    // its edge is single grains
    this.mat.onBeforeCompile = (sh) => { sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\n attribute float rim; varying float vRim; varying vec2 vG;').replace('#include <begin_vertex>', '#include <begin_vertex>\n vRim = rim; vG = (modelMatrix * vec4(position, 1.)).xz;'); sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\n varying float vRim; varying vec2 vG; float hg(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }').replace('#include <map_fragment>', '#include <map_fragment>\n { float e = smoothstep(.58, 1., vRim); if (e > .02 && mix(hg(floor(vG * 620.)), hg(floor(vG * 90.)), .35) < e * 1.02) discard; diffuseColor.rgb *= .86 + .28 * hg(floor(vG * 900.)); }'); };
  }
  drop(at, floor, n = 1, spread = 0.004) { this.grains.visible = true; for (let k = 0; k < n; k++) { const g = this.L[this.i++ % this.N]; g.p.copy(at).add(this.C.set((Math.random() - 0.5) * spread, Math.random() * 0.01, (Math.random() - 0.5) * spread)); g.v.set((Math.random() - 0.5) * 0.10, -0.1 * Math.random(), (Math.random() - 0.5) * 0.10); g.f = floor; g.on = true; g.s = 0.0006 + 0.0008 * Math.random(); } }
  /** a heap, as steep as sand can be and no steeper */
  heap(at, r = 0.045) {
    const g = new THREE.CircleGeometry(1, 40, 0), R = 12, A = 40, P = [0, 1, 0], U = [0.5, 0.5], I = [], M = [0]; const seed = Math.random() * 9; for (let j = 1; j <= R; j++) for (let i = 0; i < A; i++) { const a = i / A * Math.PI * 2, q = j / R, e = 1 + 0.10 * Math.sin(a * 2 + seed) + 0.06 * Math.sin(a * 3 + seed * 2) + 0.03 * Math.sin(a * 7 + seed), x = Math.cos(a) * q * e, z = Math.sin(a) * q * e, h = Math.sqrt((1 - q) ** 2 + 0.010) - 0.1 + 0.035 * Math.sin(x * 9 + seed) * Math.sin(z * 8) * (1 - q); P.push(x, Math.max(j === R ? -0.06 : 0.002, h), z); U.push(0.5 + x * 0.3, 0.5 + z * 0.3); M.push(q); } P[1] = 0.94; for (let i = 0; i < A; i++) I.push(0, 1 + (i + 1) % A, 1 + i); for (let j = 1; j < R; j++) for (let i = 0; i < A; i++) { const a = 1 + (j - 1) * A + i, b = 1 + (j - 1) * A + (i + 1) % A; I.push(a, b, a + A, b, b + A, a + A); }
    g.dispose(); const q = new THREE.BufferGeometry(); q.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); q.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); q.setAttribute('rim', new THREE.Float32BufferAttribute(M, 1)); q.setIndex(I); q.computeVertexNormals(); const o = new THREE.Mesh(q, this.mat); o.name = 'Prop_Heap'; o.position.copy(at); keep(o); o.castShadow = false; o.scale.setScalar(1e-4); this.scene.add(o); const H = { o, k: 0, to: 0, r, flat: 0, flatTo: 0 }; this.heaps.push(H); if (this.heaps.length > 9) { const old = this.heaps.shift(); old.o.removeFromParent(); old.o.geometry.dispose(); } return H;
  }
  clear() { for (const h of this.heaps) { h.o.removeFromParent(); h.o.geometry.dispose(); } this.heaps.length = 0; this.L.forEach((g) => { g.on = false; g.s = 0; }); this.still = false; }
  update(dt) {
    for (const h of this.heaps) { h.k += clamp(h.to - h.k, -dt * 0.5, dt * 0.13); h.flat += (h.flatTo - h.flat) * Math.min(1, dt * 4); const r = h.r * Math.cbrt(Math.max(1e-9, h.k)) * (1 + 0.55 * h.flat); h.o.scale.set(r, r * 0.60 * (1 - 0.66 * h.flat), r); h.o.visible = h.k > 0.001; }
    let any = false; for (const g of this.L) if (g.on) { any = true; g.v.y -= 9.8 * dt; g.p.addScaledVector(g.v, dt); if (g.p.y < g.f + g.s * 0.5) { g.p.y = g.f + g.s * 0.5; if (g.v.y < -0.35) { g.v.y *= -0.18; g.v.x += (Math.random() - 0.5) * 0.25; g.v.z += (Math.random() - 0.5) * 0.25; } else g.on = false; } } if (!any && this.still) return; this.still = !any; this.L.forEach((g, i) => this.grains.setMatrixAt(i, this.M.compose(g.p, this.Q.identity(), this.C.setScalar(Math.max(g.s, 1e-6))))); this.grains.instanceMatrix.needsUpdate = true;
  }
}
