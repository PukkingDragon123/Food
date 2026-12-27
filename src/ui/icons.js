/** Which rendered picture (public/assets/ui/i_*.webp) stands for a step or an ingredient. */
export const url = (name) => `/assets/ui/${name}.webp`;
export const icon = (name) => url(/^(dish|g)_/.test(name) ? name : 'i_' + name);

export const INGREDIENT = {
  Butter: 'butter', Eggs: 'egg', Flour: 'flour', Sugar: 'sugar', Cocoa: 'cocoa', Strawberry: 'strawpowder', ChocoChips: 'choco', Almonds: 'almond', ShiroAn: 'bowl', Anko: 'anko', Lemon: 'lemon', CreamCheese: 'cheese',
  KuroGoma: 'choco', CreamJug: 'jug', Cherries: 'cherry', FreshStrawberries: 'strawberry', FreshBlueberries: 'blueberry', FreshMuscat: 'muscat', FreshMango: 'mango', HoneyJar: 'honey',
};
/** One picture per phase of play, with a few that differ by recipe. */
const PHASE = {
  recipe: 'basket', gather: 'basket', unpack: 'basket', cream: 'butter', egg: 'egg', flour: 'flour', knead: 'bowl', roll: 'pin', cut: 'cutter', shape: 'pin', almonds: 'almond', decorate: 'choco', bake: 'tray', plate: 'plate', photo: 'plate', eat: 'plate',
  scoop: 'spoon', divide: 'scale', halve: 'knife', hollow: 'spoon', mix: 'whiskicon', fill: 'piping', chill: 'jug', choux: 'pan', pipe: 'piping', craquelin: 'pin', whip: 'whiskicon', line: 'tin', berries: 'strawberry', honey: 'dipper', batter: 'spatula', pour: 'hexmold', trim: 'knife', unmold: 'plate', bees: 'choco', griddle: 'griddle', anko: 'anko', face: 'choco',
};
const OWN = { lemon: { fill: 'spoon' }, puff: { cut: 'knife' }, dorayaki: { sugar: 'sugar' }, tartcat: { berries: 'blueberry' }, tartgrape: { berries: 'muscat' }, tartmango: { berries: 'mango' } };
export const phaseIcon = (recipe, ph) => ['plate', 'photo', 'eat'].includes(ph) ? 'dish_' + recipe : OWN[recipe]?.[ph] || PHASE[ph] || 'bowl';

/** Finds the ingredient picture for a line on a recipe by its English name. */
export function itemIcon(en) {
  const t = en.toLowerCase(), M = [['strawberry powder', 'strawpowder'], ['strawberr', 'strawberry'], ['blueberr', 'blueberry'], ['cream cheese', 'cheese'], ['butter', 'butter'], ['egg', 'egg'], ['flour', 'flour'], ['sugar', 'sugar'], ['cocoa', 'cocoa'], ['almond', 'almond'], ['choco', 'choco'], ['lemon', 'lemon'], ['honey', 'honey'], ['cherr', 'cherry'], ['cream', 'jug'], ['milk', 'jug'], ['muscat', 'muscat'], ['grape', 'muscat'], ['mango', 'mango'], ['red bean', 'anko'], ['bean', 'bowl'], ['sesame', 'choco'], ['water', 'jug'], ['salt', 'sugar']];
  return M.find(([k]) => t.includes(k))?.[1] || 'bowl';
}
