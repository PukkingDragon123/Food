/** Cookie-cutter outlines shared by the dough worker (cutting) and the main thread (cutter meshes, guides).
 * Units: meters, centered; x right, z toward the viewer. Smooth unions of circles/ellipses. */
const smin = (a, b, k) => { if (k <= 0) return Math.min(a, b); const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k * 0.25; };
// 2D cookie-cutter outlines (units: meters, centered); smooth unions of circles/ellipses
const C = (x, z, r) => ({ t: 'c', x, z, r });
const E = (x, z, rx, rz, a = 0) => ({ t: 'e', x, z, rx, rz, a });
const R = (x, z, rx, rz, e = 0.001) => ({ t: 'b', x, z, rx, rz, e });
export const SHAPES = {
  hex: { parts: [{ t: 'x', x: 0, z: 0, r: 0.0150 }], k: 0 },
  slab: { parts: [R(0, 0, 0.0062, 0.040)], k: 0 },
  shield: { parts: [{ t: 's', w: 0.0245, h: 0.0265, z0: -0.004, R: 0.050 }], k: 0 },
  clawd: { parts: [R(0, -0.004, 0.024, 0.0165), R(-0.0265, -0.0045, 0.0058, 0.0055), R(0.0265, -0.0045, 0.0058, 0.0055), R(-0.0185, 0.0165, 0.0032, 0.0075), R(-0.0095, 0.0165, 0.0032, 0.0075), R(0.0095, 0.0165, 0.0032, 0.0075), R(0.0185, 0.0165, 0.0032, 0.0075)], k: 0.0012 },
  circle: { parts: [C(0, 0, 0.03)], k: 0 },
  bear: { parts: [C(0, 0.002, 0.026), C(-0.0205, -0.0185, 0.0105), C(0.0205, -0.0185, 0.0105)], k: 0.005 },   // = the steel cutter (build_props.py bear_outline)
  cat: { parts: [E(0, 0.004, 0.03, 0.026), E(-0.019, -0.022, 0.009, 0.014, -0.45), E(0.019, -0.022, 0.009, 0.014, 0.45)], k: 0.004 },
  bunny: { parts: [E(0, 0.01, 0.026, 0.023), E(-0.011, -0.03, 0.0075, 0.02, -0.12), E(0.011, -0.03, 0.0075, 0.02, 0.12)], k: 0.005 },
  seal: { parts: [E(0, 0, 0.032, 0.024), E(-0.022, 0.016, 0.012, 0.007, 0.6), E(0.022, 0.016, 0.012, 0.007, -0.6)], k: 0.007 },
  hedgehog: { parts: [E(0.004, 0.0, 0.03, 0.024), E(-0.026, 0.006, 0.013, 0.01, 0.3), C(0.012, -0.018, 0.012), C(0.026, -0.008, 0.01), C(-0.004, -0.022, 0.011)], k: 0.006 },
  heart: { parts: [C(-0.013, -0.008, 0.016), C(0.013, -0.008, 0.016), E(0, 0.01, 0.016, 0.02)], k: 0.006, heart: true },
};
export function sd2(shape, x, z) {
  const S = SHAPES[shape] || SHAPES.circle;
  let d = 1e9;
  for (const p of S.parts) {
    let v;
    if (p.t === 'b') { const a = Math.abs(x - p.x) - p.rx + p.e, b = Math.abs(z - p.z) - p.rz + p.e; v = Math.hypot(Math.max(a, 0), Math.max(b, 0)) + Math.min(Math.max(a, b), 0) - p.e; }
    else if (p.t === 's') { const a = Math.abs(x), sd = z < p.z0 ? a - p.w : Math.hypot(a + p.R - p.w, z - p.z0) - p.R, top = -z - p.h + 0.0022 * Math.cos(a / p.w * 4.7); v = Math.max(sd, top); }
    else if (p.t === 'x') { const a = Math.abs(x - p.x), b = Math.abs(z - p.z), q = Math.max(b, a * 0.8660254 + b * 0.5); v = q - p.r; }
    else if (p.t === 'c') v = Math.hypot(x - p.x, z - p.z) - p.r;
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


/** Closed outline of a shape (marching squares on its distance field), ordered, ~even spacing. */
export function outline(shape, step = 0.0012, res = 220) {
  const L = 0.06, h = (2 * L) / res, N = res + 1;
  const f = new Float32Array(N * N);
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) f[i + j * N] = sd2(shape, -L + i * h, -L + j * h);
  const P = (i, j) => [-L + i * h, -L + j * h];
  const lerpP = (a, b, fa, fb) => { const t = fa / (fa - fb); return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]; };
  const segs = [];
  for (let j = 0; j < res; j++) for (let i = 0; i < res; i++) {
    const v = [f[i + j * N], f[i + 1 + j * N], f[i + 1 + (j + 1) * N], f[i + (j + 1) * N]];
    const c = [P(i, j), P(i + 1, j), P(i + 1, j + 1), P(i, j + 1)];
    const e = [];
    for (let k = 0; k < 4; k++) { const k2 = (k + 1) % 4; if ((v[k] < 0) !== (v[k2] < 0)) e.push(lerpP(c[k], c[k2], v[k], v[k2])); }
    if (e.length === 2) segs.push(e);
    else if (e.length === 4) { segs.push([e[0], e[1]], [e[2], e[3]]); }
  }
  // chain segments by matching endpoints
  const key = (p) => `${Math.round(p[0] * 1e6)},${Math.round(p[1] * 1e6)}`;
  const map = new Map();
  segs.forEach((sg, i) => { for (const p of sg) { const k = key(p); if (!map.has(k)) map.set(k, []); map.get(k).push(i); } });
  const used = new Uint8Array(segs.length);
  let best = [];
  for (let s0 = 0; s0 < segs.length; s0++) {
    if (used[s0]) continue;
    used[s0] = 1;
    const loop = [segs[s0][0], segs[s0][1]];
    for (;;) {
      const end = loop[loop.length - 1];
      const nxt = (map.get(key(end)) || []).find((i) => !used[i]);
      if (nxt == null) break;
      used[nxt] = 1;
      const sg = segs[nxt];
      loop.push(key(sg[0]) === key(end) ? sg[1] : sg[0]);
    }
    if (loop.length > best.length) best = loop;
  }
  // resample to even spacing
  const out = [best[0]];
  let acc = 0;
  for (let i = 1; i < best.length; i++) {
    const a = best[i - 1], b = best[i];
    let d = Math.hypot(b[0] - a[0], b[1] - a[1]);
    let t0 = 0;
    while (acc + d * (1 - t0) >= step) {
      const t = t0 + (step - acc) / d;
      out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]);
      t0 = t; acc = 0;
    }
    acc += d * (1 - t0);
  }
  // counter-clockwise (positive area) for consistent outward normals
  let area = 0;
  for (let i = 0; i < out.length; i++) { const a = out[i], b = out[(i + 1) % out.length]; area += a[0] * b[1] - b[0] * a[1]; }
  if (area < 0) out.reverse();
  return out;
}
