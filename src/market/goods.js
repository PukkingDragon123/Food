/** What the market sells, who sells it, and which dish cannot be made without it. One basket is enough for three. */
export const GOODS = {
  azuki: { name: 'red beans', pay: 300, by: 'rabbit' }, shiroan: { name: 'white beans', pay: 350, by: 'rabbit' }, almonds: { name: 'almonds', pay: 300, by: 'rabbit' },
  honey: { name: 'honey', pay: 400, by: 'bear' }, cream: { name: 'cream', by: 'bear', no: ['The cream is for tomorrow. I promised the cow.', 'Not the cream. She would hear about it.'] },
  mango: { name: 'mangoes', pay: 500, by: 'monkey' }, strawberries: { name: 'strawberries', pay: 400, by: 'monkey' }, lemon: { name: 'lemons', pay: 300, by: 'monkey' }, muscat: { name: 'muscat grapes', pay: 500, by: 'monkey' }, cherries: { name: 'cherries', pay: 400, by: 'monkey' }, blueberries: { name: 'blueberries', pay: 400, by: 'monkey' },
};
export const FOR = { dorayaki: 'azuki', seal: 'shiroan', hedgehog: 'almonds', honey: 'honey', lemon: 'lemon', puff: 'cherries', tart: 'strawberries', tartcat: 'blueberries', tartgrape: 'muscat', tartmango: 'mango' };
export const BASKET = 3;

/** The pantry in numbers. Flour, eggs, sugar and butter are always in the house. */
export class Stock {
  constructor(game) {
    this.game = game; const d = game.profile.data;
    if (!d.stock) { const old = d.introDone && Object.keys(d.stats || {}).length; d.stock = Object.fromEntries(Object.keys(GOODS).map((k) => [k, old && GOODS[k].pay ? 1 : 0])); d.stock.azuki = BASKET; }       // he left you three dishes' worth of red beans
  }
  get s() { return this.game.profile.data.stock; }
  /** what this dish is still waiting for, or null */
  missing(dish) { const g = FOR[dish]; return g && !(this.s[g] > 0) && !this.free ? g : null; }
  get free() { return this.game.demo || this.game.test; }
  put(g, n = BASKET) { this.s[g] = (this.s[g] || 0) + n; this.game.profile.store(); }
  used(dish) { const g = FOR[dish]; if (g && !this.free) { this.s[g] = Math.max(0, (this.s[g] || 0) - 1); this.game.profile.store(); } }
}

/** What the three of them say. Short, and never quite what you would expect of a shop. */
export const TALK = {
  rabbit: {
    first: ['Usu. Beans, flour, no discounts.', 'I pounded rice for the moon. The moon still owes me.'], again: ['You again. Good. Stand up straight.', 'Beans. You want beans. Everyone wants beans.', 'My ear? A door. The door lost.', 'The moon behind me? He is still pounding. Look. No breaks.', 'Do not look for a moon outside. There was no room up there. He moved in with me.'],
    look: { azuki: 'Red beans. Boil them until they stop arguing.', shiroan: 'White beans. Quiet ones. They turn into seals, I hear.', almonds: 'Almonds. Hard outside. Like me. Do not ask about inside.' },
    buy: ['Good beans. Do not waste them.', 'Hm. You chose well. I will deny saying it.', 'Paid in full. The moon could learn.'], poor: ['Your pockets are quiet.', 'Come back when you jingle.'], no: ['Put it back gently. They bruise. No. They do not. Put it back gently.', 'Fine. More for the pigeons.'], voice: 0.72,
  },
  bear: {
    first: ['Oh! A customer. Hello. Sorry. Welcome.', 'I am Kuma. The bees gave me everything. I asked nicely.'], again: ['You came back. That is so kind.', 'Please mind the step. I did not, once.', 'The bees say hello. I think it was hello.', 'I had a wall there once. They had other plans.', 'It is late up there too. Someone always leaves one lamp on. I wave.'], bee: ['She likes you. She does not like everyone.', 'Hold still. She is only reading you.', 'That one is the manager.'],
    look: { honey: 'Honey, from the hill. It took the bees all summer. It took me one evening.', cream: 'Ah. That one.' },
    buy: ['Thank you. I will tell them it went to a good home.', 'Oh, thank you. Careful, it is heavier than it looks. Like me.'], poor: ['Oh. It is a little more than that. I am so sorry.', 'I would give it to you, but the bees keep accounts.'], no: ['That is quite all right. It was nice to hold it, no?', 'Of course. Take your time. Honey does.'], voice: 0.46,
  },
  monkey: {
    first: ['My friend! My best friend! What is your name?', 'Saru. Fruit from everywhere, and some from further.'], again: ['For you? A special price. The same price. But special.', 'Touch nothing. Touch everything. It is a feeling.', 'I kept these for you. I keep all of them for you.', 'The jungle? I did not plant it. We are roommates.', 'I threw a mango up there once. Somebody kept it. Good arm, good customer.'],
    look: { mango: 'A mango. It crossed two seas and one century to meet you.', strawberries: 'Strawberries. Counted. He told me to count them.', lemon: 'Lemons. Smile first, then bite.', muscat: 'Muscat. An emperor asked for these. I said: get in line.', cherries: 'Cherries. In pairs. They get lonely.', blueberries: 'Blueberries. Small, but they gossip.' },
    buy: ['Sold! You are robbing me. Come again.', 'A pleasure. For me, mostly.', 'Excellent eye. Both of them.'], poor: ['Ah. Your purse is on a diet.', 'So close! Bring a few more coins, best friend.'], no: ['No? No. Yes? ...No. I respect it.', 'It will dream of you.'], voice: 1.25,
  },
};
/** the shops nobody opens yet, and the gate; knock and see */
export const SHUT = [
  { sign: 'teahouse', at: [1.64, 8.25, 1.2], size: [0.3, 2.2, 2.2], says: ['“The kettle is still travelling.”', '“Tea is not late. You are early.”'] },
  { sign: 'pottery', at: [1.70, 10.95, 1.2], size: [0.3, 2.5, 2.2], says: ['Something breaks inside. “We open soon!”', '“Which bowl? There was a bowl?”'] },
  { sign: 'incense', at: [-1.70, 5.95, 1.2], size: [0.3, 2.1, 2.2], says: ['It smells wonderful. Nobody answers.', '“She is choosing a smell. Come back in autumn.”'] },
  { sign: 'goods from abroad', at: [-1.70, 12.25, 1.2], size: [0.3, 2.5, 2.2], says: ['A parrot says: “Closed.”', 'The parrot again: “Still closed. I would know.”'] },
  { sign: 'the gate', at: [0, 16.1, 1.2], size: [2.3, 0.3, 2.2], says: ['Behind the gate, a drum. It stops when you knock.', '“Not tonight. Bring something sweet next time.”'] },
];
