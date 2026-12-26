// Interface pictures: assets_src/ui/out/*.png (rendered in Blender) -> public/assets/ui/*.webp at the size they are shown.
//   node tools/ui/pack.mjs [name ...]
import sharp from 'sharp';
import { readdirSync, mkdirSync } from 'node:fs';
const SRC = 'assets_src/ui/out/', OUT = 'public/assets/ui/', K = { title: 0.6, board: 0.75, card: 0.75, speech: 0.75, speech_tail: 0.75, hint: 0.75, hint_cocoa: 0.75, dial: 0.87, dial_good: 0.87, dial_best: 0.87, dial_bad: 0.87, chip: 0.62, chip_now: 0.72, chip_done: 0.62, chip_honey: 0.72, paw: 0.6, coin: 0.6 };
const only = process.argv.slice(2); mkdirSync(OUT, { recursive: true }); let sum = 0, n = 0;
// a soft shadow that still has some grey left where the picture ends would draw the picture's own rectangle: take that floor away
async function clean(file) {
  const { data: d, info: { width: w, height: h } } = await sharp(file).ensureAlpha().raw().toBuffer({ resolveWithObject: true }); const e = [];
  for (let x = 0; x < w; x++) e.push(d[x * 4 + 3], d[((h - 1) * w + x) * 4 + 3]); for (let y = 0; y < h; y++) e.push(d[y * w * 4 + 3], d[(y * w + w - 1) * 4 + 3]);
  e.sort((a, b) => a - b); const m = e[Math.floor(e.length * 0.97)]; if (m > 0 && m < 120) for (let i = 3; i < d.length; i += 4) d[i] = Math.max(0, (d[i] - m) / (255 - m) * 255);
  return sharp(d, { raw: { width: w, height: h, channels: 4 } });
}
for (const f of readdirSync(SRC)) {
  const name = f.replace('.png', ''); if (!f.endsWith('.png') || (only.length && !only.includes(name))) continue;
  const im = await clean(SRC + f), { width } = await im.metadata(), k = K[name] ?? (name.startsWith('w_') ? 0.7 : name.startsWith('i_') ? 0.6 : name.startsWith('cloud') ? 1 : 0.8);
  const r = await im.resize(Math.round(width * k)).webp({ quality: 90, alphaQuality: 92, effort: 5 }).toFile(OUT + name + '.webp'); sum += r.size; n++;
}
console.log(n, 'pictures', (sum / 1024 | 0) + ' KB');
