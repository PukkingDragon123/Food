import * as THREE from 'three';
import { loadGLTF } from '../core/assets.js';
import { TABLE_Y } from '../game/kitchen.js';
import { finish } from '../world/surfaces.js';
import { moving } from '../game/motion.js';

/**
 * Your hands. They are never told what to do step by step: they watch what moves. A whisk that follows the mouse, a packet that
 * flies to the table, a tray, an egg: whatever is being handled gets a hand on it, held the way that thing is held, and the arm
 * finds its own way back to your shoulder. When the thing is put down the hand lets go. touch() and take() reach for a point.
 *
 * Hand space (right hand, the left is its mirror): -z along the fingers, +y the back of the hand, thumb towards -x.
 */
const V = THREE.Vector3, Q = THREE.Quaternion, M = THREE.Matrix4, clamp = THREE.MathUtils.clamp, damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt));
const smooth = (k) => k * k * (3 - 2 * k), v = (x, y, z) => new V(x, y, z);

// how fingers close: curl of index, middle, little; thumb curl; thumb across the palm
const POSE = {
  open: [0.08, 0.05, 0.10, 0.05, 0], reach: [0.12, 0.22, 0.34, 0.12, 0], point: [0.02, 0.78, 0.92, 0.55, 0.2], fist: [0.80, 0.86, 0.92, 0.62, 0.25], pen: [0.56, 0.66, 0.80, 0.55, 0.35],
  cup: [0.30, 0.30, 0.34, 0.24, 0.1], flat: [0.02, 0.0, 0.03, 0.02, -0.1], pinch: [0.46, 0.50, 0.58, 0.46, 0.35], wide: [0.20, 0.20, 0.24, 0.10, -0.1], rim: [0.44, 0.44, 0.48, 0.18, 0.1],
};
// grips: g the point in the hand that takes hold, d the direction in the hand that lines up with the thing
const GRIP = {
  whisk: { g: (r) => v(0, -0.0185 - r, -0.068), d: v(-0.90, -0.10, -0.42), pose: 'fist' },              // the working end leaves past the thumb
  knife: { g: (r) => v(-0.004, -0.0185 - r, -0.066), d: v(-0.62, -0.04, -0.78), pose: 'fist' },         // the index finger lies along the back of it
  pen: { g: (r) => v(-0.044, -0.026 - r, -0.098), d: v(-0.40, -0.62, -0.68), pose: 'pen' },
  bar: { g: (r) => v(0, -0.0175 - r, -0.070), d: v(1, 0, 0), pose: 'fist' },                            // a pin end, a basket handle: palm on top, fingers over
  side: { g: () => v(0, -0.0185, -0.066), d: v(0, -1, 0), pose: 'cup' },                                // palm against the side of something
  rim: { g: () => v(-0.004, -0.022, -0.082), d: v(0, -1, -0.12), pose: 'rim' },                         // fingers under, thumb over the edge
  top: { g: () => v(-0.018, -0.046, -0.104), d: v(0, -0.86, -0.50), pose: 'pinch' },                    // picked up from above with the finger tips
  tip: { g: () => v(-0.036, -0.030, -0.132), d: v(0, -0.16, -1), pose: 'point' },
  grab: { g: () => v(-0.006, -0.030, -0.104), d: v(0, -0.30, -1), pose: 'reach' },
};
// what is held how. at: where on it (its own space), dir: towards its working end, r: how thick it is there, two: the other hand helps
const HOLD = {
  Whisk: { grip: 'whisk', at: [0.052, 0.031, 0], dir: [-1, 0, 0], r: 0.0095, tool: 3 }, Spatula: { grip: 'whisk', at: [0, 0.006, 0.085], dir: [0, 0, -1], r: 0.007, tool: 3 },
  Spoon: { grip: 'whisk', at: [-0.098, 0.022, 0], dir: [1, 0, 0], r: 0.004, tool: 3 }, HoneyDipper: { grip: 'whisk', at: [0.115, 0.021, 0], dir: [-1, 0, 0], r: 0.006, tool: 3 },
  Knife: { grip: 'knife', at: [0.012, 0, 0.012], dir: [-1, 0, 0], r: 0.009, tool: 3 }, Skewer: { grip: 'pen', at: [-0.040, 0.0015, 0], dir: [1, 0, 0], r: 0.0015, tool: 3 },
  Pan: { grip: 'bar', at: [0, 0.034, -0.235], dir: [0, 0, 1], r: 0.009, along: 'knife', tool: 2 }, PipingBag: { grip: 'whisk', at: [0.062, 0.036, 0], dir: [-1, 0, 0], r: 0.027, tool: 3, two: 'nozzle' },
  RollingPin: { grip: 'bar', ends: 0.118, r: 0.011, at: [0, 0.016, 0], tool: 3 }, Basket: { grip: 'bar', at: [0, 0.2, 0], r: 0.007, tool: 1, left: true },
  Shell: { two: 'shell', tool: 2 }, Egg: { tool: 2 }, Bowl: { two: 'rim', y: 0.070 }, Tray: { two: 'rim', y: 0.012 }, Board: { two: 'rim', y: 0.010 }, Eggs: { two: 'side', y: 0.03 }, PlateRinka: { two: 'rim', y: 0.022 }, GlassPlate: { two: 'rim', y: 0.018 }, SquarePlate: { two: 'rim', y: 0.008 },
};
const SHOULDER = v(0.43, -0.44, -0.12), REST = v(0.30, -0.46, -0.20), ARM = 0.74;
const _m = new M(), _a = new V(), _b = new V(), _q = new Q(), Y = v(0, 1, 0);

/** Rotation that carries hand direction d onto world direction a, with the wrist turned as far as it goes towards s. */
function line(d, a, s, out = new Q()) {
  const frame = (x, z) => { const e1 = x.clone().normalize(), e2 = z.clone().addScaledVector(e1, -z.dot(e1)); if (e2.lengthSq() < 1e-6) e2.set(e1.y, e1.z, e1.x).addScaledVector(e1, -(e1.y * e1.x + e1.z * e1.y + e1.x * e1.z)); e2.normalize(); return new M().makeBasis(e1, e2, new V().crossVectors(e1, e2)); };
  return out.setFromRotationMatrix(frame(a, s).multiply(frame(d, v(0, 0, 1)).transpose()));
}

class Hand {
  constructor(src, side) {
    this.side = side; this.root = new THREE.Group(); this.root.name = side > 0 ? 'RightHand' : 'LeftHand'; this.root.userData.keep = true;
    this.rig = src.rig; this.arm = src.arm; this.root.add(this.rig, this.arm); this.rig.scale.x = this.arm.scale.x = side;
    this.bones = {}; this.rig.traverse((o) => { if (o.isBone) this.bones[o.name] = { o, q: o.quaternion.clone() }; });
    this.k = 1; this.dur = 0.2; this.id = null; this.pos = REST.clone(); this.pos.x *= side; this.quat = new Q(); this.from = { p: this.pos.clone(), q: this.quat.clone() }; this.fing = POSE.open.slice(); this.want = POSE.open; this.press = 0; this.root.visible = false; this.armQ = new Q(); this.busy = null; this.t = Math.random() * 9;
  }
  /** New business for this hand: from wherever it is now, over to the target in dur seconds. */
  go(id, dur) { if (this.id === id) return; this.id = id; this.from.p.copy(this.pos); this.from.q.copy(this.quat); this.k = 0; this.dur = dur; }
  /** Finger tips in hand space for a set of curls. */
  tips(pose) {
    this.fing = pose.slice(); this.set(pose); this.rig.position.set(0, 0, 0); this.rig.quaternion.identity(); this.root.position.set(0, 0, 0); this.root.updateMatrixWorld(true); const s = this.side;
    return ['thumb2', 'index2', 'middle2'].map((n) => { const o = this.bones[n].o, p = this.bones[n.replace('2', '1')].o, l = o.position.length(); void p; const t = o.localToWorld(v(0, l * 0.82, 0)); t.x *= s; return t; });
  }
  set(f) {
    const B = this.bones, turn = (n, x, z = 0) => { const b = B[n]; if (b) b.o.quaternion.copy(b.q).multiply(_q.setFromEuler(new THREE.Euler(-x, 0, z))); };
    ['index', 'middle', 'little'].forEach((n, i) => { turn(n + '1', f[i] * 1.18, (i - 1) * -0.10 * (1 - f[i])); turn(n + '2', f[i] * 1.32); }); turn('thumb1', f[3] * 0.8, f[4] * 0.9); turn('thumb2', f[3] * 0.95);
  }
  /** The skin behind the wrist goes with the arm, so the cuff always closes on it. */
  wrist(hand, arm) {
    const f = this.bones.fore; if (!f) return; const rel = hand.clone().invert().multiply(arm), w = this.bones.wrist.q; if (this.side < 0) { rel.y *= -1; rel.z *= -1; }          // measured in the mirror for the left one
    const q = w.clone().invert().multiply(rel).multiply(w); f.o.quaternion.copy(q).multiply(f.q);
  }
  fingers(dt) {
    const life = Math.sin(this.t * 1.3) * 0.012; this.t += dt; for (let i = 0; i < 5; i++) this.fing[i] = damp(this.fing[i], this.want[i] + (i < 4 ? this.press * 0.07 + life * (i + 1) * 0.4 : 0), 17, dt);
    this.set(this.fing);
  }
}

export class Hands {
  constructor(game) { this.game = game; this.heat = new Map(); this.last = new WeakMap(); this.boxes = new WeakMap(); this.acts = []; game.hands = this; }

  async load() {
    const g = await loadGLTF('/assets/models/hands.glb'), { clone } = await import('three/addons/utils/SkeletonUtils.js'), { camera } = this.game.engine;
    const mats = {}; g.scene.traverse((o) => { if (!o.isMesh) return; const m = o.material; if (!mats[m.name]) { const p = new THREE.MeshPhysicalMaterial({ name: m.name, color: m.color, vertexColors: m.vertexColors, roughness: m.roughness });
      if (/Dorayaki/.test(m.name)) { p.sheen = 0.35; p.sheenRoughness = 0.55; p.sheenColor.setRGB(1.0, 0.62, 0.34); finish(p, 'sponge'); } else finish(p, /Indigo/.test(m.name) ? 'indigo' : 'cloth'); mats[m.name] = p; } });
    this.pair = [1, -1].map((side) => { const s = clone(g.scene), rig = s.getObjectByName('HD_Rig'), arm = s.getObjectByName('HD_Arm'); s.traverse((o) => { if (o.isMesh) { o.material = mats[o.material.name]; o.frustumCulled = false; o.castShadow = o.receiveShadow = true; o.raycast = () => {}; } }); return new Hand({ rig, arm }, side); });
    this.right = this.pair[0]; this.left = this.pair[1]; for (const h of this.pair) (this.scene || this.game.apartment.scene).add(h.root); void camera;
    // pinching: the thing goes exactly between the pad of the thumb and the pads of two fingers, opened to its width
    this.pinches = [0.004, 0.022, 0.042, 0.062].map((w) => {
      let best = null; for (let c = 0.12; c <= 0.72; c += 0.06) for (let x = 0.0; x <= 1.4; x += 0.14) for (let z = -1.5; z <= 1.5; z += 0.25) {
        const pose = [c, c * 1.03, Math.min(1, c * 1.2 + 0.05), x, z], [t, i, m] = this.right.tips(pose), f = i.clone().lerp(m, 0.42), at = t.clone().add(f).multiplyScalar(0.5), e = ((t.distanceTo(f) - w - 0.024) / 0.006) ** 2 + ((at.z + 0.112) / 0.022) ** 2 + ((at.y + 0.040) / 0.018) ** 2 + Math.max(0, t.y + 0.012) * 90 + z * z * 0.12;
        if (!best || e < best.e) best = { e, pose, at, w };
      } return best; });
    this.game.engine.late.add((dt) => this.update(dt)); moving.on = (o, dur) => this.follow(o, dur); return this;
  }

  // ---------------------------------------------------------------- asked for by the room and the close-ups
  touch(p, { dur = 0.42 } = {}) { this._act('tip', p, dur); }
  take(p, { dur = 0.46 } = {}) { this._act('grab', p, dur); }
  _act(grip, p, dur) { if (p) this.acts = [{ grip, p: p.clone(), t: 0, dur, id: `act${(this.n = (this.n || 0) + 1)}` }]; }
  /** Something is on its way somewhere: a hand goes with it. */
  follow(o, dur = 0.6) { if (o?.isObject3D) this.heat.set(o, { ...(this.heat.get(o)?.kept ? this.heat.get(o) : null), t: this.heat.get(o)?.kept ? Infinity : Math.max(0.12, dur), arc: true, at: this.time || 0 }); }

  /** Something the player really has hold of, however still it is, until it is dropped (or gone). as: how, a name in HOLD. */
  keep(o, as) { const h = this.heat.get(o); this.heat.set(o, { t: Infinity, name: as, kept: true, at: h?.at ?? (this.time || 0) }); }
  drop(o) { const h = this.heat.get(o); if (h) { h.kept = false; h.t = 0.12; } }

  _box(o) {
    if (this.boxes.has(o)) return this.boxes.get(o); o.updateWorldMatrix(true, true); const inv = o.matrixWorld.clone().invert(), b = new THREE.Box3(), c = new THREE.Box3();
    o.traverse((m) => { if (!m.isMesh || m.isInstancedMesh || !m.geometry.attributes.position || m.material?.visible === false) return; if (!m.geometry.boundingBox) m.geometry.computeBoundingBox(); b.union(c.copy(m.geometry.boundingBox).applyMatrix4(_m.multiplyMatrices(inv, m.matrixWorld))); });
    if (b.isEmpty()) b.setFromCenterAndSize(v(0, 0, 0), v(0.02, 0.02, 0.02)); this.boxes.set(o, b); return b;
  }

  /** What is being handled right now, most important first. */
  _busy(dt) {
    const { game } = this, props = game.session?.k?.p, cam = game.engine.camera, phys = game.phys; if (!props) return [];
    const inHand = phys?.held?.b, names = this.names?.p === props ? this.names : (this.names = { p: props, list: Object.entries(props).filter(([, o]) => o?.isObject3D) });
    for (const [n, o] of names.list) {
      let vis = o.visible, under = false; for (let q = o.parent; q; q = q.parent) { if (!q.visible) vis = false; if (q === cam) under = true; else if (q.name?.startsWith('Prop_')) vis = false; }
      if (!vis) { this.heat.delete(o); continue; } if (under) { this.heat.set(o, { t: 0.3, name: n, arc: true }); continue; }
      o.updateWorldMatrix(true, false); const e = o.matrixWorld.elements, was = this.last.get(o); let sp = 0;
      if (was) { for (let i = 0; i < 16; i++) sp += Math.abs(e[i] - was[i]) * (i > 11 ? 1 : 0.06); was.set(e); } else this.last.set(o, new Float32Array(e));
      const h = this.heat.get(o), loose = phys?.bodies?.has?.(o) && phys.bodies.get(o) !== inHand, tool = HOLD[n]?.tool; if (h && !h.kept) h.name = n;
      if (!this.homes) this.homes = new Map(); if (!this.homes.has(o)) this.homes.set(o, o.getWorldPosition(new V()));
      if (sp > 0.018 * dt && sp < 0.6 && !loose) this.heat.set(o, h?.kept ? h : { ...h, t: Math.max(h?.arc ? h.t : 0, tool ? 0.5 : 0.22), name: n, at: h?.at ?? this.time, still: 0 });
      else if (h && !h.kept && tool === 3 && !loose && this._aloft(o, h, dt)) h.t = Math.max(h.t, 0.3);                 // it hangs in the air: somebody is holding it
    }
    const out = []; for (const [o, h] of this.heat) { h.t -= dt; let r = o; while (r.parent) r = r.parent; if (h.t <= 0 || !r.isScene || !o.visible) this.heat.delete(o); else out.push({ o, name: h.name, kept: h.kept, tool: HOLD[h.name]?.tool || 0, at: h.at || 0 }); }
    return out.sort((a, b) => b.tool - a.tool || b.at - a.at);
  }
  /** A tool nobody holds lies on the table, hangs where it lives, or leans in the bowl. */
  _aloft(o, h, dt) {
    const b = this._box(o); let y = Infinity; for (let i = 0; i < 8; i++) y = Math.min(y, _a.set(i & 1 ? b.max.x : b.min.x, i & 2 ? b.max.y : b.min.y, i & 4 ? b.max.z : b.min.z).applyMatrix4(o.matrixWorld).y);
    const p = o.getWorldPosition(_a); if (y < TABLE_Y + 0.012 || p.distanceTo(this.homes.get(o)) < 0.02) return false; h.still = (h.still || 0) + dt;
    const w = this.game.session?.k?.p?.Bowl?.getWorldPosition(_b); return h.still < (w && Math.hypot(p.x - w.x, p.z - w.z) < 0.17 && y < w.y + 0.07 ? 2.5 : 30);
  }

  /** Where a hand has to be to hold this. */
  _hold(hand, it, S, right, other = false) {
    const { o, name } = it, H = HOLD[name] || {}, s = hand.side, box = this._box(o), size = box.getSize(new V()).multiply(o.getWorldScale(_b)), flip = (q) => v(q.x * s, q.y, q.z);
    const place = (gname, at, dir, r = 0) => { const G = GRIP[gname], d = flip(G.d), q = line(d, dir, S.clone().sub(at)); return { q, p: at.clone().sub(flip(G.g(r)).applyQuaternion(q)), pose: POSE[G.pose] }; };
    const pinch = (at, w, dir) => { const P = this.pinches, i = clamp(P.findIndex((q) => q.w >= w), 1, P.length - 1) || P.length - 1, j = P[i].w >= w ? i : P.length - 1, A = P[j - 1], B_ = P[j], k = clamp((w - A.w) / Math.max(1e-4, B_.w - A.w), 0, 1), g = A.at.clone().lerp(B_.at, k), pose = A.pose.map((c, n) => c + (B_.pose[n] - c) * k);
      const f = flip(g), q = line(f.clone().normalize(), dir, S.clone().sub(at)); return { q, p: at.clone().sub(f.applyQuaternion(q)), pose }; };
    const W = (a) => o.localToWorld(v(...a)), D = (a) => v(...a).transformDirection(o.matrixWorld);
    if (H.ends) { const x = D([1, 0, 0]), k = Math.sign(x.dot(right) || 1) * s, at = o.localToWorld(v(H.at[0] + H.ends * k, H.at[1], H.at[2])); return place('bar', at, x.multiplyScalar(k), H.r); }
    if (name === 'Basket') {                                                                                                // by the rim nearest you, thumb outside
      const back = new V().crossVectors(right, Y).normalize(), l = back.clone().transformDirection(_m.copy(o.matrixWorld).invert()), half = Math.abs(l.x) * 0.232 + Math.abs(l.z) * 0.197, at = o.localToWorld(v(0, 0.213, 0)).addScaledVector(back, half * 0.96).addScaledVector(right, 0.075 * s); return place('rim', at, back.multiplyScalar(-1).add(v(0, 0.12, 0)).addScaledVector(right, -0.25 * s).normalize());
    }
    if (H.at && !other) return place(H.along || H.grip, W(H.at), D(H.dir), H.r);
    if (H.two === 'nozzle') return place('side', W([-0.045, 0.036, 0]), right.clone(), 0);
    if (name === 'Shell') return pinch(o.getWorldPosition(new V()).addScaledVector(right, 0.020 * s), 0.036, v(0, -0.50, 0).addScaledVector(right, -0.9 * s).normalize());     // a half in each hand
    const c = box.getCenter(new V()).applyMatrix4(o.matrixWorld), big = Math.max(size.x, size.z), low = size.y < 0.05 || size.y < big * 0.35;
    if (H.two || (big > 0.15 && low)) {                                                                                     // carried with both hands, by its edges
      const side = right.clone().multiplyScalar(s), l = side.clone().transformDirection(_m.copy(o.matrixWorld).invert()), half = (Math.abs(l.x) * (box.max.x - box.min.x) + Math.abs(l.z) * (box.max.z - box.min.z)) / 2, rad = /Bowl|Plate|Tin/.test(name || '') ? Math.max(box.max.x - box.min.x, box.max.z - box.min.z) / 2 : half;
      const y = H.y ?? (box.max.y - box.min.y) * 0.6, at = c.clone().addScaledVector(side, rad * o.scale.x * 0.985); at.y += (y + box.min.y) - (box.max.y + box.min.y) / 2; return place(H.two === 'side' ? 'side' : 'rim', at, side.clone().negate().add(v(0, 0.22, 0)).normalize());
    }
    if (big < 0.10 && size.y < 0.09) return pinch(c.clone().addScaledVector(right, big * 0.10 * s), Math.min(0.062, Math.min(size.x, size.y, size.z) * 1.02), v(0, -0.42, 0).addScaledVector(right, -0.95 * s).normalize());      // egg, lemon, cutter: finger tips from its own side, so it stays in view
    const side = right.clone().multiplyScalar(s), l = side.clone().transformDirection(_m.copy(o.matrixWorld).invert()), half = (Math.abs(l.x) * (box.max.x - box.min.x) + Math.abs(l.y) * (box.max.y - box.min.y) + Math.abs(l.z) * (box.max.z - box.min.z)) / 2;
    const at = c.clone().addScaledVector(side, Math.min(half, 0.09) * 0.96); return place('side', at, side.clone().negate());                                                          // a packet: palm against its side
  }

  update(dt) {
    if (!this.pair) return; const { game } = this, { engine: { camera: cam }, walker } = game; this.time = (this.time || 0) + dt; cam.updateMatrixWorld();
    const right = v(1, 0, 0).applyQuaternion(cam.quaternion).setY(0).normalize(), things = this.off ? [] : this._busy(dt), act = this.acts[0], first = things[0], [R, L] = this.pair, plan = new Map();
    if (cam.parent && !cam.parent.isScene) right.set(1, 0, 0).transformDirection(cam.matrixWorld).setY(0).normalize();
    const lead = first && (HOLD[first.name]?.left ? L : R); if (first) { plan.set(lead, first); const H = HOLD[first.name] || {}, big = this._wide(first.o); if (H.two || H.ends || (!H.at && big)) plan.set(lead === R ? L : R, { ...first, other: true }); }
    const next = things.find((t) => t !== first && !plan.has(R === lead ? L : R) && (t.tool || !this._child(t.o, first.o))); if (next && !this._wide(next.o)) plan.set(lead === R ? L : R, next);
    else if (first?.tool === 3 && !plan.has(L)) { const b = game.session?.k?.p?.Bowl; if (b?.visible && first.o !== b) { const p = first.o.getWorldPosition(_a), q = b.getWorldPosition(_b); if (Math.hypot(p.x - q.x, p.z - q.z) < 0.17 && p.y - q.y < 0.32 && p.y > q.y - 0.05) plan.set(L, { o: b, name: 'Bowl', other: true }); } }     // steady the bowl
    if (act) { act.t += dt; if (act.t > act.dur) this.acts.shift(); else plan.set(lead === R && first ? L : R, { act }); }

    for (const h of this.pair) {
      const it = plan.get(h), S = SHOULDER.clone().setX(SHOULDER.x * h.side).applyMatrix4(cam.matrixWorld); let T;
      if (it?.act) {
        const a = it.act, G = GRIP[a.grip], s = h.side, k = Math.sin(Math.PI * Math.min(1, a.t / a.dur)), dir = a.p.clone().sub(S), dist = Math.min(dir.length(), ARM); dir.normalize(); const at = S.clone().addScaledVector(dir, dist - (1 - smooth(k)) * 0.10), d = v(G.d.x * s, G.d.y, G.d.z), q = line(d, dir, Y.clone().negate().addScaledVector(dir, -0.6)), g = G.g(0); g.x *= s;
        // palm down, whatever the direction: roll the back of the hand up
        const up = Y.clone().addScaledVector(dir, -Y.dot(dir)).normalize(), z = dir.clone().negate(), x = new V().crossVectors(up, z).normalize(); q.setFromRotationMatrix(_m.makeBasis(x, new V().crossVectors(z, x), z)); T = { q, p: at.sub(g.applyQuaternion(q)), pose: a.grip === 'grab' && a.t > a.dur * 0.45 ? POSE.fist : POSE[G.pose] }; h.go(a.id, 0.15);
      } else if (it) { T = this._hold(h, it, S, right, it.other); h.go(it.o.uuid + (it.other ? 'b' : ''), h.root.visible ? 0.26 : 0.20); }
      else { h.go(null, 0.32); const p = REST.clone().setX(REST.x * h.side).applyMatrix4(cam.matrixWorld); T = { p, q: cam.getWorldQuaternion(new Q()).multiply(_q.setFromEuler(new THREE.Euler(0.5, 0.25 * h.side, 0))), pose: POSE.open }; }
      // targets live in the world, the way there in the view: turning your head never leaves a hand behind
      h.k = Math.min(1, h.k + dt / h.dur); const e = smooth(h.k), inv = _m.copy(cam.matrixWorld).invert(), cq = cam.getWorldQuaternion(new Q()), tp = T.p.clone().applyMatrix4(inv), tq = cq.clone().invert().multiply(T.q);
      h.pos.lerpVectors(h.from.p, tp, e); h.pos.y += Math.sin(Math.PI * e) * 0.018 * (it ? 1 : 0); h.quat.slerpQuaternions(h.from.q, tq, e); h.want = T.pose; h.press = damp(h.press, it && game.input?.active ? 1 : 0, 14, dt); h.fingers(dt);
      h.root.visible = !!it || h.k < 1; if (!h.root.visible) continue;
      const wp = h.pos.clone().applyMatrix4(cam.matrixWorld), wq = cq.clone().multiply(h.quat); h.root.position.copy(wp); h.root.quaternion.identity(); h.rig.quaternion.copy(wq);
      // the forearm: from the wrist to the shoulder, but a wrist only bends so far
      const back = v(0, 0, 1).applyQuaternion(wq), arm = S.clone().sub(wp).normalize(), ang = back.angleTo(arm), lim = 0.72; if (ang > lim) { const ax = new V().crossVectors(back, arm).normalize(); arm.copy(back).applyAxisAngle(ax, lim + (ang - lim) * 0.35); }
      const up = v(0, 1, 0).applyQuaternion(wq), x = new V().crossVectors(up, arm).normalize(), aq = _q.setFromRotationMatrix(new M().makeBasis(x, new V().crossVectors(arm, x), arm)); h.arm.quaternion.copy(aq); h.wrist(wq, aq); h.root.traverse((o) => { if (o.isMesh) o.castShadow = !walker?.on; });
    }
  }
  _wide(o) { const b = this._box(o), s = b.getSize(new V()); return Math.max(s.x, s.z) > 0.15 && s.y < Math.max(s.x, s.z) * 0.6; }
  _child(o, p) { for (let q = o; q; q = q.parent) if (q === p) return true; return false; }
}
