/**
 * Dough volume worker.
 * Each volume: signed distance field (meters, + outside) on a regular grid plus per-voxel
 * raw dough color, decoration paint (rgba), material id, bake exposure and post-bake depth.
 * Everything visible (dough, icing, chocolate, bites) lives in the field, so cutting,
 * eating and saving all just work on one representation.
 * Meshing: surface nets with gradient normals + volumetric cavity term.
 */
import { sd2 } from './shapes.js';

const vols = new Map();

// ---------------------------------------------------------------- noise
function hash3(x, y, z) {
  let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(z, 2147483647);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
function vnoise(x, y, z) {
  const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z);
  const xf = x - xi, yf = y - yi, zf = z - zi;
  const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf), w = zf * zf * (3 - 2 * zf);
  const l = (a, b, t) => a + (b - a) * t;
  return l(
    l(l(hash3(xi, yi, zi), hash3(xi + 1, yi, zi), u), l(hash3(xi, yi + 1, zi), hash3(xi + 1, yi + 1, zi), u), v),
    l(l(hash3(xi, yi, zi + 1), hash3(xi + 1, yi, zi + 1), u), l(hash3(xi, yi + 1, zi + 1), hash3(xi + 1, yi + 1, zi + 1), u), v), w) * 2 - 1;
}
function fbm(x, y, z, o = 3) { let s = 0, a = 0.5, f = 1; for (let i = 0; i < o; i++) { s += a * vnoise(x * f, y * f, z * f); f *= 2.03; a *= 0.5; } return s; }

const smin = (a, b, k) => { if (k <= 0) return Math.min(a, b); const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k * 0.25; };
const smax = (a, b, k) => -smin(-a, -b, k);
const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
const smoothstep = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

function sdEllipsoid(px, py, pz, rx, ry, rz) {
  const k0 = Math.hypot(px / rx, py / ry, pz / rz);
  const k1 = Math.hypot(px / (rx * rx), py / (ry * ry), pz / (rz * rz));
  return k1 > 1e-9 ? (k0 * (k0 - 1)) / k1 : -Math.min(rx, ry, rz);
}
function sdCapsule(px, py, pz, ax, ay, az, bx, by, bz, r) {
  const pax = px - ax, pay = py - ay, paz = pz - az, bax = bx - ax, bay = by - ay, baz = bz - az;
  const h = clamp((pax * bax + pay * bay + paz * baz) / Math.max(1e-12, bax * bax + bay * bay + baz * baz), 0, 1);
  return Math.hypot(pax - bax * h, pay - bay * h, paz - baz * h) - r;
}

// ---------------------------------------------------------------- volume
// how far outside its box a warp may reach for material: whole-piece warps read anywhere, local strokes stay close
const o_pad = (wx, wz) => Math.max(wx, wz) + 0.004;

class Vol {
  constructor(id, nx, ny, nz, h) {
    Object.assign(this, { id, nx, ny, nz, h });
    const n = nx * ny * nz;
    this.d = new Float32Array(n).fill(4 * h);
    this.col = new Uint8Array(n * 3).fill(230);
    this.paint = new Uint8Array(n * 4);
    this.mat = new Uint8Array(n);
    this.expo = new Uint8Array(n);     // bake exposure (edges, bottom, thin parts)
    this.depth0 = new Int8Array(n).fill(-127); // post-bake depth in voxels (+inside); -127 = unbaked
    this.flour = new Uint8Array(n);    // surface flour dusting
    this.baked = 0;                    // final bake amount (0 raw)
    this.band = 4 * h;
  }
  idx(i, j, k) { return i + this.nx * (j + this.ny * k); }
  // world(local meters) of voxel
  sample(arr, x, y, z, stride = 1, c = 0) {
    const h = this.h, nx = this.nx, ny = this.ny, nz = this.nz;
    let fx = x / h, fy = y / h, fz = z / h;
    fx = clamp(fx, 0, nx - 1.001); fy = clamp(fy, 0, ny - 1.001); fz = clamp(fz, 0, nz - 1.001);
    const i = fx | 0, j = fy | 0, k = fz | 0, u = fx - i, v = fy - j, w = fz - k;
    const I = (a, b, cc) => arr[(a + nx * (b + ny * cc)) * stride + c];
    const l = (a, b, t) => a + (b - a) * t;
    return l(l(l(I(i, j, k), I(i + 1, j, k), u), l(I(i, j + 1, k), I(i + 1, j + 1, k), u), v),
      l(l(I(i, j, k + 1), I(i + 1, j, k + 1), u), l(I(i, j + 1, k + 1), I(i + 1, j + 1, k + 1), u), v), w);
  }
  sd(x, y, z) {
    const h = this.h;
    const ox = x / h, oy = y / h, oz = z / h;
    if (ox < 0 || oy < 0 || oz < 0 || ox > this.nx - 1 || oy > this.ny - 1 || oz > this.nz - 1) return this.band;
    return this.sample(this.d, x, y, z);
  }
  // iterate voxels in AABB (local meters)
  each(x0, y0, z0, x1, y1, z1, fn) {
    const h = this.h;
    const i0 = Math.max(0, Math.floor(x0 / h)), j0 = Math.max(0, Math.floor(y0 / h)), k0 = Math.max(0, Math.floor(z0 / h));
    const i1 = Math.min(this.nx - 1, Math.ceil(x1 / h)), j1 = Math.min(this.ny - 1, Math.ceil(y1 / h)), k1 = Math.min(this.nz - 1, Math.ceil(z1 / h));
    for (let k = k0; k <= k1; k++) for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) fn(this.idx(i, j, k), i * h, j * h, k * h);
  }
  clampBand() { const b = this.band, d = this.d; for (let i = 0; i < d.length; i++) d[i] = d[i] > b ? b : d[i] < -b ? -b : d[i]; }
  volume() { let n = 0; const d = this.d; for (let i = 0; i < d.length; i++) if (d[i] < 0) n++; return n * this.h ** 3; }
  centroid() {
    let sx = 0, sy = 0, sz = 0, n = 0; const h = this.h;
    for (let k = 0; k < this.nz; k++) for (let j = 0; j < this.ny; j++) for (let i = 0; i < this.nx; i++) if (this.d[this.idx(i, j, k)] < 0) { sx += i; sy += j; sz += k; n++; }
    return n ? [sx / n * h, sy / n * h, sz / n * h, n] : [this.nx * h / 2, 0, this.nz * h / 2, 0];
  }
  /** semi-Lagrangian warp within AABB: newd(p) = d(src(p)) */
  warp(x0, y0, z0, x1, y1, z1, src) {
    // snapshots go into buffers kept for the purpose: a stroke copies only the slab it touches, and allocates nothing
    const B = this._snap && this._snap.d.length === this.d.length ? this._snap : (this._snap = { d: this.d.slice(), c: this.col.slice(), p: this.paint.slice(), m: this.mat.slice() });
    const pad = o_pad(x1 - x0, z1 - z0), L = this.nx * this.ny, k0 = Math.max(0, Math.floor((z0 - pad) / this.h)) * L, k1 = Math.min(this.nz, Math.ceil((z1 + pad) / this.h) + 1) * L;
    B.d.set(this.d.subarray(k0, k1), k0); B.c.set(this.col.subarray(k0 * 3, k1 * 3), k0 * 3); B.p.set(this.paint.subarray(k0 * 4, k1 * 4), k0 * 4); B.m.set(this.mat.subarray(k0, k1), k0);
    const old = B.d, oc = B.c, op = B.p, om = B.m;
    const self = this;
    const s = [0, 0, 0];
    const h = this.h;
    this.each(x0, y0, z0, x1, y1, z1, (n, x, y, z) => {
      if (!src(x, y, z, s)) return;
      const [sx, sy, sz] = s;
      if (sx < 0 || sy < 0 || sz < 0 || sx > (self.nx - 1) * h || sy > (self.ny - 1) * h || sz > (self.nz - 1) * h) { self.d[n] = self.band; return; }
      self.d[n] = self.sample(old, sx, sy, sz);
      const i = Math.round(sx / h), j = Math.round(sy / h), k = Math.round(sz / h);
      const m = self.idx(clamp(i, 0, self.nx - 1), clamp(j, 0, self.ny - 1), clamp(k, 0, self.nz - 1));
      // only carry colour/paint/material from inside the food: a groove samples empty air just outside the surface,
      // and copying that would strip the cream off, stroke by stroke, until the bare base showed through
      if (old[m] > h * 0.5 && old[n] <= old[m]) return;
      self.col[n * 3] = oc[m * 3]; self.col[n * 3 + 1] = oc[m * 3 + 1]; self.col[n * 3 + 2] = oc[m * 3 + 2];
      self.paint[n * 4] = op[m * 4]; self.paint[n * 4 + 1] = op[m * 4 + 1]; self.paint[n * 4 + 2] = op[m * 4 + 2]; self.paint[n * 4 + 3] = op[m * 4 + 3];
      self.mat[n] = om[m];
    });
  }
}

const Y_ = (v) => (v.ny - 1) * v.h;
// ---------------------------------------------------------------- operations
/** colour n from wherever (x, y, z) was */
const pull = (v, s, n, x, y, z) => { const fx = clamp(x / v.h, 0, v.nx - 1.001), fy = clamp(y / v.h, 0, v.ny - 1.001), fz = clamp(z / v.h, 0, v.nz - 1.001), i = fx | 0, j = fy | 0, k = fz | 0, a = fx - i, b = fy - j, c = fz - k, N = v.nx * v.ny; for (let q = 0; q < 3; q++) { const at = (di, dj, dk) => s[(i + di + (j + dj) * v.nx + (k + dk) * N) * 3 + q], l = (p, r, t) => p + (r - p) * t; v.col[n * 3 + q] = l(l(l(at(0, 0, 0), at(1, 0, 0), a), l(at(0, 1, 0), at(1, 1, 0), a), b), l(l(at(0, 0, 1), at(1, 0, 1), a), l(at(0, 1, 1), at(1, 1, 1), a), b), c); } };
const OPS = {
  ball(v, o) { // {c:[x,y,z], r:[rx,ry,rz], color:[r,g,b], lump, k, seed, flatBottom, grit, ruffle}
    const [cx, cy, cz] = o.c, [rx, ry, rz] = o.r, k = o.k ?? 0.004, lump = o.lump ?? 0.002, sd = o.seed ?? 1;
    const m = Math.max(rx, ry, rz) + k + lump * 2 + (o.ruffle ?? 0);
    const fb = o.flatBottom ?? null, a = o.ax;                       // ax: nine numbers, the ellipsoid's own axes
    v.each(cx - m, cy - m, cz - m, cx + m, cy + m, cz + m, (n, x, y, z) => {
      const ex = x - cx, ey = y - cy, ez = z - cz;
      let d = (a ? sdEllipsoid(ex * a[0] + ey * a[1] + ez * a[2], ex * a[3] + ey * a[4] + ez * a[5], ex * a[6] + ey * a[7] + ez * a[8], rx, ry, rz) : sdEllipsoid(ex, ey, ez, rx, ry, rz)) + fbm(x * 90 + sd, y * 90, z * 90) * lump + vnoise(x * 400, y * 400 + sd, z * 400) * lump * 0.18;
      if (o.grit) d += (fbm(x * 420 + sd, y * 420, z * 420 - sd) + Math.max(0, vnoise(x * 760 - sd, y * 760, z * 760)) * 0.8) * o.grit;   // crumbly clumps
      if (o.ruffle) d += (Math.abs(vnoise(x * 260 + sd, y * 260 - sd, z * 260)) * 1.6 - 0.6) * o.ruffle;   // whipped cream: ridged curls bulge, creases sink
      if (fb !== null) d = smax(d, fb - y, 0.006);
      const before = v.d[n];
      const nd = smin(before, d, k);
      if (d < before + k * 0.5 && o.color) {
        const w = clamp(0.5 - (d - before) / (2 * Math.max(k, v.h)), 0, 1);
        for (let c = 0; c < 3; c++) v.col[n * 3 + c] = v.col[n * 3 + c] * (1 - w) + o.color[c] * w;
        if (o.mat != null && w > 0.5) { v.mat[n] = o.mat; }
        if (o.paint) {
          // alpha-weighted: new cream over bare dough is cream, not cream mixed with the empty paint's black
          const a0 = v.paint[n * 4 + 3], wa = Math.min(1, w * 1.6), pa = o.paint[3] * wa;
          const t = pa / Math.max(1e-3, a0 * (1 - wa) + pa);
          for (let c = 0; c < 3; c++) v.paint[n * 4 + c] += (o.paint[c] - v.paint[n * 4 + c]) * t;
          v.paint[n * 4 + 3] = Math.max(a0, pa);
        }
      }
      if (o.dust && nd < v.h && nd < before - 1e-6) v.flour[n] = Math.max(v.flour[n], o.dust);   // powder is powder all the way through
      v.d[n] = nd;
    });
  },
  /** Any solid you can write down: parts are joined (or cut away) one after another, and the food eases towards the result.
   *  parts: [{s: ball|box|pyr|hex|cap|cut|cyl|moon, c, r, e, k, sub, ry, color, mat, paint, lump, holes}] · t 0..1 · lump, seed, floor
   *  color on a part colours what it adds; vein {color, n, w, seed, spin, c} draws one batter through another; holes [size, amount] is sponge */
  form(v, o) {
    const P = o.parts, t = o.t ?? 1, sd = o.seed ?? 1, lump = o.lump ?? 0, X = (v.nx - 1) * v.h, Y = (v.ny - 1) * v.h, Z = (v.nz - 1) * v.h, rb = (x, y, z, a, b, c, e) => { const qx = Math.abs(x) - a + e, qy = Math.abs(y) - b + e, qz = Math.abs(z) - c + e; return Math.hypot(Math.max(qx, 0), Math.max(qy, 0), Math.max(qz, 0)) + Math.min(Math.max(qx, qy, qz), 0) - e; };
    const pre = P.map((p) => ({ p, co: Math.cos(p.ry || 0), si: Math.sin(p.ry || 0), e: p.e ?? 0.001 }));
    const one = ({ p, co, si, e }, x, y, z) => {
      let dx = x - p.c[0], dy = y - p.c[1], dz = z - p.c[2]; if (p.ry) { const q = dx * co - dz * si; dz = dx * si + dz * co; dx = q; } const r = p.r; let d;
      if (p.s === 'box') d = rb(dx, dy, dz, r[0], r[1], r[2], e);
      else if (p.s === 'pyr') { const H = r[1], n = p.steps || 0; let yy = dy; if (n) { const u = clamp(dy / H, 0, 0.999) * n, f = u - Math.floor(u); yy = (Math.floor(u) + smoothstep(0.62, 1, f)) * H / n; } const k = Math.max(0, 1 - yy / H), w = r[0] * k + (p.top || 0), sl = Math.cos(Math.atan2(r[0], H)); const a = smax(Math.abs(dx) - w, Math.abs(dz) - w, e) * (n ? 0.85 : sl); d = smax(smax(a, -dy, e), dy - H, e); }
      else if (p.s === 'hex') { const a = Math.abs(dx), b = Math.abs(dz), q = Math.max(b, a * 0.866 + b * 0.5) - r[0] + e, h = Math.abs(dy) - r[1] + e; d = Math.hypot(Math.max(q, 0), Math.max(h, 0)) + Math.min(Math.max(q, h), 0) - e; }
      else if (p.s === 'cyl') { const q = Math.hypot(dx, dz) - (r[2] == null ? r[0] : r[0] + (r[2] - r[0]) * clamp(dy / r[1] * 0.5 + 0.5, 0, 1)) + e, h = Math.abs(dy) - r[1] + e; d = Math.hypot(Math.max(q, 0), Math.max(h, 0)) + Math.min(Math.max(q, h), 0) - e; }
      else if (p.s === 'cap') { const b = p.b, bx = b[0] - p.c[0], by = b[1] - p.c[1], bz = b[2] - p.c[2], l = bx * bx + by * by + bz * bz || 1e-9, u = clamp(((x - p.c[0]) * bx + (y - p.c[1]) * by + (z - p.c[2]) * bz) / l, 0, 1); d = Math.hypot(x - p.c[0] - bx * u, y - p.c[1] - by * u, z - p.c[2] - bz * u) - (r[0] + (r[1] - r[0]) * u + (r[2] || 0) * 4 * u * (1 - u)); }
      else if (p.s === 'cut') d = smax(sd2(p.shape, dx / (p.scale || 1), dz / (p.scale || 1)) * (p.scale || 1), Math.abs(dy) - r[1], e * 2);
      else d = sdEllipsoid(dx, dy, dz, r[0], r[1], r[2]);
      if (p.lump) d += (fbm(x * (p.lf || 110) + sd, y * (p.lf || 110), z * (p.lf || 110) + sd) * 2 - (p.lo ?? 0)) * p.lump; return d;
    };
    // bubbles in a set foam: round holes of two sizes, denser towards the middle
    const hole = (x, y, z, sz) => { const u = x / sz, w = y / sz, q = z / sz, i = Math.floor(u), j = Math.floor(w), k = Math.floor(q); let m = 9; for (let a = -1; a < 2; a++) for (let b = -1; b < 2; b++) for (let c = -1; c < 2; c++) { const n = (i + a) * 157 + (j + b) * 311 + (k + c) * 743 + sd, h1 = Math.abs(Math.sin(n * 12.9898) * 43758.5453) % 1, h2 = Math.abs(Math.sin(n * 78.233) * 12543.123) % 1, h3 = Math.abs(Math.sin(n * 39.425) * 24634.634) % 1; m = Math.min(m, Math.hypot(i + a + h1 - u, j + b + h2 - w, k + c + h3 - q) - 0.22 - 0.30 * h2 * h1); } return m * sz; };
    const V = o.vein, B0 = v.band;
    // `add` joins the parts to what is there, `carve` takes them out of it: only the box round them is touched
    const own = o.add || o.carve, bb = [X, Y, Z, 0, 0, 0]; if (own) for (const { c, r, b } of P) for (const e of b ? [c, b] : [c]) { const m = Math.max(...r.slice(0, b ? 2 : 3)) * 1.05 + v.h * 3; for (let i = 0; i < 3; i++) { bb[i] = Math.min(bb[i], e[i] - m); bb[i + 3] = Math.max(bb[i + 3], e[i] + m); } } else bb.splice(0, 6, 0, 0, 0, X, Y, Z);
    v.each(...bb, (n, x, y, z) => {
      let d = 1e9, C = null, M = null, Q = null;
      for (const q of pre) { const p = q.p, e = one(q, x, y, z), k = p.k ?? 0.001; if (p.sub) { d = smax(d, -e, k); if (p.color && e < v.h * 2.2) { C = p.color; M = p.mat; } } else { if (e < d + k * 0.3) { C = p.color || C; if (p.mat != null) M = p.mat; if (p.paint) Q = p.paint; } d = d > 1e8 ? e : smin(d, e, k); } }
      if (lump) d += fbm(x * 130 + sd, y * 130, z * 130) * lump; if (o.holes && d < v.h * 3) d = smax(d, -hole(x, y, z, o.holes[0]), 0.0004); if (o.floor != null) d = smax(d, o.floor - y, 0.0012); d = Math.min(d, B0);
      if (C && (o.carve ? d < v.h * 1.4 && v.d[n] < v.h * 2 : d < v.h * (o.add ? 0.9 : 2.6))) {
        let c = C; if (V) { const cx = x - V.c[0], cy = y - V.c[1], cz = z - V.c[2], a = Math.atan2(cy, cx), rr = Math.hypot(cx, cy), w0 = fbm(x * 60 + sd, y * 60, z * 38), u = V.spin ? Math.sin(rr * V.n * 2 + a * 2 * V.spin + w0 * 5.5 + cz * 30) : Math.sin(cy * V.n + w0 * (V.wild ?? 2) + Math.sin(cx * 140 + cz * 40) * 1.2); const m = smoothstep(V.w - 0.18, V.w + 0.18, u); c = [C[0] + (V.color[0] - C[0]) * m, C[1] + (V.color[1] - C[1]) * m, C[2] + (V.color[2] - C[2]) * m]; }
        if (o.sky) { const q = smoothstep(o.sky.y0, o.sky.y1, y + vnoise(x * 50 + sd, y * 50, z * 50) * 0.003), w = o.sky.color; c = [c[0] + (w[0] - c[0]) * q, c[1] + (w[1] - c[1]) * q, c[2] + (w[2] - c[2]) * q]; }
        const g = o.grain ? 1 + vnoise(x * 900, y * 900, z * 900) * 0.5 * o.grain : 1, tc = o.tc ?? t; for (let i = 0; i < 3; i++) v.col[n * 3 + i] += (Math.min(255, c[i] * g) - v.col[n * 3 + i]) * tc; if (M != null) v.mat[n] = M;
      }
      if (Q && d < v.h * (o.add ? 0.9 : 1.6)) { for (let i = 0; i < 4; i++) v.paint[n * 4 + i] = Q[i]; } else if (o.bare) v.paint[n * 4 + 3] = 0;
      if (own) { v.d[n] = o.carve ? smax(v.d[n], -d * 1, o.k ?? 0.0006) : smin(v.d[n], d, o.k ?? 0.0006); return; }
      v.d[n] += (d - v.d[n]) * t;
    });
  },
  /** dark batter poured on pale: a column of colour sinks in where it lands. {c:[x,z], r, color, amt, seed} */
  dye(v, o) {
    const [cx, cz] = o.c, m = o.r * 1.5; v.each(cx - m, 0, cz - m, cx + m, (v.ny - 1) * v.h, cz + m, (n, x, y, z) => { const top = o.top || 0.03, q = Math.hypot(x - cx, z - cz) / (o.r * (0.74 + 0.26 * clamp(y / top, 0, 1))) + vnoise(x * 170 + o.seed, y * 170, z * 170) * 0.3, a = (o.amt ?? 1) * (1 - smoothstep(0.78, 1, q)) * (y < (o.foot ?? 0.003) ? 0 : 1); if (a > 0) for (let i = 0; i < 3; i++) v.col[n * 3 + i] += (o.color[i] - v.col[n * 3 + i]) * a; });
  },
  /** dipped: everything beyond `to` on the z axis wears a coat, thicker where it ran. {to, color, grow, mat, seed} */
  coat(v, o) { const e = o.seed || 0; v.each(0, 0, 0, (v.nx - 1) * v.h, (v.ny - 1) * v.h, o.to + 0.004, (n, x, y, z) => { if (v.d[n] > v.h * 3) return; const q = o.to - z + vnoise(x * 210 + e, y * 210, 3) * 0.0022; if (q < 0) return; const r = smoothstep(0, 0.0022, q); if (!(v.coated ||= new Uint8Array(v.d.length))[n]) { v.coated[n] = 1; v.d[n] -= o.grow * r * (1 + 0.5 * Math.exp(-(((q - 0.002) / 0.0016) ** 2))); } if (v.d[n] < v.h * 2) { for (let i = 0; i < 3; i++) { v.col[n * 3 + i] = o.color[i]; v.paint[n * 4 + i] = o.color[i]; } if (v.d[n] > -v.h * 1.6) { v.paint[n * 4 + 3] = 255; v.mat[n] = o.mat ?? 1; } } }); },
  /** colours only, dragged along by a skewer from a to b: the shape stays, the streaks stretch. {a:[x,z], b:[x,z], r, k} */
  rake(v, o) {
    const [ax, az] = o.a, dx = o.b[0] - ax, dz = o.b[1] - az, L = dx * dx + dz * dz || 1e-9, r = o.r, s = (v._rk = v._rk?.length === v.col.length ? v._rk : new v.col.constructor(v.col.length)); s.set(v.col);
    v.each(Math.min(ax, o.b[0]) - r * 2, 0, Math.min(az, o.b[1]) - r * 2, Math.max(ax, o.b[0]) + r * 2, (v.ny - 1) * v.h, Math.max(az, o.b[1]) + r * 2, (n, x, y, z) => {
      const u = clamp(((x - ax) * dx + (z - az) * dz) / L, 0, 1), q = Math.hypot(x - ax - dx * u, z - az - dz * u) / r, w = Math.exp(-q * q) * (o.k ?? 1); if (w < 0.03) return; pull(v, s, n, x - dx * w, y + w * (o.lift || 0) * Math.sin(y * 260), z - dz * w);
    });
  },
  /** the slow turn a batter makes while it climbs: colours folded by soft noise. {amt, seed} */
  fold(v, o) { const s = v.col.slice(), e = o.seed || 0; v.each(0, 0, 0, (v.nx - 1) * v.h, (v.ny - 1) * v.h, (v.nz - 1) * v.h, (n, x, y, z) => { if (v.d[n] > v.h * 4) return; const a = o.amt; pull(v, s, n, x + vnoise(x * 62 + e, y * 62, z * 62) * a, y + vnoise(x * 62, y * 62 + e + 9, z * 62) * a * 1.3, z + vnoise(x * 62, y * 62, z * 62 + e + 5) * a); }); },
  /** climbs: everything above the floor stretches by k, more in the middle. {k, dome, w, d, floor} */
  swell(v, o) { const X = (v.nx - 1) * v.h, Z = (v.nz - 1) * v.h; v.warp(0, 0, 0, X, (v.ny - 1) * v.h, Z, (x, y, z, s) => { const u = clamp(Math.abs(x - X / 2) / o.w, 0, 1), q = clamp(Math.abs(z - Z / 2) / o.d, 0, 1), f = 1 + o.k * (1 + (o.dome ?? 0.5) * ((1 - u ** 4) * (1 - q * q) * 2 - 1)); s[0] = x; s[2] = z; s[1] = o.floor + (y - o.floor) / f; return true; }); },
  /** Powder from above: it lies where a falling grain would land, thick in the middle. {c, r, color, amt, seed} */
  sift(v, o) {
    const C = o.color, X0 = Math.max(0, Math.floor((o.c[0] - o.r) / v.h)), X1 = Math.min(v.nx - 1, Math.ceil((o.c[0] + o.r) / v.h)), Z0 = Math.max(0, Math.floor((o.c[2] - o.r) / v.h)), Z1 = Math.min(v.nz - 1, Math.ceil((o.c[2] + o.r) / v.h));
    for (let k = Z0; k <= Z1; k++) for (let i = X0; i <= X1; i++) {
      const q = Math.hypot(i * v.h - o.c[0], k * v.h - o.c[2]) / o.r; if (q > 1) continue; let j = v.ny - 1; while (j > 0 && v.d[v.idx(i, j, k)] > 0) j--; if (j <= 0) continue;
      const a = o.amt * (1 - q * q) * Math.max(0, 0.62 + 0.5 * vnoise(i * 0.9 + (o.seed || 0), 7, k * 0.9)); for (let d = -3; d <= 1; d++) { const jj = j + d; if (jj < 0 || jj >= v.ny) continue; const n = v.idx(i, jj, k), sh = 0.97 + 0.10 * vnoise(i * 1.7, jj * 1.7, k * 1.7), w = Math.min(1, a * (d < -1 ? 0.6 : 1)); const p0 = v.paint[n * 4 + 3]; for (let c = 0; c < 3; c++) v.paint[n * 4 + c] = p0 < 4 ? C[c] * sh : v.paint[n * 4 + c] + (C[c] * sh - v.paint[n * 4 + c]) * w; v.paint[n * 4 + 3] = Math.min(255, Math.max(p0, p0 + 255 * w)); if (o.fur) v.d[n] -= w * o.fur * v.h * (0.5 + 0.5 * vnoise(i * 2.3, jj, k * 2.3)); }
    }
  },
  /** A carved block pressed into the top: {map: Float32Array n*n (0..1, 1 = deepest), n, c, w (half width), depth, y} */
  stamp(v, o) {
    const { n: N, map, w } = o; v.warp(o.c[0] - w, 0, o.c[2] - w, o.c[0] + w, Y_(v), o.c[2] + w, (x, y, z, s) => { const u = ((x - o.c[0]) / w * 0.5 + 0.5) * (N - 1), q = ((z - o.c[2]) / w * 0.5 + 0.5) * (N - 1); if (u < 0 || q < 0 || u > N - 1.01 || q > N - 1.01) return false; const i = u | 0, k = q | 0, a = u - i, b = q - k, m = (map[k * N + i] * (1 - a) + map[k * N + i + 1] * a) * (1 - b) + (map[(k + 1) * N + i] * (1 - a) + map[(k + 1) * N + i + 1] * a) * b; s[0] = x; s[2] = z; s[1] = y + m * o.depth * clamp(y / (o.y * 0.8), 0, 1); return true; });
    v.each(o.c[0] - w, 0, o.c[2] - w, o.c[0] + w, Y_(v), o.c[2] + w, (n, x, y, z) => { const i = Math.round(((x - o.c[0]) / w * 0.5 + 0.5) * (N - 1)), k = Math.round(((z - o.c[2]) / w * 0.5 + 0.5) * (N - 1)); if (i < 0 || k < 0 || i >= N || k >= N || y < o.y * 0.4) return; const f = 1 - 0.20 * map[k * N + i]; for (let q = 0; q < 3; q++) v.col[n * 3 + q] *= f; });      // pressed dough is denser, and darker for it
  },
  /** Something piped in one long squeeze is drawn again from the same start every time, bigger, so it never blends into
   *  itself and swells: snap once, then back + the grown shape. back {end:true} lets the copy go. */
  snap(v) { v.kept = ['d', 'col', 'paint', 'mat'].map((k) => v[k].slice()); },
  back(v, o) { if (!v.kept) return; ['d', 'col', 'paint', 'mat'].forEach((k, i) => v[k].set(v.kept[i])); if (o.end) v.kept = null; },
  /** A colour kneaded through the whole lump: streaks first, even at the end. {color, t 0..1, seed} */
  tint(v, o) {
    const sd = o.seed ?? 1, C = o.color;
    v.each(0, 0, 0, (v.nx - 1) * v.h, (v.ny - 1) * v.h, (v.nz - 1) * v.h, (n, x, y, z) => {
      const w0 = fbm(x * 45 + sd, y * 45, z * 45) * 2.4, m = 0.5 + 0.5 * Math.sin((x * 0.7 + z) * 330 + y * 260 + w0 * 3.1);
      const w = clamp((o.t * 1.7 - m) / 0.6, 0, 1) * 0.85;
      for (let c = 0; c < 3; c++) v.col[n * 3 + c] += (C[c] - v.col[n * 3 + c]) * w;
    });
  },
  /** Ease the whole piece toward a target form: a smooth union of oriented ellipsoids, resting on the floor.
   *  The target is scaled about its base so the paste keeps its mass (V: the mass it should have, when many small steps
   *  would wear it away). {parts:[{c,r,ax(9),k}], t, floor, lump, seed, keep, V} */
  morph(v, o) {
    const P = o.parts, t = o.t ?? 1, floor = o.floor ?? 0.0004, lump = o.lump ?? 0.00025, sd = o.seed ?? 1;
    const bx = o.base?.[0] ?? (v.nx - 1) * v.h / 2, bz = o.base?.[2] ?? (v.nz - 1) * v.h / 2;
    const target = (x, y, z, sc) => {
      const qx = bx + (x - bx) / sc, qy = y / sc, qz = bz + (z - bz) / sc;
      let d = 1e9;
      for (const p of P) {
        const dx = qx - p.c[0], dy = qy - p.c[1], dz = qz - p.c[2], a = p.ax;
        const e = sdEllipsoid(dx * a[0] + dy * a[1] + dz * a[2], dx * a[3] + dy * a[4] + dz * a[5], dx * a[6] + dy * a[7] + dz * a[8], p.r[0], p.r[1], p.r[2]);
        d = d === 1e9 ? e : smin(d, e, p.k ?? 0.004);
      }
      return smax(d * sc, floor - y, 0.0025);
    };
    const X = (v.nx - 1) * v.h, Y = (v.ny - 1) * v.h, Z = (v.nz - 1) * v.h;
    let sc = o.scale ?? 1;
    if (o.keep !== false) {
      // match the paste's current volume: two probes give the scale (volume ~ sc^3)
      const cur = (o.V ?? v.volume()) / v.h ** 3;
      let n = 0; const st = 2;
      v.each(0, 0, 0, X, Y, Z, (i, x, y, z) => { if (((i % v.nx) % st) || ((((i / v.nx) | 0) % v.ny) % st)) return; if (target(x, y, z, 1) < 0) n++; });
      n *= st * st;
      if (n > 0 && cur > 0) sc = Math.cbrt(cur / n);
    }
    v.each(0, 0, 0, X, Y, Z, (n, x, y, z) => {
      const dT = target(x, y, z, sc) + (lump ? fbm(x * 110 + sd, y * 110, z * 110) * lump : 0);
      v.d[n] += (Math.min(dT, v.band) - v.d[n]) * t;
    });
    v.lastScale = sc;
  },
  /** Fill a hollow up to a level: an ellipsoid cavity (lemon cup, tart shell, pudding cup) cut by a flat top, the
   *  edge softened like a meniscus. add: merge with what is there; else replace. {c, r, level, k, color, mat, add} */
  mold(v, o) {
    const [cx, cy, cz] = o.c, [rx, ry, rz] = o.r, lv = o.level, k = o.k ?? 0.0012, lump = o.lump ?? 0;
    const X = (v.nx - 1) * v.h, Y = (v.ny - 1) * v.h, Z = (v.nz - 1) * v.h;
    v.each(0, 0, 0, X, Y, Z, (n, x, y, z) => {
      let d = smax(sdEllipsoid(x - cx, y - cy, z - cz, rx, ry, rz), y - lv, k);
      if (lump) d += fbm(x * 120, y * 120, z * 120) * lump;
      d = Math.min(d, v.band);
      const nd = o.add ? smin(v.d[n], d, 0.0008) : d;
      if (o.color && d < v.h * 1.5 && (!o.add || d < v.d[n])) {
        v.col[n * 3] = o.color[0]; v.col[n * 3 + 1] = o.color[1]; v.col[n * 3 + 2] = o.color[2];
        if (o.mat != null) v.mat[n] = o.mat;
        if (!o.add) { v.paint[n * 4 + 3] = 0; }
      }
      v.d[n] = nd;
    });
  },
  /** A baked hollow (signed distance grid, aligned with this volume's voxels) kept for later fills. {dims, data(Int16), unit, off:[i,j,k]} */
  clear(v, o) { v.d.fill(v.band); if (o?.color) for (let i = 0; i < v.col.length; i++) v.col[i] = o.color[i % 3]; v.paint.fill(0); v.mat.fill(0); v.flour.fill(0); },
  setGrid(v, o) { v.grid = { dims: o.dims, data: o.data instanceof Int16Array ? o.data : new Int16Array(o.data), unit: o.unit, off: o.off || [0, 0, 0] }; },
  /** Fill the baked hollow up to a level. grow: push the surface into the wall so nothing gaps at the pith.
   *  pattern 'lemon': juice cells in wedge segments round the long axis (axis:[y,z], n segments), white membranes
   *  and core. Otherwise a plain colour. {level, grow, k, color, mat, pattern, axis, n, lump, empty, men, menW}
   *  dome (with cx, cz, hr): heaped in the middle; from: only what lies above this height is new, the layers under it keep their colour */
  fill(v, o) {
    const G = v.grid;
    if (!G) return;
    const [gx, gy, gz] = G.dims, [ox, oy, oz] = G.off, lv = o.level, grow = o.grow ?? 0, k = o.k ?? 0.0012, lump = o.lump ?? 0;
    const lemon = o.pattern === 'lemon';
    const ay = o.axis?.[0] ?? lv, az = o.axis?.[1] ?? 0, NS = o.n ?? 10;
    for (let kk = 0; kk < v.nz; kk++) for (let j = 0; j < v.ny; j++) for (let i = 0; i < v.nx; i++) {
      const n = v.idx(i, j, kk);
      const x = i * v.h, y = j * v.h, z = kk * v.h;
      const gi = i - ox, gj = j - oy, gk = kk - oz;
      let dc = 0.01;
      if (gi >= 0 && gj >= 0 && gk >= 0 && gi < gx && gj < gy && gk < gz) dc = G.data[(gk * gy + gj) * gx + gi] * G.unit;
      else if (gi >= 0 && gk >= 0 && gi < gx && gk < gz && gj >= gy) dc = -0.002;          // above the grid: open top
      // men: the filling creeps up the wall in a soft meniscus instead of rounding off into a gap
      let lvl = o.men ? lv + o.men * Math.exp(-Math.max(0, -dc) / (o.menW ?? 0.0018)) : lv; const rr = o.dome ? ((x - o.cx) ** 2 + (z - o.cz) ** 2) / (o.hr * o.hr) : 0;
      if (o.dome) lvl += o.dome * (1 - Math.min(1, rr));
      let d = o.empty ? 0.01 : smax(dc - grow, y - lvl, k);
      if (lump) { const lf = o.lf ?? 120; d += fbm(x * lf, y * lf, z * lf) * lump; }
      d = Math.min(d, v.band);
      if (d < v.h * 2.5 && o.color && !(o.from != null && y < o.from + (o.dome0 ?? 0) * (1 - Math.min(1, rr)) + (fbm(x * 210, 3, z * 210) - 0.5) * 0.0022)) {
        let r = o.color[0], g = o.color[1], b = o.color[2];
        if (lemon) {
          const dy = ay - y, dz = z - az, rho = Math.hypot(dy, dz), th = Math.atan2(dz, dy);
          // segment walls: radial sheets round the axis (seen in any cross cut) ...
          const seg = (th / (2 * Math.PI)) * NS + 0.5;
          const f = Math.abs(seg - Math.round(seg));
          const memA = clamp(1 - (f + vnoise(x * 160, rho * 400, 3) * 0.05) / (0.03 + 0.0005 / Math.max(rho, 0.002)), 0, 1);
          // ... and, in a long cut, the walls of the segments beside the knife show as lines from tip to tip
          const ex = clamp(1 - (x - o.cx) * (x - o.cx) / (o.hx * o.hx), 0.02, 1), Rl = Math.sqrt(ex) * (o.hr ?? 0.026);
          const u = rho / Math.max(Rl, 1e-4) + vnoise(x * 220, 7, z * 90) * 0.05;
          const memB = Math.max(clamp(1 - Math.abs(u - 0.42) / 0.035, 0, 1), clamp(1 - Math.abs(u - 0.78) / 0.03, 0, 1)) * 0.85;
          const core = clamp(1 - rho / (0.0026 + 0.0012 * ex), 0, 1);
          // juice sacs: slim teardrops pointing at the core, each its own shade of yellow
          const sac = vnoise(x * 1500, rho * 380, th * 30 + z * 400);
          const edge = smoothstep(0.55, 0.0, Math.abs(vnoise(x * 1500 + 9, rho * 380, th * 30 + z * 400 + 4) - 0.5));
          const t = 0.88 + sac * 0.26 - edge * 0.06;
          r = Math.min(255, 238 * t); g = Math.min(255, 192 * t); b = 52 * (0.6 + sac * 0.9);
          const w = Math.max(memA, memB, core);
          r += (248 - r) * w; g += (238 - g) * w; b += (196 - b) * w;
        }
        v.col[n * 3] = r; v.col[n * 3 + 1] = g; v.col[n * 3 + 2] = b;
        v.mat[n] = o.mat ?? 0;
        v.paint[n * 4 + 3] = 0;
      }
      v.d[n] = d;
    }
  },
  carve(v, o) { // capsule {a, b, r, k}
    const { a, b, r } = o, k = o.k ?? 0.0015;
    const m = r + k + v.h * 2;
    v.each(Math.min(a[0], b[0]) - m, Math.min(a[1], b[1]) - m, Math.min(a[2], b[2]) - m, Math.max(a[0], b[0]) + m, Math.max(a[1], b[1]) + m, Math.max(a[2], b[2]) + m, (n, x, y, z) => {
      const d = sdCapsule(x, y, z, a[0], a[1], a[2], b[0], b[1], b[2], r);
      v.d[n] = smax(v.d[n], -d, k);
    });
  },
  add(v, o) { // capsule add (icing / chocolate lines) {a,b,r,k,paint:[r,g,b,a],mat}
    const { a, b, r } = o, k = o.k ?? 0.0012;
    const m = r + k + v.h * 2;
    v.each(Math.min(a[0], b[0]) - m, Math.min(a[1], b[1]) - m, Math.min(a[2], b[2]) - m, Math.max(a[0], b[0]) + m, Math.max(a[1], b[1]) + m, Math.max(a[2], b[2]) + m, (n, x, y, z) => {
      const d = sdCapsule(x, y, z, a[0], a[1], a[2], b[0], b[1], b[2], r);
      const before = v.d[n];
      const edge = o.edge ?? v.h * 1.5;   // how far the colour bleeds past the line: small = crisp
      if (d < Math.max(before, 0) + Math.max(v.h * 1.2, edge)) {
        const w = clamp(1.2 - d / edge, 0, 1);
        if (o.paint) for (let c = 0; c < 4; c++) v.paint[n * 4 + c] = Math.max(v.paint[n * 4 + c] * (1 - w), 0) + o.paint[c] * w;
        if (o.mat != null && w > 0.55) v.mat[n] = o.mat;
      }
      v.d[n] = smin(before, d, k);
    });
  },
  /** Piped cream through a star tip: a rope whose cross-section has `teeth` ridges that twist along the stroke
   *  (s0..s1 is the stroke length so far, so consecutive segments keep the spiral continuous). The cream is
   *  laid over what is there with a small blend so ridges stay crisp. {a, b, r, teeth, ridge, twist, s0, s1, color, mat, k} */
  pipe(v, o) {
    const { a, b, r } = o, k = o.k ?? 0.0004, T = o.teeth ?? 8, rg = o.ridge ?? 0.2, tw = o.twist ?? 0;
    const dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2], L = Math.hypot(dx, dy, dz) || 1e-9;
    const tx = dx / L, ty = dy / L, tz = dz / L;
    // a frame round the stroke
    let ux = -tz, uy = 0, uz = tx; if (Math.abs(ty) > 0.9) { ux = 1; uy = 0; uz = 0; }
    const ul = Math.hypot(ux, uy, uz); ux /= ul; uy /= ul; uz /= ul;
    const wx = ty * uz - tz * uy, wy = tz * ux - tx * uz, wz = tx * uy - ty * ux;
    const s0 = o.s0 ?? 0, s1 = o.s1 ?? L;
    const m = r * (1 + rg) + k + v.h * 2;
    v.each(Math.min(a[0], b[0]) - m, Math.min(a[1], b[1]) - m, Math.min(a[2], b[2]) - m, Math.max(a[0], b[0]) + m, Math.max(a[1], b[1]) + m, Math.max(a[2], b[2]) + m, (n, x, y, z) => {
      const px = x - a[0], py = y - a[1], pz = z - a[2];
      const t = clamp((px * tx + py * ty + pz * tz) / L, 0, 1);
      const qx = px - tx * t * L, qy = py - ty * t * L, qz = pz - tz * t * L;
      const rho = Math.hypot(qx, qy, qz);
      const th = Math.atan2(qx * wx + qy * wy + qz * wz, qx * ux + qy * uy + qz * uz);
      const sAt = s0 + (s1 - s0) * t;
      const R = r * (1 + rg * Math.cos(T * th + tw * sAt));
      const d = (rho - R) * 0.8;
      const before = v.d[n];
      if ((o.color || o.paint) && d < Math.max(before, 0) + v.h * 1.5) {
        const w = clamp(1.2 - d / (v.h * 1.5), 0, 1);
        if (o.color) for (let c = 0; c < 3; c++) v.col[n * 3 + c] = v.col[n * 3 + c] * (1 - w) + o.color[c] * w;
        if (o.mat != null && w > 0.5) v.mat[n] = o.mat;
        // cream piped onto a baked shell carries its own colour as paint, so the oven's browning never reaches it
        if (o.paint) for (let c = 0; c < 4; c++) v.paint[n * 4 + c] = v.paint[n * 4 + c] * (1 - w) + o.paint[c] * w;
        else v.paint[n * 4 + 3] *= 1 - w;
      }
      v.d[n] = smin(before, d, k);
    });
  },
  paintBrush(v, o) { // surface paint (blush / cocoa dust) {c, r, paint:[r,g,b,a], soft}
    const [cx, cy, cz] = o.c, r = o.r;
    v.each(cx - r, cy - r, cz - r, cx + r, cy + r, cz + r, (n, x, y, z) => {
      if (Math.abs(v.d[n]) > v.h * 3) return;
      const t = Math.hypot(x - cx, y - cy, z - cz) / r;
      if (t >= 1) return;
      const w = (1 - t * t) * (o.strength ?? 0.5) * (0.7 + 0.3 * vnoise(x * 900, y * 900, z * 900));
      for (let c = 0; c < 3; c++) v.paint[n * 4 + c] = v.paint[n * 4 + c] + (o.paint[c] - v.paint[n * 4 + c]) * clamp(w * 1.5, 0, 1);
      v.paint[n * 4 + 3] = Math.min(o.paint[3], v.paint[n * 4 + 3] + w * o.paint[3]);
      if (o.mat != null) v.mat[n] = o.mat;
    });
  },
  smooth(v, o) { // {c, r, s}
    const [cx, cy, cz] = o.c, r = o.r, s = o.s ?? 0.5;
    const { nx, ny } = v, L = nx * ny;
    const old = v._sm && v._sm.length === v.d.length ? v._sm : (v._sm = v.d.slice());
    const k0 = Math.max(0, Math.floor((cz - r) / v.h) - 1) * L, k1 = Math.min(v.nz, Math.ceil((cz + r) / v.h) + 2) * L; if (k1 > k0) old.set(v.d.subarray(k0, k1), k0);
    v.each(cx - r, cy - r, cz - r, cx + r, cy + r, cz + r, (n, x, y, z) => {
      const t = Math.hypot(x - cx, y - cy, z - cz) / r;
      if (t >= 1) return;
      const i = n % nx, j = ((n / nx) | 0) % ny;
      if (i < 1 || j < 1 || i >= nx - 1 || j >= v.ny - 1) return;
      const k = (n / (nx * ny)) | 0; if (k < 1 || k >= v.nz - 1) return;
      const avg = (old[n - 1] + old[n + 1] + old[n - nx] + old[n + nx] + old[n - nx * ny] + old[n + nx * ny]) / 6;
      v.d[n] = old[n] + (avg - old[n]) * s * (1 - t * t);
    });
  },
  grab(v, o) { // {c, r, delta:[dx,dy,dz]}
    const [cx, cy, cz] = o.c, r = o.r, [dx, dy, dz] = o.delta;
    const m = r + Math.hypot(dx, dy, dz);
    v.warp(cx - m, cy - m, cz - m, cx + m, cy + m, cz + m, (x, y, z, s) => {
      const t = Math.hypot(x - cx - dx * 0.5, y - cy - dy * 0.5, z - cz - dz * 0.5) / r;
      if (t >= 1) return false;
      const w = (1 - t * t) ** 2;
      s[0] = x - dx * w; s[1] = y - dy * w; s[2] = z - dz * w; return true;
    });
  },
  press(v, o) { // palm press toward plane: {c, r, amt (0..1 per call), floor}
    const [cx, cy, cz] = o.c, r = o.r, a = o.amt ?? 0.06, fl = o.floor ?? 0;
    const sy = 1 - a, sxz = 1 / Math.sqrt(sy);
    v.warp(cx - r * 1.6, 0, cz - r * 1.6, cx + r * 1.6, (v.ny - 1) * v.h, cz + r * 1.6, (x, y, z, s) => {
      const t = Math.hypot(x - cx, z - cz) / (r * 1.6);
      if (t >= 1) return false;
      const w = (1 - t * t) ** 1.5;
      const ky = 1 + (1 / sy - 1) * w, kx = 1 + (1 / sxz - 1) * w;
      s[0] = cx + (x - cx) * kx; s[1] = fl + (y - fl) * ky; s[2] = cz + (z - cz) * kx; return true;
    });
  },
  pinch(v, o) { // pull toward point: {c, r, amt}
    const [cx, cy, cz] = o.c, r = o.r, a = o.amt ?? 0.2;
    v.warp(cx - r, cy - r, cz - r, cx + r, cy + r, cz + r, (x, y, z, s) => {
      const t = Math.hypot(x - cx, y - cy, z - cz) / r;
      if (t >= 1) return false;
      const w = (1 - t * t) ** 2 * a;
      s[0] = x + (x - cx) * w; s[1] = y + (y - cy) * w; s[2] = z + (z - cz) * w; return true;
    });
  },
  inflate(v, o) { // {c, r, amt meters}
    const [cx, cy, cz] = o.c, r = o.r;
    v.each(cx - r, cy - r, cz - r, cx + r, cy + r, cz + r, (n, x, y, z) => {
      const t = Math.hypot(x - cx, y - cy, z - cz) / r; if (t >= 1) return;
      v.d[n] -= o.amt * (1 - t * t) ** 2;
    });
  },
  flour(v, o) { // dust flour on surface {c, r, amt}
    const [cx, cy, cz] = o.c, r = o.r;
    v.each(cx - r, cy - r, cz - r, cx + r, cy + r, cz + r, (n, x, y, z) => {
      if (Math.abs(v.d[n]) > v.h * 3) return;
      const t = Math.hypot(x - cx, y - cy, z - cz) / r; if (t >= 1) return;
      const nz = vnoise(x * 600, y * 600, z * 600) * 0.5 + 0.5;
      v.flour[n] = Math.min(255, v.flour[n] + (1 - t) * 255 * o.amt * nz);
    });
  },
  /** Rolling pin pass along a line: compress everything above `y` under the pin footprint, conserve volume by pushing it forward. */
  roll(v, o) { // {a:[x,z], b:[x,z] pin axis endpoints, y: pin bottom height, dir:[dx,dz], w: contact half-width}
    const { a, b, y: py, dir, w } = o;
    const ax = a[0], az = a[1], bx = b[0], bz = b[1];
    const lx = bx - ax, lz = bz - az, L2 = lx * lx + lz * lz;
    const push = o.push ?? 0.004;
    v.warp(0, 0, 0, (v.nx - 1) * v.h, (v.ny - 1) * v.h, (v.nz - 1) * v.h, (x, y, z, s) => {
      const t = clamp(((x - ax) * lx + (z - az) * lz) / L2, 0, 1);
      const qx = ax + lx * t, qz = az + lz * t;
      const fx = (x - qx) * dir[0] + (z - qz) * dir[1]; // signed distance along roll dir (positive = ahead)
      const across = Math.hypot(x - qx - dir[0] * fx, z - qz - dir[1] * fx);
      if (across > Math.sqrt(L2) * 0.5 + 0.02) return false;
      // pressure profile: strong under and just behind pin, pushes material forward
      const f = Math.exp(-(fx * fx) / (2 * w * w));
      if (f < 0.01) return false;
      const sq = y > py ? (y - py) : 0; // material above pin height gets pulled from higher up (compress)
      const ky = y > py * 0.2 ? 1 + 0.35 * f : 1;
      s[0] = x - dir[0] * push * f; s[2] = z - dir[1] * push * f; s[1] = Math.min(y * ky, y + sq);
      return true;
    });
    // hard clamp to pin height under contact
    v.each(0, py, 0, (v.nx - 1) * v.h, (v.ny - 1) * v.h, (v.nz - 1) * v.h, (n, x, y, z) => {
      const t = clamp(((x - ax) * lx + (z - az) * lz) / L2, 0, 1);
      const qx = ax + lx * t, qz = az + lz * t;
      const fx = (x - qx) * dir[0] + (z - qz) * dir[1];
      if (Math.abs(fx) < w * 0.8) v.d[n] = Math.max(v.d[n], y - py);
    });
  },
  /** Cookie cutter: intersect -> returns new volume id with the cut piece; removes it from this one. */
  cut(v, o, post) { // {shape, c:[x,z], rot, scale, newId, newDims}
    const { shape, c, rot = 0, scale = 1 } = o;
    const ca = Math.cos(rot), sa = Math.sin(rot);
    const local = (x, z) => { const dx = (x - c[0]) / scale, dz = (z - c[1]) / scale; return sd2(shape, dx * ca + dz * sa, -dx * sa + dz * ca) * scale; };
    // new volume sized to cutter
    const nv = new Vol(o.newId, o.dims[0], o.dims[1], o.dims[2], o.h);
    vols.set(o.newId, nv);
    const offx = c[0] - (nv.nx - 1) * nv.h / 2, offz = c[1] - (nv.nz - 1) * nv.h / 2, offy = o.offy ?? 0;
    for (let k = 0; k < nv.nz; k++) for (let j = 0; j < nv.ny; j++) for (let i = 0; i < nv.nx; i++) {
      const x = offx + i * nv.h, y = offy + j * nv.h, z = offz + k * nv.h;
      const n = nv.idx(i, j, k);
      const d0 = v.sd(x, y, z);
      // cutter wall: faint vertical drag striations where the steel slid through
      const s2 = local(x, z) + vnoise(x * 900, y * 90, z * 900) * 0.00012;
      const inside = Math.max(0, -s2);
      const keen = o.keen ? 0.12 : 1, pillow = keen * 0.001 * Math.exp(-inside / 0.0018);      // steel pushes the rim down -> soft pillowed edge
      const foot = 0.0005 * Math.exp(-Math.max(0, y) / 0.0011);  // dough squashes out at the board
      const lumpy = fbm(x * 170 + 3.1, y * 170, z * 170) * 0.00045 + vnoise(x * 620, y * 620, z * 620) * 0.00007;
      nv.d[n] = o.keen ? smax(d0, s2 + vnoise(x * 1300, y * 1300, z * 1300) * 0.0002, 0.0005) : smax(d0 + pillow + lumpy, s2 - foot, 0.0024);
      const ii = clamp(Math.round(x / v.h), 0, v.nx - 1), jj = clamp(Math.round(y / v.h), 0, v.ny - 1), kk = clamp(Math.round(z / v.h), 0, v.nz - 1);
      const m = v.idx(ii, jj, kk);
      nv.col[n * 3] = v.col[m * 3]; nv.col[n * 3 + 1] = v.col[m * 3 + 1]; nv.col[n * 3 + 2] = v.col[m * 3 + 2];
      nv.flour[n] = v.flour[m]; nv.mat[n] = v.mat[m];
      for (let cc = 0; cc < 4; cc++) nv.paint[n * 4 + cc] = v.paint[m * 4 + cc]; if (o.keen) { nv.depth0[n] = v.depth0[m]; nv.expo[n] = v.expo[m]; }
    }
    nv.clampBand(); if (o.keen) nv.baked = v.baked;
    // remove from source (slightly wider -> visible cut line)
    v.each(c[0] - 0.06 * scale, 0, c[1] - 0.06 * scale, c[0] + 0.06 * scale, (v.ny - 1) * v.h, c[1] + 0.06 * scale, (n, x, y, z) => {
      v.d[n] = smax(v.d[n], -(local(x, z) - 0.0012), 0.0006);
    });
    post.push(o.newId);
    return { origin: [offx, offy, offz] };
  },
  /** Whisk / spatula stroke: drag material along the tool, blend colour and flour toward the local mean,
   * optionally aerate (creaming lifts the surface), then keep everything inside the bowl. */
  /** A palette knife dabbed and dragged over whipped cream: long soft ridges along the stroke, the peaks between
   *  them pulled out along the surface normal and sheared the way the knife went. {c, r, n, dir, amp, seed} */
  spatula(v, o) {
    const [cx, cy, cz] = o.c, r = o.r, [nx, ny, nz] = o.n, amp = o.amp ?? 0.0011, sd = o.seed ?? 0;
    let [tx, ty, tz] = o.dir || [1, 0, 0];
    const dn = tx * nx + ty * ny + tz * nz; tx -= nx * dn; ty -= ny * dn; tz -= nz * dn;
    const tl = Math.hypot(tx, ty, tz) || 1; tx /= tl; ty /= tl; tz /= tl;
    const bx = ny * tz - nz * ty, by = nz * tx - nx * tz, bz = nx * ty - ny * tx;
    const m = r + amp * 2;
    v.warp(cx - m, cy - m, cz - m, cx + m, cy + m, cz + m, (x, y, z, s) => {
      const dx = x - cx, dy = y - cy, dz = z - cz;
      const t = Math.hypot(dx, dy, dz) / r;
      if (t >= 1) return false;
      const w = (1 - t * t) ** 2;
      const u = dx * tx + dy * ty + dz * tz, b = dx * bx + dy * by + dz * bz, hh = dx * nx + dy * ny + dz * nz;
      // ridges only ever lift: a knife pulls cream up into peaks, it does not dig holes in it
      const f = 1 - Math.abs(vnoise(u * 160 + sd, b * 400 - sd, hh * 300 + sd * 0.5));   // vnoise is -1..1
      const lift = amp * w * (f * f * f * 1.4 - 0.12 + vnoise(x * 700 + sd, y * 700, z * 700) * 0.1);
      const sh = amp * 0.2 * w * vnoise(u * 300 - sd, b * 300 + sd, hh * 300);
      s[0] = x - nx * lift - tx * sh; s[1] = y - ny * lift - ty * sh; s[2] = z - nz * lift - tz * sh;
      return true;
    });
  },
  smudge(v, o) { // {c, r, delta, mix, puff, flourKeep, bowl}
    const [cx, cy, cz] = o.c, r = o.r;
    if (o.delta && (o.delta[0] || o.delta[1] || o.delta[2])) OPS.grab(v, o);
    let sr = 0, sg = 0, sb = 0, sf = 0, n = 0;
    v.each(cx - r, cy - r, cz - r, cx + r, cy + r, cz + r, (i, x, y, z) => {
      if (v.d[i] > 0 || Math.hypot(x - cx, y - cy, z - cz) > r) return;
      sr += v.col[i * 3]; sg += v.col[i * 3 + 1]; sb += v.col[i * 3 + 2]; sf += v.flour[i]; n++;
    });
    if (n) {
      sr /= n; sg /= n; sb /= n; sf = (sf / n) * (o.flourKeep ?? 0.92);
      const mix = o.mix ?? 0.3, puff = o.puff ?? 0;
      v.each(cx - r, cy - r, cz - r, cx + r, cy + r, cz + r, (i, x, y, z) => {
        const t = Math.hypot(x - cx, y - cy, z - cz) / r;
        if (t >= 1) return;
        const w = (1 - t * t) ** 2;
        if (v.d[i] < v.h * 2) {
          const k = mix * w;
          v.col[i * 3] = Math.round(v.col[i * 3] + (sr - v.col[i * 3]) * k);
          v.col[i * 3 + 1] = Math.round(v.col[i * 3 + 1] + (sg - v.col[i * 3 + 1]) * k);
          v.col[i * 3 + 2] = Math.round(v.col[i * 3 + 2] + (sb - v.col[i * 3 + 2]) * k);
          v.flour[i] = Math.round(v.flour[i] + (sf - v.flour[i]) * k);
          if (o.toward) {   // creaming lightens butter; dough tightens toward its final colour
            const tk = (o.towardK ?? 0.05) * w;
            for (let c = 0; c < 3; c++) v.col[i * 3 + c] = Math.round(v.col[i * 3 + c] + (o.toward[c] - v.col[i * 3 + c]) * tk);
          }
        }
        if (puff && v.d[i] < v.h * 3) v.d[i] -= puff * w;
      });
    }
    if (o.bowl) OPS.contain(v, { ...o.bowl, box: [cx - r * 2, 0, cz - r * 2, cx + r * 2, (v.ny - 1) * v.h, cz + r * 2] });
  },
  /** Intersect with a bowl's inner surface: flat floor of radius r0, quarter-ellipse wall (ax wide, ay tall). */
  contain(v, o) { // {c:[x,y,z] inner floor centre, r0, ax, ay, box?}
    const [cx, cy, cz] = o.c, r0 = o.r0, ax = o.ax, ay = o.ay;
    const b = o.box || [0, 0, 0, (v.nx - 1) * v.h, (v.ny - 1) * v.h, (v.nz - 1) * v.h];
    v.each(b[0], b[1], b[2], b[3], b[4], b[5], (n, x, y, z) => {
      const q = Math.max(Math.hypot(x - cx, z - cz) - r0, 0), py = y - cy - ay;
      let e;
      if (py > 0) e = q - ax;
      else {
        const k0 = Math.hypot(q / ax, py / ay), k1 = Math.hypot(q / (ax * ax), py / (ay * ay));
        e = k1 > 1e-9 ? (k0 * (k0 - 1)) / k1 : -Math.min(ax, ay);
      }
      const sd = Math.max(e, cy - y);
      if (v.d[n] < sd) v.d[n] = sd;
    });
  },
  /** Loose powder will not stand steeper than its angle of repose: whatever does, slides. Works on the height of each
   *  column; only the powder on top moves, wet dough underneath stays put but can be buried. With wet: true everything
   *  moves, which at a small angle is a batter finding its level. add: powder falling in, [{x, z, V m3, r, color, dust}],
   *  laid down by true volume. {bowl, tan, passes, wet, rate, add} */
  avalanche(v, o) {
    if (o.clear) v.flour.fill(0);
    const { nx, ny, nz, h } = v, W = o.bowl, tan = (o.tan ?? 0.7) * h, H = new Float32Array(nx * nz), F = new Float32Array(nx * nz), B = new Float32Array(nx * nz), L = new Uint8Array(nx * nz), C = new Float32Array(nx * nz * 3), T = (ny - 2) * h;
    for (let k = 0; k < nz; k++) for (let i = 0; i < nx; i++) {
      const q = i + k * nx, rr = Math.hypot(i * h - W.c[0], k * h - W.c[2]), t = (rr - W.r0) / W.ax;
      F[q] = t >= 1 ? 9 : t <= 0 ? W.c[1] : Math.max(W.c[1], W.c[1] + W.ay * (1 - Math.sqrt(1 - t * t)));
      B[q] = H[q] = F[q]; if (F[q] > T) { F[q] = 9; continue; }
      for (let j = ny - 2; j >= 0; j--) {
        const n = v.idx(i, j, k), d0 = v.d[n]; if (d0 >= 0) continue;
        const d1 = v.d[n + nx]; H[q] = Math.max(F[q], (j + d0 / (d0 - d1)) * h); L[q] = v.flour[n];
        for (let c = 0; c < 3; c++) C[q * 3 + c] = v.col[n * 3 + c];
        if (!o.wet) for (let m = j; m >= 0; m--) { const w = v.idx(i, m, k); if (v.d[w] < 0 && v.flour[w] < 60) { B[q] = m === j ? H[q] : Math.min(H[q], Math.max(F[q], (m + 0.5) * h)); break; } }
        break;
      }
    }
    const H0 = H.slice();
    for (const p of o.add || []) {
      const R = Math.max(p.r, h * 2), cells = []; let sum = 0;
      for (let k = Math.max(1, Math.floor((p.z - R) / h)); k <= Math.min(nz - 2, Math.ceil((p.z + R) / h)); k++) for (let i = Math.max(1, Math.floor((p.x - R) / h)); i <= Math.min(nx - 2, Math.ceil((p.x + R) / h)); i++) {
        const q = i + k * nx, t = Math.hypot(i * h - p.x, k * h - p.z) / R; if (t >= 1 || F[q] > 8) continue;
        const w = (1 - t * t) ** 2; cells.push(q, w); sum += w;
      }
      for (let c = 0; c < cells.length; c += 2) {
        const q = cells[c], dh = p.V * cells[c + 1] / sum / (h * h), w = Math.min(1, dh / (h * 0.25)); H[q] += dh; L[q] = Math.max(L[q], p.dust);
        for (let e = 0; e < 3; e++) C[q * 3 + e] += (p.color[e] - C[q * 3 + e]) * w;
      }
    }
    const nb = [[1, 1], [-1, 1], [nx, 1], [-nx, 1], [nx + 1, 1.414], [nx - 1, 1.414], [-nx + 1, 1.414], [-nx - 1, 1.414]];
    for (let p = 0, moved = 1; p < (o.passes ?? 26) && moved > 1e-5; p++) {
      moved = 0;
      for (let kk = 1; kk < nz - 1; kk++) for (let ii = 1; ii < nx - 1; ii++) {
        const i = p & 1 ? nx - 1 - ii : ii, k = p & 2 ? nz - 1 - kk : kk, a = i + k * nx;
        if (F[a] > 8 || H[a] <= B[a] + 1e-5) continue;
        for (const [s, l] of nb) {
          const b = a + s; if (F[b] > 8) continue;
          const ex = H[a] - H[b] - tan * l; if (ex <= 0) continue;
          const m = Math.min(ex * (o.rate ?? 0.22), H[a] - B[a]); if (m <= 0) break;
          const w = Math.min(1, m / (h * 0.25)); H[a] -= m; H[b] += m; moved = Math.max(moved, m);
          for (let c = 0; c < 3; c++) C[b * 3 + c] += (C[a * 3 + c] - C[b * 3 + c]) * w;
          if (!o.wet) L[b] = Math.max(L[b], L[a]);
        }
      }
    }
    if (o.V) for (let n = 0; n < 3; n++) {         // nothing is lost: whatever ran off the edge of the grid's patience is spread back over what is wet
      let vol = 0, wet = 0; for (let q = 0; q < H.length; q++) if (F[q] < 8 && H[q] > F[q]) { vol += H[q] - F[q]; if (H[q] - F[q] > h * 0.4) wet++; }
      const dh = wet ? (o.V / (h * h) - vol) / wet : 0; if (Math.abs(dh) < 1e-6) break; for (let q = 0; q < H.length; q++) if (F[q] < 8 && H[q] - F[q] > h * 0.4) H[q] = Math.max(F[q], H[q] + dh);
    }
    for (let k = 1; k < nz - 1; k++) for (let i = 1; i < nx - 1; i++) {
      const q = i + k * nx; if (F[q] > 8 || Math.abs(H[q] - H0[q]) < 2e-5) continue;
      const g = (a, b) => (F[a] > 8 || F[b] > 8 ? 0 : (H[a] - H[b]) / (2 * h)), cs = 1 / Math.hypot(1, g(q + 1, q - 1), g(q + nx, q - nx)), up = H[q] > H0[q], bare = H[q] <= F[q] + 1e-4;
      for (let j = 0; j < ny; j++) {
        const n = v.idx(i, j, k), y = j * h, d = clamp((y - H[q]) * cs, -v.band, v.band);
        if (!up) { v.d[n] = Math.max(v.d[n], bare ? Math.max(d, h * 0.5) : d); continue; }
        if (y > H0[q] - h && y < H[q] + h * 2) { for (let c = 0; c < 3; c++) v.col[n * 3 + c] = C[q * 3 + c]; v.flour[n] = o.wet ? L[q] : Math.max(v.flour[n], L[q]); }
        v.d[n] = Math.min(v.d[n], d);
      }
    }
  },
  /** Kneading fold, animated: the far half of the dough turns over a hinge on the top surface. */
  foldBegin(v) {
    v._snap = { d: v.d.slice(), col: v.col.slice(), paint: v.paint.slice(), mat: v.mat.slice(), flour: v.flour.slice() };
    let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9, y1 = 0;   // dough bounds: the fold only touches what can move
    for (let k = 0; k < v.nz; k++) for (let j = 0; j < v.ny; j++) for (let i = 0; i < v.nx; i++) {
      if (v.d[v.idx(i, j, k)] >= 0) continue;
      if (i < x0) x0 = i; if (i > x1) x1 = i; if (k < z0) z0 = k; if (k > z1) z1 = k; if (j > y1) y1 = j;
    }
    v._snap.box = [x0, x1, z0, z1, y1];
  },
  foldStep(v, o) { // {f:[x,z], n:[nx,nz] (toward the far side), top, theta}
    const S = v._snap;
    if (!S) return;
    const { nx, ny, nz, h } = v;
    const fx = o.f[0], fz = o.f[1], ux = o.n[0], uz = o.n[1], top = o.top;
    const ct = Math.cos(o.theta), st = Math.sin(o.theta);
    const near = (x, y, z) => Math.round(clamp(x / h, 0, nx - 1)) + nx * (Math.round(clamp(y / h, 0, ny - 1)) + ny * Math.round(clamp(z / h, 0, nz - 1)));
    const [bx0, bx1, bz0, bz1, by1] = S.box, pad = by1 + 3;
    const I0 = Math.max(0, bx0 - pad), I1 = Math.min(nx - 1, bx1 + pad), K0 = Math.max(0, bz0 - pad), K1 = Math.min(nz - 1, bz1 + pad);
    const J1 = Math.min(ny - 1, Math.ceil((2 * top) / h) + 3);
    for (let k = K0; k <= K1; k++) for (let j = 0; j <= J1; j++) for (let i = I0; i <= I1; i++) {
      const x = i * h, y = j * h, z = k * h, n = i + nx * (j + ny * k);
      const s = (x - fx) * ux + (z - fz) * uz;
      const dn = Math.max(S.d[n], s);
      const yp = y - top;
      const ss = s * ct + yp * st, ys = -s * st + yp * ct;
      const sx = x + (ss - s) * ux, sz = z + (ss - s) * uz, sy = top + ys;
      const inDom = sx >= 0 && sy >= 0 && sz >= 0 && sx <= (nx - 1) * h && sy <= (ny - 1) * h && sz <= (nz - 1) * h;
      const df = inDom ? Math.max(v.sample(S.d, sx, sy, sz), -ss) : v.band;
      const m = df < dn ? near(sx, sy, sz) : n;
      v.d[n] = Math.min(dn, df);
      v.col[n * 3] = S.col[m * 3]; v.col[n * 3 + 1] = S.col[m * 3 + 1]; v.col[n * 3 + 2] = S.col[m * 3 + 2];
      v.paint[n * 4] = S.paint[m * 4]; v.paint[n * 4 + 1] = S.paint[m * 4 + 1]; v.paint[n * 4 + 2] = S.paint[m * 4 + 2]; v.paint[n * 4 + 3] = S.paint[m * 4 + 3];
      v.mat[n] = S.mat[m]; v.flour[n] = S.flour[m];
    }
  },
  foldEnd(v) { v._snap = null; v.clampBand(); },
  /** Kneading works dusted powder (cocoa, strawberry) into the dough and lets colour streaks diffuse into marbling. */
  knead(v, o) { // {absorb, diffuse}
    const { nx, ny, nz } = v, sxy = nx * ny, ab = o.absorb ?? 0.35, df = o.diffuse ?? 0.25;
    for (let n = 0; n < v.d.length; n++) {
      if (v.d[n] > v.h * 2) continue;
      if (v.mat[n] === 3 && v.paint[n * 4 + 3] > 0) {
        const a = (v.paint[n * 4 + 3] / 255) * ab;
        for (let c = 0; c < 3; c++) v.col[n * 3 + c] = Math.round(v.col[n * 3 + c] + (v.paint[n * 4 + c] - v.col[n * 3 + c]) * a);
        v.paint[n * 4 + 3] = Math.round(v.paint[n * 4 + 3] * (1 - ab));
        if (v.paint[n * 4 + 3] < 12) { v.paint[n * 4 + 3] = 0; v.mat[n] = 0; }
      }
    }
    if (df <= 0) return;
    const old = v.col.slice();
    for (let k = 1; k < nz - 1; k++) for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) {
      const n = i + nx * (j + ny * k);
      if (v.d[n] > v.h) continue;
      for (let c = 0; c < 3; c++) {
        const avg = (old[(n - 1) * 3 + c] + old[(n + 1) * 3 + c] + old[(n - nx) * 3 + c] + old[(n + nx) * 3 + c] + old[(n - sxy) * 3 + c] + old[(n + sxy) * 3 + c]) / 6;
        v.col[n * 3 + c] = Math.round(old[n * 3 + c] + (avg - old[n * 3 + c]) * df);
      }
    }
  },
  /** Re-gather all dough into one ball of equal volume (scrap re-roll). */
  regather(v, o) {
    const vol = o.V || v.volume();
    if (vol < 1e-8) return;
    let cr = 0, cg = 0, cb = 0, n = 0;
    for (let i = 0; i < v.d.length; i++) if (v.d[i] < 0) { cr += v.col[i * 3]; cg += v.col[i * 3 + 1]; cb += v.col[i * 3 + 2]; n++; }
    const r = Math.cbrt(vol * 3 / (4 * Math.PI) / 0.8);
    v.d.fill(v.band); v.flour.fill(0); v.paint.fill(0); v.mat.fill(0);
    OPS.ball(v, { c: [o.c[0], (o.c[1] || 0) + r * 0.74, o.c[2]], r: [r, r * 0.8, r], color: o.color || [cr / n, cg / n, cb / n], lump: o.lump ?? 0.0025, k: 0, flatBottom: 0.0005, seed: Math.random() * 100 });
  },
  /** Slide everything by d (meters): re-centres dough after a fold without resculpting it. */
  /** Tucked round under the hands: the shape leans towards a soft low boule of the same volume. {k, flat} */
  round(v, o) {
    const { nx, ny, nz, h, d } = v, c = v.centroid(), V = v.volume(), flat = o.flat ?? 0.52, k = o.k ?? 0.3, r = Math.cbrt((V * 3) / (4 * Math.PI) / flat) * 1.02, ry = r * flat, cy = ry * 0.94;
    for (let q = 0; q < nz; q++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
      const n = i + nx * (j + ny * q), x = i * h - c[0], y = j * h - cy, z = q * h - c[2], e = Math.hypot(x / r, y / ry, z / r), g = Math.hypot(x / (r * r), y / (ry * ry), z / (r * r)), s = e < 0.05 ? -ry : (e * (e - 1)) / Math.max(g, 1e-6);
      d[n] += (clamp(Math.max(s, 0.0012 - j * h), -v.band, v.band) - d[n]) * k;
    }
  },
  /** Dough is never lost or made: {V} grows or shrinks the whole skin evenly until the volume is back. */
  conserve(v, o) {
    const { d, h } = v, floor = v.nx;
    for (let n = 0; n < 6; n++) {
      let vol = 0, skin = 0; for (let i = 0; i < d.length; i++) { const f = clamp(0.5 - d[i] / h, 0, 1); vol += f; if (f > 0 && f < 1 && i % (v.nx * v.ny) >= floor) skin++; }
      const miss = o.V / h ** 3 - vol; if (!skin || Math.abs(miss) < vol * 0.004) return;
      const by = clamp((miss / skin) * h, -h * 0.8, h * 0.8); for (let i = 0; i < d.length; i++) d[i] = clamp(d[i] - by, -v.band, v.band);
    }
  },
  shift(v, o) {
    const [dx, dy, dz] = o.d;
    v.warp(0, 0, 0, (v.nx - 1) * v.h, (v.ny - 1) * v.h, (v.nz - 1) * v.h, (x, y, z, s) => { s[0] = x - dx; s[1] = y - dy; s[2] = z - dz; return true; });
    if (dy === 0) {   // flour rides along with the surface
      const f = v.flour.slice(), h = v.h, si = Math.round(dx / h), sk = Math.round(dz / h);
      v.flour.fill(0);
      for (let k = 0; k < v.nz; k++) for (let j = 0; j < v.ny; j++) for (let i = 0; i < v.nx; i++) {
        const i0 = i - si, k0 = k - sk;
        if (i0 >= 0 && k0 >= 0 && i0 < v.nx && k0 < v.nz) v.flour[v.idx(i, j, k)] = f[v.idx(i0, j, k0)];
      }
    }
  },
  /**
   * Rolling pin pass, volume-conserving. The sheet is treated as a heightfield on the board: everything the
   * pin sweeps above its bottom (py) is squeezed down and carried ahead as a bow wave, so the sheet really
   * lengthens in the rolling direction and spreads a little sideways. axis: 'x'|'z' (travel axis, local),
   * u0 -> u1 travel along it, a0..a1 the pin's reach along the other axis, w contact half-width.
   */
  /** a sheet rolled out on the board: {c:[x,z], R, t, color, seed} - an uneven round (quarter turns never
   *  give a perfect circle), edges rounded where the pin pushed them, hairline cracks at the rim, faint pin ripples */
  sheet(v, o) {
    const [cx, cz] = o.c, R = o.R, t = o.t, sd = o.seed ?? 3, e = t * 0.42;
    const m = R * 1.15;
    v.each(cx - m, 0, cz - m, cx + m, t * 2.2, cz + m, (n, x, y, z) => {
      const dx = x - cx, dz = z - cz, rr = Math.hypot(dx, dz), th = Math.atan2(dz, dx);
      const ca = Math.cos(th), sa = Math.sin(th);
      // outline: a lopsided round, slightly squared where the passes ran, with small torn notches
      let Re = R * (1 + 0.055 * vnoise(ca * 1.3 + sd, sa * 1.3, 0.7) + 0.022 * vnoise(ca * 4.1, sa * 4.1 + sd, 2.1) + 0.03 * Math.cos(4 * th + sd));
      Re -= Math.pow(Math.max(0, vnoise(ca * 9 + sd * 2, sa * 9, 5.3)), 5) * 0.009 + Math.pow(Math.max(0, vnoise(ca * 23, sa * 23 - sd, 8.1)), 6) * 0.004;
      // thickness: thinner toward the rim where the pin rolled off, the faintest ripples across
      const tt = t * (1 - 0.12 * Math.pow(Math.min(1, rr / Math.max(Re, 1e-4)), 3)) + vnoise(x * 70 + sd, z * 70, 1.7) * 0.00012 + Math.sin((dx * 0.8 + dz * 0.6) * 420 + vnoise(x * 30, z * 30, sd) * 3) * 0.00004;
      const qx = rr - Re + e, qy = Math.abs(y - tt * 0.5) - tt * 0.5 + e;
      let d = Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - e;
      d += fbm(x * 260 + sd, y * 260, z * 260) * 0.00018;
      if (d < v.d[n]) {
        v.d[n] = d;
        if (o.color) for (let c = 0; c < 3; c++) v.col[n * 3 + c] = o.color[c] * (1 + vnoise(x * 120, z * 120, sd) * 0.025);
      }
    });
  },
  /** The sheet draws itself together: notches close, crumbs join or go, and the rim is soft and round again. {r: cells} */
  tidy(v, o) {
    const { nx, ny, nz, h } = v, R = o.r ?? 3, N = nx * nz, T = new Float32Array(N), J = new Int16Array(N).fill(-1); let live = 0, sum = 0; const col = [0, 0, 0]; let cn = 0;
    for (let k = 0; k < nz; k++) for (let i = 0; i < nx; i++) for (let j = ny - 2; j >= 0; j--) { const n = v.idx(i, j, k), d0 = v.d[n]; if (d0 < 0) { const d1 = v.d[v.idx(i, j + 1, k)], q = i + k * nx; T[q] = (j + clamp(d0 / (d0 - d1), 0, 1)) * h; J[q] = j; if (T[q] > h * 1.3) { live++; sum += T[q]; col[0] += v.col[n * 3]; col[1] += v.col[n * 3 + 1]; col[2] += v.col[n * 3 + 2]; cn++; } break; } }
    if (!live) return; const mean = sum / live; for (let c = 0; c < 3; c++) col[c] = Math.round(col[c] / cn);
    const blur = (src) => { let a = src; for (let pass = 0; pass < 2; pass++) for (const [st, n, m, sm] of [[1, nx, nz, nx], [nx, nz, nx, 1]]) { const b = new Float32Array(N); for (let l = 0; l < m; l++) { const o0 = l * sm; let s = 0; for (let x = -R; x <= R; x++) if (x >= 0 && x < n) s += a[o0 + x * st]; for (let x = 0; x < n; x++) { b[o0 + x * st] = s / (2 * R + 1); if (x + R + 1 < n) s += a[o0 + (x + R + 1) * st]; if (x - R >= 0) s -= a[o0 + (x - R) * st]; } } a = b; } return a; };
    const occ = new Float32Array(N), th = new Float32Array(N); for (let q = 0; q < N; q++) if (T[q] > h * 1.3) { occ[q] = 1; th[q] = Math.min(T[q], mean * 1.6); }
    const B = blur(occ), H = blur(th), e = Math.min(0.0024, mean * 0.42);
    for (let k = 0; k < nz; k++) for (let i = 0; i < nx; i++) {
      const q = i + k * nx, b = B[q], side = (0.5 - b) * (2 * R + 1) * h; if (b < 0.02 && J[q] < 0) continue; const t = b > 0.05 ? H[q] / b : mean, src = J[q] >= 0 ? v.idx(i, J[q], k) : -1, c0 = src >= 0 ? v.col[src * 3] : col[0], c1 = src >= 0 ? v.col[src * 3 + 1] : col[1], c2 = src >= 0 ? v.col[src * 3 + 2] : col[2], fl = src >= 0 ? v.flour[src] : 0;
      for (let j = 0; j < ny; j++) { const n = v.idx(i, j, k), y = j * h, x1 = side + e, y1 = Math.abs(y - t * 0.5) - t * 0.5 + e, d = Math.hypot(Math.max(x1, 0), Math.max(y1, 0)) + Math.min(Math.max(x1, y1), 0) - e; if (v.d[n] >= 0 && d < h) { v.col[n * 3] = c0; v.col[n * 3 + 1] = c1; v.col[n * 3 + 2] = c2; } v.d[n] = clamp(Math.max(d, 0.0005 - y), -v.band, v.band); v.flour[n] = Math.abs(y - t) < h * 1.6 ? fl : 0; }
    }
  },
  /** A quick sweep of the pin is many small ones: however fast the hand (or slow the machine), the dough moves the same. */
  rollPass(v, o, post, out) {
    const n = clamp(Math.ceil(Math.abs(o.u1 - o.u0) / 0.008), 1, 12); for (let i = 0; i < n; i++) OPS.rollStep(v, { ...o, u0: o.u0 + (o.u1 - o.u0) * i / n, u1: o.u0 + (o.u1 - o.u0) * (i + 1) / n }, post, out);
  },
  rollStep(v, o, post, out) {
    const { nx, ny, nz, h } = v, alongX = o.axis === 'x';
    const NU = alongX ? nx : nz, NA = alongX ? nz : nx;
    const id = (u, a, j) => (alongX ? v.idx(u, j, a) : v.idx(a, j, u));
    // T = column height as a slab resting on the board. Overhanging columns (a ball's rounded sides)
    // count only their real thickness, so pressing them flat conserves the dough's true volume.
    const T = new Float32Array(NU * NA), top0 = new Float32Array(NU * NA);
    const topJ = new Int16Array(NU * NA).fill(-1);
    for (let a = 0; a < NA; a++) for (let u = 0; u < NU; u++) {
      const q = u + a * NU;
      for (let j = ny - 2; j >= 0; j--) {
        const d0 = v.d[id(u, a, j)];
        if (d0 < 0) { const d1 = v.d[id(u, a, j + 1)]; top0[q] = (j + clamp(d0 / (d0 - d1), 0, 1)) * h; topJ[q] = j; break; }
      }
      if (topJ[q] < 0) continue;
      let bot = 0;
      for (let j = 0; j < topJ[q]; j++) {
        const d0 = v.d[id(u, a, j)], d1 = v.d[id(u, a, j + 1)];
        if (d0 < 0) break;
        if (d1 < 0) { bot = (j + clamp(d0 / (d0 - d1), 0, 1)) * h; break; }
      }
      T[q] = bot < 0.0016 ? top0[q] : top0[q] - bot + 0.0005;
    }
    const sg = Math.sign(o.u1 - o.u0) || 1, w = o.w ?? 0.006, py = o.py;
    const lo = Math.min(o.u0, o.u1) - w, hi = Math.max(o.u0, o.u1) + w * 0.4;
    const ua = clamp(Math.floor(lo / h), 0, NU - 1), ub = clamp(Math.ceil(hi / h), 0, NU - 1);
    const aa = clamp(Math.floor(o.a0 / h), 0, NA - 1), ab = clamp(Math.ceil(o.a1 / h), 0, NA - 1);
    const front = sg > 0 ? ub + 1 : ua - 1;
    // Squeezed dough is extruded at the nip: everything still ahead of the pin slides forward by
    // excess / thickness-ahead, and the gap fills at the rolled thickness. The sheet lengthens; no wave piles up.
    const tmax = (ny - 4) * h, tmin = h * 1.3;
    const touched = new Uint8Array(NU * NA);
    const donor = new Int16Array(NU * NA).fill(-1);
    const T0 = T.slice();
    const line = new Float32Array(NU);
    let under = 0;
    for (let a = aa; a <= ab; a++) {
      let ex = 0, lim = py;
      for (let u = ua; u <= ub; u++) {
        const q = u + a * NU;
        const ripple = (vnoise(u * 0.9, a * 0.9, 7.3) * 0.5 + 0.5) * 0.00025;
        lim = py + ripple;
        if (T[q] > lim) { ex += T[q] - lim; T[q] = lim; touched[q] = 1; }
        else if (top0[q] > lim + h * 0.25) touched[q] = 1;   // an overhang the pin presses down onto the board
        under = Math.max(under, T[q]);
      }
      if (ex <= 0 || front < 0 || front >= NU) continue;
      for (const da of [-1, 1]) {        // a little squeezes out sideways where there is dough beside this line
        const a2 = a + da; if (a2 < 0 || a2 >= NA) continue;
        let n = 0; for (let u = ua; u <= ub; u++) if (T0[u + a2 * NU] > tmin) n++;
        if (!n) continue;
        const side = (ex * 0.05) / n;
        for (let u = ua; u <= ub; u++) { const q = u + a2 * NU; if (T0[q] > tmin) { T[q] += side; touched[q] = 1; } }
        ex *= 0.95;
      }
      const tf = Math.max(T[front + a * NU], lim);
      const dc = ex / tf;                  // columns to slide (in units of h, since ex is a sum of heights)
      let before = ex;
      for (let u = 0; u < NU; u++) { line[u] = T[u + a * NU]; if ((u - front) * sg >= 0) before += line[u]; }
      for (let k = 0; ; k++) {
        const u = front + sg * k;
        if (u < 0 || u >= NU) break;
        const src = k - dc;                // where this column's dough came from (relative to front)
        let val, dk;
        if (src <= -1) { val = tf; dk = front - sg; }
        else if (src < 0) {                // between the squeezed column (tf) and the old front: keeps the shift exact
          const f = src + 1, t1 = line[front];
          val = tf + (t1 - tf) * f; dk = f < 0.5 ? front - sg : front;
        } else {
          const k0 = Math.floor(src), f = src - k0;
          const u0 = front + sg * k0, u1 = front + sg * (k0 + 1);
          const t0 = u0 >= 0 && u0 < NU ? line[u0] : 0, t1 = u1 >= 0 && u1 < NU ? line[u1] : 0;
          val = t0 + (t1 - t0) * f; dk = f < 0.5 ? u0 : u1;
        }
        const q = u + a * NU;
        if (Math.abs(val - T[q]) > 1e-6) { T[q] = Math.min(tmax, val); touched[q] = 1; donor[q] = clamp(dk, 0, NU - 1); }
        if (src > 0 && line[clamp(front + sg * Math.floor(src), 0, NU - 1)] <= 0 && val <= 0) break;
      }
      for (let u = sg > 0 ? NU - 1 : 0; (u - front) * sg > 0; u -= sg) {
        const q = u + a * NU, t = T[q];
        if (t > 0 && t < 0.0024) { T[q - sg] += t; T[q] = 0; touched[q] = touched[q - sg] = 1; if (donor[q - sg] < 0) donor[q - sg] = donor[q]; }
      }
      // what is left over (or would slide off the work area) thickens the sheet it belongs to: never a ridge at the far edge
      let after = 0;
      for (let u = 0; u < NU; u++) if ((u - front) * sg >= 0) after += T[u + a * NU];
      let rest = before - after;
      for (const ahead of [true, false]) {
        if (rest <= 1e-6) break; const at = []; for (let u = 1; u < NU - 1; u++) if (T[u + a * NU] > tmin && (!ahead || (u - front) * sg >= 0)) at.push(u + a * NU);
        if (at.length < (ahead ? 6 : 1)) continue; const add = rest / at.length; for (const q of at) { const g = Math.min(add, tmax - T[q]); T[q] += g; rest -= g; touched[q] = 1; if (donor[q] < 0) donor[q] = q - a * NU; } break;
      }
    }
    let top = 0;
    for (let a = 0; a < NA; a++) for (let u = 0; u < NU; u++) {
      const q = u + a * NU;
      top = Math.max(top, T[q]);
      if (!touched[q]) continue;
      // donor colour: where this column's dough came from (slid), else its own old top, else the column behind
      let du = donor[q] >= 0 ? donor[q] : u, da = a, dj = topJ[du + a * NU];
      if (dj < 0) { du = clamp(u - sg, 0, NU - 1); dj = topJ[du + a * NU]; if (dj < 0) { du = clamp(u - 2 * sg, 0, NU - 1); dj = Math.max(0, topJ[du + a * NU]); } }
      const dn = id(du, da, dj);
      const c0 = v.col[dn * 3], c1 = v.col[dn * 3 + 1], c2 = v.col[dn * 3 + 2], fl = v.flour[dn];
      const t = T[q];
      for (let j = 0; j < ny; j++) {
        const n = id(u, a, j), y = j * h;
        const nd = t < 0.0007 ? v.band : clamp(Math.max(y - t, 0.0005 - y), -v.band, v.band);
        if (nd < 0 && v.d[n] >= 0) { v.col[n * 3] = c0; v.col[n * 3 + 1] = c1; v.col[n * 3 + 2] = c2; }
        v.d[n] = nd;
        v.flour[n] = Math.abs(y - t) < h * 1.6 ? Math.round(fl * 0.94) : 0;
      }
    }
    const live = []; for (let q = 0; q < T.length; q++) if (T[q] > tmin) live.push(T[q]);
    live.sort((x, y) => x - y);
    out.top = top; out.under = under; out.p90 = live.length ? live[(live.length * 0.9) | 0] : 0;
  },
  /** Compute bake exposure field (call once when entering the oven). */
  prepBake(v, o) {
    const { nx, ny, nz, h } = v, bw = o?.bottom ?? 1;
    for (let k = 1; k < nz - 1; k++) for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) {
      const n = v.idx(i, j, k);
      const d = v.d[n];
      if (d > h * 3) { v.expo[n] = 0; continue; }
      const lap = (v.d[n - 1] + v.d[n + 1] + v.d[n - nx] + v.d[n + nx] + v.d[n - nx * ny] + v.d[n + nx * ny] - 6 * d) / h;
      const edge = clamp(lap * 2.2, 0, 1);
      const bottom = clamp(1 - (j * h) / 0.0035, 0, 1) * bw;
      const surf = clamp(1 - Math.max(0, -d) / 0.002, 0, 1);
      const nse = 0.85 + 0.3 * (vnoise(i * 0.35, j * 0.35, k * 0.35) * 0.5 + 0.5);
      v.expo[n] = clamp((0.42 + edge * 0.9 + bottom * 0.75) * surf * nse * 140, 0, 255);
    }
  },
  /** Butter melts before the crumb sets: arrises tighter than `round` relax into a soft shoulder, and the body
   *  settles a little uneven (`wobble`, metres). Iced or chocolate details keep their edge. */
  slump(v, { round = 0.0026, wobble = 0.00032 } = {}) {
    const { nx, ny, nz, h, d } = v, sx = 1, sy = nx, sz = nx * ny;
    if (wobble > 0) for (let k = 1; k < nz - 1; k++) for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) {
      const n = v.idx(i, j, k); if (Math.abs(d[n]) > h * 4) continue;
      const x = i * h, y = j * h, z = k * h;
      d[n] += wobble * (vnoise(x * 85 + 7, y * 60, z * 85) + 0.5 * vnoise(x * 230, y * 190 + 3, z * 230 + 9)) * Math.min(1, y / 0.002);
    }
    if (!(round > 0)) return;
    const k0 = 1 / round, dt = h * h * 0.15, pa = v.paint, band = [], add = new Float32Array(d.length);
    for (let k = 2; k < nz - 2; k++) for (let j = 2; j < ny - 2; j++) for (let i = 2; i < nx - 2; i++) { const n = v.idx(i, j, k); if (Math.abs(d[n]) < h * 3.5) band.push(n); }
    for (let it = 0; it < 16; it++) {
      for (const n of band) {
        const kap = (d[n + sx] + d[n - sx] + d[n + sy] + d[n - sy] + d[n + sz] + d[n - sz] - 6 * d[n]) / (h * h);
        const keep = pa ? 1 - (pa[n * 4 + 3] / 255) : 1;
        add[n] = Math.min(Math.max(0, kap - k0) * dt, h * 0.25) * keep;
      }
      for (const n of band) d[n] += add[n];
    }
  },
  /** Finalize bake: apply spread warp, store crust depth, keep bake amount. */
  finishBake(v, o) {
    const s = o.spread ?? 0.06, sink = o.sink ?? 0.1;
    const [cx, , cz] = v.centroid();
    v.warp(0, 0, 0, (v.nx - 1) * v.h, (v.ny - 1) * v.h, (v.nz - 1) * v.h, (x, y, z, out) => {
      out[0] = cx + (x - cx) / (1 + s); out[1] = y / (1 - sink * 0.5); out[2] = cz + (z - cz) / (1 + s); return true;
    });
    // smooth once to soften the raw edge into a baked rounded rim
    OPS.smooth(v, { c: [cx, 0.01, cz], r: 0.2, s: 0.35 });
    const h = v.h, { nx, ny, nz } = v, d = v.d;
    OPS.slump(v, { round: o.round, wobble: o.wobble });
    for (let n = 0; n < d.length; n++) v.depth0[n] = clamp(Math.round(-d[n] / h), -126, 127);
    // sculpting (grabs, pinches, smoothing) leaves the field squeezed or stretched, so its raw value is not a
    // distance: divide by the gradient, or a pulled nose reads as 'deep inside' and shows crumb on the crust
    for (let k = 1; k < nz - 1; k++) for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) {
      const n = v.idx(i, j, k);
      if (d[n] > h * 4 || d[n] < -h * 6) continue;
      const gx = d[n + 1] - d[n - 1], gy = d[n + nx] - d[n - nx], gz = d[n + nx * ny] - d[n - nx * ny];
      const g = Math.hypot(gx, gy, gz) / (2 * h);
      v.depth0[n] = clamp(Math.round(-d[n] / (Math.max(g, 0.35) * h)), -126, 127);
    }
    // recompute exposure on the final shape so bites reveal crust thickness correctly
    OPS.prepBake(v);
    v.baked = o.amount;
  },
  /** Dry dough tears as it bakes: a net of fissures, wider where the crust stretched, crumb showing inside. {amt, seed, size} */
  crackle(v, o) {
    const h = v.h, d = v.d, amt = o.amt ?? 1, sd = o.seed ?? 1, S = o.size ?? 0.0075, deep = 0.0026 * amt, cut = new Float32Array(d.length);
    v.each(0, 0, 0, (v.nx - 1) * h, (v.ny - 1) * h, (v.nz - 1) * h, (n, x, y, z) => {
      if (d[n] > h * 2 || d[n] < -deep - h) return;
      const wx = x / S + vnoise(x * 240, y * 240, z * 240 + sd) * 0.45, wy = y / S * 0.6 + sd * 3.1, wz = z / S + vnoise(x * 240 + 9, y * 240, z * 240 + sd) * 0.45;
      let f1 = 9, f2 = 9; const ix = Math.floor(wx), iy = Math.floor(wy), iz = Math.floor(wz);
      for (let a = -1; a < 2; a++) for (let b = -1; b < 2; b++) for (let c = -1; c < 2; c++) {
        const X = ix + a, Y = iy + b, Z = iz + c, hs = (k) => { const q = Math.sin(X * 127.1 + Y * 311.7 + Z * 74.7 + k * 53.3) * 43758.5453; return q - Math.floor(q); };
        const e = Math.hypot(X + hs(1) - wx, Y + hs(2) - wy, Z + hs(3) - wz); if (e < f1) { f2 = f1; f1 = e; } else if (e < f2) f2 = e;
      }
      const w = (0.05 + 0.17 * amt) * (0.55 + 0.9 * smoothstep(-0.4, 0.5, vnoise(x * 90, z * 90, sd)));
      cut[n] = deep * Math.pow(1 - smoothstep(0, w, f2 - f1), 1.4) * smoothstep(0.0006, 0.0022, y);
    });
    for (let n = 0; n < d.length; n++) if (cut[n]) d[n] = Math.min(v.band, d[n] + cut[n]);
    OPS.prepBake(v);
  },
  /** The door was opened too soon: the steam goes, the crown sinks in and the walls crease. {amt, seed} */
  collapse(v, o) {
    const [cx, , cz] = v.centroid(), amt = o.amt ?? 0.45, sd = o.seed ?? 2, R = o.R ?? 0.022;
    v.warp(0, 0, 0, (v.nx - 1) * v.h, (v.ny - 1) * v.h, (v.nz - 1) * v.h, (x, y, z, out) => {
      const r2 = ((x - cx) ** 2 + (z - cz) ** 2) / (R * R), th = Math.atan2(z - cz, x - cx);
      // the crown drops into the hollow, the shoulders stay a little; the skin, too big now, gathers in soft radial pleats
      const pleat = Math.sin(th * 9 + sd + 1.6 * vnoise(x * 120, z * 120, sd)) * smoothstep(0.12, 0.6, r2) * 0.055;
      const w = clamp(0.84 + 0.20 * Math.exp(-r2 * 2.6) + 0.10 * vnoise(x * 110 + sd, z * 110, y * 30) + pleat, 0, 1.14), s = 1 + amt * 0.16;
      out[0] = cx + (x - cx) / s; out[1] = y / (1 - amt * w); out[2] = cz + (z - cz) / s; return true;
    });
    OPS.prepBake(v);
  },
  /** Choux in the oven: steam lifts the shell up and out (rise, spread about the base centre), then the inside
   *  is left hollow: an irregular cavity a wall's thickness under the crust, its walls laced with eggy webs. Run
   *  after finishBake, so the cavity walls keep their crumb depth and read as tender interior, not crust.
   *  {rise, spread, wall, base:[x,z], seed} */
  puff(v, o) {
    const rise = o.rise ?? 0.8, sp = o.spread ?? 0.3, wall = o.wall ?? 0.0028, sd = o.seed ?? 3;
    const bx = o.base?.[0] ?? (v.nx - 1) * v.h / 2, bz = o.base?.[1] ?? (v.nz - 1) * v.h / 2;
    if (o.grow) {
      // one moment of the oven's rise: up and out, the foot held by the paper; no hollow yet
      v.warp(0, 0, 0, (v.nx - 1) * v.h, (v.ny - 1) * v.h, (v.nz - 1) * v.h, (x, y, z, out) => {
        const foot = clamp(y / 0.006, 0, 1), s = 1 + sp * (0.35 + 0.65 * foot);
        out[0] = bx + (x - bx) / s; out[1] = y / (1 + rise); out[2] = bz + (z - bz) / s; return true;
      });
      return;
    }
    // steam inflates the middle more than the foot, which stays stuck to the paper
    v.warp(0, 0, 0, (v.nx - 1) * v.h, (v.ny - 1) * v.h, (v.nz - 1) * v.h, (x, y, z, out) => {
      const foot = clamp(y / 0.006, 0, 1);
      const s = 1 + sp * (0.35 + 0.65 * foot);
      out[0] = bx + (x - bx) / s; out[1] = y / (1 + rise); out[2] = bz + (z - bz) / s; return true;
    });
    OPS.smooth(v, { c: [bx, 0.02, bz], r: 0.2, s: 0.25 });
    const h = v.h, d = v.d;
    for (let n = 0; n < d.length; n++) v.depth0[n] = clamp(Math.round(-d[n] / h), -126, 127);
    OPS.prepBake(v);
    // the hollow: everything deeper than the wall, with noise so the walls vary and webs cross the void
    for (let k = 0; k < v.nz; k++) for (let j = 0; j < v.ny; j++) for (let i = 0; i < v.nx; i++) {
      const n = v.idx(i, j, k);
      if (d[n] > -wall) continue;
      const x = i * h, y = j * h, z = k * h;
      const w = wall * (1 + 0.55 * fbm(x * 160 + sd, y * 160, z * 160)) + Math.max(0, 0.004 - y) * 0.6;   // thicker floor
      const web = Math.abs(vnoise(x * 210 + sd, y * 140, z * 210)) < 0.05 ? 0.0012 : 0;                     // eggy membranes
      const cav = -(d[n] + w) - web;
      d[n] = Math.max(d[n], cav);
    }
    v.baked = Math.max(v.baked, o.amount ?? v.baked);
  },
  /** A standing ribbon of cream piped round a centre: a thin wavy wall leaning out, its lip rising and falling, fine
   *  lines from the nozzle running along it. Piped a sector at a time. {c:[x,y,z] foot centre, rb, rt radii at foot and
   *  lip, H, T thickness, waves:[[n, amp, phase]...], a0, a1, paint, color, mat, k} */
  ribbon(v, o) {
    const [cx, cy, cz] = o.c, { rb, rt, H, T } = o, k = o.k ?? 0.0012, a0 = o.a0 ?? 0, a1 = o.a1 ?? 6.2832, full = a1 - a0 > 6.28;
    const W = o.waves ?? [[5, 0.0016, 0], [3, 0.0009, 1.7]], R = T * 0.42, m = rt + 0.006;
    const mid = (a0 + a1) / 2, half = (a1 - a0) / 2;
    v.each(cx - m, cy - 0.003, cz - m, cx + m, cy + H + 0.005, cz + m, (n, x, y, z) => {
      const dx = x - cx, dz = z - cz, rho = Math.hypot(dx, dz), th = Math.atan2(dz, dx);
      if (rho < rb - 0.006) return;
      let w = 0, l = 0; for (const [q, a, p] of W) { w += a * Math.sin(q * th + p); l += a * Math.sin(q * th + p + 0.9); }
      const hh = H + l * 0.9, u = clamp((y - cy) / hh, 0, 1), rr = rb + (rt - rb) * Math.pow(u, 0.75) + w * (0.25 + 0.75 * u);
      const thin = T * (1 - 0.25 * u), line = 0.00016 * Math.sin((y - cy - l * u) * 2 * Math.PI / 0.0021) * Math.min(1, u * 3);
      const qx = Math.abs(rho - rr) - thin / 2 + R, qy = Math.abs(y - cy - hh / 2) - hh / 2 + R;
      let qa = -1; if (!full) { const d = Math.atan2(Math.sin(th - mid), Math.cos(th - mid)); qa = (Math.abs(d) - half) * rho + R; }
      const px = Math.max(qx, 0), py = Math.max(qy, 0), pa = Math.max(qa, 0);
      const d = Math.hypot(px, py, pa) + Math.min(Math.max(qx, qy, qa), 0) - R + line + vnoise(x * 500, y * 500, z * 500) * 0.00007;
      const before = v.d[n];
      if (d < before + k * 0.5) {
        const t = clamp(0.5 - (d - before) / (2 * Math.max(k, v.h)), 0, 1);
        for (let c = 0; c < 3; c++) { v.col[n * 3 + c] += (o.color[c] - v.col[n * 3 + c]) * t; v.paint[n * 4 + c] += (o.paint[c] - v.paint[n * 4 + c]) * t; }
        v.paint[n * 4 + 3] = Math.max(v.paint[n * 4 + 3], o.paint[3] * Math.min(1, t * 1.6));
        if (o.mat != null && t > 0.5) v.mat[n] = o.mat;
      }
      v.d[n] = smin(before, d, k);
    });
  },
  /** Pastry and a fluted tart tin. drape: the rolled sheet laid over the tin, sagging into it, its edge ragged
   *  past the rim. Otherwise: press it in, one sector at a time ([a0, a1] radians, blend t): the field eases toward
   *  a shell a pastry's thickness inside the tin, flutes and all, the base and wall joined with a round corner.
   *  flap > 0 keeps the untrimmed overhang lying on the rim. {c:[x,y,z] base centre, rb, rt, H, T, nf, af, flap,
   *  a0, a1, t, soft, drape, color, seed} */
  tartShell(v, o) {
    const [cx, cy, cz] = o.c, rb = o.rb, rt = o.rt, H = o.H, T = o.T, nf = o.nf ?? 22, af = o.af ?? 0.0015;
    const flap = o.flap ?? 0, sd = o.seed ?? 3, h = v.h;
    const X = (v.nx - 1) * h, Y = (v.ny - 1) * h, Z = (v.nz - 1) * h;
    const rIn = (u, th) => rb + (rt - rb) * u + af * (0.25 + 0.75 * Math.min(1, u * 1.6)) * (Math.pow(Math.abs(Math.sin(nf * th / 2)), 0.7) - 0.5) - 0.0002;
    const ragged = (th) => flap * (0.7 + 0.6 * (vnoise(Math.cos(th) * 2.6 + sd, Math.sin(th) * 2.6, 0.7) * 0.5 + 0.5));
    const target = (x, y, z) => {
      const dx = x - cx, dz = z - cz, rho = Math.hypot(dx, dz), th = Math.atan2(dz, dx), yy = y - cy;
      const u = clamp(yy / H, 0, 1), ri = rIn(u, th);
      if (o.drape) {
        // over the rim it lies flat; inside the ring it sags in a soft bowl, short of the floor
        const rr = rIn(1, th), q = Math.min(1, rho / rr);
        const hy = rho < rr ? H - H * 0.42 * (1 - q * q) * (1 - q * q * 0.3) : H + T * 0.5 - Math.min(0.004, (rho - rr) * 0.25);
        return Math.max(Math.abs(yy - hy) - T * 0.5, rho - (rt + ragged(th)));
      }
      const dC = smax(rho - ri, -yy, 0.0018);
      const dK = smax(rho - (ri - T), T - yy, 0.0035);
      let d = Math.max(Math.max(dC, -dK), yy - H - 0.0004);
      if (flap > 0) {
        const dF = Math.max(Math.abs(yy - H - T * 0.45) - T * 0.45, Math.max(rho - (rt + ragged(th)), (ri - T) - rho));
        d = smin(d, dF, 0.0012);
      }
      return d;
    };
    // on its way in: the same sheet, sagging deeper and squarer until it lies along the tin, never thinner than itself
    const T2 = T * 0.5, sheet = (rho, rr, p) => { const q = Math.min(1, rho / rr), a = (1 - q * q) * (1 - q * q * 0.3), b = 1 - Math.pow(q, 2 + 16 * p * p), m = Math.min(1, p * 2.5), s = 0.42 + (1 - T2 / H - 0.42) * Math.min(1, p * 1.2); return H - H * s * (a + (b - a) * m); };
    const going = (x, y, z, p) => {
      const dx = x - cx, dz = z - cz, rho = Math.hypot(dx, dz), th = Math.atan2(dz, dx), yy = y - cy, rr = rIn(1, th) - T2 * p;
      let hy, sl = 0; if (rho < rr) { hy = sheet(rho, rr, p); sl = (sheet(Math.min(rr, rho + 0.0004), rr, p) - sheet(Math.max(0, rho - 0.0004), rr, p)) / 0.0008; } else hy = H + T2 - Math.min(0.004, (rho - rr) * 0.25);
      const d = Math.max(Math.abs(yy - hy) / Math.hypot(1, sl) - T2, rho - (rt + ragged(th))), k = clamp((p - 0.7) / 0.3, 0, 1); if (!k) return d;
      return smin(d + k * T * 1.2, target(x, y, z) + (1 - k) * T * 1.2, 0.0008);
    };
    if (o.drape || !v.press) v.press = new Float32Array(96).fill(o.drape ? 0 : 1);
    const t = o.t ?? 1, soft = o.soft ?? 0.4;
    const a0 = o.a0 ?? -Math.PI, a1 = o.a1 ?? Math.PI, full = o.a0 == null;
    const angD = (th) => {               // angular distance from the sector [a0, a1]
      if (full) return 0;
      const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
      const m = (a0 + a1) / 2, half = Math.abs(a1 - a0) / 2;
      return Math.max(0, Math.abs(wrap(th - m)) - half);
    };
    if (!full && !o.drape) {
      const P = v.press, at = (th) => { const f = (th / (Math.PI * 2) + 1) * 96 % 96, i = f | 0; return P[i] + (P[(i + 1) % 96] - P[i]) * (f - i); };
      for (let i = 0; i < 96; i++) P[i] = Math.min(1, P[i] + t * (1 - clamp(angD(i / 96 * Math.PI * 2) / soft, 0, 1)));
      v.each(0, 0, 0, X, Y, Z, (n, x, y, z) => {
        const th = Math.atan2(z - cz, x - cx); if (angD(th) > soft + 0.1) return;
        const p = at(th), nd = Math.min((p >= 0.999 ? target(x, y, z) : going(x, y, z, p)) + vnoise(x * 600, y * 600 + sd, z * 600) * 0.00006, v.band);
        if (o.color && nd < h * 1.5 && v.d[n] >= 0) for (let c = 0; c < 3; c++) v.col[n * 3 + c] = o.color[c];
        v.d[n] = Math.max(-v.band, nd);
      });
      return;
    }
    v.each(0, 0, 0, X, Y, Z, (n, x, y, z) => {
      const w = o.drape ? 1 : t * (1 - clamp(angD(Math.atan2(z - cz, x - cx)) / soft, 0, 1));
      if (w <= 0) return;
      const before = v.d[n];
      const nd = before + (Math.min(target(x, y, z) + vnoise(x * 600, y * 600 + sd, z * 600) * 0.00006, v.band) - before) * w;
      if (o.color && nd < h * 1.5 && (before >= 0 || o.drape)) for (let c = 0; c < 3; c++) v.col[n * 3 + c] = o.color[c];
      v.d[n] = Math.max(-v.band, nd);
    });
  },
  /** Knife through the whole piece along a plane: removes everything on the far side of it. The new face keeps
   *  its depth, so it shows crumb (and any hollow) rather than crust. {c:[x,y,z], n:[x,y,z] (points at the part
   *  removed), k} */
  clip(v, o) {
    const [cx, cy, cz] = o.c, [nx, ny, nz] = o.n, k = o.k ?? 0.0004;
    const X = (v.nx - 1) * v.h, Y = (v.ny - 1) * v.h, Z = (v.nz - 1) * v.h;
    v.each(0, 0, 0, o.xMax != null ? Math.min(X, o.xMax) : X, Y, Z, (n, x, y, z) => {
      const s = (x - cx) * nx + (y - cy) * ny + (z - cz) * nz + vnoise(x * 700, y * 700, z * 700) * 0.00008;
      v.d[n] = smax(v.d[n], s, k);
    });
  },
  /** Cream piped into a baked choux: fills the hollow the oven left (cells that were dough before the hollow was
   *  carved, now empty) up to a level, joining the cavity walls with no gap. {level, paint, mat, color} */
  creamFill(v, o) {
    const h = v.h, d = v.d, lv = o.level;
    for (let k = 0; k < v.nz; k++) for (let j = 0; j < v.ny; j++) for (let i = 0; i < v.nx; i++) {
      const n = v.idx(i, j, k);
      if (v.depth0[n] <= 1 || d[n] <= -h * 0.5) continue;           // never dough, or still dough
      const y = j * h;
      const c = Math.max(-d[n], y - lv);
      if (c >= d[n]) continue;
      d[n] = c;
      if (c < h * 1.5) {
        if (o.color) for (let q = 0; q < 3; q++) v.col[n * 3 + q] = o.color[q];
        if (o.paint) for (let q = 0; q < 4; q++) v.paint[n * 4 + q] = o.paint[q];
        if (o.mat != null) v.mat[n] = o.mat;
      }
    }
  },
  /** Honeycomb cakes, seven hexagonal cavities of a silicone mold (flat-top hexes, vertices on x). Modes:
   *  batter: liquid up to `level` with a meniscus climbing each wall; rise: the oven lifts it past the rim (`top`)
   *  into a dome that spills a little over the edge; unmold: the trimmed cakes turned out, standing on their cut
   *  face, the mold floor's honeycomb relief pressed into their tops and every edge as round as the silicone's.
   *  {mode, cells:[[x,z]...], ap, level, top, rise, dome, color, seed, rs, rw, rh, amount} */
  /** A finished dorayaki: two little cakes, brown outside, pale at the rim, bent round a pat of chunky bean paste.
   *  {R, T: thickness of one cake, F: half the paste at the middle, top/bottom: how brown, ooze: 0..1 paste pressed out at the seam, ramp: 19 colours, 0 .. 1.8} */
  dorayaki(v, o) {
    const h = v.h, cx = (v.nx - 1) * h / 2, cz = (v.nz - 1) * h / 2, { R, T, F } = o, sd = o.seed ?? 3, oz = o.ooze ?? 0, ym = T + F + 0.0002, N = 26;
    // half a cross-section, r against height above the seam: the crown, the rim tucked under, the hollow the paste sits in
    const prof = (a, b, H) => {
      const P = [], e = 0.0026; for (let i = 0; i <= N; i++) { const q = i / N * Math.PI / 2; P.push([R * Math.sin(q) ** a, e + (H - e) * Math.cos(q) ** b]); }
      const M = P.length; for (let i = 1; i <= 6; i++) { const q = i / 6 * Math.PI / 2; P.push([R * (1 - 0.05 * (1 - Math.cos(q))), 0.0003 + (e - 0.0003) * (1 - Math.sin(q))]); }
      for (let i = 1; i <= 14; i++) { const q = 0.95 * (1 - i / 14); P.push([R * q, 0.0003 + F * Math.max(0, 1 - (q / 0.93) ** 2.4)]); } P.crown = M; return P;
    };
    const tab = (P) => {                       // signed distance to the outline, distance to its crown alone, and how far out on the crown
      const nr = Math.ceil((R + 0.006) / h * 2), ny = Math.ceil((T + F + 0.006) / h * 2), D = new Float32Array(nr * ny), C = new Float32Array(nr * ny), Q = new Float32Array(nr * ny), s = h / 2;
      for (let j = 0; j < ny; j++) for (let i = 0; i < nr; i++) {
        const x = i * s, y = j * s - 0.003; let best = 1e9, cb = 1e9, cq = 0, inside = false;
        for (let k = 0; k < P.length - 1; k++) {
          const [ax, ay] = P[k], [bx, by] = P[k + 1], dx = bx - ax, dy = by - ay, t = clamp(((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy + 1e-14), 0, 1), dd = Math.hypot(x - ax - dx * t, y - ay - dy * t);
          if (dd < best) best = dd; if (k < P.crown - 1 && dd < cb) { cb = dd; cq = (ax + dx * t) / R; }
          if ((ay > y) !== (by > y) && x < ax + (y - ay) / (by - ay) * dx) inside = !inside;
        }
        { const y0 = P[P.length - 1][1], y1 = P[0][1]; if ((y0 > y) !== (y1 > y) && x < 0) inside = !inside; }
        const n = j * nr + i; D[n] = inside ? -best : best; C[n] = cb; Q[n] = cq;
      }
      return (A, r, y) => { const fx = clamp(r / s, 0, nr - 1.001), fy = clamp((y + 0.003) / s, 0, ny - 1.001), i = fx | 0, j = fy | 0, u = fx - i, w = fy - j, n = j * nr + i, a = [D, C, Q][A]; return (a[n] * (1 - u) + a[n + 1] * u) * (1 - w) + (a[n + nr] * (1 - u) + a[n + nr + 1] * u) * w; };
    };
    const up = tab(prof(0.80, 0.86, T + F)), dn = tab(prof(0.60, 0.55, T + F)), ramp = o.ramp, at = (b, c) => { const f = clamp(b, 0, 1.79) * 10, i = f | 0; return ramp[i][c] + (ramp[Math.min(18, i + 1)][c] - ramp[i][c]) * (f - i); };
    const PASTE = o.paste ?? [70, 32, 30], CRUMB = [250, 224, 146], RIM = [244, 206, 122];
    v.each(0, 0, 0, 1, 1, 1, (n, x, y, z) => {
      const dx = x - cx, dz = z - cz, a = Math.atan2(dz, dx), wob = 1 + 0.012 * Math.sin(a * 2 + sd) + 0.008 * Math.sin(a * 3 + sd * 1.7) + 0.004 * Math.sin(a * 7 + sd * 2.3), r = Math.hypot(dx, dz) / wob, Y = y - ym, top = Y >= 0, f = top ? up : dn, yy = Math.abs(Y);
      const cake = Math.min(up(0, r, Y), dn(0, r, -Y)) + fbm(x * 260 + sd, y * 260, z * 260) * 0.00018;
      // paste: fills the hollow, comes to the seam in beans, and out of it if somebody leant on the lid
      const q = r / (R * 0.93), lump = vnoise(x * 330 + sd * 3, y * 330, z * 330), body = Math.max(yy - F * Math.max(0, 1 - q ** 2.4) - 0.0007, r - R * 0.90), run = Math.max(0, oz * (0.75 + 0.6 * vnoise(Math.cos(a) * 2.2 + sd, Math.sin(a) * 2.2, 4)));
      const lip = Math.hypot(r - R * (0.915 + 0.075 * run), Y + run * 0.0010) - 0.0014 - 0.0030 * run - lump * (0.0009 + 0.0006 * run), paste = Math.min(body, lip), d = clamp(Math.min(cake, paste), -v.band, v.band);
      v.d[n] = d; v.depth0[n] = clamp(Math.round(-d / h), -126, 127); if (d > h * 2) return;
      if (paste < cake) { const k = 0.82 + 0.36 * (lump * 0.5 + 0.5); for (let c = 0; c < 3; c++) { v.col[n * 3 + c] = PASTE[c]; v.paint[n * 4 + c] = clamp(PASTE[c] * k, 0, 255); } v.paint[n * 4 + 3] = 255; v.mat[n] = 2; return; }
      const out = f(1, r, yy), Q = f(2, r, yy), pat = fbm(x * 520 + sd, y * 520, z * 520), face = smoothstep(0.955, 0.875, Q + pat * 0.02), skin = smoothstep(0.0015, 0.0006, out), b = (top ? o.top : o.bottom) * (0.97 + pat * 0.22);
      v.paint[n * 4 + 3] = 0; v.mat[n] = 0; for (let c = 0; c < 3; c++) { const shell = RIM[c] + (at(b, c) - RIM[c]) * face; v.col[n * 3 + c] = clamp(CRUMB[c] + (shell - CRUMB[c]) * skin, 0, 255); }
    });
    v.expo.fill(70); v.baked = 1;
  },
  hexCake(v, o) {
    const h = v.h, ap = o.ap, cells = o.cells, sd = o.seed ?? 5;
    const X = (v.nx - 1) * h, Y = (v.ny - 1) * h, Z = (v.nz - 1) * h;
    const K = [-0.866025404, 0.5, 0.577350269];
    const sdHex = (px, pz, r) => {          // iq's hexagon, r the apothem: flats across z, vertices on x
      px = Math.abs(px); pz = Math.abs(pz);
      const dt = Math.min(K[0] * px + K[1] * pz, 0);
      px -= 2 * dt * K[0]; pz -= 2 * dt * K[1];
      px -= clamp(px, -K[2] * r, K[2] * r); pz -= r;
      return Math.hypot(px, pz) * Math.sign(pz);
    };
    const nearest = (x, z) => {
      let best = 1e9, bi = 0;
      for (let i = 0; i < cells.length; i++) { const dd = sdHex(x - cells[i][0], z - cells[i][1], ap); if (dd < best) { best = dd; bi = i; } }
      return [best, cells[bi][0], cells[bi][1], bi];
    };
    // only some cells (the one being poured): touch just their voxels
    const only = o.only ? new Set(o.only) : null;
    let x0 = 0, z0 = 0, x1 = X, z1 = Z;
    if (only) {
      const R = ap * 1.16 + 0.003;
      x0 = Math.min(...o.only.map((i) => cells[i][0])) - R; x1 = Math.max(...o.only.map((i) => cells[i][0])) + R;
      z0 = Math.min(...o.only.map((i) => cells[i][1])) - R; z1 = Math.max(...o.only.map((i) => cells[i][1])) + R;
    }
    // honeycomb relief: distance to the nearest edge of a small flat-top hex lattice, centred on each cake
    const rs = o.rs ?? 0.0052, rw = o.rw ?? 0.0011, rh = o.rh ?? 0.0009, ap2 = rs * Math.sqrt(3) / 2;
    const edgeDist = (x, z) => {
      const q = (2 / 3 * x) / rs, r = (-1 / 3 * x + Math.sqrt(3) / 3 * z) / rs, yy = -q - r;
      let rx = Math.round(q), rz = Math.round(r); const ry = Math.round(yy);
      const dx = Math.abs(rx - q), dz = Math.abs(rz - r), dy = Math.abs(ry - yy);
      if (dx > dz && dx > dy) rx = -ry - rz; else if (dz > dy) rz = -rx - ry;
      const px = x - rs * 1.5 * rx, pz = z - rs * Math.sqrt(3) * (rz + rx / 2);
      return ap2 - Math.max(Math.abs(pz), Math.abs(px * 0.866025404 + pz * 0.5), Math.abs(-px * 0.866025404 + pz * 0.5));
    };
    const mode = o.mode;
    v.each(x0, 0, z0, x1, Y, z1, (n, x, y, z) => {
      const [dh0, cx, cz, ci] = nearest(x, z);
      if (only && !only.has(ci)) return;
      let d;
      if (mode === 'unmold') {
        const rr = 0.0015, a = ap - 0.0004;                     // shrunk off the walls as it cooled
        const side = sdHex(x - cx, z - cz, a - rr) - rr + fbm(x * 300 + sd, y * 300, z * 300) * 0.00016;
        const lim = a - 0.0016 - Math.max(Math.abs(z - cz), Math.abs((x - cx) * 0.866 + (z - cz) * 0.5), Math.abs(-(x - cx) * 0.866 + (z - cz) * 0.5));
        const e = edgeDist(x - cx, z - cz);
        const groove = rh * Math.pow(1 - clamp((e - rw * 0.35) / (rw * 0.65), 0, 1), 2) * clamp(lim / 0.0012, 0, 1);
        const topY = o.top - groove + vnoise(x * 500, z * 500, sd) * 0.00006;
        const t = 0.0016;                                        // the rounded top edge
        const ax = side + t, ay = y - topY + t;
        const crust = Math.hypot(Math.max(ax, 0), Math.max(ay, 0)) + Math.min(Math.max(ax, ay), 0) - t;
        d = smax(crust, -y, 0.0005);
        // the cut face it stands on is crumb, not crust: depth is measured from the crust alone
        v.depth0[n] = clamp(Math.round(-crust / h), -126, 127);
      } else {
        const lift = mode === 'rise' ? o.rise : 0;
        const rho = Math.hypot(x - cx, z - cz) / ap;
        const domeTop = o.top + (o.dome ?? 0.007) * Math.max(0, 1 - rho * rho * 0.9);
        let surf = o.level + (domeTop - o.level) * lift;
        surf += (o.men ?? 0.0012) * (1 - lift) * Math.exp(Math.min(0, dh0) / 0.0011);   // batter climbs the silicone
        surf += vnoise(x * 420 + sd, z * 420, y * 50) * 0.00012 * lift;
        const spill = 0.0011 * lift * smoothstep(o.top - 0.001, o.top + 0.004, y);      // the crown leans over the rim
        d = smax(dh0 + 0.0002 - spill, y - surf, 0.0009);
        d = smax(d, -y - 0.0004, 0.0002);
      }
      d = clamp(d, -v.band, v.band);
      v.d[n] = d;
      if (d < h * 1.5 && o.color) { v.col[n * 3] = o.color[0]; v.col[n * 3 + 1] = o.color[1]; v.col[n * 3 + 2] = o.color[2]; v.mat[n] = 0; v.paint[n * 4 + 3] = 0; }
    });
    if (mode === 'unmold') {
      OPS.prepBake(v, { bottom: 0 });
      v.baked = o.amount ?? v.baked;
    }
  },
  /** Honey that has relaxed over the cakes: a film that levels the grooves, thins at the rounded edge and lets go
   *  in tongues down the sides, each with a bead at its tip, some reaching the plate. Give c + r to wet only the
   *  spot under the dipper. {cells, ap, top, amt, c:[x,z], r, paint, seed} */
  glaze(v, o) {
    const h = v.h, { cells, ap, top } = o, sd = o.seed ?? 11, amt = o.amt ?? 1, P = o.paint || [226, 150, 28, 245];
    const tongues = [];
    cells.forEach(([cx, cz], ci) => {
      const n = 4 + ((ci * 7 + sd) % 3);
      for (let i = 0; i < n; i++) {
        const u = vnoise(ci * 3.7 + i * 1.9, sd, 0.5) * 0.5 + 0.5, w = vnoise(ci * 5.1, i * 2.3, sd) * 0.5 + 0.5;
        const a = ((i + u * 0.8) / n) * Math.PI * 2, s = Math.PI / 3;     // each runs over the flat nearest its angle
        const af = Math.round((a - s / 2) / s) * s + s / 2, t = Math.tan(a - af) * ap;
        tongues.push([cx + Math.cos(af) * ap - Math.sin(af) * t, cz + Math.sin(af) * ap + Math.cos(af) * t, top * (0.25 + 0.75 * w * w) * amt, 0.0011 + 0.0011 * u]);
      }
    });
    const R = o.r ?? 1, x0 = o.c ? o.c[0] - R : 0, x1 = o.c ? o.c[0] + R : (v.nx - 1) * h, z0 = o.c ? o.c[1] - R : 0, z1 = o.c ? o.c[1] + R : (v.nz - 1) * h;
    v.each(x0, 0, z0, x1, top + 0.004, z1, (n, x, y, z) => {
      const d0 = v.d[n]; if (d0 > 0.0032 || d0 < -0.0022) return;
      const near = o.c ? smoothstep(R, R * 0.55, Math.hypot(x - o.c[0], z - o.c[1]) + vnoise(x * 420, z * 420, sd) * R * 0.22) : 1;
      if (near <= 0) return;
      let cov = smoothstep(top - 0.0022, top - 0.0009, y) * smoothstep(1.02 - amt * 1.25, 1.22 - amt * 1.25, vnoise(x * 210 + sd, z * 210, 3) * 0.5 + 0.5 + 0.12);
      let film = 0.00022 * cov;
      for (const [tx, tz, len, w] of tongues) {
        const r = Math.hypot(x - tx, z - tz); if (r > 0.005) continue;
        const foot = top - len, bead = Math.exp(-((y - foot - 0.0012) ** 2) / 0.0000022);
        const wd = w * (0.72 + 0.5 * bead + 0.35 * smoothstep(top - 0.004, top, y));
        const c = smoothstep(wd * 1.25, wd * 0.75, r) * smoothstep(foot - 0.0006, foot + 0.0006, y);
        if (c > cov) cov = c;
        film = Math.max(film, c * (0.00034 + 0.0007 * bead) * Math.sqrt(Math.max(0, 1 - (r / (wd * 1.25)) ** 2)));
      }
      cov *= near; if (cov < 0.02) return;
      v.d[n] = d0 - film * near;
      const a = cov * P[3];
      if (a > v.paint[n * 4 + 3] || Math.round(v.mat[n]) !== 6) { v.paint[n * 4] = P[0]; v.paint[n * 4 + 1] = P[1]; v.paint[n * 4 + 2] = P[2]; v.paint[n * 4 + 3] = a; v.mat[n] = 6; }
    });
  },
  /** Bite: scalloped ellipsoid removed; returns crumb spawn points. */
  bite(v, o, post, out) { // {c, dir:[x,y,z], r}
    const [cx, cy, cz] = o.c, r = o.r;
    const [dx, dy, dz] = o.dir;
    const pts = [];
    const m = r * 1.5;
    const teeth = 7;
    // build an orthonormal frame around dir
    let ux = -dz, uy = 0, uz = dx; if (Math.hypot(ux, uz) < 1e-4) { ux = 1; uz = 0; }   // straight down
    const ul = Math.hypot(ux, uy, uz); ux /= ul; uy /= ul; uz /= ul;
    const vx = dy * uz - dz * uy, vy = dz * ux - dx * uz, vz = dx * uy - dy * ux;
    v.each(cx - m, cy - m, cz - m, cx + m, cy + m, cz + m, (n, x, y, z) => {
      const px = x - cx, py = y - cy, pz = z - cz;
      const a = px * ux + py * uy + pz * uz, b = px * vx + py * vy + pz * vz, c = px * dx + py * dy + pz * dz;
      let d;
      if (o.spoon) {
        // a spoon's oval bowl: a smooth scoop, the wall slightly dragged
        d = sdEllipsoid(a, b, c, r * 1.12, r * 0.82, r * 0.72) + vnoise(x * 900, y * 900, z * 900) * r * 0.02;
      } else {
        d = sdEllipsoid(a, b, c, r * 1.0, r * 0.62, r * 1.05);
        // tooth scallops along the rim
        const ang = Math.atan2(b, a);
        d += Math.abs(Math.sin(ang * teeth * 0.5)) * r * 0.08 - r * 0.03;
        d += vnoise(x * 700, y * 700, z * 700) * r * 0.06;
      }
      const before = v.d[n];
      if (before < 0 && d < 0 && d > -v.h * 2.5 && Math.random() < 0.08 && pts.length < 60) {
        pts.push(x, y, z, v.col[n * 3], v.col[n * 3 + 1], v.col[n * 3 + 2], v.depth0[n]);
      }
      v.d[n] = smax(before, -d, 0.0008);
    });
    out.crumbs = pts;
  },
};

// ---------------------------------------------------------------- surface nets
function mesh(v) {
  const { nx, ny, nz, h, d } = v;
  const cellIdx = new Int32Array(nx * ny * nz).fill(-1);
  const P = [], N = [], Cc = [], Pa = [], X = [];
  const corner = [[0, 0, 0], [1, 0, 0], [0, 1, 0], [1, 1, 0], [0, 0, 1], [1, 0, 1], [0, 1, 1], [1, 1, 1]];
  const edges = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]];
  const cv = new Float32Array(8);
  let count = 0;
  const sxy = nx * ny;
  for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
    const base = i + nx * (j + ny * k);
    let mask = 0;
    for (let c = 0; c < 8; c++) {
      const val = d[base + corner[c][0] + nx * corner[c][1] + sxy * corner[c][2]];
      cv[c] = val; if (val < 0) mask |= 1 << c;
    }
    if (mask === 0 || mask === 255) continue;
    let sx = 0, sy = 0, sz = 0, ne = 0;
    for (const [a, b] of edges) {
      const va = cv[a], vb = cv[b];
      if ((va < 0) === (vb < 0)) continue;
      const t = va / (va - vb);
      sx += corner[a][0] + (corner[b][0] - corner[a][0]) * t;
      sy += corner[a][1] + (corner[b][1] - corner[a][1]) * t;
      sz += corner[a][2] + (corner[b][2] - corner[a][2]) * t;
      ne++;
    }
    const x = (i + sx / ne) * h, y = (j + sy / ne) * h, z = (k + sz / ne) * h;
    cellIdx[base] = count++;
    P.push(x, y, z);
  }
  // attributes per vertex
  const nV = count;
  const nor = new Float32Array(nV * 3), col = new Uint8Array(nV * 4), pnt = new Uint8Array(nV * 4), ext = new Float32Array(nV * 4);
  const e = h * 0.9;
  for (let q = 0; q < nV; q++) {
    const x = P[q * 3], y = P[q * 3 + 1], z = P[q * 3 + 2];
    let gx = v.sd(x + e, y, z) - v.sd(x - e, y, z), gy = v.sd(x, y + e, z) - v.sd(x, y - e, z), gz = v.sd(x, y, z + e) - v.sd(x, y, z - e);
    const gl = Math.hypot(gx, gy, gz) || 1; gx /= gl; gy /= gl; gz /= gl;
    nor[q * 3] = gx; nor[q * 3 + 1] = gy; nor[q * 3 + 2] = gz;
    // nearest-ish voxel for categorical data, trilinear for colors
    col[q * 4] = v.sample(v.col, x, y, z, 3, 0); col[q * 4 + 1] = v.sample(v.col, x, y, z, 3, 1); col[q * 4 + 2] = v.sample(v.col, x, y, z, 3, 2);
    col[q * 4 + 3] = v.sample(v.flour, x, y, z);
    // sample paint slightly inside the surface so thin decorations keep their color
    const ix = x - gx * h * 0.6, iy = y - gy * h * 0.6, iz = z - gz * h * 0.6;
    for (let c = 0; c < 4; c++) pnt[q * 4 + c] = v.sample(v.paint, ix, iy, iz, 4, c);
    // cavity: how much the field closes in along the normal
    let occ = 0;
    for (const s of [1.5, 3, 6]) { const dd = v.sd(x + gx * h * s, y + gy * h * s, z + gz * h * s); occ += clamp(1 - dd / (h * s), 0, 1) / s; }
    const ii = clamp(Math.round(ix / h), 0, nx - 1), jj = clamp(Math.round(iy / h), 0, ny - 1), kk = clamp(Math.round(iz / h), 0, nz - 1);
    const vi = v.idx(ii, jj, kk);
    const dep = v.depth0[vi];
    ext[q * 4] = v.sample(v.expo, ix, iy, iz) / 255;                 // bake exposure
    ext[q * 4 + 1] = dep === -127 ? 0 : clamp((dep * h - 0.0012) / 0.0015, 0, 1); // crumb (interior) factor
    ext[q * 4 + 2] = clamp(occ * 0.9, 0, 1);                          // cavity
    ext[q * 4 + 3] = v.mat[vi];                                       // material id
  }
  // quads
  const idx = [];
  for (let k = 1; k < nz - 1; k++) for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) {
    const base = i + nx * (j + ny * k);
    const in0 = d[base] < 0;
    // x edge (i,j,k)-(i+1,j,k): cells sharing: (i,j-1..j,k-1..k)
    if (i < nx - 1 && (d[base + 1] < 0) !== in0) {
      const a = cellIdx[base - nx - sxy], b = cellIdx[base - sxy], c = cellIdx[base], dd = cellIdx[base - nx];
      if (a >= 0 && b >= 0 && c >= 0 && dd >= 0) { if (in0) idx.push(a, b, c, a, c, dd); else idx.push(a, c, b, a, dd, c); }
    }
    if (j < ny - 1 && (d[base + nx] < 0) !== in0) {
      const a = cellIdx[base - 1 - sxy], b = cellIdx[base - 1], c = cellIdx[base], dd = cellIdx[base - sxy];
      if (a >= 0 && b >= 0 && c >= 0 && dd >= 0) { if (in0) idx.push(a, b, c, a, c, dd); else idx.push(a, c, b, a, dd, c); }
    }
    if (k < nz - 1 && (d[base + sxy] < 0) !== in0) {
      const a = cellIdx[base - 1 - nx], b = cellIdx[base - nx], c = cellIdx[base], dd = cellIdx[base - 1];
      if (a >= 0 && b >= 0 && c >= 0 && dd >= 0) { if (in0) idx.push(a, b, c, a, c, dd); else idx.push(a, c, b, a, dd, c); }
    }
  }
  const pos = new Float32Array(P);
  // the mixing bowl's cells are big: round its surface off once more, so a mound of butter has no corners
  if (h >= 0.0024 && nV < 14000) return refine({ pos: relax(pos, idx, 5), nor, col, pnt, ext }, idx);
  const index = nV > 65535 ? new Uint32Array(idx) : new Uint16Array(idx);
  return { pos, nor, col, pnt, ext, index };
}

/** Ease grid stair-steps out of a coarse surface without shrinking it (Taubin: smooth, then push back). */
function relax(pos, idx, passes) {
  const n = pos.length / 3, acc = new Float32Array(n * 3), deg = new Uint16Array(n);
  for (let p = 0; p < passes * 2; p++) {
    const k = p % 2 ? -0.53 : 0.5; acc.fill(0); deg.fill(0);
    for (let t = 0; t < idx.length; t += 3) for (let e = 0; e < 3; e++) {
      const a = idx[t + e], b = idx[t + (e + 1) % 3]; deg[a]++; deg[b]++;
      for (let c = 0; c < 3; c++) { acc[a * 3 + c] += pos[b * 3 + c]; acc[b * 3 + c] += pos[a * 3 + c]; }
    }
    for (let i = 0; i < n; i++) if (deg[i]) for (let c = 0; c < 3; c++) pos[i * 3 + c] += k * (acc[i * 3 + c] / deg[i] - pos[i * 3 + c]);
  }
  return pos;
}

/** One curved subdivision: every edge gains a midpoint lifted onto the curve its two end normals describe. */
function refine(g, idx) {
  const n0 = g.pos.length / 3, mid = new Map(), A = [], B = [], out = new Uint32Array(idx.length * 4);
  const m = (a, b) => { const k = a < b ? a * 16777216 + b : b * 16777216 + a; let i = mid.get(k); if (i === undefined) { i = n0 + A.length; mid.set(k, i); A.push(a); B.push(b); } return i; };
  for (let t = 0, o = 0; t < idx.length; t += 3) {
    const a = idx[t], b = idx[t + 1], c = idx[t + 2], x = m(a, b), y = m(b, c), z = m(c, a);
    out.set([a, x, z, x, b, y, z, y, c, x, y, z], o); o += 12;
  }
  const n = n0 + A.length, grow = (arr, w) => { const r = new arr.constructor(n * w); r.set(arr); return r; };
  const pos = grow(g.pos, 3), nor = grow(g.nor, 3), col = grow(g.col, 4), pnt = grow(g.pnt, 4), ext = grow(g.ext, 4);
  for (let i = 0; i < A.length; i++) {
    const a = A[i], b = B[i], q = n0 + i; let ea = 0, eb = 0;
    for (let c = 0; c < 3; c++) { const e = pos[b * 3 + c] - pos[a * 3 + c]; ea += e * nor[a * 3 + c]; eb += e * nor[b * 3 + c]; }
    let l = 0;
    for (let c = 0; c < 3; c++) {
      pos[q * 3 + c] = (pos[a * 3 + c] + pos[b * 3 + c]) / 2 + (eb * nor[b * 3 + c] - ea * nor[a * 3 + c]) / 8;
      const w = nor[a * 3 + c] + nor[b * 3 + c]; nor[q * 3 + c] = w; l += w * w;
    }
    l = Math.sqrt(l) || 1; for (let c = 0; c < 3; c++) nor[q * 3 + c] /= l;
    for (let c = 0; c < 4; c++) { col[q * 4 + c] = (col[a * 4 + c] + col[b * 4 + c]) >> 1; pnt[q * 4 + c] = (pnt[a * 4 + c] + pnt[b * 4 + c]) >> 1; ext[q * 4 + c] = c === 3 ? ext[a * 4 + 3] : (ext[a * 4 + c] + ext[b * 4 + c]) / 2; }
  }
  return { pos, nor, col, pnt, ext, index: out };
}

// ---------------------------------------------------------------- messaging
self.onmessage = (ev) => {
  const m = ev.data;
  const out = { id: m.id, req: m.req };
  try {
    if (m.type === 'create') {
      const v = new Vol(m.id, m.dims[0], m.dims[1], m.dims[2], m.h);
      vols.set(m.id, v);
      if (m.init) for (const op of m.init) OPS[op.op](v, op, [], {});
    } else if (m.type === 'ops') {
      const v = vols.get(m.id);
      if (!v) throw new Error(`volume ${m.id} was never created (ops: ${m.ops.map((o) => o.op)})`);
      const created = [];
      const results = [];
      for (const op of m.ops) { const res = {}; const r = OPS[op.op](v, op, created, res); results.push(r || res); }
      out.results = results;
      out.created = created;
      // mesh newly created volumes too
      out.createdMeshes = created.map((cid) => ({ id: cid, mesh: mesh(vols.get(cid)) }));
    } else if (m.type === 'dispose') { vols.delete(m.id); return; }
    else if (m.type === 'export') {
      const v = vols.get(m.id);
      out.data = { dims: [v.nx, v.ny, v.nz], h: v.h, d: v.d, col: v.col, paint: v.paint, mat: v.mat, expo: v.expo, depth0: v.depth0, flour: v.flour, baked: v.baked };
      self.postMessage({ ...out, type: 'export' });
      return;
    } else if (m.type === 'import') {
      const s = m.data;
      const v = new Vol(m.id, s.dims[0], s.dims[1], s.dims[2], s.h);
      v.d.set(s.d); v.col.set(s.col); v.paint.set(s.paint); v.mat.set(s.mat); v.expo.set(s.expo); v.depth0.set(s.depth0); v.flour.set(s.flour); v.baked = s.baked;
      vols.set(m.id, v);
    } else if (m.type === 'info') {
      const v = vols.get(m.id);
      let cr = 0, cg = 0, cb = 0, cn = 0, top = 0;
      for (let i = 0; i < v.d.length; i++) if (v.d[i] < 0) { cr += v.col[i * 3]; cg += v.col[i * 3 + 1]; cb += v.col[i * 3 + 2]; cn++; top = Math.max(top, ((i / v.nx | 0) % v.ny)); }
      out.info = { volume: v.volume(), centroid: v.centroid(), color: cn ? [cr / cn, cg / cn, cb / cn] : [0, 0, 0], top: top * v.h };
      self.postMessage({ ...out, type: 'info' });
      return;
    }
    if (m.nomesh) { self.postMessage({ ...out, type: 'done' }); return; }
    const v = vols.get(m.id);
    const g = mesh(v);
    const tr = [g.pos.buffer, g.nor.buffer, g.col.buffer, g.pnt.buffer, g.ext.buffer, g.index.buffer];
    for (const cm of out.createdMeshes || []) tr.push(cm.mesh.pos.buffer, cm.mesh.nor.buffer, cm.mesh.col.buffer, cm.mesh.pnt.buffer, cm.mesh.ext.buffer, cm.mesh.index.buffer);
    self.postMessage({ ...out, type: 'mesh', mesh: g, baked: v.baked }, tr);
  } catch (e) {
    self.postMessage({ ...out, type: 'error', error: String(e && e.stack || e) });
  }
};
