/**
 * Printed and handwritten surfaces drawn onto canvases that texture the 3D props:
 * the fridge recipe card (on a real paper scan), the memo pad, and the kitchen scale's LCD.
 */
const INK = '#26303f', RED = '#b8483c', PENCIL = '#55504a';
let paperImg = null;
const loadPaper = () => paperImg || (paperImg = new Promise((res) => { const i = new Image(); i.onload = () => res(i); i.onerror = () => res(null); i.src = '/assets/ui/paper.jpg'; }));

function rnd(seed) { let s = seed >>> 0 || 1; return () => ((s = Math.imul(s ^ (s >>> 15), 2246822507) ^ Math.imul(s ^ (s >>> 13), 3266489909), (s ^= s >>> 16) >>> 0) / 4294967296); }

/** Handwriting: each glyph gets its own small baseline drift, tilt and pressure. */
export function hand(ctx, text, x, y, { font = 'Klee', size = 40, weight = 400, color = INK, seed = 1, jitter = 1, spacing = 0, align = 'left', alpha = 0.92, fit = 0 } = {}) {
  const r = rnd(seed);
  ctx.save();
  ctx.font = `${weight} ${size}px ${font}`;
  ctx.textBaseline = 'alphabetic';
  const glyphs = [...text];
  // a long title is written smaller, never off the paper
  if (fit) { const w = ctx.measureText(text).width; if (w > fit) { size *= fit / w; ctx.font = `${weight} ${size}px ${font}`; } }
  const widths = glyphs.map((g) => ctx.measureText(g).width + spacing);
  const total = widths.reduce((a, b) => a + b, 0);
  let cx = align === 'center' ? x - total / 2 : align === 'right' ? x - total : x;
  const drift = (r() - 0.5) * size * 0.04;
  glyphs.forEach((g, i) => {
    const dy = Math.sin(i * 0.7 + r() * 2) * size * 0.025 * jitter + drift * i * 0.05;
    const rot = (r() - 0.5) * 0.06 * jitter;
    ctx.globalAlpha = alpha * (0.86 + r() * 0.14);
    ctx.fillStyle = color;
    ctx.translate(cx, y + dy); ctx.rotate(rot);
    ctx.fillText(g, 0, 0);
    ctx.rotate(-rot); ctx.translate(-cx, -(y + dy));
    cx += widths[i];
  });
  ctx.restore();
  return total;
}

/** Pencil-ish stroke through points with a little wobble (check marks, underlines). */
export function stroke(ctx, pts, { color = RED, width = 5, seed = 3, upto = 1 } = {}) {
  const r = rnd(seed);
  ctx.save();
  ctx.strokeStyle = color; ctx.lineWidth = width; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  ctx.globalAlpha = 0.85;
  ctx.beginPath();
  const n = Math.max(2, Math.floor(pts.length * upto));
  for (let i = 0; i < n; i++) {
    const [x, y] = pts[i];
    const jx = (r() - 0.5) * width * 0.25, jy = (r() - 0.5) * width * 0.25;
    if (i === 0) ctx.moveTo(x + jx, y + jy); else ctx.lineTo(x + jx, y + jy);
  }
  ctx.stroke();
  ctx.restore();
}

function fibers(ctx, w, h, seed, a = 0.035) {
  const r = rnd(seed);
  ctx.save();
  for (let i = 0; i < 900; i++) {
    ctx.globalAlpha = a * r();
    ctx.strokeStyle = r() < 0.5 ? '#8a7a60' : '#ffffff';
    ctx.lineWidth = 0.6 + r();
    const x = r() * w, y = r() * h, l = 4 + r() * 16, t = r() * Math.PI;
    ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + Math.cos(t) * l, y + Math.sin(t) * l); ctx.stroke();
  }
  ctx.restore();
}

// ------------------------------------------------------------------ recipe card
export const RECIPE = {
  title: 'くまさんクッキー', en: 'little bear butter cookies',
  items: [['無塩バター', 'butter', '50g'], ['砂糖', 'sugar', '40g'], ['卵', 'egg', '1こ'], ['薄力粉', 'flour', '110g'], ['ココア', 'cocoa', 'ひとふり']],
  steps: [['バターと砂糖をふんわり混ぜる', 'cream butter + sugar till fluffy'], ['卵を割り入れて、よく混ぜる', 'crack in the egg, mix'],
    ['粉を入れて、さっくりまとめる', 'fold in flour, bring together'], ['こねて、のばして、型でぬく', 'knead, roll, cut'],
    ['ココア生地でお顔をつける', 'faces from cocoa dough'], ['170℃で12分', 'bake 170°C, 12 min']],
};

/** Hedgehog almond cookies: domed butter cookies, caramel almond spines, chocolate eyes (the reference photo). */
export const RECIPE_HEDGEHOG = {
  title: 'はりねずみクッキー', en: 'hedgehog almond cookies', foot: 'アーモンドは顔にささないで',
  items: [['無塩バター', 'butter', '50g'], ['砂糖', 'sugar', '40g'], ['卵', 'egg', '1こ'], ['薄力粉', 'flour', '110g'],
    ['キャラメルアーモンド', 'caramel almonds', 'ひとつかみ'], ['チョコチップ', 'choco chips', 'すこし']],
  steps: [['バターと砂糖をふんわり混ぜる', 'cream butter + sugar till fluffy'], ['卵を割り入れて、よく混ぜる', 'crack in the egg, mix'],
    ['粉を入れて、さっくりまとめる', 'fold in flour, bring together'], ['丸めてドームに、鼻をつまむ', 'round into domes, pinch a nose'],
    ['背中にアーモンドをさす', 'almond spines on the back'], ['耳と目をつけて170℃で14分', 'ears + eyes, bake 170°C 14 min']],
};
export const RECIPE_SEAL = {
  title: 'あざらしとペンギンの練り切り', en: 'seal & penguin nerikiri', foot: 'こねすぎると、べたべたになるよ',
  items: [['白あん', 'white bean paste', '150g'], ['ココア', 'cocoa (eyes)', 'ひとつまみ'], ['黒ごまペースト', 'black sesame', '少し']],
  steps: [['白あんを台にとりだす', 'scoop the paste onto the board'], ['なめらかになるまでこねる', 'knead until smooth'],
    ['25gを3つ、残りに黒ごまで3つ', 'three 25 g pieces; sesame for three more'], ['まんまるに丸める', 'roll each one round'],
    ['あざらしは口もと、ペンギンはぼうしと羽', 'pinch a muzzle; penguins get a cap and wings'], ['ココアで、ねむい目と鼻', 'cocoa paste: sleepy eyes, a nose']],
};
export const RECIPE_LEMON = {
  title: 'レモンのあざらしチーズケーキ', en: 'lemon seal cheesecake', foot: '冷やすと、しっかり固まるよ',
  items: [['レモン', 'lemon', '1こ'], ['クリームチーズ', 'cream cheese', '100g'], ['砂糖', 'sugar', '20g'], ['黒ごまペースト', 'black sesame paste', 'すこし'], ['チョコ', 'chocolate (eyes)', 'すこし']],
  steps: [['レモンをたてに半分に切る', 'halve the lemon the long way'], ['スプーンで中身をくりぬく', 'scoop out the flesh'],
    ['チーズと砂糖、果汁をまぜる', 'mix cheese, sugar and the juice'], ['レモンカップに流しこむ', 'pour into the lemon cups'],
    ['冷蔵庫で3時間', 'chill for three hours'], ['チョコの目、ごまの口もと', 'chocolate eyes, a sesame muzzle']],
};
export const RECIPE_PUFF = {
  title: 'あざらしシュークリーム', en: 'seal cream puffs', foot: '焼いている間は、扉をあけないで',
  items: [['薄力粉', 'cake flour', '30g'], ['バター', 'butter', '25g'], ['水', 'water', '60ml'], ['たまご', 'egg', '1こ'], ['生クリーム', 'fresh cream', '200ml'], ['さくらんぼ', 'cherries', '2こ']],
  steps: [['お湯とバターをわかし、粉をねる', 'boil water & butter, beat in flour'], ['たまごをまぜる', 'beat in the egg'],
    ['しぼって、クッキー生地をのせる', 'pipe; top with craquelin'], ['190度でふくらむまで焼く', 'bake until puffed'],
    ['横に切って、生クリームをホイップ', 'slice; whip the cream'], ['クリームであざらし、さくらんぼ', 'a cream seal, a cherry on top']],
};
export const RECIPE_TART = {
  title: 'いちごのくまタルト', en: 'strawberry bear tart', foot: 'へらでちょんちょん、ふわふわに', base: 'tart', kind: 'bear',
  items: [['薄力粉', 'cake flour', '120g'], ['バター', 'butter', '50g'], ['砂糖', 'sugar', '40g'], ['たまご', 'egg', '1こ'], ['生クリーム', 'fresh cream', '200ml'], ['いちご', 'strawberries', '8こ']],
  steps: [['バターと砂糖、たまご、粉でタルト生地', 'butter, sugar, egg, flour: sweet pastry'], ['うすくのばして型にしきこむ', 'roll thin, line the tin'],
    ['底に穴をあけ、180度で焼く', 'dock the base, bake at 180'], ['クリームをこんもり絞る', 'pipe a dome of cream'],
    ['いちごをぐるりと', 'strawberries all round'], ['クリームのくま、いちごの帽子', 'a cream bear, a strawberry hat']],
};
export const RECIPE_TART_CAT = {
  title: 'ブルーベリーねこタルト', en: 'blueberry cat tart', foot: 'めがねは、むらさきのクリームで', base: 'tart', kind: 'cat',
  items: [['薄力粉', 'cake flour', '120g'], ['バター', 'butter', '50g'], ['砂糖', 'sugar', '40g'], ['たまご', 'egg', '1こ'], ['生クリーム', 'fresh cream', '200ml'], ['ブルーベリー', 'blueberries', '1パック']],
  steps: [['バターと砂糖、たまご、粉でタルト生地', 'butter, sugar, egg, flour: sweet pastry'], ['うすくのばして型にしきこむ', 'roll thin, line the tin'],
    ['底に穴をあけ、180度で焼く', 'dock the base, bake at 180'], ['クリームをこんもり絞る', 'pipe a dome of cream'],
    ['ブルーベリーをぐるりと', 'blueberries all round'], ['ブルーベリークリームのねこ、めがね', 'a blueberry-cream cat, glasses']],
};
export const RECIPE_TART_GRAPE = {
  title: 'マスカットのくまタルト', en: 'muscat bear tart', foot: '花びらは、食べられるよ', base: 'tart', kind: 'grape',
  items: [['薄力粉', 'cake flour', '120g'], ['バター', 'butter', '50g'], ['砂糖', 'sugar', '40g'], ['たまご', 'egg', '1こ'], ['生クリーム', 'fresh cream', '200ml'], ['マスカット', 'shine muscat', '8つぶ']],
  steps: [['バターと砂糖、たまご、粉でタルト生地', 'butter, sugar, egg, flour: sweet pastry'], ['うすくのばして型にしきこむ', 'roll thin, line the tin'],
    ['底に穴をあけ、180度で焼く', 'dock the base, bake at 180'], ['クリームをこんもり絞る', 'pipe a dome of cream'],
    ['マスカットをふちに一列', 'one row of muscats on the rim'], ['みどりのリボン、くま、おてて', 'a green ribbon, a bear, two paws']],
};
export const RECIPE_TART_MANGO = {
  title: 'マンゴーひよこタルト', en: 'mango chick tart', foot: 'おでかけ用のボンネットつき', base: 'tart', kind: 'mango',
  items: [['薄力粉', 'cake flour', '120g'], ['バター', 'butter', '50g'], ['砂糖', 'sugar', '40g'], ['たまご', 'egg', '1こ'], ['生クリーム', 'fresh cream', '200ml'], ['マンゴー', 'ripe mango', '1こ']],
  steps: [['バターと砂糖、たまご、粉でタルト生地', 'butter, sugar, egg, flour: sweet pastry'], ['うすくのばして型にしきこむ', 'roll thin, line the tin'],
    ['底に穴をあけ、180度で焼く', 'dock the base, bake at 180'], ['クリームをこんもり絞る', 'pipe a dome of cream'],
    ['大きく切ったマンゴーを立てる', 'stand thick mango blocks round it'], ['マンゴークリームのひよこ、ボンネット', 'a mango-cream chick, in a bonnet']],
};
export const RECIPE_HONEY = {
  title: 'はちの巣ケーキ', en: 'honeycomb bee cakes', foot: 'はちは、ホワイトチョコとアーモンド',
  items: [['薄力粉', 'cake flour', '90g'], ['バター', 'butter', '50g'], ['砂糖', 'sugar', '40g'], ['たまご', 'egg', '1こ'], ['はちみつ', 'honey', '45g']],
  steps: [['バターと砂糖をすりまぜ、たまご', 'cream butter and sugar, beat in the egg'], ['はちみつをたらして泡立てる', 'drizzle in the honey, whisk pale'],
    ['粉をさっくり', 'fold in the flour'], ['はちの巣型に三分の二', 'two thirds up the honeycomb mold'], ['170度で20分', 'bake 20 min at 170'],
    ['ふちで切って、角皿にひっくり返す', 'trim level, turn out onto the square plate'], ['はちみつをかけて、はちをのせる', 'honey over, bees on top']],
};
export const RECIPES = { bear: RECIPE, hedgehog: RECIPE_HEDGEHOG, seal: RECIPE_SEAL, lemon: RECIPE_LEMON, puff: RECIPE_PUFF, tart: RECIPE_TART, tartcat: RECIPE_TART_CAT, tartgrape: RECIPE_TART_GRAPE, tartmango: RECIPE_TART_MANGO, honey: RECIPE_HONEY };

export async function drawRecipeCard(ctx, W, H, R = RECIPE) {
  const img = await loadPaper();
  ctx.fillStyle = '#f3ead8'; ctx.fillRect(0, 0, W, H);
  if (img) { ctx.globalAlpha = 0.9; ctx.drawImage(img, 0, 0, img.width, img.height, 0, 0, W, H); ctx.globalAlpha = 1; }
  fibers(ctx, W, H, 7);
  // faint ruled lines like a recipe index card
  ctx.strokeStyle = 'rgba(120,150,190,0.28)'; ctx.lineWidth = 2;
  for (let y = 300; y < H - 40; y += 62) { ctx.beginPath(); ctx.moveTo(40, y); ctx.lineTo(W - 40, y); ctx.stroke(); }
  ctx.strokeStyle = 'rgba(190,90,80,0.35)'; ctx.beginPath(); ctx.moveTo(96, 230); ctx.lineTo(96, H - 30); ctx.stroke();
  hand(ctx, R.title, W / 2, 150, { size: 92, weight: 600, align: 'center', seed: 11, fit: W * 0.76 });
  hand(ctx, R.en, W / 2, 212, { font: 'Caveat', size: 50, color: PENCIL, align: 'center', seed: 12 });
  stroke(ctx, [[W * 0.22, 236], [W * 0.5, 230], [W * 0.78, 238]], { color: RED, width: 4, seed: 4 });
  let y = 290;
  R.items.forEach(([jp, en, q], i) => {
    const js = jp.length > 6 ? 36 : 44;
    hand(ctx, jp, 120, y, { size: js, seed: 20 + i });
    const w = hand(ctx, en, 120 + js * jp.length + 18, y, { font: 'Caveat', size: 36, color: PENCIL, seed: 30 + i });
    ctx.fillStyle = 'rgba(38,48,63,0.5)';
    for (let x = 120 + js * jp.length + w + 34; x < W - 210; x += 14) ctx.fillRect(x, y - 8, 4, 4);
    hand(ctx, q, W - 70, y, { size: 44, align: 'right', seed: 40 + i });
    y += 62;
  });
  y += 30;
  const circ = '①②③④⑤⑥⑦⑧';
  R.steps.forEach(([jp, en], i) => {
    hand(ctx, circ[i], 104, y, { size: 44, color: RED, seed: 50 + i });
    hand(ctx, jp, 162, y, { size: 40, seed: 60 + i });
    hand(ctx, en, 166, y + 40, { font: 'Caveat', size: 34, color: PENCIL, seed: 70 + i });
    y += 92;
  });
  hand(ctx, R.foot || 'あまさ ひかえめでも おいしい', W - 70, H - 46, { size: 34, color: RED, align: 'right', seed: 90 });
}

// ------------------------------------------------------------------ memo pad
export function drawNotepad(ctx, W, H, { title, steps, now, done = [], progress = 1 } = {}) {
  ctx.fillStyle = '#fbf8f1'; ctx.fillRect(0, 0, W, H);
  fibers(ctx, W, H, 3, 0.03);
  ctx.strokeStyle = 'rgba(110,160,200,0.30)'; ctx.lineWidth = 1.5;
  for (let x = 24; x < W; x += 40) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, H); ctx.stroke(); }
  for (let y = 24; y < H; y += 40) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke(); }
  hand(ctx, title || 'メモ', 54, 104, { size: 58, weight: 600, seed: 5 });
  (steps || []).forEach((s, i) => {
    const y = 210 + i * 104;
    ctx.strokeStyle = INK; ctx.lineWidth = 3; ctx.globalAlpha = 0.8;
    ctx.strokeRect(54, y - 34, 36, 36); ctx.globalAlpha = 1;
    const isNow = i === now;
    hand(ctx, s[0], 112, y, { size: 42, weight: isNow ? 600 : 400, seed: 100 + i, color: i < now ? 'rgba(38,48,63,0.55)' : INK });
    if (s[1]) hand(ctx, s[1], 114, y + 40, { font: 'Caveat', size: 32, color: PENCIL, seed: 120 + i });
    if (done[i]) stroke(ctx, [[58, y - 18], [70, y - 4], [96, y - 46]], { width: 6, seed: 7 + i, upto: i === now - 1 ? progress : 1 });
    if (isNow) stroke(ctx, [[36, y - 14], [44, y - 14]], { color: RED, width: 8, seed: 9 });
  });
}

// ------------------------------------------------------------------ scale LCD
const SEG = { 0: 'abcdef', 1: 'bc', 2: 'abdeg', 3: 'abcdg', 4: 'bcfg', 5: 'acdfg', 6: 'acdefg', 7: 'abc', 8: 'abcdefg', 9: 'abcdfg', '-': 'g', ' ': '' };
function digit(ctx, ch, x, y, w, h, on, ghost) {
  const t = w * 0.17, sk = w * 0.12;
  const P = (px, py) => [x + px + (1 - py / h) * sk, y + py];
  const segs = {
    a: [[t * 0.6, 0], [w - t * 0.6, 0], [w - t * 1.4, t], [t * 1.4, t]],
    d: [[t * 1.4, h - t], [w - t * 1.4, h - t], [w - t * 0.6, h], [t * 0.6, h]],
    g: [[t * 0.9, h / 2], [t * 1.6, h / 2 - t / 2], [w - t * 1.6, h / 2 - t / 2], [w - t * 0.9, h / 2], [w - t * 1.6, h / 2 + t / 2], [t * 1.6, h / 2 + t / 2]],
    f: [[0, t * 0.6], [t, t * 1.4], [t, h / 2 - t * 0.6], [0, h / 2 - t * 0.1]],
    e: [[0, h / 2 + t * 0.1], [t, h / 2 + t * 0.6], [t, h - t * 1.4], [0, h - t * 0.6]],
    b: [[w - t, t * 1.4], [w, t * 0.6], [w, h / 2 - t * 0.1], [w - t, h / 2 - t * 0.6]],
    c: [[w - t, h / 2 + t * 0.6], [w, h / 2 + t * 0.1], [w, h - t * 0.6], [w - t, h - t * 1.4]],
  };
  const lit = SEG[ch] ?? '';
  for (const [k, poly] of Object.entries(segs)) {
    const isOn = on && lit.includes(k);
    if (!isOn && !ghost) continue;
    ctx.fillStyle = isOn ? 'rgba(24,32,26,0.92)' : 'rgba(24,32,26,0.06)';
    ctx.beginPath(); poly.forEach(([px, py], i) => { const [qx, qy] = P(px, py); if (i) ctx.lineTo(qx, qy); else ctx.moveTo(qx, qy); }); ctx.closePath(); ctx.fill();
  }
}

export function drawLCD(ctx, W, H, { on = false, grams = 0, unit = 'g', blink = false } = {}) {
  const g = ctx.createLinearGradient(0, 0, 0, H);
  if (on) { g.addColorStop(0, '#b4bca2'); g.addColorStop(1, '#9ea78b'); } else { g.addColorStop(0, '#5b6153'); g.addColorStop(1, '#4b5045'); }
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  const txt = on ? (blink ? '8888' : String(Math.max(-999, Math.min(9999, Math.round(grams)))).padStart(4, ' ')) : '    ';
  const dw = W * 0.15, dh = H * 0.62, x0 = W * 0.1, y0 = H * 0.19;
  [...txt].forEach((ch, i) => digit(ctx, ch, x0 + i * dw * 1.28, y0, dw, dh, on, true));
  if (on) {
    ctx.fillStyle = 'rgba(24,32,26,0.85)'; ctx.font = `600 ${H * 0.28}px ZenMaru`; ctx.fillText(unit, W * 0.86, H * 0.78);
    ctx.font = `500 ${H * 0.12}px ZenMaru`; ctx.fillText('▲0', W * 0.06, H * 0.16);
  }
  // glass sheen
  const s = ctx.createLinearGradient(0, 0, W, H);
  s.addColorStop(0, 'rgba(255,255,255,0.10)'); s.addColorStop(0.45, 'rgba(255,255,255,0.0)');
  ctx.fillStyle = s; ctx.fillRect(0, 0, W, H);
}
