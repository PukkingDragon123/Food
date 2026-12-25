// Mesh budget pass for the Blender exports: node tools/optimize_glb.mjs public/assets/models/apartment.glb [...]
// Dense meshes are simplified with meshoptimizer under a tight geometric error (a fraction of a millimetre on
// kitchen-sized props), so silhouettes, pressed details and UV/colour seams stay; flat areas lose their
// redundant triangles. Nodes, names, extras and materials are untouched. Run after every Blender build.
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { dedup, prune, weldPrimitive, simplifyPrimitive } from '@gltf-transform/functions';
import { MeshoptSimplifier } from 'meshoptimizer';
import sharp from 'sharp';

const BUDGET = 7000;          // triangles a primitive may keep untouched
const ERROR = 0.0009;         // max deviation, relative to the primitive's size

const DENSITY = +(process.env.DENSITY || 1500);   // texels per metre: what a 1080p screen shows from about a metre away

/** Size every texture by the object it is on: metres covered by one UV unit times DENSITY, rounded up to a power of two. */
async function fitTextures(doc) {
  const need = new Map(), a = [0, 0, 0], b = [0, 0, 0], c = [0, 0, 0], ua = [0, 0], ub = [0, 0], uc = [0, 0];
  for (const node of doc.getRoot().listNodes()) {
    const mesh = node.getMesh(); if (!mesh) continue;
    const w = node.getWorldScale(), sc = Math.cbrt(Math.abs(w[0] * w[1] * w[2]));
    for (const p of mesh.listPrimitives()) {
      const P = p.getAttribute('POSITION'), U = p.getAttribute('TEXCOORD_0'), I = p.getIndices(), m = p.getMaterial(); if (!U || !m) continue;
      const n = I ? I.getCount() : P.getCount(), step = Math.max(1, Math.floor(n / 3 / 4000)) * 3, dens = [];
      for (let i = 0; i + 2 < n; i += step) {
        const [i0, i1, i2] = [0, 1, 2].map((k) => (I ? I.getScalar(i + k) : i + k));
        P.getElement(i0, a); P.getElement(i1, b); P.getElement(i2, c); U.getElement(i0, ua); U.getElement(i1, ub); U.getElement(i2, uc);
        const e = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], f = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
        const A = Math.hypot(e[1] * f[2] - e[2] * f[1], e[2] * f[0] - e[0] * f[2], e[0] * f[1] - e[1] * f[0]), T = Math.abs((ub[0] - ua[0]) * (uc[1] - ua[1]) - (ub[1] - ua[1]) * (uc[0] - ua[0]));
        if (T > 1e-9 && A > 1e-12) dens.push([Math.sqrt(A / T) * sc, A]);
      }
      if (!dens.length) continue;
      dens.sort((x, y) => x[0] - y[0]); const tot = dens.reduce((q, d) => q + d[1], 0); let acc = 0, mpu = dens.at(-1)[0];
      for (const d of dens) { acc += d[1]; if (acc > tot * 0.8) { mpu = d[0]; break; } }      // most of the surface, not one stretched sliver
      const xf = m.getBaseColorTextureInfo()?.getExtension?.('KHR_texture_transform')?.getScale?.() || [1, 1];
      for (const t of [m.getBaseColorTexture(), m.getNormalTexture(), m.getMetallicRoughnessTexture(), m.getOcclusionTexture(), m.getEmissiveTexture()])
        if (t) need.set(t, Math.max(need.get(t) || 0, mpu / Math.max(xf[0], 1e-3) * DENSITY));
    }
  }
  const before = {}, after = {}; let mb0 = 0, mb1 = 0;
  for (const t of doc.getRoot().listTextures()) {
    const [w, h] = t.getSize() || [0, 0]; if (!w) continue;
    const want = need.get(t), side = Math.max(w, h); mb0 += w * h; before[side] = (before[side] || 0) + 1;
    let to = side; if (want && side >= 1024) while (to > 256 && to / 2 >= want) to /= 2;
    if (to < side) { t.setImage(new Uint8Array(await sharp(Buffer.from(t.getImage())).resize(Math.round((w * to) / side), Math.round((h * to) / side), { kernel: 'lanczos3' }).webp({ quality: 92, smartSubsample: true }).toBuffer())).setMimeType('image/webp'); }
    mb1 += (w * h * to * to) / (side * side); after[to] = (after[to] || 0) + 1;
  }
  console.log('  textures', JSON.stringify(before), '->', JSON.stringify(after), `${Math.round((mb0 * 5.33) / 1e6)} -> ${Math.round((mb1 * 5.33) / 1e6)} MB on the GPU`);
}

const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);
await MeshoptSimplifier.ready;

const tris = (p) => (p.getIndices() ? p.getIndices().getCount() : p.getAttribute('POSITION').getCount()) / 3;

for (const file of process.argv.slice(2)) {
  const doc = await io.read(file);
  if (file.includes('dressing')) await doc.transform(dedup(), prune({ keepExtras: true, keepLeaves: true }));   // the same scan placed several times shares one mesh and one set of maps
  let before = 0, after = 0;
  const seen = new Set();
  for (const mesh of doc.getRoot().listMeshes()) {
    for (const prim of mesh.listPrimitives()) {
      if (seen.has(prim) || prim.getMode() !== 4) continue;
      seen.add(prim);
      const n = tris(prim);
      before += n;
      if (n > BUDGET) {
        weldPrimitive(prim);
        simplifyPrimitive(prim, { simplifier: MeshoptSimplifier, ratio: Math.max(0.15, BUDGET / n), error: ERROR, lockBorder: true });
        const m = tris(prim);
        if (m < n * 0.95) console.log(`  ${mesh.getName().padEnd(28)} ${n} -> ${m}`);
      }
      after += tris(prim);
    }
  }
  await fitTextures(doc);
  await io.write(file, doc);
  console.log(`${file}: ${before} -> ${after} triangles`);
}
