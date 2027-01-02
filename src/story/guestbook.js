import * as THREE from 'three';
import { tween } from '../game/motion.js';
import { write, pen, RED, PENCIL } from '../ui/sheet.js';
import { Pages, W, H, PX, PY, img } from '../ui/pages.js';
import { NAMES, RECIPES } from '../game/paper.js';

/**
 * The guest book on the shoe cupboard, under the hook where the keys used to hang. Left page: who they are, with a photograph. Right page: what
 * they like, what they do not, how fond they have grown of the place, and the recipe they brought from home, taped in. You only know what you found out.
 */
const V3 = THREE.Vector3, PI = Math.PI;
/** where: home · clue: before you have met · likes: found out visit by visit · fav: the dish they think about · brings: a recipe from home, handed over on that visit */
export const FOLK = [
  { key: 'osric', photo: 'knight', name: 'Sir Osric', where: 'a moor with one tower', clue: 'a knock made of metal', likes: ['warm things with honey', 'polite horses', 'being asked to sit'], not: 'door frames', fav: 'dorayaki', lord: 'He bumped the lamp. He said sorry to it.', brings: { id: 'shield', at: 2, card: '#cfc09a' } },
  { key: 'nagi', photo: 'octopus', name: 'Nagi', where: 'the bottom of a warm sea', clue: 'something is dripping', likes: ['round food', 'things he can hug first', 'rain'], not: 'dry towels', fav: 'seal', lord: 'I mopped. Twice.', brings: { id: 'tide', at: 2, card: '#a9c4c4' } },
  { key: 'iwao', photo: 'giant', name: 'Iwao', where: 'a very old forest', clue: 'that was not a fist, that was a hill', likes: ['anything with bees', 'sitting still', 'small voices'], not: 'being hurried', fav: 'honey', lord: 'He cannot come in. I am a little glad.', brings: { id: 'moss', at: 2, card: '#b3b48c' } },
  { key: 'rowan', photo: 'soldier', name: 'Private Rowan', and: 'and Biscuit', where: 'a road that goes on for a while', clue: 'something is scratching', likes: ['clean spoons', 'food with a face', 'when it is quiet'], not: 'loud kettles', fav: 'dirt', guess: 'dorayaki', lord: 'The dog may stay as long as he likes.', brings: { id: 'dirt', at: 2, card: '#c6b083' } },
  { key: 'claude', photo: 'claude', name: 'Claude', and: 'and the little ones', where: 'behind a lot of screens', clue: 'a very polite knock', likes: ['long lists', 'being told what it is for', 'when everybody gets one'], not: 'being called a robot', fav: 'lemon', lord: 'I have counted them three times. Three numbers.', brings: { id: 'claude', at: 2, card: '#e6d9c6' } },
  { key: 'angel', photo: 'angel', name: 'Ophi', where: 'quite high up', clue: 'there is light under the door', likes: ['food with a bottom', 'soft things', 'nobody screaming'], not: 'being looked at first', fav: 'puff', lord: 'It turned it down when I asked. Good manners.', brings: { id: 'cloud', at: 2, card: '#e8e2d2' } },
  { key: 'anubis', photo: 'anubis', name: 'Anubis', where: 'the desert, past the big one', clue: 'three knocks, all exactly the same', likes: ['anything with honey in it', 'things that weigh nothing', 'cats, officially'], not: 'being asked about the sand', fav: 'pyramid', guess: 'honey', lord: 'He weighed my tea. He said nothing. I noticed.', brings: { id: 'pyramid', at: 2, card: '#d9bf86' } },
  { key: 'usu', shop: 'rabbit', photo: 'usu', name: 'Usu', where: 'the first stall on the left', clue: 'somebody is hitting rice', likes: ['being on time', 'beans that were treated well', 'the moon'], not: 'shop-bought mochi', fav: 'mochi', guess: 'dorayaki', lord: 'He was born with that face. He is very happy.', brings: { id: 'mochi', at: 1, card: '#dccfae' } },
  { key: 'kuma', shop: 'bear', photo: 'kuma', name: 'Kuma', where: 'the stall that hums', clue: 'something smells of honey and apologies', likes: ['rain on a roof', 'when nobody is in a hurry', 'every single bee'], not: 'the word pest', fav: 'toffee', guess: 'honey', lord: 'He sends honey every winter. I never asked.', brings: { id: 'toffee', at: 1, card: '#e7c987' } },
  { key: 'saru', shop: 'monkey', photo: 'saru', name: 'Saru', where: 'the loud end of the street', clue: 'you can hear him from here', likes: ['customers', 'people who nearly became customers', 'mangoes'], not: 'whispering', fav: 'banana', guess: 'tartmango', lord: 'We do not talk about the scar. He does.', brings: { id: 'banana', at: 1, card: '#efd08a' } },
];
const RULES = ['Shoes.', 'Nobody has to pay before eating.', 'Nobody has to talk while eating.', 'If it is on fire, it goes outside.', 'You may come back.'];

export class GuestBook extends Pages {
  constructor(game) { super(1 + FOLK.length); this.game = game; }
  me(f) { return this.game.profile.data.guests?.[f.key] || { n: 0 }; }
  /** a recipe from somewhere else belongs to you from the visit it was handed over */
  brought(id) { return !!RECIPES[id] && FOLK.some((f) => f.brings?.id === id && this.me(f).n >= f.brings.at); }
  /** somebody ate something here: worth writing down */
  ate(key, id, wanted) { const g = this.game.profile.data.guests?.[key]; if (!g) return; (g.ate ||= {})[id] = (g.ate[id] || 0) + 1; if (wanted) (g.liked ||= {})[id] = 1; this.stale(); }
  stale() { for (const n of this.pages.keys()) this._draw(n); }
  fond(f) { const m = this.me(f); return Math.min(5, m.n + (m.liked?.[f.fav] ? 1 : 0)); }

  async place() {
    const { game } = this, apt = game.apartment, top = new THREE.Box3().setFromObject(apt.nodes.Getabako_Top), { input, walker } = game;
    const root = this.root = new THREE.Group(); root.name = 'Prop_GuestBook'; root.userData.keep = true; root.position.set(0.200, top.max.y + 0.0005, -0.560); root.rotation.y = PI / 2 + 0.05; apt.scene.add(root); this._bind(root, 0x4a5c40); this.light(0.10); root.traverse((o) => { if (o.isMesh) { o.castShadow = o.receiveShadow = true; o.userData.keep = true; } }); for (const o of this.leaf) o.castShadow = false;
    // the ribbon that keeps the place
    const rib = new THREE.Mesh(new THREE.PlaneGeometry(0.007, 0.052, 1, 10), new THREE.MeshStandardMaterial({ color: 0x8c2a20, roughness: 0.8, side: THREE.DoubleSide })), P = rib.geometry.attributes.position; for (let i = 0; i < P.count; i++) { const v = 0.5 - P.getY(i) / 0.052; P.setXYZ(i, P.getX(i) + Math.sin(v * 4) * 0.004, 0.0140 - 0.0135 * Math.min(1, Math.max(0, v - 0.12) * 2.2) ** 1.6, H / 2 - 0.006 + v * 0.050); } rib.geometry.computeVertexNormals(); rib.raycast = () => {}; root.add(rib);
    const all = new THREE.Mesh(new THREE.BoxGeometry(W * 2, 0.03, H), new THREE.MeshBasicMaterial({ visible: false })); all.position.y = 0.012; all.userData.pickable = true; root.add(all); input.register(all, { cursor: 'hover', label: 'the guest book', enabled: () => walker.on && !walker.still && !this.open && !game.life?.cooking, onClick: () => this.read() });
    const ready = () => this.open && !this.turning; for (const s of [-1, 1]) { const o = new THREE.Mesh(new THREE.BoxGeometry(W * 0.86, 0.004, H), new THREE.MeshBasicMaterial({ visible: false })); o.position.set(s * W * 0.56, 0.019, 0); o.userData.pickable = true; root.add(o); input.register(o, { cursor: 'hover', label: s < 0 ? 'back' : 'turn the page', enabled: () => ready() && (s < 0 ? this.at > 0 : this.at < this.spreads - 1), onClick: () => this.turn(s) }); }
    input.on((t, e) => { if (!this.open || t !== 'key') return; if (e === 'Escape') this._shut?.(); if ((e === 'KeyD' || e === 'ArrowRight') && ready() && this.at < this.spreads - 1) this.turn(1); if ((e === 'KeyA' || e === 'ArrowLeft') && ready() && this.at > 0) this.turn(-1); });
    this.at = Math.max(0, 1 + FOLK.findLastIndex((f) => this.me(f).n > 0)); this._show(); return this;
  }
  async read() {
    const { game } = this, { walker, rig, input, overlay: ov, audio, engine } = game; if (this.open || walker.still) return; walker.pause(true); walker.on = false; input.release(); input.unlock(); const was = { p: rig.pos.clone(), t: rig.target.clone(), f: rig.fov ?? engine.camera.fov }; audio.play('cloth', { vol: 0.2 }); this.stale();
    const at = (x, y, z) => this.root.localToWorld(new V3(x, y, z)); engine.focus(0.50, 0.6, 0); tween(1.0, (e) => this.light(0.10 + 0.40 * e)); await rig.goTo(at(0, 0.440, 0.150), at(0, 0.0, 0.008), { fov: 36, duration: 1.1 }); this.open = true;
    await new Promise((res) => { this._shut = res; this.bye = ov.hint('close it', { anchor: () => at(-W - 0.070, 0.0, H / 2 - 0.028), choice: () => { if (!this.turning) res(); } }); }); this.bye.remove(); this._shut = null; this.open = false; input.release(); audio.play('page_turn', { vol: 0.2, rate: 0.8 }); engine.focus(2.6, 4, 0); tween(0.8, (e) => this.light(0.50 - 0.40 * e));
    await rig.goTo(was.p, was.t, { fov: was.f, duration: 0.9 }); walker.on = true; walker.pause(false); input.lock();
  }

  async _draw(n) {
    const { x, t, left } = await this._paper(n), cx = PX / 2 + (left ? -14 : 14), f = FOLK[(n >> 1) - 1]; await document.fonts.load('600 40px Hand').catch(() => {});
    if (n === 0) { write(x, 'Guests', cx, 330, { size: 128, align: 'center', seed: 4 }); pen(x, [[200, 372], [380, 360], [560, 376]], { color: RED, width: 6 }); write(x, 'who came, what they ate,', cx, 480, { size: 46, align: 'center', seed: 2, color: PENCIL }); write(x, 'and what I should remember.', cx, 538, { size: 46, align: 'center', seed: 6, color: PENCIL }); }
    else if (n === 1) { write(x, 'House rules', 96, 190, { size: 74, seed: 9 }); pen(x, [[96, 216], [260, 208], [470, 220]], { color: RED, width: 5 }); RULES.forEach((r, i) => { write(x, `${i + 1}.`, 96, 330 + i * 98, { size: 44, color: RED, seed: 20 + i }); write(x, r, 156, 330 + i * 98, { size: 42, seed: 30 + i, fit: 540 }); }); write(x, 'Daifuku, landlord', PX - 90, 900, { size: 48, align: 'right', seed: 8 }); }
    else await (left ? this._who(x, f, cx, n) : this._what(x, f, n)); t.needsUpdate = true;
  }
  /** a photograph, held by two bits of tape */
  _print(x, im, cx, cy, w, h, a, back = '#d8c9aa') {
    const m = 16; x.save(); x.translate(cx, cy); x.rotate(a); x.shadowColor = 'rgba(50,32,14,.45)'; x.shadowBlur = 16; x.shadowOffsetY = 7; x.fillStyle = '#f6f0e2'; x.fillRect(-w / 2 - m, -h / 2 - m, w + m * 2, h + m * 2); x.shadowColor = 'transparent'; x.fillStyle = back; x.fillRect(-w / 2, -h / 2, w, h); if (im) { const k = Math.max(w / im.width, h / im.height); x.beginPath(); x.rect(-w / 2, -h / 2, w, h); x.clip(); x.drawImage(im, -im.width * k / 2, -im.height * k / 2, im.width * k, im.height * k); } x.restore();
    x.save(); x.translate(cx, cy); x.rotate(a); x.fillStyle = 'rgba(226,204,148,.80)'; for (const [dx, r] of [[-w / 2, -0.7], [w / 2, 0.66]]) { x.save(); x.translate(dx, -h / 2 - 6); x.rotate(r); x.fillRect(-46, -15, 92, 30); x.restore(); } x.restore();
  }
  async _who(x, f, cx, n) {
    const m = this.me(f), a = (n % 4 ? 1 : -1) * 0.022;
    if (!m.n && !m.here) { x.strokeStyle = 'rgba(77,69,58,.5)'; x.lineWidth = 3; x.setLineDash([16, 13]); x.strokeRect(cx - 240, 130, 480, 480); x.setLineDash([]); write(x, 'not met yet', cx, 385, { size: 52, align: 'center', color: PENCIL, seed: n }); write(x, `Daifuku says: ${f.clue}.`, cx, 700, { size: 38, align: 'center', color: PENCIL, seed: n + 3, fit: 620 }); return; }
    this._print(x, await img(`/assets/guests/${f.photo}.webp`), cx, 352, 500, 500, a); write(x, f.name, cx, 726, { size: 80, align: 'center', seed: n + 1, fit: 620 }); let y = 726; if (f.and) write(x, f.and, cx, y += 58, { size: 44, align: 'center', color: PENCIL, seed: n + 2 }); write(x, `from ${f.where}`, cx, y += 62, { size: 38, align: 'center', color: PENCIL, seed: n + 4, fit: 620 });
    const k = this.fond(f); for (let i = 0; i < 5; i++) this._heart(x, cx + (i - 2) * 72, y + 72, 25, i < k, n * 5 + i);
  }
  /** drawn with the red pen; coloured in with the same pen when it is earned */
  _heart(x, cx, cy, s, on, seed) {
    const P = Array.from({ length: 21 }, (_, i) => { const a = PI + i / 20 * PI * 2, q = Math.sin(a); return [cx + s * q * q * q * 1.02, cy - s * (0.86 * Math.cos(a) - 0.34 * Math.cos(2 * a) - 0.13 * Math.cos(3 * a) - 0.05 * Math.cos(4 * a))]; }); x.save(); if (!on) x.globalAlpha = 0.34;
    if (on) { x.save(); x.beginPath(); P.forEach(([a, b], i) => (i ? x.lineTo(a, b) : x.moveTo(a, b))); x.clip(); for (let i = -6; i <= 6; i++) pen(x, [[cx + i * 6 - 20, cy + s * 1.1], [cx + i * 6 + 2, cy], [cx + i * 6 + 18, cy - s * 1.1]], { color: RED, width: 5.2, seed: seed + i + 9 }); x.restore(); } pen(x, P, { color: on ? RED : PENCIL, width: 4.2, seed }); x.restore();
  }
  async _what(x, f, n) {
    const m = this.me(f), L = 84; if (!m.n) { write(x, m.here ? 'sitting at my table right now.' : '', L, 300, { size: 42, color: PENCIL, seed: n }); return; }
    const head = (s, y) => { write(x, s, L, y, { size: 46, color: RED, seed: n + y }); };
    head('likes', 140); f.likes.forEach((s, i) => write(x, i < m.n ? s : '. . .', L + 26, 200 + i * 54, { size: 41, seed: n + i * 3, color: i < m.n ? undefined : PENCIL, fit: 590 }));
    head('not so much', 394); write(x, m.n > 1 ? f.not : '. . .', L + 26, 452, { size: 41, seed: n + 8, color: m.n > 1 ? undefined : PENCIL, fit: 590 });
    const fav = this.brought(f.fav) || !f.guess ? f.fav : f.guess, known = m.liked?.[fav] || m.n > 2; head('favourite', 536); write(x, known ? NAMES[fav] : 'I will find out', L + 26, 594, { size: 44, seed: n + 11, color: known ? undefined : PENCIL, fit: 590 }); if (known) pen(x, [[L + 24, 612], [L + 160, 606], [L + 300, 614]], { color: RED, width: 4 });
    const b = f.brings; if (b && this.brought(b.id)) { const d = await img(`/assets/ui/dish_${b.id}.webp`); x.save(); x.translate(PX / 2 + 12, 806); x.rotate(0.018); x.shadowColor = 'rgba(50,32,14,.42)'; x.shadowBlur = 14; x.shadowOffsetY = 6; x.fillStyle = b.card || '#cbb78c'; x.fillRect(-300, -122, 600, 262); x.shadowColor = 'transparent'; x.strokeStyle = 'rgba(70,52,26,.35)'; x.lineWidth = 2; x.strokeRect(-288, -110, 576, 238); if (d) { const k = Math.min(210 / d.width, 200 / d.height); x.drawImage(d, -190 - d.width * k / 2, 8 - d.height * k / 2, d.width * k, d.height * k); } write(x, NAMES[b.id], -66, -46, { size: 44, seed: 5, fit: 340 }); RECIPES[b.id].items.slice(0, 4).forEach(([, en, q], i) => { write(x, en, -66, 2 + i * 36, { size: 29, seed: 40 + i, fit: 240, color: PENCIL }); }); x.fillStyle = 'rgba(226,204,148,.80)'; for (const [dx, r] of [[-296, -0.7], [296, 0.66]]) { x.save(); x.translate(dx, -120); x.rotate(r); x.fillRect(-46, -15, 92, 30); x.restore(); } x.restore(); }
    else { write(x, f.lord, L, 760, { size: 38, color: PENCIL, seed: n + 17, fit: 600 }); write(x, 'Daifuku', PX - 90, 820, { size: 34, align: 'right', color: PENCIL, seed: n + 18 }); }
  }
}
