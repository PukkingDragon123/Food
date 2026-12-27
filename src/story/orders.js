import * as THREE from 'three';
import { write, pen, paper, tick, INK, PENCIL, RED } from '../ui/sheet.js';

/** What the landlord would like, in the order he thinks of it. He writes it down and tapes it to the freezer. */
export const ORDERS = [
  { want: 'dorayaki', text: ['A dorayaki, please.', 'Round. Beans inside.', 'I will know.'], pay: 400, ask: 'I would like a dorayaki.', thanks: 'Round. Beans inside. You can stay.' },
  { want: 'bear', text: ['Biscuits.', 'With faces, so that I am', 'not eating alone.'], pay: 300, ask: 'Biscuits next. The ones that look at you.', thanks: 'We had a long talk. Now they are gone.' },
  { want: 'honey', text: ['Something with honey.', 'The market is behind the', 'shoe cupboard. Mind your head.'], pay: 500, ask: 'Something with honey. For my cough.', thanks: 'The cough is better. It may come back on Thursday.' },
  { want: 'tart', text: ['Strawberries, on a tart.', 'Do not eat them on the way.', 'I count.'], pay: 500, ask: 'A strawberry tart. I count the strawberries.', thanks: 'All there. I counted twice.' },
  { want: 'puff', text: ['Cream puffs.', 'Fill them until they', 'look worried.'], pay: 600, ask: 'Cream puffs. Fill them until they look worried.', thanks: 'Very worried. Very good.' },
  { want: 'lemon', text: ['Something cold, with', 'a lemon around it.', 'It is not even summer.'], pay: 600, ask: 'Something cold, in a lemon.', thanks: 'My teeth hurt. Another.' },
  { want: 'hedgehog', text: ['The ones with spines.', 'I had an uncle like that.'], pay: 500, ask: 'The spiny biscuits. For my uncle.', thanks: 'Just like him. Softer inside.' },
  { want: 'seal', text: ['The seals.', 'On the blue glass, please.', 'They get homesick.'], pay: 800, ask: 'The seals. On the blue glass.', thanks: 'It looked at me the whole time.' },
  { want: 'tartgrape', text: ['Grapes.', 'On a tart, not in a glass.', 'The doctor was clear.'], pay: 700, ask: 'Grapes, on a tart. Doctor said.', thanks: 'The doctor would cry.' },
  { want: 'tartcat', text: ['The tart with the cat.', 'Do not tell the cat', 'on the third floor.'], pay: 700, ask: 'The one with the cat on it.', thanks: 'Not a word upstairs.' },
  { want: 'tartmango', text: ['Mango.', 'I read about it in a magazine', 'from 1974.'], pay: 700, ask: 'Mango. I have waited since 1974.', thanks: 'Worth it. Most of 1974 was not.' },
];
const W = 1080, H = 1480;

/** the note itself, big enough to read when you hold it up */
export async function drawNote(ctx, { order, done = 0, price = true }) {
  await document.fonts.load('600 40px Hand').catch(() => {}); await paper(ctx, true); let y = 330; const size = order.text.some((t) => t.length > 26) ? 66 : 78;
  for (const [i, t] of order.text.entries()) { write(ctx, t, 116, y, { size: i ? size * 0.86 : size * 1.18, color: INK, seed: 30 + i, fit: 860 }); y += size * (i ? 1.62 : 1.9); }
  if (price) { y += 46; write(ctx, `I will pay ${(order.pay + 0).toLocaleString('en-US')} yen on top.`, 116, y, { size: 46, color: PENCIL, seed: 51 }); pen(ctx, [[116, y + 22], [360, y + 17], [560, y + 24]], { color: RED, width: 3, seed: 6 }); }
  write(ctx, 'D.', 716, 1090, { size: 120, color: INK, seed: 9 }); ctx.save(); ctx.translate(905, 1062); ctx.rotate(-0.2); paw(ctx, 7.2); ctx.restore();
  if (done > 0) pen(ctx, tick(560, 640, 430), { color: RED, width: 22, seed: 2, upto: done });
}
/** a thumb, or what he has of one */
function paw(ctx, k) {
  ctx.save(); ctx.scale(k, k); ctx.globalCompositeOperation = 'multiply'; ctx.fillStyle = '#a8412c'; ctx.globalAlpha = 0.72; const e = (x, y, a, b, r = 0) => { ctx.beginPath(); ctx.ellipse(x, y, a, b, r, 0, 7); ctx.fill(); };
  ctx.beginPath(); ctx.moveTo(0, -1.4); ctx.bezierCurveTo(5, -2, 8.4, 3, 7, 6.6); ctx.bezierCurveTo(5.8, 9.4, 2.6, 7.2, 0, 7.2); ctx.bezierCurveTo(-2.6, 7.2, -5.8, 9.4, -7, 6.6); ctx.bezierCurveTo(-8.4, 3, -5, -2, 0, -1.4); ctx.fill(); e(-7.9, -2.4, 2.1, 3, -0.5); e(-3, -6, 2.2, 3.3, -0.14); e(3, -6, 2.2, 3.3, 0.14); e(7.9, -2.4, 2.1, 3, 0.5); ctx.restore();
}

/** Keeps the note on the freezer up to date, and knows what he is waiting for. */
export class Orders {
  constructor(game) {
    this.game = game; const d = game.profile.data; d.orders ??= 0; const N = game.apartment.nodes, door = N.Fridge_FreezerDoor; this.cv = Object.assign(document.createElement('canvas'), { width: 540, height: 740 }); this.tex = new THREE.CanvasTexture(this.cv); this.tex.colorSpace = THREE.SRGBColorSpace; this.tex.anisotropy = 8;
    const w = 0.092, h = w * H / W, g = new THREE.PlaneGeometry(w, h, 14, 18), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const u = p.getX(i) / w * 2, v = p.getY(i) / h * 2; p.setZ(i, 0.0008 + 0.0075 * Math.max(0, -v - 0.1) ** 2 * (1 + 0.5 * u) + 0.0022 * Math.max(0, u - v - 0.9) ** 2); } g.computeVertexNormals();
    this.mesh = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ map: this.tex, roughness: 0.94, side: THREE.DoubleSide })); this.mesh.castShadow = this.mesh.receiveShadow = true; this.mesh.name = 'LandlordNote'; this.mesh.userData.cloth = true;
    this.mesh.position.set(2.812, 1.050, -2.5525); this.mesh.rotation.z = -0.045; game.apartment.scene.add(this.mesh); if (door) { door.updateWorldMatrix(true, false); door.attach(this.mesh); }
  }
  get now() { return ORDERS[this.game.profile.data.orders] || null; }
  async refresh(done = 0) { const o = this.now; this.mesh.visible = !!o; if (!o) return; const c = Object.assign(document.createElement('canvas'), { width: W, height: H }); await drawNote(c.getContext('2d'), { order: o, done }); this.cv.getContext('2d').drawImage(c, 0, 0, 540, 740); this.tex.needsUpdate = true; }
  /** he has eaten it: the note is ticked and the next one is already being written */
  async done() { const d = this.game.profile.data, o = this.now; d.orders++; await this.refresh(); return o; }
}
