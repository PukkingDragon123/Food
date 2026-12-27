// Interface pictures: assets_src/ui/out/*.png (rendered in Blender) -> public/assets/ui/*.webp at the size they are shown.
//   node tools/ui/pack.mjs [name ...]
import sharp from 'sharp';
import { readdirSync, mkdirSync } from 'node:fs';
import { basename } from 'node:path';
const SLICE = { plate: 156, hint: 88, hint_cocoa: 88 };          // in pixels of the full-size render
const SRC = 'assets_src/ui/out/', OUT = 'public/assets/ui/', K = { log: 1, bar: 0.9, ck_bear_raw: 0.5, ck_bear_half: 0.5, ck_bear_done: 0.5, ck_bunny_raw: 0.5, ck_bunny_half: 0.5, ck_bunny_done: 0.5, ck_cat_raw: 0.5, ck_cat_half: 0.5, ck_cat_done: 0.5, title: 0.72, board: 1, board_r: 1, note: 0.85, peg: 0.7, line: 0.9, bed_maple: 1, bed_walnut: 1, card: 0.75, plate: 0.75, hint: 0.75, hint_cocoa: 0.75, dial: 0.87, dial_good: 0.87, dial_best: 0.87, dial_bad: 0.87, chip: 0.62, chip_now: 0.72, chip_done: 0.62, chip_honey: 0.72, paw: 0.7, coin: 0.45, star: 0.5, star_off: 0.5, seal: 0.4, back: 0.5, chip_ink: 0.8 };
const only = process.argv.slice(2); mkdirSync(OUT, { recursive: true }); let sum = 0, n = 0;
// a soft shadow that still has some grey left where the picture ends would draw the picture's own rectangle: take that floor away
async function clean(file) {
  const { data: d, info: { width: w, height: h } } = await sharp(file).ensureAlpha().raw().toBuffer({ resolveWithObject: true }); const e = [];
  for (let x = 0; x < w; x++) e.push(d[x * 4 + 3], d[((h - 1) * w + x) * 4 + 3]); for (let y = 0; y < h; y++) e.push(d[y * w * 4 + 3], d[(y * w + w - 1) * 4 + 3]);
  e.sort((a, b) => a - b); const m = e[Math.floor(e.length * 0.97)]; if (m > 0 && m < 120) for (let i = 3; i < d.length; i += 4) d[i] = Math.max(0, (d[i] - m) / (255 - m) * 255);
  // panels are stretched from nine pieces: their middle strips are made perfectly even first, so no joint can show
  const s = SLICE[basename(file, '.png')]; if (s) {
    const f = 28, sm = (t) => { t = Math.min(1, Math.max(0, t)); return t * t * (3 - 2 * t); }, wx = (x) => sm((x - (s - f)) / f) * sm((w - s + f - x) / f), wy = (y) => sm((y - (s - f)) / f) * sm((h - s + f - y) / f);
    for (let y = 0; y < h; y++) for (let c = 0; c < 4; c++) { let m = 0, k = 0; for (let x = s; x < w - s; x++) { m += d[(y * w + x) * 4 + c]; k++; } m /= k; for (let x = 0; x < w; x++) { const i = (y * w + x) * 4 + c, t = wx(x); if (t) d[i] = d[i] * (1 - t) + m * t; } }
    for (let x = 0; x < w; x++) for (let c = 0; c < 4; c++) { let m = 0, k = 0; for (let y = s; y < h - s; y++) { m += d[(y * w + x) * 4 + c]; k++; } m /= k; for (let y = 0; y < h; y++) { const i = (y * w + x) * 4 + c, t = wy(y); if (t) d[i] = d[i] * (1 - t) + m * t; } }
  }
  return sharp(d, { raw: { width: w, height: h, channels: 4 } });
}
// moving pictures: every frame side by side in one strip, NAME_00 NAME_01 ... -> NAME.webp
for (const [strip, size] of [['run', 256], ['roll', 208]]) {
  const fr = readdirSync(SRC).filter((f) => new RegExp(`^${strip}_\\d\\d\\.png$`).test(f)).sort(); if (!fr.length || (only.length && !only.includes(strip))) continue;
  const parts = await Promise.all(fr.map(async (f, i) => ({ input: await (await clean(SRC + f)).resize(size, size).png().toBuffer(), left: i * size, top: 0 })));
  const r = await sharp({ create: { width: size * fr.length, height: size, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } }).composite(parts).webp({ quality: 88, alphaQuality: 92, effort: 5 }).toFile(OUT + strip + '.webp'); sum += r.size; n++;
}
for (const f of readdirSync(SRC)) {
  const name = f.replace('.png', ''); if (/^(run|roll)_\d\d$/.test(name)) continue; if (!f.endsWith('.png') || (only.length && !only.includes(name))) continue;
  const im = await clean(SRC + f), { width } = await im.metadata(), k = K[name] ?? (name.startsWith('w_') ? 0.7 : /^(p|dough|slab|bake|butter|yolk|whip|lemon|choux|honey)_/.test(name) ? 0.64 : name.startsWith('g_') ? 0.42 : name.startsWith('i_') ? 0.6 : name.startsWith('cloud') ? 1 : 0.8);
  const r = await im.resize(Math.round(width * k)).webp({ quality: 90, alphaQuality: 92, effort: 5 }).toFile(OUT + name + '.webp'); sum += r.size; n++;
}
console.log(n, 'pictures', (sum / 1024 | 0) + ' KB');
