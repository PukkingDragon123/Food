import * as THREE from 'three';
import { B } from '../core/assets.js';
import { arc, tween, wait } from '../game/motion.js';
import { Street, U } from './street.js';
import { Keeper } from './keeper.js';
import { Basket } from './basket.js';
import { Walls } from './walls.js';
import { GOODS, TALK, SHUT, BASKET } from './goods.js';
import { Asks } from './asks.js';

/**
 * The old street behind the shoe cupboard. You walk it on your own feet, pick a basket up from the counter, look at it,
 * pay, and it goes into the wicker basket on your arm. The three behind the counters watch you do it.
 */
const V3 = THREE.Vector3, Q4 = THREE.Quaternion, WHO = { rabbit: { at: [-2.74, 2.90, 0.42], ry: 1.5708, mouth: 1.25 }, bear: { at: [2.70, 5.0, 0.0], ry: -1.5708, mouth: 1.35 }, monkey: { at: [-2.62, 9.0, 0.16], ry: 1.5708, mouth: 1.15 } };
const damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt));

export class Market {
  constructor(game) { this.game = game; this.in = false; this.keepers = {}; }
  load() { return (this.loading ||= this._load()); }
  async _load() {
    const { game } = this, { engine } = game; this.street = new Street(engine); const [, ...K] = await Promise.all([this.street.load(), ...Object.keys(WHO).map(async (n) => { const k = new Keeper(n, engine); await k.load(); return [n, k]; })]); const S = this.scene = this.street.scene;
    for (const [n, k] of K) {
      const w = WHO[n], s = Math.sign(-w.at[0]); k.root.position.copy(B(...w.at)); k.root.rotation.y = w.ry; S.add(k.root); this.keepers[n] = k; k.home = B(w.at[0] + s * 2.2, w.at[1], 1.2); k.look.copy(k.home);
      const key = new THREE.PointLight(0xffb271, 6.2, 5.5, 1.8), rim = new THREE.PointLight(0xff9a52, 2.4, 3.2, 1.8); key.position.copy(B(w.at[0] + s * 1.15, w.at[1] - 0.6, 2.05)); rim.position.copy(B(w.at[0] - s * 0.35, w.at[1] + 0.75, 2.1)); S.add(key, rim);
    }
    this.walls = await new Walls(this.street, this.keepers, game.audio).load(); this.walls.onguest = () => { if (this.in && !this.busy && this.game.walker.on && Math.random() < (this.said?.bearbee === undefined ? 1 : 0.35)) this.talk('bear', 'bee'); }; this.basket = await new Basket().load(); this.hold = 0; this.want = 0;
    game.input.on((t, e) => { if (t === 'key' && e === 'Escape') this._no?.(); }); this.off = engine.add((dt) => { if (this.in || this.peek) this.update(dt); }); this._things(); return this;
  }

  /** everything you can touch here; the flat keeps its own list while you are away */
  _things() {
    const { input, walker } = this.game, home = input.items; input.items = []; const free = () => walker.on && !walker.still && !this.busy;
    for (const [id, node] of this.street.goods) {
      const g = GOODS[id]; if (!g) continue; const it = { id, node, up: 0, to: 0, pos: node.position.clone(), quat: node.quaternion.clone() }; (this.items ||= new Map()).set(id, it);
      input.register(node, { label: g.pay ? `${g.name} · ¥${g.pay}` : g.name, cursor: 'grab', enabled: free, onEnter: () => { it.to = 1; this.game.audio.play('cloth', { vol: 0.05, rate: 1.5 }); this.keepers[g.by].point?.(0.6); }, onLeave: () => { it.to = 0; }, onClick: () => this.take(it) });
    }
    const box = (at, size, h) => { const m = new THREE.Mesh(new THREE.BoxGeometry(size[0], size[2], size[1]), new THREE.MeshBasicMaterial({ visible: false })); m.position.copy(B(...at)); m.userData.pickable = true; this.scene.add(m); input.register(m, { cursor: 'hover', enabled: free, ...h }); return m; };
    for (const s of SHUT) { let n = 0; box(s.at, s.size, { label: s.sign, onClick: async (hit) => { this.busy = true; for (let i = 0; i < 3; i++) { this.game.audio.play('wood_tap', { vol: 0.34, rate: 0.72 + Math.random() * 0.05 }); await wait(0.19); } await wait(0.5); this.busy = false; this.game.overlay.say(s.says[n++ % s.says.length]); void hit; } }); }
    for (const [n, w] of Object.entries(WHO)) box([w.at[0], w.at[1], w.mouth], [0.8, 0.9, 1.0], { label: { rabbit: 'Usu', bear: 'Kuma', monkey: 'Saru' }[n], onClick: () => { this.keepers[n].mood?.(); this.talk(n, 'again'); } });
    box([0, 0.02, 1.0], [0.95, 0.2, 2.0], { label: 'home', onClick: () => this.leave() });
    this.asks = this.game.asks ||= new Asks(this.game); this.asks.stand(this); this.touch = input.items; input.items = home;
  }

  /** something to read on a counter */
  note(m, h) { this.game.input.register(m, { cursor: 'hover', enabled: () => this.game.walker.on && !this.game.walker.still && !this.busy, ...h }); }

  talk(n, kind, o) { const t = TALK[n], l = Array.isArray(t[kind]) ? t[kind] : [t[kind]]; this.said ||= {}; const i = this.said[n + kind] = (this.said[n + kind] ?? -1) + 1; return this.speak(n, l[i % l.length], o); }
  speak(n, text, o) { const k = this.keepers[n]; k.speak(Math.min(3.4, 0.5 + text.length * 0.052)); this.game.audio.play('squeak', { vol: 0.06, rate: 0.42 * TALK[n].voice + 0.1 + Math.random() * 0.06 }); return this.game.overlay.say(text, o); }

  /** Pick a basket up off the counter and turn it in your hands. */
  async take(it) {
    const { game } = this, { walker, overlay: ov, engine: { camera: cam }, audio, profile } = game, g = GOODS[it.id], n = g.by, k = this.keepers[n]; if (this.busy) return; this.busy = true; walker.pause(true); game.input.release(); audio.play('tray', { vol: 0.30, rate: 1.15 }); k.look.copy(cam.position);
    const own = this.street.own.get(it.id), node = it.node, home = { pos: it.pos.clone(), quat: it.quat.clone() }; it.held = true; tween(0.55, (e) => { own.value = e * 0.8; });
    const f = cam.getWorldDirection(new V3()).setY(0).normalize(), r = new V3(-f.z, 0, f.x), size = new THREE.Box3().setFromObject(node).getSize(new V3()), wide = Math.max(size.x, size.z) / 2, far = Math.min(0.86, 0.34 + wide * 1.75), spot = cam.position.clone().addScaledVector(f, far).add(new V3(0, -size.y * 0.5 - far * 0.19, 0)), turn = new Q4().setFromAxisAngle(r, 0.62).multiply(node.quaternion);
    await arc(node, { pos: spot, quat: turn }, { dur: 0.62, height: 0.10, squash: 0.03 }); let t = 0, gone = false; const idle = game.engine.add((dt) => { if (gone) return; t += dt; node.position.y = spot.y + Math.sin(t * 1.5) * 0.004; node.quaternion.setFromAxisAngle(new V3(0, 1, 0), Math.sin(t * 0.7) * 0.10 + (game.input.ndc.x || 0) * 0.45).multiply(turn); });
    this.speak(n, TALK[n].look[it.id]); let yes = false;
    if (g.pay) {
      ov.showYen(profile.data.yen); this.want = 1; const side = (dx) => () => node.position.clone().addScaledVector(r, dx).add(new V3(0, size.y * 0.42, 0)); const H = []; yes = await new Promise((res) => { this._no = () => res(false); H.push(ov.hint(`¥${g.pay}, into the basket`, { anchor: side(wide + 0.165), choice: () => res(true) }), ov.hint('put it back', { anchor: side(-wide - 0.10), choice: () => res(false) })); }); H.forEach((h) => h.remove()); this._no = null;
    } else await wait(2.2);
    if (yes && profile.data.yen < g.pay) { yes = false; this.talk(n, 'poor'); audio.play('wood_tap', { vol: 0.2, rate: 0.7 }); await wait(0.5); } else if (yes) await this._pay(it, g, spot, r); else if (g.pay) this.talk(n, 'no');
    gone = true; idle(); this.want = 0; tween(0.5, (e) => { own.value = 0.8 * (1 - e); }); await arc(node, home, { dur: 0.55, height: 0.09, squash: 0.02 }); audio.play('tray', { vol: 0.26, rate: 0.95 }); it.held = false; it.to = it.up = 0; setTimeout(() => { if (!this.busy) ov.purse.classList.add('off'); }, 1600);
    walker.pause(false); this.busy = false; game.input.lock();
  }

  /** The coins, and what is in the tray slides into your basket. */
  async _pay(it, g, spot, r) {
    const { game } = this, { profile, audio, overlay: ov, engine: { camera: cam } } = game, n = g.by; audio.play('keys', { vol: 0.32, rate: 1.5 }); profile.data.yen -= g.pay; game.stock.put(it.id); ov.showYen(profile.data.yen); this.keepers[n].nod();
    // a copy of what is in the tray, with the paper on its lids; the counter is never empty
    const inv = it.node.matrixWorld.clone().invert(), all = new THREE.Group(), heap = new THREE.Group(), box = new THREE.Box3(), t = new THREE.Box3(); it.node.updateWorldMatrix(true, true); inv.copy(it.node.matrixWorld).invert();
    it.node.traverse((o) => { if (!o.isMesh || /Mk_Bamboo/.test(o.name) || (/Mk_(Straw|Linen|Rope)/.test(o.name) && !/^Sell_(honey|cream)/.test(o.name))) return; const c = new THREE.Mesh(o.geometry, o.material); c.raycast = () => {}; inv.clone().multiply(o.matrixWorld).decompose(c.position, c.quaternion, c.scale); c.updateMatrix(); heap.add(c); if (!o.geometry.boundingBox) o.geometry.computeBoundingBox(); box.union(t.copy(o.geometry.boundingBox).applyMatrix4(c.matrix)); });
    const mid = box.getCenter(new V3()), S = box.getSize(new V3()), fit = Math.min(0.62, 0.150 / Math.max(S.x, S.z)), lay = this.basket.spot(), yaw = Math.random() * 3, a = mid.clone().applyMatrix4(it.node.matrixWorld), q0 = it.node.quaternion.clone(); heap.position.copy(mid).negate(); all.add(heap); all.position.copy(a); all.quaternion.copy(q0); this.scene.add(all); lay.y += S.y * fit / 2;
    await tween(0.66, (e) => { all.position.lerpVectors(a, this.basket.localToWorld(lay.clone()), e); all.position.y += Math.sin(e * Math.PI) * 0.14; all.scale.setScalar(1 + (fit - 1) * e); all.quaternion.slerpQuaternions(q0, this.basket.stand(it.quat, yaw), e); });
    this.basket.put(all); this.dip = 1; audio.play('paper_bag', { vol: 0.34, rate: 0.9 });
    this.talk(n, 'buy'); ov.hint(`${g.name} for ${BASKET} dishes`, { anchor: () => this.basket.getWorldPosition(new V3()).add(new V3(0, 0.21, 0)), life: 2.2 }); await wait(0.9);
  }

  /** Step out of the cupboard. `from` is where the camera already is (the portal hands it over), else you simply stand there. */
  async enter({ cut = true } = {}) {
    await this.load(); const { game } = this, { walker, engine, input, rig, audio } = game; this.back = { items: input.items, scene: engine.scene, env: engine.scene.environment }; this.in = true; this.peek = false; input.release(); input.items = this.touch; this.scene.add(engine.camera); engine.setScene(this.scene, engine.camera); engine.camera.add(this.basket);
    game.place = this; walker.place = this; walker.scene = this.scene; this.quiet = [...audio.loops].map((h) => [h, h.vol]); for (const [h] of this.quiet) h.set(0, 0.6); this.sounds = [audio.loop('city_jp', { vol: 0.16, lowpass: 900, fadeIn: 2 })].filter(Boolean); if (cut) { walker.pos.set(0, 0.75); walker.yaw = walker.lookYaw = Math.PI / 2; walker.pitch = walker.lookPitch = 0.02; }
    this.met ||= {}; this.closest = null; this.since = 0; this.walls.open();
  }
  /** back to the flat's own scene, whoever is standing in it */
  exit() {
    const { engine, input, apartment, walker, audio } = this.game, game = this.game; void audio; void apartment; for (const h of this.sounds) h.stop?.(0.6); this.walls.close(); this.in = false; game.place = null; walker.place = null; walker.scene = null; input.release(); input.items = this.back.items; engine.camera.remove(this.basket); this.basket.visible = false; game.apartment.scene.add(engine.camera); engine.setScene(game.apartment.scene, engine.camera); engine.focus(2.2, 3, 0); for (const [h, v] of this.quiet) h.set(v, 0.8);
  }
  /** Home again, through the paper door. */
  async leave() {
    if (this.busy) return; this.busy = true; const { game } = this, { walker, engine, input, audio, overlay: ov } = game; walker.pause(true); audio.play('door_open', { vol: 0.35, rate: 1.1 }); ov.purse.classList.add('off');
    await game.life.veil(true, 0.55); this.exit();
    walker.pos.copy(walker.stand(0.86, 0.47)); walker.yaw = walker.lookYaw = 0.55; walker.pitch = walker.lookPitch = -0.05; walker.still = false; walker.vel.set(0, 0); walker.floor = walker._ground(); game.door?.shut(); this.busy = false;
    await game.life.veil(false, 0.6); if (this.basket.empty()) audio.play('paper_bag', { vol: 0.3 });
  }

  /** they have been looking at the paper, and then at you */
  hungry(n) { const m = this.asks.slip[n]; this.speak(n, { rabbit: 'The paper. Read the paper.', bear: 'I wrote something down. You do not have to. It is only if you like.', monkey: 'Psst. The paper. Read it like a secret.' }[n]); this.game.overlay.hint('a note', { anchor: () => m.getWorldPosition(new V3()).add(new V3(0, 0.07, 0)), circle: 34, life: 5 }); }

  dist(x, y) { return this.street.dist(x, y); }

  update(dt) {
    const { game } = this, { walker, engine: { camera: cam } } = game; this.street.update(dt); this.walls.update(dt, cam, this.in); if (this.in) U.uWalk.value.copy(cam.position).setY(cam.position.y); else U.uWalk.value.set(0, -9, 0);
    for (const it of this.items.values()) if (!it.held) { it.up = damp(it.up, it.to, 11, dt); it.node.position.set(it.pos.x, it.pos.y + 0.022 * it.up, it.pos.z); it.node.rotation.z = 0.03 * it.up * Math.sin(U.uT.value * 5); }
    // they notice you, one at a time
    const F = cam.getWorldDirection(this.fwd ||= new V3()); let near = null, nd = 9; for (const [n, k] of Object.entries(this.keepers)) { const d = Math.hypot(k.root.position.x - cam.position.x, k.root.position.z - cam.position.z); if (d < nd) { nd = d; near = n; } if (k.gaze) k.look.lerp(k.gaze(), 1 - Math.exp(-dt * 7)); else if (d < 4.6 && this.in) k.look.lerp(cam.position, 1 - Math.exp(-dt * 5)); else k.look.lerp(k.home, 1 - Math.exp(-dt * 2)); k.root.visible = d < 13 && (d < 1.6 || (k.root.position.x - cam.position.x) * F.x + (k.root.position.z - cam.position.z) * F.z > -0.35 * d); k.detail(d); if (k.root.visible) k.update(dt); }
    if (this.in && nd < 2.75 && near !== this.closest && !this.busy && walker.on) { this.closest = near; const k = this.keepers[near]; if (!this.met[near]) { this.met[near] = 1; k.greet(); this.talk(near, 'first').then(() => { if (this.in && this.closest === near && !this.busy) this.talk(near, 'first'); }).then(() => { if (this.in && this.closest === near && !this.busy && !this.asks.me(near).asked) this.hungry(near); }); } else k.greet(); } else if (nd > 3.6) this.closest = null;
    // the basket on your arm: comes up when something goes in, or when you look down at it
    const down = walker.pitch < -0.62 && this.basket.things.length ? 0.8 : 0; this.hold = damp(this.hold, Math.max(this.want, down), 7, dt); this.dip = damp(this.dip || 0, 0, 6, dt); const h = this.hold, b = this.basket, t = U.uT.value; b.visible = this.in && h > 0.02;
    const half = Math.tan(cam.fov * Math.PI / 360) * 0.62, X = Math.min(half * cam.aspect - 0.16, 0.36); b.position.set(X, -half + 0.045 - (1 - h) * 0.34 - this.dip * 0.022 + Math.sin(t * 1.3) * 0.002, -0.62); b.rotation.set(0.52, -0.35 + Math.sin(t * 0.9) * 0.02, this.dip * 0.06);
  }
}
