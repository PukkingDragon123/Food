// Look at the goo without a browser:  node tools/ui/goo_look.mjs out.png [kinds]   four stages of each, stirred or poured
import sharp from 'sharp';
globalThis.window = { devicePixelRatio: 1, innerHeight: 1080 }; globalThis.document = { createElement: () => ({ style: {}, getContext: () => ({ createImageData: (w, h) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }), putImageData() {} }) }) }; globalThis.Image = class {};
const { Goo } = await import('../../src/ui/goo.js'), kinds = (process.argv[3] || 'cream,butter,egg,batter,dough,lemon').split(','), P = [0, 0.35, 0.7, 1], S = 230, tiles = []; let n = 0; const t0 = performance.now();
for (const [y, k] of kinds.entries()) for (const [x, p] of P.entries()) {
  const pour = /honey|powder|anko|milk|water/.test(k), g = new Goo(k, pour);
  if (pour) for (let t = 0; t < p * 3; t += 1 / 60) { const a = t * 11, r = 0.10 + 0.12 * Math.sin(t * 1.7); g.amount += 0.0055; g.pour(Math.cos(a) * r + 0.12 * Math.sin(t * 2.3), Math.sin(a) * r + 0.1 * Math.cos(t * 1.9), 0.0019); g.update(1 / 60); n++; }
  else for (let t = 0; t < 2.6; t += 1 / 60) { g.set(p * Math.min(1, t / 1.4)); const a = t * 6.5 + 0.5 * Math.sin(t * 3.1), r = 0.44 + 0.17 * Math.sin(t * 4.3) + 0.07 * Math.sin(t * 9.7); g.tool(Math.cos(a) * r, Math.sin(a) * r, t < 2.45, 1 / 60); g.update(1 / 60); n++; }
  tiles.push({ input: await sharp(Buffer.from(g.im.data), { raw: { width: g.im.width, height: g.im.height, channels: 4 } }).resize(S, S, { kernel: 'cubic' }).png().toBuffer(), left: 8 + x * (S + 8), top: 8 + y * (S + 8) });
}
console.log(((performance.now() - t0) / n).toFixed(2), 'ms a step'); await sharp({ create: { width: 8 + 4 * (S + 8), height: 8 + kinds.length * (S + 8), channels: 4, background: '#c98f52' } }).composite(tiles).png().toFile(process.argv[2]);
