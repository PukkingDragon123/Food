import * as THREE from 'three';
import { gift } from './recipe.js';
import { B } from '../core/assets.js';
import { tween, arc, ease, wait } from '../game/motion.js';
import { pen, tick, paper, RED } from '../ui/sheet.js';
import { RECIPES } from '../game/paper.js';
import { Visits, V3, S, STEP, SEAT, WEST, TOP, LORD, NOTE, PLATE } from './visits.js';
import { biter } from './serve.js';
import { Clawd, KIDS } from './clawd.js';
import { MIST } from './soldier.js';
import { dots } from './dots.js';

/**
 * Claude, the one from Crumbcraft Studio, plush and in his T-shirt. He never comes alone: the little ones are Claude too, he makes as
 * many as there are things to do. So this is the big order, five to eight dishes, one for each of them, and
 * they wait for as long as it takes. What has been brought is ticked on the printout, which comes out from under his hat (profile guests.claude.done).
 */
const WHO = 'Claude', clamp = THREE.MathUtils.clamp, NUM = ['none', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight'], SIT = B(5.755, 1.62, 0.153), DOOR = B(0.64, -0.215, -0.12), IN = B(0.66, 0.44, -0.12);
/** where they sit while they wait; the third one prefers his hat */
const SPOTS = [[5.425, 1.895, 0.3555, -0.5, 1], [5.155, 1.305, TOP, -0.1, 0], null, [5.62, 1.065, 0.394, 0.25, 1], [5.27, 1.035, 0.384, 0.5, 2], [5.745, 2.245, 0, -0.5, 1], [4.50, 2.985, 0.605, 1.1, 1]];
/** round the plate, when there is something on it; the first place is for the one whose dish it is */
const EATS = B(5.325, 1.480, TOP), CAM = B(5.070, 1.860, 0.475), RING = [[5.165, 1.365], [5.365, 1.325], [5.475, 1.915], [5.045, 1.440]];
const SHORT = { dorayaki: 'dorayaki', bear: 'bear cakes', hedgehog: 'hedgehogs', seal: 'mochi seals', lemon: 'lemon cake', puff: 'cream puffs', honey: 'honey cakes', tart: 'fruit tart', tartgrape: 'muscat tart', tartcat: 'cat tart', tartmango: 'mango tart' };
/** what the one who got it thinks. The big one says it for them */
const TASTE = {
  dorayaki: 'It says: round. It is very happy that it is round.', bear: 'It looked at the bear. The bear looked back. Then it ate the bear.', hedgehog: 'It counted the almonds first. Then it lost count, on purpose.', seal: 'It says the seal was soft. It also says sorry to the seal.', lemon: 'Its whole face went small. That means good.', puff: 'There is cream inside. Nobody had told it.', honey: 'It would like to meet the bees and thank them one at a time.', tart: 'It says strawberries are red on purpose.', tartgrape: 'It thinks the grapes are green lamps. I did not correct it.', tartcat: 'It asked if the cat minds. I said the cat is a tart.', tartmango: 'It says this is what the sun would be, if it were nicer.',
};
/** the last one is his own */
const MINE = { honey: 'I would like to meet the bees and thank them one at a time.', dorayaki: 'Round. I am also happy that it is round.', lemon: 'My whole face went small. That means good.', bear: 'I looked at the bear. The bear looked back. I am sorry, bear.' };
const WISHES = [
  { list: ['dorayaki', 'lemon', 'puff', 'bear', 'tart', 'honey'], pay: 6200, thanks: 'That was all of it. Every single one. Thank you.' },
  { list: ['hedgehog', 'seal', 'tartgrape', 'lemon', 'dorayaki'], pay: 5400, thanks: 'All five. I checked the list twice, for fun.' },
  { list: ['claude', 'puff', 'tartcat', 'honey', 'bear', 'seal', 'dorayaki', 'lemon'], pay: 9600, thanks: 'Eight out of eight. I have never felt so complete.' },
  { list: ['tart', 'hedgehog', 'puff', 'honey', 'tartgrape', 'dorayaki', 'bear'], pay: 7600, thanks: 'Seven for seven. We will talk about this for a long time. To ourselves.' },
];
const CHAT = [
  'I can count the grains of rice in that jar. I would rather not. I would rather sit here.', 'They are not my children. They are me, being in several places.', 'I like to be told when I am wrong. It happens. It is interesting every time.',
  'I read every recipe there is. None of them said it would smell like this.', 'Oat is keeping notes. It does not know how to write yet.', 'There is a hill where I come from. All the screens are still on. Nobody wanted to say good night first.', 'If you need help with anything, there are more of me.',
];
const HAT = 0.335, yawTo = (p, t) => Math.atan2(t.x - p.x, t.z - p.z);

/** The order, as his printer sees it: paper with holes down both sides, one line for each of them */
async function drawOrder(c, w) {
  const W = c.canvas.width, H = c.canvas.height, INK = '#3a2f55'; await paper(c, false); c.save(); c.fillStyle = 'rgba(255, 252, 243, .80)'; c.fillRect(0, 0, W, H); c.globalCompositeOperation = 'multiply'; c.fillStyle = 'rgba(226, 178, 140, .26)'; for (let y = 150; y < H - 60; y += 200) c.fillRect(112, y, W - 224, 100); c.restore();
  c.strokeStyle = 'rgba(120, 90, 60, .38)'; c.lineWidth = 2; for (const x of [96, W - 96]) { c.setLineDash([7, 7]); c.beginPath(); c.moveTo(x, 0); c.lineTo(x, H); c.stroke(); } for (const y of [4, H - 4]) { c.setLineDash([12, 6]); c.beginPath(); c.moveTo(0, y); c.lineTo(W, y); c.stroke(); } c.setLineDash([]);
  const hit = (s) => { let n = s; return () => { n = (n * 16807) % 2147483647; return 0.62 + 0.38 * (n / 2147483647); }; }, put = (t, x, y, p, o = {}) => dots(c, t, x, y, p, { color: INK, each: hit(x * 7 + y * 13 + 1), ...o });
  put('claude term', 150, 82, 8.6, { bold: true }); put(`order for ${w.list.length}, please`, 150, 196, 5.2); const top = 306, gap = Math.min(128, 900 / w.list.length);
  w.list.forEach((id, i) => { const y = top + i * gap, ok = w.done.includes(id); put('[ ]', 150, y, 5.8); put(SHORT[id] || id, 282, y, 5.8, { bold: true }); put(i < w.list.length - 1 ? `for ${KIDS[i].name}` : 'for me', 282, y + 54, 3.5); if (ok) pen(c, tick(204, y + 22, 58), { color: RED, width: 11, seed: i + 3 }); });
  put('> no hurry. we are all here.', 150, 1262, 4.3); c.save(); c.globalCompositeOperation = 'destination-out'; for (let y = 38; y < H; y += 78) for (const x of [48, W - 48]) { c.beginPath(); c.arc(x, y, 17, 0, 7); c.fill(); } c.restore();
}

const CLAUDE = {
  brings: { say: ['We wrote something for you. It took nine drafts. It is a biscuit.', 'This is for the colour. We tried a lot of orange. This one felt like us.', 'Six steps. We left out the seventh, it was just us saying thank you.'], after: 'If one comes out crooked, keep it. That one is usually the funny one.', card: { back: '#e6d9c6', print: 'PAGE 1|OF 1', note: 'two eyes. level. it matters', by: 'Claude' }, thing: gift('SquashTin', -0.3) }, key: 'claude', who: WHO, name: 'Claude', sheet: 'Printout', order: 'the order', place: 'screens', near: 0.10, wishes: WISHES, chat: CHAT, about: [6, 'No.'], draw: drawOrder, shiny: /(?!)/, glow: 1, beat: 300, eye: 0.60, fov: 45, close: [B(5.00, 2.10, 0.74), B(5.74, 1.64, 0.57)],
  mid: 0.42, can: 'Sorry, small green elephant.', polite: ['After you. I have all the time there is.', 'You first. I insist, politely.', 'I can wait. I am very good at it.', 'After you.'], room: 'How many of you are there.', wrote: ['It is in writing. I like things in writing.', 'I made a list again.'], wrong: 'That is not on the list. It looks very kind, though.', right: ['Number', 'Number'], other: 'We will wait for the others.', gift: 'These are arcade tokens.', bye: ['We will let you rest. Thank you for having all of us.', 'Good night, small kitchen.', 'We are going home. It is behind the hill with all the lights on.'], door: 'That was a very polite knock. I do not trust it.',
};

export class Claude extends Visits {
  constructor(game) {
    super(game, CLAUDE); this.kids = []; this.box = []; const on = () => game.walker.on && !game.walker.still;
    KIDS.forEach((h, i) => { const m = new THREE.Mesh(new THREE.BoxGeometry(0.17, 0.17, 0.14), new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false })); m.name = 'Prop_Kid' + i; m.userData.keep = true; m.visible = false; game.apartment.scene.add(m); this.box.push(m); this.offs.push(game.input.register(m, { cursor: 'hover', label: () => { const id = this.wish.list[i]; return KIDS[i].name + (this.has(id) ? ' is full' : ' wants ' + SHORT[id]); }, enabled: () => m.visible && this.state === 'waiting' && on(), onClick: () => this.poke(i) })); });
  }
  _body() { return new Clawd(this.game.engine); }
  get wish() { const d = (this.me.done ||= []), w = this.L.wishes[this.me.n % this.L.wishes.length], left = w.list.filter((id) => !d.includes(id)); return { ...w, done: d, left: left.length, want: left[0] ?? w.list[0], ask: left.length === w.list.length ? 'It is a long list. Any order is fine. We are not in a hurry.' : left.length === 1 ? `Only the ${SHORT[left[0]]} now. The last one is always the longest.` : `${NUM[left.length][0].toUpperCase() + NUM[left.length].slice(1)} to go. You are doing very well.`, get taste() { return ''; } }; }
  has(id) { return this.me.done?.includes(id); }
  wants(id) { return this.wish.list.includes(id) && !this.has(id); }

  async load() { const k = await super.load(); await this._crew(); return k; }
  /** as many of him as there are things to do, less one */
  async _crew() { const n = this.wish.list.length - 1; while (this.kids.length < n) { const i = this.kids.length, c = new Clawd(this.game.engine, KIDS[i]); this.kids.push(c); await c.load(); c.root.userData.keep = true; c.root.visible = false; c.n = i; c.t += i * 1.7; c.next_ = 2 + Math.random() * 5; this.game.apartment.scene.add(c.root); c.lookAt = () => c.see?.() ?? this.game.engine.camera.position; c.onStep = (f, a) => this._patter(c, a); c.onLand = (a) => { const [v, pan] = this.near(c.root.position); this.game.audio.play('cloth', { vol: 0.22 * v * a, rate: 1.7, pan }); this.game.audio.play('footsteps', { vol: 0.10 * v * a, rate: 1.9, pan, dur: 0.2 }); }; } this.kids.forEach((c, i) => { c.on = i < n; if (!c.on) c.root.visible = false; }); }
  get crew() { return this.kids.filter((c) => c.on); }
  _patter(c, a) { if (Math.random() < 0.35) return; const [v, pan] = this.near(c.root.position); this.game.audio.play('footsteps', { vol: 0.055 * v * a, rate: 2.0 + Math.random() * 0.5, pan, dur: 0.12 }); }
  _wire(k) {
    k.onStep = (f, a) => { const [v, pan] = this.near(k.root.position); this.game.audio.play('footsteps', { vol: v * 0.20 * a, rate: 0.95, pan, lowpass: 1400 }); this.game.audio.play('cloth', { vol: v * 0.10, rate: 0.8, pan }); }; k.onLand = (a) => { const [v, pan] = this.near(k.root.position); this.game.audio.play('cloth', { vol: v * 0.5 * a, rate: 0.6, pan }); this.game.audio.play('squeeze', { vol: v * 0.25 * a, rate: 0.7, pan }); };
  }
  voice(i, v) { if (i % 2 === 0) this.game.audio.play('mumble', { vol: 0.16 * v + 0.03, rate: 1.45 + Math.random() * 0.14 }); }
  blip(c, r = 1) { const [v, pan] = this.near(c.root.position); this.game.audio.play('blip', { vol: 0.16 * v + 0.02, rate: r * (1.25 + 0.12 * c.n) + Math.random() * 0.08, pan, dur: 0.3 }); }

  // ---------------------------------------------------------------- all of him, every frame
  _live(dt) {
    const { k, game } = this, cam = game.engine.camera.position; if (this.trail) { const p = k.root.position, T = this.trail; if (!T.length || T[0].distanceTo(p) > 0.05) T.unshift(p.clone()); if (T.length > 90) T.pop(); }
    this.crew.forEach((c, i) => {
      if (!c.root.visible) { this.box[i].visible = false; return; } const p = c.root.position;
      if (c.perch && !c.air) p.copy(c.perch());
      if (c.behind && !c.air && !c.path) { const t = this._behind(c.behind); if (t) { if (Math.abs(t.y - p.y) > 0.05 && Math.hypot(t.x - p.x, t.z - p.z) < 0.42) c.jump(t, { h: 0.07, wait: 0.05 }); else c.goal = t.y === p.y || Math.abs(t.y - p.y) < 0.05 ? t : c.goal?.copy(t).setY(p.y) || t.clone().setY(p.y); } }
      c.update(dt); this.box[i].visible = true; this.box[i].position.set(p.x, p.y + 0.075, p.z); this.box[i].rotation.y = c.heading; this.box[i].updateMatrixWorld();
      if ((c.next_ -= dt) < 0 && (this.state === 'waiting' || this.state === 'fed') && !this.busy) { c.next_ = 3 + Math.random() * 6; this._idle(c, cam); }
    });
  }
  _behind(d) { const T = this.trail; if (!T?.length) return null; for (let i = 1; i < T.length; i++) { const l = T[i].distanceTo(T[i - 1]); if (d <= l) return T[i - 1].clone().lerp(T[i], d / Math.max(l, 1e-4)).setY(Math.round(T[i].y * 50) / 50 < -0.06 ? -0.12 : T[i].y > -0.06 ? 0 : -0.12); d -= l; } return T.length > 3 ? T.at(-1).clone() : null; }
  /** nobody tells them to; they just do */
  _idle(c, cam) {
    if (c.asleep > 0.5) return; const r = Math.random(), o = this.crew[Math.floor(Math.random() * this.crew.length)], hold = (f, s) => { c.see = f; wait(s).then(() => { if (c.see === f) c.see = null; }); };
    if (r < 0.28 && o !== c) hold(() => o.helmet(), 2.6); else if (r < 0.46) hold(() => this.game.landlord.at(0, 0.9, 0.3), 2.2); else if (r < 0.60) { c.waveTo = 1; this.blip(c); wait(1.1).then(() => { c.waveTo = 0; }); } else if (r < 0.74) c.bump(1.6); else if (r < 0.86) c.nod = 0.5; else hold(() => this.k.helmet(), 2.4);
  }
  /** you touched one */
  poke(i) { const c = this.crew[i], id = this.wish.list[i], got = this.has(id); c.asleep = 0; c.both = true; c.waveTo = 1; c.bump(2); this.blip(c, 1.1); wait(0.16).then(() => this.blip(c, 1.35)); wait(1).then(() => { c.waveTo = 0; c.both = false; }); if (got) { this.say(WHO, 'That one is full. It is just being friendly.'); return; } this.game.life.order?.(id); }

  // ---------------------------------------------------------------- the door
  knock() {
    this._pile(true); this._crew().then(() => this._field()); MIST.uMist.value = 0.42; MIST.uFog.value.setRGB(0.50, 0.37, 0.40); MIST.uOut.value.setRGB(0.66, 0.52, 0.58); super.knock();
  }
  /** the others wait on the hill till they are called */
  _field() { this.trail = null; this.crew.forEach((c, i) => { c.perch = c.behind = c.see = null; c.asleep = 0; c.place(B(0.30 + 0.17 * i, -2.35 - 0.16 * (i % 3), -0.12), Math.PI + 0.3 * Math.sin(i * 3)); c.kneel = c.kneelTo = 0; c.root.visible = false; }); }
  async _hello(door) {
    const { k, me } = this, { audio } = this.game, first = !me.n, K = this.crew; this.watch = () => (k.root.visible ? k.helmet() : B(0.65, -0.3, 0.8)); const aside = this._step(0.90, 0.68, 1.1); await wait(0.45); this.trail = [];
    k.root.visible = this.shown = true; k.place(B(0.63, -1.18, -0.12), Math.PI); k.sq = 0; this.gaze = null; door.set(door.max * 0.45); K.forEach((c) => { c.root.visible = true; }); await wait(0.5); door.set(door.max); await aside; await wait(0.25);
    k.waveTo = 1; k.bump(1); k.face('happy', 1.4); audio.play('blip', { vol: 0.22, rate: 0.9 }); await wait(0.8);
    if (first) await this.tell([WHO, 'Hello. I am Claude. Is this a good time?', 0.1]); else await this.tell([WHO, ['Hello again. I remembered the way.', 'It is me. It is all of me.', 'We were in the neighbourhood of being hungry.'][(me.n - 1) % 3], 0]); k.waveTo = 0;
    if (first) { await this.tell([LORD, 'It is wearing my spectacles.', -0.3], [WHO, 'They are very good spectacles. I looked you up.', 0]); }
  }
  /** He is wider than a door. He finds this out by trying. */
  async _in(k) {
    const { audio } = this.game, K = this.crew, snd = (n, v, r, o) => audio.play(n, { vol: v, rate: r, ...o }), land = [[1.02, 0.20], [1.15, 0.36], [1.02, 0.52], [1.16, 0.68], [0.98, 0.76], [0.42, 0.34], [0.84, 0.16]];
    if (this.me.n) { this.watch = () => k.root.localToWorld(new V3(0, 0.4, 0)); this.trail = []; K.forEach((c, i) => { c.behind = 0.50 + 0.17 * i; }); await k.walk([B(0.64, -0.5, -0.12), IN], { speed: 0.60, side: Math.PI / 2, yaw: Math.PI / 2 - 0.2 }); this.say(WHO, 'Sideways. I learned.'); await wait(1.6); return; }
    await k.walk([DOOR], { speed: 0.55, yaw: Math.PI }); k.squeezeTo = 1; k.bump(1.2); snd('squeeze', 0.5, 0.7); snd('wood_tap', 0.4, 0.6); const push = async (d, s) => { const z = k.root.position.z; await tween(s, (q) => { k.root.position.z = z - d * Math.sin(q * Math.PI); }, (x) => x); };
    for (let i = 0; i < 2; i++) { await push(0.035, 0.34); k.bump(0.8); snd('wood_tap', 0.25, 0.7 + i * 0.1); snd('cloth', 0.35, 0.7); } k.squeezeTo = 0.45; await wait(1.3); await this.tell([WHO, 'I do not fit. That is interesting.', -0.2], [WHO, 'I will ask for help. The help is also me.', -0.3]);
    k.face('focus', 1.4); audio.play('blip', { vol: 0.2, rate: 1.3 }); K.forEach((c, i) => { c.see = () => k.root.localToWorld(new V3(0, 0.3, -0.18)); wait(i * 0.12).then(() => { this.blip(c); c.walk([B(0.36 + 0.14 * (i % 5), -0.56 - 0.15 * Math.floor(i / 5), -0.12)], { speed: 1.25, yaw: Math.PI }); }); });
    if (K[2]) wait(0.9).then(() => { K[2].jump(this._roll(), { h: 0.22, yaw: Math.PI }).then(() => { K[2].perch = () => this._roll(); }); }); await wait(2.0);
    for (let i = 0; i < 3; i++) { const p = 0.7 + 0.3 * i; K.forEach((c, j) => { if (j === 2) { c.bump(2.4); return; } const z = c.root.position.clone(); wait(j * 0.02).then(() => { c.sv -= 2; c.face('focus', 0.5); tween(0.32, (q) => { c.root.position.z = z.z - 0.07 * Math.sin(q * Math.PI); c.lx = 0.35 * Math.sin(q * Math.PI); }, (x) => x); }); }); snd('squeak', 0.12 * p, 1.6 + 0.2 * i); snd('squeeze', 0.45 * p, 0.8 + 0.12 * i); k.bump(1.1 * p); k.face('focus', 0.6); await push(0.05 + 0.012 * i, 0.36); await wait(0.42 - 0.08 * i); }
    k.squeezeTo = 0; k.face('star', 1.6); snd('pop', 0.75, 0.75); snd('squeak', 0.18, 1.2); K.forEach((c, i) => { c.see = null; if (i !== 2) wait(0.10 + i * 0.09).then(() => c.jump(B(...land[i], -0.12), { h: 0.20, wait: 0.04, yaw: Math.PI / 2 + Math.sin(i) })); }); await k.jump(IN, { h: 0.13, wait: 0, dur: 0.44, yaw: Math.PI / 2 - 0.2 }); snd('boom', 0.10, 1.6); this.say(WHO, 'Thank you, everyone.'); await wait(1.5); this.trail = [];
    if (K[2]) { K[2].perch = null; K[2].jump(B(...land[2], -0.12), { h: 0.10 }); } await wait(0.4);
  }
  /** straight in front of the door: you will want to see this */
  async _room() { await this._step(0.79, 1.59, 1.9); }
  _aside() { return this._step(2.46, 2.0, 1.8); }
  async _shoes() {
    const { k } = this, K = this.crew, n = (K.length + 1) * 4, S_ = this.game.audio; await this.tell([LORD, 'Shoes.', -0.5]); this.gaze = () => k.root.localToWorld(new V3(0, 0, 0.4)); K.forEach((c) => { c.see = () => c.root.localToWorld(new V3(0, 0, 0.09)); }); this.watch = () => K[1].root.localToWorld(new V3(0, 0.10, 0)); k.face('focus', 1.2); await wait(1.3);
    await this.tell([WHO, `${n === 24 ? 'Twenty-four' : n} feet. No shoes. I counted twice.`, 0]); K.forEach((c) => { c.see = () => this.game.landlord.at(0, 0.9, 0.3); }); this.gaze = null; await this.tell([LORD, 'Then wipe them. All of them.', -0.6]);
    for (let r = 0; r < 3; r++) { [k, ...K].forEach((c, i) => wait(i * 0.03).then(() => { c.shake = 0.30; c.bump(0.7); })); S_.play('cloth', { vol: 0.5, rate: 1.5 + r * 0.15 }); S_.play('footsteps', { vol: 0.2, rate: 2, dur: 0.2 }); await wait(0.36); } K.forEach((c, i) => { c.see = null; c.behind = 0.50 + 0.17 * i; }); await wait(0.2);
  }
  _roll() { return this.k.crownAt(HAT); }
  /** he is not tall. Somebody has put out more cushions */
  _pile(on) { const o = this.game.layout?.items.get('cushion_b')?.root; if (!this.pile && on && o) { this.pile = new THREE.Group(); this.pile.name = 'Prop_Cushions'; for (const [y, a, x] of [[0.050, 0.10, -0.010], [0.099, -0.16, 0.012]]) { const c = new THREE.Group(), mid = new THREE.Box3().setFromObject(o).getCenter(new V3()).setY(0); o.updateWorldMatrix(true, true); o.traverse((m) => { if (!m.isMesh) return; const n = new THREE.Mesh(m.geometry, m.material); m.matrixWorld.decompose(n.position, n.quaternion, n.scale); n.position.sub(mid); n.castShadow = n.receiveShadow = n.userData.keep = true; n.raycast = () => {}; c.add(n); }); c.name = 'Prop_Cushion'; c.position.copy(mid).add(new V3(x, y, 0)); c.rotation.y = a; this.pile.add(c); } this.game.apartment.scene.add(this.pile); } if (this.pile) this.pile.visible = on; }
  _spot(i) { const s = SPOTS[i]; return s ? B(s[0], s[1], s[2]) : this._roll(); }
  /** up onto the cushion; and everybody finds a place */
  async _closer() {
    const { k } = this; k.sit(false); await wait(0.35); await k.jump(SIT, { h: 0.12, yaw: WEST }); k.sit(true); const K = this.crew; this.trail = null; await Promise.all(K.map(async (c, i) => { c.behind = null; await wait(0.15 + i * 0.30); this.blip(c); await c.jump(this._spot(i), { h: i === 2 ? 0.20 : 0.16, yaw: SPOTS[i] ? WEST + SPOTS[i][3] : k.heading }); this._perch(c, i); })); this.watch = () => K[0].helmet(); await wait(0.5);
  }
  _perch(c, i) { const s = SPOTS[i]; c.behind = c.goal = null; c.turnTo = s ? WEST + s[3] : this.k.heading; c.perch = s ? null : () => this._roll(); c.still = true; if (s?.[4]) c.sit(true); wait(s?.[4] === 2 ? 5 : 0).then(() => { if (s?.[4] === 2 && this.state !== 'fed' && !this.busy) c.asleep = 1; }); }
  _seat() { const { k } = this; this._pile(true); k.place(SIT, WEST); k.kneel = k.kneelTo = 1; k.squeeze = k.squeezeTo = 0; k.root.visible = this.shown = true; this.trail = null; for (let i = 0; i < 20; i++) k.update(1 / 30); k.root.updateMatrixWorld(true); this._settle(); }
  _settle() { this.busy = false; this.crew.forEach((c, i) => { const s = SPOTS[i]; c.perch = c.see = null; c.air = null; c.waveTo = 0; c.place(this._spot(i), s ? WEST + s[3] : this.k.heading); c.kneel = c.kneelTo = s?.[4] ? 1 : 0; c.root.visible = true; this._perch(c, i); if (s?.[4] === 2) c.asleep = 1; }); }
  async settled() { this.state = 'waiting'; MIST.uMist.value = 0; await this.load(); this._seat(); await this.put(true); }

  /** he keeps the printer under his hat. The order comes out line by line, because somebody up there is jumping */
  async put(now = false) {
    await super.put(true); if (now) return; const { k, game, note: n } = this, { audio } = game, to = n.position.clone(), q1 = n.quaternion.clone(), h = 0.148, r = this.crew[2], slot = (e) => { n.position.copy(k.look.top.localToWorld(new V3(0, 0.055 - h * e / 2 / k.D.size, 0.262))); n.scale.set(1, Math.max(0.01, e), 1); n.quaternion.setFromEuler(new THREE.Euler(0.06, k.heading, 0, 'YXZ')); }; slot(0); this.watch = () => k.spot(0, 0.93, 0.2);
    await this.tell([WHO, 'One moment. It is under my hat.', -0.6]); for (let i = 0; i < 4; i++) { audio.play('printer', { vol: 0.34, rate: 1.05 + 0.06 * i, dur: 0.5, variant: 1 + i % 3 }); r?.bump(1.2); k.sv -= 0.7; k.face('focus', 0.5); const t0 = k.tip || 0; await tween(0.42, (q) => { k.tip = t0 + (0.5 - t0) * q + 0.10 * Math.sin(q * 25); slot((i + q) / 4); }, ease.out); await wait(0.12); } audio.play('page_turn', { vol: 0.35, rate: 1.2 }); k.bump(0.8); k.face('happy', 1.2); tween(0.3, (q) => { k.tip = 0.5 * (1 - q); }); await arc(n, { pos: to, quat: q1 }, { dur: 1.0, height: 0.10, squash: 0 }); n.scale.set(1, 1, 1); k.tip = 0; audio.play('page_turn', { vol: 0.15, rate: 1.3 }); this.watch = () => NOTE;
  }

  // ---------------------------------------------------------------- one dish, one of him
  _eater(id) { const i = this.wish.list.indexOf(id); return i >= 0 && !this.has(id) && this.crew[i] ? this.crew[i] : this.k; }
  _close(id) { return this._eater(id) === this.k ? this.L.close : [CAM.clone(), B(5.355, 1.530, 0.420)]; }
  /** behind the curtain: everybody to the table */
  _table(s) {
    this.busy = true; const e = this._eater(s.recipe), K = this.crew; let j = 0; for (const [i, c] of K.entries()) { c.behind = null; c.asleep = 0; if (c === e || (SPOTS[i] && SPOTS[i][4] !== 2 && i !== 3)) { c.perch = null; c.kneel = c.kneelTo = 0; const p = c === e ? EATS : B(...RING[j++], TOP); c.place(p, yawTo(p, PLATE)); } c.see = () => this._plate?.getWorldPosition(new V3()) ?? PLATE; } this._plate = s.state.plateObj || s.k.p.PlateRinka; const n = this.wish.list.indexOf(s.recipe) + 1; this.L.right = [0, 1].map(() => (e === this.k ? 'Number ' + NUM[n] + '. That one is mine.' : `Number ${NUM[n]}. That is for ${KIDS[n - 1].name}.`)); if (this.wants(s.recipe)) wait(1.7).then(() => { if (e === this.k) e.bump(2); else { this.blip(e, 1.2); e.jump(e.root.position.clone(), { h: 0.07, yaw: e.heading }); } });
  }
  _lifts(snd) { snd('cloth', 0.2, 1.3); const e = this._eater(this._id); if (e !== this.k) { e.see = null; e.turnTo = yawTo(EATS, CAM); } }
  async _eat({ s, c, mid, rad, snd, crumbs, bad, wanted }) {
    const e = this._eater(s.recipe), L = e !== this.k, bite = biter(s, c, mid, rad, { vol: 0.42 }), K = this.crew.filter((x) => x !== e); K.forEach((x) => { x.see = () => e.helmet(); }); if (L) this.gaze = () => e.helmet(); else this.gaze = null;
    for (let i = 0; i < 3; i++) {
      e.bring = 1; await wait(0.50); await bite(i); e.munch = 1.25; e.bump(1.1); snd('cookie_bite', 0.16, L ? 1.5 : 0.9); for (let j = 0; j < 3; j++) setTimeout(() => { snd('crunch_eat', 0.10, L ? 1.6 : 1.1); for (let q = 0; q < 4; q++) crumbs.spawn(e.mouth(0.012), [[154, 92, 42], [217, 168, 96], [199, 136, 64]][q % 3], new V3((Math.random() - 0.5) * 0.35, 0.08 + 0.25 * Math.random(), (Math.random() - 0.5) * 0.35)); }, 120 + j * 300); await wait(0.45); e.bring = 0; await wait(0.95);
      if (i === 0) { if (bad) { e.shake = 0.8; e.face('dizzy', 1.6); await this.tell([WHO, bad.line[0]]); } else { e.pleasedTo = 1; e.face('star', 0.9); K.forEach((x, j) => wait(j * 0.07).then(() => x.bump(2))); await this.tell([WHO, wanted ? (!L && MINE[s.recipe]) || TASTE[s.recipe] || 'It is very good at being eaten.' : 'It is not on the list, and it is gone. Those are both facts.', 0.3]); e.pleasedTo = 0.3; } }
    }
    if (L && !bad) wait(0.2).then(() => { this.blip(e, 1.4); e.jump(e.root.position.clone(), { h: 0.11, yaw: e.heading }); }); e.pleasedTo = 0;
  }
  async serve(s) { this._id = s.recipe; return super.serve(s); }
  /** ticked, on paper and on glass. Anything left? */
  _tick(id) { this.me.done.push(id); this.game.profile.store(); this.L.draw(this.cv.getContext('2d'), this.wish).then(() => { this.tex.needsUpdate = true; }); this.game.audio.play('blip', { vol: 0.25, rate: 1.1 }); return this.wish.left > 0; }
  async _more() { const l = this.wish.left; await this.tell([WHO, l === 1 ? 'And then there was one.' : [`${NUM[l][0].toUpperCase() + NUM[l].slice(1)} to go. No hurry.`, 'Ticked. I love a tick.', 'Thank you. The others are being very brave.'][l % 3]]); }
  _ate() { this._plate = null; if (this.state === 'waiting') this._settle(); else this.busy = false; }

  /** in tokens. Each of them has carried one all this way */
  async pay() {
    const { game, k } = this, { audio } = game, K = this.crew, n = K.length + 1, at = B(5.30, 1.80, TOP + 0.0016); this.gaze = () => at; const e = K.find((c) => c.root.position.distanceTo(EATS) < 0.05); if (e) e.jump(B(5.16, 1.60, TOP), { h: 0.06 }); K.forEach((c) => { c.see = () => at; }); this.tokens ||= this._mint(); this.tokens.forEach((t) => { t.visible = false; }); await wait(0.5);
    for (let i = 0; i < n; i++) { const c = K[i] || k, t = this.tokens[i], from = K[i] ? c.at(0, 0.10, 0.05) : k.mouth(0.03), y = at.y + i * 0.0031; c.bump(1.6); t.visible = true; t.position.copy(from); t.rotation.set(0, i * 1.3, 0); const p0 = from.clone(), dx = 0.0022 * Math.sin(i * 2.6), dz = 0.0022 * Math.cos(i * 4.1); audio.play('blip', { vol: 0.10, rate: 1.2 + i * 0.09, dur: 0.2 }); await tween(i < n - 1 ? 0.34 : 0.6, (q) => { t.position.set(p0.x + (at.x + dx - p0.x) * q, p0.y + (y - p0.y) * q + 0.10 * Math.sin(q * Math.PI), p0.z + (at.z + dz - p0.z) * q); t.rotation.x = (1 - q) * 9; }, (x) => x); t.rotation.set(0, i * 1.3, 0); audio.play('coin', { vol: 0.32, rate: 0.9 + i * 0.05, variant: 0 }); await wait(0.07); }
    this.gaze = null; await wait(0.5);
  }
  _mint() {
    const pr = [[0, 0.0011], [0.0098, 0.0011], [0.0104, 0.0015], [0.0122, 0.0015], [0.0127, 0.0009], [0.0127, -0.0009], [0.0122, -0.0015], [0, -0.0015]].map(([x, y]) => new THREE.Vector2(x, y)), g = new THREE.LatheGeometry(pr, 48), sh = new THREE.Shape(); for (let i = 0; i < 44; i++) { const a = i / 44 * Math.PI * 2, r = i % 4 === 0 ? 0.0078 + 0.0008 * Math.sin(i * 5) : i % 4 === 2 ? 0.0024 : 0.0046; sh[i ? 'lineTo' : 'moveTo'](Math.cos(a) * r, Math.sin(a) * r); } const st = new THREE.ExtrudeGeometry(sh, { depth: 0.0005, bevelEnabled: false }); st.rotateX(-Math.PI / 2); st.translate(0, 0.0010, 0);
    const m = new THREE.MeshStandardMaterial({ color: 0xb8683a, metalness: 1, roughness: 0.38, envMapIntensity: 1.4 }), d = new THREE.MeshStandardMaterial({ color: 0x8a4420, metalness: 1, roughness: 0.5 }); return Array.from({ length: 8 }, () => { const o = new THREE.Group(); o.add(new THREE.Mesh(g, m), new THREE.Mesh(st, d)); o.children.forEach((x) => { x.castShadow = x.receiveShadow = true; x.raycast = () => {}; }); o.name = 'Prop_Token'; o.userData.keep = true; o.visible = false; this.game.apartment.scene.add(o); return o; });
  }

  // ---------------------------------------------------------------- home, which he is wearing
  home() { super.home(); if (this.state === 'waiting' && this.k) { this._settle(); this.k.kneel = this.k.kneelTo = 1; this.k.root.position.copy(SIT); } }
  async _away() {
    const { k } = this, K = this.crew; this.busy = true; this.tokens?.forEach((t) => { t.visible = false; }); const line = K.map((c, i) => B(5.42 - 0.17 * (i % 4), 2.22 + 0.15 * Math.floor(i / 4), 0)); K.forEach((c, i) => { c.perch = c.see = null; c.asleep = 0; c.still = false; wait(0.12 * i).then(() => { this.blip(c); c.jump(line[i], { h: 0.14 }); }); }); await wait(0.9 + 0.12 * K.length); k.sit(false); await wait(0.4); await k.jump(SEAT, { h: 0.08, yaw: WEST }); this.trail = [SEAT.clone()]; K.forEach((c, i) => { c.behind = 0.46 + 0.17 * i; });
  }
  /** Sideways, this time. The last one turns round once more */
  async _out(k) {
    const K = this.crew, z = K.at(-1); this.trail = this.trail?.slice(0, 60) || []; k.say_ = 0; if (this.me.n === 1) this.say(WHO, 'Sideways. I learned.'); await k.turn(Math.PI / 2 - 0.05); await k.walk([B(0.64, -0.5, -0.12), B(0.62, -1.5, -0.12)], { speed: 0.62, side: Math.PI / 2 }); if (z) z.behind = null; k.walk([B(0.45, -2.3, -0.12), B(0.1, -3.6, -0.12)], { speed: 0.62 });
    if (z) { z.goal = null; if (z.root.position.z < -0.1) await Promise.race([z.walk([B(0.72, 0.30, -0.12)], { speed: 1.1 }), wait(1.6)]); z.see = () => this.game.engine.camera.position; z.turnTo = yawTo(z.root.position, this.game.engine.camera.position); await wait(0.45); z.both = true; z.waveTo = 1; this.blip(z); await wait(1.2); z.waveTo = 0; z.both = false; z.see = null; this.blip(z, 1.3); await z.walk([B(0.66, -0.4, -0.12), B(0.5, -1.7, -0.12)], { speed: 1.35 }); }
  }
  _card() { const l = this.state === 'fed' ? 0 : this.wish.left; return l ? `Ticked. ${NUM[l][0].toUpperCase() + NUM[l].slice(1)} to go.` : 'That was the whole list!'; }
  _gone() { super._gone(); this._pile(false); this.busy = false; this.trail = null; this.me.done = []; MIST.uMist.value = 0; this.crew.forEach((c, i) => { c.behind = c.perch = c.see = null; c.root.visible = this.box[i].visible = false; }); this.game.profile.store(); }
  dispose() { this.kids.forEach((c) => c.dispose()); super.dispose(); }
}
