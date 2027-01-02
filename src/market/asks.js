import * as THREE from 'three';
import { B } from '../core/assets.js';
import { write, pen, paper, INK, PENCIL, RED } from '../ui/sheet.js';
import { NAMES } from '../game/paper.js';

/**
 * The three on the street get hungry too. Each has a slip of paper standing on the counter that says what they would like; once you have read it, a
 * copy hangs on the shoe cupboard at home. Bring it, and they pay in coins, in goods, and the first time in the one recipe they are proud of.
 * want: the dish · text: the slip · ask/taste/thanks: what they say · wares: three baskets of this, on the house
 */
export const ASKS = {
  rabbit: { key: 'usu', name: 'Usu', wares: 'azuki', paper: '#e9dfc6', list: [
    { want: 'dorayaki', text: ['Dorayaki.', 'With MY beans in it.', 'I want to see where they ended up.'], pay: 500, ask: 'So that is where my beans went.', taste: 'They look happy. I did not expect that.', thanks: 'Sit. No, stand. I am going to teach you something.' },
    { want: 'mochi', text: ['Mochi. Pounded.', 'Not stirred. Not bought.', 'I will hear the difference.'], pay: 900, ask: 'I heard you pounding from here.', taste: 'Hm. It stretches. He stretches too, up there.', thanks: 'The moon asked who made it. I said: a friend. Do not make it strange.' },
    { want: 'seal', text: ['The white beans, as seals.', 'Somebody told me. I said prove it.'], pay: 800, ask: 'You made my beans look at me.', taste: 'Smooth. I am not crying. Flour.', thanks: 'Proven.' },
    { want: 'hedgehog', text: ['The spiny ones.', 'Crunchy. For my teeth.', 'They keep growing.'], pay: 700, ask: 'Good. A challenge.', taste: 'My teeth say thank you. They rarely say anything.', thanks: 'Come back when they have grown.' } ] },
  bear: { key: 'kuma', name: 'Kuma', wares: 'honey', paper: '#ecd59a', list: [
    { want: 'honey', text: ['Oh, hello.', 'The bees would like to know', 'what you do with their honey.', 'And I would like to eat it.'], pay: 600, ask: 'Is that for me? Is that their honey? Oh.', taste: 'Oh. Oh no. It is so good. I will have to tell all of them.', thanks: 'There is something I make when it rains. May I show you?' },
    { want: 'toffee', text: ['The rainy day toffee.', 'I ate mine.', 'I am sorry. It was raining.'], pay: 1000, ask: 'You made the holes! Look at the holes.', taste: 'It sings when you bite it. Did you hear? Listen.', thanks: 'The queen wants the recipe. I said she already has it.' },
    { want: 'bear', text: ['The biscuits that are bears.', 'I will not take it personally.'], pay: 600, ask: 'Hello, little one. Hello. Oh, this is difficult.', taste: 'I started with the feet. So that he could not see.', thanks: 'He was very brave.' },
    { want: 'dorayaki', text: ['Something round and warm.', 'It is a big evening', 'for a small lamp.'], pay: 600, ask: 'It is warm. You carried it warm.', taste: 'It tastes like somebody waited for me.', thanks: 'Thank you. I will carry that home too.' } ] },
  monkey: { key: 'saru', name: 'Saru', wares: 'mango', paper: '#f0cf8e', list: [
    { want: 'tartmango', text: ['BEST FRIEND!', 'The mango one. With the chick.', 'For research.'], pay: 700, ask: 'My mango! Look at you. You went to school!', taste: 'I sold this for five hundred. I am a fool. A happy fool.', thanks: 'Now I show you a secret. I sell it to nobody. Only to everybody, in summer.' },
    { want: 'banana', text: ['You know what.', 'On a stick.', 'You KNOW what.'], pay: 1000, ask: 'It has my face! Almost. Mine has more history.', taste: 'Crack, then soft. Like me, before breakfast.', thanks: 'We could open a stall. You work, I shout.' },
    { want: 'tart', text: ['The strawberry bear.', 'Tell Kuma nothing.', 'He gets ideas.'], pay: 700, ask: 'Shh. Under the counter. Quick.', taste: 'The hat was a strawberry! They are so well dressed.', thanks: 'This never happened. Same time next week?' },
    { want: 'puff', text: ['Something with too much cream.', 'I have a white shirt on.', 'I like danger.'], pay: 800, ask: 'Careful. It is loaded.', taste: 'It got me. It got me right in the history.', thanks: 'Worth a shirt.' } ] },
};
export const PAPER = { w: 0.088, h: 0.088 * 1.37 };
const W = 1080, H = 1480, SPOT = { rabbit: [[-1.665, 3.255], 1.5708], bear: [[1.735, 4.72], -1.5708], monkey: [[-1.70, 9.045], 1.5708] };

/** Each in their own hand: Usu with a brush and no patience, Kuma small and careful with a bee, Saru with everything he has. */
export async function drawAsk(ctx, { who, a, extra = true }) {
  const K = ASKS[who]; await document.fonts.load('600 40px Hand').catch(() => {}); await paper(ctx, true); ctx.save(); ctx.globalCompositeOperation = 'multiply'; ctx.fillStyle = K.paper; ctx.globalAlpha = 0.8; ctx.fillRect(0, 0, W, H); ctx.restore();
  if (who === 'bear') { ctx.save(); ctx.globalCompositeOperation = 'multiply'; for (const [x, y, r] of [[905, 250, 74], [955, 372, 34], [170, 1290, 58]]) { const g = ctx.createRadialGradient(x - r * 0.2, y - r * 0.2, r * 0.2, x, y, r); g.addColorStop(0, 'rgba(224,150,40,.34)'); g.addColorStop(0.86, 'rgba(206,120,20,.52)'); g.addColorStop(1, 'rgba(206,120,20,0)'); ctx.fillStyle = g; ctx.beginPath(); ctx.ellipse(x, y, r, r * 0.94, 0.3, 0, 7); ctx.fill(); } ctx.restore(); }
  let y = 360; const big = who === 'monkey' ? 128 : who === 'rabbit' ? 118 : 84, small = who === 'bear' ? 70 : 76;
  a.text.forEach((t, i) => { const s = i ? small : big; write(ctx, t, 116, y, { size: s, color: INK, seed: 70 + i * 5 + who.length, fit: 850 }); y += s * 1.1 + 52; });
  if (who === 'monkey') pen(ctx, [[112, 392], [420, 380], [760, 396]], { color: RED, width: 9, seed: 3 });
  if (who === 'bear') { ctx.save(); ctx.translate(770, 1120); bee(ctx, 3.4); ctx.restore(); pen(ctx, [[300, 1180], [420, 1120], [500, 1210], [590, 1110], [690, 1130]], { color: PENCIL, width: 4, seed: 5 }); }
  if (extra) write(ctx, `${a.pay.toLocaleString('en-US')} yen, and three baskets.`, 116, Math.max(y + 40, 900), { size: 48, color: PENCIL, seed: 51 }); write(ctx, K.name, 940, 1240, { size: 104, color: who === 'rabbit' ? INK : RED, align: 'right', seed: 9 });
}
function bee(x, k) { x.scale(k, k); const e = (a, b, r, s, t = 0) => { x.beginPath(); x.ellipse(a, b, r, s, t, 0, 7); }; x.lineWidth = 1.3; x.strokeStyle = '#3d342a'; e(-3, -11, 5, 9, -0.5); x.stroke(); e(6, -11, 5, 9, 0.4); x.stroke(); e(0, 0, 14, 8.5); x.fillStyle = 'rgba(226,160,42,.85)'; x.fill(); x.stroke(); for (const q of [-4, 2, 7]) { x.beginPath(); x.moveTo(q, -8); x.quadraticCurveTo(q + 2, 0, q, 8); x.lineWidth = 2.4; x.stroke(); } }

export class Asks {
  constructor(game) { this.game = game; const G = game.profile.data.guests ||= {}; for (const k of Object.values(ASKS)) G[k.key] ||= { n: 0 }; this.slip = {}; this.home = {}; }
  me(who) { return this.game.profile.data.guests[ASKS[who].key]; }
  /** what they would like next; when the list is through, it starts again after the first two */
  now(who) { const L = ASKS[who].list, n = this.me(who).n; return L[n < L.length ? n : 2 + (n - L.length) % (L.length - 2)]; }
  /** who has asked for this dish, as far as you know */
  wants(dish) { return Object.keys(ASKS).find((w) => this.me(w).asked && this.now(w).want === dish && NAMES[dish]) || null; }
  read(who) { const m = this.me(who); if (!m.asked) { m.asked = true; this.game.profile.store(); } this.draw(who); }
  async done(who) { const m = this.me(who), a = this.now(who); m.n++; m.asked = false; (m.liked ||= {})[a.want] = 1; await this.game.profile.store(); await this.draw(who); return a; }

  _paper() {
    const cv = Object.assign(document.createElement('canvas'), { width: 540, height: 740 }), tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8; const { w, h } = PAPER, g = new THREE.PlaneGeometry(w, h, 12, 16), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const u = p.getX(i) / w * 2, v = p.getY(i) / h * 2; p.setZ(i, 0.0006 + 0.006 * Math.max(0, -v - 0.2) ** 2 * (1 - 0.5 * u) + 0.002 * Math.max(0, u - v - 0.8) ** 2); } g.computeVertexNormals();
    const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ map: tex, roughness: 0.94, side: THREE.DoubleSide })); m.castShadow = m.receiveShadow = true; m.userData.cloth = true; m.userData.cv = cv; m.name = 'AskSlip'; return m;
  }
  async draw(who) { const c = Object.assign(document.createElement('canvas'), { width: W, height: H }); await drawAsk(c.getContext('2d'), { who, a: this.now(who) }); for (const m of [this.slip[who], this.home[who]]) if (m) { m.userData.cv.getContext('2d').drawImage(c, 0, 0, 540, 740); m.material.map.needsUpdate = true; } if (this.home[who]) this.home[who].visible = !!this.me(who).asked; }

  /** on their counters, each in a split stick of bamboo */
  stand(market) {
    const { input } = this.game, cane = new THREE.MeshStandardMaterial({ color: 0xa98a4c, roughness: 0.7 }), clay = new THREE.MeshStandardMaterial({ color: 0x5b4636, roughness: 0.95 }), ray = new THREE.Raycaster(), solid = []; market.scene.updateMatrixWorld(true); market.scene.traverse((o) => { if (o.isMesh && /^Mk_(Raw|Beam)/.test(o.name)) solid.push(o); });
    for (const [who, [[x, y], ry]] of Object.entries(SPOT)) {
      const G = new THREE.Group(), m = this.slip[who] = this._paper(), at = B(x, y, 1.3); ray.set(at, new THREE.Vector3(0, -1, 0)); const hit = ray.intersectObjects(solid, false)[0]; at.y = hit ? hit.point.y : 0.74; G.position.copy(at); G.rotation.y = ry; G.name = 'Ask_' + who;
      const stick = new THREE.Mesh(new THREE.CylinderGeometry(0.0034, 0.0042, 0.175, 9).translate(0, 0.0875, 0), cane), foot = new THREE.Mesh(new THREE.LatheGeometry([[0, 0], [0.019, 0], [0.021, 0.006], [0.015, 0.017], [0.006, 0.020], [0, 0.020]].map(([a, b]) => new THREE.Vector2(a, b)), 22), clay); for (const o of [stick, foot]) { o.castShadow = o.receiveShadow = true; o.raycast = () => {}; } const lean = new THREE.Group(); lean.rotation.x = -0.22; m.position.set(0, 0.128, 0.0046); lean.add(stick, m); G.add(lean, foot); market.scene.add(G);
      market.note(m, { label: 'a note', onClick: () => this.show(who, market) }); this.draw(who);
    } void input;
  }
  async show(who, market) {
    const { game } = this, { overlay: ov, walker } = game, a = this.now(who), slip = market ? this.slip[who] : this.home[who]; if (market) { if (market.busy) return null; market.busy = true; } walker.pause(true); game.input.release(); slip.visible = false; game.audio.play('page_turn', { vol: 0.3, rate: 1.2 }); const yes = await ov.sheet.show('note', { draw: (c) => drawAsk(c, { who, a }) }); slip.visible = true; walker.pause(false); if (market) { market.busy = false; if (yes) { this.read(who); market.speak(who, { rabbit: 'Good. Do not rush. Rush.', bear: 'Really? Oh, thank you. No hurry. I am only a bit hungry.', monkey: 'I knew it! I told everybody already.' }[who]); } } game.input.lock(); return yes ? a : null;
  }
  /** at home: a copy of what you promised, stuck to the shoe cupboard. A click reads it, and then you can cook it. */
  hang(door, cook) {
    const { game } = this, spot = door.slips(); Object.keys(ASKS).forEach((who, i) => { const m = this.home[who] = this._paper(); m.userData.keep = true; m.position.copy(spot[i].pos); m.quaternion.copy(spot[i].quat); m.rotateZ((i - 1) * 0.05); game.apartment.scene.add(m); m.visible = false; spot[i].on?.attach(m); game.input.register(m, { cursor: 'hover', label: `${ASKS[who].name}'s note`, enabled: () => m.visible && game.walker.on && !game.walker.still && !game.life.cooking, onClick: async () => { const a = await this.show(who); if (a) cook(a.want); } }); if (this.me(who).asked) this.draw(who); });
  }
}
