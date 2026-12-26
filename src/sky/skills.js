/** The skill sky: what you can learn, by doing it. need(d) -> [so far, wanted], read straight from the profile. */
const st = (k) => (d) => d.stats[k] || 0, dish = (k) => (d) => d.dishes?.[k] || 0;
const S = (id, name, jp, line, at, model, parent, count, want, yen, perk) => ({ id, name, jp, line, at, model, parent, need: (d) => [Math.min(want, count(d)), want], yen, perk });
const any = (d) => Object.values(d.dishes || {}).reduce((a, b) => a + b, 0), kinds = (d) => Object.keys(d.dishes || {}).length, tarts = (d) => ['tart', 'tartcat', 'tartgrape', 'tartmango'].reduce((a, k) => a + dish(k)(d), 0);

// model: 'dish:<file>' is a finished dish, anything else is a kitchen prop
export const SKILLS = [
  S('first', 'First crumbs', 'はじめの一皿', 'Finish any recipe, start to last bite.', [0, 0], 'dish:bear', null, any, 1, 200),
  S('egg', 'Good egg', 'たまご係', 'Crack an egg into a bowl. Any bowl.', [-4.1, 1.7], 'Eggs', 'first', st('eggs_cracked'), 1, 100),
  S('eggs', 'Clean break', 'きれいに、パカッ', 'Crack 3 eggs right on the honey.', [-6.7, 3.6], 'KuroGoma', 'egg', st('eggs_perfect'), 3, 300, 'The honey on the egg dial gets wider'),
  S('floor', 'Table omelette', '落としもの', 'Drop an egg. We have all been there.', [-8.1, 0.9], 'Butter', 'egg', st('eggs_dropped'), 1, 50),
  S('whisk', 'Whisk it', 'まぜまぜ', 'Whisk or fold 3 bowls to the end.', [-3.0, 4.5], 'Whisk', 'egg', st('whisked'), 3, 150),
  S('round', 'Round and round', 'ぐるぐる名人', 'Follow the honey perfectly 3 times.', [-5.3, 6.8], 'Bowl', 'whisk', st('whisk_perfect'), 3, 300, 'The honey arc you follow gets wider'),
  S('cut', 'Cookie cutter', '型ぬき', 'Cut out 6 biscuits.', [0.4, 3.2], 'CutterBear', 'first', st('cookies_cut'), 6, 150),
  S('spiky', 'Spiky friends', 'はりねずみ', 'Bake the hedgehog cookies.', [-0.5, 6.6], 'dish:hedgehog', 'cut', dish('hedgehog'), 1, 300),
  S('tart', 'Berry good', 'いちごのタルト', 'Finish a strawberry bear tart.', [4.2, 1.6], 'dish:tart', 'first', dish('tart'), 1, 300),
  S('cat', 'Cat in a hat', 'ねこタルト', 'Finish a blueberry cat tart.', [7.8, 0.6], 'dish:tartcat', 'tart', dish('tartcat'), 1, 300),
  S('grape', 'Green bear', 'マスカット', 'Finish a muscat bear tart.', [8.2, 3.6], 'dish:tartgrape', 'tart', dish('tartgrape'), 1, 300),
  S('mango', 'Sunny chick', 'ひよこタルト', 'Finish a mango chick tart.', [6.4, 5.8], 'dish:tartmango', 'tart', dish('tartmango'), 1, 300),
  S('puff', 'Puffed up', 'ふくらんだ', 'Get cream puffs to rise and fill them.', [3.3, 4.7], 'dish:puff', 'cut', dish('puff'), 1, 400),
  S('bees', 'Busy bees', 'はちみつ', 'Bake the honeycomb bee cakes.', [-2.6, 8.9], 'dish:honey', 'spiky', dish('honey'), 1, 400),
  S('seal', 'Softest seal', 'もちもち', 'Shape seals from sweet bean paste.', [1.6, 8.7], 'dish:seal', 'spiky', dish('seal'), 1, 400),
  S('lemon', 'Cool as a seal', 'ひんやり', 'Chill a lemon seal cheesecake.', [4.9, 8.6], 'dish:lemon', 'puff', dish('lemon'), 1, 400),
  S('coal', 'Charcoal artist', '炭の芸術', 'Burn a whole tray. On purpose, surely.', [-8.0, 6.2], 'Cocoa', 'eggs', (d) => d.stats.oops_burnt || 0, 1, 50),
  S('stars', 'Three stars', '三ツ星', 'Earn three stars, three times.', [-5.4, 10.6], 'Cherries', 'round', st('three_stars'), 3, 500, 'Every dish pays 10% more'),
  S('tartist', 'Tart artist', 'タルト職人', 'Finish 5 tarts of any kind.', [8.6, 8.4], 'TartTin', 'mango', tarts, 5, 500),
  S('heaven', 'Kitchen heaven', 'おかしの天国', 'Finish all ten recipes.', [0, 12.3], 'FreshStrawberries', 'seal', kinds, 10, 2000),
];
export const claimed = (d, id) => !!d.unlocked['sky_' + id];
/** locked: the bubble below it has not been popped · open: working on it · ready: pop it! · done */
export function stateOf(d, s) { if (claimed(d, s.id)) return 'done'; if (s.parent && !claimed(d, s.parent)) return 'locked'; const [a, b] = s.need(d); return a >= b ? 'ready' : 'open'; }
export const ready = (d) => SKILLS.filter((s) => stateOf(d, s) === 'ready').length;
export const has = (d, id) => claimed(d, id);
