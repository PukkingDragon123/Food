// Swap named textures inside a .glb for new pictures, leaving the geometry alone.
//   node tools/swap_textures.mjs model.glb name=picture.png [name=picture.png ...]
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import sharp from 'sharp';
const [file, ...pairs] = process.argv.slice(2), io = new NodeIO().registerExtensions(ALL_EXTENSIONS), doc = await io.read(file);
for (const p of pairs) {
  const [name, src] = p.split('='), tex = doc.getRoot().listTextures().filter((t) => t.getName() === name);
  if (!tex.length) { console.error('no texture called', name); process.exitCode = 1; continue; }
  const [w, h] = tex[0].getSize(), buf = await sharp(src).removeAlpha().resize(Math.max(w, 1024), null, { withoutEnlargement: true }).webp({ quality: 88 }).toBuffer();
  for (const t of tex) t.setImage(new Uint8Array(buf)).setMimeType('image/webp');
  console.log(name, `${w}x${h}`, '->', (buf.length / 1024 | 0) + ' KB');
}
await io.write(file, doc);
