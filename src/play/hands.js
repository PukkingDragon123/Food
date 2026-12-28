import * as THREE from 'three';
import { loadGLTF } from '../core/assets.js';
import { TABLE_Y } from '../game/kitchen.js';
import { finish } from '../world/surfaces.js';
import { moving } from '../game/motion.js';
import { curl, doughSkin } from './skin.js';
import { Shape, Skeleton, POSE, mix, line, pinches, pinchAt, v3 as v } from './grasp.js';

/**
 * Your hands. They are never told what to do step by step: they watch what moves. A whisk that follows the mouse, a packet that
 * flies to the table, a tray, an egg: whatever is handled gets a hand on it, and how is worked out on the thing itself (grasp.js):
 * the palm settles on its surface, each joint closes until it touches, the grip turns and slides until the wrist is comfortable
 * and nothing is in the way. With nothing to hold, the right hand is the pointer and the left one rests on the table or helps.
 *
 * For a step that wants something special: hands.keep(obj, as) / drop(obj), hands.use('finger' | 'palm' | 'cup' | 'pinch' | 'off', both),
 * or hands.job(fn) to say from frame to frame where they work (kneading, folding, rolling a ball).
 */
const V = THREE.Vector3, Q = THREE.Quaternion, M = THREE.Matrix4, { clamp, smoothstep } = THREE.MathUtils, damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt));
const jerk = (k) => k * k * k * (10 - 15 * k + 6 * k * k), UP = v(0, 1, 0), _a = v(), _b = v(), _c = v(), _q = new Q(), _m = new M(), _e = new THREE.Euler();
// flat places a hand can lie on (or go through, if nobody minds): x0, x1, z0, z1, height
const FLAT = [[1.0, 2.2, -1.67, -0.92, TABLE_Y], [0.16, 2.34, -3.22, -2.55, 0.85], [2.3, 3.32, -0.46, 0.02, 0.876]];

// what is held how. bar: a handle from a to b in its own space, thumb: which way the thumb may point (1 towards the working end, -1 away, 0 either)
const HOLD = {
  Whisk: { bar: [[0.030, 0.031, 0], [0.095, 0.031, 0]], end: [-1, 0, 0], r: 0.0095, tool: 3 }, Spatula: { bar: [[0, 0.006, 0.045], [0, 0.006, 0.125]], end: [0, 0, -1], r: 0.007, tool: 3 },
  Spoon: { bar: [[-0.065, 0.022, 0], [-0.110, 0.022, 0]], end: [1, 0, 0], r: 0.004, tool: 3 }, HoneyDipper: { bar: [[0.080, 0.021, 0], [0.125, 0.021, 0]], end: [-1, 0, 0], r: 0.006, tool: 3 },
  Knife: { bar: [[-0.138, -0.0015, 0.029], [-0.185, -0.0015, 0.028]], end: [1, 0, 0], r: 0.0105, thumb: 1, tool: 3 }, Skewer: { pen: [-0.040, 0.0015, 0], end: [1, 0, 0], r: 0.0015, tool: 3 },
  Pan: { bar: [[0, 0.034, -0.200], [0, 0.034, -0.250]], end: [0, 0, 1], r: 0.009, tool: 2 }, PipingBag: { bar: [[-0.045, 0.036, 0], [-0.080, 0.036, 0]], end: [1, 0, 0], r: 0.027, tool: 3, helper: 'nozzle' },
  RollingPin: { ends: 0.118, at: [0, 0.016, 0], r: 0.011, tool: 3 }, Basket: { edge: 0.213, tool: 1, left: true },
  Bowl: { wall: 0.052, two: true }, Tray: { edge: 0.012, two: true, tool: 1 }, Board: { edge: 0.010, two: true }, PlateRinka: { edge: 0.018, two: true }, GlassPlate: { edge: 0.016, two: true }, SquarePlate: { edge: 0.008, two: true },
  Steady: { steady: 0.022 }, Treat: { treat: true, tool: 2 }, Egg: { tool: 2 }, Shell: { tool: 2, halves: true },
};
const REST = [[0.60, -0.58], [0.74, -0.68], [0.48, -0.74], [0.86, -0.80], [0.36, -0.84], [0.62, -0.92], [0.24, -0.95]];
const U = 0.84, L1 = 0.225, L2 = 0.215, REACH = 0.43;                 // U: how big this hand is, next to a grown-up's

// how an empty hand works in each step, unless the step says otherwise
const MOOD = { knead: ['palm', true], divide: ['pinch'], shape: ['pinch'], almonds: ['off'], berries: ['off'], bees: ['off'], decorate: ['off'], pour: ['off'], trim: ['off'], line: ['off'], plate: ['off'],          // close work on small things: the pointer does it, an arm would only be in the way
  eat: ['pinch'], griddle: ['off'], anko: ['off'], face: ['off'] };

class Hand {
  constructor(src, side) {
    this.side = side; this.root = new THREE.Group(); this.root.name = side > 0 ? 'RightHand' : 'LeftHand'; this.root.userData.keep = true; this.rig = src.rig; this.root.add(this.rig); this.rig.scale.x = side;
    this.bones = {}; this.rig.traverse((o) => { if (o.isBone) this.bones[o.name] = { o, q: o.quaternion.clone() }; }); this.meshes = []; this.root.traverse((o) => { if (o.isMesh) this.meshes.push(o); });
    this.k = 0; this.id = null; this.p = v(0.3 * side, -0.5, -0.1); this.q = new Q(); this.tp = this.p.clone(); this.tq = new Q(); this.off = v(); this.offv = v(); this.rot = v(); this.rotv = v(); this.vp = v(); this.w = 14; this.inn = 0; this.len = 0.4; this.E = v(); this.Ev = v(); this.pose = POSE.relaxed.slice(); this.vel = this.pose.map(() => 0); this.want = POSE.relaxed; this.root.visible = false; this.t = Math.random() * 9; this.seen = 0;
    this.free = { p: v(), v: v(), q: new Q(), on: false }; this.H = new M(); this.wp = v(); this.here = v(); this.wq = new Q();
  }
  /**
   * New business for this hand, at p, q in the view. A hand that is there already carries on from where it is and as fast as it was going:
   * the difference is kept and dies away on a spring. One that is not there yet starts at the right place, and slides in along its arm.
   */
  go(id, p, q) {
    const was = this.id; this.id = id; if (this.inn <= 0) { this.off.set(0, 0, 0); this.offv.set(0, 0, 0); this.rot.set(0, 0, 0); this.rotv.set(0, 0, 0); this.p.copy(p); this.q.copy(q); this.fresh = true; }
    else if (was !== id) { this.off.copy(this.p).sub(p); this.offv.copy(this.vp).clampLength(0, 1.5); const d = this.q.clone().multiply(_q.copy(q).invert()); if (d.w < 0) d.set(-d.x, -d.y, -d.z, -d.w); const a = 2 * Math.acos(clamp(d.w, -1, 1)), n = Math.sqrt(Math.max(1e-12, 1 - d.w * d.w)); this.rot.set(d.x, d.y, d.z).multiplyScalar(a / n); this.rotv.set(0, 0, 0); this.w = clamp(4.4 / Math.max(0.05, this.off.length() + a * 0.17), 7.5, 17); }
    this.tp.copy(p); this.tq.copy(q);
  }
  settle(dt) {
    const n = Math.min(10, Math.max(1, Math.ceil(dt * 120))), h = dt / n, w = this.w, p0 = _t7.copy(this.p); for (let i = 0; i < n; i++) for (const [x, u] of [[this.off, this.offv], [this.rot, this.rotv]]) { u.addScaledVector(x, -w * w * h).multiplyScalar(1 / (1 + 2 * w * h)); x.addScaledVector(u, h); }
    this.p.copy(this.tp).add(this.off); const a = this.rot.length(); this.q.copy(this.tq); if (a > 1e-5) this.q.premultiply(_q.setFromAxisAngle(_t8.copy(this.rot).divideScalar(a), a)); if (!this.fresh && dt > 0) this.vp.lerp(p0.sub(this.p).divideScalar(-dt), 1 - Math.exp(-30 * dt)); else this.vp.set(0, 0, 0);
  }
  /** Fingers are springs of their own: the index leads, the little one trails, nothing snaps. */
  fingers(dt) {
    this.t += dt; const n = Math.min(8, Math.max(1, Math.ceil(dt * 120))), h = dt / n;
    for (let i = 0; i < 21; i++) { const f = i < 16 ? i >> 2 : 0, w = 2 * Math.PI * (5.4 - f * 0.55 - (i % 4 === 2 && i < 16 ? 0.5 : 0)), life = this.still ? 0 : Math.sin(this.t * (0.9 + f * 0.17) + f * 1.3) * 0.018 * (i % 4 === 3 ? 0 : 1); for (let s = 0; s < n; s++) { this.vel[i] += ((this.want[i] + life - this.pose[i]) * w * w - this.vel[i] * 1.75 * w) * h; this.pose[i] += this.vel[i] * h; } }
    curl(this.bones, this.pose);
  }
  /** The skin behind the wrist goes with the arm, half way first, so a bent wrist is round and the sleeve always closes on it. */
  wrist(hand, arm, upper, long = 1) {
    const rel = hand.clone().invert().multiply(arm), w = this.bones.wrist.q; if (this.side < 0) { rel.y *= -1; rel.z *= -1; }
    for (const [n, k] of [['twist', 0.55], ['fore', 1]]) { const b = this.bones[n]; b.o.quaternion.copy(w.clone().invert().multiply(new Q().slerp(rel, k)).multiply(w)).multiply(b.q); }
    const u = this.bones.upper; if (!u) return; const up = arm.clone().invert().multiply(upper); if (this.side < 0) { up.y *= -1; up.z *= -1; } const f = this.bones.fore.q; u.o.scale.set(1, long, 1); u.o.quaternion.copy(w.clone().multiply(f)).invert().multiply(up).multiply(w).multiply(f).multiply(u.q);
  }
}

export class Hands {
  constructor(game) { this.game = game; this.POSE = POSE; this.heat = new Map(); this.last = new WeakMap(); this.shapes = new WeakMap(); this.rests = new WeakMap(); this.acts = []; this.few = true /* hands are there while they hold something, and gone when they do not */; this.wish = null; this.time = 0; this.near = []; game.hands = this; }

  async load() {
    const g = await loadGLTF('/assets/models/hands.glb'), { clone } = await import('three/addons/utils/SkeletonUtils.js'), mats = {};
    g.scene.traverse((o) => { if (!o.isMesh) return; const m = o.material; if (!mats[m.name]) { if (/Dorayaki/.test(m.name)) { mats[m.name] = doughSkin(); o.material = m; return; } const p = new THREE.MeshPhysicalMaterial({ name: m.name, color: m.color, roughness: m.roughness }); finish(p, /Indigo/.test(m.name) ? 'indigo' : 'cloth'); mats[m.name] = p; } });
    this.pair = [1, -1].map((side) => { const s = clone(g.scene), rig = s.getObjectByName('HD_Rig'); s.traverse((o) => { if (o.isMesh) { o.material = mats[o.material.name]; o.frustumCulled = false; o.castShadow = o.receiveShadow = true; o.raycast = () => {}; } }); return new Hand({ rig }, side); });
    [this.right, this.left] = this.pair; for (const h of this.pair) (this.scene || this.game.apartment.scene).add(h.root);
    const R = g.scene.getObjectByName('HD_Rig'), ud = R.userData; this.S = new Skeleton(R, ud.radii, ud.tips); this.pinch = pinches(this.S);
    // the underside of the hand, felt out once: where the palm really is
    const hm = g.scene.getObjectByName('HD_Hand'), pos = hm.geometry.attributes.position, under = (x, z, r = 0.006) => { let y = 0; for (let i = 0; i < pos.count; i++) if (Math.abs(pos.getX(i) - x) < r && Math.abs(pos.getZ(i) - z) < r) y = Math.min(y, pos.getY(i)); return v(x, y, z); };
    this.palm = [[0, -0.034], [0.020, -0.044], [-0.016, -0.046], [0.002, -0.058], [0.022, -0.060], [-0.018, -0.062], [0.018, -0.022], [-0.026, -0.030]].map(([x, z]) => under(x * U, z * U)); this.palmY = this.palm[3].y; this.low = Math.min(...this.palm.map((p) => p.y));
    this.game.engine.late.add((dt) => { try { this.update(dt); } catch (e) { if (!this.told) { this.told = true; console.error('hands', e); } } }); moving.on = (o, dur) => this.follow(o, dur); moving.swing = (n) => this.swing(n); return this;
  }

  // ---------------------------------------------------------------- asked for by the room and the close-ups
  touch(p, { dur = 0.46 } = {}) { this._act('tip', p, dur); }
  take(p, { dur = 0.50 } = {}) { this._act('grab', p, dur); }
  _act(kind, p, dur) { if (p) this.acts = [{ kind, p: p.clone(), t: 0, dur, id: `act${(this.n = (this.n || 0) + 1)}` }]; }
  /** A door opens or shuts: the hand that touched it goes along with the spot it touched. */
  swing(node) {
    const c = this.game.input.clicked, at = (this.grips ||= new Map()), mine = c && performance.now() - c.t < 1500 && c.hit?.point && this._child(c.hit.object, node); if (mine) { node.updateWorldMatrix(true, false); at.set(node, { l: node.worldToLocal(c.hit.point.clone()) }); }
    if (at.has(node)) this.acts = [{ kind: 'swing', node, l: at.get(node).l, p: node.localToWorld(at.get(node).l.clone()), t: 0, dur: 0.85, id: `act${(this.n = (this.n || 0) + 1)}` }];
  }
  /** Something is on its way somewhere: a hand goes with it. */
  /** `o.userData.noHand`: moves by itself, you only see what it does */
  follow(o, dur = 0.6) { if (o?.isObject3D && !o.userData.noHand) { const h = this.heat.get(o); this.heat.set(o, { ...h, t: h?.kept ? Infinity : Math.max(0.12, dur), arc: true, at: this.time }); } }
  /** Something the player really has hold of, however still it is, until it is dropped (or gone). as: how, a name in HOLD. */
  keep(o, as) { const h = this.heat.get(o); this.heat.set(o, { t: Infinity, name: as, kept: true, at: h?.at ?? this.time }); }
  /** What an empty hand does until the step is over. Nothing: back to what the step usually wants. */
  use(kind = null, both = false) { this.wish = kind && { kind, both, phase: this.game.session?.phase }; }
  /** Both hands busy with something that moves by itself: fn(side) -> { at, kind, press, yaw, dip } in the world, or null to leave that hand alone. Returns the way to stop. */
  job(fn) { this._job = fn; return () => { if (this._job === fn) this._job = null; }; }
  /** One hand cups a little ball and rolls it round and round. */
  roll(o, height = 0.026, r = 0.006) {
    const t0 = this.time, c = v(); return this.job((side) => { if (side !== (this.side < 0 ? -1 : 1)) return null; const a = (this.time - t0) * 15; o.getWorldPosition(c); return { at: v(c.x + Math.cos(a) * r, c.y + height, c.z + Math.sin(a) * r), kind: 'cup', press: 1 }; });
  }
  drop(o) { const h = this.heat.get(o); if (h) { h.kept = false; h.t = 0.12; } }

  /** Tools are stood up, laid down and turned inside their holder: hold the thing itself. at(): a point measured while it lay at home. */
  _node(o) { return o.body?.isObject3D && !o.spin ? o.body : o; }
  _home(o) { let m = this.rests.get(o); if (!m) { const n = this._node(o); m = new M(); if (n !== o) { n.updateMatrix(); m.copy(n.matrix).invert(); } this.rests.set(o, m); } return m; }

  /** The searchable surface of a thing; made once, at most one a frame unless a hand needs it now. */
  shape(o, now = true) {
    const had = this.shapes.get(o), n = o.children.length; if (had && had.kids === n) return had; if (!now) { if (this.made === this.time) return null; this.made = this.time; }
    const s = new Shape(o); s.kids = n; this.shapes.set(o, s); return s;
  }

  // ---------------------------------------------------------------- what is going on
  _loose() {                                                           // the props of this dish, and whatever a step has made since
    const { game } = this, k = game.session?.k; if (!k) return []; const base = game.session.game?.scope?.nodes, props = this.names?.p === k.p && this.names.n === Object.keys(k.p).length ? this.names : (this.names = { p: k.p, n: Object.keys(k.p).length, list: Object.entries(k.p).filter(([, o]) => { if (o?.isObject3D) this._home(o); return o?.isObject3D; }) }), out = props.list;
    if (!base?.size) return out; const known = new Set(out.map(([, o]) => o)); return [...out, ...k.scene.children.filter((o) => !base.has(o) && !known.has(o) && o.visible && !o.isPoints && !o.isLight && !o.isCamera && !o.userData.keep && !o.userData.fx).map((o) => [o.name || 'loose', o])];
  }

  /** What is being handled right now, most important first. */
  _busy(dt) {
    const { game } = this, cam = game.engine.camera, phys = game.phys, inHand = phys?.held?.b, ray = game.input.rayFromPointer(), props = game.session?.k?.p || {}, names = new Set(Object.values(props));
    for (const [n, o] of this._loose()) {
      let vis = o.visible, under = false; for (let q = o.parent; q; q = q.parent) { if (!q.visible) vis = false; if (q === cam) under = true; else if (q.name?.startsWith('Prop_')) vis = false; }
      if (!vis || o.userData.noHand) { this.heat.delete(o); continue; } if (under) { this.heat.set(o, { t: 0.3, name: n, arc: true, at: this.heat.get(o)?.at ?? this.time }); continue; }
      o.updateWorldMatrix(true, false); const e = o.matrixWorld.elements, was = this.last.get(o); let sp = 0;
      if (was) { for (let i = 0; i < 16; i++) sp += Math.abs(e[i] - was[i]) * (i > 11 ? 1 : 0.06); was.set(e); } else this.last.set(o, new Float32Array(e));
      if (o === game.session?.sheetPivot && !this.heat.get(o)?.arc) { this.heat.delete(o); continue; }                                          // dough is worked, not carried
      const h = this.heat.get(o), loose = phys?.bodies?.has?.(o) && phys.bodies.get(o) !== inHand, tool = HOLD[n]?.tool, prop = names.has(o); if (h && !h.kept) h.name = n;
      if (!this.homes) this.homes = new Map(); if (!this.homes.has(o)) this.homes.set(o, o.getWorldPosition(v()));
      if (sp > 0.018 * dt && sp < 0.6 && !loose && (prop || h || ray.distanceToPoint(_a.set(e[12], e[13], e[14])) < 0.05)) this.heat.set(o, h?.kept ? h : { ...h, t: Math.max(h?.arc ? h.t : 0, tool ? 0.5 : 0.24), name: n, at: h?.at ?? this.time, still: 0 });
      else if (h && !h.kept && (tool === 3 || prop && o.parent === game.session?.k.scene) && !loose && this._aloft(o, h, dt, tool === 3 ? 0.012 : 0.03)) h.t = Math.max(h.t, 0.3);                 // it hangs in the air: somebody is holding it
    }
    const out = []; for (const [o, h] of this.heat) { h.t -= dt; let r = o; while (r.parent) r = r.parent; if (h.t <= 0 || !r.isScene || !o.visible) this.heat.delete(o); else if (HOLD[h.name]?.tool || h.kept || !this._tiny(o)) out.push({ o, name: h.name, kept: h.kept, tool: HOLD[h.name]?.tool || 0, at: h.at || 0 }); }
    out.sort((a, b) => b.tool - a.tool || b.at - a.at); const was = this.lead?.o, i = out.findIndex((x) => x.o === was); if (i > 0 && this.time - (this.since || 0) < 0.30 && out[i].tool === out[0].tool) out.unshift(...out.splice(i, 1)); return out;
  }
  /** Crumbs, chips and eyes are not carried by a whole arm. */
  _tiny(o) { const b = this.shape(o).box, k = o.matrixWorld.getMaxScaleOnAxis(); return !b || b.isEmpty() || Math.max(b.max.x - b.min.x, b.max.y - b.min.y, b.max.z - b.min.z) * k < 0.026; }
  /** A tool nobody holds lies on the table, hangs where it lives, or leans in the bowl. */
  _aloft(o, h, dt, gap) {
    const b = this.shape(o).box; let y = Infinity; for (let i = 0; i < 8; i++) y = Math.min(y, _a.set(i & 1 ? b.max.x : b.min.x, i & 2 ? b.max.y : b.min.y, i & 4 ? b.max.z : b.min.z).applyMatrix4(o.matrixWorld).y);
    const p = o.getWorldPosition(_a); if (y < (this._floor(p.x, p.z, y + 0.06) ?? 0) + gap || p.distanceTo(this.homes.get(o)) < 0.02) return false; h.still = (h.still || 0) + dt; if (gap > 0.02 && h.still > 0.15) { if (h.lies == null || h.still - h.look > 0.4) { h.look = h.still; const c = b.getCenter(_t6).applyMatrix4(o.matrixWorld).setY(y + 0.004), X = (b.max.x - b.min.x) * 0.3, Z = (b.max.z - b.min.z) * 0.3; h.lies = this._around(c, [o], 0.12).some((s) => [[0, 0], [X, Z], [-X, Z], [X, -Z], [-X, -Z]].some(([x, z]) => s.far(_t8.set(c.x + x, c.y, c.z + z), 0.03) < 0.018)); } if (h.lies) return false; } else h.lies = null;          // it lies on something
    const w = this.game.session?.k?.p?.Bowl?.getWorldPosition(_b); return h.still < (w && Math.hypot(p.x - w.x, p.z - w.z) < 0.17 && y < w.y + 0.07 ? 2.5 : 30);
  }

  // ---------------------------------------------------------------- the body behind the hands
  _body(cam) {
    const m = cam.matrixWorld, B = this.B ||= { at: v(), r: v(), f: v() }; B.at.setFromMatrixPosition(m); B.r.setFromMatrixColumn(m, 0).setY(0).normalize(); B.f.crossVectors(UP, B.r).normalize(); B.cam = cam; return B;
  }
  /** Where the elbow goes when the wrist is at w: two real bones from a shoulder that leans along, kept above the table. */
  elbow(w, side, out = v(), over = false) {
    const B = this.B, S = _a.copy(B.at).addScaledVector(B.r, 0.185 * side).addScaledVector(UP, -0.215).addScaledVector(B.f, -0.03), d = _b.copy(w).sub(S); let D = d.length() || 1e-3; d.divideScalar(D); if (D > REACH) { S.addScaledVector(d, D - REACH); D = REACH; } if (D < 0.10) D = 0.10;
    const a = (L2 * L2 - L1 * L1 + D * D) / (2 * D), h = Math.sqrt(Math.max(0, L2 * L2 - a * a)), pole = _c.copy(B.r).multiplyScalar(0.80 * side).addScaledVector(UP, -0.62).addScaledVector(B.f, -0.45); pole.addScaledVector(d, -pole.dot(d)).normalize(); out.copy(S).addScaledVector(d, a).addScaledVector(pole, h); const y0 = out.y;
    for (let n = 0; n < 2; n++) for (const t of [0.3, 0.5, 0.75, 1]) { const x = w.x + (out.x - w.x) * t, y = w.y + (out.y - w.y) * t, z = w.z + (out.z - w.z) * t, f = this._floor(x, z, y); if (f != null) out.y += Math.max(0, f + 0.052 - y) / t; }
    if (over) for (let n = 0; n < 9; n++) { let up = 0; for (const t of [0.12, 0.28, 0.46, 0.66, 0.86]) { const q = _t4.copy(w).lerp(out, t), R = 0.023 + 0.016 * t, d = this._bump(q, R); if (d < R) up = Math.max(up, Math.min(0.03, (R - d + 0.004) / Math.max(0.3, t))); } if (!up) break; out.y += up; }
    this.push = out.y - y0; return out;
  }
  /** Elbows have weight: whatever pushes one up, a table edge or a bowl, it goes up on a spring. Call right after elbow(). */
  _calm(g, E, dt, w = 13) {
    const to = this.push; if (g.el == null) { g.el = to; g.elv = 0; } const n = Math.min(10, Math.max(1, Math.ceil(dt * 120))), h = dt / n; for (let i = 0; i < n; i++) { g.elv = (g.elv + (to - g.el) * w * w * h) / (1 + 2 * w * h); g.el += g.elv * h; } E.y += g.el - to; return E;
  }
  _bump(p, max) { let b = max; for (const s of this.near) b = Math.min(b, s.far(p, b)); return b; }
  _floor(x, z, y = 9) { let best = null; for (const [a, b, c, d, h] of FLAT) if (x > a && x < b && z > c && z < d && y > h - 0.12) best = best == null ? h : Math.max(best, h); const d = this._dough(x, z); return d != null && y > d - 0.05 ? Math.max(best ?? -9, d) : best; }
  /** The top of the dough on the board, at a place: it is soft, so a pressing hand sinks in a little. */
  _dough(x, z) {
    const s = this.game.session, v = s?.sheet, pv = s?.sheetPivot; if (!v?.hm || !pv?.visible || !pv.parent) return null; const D = this.bed ||= { m: new THREE.Matrix4(), t: -1 }; if (D.t !== this.time) { D.t = this.time; v.group.updateWorldMatrix(true, false); D.m.copy(v.group.matrixWorld).invert(); D.y = v.group.getWorldPosition(_t5).y; D.give = 0.007 * (this.right?.free.press || 0); }
    const n = Math.sqrt(v.hm.length), k = n / (2 * v.half), l = _t5.set(x, D.y, z).applyMatrix4(D.m), i = Math.floor(l.x * k), j = Math.floor(l.z * k); if (i < 0 || j < 0 || i >= n || j >= n) return null; const h = v.hm[i + j * n]; return h > 0.0015 ? D.y + Math.max(0, h - D.give) : null;
  }

  /** How far a point is from anything that is not being held: the table, the bowl, packets, trays. */
  clear(p, max = 0.05, out = null) {
    let best = max; const f = this._floor(p.x, p.z, p.y); if (f != null && p.y - f < best) { best = p.y - f; if (out) out.set(p.x, f, p.z); }
    for (const s of this.near) { const d = s.far(p, best, out ? _nearest : null); if (d < best) { best = d; out?.copy(_nearest); } } return best;
  }
  _around(p, skip, r = 0.24) {
    const list = []; for (const [n, o] of this._loose()) { if (skip.includes(o) || !o.visible || n === 'Basket' || o.userData.soft || (n === 'loose' && !o.userData.solid)) continue; let up = o, vis = true; for (let q = o; q; q = q.parent) if (!q.visible || skip.includes(q)) vis = false; void up; if (!vis || o.getWorldPosition(_a).distanceTo(p) > 0.6) continue; const s = this.shape(this._node(o), false); if (!s || s.empty) continue; if (s.box.distanceToPoint(_b.copy(p).applyMatrix4(_m.copy(s.o.matrixWorld).invert())) < r) list.push(s); }
    return list;
  }
  /** Bones of the hand as points with a thickness, for bumping into things. */
  _knobs(pose) { const j = this.S.at(pose), out = []; for (let i = 0; i < 5; i++) { const r = this.S.f[i].r; out.push([j[i][1], r[1]], [j[i][2], r[2]], [_v3(j[i][3], j[i][2], 0.12), r[2]]); } for (const [x, y, z, r] of [[0.013, -0.002, -0.054, 0.016], [-0.014, -0.002, -0.054, 0.016], [0.018, -0.008, -0.020, 0.018], [-0.022, -0.016, -0.026, 0.017], [0, 0, 0.030, 0.018]]) out.push([v(x * U, y * U, z * U), r * U]); return out; }

  /** What a way of holding costs: a wrist that bends too far, an arm turned inside out, anything in the way, the work hidden. */
  _cost(side, p, q, knobs, look) {
    const E = this.elbow(p, side), f = _b.copy(E).sub(p).normalize(), l = _c.copy(f).applyQuaternion(_q.copy(q).invert()); l.x *= side; let c = 0;
    const flex = Math.asin(clamp(l.y, -1, 1)), dev = Math.atan2(l.x, Math.max(0.05, l.z)); c += (flex / 0.80) ** 2 + (dev / 0.42) ** 2 + (l.z < 0.15 ? 8 * (0.15 - l.z) + 3 : 0);
    const T = v(-side, 0, 0).applyQuaternion(q), t = T.addScaledVector(f, -T.dot(f)).normalize(), u = v(0, 1, 0).addScaledVector(f, -f.y).normalize(), inside = this.B.r.clone().multiplyScalar(-side).addScaledVector(f, this.B.r.dot(f) * side).normalize(); const roll = Math.atan2(t.dot(inside), t.dot(u)); c += Math.max(0, Math.abs(roll - 0.55) - 1.15) ** 2 * 5;
    if (knobs) { let pen = 0; for (const [k, r] of knobs) { const w = _a.set(k.x * side, k.y, k.z).applyQuaternion(q).add(p); pen += Math.max(0, r - this.clear(w, r)); } for (const s of [0.08, 0.15]) { const w = _a.copy(p).lerp(E, s / L1); pen += Math.max(0, 0.024 - this.clear(w, 0.024)); } c += pen * 420; }
    if (look) { const mid = v(0, 0, -0.045 * U).applyQuaternion(q).add(p).sub(this.B.at), w = look.clone().sub(this.B.at), a = mid.angleTo(w); if (mid.length() < w.length() + 0.03) c += Math.max(0, 0.16 - a) * 9; }
    return c;
  }

  // ---------------------------------------------------------------- taking hold
  /** One way of holding a handle: slide along it, turn round it, thumb this way or that. */
  _onBar(H, o, S, side, x, el = null, g = null) {
    const a = v(...H.bar[0]), b = v(...H.bar[1]), at = o.localToWorld(a.lerp(b, x.t)), dir = v(...H.end).transformDirection(o.matrixWorld).multiplyScalar(x.thumb), E = (el || this.elbow(_v3s(at, S), side, v())).clone().sub(at), q = line(v(-0.93 * side, 0, -0.37), dir, E); q.premultiply(_q.setFromAxisAngle(dir, x.turn)); if (g) this._ease(g, dir, q);
    return { q, p: at.clone().sub(v(0.002 * side, this.palmY - x.r, -0.057 * U).applyQuaternion(q)) };
  }
  /** The grip tips over with the handle at once, but it does not spin with it, and it turns no faster than a wrist does. */
  _ease(g, dir, q) { if (!g.was) { g.was = q.clone(); g.dir = dir.clone().normalize(); return q; } const d = _t7.copy(dir).normalize(); g.was.premultiply(_q.setFromUnitVectors(g.dir, d)); g.dir.copy(d); const a = g.was.angleTo(q); if (a > 1e-5) g.was.slerp(q, Math.min(1 - Math.exp(-13 * this.dt), 6 * this.dt / a)); return q.copy(g.was); }
  /** Can you get to it from where you stand, and would you see your hand there? If not, no arm: never a sleeve on its own across the picture. */
  _inReach(p, h, side, cam, far = 0.59) { const k = h.inn > 0 && !h.away ? 1.1 : 0.93, l = _t7.copy(p).applyMatrix4(_m.copy(cam.matrixWorld).invert()), t = Math.tan(cam.fov * Math.PI / 360); if (l.z > -0.05 || far < 0.8 && (Math.abs(l.y) > -l.z * t * k || Math.abs(l.x) > -l.z * t * cam.aspect * k)) return false; return _t8.copy(this.B.at).addScaledVector(this.B.r, 0.185 * side).addScaledVector(UP, -0.215).distanceTo(p) < far * k; }
  /** No length of arm swings faster than an arm can, as you see it. */
  _swing(h, k, d, cq, dt) { const l = d.clone().applyQuaternion(_q.copy(cq).invert()), was = h[k]; if (!was) { h[k] = l; return d; } const a = was.angleTo(l), most = 6.5 * dt; if (a > most) { const ax = _t7.crossVectors(was, l); if (ax.lengthSq() < 1e-8) ax.set(0, 1, 0); was.applyAxisAngle(ax.normalize(), most + (a - most) * 0.12); } else was.copy(l); return d.copy(was).applyQuaternion(cq); }
  _pinched(at, w, n, from, side) { const P = pinchAt(this.pinch, w), nh = P.n.clone(), g = P.at.clone(); nh.x *= side; g.x *= side; const q = line(nh, n, from); return { q, p: at.clone().sub(g.applyQuaternion(q)), pose: P.pose }; }

  /** Work out from scratch how this hand holds this thing. */
  _plan(hand, it, other) {
    const { name } = it, raw = HOLD[name] || {}, tool = raw.bar || raw.pen, o = tool ? this._node(it.o) : it.o, H = tool ? this._local(raw, it.o) : raw, side = hand.side, B = this.B, S = this.shape(o), size = S.size ? S.size.clone().multiply(o.getWorldScale(v())) : v(0.02, 0.02, 0.02), mid = o.localToWorld(S.mid?.clone() || v()), side3 = B.r.clone().multiplyScalar(side), g = { o, prop: it.o, name, side, other, kind: '' };
    this.near = this._around(mid, [it.o]); const dims = [size.x, size.y, size.z].sort((a, b) => a - b), look = this.look;
    const best = (list, make, knobs = null) => { let top = null; for (const x of list) { const T = make(x), c = this._cost(side, T.p, T.q, knobs && this._knobs(T.pose || knobs), look) + (x.bias || 0) + (x.over || 0); if (!top || c < top.c) top = { c, x, T }; } g.c = top.c; return top; };
    if (H.ends) { const ax = v(1, 0, 0).transformDirection(o.matrixWorld), k = Math.sign(ax.dot(B.r) || 1) * side; g.kind = 'bar'; g.H = { bar: [[H.at[0] + H.ends * k, H.at[1], H.at[2]], [H.at[0] + H.ends * k, H.at[1], H.at[2]]], end: [-k, 0, 0], r: H.r }; g.x = { t: 0, thumb: 1, turn: 0, r: H.r }; g.loose = 0.62; return g; }
    if (H.treat) { g.kind = 'treat'; g.R = (dims[1] + dims[2]) / 4; g.w = clamp(dims[0] + 0.004, 0.010, 0.060); return g; }
    if (H.steady != null) {                                                                             // the other hand keeps it from rolling away: round its end, clear of the blade
      const from = side3.clone().multiplyScalar(0.85).addScaledVector(B.f, -0.40).addScaledVector(UP, 0.30).normalize(), n = B.f.clone().addScaledVector(from, -from.dot(B.f)).normalize(), T = this._pinched(mid.clone().addScaledVector(side3, H.steady), clamp(dims[1] * 0.86, 0.02, 0.074), n, from, side), inv = _m.copy(o.matrixWorld).invert().clone(); g.kind = 'pinch'; g.pl = T.p.clone().applyMatrix4(inv); g.ql = o.getWorldQuaternion(new Q()).invert().multiply(T.q); g.pose0 = T.pose; return g;
    }
    if (H.pen && !other) { g.kind = 'pen'; g.H = H; return g; }
    if (H.helper === 'nozzle' && other) { g.kind = 'bar'; g.H = { bar: [H.tip2, H.tip], end: H.end, r: 0.018 }; }
    else if (H.bar) { g.kind = 'bar'; g.H = H; }
    else if (H.wall != null || H.edge != null || (dims[2] > 0.15 && size.y < dims[2] * 0.35)) {
      g.kind = H.wall != null ? 'wall' : 'edge'; g.y = H.wall ?? H.edge ?? (S.box.min.y + S.size.y * 0.6); g.round = /Bowl|Plate|Tin/.test(name || ''); g.lean = 0;
      if (!H.two && !H.left && !other && size.x < 0.2 && size.z < 0.2) g.lean = 0.2; return this._edge(g, best);
    } else if (dims[2] > 2.6 * dims[1] && dims[1] < 0.030) {                                            // something long and thin nobody wrote down: hold the end that is up, or near you
      const i = [size.x, size.y, size.z].indexOf(dims[2]), a = S.mid.clone(), e = a.clone(); a.setComponent(i, S.box.min.getComponent(i)); e.setComponent(i, S.box.max.getComponent(i)); const wa = o.localToWorld(a.clone()), we = o.localToWorld(e.clone()), up = wa.y - we.y - (wa.dot(B.f) - we.dot(B.f)) * 0.5 > 0, grip = up ? a : e, tip = up ? e : a, dir = tip.clone().sub(grip).normalize();
      if (dims[1] < 0.010) { g.kind = 'pen'; const p = grip.clone().lerp(tip, 0.45); g.H = { pen: p.toArray(), end: dir.toArray(), r: dims[1] / 2 }; return g; }
      g.kind = 'bar'; g.H = { bar: [grip.clone().lerp(tip, 0.12).toArray(), grip.clone().lerp(tip, 0.38).toArray()], end: dir.toArray(), r: dims[1] / 2 };
    } else if (dims[0] > 0.036 && dims[0] < 0.10 && dims[2] > 0.085 && (dims[2] > dims[1] * 1.5 || dims[2] > 0.13)) {                                   // a packet, a jar, a carton: a hand round its waist
      const i = [size.x, size.y, size.z].indexOf(dims[2]), a = S.mid.clone(), b = a.clone(), l = S.size.getComponent(i); a.setComponent(i, S.box.min.getComponent(i) + l * 0.36); b.setComponent(i, S.box.min.getComponent(i) + l * 0.62); const dir = v().setComponent(i, 1), up = dir.clone().transformDirection(o.matrixWorld).y;
      g.kind = 'bar'; g.H = { bar: [a.toArray(), b.toArray()], end: dir.multiplyScalar(up < -0.3 ? -1 : 1).toArray(), r: dims[1] * 0.5 + 0.004, thumb: 1, wide: true };
    } else { g.kind = 'pinch'; g.w = Math.min(0.076, dims[2] < 0.05 ? dims[1] : dims[0]); if (H.halves) { g.w = 0.036; g.off = 0.020; } return this._pinch(g, best, mid); }
    const xs = []; for (const thumb of g.H.thumb ? [g.H.thumb] : [1, -1]) for (const t of g.H.wide ? [0.2, 0.7] : [0, 0.5, 1]) for (const turn of g.H.wide ? [-1.2, -0.9, -0.6, -0.3, 0, 0.3, 0.6, 0.9, 1.2] : [-1.1, -0.75, -0.45, -0.2, 0, 0.2, 0.45, 0.75, 1.1]) xs.push({ t, thumb, turn, r: g.H.r, bias: Math.abs(turn) * 0.25 + Math.abs(t - 0.4) * 0.3 });
    const T = best(xs, (x) => this._onBar(g.H, o, hand.here, side, x), mix(POSE.open, POSE.closed, g.H.wide ? 0.25 : 0.62)); g.x = { ...T.x, turn0: T.x.turn, t0: T.x.t }; return g;
  }
  /** A hold written down for the thing as it lies at home, in the thing's own space. */
  _local(H, o) {
    const m = this._home(o), P = (a) => v(...a).applyMatrix4(m).toArray(), out = { ...H, end: v(...H.end).transformDirection(m).toArray() }; if (H.bar) out.bar = H.bar.map(P); if (H.pen) out.pen = P(H.pen);
    out.tip = P([0.045, 0.036, 0]); out.tip2 = P([0.020, 0.036, 0]); return out;
  }
  _pinch(g, best, mid) {
    const { o, side } = g, B = this.B, xs = []; for (const yaw of [-0.9, -0.5, -0.1, 0.3, 0.7, 1.1]) for (const dip of [0.35, 0.7, 1.05]) xs.push({ yaw, dip, bias: Math.abs(yaw - 0.3) * 0.25 + Math.abs(dip - 0.75) * 0.5 }); const at = g.off ? mid.clone().addScaledVector(B.r, g.off * side) : mid; g.w0 = clamp(g.w + 0.010, 0.012, 0.078);
    const im = o.matrixWorld.clone().invert(), sz = this.shape(o).size;
    // thumb nearest you, fingers beyond: turn the pair about the way the hand comes in
    const turned = []; for (const x of xs) for (const spin of [-0.9, -0.45, 0, 0.45]) turned.push({ ...x, spin, bias: x.bias + Math.abs(spin + 0.2) * 0.2 });
    const T = best(turned, (x) => { const a = v().copy(B.f).multiplyScalar(Math.cos(x.yaw)).addScaledVector(B.r, -Math.sin(x.yaw) * side), from = a.clone().multiplyScalar(-Math.cos(x.dip)).addScaledVector(UP, Math.sin(x.dip)).normalize(), n = v().crossVectors(from, B.r).multiplyScalar(1); n.addScaledVector(from, -n.dot(from)).normalize().applyAxisAngle(from, x.spin * side); if (n.dot(B.f) < 0) n.negate(); const ln = n.clone().transformDirection(im), w = Math.abs(ln.x) * sz.x + Math.abs(ln.y) * sz.y + Math.abs(ln.z) * sz.z, W0 = g.off ? g.w0 : clamp(w + 0.010, 0.012, 0.078); x.w0 = W0; x.over = Math.max(0, w - 0.074) * 60; const T = this._pinched(at, W0, n, from, side); return T; }, POSE.reach);
    // from here on it is fixed to the thing, as fingers are
    const inv = _m.copy(o.matrixWorld).invert().clone(), oq = o.getWorldQuaternion(new Q()).invert(); g.pl = T.T.p.clone().applyMatrix4(inv); g.ql = oq.multiply(T.T.q); g.pose0 = T.T.pose; return g;
  }
  _edge(g, best) { g.x = { lean: g.kind === 'wall' ? 0 : 0.5 }; void best; return g; }

  /** Where the hand is right now for a plan, following the thing and easing towards more comfort. */
  _held(hand, g, dt) {
    const { o, side } = g, B = this.B; o.updateWorldMatrix(true, false);
    if (g.kind === 'bar') {
      const x = g.x; if (!HOLD[g.name]?.ends && (g.tick = (g.tick || 0) + dt) > 0.07) {                       // feel round for something better, a little at a time
        g.tick = 0; const K = this._knobs(hand.pose), c0 = (y) => { const T = this._onBar(g.H, o, hand.here, side, y); return this._cost(side, T.p, T.q, K, this.look) + Math.abs(y.turn) * 0.25 + Math.abs(y.t - x.t0) * 0.3; }; let c = c0({ ...x, turn: x.want ?? x.turn }), w = x.want ?? x.turn; for (const d of [-0.12, 0.12]) { const n = c0({ ...x, turn: w + d }); if (n < c - 0.01) { c = n; x.want = clamp(w + d, -1.5, 1.5); } }
      }
      if (x.want != null) x.turn = damp(x.turn, x.want, 5, dt); const el = this._calm(g, this.elbow(_v3s(o.localToWorld(v(...g.H.bar[0]).lerp(v(...g.H.bar[1]), x.t)), hand.here), side, v()), dt), T = this._onBar(g.H, o, hand.here, side, x, el, g); this._settle(g, T, x, side); return { ...T, key: 'bar', from: mix(POSE.open, POSE.closed, g.H.r > 0.02 ? 0 : 0.12), to: POSE.closed };
    }
    if (g.kind === 'pen') {
      const at = o.localToWorld(v(...g.H.pen)), dir = v(...g.H.end).transformDirection(o.matrixWorld), P = pinchAt(this.pinch, g.H.r * 2 + 0.001), E = this._calm(g, this.elbow(hand.inn > 0 ? hand.here : at, side, v()), dt).sub(at).normalize(); const d = v(-0.42 * side, -0.60, -0.68).normalize(), q = this._ease(g, dir, line(d, dir, E.addScaledVector(B.r, 0.35 * side))); const gr = P.at.clone(); gr.x *= side;
      const pose = P.pose.slice(); for (let i = 8; i < 16; i++) pose[i] += i % 4 === 3 ? 0 : 0.22; return { q, p: at.clone().sub(gr.applyQuaternion(q)), pose, key: 'pen' };
    }
    if (g.kind === 'treat') {                                                                          // up in front of your face, held by its lower corner: thumb on this side, fingers behind
      const m = B.cam.matrixWorld, r = v().setFromMatrixColumn(m, 0), u = v().setFromMatrixColumn(m, 1), f = v().setFromMatrixColumn(m, 2).negate(), S = this.shape(o), at = o.localToWorld((g.mid ||= S.mid.clone()).clone()).addScaledVector(r, 0.52 * g.R * side).addScaledVector(u, -0.72 * g.R), from = r.clone().multiplyScalar(0.52 * side).addScaledVector(u, -0.85).addScaledVector(f, 0.10).normalize(), n = f.addScaledVector(from, -f.dot(from)).normalize(), T = this._pinched(at, g.w, n, from, side); return { ...T, from: T.pose, to: mix(T.pose, POSE.closed, 0.30), key: 'treat' };
    }
    if (g.kind === 'pinch') {                                                                          // the fingertips stay where they are on it; the hand behind them turns at its own pace
      const p = o.localToWorld(g.pl.clone()), q = o.getWorldQuaternion(new Q()).multiply(g.ql), at = o.localToWorld((g.mid ||= this.shape(o).mid?.clone() || v()).clone()), gr = at.clone().sub(p).applyQuaternion(_q3.copy(q).invert()); if (!g.was) g.was = q.clone(); else { const a = g.was.angleTo(q); if (a > 1e-5) g.was.slerp(q, Math.min(1 - Math.exp(-13 * this.dt), 5.5 * this.dt / a)); }
      return { p: at.sub(gr.applyQuaternion(g.was)), q: g.was.clone(), from: g.pose0, to: mix(g.pose0, POSE.closed, 0.42), key: 'pinch' };
    }
    // by the edge or round the wall: on this hand's side of it, wherever that is now
    const S = this.shape(o), sc = o.getWorldScale(_a).x, out = B.r.clone().multiplyScalar(side), back = g.name === 'Basket' ? 0.95 : g.kind === 'wall' ? 0.10 : 0.12, dir = out.clone().addScaledVector(B.f, -back); if (g.name === 'Basket') dir.copy(B.f).multiplyScalar(-0.62).addScaledVector(out, 0.78); dir.normalize();
    const l = dir.clone().transformDirection(_m.copy(o.matrixWorld).invert()), c = S.mid.clone().setY(g.y), hx = S.size.x / 2, hz = S.size.z / 2, reach = g.round ? Math.max(hx, hz) : Math.min(hx / Math.max(1e-3, Math.abs(l.x)), hz / Math.max(1e-3, Math.abs(l.z))), at = c.add(v(l.x, 0, l.z).normalize().multiplyScalar(reach)), w = o.localToWorld(at), n = dir.clone().setY(0).normalize(); void sc;
    if (g.kind === 'wall') {                                                                           // palm to the side of it, fingers round the far side, thumb over the rim
      const z = v().crossVectors(UP, n).multiplyScalar(-side); if (z.dot(B.f) > 0) z.negate(); z.addScaledVector(UP, 0.30).normalize(); const y = n.clone().addScaledVector(UP, -0.28); y.addScaledVector(z, -y.dot(z)).normalize(); const q = new Q().setFromRotationMatrix(_m.makeBasis(v().crossVectors(y, z), y, z)), p = w.clone().sub(v(0.004 * side, this.palmY - 0.004, -0.060 * U).applyQuaternion(q)), T = { p, q }; this._settle(g, T, g.x, side); return { ...T, from: mix(POSE.flat, POSE.open, 0.5), to: mix(POSE.relaxed, POSE.closed, 0.45), key: 'wall' };
    }
    const lift = this._floor(w.x, w.z, w.y), low = lift == null ? 1 : smoothstep(w.y - lift, 0.012, 0.060); g.x.low = damp(g.x.low ?? low, low, 9, dt);                            // lying on the table there is no getting under it: fingers at its side, then under as it comes up
    const lean = (1 - g.x.low) * 1.15, nn = UP.clone().multiplyScalar(-Math.cos(lean)).addScaledVector(n, Math.sin(lean) * 0.9).normalize(), from = n.clone().addScaledVector(UP, 0.18 + 0.75 * (1 - g.x.low)).normalize(), T = this._pinched(w.addScaledVector(n, -0.012), Math.max(0.016, Math.min(0.03, S.size.y * 0.5) + 0.012), nn, from, side); return { ...T, from: T.pose, to: mix(T.pose, POSE.closed, 0.30), key: 'edge' };
  }
  /** The palm comes down on the thing until it lies against it, not a millimetre further. */
  _settle(g, T, x, side) {
    const S = this.shape(g.o); if (S.empty) return; if (x.rest == null || Math.abs((x.restAt ?? 9) - x.turn) > 0.12 || (x.look = (x.look || 0) + 1) > 40) {
      const y = v(0, 1, 0).applyQuaternion(T.q), at = T.p.clone().addScaledVector(y, 0.035); let go = 0.035; for (let i = 0; i < 14; i++) { let d = 0.06; for (const k of this.palm) d = Math.min(d, S.far(_a.set(k.x * side, k.y, k.z).applyQuaternion(T.q).add(at), 0.06)); if (d < 0.0008 || go < -0.035) break; const m = Math.min(d * 0.98, 0.012); go -= m; at.addScaledVector(y, -m); }
      x.rest = x.rest == null ? go : x.rest; x.goal = go; x.restAt = x.turn; x.look = 0;
    }
    x.rest = damp(x.rest, x.goal, 14, this.dt || 0.016); T.p.addScaledVector(v(0, 1, 0).applyQuaternion(T.q), x.rest);
  }

  /** Close the fingers round what is there; asked again now and then, because things move. */
  _fingers(hand, T, g, dt) {
    if (T.pose && !T.to) return T.pose; hand.fit = (hand.fit ?? 0) - dt; if (hand.fit > 0 && hand.fitFor === g && hand.fitted) return hand.fitted;
    const S = g?.o ? this.shape(g.o) : null, W = _mm.compose(T.p, T.q, _one), far = (p, max) => { const d = this.clear(p, max); return S && !S.empty ? Math.min(d, S.far(p, d)) : d; }; this.near = this._around(T.p, g?.prop ? [g.prop] : [], 0.13);
    const loose = g?.loose; hand.fitted = this.S.close(W, hand.side, T.from, loose ? mix(T.from, T.to, loose) : T.to, far); hand.fitFor = g; hand.fit = 0.11 + Math.random() * 0.05; return hand.fitted;
  }

  // ---------------------------------------------------------------- nothing in it
  /** What the pointer rests on: a prop, the food, the table. */
  _under() {
    const { game } = this, ray = game.input.rayFromPointer(), rc = this.rc ||= new THREE.Raycaster(); let best = null; rc.ray.copy(ray); rc.far = 1.15;
    for (const [x0, x1, z0, z1, h] of FLAT) { const t = (h - ray.origin.y) / ray.direction.y; if (t > 0 && t < 1.15) { const x = ray.origin.x + ray.direction.x * t, z = ray.origin.z + ray.direction.z * t; if (x > x0 && x < x1 && z > z0 && z < z1 && (!best || t < best.t)) best = { t, p: v(x, h, z), n: UP }; } }
    const list = this._loose().filter(([, o]) => o.visible && o.parent && o.getWorldPosition(_a).distanceTo(ray.origin) < 1.6).map(([, o]) => o); for (const h of rc.intersectObjects(list, true)) { const m = h.object.material; if (!h.object.isMesh || !m || m.visible === false || (m.transparent && m.opacity < 0.35) || h.object.userData.fx) continue; let vis = true; for (let q = h.object; q; q = q.parent) if (!q.visible) vis = false; if (!vis) continue; if (!best || h.distance < best.t) best = { t: h.distance, p: h.point.clone(), n: h.face ? h.face.normal.clone().transformDirection(h.object.matrixWorld) : UP, o: h.object }; break; }
    const hv = input_(game), n = hv?.face ? hv.face.normal.clone().transformDirection(hv.object.matrixWorld) : null; if (hv && (!best || hv.distance < best.t + 0.02) && (!n || Math.abs(n.y) < 0.75)) best = { t: hv.distance, p: hv.point.clone(), n: n && n.dot(ray.direction) < 0 ? n : ray.direction.clone().negate(), o: hv.object, front: true };
    return best;
  }
  /** Fingers towards something in front of you: a door, a dial, a drawer. */
  _toward(p, side, roll) { const S = this.B.at.clone().addScaledVector(this.B.r, 0.185 * side).addScaledVector(UP, -0.215), z = p.clone().sub(S).normalize().negate().addScaledVector(UP, 0.10).normalize(), up = UP.clone().addScaledVector(z, -UP.dot(z)).normalize(), x = v().crossVectors(up, z).normalize(); return new Q().setFromRotationMatrix(_m.makeBasis(x, v().crossVectors(z, x), z)).multiply(_q.setFromEuler(_e.set(0, 0, roll * side))); }
  /** Nothing to lean on and nothing to do: hands held loosely at the bottom of the view, swinging a little as you walk. */
  _ready(hand, hit) {
    const cam = this.B.cam, side = hand.side, w = this.game.walker, on = w?.on, D = on ? 0.34 : 0.36, th = Math.tan(cam.fov * Math.PI / 360) * D, ph = on ? w.stride * Math.PI + (side > 0 ? 0 : Math.PI) : 0, b = on ? w.bob : 0;
    const l = v(side * Math.min(on ? 0.205 : 0.27, th * cam.aspect * (on ? 0.62 : 0.76)), -th * (on ? 1.02 : 1.05) + Math.abs(Math.cos(ph)) * 0.006 * b, -D - Math.sin(ph) * 0.030 * b), up = hand.lift = damp(hand.lift || 0, on && side > 0 && hit ? 1 : 0, 7, this.dt); l.y += up * 0.030; l.z -= up * 0.045; l.x -= up * 0.030;
    const q = cam.getWorldQuaternion(new Q()).multiply(_q.setFromEuler(_e.set(0.26 + up * 0.10 + Math.sin(ph) * 0.05 * b, 0.30 * side, (0.42 + up * 0.15) * side))); return { p: l.applyMatrix4(cam.matrixWorld), q, pose: mix(mix(POSE.relaxed, POSE.closed, 0.10), POSE.reach, up), ready: true };
  }
  /** Palm down, fingers away from the elbow, tipped forward by dip. */
  _down(p, side, dip = 0.3, yaw = 0, ahead = 0) {
    const E = this.elbow(p, side), f = _b.copy(p).sub(E).setY(0).normalize().lerp(this.B.f, ahead).normalize().applyAxisAngle(UP, yaw), z = f.clone().multiplyScalar(-Math.cos(dip)).addScaledVector(UP, Math.sin(dip)), x = v().crossVectors(UP, z).normalize(); return new Q().setFromRotationMatrix(_m.makeBasis(x, v().crossVectors(z, x), z));
  }
  _freeHand(hand, dt, hit) {
    const F = hand.free, side = hand.side, { input } = this.game, J = hit.job, mood = J?.kind || (this.mood === 'pinch' && !hit.o && !input.hovered && !input.down ? 'idle' : this.mood) || 'finger', down = J ? (J.press ?? 1) > 0.5 : input.down, over = !!input.hovered; let pose, at, q, spot;
    F.press = damp(F.press ?? 0, down ? 1 : 0, down ? 26 : 12, dt);
    if (J) {
      const a = J.at; if (mood === 'pinch') { const g = pinchAt(this.pinch, J.w ?? 0.012); at = a; q = this._down(a, side, J.dip ?? 0.6, (J.yaw ?? 0.1) * side); pose = g.pose; spot = g.at.clone(); spot.x *= side; }
      else { at = a; q = this._down(a, side, J.dip ?? (mood === 'cup' ? 0.10 : 0.18), (J.yaw ?? (mood === 'cup' ? 0.30 : 0)) * side, mood === 'cup' ? 0 : 0.6); pose = J.pose || (mood === 'cup' ? mix(POSE.relaxed, POSE.closed, 0.12) : POSE.press); spot = v(0.002 * side, this.palmY, -0.046 * U); }
    } else if (hit.front) {
      const act = input.active, dial = act?.onDrag && act.obj; if (dial) { const c = dial.getWorldPosition(v()).addScaledVector(hit.n, 0.012), g = pinchAt(this.pinch, 0.026); at = c; q = this._toward(c, side, 0.55 + 0.75 * Math.sin(dial.rotation.z)); pose = g.pose; spot = g.at.clone(); spot.x *= side; }
      else { at = hit.p.clone().addScaledVector(hit.n, 0.004 + 0.022 * (1 - F.press)); q = this._toward(at, side, 0.45); pose = mix(POSE.reach, POSE.point, 0.25 + 0.2 * F.press); this.S.at(pose, 0); spot = this.S.pad(0, v()).lerp(this.S.j[0][3], 0.6); spot.x *= side; }
      return { p: at.clone().sub(spot.applyQuaternion(q)), q, pose, soft: true };
    } else if (mood === 'pinch') {
      const g = pinchAt(this.pinch, 0.030 - 0.020 * F.press); at = hit.p.clone().addScaledVector(hit.n, 0.003).addScaledVector(UP, 0.018 * (1 - F.press)); q = this._down(at, side, 0.60 + 0.08 * F.press, 0.10 * side); pose = g.pose; spot = g.at.clone(); spot.x *= side;
    } else if (mood === 'palm' || mood === 'cup') {
      const hi = mood === 'cup' ? 0.020 : 0; at = hit.p.clone(); if (hand === this.left || this.both) at.addScaledVector(this.B.r, 0.047 * side); at.y += hi + 0.030 * (1 - F.press); q = this._down(at, side, mood === 'cup' ? 0.10 : 0.12 + 0.10 * F.press, mood === 'cup' ? 0.30 * side : 0, mood === 'cup' ? 0 : 0.6); pose = mood === 'cup' ? mix(POSE.relaxed, POSE.closed, 0.12) : POSE.press; spot = v(0.002 * side, this.palmY, -0.046 * U);
    } else {
      at = hit.p.clone().addScaledVector(hit.n, 0.004).addScaledVector(UP, 0.020 * (1 - F.press)); pose = mood === 'idle' ? mix(POSE.relaxed, POSE.hover, 0.35) : over ? POSE.reach : POSE.hover; if (down) pose = mix(POSE.hover, POSE.point, 0.45); q = this._down(at, side, 0.40 + 0.12 * F.press, 0.14 * side); this.S.at(pose, 0); spot = this.S.pad(0, v()).lerp(this.S.j[0][3], 0.4); spot.x *= side;
    }
    const p = at.clone().sub(spot.applyQuaternion(q)); this._push(hand, p, q, pose, dt); this._over(hand, p, dt); return { p, q, pose, soft: true };
  }
  /** The arm goes over a rim, never through it: the whole hand rises until wrist and forearm are clear. */
  _over(hand, p, dt) {
    const F = hand.free; let up = 0; if (this.near.length) { const E = this.elbow(p, hand.side, v()); for (; up < 0.15; up += 0.010) { let hit = false; for (const t of [0, 0.08, 0.16, 0.25, 0.35, 0.46, 0.58]) { const c = _t5.copy(p).lerp(E, t), r = 0.015 + 0.012 * t; c.y += up * (1 - t * 0.35); if (this._bump(c, r + 0.002) < r) { hit = true; break; } } if (!hit) break; } }
    F.up = damp(F.up || 0, up, up > (F.up || 0) ? 18 : 6, dt); p.y += F.up;
  }
  /** Out of the way of anything solid. */
  _push(hand, p, q, pose, dt) {
    this.near = this._around(p, hand === this.right && this.lead ? [this.lead.o] : this.lead ? [this.lead.o] : [], 0.14); const K = this._knobs(pose), at = v(), want = v();
    for (let n = 0; n < 3; n++) { let worst = 0; want.set(0, 0, 0); for (const [k, r] of K) { const w = v(k.x * hand.side, k.y, k.z).applyQuaternion(q).add(p).add(at), d = this.clear(w, r + 0.001, _hitp); if (d < r) { const dir = w.clone().sub(_hitp); if (dir.lengthSq() < 1e-9) dir.copy(UP); dir.normalize(); if (dir.y < -0.2) dir.copy(UP); const m = r - d; if (m > worst) { worst = m; want.copy(dir).multiplyScalar(m); } } } if (!worst) break; at.add(want); }
    const F = hand.free; F.push = (F.push ||= v()).lerp(at, 1 - Math.exp(-dt * (at.lengthSq() > F.push.lengthSq() ? 30 : 7))); p.add(F.push);
  }
  /** A hand with nothing to do lies on the table beside the work, fingers draped over whatever is under them. Never in the scales or under the bowl: it looks for a free place, or waits in your lap. */
  _rest(hand) {
    const cam = this.B.cam, side = hand.side, L = hand.lay ||= { p: v(), eye: v(), t: -9, ok: false }, eye = _a.set(0.6 * side, -0.58, 0.5).unproject(cam).sub(this.B.at).normalize(); const moved = eye.distanceTo(L.eye) > 0.10 || L.at?.distanceTo(this.B.at) > 0.06;
    if (moved || this.time - L.t > 0.7) {
      const was = L.ok && !moved ? this._layAt(hand, L.ndc) : null; L.t = this.time; if (!was) { L.ok = false; L.eye.copy(eye); (L.at ||= v()).copy(this.B.at); for (const n of REST) { const T = this._layAt(hand, n); if (T) { L.ok = true; L.ndc = n; L.T = T; break; } } }
    }
    return L.ok ? { p: L.T.p.clone(), q: L.T.q.clone(), from: POSE.open, to: mix(POSE.relaxed, POSE.closed, 0.2) } : null;
  }
  _layAt(hand, [nx, ny]) {
    const side = hand.side, n = v(nx * side, ny, 0.5).unproject(this.B.cam).sub(this.B.at).normalize(), t = (TABLE_Y - this.B.at.y) / n.y; if (!(t > 0.05 && t < 1.0)) return null; const p = this.B.at.clone().addScaledVector(n, t), [x0, x1, z0, z1, h] = FLAT[0]; if (p.x < x0 - 0.25 || p.x > x1 + 0.25 || p.z < z0 || p.z > z1 + 0.35) return null;
    p.x = clamp(p.x, x0 + 0.06, x1 - 0.06); p.z = clamp(p.z, z0 + 0.1, z1 - 0.045); const w = p.setY(h - this.low + 0.001), q = this._down(w, side, 0.03, 0.22 * side); w.sub(v(0, 0, -0.05 * U).applyQuaternion(q)).setY(h - this.low + 0.001);
    const near = this._around(w, this.lead ? [this.lead.o] : [], 0.16).filter((s) => s.size.y > 0.017), dough = this.game.session?.sheetPivot, dw = dough?.visible && dough.parent ? dough.getWorldPosition(v()) : null; if (dw && Math.hypot(w.x - dw.x, w.z - dw.z) < 0.125) return null; const bits = this._bits(w, dough); if (near.length || bits.length) { const E = this.elbow(w, side), K = [...this._knobs(POSE.relaxed).map(([k, r]) => [v(k.x * side, k.y, k.z).applyQuaternion(q).add(w), r]), ...[0.2, 0.4, 0.6].map((k) => [w.clone().lerp(E, k), 0.034])]; for (const s of near) for (const [k, r] of K) if (s.far(k, r + 0.006) < r + 0.004) return null; for (const b of bits) for (const [k, r] of K) if (Math.hypot(k.x - b.x, k.z - b.z) < r + b.r + 0.004) return null; }
    return { p: w, q };
  }

  /** Pieces of dough and biscuits lying about, as rounds on the table: nobody rests a hand on those. */
  _bits(p, but) {
    const s = this.game.session, out = [], add = (o) => { if (!o?.parent || !o.visible || o === but) return; const c = this._size(o); if (!c) return; const w = o.localToWorld(_t5.copy(c.c)); if (Math.hypot(w.x - p.x, w.z - p.z) < 0.28 && Math.abs(w.y - p.y) < 0.15) out.push({ x: w.x, z: w.z, r: c.r }); };
    for (const [n, o] of this._loose()) if (n === 'loose' && o !== but) { let d = false; o.traverse((m) => { if (m.userData.dough) d = true; }); if (d) add(o); } for (const c of s?.state?.cookies || []) add(c.holder); return out;
  }
  _size(o) {
    const M = this.sizes ||= new WeakMap(), was = M.get(o); if (was && this.time - was.t < 1.5) return was.r ? was : null; o.updateWorldMatrix(true, true); const b = new THREE.Box3().setFromObject(o); const s = b.getSize(v()), c = b.isEmpty() ? null : { t: this.time, r: Math.max(s.x, s.z) / 2, c: o.worldToLocal(b.getCenter(v())) }; M.set(o, c || { t: this.time, r: 0 }); return c;
  }

  // ---------------------------------------------------------------- every frame
  update(dt) {
    if (!this.pair) return; const { game } = this, { engine: { camera: cam }, walker, input } = game; this.time += dt; { const ph = game.session?.phase, w = this.wish?.phase === ph ? this.wish : null, m = MOOD[ph]; if (ph !== this._ph) { this._ph = ph; if (!w) this.wish = null; } this.mood = w ? w.kind : m?.[0] || null; this.both = w ? w.both : !!m?.[1]; } this.dt = dt; cam.updateMatrixWorld(); this._body(cam); const [R, L] = this.pair, ses = game.session, table = !walker?.on && (ses?.phase || this.awake) && this.mood !== 'off' && !document.querySelector('.board, .shop.on, .viewfinder');
    const things = this.off || this.mood === 'off' ? [] : this._busy(dt), act = this.acts[0], first = things[0], plan = new Map(), hit = table && !first?.tool && !first?.kept ? this._under() : null, live = !this.off && this.mood !== 'off' && !!ses && !document.querySelector('.board, .shop.on, .viewfinder') && (walker?.on ? !walker.still : table); this.look = null;
    this.tools = things.filter((t) => t.tool === 3 || HOLD[t.name]?.tool === 3 || t.name === 'Cutter'); if (first) { const c = input.locked ? null : this._under(); if (HOLD[first.name]?.tool === 3 && c) this.look = c.p; }
    game.input.cursorEl.classList.toggle('tool', !!table && !!this.tools?.length); const lead = first && (HOLD[first.name]?.left ? L : R), Hf = first && (HOLD[first.name] || {}); if (first?.o !== this.lead?.o) this.since = this.time; this.lead = first || null; if (first) { plan.set(lead, { it: first }); if (Hf.two || Hf.ends || Hf.helper || Hf.halves || (!Hf.bar && !Hf.pen && !Hf.left && this._wide(first.o))) plan.set(lead === R ? L : R, { it: first, other: true }); }
    const spare = first ? (lead === R ? L : R) : null, next = spare && !plan.has(spare) && things.find((t) => t !== first && !this._child(t.o, first.o) && !this._wide(t.o) && t.tool < 3); if (next) plan.set(spare, { it: next });
    if (table && !plan.has(L)) { const b = ses.k?.p?.Bowl, w = first ? first.o.getWorldPosition(_a) : hit?.p; if (b?.visible && w && first?.o !== b && first?.tool === 3) { const c = b.getWorldPosition(_b); if (Math.hypot(w.x - c.x, w.z - c.z) < 0.2 && w.y - c.y < 0.36 && w.y > c.y - 0.05) plan.set(L, { it: { o: b, name: 'Bowl' }, other: true }); } }     // steady the bowl
    if (act) { act.t += dt; if (act.t > act.dur) this.acts.shift(); else plan.set(first && lead === R ? L : R, { act }); }
    if (hit) { const x = hit.p.clone().project(cam).x; if (this.side == null || this.side > 0 && x < -0.20 || this.side < 0 && x > 0.03) this.side = x < -0.20 ? -1 : 1; } const P1 = this.side < 0 && !this.both ? L : R;                    // whatever is on your left is the left hand's
    if (table && hit && !plan.has(P1) && !input.locked) plan.set(P1, { free: hit });
    if (table && !plan.has(L)) plan.set(L, this.both && plan.get(R)?.free ? { free: hit } : { rest: true });
    if (table && !plan.has(R)) plan.set(R, { rest: true });

    if (table && this._job) for (const h of this.pair) { const J = this._job(h.side); if (J) plan.set(h, { free: { job: J, p: J.at, n: UP } }); }

    if (this.few) for (const [h, P] of [...plan]) if (!(P.act && (P.act.kind === 'swing' || walker?.on) || P.it || P.free && (P.free.job || this.both && this.mood === 'palm' && input.down))) plan.delete(h);
    if (live && !this.few) for (const h of this.pair) if (!plan.has(h)) plan.set(h, { ready: true });
    const aim = walker?.on && !walker.still && input.hovered;

    for (const h of this.pair) {
      const P = plan.get(h), side = h.side; let T = null, id = null; h.still = false;
      if (P?.act) { T = this._reach(h, P.act); id = P.act.id; }
      else if (P?.it && !walker?.on && !this._inReach(P.it.o.localToWorld((this.shape(P.it.o).mid?.clone() || v())), h, side, cam)) T = null;
      else if (P?.it) {
        const { o, name } = P.it, key = o.uuid + name + (P.other ? 'b' : ''); if (h.grip?.key !== key) { h.grip = this._plan(h, P.it, P.other); h.grip.key = key; h.fit = 0; }
        T = this._held(h, h.grip, dt); id = key; h.still = true; h.want = this._fingers(h, T, h.grip, dt); if (h.k < 0.55) h.want = mix(h.want, POSE.reach, 1 - h.k / 0.55);                            // open on the way, close on arrival
      } else if (P?.free) { T = this._freeHand(h, dt, P.free); id = 'free'; h.want = T.pose; h.grip = null; }
      else if (P?.rest || P?.ready) { T = P.rest ? this._rest(h) : null; id = 'rest'; h.grip = null; if (T) h.want = this._fingers(h, T, null, dt); else { T = this._ready(h, aim); id = 'ready'; h.want = T.pose; } }
      if (T && P.act) h.want = T.pose;
      const cq = cam.getWorldQuaternion(new Q()), iq = cq.clone().invert(); let there = !!T && (P?.ready || this._inReach(T.p, h, side, cam, walker?.on ? 0.92 : 0.59)); if (!there) { if (!T) h.grip = null; h.still = false; if (h.inn <= 0) { h.root.visible = false; h.id = null; h.free.on = false; h.el = null; continue; } h.want = mix(h.want, POSE.relaxed, 1 - Math.exp(-dt * 9)); T = {}; }
      // a free hand glides after the pointer and tips into the movement
      if (T.soft) { const F = h.free; if (!F.on || F.p.distanceTo(T.p) > 0.4) { F.p.copy(T.p); F.v.set(0, 0, 0); F.q.copy(T.q); F.on = true; } const w = 2 * Math.PI * 4.6, n = Math.min(8, Math.max(1, Math.ceil(dt * 120))), s = dt / n; for (let i = 0; i < n; i++) { F.v.addScaledVector(_a.copy(T.p).sub(F.p), w * w * s).multiplyScalar(Math.max(0, 1 - 2 * w * s)); F.p.addScaledVector(F.v, s); } F.q.slerp(T.q, 1 - Math.exp(-dt * 12)); const sp = Math.min(1, F.v.length() / 0.8); T.p = F.p.clone(); T.q = F.q.clone().multiply(_q.setFromEuler(_e.set(-0.10 * sp, 0, clamp(-F.v.dot(this.B.r) * 0.16, -0.2, 0.2)))); } else if (there) h.free.on = false;
      // targets live in the world, the way there in the view: turning your head never leaves a hand behind
      { const to = _t6.copy(T.p ?? h.here).applyMatrix4(cam.matrixWorldInverse.copy(cam.matrixWorld).invert()); if (there && h.inn > 0 && (h.away === id || h.id !== id && to.distanceTo(h.p) > 0.40)) { h.away = id; there = false; } else if (there) { const jump = h.inn > 0 && h.id === id && h.tw ? h.tw.distanceTo(T.p) : 0; h.away = null; if (jump > 0.10) h.id = 0; h.go(id, to, iq.multiply(T.q)); (h.tw ||= v()).copy(T.p); } } if (h.fresh) for (let i = 0; i < 21; i++) { h.pose[i] = h.want[i] + (POSE.reach[i] - h.want[i]) * 0.7; h.vel[i] = 0; }
      h.settle(dt); h.fingers(dt); const S0 = _t6.copy(this.B.at).addScaledVector(this.B.r, 0.185 * side).addScaledVector(UP, -0.34).addScaledVector(this.B.f, -0.10).applyMatrix4(cam.matrixWorldInverse), back_ = S0.sub(h.p).normalize(), edge = h.inn <= 0 || h.inn >= 1; if (edge && !(there && h.inn >= 1)) h.len = this._out(h, back_, cam);
      h.inn = clamp(h.inn + (there ? 1 : h.away ? -1.5 : -1) * dt / clamp(h.len / 1.5, 0.20, 0.52), 0, 1); const in_ = h.inn * h.inn * (3 - 2 * h.inn), far = h.off.length(); h.k = there ? Math.min(h.inn, 1 - clamp(far / 0.12, 0, 1)) : 0; h.root.visible = h.inn > 0; if (!h.root.visible) { h.el = null; continue; }
      const slide = back_.clone().multiplyScalar(h.len * (1 - in_)).applyQuaternion(cq), wp = h.here.copy(h.p).applyMatrix4(cam.matrixWorld), wq = h.wq.copy(cq).multiply(h.q); if (!h.still) wp.y += Math.sin(h.t * 1.7) * 0.0007; { const m = Math.max(smoothstep(far, 0.004, 0.03), 1 - in_); if (m > 0 && !h.still) this._float(h, wp, wq, m); }
      // the arm is worked out where the hand belongs, and slides in and out as it is
      this.near = this._around(wp, first ? [first.o] : [], 0.30); if (h.fresh) { h.el = null; h.armv = h.shv = null; h.fresh = false; }
      const E = this._calm(h, this.elbow(wp, side, v(), true), dt), arm = E.sub(wp).normalize(), back = v(0, 0, 1).applyQuaternion(wq), ang = back.angleTo(arm), lim = 1.0; if (ang > lim) { const ax = v().crossVectors(back, arm).normalize(); arm.copy(back).applyAxisAngle(ax, lim + (ang - lim) * 0.25); }
      this._swing(h, 'armv', arm, cq, dt);
      // each length of arm follows the one before it by the shortest way, so nothing can turn over
      const aq = _q2.setFromUnitVectors(back, arm).multiply(wq), el = wp.clone().addScaledVector(arm, 0.268 * U), sh = _a.copy(this.B.at).addScaledVector(this.B.r, 0.185 * side).addScaledVector(UP, -0.215).addScaledVector(this.B.f, -0.03).sub(el), sl = sh.length(), long = clamp((sl + 0.04) / 0.497, 0.5, 2.2);          // the sleeve runs on to the shoulder, near or far
      sh.addScaledVector(this.B.f, -0.55 * Math.max(0, 0.34 - sl)).addScaledVector(UP, -0.25 * Math.max(0, 0.34 - sl)).normalize(); { const c = arm.angleTo(sh), most = 1.6; if (c > most) { const ax = v().crossVectors(arm, sh); if (ax.lengthSq() < 1e-6) ax.copy(this.B.r); sh.copy(arm).applyAxisAngle(ax.normalize(), most); } } this._swing(h, 'shv', sh, cq, dt);
      h.root.position.copy(h.wp.copy(wp).add(slide)); h.root.quaternion.identity(); h.rig.quaternion.copy(wq);
      h.wrist(wq, aq, _q3.setFromUnitVectors(arm, sh).multiply(aq), long); for (const m of h.meshes) m.castShadow = !walker?.on;
    }
  }
  /** On the way from one thing to another: over the table, never through it. */
  /** how far back along the arm a hand has to go to be out of the picture */
  _out(h, dir, cam) { const tip = v(0, 0, -0.15).applyQuaternion(h.q).add(h.p), gone = (p) => { if (p.z > -0.03) return true; const q = _t7.copy(p).applyMatrix4(cam.projectionMatrix); return Math.abs(q.x) > 1.12 || q.y < -1.12; }; for (let s = 0.12; s < 0.9; s += 0.04) if (gone(_t8.copy(tip).addScaledVector(dir, s)) && gone(_t8.copy(h.p).addScaledVector(dir, s))) return s + 0.03; return 0.9; }
  _float(h, wp, wq, k = 1) { let lift = 0; for (const k of [v(0, -0.02, -0.12), v(0, -0.018, -0.05), v(-0.05 * h.side, -0.02, -0.05), v(0, -0.02, 0.02)]) { const w = k.applyQuaternion(wq).add(wp), f = this._floor(w.x, w.z, w.y); if (f != null) lift = Math.max(lift, f + 0.004 - w.y); } wp.y += lift * k; }
  /** Reaching for something in the room: out, touch or close, and back. */
  _reach(h, a) {
    if (a.kind === 'swing') { const p = a.node.localToWorld(a.l.clone()), g = pinchAt(this.pinch, 0.030), q = this._toward(p, h.side, 0.55), s = g.at.clone(); s.x *= h.side; const S0 = this.B.at.clone().addScaledVector(this.B.r, 0.185 * h.side).addScaledVector(UP, -0.215), d = p.clone().sub(S0), L = d.length(); if (L > 0.66) p.copy(S0).addScaledVector(d, 0.66 / L); return { q, p: p.sub(s.applyQuaternion(q)), pose: mix(g.pose, POSE.closed, 0.35) }; }
    const side = h.side, S = this.B.at.clone().addScaledVector(this.B.r, 0.185 * side).addScaledVector(UP, -0.215), dir = a.p.clone().sub(S), far = dir.length(); dir.normalize(); const k = Math.min(1, a.t / a.dur), out = jerk(Math.min(1, k / 0.55)), at = S.clone().addScaledVector(dir, Math.min(far, 0.62) - (1 - out) * 0.12); const z = dir.clone().negate().addScaledVector(UP, 0.12).normalize(), up = UP.clone().addScaledVector(z, -UP.dot(z)).normalize(), x = v().crossVectors(up, z).normalize(), q = new Q().setFromRotationMatrix(_m.makeBasis(x, v().crossVectors(z, x), z));
    const tip = a.kind === 'tip'; q.multiply(_q.setFromEuler(_e.set(0, 0, (tip ? 0.25 : 0.7) * side))); const pose = tip ? mix(POSE.point, POSE.hover, 0.35) : k > 0.5 ? mix(POSE.reach, POSE.closed, 0.45 * smoothstep(k, 0.5, 0.75)) : POSE.reach; let g; if (tip) { this.S.at(pose, 0); g = this.S.j[0][3].clone(); } else g = pinchAt(this.pinch, 0.05).at.clone(); g.x *= side; return { q, p: at.sub(g.applyQuaternion(q)), pose };
  }
  _wide(o) { const s = this.shape(o).size; return !!s && Math.max(s.x, s.z) > 0.15 && s.y < Math.max(s.x, s.z) * 0.6; }
  _child(o, p) { for (let q = o; q; q = q.parent) if (q === p) return true; return false; }
}
/** What the pointer is over, or being dragged. */
const input_ = (game) => { const i = game.input, a = i.active; if (a?.onDrag) { const p = a.obj.getWorldPosition(v()); return { point: p, distance: p.distanceTo(game.engine.camera.position), object: a.obj }; } return i.hovered && i.at?.item === i.hovered ? i.at : null; };
const _nearest = v(), _hitp = v(), _mm = new M(), _one = v(1, 1, 1), _t3 = v(), _t4 = v(), _t5 = v(), _t6 = v(), _t7 = v(), _t8 = v(), _q2 = new Q(), _q3 = new Q();
const _v3 = (a, b, k) => a.clone().lerp(b, k), _v3s = (at, wp) => (wp.lengthSq() && wp.distanceTo(at) < 0.35 ? _t3.copy(wp) : _t3.copy(at));
