// market_raw.glb (tools/blender/build_market.py -- bake) -> public/assets/models/market.glb: which way each point's light comes from,
// small numbers, packed; the floor you can walk on; and the scans as pictures the game can load.   node tools/pack_market.mjs
// node tools/pack_market.mjs walls: only what hangs behind the three keepers (walls_raw.glb -> walls.glb)
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS, EXTMeshoptCompression } from '@gltf-transform/extensions';
import { dedup, prune, weld, quantize, reorder, textureCompress, simplifyPrimitive } from '@gltf-transform/functions';
import { MeshoptEncoder, MeshoptDecoder, MeshoptSimplifier } from 'meshoptimizer';
import sharp from 'sharp'; import fs from 'fs'; const WALLS = process.argv[2] === 'walls', OUT = `public/assets/models/${WALLS ? 'walls' : 'market'}.glb`;
await MeshoptEncoder.ready; await MeshoptDecoder.ready; await MeshoptSimplifier.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder, 'meshopt.decoder': MeshoptDecoder });
const doc = await io.read(`assets_src/market/${process.argv[2] === 'walls' ? 'walls' : 'market'}_raw.glb`), root = doc.getRoot(), nodes = root.listNodes(), buf = root.listBuffers()[0];
const L = nodes.find((n) => n.getName() === 'Market_Lamps').getExtras().lamps, lamps = []; for (let i = 0; i < L.length; i += 4) lamps.push([L[i], L[i + 2], -L[i + 1], L[i + 3]]); console.log(lamps.length, 'lamps');
// two jars of cream that a stale matrix left at the origin: put them back beside each other, lit like the honey next to them
if (!WALLS) {
  const cream = nodes.filter((n) => /^Sell_cream__/.test(n.getName())), honey = nodes.find((n) => n.getName() === 'Sell_honey__Mk_Glaze'), at = nodes.find((n) => n.getName() === 'Sell_cream').getWorldTranslation(), H = honey.getMesh().listPrimitives()[0].getAttribute('_LIT').getArray(), m = [0, 0, 0]; for (let i = 0; i < H.length; i++) m[i % 3] += (H[i] ** 2) * 3 / H.length;
  for (const n of cream) for (const p of n.getMesh().listPrimitives()) {
    const A = p.getAttribute('POSITION'), P = A.getArray(), N = p.getAttribute('NORMAL').getArray(), I = p.getIndices().getArray(), k = P.length / 3; let far = 0; for (let i = 0; i < k; i++) far = Math.max(far, Math.abs(P[i * 3])); if (far > 0.5) continue;
    const id = new Int32Array(k).map((_, i) => i), find = (i) => { while (id[i] !== i) i = id[i] = id[id[i]]; return i; }, seen = new Map(); for (let i = 0; i < k; i++) { const q = [0, 1, 2].map((c) => Math.round(P[i * 3 + c] * 1e4)).join(); if (Math.hypot(P[i * 3], P[i * 3 + 2]) < 1e-3) continue; if (seen.has(q)) id[find(i)] = find(seen.get(q)); else seen.set(q, i); } for (let i = 0; i < I.length; i += 3) { id[find(I[i])] = find(I[i + 1]); id[find(I[i + 1])] = find(I[i + 2]); }
    const wide = new Map(); for (let i = 0; i < k; i++) { const r = find(i); wide.set(r, Math.max(wide.get(r) || 0, Math.hypot(P[i * 3], P[i * 3 + 2]))); } const big = Math.max(...wide.values()), cap = /Linen/.test(n.getName()), L = p.getAttribute('_LIT').getArray(), S = p.getAttribute('_SKY')?.getArray(); let lo = 9; const out = P.slice();
    for (let i = 0; i < k; i++) { const one = wide.get(find(i)) > big * 0.95; out[i * 3] = P[i * 3] + at[0]; out[i * 3 + 1] = P[i * 3 + 1] + at[1] + 0.01 + (cap ? 0.262 : 0); out[i * 3 + 2] = P[i * 3 + 2] + at[2] + (one ? 0.09 : -0.09); const y = out[i * 3 + 1] - at[1], f = (0.5 + 0.55 * Math.max(0, -N[i * 3] * 0.8 + N[i * 3 + 1] * 0.5)) * (0.35 + 0.65 * Math.min(1, y / 0.07)); for (let c = 0; c < 3; c++) L[i * 3 + c] = Math.sqrt(m[c] * f * 1.25); if (S) S[i] = 0.05; }
    A.setArray(out); p.getAttribute('_LIT').setArray(L); if (S) p.getAttribute('_SKY').setArray(S); console.log(n.getName(), 'back on the shelf', wide.size);
  }
}
await doc.transform(weld());
for (const [re, most] of [[/Sell_strawberries__Straw/, 52000], [/MuscatSkin/, 30000], [/fr_gourmet/, 34000], [/food_apple/, 22000]]) for (const n of nodes) if (n.getMesh() && re.test(n.getName())) for (const p of n.getMesh().listPrimitives()) { const t = p.getIndices().getCount() / 3; if (t > most) simplifyPrimitive(p, { ratio: most / t, error: 0.01, simplifier: MeshoptSimplifier }); console.log(n.getName(), t, '->', p.getIndices().getCount() / 3); }
// round things that were unwrapped have a seam: light and normals are made one across it
for (const n of nodes) if (n.getMesh() && /Sell_|Zone_|food_/.test(n.getName()) && !/Mk_(Raw|Beam|Straw|Sack|Lacquer|Silk|Gold|Paper|Linen|Leaf|Rope)/.test(n.getName())) for (const p of n.getMesh().listPrimitives()) {
  const P = p.getAttribute('POSITION').getArray(), A = p.getAttribute('NORMAL'), N = A.getArray().slice(), T = ['_LIT', '_SKY'].map((k) => p.getAttribute(k)).filter(Boolean).map((a) => [a, a.getArray().slice(), a.getElementSize()]), same = new Map(); let k = 0;
  for (let i = 0; i < P.length / 3; i++) { const q = `${Math.round(P[i * 3] * 2e4)},${Math.round(P[i * 3 + 1] * 2e4)},${Math.round(P[i * 3 + 2] * 2e4)}`; (same.get(q) || same.set(q, []).get(q)).push(i); }
  const N0 = N.slice(); for (const g of same.values()) if (g.length > 1) for (const i of g) { const m = g.filter((j) => N0[i * 3] * N0[j * 3] + N0[i * 3 + 1] * N0[j * 3 + 1] + N0[i * 3 + 2] * N0[j * 3 + 2] > 0.35); if (m.length < 2) continue; k++; const s = [0, 1, 2].map((c) => m.reduce((a, j) => a + N0[j * 3 + c], 0)), l = Math.hypot(...s) || 1; for (let c = 0; c < 3; c++) N[i * 3 + c] = s[c] / l; for (const [a, out, e] of T) { const src = a.getArray(); for (let c = 0; c < e; c++) out[i * e + c] = m.reduce((x, j) => x + src[j * e + c], 0) / m.length; } }
  if (k) { A.setArray(N); for (const [a, out] of T) a.setArray(out); }
}
// and where thinning them out has pulled the two sides of that seam apart, it is spread over the skin around it
for (const n of nodes) if (n.getMesh() && /lemon|mango|apple|pomegranate|lychee/i.test(n.getName())) for (const p of n.getMesh().listPrimitives()) {
  const P = p.getAttribute('POSITION').getArray(), N = p.getAttribute('NORMAL').getArray(), T = ['_LIT', '_SKY'].map((k) => p.getAttribute(k)).filter(Boolean), r = 0.009, grid = new Map(), key = (x, y, z) => ((x * 73856093) ^ (y * 19349663) ^ (z * 83492791)) | 0, cell = (i) => [0, 1, 2].map((c) => Math.floor(P[i * 3 + c] / r)), m = P.length / 3;
  for (let i = 0; i < m; i++) { const k = key(...cell(i)); (grid.get(k) || grid.set(k, []).get(k)).push(i); }
  for (const a of T) { const e = a.getElementSize(); for (let pass = 0; pass < 2; pass++) { const src = a.getArray(), out = src.slice(); for (let i = 0; i < m; i++) { const [x, y, z] = cell(i), s = [0, 0, 0]; let w = 0; for (let q = 0; q < 27; q++) for (const j of grid.get(key(x + q % 3 - 1, y + Math.floor(q / 3) % 3 - 1, z + Math.floor(q / 9) - 1)) || []) { if (N[i * 3] * N[j * 3] + N[i * 3 + 1] * N[j * 3 + 1] + N[i * 3 + 2] * N[j * 3 + 2] < 0.6) continue; const d = Math.hypot(P[i * 3] - P[j * 3], P[i * 3 + 1] - P[j * 3 + 1], P[i * 3 + 2] - P[j * 3 + 2]) / r; if (d >= 1) continue; const g = (1 - d * d) ** 2; w += g; for (let c = 0; c < e; c++) s[c] += src[j * e + c] * g; } if (w > 0) for (let c = 0; c < e; c++) out[i * e + c] = s[c] / w; } a.setArray(out); } }
}
// ---- where the light comes from, and the floor plan
const C = 0.04, X0 = -2.2, Z0 = -0.2, GW = 110, GH = 425, solid = new Uint8Array(GW * GH), mark = (x, y) => { const i = Math.floor((x - X0) / C), j = Math.floor((y - Z0) / C); if (i >= 0 && j >= 0 && i < GW && j < GH) solid[j * GW + i] = 1; };
for (const n of nodes) {
  const m = n.getMesh(); if (!m) continue; const T = n.getWorldTranslation(), name = n.getName();
  for (const p of m.listPrimitives()) {
    const P = p.getAttribute('POSITION').getArray(), N = p.getAttribute('NORMAL').getArray(), k = P.length / 3, D = new Float32Array(P.length);
    for (let i = 0; i < k; i++) {
      const x = P[i * 3] + T[0], y = P[i * 3 + 1] + T[1], z = P[i * 3 + 2] + T[2], a = N[i * 3], b = N[i * 3 + 1], c = N[i * 3 + 2]; let sx = a * 0.02, sy = b * 0.02 + 0.03, sz = c * 0.02;
      for (const [lx, ly, lz, r] of lamps) { const dx = lx - x, dy = ly - y, dz = lz - z, d2 = dx * dx + dy * dy + dz * dz + 0.01, d = Math.sqrt(d2), f = Math.max(0, (a * dx + b * dy + c * dz) / d) + 0.06, w = (r / 0.13) ** 2 * f / (d2 * d); sx += dx * w; sy += dy * w; sz += dz * w; }
      const l = Math.hypot(sx, sy, sz) || 1; D[i * 3] = sx / l; D[i * 3 + 1] = sy / l; D[i * 3 + 2] = sz / l;
    }
    p.setAttribute('_DIR', doc.createAccessor().setType('VEC3').setArray(D).setBuffer(buf));
    if (WALLS || /noren|Sell_|Paper|Mk_Ground/.test(name)) continue; const I = p.getIndices().getArray();
    for (let i = 0; i < I.length; i += 3) {
      const v = [0, 1, 2].map((q) => [P[I[i + q] * 3] + T[0], P[I[i + q] * 3 + 1] + T[1], -(P[I[i + q] * 3 + 2] + T[2])]), lo = Math.min(v[0][1], v[1][1], v[2][1]), hi = Math.max(v[0][1], v[1][1], v[2][1]); if (hi < 0.16 || lo > 1.30) continue;
      for (let e = 0; e < 3; e++) { const A = v[e], B = v[(e + 1) % 3], s = Math.ceil(Math.hypot(B[0] - A[0], B[2] - A[2]) / (C * 0.7)) || 1; for (let q = 0; q <= s; q++) mark(A[0] + (B[0] - A[0]) * q / s, A[2] + (B[2] - A[2]) * q / s); }
      const x0 = Math.min(v[0][0], v[1][0], v[2][0]), x1 = Math.max(v[0][0], v[1][0], v[2][0]), y0 = Math.min(v[0][2], v[1][2], v[2][2]), y1 = Math.max(v[0][2], v[1][2], v[2][2]), S = (p, q, x, y) => (q[0] - p[0]) * (y - p[2]) - (q[2] - p[2]) * (x - p[0]);
      if ((x1 - x0) * (y1 - y0) > 0.004) for (let x = x0; x <= x1; x += C * 0.8) for (let y = y0; y <= y1; y += C * 0.8) { const a = S(v[0], v[1], x, y), b = S(v[1], v[2], x, y), c = S(v[2], v[0], x, y); if ((a >= 0 && b >= 0 && c >= 0) || (a <= 0 && b <= 0 && c <= 0)) mark(x, y); }
    }
  }
}
if (!WALLS) {
const F = new Float32Array(GW * GH).fill(9); for (let j = 0; j < GH; j++) for (let i = 0; i < GW; i++) { const x = X0 + (i + 0.5) * C, y = Z0 + (j + 0.5) * C; if (solid[j * GW + i] || Math.abs(x) > 1.72 || y < 0.10 || y > 15.8) F[j * GW + i] = 0; }
const relax = (i, j, a, b, w) => { const x = i + a, y = j + b; if (x >= 0 && y >= 0 && x < GW && y < GH) F[j * GW + i] = Math.min(F[j * GW + i], F[y * GW + x] + w); }, R2 = Math.SQRT2;
for (let j = 0; j < GH; j++) for (let i = 0; i < GW; i++) { relax(i, j, -1, 0, 1); relax(i, j, 0, -1, 1); relax(i, j, -1, -1, R2); relax(i, j, 1, -1, R2); } for (let j = GH - 1; j >= 0; j--) for (let i = GW - 1; i >= 0; i--) { relax(i, j, 1, 0, 1); relax(i, j, 0, 1, 1); relax(i, j, 1, 1, R2); relax(i, j, -1, 1, R2); }
fs.mkdirSync('public/assets/market', { recursive: true }); fs.writeFileSync('public/assets/market/floor.bin', Uint8Array.from(F, (v) => Math.min(255, Math.round(v * C * 100))));
for (let j = GH - 1; j > 0; j -= 10) console.log(Array.from({ length: GW >> 2 }, (_, i) => (F[j * GW + i * 4] > 4.5 ? '.' : F[j * GW + i * 4] > 0 ? ':' : '#')).join(''));
}
// ---- smaller
await doc.transform(dedup(), prune({ keepAttributes: true, keepExtras: true, keepLeaves: true }), textureCompress({ encoder: sharp, targetFormat: 'webp', quality: 84, resize: [512, 512] }), reorder({ encoder: MeshoptEncoder }), quantize({ quantizePosition: 14, quantizeNormal: 8, quantizeTexcoord: 12, quantizeColor: 8, quantizeGeneric: 8, quantizationVolume: 'mesh', pattern: /.*/ }));
doc.createExtension(EXTMeshoptCompression).setRequired(true).setEncoderOptions({ method: EXTMeshoptCompression.EncoderMethod.QUANTIZE });
await io.write(OUT, doc); console.log(OUT, (fs.statSync(OUT).size / 1e6).toFixed(1), 'MB'); if (WALLS) process.exit(0);
// ---- the scans: colour; and relief in two channels with roughness in the third
const S = 'assets_src/market/tex1k', O = 'public/assets/market';
for (const n of ['dark_wooden_planks', 'weathered_planks', 'weathered_brown_planks', 'raw_plank_wall', 'clay_plaster', 'dirt_floor', 'rock_boulder_dry', 'hessian_230', 'rough_linen', 'bamboo_wall_02']) {
  await sharp(`${S}/${n}/diff.jpg`).webp({ quality: 82 }).toFile(`${O}/${n}_c.webp`); const nor = await sharp(`${S}/${n}/nor.jpg`).removeAlpha().raw().toBuffer({ resolveWithObject: true }), rg = await sharp(`${S}/${n}/rough.jpg`).resize(nor.info.width, nor.info.height).greyscale().raw().toBuffer(), q = nor.data; for (let i = 0; i < rg.length; i++) q[i * 3 + 2] = rg[i];
  await sharp(q, { raw: { width: nor.info.width, height: nor.info.height, channels: 3 } }).webp({ quality: 86, smartSubsample: true }).toFile(`${O}/${n}_n.webp`);
}
for (const n of ['noren_flour', 'noren_eggs', 'noren_fruit', 'noren_tea', 'noren_far']) await sharp(`${S}/${n}.png`).webp({ quality: 88 }).toFile(`${O}/${n}.webp`);
