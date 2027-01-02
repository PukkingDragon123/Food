/** Recipe data, and the kitchen scale's liquid-crystal figures. */
import { MORE, moreCard } from './more/index.js';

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
export const RECIPE_DORAYAKI = {
  title: 'どら焼き', en: 'dorayaki', foot: '泡がひらいたら、返すとき',
  items: [['薄力粉', 'cake flour', '60g'], ['砂糖', 'sugar', '40g'], ['たまご', 'egg', '1こ'], ['はちみつ', 'honey', '15g'], ['つぶあん', 'sweet red bean paste', '60g'], ['チョコ', 'chocolate', '少し']],
  steps: [['砂糖とたまごを泡立てる', 'whisk the sugar and the egg'], ['はちみつを少し', 'a little honey, for the brown'], ['粉をさっくり', 'fold in the flour'],
    ['鉄板に一杯ずつ。泡がひらいたら返す', 'a ladle each. flip when the bubbles stay open'], ['つぶあんをのせてはさむ', 'bean paste between two'], ['チョコで顔をかく', 'give it a face in chocolate']],
};
export const RECIPE_DIRT = {
  title: 'jelly worm dirt cup', en: 'jelly worm dirt cup', foot: 'for birthdays. - R.',
  items: [['ration biscuits', 'ration biscuits', '1 tin'], ['cocoa', 'cocoa', 'a dusting'], ['fresh cream', 'fresh cream', '200ml'], ['sour jelly worms', 'sour jelly worms', '1 pack']],
  steps: [['', 'wind the tin open with its key'], ['', 'pound the biscuits to dirt. mind the corners'], ['', 'cocoa, until it looks like a garden'], ['', 'whip the cream stiff'],
    ['', 'a mug: dirt, cream, dirt, cream, dirt'], ['', 'jelly worms on top. all five']],
};
export const RECIPES = { ...Object.fromEntries(Object.entries(MORE).map(([id, M]) => [id, moreCard(M)])), dirt: RECIPE_DIRT, bear: RECIPE, hedgehog: RECIPE_HEDGEHOG, seal: RECIPE_SEAL, lemon: RECIPE_LEMON, puff: RECIPE_PUFF, tart: RECIPE_TART, tartcat: RECIPE_TART_CAT, tartgrape: RECIPE_TART_GRAPE, tartmango: RECIPE_TART_MANGO, honey: RECIPE_HONEY, dorayaki: RECIPE_DORAYAKI };

export const NAMES = { ...Object.fromEntries(Object.entries(MORE).map(([id, M]) => [id, M.name])), dirt: 'Jelly Worm Dirt Cup', bear: 'Little Bear Cookies', hedgehog: 'Hedgehog Cookies', seal: 'Seal Nerikiri', lemon: 'Lemon Seal Cake', puff: 'Seal Cream Puffs', tart: 'Strawberry Bear', tartcat: 'Blueberry Cat', tartgrape: 'Muscat Bear', tartmango: 'Mango Chick', honey: 'Honeycomb Bees', dorayaki: 'Dorayaki' };
const QTY = { 'すこし': 'a little', '少し': 'a little', 'ひとふり': 'a dusting', 'ひとつまみ': 'a pinch', 'ひとつかみ': 'a handful', '1パック': '1 punnet' };
/** A recipe as the board shows it: playful name, amounts anyone can read. */
export const boardOf = (id) => { const R = RECIPES[id]; return { ...R, name: NAMES[id], items: R.items.map(([jp, en, q]) => [jp, en, QTY[q] || q.replace(/^(\d+)(こ|つぶ|個)$/, 'x$1')]) }; };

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
    ctx.fillStyle = 'rgba(24,32,26,0.85)'; ctx.font = `600 ${H * 0.28}px Sign`; ctx.fillText(unit, W * 0.86, H * 0.78);
    ctx.font = `500 ${H * 0.12}px Sign`; ctx.fillText('▲0', W * 0.06, H * 0.16);
  }
  // glass sheen
  const s = ctx.createLinearGradient(0, 0, W, H);
  s.addColorStop(0, 'rgba(255,255,255,0.10)'); s.addColorStop(0.45, 'rgba(255,255,255,0.0)');
  ctx.fillStyle = s; ctx.fillRect(0, 0, W, H);
}
