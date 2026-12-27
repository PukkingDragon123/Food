import { url } from './icons.js';

/**
 * Something thick in a bowl, seen from above, for the gauges: cream, batter, honey, flour. A height field with a skin of colour on it.
 * A whisk drags it round, its wires comb grooves; runny it ripples and closes again, stiff it stands and keeps every stroke. What is
 * poured lands where the stream is and coils, spreads or heaps, by how thick it is. Lit from the upper left like the rest of the interface.
 */
const N = 144, M = N * N, H = 2 / N;                                     // the bowl is the unit disc
const mix = (a, b, t) => a + (b - a) * t, clamp = (x, a, b) => (x < a ? a : x > b ? b : x), sm = (x, a, b) => { x = clamp((x - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); };
const R2 = new Float32Array(M), RIM = new Float32Array(M), ON = new Uint8Array(M), SH = new Float32Array(M);
for (let j = 0, i = 0; j < N; j++) for (let k = 0; k < N; k++, i++) { const x = (k + 0.5) * H - 1, y = (j + 0.5) * H - 1, r = Math.hypot(x, y); R2[i] = r; ON[i] = r < 1.0 ? 1 : 0; RIM[i] = clamp((1.0 - r) / (1.1 * H), 0, 1); const u = Math.hypot(x - 0.10, y - 0.12); SH[i] = 1 - 0.36 * sm(u, 0.80, 1.06); }          // the wall shades the side the light comes from

// from: as it starts, to: as it should be. a, b: its two colours; s: how stiff; swirl: how much of b is still unmixed; gloss; lumps
const KIND = {
  cream: { a: [[250, 245, 232], [255, 251, 240]], b: [[226, 232, 236], [255, 251, 240]], s: [0.02, 0.93], swirl: [0.5, 0], gloss: [0.75, 0.30], lumps: [0, 0.34], tint: [1, 1.22, 1.62], soft: 0.52 },
  butter: { a: [[250, 205, 98], [255, 239, 196]], b: [[255, 250, 238], [255, 239, 196]], s: [0.72, 0.62], swirl: [0.95, 0], gloss: [0.30, 0.34], lumps: [0.9, 0.05], tint: [1, 1.25, 1.75] },
  egg: { a: [[250, 236, 190], [255, 222, 128]], b: [[250, 158, 26], [255, 222, 128]], s: [0.02, 0.30], swirl: [1, 0], gloss: [1.0, 0.60], lumps: [0, 0], tint: [1, 1.25, 1.9], yolk: 1 },
  batter: { a: [[250, 214, 132], [252, 222, 146]], b: [[255, 250, 240], [252, 222, 146]], s: [0.55, 0.34], swirl: [1, 0], gloss: [0.35, 0.62], lumps: [0.8, 0.02], tint: [1, 1.22, 1.7] },
  dough: { a: [[242, 206, 136], [246, 214, 150]], b: [[255, 251, 244], [246, 214, 150]], s: [0.84, 0.80], swirl: [1, 0], gloss: [0.10, 0.26], lumps: [1.0, 0.22], tint: [1, 1.22, 1.62] },
  cocoa: { a: [[118, 66, 38], [104, 54, 30]], b: [[190, 130, 86], [104, 54, 30]], s: [0.62, 0.55], swirl: [1, 0], gloss: [0.35, 0.52], lumps: [0.7, 0.05], tint: [1, 1.2, 1.4] },
  lemon: { a: [[255, 236, 120], [255, 243, 172]], b: [[255, 252, 238], [255, 243, 172]], s: [0.10, 0.52], swirl: [1, 0], gloss: [0.8, 0.52], lumps: [0.1, 0], tint: [1, 1.14, 1.8] },
  honey: { a: [[255, 186, 40], [255, 186, 40]], b: [[255, 206, 84], [255, 206, 84]], s: [0.22, 0.22], swirl: [0.2, 0.2], gloss: [1.15, 1.15], lumps: [0, 0], tint: [1, 1.7, 3.2], deep: 1 },
  milk: { a: [[253, 250, 242], [253, 250, 242]], b: [[253, 250, 242], [253, 250, 242]], s: [0.03, 0.03], swirl: [0, 0], gloss: [0.9, 0.9], lumps: [0, 0], tint: [1, 1.08, 1.2] },
  water: { a: [[168, 222, 230], [168, 222, 230]], b: [[190, 232, 238], [190, 232, 238]], s: [0, 0], swirl: [0.2, 0.2], gloss: [1.3, 1.3], lumps: [0, 0], tint: [1.5, 1.05, 1] },
  powder: { a: [[255, 253, 248], [255, 253, 248]], b: [[250, 240, 224], [250, 240, 224]], s: [0.62, 0.62], swirl: [0.3, 0.3], gloss: [0, 0], lumps: [0.5, 0.5], tint: [1, 1.20, 1.55], soft: 0.70, grain: 1 },
  anko: { a: [[104, 44, 46], [104, 44, 46]], b: [[74, 26, 32], [74, 26, 32]], s: [0.86, 0.86], swirl: [0.6, 0.6], gloss: [0.75, 0.75], lumps: [1.9, 1.9], tint: [1, 1.3, 1.25] },
};
/** which goo stands for which of the older pictures */
export const GOO = { bowl: 'butter', yolk: 'egg', egg: 'egg', whip: 'cream', dough: 'dough', choux: 'batter', batter: 'batter', cloud: 'lemon', lemon: 'lemon', honey: 'honey', cocoa: 'cocoa',
  i_honey: 'honey', i_jug: 'milk', i_milk: 'milk', i_flour: 'powder', i_sugar: 'powder', i_anko: 'anko', i_pan: 'water' };

const BOWL = [214, 236, 230];                                           // celadon, inside
let bumps = null;                                                       // one field of soft lumps for everybody
function lumps() {
  if (bumps) return bumps; bumps = new Float32Array(M); let s = 7; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
  for (let q = 0; q < 210; q++) { const a = rnd() * 6.283, r = Math.sqrt(rnd()) * 0.96, x = Math.cos(a) * r, y = Math.sin(a) * r, w = 0.045 + rnd() * 0.075, z = 0.5 + rnd() * 0.5, c = ((x + 1) / H) | 0, d = ((y + 1) / H) | 0, e = Math.ceil(w / H) + 1; for (let j = Math.max(0, d - e); j < Math.min(N, d + e); j++) for (let k = Math.max(0, c - e); k < Math.min(N, c + e); k++) { const t = 1 - (((k + 0.5) * H - 1 - x) ** 2 + ((j + 0.5) * H - 1 - y) ** 2) / (w * w); if (t > 0) bumps[j * N + k] = Math.max(bumps[j * N + k], Math.sqrt(t) * w * z); } }
  return bumps;
}

export class Goo {
  constructor(kind = 'cream', empty = false) {
    this.k = KIND[kind] || KIND.cream; this.kind = kind; this.h = new Float32Array(M); this.w = new Float32Array(M); this.c = new Float32Array(M); this.u = new Float32Array(M); this.v = new Float32Array(M); this.t = new Float32Array(M); this.b = new Float32Array(M); this.p = 0; this.amount = empty ? 0 : null; this.awake = 1; this.time = 0;
    this.cv = document.createElement('canvas'); this.cv.width = this.cv.height = N; this.g = this.cv.getContext('2d', { willReadFrequently: true }); this.im = this.g.createImageData(N, N); this.tx = this.ty = this.pvx = this.pvy = 0; this.ink = 0;
    const L = lumps(), K = this.k; if (!empty) for (let i = 0; i < M; i++) { const x = (i % N + 0.5) * H - 1, y = ((i / N | 0) + 0.5) * H - 1; this.h[i] = (L[i] * K.lumps[0] * 0.9 + 0.012 * Math.sin(x * 5 + 1) * Math.cos(y * 4)); this.c[i] = K.yolk ? sm(Math.hypot(x + 0.16, y + 0.10), 0.34, 0.30) + sm(Math.hypot(x - 0.30, y - 0.18), 0.32, 0.28) : sm(Math.sin(x * 4.1 + Math.sin(y * 3.3) * 1.6) + Math.cos(y * 4.7 + x), 0.1, 0.9); if (K.yolk) this.h[i] += this.c[i] * 0.05; }
    this.draw();
  }
  set(p) { this.p = clamp(p, 0, 1); }
  stiff() { return mix(this.k.s[0], this.k.s[1], sm(this.p, 0.05, 0.95)); }
  /** the whisk at (x, y) in the bowl; down: it is in the cream */
  tool(x, y, down, dt) {
    const r = Math.hypot(x, y); if (r > 0.80) { x *= 0.80 / r; y *= 0.80 / r; } if (dt <= 0) return; const vx = clamp((x - this.tx) / dt, -7, 7), vy = clamp((y - this.ty) / dt, -7, 7); if (this.down && !down) this.peak(this.tx, this.ty); const n = down && this.down ? Math.min(6, Math.ceil(Math.hypot(x - this.tx, y - this.ty) / 0.05)) : 0;
    for (let q = 1; q <= n; q++) this._comb(mix(this.tx, x, q / n), mix(this.ty, y, q / n), vx, vy, dt / n); this.tx = x; this.ty = y; this.pvx = vx; this.pvy = vy; this.down = down;
  }
  _comb(x, y, vx, vy, dt) {
    const sp = Math.hypot(vx, vy); if (sp < 0.05) return; this.awake = 1; const s = this.stiff(), pull = mix(0.66, 0.20, sm(s, 0.2, 0.9)), { h, u, v } = this, W = 0.34, nx = -vy / sp, ny = vx / sp, k0 = Math.max(1, ((x - W + 1) / H) | 0), k1 = Math.min(N - 2, ((x + W + 1) / H) | 0), j0 = Math.max(1, ((y - W + 1) / H) | 0), j1 = Math.min(N - 2, ((y + W + 1) / H) | 0), drag = 1 - Math.exp(-dt * 26), cut = Math.min(1, sp * dt * 5.5) * mix(0.030, 0.095, s) * sm(s, 0.12, 0.45), wave = mix(0.030, 0, sm(s, 0, 0.35)) * Math.min(1, sp * 0.35);
    for (let j = j0; j <= j1; j++) for (let k = k0; k <= k1; k++) {
      const i = j * N + k; if (!ON[i]) continue; const dx = (k + 0.5) * H - 1 - x, dy = (j + 0.5) * H - 1 - y, d2 = dx * dx + dy * dy; if (d2 > W * W) continue; const g = Math.exp(-d2 / (0.17 * 0.17)), a = dx * nx + dy * ny, f = dx * -ny + dy * nx; u[i] += (vx * pull - u[i]) * g * drag; v[i] += (vy * pull - v[i]) * g * drag;
      // five wires side by side: each parts it, and what it parts stands up beside it; a low bank is pushed ahead
      let q = 0; for (let e = -2; e <= 2; e++) { const z = a - e * 0.088 - 0.030 * Math.sin(this.time * (5.1 + e * 1.7) + e * 2.3), deep = 0.65 + 0.45 * Math.sin(this.time * 7.3 + e * 4.1); q += deep * (Math.exp(-z * z / 0.00085) - 0.60 * Math.exp(-z * z / 0.0023)); } const fade = Math.exp(-(f * f) / 0.0052); h[i] += -q * cut * fade + (f > 0 ? 1 : -1) * Math.exp(-((Math.abs(f) - 0.10) ** 2) / 0.0036) * Math.exp(-a * a / 0.02) * (cut * 0.38 + wave * drag);
    }
  }
  /** lifted out: it pulls a little peak up after it, which stands or sinks back */
  peak(x, y) { const s = this.stiff(), A = 0.03 + 0.20 * sm(s, 0.2, 0.95); this.awake = 1; for (let i = 0; i < M; i++) if (ON[i]) { const dx = (i % N + 0.5) * H - 1 - x, dy = ((i / N | 0) + 0.5) * H - 1 - y, d = Math.hypot(dx - 0.02 * A * 5, dy + 0.02 * A * 5); this.h[i] += A * Math.exp(-d / 0.055) - A * 0.22 * Math.exp(-((d - 0.17) ** 2) / 0.004); } }
  /** poured in at (x, y), by how much */
  pour(x, y, q) { if (q <= 0) return; this.awake = 1; const w = this.k.grain ? 0.012 : this.stiff() > 0.6 ? 0.010 : 0.0042, a = q / (Math.PI * w) * 0.9, e = Math.ceil(Math.sqrt(w) * 3 / H), c = ((x + 1) / H) | 0, d = ((y + 1) / H) | 0; for (let j = Math.max(0, d - e); j <= Math.min(N - 1, d + e); j++) for (let k = Math.max(0, c - e); k <= Math.min(N - 1, c + e); k++) { const i = j * N + k; if (ON[i]) this.h[i] += a * Math.exp(-(((k + 0.5) * H - 1 - x) ** 2 + ((j + 0.5) * H - 1 - y) ** 2) / w) * (this.k.lumps[0] > 1.5 ? 0.15 + lumps()[i] * 22 : this.k.grain ? 0.6 + Math.random() * 0.8 : 1); } }
  update(dt) {
    dt = Math.min(dt, 0.04); this.time += dt; if (this.awake <= 0) return; const s = this.stiff(), { h, w, c, u, v, t } = this, K = this.k, thin = (1 - s) ** 2, hold = Math.exp(-dt * mix(1.1, 9, s)); let move = 0;
    // it goes round with the whisk, colour and all
    for (const F of [h, c]) { t.set(F); for (let i = N + 1; i < M - N - 1; i++) { const a = u[i], b = v[i]; if (!ON[i] || a * a + b * b < 4e-4) continue; let x = clamp(i % N - a * dt / H, 0.5, N - 1.5), y = clamp((i / N | 0) - b * dt / H, 0.5, N - 1.5); const k = x | 0, j = y | 0; x -= k; y -= j; const q = j * N + k, n = t[q] * (1 - x) * (1 - y) + t[q + 1] * x * (1 - y) + t[q + N] * (1 - x) * y + t[q + N + 1] * x * y; if (ON[q] && ON[q + N + 1] && ON[q + 1] && ON[q + N]) F[i] = n; } }
    // drag spreads through it, then dies away
    t.set(u); const vis = mix(0.10, 0.20, s); for (const F of [u, v]) { t.set(F); for (let i = N + 1; i < M - N - 1; i++) if (ON[i]) { const q = (t[i] + (t[i - 1] + t[i + 1] + t[i - N] + t[i + N] - 4 * t[i]) * vis) * hold * (1 - sm(R2[i], 0.9, 1)); F[i] = q; move = Math.max(move, q < 0 ? -q : q); } }
    // runny: ripples that calm down. thick: it creeps only where it is steeper than it can hold
    const wave = sm(thin, 0.55, 1) * 0.15, calm = Math.exp(-dt * 3.2), flow = wave > 0 ? 0.045 : Math.min(0.20, dt * mix(14, 0.25, sm(s, 0, 0.62))), yield_ = mix(0.02, K.grain ? 0.60 : 1.15, s); let sum = 0, cnt = 0; t.set(h);
    for (let j = 1; j < N - 1; j++) for (let k = 1, i = j * N + 1; k < N - 1; k++, i++) {
      if (!ON[i]) continue; const z = t[i], a = ON[i - 1] ? t[i - 1] : z, b = ON[i + 1] ? t[i + 1] : z, d = ON[i - N] ? t[i - N] : z, e = ON[i + N] ? t[i + N] : z, lap = a + b + d + e - 4 * z, gx = (b - a) / (2 * H), gy = (e - d) / (2 * H), over = Math.sqrt(gx * gx + gy * gy) - yield_; if (wave > 0) { w[i] = (w[i] + lap * wave + (w[i - 1] + w[i + 1] + w[i - N] + w[i + N] - 4 * w[i]) * 0.10) * calm; } else w[i] *= 0.8;
      const q = lap * (over > 0 ? Math.min(wave > 0 ? 0.07 : 0.22, flow + over * 0.16) : flow * 0.55) + w[i]; h[i] = z + q; sum += h[i]; cnt++; if (q > move) move = q; else if (-q > move) move = -q;
    }
    if (this.amount == null) { const m = sum / cnt; for (let i = 0; i < M; i++) if (ON[i]) h[i] -= m; }                       // nothing is lost by stirring
    const even = 1 - Math.exp(-dt * move * 1.2 * sm(this.p, 0, 1)); if (even > 0) for (let i = 0; i < M; i++) c[i] += (0.5 - c[i]) * even;
    this.awake = move > 0.0012 ? 1 : this.awake - dt; this.draw();
  }
  draw() {
    const K = this.k, p = sm(this.p, 0, 1), s = this.stiff(), { h, c, b } = this, D = this.im.data, A = [0, 1, 2].map((i) => mix(K.a[0][i], K.a[1][i], p)), B = [0, 1, 2].map((i) => mix(K.b[0][i], K.b[1][i], p)), sw = mix(K.swirl[0], K.swirl[1], p), gl = mix(K.gloss[0], K.gloss[1], p), T = K.tint, pw = mix(90, 14, s), L = lumps(), rough = this.amount == null ? 0.35 * mix(K.lumps[0], K.lumps[1], p) : 0; b.set(h);
    for (let q = 0; q < 2; q++) { const e = q ? 5 : 2; for (let i = e * N + e; i < M - e * N - e; i++) if (ON[i]) this.t[i] = (b[i] * 2 + b[i - e] + b[i + e] + b[i - e * N] + b[i + e * N]) / 6; b.set(this.t); }
    const GN = 1.30 / (2 * H), soft = K.soft || 0.36, lx = -0.48, ly = -0.56, lz = 0.675, hx = -0.262, hy = -0.306, hz = 0.915;
    for (let j = 0, i = 0; j < N; j++) for (let k = 0; k < N; k++, i++) {
      const o = i * 4; if (!ON[i]) { D[o + 3] = 0; continue; } const l = ON[i - 1] ? h[i - 1] + L[i - 1] * rough : h[i], r = ON[i + 1] ? h[i + 1] + L[i + 1] * rough : h[i], d = ON[i - N] ? h[i - N] + L[i - N] * rough : h[i], e = ON[i + N] ? h[i + N] + L[i + N] * rough : h[i];
      let gx = (l - r) * GN, gy = (d - e) * GN; if (K.grain) { const n = Math.sin(i * 12.9898) * 43758.5453; gx += (n - Math.floor(n) - 0.5) * 0.34; gy += ((n * 7.13) - Math.floor(n * 7.13) - 0.5) * 0.34; } const m = 1 / Math.sqrt(gx * gx + gy * gy + 1), nl = (gx * lx + gy * ly + lz) * m, nh = Math.max(0, (gx * hx + gy * hy + hz) * m), occ = clamp(1 + (h[i] - b[i]) * 4.2, 0.45, 1.12);
      let lit = (soft + (1 - soft) * clamp((nl + 0.28) / 0.955, 0, 1.2)) * occ * SH[i]; const sp = gl * (Math.pow(nh, pw) * mix(150, 70, s) + Math.pow(nh, 260) * 190) * SH[i], cc = clamp(c[i], 0, 1) * sw, thin = this.amount == null ? 1 : sm(h[i], 0.004, 0.034), dp = K.deep ? Math.exp(-Math.max(0, h[i]) * 1.5) : 1; lit = Math.min(1.10, lit);
      const f = lit < 1 ? Math.log(Math.max(0.05, lit)) : 0; for (let q = 0; q < 3; q++) D[o + q] = (mix(A[q], B[q], cc)) * (lit < 1 ? Math.exp(f * T[q]) : lit) * (K.deep ? (q === 0 ? mix(0.86, 1, dp) : q === 1 ? mix(0.52, 1, dp) : mix(0.2, 1, dp)) : 1) + sp; if (thin < 1) for (let q = 0; q < 3; q++) D[o + q] = mix(BOWL[q] * (0.40 + 0.60 * SH[i]) * (0.90 + 0.10 * R2[i]), D[o + q], thin); D[o + 3] = 255 * RIM[i];
    }
    this.g.putImageData(this.im, 0, 0);
  }
}

const pics = new Map(), pic = (n) => { let i = pics.get(n); if (!i) { i = new Image(); i.src = url(n); pics.set(n, i); } return i; };
const SOCKETS = 24;
/** A little pot of it for the corner of the screen: enamel rim with gold studs that light one after another, the whisk in it, and it can spill. */
export class Pot {
  constructor(ov, engine, { kind = 'cream', whisk = true, size = 250 } = {}) {
    this.ov = ov; this.goo = new Goo(kind); this.size = size; this.whisk = whisk; this.el = document.createElement('div'); this.el.className = 'pot3 off'; ov.hud.appendChild(this.el); this.cv = document.createElement('canvas'); this.el.appendChild(this.cv); this.g = this.cv.getContext('2d'); this.drops = []; this.lit = 0; this.pop = 0; this.tilt = { x: 0, y: 0, vx: 0, vy: 0 }; this.q = 0; this.wx = this.wy = 0; this.in = 0; for (const n of ['pot', 'pot_on', 'whisk_in', 'spat_in']) pic(n);
    requestAnimationFrame(() => this.el.classList.remove('off')); this.off = engine.add((dt) => this.update(dt));
  }
  _size() { const d = Math.min(2, window.devicePixelRatio || 1), W = Math.round(this.size * 1.5 * (this.ov.k || 1) * d); if (this.cv.width !== W || this.cv.height !== W) this.cv.width = this.cv.height = W; }
  /** where the real tool is in the real bowl, how far along it all is */
  stir(x, y, down, p, dt) {
    this.goo.set(p); this.goo.tool(x, y, down, dt); const sp = Math.hypot(this.goo.pvx, this.goo.pvy), s = this.goo.stiff(); this.wx = this.goo.tx; this.wy = this.goo.ty; this.in += ((down ? 1 : 0) - this.in) * (1 - Math.exp(-dt * 14)); const T = this.tilt; T.vx += this.goo.pvx * dt * (down ? 1.6 : 0); T.vy += this.goo.pvy * dt * (down ? 1.6 : 0);
    const n = Math.floor(p * SOCKETS + 1e-3); if (n > this.lit) { this.lit = n; this.pop = 1; }
    // stirred hard while it is thin, it jumps out
    if (down && sp > 3.2 && Math.random() < dt * (sp - 3) * mix(7, 0.4, sm(s, 0.05, 0.6)) && this.drops.length < 26) { const a = Math.atan2(this.wy + this.goo.pvy * 0.05, this.wx + this.goo.pvx * 0.05), f = 0.8 + Math.random() * 0.9; this.drops.push({ x: Math.cos(a) * 0.86, y: Math.sin(a) * 0.86, z: 0.05, vx: Math.cos(a) * f + this.goo.pvx * 0.07, vy: Math.sin(a) * f + this.goo.pvy * 0.07, vz: 2.2 + Math.random() * 1.8, r: 0.022 + Math.random() * 0.030, t: 0 }); }
  }
  update(dt) {
    dt = Math.min(dt, 0.05); this.goo.update(dt); const T = this.tilt; for (const a of ['x', 'y']) { T['v' + a] += (-T[a] * 190 - T['v' + a] * 11) * dt; T[a] += T['v' + a] * dt; } this.pop *= Math.exp(-dt * 5);
    for (const d of this.drops) { d.t += dt; if (d.z > 0) { d.vz -= 9.5 * dt; d.x += d.vx * dt; d.y += d.vy * dt; d.z += d.vz * dt; if (d.z <= 0) { d.z = 0; d.t = 0; d.r *= 1.35; } } } this.drops = this.drops.filter((d) => d.z > 0 || d.t < 2.4); this.paint();
  }
  paint() {
    const { g, cv, goo } = this; this._size(); const W = cv.width, c = W / 2, R = W / 2 / 1.5, r = R * 0.755, T = this.tilt; g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, W, W); g.translate(c + T.x * R * 0.05, c + T.y * R * 0.05); g.rotate(T.x * 0.05); g.imageSmoothingQuality = 'high';
    const base = pic('pot'), on = pic('pot_on'), D = R * 2; g.save(); g.shadowColor = 'rgba(24, 12, 5, .45)'; g.shadowBlur = R * 0.10; g.shadowOffsetY = R * 0.06; if (base.complete && base.naturalWidth) g.drawImage(base, -R, -R, D, D); g.restore();
    g.drawImage(goo.cv, -r, -r, r * 2, r * 2); if (base.complete && base.naturalWidth) g.drawImage(base, -R, -R, D, D);
    if (this.lit && on.complete && on.naturalWidth) { const a0 = -Math.PI / 2 - Math.PI / SOCKETS; g.save(); g.beginPath(); g.moveTo(0, 0); g.arc(0, 0, R * 1.05, a0, a0 + this.lit / SOCKETS * Math.PI * 2); g.closePath(); g.clip(); g.drawImage(on, -R, -R, D, D); g.restore(); }
    const wk = pic(this.whisk ? 'whisk_in' : 'spat_in'); if (wk.complete && wk.naturalWidth) { const x = this.wx * r, y = this.wy * r - (1 - this.in) * R * 0.16, S = R * 1.55; g.save(); g.translate(x, y); g.rotate(clamp(goo.pvx * 0.03, -0.16, 0.16) + this.wx * 0.14); g.shadowColor = 'rgba(60, 26, 6, .38)'; g.shadowBlur = R * 0.05; g.shadowOffsetX = R * 0.05; g.shadowOffsetY = R * (0.05 + 0.10 * (1 - this.in)); g.drawImage(wk, -S * 0.20, -S * 0.80, S, S); g.restore(); }
    const K = goo.k, col = K.a[1]; for (const d of this.drops) { const x = d.x * r, y = d.y * r - d.z * R * 0.5, q = d.r * R * (1 + d.z * 0.4), a = d.z > 0 ? 1 : 1 - sm(d.t, 1.5, 2.4); g.globalAlpha = a; const G = g.createRadialGradient(x - q * 0.35, y - q * 0.4, q * 0.1, x, y, q); G.addColorStop(0, `rgb(${col.map((v) => Math.min(255, v + 22)).join()})`); G.addColorStop(0.65, `rgb(${col.join()})`); G.addColorStop(1, `rgb(${col.map((v, i) => v * [0.84, 0.74, 0.58][i] | 0).join()})`); g.fillStyle = G; g.beginPath(); g.ellipse(x, y, q, q * (d.z > 0 ? 1.1 : 0.8), 0, 0, 7); g.fill(); g.globalAlpha = 1; }
  }
  drop() { this.off(); this.el.remove(); }
  remove(wait = 500) { setTimeout(() => this.el.classList.add('off'), wait); setTimeout(() => this.drop(), wait + 700); }
}
