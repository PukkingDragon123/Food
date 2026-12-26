/** Everything Daifuku can be given: what it is, what it costs, and how it sits on him.
 *  fit: s size (one number or [x,y,z]), p where, r turn (radians); ear: how far his ears fold away; cap: [height, slope, reach] of the hair pressed flat underneath.
 *  Units and frame: src/world/raccoon.js (he is 1.15 tall, +z is his front). */
export const SLOTS = [['hat', 'Hats', '帽子'], ['eyes', 'Glasses', 'めがね'], ['neck', 'Neck', '首もと'], ['apron', 'Aprons', '前かけ'], ['snack', 'Snacks', 'おやつ'], ['coat', 'Fur', '毛並み']];
export const START = { hat: 'band', eyes: '', neck: '', apron: 'indigo', snack: 'dorayaki', coat: 'chestnut' };

export const WEAR = [
  { id: 'band', slot: 'hat', name: 'Festival headband', jp: 'ねじり鉢巻き', price: 0, band: 0xa2362a, line: 'My father twisted this one.' },
  { id: 'bandblue', slot: 'hat', name: 'Indigo headband', jp: '藍の鉢巻き', price: 180, band: 0x2c4a86, line: 'For serious days. I have not had one yet.' },
  { id: 'bandgreen', slot: 'hat', name: 'Matcha headband', jp: '抹茶の鉢巻き', price: 180, band: 0x5c7a3a, line: 'It does not taste of matcha. I checked.' },
  { id: 'chef', slot: 'hat', name: "Baker's hat", jp: 'パン屋の帽子', price: 700, src: 'chef', cloth: 0xf1ebdd, fit: { s: [0.50, 0.40, 0.50], p: [0, 1.085, 0.0], r: [-0.06, 0, 0.05] }, ear: 0.45, cap: [1.107, 0, 0.22], line: 'Now I look like I made all this.' },
  { id: 'beanie', slot: 'hat', name: 'Ribbed beanie', jp: 'ニット帽', price: 520, src: 'beanie', tint: 0xd98a5a, fit: { s: [0.66, 0.46, 0.60], p: [0, 0.965, 0.0], r: [-0.12, 0, 0] }, ear: 1.25, cap: [1.077, -0.16, 0.5], matte: 1, line: 'Warm ears. Finally.' },
  { id: 'beret', slot: 'hat', name: "Newsboy cap", jp: 'キャスケット', price: 640, src: 'beret', fit: { s: [0.64, 0.50, 0.62], p: [0, 0.992, -0.01], r: [-0.10, 0, 0.06] }, ear: 1.1, cap: [1.107, -0.1, 0.5], matte: 1, line: 'I feel like writing a poem about soup.' },
  { id: 'sunhat', slot: 'hat', name: 'Bucket hat', jp: 'バケットハット', price: 580, src: 'sunhat', fit: { s: [0.86, 0.74, 0.80], p: [0, 0.995, 0.0], r: [-0.10, 0, 0] }, ear: 1.2, cap: [1.097, -0.1, 0.5], matte: 1, line: 'Holds rain. Also popcorn.' },
  { id: 'kasa', slot: 'hat', name: 'Straw rain hat', jp: '菅笠', price: 900, src: 'kasa', fit: { s: [0.98, 0.72, 0.94], p: [0, 0.90, 0.0], r: [-0.06, 0, 0] }, ear: 1.1, cap: [1.122, 0, 0.5], matte: 1, line: 'For walking in the rain to buy buns.' },
  { id: 'frog', slot: 'hat', name: 'Crochet frog', jp: 'かえるの帽子', price: 1200, src: 'frog', fit: { s: [0.70, 0.62, 0.66], p: [0, 0.785, 0.02], r: [-0.06, 0, 0] }, ear: 1.25, cap: [1.097, -0.1, 0.5], matte: 1, line: 'He and I have an understanding.' },
  { id: 'party', slot: 'hat', name: 'Party hat', jp: 'パーティー帽', price: 260, src: 'party', fit: { s: [0.30, 0.34, 0.30], p: [0.03, 1.150, 0.02], r: [-0.08, 0, -0.16] }, ear: 0, cap: [1.172, 0, 0.11], line: 'It is always somebody’s birthday.' },
  { id: 'tophat', slot: 'hat', name: 'Silk top hat', jp: 'シルクハット', price: 1400, src: 'tophat', fit: { s: [0.40, 0.44, 0.40], p: [-0.03, 1.135, 0.02], r: [-0.10, 0, 0.17] }, ear: 0.2, cap: [1.162, 0, 0.17], line: 'Good evening. Cake?' },
  { id: 'witch', slot: 'hat', name: "Witch's hat", jp: '魔女の帽子', price: 1100, src: 'witch', cloth: 0x3a2a4e, fit: { s: [0.96, 0.92, 0.90], p: [0, 0.965, -0.02], r: [-0.10, 0, 0] }, ear: 1.15, cap: [1.112, -0.1, 0.5], line: 'I turned a pumpkin into a pie. Same thing.' },
  { id: 'santa', slot: 'hat', name: 'Winter hat', jp: '冬の赤い帽子', price: 800, src: 'santa', fit: { s: [0.84, 0.62, 0.80], p: [0.10, 0.955, 0.0], r: [-0.08, 0, 0] }, ear: 1.2, cap: [1.097, -0.1, 0.5], matte: 1, tint: 0xfff0dc, line: 'I bring presents to myself.' },
  { id: 'crown', slot: 'hat', name: 'Small crown', jp: '小さな冠', price: 3000, src: 'crown', fit: { s: [0.31, 0.31, 0.31], p: [0.0, 1.156, 0.01], r: [-0.08, 0, -0.10] }, ear: 0, cap: [1.172, 0, 0.15], line: 'About time.' },

  { id: 'reading', slot: 'eyes', name: 'Reading glasses', jp: '老眼鏡', price: 450, src: 'round', wire: 0xb98a3c, lens: [0xf4f8ff, 0.16], line: 'So that is what the labels say.' },
  { id: 'amber', slot: 'eyes', name: 'Amber glasses', jp: '琥珀のめがね', price: 620, src: 'round', wire: 0xb98a3c, lens: [0xd9862a, 0.88], line: 'Everything looks baked.' },
  { id: 'rose', slot: 'eyes', name: 'Rose glasses', jp: '薔薇色のめがね', price: 620, src: 'round', wire: 0xc58a72, lens: [0xc8506a, 0.86], line: 'Business is excellent.' },
  { id: 'dark', slot: 'eyes', name: 'Dark glasses', jp: '黒めがね', price: 780, src: 'round', wire: 0x15110f, lens: [0x0a0c10, 0.96], line: 'Nobody can tell I am asleep.' },

  { id: 'bow', slot: 'neck', name: 'Bow tie', jp: '蝶ネクタイ', price: 420, src: 'bowtie', fit: { s: 0.25, p: [0, 0.728, 0.232], r: [0, 0, 0] }, line: 'Formal. For formal cakes.' },
  { id: 'bowblue', slot: 'neck', name: 'Navy bow tie', jp: '紺の蝶ネクタイ', price: 420, src: 'bowtie', tint: 0x3b5aa0, grey: 1, fit: { s: 0.25, p: [0, 0.728, 0.232], r: [0, 0, 0] }, line: 'Matches my apron. Everything I own matches my apron.' },
  { id: 'bell', slot: 'neck', name: 'Cord and bell', jp: '鈴と組みひも', price: 650, part: 'bell', col: 0xa82e24, line: 'Now you will hear me near your fridge.' },
  { id: 'scarf', slot: 'neck', name: 'Red wool scarf', jp: '赤いマフラー', price: 560, part: 'scarf', col: 0x93301f, line: 'My neck has always been a rumour.' },
  { id: 'scarfgreen', slot: 'neck', name: 'Moss wool scarf', jp: '苔色のマフラー', price: 560, part: 'scarf', col: 0x5d6e3c, line: 'Knitted by a customer. Paid in buns.' },

  { id: 'indigo', slot: 'apron', name: 'Indigo apron', jp: '藍染め前かけ', price: 0, col: 0x263a66, line: 'Washed two hundred times.' },
  { id: 'gingham', slot: 'apron', name: 'Gingham apron', jp: 'ギンガム', price: 380, map: '/assets/wear/fab_gingham.webp', rep: 3.2, line: 'Picnic all year.' },
  { id: 'picnic', slot: 'apron', name: 'Red check apron', jp: '赤いチェック', price: 420, map: '/assets/wear/fab_picnic.webp', rep: 3.4, line: 'Hides jam.' },
  { id: 'leaf', slot: 'apron', name: 'Green check apron', jp: '緑のチェック', price: 420, map: '/assets/wear/fab_leaf.webp', rep: 3.4, line: 'Hides matcha.' },
  { id: 'linen', slot: 'apron', name: 'Linen apron', jp: 'リネン', price: 480, map: '/assets/wear/fab_linen.webp', rep: 2.6, line: 'Hides nothing. I am an honest man.' },
  { id: 'teddy', slot: 'apron', name: 'Fleece check apron', jp: 'もこもこチェック', price: 540, map: '/assets/wear/fab_teddy.webp', rep: 2.2, line: 'I am now fluffy on both sides.' },
  { id: 'tulips', slot: 'apron', name: 'Tulip print apron', jp: 'チューリップ', price: 620, map: '/assets/decor/paper_tulip.webp', rep: 5.0, line: 'From the same roll as the wallpaper.' },
  { id: 'peonies', slot: 'apron', name: 'Peony print apron', jp: '牡丹', price: 620, map: '/assets/decor/paper_peony.webp', rep: 4.4, line: 'My grandmother had this curtain.' },
  { id: 'marigolds', slot: 'apron', name: 'Marigold print apron', jp: 'マリーゴールド', price: 620, map: '/assets/decor/paper_marigold.webp', rep: 3.4, line: 'Very distinguished. Very washable.' },

  { id: 'dorayaki', slot: 'snack', name: 'Dorayaki', jp: 'どら焼き', price: 0, line: 'The classic.' },
  { id: 'onigiri', slot: 'snack', name: 'Rice ball', jp: 'おにぎり', price: 150, src: 'onigiri', grip: 0.012, fit: { s: 0.235, p: [0, 0.035, 0.02], r: [1.05, 0, 0] }, line: 'Plum inside. Do not tell me which side.' },
  { id: 'taiyaki', slot: 'snack', name: 'Taiyaki ice', jp: 'たい焼きアイス', price: 320, src: 'taiyaki', grip: 0.046, fit: { s: 0.135, p: [0, 0.03, 0.02], r: [-0.12, 0, 0] }, line: 'A fish that holds ice cream. Progress.' },
  { id: 'donut', slot: 'snack', name: 'Sprinkle doughnut', jp: 'ドーナツ', price: 220, src: 'donut', fit: { s: 0.235, p: [0, 0.005, 0.0], r: [1.12, 0, 0] }, line: 'The hole is free.' },
  { id: 'shortcake', slot: 'snack', name: 'Slice of cake', jp: 'ケーキ', price: 380, src: 'shortcake', grip: 0.030, fit: { s: 0.165, p: [0, 0.03, 0.03], r: [0.12, 0.5, 0] }, line: 'One slice. That is what I tell people.' },
  { id: 'sundae', slot: 'snack', name: 'Parfait', jp: 'パフェ', price: 480, src: 'sundae', grip: 0.050, fit: { s: 0.215, p: [0, 0.05, 0.02], r: [0, 0, 0] }, line: 'Both hands, please. I am working.' },
  { id: 'cone', slot: 'snack', name: 'Strawberry soft serve', jp: 'いちごソフト', price: 260, src: 'cone', grip: 0.050, fit: { s: 0.135, p: [0, 0.05, 0.02], r: [-0.08, 0, 0] }, line: 'It melts, so I have to hurry. Shame.' },

  // fur: [back, belly, mask, white, paws, ears]
  { id: 'chestnut', slot: 'coat', name: 'His own grey', jp: 'いつもの毛色', price: 0, pal: [0x8a7a6b, 0xc4b59d, 0x4a352a, 0xf6eee0, 0x3a2e29, 0xd49584], line: 'Me.' },
  { id: 'cinnamon', slot: 'coat', name: 'Cinnamon', jp: 'シナモン', price: 900, pal: [0xb0703f, 0xdcae7c, 0x54281a, 0xfbeeda, 0x3f2219, 0xe09a7e], line: 'Do I smell like a bun? I hope I do.' },
  { id: 'cocoa', slot: 'coat', name: 'Cocoa', jp: 'ココア', price: 900, pal: [0x5a4034, 0x96745c, 0x2a1a16, 0xe8d5bd, 0x261915, 0xb87a68], line: 'Seventy per cent.' },
  { id: 'milk', slot: 'coat', name: 'Milk', jp: 'ミルク', price: 1200, pal: [0xe2d6c4, 0xf4ebdc, 0x9b8069, 0xfffaf0, 0x8d7766, 0xeeb0a2], line: 'Please do not sneeze flour near me.' },
  { id: 'ink', slot: 'coat', name: 'Ink', jp: '墨', price: 1200, pal: [0x4c5058, 0x8d9096, 0x1d1f26, 0xeceae4, 0x1c1d22, 0xb58a8c], line: 'Very hard to see at night. Useful.' },
];
export const wearOf = (id) => WEAR.find((w) => w.id === id);
