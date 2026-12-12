/**
 * Dough volume worker.
 * Each volume: signed distance field (meters, + outside) on a regular grid plus per-voxel
 * raw dough color, decoration paint (rgba), material id, bake exposure and post-bake depth.
 * Everything visible (dough, icing, chocolate, bites) lives in the field, so cutting,
 * eating and saving all just work on one representation.
 * Meshing: surface nets with gradient normals + volumetric cavity term.
 */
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

// 2D cookie-cutter outlines (units: meters, centered); smooth unions of circles/ellipses
const C = (x, z, r) => ({ t: 'c', x, z, r });
const E = (x, z, rx, rz, a = 0) => ({ t: 'e', x, z, rx, rz, a });
const SHAPES = {
  circle: { parts: [C(0, 0, 0.03)], k: 0 },
  bear: { parts: [E(0, 0.002, 0.03, 0.027), C(-0.022, -0.022, 0.0115), C(0.022, -0.022, 0.0115)], k: 0.006 },
  cat: { parts: [E(0, 0.004, 0.03, 0.026), E(-0.019, -0.022, 0.009, 0.014, -0.45), E(0.019, -0.022, 0.009, 0.014, 0.45)], k: 0.004 },
  bunny: { parts: [E(0, 0.01, 0.026, 0.023), E(-0.011, -0.03, 0.0075, 0.02, -0.12), E(0.011, -0.03, 0.0075, 0.02, 0.12)], k: 0.005 },
  seal: { parts: [E(0, 0, 0.032, 0.024), E(-0.022, 0.016, 0.012, 0.007, 0.6), E(0.022, 0.016, 0.012, 0.007, -0.6)], k: 0.007 },
  hedgehog: { parts: [E(0.004, 0.0, 0.03, 0.024), E(-0.026, 0.006, 0.013, 0.01, 0.3), C(0.012, -0.018, 0.012), C(0.026, -0.008, 0.01), C(-0.004, -0.022, 0.011)], k: 0.006 },
  heart: { parts: [C(-0.013, -0.008, 0.016), C(0.013, -0.008, 0.016), E(0, 0.01, 0.016, 0.02)], k: 0.006, heart: true },
};
function sd2(shape, x, z) {
  const S = SHAPES[shape] || SHAPES.circle;
  let d = 1e9;
  for (const p of S.parts) {
    let v;
    if (p.t === 'c') v = Math.hypot(x - p.x, z - p.z) - p.r;
    else {
      const ca = Math.cos(p.a), sa = Math.sin(p.a);
      const lx = (x - p.x) * ca + (z - p.z) * sa, lz = -(x - p.x) * sa + (z - p.z) * ca;
      const k0 = Math.hypot(lx / p.rx, lz / p.rz), k1 = Math.hypot(lx / (p.rx * p.rx), lz / (p.rz * p.rz));
      v = k1 > 1e-9 ? (k0 * (k0 - 1)) / k1 : -Math.min(p.rx, p.rz);
    }
    d = smin(d, v, S.k);
  }
  if (S.heart) { // pointed bottom
    const tip = Math.abs(x) * 1.15 + (z - 0.034) * 0.9;
    d = smin(d, Math.max(tip, -z - 0.005) , 0.004);
  }
  return d;
}

// ---------------------------------------------------------------- volume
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
    const old = this.d.slice(), oc = this.col.slice(), op = this.paint.slice(), om = this.mat.slice();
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
      self.col[n * 3] = oc[m * 3]; self.col[n * 3 + 1] = oc[m * 3 + 1]; self.col[n * 3 + 2] = oc[m * 3 + 2];
      self.paint[n * 4] = op[m * 4]; self.paint[n * 4 + 1] = op[m * 4 + 1]; self.paint[n * 4 + 2] = op[m * 4 + 2]; self.paint[n * 4 + 3] = op[m * 4 + 3];
      self.mat[n] = om[m];
    });
  }
}

// ---------------------------------------------------------------- operations
const OPS = {
  ball(v, o) { // {c:[x,y,z], r:[rx,ry,rz], color:[r,g,b], lump, k, seed, flatBottom}
    const [cx, cy, cz] = o.c, [rx, ry, rz] = o.r, k = o.k ?? 0.004, lump = o.lump ?? 0.002, sd = o.seed ?? 1;
    const m = Math.max(rx, ry, rz) + k + lump * 2;
    const fb = o.flatBottom ?? null;
    v.each(cx - m, cy - m, cz - m, cx + m, cy + m, cz + m, (n, x, y, z) => {
      let d = sdEllipsoid(x - cx, y - cy, z - cz, rx, ry, rz) + fbm(x * 90 + sd, y * 90, z * 90) * lump + vnoise(x * 400, y * 400 + sd, z * 400) * lump * 0.18;
      if (fb !== null) d = smax(d, fb - y, 0.006);
      const before = v.d[n];
      const nd = smin(before, d, k);
      if (d < before + k * 0.5 && o.color) {
        const w = clamp(0.5 - (d - before) / (2 * Math.max(k, v.h)), 0, 1);
        for (let c = 0; c < 3; c++) v.col[n * 3 + c] = v.col[n * 3 + c] * (1 - w) + o.color[c] * w;
        if (o.mat != null && w > 0.5) { v.mat[n] = o.mat; }
        if (o.paint) { for (let c = 0; c < 4; c++) v.paint[n * 4 + c] = v.paint[n * 4 + c] * (1 - w) + o.paint[c] * w; }
      }
      v.d[n] = nd;
    });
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
      if (d < Math.max(before, 0) + v.h * 1.2) {
        const w = clamp(1.2 - d / (v.h * 1.5), 0, 1);
        if (o.paint) for (let c = 0; c < 4; c++) v.paint[n * 4 + c] = Math.max(v.paint[n * 4 + c] * (1 - w), 0) + o.paint[c] * w;
        if (o.mat != null && w > 0.55) v.mat[n] = o.mat;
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
    const old = v.d.slice();
    const { nx, ny } = v;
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
      const pillow = 0.001 * Math.exp(-inside / 0.0018);      // steel pushes the rim down -> soft pillowed edge
      const foot = 0.0005 * Math.exp(-Math.max(0, y) / 0.0011);  // dough squashes out at the board
      const lumpy = fbm(x * 170 + 3.1, y * 170, z * 170) * 0.00045 + vnoise(x * 620, y * 620, z * 620) * 0.00007;
      nv.d[n] = smax(d0 + pillow + lumpy, s2 - foot, 0.0024);
      const ii = clamp(Math.round(x / v.h), 0, v.nx - 1), jj = clamp(Math.round(y / v.h), 0, v.ny - 1), kk = clamp(Math.round(z / v.h), 0, v.nz - 1);
      const m = v.idx(ii, jj, kk);
      nv.col[n * 3] = v.col[m * 3]; nv.col[n * 3 + 1] = v.col[m * 3 + 1]; nv.col[n * 3 + 2] = v.col[m * 3 + 2];
      nv.flour[n] = v.flour[m]; nv.mat[n] = v.mat[m];
      for (let cc = 0; cc < 4; cc++) nv.paint[n * 4 + cc] = v.paint[m * 4 + cc];
    }
    nv.clampBand();
    // remove from source (slightly wider -> visible cut line)
    v.each(c[0] - 0.06 * scale, 0, c[1] - 0.06 * scale, c[0] + 0.06 * scale, (v.ny - 1) * v.h, c[1] + 0.06 * scale, (n, x, y, z) => {
      v.d[n] = smax(v.d[n], -(local(x, z) - 0.0012), 0.0006);
    });
    post.push(o.newId);
    return { origin: [offx, offy, offz] };
  },
  /** Re-gather all dough into one ball of equal volume (scrap re-roll). */
  regather(v, o) {
    const vol = v.volume();
    if (vol < 1e-8) return;
    let cr = 0, cg = 0, cb = 0, n = 0;
    for (let i = 0; i < v.d.length; i++) if (v.d[i] < 0) { cr += v.col[i * 3]; cg += v.col[i * 3 + 1]; cb += v.col[i * 3 + 2]; n++; }
    const r = Math.cbrt(vol * 3 / (4 * Math.PI) / 0.8);
    v.d.fill(v.band); v.flour.fill(0); v.paint.fill(0); v.mat.fill(0);
    OPS.ball(v, { c: o.c, r: [r, r * 0.8, r], color: [cr / n, cg / n, cb / n], lump: 0.0025, k: 0, flatBottom: 0.0005, seed: Math.random() * 100 });
  },
  /** Compute bake exposure field (call once when entering the oven). */
  prepBake(v) {
    const { nx, ny, nz, h } = v;
    for (let k = 1; k < nz - 1; k++) for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) {
      const n = v.idx(i, j, k);
      const d = v.d[n];
      if (d > h * 3) { v.expo[n] = 0; continue; }
      const lap = (v.d[n - 1] + v.d[n + 1] + v.d[n - nx] + v.d[n + nx] + v.d[n - nx * ny] + v.d[n + nx * ny] - 6 * d) / h;
      const edge = clamp(lap * 2.2, 0, 1);
      const bottom = clamp(1 - (j * h) / 0.0035, 0, 1);
      const surf = clamp(1 - Math.max(0, -d) / 0.002, 0, 1);
      const nse = 0.85 + 0.3 * (vnoise(i * 0.35, j * 0.35, k * 0.35) * 0.5 + 0.5);
      v.expo[n] = clamp((0.42 + edge * 0.9 + bottom * 0.75) * surf * nse * 140, 0, 255);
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
    const h = v.h;
    for (let n = 0; n < v.d.length; n++) v.depth0[n] = clamp(Math.round(-v.d[n] / h), -126, 127);
    // recompute exposure on the final shape so bites reveal crust thickness correctly
    OPS.prepBake(v);
    v.baked = o.amount;
  },
  /** Bite: scalloped ellipsoid removed; returns crumb spawn points. */
  bite(v, o, post, out) { // {c, dir:[x,y,z], r}
    const [cx, cy, cz] = o.c, r = o.r;
    const [dx, dy, dz] = o.dir;
    const pts = [];
    const m = r * 1.5;
    const teeth = 7;
    // build an orthonormal frame around dir
    let ux = -dz, uy = 0, uz = dx; let ul = Math.hypot(ux, uy, uz) || 1; ux /= ul; uy /= ul; uz /= ul;
    const vx = dy * uz - dz * uy, vy = dz * ux - dx * uz, vz = dx * uy - dy * ux;
    v.each(cx - m, cy - m, cz - m, cx + m, cy + m, cz + m, (n, x, y, z) => {
      const px = x - cx, py = y - cy, pz = z - cz;
      const a = px * ux + py * uy + pz * uz, b = px * vx + py * vy + pz * vz, c = px * dx + py * dy + pz * dz;
      let d = sdEllipsoid(a, b, c, r * 1.0, r * 0.62, r * 1.05);
      // tooth scallops along the rim
      const ang = Math.atan2(b, a);
      d += Math.abs(Math.sin(ang * teeth * 0.5)) * r * 0.08 - r * 0.03;
      d += vnoise(x * 700, y * 700, z * 700) * r * 0.06;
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
  const index = nV > 65535 ? new Uint32Array(idx) : new Uint16Array(idx);
  return { pos, nor, col, pnt, ext, index };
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
      if (!v) return;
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
      out.info = { volume: v.volume(), centroid: v.centroid() };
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
