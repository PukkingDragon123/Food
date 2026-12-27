import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

/** Paint on a face: it lies on the skin exactly as the skin lies, and goes wherever the skin goes. */
const V3 = THREE.Vector3;
export class Face {
  /** head: the geometry with _rig (how each point moves). Only what looks forward is kept */
  constructor(head) {
    const P = head.attributes.position, N = head.attributes.normal, R = head.attributes._rig; this.c = 0.006; this.map = new Map(); this.R = R;
    for (let i = 0; i < P.count; i++) { if (N.getZ(i) < 0.12 || P.getZ(i) < 0.03) continue; const p = [P.getX(i), P.getY(i), P.getZ(i), i], k = Math.floor(p[0] / this.c) + ',' + Math.floor(p[1] / this.c); this.map.get(k)?.push(p) ?? this.map.set(k, [p]); }
  }
  near(x, y, r) { const o = [], c = this.c; for (let i = Math.floor((x - r) / c); i <= (x + r) / c; i++) for (let j = Math.floor((y - r) / c); j <= (y + r) / c; j++) for (const p of this.map.get(i + ',' + j) || []) if (Math.hypot(p[0] - x, p[1] - y) < r) o.push(p); const top = Math.max(...o.map((p) => p[2])); return o.filter((p) => p[2] > top - r * 2.2); }
  /** the skin round (x, y), smoothed over r: a plane, or with `bent` a dish. Returns z(dx, dy), its slope and how it moves */
  at(x, y, r, bent = false) {
    const pts = this.near(x, y, r), n = bent ? 6 : 3, A = Array.from({ length: n }, () => new Float64Array(n + 1)); let best = null, bd = 9; if (pts.length < n + 2) return r < 0.05 ? this.at(x, y, r * 1.6, bent) : null;
    for (const p of pts) { const u = (p[0] - x) / r, w = (p[1] - y) / r, d = Math.hypot(u, w), k = 1 - d * d * 0.8, f = bent ? [1, u, w, u * u, u * w, w * w] : [1, u, w]; if (d < bd) { bd = d; best = p[3]; } for (let i = 0; i < n; i++) { for (let j = 0; j < n; j++) A[i][j] += k * f[i] * f[j]; A[i][n] += k * f[i] * p[2]; } }
    for (let i = 0; i < n; i++) { let m = i; for (let j = i + 1; j < n; j++) if (Math.abs(A[j][i]) > Math.abs(A[m][i])) m = j; [A[i], A[m]] = [A[m], A[i]]; for (let j = 0; j < n; j++) if (j !== i) { const q = A[j][i] / A[i][i]; for (let l = i; l <= n; l++) A[j][l] -= q * A[i][l]; } }
    const c = A.map((row, i) => row[n] / row[i]), z = (dx, dy) => { const u = dx / r, w = dy / r; return bent ? c[0] + c[1] * u + c[2] * w + c[3] * u * u + c[4] * u * w + c[5] * w * w : c[0] + c[1] * u + c[2] * w; };
    return { z, n: new V3(-c[1] / r, -c[2] / r, 1).normalize(), rig: [0, 1, 2, 3].map((k) => this.R.getComponent(best, k)) };
  }

  /** a round eye: a drop of chocolate, barely higher than the skin. side goes along so that each can blink */
  dot(x, y, rx, ry, side, lift = 0.0009, dome = 0.0024) {
    const f = this.at(x, y, Math.max(rx, ry) * 1.7, true), RI = 12, AN = 44, pos = [], nor = [], e = [], rig = [], sd = [], idx = [];
    for (let i = 0; i <= RI; i++) for (let a = 0; a < AN; a++) { const r = Math.sin(i / RI * Math.PI / 2) * 1.0, c = Math.cos(a / AN * Math.PI * 2), s = Math.sin(a / AN * Math.PI * 2), dx = r * c * rx, dy = r * s * ry, h = Math.sqrt(Math.max(0, 1 - r * r)); pos.push(x + dx, y + dy, f.z(dx, dy) + lift + dome * h - (i === RI ? 0.0030 : 0)); const n = f.n.clone().add(new V3(c, s, 0).multiplyScalar(0.55 * r * r)).normalize(); nor.push(n.x, n.y, n.z); e.push(r * c, r * s, f.z(dx, dy) - f.z(dx, 0)); rig.push(...f.rig); sd.push(side > 0 ? 1 : 0); }
    for (let i = 0; i < RI; i++) for (let a = 0; a < AN; a++) { const b = (a + 1) % AN, p = i * AN + a, q = i * AN + b; idx.push(p, p + AN, q + AN, p, q + AN, q); }
    const g = this.geo(pos, nor, rig, idx); g.setAttribute('_e', new THREE.Float32BufferAttribute(e, 3)); g.setAttribute('_side', new THREE.Float32BufferAttribute(sd, 1)); g.userData.at = new V3(x, y, f.z(0, 0)); return g;
  }

  /** one stroke of the brush, thin at both ends */
  stroke(pts, w, lift = 0.0006, high = 0.0010, blunt = 0.35) {
    const c = new THREE.CatmullRomCurve3(pts.map(([x, y]) => new V3(x, y, 0))), L = c.getLength(), n = Math.max(6, Math.ceil(L / 0.0016)), pos = [], nor = [], rig = [], idx = [], M = 6;
    for (let i = 0; i <= n; i++) {
      const t = i / n, p = c.getPointAt(t), d = c.getTangentAt(t), k = w * Math.max(0.02, Math.min(1, Math.sin(Math.PI * Math.min(1, Math.max(0, t))) ** blunt)), f = this.at(p.x, p.y, 0.0065) || this.at(p.x, p.y, 0.02);
      for (let j = 0; j <= M; j++) { const u = j / M * 2 - 1, dx = -d.y * u * k, dy = d.x * u * k; pos.push(p.x + dx, p.y + dy, f.z(dx, dy) + lift + high * Math.sqrt(Math.max(0, 1 - u * u)) - (Math.abs(u) === 1 ? 0.0012 : 0)); const m = f.n.clone().add(new V3(-d.y, d.x, 0).multiplyScalar(u * 0.6)).normalize(); nor.push(m.x, m.y, m.z); rig.push(...f.rig); }
    }
    for (let i = 0; i < n; i++) for (let j = 0; j < M; j++) { const a = i * (M + 1) + j, b = a + M + 1; idx.push(a, b + 1, a + 1, a, b, b + 1); }
    return this.geo(pos, nor, rig, idx);
  }
  /** an old cut: the red it healed from, the pale line it became, and if somebody sewed it, the stitches */
  scar(pts, w, sewn = 0) {
    const red = [this.stroke(pts, w * 1.55, 0.0003, 0.0007)], pale = [this.stroke(pts, w * 0.78, 0.0010, 0.0010)], c = new THREE.CatmullRomCurve3(pts.map(([x, y]) => new V3(x, y, 0)));
    for (let i = 0; i < sewn; i++) { const t = (i + 0.9) / (sewn + 0.8), p = c.getPointAt(t), d = c.getTangentAt(t), l = w * (2.5 + 0.5 * Math.sin(i * 5)), a = 0.18 * Math.sin(i * 3.3), x = -d.y * Math.cos(a) - d.x * Math.sin(a), y = d.x * Math.cos(a) - d.y * Math.sin(a), q = [-1, 0, 1].map((k) => [p.x + x * l * k, p.y + y * l * k]); red.push(this.stroke(q, w * 0.62, 0.0008, 0.0008, 0.2)); pale.push(this.stroke(q, w * 0.34, 0.0015, 0.0008, 0.2)); }
    return [mergeGeometries(red), mergeGeometries(pale)];
  }

  geo(pos, nor, rig, idx) { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('_rig', new THREE.Float32BufferAttribute(rig, 4)); g.setIndex(idx); return g; }
}
