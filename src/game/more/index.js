/** Recipes brought from somewhere else: everything about them that has to be known before they are cooked. The cooking itself is loaded when it is needed. */
const paste = () => import('./paste.js'), pan = () => import('./pan.js'), bake = () => import('./bake.js'), cloud = () => import('./cloud.js');
const A = ['recipe', 'gather', 'unpack'], Z = ['plate', 'photo', 'eat'];
export const MORE = {
  mochi: {
    code: paste, name: 'Moon Bunny Mochi', by: 'usu', flow: ['pound', 'pull', 'round', 'ears', 'face'], note: { pound: 1, pull: 2, round: 2, ears: 3, face: 4 }, skill: 'wagashi', soft: true, pin: [0, 4],
    needs: { fridge: ['Anko'], pantry: ['Rice'], line: 'The box of hot rice. Mind, it sticks to everything.', fline: 'Only the dark bean paste.' }, props: ['Usu', 'Kine'],
    card: { title: 'moon bunny mochi', foot: 'if it sticks, you were too slow. - Usu', items: [['sticky rice', '1 box'], ['bean paste', '3 balls'], ['red beans', '2 per face']], steps: ['hot rice into the mortar', 'pound it. keep the rhythm. do not apologise', 'pull off three, roll them round', 'pull up the ears. both. not one', 'two beans. now it can see you'] },
    bite: 'It pulls. It keeps pulling. It is still pulling.',
    first: ['Hm.', 'You hit it properly. It shows.'],
  },
  toffee: {
    code: pan, name: 'Honeycomb Toffee', by: 'kuma', flow: ['amber', 'foam', 'pourout', 'combs', 'sugarbees'], note: { amber: 1, foam: 2, pourout: 3, combs: 4, sugarbees: 5 }, skill: 'honey_cakes', pin: [1, 4],
    needs: { fridge: [], pantry: ['Sugar', 'HoneyJar', 'Soda'], line: 'Sugar, honey, and the little tin of soda.' }, props: [],
    card: { title: 'honeycomb toffee', foot: 'mind your fingers. it is very hot. sorry. - Kuma', items: [['sugar', '200 g'], ['honey', '3 spoons'], ['baking soda', '1 spoon. one']], steps: ['sugar and honey in the pan, until amber', 'soda in. stir fast. it will climb', 'pour it out. do not touch it', 'press out the combs', 'a bee on each. it is their honey'] },
    bite: 'Crack. Then it is only honey and air.',
    first: ['It crunches, and then it is gone.', 'It tastes like the inside of a hive, if a hive was kind.'],
  },
  banana: {
    code: pan, name: 'Choco Banana Monkey', by: 'saru', flow: ['melt', 'peel', 'stick', 'dip', 'sprinkle', 'monkey'], note: { melt: 1, peel: 2, stick: 2, dip: 3, sprinkle: 4, monkey: 5 }, skill: 'chilled_desserts', soft: true, pin: [2, 4],
    needs: { fridge: [], pantry: ['Bananas', 'ChocoChips', 'Sprinkles'], line: 'Bananas, chocolate, and the jar of colours.' }, props: [],
    card: { title: 'choco banana monkey', foot: 'tell NOBODY. (tell everybody) - Saru', items: [['bananas', '2'], ['chocolate', 'too much'], ['colours', 'all of them']], steps: ['melt the chocolate. slowly', 'peel. a stick goes in the bottom', 'down into the chocolate, and turn', 'colours, before it sets', 'a face! it must have a face!'] },
    bite: 'Cold snap, warm summer. He was right about the stick.',
    first: ['Hahaha! It has a face!', 'I ate the face first. It was delicious.'],
  },
  shield: {
    code: bake, base: 'bear', name: 'Shield Shortbread', by: 'osric', flow: ['cream', 'egg', 'flour', 'knead', 'roll', 'cut', 'stamp', 'bake'], note: { cream: 1, egg: 1, flour: 1, knead: 2, roll: 2, cut: 3, stamp: 4, bake: 5 }, skill: 'cutout_cookies', cutter: { shape: 'shield', en: 'shield', jp: '' }, pin: [0, 5],
    needs: { fridge: ['Butter', 'Eggs'], pantry: ['Flour', 'Sugar'], line: 'Flour and sugar. Plain. It is a soldier of a biscuit.', fline: 'Butter and eggs.' }, props: ['Stamp'],
    card: { title: 'shield shortbread', foot: 'for the road. they do not break. much.', items: [['butter', '100 g'], ['sugar', '50 g'], ['egg', '1'], ['flour', '200 g']], steps: ['butter, sugar, egg, flour', 'rest it, roll it', 'cut shields', 'press the lion in the middle. straight', 'bake until gold at the edges'] },
    bite: 'Butter. Salt. One very small lion.',
    first: ['It broke clean in two.', 'The lion went first.'],
  },
  claude: {
    code: bake, base: 'bear', name: 'Little Claude Cookies', by: 'claude', flow: ['cream', 'egg', 'flour', 'colour', 'knead', 'roll', 'cut', 'eyes', 'bake'], note: { cream: 1, egg: 1, flour: 1, colour: 2, knead: 3, roll: 3, cut: 3, eyes: 4, bake: 5 }, skill: 'cutout_cookies', cutter: { shape: 'clawd', en: 'a little Claude', jp: '' }, pin: [1, 5],
    needs: { fridge: ['Butter', 'Eggs'], pantry: ['Flour', 'Sugar', 'SquashTin', 'KuroGoma'], line: 'Flour, sugar, the pumpkin flour. And black sesame, for eyes.', fline: 'Butter and eggs.' }, props: [],
    card: { title: 'little claude cookies', foot: '// tested. the small ones ate the tests.', items: [['butter', '100 g'], ['sugar', '50 g'], ['egg', '1'], ['flour', '200 g'], ['pumpkin flour', '2 spoons'], ['black sesame', '2 dots each']], steps: ['make a plain dough', 'pumpkin flour, until it is the right orange', 'roll, and cut them out', 'two eyes. level. it matters', 'bake. they come out warm'] },
    bite: 'Pumpkin, and a little ginger. It was nice to meet you.',
    first: ['It looked at me. I looked at it.', 'I think it said thank you.'],
  },
  moss: {
    code: paste, name: 'Moss Stones', by: 'iwao', flow: ['grey', 'pull', 'round', 'moss'], note: { grey: 1, pull: 2, round: 3, moss: 4 }, skill: 'wagashi', soft: true, pin: [2, 5],
    needs: { fridge: ['ShiroAn'], pantry: ['KuroGoma', 'MatchaTin'], line: 'The black sesame, and the tin of matcha.', fline: 'White bean paste. Middle shelf.' }, props: ['Sieve'],
    card: { title: 'moss stones', foot: 'slowly.', items: [['white bean paste', '5 stones'], ['black sesame', 'a grey amount'], ['matcha', 'like rain']], steps: ['paste and sesame, until it is stone', 'pull off five. not the same. stones are not the same', 'roll them, not too round', 'matcha from above. let it grow'] },
    bite: 'Quiet. Nutty. Like licking a good rock, but allowed.',
    first: ['It tastes like after rain.', 'I thought it would be hard. It was not hard at all.'],
  },
  tide: {
    code: pan, name: 'Tide Pool Jelly', by: 'nagi', flow: ['sea', 'glasses', 'fish', 'cold'], note: { sea: 1, glasses: 2, fish: 3, cold: 4 }, skill: 'chilled_desserts', soft: true, pin: [0, 6],
    needs: { fridge: [], pantry: ['Agar', 'BlueSyrup', 'Sugar'], line: 'Agar, sugar, and the bottle of blue.' }, props: ['Glass'],
    card: { title: 'tide pool jelly', foot: 'serve cold. do not let it out.', items: [['water', '1 pan'], ['agar', '1 spoon'], ['blue', 'until it is deep'], ['small fish', '3 each']], steps: ['agar in the water. stir until it is clear', 'blue. pour it in two glasses, slowly', 'the fish go in before it sets', 'somewhere cold, for three hours'] },
    first: ['There is somebody in it.', 'It wobbled. Then it was the sea.'],
  },
  cloud: {
    code: cloud, name: 'Clouds With Eyes', by: 'angel', flow: ['whip', 'clouds', 'eyes', 'cold'], note: { whip: 1, clouds: 2, eyes: 3, cold: 4 }, skill: 'chilled_desserts', soft: true, pin: [1, 6],
    needs: { fridge: ['CreamJug'], pantry: ['Sugar', 'ChocoChips'], line: 'Sugar and chocolate. The rest is mostly air.', fline: 'The cream. Cold.' }, props: [],
    card: { title: 'clouds with eyes', foot: 'be not afraid. it is only cream.', items: [['cream', '200 g'], ['sugar', 'a little light'], ['eyes', 'many']], steps: ['whip until it stands up by itself', 'four clouds. they know their shape', 'eyes. more. more than that', 'freeze them. now they see everything'] },
    bite: 'Gone. It was here, and then it was weather.',
    first: ['It saw me coming.', 'Like eating weather.'],
  },
  pyramid: {
    code: paste, name: 'Pyramid Date Cakes', by: 'anubis', flow: ['dates', 'press', 'sand'], note: { dates: 1, press: 3, sand: 4 }, skill: 'wagashi', soft: true, pin: [2, 6],
    needs: { fridge: [], pantry: ['Dates', 'GoldTin'], line: 'The dates, and his small gold tin.' }, props: ['Usu', 'Kine', 'PyrMold', 'Sieve'],
    card: { title: 'pyramid date cakes', foot: 'four thousand years old. still good.', items: [['dates', '9'], ['walnuts', '2'], ['gold sand', 'not too much. no. too much']], steps: ['dates and nuts in the mortar. pound', 'a ball of it in the mould', 'press it flat. turn it over. lift', 'gold sand from above, like noon'] },
    bite: 'Sticky, dark, four thousand years old. Two weeks at most.',
    first: ['Sweet, all the way to the middle.', 'It was heavier than it looked. Good.'],
  },
  marble: {
    code: bake, name: 'Marble Cake', by: 'medusa', flow: ['cream', 'egg', 'batter', 'pour', 'swirl', 'bake', 'slice'], note: { cream: 1, egg: 1, batter: 1, pour: 2, swirl: 3, bake: 4, slice: 5 }, skill: 'honey_cakes', soft: true, pin: [0, 7],
    needs: { fridge: ['Butter', 'Eggs'], pantry: ['Flour', 'Sugar', 'Cocoa'], line: 'Flour, sugar, cocoa.', fline: 'Butter and eggs.' }, props: ['LoafTin'],
    card: { title: 'marble cake', foot: 'the only stone I make on purpose.', items: [['butter', '100 g'], ['sugar', '50 g'], ['egg', '1'], ['flour', '90 g'], ['cocoa', 'for the dark half']], steps: ['a plain batter', 'half in the tin. cocoa in the rest, and that on top', 'one skewer. swirl it. then stop', 'bake. do not stare at it', 'slice it. no two are the same'] },
    bite: 'The chocolate side and the other side. No side wins.',
    first: ['Every slice is a different stone.', 'Soft. She will like that.'],
  },
};
const fill = (M) => { const n = M.note; for (const p of A) n[p] = 0; for (const p of Z) n[p] = M.card.steps.length; return M; };
for (const M of Object.values(MORE)) fill(M);
export const moreCard = (M) => ({ title: M.card.title, en: M.card.title, foot: M.card.foot, base: M.base, items: M.card.items.map(([en, q]) => ['', en, q]), steps: M.card.steps.map((t) => ['', t]) });
export const moreFlow = (M) => [...A, ...M.flow, ...Z];
export const moreNeeds = (M) => ({ extra: [], ...M.needs, line: [M.needs.line, ''], fline: [M.needs.fline || '', ''] });
/** shelf places (Blender x, y, z, turn) for what the pantry does not have yet */
export const SHELF = { Rice: [0.215, 1.79, 0.918, 92], Soda: [0.215, 2.02, 0.918, 90], Bananas: [0.21, 1.90, 0.918, 90], Sprinkles: [0.215, 1.66, 0.918, 90], SquashTin: [0.215, 2.02, 0.918, 90], MatchaTin: [0.215, 2.00, 0.918, 90], Agar: [0.215, 1.98, 0.918, 90], BlueSyrup: [0.215, 1.66, 0.918, 90], Dates: [0.215, 1.78, 0.918, 90], GoldTin: [0.215, 1.97, 0.918, 90] };
export const TABLE = { Rice: [1.27, 1.43, 4], Soda: [1.70, 1.50, 180], Bananas: [1.23, 1.44, 12], Sprinkles: [1.48, 1.54, 0], SquashTin: [1.20, 1.38, 184], MatchaTin: [1.29, 1.44, 176], Agar: [1.24, 1.46, 180], BlueSyrup: [1.60, 1.52, 180], Dates: [1.28, 1.43, 20], GoldTin: [1.64, 1.50, 180] };
export const MORE_LABEL = { Rice: 'hot sticky rice', Soda: 'baking soda', Bananas: 'bananas', Sprinkles: 'hundreds and thousands', SquashTin: 'pumpkin flour', MatchaTin: 'matcha', Agar: 'agar', BlueSyrup: 'the blue', Dates: 'dates and walnuts', GoldTin: 'gold sand' };
/** where the tools wait on the counter */
export const COUNTER = { Usu: [0.62, 2.84, 0.85, 20], Kine: [0.86, 2.66, 0.884, 60], PyrMold: [0.80, 2.90, 0.85, 12], Stamp: [1.62, 2.86, 0.85, 0], Sieve: [1.62, 2.66, 0.870, -20], LoafTin: [0.66, 2.86, 0.85, 12], Glass: [1.70, 2.72, 0.85, 0] };
