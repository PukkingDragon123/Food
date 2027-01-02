import * as THREE from 'three';
import { B } from '../core/assets.js';
import { tween, ease, wait } from '../game/motion.js';
import { write, pen, paper } from '../ui/sheet.js';
import { biter } from './serve.js';
import { Visits, V3, OUT, IN, TOP, LORD } from './visits.js';
import { MIST } from './soldier.js';
import { Seraph, halo, EYES } from './seraph.js';

/**
 * Somebody very old and very small knocks, with a great deal of light and a very loud voice, because that is how it was taught to do it.
 * Nobody has ever answered the door before without falling over. It asks for things that remind it of home and of things it is not.
 */
const ONES = ' one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen'.split(' '), TENS = '  twenty thirty forty fifty sixty seventy eighty ninety'.split(' ');
const say = (n) => { const r = n % 100, t = r < 20 ? ONES[r] : TENS[(r / 10) | 0] + (r % 10 ? '-' + ONES[r % 10] : ''), w = (n > 99 ? ONES[(n / 100) | 0] + ' hundred' + (r ? ' and ' : '') : '') + t; return w[0].toUpperCase() + w.slice(1); };
const WHO = 'Ophi', SKY = B(0.64, -0.66, -0.12), COUNT = say(EYES);

const WISHES = [
  { want: 'puff', text: ['Fear not, baker.', 'One cloud, with cream', 'where the rain would be.', 'Like home, but with a bottom.'], pay: 1200, ask: 'A cloud, please. One you cannot fall through.', taste: 'It has a bottom. I checked. There is a bottom.', thanks: 'I have sat on clouds for a very long time. Nobody told me about the inside.' },
  { want: 'hedgehog', text: ['Fear not, baker.', 'A small beast, all points,', 'that nobody runs from.', 'I would like to know how.'], pay: 1000, ask: 'The small one with the points. Nobody runs from it.', taste: 'So it is the face. The face is how.', thanks: 'I will practise the face.' },
  { want: 'cloud', text: ['Fear not, baker.', 'Four clouds, please,', 'that look back.', 'I miss being looked at kindly.'], pay: 1400, ask: 'The clouds that look back.', taste: 'We blinked at the same time. Did you see.', thanks: 'They were not afraid of me at all. I could do this every evening.' },
  { want: 'seal', text: ['Fear not, baker.', 'The white one, lying down.', 'I have never lain down.', 'It looks like a good idea.'], pay: 900, ask: 'The white one that is lying down.', taste: 'I feel very lain down.', thanks: 'I may do nothing at all tomorrow. Can one just do that.' },
  { want: 'tartmango', text: ['Fear not, baker.', 'One sun. A small one,', 'with a crust to hold it by.', 'I will not drop it again.'], pay: 1200, ask: 'A small sun, with a crust.', taste: 'It is much warmer than the other one. Kinder, too.', thanks: 'We lost the first one down the back of something. Do not write that down.' },
  { want: 'dorayaki', text: ['Fear not, baker.', 'A wheel within a wheel,', 'with something sweet', 'where the terror goes.'], pay: 1000, ask: 'A wheel, and in it another wheel. Sweet in the middle.', taste: 'It is me. You made me. I am delicious.', thanks: 'I will tell the others we can be done with beans.' },
];
const CHAT = [`${COUNT} eyes. They all like it here. One is looking at the jam.`, 'People fall down when I come in. I always ask if they are hurt.', 'I had a message for somebody. It was some time ago. I hope it was not you.', 'Is he a prophet.', 'I blink one at a time. It seemed polite.', 'The wheels are me too. The big one is shy.', 'Nobody has ever said come in. I was not sure what to do after that.', 'I am not good at small. I am practising on you.'];

/** the order, lettered the old way: a gold initial on blue, a ruled margin, and its wheels at the foot of the page */
async function drawPage(c, w) {
  const W = c.canvas.width, H = c.canvas.height, INK = '#1f2b57', RED = '#a5402c', GOLD = '#c48a26'; await document.fonts.load('600 40px Hand').catch(() => {}); await paper(c, false); c.save(); c.globalCompositeOperation = 'multiply'; const g = c.createRadialGradient(W * 0.5, H * 0.42, W * 0.2, W / 2, H / 2, W * 0.98); g.addColorStop(0, '#fff6df'); g.addColorStop(0.7, '#f6e3ba'); g.addColorStop(1, '#d2a968'); c.fillStyle = g; c.fillRect(0, 0, W, H); c.restore();
  for (const [x, l, col] of [[84, 6, RED], [98, 2.5, INK], [W - 84, 6, RED], [W - 98, 2.5, INK]]) pen(c, [[x, 70], [x + 1.5, H * 0.45], [x, H - 138]], { color: col, width: l, seed: x }); for (const [y, l, col] of [[70, 6, RED], [84, 2.5, INK], [H - 138, 6, RED], [H - 152, 2.5, INK]]) pen(c, [[84, y], [W / 2, y + 1.5], [W - 84, y]], { color: col, width: l, seed: y });
  const gold = (x0, y0, x1, y1) => { const q = c.createLinearGradient(x0, y0, x1, y1); for (const [t, k] of [[0, '#8f5f14'], [0.22, '#e2b04a'], [0.45, '#b67c1f'], [0.62, '#f0ca6c'], [1, '#97661a']]) q.addColorStop(t, k); return q; };
  // the initial: a blue field in a gold frame, with sprinkled points
  const x = 140, y = 150, s = 270; c.fillStyle = gold(x, y, x + s, y + s); c.fillRect(x, y, s, s); c.fillStyle = '#24356f'; c.fillRect(x + 17, y + 17, s - 34, s - 34); c.fillStyle = 'rgba(240, 214, 150, .85)'; for (let i = 0; i < 74; i++) { const a = (Math.sin(i * 91.7) * 0.5 + 0.5) * (s - 58) + x + 29, b = (Math.sin(i * 47.3 + 2) * 0.5 + 0.5) * (s - 58) + y + 29; c.beginPath(); c.arc(a, b, 2.2 + (i % 3) * 0.7, 0, 7); c.fill(); } c.save(); c.shadowColor = 'rgba(8, 12, 34, .7)'; c.shadowOffsetX = 5; c.shadowOffsetY = 6; c.strokeStyle = gold(x + 60, y + 30, x + 210, y + 240); c.lineCap = 'round'; c.lineJoin = 'round'; for (const [l, p] of [[32, [[104, 48], [96, 140], [100, 226]]], [25, [[70, 58], [140, 42], [214, 60]]], [21, [[100, 136], [150, 128], [186, 138]]], [13, [[66, 228], [100, 226], [136, 232]]], [9, [[214, 60], [220, 78], [212, 92]]]]) { c.lineWidth = l; c.beginPath(); c.moveTo(x + p[0][0], y + p[0][1]); c.quadraticCurveTo(x + p[1][0] * 2 - (p[0][0] + p[2][0]) / 2, y + p[1][1] * 2 - (p[0][1] + p[2][1]) / 2, x + p[2][0], y + p[2][1]); c.stroke(); } c.restore();
  write(c, w.text[0].slice(1), 436, 330, { size: 92, color: RED, seed: 3, fit: 520 }); let ty = 545; for (const [i, t] of w.text.slice(1).entries()) { write(c, t, 142, ty, { size: 78, color: INK, seed: 40 + i, fit: 790 }); ty += 116; }
  // how it sees itself: three wheels, a great many eyes, and in the middle a face
  const cx = W / 2 + 130, cy = 1092, eye = (ex, ey, r, a) => { c.save(); c.translate(ex, ey); c.rotate(a); c.beginPath(); c.moveTo(-r, 0); c.quadraticCurveTo(0, -r * 1.1, r, 0); c.quadraticCurveTo(0, r * 1.1, -r, 0); c.fillStyle = '#fffaf0'; c.fill(); c.strokeStyle = INK; c.lineWidth = 3.4; c.stroke(); c.beginPath(); c.arc(0, 0, r * 0.34, 0, 7); c.fillStyle = INK; c.fill(); c.restore(); };
  for (const [i, [rx, ry, a]] of [[196, 84, 0.5], [196, 84, -0.5], [150, 150, 0]].entries()) { c.save(); c.translate(cx, cy); c.rotate(a); c.strokeStyle = gold(-rx, -ry, rx, ry); c.lineWidth = 22; c.beginPath(); c.ellipse(0, 0, rx, ry, 0, 0, 7); c.stroke(); c.strokeStyle = INK; c.lineWidth = 2.4; for (const d of [-11, 11]) { c.beginPath(); c.ellipse(0, 0, rx + d, ry + d, 0, 0, 7); c.stroke(); } c.restore(); const n = 8; for (let k = 0; k < n; k++) { const t = (k + 0.5 * (i % 2)) / n * Math.PI * 2, ex = Math.cos(t) * rx, ey = Math.sin(t) * ry; eye(cx + ex * Math.cos(a) - ey * Math.sin(a), cy + ex * Math.sin(a) + ey * Math.cos(a), 17, a + t + Math.PI / 2); } }
  c.fillStyle = '#fffaf0'; c.beginPath(); for (let i = 0; i <= 40; i++) { const t = i / 40 * Math.PI * 2, r = 58 + 5 * Math.sin(i * 2.6); c[i ? 'lineTo' : 'moveTo'](cx + Math.cos(t) * r, cy + Math.sin(t) * r); } c.fill(); c.strokeStyle = INK; c.lineWidth = 3.6; c.stroke(); for (const k of [-1, 1]) { c.fillStyle = '#3a2114'; c.beginPath(); c.ellipse(cx + k * 21, cy - 3, 6.5, 8.5, 0, 0, 7); c.fill(); } pen(c, [[cx - 8, cy + 13], [cx, cy + 19], [cx + 8, cy + 13]], { color: '#3a2114', width: 4.5, seed: 8 });
  write(c, 'Ophi', 150, 1206, { size: 96, color: INK, seed: 21 }); pen(c, [[150, 1234], [250, 1224], [330, 1236]], { color: GOLD, width: 6, seed: 22 });
}

const OPHI = {
  brings: { say: ['Fear not. It is only a recipe.', '', 'You beat the cream until it remembers the sky. Then it looks at you. That part is normal.'], after: 'Give them as many eyes as you like. We always do.', card: { back: '#e8e2d2', print: 'FEAR|NOT', note: 'let them look around first', by: 'Ophi' } }, key: 'angel', who: WHO, name: 'Ophi', sheet: 'Vellum', order: 'their order', place: 'clouds', near: 0.12, wishes: WISHES, chat: CHAT, about: [3, 'Landlord.'], draw: drawPage, shiny: /(?!)/, glow: 1, beat: 300, eye: 0.70, fov: 44, close: [B(4.94, 2.06, 0.93), B(5.74, 1.63, 0.765)],
  mid: 1.0, can: '', polite: ['Fear not. After you.', 'I can go over you. I would rather not.', 'I have been waiting since before chairs.', 'After you.'], room: 'Mind the lamp. And the shelf. And him.', wrote: ['It is written. I wrote it.', 'It is written again.'], wrong: 'That is not what is written. Every eye thinks it looks lovely, though.', right: ['Oh.', 'Oh. There it is.'], other: 'I will wait. I am extremely good at it.', gift: 'It floats. Do not put it in the drawer.', bye: ['I have to go up now. Thank you for not falling down.', 'I will be good. It is sort of the job.', 'If you see a light at night, it is only me, looking at your cakes.'], door: 'There is light under the door. It is not the bill.',
};

export class Angel extends Visits {
  constructor(game) { super(game, OPHI); }
  _body() { return new Seraph(this.game.engine); }
  _wire(k) { k.onFlap = (v) => { const [n, pan] = this.near(k.root.position); if (this.shown) this.game.audio.play('wing', { vol: 0.13 * v * n, rate: 1.25 + Math.random() * 0.2, pan }); }; }
  /** small and clear, a glass bell that has learned to talk; when it announces something, rather more than that */
  voice(i, v) { const { audio } = this.game; if (this.loud) return i === 0 && this.sing(1, 0.62); audio.play('mumble', { vol: 0.13 * v + 0.02, rate: 1.72 + Math.random() * 0.16 }); if (i % 2 === 0) audio.play('furin', { vol: 0.05 * v + 0.01, rate: [1.5, 1.68, 1.89, 2.25][(Math.random() * 4) | 0], dur: 0.7 }); }
  sing(v = 0.5, r = 1) { const [n, pan] = this.near(this.k.root.position); this.game.audio.play('choir', { vol: 0.5 * v * (0.3 + 0.7 * n), rate: r, pan }); }
  _live() {}
  _shove() {}
  _outside(m) { m.rotation.y = 3.14; m.material.color.setRGB(0.86, 0.66, 0.60); this.shade.material.opacity = 0.4; }

  async _hello(door) {
    const { game, k, me } = this, { audio } = game; MIST.uMist.value = 0; this.watch = () => (k.root.visible ? k.helmet() : B(0.65, -0.1, 1.2)); const aside = this._step(0.76, 0.56, 1.1); await wait(0.45); k.place(SKY, Math.PI); k.root.visible = this.shown = true; this.gaze = null;
    if (me.n) { k.glowTo = 0.3; door.set(door.max); this.sing(0.25, 1.26); await aside; k.bowTo = 0.6; await this.tell([WHO, ['Fear not. It is only me.', 'I knocked softly this time. I practised on a cloud.', 'They asked where I go. I said: down.', 'I have thought of nothing else. I have a great deal to think with.'][(me.n - 1) % 4]]); k.bowTo = 0; k.glowTo = 0.12; return; }
    k.hide = k.hideTo = 1; k.glory = k.gloryTo = 1; k.glow = k.glowTo = 1; door.set(door.max); this.sing(0.9, 0.84); setTimeout(() => this.sing(0.6, 1.26), 240); await aside; await wait(0.7); this.loud = true; await this.tell([WHO, 'BE NOT AFRAID.', 0.5]); this.loud = false; await this.tell([LORD, 'I am not.', 0]);
    k.gloryTo = 0; k.glowTo = 0.45; k.hideTo = 0.42; k.wide = 1.4; await wait(0.8); await this.tell([WHO, 'Oh. Good.', -0.2]); k.hideTo = 0; await this.tell([WHO, 'I was.', 0.2]); await this.tell([LORD, 'Turn it down.', -0.4]); audio.play('knob', { vol: 0.2, rate: 1.3 }); k.glowTo = 0.12; k.bowTo = 0.7; await this.tell([WHO, 'Sorry. I am Ophi. I smelled sugar from quite high up.']); k.bowTo = 0;
  }
  /** a wheel is no wider than its rim, if it comes in edge first */
  async _in(k) { k.thinTo = 1; await wait(0.7); await k.walk([B(0.65, -0.30, -0.12), IN], { speed: 0.52, yaw: Math.PI / 2 - 0.2 }); k.thinTo = 0; }
  async _shoes() { const { k } = this; await this.tell([LORD, 'Shoes.', -0.4]); const feet = () => k.at(0, 0.62, 0.04); this.watch = this.gaze = feet; k.wide = 1.6; await wait(1.5); this.gaze = null; this.watch = () => k.helmet(); await this.tell([WHO, 'I have no feet.', 0.1]); await this.tell([LORD, 'Good. Less to clean.', -0.4]); }
  async _closer() { const { k } = this, x = k.root.position.x; await tween(1.1, (q) => { k.root.position.x = x - this.L.near * q; }, ease.inOut); }
  async _away() { const { k } = this, x = k.root.position.x; await tween(0.9, (q) => { k.root.position.x = x + this.L.near * q; }, ease.inOut); }
  _lifts(snd) { snd('furin', 0.16, 1.6); this.k.glowTo = 0.32; }

  async _eat({ s, c, mid, rad, snd, crumbs, w, bad, wanted }) {
    const { k } = this, bite = biter(s, c, mid, rad, { vol: 0.34 }); this.gaze = null;
    for (let i = 0; i < 3; i++) {
      k.wide = 0.7; k.bring = 1; await wait(0.62); await bite(i); k.munch = 1.3; k.bump(1); snd('cookie_bite', 0.13, 1.5); for (let j = 0; j < 3; j++) setTimeout(() => { snd('crunch_eat', 0.09, 1.6); for (let q = 0; q < 4; q++) crumbs.spawn(k.mouth(0.012), [[154, 92, 42], [217, 168, 96], [232, 206, 160]][q % 3], new V3((Math.random() - 0.5) * 0.3, 0.06 + 0.22 * Math.random(), (Math.random() - 0.5) * 0.3)); }, 120 + j * 300); await wait(0.45); k.bring = 0; await wait(1.0);
      if (i) continue; if (bad) { k.shake = 0.9; k.wide = 1.6; await this.tell([WHO, bad.line[0]]); continue; }
      k.happy = 5; k.pleasedTo = 1; k.whirlTo = 1; k.glowTo = 0.95; k.bump(2); this.sing(0.55, 1); setTimeout(() => this.sing(0.4, 1.5), 260); await wait(1.5); if (!this.me.n && !this._told) { this._told = true; await this.tell([LORD, 'Turn it down.', -0.6]); } k.glowTo = 0.25; k.whirlTo = 0; k.pleasedTo = 0.4; await this.tell([WHO, wanted ? w.taste : 'It was not written. It should have been.', 0.3]); k.happy = 0;
    }
    k.glowTo = 0.12;
  }
  /** one halo, hardly worn. It does not lie down */
  async pay() {
    const { k, game } = this, to = B(5.30, 1.78, TOP + 0.052); if (!this.ring) { this.ring = halo(0.026); this.ring.name = 'Prop_Halo'; this.ring.userData.keep = true; game.apartment.scene.add(this.ring); this.offs.push(game.engine.add((dt) => { const r = this.ring; if (!r.visible || this._fly) return; this._rt = (this._rt || 0) + dt; r.position.copy(to).y += 0.004 * Math.sin(this._rt * 1.9); r.rotation.set(0.10 * Math.sin(this._rt * 1.1), this._rt * 0.6, 0.12 * Math.cos(this._rt * 0.9)); })); }
    const r = this.ring, a = k.halo.getWorldPosition(new V3()); this._fly = true; r.visible = true; r.material.emissiveIntensity = 1.6; this.gaze = () => r.position; k.nod = 0.6; this.sing(0.25, 1.5); game.audio.play('furin', { vol: 0.2, rate: 2 }); await tween(1.7, (q) => { r.position.lerpVectors(a, to, q); r.position.y += 0.07 * Math.sin(q * Math.PI); r.rotation.set(q * Math.PI * 2, q * 5, 0); }, ease.inOut); game.audio.play('coin', { vol: 0.22, rate: 1.5, variant: 0 }); this._rt = 0; this._fly = false; r.material.emissiveIntensity = 0.7; this.gaze = null; await wait(0.6);
  }
  _ate() { if (this.ring) this.ring.visible = false; }
  _card() { return 'It shone. Somebody asked it to turn that down.'; }
  /** out, and then not along but up */
  async _out(k) { k.thinTo = 1; await wait(0.4); await k.walk([B(0.64, -0.45, -0.12), B(0.62, -1.35, -0.12)], { speed: 0.6 }); k.thinTo = 0; this.gaze = () => this.game.engine.camera.position; await k.turn(0.1); await wait(0.5); k.gloryTo = 1; k.glowTo = 0.9; k.happy = 3; this.sing(0.6, 1); setTimeout(() => this.sing(0.4, 1.26), 300); const y = k.root.position.y; await tween(3.0, (q) => { k.root.position.y = y + 3.4 * q; }, (x) => x * x * x); }
  _gone() { super._gone(); const { k } = this; k.gloryTo = k.hideTo = k.whirlTo = k.thinTo = 0; k.glory = k.hide = 0; k.glowTo = 0.12; k.fy = null; }
  home() { const { k } = this; if (k) { k.thinTo = k.hideTo = k.gloryTo = k.whirlTo = 0; k.glowTo = 0.12; k.happy = 0; this.loud = false; } super.home(); }
  dispose() { this.ring?.removeFromParent(); super.dispose(); }
}
