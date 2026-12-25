// Closed solids become one-sided: node tools/solid_sides.mjs [--dry] file.glb [...]
// Blender exports everything double-sided. On a closed object the inner faces are never seen, but with multisampling
// they win stray samples along every silhouette and draw it as a bright dotted line. A mesh counts as solid when every
// edge is shared by two faces running opposite ways and each separate piece encloses a positive volume; anything open
// (cloth, leaves, paper, film) keeps both sides. Only flags in the JSON chunk change, geometry and textures are copied.
import { readFileSync, writeFileSync } from 'node:fs';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { MeshoptDecoder } from 'meshoptimizer';

await MeshoptDecoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder });
const dry = process.argv.includes('--dry');

function solid(mesh) {
  const ids = new Map(), pos = [], tris = [], v = [0, 0, 0];
  let lo = Infinity, hi = -Infinity;
  for (const p of mesh.listPrimitives()) { const P = p.getAttribute('POSITION'); for (let i = 0; i < P.getCount(); i++) { P.getElement(i, v); lo = Math.min(lo, ...v); hi = Math.max(hi, ...v); } }
  const q = 4e5 / Math.max(hi - lo, 1e-6);
  for (const p of mesh.listPrimitives()) {
    if (p.getMode() !== 4) return { why: 'mode' };
    const P = p.getAttribute('POSITION'), I = p.getIndices(), map = [];
    for (let i = 0; i < P.getCount(); i++) {
      P.getElement(i, v);
      const k = v.map((x) => Math.round(x * q)).join();
      let id = ids.get(k); if (id === undefined) { ids.set(k, id = pos.length); pos.push([...v]); }
      map.push(id);
    }
    const n = I ? I.getCount() : P.getCount();
    for (let i = 0; i + 2 < n; i += 3) {
      const t = [0, 1, 2].map((k) => map[I ? I.getScalar(i + k) : i + k]);
      if (t[0] !== t[1] && t[1] !== t[2] && t[0] !== t[2]) tris.push(t);
    }
  }
  const N = pos.length, edge = new Map(), up = pos.map((_, i) => i);
  const root = (i) => { while (up[i] !== i) i = up[i] = up[up[i]]; return i; };
  for (const [a, b, c] of tris) {
    for (const [i, j] of [[a, b], [b, c], [c, a]]) { const k = i < j ? i * N + j : j * N + i; edge.set(k, (edge.get(k) || 0) + (i < j ? 1 : -1)); }
    up[root(a)] = root(b); up[root(b)] = root(c);
  }
  let open = 0; for (const s of edge.values()) if (s) open++;
  if (open) return { why: 'open', open: open / edge.size };
  const vol = new Map();
  for (const [a, b, c] of tris) {
    const [A, B, C] = [pos[a], pos[b], pos[c]], r = root(a);
    vol.set(r, (vol.get(r) || 0) + A[0] * (B[1] * C[2] - B[2] * C[1]) - A[1] * (B[0] * C[2] - B[2] * C[0]) + A[2] * (B[0] * C[1] - B[1] * C[0]));
  }
  for (const x of vol.values()) if (!(x > 0)) return { why: 'inside out' };
  return { ok: true };
}

for (const file of process.argv.slice(2).filter((f) => !f.startsWith('--'))) {
  const doc = await io.read(file), verdict = doc.getRoot().listMeshes().map(solid);
  const buf = readFileSync(file), len = buf.readUInt32LE(12), json = JSON.parse(buf.subarray(20, 20 + len).toString('utf8')), rest = buf.subarray(20 + len);
  if (json.meshes.length !== verdict.length) throw new Error(file + ': mesh lists differ');
  const users = new Map();
  json.meshes.forEach((m, i) => m.primitives.forEach((p) => { if (p.material !== undefined) (users.get(p.material) || users.set(p.material, []).get(p.material)).push([p, !!verdict[i].ok]); }));
  for (const [mi, list] of users) {
    const mat = json.materials[mi];
    if (!mat.doubleSided || mat.alphaMode === 'BLEND' || mat.alphaMode === 'MASK' || !list.some(([, ok]) => ok)) continue;
    if (list.every(([, ok]) => ok)) { delete mat.doubleSided; continue; }
    const one = { ...mat }; delete one.doubleSided;
    const at = json.materials.push(one) - 1;
    for (const [p, ok] of list) if (ok) p.material = at;
  }
  const n = verdict.filter((r) => r.ok).length, near = json.meshes.map((m, i) => [m.name, verdict[i]]).filter(([, r]) => !r.ok).sort((a, b) => (a[1].open || 0) - (b[1].open || 0));
  console.log(`${file}: ${n}/${verdict.length} solid; not: ` + near.map(([m, r]) => `${m} ${r.open ? (r.open * 100).toFixed(1) + '%' : r.why}`).join(', ').slice(0, +process.env.LIST || 700));
  if (dry) continue;
  let text = Buffer.from(JSON.stringify(json), 'utf8'); text = Buffer.concat([text, Buffer.alloc((4 - text.length % 4) % 4, 0x20)]);
  const head = Buffer.alloc(20); head.writeUInt32LE(0x46546c67, 0); head.writeUInt32LE(2, 4); head.writeUInt32LE(20 + text.length + rest.length, 8); head.writeUInt32LE(text.length, 12); head.writeUInt32LE(0x4e4f534a, 16);
  writeFileSync(file, Buffer.concat([head, text, rest]));
}
