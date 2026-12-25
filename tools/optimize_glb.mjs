// Mesh budget pass for the Blender exports: node tools/optimize_glb.mjs public/assets/models/apartment.glb [...]
// Dense meshes are simplified with meshoptimizer under a tight geometric error (a fraction of a millimetre on
// kitchen-sized props), so silhouettes, pressed details and UV/colour seams stay; flat areas lose their
// redundant triangles. Nodes, names, extras and materials are untouched. Run after every Blender build.
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { dedup, prune, weldPrimitive, simplifyPrimitive } from '@gltf-transform/functions';
import { MeshoptSimplifier } from 'meshoptimizer';

const BUDGET = 7000;          // triangles a primitive may keep untouched
const ERROR = 0.0009;         // max deviation, relative to the primitive's size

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
  await io.write(file, doc);
  console.log(`${file}: ${before} -> ${after} triangles`);
}
