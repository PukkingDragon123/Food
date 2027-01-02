import * as THREE from 'three';
import { GroundedSkybox } from 'three/addons/objects/GroundedSkybox.js';
import { B } from '../core/assets.js';
import { arc, tween, ease, wait } from '../game/motion.js';
import { verdict } from '../game/fails.js';
import { write, pen, paper } from '../ui/sheet.js';
import { Knight } from './knight.js';
import { biter, flop } from './serve.js';
import { FOLK } from './guestbook.js';
import { recipeCard, gift } from './recipe.js';
import { NAMES, RECIPES } from '../game/paper.js';
import { Crumbs } from '../game/finish.js';

/**
 * Somebody at the door. The first of them is Sir Osric, who followed the smell for three days and has not been able to take
 * his helmet off since the spring. He knocks, you open, he walks in, kneels at the low table and puts what he wants in
 * writing. He waits for as long as it takes; he has waited longer for less.
 */
export const V3 = THREE.Vector3, Y = new V3(0, 1, 0), TOP = 0.3425, clamp = THREE.MathUtils.clamp, S = THREE.MathUtils.smoothstep;
export const OUT = B(0.52, -0.80, -0.12), STEP = B(0.62, -1.26, -0.12), IN = B(0.64, 0.42, -0.12), SEAT = B(5.86, 1.62, 0), WEST = -Math.PI / 2, NOTE = B(5.335, 1.395, TOP + 0.0015), PLATE = B(5.43, 1.63, TOP), TABLE = B(5.15, 1.65, TOP), LORD = 'Daifuku';


const WISHES = [
  { want: 'dorayaki', text: ['To the cook.', 'One small shield. Round, soft,', 'with beans inside.', 'It must fit through here:'], gap: true, pay: 700, ask: 'A small round shield. Soft. With beans inside.', taste: 'It is warm in here now.', thanks: 'I have been paid worse for real shields.' },
  { want: 'bear', text: ['To the cook.', 'I was told of bears. Small', 'ones, made with butter.', 'I would like to win for once.'], pay: 600, ask: 'The bears. The small ones.', taste: 'He did not fight back.', thanks: 'A brave bear. All of them were.' },
  { want: 'shield', text: ['To the cook.', 'You have the lion now.', 'Six small shields, please.', 'I will lose to all of them.'], pay: 1100, ask: 'The shields of my house. All six.', taste: 'It is Sunday in here.', thanks: 'My mother would have liked your kitchen. She would have moved the table.' },
  { want: 'puff', text: ['To the cook.', 'Clouds. Filled ones.', 'What does not fit under,', 'I will push through the holes.'], pay: 900, ask: 'Clouds. Filled ones.', taste: 'There is cream on the inside. Leave it.', thanks: 'I will find some of it tomorrow.' },
  { want: 'lemon', text: ['To the cook.', 'Something cold. It is always', 'summer in here.', 'I mean the helmet.'], pay: 900, ask: 'Something cold. For in here.', taste: 'I can feel my face. Good evening, face.', thanks: 'It rained in my helmet. Thank you.' },
  { want: 'tart', text: ['To the cook.', 'A crown, with red stones,', 'that a man can eat.', 'I will not tell the king.'], pay: 900, ask: 'The crown with the red stones.', taste: 'So this is what kings do all day.', thanks: 'Long live the cook.' },
];
const CHAT = ['It was a perfect fit. The blacksmith cried.', 'It whistles when I run. I no longer run.', 'There is a spider in here. We are on good terms.', 'I took it off once. No. I dreamed that.', 'Is the badger your squire.', 'I am told my face was fine.', 'I can see your ear, a cup, and Tuesday.'];

/** his order, on what was left of a parchment */
async function drawWish(ctx, w) {
  const W = ctx.canvas.width, H = ctx.canvas.height; await document.fonts.load('600 40px Hand').catch(() => {}); await paper(ctx, false); ctx.save(); ctx.globalCompositeOperation = 'multiply'; const g = ctx.createRadialGradient(W * 0.48, H * 0.44, W * 0.2, W / 2, H / 2, W * 0.95); g.addColorStop(0, '#fbeac2'); g.addColorStop(0.62, '#efd49c'); g.addColorStop(1, '#b8894a'); ctx.fillStyle = g; ctx.fillRect(0, 0, W, H); ctx.globalAlpha = 0.10; for (let i = 0; i < 70; i++) { const x = (Math.sin(i * 91.7) * 0.5 + 0.5) * W, y = (Math.sin(i * 47.3 + 2) * 0.5 + 0.5) * H, r = 12 + (i * 37) % 90; const s = ctx.createRadialGradient(x, y, 0, x, y, r); s.addColorStop(0, '#8a5f2c'); s.addColorStop(1, 'rgba(138,95,44,0)'); ctx.fillStyle = s; ctx.fillRect(x - r, y - r, r * 2, r * 2); } ctx.restore();
  const sepia = '#3b2110'; let y = 300; for (const [i, t] of w.text.entries()) { write(ctx, t, 118, y, { size: i ? 72 : 96, color: sepia, seed: 40 + i, fit: 850 }); y += i ? 112 : 158; }
  if (w.gap) { const a = y + 26, b = a + 74; for (const [k, q] of [[0, a], [1, b]]) pen(ctx, [[190, q + 3], [430, q - 2 + k * 3], [690, q + 2], [860, q - 2]], { color: sepia, width: 7, seed: 5 + k }); pen(ctx, [[905, a + 4], [905, b - 4]], { color: sepia, width: 4, seed: 9 }); for (const [p, d] of [[a + 4, 1], [b - 4, -1]]) pen(ctx, [[890, p + 16 * d], [905, p], [920, p + 16 * d]], { color: sepia, width: 4, seed: 11 }); }
  // the edge of the sheet was torn off by somebody in gloves
  { const n = 150, rim = (i, k) => 9 + 7 * Math.sin(i * 0.31 + k * 2.1) + 5 * Math.sin(i * 0.93 + k) + 4 * Math.sin(i * 2.7 + k * 5) + (Math.sin(i * 12.9 + k * 7) > 0.93 ? 13 : 0), P = []; for (let i = 0; i <= n; i++) P.push([i / n * W, rim(i, 0)]); for (let i = 0; i <= n; i++) P.push([W - rim(i, 1), i / n * H]); for (let i = 0; i <= n; i++) P.push([W - i / n * W, H - rim(i, 2)]); for (let i = 0; i <= n; i++) P.push([rim(i, 3), H - i / n * H]); const trace = () => { ctx.beginPath(); P.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y))); ctx.closePath(); }; ctx.save(); trace(); ctx.strokeStyle = 'rgba(92, 56, 20, .30)'; ctx.lineWidth = 26; ctx.stroke(); ctx.strokeStyle = 'rgba(255, 240, 205, .55)'; ctx.lineWidth = 7; ctx.stroke(); ctx.globalCompositeOperation = 'destination-in'; trace(); ctx.fillStyle = '#000'; ctx.fill(); ctx.restore(); }
  // his arms, as he remembers them: a round shield with something round on it
  const cx = 800, cy = 1130, r = 96; pen(ctx, Array.from({ length: 30 }, (_, i) => [cx + Math.cos(i / 28 * 6.4) * r, cy + Math.sin(i / 28 * 6.4) * r]), { color: sepia, width: 8, seed: 14 }); pen(ctx, Array.from({ length: 24 }, (_, i) => [cx + Math.cos(i / 22 * 6.4) * r * 0.56, cy + Math.sin(i / 22 * 6.4) * r * 0.50]), { color: sepia, width: 6, seed: 15 }); for (const s of [-1, 1]) pen(ctx, [[cx + s * 17, cy - 8], [cx + s * 17 + 1, cy - 1]], { color: sepia, width: 13, seed: 16 + s });
  write(ctx, 'Osric, Sir', 130, 1180, { size: 92, color: sepia, seed: 21 }); pen(ctx, [[130, 1212], [330, 1200], [480, 1216], [560, 1196]], { color: sepia, width: 5, seed: 22 });
}

/** what is his alone; the rest of a visit goes the same way for everybody who comes to the door */
const OSRIC = {
  brings: { say: ['I carry something for you. It is not for eating. Well. Afterwards.', 'The seal of my house. It has pressed wax on four treaties and one apology.', 'My mother pressed it into dough on Sundays. I was allowed one shield a year.'], after: 'Now there are two kitchens that know it.', card: { back: '#cfc09a', print: 'BY ORDER|OF THE KING', note: 'press hard. he is a lion', by: 'Osric' }, thing: gift('Stamp', 0.4) }, key: 'osric', who: 'Osric', name: 'Sir Osric', sheet: 'Parchment', near: 0.46, wishes: WISHES, chat: CHAT, about: [4, 'Tanuki.'], draw: drawWish, shiny: /^metal$/, glow: 1, eye: 0.54, close: [B(5.02, 2.00, 0.95), B(5.80, 1.62, 0.655)],
  can: 'Pardon me, madam.', polite: ['After you.', 'No. After you.', 'I have all day. I am mostly metal.', 'After you.'], room: 'He takes up a lot of room.', wrote: ['I wrote it down. My voice gets lost in here.', 'I wrote it down.'], wrong: 'That is not what I wrote. It smells good, though.', right: ['A shield.', 'That is the one.'], other: 'I will wait for the other one.', gift: 'Gold. Bite it. No, let me.', bye: ['I must ride before dark.', 'The horse is getting ideas.', 'Same time. Whenever that is.'],
};

export class Visits {
  constructor(game, L = OSRIC) {
    this.L = L; const WHO = L.who;
    this.game = game; const d = game.profile.data; d.guests ??= {}; this.me = d.guests[L.key] ??= { n: 0, here: false, seen: 0 }; this.state = 'away'; this.t = 0; this.wait = 14; this.offs = [];
    this.offs.push(game.engine.add((dt) => this.update(dt))); const on = () => game.walker.on && !game.walker.still;
    const reg = (o, h) => this.offs.push(game.input.register(o, { cursor: 'hover', ...h, enabled: () => on() && h.enabled() }));
    this.body = new THREE.Mesh(new THREE.CylinderGeometry(0.27, 0.33, 1.1, 12), new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false })); this.body.name = 'Prop_' + WHO; this.body.userData.keep = true; this.body.visible = false; game.apartment.scene.add(this.body); reg(this.body, { label: L.name, enabled: () => this.state === 'waiting', onClick: () => this.chat() });
    (game.walker.folk ||= []).push(() => { const k = this.k; if (!k || !this.shown || this.state === 'knocking') return null; const p = k.root.position, s = k.kneel > 0.9 ? k.sitZ : 0; return { x: p.x + Math.sin(k.heading) * s, y: -(p.z + Math.cos(k.heading) * s), r: this.stuck > 3 ? 0.02 : 0.25 }; });
    if (this.me.here) this.settled();
  }
  get wish() { return this.L.wishes[this.me.n % this.L.wishes.length]; }
  get waiting() { return this.state === 'waiting'; }
  /** is this what he came for */
  wants(id) { return this.wish.want === id; }
  _cooked() { return Object.values(this.game.profile.data.dishes || {}).reduce((a, b) => a + b, 0); }
  /** the landlord eats first. After that they come back whenever you have been cooking, one at a time (story/guests.js) */
  get due() { return this.state === 'away' && (this.soon || !!this.game.visits?.turn(this)); }
  get ready() { return this.me.n === 0 || this._cooked() > this.me.seen; }

  _body() { return new Knight(this.game.engine); }
  /** the noises he makes when he walks and when he lands */
  _wire(k) {
    k.onStep = (f, a) => { const [v, pan] = this.near(k.root.position); if (v < 0.01) return; const s = this.game.audio; s.play('armor_step', { vol: v * (0.34 + 0.22 * a), rate: 0.80, pan }); s.play('footsteps', { vol: v * 0.30, rate: 0.62, pan }); if (Math.random() < 0.55) s.play('armor', { vol: v * 0.16, rate: 0.95 + Math.random() * 0.2, pan }); this.steps = (this.steps || 0) + 1; if (this.steps === 7 && this.scold) { this.scold = false; this.say(LORD, 'Quieter.'); } };
    k.onClank = (a) => { const [v, pan] = this.near(k.root.position); this.game.audio.play('armor', { vol: v * 0.55 * a, rate: 0.86, pan }); this.game.audio.play('wood_tap', { vol: v * 0.34 * a, rate: 0.42, pan }); };
  }
  voice(i, v) { this.game.audio.play('mumble', { vol: 0.30 * v + 0.05, rate: 0.74 + Math.random() * 0.10 }); }
  /** while he is here, every frame */
  _live(dt, c) { if (this.k.path && this.k.v > 0.2 && Math.random() < dt * 0.6) this.game.audio.play('armor', { vol: 0.05 * this.near(c)[0], rate: 1.2 }); }

  async load() {
    if (this.k) return this.k; if (this._load) return this._load; const { game } = this;
    return (this._load = (async () => {
      const [k] = await Promise.all([this._body().load(), this._world()]); k.root.userData.keep = true; game.apartment.scene.add(k.root); k.root.visible = false; k.lookAt = () => this.gaze?.() ?? game.engine.camera.position;
      this._wire(k);
      await game.engine.renderer.compileAsync?.(k.root, game.engine.camera, game.engine.scene).catch(() => {}); return (this.k = k);
    })());
  }
  near(p) { const c = this.game.engine.camera, d = c.position.distanceTo(p), l = c.worldToLocal(p.clone()); return [clamp(1.25 - d / 5.5, 0.05, 1), clamp(l.x / 3, -0.8, 0.8)]; }

  /** each of them has a voice, and a name in front of it */
  say(who, text) { if (who === LORD) return this.game.landlord.say(text, { who }); const { k, game } = this, n = Math.min(4, 1 + Math.round(text.length / 16)); for (let i = 0; i < n; i++) setTimeout(() => this.voice(i, this.near(k.root.position)[0]), i * (this.L.beat || 430)); k.talk = 1; clearTimeout(this._hush); this._hush = setTimeout(() => { k.talk = 0; }, Math.min(3200, 500 + text.length * 48)); return game.overlay.say(text, { who }); }
  async tell(...lines) { for (const [who, text, after = 0.25] of lines) { this.say(who, text); await wait(Math.max(1.7, 0.9 + text.length * 0.052) + after); } }

  update(dt) {
    const { k, game } = this, w = game.walker; if (this.world) { const H = game.apartment.hinges.Entrance_Door, on = this.state !== 'away' && H.angle > 0.004; this.world.visible = on; const p = k?.root.position; this.shade.visible = on && this.shown && p.z > -0.05; if (this.shade.visible) this.shade.position.set(p.x, -0.119, p.z - 0.02); }
    if (this.k && this.shown) { const cam = game.engine.camera; this._see ||= [new THREE.Frustum(), new THREE.Matrix4(), new THREE.Sphere(new V3(), 1.25)]; const [F, M, O] = this._see; O.center.copy(k.root.position).y += 0.9; k.root.visible = F.setFromProjectionMatrix(M.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse)).intersectsSphere(O); const e = 1.15 - 0.42 * S(k.root.position.x, 4.0, 5.5); if (Math.abs(e - (this.shine || 0)) > 0.01) { this.shine = e; k.body.traverse((o) => { if (o.isMesh && this.L.shiny.test(o.material.name)) o.material.envMapIntensity = e * this.L.glow; }); } k.update(dt); const c = k.root.position, s = k.kneel > 0.5 ? k.sitZ : 0; this.body.position.set(c.x + Math.sin(k.heading) * s, c.y + 0.55, c.z + Math.cos(k.heading) * s); this.body.visible = true; this.body.updateMatrixWorld(); this._live(dt, c); }
    if (this.free && w.on) { const K = game.input.keys; for (const c of ['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight']) if (K.has(c)) { this.free(); break; } }
    if (this.watch && w.on) { const t = this.watch(), e = w.eye(), x = t.x - e.x, z = t.z - e.z, q = 1 - Math.exp(-dt * 4.5), a = Math.atan2(-z, x) - w.lookYaw; w.lookYaw += Math.atan2(Math.sin(a), Math.cos(a)) * q; w.lookPitch += (Math.atan2(t.y - e.y, Math.hypot(x, z)) - w.lookPitch) * q; }
    if (k) this.stuck = k.held && k.path ? (this.stuck || 0) + dt : 0;
    // the watering can stands where his boot goes
    if (this.can && k.v > 0.2) { const c = this._mid ||= new THREE.Box3().setFromObject(this.can).getCenter(new V3()), n = k.root.position; if (Math.hypot(c.x - n.x, c.z - n.z) < 0.46) { const o = this.can, r0 = o.rotation.z; this.can = null; game.audio.play('clang', { vol: 0.5 * this.near(c)[0], rate: 1.2 }); tween(0.9, (q) => { o.rotation.z = r0 + 0.05 * Math.sin(q * 26) * (1 - q) ** 2; }, (x) => x); setTimeout(() => this.say(this.L.who, this.L.can), 350); } }
    if (this.state === 'away' && !this.soon && game.visits?.busy(this)) this.t = Math.min(this.t, this.wait - 80);
    if (!w.on || w.still) return; this.t += dt;
    if (this.state === 'away' && this.due) { if (this.t > this.wait - 8) this.load(); if (this.t > this.wait && this.k) this.knock(); }
    else if (this.state === 'knocking' && this.t > this.next) { this.next = this.t + 9; this._knock(); }
  }
  /** back on your feet after a dish: he will not come in the same breath */
  home() {
    const { k } = this; if (k && this.state !== 'fed') { k._res = k._turned = k._knelt = null; k.letGo(); k.bring = k.bowTo = k.pleasedTo = 0; this.gaze = null; this._tidy?.(); if (this.note) this.note.visible = this.state === 'waiting'; }        // you may have left in the middle of anything
    if (this.state === 'coming') { this.free = this.watch = this.gaze = null; this.game.input.hideCursor(false); this.game.apartment.hinges.Entrance_Door.shut(); this._seat(); this.put(true); this.me.here = true; this.state = 'waiting'; } if (this.state === 'leaving') this._gone(); if (this.state === 'away') { this.t = 0; this.wait = this.soon ? 3 : this.me.n ? 26 : 9; } if (this.state === 'fed') wait(3).then(() => this.leave()); }

  knock() { const { k } = this; this.soon = false; this.state = 'knocking'; this.shown = false; k.root.visible = false; k.place(OUT, Math.PI + 0.10); k.gaze.yaw = k.gaze.pitch = 0; this.next = this.t + 9; this.first = true; this._knock(); }
  _knock() {
    const { game } = this, at = B(0.65, -0.1, 1.2), [v, pan] = this.near(at); for (const [i, t] of [0, 330, 660].entries()) setTimeout(() => game.audio.play('door_knock', { vol: 0.42 + 0.4 * v, rate: 0.82 - (i === 2 ? 0.05 : 0), pan, variant: 0 }), t);
    game.overlay.hint(this.me.n ? 'the door' : 'someone is at the door', { anchor: () => B(0.65, -0.05, 1.35), life: 7 }); if (this.first && !this.me.n) setTimeout(() => this.state === 'knocking' && this.say(LORD, this.L.door || 'The door. It is never for me.'), 2300); this.first = false;
  }

  /** What is out there when it is him who knocked: a moor, a tower, weather. It only exists through the doorway. */
  async _world() {
    if (this.world) return this.world; const { game } = this, tex = await new THREE.TextureLoader().loadAsync(`/assets/doorstep/${this.L.place || 'moor'}.webp`); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8; const m = this.world = new GroundedSkybox(tex, 1.72, 9.5, 96); m.position.copy(B(0.64, -1.0, -0.125 + 1.72)); m.name = 'Prop_Moor'; m.userData.cloth = true; m.raycast = () => {}; m.renderOrder = -5; m.material.side = THREE.FrontSide; m.material.fog = false; m.material.color.setScalar(1.25);
    m.material.onBeforeCompile = (sh) => { sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\n varying vec3 vAt;').replace('#include <project_vertex>', '#include <project_vertex>\n vAt = (modelMatrix * vec4(transformed, 1.)).xyz;'); sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\n varying vec3 vAt;').replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>
        { if (vAt.z < -.012) discard; if (cameraPosition.z < .02) { float k = (.02 - cameraPosition.z) / (vAt.z - cameraPosition.z); vec3 q = mix(cameraPosition, vAt, k); if (q.x < .10 || q.x > 1.20 || q.y > 2.2 || q.y < -.3) discard; } }`); };
    // he stands on it
    const c = Object.assign(document.createElement('canvas'), { width: 128, height: 128 }), x = c.getContext('2d'), g = x.createRadialGradient(64, 64, 4, 64, 64, 62); g.addColorStop(0, 'rgba(12,10,8,.78)'); g.addColorStop(0.45, 'rgba(12,10,8,.42)'); g.addColorStop(1, 'rgba(12,10,8,0)'); x.fillStyle = g; x.fillRect(0, 0, 128, 128); const sh = this.shade = new THREE.Mesh(new THREE.PlaneGeometry(1.15, 0.95), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false })); sh.rotation.x = -Math.PI / 2; sh.name = 'Prop_Shade'; sh.userData.cloth = true; sh.raycast = () => {}; m.visible = sh.visible = false; m.userData.keep = sh.userData.keep = true; game.apartment.scene.add(m, sh); this._outside?.(m); return m;
  }
  /** you give way: your feet take you there while you keep looking at him */
  async _step(x, y, dur) { const w = this.game.walker, a = w.pos.clone(), b = w.stand(x, y), n = Math.round(a.distanceTo(b) / 0.5); for (let i = 0; i < n; i++) setTimeout(() => this.game.audio.play('footsteps', { vol: 0.12, rate: 1 + Math.random() * 0.1, dur: 0.32 }), (i + 0.4) / n * dur * 1000); await tween(dur, (q) => { if (w.still) w.pos.lerpVectors(a, b, q); }, ease.inOut); }
  /** where you stand while he comes in, and how you get out of the way after that */
  _room() { return this._step(2.02, 0.60, 2.4); }
  _aside() {}
  /** your sneakers lie where his boots go. They go elsewhere */
  _shove() {
    const { game } = this; if (game._shoved) return; game._shoved = true; const N = game.apartment.nodes; for (const [i, [x, y, a, t]] of [[0.60, 0.835, 1.42, 0], [1.00, 0.825, -1.25, 0.42]].entries()) {
      const o = [N['Sneaker' + i], N[`Sneaker${i}_Sole`]].filter(Boolean); if (!o.length) continue; const c = new THREE.Box3().setFromObject(o[0]).getCenter(new V3()), was = o.map((m) => [m, m.position.clone(), m.quaternion.clone()]), q = new THREE.Quaternion(), d = new V3(x - c.x, 0, -y - c.z), at = new V3();
      wait(t).then(() => { game.audio.play('cardboard', { vol: 0.22, rate: 0.75, dur: 0.4 }); tween(0.42, (k) => { q.setFromAxisAngle(Y, a * k); for (const [m, p, r] of was) { m.position.copy(at.copy(p).sub(c).applyQuaternion(q)).add(c).addScaledVector(d, k); m.position.y += 0.03 * Math.sin(k * Math.PI); m.quaternion.copy(r).premultiply(q); } }, ease.out); });
    }
  }
  /** the way as he walks it: up the step where the step is */
  _floor(way) { const low = ([x, y]) => x < 1.3 && y < 0.95, out = []; way.forEach((p, i) => { const o = way[i - 1]; if (o && low(o) !== low(p)) { let a = 0, b = 1; for (let n = 0; n < 12; n++) { const m = (a + b) / 2, q = [o[0] + (p[0] - o[0]) * m, o[1] + (p[1] - o[1]) * m]; if (low(q) === low(o)) a = m; else b = m; } const l = Math.hypot(p[0] - o[0], p[1] - o[1]), at = (m, z) => B(o[0] + (p[0] - o[0]) * m, o[1] + (p[1] - o[1]) * m, z); out.push(at(Math.max(0, a - 0.10 / l), low(o) ? -0.12 : 0), at(Math.min(1, a + 0.12 / l), low(p) ? -0.12 : 0)); } out.push(B(p[0], p[1], low(p) ? -0.12 : 0)); }); return out; }
  /** he does not push past people: he waits, and if you go on standing there and there is room, he goes round you */
  _clear() { const { k, game } = this, c = game.engine.camera.position, d = c.clone().sub(k.root.position).setY(0), no = game.walker.on && !game.walker.still && d.length() < 0.62 && d.normalize().dot(new V3(Math.sin(k.heading), 0, Math.cos(k.heading))) > 0.35; if (no && this.stuck > 2.2 && this.goal && !(this.stuck < this._round)) { this._round = this.stuck + 3; const p = k.root.position, way = game.walker.route([p.x, -p.z], this.goal, { also: [[game.walker.pos.x, game.walker.pos.y, 0.36]] }); if (way) { k.path = this._floor([[p.x, -p.z], ...way]).slice(1); this._past = this.t + 4; } } if (!no) this._round = 0; if (this._past > this.t && d.length() > 0.40) return true; if (no && !this._asked) { this._asked = true; const n = this.stuck > 4 ? this._polite = (this._polite || 0) + 1 : (this._polite = 0); this.say(this.L.who, this.L.polite[n % 4]); setTimeout(() => { this._asked = false; }, 7000 + 4000 * n); } return !no; }

  async _hello(door) {
    const { game, k, me } = this, { audio } = game, WHO = this.L.who;
    this.watch = () => (k.root.visible ? k.helmet().add(new V3(0, -0.10, 0)) : B(0.65, -0.1, 1.35)); const aside = this._step(0.84, 0.66, 1.1); await wait(0.45);
    k.root.visible = this.shown = true; k.place(OUT, Math.PI + 0.10); this.gaze = null; door.set(door.max * 0.40); await wait(0.36); door.set(door.max * 0.30); audio.play('clang', { vol: 0.6, rate: 0.72 }); audio.play('armor', { vol: 0.35, rate: 0.8 }); k.jolt = 1.4; k.nod = 0.35; await aside; await wait(0.5);
    await this.tell([WHO, me.n ? 'Me again.' : 'That was me.', 0]);
    // back out of its way, without turning round
    const a = k.root.position.clone(); await Promise.all([tween(1.5, (q) => { k.root.position.lerpVectors(a, STEP, q); }, ease.inOut), wait(0.85).then(() => door.set(door.max))]); await wait(0.5); k.bowTo = 0.75; await wait(1.1);
    if (!me.n) await this.tell([WHO, 'I followed the smell for three days.'], [WHO, 'Sir Osric. The helmet does not come off. We tried.']); else await this.tell([WHO, ['I was hungry, and I thought of you.', 'My horse says hello.', 'It still does not come off.'][(me.n - 1) % 3]]); k.bowTo = 0;
  }
  _in(k) { return k.walk([B(0.62, -0.45, -0.12), IN], { speed: 0.55, yaw: Math.PI / 2 - 0.2 }); }
  async _shoes() { const { k } = this, WHO = this.L.who; await this.tell([LORD, 'Shoes.', -0.5]); const boots = () => k.root.localToWorld(new V3(0, 0.05, 0.25)); this.watch = boots; this.gaze = boots; await wait(1.7); this.gaze = null; this.watch = () => k.helmet(); k.shake = 0.9; await this.tell([WHO, 'They do not come off either.', 0.2]); await this.tell([LORD, 'Then walk quietly.', -0.4]); this.scold = true; }
  /** closer, on his knees, as one does */
  async _closer() { const { k } = this, { audio } = this.game; for (let i = 0; i < 3; i++) { const x = k.root.position.x; audio.play('cloth', { vol: 0.3 * this.near(k.root.position)[0], rate: 0.7 }); k.jolt = 0.6; await tween(0.36, (q) => { k.root.position.x = x - this.L.near / 3 * q; }, ease.out); audio.play('armor', { vol: 0.22 * this.near(k.root.position)[0], rate: 1 }); await wait(0.16); } }
  async _away() { const { k } = this; for (let i = 0; i < 3; i++) { const x = k.root.position.x; await tween(0.36, (q) => { k.root.position.x = x + this.L.near / 3 * q; }, ease.out); this.game.audio.play('cloth', { vol: 0.2, rate: 0.8 }); await wait(0.1); } }

  /** You open. It opens outwards, and he was standing close. */
  async open() {
    const { game, k, me } = this, { walker, apartment: apt, audio } = game, door = apt.hinges.Entrance_Door; this.state = 'coming'; walker.pause(true); game.input.hideCursor(true); game.overlay.clearHints?.(); const cam = game.engine.camera;
    await this._hello(door);
    // in, and as far as the step; you make room, and so do your sneakers
    this._room(); wait(2.25).then(() => this._shove()); await this._in(k); await k.turn(Math.PI / 2 - 0.1); if (!me.n) await this._shoes(); await this._aside();
    this.gaze = () => k.path ? k.root.localToWorld(new V3(0, 1.25, 2)) : cam.position; const way = walker.route([IN.x, -IN.z], [SEAT.x, -SEAT.z]); if (!way) { this.gaze = this.watch = null; game.input.hideCursor(false); walker.pause(false); return this._instead(); }
    this.steps = 0; this.can = this.L.can ? game.layout?.items.get('can')?.root : null; this.watch = () => k.root.localToWorld(new V3(0, this.L.mid || 1.02, 0)); await this._step(3.62, 1.02, 2.6); wait(3.4).then(() => door.set(0)); this.free = () => { if (!this.free) return; this.free = null; this.watch = null; game.input.hideCursor(false); walker.pause(false); game.input.lock(); };
    if (me.n) wait(5.0).then(() => this.free?.()); else wait(5.0).then(async () => { for (let i = 0; i < 40 && this.free && k.path && k.root.position.x < 4.95; i++) await wait(0.25); if (!this.free) return; await this._step(4.74, 2.44, 2.6); });
    this.goal = [SEAT.x, -SEAT.z]; await k.walk(this._floor([[IN.x, -IN.z], ...way]).slice(1), { speed: 0.64, yaw: WEST, clear: () => this._clear() });
    this.can = null; await k.turn(WEST); await wait(0.3); this.gaze = () => game.landlord.at(0, 0.9, 0.3); await k.sit(true);
    await this._closer();
    game.landlord.him.nod = 1; if (!me.n) await this.tell([LORD, this.L.room, 0]); await this.put(); me.here = true; game.profile.store(); this.state = 'waiting'; this.gaze = null; this.say(this.L.who, this.L.wrote[me.n ? 1 : 0]); game.overlay.hint(this.L.order || 'his order', { anchor: () => NOTE.clone().add(new V3(0, 0.05, 0)), life: 12 }); if (this.free) { await wait(2.2); this.free?.(); }
  }
  /** no way through (you moved the furniture): he simply is there when you look again */
  async _instead() { const { game } = this; await game.life.veil(true, 0.35); game.apartment.hinges.Entrance_Door.shut(); this._seat(); await this.put(true); this.me.here = true; game.profile.store(); this.state = 'waiting'; await game.life.veil(false, 0.5); }
  _seat() { const { k } = this; k.place(SEAT, WEST); k.root.position.x -= this.L.near; k.kneel = k.kneelTo = 1; k.root.visible = this.shown = true; for (let i = 0; i < 30; i++) k.update(1 / 30); }
  async settled() { this.state = 'waiting'; await this.load(); this._seat(); await this.put(true); }

  /** the parchment, out of his gauntlet and onto the table */
  async put(now = false) {
    const { game, k } = this; if (!this.note) {
      const w = 0.108, h = w * 1480 / 1080, g = new THREE.PlaneGeometry(w, h, 18, 24), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const u = p.getX(i) / w * 2, v = p.getY(i) / h * 2; p.setZ(i, 0.0125 * Math.max(0, Math.abs(v) - 0.62) ** 2 * (v > 0 ? 5.2 : 3.6) + 0.0035 * Math.max(0, Math.abs(u) - 0.7) ** 2 * 6 + 0.0004 * Math.sin(u * 5 + v * 3)); const e = 0.0016 * Math.sin(v * 23) * Math.sin(v * 7 + 1); if (Math.abs(u) > 0.99) p.setX(i, p.getX(i) + e); if (Math.abs(v) > 0.99) p.setY(i, p.getY(i) + 0.0016 * Math.sin(u * 19 + 2)); } g.computeVertexNormals();
      this.cv = Object.assign(document.createElement('canvas'), { width: 1080, height: 1480 }); this.tex = new THREE.CanvasTexture(this.cv); this.tex.colorSpace = THREE.SRGBColorSpace; this.tex.anisotropy = 8; const n = this.note = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ map: this.tex, roughness: 0.88, side: THREE.DoubleSide, alphaTest: 0.5 })); n.name = 'Prop_' + this.L.sheet; n.userData.keep = true; n.castShadow = n.receiveShadow = true; game.apartment.scene.add(n);
      game.input.register(n, { cursor: 'hover', label: this.L.order || 'his order', jp: '注文', enabled: () => n.visible && this.state === 'waiting' && game.walker.on && !game.walker.still, onClick: () => this.read() });
    }
    await this.L.draw(this.cv.getContext('2d'), this.wish); this.tex.needsUpdate = true; const n = this.note, flat = new THREE.Quaternion().setFromEuler(new THREE.Euler(-Math.PI / 2, 0, Math.PI / 2 + 0.16)); n.visible = true; if (now) { n.position.copy(NOTE); n.quaternion.copy(flat); return; }
    k.reach(0, () => ({ p: n.position.clone().add(new V3(0.045, 0.016, 0)), fingers: [-0.25, -0.35, 0.9], palm: [-0.2, -0.95, -0.2] }), { speed: 2.6, curl: 0.3 }); n.position.copy(k.root.localToWorld(new V3(0.10, 0.45, k.sitZ + 0.34))); n.quaternion.copy(flat); n.scale.setScalar(0.01); game.audio.play('page_turn', { vol: 0.25, rate: 0.8 }); tween(0.5, (q) => n.scale.setScalar(Math.max(0.01, q))); await wait(0.35); await arc(n, { pos: NOTE.clone(), quat: flat }, { dur: 1.0, height: 0.05, squash: 0 }); game.audio.play('page_turn', { vol: 0.15, rate: 1.2 }); await wait(0.3); k.reach(0, null, { speed: 2.4 });
  }
  async read() { const { game } = this, w = this.wish; game.walker.pause(true); game.overlay.clearHints?.(); this.note.visible = false; const yes = await game.overlay.sheet.show('note', { draw: (ctx) => this.L.draw(ctx, w) }); this.note.visible = this.state === 'waiting'; game.walker.pause(false); if (yes) game.life.order?.(w.want); else game.input.lock(); }
  chat() { const { k } = this, n = this._chat = (this._chat ?? -1) + 1; k.nod = 0.7; if (n % 2 === 0) return this.say(this.L.who, this.wish.ask); const { chat, about, who } = this.L, i = (n >> 1) % chat.length, p = this.say(who, chat[i]); if (i === about[0]) wait(2.6).then(() => this.say(LORD, about[1])); return p; }

  // ---------------------------------------------------------------- what he came for
  /** You bring it to him. He has no mouth to speak of, only a crack under the faceplate. */
  async serve(s) {
    const { k, game, me } = this, { engine: eng, rig, audio, apartment: apt, landlord: lord } = game, plate = s.state.plateObj || s.k.p.PlateRinka, life = game.life, w = this.wish, wanted = this.wants(s.recipe), who = this._eater(s.recipe), bad = verdict(s), tea = game.layout?.items.get('tea')?.root, SIT = B(4.88, 2.28, 1.08), EYES = B(5.62, 1.63, this.L.eye), CLOSE = this._close(s.recipe), WHO = this.L.who, sun = eng.scene.userData.shafts, cam = eng.camera, snd = (n, v = 0.4, r = 1, o = {}) => audio.play(n, { vol: v, rate: r, ...o }), piece = new V3();
    game.input.hideCursor(true); game.overlay.clearHints(); snd('ceramic_clink', 0.4); await life.veil(true, 0.4); if (tea) tea.visible = false; this.note.visible = false; apt.sit = null; if (sun) eng.shafts.set(sun[0], sun[1] * 0.3); s.k.scene.attach(plate); plate.position.copy(PLATE).add(new V3(-0.16, 0.17, -0.10)); this.gaze = () => plate.position; this._table(s); rig.set(SIT, EYES, 50); rig.update(0); const focus = () => eng.focus(cam.position.distanceTo(who.meal?.on ? who.food().pos : k.helmet()), 0.55, 1.0), foc = eng.add(focus); life.veil(false, 0.5); await wait(0.4);
    await arc(plate, { pos: PLATE.clone(), quat: plate.quaternion.clone() }, { dur: 0.8, height: 0.01, squash: 0 }); snd('plate_set', 0.6); game.hands?.drop?.(plate); game.hands?.use?.('off'); k.bowTo = 0.35; await wait(0.7); await this.tell([WHO, wanted ? this.L.right[me.n ? 1 : 0] : this.L.wrong]); k.bowTo = 0.12; await this._first?.(s);
    const crumbs = new Crumbs(apt.scene, (p) => (Math.hypot(p.x - TABLE.x, p.z - TABLE.z) < 0.42 ? TOP + 0.001 : p.x > 5.5 && Math.abs(p.z + 1.62) < 0.25 ? 0.30 : 0.012)), offC = eng.add((dt) => crumbs.update(dt, () => { if (Math.random() < 0.3) snd('crumbs', 0.05, 1.5); }));
    this._tidy = () => { this._tidy = null; if (sun) eng.shafts.set(...sun); offC?.(); foc?.(); crumbs.mesh.removeFromParent(); crumbs.mesh.dispose(); if (tea) tea.visible = true; if (this.coin) this.coin.visible = false; this.present?.removeFromParent(); this.present = null; this._ate?.(); };
    const at = new V3(), left = s.state.plated.filter((c) => !c.eaten && c.vol).sort((a, b) => b.holder.getWorldPosition(at).x - a.holder.getWorldPosition(at).x), c = (w.pick && left.find(w.pick)) || left[0];
    if (c) {
      s.k.lifts?.delete(c.holder); await c.vol.info?.(); c.vol.mesh.geometry.computeBoundingBox(); const bb = c.vol.mesh.geometry.boundingBox.clone(), mid = bb.getCenter(new V3()), rad = Math.max(bb.max.x - bb.min.x, bb.max.z - bb.min.z) / 2; s.k.scene.attach(c.holder); who.take(c.holder, rad); k.bowTo = 1; this.gaze = () => c.holder.getWorldPosition(piece); await wait(1.0); this._lifts(snd); who.lift(); flop(s, left.filter((q) => q !== c), plate); k.bowTo = 0.12; rig.goTo(...CLOSE, { fov: this.L.fov || 47, duration: 1.7 }); await wait(1.3); this.gaze = null; await wait(0.7);
      await this._eat({ s, c, mid, rad, snd, crumbs, w, bad, wanted });
      who.letGo(); c.holder.removeFromParent(); c.eaten = true; c.vol.dispose(); (c.extra || []).forEach((x) => x.dispose()); k.pleasedTo = 0.25; await wait(0.5);
    }
    let extra = 0; if (wanted && this._tick(s.recipe)) { await this._more(); this.note.visible = true; } else if (wanted) { k.nod = 0.7; await this.tell([WHO, w.thanks]); rig.goTo(B(5.02, 2.04, 0.60), B(5.36, 1.755, 0.375), { fov: 38, duration: 1.5 }); foc?.(); eng.focus(0.46, 0.30, 1.1); await this.pay(); extra = w.pay; await this._bring(s); if (!me.n) { lord.him.curious = 1; await this.tell([LORD, this.L.gift, 0]); lord.him.curious = 0; } else await wait(0.5); rig.goTo(...CLOSE, { fov: (this.L.fov || 47) - 1, duration: 1.3 }); eng.focus(0.95, 0.5, 0.8); await wait(0.8); me.n++; me.here = false; me.seen = this._cooked() + 1; this.state = 'fed'; game.profile.store(); } else { await this.tell([WHO, this.L.other]); this.note.visible = true; }
    k.pleasedTo = 0; k.bowTo = 0; foc?.(); game.input.hideCursor(false); game.hands?.use?.(null);
    return { extra, bad, wanted, note: wanted ? this._card() : null, back: { at: [4.24, 1.26], look: [5.9, 1.62, 0.62] }, after: async () => { this.gaze = null; this._tidy?.(); if (this.state === 'fed') { await wait(1.2); this.leave(); } } };
  }
  /** On a later visit they bring something from home: how to make what they miss. L.brings: { say, after, card, thing(s) → an object for the table } */
  async _bring(s) {
    const { game, k, me } = this, { rig, overlay: ov, audio, engine: eng } = game, f = FOLK.find((q) => q.key === this.L.key)?.brings, b = this.L.brings; if (!f || !b || !RECIPES[f.id] || me.n + 1 !== f.at) return;
    const card = await recipeCard(f.id, b.card), G = this.present = new THREE.Group(), to = B(5.235, 1.710, TOP + 0.0008), hand = () => k.hands[1].p.clone().add(new V3(-0.045, -0.022, 0.0)); G.name = 'Prop_Present'; G.userData.keep = true; game.apartment.scene.add(G); card.rotation.y = WEST + 0.10; card.visible = false; G.add(card);
    await wait(0.4); await this.tell(...b.say.slice(0, 1).map((t) => [this.L.who, t, 0.2])); const thing = await b.thing?.(s); if (thing) { thing.traverse((o) => { o.userData.keep = true; o.raycast = () => {}; }); G.add(thing); thing.position.copy(B(5.318, 1.530, TOP)); thing.visible = false; }
    // what it is made from, then the card
    const lay = async (o, end, off, sound) => { this.gaze = () => (o.visible ? o.position : k.root.localToWorld(new V3(-0.08, 1.0, 0.3))); k.reach(1, () => ({ p: k.root.localToWorld(new V3(-0.085, 0.74, (k.sitZ || 0) + 0.20)), fingers: [0.55, 0.45, 0.45], palm: [0.45, -0.1, -0.85] }), { speed: 2.6, curl: 0.55 }); await wait(1.0); audio.play('cloth', { vol: 0.35, rate: 1.1 }); o.visible = true; const over = end.clone().add(new V3(0.055, 0.075, 0)), fol = eng.add(() => { o.position.copy(hand()).add(off); }); k.reach(1, () => ({ p: over, fingers: [0.05, -0.45, 0.85], palm: [0.10, -0.90, -0.40] }), { speed: 2.0, curl: 0.42 }); await wait(1.35); fol(); const a = o.position.clone(); await tween(0.42, (q) => o.position.lerpVectors(a, end, q), ease.inOut); audio.play(...sound); k.reach(1, null, { speed: 2.2 }); await wait(0.7); };
    if (thing) { await lay(thing, thing.position.clone(), new V3(-0.02, -0.075, 0), ['tray', { vol: 0.3, rate: 1.25 }]); if (b.say[1]) await this.tell([this.L.who, b.say[1], 0.2]); } else if (b.say[1]) await this.tell([this.L.who, b.say[1], 0.2]);
    await lay(card, to, new V3(0, 0, 0), ['page_turn', { vol: 0.35, rate: 1.3 }]); this.gaze = () => card.position; rig.goTo(to.clone().add(new V3(-0.170, 0.300, 0.0)), to.clone().add(new V3(0.016, 0, 0)), { fov: 34, duration: 1.4 }); eng.focus(0.33, 0.12, 0.8); await wait(1.2); for (const t of b.say.slice(2)) await this.tell([this.L.who, t, 0.2]);
    game.input.hideCursor(false); await new Promise((res) => { const h = ov.hint('take the recipe', { anchor: () => to.clone().add(new V3(-0.045, 0, -0.088)), choice: () => { h.remove(); res(); } }); }); game.input.hideCursor(true); audio.play('page_turn', { vol: 0.4 }); const cam = eng.camera, end = () => cam.localToWorld(new V3(0.03, -0.16, -0.10)); await arc(card, () => ({ pos: end(), quat: cam.getWorldQuaternion(new THREE.Quaternion()).multiply(new THREE.Quaternion().setFromAxisAngle(new V3(1, 0, 0), 1.2)) }), { dur: 0.8, height: 0.02, squash: 0 }); card.visible = false; ov.say(`New on the fridge: ${NAMES[f.id]}`); audio.play('furin', { vol: 0.25 }); await wait(1.3); this.gaze = null; if (b.after) { rig.goTo(...this.L.close, { fov: this.L.fov || 47, duration: 1.4 }); eng.focus(0.95, 0.5, 0.8); await wait(0.9); await this.tell([this.L.who, b.after, 0.2]); }
  }
  /** for those who are more than one: who eats this, seen from where, and are there more things on the list */
  _eater() { return this.k; }
  _close() { return this.L.close; }
  _table() {}
  _card() { return null; }
  _tick() { return false; }
  _more() {}
  _lifts(snd) { snd('armor', 0.16, 1.2); snd('cloth', 0.2, 0.8); }
  async _eat({ s, c, mid, rad, snd, crumbs, w, bad, wanted }) {
    const { k, game } = this, WHO = this.L.who;
    const bite = biter(s, c, mid, rad, { vol: 0.5, lowpass: 1500 }); for (let i = 0; i < 3; i++) {
      this.gaze = () => k.root.localToWorld(new V3(0, 0.95, 1.4)); snd('visor', 0.42, 0.95 + i * 0.08); k.visorTo = 1; await wait(0.45); k.bring = 1; await wait(0.62); await bite(i); k.munch = 2.2; snd('armor', 0.10, 1.3); await wait(0.25); k.bring = 0; await wait(0.35); k.visorTo = 0; await wait(0.15); snd('clang', 0.22, 1.25); k.jolt = 0.4;
      for (let j = 0; j < 4; j++) setTimeout(() => { snd('cookie_bite', 0.16, 0.72, { lowpass: 900 }); if (j < 3) for (let q = 0; q < 5; q++) crumbs.spawn(k.mouth(0.006).add(new V3(0, 0.02 * Math.random(), (Math.random() - 0.5) * 0.05)), [[154, 92, 42], [217, 168, 96], [199, 136, 64]][q % 3], new V3(-0.10 - 0.25 * Math.random(), 0.05 + 0.25 * Math.random(), (Math.random() - 0.5) * 0.3)); }, 260 + j * 380); await wait(1.7); this.gaze = null;
      if (i === 0) { await wait(0.9); if (bad) { k.shake = 1.1; await this.tell([WHO, bad.line[0]]); } else { k.pleasedTo = 1; game.puffs?.spawn('steam', k.mouth(0.03).add(new V3(0, 0.05, 0)), 5, 0.02, { a: 0.5, scale: 0.7 }); await wait(0.6); await this.tell([WHO, wanted ? w.taste : 'I will not argue with it.', 0.4]); } }
    }
  }
  /** one gold piece, set down very carefully by very large fingers */
  async pay() {
    const { game, k } = this; if (!this.coin) { const pr = [[0, 0.00085], [0.0085, 0.00085], [0.0092, 0.0013], [0.0108, 0.0013], [0.0114, 0.0007], [0.0114, -0.0007], [0.0108, -0.0013], [0, -0.0013]].map(([x, y]) => new THREE.Vector2(x, y)), g = new THREE.LatheGeometry(pr, 56), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const a = Math.atan2(p.getZ(i), p.getX(i)), r = Math.hypot(p.getX(i), p.getZ(i)), q = 1 + 0.018 * Math.sin(a * 3 + 1) + 0.010 * Math.sin(a * 7); p.setX(i, p.getX(i) * q); p.setZ(i, p.getZ(i) * q); if (r < 0.008 && p.getY(i) > 0) p.setY(i, p.getY(i) + 0.0004 * Math.cos(a * 4)); } g.computeVertexNormals(); this.coin = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color: 0xd9a23a, metalness: 1, roughness: 0.34, envMapIntensity: 1.5 })); this.coin.castShadow = this.coin.receiveShadow = true; this.coin.name = 'Prop_Coin'; this.coin.userData.keep = true; game.apartment.scene.add(this.coin); }
    const c = this.coin, to = B(5.30, 1.80, TOP + 0.0013); c.visible = false; this.gaze = () => to; k.reach(1, () => ({ p: to.clone().add(new V3(0.02, 0.052, 0)), fingers: [0.10, -0.72, 0.62], palm: [0.25, -0.62, -0.72] }), { speed: 2.4, curl: 0.62 }); await wait(1.25); c.visible = true; c.position.copy(to).add(new V3(0, 0.030, 0)); game.audio.play('coin', { vol: 0.5, variant: 0 }); k.reach(1, null, { speed: 2.2 });
    await tween(1.15, (q) => { const e = (1 - q) ** 1.6; c.position.y = to.y + 0.028 * Math.abs(Math.cos(q * 7)) * Math.max(0, 1 - q * 2.2) + 0.0105 * Math.sin(Math.min(1.1, e * 1.5)); c.rotation.set(1.15 * e * Math.cos(q * 46), 0, 1.15 * e * Math.sin(q * 46)); }, (x) => x); c.rotation.set(0, 0, 0); c.position.copy(to); this.gaze = null; await wait(0.4);
  }

  /** up, and home, before the horse gets ideas */
  async leave() {
    if (this.state !== 'fed') return; this.state = 'leaving'; const { k, game } = this, { walker, apartment: apt, audio } = game, door = apt.hinges.Entrance_Door; if (this.note) this.note.visible = false; this.say(this.L.who, this.L.bye[(this.me.n - 1) % 3]); await wait(1.6);
    await this._away();
    await k.sit(false); k.bowTo = 0.6; this.gaze = () => game.landlord.at(0, 0.9, 0.3); await wait(1.1); k.bowTo = 0; const way = walker.route([SEAT.x, -SEAT.z], [IN.x, -IN.z]); this.gaze = () => (k.path ? k.root.localToWorld(new V3(0, 1.25, 2)) : game.engine.camera.position);
    if (way) { this.goal = [IN.x, -IN.z]; await k.walk(this._floor([[SEAT.x, -SEAT.z], ...way]).slice(1), { speed: 0.66, yaw: Math.PI, clear: () => this._clear() }); door.set(door.max); await wait(0.8); await this._out(k); door.set(0); await wait(1.2); }
    this._gone();
  }
  _out(k) { return k.walk([B(0.62, -0.5, -0.12), B(0.62, -1.5, -0.12), B(0.2, -3.2, -0.12)], { speed: 0.66 }); }
  _gone() { const { k } = this; k.path = null; k.root.visible = this.shown = this.body.visible = false; k.place(OUT, Math.PI); k.kneel = k.kneelTo = 0; this.gaze = null; this.game.apartment.hinges.Entrance_Door.set(0); this.state = 'away'; this.t = 0; this.wait = 60; }
  dispose() { this.offs.forEach((f) => f?.()); this.k?.dispose(); }
}
