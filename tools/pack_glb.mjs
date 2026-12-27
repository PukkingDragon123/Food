// makes a model small without changing how it looks: joined doubles, small numbers, meshopt.   node tools/pack_glb.mjs [--float] public/assets/models/basket.glb [...]
// --float: places stay as written (for shapes the game bends itself, or takes without their node)
import { NodeIO } from '@gltf-transform/core'; import { ALL_EXTENSIONS, EXTMeshoptCompression } from '@gltf-transform/extensions'; import { dedup, prune, weld, quantize, reorder } from '@gltf-transform/functions'; import { MeshoptEncoder, MeshoptDecoder } from 'meshoptimizer'; import fs from 'fs';
await MeshoptEncoder.ready; await MeshoptDecoder.ready; const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder, 'meshopt.decoder': MeshoptDecoder });
const FLOAT = process.argv.includes('--float');
for (const f of process.argv.slice(2).filter((a) => a[0] !== '-')) {
  const a = fs.statSync(f).size, doc = await io.read(f); await doc.transform(dedup(), prune({ keepAttributes: true, keepLeaves: true }), weld(), quantize({ ...(FLOAT ? { pattern: /^(NORMAL|TEXCOORD|COLOR)/ } : {}), quantizePosition: 14, quantizeNormal: 10, quantizeTexcoord: 14, quantizeColor: 8, quantizationVolume: 'mesh' }), reorder({ encoder: MeshoptEncoder }));
  doc.createExtension(EXTMeshoptCompression).setRequired(true).setEncoderOptions({ method: FLOAT ? EXTMeshoptCompression.EncoderMethod.QUANTIZE : EXTMeshoptCompression.EncoderMethod.FILTER }); await io.write(f, doc); console.log(f, Math.round(a / 1024), '->', Math.round(fs.statSync(f).size / 1024), 'KB');
}
