import * as THREE from 'three';
import { B, loadGLTF, loadTex } from '../core/assets.js';
import { beeSkin } from '../market/bees.js';
import { arc, tween, ease, wait } from '../game/motion.js';
import { verdict } from '../game/fails.js';
import { NAMES, RECIPES } from '../game/paper.js';
import { FOLK } from './guestbook.js';
import { recipeCard } from './recipe.js';
import { Crumbs } from '../game/finish.js';
import { write } from '../ui/sheet.js';
import { Visits, V3, clamp, S, LORD } from './visits.js';
import { Giant, solid, LIGHT, put } from './giant.js';

/**
 * Third to knock: Iwao. A stone head that floats, as high as the door, two loose hands, and the rope he tied them on with. He does not come in,
 * because he cannot: the wood comes as far as the doorstep, he looks in through the door, and one hand comes in for him and waits,
 * open, on the floor where the shoes are. What you make goes on that hand.
 */
const Q = (x, y = 0, z = 0) => new THREE.Quaternion().setFromEuler(new THREE.Euler(x, y, z, 'YXZ')), at = (p, q) => () => ({ p, q });
const WISHES = [
  { want: 'honey', text: ['Something the bees made.', 'I had bees once,', 'in the left ear.', 'It was never quiet. I miss it.'], pay: 900, ask: 'What the bees made. The bees need not come.', taste: 'Yes. That is what they were always talking about.', thanks: 'My ear is less empty now.' },
  { want: 'hedgehog', text: ['The small one with spines.', 'One of them slept on me', 'for a winter.', 'He was very polite.'], pay: 900, ask: 'The small one with spines. He was polite.', taste: 'He is louder than he used to be.', thanks: 'I will remember where I put him.' },
  { want: 'moss', text: ['Stones.', 'Soft ones, with moss.', 'You have the leaf now.', 'I will bring the quiet.'], pay: 1200, ask: 'The stones. I will be careful with them.', taste: 'This one is from behind my knee. I would know it anywhere.', thanks: 'Nobody ever made me a hill before.' },
  { want: 'bear', text: ['A bear.', 'Smaller than the last one.', 'The last one sat on my nose', 'until spring.'], pay: 900, ask: 'A bear. A small one, please.', taste: 'He did not even growl.', thanks: 'Tell his mother he was brave.' },
  { want: 'seal', text: ['A grey one, round, smooth,', 'lying down.', 'I thought it was a stone.', 'I would like it to be a stone.'], pay: 950, ask: 'The grey one who lies there. I respect that.', taste: 'Not a stone. I am not disappointed.', thanks: 'He had the right idea.' },
  { want: 'dorayaki', text: ['Two round ones,', 'with something dark in between,', 'held together.', 'I know how that is.'], pay: 800, ask: 'Two that are held together. Without string, if you can.', taste: 'So that is how it is done.', thanks: 'I will tell the hands about this.' },
];
const CHAT = ['A bird lived on the left antler. We never spoke. It was nice.', 'Sometimes the hands go out without me.', 'I count my rings. At nine hundred I lose my place.', 'What is the small round man made of.', 'Do you hear the rope. That is me thinking.', 'I had a body. I put it down somewhere. It was autumn.', 'The left hand is on the right. I noticed too late.'];

/** his order, scratched into a leaf with something that was too big for it */
let leaf; async function draw(ctx, w) {
  const W = ctx.canvas.width, H = ctx.canvas.height; await document.fonts.load('600 40px Hand').catch(() => {}); if (!leaf) { leaf = new Image(); leaf.src = '/assets/giant/leaf.webp'; await leaf.decode(); }
  const h = H * 1.0, wd = W * 0.985; ctx.clearRect(0, 0, W, H); ctx.save(); ctx.translate((W - wd) / 2, 0); ctx.drawImage(leaf, 0, 0, wd, h); ctx.restore(); ctx.save(); ctx.globalCompositeOperation = 'source-atop'; const g = ctx.createRadialGradient(W * 0.5, H * 0.46, W * 0.15, W * 0.5, H * 0.5, W * 0.8); g.addColorStop(0, 'rgba(246, 250, 150, .46)'); g.addColorStop(0.7, 'rgba(230, 240, 120, .26)'); g.addColorStop(1, 'rgba(90, 96, 16, .16)'); ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  // a leaf that has been written on goes brown along the scratch
  const say = (t, x, y, o) => { ctx.save(); ctx.translate(0, 4); write(ctx, t, x, y, { ...o, color: 'rgba(250, 250, 200, .55)' }); ctx.restore(); ctx.save(); ctx.filter = 'blur(5px)'; write(ctx, t, x, y, { ...o, color: 'rgba(96, 62, 14, .55)' }); ctx.restore(); write(ctx, t, x, y, { ...o, color: '#3a2208' }); };
  let y = 520; for (const [i, t] of w.text.entries()) { const size = i ? 66 : 80, k = Math.min(1, 640 / (t.length * size * 0.46)); say(t, W / 2 - t.length * size * k * 0.215, y, { size: size * k, seed: 70 + i * 5, fit: 700 }); y += i ? 104 : 126; }
  say('Iwao', 432, 1080, { size: 92, seed: 33, fit: 300 }); ctx.restore();
}

const IWAO = {
  brings: { say: ['Something grew while I was waiting.', 'It is for stones. But you have small teeth. So you make the stones soft.'], after: 'Put it somewhere it can be slow.', card: { back: '#b3b48c', print: 'N|W + E|S', note: 'do not hurry the moss', by: 'Iwao' } }, key: 'iwao', who: 'Iwao', name: 'Iwao', sheet: 'Leaf', place: 'forest', near: 0, wishes: WISHES, chat: CHAT, about: [3, 'Mostly dinner.'], draw, shiny: /(?!)/, glow: 1, beat: 520, door: 'That was not a fist. That was a hill.',
  can: '', polite: ['I am not in a hurry. I am never in a hurry.'], room: 'He is letting the moss in.', wrote: ['I wrote it on a leaf. Take your time. I have some.', 'It is on the leaf. I will be here.'], wrong: 'That is not the one. I will hold it anyway.', right: ['Oh. It weighs nothing.', 'That is the one.'], other: 'I will wait. I am good at it.', gift: 'There is a bee in it. She looks rested.', bye: ['I will drift home. It takes all night.', 'The hands are tired. The head is always tired.', 'Do not get up. I cannot either.'],
};
/** where the open hand waits, where the other one holds on, and where he keeps his head */
const PALM = at(new V3(0.69, 0.115, 0.03), Q(0.03, 0.04, Math.PI)), JAMB = at(new V3(-0.325, 1.20, 0.262), new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(new V3(0, -1, 0), new V3(0, 0, 1), new V3(-1, 0, 0)))), OUTSIDE = new V3(0.65, 1.44, 1.62), DOORWAY = new V3(0.65, 1.05, 0.10);

export class Iwao extends Visits {
  constructor(game) {
    super(game, IWAO); this.inn = 0; this.body.geometry.dispose(); this.body.geometry = new THREE.BoxGeometry(0.80, 1.95, 0.10); const on = () => game.walker.on && !game.walker.still;
    // nobody walks through a hand
    (game.walker.folk ||= []).push(() => (this.k?.hands && this.shown && this.inn > 0.3 ? { x: 0.68, y: 0.40, r: 0.40 } : null)); const pad = this.pad = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.30, 0.80), new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false })); pad.name = 'Prop_Palm'; pad.userData.keep = true; pad.visible = false; pad.position.set(0.68, 0.10, -0.38); game.apartment.scene.add(pad); this.offs.push(game.input.register(pad, { cursor: 'hover', label: 'his hand', enabled: () => on() && this.state === 'waiting', onClick: () => { this.k.give.wiggle = 1; this.creak(0.5); this.chat(); } }));
  }
  _body() { return new Giant(this.game.engine); }
  _wire(k) { k.all.visible = false; this.game.apartment.scene.add(k.all); }
  voice(i, v) { const a = this.game.audio; a.play('mumble', { vol: 0.42 * v + 0.10, rate: 0.40 + Math.random() * 0.06 }); if (i % 2 === 0) a.play('stone', { vol: 0.10 * v, rate: 0.55 + Math.random() * 0.15, dur: 0.7 }); }
  creak(v = 0.4, rate = 0.8) { const [n, pan] = this.near(DOORWAY); this.game.audio.play('rope', { vol: v * n, rate: rate + Math.random() * 0.15, pan }); }
  grind(v = 0.4, rate = 0.6) { const [n, pan] = this.near(DOORWAY); this.game.audio.play('stone', { vol: v * n, rate: rate + Math.random() * 0.1, pan }); }
  get gateway() { return this.game.apartment.hinges.Entrance_Door; }

  /** three knocks that you feel in the cups */
  _knock() {
    const { game } = this, near = B(0.65, -0.1, 1.2), [v, pan] = this.near(near), a = game.audio; [0, 900].forEach((t, i) => setTimeout(() => {
      a.play('boom', { vol: 0.55 + 0.4 * v, rate: 0.72 - i * 0.05, pan }); a.play('door_knock', { vol: 0.5 * v + 0.2, rate: 0.42, pan }); this.quake(0.010); setTimeout(() => { a.play('ceramic_clink', { vol: 0.16, rate: 1.1 + Math.random() * 0.3 }); a.play('wood_tap', { vol: 0.10, rate: 1.3 }); }, 90); setTimeout(() => a.play('ceramic_clink', { vol: 0.07, rate: 1.5 }), 230); this.dust(B(0.65, 0.10, 1.96), 12);
    }, t)); game.overlay.hint(this.me.n ? 'the door' : 'something is at the door', { anchor: () => B(0.65, -0.05, 1.35), life: 7 }); if (this.first && !this.me.n) setTimeout(() => this.state === 'knocking' && this.say(LORD, this.L.door), 2700); this.first = false;
  }
  quake(a) { const { game } = this; if (game.walker.on) this.shiver = Math.max(this.shiver || 0, a); else game.rig.shake(a); }
  dust(p, n = 8) { for (let i = 0; i < n; i++) this.game.puffs?.spawn('flour', p.clone().add(new V3((Math.random() - 0.5) * 0.9, 0, (Math.random() - 0.5) * 0.10)), 1, 0.01, { a: 0.22, scale: 0.4 }); }

  knock() { this.soon = false; this.state = 'knocking'; this.shown = false; this.next = this.t + 11; this.first = true; this._knock(); }

  // ---------------------------------------------------------------- the wood, as far as the doorstep
  _outside(m) {
    const A = this.game.apartment.scene, G = this.wood = new THREE.Group(); G.name = 'Prop_Wood'; m.material.color.setScalar(1.15); this.shade.scale.set(2.2, 1.7, 1); this.shade.material.opacity = 0.75;
    const keep = (o) => { o.userData.keep = o.userData.cloth = true; o.raycast = () => {}; o.frustumCulled = false; return o; }, uu = this.uu = { uT: { value: 0 }, uOpen: { value: 0 }, uJaw: { value: 0 }, uBrow: { value: 0 }, uSmile: { value: 0 }, uGaze: { value: new THREE.Vector2() }, uLid: { value: 0 } };
    Promise.all([loadTex('/assets/giant/soil_d.webp', { srgb: true, repeat: true }), loadTex('/assets/giant/soil_n.webp', { srgb: false, repeat: true })]).then((tex) => {
      // the ground he floats over: moss and last year's leaves, thinning out into the picture behind it
      const g = new THREE.PlaneGeometry(6.4, 4.6, 72, 52).rotateX(-Math.PI / 2), p = g.attributes.position, c = new Float32Array(p.count * 4); for (let i = 0; i < p.count; i++) { const x = p.getX(i), z = p.getZ(i), e = clamp((1 - Math.max(Math.abs(x) / 3.2, (z + 2.3) / 4.6)) * 2.6, 0, 1), h = 0.030 * Math.sin(x * 3.1 + 1.3 * Math.sin(z * 2.3)) + 0.022 * Math.sin(z * 5.2 + x * 2.2) + 0.012 * Math.sin(x * 9 + z * 7), near = clamp((z + 2.3) / 0.6, 0, 1); p.setY(i, h * near - 0.012 * (1 - e)); c.set([0.95, e, 0.6 + 0.4 * Math.sin(x * 3 + z * 4), 1], i * 4); } g.computeVertexNormals(); g.setAttribute('color', new THREE.BufferAttribute(c, 4));
      const mat = solid({ u: uu, tex, scale: 0.80, relief: 0.9, over: 'c *= 1.05; diffuseColor.a = smoothstep(0., .55, vGrow.g + (lu - .15) * .9 * step(vGrow.g, .98));', key: 'ground' }); mat.transparent = true; mat.depthWrite = false; const gr = keep(new THREE.Mesh(g, mat)); gr.position.set(0.65, -0.121, 2.305); gr.renderOrder = -3; gr.name = 'Prop_Ground'; G.add(gr);
    });
    // light coming down between the trunks, leaning the way it falls on him
    const beam = keep(new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, uniforms: uu, vertexShader: 'varying vec2 vQ; varying float vI; void main(){ vQ = uv; vI = float(gl_InstanceID); vec3 b = (instanceMatrix * vec4(0., 0., 0., 1.)).xyz, up = normalize(vec3(-.50, .86, .06)), s = normalize(cross(up, cameraPosition - b)); vec2 k = vec2(length(instanceMatrix[0].xyz), length(instanceMatrix[1].xyz)); gl_Position = projectionMatrix * viewMatrix * vec4(b + up * position.y * k.y + s * position.x * k.x, 1.); }', fragmentShader: 'uniform float uT; varying vec2 vQ; varying float vI; void main(){ float e = sin(vQ.x * 3.1416); e *= e; float k = e * smoothstep(0., .35, vQ.y) * smoothstep(1., .7, vQ.y) * (.65 + .35 * sin(uT * .21 + vI * 2.1)) * (.8 + .2 * sin(vQ.x * 40. + vI * 3.)); gl_FragColor = vec4(vec3(.95, 1., .70) * k * .085, 1.); }' }), 7)); [[-0.7, 1.7, 2.7, 0.35], [0.1, 1.9, 3.3, 0.6], [1.0, 1.6, 2.9, 0.28], [1.9, 1.9, 3.4, 0.7], [-1.6, 1.8, 3.6, 0.6], [0.5, 1.6, 1.15, 0.16], [1.35, 1.7, 1.3, 0.22]].forEach(([x, y, z, w], i) => beam.setMatrixAt(i, new THREE.Matrix4().compose(new V3(x, y, z), new THREE.Quaternion(), new V3(w, 4.6, 1)))); beam.renderOrder = 5; G.add(beam);
    // whatever floats in it
    { const n = 110, p = new Float32Array(n * 3), s = new Float32Array(n * 2); for (let i = 0; i < n; i++) { p.set([-1.2 + Math.random() * 3.7, Math.random() * 2.4, -0.7 + Math.random() * 3.4], i * 3); s.set([Math.random(), Math.random()], i * 2); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('seed', new THREE.BufferAttribute(s, 2)); const o = keep(new THREE.Points(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: uu, vertexShader: 'attribute vec2 seed; uniform float uT, uOpen; varying float vA; void main(){ vec3 p = position + vec3(.16 * sin(uT * .21 + seed.x * 40.), .12 * sin(uT * .17 + seed.y * 50.), .14 * sin(uT * .13 + seed.x * 70.)); vA = (.35 + .65 * sin(uT * (.4 + seed.y) + seed.x * 30.)) * uOpen; vec4 v = viewMatrix * vec4(p, 1.); gl_Position = projectionMatrix * v; gl_PointSize = clamp((2.2 + 4. * seed.x * seed.x) * 2.2 / -v.z, 1., 16.); }', fragmentShader: 'varying float vA; void main(){ float d = length(gl_PointCoord - .5) * 2.; gl_FragColor = vec4(vec3(1., .94, .62) * max(0., vA) * pow(max(0., 1. - d), 2.) * .55, 1.); }' }))); o.renderOrder = 6; G.add(o); }
    // and what of it falls in on the stones and up the wall
    const spill = keep(new THREE.Mesh(new THREE.PlaneGeometry(1.24, 1.7), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: uu, vertexShader: 'varying vec3 vP; varying vec2 vQ; void main(){ vQ = uv; vec4 w = modelMatrix * vec4(position, 1.); vP = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }', fragmentShader: `${LIGHT} varying vec3 vP; varying vec2 vQ; void main(){ float k = pow(vQ.y, 1.5) * smoothstep(0., .15, vQ.x) * smoothstep(1., .85, vQ.x); gl_FragColor = vec4(vec3(.36, .40, .20) * (.10 + .60 * dapple(vP.xzy * 1.6)) * k * uOpen, 1.); }` }))); spill.rotation.set(-Math.PI / 2, 0, Math.PI); spill.scale.x = -1; spill.position.set(0.66, -0.1172, -0.84); G.add(spill); G.visible = false; G.traverse((o) => { o.userData.keep = true; }); A.add(G);
  }

  update(dt) {
    super.update(dt); const { game, k } = this; if (!this.wood) return; const H = this.gateway, on = this.state !== 'away' && H.angle > 0.004, cam = game.engine.camera, uu = this.uu, open = on ? clamp(H.angle / (H.max * 0.6), 0, 1) : 0;
    // the door is a small part of the flat: nothing out there is drawn while it is not looked at
    const F = this._fr ||= new THREE.Frustum(), M = this._mx ||= new THREE.Matrix4(), box = this._bx ||= new THREE.Box3(new V3(0.05, -0.2, -1.0), new V3(1.25, 2.1, 0.4)), see = on && F.setFromProjectionMatrix(M.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse)).intersectsBox(box); this.wood.visible = see; if (this.world) this.world.visible = see; if (k) k.all.visible = see && this.shown; uu.uT.value += dt; uu.uOpen.value = open; if (k) k.u.uOpen.value = open;
    if (this.shiver) { cam.position.x += (Math.random() - 0.5) * this.shiver; cam.position.y += (Math.random() - 0.5) * this.shiver; cam.updateMatrixWorld(); this.shiver *= Math.exp(-dt * 5); if (this.shiver < 2e-4) this.shiver = 0; }
    if (!k) return; if (this.shown) { const hp = k.head.position; this.shade.visible = true; this.shade.position.set(hp.x, -0.104, hp.z - 0.05); } this.body.visible = this.shown && open > 0.6; this.body.position.set(0.65, 0.95, 0.12); this.body.updateMatrixWorld(); this.pad.visible = this.shown && this.inn > 0.5; this.pad.updateMatrixWorld(); if (this.shown && this.state !== 'knocking') { this.hum = (this.hum ?? 0) - dt; if (this.hum < 0 && open > 0.2) { this.hum = 9 + Math.random() * 7; const [v, pan] = this.near(DOORWAY); game.audio.play('birds', { vol: 0.30 * v * open, pan, dur: 9, rate: 0.96 }); } this.strain = (this.strain ?? 5) - dt; if (this.strain < 0) { this.strain = 7 + Math.random() * 9; k.pull(Math.random() < 0.5 ? k.give : k.hold); this.creak(0.16, 0.7); } }
    // you want to go down through the shoe cupboard: he lifts his hand out of the way
    const away = this.state === 'waiting' && (game.door?.busy || (game.place && game.place !== 'home' && game.place !== game.apartment)); if (this.state === 'waiting' && away !== this.off_) { this.off_ = away; if (away) this._withdraw(0.7); else this._offer(1.2); }
  }
  async _offer(dur = 2.2) { const { k } = this; k.give.set('bowl'); await k.give.go(PALM, dur); this.inn = 1; k.give.float = 0.6; }
  async _withdraw(dur = 1.4) { const { k } = this; k.pull(k.give); this.creak(0.5); this.inn = 0; k.give.float = 1; await wait(0.18); await k.give.go(at(new V3(0.80, 0.46, 1.02), Q(0.25, 0.05, Math.PI)), dur, (t) => 1 - (1 - t) ** 3); }
  _live() {}

  // ---------------------------------------------------------------- how he comes, as far as he can
  async open() {
    const { game, k, me } = this, { walker, audio } = game, door = this.gateway, WHO = this.L.who; this.state = 'coming'; walker.pause(true); game.input.hideCursor(true); game.overlay.clearHints?.();
    // he was too close. So is his eye
    k.peek = 0; k.stiff = 5.5; k.lidTo = 1; k.lid = 1; k.place(new V3(0.955, 1.40, 1.02)); k.yaw = Math.PI; k.lookAt = () => new V3(0.93, 1.30, -3); k.look.set(0.93, 1.30, -3); k.give.set('shy', true).go(at(new V3(1.7, 0.30, 1.45), Q(0, 0, Math.PI)), 0); k.hold.set('shy', true).go(at(new V3(-0.5, 0.7, 1.7), Q(0, 0, 0)), 0); for (let i = 0; i < 30; i++) k.update(1 / 30); this.shown = true; this.hum = 0.4;
    this.watch = () => new V3(0.66, 1.24, 0.6); const aside = this._step(0.80, 0.74, 1.1); await wait(0.5); door.set(door.max); this.grind(0.35, 0.5); await aside; await wait(0.7); k.lidTo = 0; audio.play('stone', { vol: 0.35, rate: 0.9, dur: 0.6 }); await wait(0.9); k.lookAt = null; k.blink = 1; await wait(0.8);
    if (!me.n) await this.tell([WHO, 'Is anybody in there.', 0.2]); else await this.tell([WHO, ['It is me. Most of me.', 'I was near. I am always near. I do not walk.', 'The left hand wanted to come again.'][(me.n - 1) % 3], 0]);
    // back, until there is room for a face
    this.watch = () => k.helmet().add(new V3(0, -0.06, 0)); k.stiff = 1.5; k.at.copy(OUTSIDE); k.peek = 1; this.grind(0.5, 0.45); this.creak(0.4, 0.6); k.pull(); await wait(2.3); k.stiff = 3.5; k.pleasedTo = 0.45; k.browTo = 0.5;
    if (!me.n) { await this.tell([WHO, 'Ah. You are very small. Or the door is.', 0], [LORD, 'It is the door.', -0.3]); k.pull(); this.creak(0.6); k.hold.set('wide').go(at(new V3(0.16, 0.46, 0.92), Q(1.32, -0.20, 0.16)), 1.6); await wait(0.25); k.give.set('wide').go(at(new V3(0.98, 0.44, 0.92), Q(1.32, 0.20, -0.10)), 1.6); await wait(1.1); await this.tell([WHO, 'I am Iwao. I had a body. I put it down somewhere in the wood.', 0.1]); k.hold.wiggle = k.give.wiggle = 1; this.creak(0.35, 1.0); await this.tell([WHO, 'The hands I kept. I tied them on.', 0]); }
    else { k.hold.set('wide').go(at(new V3(0.17, 0.52, 0.94), Q(1.32, -0.2, 0.12)), 1.5); await wait(1.4); k.hold.wiggle = 1; await wait(0.9); }
    // one of them holds on to the door frame. The other one comes in
    this._shove(); this._step(1.22, 1.22, 2.4); k.hold.set('flat'); k.hold.go(JAMB, 2.0).then(() => { k.hold.set('grip'); audio.play('wood_tap', { vol: 0.4, rate: 0.5 }); this.quake(0.004); }); this.creak(0.4); await wait(1.2); this.watch = () => k.give.at(0, -0.1, -0.2); await this._leaf(); k.give.set('bowl'); await k.give.go(at(new V3(0.70, 0.42, 1.00), Q(0.10, 0.03, Math.PI)), 1.5); this.creak(0.3); await this._offer(2.4); audio.play('wood_tap', { vol: 0.3, rate: 0.4 }); audio.play('stone', { vol: 0.18, rate: 0.7, dur: 0.8 }); this.quake(0.004); await wait(0.3);
    if (!me.n) { await this.tell([LORD, 'Shoes.', -0.4]); this.watch = () => k.helmet(); await this.tell([WHO, 'I have no feet.', 0.2]); await this.tell([LORD, 'Hm.', -0.6]); game.landlord.him.nod = 1; await this.tell([LORD, this.L.room, -0.2]); }
    me.here = true; game.profile.store(); this.state = 'waiting'; k.pleasedTo = 0.25; k.browTo = 0.3; this.say(WHO, this.L.wrote[me.n ? 1 : 0]); this.watch = () => k.give.palm(); game.overlay.hint('his order', { anchor: () => this.note.getWorldPosition(new V3()).add(new V3(0, 0.05, 0)), life: 12 }); await wait(2.0); this.watch = null; game.input.hideCursor(false); walker.pause(false); game.input.lock();
  }
  /** the sneakers go and stand by the wall */
  _shove() {
    const { game } = this, N = game.apartment.nodes; for (const [i, [x, y, a, t]] of [[1.13, 0.30, 0.25, 0], [1.15, 0.66, -0.2, 0.3]].entries()) {
      const o = [N['Sneaker' + i], N[`Sneaker${i}_Sole`]].filter(Boolean); if (!o.length) continue; const c = new THREE.Box3().setFromObject(o[0]).getCenter(new V3()); if (Math.hypot(c.x - x, -c.z - y) < 0.12) continue; const was = o.map((m) => [m, m.position.clone(), m.quaternion.clone()]), q = new THREE.Quaternion(), d = new V3(x - c.x, 0, -y - c.z), v = new V3(); wait(t).then(() => { game.audio.play('cardboard', { vol: 0.22, rate: 0.75, dur: 0.4 }); tween(0.42, (k) => { q.setFromAxisAngle(new V3(0, 1, 0), a * k); for (const [m, p, r] of was) { m.position.copy(v.copy(p).sub(c).applyQuaternion(q)).add(c).addScaledVector(d, k); m.position.y += 0.03 * Math.sin(k * Math.PI); m.quaternion.copy(r).premultiply(q); } }, ease.out); });
    } game._shoved = true;
  }
  _seat() { const { k } = this; k.stiff = 3.5; k.peek = 1; k.lidTo = k.lid = 0; k.lookAt = null; k.jawTo = 0; k.tiltTo = 0; k.pleasedTo = 0.25; k.browTo = 0.3; k.place(OUTSIDE.clone()); k.give.set('bowl', true).go(PALM, 0); k.hold.set('grip', true).go(JAMB, 0); k.give.float = 0.6; this.inn = 1; this.shown = true; this.off_ = false; const H = this.gateway; H.target = H.angle = H.max; for (let i = 0; i < 40; i++) k.update(1 / 30); }
  async settled() { this.state = 'waiting'; await this.load(); this._seat(); this._shove(); await this._leaf(); }

  /** the leaf lies in his palm until you have understood it */
  async _leaf() {
    const { game, k } = this; if (!this.note) {
      const w = 0.30, h = w * 1480 / 1080, g = new THREE.PlaneGeometry(w, h, 22, 30), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const u = p.getX(i) / w * 2, v = p.getY(i) / h * 2; p.setZ(i, 0.030 * Math.abs(u) ** 1.6 + 0.034 * v * v * v * v + 0.012 * v * v + 0.004 * Math.sin(v * 9 + 1) * Math.abs(u) + 0.003 * Math.sin(u * 7 + v * 4)); } g.computeVertexNormals();
      this.cv = Object.assign(document.createElement('canvas'), { width: 1080, height: 1480 }); this.tex = new THREE.CanvasTexture(this.cv); this.tex.colorSpace = THREE.SRGBColorSpace; this.tex.anisotropy = 8; const n = this.note = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ map: this.tex, roughness: 0.55, side: THREE.DoubleSide, alphaTest: 0.5, emissive: 0xffffff, emissiveMap: this.tex, emissiveIntensity: 0.16 })); n.name = 'Prop_Leaf'; n.userData.keep = true; n.castShadow = n.receiveShadow = true;
      this.offs.push(game.input.register(n, { cursor: 'hover', label: 'his order', jp: '注文', enabled: () => n.visible && this.state === 'waiting' && game.walker.on && !game.walker.still, onClick: () => this.read() }));
    }
    await this.L.draw(this.cv.getContext('2d'), this.wish); this.tex.needsUpdate = true; const n = this.note; k.give.B.hand.add(n); n.position.set(-0.015, -0.120, -0.315); n.rotation.set(Math.PI / 2 - 0.06, 0, -0.12, 'XYZ'); n.visible = true;
  }
  put() { return this._leaf(); }
  chat() { const { k } = this; k.browTo = 0.8; setTimeout(() => { k.browTo = 0.3; }, 1800); return super.chat(); }

  /** back on your feet, whatever it was that got interrupted */
  home() {
    const { k } = this; if (k?.hands && this.state !== 'fed' && this.shown) { this._tidy?.(); if (this.state === 'coming') { this.free = this.watch = null; this.game.input.hideCursor(false); this.me.here = true; this.state = 'waiting'; } if (this.state === 'waiting') { this._seat(); this._leaf(); } }
    if (this.state === 'leaving') this._gone(); if (this.state === 'away') { this.t = 0; this.wait = this.soon ? 3 : this.me.n ? 26 : 9; } if (this.state === 'fed') wait(2.5).then(() => this.leave());
  }

  // ---------------------------------------------------------------- what he came for
  /** You put it on his hand. The hand goes out, the head opens, and it is a very large room for one small cake. */
  async serve(s) {
    const { k, game, me } = this, { engine: eng, rig, audio, apartment: apt, landlord: lord, life } = game, w = this.wish, wanted = w.want === s.recipe, bad = verdict(s), WHO = this.L.who, cam = eng.camera, sun = eng.scene.userData.shafts, snd = (n, v = 0.4, r = 1, o = {}) => audio.play(n, { vol: v, rate: r, ...o }), plate = s.state.plateObj || s.k.p.PlateRinka;
    game.input.hideCursor(true); game.overlay.clearHints(); snd('ceramic_clink', 0.4); await life.veil(true, 0.4); this._seat(); this.note.visible = false; apt.sit = null; if (sun) eng.shafts.set(sun[0], sun[1] * 0.3); game.hands?.use?.('off'); s.k.scene.attach(plate); plate.position.copy(B(1.34, 0.50, 0.42)); k.lookAt = () => k.give.palm(); let foc = eng.add(() => eng.focus(cam.position.distanceTo(k.give.palm()), 0.8, 0.7)); rig.set(B(1.60, 0.86, 1.02), B(0.60, 0.20, 0.40), 56); rig.update(0); life.veil(false, 0.5); await wait(0.5);
    const crumbs = new Crumbs(apt.scene, () => -0.118), offC = eng.add((dt) => crumbs.update(dt)); this._tidy = () => { this._tidy = null; if (sun) eng.shafts.set(...sun); foc?.(); offC?.(); crumbs.mesh.removeFromParent(); crumbs.mesh.dispose(); if (this.coin) this.coin.visible = false; };
    const v = new V3(), left = s.state.plated.filter((c) => !c.eaten && c.vol).sort((a, b) => a.holder.getWorldPosition(v).x - b.holder.getWorldPosition(v).x), c = (w.pick && left.find(w.pick)) || left[0]; k.browTo = 0.7; k.lookAt = () => (c ? c.holder.getWorldPosition(new V3()) : plate.position); await tween(0.5, (q) => { plate.position.y = 0.42 - 0.05 * q; }, ease.out);
    if (c) {
      s.k.lifts?.delete(c.holder); await c.vol.info?.(); c.vol.mesh.geometry.computeBoundingBox(); const bb = c.vol.mesh.geometry.boundingBox, low = bb.min.y; s.k.scene.attach(c.holder); snd('cloth', 0.2, 0.9); const flat = new THREE.Quaternion().setFromAxisAngle(new V3(0, 1, 0), 0.5); await arc(c.holder, () => ({ pos: k.give.palm(0.012 - low), quat: flat }), { dur: 1.1, height: 0.10, squash: 0 }); k.give.B.hand.attach(c.holder); snd('plate_set', 0.12, 0.7); k.give.tap = 0; k.give.set({ f: [0.42, 0.50, 0.36], th: [0.25, 0.45, 0.3], sp: 0.9 }); rig.goTo(B(1.44, 0.80, 0.90), B(0.62, 0.22, 0.34), { fov: 48, duration: 1.8 }); await wait(0.7); await this.tell([WHO, wanted ? this.L.right[me.n ? 1 : 0] : this.L.wrong, 0]);
      plate.visible = false; await this._eat({ s, c, low, snd, crumbs, w, bad, wanted, foc: (f) => { foc?.(); foc = f; } }); c.holder.removeFromParent(); c.eaten = true; c.vol.dispose(); (c.extra || []).forEach((x) => x.dispose());
    }
    let extra = 0; if (wanted) { k.nod = 1; await this.tell([WHO, w.thanks]); await this.pay(); await this._bring(s); extra = w.pay; if (!me.n) { lord.him.curious = 1; await this.tell([LORD, this.L.gift, 0]); lord.him.curious = 0; } else await wait(0.8); me.n++; me.here = false; me.seen = this._cooked() + 1; this.state = 'fed'; game.profile.store(); } else { await this.tell([WHO, this.L.other]); this._offer(1.6); this.note.visible = true; }
    foc?.(); foc = null; k.lookAt = null; k.jawTo = 0; k.pleasedTo = 0.3; game.input.hideCursor(false); game.hands?.use?.(null); const last = this.state;
    return { extra, bad, wanted, back: { at: [1.24, 1.26], look: [0.62, 0.0, 1.18] }, after: async () => { this._tidy?.(); if (last === 'fed' && this.state === 'fed') { await wait(0.8); this.leave(); } } };
  }
  async _eat({ c, snd, crumbs, w, bad, wanted, foc }) {
    const { k, game } = this, { rig, engine: eng } = game, cam = eng.camera, WHO = this.L.who, o = c.holder; k.lookAt = () => o.getWorldPosition(new V3());
    // out it goes, on its string, and up; you step after it as far as the doorstep
    k.pull(k.give); this.creak(0.6); k.peek = 0; k.at.set(0.60, 1.44, 1.52); this.inn = 0; await wait(0.25); rig.goTo(B(0.78, 0.56, 1.13), B(0.60, -1.2, 1.00), { fov: 58, duration: 2.6 }); foc(eng.add(() => eng.focus(cam.position.distanceTo(k.mouth()), 0.9, 0.8))); await k.give.go(at(new V3(0.72, 0.42, 1.10), Q(0.12, 0.05, Math.PI)), 1.7); const lipAt = () => { const m = k.mouth(0.10); return { p: m.add(new V3(0.02, -0.155, 0.33)), q: Q(0.40, 0.05, Math.PI) }; };
    snd('stone', 0.5, 0.5); k.jawTo = 0.48; k.browTo = 0.9; k.lookAt = () => k.give.palm(); await k.give.go(lipAt, 1.6); snd('stone', 0.2, 0.8, { dur: 0.5 }); k.tiltTo = 0.03; game.apartment.scene.attach(o); await arc(o, () => ({ pos: k.head.localToWorld(new V3(0.02, -0.80, 0.30)), quat: o.quaternion.clone() }), { dur: 0.75, height: 0.05, squash: 0 }); k.head.attach(o); k.lookAt = null; k.jawTo = 0; await wait(0.22); snd('boom', 0.22, 1.1); this.quake(0.004); o.visible = false; k.give.set('rest').go(at(new V3(0.86, 0.34, 1.02), Q(0.35, 0.10, Math.PI - 0.2)), 1.5);
    // stone teeth, if he has teeth. Leaves come down
    k.lidTo = 0.75; for (let i = 0; i < 5; i++) { k.jawTo = 0.10 + 0.05 * (i % 2); k.tiltTo = 0.025 * (i % 2 ? 1 : -1); await wait(0.24); k.jawTo = 0; snd('stone', 0.34, 0.75 + 0.15 * Math.random(), { dur: 0.45 }); snd('cookie_bite', 0.30, 0.50, { lowpass: 1100 }); this.quake(0.0022); for (let q = 0; q < 7; q++) crumbs.spawn(k.mouth(0.03).add(new V3((Math.random() - 0.5) * 0.26, -0.02, 0)), [[154, 92, 42], [217, 168, 96], [74, 96, 34], [58, 76, 26]][q % 4], new V3((Math.random() - 0.5) * 0.3, 0.05, -0.12 - 0.2 * Math.random())); await wait(0.30); }
    snd('boom', 0.16, 0.6); k.nod = 0.6; k.lidTo = 0; k.tiltTo = 0; await wait(0.8); if (bad) { k.shake = 1.1; k.browTo = -0.6; this.creak(0.4); await this.tell([WHO, bad.line[0]]); k.browTo = 0.3; } else { k.pleasedTo = 1; k.browTo = 0.8; k.hold.wiggle = 1; k.give.wiggle = 1; await wait(0.5); await this.tell([WHO, wanted ? w.taste : 'I do not know what it was. It was kind.', 0.3]); k.pleasedTo = 0.6; }
  }
  /** his hands are too big for a table: it lies on the palm, and he holds it in through the door */
  async _bring() {
    const { game, k, me } = this, { rig, engine: eng, overlay: ov, audio } = game, f = FOLK.find((q) => q.key === this.L.key)?.brings, b = this.L.brings; if (!f || !RECIPES[f.id] || me.n + 1 !== f.at) return; const card = await recipeCard(f.id, b.card), cam = eng.camera;
    k.give.set('fist'); this.creak(0.4); await k.give.go(at(new V3(0.72, 0.10, -0.10), Q(0.1, 0.05, Math.PI)), 1.3); if (this.coin) this.coin.visible = false; await this.tell([WHO, b.say[0], 0.2]); card.traverse((o) => { o.userData.keep = true; }); game.apartment.scene.add(card); card.visible = false; const lie = () => k.give.palm(0.030), fol = eng.add(() => { card.position.copy(lie()); card.rotation.set(0, 0.5, 0); });
    await k.give.go(at(new V3(0.69, 0.13, 0.05), Q(0.04, 0.05, Math.PI)), 1.5); this.inn = 1; rig.goTo(B(0.94, 0.86, 0.80), B(0.69, 0.33, 0.14), { fov: 40, duration: 1.4 }); card.visible = true; audio.play('page_turn', { vol: 0.35, rate: 1.1 }); k.give.set({ f: [0.10, 0.14, 0.10], th: [0.02, 0.12, 0.1], sp: 0.8 }); k.lookAt = lie; await wait(0.9); eng.focus(cam.position.distanceTo(card.position), 0.4, 0.9); await this.tell([WHO, b.say[1], 0.2]);
    game.input.hideCursor(false); await new Promise((res) => { const h = ov.hint('take the recipe', { anchor: () => card.position.clone().add(new V3(0.06, 0.06, 0)), choice: () => { h.remove(); res(); } }); }); game.input.hideCursor(true); fol(); audio.play('page_turn', { vol: 0.4 }); await arc(card, () => ({ pos: cam.localToWorld(new V3(0.03, -0.18, -0.12)), quat: cam.getWorldQuaternion(new THREE.Quaternion()).multiply(new THREE.Quaternion().setFromAxisAngle(new V3(1, 0, 0), 1.2)) }), { dur: 0.8, height: 0.03, squash: 0 }); card.removeFromParent(); ov.say(`New on the fridge: ${NAMES[f.id]}`); audio.play('furin', { vol: 0.25 }); await wait(1.3); await this.tell([WHO, b.after, 0.2]);
  }
  /** Resin, a very old drop of it, and somebody who got stuck in it on a warm day */
  async pay() {
    const { game, k } = this, { rig, engine: eng, audio } = game; if (!this.coin) {
      const G = this.coin = new THREE.Group(), g = new THREE.SphereGeometry(0.070, 72, 48), p = g.attributes.position, v = new V3(); for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); const n = v.clone().normalize(), b = 1 + 0.045 * Math.sin(n.x * 2.6 + 1) * Math.sin(n.y * 2.3 + 0.5) + 0.028 * Math.sin(n.z * 3.4 + n.x * 2) + 0.09 * Math.max(0, n.x) ** 2; p.setXYZ(i, v.x * b * 1.22, v.y * b * 0.74, v.z * b * 0.92); } g.computeVertexNormals(); const N = g.attributes.normal, seen = new Map(); for (let i = 0; i < p.count; i++) { const key = [p.getX(i), p.getY(i), p.getZ(i)].map((q) => Math.round(q * 1e5)).join(); (seen.get(key) || seen.set(key, []).get(key)).push(i); } for (const l of seen.values()) { v.set(0, 0, 0); for (const i of l) v.add(new V3().fromBufferAttribute(N, i)); v.normalize(); for (const i of l) N.setXYZ(i, v.x, v.y, v.z); }
      const m = new THREE.MeshPhysicalMaterial({ color: 0xffb040, transparent: true, opacity: 0.5, roughness: 0.05, envMapIntensity: 1.2, clearcoat: 1, clearcoatRoughness: 0.04, depthWrite: false }); m.onBeforeCompile = (sh) => { sh.fragmentShader = put(sh.fragmentShader, '#include <opaque_fragment>', 'float fr = pow(1. - abs(dot(normalize(vViewPosition), normal)), 1.6); outgoingLight = outgoingLight * .55 + mix(vec3(1.05, .50, .06), vec3(.40, .10, .005), fr) * .62; diffuseColor.a = mix(.24, .96, smoothstep(.05, .85, fr));\n#include <opaque_fragment>'); }; const shell = new THREE.Mesh(g, m); shell.renderOrder = 3; G.add(shell); const back = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: 0xc8730f, side: THREE.BackSide })); back.scale.setScalar(0.985); G.add(back);
      const M = beeSkin(), H = new THREE.Group(), geo = {}; for (const f of await Promise.all(['bee', 'bee_body'].map((n) => loadGLTF(`/assets/models/${n}.glb`)))) f.scene.traverse((o) => { if (o.isMesh) geo[o.name] = o.geometry; }); for (const [n, m, x = 0, a = 0] of [['Body', M.body], ['Bits', M.bits], ['Fur', M.bits], ['WingL', M.wing, -0.36, 0.5], ['WingR', M.wing, 0.36, -0.5]]) { if (!geo[n]) continue; const o = new THREE.Mesh(geo[n], m); o.frustumCulled = false; if (x) { o.position.set(x, 0.33, -0.40); o.rotation.set(0.12, a, 0); } H.add(o); } { const b = new THREE.Box3().setFromBufferAttribute(geo.Body.attributes.position), z = b.getSize(new V3()); H.scale.setScalar(0.074 / Math.max(z.x, z.y, z.z)); H.rotation.set(0.15, 0.5, Math.PI + 0.15); G.add(H); }
      G.name = 'Prop_Amber'; G.traverse((o) => { o.userData.keep = true; o.raycast = () => {}; });
    }
    const c = this.coin; k.lookAt = () => k.give.palm(); k.give.set('fist'); await wait(0.5); k.give.B.hand.add(c); c.position.set(-0.02, -0.152, -0.33); c.rotation.set(0.2, 0.6, Math.PI); c.visible = false; rig.goTo(B(0.98, 0.98, 0.80), B(0.68, 0.33, 0.15), { fov: 44, duration: 2.0 }); this.creak(0.4); await k.give.go(at(new V3(0.69, 0.13, 0.05), Q(0.04, 0.05, Math.PI)), 1.9); this.inn = 1; eng.focus(eng.camera.position.distanceTo(k.give.palm()), 0.5, 1.0); await wait(0.25); c.visible = true; audio.play('stone', { vol: 0.35, rate: 0.7 }); k.give.set({ f: [0.16, 0.24, 0.16], th: [0.02, 0.15, 0.1], sp: 0.7 }); await wait(0.7); audio.play('pearl', { vol: 0.4, rate: 0.7, variant: 0 }); const y0 = c.rotation.y; await tween(1.6, (q) => { c.rotation.y = y0 + 0.7 * q; }, ease.inOut); await wait(0.6);
  }

  /** the wood takes him back; the last thing you see is a finger on the door */
  async leave() {
    if (this.state !== 'fed') return; this.state = 'leaving'; const { k, game } = this, door = this.gateway; if (this.note) this.note.visible = false; this.say(this.L.who, this.L.bye[(this.me.n - 1) % 3]); k.peek = 1; k.at.copy(OUTSIDE); k.lookAt = null; k.pleasedTo = 0.7; await wait(1.5); if (this.coin) this.coin.visible = false; k.give.set('rest'); await this._withdraw(1.5); k.hold.set('wide').go(at(new V3(0.17, 0.52, 0.94), Q(1.32, -0.2, 0.12)), 1.4); await wait(1.3); k.hold.wiggle = 1; this.creak(0.3, 1.0); await wait(1.5);
    this.grind(0.5, 0.4); k.pull(); k.stiff = 0.9; k.at.set(0.75, 1.75, 4.6); k.hold.set('rest').go(() => ({ p: k.head.localToWorld(new V3(0.75, -0.9, 0.45)), q: Q(0.3, 0, 0) }), 2.6); k.give.go(() => ({ p: k.head.localToWorld(new V3(-0.75, -0.9, 0.45)), q: Q(0.3, 0, Math.PI) }), 2.6); await wait(4.2); door.set(0); await wait(1.5); const a = game.audio; [0, 1100].forEach((t, i) => setTimeout(() => { a.play('boom', { vol: 0.24 - i * 0.09, rate: 0.5 }); this.quake(0.003); }, 500 + t)); await wait(0.6); this._gone();
  }
  _gone() { const { k } = this; this.shown = this.body.visible = this.pad.visible = false; this.inn = 0; if (k) { k.all.visible = false; k.lookAt = null; k.stiff = 5.5; } if (this.coin) this.coin.visible = false; this.gateway.set(0); this.state = 'away'; this.t = 0; this.wait = 60; }
  dispose() { this.wood?.removeFromParent(); this.pad.removeFromParent(); super.dispose(); }
}
