import * as THREE from 'three';
import { WhiskRing, SkillDial, Meter } from '../ui/qte.js';
import { DoughVolume } from '../food/dough.js';
import { LAYER } from '../food/foodTextures.js';
import { rayHit, squash, TRAY_HOME, traySlots, boardFrame } from './board.js';
import { tween, wait, arc, ease } from './motion.js';
import { yaw, TABLE_Y } from './kitchen.js';
import { stir, bowlView } from './prep.js';
import { batterStream } from './lemon.js';
import { B } from '../core/assets.js';

/**
 * Seal cream puff (あざらしシュークリーム). Choux paste cooked in a pan on the gas stove (water from the tap, butter,
 * flour beaten in over the flame until a film forms), loosened with egg in the bowl, piped onto the tray and topped
 * with a disc of craquelin. In the toaster oven it rises and goes hollow; the top is sawn off, cream is whipped and
 * piped into the shell as a seal's head, the lid goes back on with a swirl and a glacé cherry, and the seal gets
 * chocolate eyes and a grey sesame muzzle.
 *
 * Every puff is one volume (shell + cream head + face, so a bite takes all of them) plus a second volume for its lid.
 */
const V3 = THREE.Vector3;
const UP = new V3(0, 1, 0);
const PH = 0.0007;
const PN = [104, 112, 104];
const PHALF = (PN[0] - 1) * PH / 2;
const CHOUX = [238, 202, 132];             // butter, flour and egg: a glossy yolk-yellow paste
const CRAQ = [214, 168, 108];              // butter, brown sugar, flour
const CREAM = [253, 250, 243, 255];
const GREY = [104, 102, 108, 255];
const INK = [7, 5, 4, 255];
const PASTE_RAW = [232, 214, 170];
const WATER_ML = 60;

const firstMesh = (o) => { let m = null; o.traverse((c) => { if (!m && c.isMesh) m = c; }); return m; };
const ray = new THREE.Raycaster();

// chocolate pearls for eyes and nose: real little beads, glossy and crisp-edged, which painted voxels can't be
let pearlGeo = null, pearlMat = null;
function pearl(c, p, n, r, nose = false) {
  if (!pearlGeo) {
    pearlGeo = new THREE.IcosahedronGeometry(1, 4);
    const a = pearlGeo.attributes.position, v = new V3();
    for (let i = 0; i < a.count; i++) { v.fromBufferAttribute(a, i); v.multiplyScalar(1 + 0.025 * Math.sin(v.x * 7.1 + v.y * 5.3) * Math.cos(v.z * 6.7)); a.setXYZ(i, v.x, v.y, v.z); }
    pearlGeo.computeVertexNormals();
    pearlMat = new THREE.MeshPhysicalMaterial({ color: 0x0b0706, roughness: 0.2, clearcoat: 1, clearcoatRoughness: 0.06, specularIntensity: 0.6 });
  }
  const m = new THREE.Mesh(pearlGeo, pearlMat);
  m.castShadow = true; m.receiveShadow = true;
  m.position.copy(p).addScaledVector(n, r * (nose ? 0.35 : 0.5));
  m.quaternion.setFromUnitVectors(new V3(0, 0, 1), n);
  if (nose) m.scale.set(r * 1.3, r * 0.95, r * 0.75); else m.scale.setScalar(r);
  c.vol.mesh.add(m);
  (c.decor ||= []).push(m);
  return m;
}

// ------------------------------------------------------------------ the pan: its inner profile, the liquid, the flame
export class PanSim {
  constructor(s) {
    this.s = s;
    const pan = this.pan = s.k.p.Pan;
    pan.updateWorldMatrix(true, true);
    const mesh = firstMesh(pan);
    // inner floor height at each radius, cast from above in the pan's own frame (+x is away from the handle)
    this.prof = [];
    for (let i = 0; i <= 24; i++) {
      const r = 0.083 * i / 24;
      const o = pan.localToWorld(new V3(r, 0.2, 0));
      ray.set(o, new V3(0, -1, 0));
      const h = ray.intersectObject(mesh, false)[0];
      this.prof.push(h ? pan.worldToLocal(h.point.clone()).y : 0.05);
    }
    this.floor = this.prof[0];
    // liquid surface: a disc whose rim follows the wall
    const geo = new THREE.CircleGeometry(1, 64, 0, Math.PI * 2);
    geo.rotateX(-Math.PI / 2);
    this.liqMat = new THREE.MeshPhysicalMaterial({ color: 0xffffff, roughness: 0.03, metalness: 0, transmission: 1, thickness: 0.004, ior: 1.33, transparent: true, opacity: 1 });
    const u = this.u = { uT: { value: 0 }, uBoil: { value: 0 }, uCalm: { value: 0 } };      // uCalm: 0 water .. 1 syrup, chocolate
    this.liqMat.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, u);
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nuniform float uT, uBoil;\nvarying vec2 vLq;')
        .replace('#include <begin_vertex>', `#include <begin_vertex>
          vLq = position.xz;
          float rr = length(position.xz);
          transformed.y += (sin(rr * 40.0 - uT * 9.0) * 0.00035 + sin(position.x * 23.0 + uT * 13.0) * sin(position.z * 19.0 - uT * 11.0) * 0.0006) * uBoil * (1.0 - rr);`);
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uT, uBoil, uCalm;\nvarying vec2 vLq;')
        .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
          vec2 q = vLq * 34.0;
          q += 1.1 * vec2(sin(q.y * 0.37 + uT * 1.3), cos(q.x * 0.29 - uT * 1.1)); vec2 rp = vec2(0.0);      // small waves from every side, never a weave
          for (int i = 0; i < 6; i++) { float fi = float(i), an = fi * 2.399; vec2 d = vec2(cos(an), sin(an)); rp += d * cos(dot(q, d) * (0.55 + 0.27 * fi) + uT * (3.6 + fi * 0.9) + fi * 1.7); }
          normal = normalize(normal + vec3(rp.x, 0.0, rp.y) * 0.06 * (0.25 + uBoil) * (1.0 - 0.8 * uCalm));`);
    };
    this.liq = new THREE.Mesh(geo, this.liqMat);
    this.liq.visible = false; this.liq.renderOrder = 2;
    pan.add(this.liq);
    this.ml = 0;
    // bubbles: little domes that swell on the surface and pop
    const bg = new THREE.SphereGeometry(1, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2);
    this.bubMat = new THREE.MeshPhysicalMaterial({ color: 0xffffff, roughness: 0.02, transmission: 1, thickness: 0.0005, ior: 1.33, transparent: true });
    this.bub = new THREE.InstancedMesh(bg, this.bubMat, 90);
    this.bub.count = 0; this.bub.frustumCulled = false;
    pan.add(this.bub);
    this.bubs = Array.from({ length: 90 }, () => ({ life: 0, max: 1, x: 0, z: 0, r: 0 }));
    this.heat = 0;     // 0..1, follows the flame
    this.temp = 0;     // 0..1, the water warming
    this.flame = makeFlame(s);
    this.flame.visible = false;
    this.flameGroup = new THREE.Group();
    this.flameGroup.add(this.flame);
    s.k.scene.add(this.flameGroup);
    // the film of cooked starch the paste leaves on the base: a sign it is dry enough
    const fm = new THREE.MeshStandardMaterial({ color: new THREE.Color().setRGB(0.92, 0.84, 0.64, THREE.SRGBColorSpace), roughness: 0.75, transparent: true, opacity: 0, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 });
    fm.onBeforeCompile = (sh) => {
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vF;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvF = position.xy;');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
        varying vec2 vF;
        float fh(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
        float fn(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(fh(i), fh(i + vec2(1, 0)), f.x), mix(fh(i + vec2(0, 1)), fh(i + vec2(1, 1)), f.x), f.y); }`)
        .replace('#include <alphamap_fragment>', `#include <alphamap_fragment>
          float rr = length(vF) / 0.06;
          diffuseColor.a *= smoothstep(1.0, 0.55, rr + (fn(vF * 260.0) - 0.5) * 0.5) * (0.55 + 0.45 * fn(vF * 900.0));`);
    };
    this.film = new THREE.Mesh(new THREE.CircleGeometry(0.06, 48), fm);
    this.film.rotation.x = -Math.PI / 2; this.film.position.y = this.floor + 0.0004;
    pan.add(this.film);
    this.off = s.game.engine.add((dt) => this.update(dt));
  }

  /** world point at the middle of the pan floor */
  floorWorld() { return this.pan.localToWorld(new V3(0, this.floor, 0)); }
  rimR() { return 0.083; }
  radiusAt(y) {
    let r = 0;
    for (let i = 0; i < this.prof.length; i++) if (this.prof[i] < y) r = 0.083 * i / 24;
    return Math.max(0.004, r);
  }
  /** millilitres held below height y (rings of the measured profile) */
  volumeAt(y) {
    let v = 0;
    for (let i = 0; i < 24; i++) {
      const r0 = 0.083 * i / 24, r1 = 0.083 * (i + 1) / 24;
      const d = y - (this.prof[i] + this.prof[i + 1]) / 2;
      if (d > 0) v += Math.PI * (r1 * r1 - r0 * r0) * d;
    }
    return v * 1e6;
  }
  levelFor(ml) {
    let lo = this.floor, hi = this.floor + 0.04;
    for (let i = 0; i < 30; i++) { const m = (lo + hi) / 2; if (this.volumeAt(m) < ml) lo = m; else hi = m; }
    return (lo + hi) / 2;
  }
  setMl(ml) {
    this.ml = ml;
    const y = this.levelFor(Math.max(0.5, ml));
    this.liq.visible = ml > 0.5;
    this.liq.position.y = y;
    const r = this.radiusAt(y) + 0.0012;
    this.liq.scale.set(r, 1, r);
    this.level = y;
  }
  /** butter melting in: the water clouds and turns faintly golden */
  setButter(k) {
    this.liqMat.transmission = 1 - k * 0.55;
    this.liqMat.color.setRGB(1, 1 - k * 0.04, 1 - k * 0.2);
    this.liqMat.roughness = 0.03 + k * 0.08;
  }
  setFlame(on) {
    this.flameOn = on;
    this.flame.visible = true;
    const b = this.pan.getWorldPosition(new V3());
    this.flameGroup.position.set(b.x, b.y - 0.006, b.z);
  }
  update(dt) {
    this.heat += ((this.flameOn ? 1 : 0) - this.heat) * (1 - Math.exp(-dt * 4));
    this.flame.userData.u.uOn.value = this.heat;
    this.flame.userData.u.uT.value += dt;
    if (!this.flameOn && this.heat < 0.01) this.flame.visible = false;
    if (this.liq.visible) {
      this.temp = Math.min(1, this.temp + dt * this.heat * 0.22);
      const boil = Math.max(0, (this.temp - 0.45) / 0.55);
      this.u.uT.value += dt; this.u.uBoil.value = boil;
      // spawn bubbles: a few early, a rolling boil at the end
      const rate = boil * 70 + Math.max(0, this.temp - 0.2) * 6;
      const R = this.radiusAt(this.level) * 0.92;
      for (let i = 0; i < 4 && Math.random() < rate * dt / 4 * 4; i++) {
        const b = this.bubs.find((q) => q.life <= 0);
        if (!b) break;
        const a = Math.random() * 6.283, rr = Math.sqrt(Math.random()) * R;
        b.x = Math.cos(a) * rr; b.z = Math.sin(a) * rr; b.max = b.life = 0.2 + Math.random() * 0.5; b.r = 0.0008 + Math.random() * (0.0012 + boil * 0.0022);
      }
    }
    let n = 0;
    const m = new THREE.Matrix4(), q = new THREE.Quaternion();
    for (const b of this.bubs) {
      if (b.life <= 0) continue;
      b.life -= dt;
      if (!this.liq.visible) { b.life = 0; continue; }
      const t = 1 - b.life / b.max;
      const r = b.r * Math.min(1, t * 2.5) * (t > 0.92 ? (1 - t) / 0.08 : 1);
      m.compose(new V3(b.x, this.level - 0.0002, b.z), q, new V3(r, r * 0.8, r));
      this.bub.setMatrixAt(n++, m);
    }
    this.bub.count = n;
    this.bub.instanceMatrix.needsUpdate = true;
  }
  dispose() { this.off(); this.flameGroup.removeFromParent(); }
}

/** Gas flame: a ring of soft blue tongues with yellow tips that lean and flicker. */
export function makeFlame() {
  const N = 22, geo = new THREE.BufferGeometry();
  const pos = [], uv = [], idx = [];
  for (let i = 0; i < N; i++) {
    const a = (i / N) * Math.PI * 2;
    const base = pos.length / 3;
    const c = Math.cos(a), s = Math.sin(a);
    // a tongue: a little curved quad strip pointing up and slightly out
    for (let j = 0; j <= 4; j++) {
      const t = j / 4;
      for (const side of [-1, 1]) {
        const w = 0.0028 * (1 - t * 0.85);
        const r = 0.031 + t * 0.006;
        const tx = -s * w * side, tz = c * w * side;
        pos.push(c * r + tx, t * 0.016, s * r + tz);
        uv.push(side * 0.5 + 0.5, t);
      }
      if (j < 4) { const k = base + j * 2; idx.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); }
    }
  }
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setIndex(idx);
  const u = { uT: { value: 0 }, uOn: { value: 0 } };
  const mat = new THREE.ShaderMaterial({
    uniforms: u, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    vertexShader: `uniform float uT, uOn; varying vec2 vU; varying float vId;
      void main() {
        vU = uv; vec3 p = position;
        float id = floor(atan(p.z, p.x) * 3.5);
        vId = id;
        float fl = sin(uT * 23.0 + id * 1.7) * 0.5 + sin(uT * 37.0 + id * 3.1) * 0.5;
        p.y *= uOn * (0.85 + 0.25 * fl);
        p.xz *= 1.0 + uv.y * 0.12 * fl;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
      }`,
    fragmentShader: `uniform float uOn; varying vec2 vU; varying float vId;
      void main() {
        float edge = 1.0 - pow(abs(vU.x - 0.5) * 2.0, 1.6);
        float core = smoothstep(0.0, 0.25, vU.y) * (1.0 - smoothstep(0.55, 1.0, vU.y));
        vec3 blue = vec3(0.12, 0.32, 1.0) * 1.6;
        vec3 tip = vec3(1.0, 0.55, 0.15);
        vec3 c = mix(blue, tip, smoothstep(0.75, 1.0, vU.y) * 0.5);
        gl_FragColor = vec4(c * edge * (core * 0.8 + 0.2) * uOn, 1.0);
      }`,
  });
  const m = new THREE.Mesh(geo, mat);
  m.userData.u = u;
  m.renderOrder = 4;
  return m;
}

// ------------------------------------------------------------------ helpers
function pantVolume(s, sim) {
  const v = new DoughVolume([110, 40, 110], 0.0011);
  v.group.position.set(-0.06, sim.floor, -0.06);
  sim.pan.add(v.group);
  return v;
}

const lookFor = (v, o) => {
  const u = v.material.userData.uniforms;
  for (const [key, val] of Object.entries(o)) {
    if (key === 'skin') u.uSkin.value = LAYER[val]; else if (key === 'inner') u.uInner.value = LAYER[val];   // which scan it bakes into / shows when cut
    else if (u[key]) u[key].value = val;
  }
};

/** A piping bag that follows the pointer over a surface, nozzle down. */
async function bagOver(s, at, { height = 0.03 } = {}) {
  const bag = s.k.p.PipingBag;
  bag.body.quaternion.identity(); bag.body.position.set(0, 0, 0);
  const q = new THREE.Quaternion().setFromAxisAngle(new V3(1, 0, 0), -0.18);
  await arc(bag, { pos: at.clone().add(new V3(0, height, 0)), quat: q }, { dur: 0.9, height: 0.12, squash: 0 });
  s.k.scene.attach(bag);
  return bag;
}

async function bagHome(s) {
  const bag = s.k.p.PipingBag, h = bag.userData.home;
  await arc(bag, { pos: h.pos, quat: h.quat }, { dur: 0.9, height: 0.12, squash: 0.02 });
  bag.body.quaternion.copy(h.bodyQ); bag.body.position.copy(h.bodyP);
}

function bagFill(s, rgb, k) {
  const bag = s.k.p.PipingBag, c = bag.parts.PipingBag_Cream;
  if (!c) return;
  c.visible = k > 0.02;
  c.material.color.setRGB(...rgb.map((x) => x / 255), THREE.SRGBColorSpace);
  const h = Math.max(0.05, k), w = 0.52 + 0.48 * Math.pow(h, 0.6);         // what is left sinks into the tip and narrows with the bag
  c.scale.set(w, h, w); c.position.y = 0.024 * (1 - h);
}

/** The bag lies over to the side it is working on, so it never hangs in front of the face. dx: metres right of the middle; far: how far over */
const leanQ = new THREE.Quaternion(), leanE = new THREE.Euler();
function bagLean(bag, dx, dt, far = 0.85) { bag.quaternion.slerp(leanQ.setFromEuler(leanE.set(-0.18, 0, -far * THREE.MathUtils.clamp(dx / 0.006, -1, 1))), 1 - Math.exp(-dt * 8)); }

/**
 * Small things squeezed out of the nozzle one by one: ears, paws. The bag follows your hand and settles over the nearest
 * spot; hold and it swells, let go and it waits (squeezes add up), full size and the bag pulls away with a little pluck.
 *   spots: [{ at: () => world point, ops: (k) => the shape at size k, 0..1, done }]
 */
async function squeezeOn(s, v, spots, { hint, jp, circle = 14, dur = 0.75, from = 0.3, holder = null, bag = s.k.p.PipingBag, rate = 1.8 }) {
  const cam = s.game.engine.camera, left = spots.slice(), loop = s.audio.loop('knead_loop', { vol: 0, bus: 'sfx', fadeIn: 0.05 });
  let h = null, cur = null, k = 0, kT = 0, pend = false, sq = 0; const goal = new V3(), n = new V3(), midX = spots.reduce((x, q) => x + q.at().x, 0) / spots.length;
  const next = () => { h?.remove(); h = left.length ? s.hint(hint, jp, left[0].at, { circle }) : null; };
  next();
  await new Promise((res) => {
    const off = s.game.engine.add((dt) => {
      if (!cur || kT === 0) {                       // whichever spot your hand is over
        let best = null, bd = innerHeight * 0.16;
        for (const q of left) { const p = s.ov.project(q.at()), d = Math.hypot(p.x - s.input.px.x, p.y - s.input.px.y); if (d < bd) { bd = d; best = q; } }
        cur = best;
      }
      const on = s.input.down && !!cur, at = cur ? cur.at() : null;
      sq += ((on ? 1 : 0) - sq) * (1 - Math.exp(-dt * 14));
      if (at) goal.copy(at); else { cam.getWorldDirection(n); s.input.planeHit(n, left[0].at(), goal); const c = left[0].at(); if (goal.distanceTo(c) > 0.05) goal.sub(c).setLength(0.05).add(c); }
      if (bag) { bagLean(bag, goal.x - midX, dt); bag.position.lerp(goal.setY(goal.y + (at ? 0.0075 : 0.022) + 0.004 * k - 0.002 * sq), 1 - Math.exp(-dt * 13)); bag.scale.set(1 - 0.07 * sq, 1 + 0.02 * sq, 1 - 0.07 * sq); }
      loop.set(sq * 0.3, 0.05);
      if (on) kT = Math.min(1, kT + dt / dur);
      if (cur && !pend && k < kT) { const first = k === 0; k = kT; pend = true; v.ops([{ op: first ? 'snap' : 'back', end: k >= 1 }, ...cur.ops(from + (1 - from) * ease.out(k))]).then(() => { pend = false; }); }
      if (cur && k >= 1 && !pend) {
        s.audio.play('squeeze', { vol: 0.2, rate }); if (holder) squash(holder, 0.03, 0.3);
        if (bag) { const b = bag.position; tween(0.2, () => { b.y += 0.0016; }, ease.out); }
        cur.done?.(); left.splice(left.indexOf(cur), 1); cur = null; k = kT = 0; next();
        if (!left.length) { off(); res(); }
      }
    });
  });
  loop.stop(0.15); bag?.scale.setScalar(1);
}

/** puff-local helpers: the volume's group sits at (-PHALF, 0, -PHALF) inside its holder */
const centre = (y = 0) => [PHALF, y, PHALF];
const MC = 0.92;                           // mound centre over its radius: a small foot, so the bottom rounds under

function newPuff(s, at, parent) {
  const holder = new THREE.Group();
  parent.add(holder);
  holder.position.copy(parent.worldToLocal(at.clone()));
  const v = new DoughVolume(PN, PH);
  v.group.position.set(-PHALF, 0, -PHALF);
  holder.add(v.group);
  return { vol: v, holder, shape: 'seal puff', face: new V3(0, 0, 1), mound: { rx: 0, ry: 0 } };
}

const choux = (v, raw = true) => lookFor(v, { uWet: raw ? 0.9 : 0.15, uGloss: raw ? 0.35 : 0.0, uGrain: raw ? 0.05 : 0.6, uSpecks: 0, uPores: 1, uCrumbStyle: 1, uSubK: 1.2, uCrack: 0.5, skin: 'crust', inner: 'crumb', uSkinK: 0.85 });

const moundOp = (rx, ry, sd = 3) => ({ op: 'ball', c: centre(ry * MC), r: [rx, ry, rx], color: CHOUX, lump: 0.00035, k: 0.002, seed: sd, flatBottom: 0.0004 });
// the craquelin sheet drapes the whole mound down to the paper, the way it slumps over a piped choux in the oven
const craqOp = (m) => ({ op: 'ball', c: centre(m.ry * MC), r: [m.rx + 0.0015, m.ry + 0.0017, m.rx + 0.0015], color: CRAQ, mat: 5, lump: 0.0005, grit: 0.00016, k: 0.0005, seed: 7, flatBottom: 0.0011 });

// ------------------------------------------------------------------ 1. choux paste on the stove
export async function phaseChoux(s) {
  const k = s.k, apt = s.game.apartment, pan = k.p.Pan;
  const sim = s.panSim || (s.panSim = new PanSim(s));
  const panHome = { pos: pan.position.clone(), quat: pan.quaternion.clone() };
  // butter and flour go over to the counter beside the stove
  s.say('Choux. Butter and flour come with us to the stove.', 'シュー生地。バターと粉をコンロへ');
  const stage = { Butter: B(2.27, 2.84, 0.85), Flour: B(2.29, 3.0, 0.85) };
  for (const name of ['Butter', 'Flour']) {
    const h = s.hint(name === 'Butter' ? 'butter' : 'cake flour', name === 'Butter' ? 'バター' : '薄力粉', () => k.world(name).add(new V3(0, 0.07, 0)), { circle: 34 });
    await s.click(k.p[name], name === 'Butter' ? 'butter' : 'cake flour', name === 'Butter' ? 'バター' : '薄力粉');
    h.remove();
    s.audio.play(name === 'Butter' ? 'cardboard' : 'paper_bag', { vol: 0.35 });
    arc(k.p[name], { pos: stage[name], quat: yaw(name === 'Butter' ? -12 : 80) }, { dur: 1.1, height: 0.2, squash: 0.03 }).then(() => k.scene.attach(k.p[name]));
  }
  const stoveFocus = pan.getWorldPosition(new V3()).add(new V3(0.08, 0.02, 0));
  const stoveView = (o = {}) => s.view(k.frame(stoveFocus, { back: 0.42, up: 0.4, fov: 36, ...o }), { duration: 1.4 });
  await stoveView();
  // ---- water from the tap
  s.say('Water first. Sixty millilitres. Take the pan to the sink.', 'まず水を60ml。お鍋を流しへ');
  let h = s.hint('the pan', 'お鍋', () => pan.getWorldPosition(new V3()).add(new V3(0, 0.06, 0)), { circle: 46 });
  await s.click(pan, 'pan', '片手鍋');
  h.remove();
  const aer = apt.nodes.Faucet_Aerator?.getWorldPosition(new V3()) || B(0.7, 2.948, 1.03);
  const sinkPos = new V3(aer.x, 0.712, aer.z);
  s.view(k.frame(sinkPos.clone().add(new V3(0.02, 0.03, 0)), { back: 0.38, up: 0.34, fov: 38 }), { duration: 1.6 });
  // the dish rack lives in the sink: it is lifted out first, and goes back when the water is in
  const rack = apt.nodes.SK_dish_rack, rackHome = rack && { pos: rack.position.clone(), quat: rack.quaternion.clone() };
  if (rack) {
    s.audio.play('ceramic_clink', { vol: 0.4, rate: 0.9 }); s.audio.play('ceramic_clink', { vol: 0.25, rate: 1.2, delay: 0.35 });
    arc(rack, { pos: rackHome.pos.clone().add(new V3(-0.75, 0.42, 0.55)), quat: rackHome.quat }, { dur: 1.2, height: 0.16, squash: 0 }).then(() => { rack.visible = false; }); await wait(0.7);
  }
  await arc(pan, { pos: sinkPos, quat: yaw(160) }, { dur: 1.5, height: 0.22, squash: 0 });
  k.scene.attach(pan);
  s.audio.play('plate_set', { vol: 0.3, rate: 0.7 });
  // the level you want, pencilled on as a faint ring
  const mark = new THREE.Mesh(new THREE.RingGeometry(1, 1.04, 64), new THREE.MeshBasicMaterial({ color: 0x3a2e24, transparent: true, opacity: 0.4, depthWrite: false }));
  mark.rotation.x = -Math.PI / 2;
  const yT = sim.levelFor(WATER_ML), rT = sim.radiusAt(yT);
  mark.position.y = yT + 0.0003; mark.scale.setScalar(rT);
  pan.add(mark);
  const lever = apt.nodes.Faucet_LeverPivot;
  const lever0 = lever ? lever.rotation.clone() : null;
  h = s.hint('hold to run the tap · fill to the line', '押している間、水が出る · 線まで', () => aer.clone().add(new V3(0.04, 0.02, 0)), { offset: [20, -30] });
  const stream = batterStream([255, 255, 255], 0.0021, { color: 0xffffff, roughness: 0.02, transmission: 1, thickness: 0.003, ior: 1.33, transparent: true });
  stream.visible = false;
  k.scene.add(stream);
  const tap = s.audio.loop('tap_water', { vol: 0, bus: 'sfx', fadeIn: 0.05 });
  let flow = 0, said = false; const dial = new SkillDial(s.ov, s.game.engine, { anchor: () => aer, art: 'i_pan', max: WATER_ML * 1.8, zones: [['good', WATER_ML * 0.85, WATER_ML * 1.2], ['best', WATER_ML * 0.94, WATER_ML * 1.07], ['bad', WATER_ML * 1.35, WATER_ML * 1.8]] });
  await new Promise((res) => {
    const off = s.game.engine.add((dt) => {
      const on = s.input.down;
      flow += ((on ? 1 : 0) - flow) * (1 - Math.exp(-dt * 9));
      if (lever) lever.rotation.x = lever0.x - flow * 0.45;
      tap.set(flow * 0.55, 0.05);
      stream.visible = flow > 0.04;
      if (stream.visible) {
        const top = aer.clone().add(new V3(0, -0.004, 0));
        const surf = pan.localToWorld(new V3(0, sim.liq.visible ? sim.level : sim.floor, 0)).y;
        stream.position.copy(top);
        stream.scale.set(flow, Math.max(0.01, top.y - surf), flow);
        stream.userData.u.uT.value += dt;
      }
      if (flow > 0.05) sim.setMl(sim.ml + dt * 26 * flow); dial.set(sim.ml, null, `${Math.round(sim.ml)} ml<small>${WATER_ML} ml</small>`);
      if (!said && sim.ml > WATER_ML * 1.35) { said = true; s.say('That is soup. Pour a little away... no, fine. Fine.', 'それはスープ。…まあいいか'); }
      if (!on && flow < 0.03 && sim.ml >= WATER_ML * 0.85) { off(); res(); }
    });
  });
  tap.stop(0.2); dial.cheer(sim.ml > WATER_ML * 1.2 ? 'oops' : dial.read(sim.ml)); dial.remove(900);
  stream.removeFromParent();
  mark.removeFromParent();
  h.remove();
  if (lever) lever.rotation.copy(lever0);
  s.state.water = Math.round(sim.ml);
  // ---- back on the burner, butter in
  stoveView();
  await arc(pan, panHome, { dur: 1.5, height: 0.22, squash: 0 });
  if (rack) { rack.visible = true; rack.position.copy(rackHome.pos); rack.quaternion.copy(rackHome.quat); s.audio.play('ceramic_clink', { vol: 0.12, rate: 0.9 }); }
  k.scene.attach(pan);
  s.audio.play('tray', { vol: 0.35, rate: 1.5 });
  s.say('Butter. A pat, into the water.', 'バターをひとかけ');
  h = s.hint('butter', 'バター', () => k.world('Butter').add(new V3(0, 0.05, 0)), { circle: 30 });
  await s.click(k.p.Butter, 'butter', 'バター');
  h.remove();
  const pat = butterPat();
  k.scene.add(pat);
  pat.position.copy(k.world('Butter').add(new V3(0, 0.04, 0)));
  s.audio.play('butter_knife', { vol: 0.5 });
  const inWater = () => pan.localToWorld(new V3(0.012, sim.level + 0.002, -0.01));
  await arc(pat, { pos: inWater(), quat: yaw(25) }, { dur: 0.7, height: 0.08, squash: 0 });
  s.audio.play('squeeze', { vol: 0.25, rate: 1.6 });
  pan.attach(pat);
  // ---- light the burner
  s.say('Now the flame. Turn the knob.', '火をつけて。つまみを回す');
  const knob = apt.nodes.Stove_Knob1;
  h = s.hint('stove knob', 'コンロのつまみ', () => knob.getWorldPosition(new V3()).add(new V3(0, 0.02, 0.01)), { circle: 26 });
  await s.click(knob, 'stove knob', 'つまみ');
  h.remove();
  const k0 = knob.rotation.z;
  await tween(0.35, (e) => { knob.rotation.z = k0 - e * 1.4; }, ease.out);
  s.audio.play('knob', { vol: 0.4 });
  s.audio.play('lighter_click', { vol: 0.5, delay: 0.15 });
  await wait(0.25);
  sim.setFlame(true);
  const gas = s.audio.loop('gas_burner', { vol: 0.28, bus: 'sfx', fadeIn: 0.3 });
  const boilLoop = s.audio.loop('boil', { vol: 0, bus: 'sfx', fadeIn: 0.1 });
  s.say('Wait for it to boil. The butter melts on the way.', '沸くまで待って。バターがとけるよ');
  // the butter melts as the water heats; a rolling boil when both are done
  await new Promise((res) => {
    const off = s.game.engine.add(() => {
      const melt = THREE.MathUtils.clamp((sim.temp - 0.15) / 0.6, 0, 1);
      pat.scale.setScalar(Math.max(0.001, 1 - melt));
      pat.position.y = sim.level - 0.002 * melt;
      sim.setButter(melt);
      boilLoop.set(Math.max(0, sim.temp - 0.3) * 0.7, 0.1);
      if (sim.temp >= 0.999) { off(); res(); }
    });
  });
  pat.removeFromParent();
  // ---- flour in, all at once
  s.say('Rolling boil. Flour, all at once!', '沸いた！粉を一気に');
  h = s.hint('cake flour: tip it in', '薄力粉を一気に', () => k.world('Flour').add(new V3(0, 0.1, 0)), { circle: 38 });
  await s.click(k.p.Flour, 'cake flour', '薄力粉');
  h.remove();
  const bag = k.p.Flour, bagHomeP = { pos: bag.position.clone(), quat: bag.quaternion.clone() };
  const over = pan.localToWorld(new V3(0.0, 0.16, 0.01));
  await arc(bag, { pos: over, quat: new THREE.Quaternion().setFromAxisAngle(new V3(0, 0, 1), 2.1).premultiply(yaw(-90)) }, { dur: 0.75, height: 0.1, squash: 0 });
  s.audio.play('paper_bag', { vol: 0.6, rate: 0.9 });
  for (let i = 0; i < 14; i++) s.game.puffs.spawn('steam', pan.localToWorld(new V3((Math.random() - 0.5) * 0.06, sim.level + 0.01, (Math.random() - 0.5) * 0.06)), 1, 0.03);
  const v = pantVolume(s, sim);
  await v.create([
    { op: 'ball', c: [0.06, 0.004, 0.06], r: [0.034, 0.008, 0.03], color: [242, 232, 206], lump: 0.003, k: 0.004, seed: 2 },
    { op: 'ball', c: [0.072, 0.006, 0.05], r: [0.016, 0.009, 0.014], color: [246, 242, 230], lump: 0.003, k: 0.003, seed: 5 },
    { op: 'ball', c: [0.048, 0.006, 0.07], r: [0.014, 0.008, 0.015], color: [240, 236, 222], lump: 0.003, k: 0.003, seed: 9 },
    { op: 'flour', c: [0.06, 0.01, 0.06], r: 0.04, amt: 1 },
  ]);
  lookFor(v, { uWet: 0.7, uGloss: 0.1, uGrain: 0.5, uSpecks: 0, uPores: 0, uSubK: 1.1 });
  sim.setMl(0);
  sim.liq.visible = false;
  boilLoop.set(0.15, 0.2);
  await arc(bag, bagHomeP, { dur: 0.8, height: 0.08, squash: 0.03 });
  k.scene.attach(bag);
  // ---- beat it over the flame until it balls up and films the base
  s.say('Beat it. Fast, over the flame, until it pulls away from the pan.', '火にかけたまま手早くまぜる');
  await panStir(s, sim, v);
  boilLoop.stop(0.4);
  s.say('A film on the bottom. Done. Heat off.', '底に膜がはったら完成。火を止めて');
  await tween(0.35, (e) => { knob.rotation.z = k0 - 1.4 * (1 - e); }, ease.out);
  s.audio.play('knob', { vol: 0.35, rate: 0.9 });
  sim.setFlame(false);
  gas.stop(0.3);
  await wait(0.5);
  // ---- into the bowl
  s.say('Into the bowl. Let it steam for a moment.', 'ボウルにうつして、少し冷ます');
  await s.station('prep', { duration: 1.5 });
  const ball = v.group;
  const C = s.bowl.center();
  await arc(ball, { pos: C.clone().add(new V3(-0.06, 0.04, -0.06)), quat: new THREE.Quaternion() }, { dur: 0.9, height: 0.12, squash: 0 });
  v.dispose(); ball.removeFromParent();
  s.audio.play('knead', { vol: 0.45, rate: 0.85 });
  s.bowl.parts = {}; s.bowl.grams = 0;
  await s.bowl.addLump('choux', 130, CHOUX, new V3(PHALF * 0 + 0.105, 0, 0.105), { density: 1.1, lump: 0.0012, k: 0.004, flat: 0.55 });
  s.scale.power(true);
  for (const n of ['Butter', 'Flour']) s._putHome(n);
  s.game.profile.stat('choux_cooked');
}

function butterPat() {
  const g = new THREE.BoxGeometry(0.022, 0.009, 0.016, 6, 3, 5);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    // a knife-cut pat: soft rounded corners, one face dragged by the blade
    const rx = Math.sign(x) * Math.max(0, Math.abs(x) - 0.009), ry = Math.sign(y) * Math.max(0, Math.abs(y) - 0.0025), rz = Math.sign(z) * Math.max(0, Math.abs(z) - 0.006);
    const l = Math.hypot(rx, ry, rz);
    const sh = l > 0 ? (l - Math.min(l, 0.0019)) / l : 0;
    p.setXYZ(i, x - rx * sh + Math.sin(z * 900) * 0.00015, y - ry * sh, z - rz * sh + (y > 0 ? x * 0.04 : 0));
  }
  g.computeVertexNormals();
  const m = new THREE.Mesh(g, new THREE.MeshPhysicalMaterial({ color: new THREE.Color().setRGB(0.97, 0.88, 0.58, THREE.SRGBColorSpace), roughness: 0.42, sheen: 0.5, sheenRoughness: 0.4, sheenColor: new THREE.Color(1, 0.95, 0.8) }));
  m.castShadow = true;
  return m;
}

/** Spatula in the pan: your stroke beats the paste; it smooths, gathers into a ball and leaves a film behind. */
async function panStir(s, sim, v) {
  const tool = s.k.p.Spatula, pan = sim.pan;
  const home = { pos: tool.position.clone(), quat: tool.quaternion.clone(), parent: tool.parent };
  tool.body.quaternion.copy(new THREE.Quaternion().setFromEuler(new THREE.Euler(-Math.PI / 2, 0, 0)));       // blade down
  tool.body.position.set(0, 0, 0);
  const tipOff = new V3(0, -0.09, 0);
  const C = sim.floorWorld();
  const tip = C.clone().add(new V3(0, 0.03, 0)), tipT = tip.clone(), prev = tip.clone();
  const holdQ = (lx, lz) => new THREE.Quaternion().setFromEuler(new THREE.Euler(-0.4 + lz, 0.3, -0.25 + lx, 'YXZ'));
  await arc(tool, () => { const q = holdQ(0, 0); return { pos: tip.clone().sub(tipOff.clone().applyQuaternion(q)), quat: q }; }, { dur: 0.9, height: 0.15, squash: 0 });
  const h = s.hint('hold and beat · fast circles', '押したまま手早く', () => C.clone().add(new V3(0.1, 0.05, 0)), { offset: [10, -30] });
  const g = s.ov.gesture('circle', { anchor: () => C.clone().add(new V3(0, 0.02, 0)), size: 50 });
  const ring = new WhiskRing(s.ov, s.game.engine, s.audio, { center: C, rim: 0.092, y: 0.045, frames: 'dough', wsk: false, speed: 5 });
  const loop = s.audio.loop('spoon_stir', { vol: 0, bus: 'sfx', fadeIn: 0.05 });
  let done = 0, acc = new V3(), t = 0, gone = false, pending = false;
  const TRAVEL = 3.8;
  const vel = new V3(), lean = new THREE.Vector2();
  await new Promise((res) => {
    const off = s.game.engine.add((dt) => {
      const holding = s.input.down;
      const fy = C.y;
      const hit = s.input.planeHit(UP, new V3(0, fy, 0));
      if (hit) {
        const d = hit.clone().sub(C); d.y = 0;
        if (d.length() > 0.055) d.setLength(0.055);
        tipT.set(C.x + d.x, holding ? fy + 0.006 : fy + 0.035, C.z + d.z);
      }
      tip.lerp(tipT, 1 - Math.exp(-dt * (holding ? 16 : 9)));
      vel.copy(tip).sub(prev).divideScalar(Math.max(dt, 1e-3));
      lean.lerp(new THREE.Vector2(THREE.MathUtils.clamp(-vel.x, -0.35, 0.35), THREE.MathUtils.clamp(vel.z, -0.3, 0.3)), 1 - Math.exp(-dt * 8));
      const q = holdQ(lean.x, lean.y);
      tool.quaternion.copy(q); tool.position.copy(tip).sub(tipOff.clone().applyQuaternion(q));
      const moved = tip.clone().sub(prev); prev.copy(tip);
      const speed = vel.length(), worth = ring.update(dt, tip, holding, Math.min(1, done / TRAVEL));
      loop.set(holding ? Math.min(0.75, speed * 3) : 0, 0.05);
      if (holding && moved.length() > 1e-5) {
        if (!gone) { gone = true; g.remove(); }
        acc.add(moved);
        done += moved.length() * (0.6 + Math.min(1.4, speed * 2.5)) * (0.5 + sim.heat * 0.5) * worth;
      }
      if (holding && done < TRAVEL && acc.length() > 0.003 && !pending) {
        pending = true;
        const k = Math.min(1, done / TRAVEL);
        const L = v.toLocal(tip), D = acc.clone().multiplyScalar(1.3);
        // early: lumps smeared and stirred together; later: the paste rolls into one smooth glossy ball
        const ops = [{ op: 'smudge', c: [L.x, Math.max(0.003, L.y), L.z], r: 0.022, delta: [D.x, 0, D.z], mix: 0.5, flourKeep: 0.6, toward: CHOUX, towardK: 0.04 + k * 0.05 }];
        if (k > 0.25) ops.push({ op: 'morph', parts: [{ c: [0.06 + L.x * 0.15 - 0.009, 0.016, 0.06 + L.z * 0.15 - 0.009], r: [0.026, 0.017, 0.024], ax: [1, 0, 0, 0, 1, 0, 0, 0, 1], k: 0.004 }], t: 0.05 + k * 0.08, floor: 0.0004, lump: 0.0004 * (1 - k) });
        if (k > 0.5) ops.push({ op: 'smooth', c: [0.06, 0.015, 0.06], r: 0.05, s: 0.12 });
        v.ops(ops).then(() => { pending = false; });
        acc.set(0, 0, 0);
        sim.film.material.opacity = Math.max(0, (k - 0.55) / 0.45) * 0.85;
        lookFor(v, { uWet: 0.7 - k * 0.3, uGloss: k * 0.25, uGrain: 0.5 - k * 0.4 });
        if (Math.random() < 0.3) s.audio.play('knead', { vol: 0.12 + k * 0.1, rate: 1.4 });
      }
      t += dt;
      if (done >= TRAVEL && !pending) { off(); res(); }
    });
  });
  loop.stop(0.3); h.remove(); g.remove(); if (ring.finish() === 'best') s.game.profile.stat('whisk_perfect');
  sim.film.material.opacity = 0.85;
  await arc(tool, { pos: home.pos.clone().applyMatrix4(home.parent.matrixWorld), quat: home.quat }, { dur: 0.9, height: 0.15, squash: 0 });
  home.parent.attach(tool);
  tool.body.quaternion.copy(s.k.kit.src.Spatula.quaternion);
  tool.body.position.set(0, s.k.kit.src.Spatula.position.y, 0);
}

// ------------------------------------------------------------------ 2. pipe onto the tray
export async function phasePipe(s) {
  const k = s.k, tray = k.p.Tray;
  const C = s.bowl.center();
  s.say('Into the piping bag. Scrape it all in.', '絞り袋につめて');
  const bag = k.p.PipingBag;
  let h = s.hint('piping bag', '絞り袋', () => bag.getWorldPosition(new V3()).add(new V3(0, 0.05, 0)), { circle: 40 });
  await s.click(bag, 'piping bag', '絞り袋');
  h.remove();
  await bagOver(s, C, { height: 0.09 });
  s.audio.play('squeeze', { vol: 0.4, rate: 0.8 });
  // the bowl empties into the bag
  await tween(1.0, (e) => bagFill(s, CHOUX, e), ease.inOut);
  await s.bowl.vol.ops([{ op: 'clear' }]);
  s.bowl.parts = {}; s.bowl.grams = 0;
  // tray to the table
  if (!tray.userData.onTable) {
    tray.userData.onTable = true;
    await arc(tray, { pos: TRAY_HOME.pos(), quat: yaw(TRAY_HOME.yaw) }, { dur: 1.0, height: 0.18, squash: 0.02 });
    k.scene.attach(tray);
    s.audio.play('tray', { vol: 0.45 });
  }
  const slots = traySlots(s);
  const spots = [slots[3], slots[5]];
  const tc = tray.getWorldPosition(new V3());
  await s.view(k.frame(tc.clone().add(new V3(0, 0.01, 0)), { back: 0.24, up: 0.3, fov: 38 }), { duration: 1.3 });
  s.say('Two puffs. Hold still and squeeze: they grow from the middle.', '2つ絞る。動かさずに、ぎゅっと');
  const surfY = tray.localToWorld(spots[0].local.clone()).y;
  const ghost = [];
  for (const sp of spots) {
    const r = new THREE.Mesh(new THREE.RingGeometry(0.021, 0.0218, 48), new THREE.MeshBasicMaterial({ color: 0x4a3a2e, transparent: true, opacity: 0.4, depthWrite: false }));
    r.rotation.x = -Math.PI / 2; r.position.copy(sp.local).add(new V3(0, 0.0004, 0));
    tray.add(r); ghost.push(r);
  }
  const puffs = s.state.cookies = [];
  const loop = s.audio.loop('knead_loop', { vol: 0, bus: 'sfx', fadeIn: 0.05 });
  for (let i = 0; i < 2; i++) {
    h = s.hint(i ? 'hold: and the second' : 'hold, let go at full size', i ? '押して、もう1つ' : '押して絞る・大きくなったら、はなす', () => tray.localToWorld(spots[i].local.clone()).add(new V3(0.03, 0.012, 0)), { offset: [20, 10] });
    // the bag hovers where you point; pressing starts a puff there
    let pressAt = null, held = 0, live = null, pend = false; const dial = new SkillDial(s.ov, s.game.engine, { anchor: () => tray.localToWorld(spots[i].local.clone()), side: i ? 1 : -1, gap: 400, art: 'i_piping', max: 2.4, zones: [['good', 1.25, 2.02], ['best', 1.5, 1.82], ['bad', 2.02, 2.4]], read: '0 cm<small>4.5 cm</small>' });
    const pos = new V3();
    await new Promise((res) => {
      const off = s.game.engine.add((dt) => {
        const hit = s.input.planeHit(UP, new V3(0, surfY, 0));
        if (hit && !pressAt) {
          // every puff has its own pencil ring: the bag leans after your hand but stays over it, so two never run together
          const sp = tray.localToWorld(spots[i].local.clone()).setY(surfY); hit.sub(sp).multiplyScalar(0.22); if (hit.length() > 0.009) hit.setLength(0.009); hit.add(sp);
          pos.lerp(hit, pos.lengthSq() ? 0.25 : 1);
        }
        const lift = live ? Math.max(0.006, live.mound.ry * 1.6 + 0.004) : 0.022;
        bag.position.lerp(pos.clone().add(new V3(0, lift, 0)), 1 - Math.exp(-dt * 14));
        if (s.input.down && !pressAt) {
          pressAt = pos.clone(); pressAt.y = surfY;
          live = newPuff(s, pressAt, tray);
          const lv = live;
          lv.vol.create([]).then(() => { choux(lv.vol, true); lv.ready = true; });
          puffs.push(live);
        }
        if (pressAt && s.input.down) {
          held += dt; dial.set(held, null, `${((0.006 + 0.0165 * Math.min(1, held / 1.8) + Math.max(0, held / 1.8 - 1) * 0.012) * 200).toFixed(1)} cm<small>4.5 cm</small>`);
          loop.set(0.35, 0.05);
          bagFill(s, CHOUX, Math.max(0.1, 1 - (i + Math.min(1, held / 1.8)) / 2));
          const k2 = Math.min(1.25, held / 1.8);
          const rx = 0.006 + 0.0165 * Math.min(1, k2) + Math.max(0, k2 - 1) * 0.012, ry = 0.004 + 0.0108 * Math.min(1, k2);
          if (live.ready && !pend && rx > live.mound.rx + 0.0004) {
            pend = true; live.mound = { rx, ry };
            live.vol.ops([moundOp(rx, ry, 3 + i)]).then(() => { pend = false; });
          }
          if (held > 2.3) { off(); res(); }
        }
        if (pressAt && !s.input.down) { loop.set(0, 0.05); if (held > 1.25) { off(); res(); } }       // a slip of the finger does not end it: press again and it goes on growing
      });
    });
    loop.set(0, 0.1); dial.cheer(held > 2.02 ? 'oops' : dial.read(held) || 'soft'); dial.remove(800);
    h.remove();
    ghost[i].visible = false;
    // the little tail where the bag lifts away
    while (live.vol.busy || !live.ready) await wait(0.05);
    if (!live.mound.rx) { live.mound = { rx: 0.0075, ry: 0.0048 }; await live.vol.ops([moundOp(live.mound.rx, live.mound.ry, 3 + i)]); }
    const top = live.mound.ry * (1 + MC);
    await live.vol.ops([{ op: 'add', a: centre(top - 0.001), b: [PHALF + 0.0012, top + 0.0035, PHALF - 0.0006], r: 0.0018, k: 0.0022 }]);
    s.audio.play('squeeze', { vol: 0.25, rate: 1.5 });
    await tween(0.3, (e) => bag.position.y += 0.002 + e * 0.004, ease.out);
    if (live.mound.rx < 0.012) s.say('Small. It will be a small seal.', 'ちいさい。ちいさいあざらしになる');
  }
  loop.stop(0.2);
  ghost.forEach((g) => g.removeFromParent());
  bagFill(s, CHOUX, 0);
  // a wet fingertip presses the tails down so they don't burn
  s.say('Wet finger. Press the little tails flat.', '指をぬらして、ツノをおさえる');
  for (const c of puffs) {
    const at = () => c.holder.localToWorld(new V3(0, c.mound.ry * (1 + MC) + 0.004, 0));
    h = s.hint('press the tip', 'ツノをおさえる', at, { circle: 22 });
    await s.click(c.holder, 'press the tip', 'ツノをおさえる', { lift: 0 });
    h.remove();
    s.audio.play('squeeze', { vol: 0.18, rate: 2 });
    const top = c.mound.ry * (1 + MC);
    await c.vol.ops([{ op: 'smooth', c: centre(top), r: 0.007, s: 0.7 }, { op: 'press', c: centre(top + 0.003), r: 0.006, amt: 0.6, floor: top - 0.0004 }, { op: 'smooth', c: centre(top), r: 0.008, s: 0.5 }]);
    squash(c.holder, 0.05, 0.4);
  }
  await bagHome(s);
}

// ------------------------------------------------------------------ 3. craquelin
export async function phaseCraquelin(s) {
  const k = s.k, puffs = s.state.cookies;
  const { center, top } = boardFrame(s);
  await s.view(k.frame(center.clone(), { back: 0.26, up: 0.34, fov: 36 }), { duration: 1.3 });
  s.say('Craquelin: butter, sugar, flour, the same of each. It is the crunchy hat.', 'クッキー生地：バター、砂糖、粉を同じだけ');
  const pv = new THREE.Group(); pv.position.copy(center); k.scene.add(pv);
  const v = new DoughVolume([110, 18, 110], 0.0009);
  const half = (110 - 1) * 0.0009 / 2;
  v.group.position.set(-half, 0, -half); pv.add(v.group);
  await v.create([]);
  lookFor(v, { uWet: 0.2, uGloss: 0, uGrain: 0.8, uSpecks: 0.4, uPores: 0, uSubK: 0.8 });
  const V = 6.2e-6;                                  // two hats and the trimmings
  const at = { Butter: [half - 0.012, half + 0.004], Sugar: [half + 0.012, half - 0.006], Flour: [half + 0.002, half + 0.016] };
  const col = { Butter: [244, 222, 150], Sugar: [196, 142, 82], Flour: [246, 240, 228] };
  const lab = { Butter: ['butter', 'バター'], Sugar: ['brown sugar', '砂糖'], Flour: ['cake flour', '薄力粉'] };
  for (const n of ['Butter', 'Sugar', 'Flour']) {
    const h = s.hint(lab[n][0], lab[n][1], () => k.world(n).add(new V3(0, 0.06, 0)), { circle: 30 });
    await s.click(k.p[n], lab[n][0], lab[n][1]);
    h.remove();
    s.audio.play(n === 'Butter' ? 'butter_knife' : 'pour_sugar', { vol: 0.35, rate: 1.3, dur: 0.4 });
    const [x, z] = at[n];
    await v.ops([{ op: 'ball', c: [x, 0.004, z], r: n === 'Butter' ? [0.0105, 0.0066, 0.0085] : [0.0128, 0.0052, 0.0118], color: col[n], lump: n === 'Butter' ? 0.0006 : 0.0016, k: 0.001, seed: x * 100 }]);
  }
  // rub it together with your fingertips
  s.view(k.frame(center.clone(), { back: 0.13, up: 0.17, fov: 36 }), { duration: 1.1 });
  s.say('Rub it together. It turns to sand, then to dough.', '指先ですり合わせる');
  let h = s.hint('hold and rub', '押したまま、すり混ぜる', () => center.clone().add(new V3(0.05, 0.02, 0)), { offset: [10, -20] });
  let g = s.ov.gesture('circle', { anchor: () => center.clone().add(new V3(0, 0.01, 0)), size: 40 });
  const RUB = 0.65; let done = 0, prev = null, pending = false; let meter = new Meter(s.ov, { frames: ['dough_0', 'dough_1', 'dough_2', 'dough_3'] });
  await new Promise((res) => {
    const off = s.game.engine.add(() => {
      const hit = s.input.planeHit(UP, new V3(0, top + 0.004, 0));
      if (!s.input.down || !hit) { prev = null; return; }
      if (prev) {
        const d = hit.distanceTo(prev);
        done += d; meter.set(done / RUB);
        if (d > 0.002 && !pending) {
          g.remove();
          pending = true;
          const L = v.toLocal(hit), P = v.toLocal(prev), kk = Math.min(1, done / RUB);
          v.ops([{ op: 'smudge', c: [L.x, 0.004, L.z], r: 0.014, delta: [(L.x - P.x) * 1.2, 0, (L.z - P.z) * 1.2], mix: 0.5, toward: CRAQ, towardK: 0.06, flourKeep: 0.6 },
            { op: 'morph', parts: [{ c: [half, 0.007, half], r: [0.014, 0.008, 0.013], ax: [1, 0, 0, 0, 1, 0, 0, 0, 1], k: 0.003 }], t: 0.04 + kk * 0.1, lump: 0.0012 * (1 - kk) + 0.0002, V }, { op: 'tint', color: CRAQ, t: kk * 0.95, seed: 4 }, { op: 'conserve', V }])
            .then(() => { pending = false; });
          if (Math.random() < 0.25) s.audio.play('knead', { vol: 0.12, rate: 1.6 });
        }
      }
      prev = hit.clone();
      if (done > RUB && !pending) { off(); res(); }
    });
  });
  h.remove(); g.remove(); meter.remove(100); meter = new Meter(s.ov, { frames: ['slab_0', 'slab_1', 'slab_2', 'slab_3'], cap: '16 mm<small>2 mm</small>' });
  // press it into a thin sheet with the palm
  s.say('Press it flat. Thin, about two millimetres.', '手のひらで薄くのばす');
  h = s.hint('drag down to press', '下へドラッグで押す', () => center.clone().add(new V3(0.05, 0.02, 0)), { offset: [10, -20] });
  g = s.ov.gesture('drag-down', { anchor: () => center.clone().add(new V3(0, 0.03, 0)), size: 40 });
  let thick = 0.016, y0 = null, t0 = thick;
  await new Promise((res) => {
    const off = s.game.engine.add(() => {
      if (!s.input.down) { y0 = null; return; }
      if (y0 == null) { y0 = s.input.px.y; t0 = thick; g.remove(); }   // every press adds to the last
      const want = Math.max(0.0022, t0 - (s.input.px.y - y0) / (innerHeight * 0.5) * 0.014), sp = Math.sqrt(0.0022 / Math.max(want, 0.0022));
      if (want < thick - 0.0005 && !pending) {
        thick = want; pending = true; meter.set((0.016 - thick) / 0.0137, `${Math.round(thick * 1000)} mm<small>2 mm</small>`);
        const t = thick;
        v.ops([{ op: 'morph', parts: [{ c: [half, t / 2, half], r: [0.046 * sp, t / 2, 0.03 * sp], ax: [1, 0, 0, 0, 1, 0, 0, 0, 1], k: 0.002 }], t: 0.6, lump: 0.0002, V }, { op: 'conserve', V }])
          .then(() => { pending = false; });
        s.audio.play('knead', { vol: 0.2, rate: 1.1 });
      }
      if (thick <= 0.0025 && !pending) { off(); res(); }
    });
  });
  h.remove(); g.remove(); meter.set(1); meter.bump(); meter.remove();
  // a round cutter, one disc for each puff
  const cutter = s.roundCutter;
  const ch = cutter.position.clone(), cq = cutter.quaternion.clone(), cs = cutter.scale.clone();
  s.say('Cut two discs. One hat each.', '丸く2枚ぬいて');
  s.view(k.frame(center.clone().add(new V3(0.03, 0, 0)), { back: 0.17, up: 0.21, fov: 36 }), { duration: 0.9 });
  await arc(cutter, { pos: center.clone().add(new V3(0.1, 0.001, 0.005)), quat: cq.clone() }, { dur: 0.9, height: 0.16, squash: 0.03 }); s.audio.play('tray', { vol: 0.12, rate: 2 });
  h = s.hint('round cutter', '丸型', () => cutter.getWorldPosition(new V3()).add(new V3(0, 0.03, 0)), { circle: 30 });
  await s.click(cutter, 'round cutter', '丸型');
  h.remove();
  cutter.scale.setScalar(0.68);
  const sheetMesh = () => [v.mesh], holes = [], hm = new Meter(s.ov, { icon: 'i_cutter', beads: puffs.length });
  for (const c of puffs) {
    const sx = holes.length ? -Math.sign(holes[0].x - center.x || -1) * 0.021 : -0.021;
    h = s.hint('click the sheet to cut', 'クリックでぬく', () => center.clone().add(new V3(sx, 0.004, 0)), { offset: [40, -46] });
    const hit = await new Promise((res) => {
      const off = s.game.engine.add(() => {
        const p = s.input.planeHit(UP, new V3(0, top + 0.003, 0));
        if (p) cutter.position.lerp(p.clone().add(new V3(0, 0.012, 0)), 0.3);
      });
      const offIn = s.input.on((t) => { if (t === 'up') { const r = rayHit(s, sheetMesh()); if (!r) return;
        if (holes.some((q) => Math.hypot(q.x - r.point.x, q.z - r.point.z) < 0.034)) { s.say('That one would have a bite out of it. Next to it.', '重なってるよ。となりに'); s.ov.pointer?.feel('confused'); return; }
        holes.push(r.point.clone()); hm.count(holes.length); off(); offIn(); res(r); } });
    });
    h.remove();
    const p0 = cutter.position.clone();
    await tween(0.12, (e) => { cutter.position.y = p0.y - e * 0.012; }, ease.in);
    s.audio.play('wood_tap', { vol: 0.45, rate: 1.3 });
    const L = v.toLocal(hit.point);
    v.ops([{ op: 'carve', a: [L.x, -0.01, L.z], b: [L.x, 0.03, L.z], r: 0.0205, k: 0.0004 }]);
    // the disc lifts off and drapes over the puff
    const disc = new THREE.Mesh(new THREE.LatheGeometry([[0, -0.0011], [0.0186, -0.0011], [0.0193, -0.0007], [0.0196, 0], [0.0192, 0.0008], [0.0184, 0.0012], [0.012, 0.00105], [0.006, 0.0013], [0, 0.0011]].map(([x, y]) => new THREE.Vector2(x, y)), 48), new THREE.MeshStandardMaterial({ color: new THREE.Color().setRGB(...CRAQ.map((x) => x / 255), THREE.SRGBColorSpace), roughness: 0.9 }));
    disc.position.copy(hit.point); k.scene.add(disc);
    await tween(0.12, (e) => { cutter.position.y = p0.y - 0.012 + e * 0.02; }, ease.out);
    await arc(disc, { pos: c.holder.localToWorld(new V3(0, c.mound.ry * (1 + MC) + 0.002, 0)), quat: new THREE.Quaternion() }, { dur: 0.7, height: 0.08, squash: 0 });
    disc.removeFromParent();
    await c.vol.ops([craqOp(c.mound)]);
    s.audio.play('squeeze', { vol: 0.15, rate: 1.8 });
    squash(c.holder, 0.05, 0.4);
  }
  hm.remove(); cutter.position.copy(ch); cutter.quaternion.copy(cq); cutter.scale.copy(cs);
  v.dispose(); pv.removeFromParent();
  s.say('Hats on. Oven.', '帽子をかぶせたら、オーブン');
}

// ------------------------------------------------------------------ bake hooks (bake.js calls these)
/** the oven's rise, a little at a time while the timer runs */
export function puffRise(s, step) {
  return Promise.all(s.state.cookies.map((c) => c.vol.ops([{ op: 'puff', grow: true, rise: 0.19, spread: 0.06, base: [PHALF, PHALF] }])));
}

/** the end of the bake: set the crust, then the shell goes hollow */
export async function puffFinish(s, amount) {
  await Promise.all(s.state.cookies.map((c) => c.vol.ops([{ op: 'finishBake', amount, spread: 0, sink: 0 }, { op: 'puff', rise: 0, spread: 0, wall: 0.0026, base: [PHALF, PHALF], seed: (Math.random() * 9) | 0, amount }])));
  for (const c of s.state.cookies) choux(c.vol, false);
}

// ------------------------------------------------------------------ 4. cut the tops off
async function heightOf(c) { const inf = await c.vol.info(); return inf.top; }

/** A lid volume: the same voxels as the shell, the part below the cut removed; it rides on a pivot at the cut. */
async function makeLid(s, c, cutY) {
  const data = await c.vol.exportData();
  const lid = new DoughVolume(PN, PH);
  await lid.importData(data);
  const uB = c.vol.material.userData.uniforms, uL = lid.material.userData.uniforms;
  for (const key of Object.keys(uB)) if (uL[key] && uB[key].value !== undefined) uL[key].value = uB[key].value?.clone ? uB[key].value.clone() : uB[key].value;
  lid.material.sheen = c.vol.material.sheen;
  const pivot = new THREE.Group();
  pivot.position.set(0, cutY, 0);
  c.holder.add(pivot);
  lid.group.position.set(-PHALF, -cutY, -PHALF);
  pivot.add(lid.group);
  await Promise.all([
    c.vol.ops([{ op: 'clip', c: [0, cutY, 0], n: [0, 1, 0], k: 0.0003 }]),
    lid.ops([{ op: 'clip', c: [0, cutY, 0], n: [0, -1, 0], k: 0.0003 }]),
  ]);
  c.lid = { vol: lid, pivot, cutY };
  c.extra = [lid];
  return c.lid;
}

export async function phasePuffCut(s) {
  const k = s.k, puffs = s.state.cookies, knife = k.p.Knife;
  const kh = { pos: knife.position.clone(), quat: knife.quaternion.clone() };
  if (s.state.faults?.collapsed) s.say('Flat as hats. Saw the tops off anyway. Cream forgives.', 'ぺたんこ。でも切ろう。クリームがなんとかする');
  else s.say('Look at them. Hollow inside, I promise. Saw the tops off.', 'ふくらんだ！ 上を横に切って');
  for (const c of puffs) {
    const H = await heightOf(c);
    const cutY = H * CUT;
    c.height = H;
    const P = c.holder.getWorldPosition(new V3());
    await s.view(k.frame(P.clone().add(new V3(0, cutY, 0)), { back: 0.2, up: 0.07, fov: 36, side: 0.04 }), { duration: 1.1 });
    // the cut line, pencilled round the puff
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.031, 0.0003, 6, 64), new THREE.MeshBasicMaterial({ color: 0x3a2e24, transparent: true, opacity: 0.5, depthWrite: false }));
    ring.rotation.x = Math.PI / 2; ring.position.set(0, cutY, 0); c.holder.add(ring);
    const h = s.hint('drag left and right to saw', '左右にドラッグして切る', () => c.holder.localToWorld(new V3(0.04, cutY + 0.01, 0)), { offset: [20, -20] });
    const g = s.ov.gesture('back-forth', { anchor: () => c.holder.localToWorld(new V3(0, cutY + 0.02, 0.03)), size: 46 });
    // the knife lies flat, as it rests on the counter: blade along x, handle off to the right
    const kq = new THREE.Quaternion().setFromAxisAngle(new V3(0, 0, 1), Math.PI);
    const at = (prog, saw) => c.holder.localToWorld(new V3(-0.030 + saw * 0.026, cutY - 0.0015, 0.075 - prog * 0.1));
    await arc(knife, { pos: at(0, 0), quat: c.holder.getWorldQuaternion(new THREE.Quaternion()).multiply(kq) }, { dur: 0.8, height: 0.1, squash: 0 });
    s.game.hands?.keep(knife, 'Knife'); s.game.hands?.keep(c.holder, 'Steady');
    let prog = 0, saw = 0, lastX = null, dir = 0, leg = 0, combo = 0; const meter = new Meter(s.ov, { icon: 'i_knife' });
    await new Promise((res) => {
      const off = s.game.engine.add(() => {
        if (s.input.down) {
          const x = s.input.px.x;
          if (lastX != null) {
            const dx = x - lastX;
            if (Math.abs(dx) > 0.5) { g.remove(); }
            saw = THREE.MathUtils.clamp(saw + dx / 200, -1, 1);
            prog = Math.min(1, prog + Math.abs(dx) / 1400);
            const nd = Math.sign(dx);
            leg += Math.abs(dx); meter.set(prog);
            if (nd && nd !== dir && Math.abs(dx) > 2) { combo = leg > innerWidth * 0.06 ? combo + 1 : 0; leg = 0; meter.combo(combo); if (combo) meter.bump(); dir = nd; s.audio.play('butter_knife', { vol: 0.25 + prog * 0.2, rate: 1.1 + Math.random() * 0.3 }); if (Math.random() < 0.5) s.audio.play('crumbs', { vol: 0.08, rate: 1.4 }); }
          }
          lastX = x;
        } else lastX = null;
        knife.position.lerp(at(prog, saw), 0.35);
        if (prog >= 1) { off(); res(); }
      });
    });
    meter.set(1); meter.remove(200); if (combo > 3) { const q = s.ov.project(P); s.ov.word(combo > 6 ? 'perfect' : 'nice', q.x, q.y - innerHeight * 0.24); } h.remove(); g.remove(); ring.removeFromParent(); s.game.hands?.drop(knife); s.game.hands?.drop(c.holder);
    await makeLid(s, c, cutY);
    // lid off and set down beside its shell, cut side up
    const lid = c.lid.pivot;
    await tween(0.6, (e) => { lid.position.set(0.004 * e, cutY + Math.sin(e * Math.PI) * 0.03 - e * cutY + e * 0.002, -0.064 * e); lid.rotation.set(0, e * 0.4, 0); }, ease.inOut);
    s.audio.play('crumbs', { vol: 0.15 });
    await arc(knife, kh, { dur: 0.8, height: 0.1, squash: 0 });
  }
  s.say('Hollow. Told you.', 'ほらね、空洞');
  await wait(0.6);
}

// ------------------------------------------------------------------ 5. whip the cream
export async function phaseWhip(s) {
  const k = s.k, jug = k.p.CreamJug;
  await s.station('prep', { duration: 1.4 });
  s.say('Cream. Cold, into the bowl. All of it.', '冷たい生クリームをボウルへ');
  let h = s.hint('fresh cream', '生クリーム', () => jug.getWorldPosition(new V3()).add(new V3(0, 0.12, 0)), { circle: 40 });
  await s.click(jug, 'fresh cream', '生クリーム');
  h.remove();
  s.view(bowlView(s), { duration: 1.3 });
  const C = s.bowl.center();
  const home = { pos: jug.position.clone(), quat: jug.quaternion.clone() };
  const spout = new V3(...(jug.tags.spout || [0, 0.105, -0.069]));
  const fill = jug.parts.CreamJug_Cream;
  const fill0 = fill ? fill.position.y : 0;
  const stream = batterStream([253, 251, 245], 0.0028);
  stream.visible = false; k.scene.add(stream);
  // the spout points at -z: tip it over the bowl from the right
  const pose = (tilt) => {
    const q = yaw(-90).multiply(new THREE.Quaternion().setFromAxisAngle(new V3(1, 0, 0), -tilt));
    const sw = spout.clone().applyQuaternion(q);
    return { pos: C.clone().add(new V3(0.0, 0.1, 0.0)).sub(sw), quat: q };
  };
  await arc(jug, pose(0.3), { dur: 1.0, height: 0.1, squash: 0 });
  k.scene.attach(jug);
  h = s.hint('hold to pour', '押したまま注ぐ', () => C.clone().add(new V3(0.08, 0.12, 0)), { offset: [10, -20] });
  let tilt = 0.3, pouring = 0, g = 0, pend = false;
  const total = jug.tags.grams || 200, dial = new SkillDial(s.ov, s.game.engine, { anchor: () => C, art: 'i_jug', max: total * 1.12, zones: [['good', total * 0.8, total * 1.12], ['best', total * 0.97, total * 1.12]], read: `0 g<small>${total} g</small>` });
  const lp = s.audio.loop('spoon_stir', { vol: 0, bus: 'sfx', fadeIn: 0.05 });
  await new Promise((res) => {
    const off = s.game.engine.add((dt) => {
      const on = s.input.down && g < total;
      pouring += ((on ? 1 : 0) - pouring) * (1 - Math.exp(-dt * 10));
      tilt += ((on ? 1.25 + g / total * 0.5 : 0.3) - tilt) * (1 - Math.exp(-dt * 5));
      const p = pose(tilt); jug.position.copy(p.pos); jug.quaternion.copy(p.quat);
      lp.set(pouring * 0.35, 0.05);
      const sw = jug.localToWorld(spout.clone());
      stream.visible = pouring > 0.05;
      if (stream.visible) {
        stream.position.copy(sw);
        const surf = s.bowl.toWorld(new V3(0, s.bowl.heightLocal(0.105, 0.105) || 0.005, 0)).y;
        stream.scale.set(pouring, Math.max(0.01, sw.y - surf), pouring);
        stream.userData.u.uT.value += dt;
      }
      if (on && pouring > 0.5) {
        const dg = dt * 75 * pouring;
        g = Math.min(total, g + dg); dial.set(g, null, `${Math.round(g)} g<small>${total} g</small>`);
        if (fill) { fill.position.y = fill0 - (g / total) * 0.06; fill.visible = g < total * 0.97; }
        if (!pend && (g - (s.state.creamIn || 0)) > (g < total ? 9 : 0)) {
          pend = true;
          const add = g - (s.state.creamIn || 0); s.state.creamIn = g;
          s.bowl.addLiquid('cream', add, [252, 249, 240], new V3(0.105, 0, 0.105), { r: 0.02, tan: 0.03 }).then(() => { pend = false; });
        }
      }
      if (g >= total && pouring < 0.05 && !pend) { off(); res(); }
    });
  });
  s.bowl.level(0.02, 5); lp.stop(0.2); h.remove(); dial.cheer('best'); dial.remove(700);
  stream.removeFromParent();
  await arc(jug, home, { dur: 0.9, height: 0.1, squash: 0.02 });
  k.scene.attach(jug);
  lookFor(s.bowl.vol, { uWet: 0.95, uGloss: 0.25, uGrain: 0.02, uSpecks: 0, uSubK: 2.2 });
  // whip: the faster you go, the quicker it thickens; it swells as air goes in
  s.say('Whip. Fast. Until it stands up on its own.', '泡立てる。ツノが立つまで');
  await stir(s, 'Whisk', { frames: 'whip', travel: 1.9, mix: 0.25, puff: 0.00011, r: 0.024, toward: [254, 252, 246], towardK: 0.02, hintText: 'hold and whip: fast circles', hintJp: '押したまま、はやく回す' });
  // stiff peaks: lift the whisk and the cream follows it up and stays
  await s.bowl.ops([{ op: 'pinch', c: [0.105, 0.04, 0.105], r: 0.02, amt: 0.25 }, { op: 'smooth', c: [0.105, 0.02, 0.105], r: 0.06, s: 0.2 }]);
  lookFor(s.bowl.vol, { uWet: 0.4, uGloss: 0.05, uGrain: 0.15, uSubK: 2.4 });
  s.audio.play('squeeze', { vol: 0.3, rate: 1.2 });
  s.say('Stiff peaks. Perfect cream.', 'ツノが立った。完璧');
  await wait(0.6);
}

// ------------------------------------------------------------------ 6. the seal: cream head, paws, lid, swirl, cherry
const CUT = 0.66;                          // the knife goes round two-thirds of the way up, as in the photo
const LID_SIT = 0.0085, LID_TILT = -0.14;  // the lid rests on the cream head, tipped back like a beret
/** the swirl's path on the lid, in the lid volume's coordinates: a soft-serve curl, wide at the foot, peaked */
function swirlPt(t, cut, top, way = 1, a0 = 0) {
  const a = a0 + way * t * Math.PI * 2 * 1.5, R = 0.0092 * (1 - t * 0.9), y = top - 0.0014 + 0.0105 * Math.pow(t, 1.25);
  return [PHALF + Math.cos(a) * R, cut + y, PHALF + Math.sin(a) * R];
}
const swirlR = (t) => 0.0054 * (1 - t * 0.42);
const SWIRL_TOP = 0.0091;                   // tube centre at the tip, above the lid's crown
/** cream relaxes a moment after piping: the turns melt into one soft dollop, the ridges stay faint */
const swirlSoft = (cut, top) => ({ op: 'smooth', c: [PHALF, cut + top + 0.005, PHALF], r: 0.012, s: 0.2 });
const swirlOp = (a, b, r, s0, len) => ({ op: 'pipe', a, b, r, teeth: 6, ridge: 0.09, twist: 140, s0, s1: s0 + len, paint: CREAM, color: [252, 249, 240], mat: 2, k: 0.0005 });
/** a glacé cherry sized to the puff, and where it sits: pressed a little into the swirl's tip */
function makeCherry(k, c) {
  const ch = k.kit.make('Cherry');
  ch.scale.setScalar(0.7); ch.updateMatrixWorld(true);
  const b = new THREE.Box3().setFromObject(ch);
  c.cherrySeat = new V3(0, c.swirlTop - 0.0034 - b.min.y, 0);
  return ch;
}
const headOp = (c, k) => ({ op: 'ball', c: [PHALF, c.lid.cutY + 0.002, PHALF + 0.005], r: [0.026 * k, 0.0165 * k, 0.0245 * k], paint: CREAM, color: [252, 249, 240], mat: 2, lump: 0.0003, k: 0.0016, seed: 4, flatBottom: c.lid.cutY - 0.0004 });

/** how far the shell's front reaches at height y (puff-local): raycast from the front */
function frontZ(c, y, x = 0) {
  const m = c.vol.mesh; m.updateWorldMatrix(true, false);
  const o = m.localToWorld(new V3(PHALF + x, y, PHALF + 0.06)), d = m.localToWorld(new V3(PHALF + x, y, PHALF - 1)).sub(o).normalize();
  ray.set(o, d);
  const h = ray.intersectObject(m, false)[0];
  return h ? m.worldToLocal(h.point.clone()).z : PHALF + 0.026;
}

export async function phasePuffFill(s) {
  const k = s.k, puffs = s.state.cookies, bag = k.p.PipingBag;
  const tc = k.p.Tray.getWorldPosition(new V3());
  s.say('Cream into the bag, then into the shells. Fill them, then build a head.', 'クリームを袋に。シューにつめて、頭をつくる');
  let h = s.hint('piping bag', '絞り袋', () => bag.getWorldPosition(new V3()).add(new V3(0, 0.05, 0)), { circle: 40 });
  await s.click(bag, 'piping bag', '絞り袋');
  h.remove();
  await bagOver(s, s.bowl.center(), { height: 0.09 });
  await tween(1.0, (e) => bagFill(s, [253, 250, 243], e), ease.inOut);
  await s.bowl.vol.ops([{ op: 'clear' }]);
  const loop = s.audio.loop('knead_loop', { vol: 0, bus: 'sfx', fadeIn: 0.05 });
  for (let i = 0; i < puffs.length; i++) {
    const c = puffs[i];
    const P = c.holder.getWorldPosition(new V3());
    await s.view(k.frame(P.clone().add(new V3(0, c.lid.cutY, 0)), { back: 0.2, up: 0.16, fov: 36 }), { duration: 1.2 });
    await arc(bag, { pos: c.holder.localToWorld(new V3(0, c.lid.cutY + 0.04, 0)), quat: bag.quaternion.clone() }, { dur: 0.7, height: 0.05, squash: 0 });
    h = s.hint('hold to fill · keep going for the head', '押してつめる・そのまま頭まで', () => c.holder.localToWorld(new V3(0.04, c.lid.cutY + 0.03, 0)), { offset: [20, -20] });
    const floorY = 0.004, cut = c.lid.cutY;
    // what your hand has squeezed (T) runs on the clock; the dough catches up as fast as it can
    let lvl = floorY, lvlT = floorY, head = 0, headT = 0, pend = false, held = 0; const full = cut - 0.0006, fm = new Meter(s.ov, { icon: 'i_piping' });
    await new Promise((res) => {
      const off = s.game.engine.add((dt) => {
        const on = s.input.down;
        loop.set(on ? 0.35 : 0, 0.05);
        const want = c.holder.localToWorld(new V3(0, (lvl < cut ? cut : cut + 0.0146 * head * 2) + 0.012, 0.002));
        bag.position.lerp(want, 1 - Math.exp(-dt * 10));
        fm.set((lvl - floorY) / (cut - floorY) * 0.5 + head * 0.5);
        if (on) {
          held += dt;
          bagFill(s, [253, 250, 243], 1 - (i + Math.min(1, held / 3)) / puffs.length * 0.9);
          if (lvlT < full) lvlT = Math.min(full, lvlT + dt * (full - floorY) / 1.4); else headT = Math.min(1, headT + dt * 0.55);
        }
        {
          if (!pend) {
            if (lvl < lvlT) {
              lvl = lvlT;
              pend = true;
              c.vol.ops([{ op: 'creamFill', level: lvl, paint: CREAM, color: [252, 249, 240], mat: 2 }]).then(() => { pend = false; });
            } else if (head < headT) {
              const first = head === 0;
              head = headT;
              pend = true;
              c.vol.ops([{ op: first ? 'snap' : 'back', end: head >= 1 }, headOp(c, 0.35 + head * 0.65)]).then(() => { pend = false; });
            }
          }
        }
        if (head >= 1 && !pend) { off(); res(); }
      });
    });
    loop.set(0, 0.1);
    h.remove();
    fm.set(1); fm.bump(); fm.remove(300); s.audio.play('squeeze', { vol: 0.3, rate: 1.3 });
    await c.vol.ops([{ op: 'smooth', c: [PHALF, cut + 0.012, PHALF + 0.004], r: 0.03, s: 0.25 }]);
    // two paws over the front rim
    s.say(i ? 'Paws.' : 'Two little paws over the edge.', i ? '手も' : 'ふちに小さな手を2つ');
    await squeezeOn(s, c.vol, [-1, 1].map((sx) => {
      const pp = new V3(PHALF + sx * 0.0132, cut - 0.0012, frontZ(c, cut - 0.002, sx * 0.0132) + 0.0002);
      return { at: () => c.vol.mesh.localToWorld(pp.clone()), ops: (q) => [{ op: 'ball', c: [pp.x, pp.y, pp.z], r: [0.0042 * q, 0.0034 * q, 0.0044 * q], paint: CREAM, color: [252, 249, 240], mat: 2, lump: 0.0002, k: 0.0012, seed: 8 + sx },
        ...(q < 1 ? [] : [-0.0016, 0.0016].map((dx) => ({ op: 'add', a: [pp.x + dx, pp.y - 0.0018, pp.z + 0.0046], b: [pp.x + dx, pp.y + 0.0004, pp.z + 0.0052], r: 0.0004, k: 0.0004, paint: [236, 232, 222, 255], mat: 2, edge: PH })))] };
    }), { hint: 'hold: a paw', jp: '押して、手', circle: 16, dur: 0.6, holder: c.holder, rate: 1.7 });
    // the lid back on top, tipped back a little like a beret
    s.say('Hat back on.', '帽子をもどして');
    const hl = s.hint('the lid', 'ふた', () => c.lid.pivot.getWorldPosition(new V3()).add(new V3(0, 0.02, 0)), { circle: 26 });
    await s.click(c.lid.vol.group, 'lid', 'ふた', { lift: 0 });
    hl.remove();
    const lp = c.lid.pivot, p0 = lp.position.clone(), r0 = lp.rotation.z;
    const sit = new V3(0, cut + LID_SIT, -0.0015);
    const ry0 = lp.rotation.y;
    await tween(0.7, (e) => { lp.position.lerpVectors(p0, sit, e).add(new V3(0, Math.sin(e * Math.PI) * 0.03, 0)); lp.rotation.set(LID_TILT * e, ry0 * (1 - e), r0 * (1 - e)); }, ease.inOut);
    s.audio.play('squeeze', { vol: 0.15, rate: 1.9 });
    squash(c.holder, 0.04, 0.35);
    // a swirl of cream on the lid
    s.say('A swirl on top. Round and up.', 'うえにくるっと');
    const top = c.height - cut;
    const hs = s.hint('hold and circle', '押して、くるっと', () => lp.localToWorld(new V3(0.03, top + 0.02, 0)), { offset: [20, -20] }), gs = s.ov.gesture('circle', { anchor: () => lp.localToWorld(new V3(0, top + 0.004, 0)), size: 44 });
    // your hand draws the curl: the nozzle goes round as far as you do, whichever way you start; standing still it only creeps
    let sv = 0, svT = 0, s0 = 0, pend2 = false, last = null, was = null, way = 0, turned = 0, held2 = 0, a0 = 0; const mid2 = () => s.ov.project(lp.localToWorld(new V3(0, top + 0.004, 0)));
    await new Promise((res) => {
      const off = s.game.engine.add((dt) => {
        const on = s.input.down;
        loop.set(on ? 0.3 : 0, 0.05);
        const pt = (t) => swirlPt(t, cut, top, way || 1, a0), o = mid2(), ang = Math.atan2(s.input.px.y - o.y, s.input.px.x - o.x);
        let da = 0; if (on && was != null) da = Math.atan2(Math.sin(ang - was), Math.cos(ang - was)); if (on && svT === 0) a0 = ang; was = on ? ang : null;
        if (on) { turned += da; if (!way && Math.abs(turned) > 0.25) way = Math.sign(turned); if (way) gs.remove(); svT = Math.min(1, svT + dt * 0.10 + Math.min(Math.max(0, da * (way || 0)), dt * 9) / (Math.PI * 3)); if (!way) svT = Math.min(svT, 0.02); if (!way && (held2 += dt) > 0.8) way = 1; }
        const cur = pt(Math.min(1, svT));
        bag.position.lerp(c.lid.vol.mesh.localToWorld(new V3(cur[0], cur[1] + 0.012, cur[2])), 1 - Math.exp(-dt * 12));
        if (!pend2 && sv < svT) {
          const ops = [];
          while (sv < svT - 1e-6) {                         // short pieces, so a slow machine still draws a round swirl
            const ns = Math.min(svT, sv + 0.02), a = last || pt(sv), b = pt(ns), len = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
            ops.push(swirlOp(a, b, swirlR(sv), s0, len)); s0 += len; last = b; sv = ns;
          }
          pend2 = true; c.lid.vol.ops(ops).then(() => { pend2 = false; });
        }
        if (sv >= 1 && !pend2) { off(); res(); }
      });
    });
    hs.remove(); gs.remove();
    loop.set(0, 0.1); { const up = bag.position.clone(); tween(0.35, (e) => { bag.position.y = up.y + 0.05 * e; }, ease.out); squash(lp, 0.05, 0.4); }      // a flick up leaves the peak
    s.audio.play('squeeze', { vol: 0.25, rate: 1.4 });
    await c.lid.vol.ops([swirlSoft(cut, top)]);
    c.swirlTop = top + SWIRL_TOP;
  }
  loop.stop(0.2);
  bagFill(s, [253, 250, 243], 0);
  await bagHome(s);
  // cherries
  await s.view(k.frame(tc.clone().add(new V3(0, 0.05, 0)), { back: 0.28, up: 0.24, fov: 36 }), { duration: 1.2 });
  s.say('And a cherry. The red kind. Non-negotiable.', 'さくらんぼをのせて。赤いの、絶対');
  for (const c of puffs) {
    const bowl = k.p.Cherries;
    const h2 = s.hint('glacé cherries', 'さくらんぼ', () => bowl.getWorldPosition(new V3()).add(new V3(0, 0.05, 0)), { circle: 34 });
    await s.click(bowl, 'cherries', 'さくらんぼ');
    h2.remove();
    const left = Object.values(bowl.parts).filter((o) => /Cherries_C/.test(o.name) && o.visible);
    const from = left.length ? left[left.length - 1] : null;
    const ch = makeCherry(k, c);
    k.scene.add(ch);
    if (from) { from.getWorldPosition(ch.position); from.visible = false; } else bowl.getWorldPosition(ch.position);
    const lp = c.lid.pivot;
    const seat = c.cherrySeat;
    await arc(ch, () => ({ pos: lp.localToWorld(seat.clone()), quat: lp.getWorldQuaternion(new THREE.Quaternion()).multiply(yaw(35)) }), { dur: 0.8, height: 0.1, squash: 0.06 });
    lp.attach(ch);
    c.cherry = ch;
    s.audio.play('squeeze', { vol: 0.18, rate: 2.0 });
  }
}

// ------------------------------------------------------------------ 7. the face
/** reference layout on the cream head (puff-local x, height above the cut): bead eyes, a grey ω muzzle, a nose */
const FACE = {
  eyes: [[-0.0063, 0.0069, 0.00125], [0.0063, 0.0069, 0.00125]],
  muzzle: [[-0.0024, 0.0037, 0.0027], [0.0024, 0.0037, 0.0027]],
  nose: [[0, 0.0057, 0.00105]],
  dots: [[-0.0031, 0.0042, 0.00026], [-0.0021, 0.0032, 0.00026], [0.0031, 0.0042, 0.00026], [0.0021, 0.0032, 0.00026]],
};

/** a surface point on the head's front at (x, height above the cut), and its outward normal (puff-local) */
function headPoint(c, x, hy) {
  const m = c.vol.mesh; m.updateWorldMatrix(true, false);
  const y = c.lid.cutY + hy;
  const o = m.localToWorld(new V3(PHALF + x, y, PHALF + 0.07)), d = m.localToWorld(new V3(PHALF + x, y, PHALF - 1)).sub(o).normalize();
  ray.set(o, d);
  const h = ray.intersectObject(m, false)[0];
  if (!h) return null;
  const p = m.worldToLocal(h.point.clone());
  const n = h.face.normal.clone().normalize();
  return { p, n };
}

function faceOps(c, part, x, hy, r) {
  const hp = headPoint(c, x, hy);
  if (!hp) return [];
  const { p, n } = hp;
  if (part === 'eyes' || part === 'nose') { pearl(c, p, n, r, part === 'nose'); return []; }
  if (part === 'dots') {
    const q = p.clone().addScaledVector(n, -r * 0.2);
    return [{ op: 'add', a: q.toArray(), b: q.toArray(), r, k: 0.0002, paint: INK, mat: 1, edge: PH * 0.8 }];
  }
  const q = p.clone().addScaledVector(n, r * 0.04);                                     // the muzzle pushes forward
  return [{ op: 'ball', c: q.toArray(), r: [r, r * 0.74, r * 0.62], paint: GREY, color: [150, 148, 152], mat: 2, lump: 0.00008, k: 0.0006, seed: x * 1000 }];
}

export async function autoPuffFace(s) {
  for (const c of s.state.cookies) {
    const ops = [];
    for (const [part, pts] of Object.entries(FACE)) for (const [x, hy, r] of pts) ops.push(...faceOps(c, part, x, hy, r));
    await c.vol.ops(ops);
  }
}

export async function phasePuffDecorate(s) {
  const k = s.k, puffs = s.state.cookies;
  const mid = puffs[0].holder.getWorldPosition(new V3()).lerp(puffs[1].holder.getWorldPosition(new V3()), 0.5);
  const cutY = puffs[0].lid.cutY;
  await s.view(k.frame(mid.clone().add(new V3(0, cutY + 0.008, 0)), { back: 0.22, up: 0.05, fov: 34 }), { duration: 1.3 });
  s.game.engine.focus(0.23, 0.08, 1.2);
  s.say('Faces. Chocolate eyes and nose, a grey sesame muzzle.', 'チョコで目と鼻、黒ごまで口もと');
  const near = (dx) => mid.clone().add(new V3(dx, 0, 0.12)).setY(TABLE_Y);
  const tools = [];
  const add = (mode, obj, pos, deg = 0) => {
    if (!obj) return;
    tools.push({ mode, obj });
    arc(obj, { pos, quat: yaw(deg) }, { dur: 0.9, height: 0.1, squash: 0.03 }).then(() => k.scene.attach(obj));
  };
  add('choc', k.p.ChocoChips, near(-0.13), -12);
  add('goma', k.p.KuroGoma, near(0.13), 8);
  const TOOLS = { choc: { en: 'melted chocolate', jp: 'とかしたチョコ' }, goma: { en: 'black sesame cream', jp: '黒ごまクリーム' } };
  const cur = { mode: 'choc' };
  let th = null;
  const select = (t) => {
    cur.mode = t.mode;
    s.audio.play('cloth', { vol: 0.12, rate: 1.5 });
    th?.remove();
    th = s.hint('click: a dot · hold: bigger', 'クリックで点・長押しで大きく', () => t.obj.getWorldPosition(new V3()).add(new V3(0, 0.035, 0)), { offset: [-60, -36], life: 4 });
  };
  const offs = tools.map((t) => k.clickable(t.obj, { label: TOOLS[t.mode].en, jp: TOOLS[t.mode].jp, onClick: () => select(t) }));
  if (tools[0]) select(tools[0]);
  // faint pencil marks on the first seal show the photo's layout
  const guides = new THREE.Group();
  const gm = new THREE.MeshBasicMaterial({ color: 0x4a3a2e, transparent: true, opacity: 0.45, depthWrite: false });
  const c0 = puffs[0];
  for (const [part, pts] of Object.entries(FACE)) {
    if (part === 'dots') continue;
    for (const [x, hy, r] of pts) {
      const hp = headPoint(c0, x, hy);
      if (!hp) continue;
      for (let d = 0; d < 8; d++) {
        const ring = new THREE.Mesh(new THREE.RingGeometry(r * 1.3, r * 1.3 + 0.00025, 4, 1, (d / 8) * Math.PI * 2, Math.PI / 8), gm);
        ring.position.copy(hp.p).addScaledVector(hp.n, 0.0004);
        ring.lookAt(hp.p.clone().add(hp.n));
        guides.add(ring);
      }
    }
  }
  c0.vol.mesh.add(guides);
  const meshes = () => puffs.map((c) => c.vol.mesh);
  const cupOf = (m) => puffs.find((c) => c.vol.mesh === m);
  let placed = 0, finished = false, hold = null;
  const doneOff = k.clickable(k.p.Tray.parts.Tray || k.p.Tray, { label: 'done', jp: 'できあがり', lift: 0, onClick: () => { if (placed >= 3) finished = true; else s.say('She cannot see yet. Two eyes and a nose, at least.', 'まだ見えないよ。目と鼻をかいてあげて'); } });
  const offIn = s.input.on((t) => {
    if (t === 'down') { const hit = rayHit(s, meshes()); hold = hit ? { c: cupOf(hit.object), hit, t0: performance.now() } : null; }
    if (t === 'up' && hold) {
      const dt = (performance.now() - hold.t0) / 1000;
      const m = hold.c.vol.mesh;
      const p = m.worldToLocal(hold.hit.point.clone()), n = hold.hit.face.normal.clone();
      const r = cur.mode === 'choc' ? 0.0009 + Math.min(1, dt / 0.8) * 0.0009 : 0.0018 + Math.min(1, dt / 0.8) * 0.0016;
      if (cur.mode === 'choc') pearl(hold.c, p, n.clone().normalize(), r * 0.75);
      const ops = cur.mode === 'choc'
        ? []
        : [{ op: 'ball', c: p.clone().addScaledVector(n, -r * 0.35).toArray(), r: [r, r * 0.74, r * 0.62], paint: GREY, color: [150, 148, 152], mat: 2, lump: 0.00008, k: 0.0006 }];
      if (ops.length) hold.c.vol.ops(ops);
      s.audio.play(cur.mode === 'choc' ? 'chocolate_snap' : 'knead', { vol: 0.18, rate: cur.mode === 'choc' ? 1.7 : 1.9 });
      placed++;
      hold = null;
    }
  });
  let nudged = false;
  await new Promise((res) => {
    const poll = s.game.engine.add(() => {
      if (!nudged && placed >= 8) { nudged = true; s.say('When they look back at you, click the tray.', '目が合ったら、天板をクリック'); }
      if (finished) { poll(); res(); }
    });
  });
  offs.forEach((f) => f()); doneOff(); offIn();
  th?.remove(); guides.removeFromParent();
  s.game.engine.focus(1.2, 0.5, 0);
  s.game.profile.stat('decorations', placed);
}

// ------------------------------------------------------------------ dev: arrange the world as if earlier steps were played
export async function skipPuff(s, ph) {
  const order = ['choux', 'egg', 'pipe', 'craquelin', 'bake', 'cut', 'whip', 'fill', 'decorate', 'plate', 'photo', 'eat'];
  const idx = order.indexOf(ph);
  if (idx <= 0) return;
  const k = s.k, tray = k.p.Tray;
  s.scale.power(true);
  if (idx <= order.indexOf('pipe')) {
    await s.bowl.addLump('choux', idx > order.indexOf('egg') ? 180 : 130, CHOUX, new V3(0.105, 0, 0.105), { density: 1.1, lump: 0.0008, k: 0.004, flat: 0.55 });
    return;
  }
  tray.position.copy(TRAY_HOME.pos()); tray.quaternion.copy(yaw(TRAY_HOME.yaw)); tray.userData.onTable = true;
  const slots = traySlots(s);
  s.state.cookies = [];
  for (const [i, sl] of [slots[3], slots[5]].entries()) {
    const c = newPuff(s, tray.localToWorld(sl.local.clone()), tray);
    c.mound = { rx: 0.023, ry: 0.0148 };
    await c.vol.create([moundOp(c.mound.rx, c.mound.ry, 3 + i), ...(idx > order.indexOf('craquelin') ? [craqOp(c.mound)] : [])]);
    choux(c.vol, true);
    s.state.cookies.push(c);
  }
  if (idx <= order.indexOf('bake')) return;
  const { bakeAmount } = await import('./bake.js');
  const amt = bakeAmount(12);
  await Promise.all(s.state.cookies.map((c) => c.vol.ops([{ op: 'prepBake' }], { nomesh: true })));
  for (let i = 0; i < 4; i++) await puffRise(s, i);
  await puffFinish(s, amt);
  for (const c of s.state.cookies) { const u = c.vol.material.userData.uniforms; u.uBake.value = amt; u.uDone.value = 1; }
  s.state.bake = { minutes: 25, amount: amt };
  if (idx <= order.indexOf('cut')) return;
  for (const c of s.state.cookies) {
    c.height = await heightOf(c);
    const lid = await makeLid(s, c, c.height * CUT);
    lid.pivot.position.set(0.004, 0.002, -0.064); lid.pivot.rotation.set(0, 0.4, 0);
  }
  if (idx <= order.indexOf('whip')) return;
  for (const c of s.state.cookies) {
    const cut = c.lid.cutY;
    await c.vol.ops([{ op: 'creamFill', level: cut - 0.0006, paint: CREAM, color: [252, 249, 240], mat: 2 }, headOp(c, 1), { op: 'smooth', c: [PHALF, cut + 0.012, PHALF + 0.004], r: 0.03, s: 0.25 }]);
        for (const sx of [-1, 1]) {
      const pp = [PHALF + sx * 0.0132, cut - 0.0012, frontZ(c, cut - 0.002, sx * 0.0132) + 0.0002];
      await c.vol.ops([{ op: 'ball', c: pp, r: [0.0042, 0.0034, 0.0044], paint: CREAM, color: [252, 249, 240], mat: 2, lump: 0.0002, k: 0.0012, seed: 8 + sx }]);
    }
    const lp = c.lid.pivot;
    lp.position.set(0, cut + LID_SIT, -0.0015); lp.rotation.set(LID_TILT, 0, 0);
    const top = c.height - cut, N = 44;
    const ops = []; let s0 = 0;
    for (let i = 0; i < N; i++) {
      const a = swirlPt(i / N, cut, top), b = swirlPt((i + 1) / N, cut, top), len = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
      ops.push(swirlOp(a, b, swirlR(i / N), s0, len));
      s0 += len;
    }
    await c.lid.vol.ops(ops);
    await c.lid.vol.ops([swirlSoft(cut, top)]);
    c.swirlTop = top + SWIRL_TOP;
    const ch = makeCherry(k, c);
    lp.add(ch); ch.position.copy(c.cherrySeat); ch.quaternion.copy(yaw(35));
    c.cherry = ch;
    const bowl = k.p.Cherries;
    const left = Object.values(bowl.parts).filter((o) => /Cherries_C/.test(o.name) && o.visible);
    if (left.length) left[left.length - 1].visible = false;
  }
  if (idx <= order.indexOf('decorate')) return;
  await autoPuffFace(s);
}

export { bagHome, bagFill, bagOver, bagLean, squeezeOn, pearl, lookFor, CREAM };
