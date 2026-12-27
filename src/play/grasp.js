import * as THREE from 'three';
import { MeshBVH } from 'three-mesh-bvh';

/**
 * How a hand takes hold of something real. Shape: the surface of a thing, asked "how far is it from here". Skeleton: where every
 * joint of the hand is for a pose, without touching the model on screen. close(): curl each joint until that part of the finger
 * meets the surface, so nothing is ever held by thin air and nothing goes through.
 *
 * Hand space (right hand, the left is its mirror): -z along the fingers, +y the back of the hand, thumb towards -x, wrist at 0.
 * A pose is 21 angles: index, middle, ring, little as [knuckle, middle joint, end joint, spread], then the thumb as
 * [towards the palm, across, turn, knuckle, end joint].
 */
const V = THREE.Vector3, Q = THREE.Quaternion, M = THREE.Matrix4, clamp = THREE.MathUtils.clamp;
export const v3 = (x, y, z) => new V(x, y, z);
const _e = new THREE.Euler(), _q = new Q(), _v = new V(), _w = new V(), _m = new M(), _box = new THREE.Box3(), _hit = { point: new V(), distance: 0, faceIndex: 0 };

const four = (a, b, c, d, th) => [...a, ...b, ...c, ...d, ...th];
export const POSE = {
  relaxed: four([0.30, 0.38, 0.20, -0.04], [0.38, 0.46, 0.24, 0], [0.46, 0.52, 0.26, 0.02], [0.52, 0.56, 0.28, 0.06], [0.10, -0.10, 0.10, 0.16, 0.18]),
  hover: four([0.24, 0.34, 0.16, -0.03], [0.46, 0.52, 0.26, 0], [0.60, 0.64, 0.32, 0.02], [0.66, 0.66, 0.34, 0.05], [0.26, -0.16, 0.18, 0.22, 0.24]),
  reach: four([0.18, 0.26, 0.14, -0.10], [0.22, 0.30, 0.16, 0], [0.28, 0.34, 0.18, 0.08], [0.32, 0.38, 0.20, 0.16], [0.16, 0.14, 0.10, 0.10, 0.12]),
  point: four([0.10, 0.10, 0.06, 0], [0.95, 1.15, 0.60, 0], [1.05, 1.25, 0.65, 0], [1.08, 1.25, 0.65, 0.02], [0.50, -0.32, 0.30, 0.45, 0.45]),
  flat: four([0.04, 0.08, 0.05, -0.05], [0.02, 0.07, 0.05, 0], [0.04, 0.09, 0.05, 0.05], [0.08, 0.12, 0.06, 0.12], [-0.05, 0.10, 0.0, 0.05, 0.05]),
  press: four([0.10, 0.20, 0.10, -0.03], [0.08, 0.20, 0.10, 0], [0.12, 0.24, 0.12, 0.03], [0.18, 0.28, 0.14, 0.08], [0.10, -0.10, 0.06, 0.12, 0.12]),
  open: four([0.02, 0.10, 0.06, -0.06], [0.0, 0.10, 0.06, 0], [0.02, 0.12, 0.06, 0.05], [0.04, 0.14, 0.08, 0.12], [-0.02, 0.20, 0.30, 0.04, 0.02]),
  cradle: four([0.42, 0.55, 0.35, -0.02], [0.44, 0.58, 0.36, 0], [0.48, 0.60, 0.38, 0.02], [0.52, 0.62, 0.38, 0.06], [0.20, 0.16, 0.12, 0.10, 0.12]),
  closed: four([1.45, 1.78, 1.10, 0], [1.48, 1.80, 1.12, 0], [1.50, 1.80, 1.12, 0], [1.52, 1.78, 1.10, 0], [0.78, -0.50, 0.55, 0.80, 1.00]),
};
export const mix = (a, b, k) => a.map((x, i) => x + (b[i] - x) * k);

/** The surface of a thing in its own space, with whatever is hidden left out. */
export class Shape {
  constructor(o, most = 9000) {
    this.o = o; o.updateWorldMatrix(true, true); const inv = o.matrixWorld.clone().invert(), list = []; this.box = new THREE.Box3(); let total = 0;
    o.traverse((m) => {
      const p = m.geometry?.attributes?.position; if (!m.isMesh || m.isInstancedMesh || !p || !p.count || m.material?.visible === false || m.userData.nograsp) return;
      for (let q = m; q && q !== o; q = q.parent) if (!q.visible) return;
      const ix = m.geometry.index, n = ix ? ix.count : p.count, r = m.geometry.drawRange, n0 = r.start, n1 = Math.min(n, r.start + r.count), k = inv.clone().multiply(m.matrixWorld); if (n1 - n0 < 3) return;
      if (!m.geometry.boundingBox) m.geometry.computeBoundingBox(); if (n0 === 0 && n1 === n) this.box.union(_box.copy(m.geometry.boundingBox).applyMatrix4(k)); else for (let i = n0; i < n1; i += 3) this.box.expandByPoint(_v.fromBufferAttribute(p, ix ? ix.getX(i) : i).applyMatrix4(k));
      total += (n1 - n0) / 3; list.push({ p, ix, n0, n1, k });
    });
    if (!list.length) { this.empty = true; this.box.setFromCenterAndSize(v3(0, 0, 0), v3(0.02, 0.02, 0.02)); }
    this.size = this.box.getSize(new V()); this.mid = this.box.getCenter(new V()); this.list = list; this.step = Math.max(1, Math.ceil(total / most));          // scans are far finer than a finger tip: every n-th triangle will do
  }
  _grow() {
    const P = []; for (const { p, ix, n0, n1, k } of this.list) for (let i = n0; i < n1 - 2; i += 3 * this.step) for (let c = 0; c < 3; c++) { _v.fromBufferAttribute(p, ix ? ix.getX(i + c) : i + c).applyMatrix4(k); P.push(_v.x, _v.y, _v.z); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(P), 3)); this.bvh = new MeshBVH(g, { maxLeafSize: 10 }); this.list = null;
  }
  /** Distance from a world point to the surface (up to max), and where that is. */
  far(p, max = 0.05, out = null) {
    if (this.empty) return max; const o = this.o, k = _m.copy(o.matrixWorld).getMaxScaleOnAxis() || 1; _w.copy(p).applyMatrix4(_m.invert()); if (this.box.distanceToPoint(_w) * k > max) return max;
    if (!this.bvh) this._grow(); const h = this.bvh.closestPointToPoint(_w, _hit, 0, max / k); if (!h) return max; if (out) out.copy(h.point).applyMatrix4(o.matrixWorld); return Math.min(max, h.distance * k);
  }
}

/** Joints and finger tips for a pose, in hand space. */
export class Skeleton {
  constructor(rig, radii, tips) {
    this.f = ['index', 'middle', 'ring', 'little', 'thumb'].map((n, i) => {
      const b = [1, 2, 3].map((k) => rig.getObjectByName(n + k)), base = b[0].parent, R = [], root = new V(), rq = new Q(); let o = base; const chain = []; while (o && o !== rig.parent) { chain.unshift(o); o = o.parent; }
      for (const c of chain) { if (c === rig) continue; root.add(c.position.clone().applyQuaternion(rq)); rq.multiply(c.quaternion); }
      return { n, p: root.add(b[0].position.clone().applyQuaternion(rq)), q: [rq.clone().multiply(b[0].quaternion), b[1].quaternion.clone(), b[2].quaternion.clone()], l: [b[1].position.length(), b[2].position.length(), tips[i]], r: radii.slice(i * 3, i * 3 + 3), R };
    });
    this.j = this.f.map(() => [new V(), new V(), new V(), new V()]); this.o = this.f.map(() => [new Q(), new Q(), new Q()]);
  }
  /** Fills this.j[finger] with knuckle, joint, joint, tip. */
  at(pose, only = -1) {
    for (let i = 0; i < 5; i++) {
      if (only >= 0 && i !== only) continue; const F = this.f[i], J = this.j[i], O = this.o[i], a = i < 4 ? pose.slice(i * 4, i * 4 + 4) : null, t = i < 4 ? null : pose.slice(16, 21);
      const rot = [a ? _e.set(-a[0], 0, a[3]) : _e.set(-t[0], t[2], t[1])]; J[0].copy(F.p); O[0].copy(F.q[0]).multiply(_q.setFromEuler(rot[0]));
      J[1].set(0, F.l[0], 0).applyQuaternion(O[0]).add(J[0]); O[1].copy(O[0]).multiply(F.q[1]).multiply(_q.setFromEuler(_e.set(-(a ? a[1] : t[3]), 0, 0)));
      J[2].set(0, F.l[1], 0).applyQuaternion(O[1]).add(J[1]); O[2].copy(O[1]).multiply(F.q[2]).multiply(_q.setFromEuler(_e.set(-(a ? a[2] : t[4]), 0, 0))); J[3].set(0, F.l[2], 0).applyQuaternion(O[2]).add(J[2]);
    }
    return this.j;
  }
  /** The soft part of a finger tip (0 index .. 4 thumb). */
  pad(i, out = new V()) { const F = this.f[i]; return out.set(0, F.l[2] * 0.62, -F.r[2] * 0.9).applyQuaternion(this.o[i][2]).add(this.j[i][2]); }

  /** Close from one pose to another; every joint stops when what lies in front of it touches. far(world point) -> distance. */
  close(H, side, from, to, far, { steps = 16, soft = 0.0012, thumb = true, fingers = true } = {}) {
    const out = from.slice(), W = (p) => _v.set(p.x * side, p.y, p.z).applyMatrix4(H), touch = (i, k) => { const J = this.j[i], F = this.f[i], r = F.r[k] - soft; for (const t of k === 2 ? [0.45, 1] : [0.4, 0.85]) { if (far(W(_w2.copy(J[k]).lerp(J[k + 1], k === 2 && t === 1 ? 0.94 : t)), r * 1.2) < r) return true; } return false; };
    for (let i = 0; i < 5; i++) {
      if (i === 4 ? !thumb : !fingers) { for (let n = i * 4; n < (i === 4 ? 21 : i * 4 + 4); n++) out[n] = to[n]; continue; }
      const at = i * 4, free = [true, true, true], pose = out.slice(), idx = i < 4 ? [[at], [at + 1], [at + 2]] : [[16, 17, 18], [19], [20]]; if (i < 4) { out[at + 3] = pose[at + 3] = to[at + 3]; }
      this.at(pose, i); const start = [0, 1, 2].map((k) => touch(i, k));                                // already against it (laid along the thing): that part may stay
      for (let s = 1; s <= steps && free.some(Boolean); s++) {
        const k = s / steps, was = pose.slice(); idx.forEach((list, j) => { if (free[j]) for (const n of list) pose[n] = from[n] + (to[n] - from[n]) * k; }); this.at(pose, i);
        for (let j = 0; j < 3; j++) if (free.slice(0, j + 1).some(Boolean) && touch(i, j) && !(start[j] && s < 3)) { for (let u = 0; u <= j; u++) if (free[u]) { free[u] = false; for (const n of idx[u]) pose[n] = was[n]; } }
      }
      for (const list of idx) for (const n of list) out[n] = pose[n];
    }
    return out;
  }
}
const _w2 = new V();

/** Rotation that carries hand direction d onto world direction a, with the wrist (hand +z) turned as far as it goes towards s. */
export function line(d, a, s, out = new Q()) {
  const frame = (x, z) => { const e1 = x.clone().normalize(), e2 = z.clone().addScaledVector(e1, -z.dot(e1)); if (e2.lengthSq() < 1e-6) e2.set(e1.y, e1.z, e1.x).addScaledVector(e1, -(e1.y * e1.x + e1.z * e1.y + e1.x * e1.z)); e2.normalize(); return new M().makeBasis(e1, e2, new V().crossVectors(e1, e2)); };
  return out.setFromRotationMatrix(frame(a, s).multiply(frame(d, v3(0, 0, 1)).transpose()));
}

/** Thumb against two fingers, for every width: the poses in which their pads really face each other. */
export function pinches(S) {
  const out = [];
  for (const w of [0.002, 0.010, 0.020, 0.030, 0.040, 0.050, 0.060, 0.070, 0.080]) {
    let best = null; const t = v3(), f = v3(), g = v3();
    for (let c = 0; c <= 1.0; c += 0.1) for (const u of [0.55, 0.85, 1.15]) for (let a = 0.0; a <= 1.0; a += 0.2) for (let b = -0.9; b <= 0.3; b += 0.3) for (const y of [0.1, 0.6]) for (const e of [0.12, 0.45]) {
      const F = [0.12 + c * 0.9, (0.12 + c * 0.9) * u, (0.12 + c * 0.9) * u * 0.5], pose = [F[0], F[1], F[2], -0.02, F[0] * 1.04, F[1] * 1.02, F[2], 0, F[0] * 1.10 + 0.04, F[1] * 1.12, F[2] * 1.1, 0.02, F[0] * 1.16 + 0.06, F[1] * 1.16, F[2] * 1.1, 0.05, a, b, y, e, e * 1.1]; S.at(pose);
      S.pad(4, t); S.pad(0, f).lerp(S.pad(1, g), 0.45); const gap = t.distanceTo(f), n = f.clone().sub(t).normalize(), face = v3(0, 0, -1).applyQuaternion(S.o[4][2]).dot(n), back = v3(0, 0, -1).applyQuaternion(S.o[0][2]).dot(n);
      const cost = ((gap - w) / 0.004) ** 2 + (1 - face) * 5 + (1 + back) * 4 + Math.abs(e - 0.3) * 0.6 + (b < -0.6 ? 0.5 : 0) + (y > 0.5 ? 0.4 : 0) + (((t.x + f.x) / 2 + 0.028) ** 2 + ((t.y + f.y) / 2 + 0.032) ** 2 + ((t.z + f.z) / 2 + 0.070) ** 2) / 0.011 ** 2; if (!best || cost < best.cost) best = { cost, w, pose, at: t.clone().add(f).multiplyScalar(0.5), n };
    }
    out.push(best);
  }
  return out;
}
export function pinchAt(P, w) { let i = P.findIndex((q) => q.w >= w); if (i < 0) i = P.length - 1; if (i === 0) i = 1; const a = P[i - 1], b = P[i], k = clamp((w - a.w) / (b.w - a.w), 0, 1); return { pose: mix(a.pose, b.pose, k), at: a.at.clone().lerp(b.at, k), n: a.n.clone().lerp(b.n, k).normalize() }; }
