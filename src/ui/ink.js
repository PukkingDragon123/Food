/** Hand-drawn ink strokes: tapered, wobbly brush outlines as SVG paths. */
export function rng(seed = 1) {
  let s = seed >>> 0 || 1;
  return () => ((s = Math.imul(s ^ (s >>> 15), 2246822507) ^ Math.imul(s ^ (s >>> 13), 3266489909), (s ^= s >>> 16) >>> 0) / 4294967296);
}

function smoothNoise(r, n) {
  const k = Array.from({ length: 6 }, () => r() * 2 - 1);
  return (t) => {
    const x = t * 5; const i = Math.floor(x); const f = x - i; const u = f * f * (3 - 2 * f);
    return (k[i % 6] * (1 - u) + k[(i + 1) % 6] * u) * n;
  };
}

/** Catmull-Rom resample of polyline into `count` points. */
export function resample(pts, count = 48) {
  if (pts.length < 2) return pts;
  const seg = [];
  let total = 0;
  for (let i = 0; i < pts.length - 1; i++) { const d = Math.hypot(pts[i + 1][0] - pts[i][0], pts[i + 1][1] - pts[i][1]); seg.push(d); total += d; }
  const out = [];
  for (let k = 0; k < count; k++) {
    let t = (k / (count - 1)) * total, i = 0;
    while (i < seg.length - 1 && t > seg[i]) { t -= seg[i]; i++; }
    const f = seg[i] ? t / seg[i] : 0;
    const p0 = pts[Math.max(0, i - 1)], p1 = pts[i], p2 = pts[i + 1], p3 = pts[Math.min(pts.length - 1, i + 2)];
    const f2 = f * f, f3 = f2 * f;
    const c = (a, b, cc, d) => 0.5 * (2 * b + (-a + cc) * f + (2 * a - 5 * b + 4 * cc - d) * f2 + (-a + 3 * b - 3 * cc + d) * f3);
    out.push([c(p0[0], p1[0], p2[0], p3[0]), c(p0[1], p1[1], p2[1], p3[1])]);
  }
  return out;
}

/** Filled tapered brush outline path. */
export function brush(pts, { width = 4, seed = 1, wobble = 1.2, taperIn = 0.18, taperOut = 0.35, count = 40 } = {}) {
  const r = rng(seed);
  const p = resample(pts, count);
  const nx = smoothNoise(r, wobble), ny = smoothNoise(r, wobble), nw = smoothNoise(r, 0.35);
  const L = [], R = [];
  for (let i = 0; i < p.length; i++) {
    const t = i / (p.length - 1);
    const a = p[Math.max(0, i - 1)], b = p[Math.min(p.length - 1, i + 1)];
    let dx = b[0] - a[0], dy = b[1] - a[1];
    const len = Math.hypot(dx, dy) || 1; dx /= len; dy /= len;
    const w = width * Math.min(1, t / taperIn, (1 - t) / taperOut + 0.08) ** 0.6 * (1 + nw(t));
    const x = p[i][0] + nx(t), y = p[i][1] + ny(t);
    L.push([x - dy * w * 0.5, y + dx * w * 0.5]);
    R.push([x + dy * w * 0.5, y - dx * w * 0.5]);
  }
  const f = (q) => `${q[0].toFixed(1)},${q[1].toFixed(1)}`;
  let d = `M${f(L[0])}`;
  for (let i = 1; i < L.length; i++) d += `L${f(L[i])}`;
  const e = p[p.length - 1];
  d += `Q${f([e[0] + (L[L.length - 1][0] - R[R.length - 1][0]) * 0.0, e[1]])} ${f(R[R.length - 1])}`;
  for (let i = R.length - 2; i >= 0; i--) d += `L${f(R[i])}`;
  return d + 'Z';
}

export function center(pts, count = 40) {
  const p = resample(pts, count);
  return 'M' + p.map((q) => `${q[0].toFixed(1)},${q[1].toFixed(1)}`).join('L');
}

/** Curved arrow from a to b (screen px) with a hand-drawn head. Returns array of path strings. */
export function arrow(a, b, { seed = 3, bend = 0.25, width = 4.2 } = {}) {
  const mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2;
  const dx = b[0] - a[0], dy = b[1] - a[1];
  const c = [mx - dy * bend, my + dx * bend];
  const pts = [];
  for (let i = 0; i <= 12; i++) {
    const t = i / 12, u = 1 - t;
    pts.push([u * u * a[0] + 2 * u * t * c[0] + t * t * b[0], u * u * a[1] + 2 * u * t * c[1] + t * t * b[1]]);
  }
  const end = pts[pts.length - 1], prev = pts[pts.length - 3];
  let ex = end[0] - prev[0], ey = end[1] - prev[1];
  const l = Math.hypot(ex, ey) || 1; ex /= l; ey /= l;
  const hs = Math.max(12, Math.min(22, Math.hypot(dx, dy) * 0.12));
  const h1 = [end[0] - ex * hs - ey * hs * 0.62, end[1] - ey * hs + ex * hs * 0.62];
  const h2 = [end[0] - ex * hs + ey * hs * 0.55, end[1] - ey * hs - ex * hs * 0.55];
  return [
    brush(pts, { width, seed, taperOut: 0.12 }),
    brush([h1, [end[0] - ex * 1.5, end[1] - ey * 1.5]], { width: width * 0.95, seed: seed + 1, count: 10, taperIn: 0.3, taperOut: 0.2, wobble: 0.4 }),
    brush([h2, [end[0] - ex * 1.5, end[1] - ey * 1.5]], { width: width * 0.95, seed: seed + 2, count: 10, taperIn: 0.3, taperOut: 0.2, wobble: 0.4 }),
  ];
}

/** Loose hand-drawn ellipse (circling something). */
export function scribbleCircle(cx, cy, rx, ry, seed = 5) {
  const r = rng(seed);
  const pts = [];
  const start = r() * Math.PI * 2;
  const turns = 1.12;
  for (let i = 0; i <= 40; i++) {
    const a = start + (i / 40) * Math.PI * 2 * turns;
    const k = 1 + (r() - 0.5) * 0.04 + (i / 40) * 0.06;
    pts.push([cx + Math.cos(a) * rx * k, cy + Math.sin(a) * ry * k]);
  }
  return brush(pts, { width: 3.4, seed, count: 60, taperIn: 0.1, taperOut: 0.25, wobble: 0.8 });
}
