import * as THREE from 'three';
import { B } from '../core/assets.js';
import { TABLE_Y, yaw } from './kitchen.js';
import { arc, wait } from './motion.js';
import { Bowl } from './bowl.js';

const V3 = THREE.Vector3;
/** Weight, grip and voice of what stands on the table. dust: what puffs out when it lands hard; bag: spills while tipped over. */
const STUFF = {
  Flour: { mass: 0.7, friction: 0.8, bounce: 0.02, snd: 'paper_bag', dust: 'flour', bag: [247, 241, 228] }, Sugar: { mass: 0.7, friction: 0.7, bounce: 0.02, snd: 'paper_bag', bag: [250, 248, 243] },
  Cocoa: { mass: 0.2, snd: 'wood_tap', dust: 'cocoa' }, Eggs: { mass: 0.4, snd: 'tray', pack: true }, Butter: { mass: 0.2, snd: 'cardboard' },
  Strawberry: { mass: 0.12, snd: 'wood_tap' }, ChocoChips: { mass: 0.15, snd: 'paper_bag' }, Almonds: { mass: 0.2, snd: 'paper_bag' }, ShiroAn: { mass: 0.35, snd: 'ceramic_clink' },
  Lemon: { mass: 0.12, friction: 0.4, bounce: 0.3, snd: 'wood_tap', spin: 0.35 }, CreamCheese: { mass: 0.2, snd: 'cardboard' }, KuroGoma: { mass: 0.25, snd: 'ceramic_clink' },
  CreamJug: { mass: 0.5, snd: 'ceramic_clink' }, Cherries: { mass: 0.3, snd: 'ceramic_clink' }, FreshStrawberries: { mass: 0.3, snd: 'tray' }, FreshBlueberries: { mass: 0.25, snd: 'tray' }, HoneyJar: { mass: 0.45, snd: 'ceramic_clink' },
  RollingPin: { mass: 0.4, friction: 0.35, snd: 'wood_tap', spin: 0.3 }, Whisk: { mass: 0.09, snd: 'tray' }, Spatula: { mass: 0.07, snd: 'wood_tap' }, HoneyDipper: { mass: 0.04, snd: 'wood_tap', spin: 0.3 },
};
const HOLLOW = ['Bowl', 'TartTin', 'HoneycombMold', 'Tray', 'Basket'];

/** Pick anything up while the kitchen waits for you: it hangs from your fingers, and what you drop, drops. */
export class Loose {
  constructor(s) {
    this.s = s; this.waiting = 0; this.cand = null; this.ray = new THREE.Raycaster();
    const { game } = s; this.phys = game.phys;
    this.off = [s.input.on((t, d) => { if (t === 'down') this._down(); if (t === 'up') this._up(); }), game.engine.add((dt) => this.update(dt))];
    this.spots = new Map(); this.broken = [];
    this.phys.init();
  }

  names() { return Object.keys(STUFF).filter((n) => { const o = this.s.k.p[n]; if (!o?.visible) return false; const y = o.getWorldPosition(new V3()).y; return y > TABLE_Y - 0.03 && y < TABLE_Y + 0.4 || this.phys.bodies.has(o); }); }

  _pick() {
    this.ray.setFromCamera(this.s.input.ndc, this.s.game.engine.camera);
    const objs = this.names().map((n) => this.s.k.p[n]), hit = this.ray.intersectObjects(objs, true).find((h) => h.object.material?.visible !== false);
    if (!hit) return null;
    let o = hit.object; while (o && !objs.includes(o)) o = o.parent;
    return o && { obj: o, name: Object.keys(STUFF).find((n) => this.s.k.p[n] === o), point: hit.point };
  }

  _down() {
    this.cand = null;
    if (!this.waiting || !this.phys.ready || this.s.input.active?.onDrag) return;
    this.cand = this._pick(); if (this.cand) this.cand.px = this.s.input.px.clone();
  }

  _start() {
    const c = this.cand, { s, phys } = this, S = STUFF[c.name], cam = s.game.engine.camera;
    this.cand = null; s.input.active = null;                         // it is a throw now, not a click
    if (!this.spots.has(c.name)) this.spots.set(c.name, { pos: c.obj.getWorldPosition(new V3()), quat: c.obj.getWorldQuaternion(new THREE.Quaternion()) });
    const st = s.k.lifts.get(c.obj); if (st) { st.node.position.y = st.base; st.x = st.v = st.target = 0; }
    phys.setStatics(Object.entries(s.k.p).filter(([n, o]) => o.visible && o !== c.obj && !phys.bodies.has(o) && Math.abs(o.getWorldPosition(new V3()).y - TABLE_Y) < 0.12).map(([n, o]) => { if (HOLLOW.some((h) => n.startsWith(h))) o.userData.hollow = true; return o; }));
    phys.remove(c.obj);
    phys.add(c.obj, { ...S, onHit: (v, p, vel) => this._hit(c, S, v, p, vel), onRest: () => this._rest(c) });
    const plane = new THREE.Plane(), n = cam.getWorldDirection(new V3()), up = new V3(0, 1, 0);
    n.lerp(up.negate(), 0.25).normalize();                             // away from you as you push up, but mostly lifting
    plane.setFromNormalAndCoplanarPoint(n, c.point.clone().add(new V3(0, 0.02, 0)));
    const t = c.point.clone();
    phys.grab(c.obj, c.point, () => { s.input.rayFromPointer().intersectPlane(plane, t); t.y = Math.max(t.y, TABLE_Y + 0.02); return t; });
    s.audio.play('cloth', { vol: 0.12, rate: 1.4 }); s.input.cursorEl.classList.add('grab'); this.holding = c;
  }

  _up() { this.cand = null; if (this.holding) { this.phys.release(); this.holding = null; this.s.input.cursorEl.classList.remove('grab'); } }

  _hit(c, S, v, p) {
    const { s } = this, k = Math.min(1, (v - 0.35) / 2);
    s.audio.play(S.snd, { vol: 0.12 + k * 0.6, rate: 1.12 - k * 0.2 });
    const floorY = p.y < 0.4 ? 0.003 : TABLE_Y;
    if (S.dust && k > 0.1) {
      s.game.puffs.spawn(S.dust, p.clone().setY(p.y + 0.05), Math.round(4 + k * 22), 0.05 + k * 0.05, { vel: new V3(0, 0.12 * k, 0) });
      if (p.y > 0.5) for (let i = 0; i < 2 + k * 5; i++) { const a = Math.random() * 6.28, d = Math.random() * 0.07; s.game.mess.splat('dry', new V3(p.x + Math.cos(a) * d, floorY, p.z + Math.sin(a) * d), 0.02 + Math.random() * 0.035, S.dust === 'cocoa' ? [92, 56, 36] : [247, 241, 228], 0.18 + k * 0.4); }
    }
    if (k > 0.35) s.game.rig.shake(0.002 + k * 0.004);
    if (S.pack && v > 1.15) this._breakPack(c.obj, v, p);
    if (v > 1.25 && !this._told) { this._told = true; s.say(c.name === 'Eggs' ? 'Those were eggs. Past tense.' : 'Food is not a toy. ...Do it again.', c.name === 'Eggs' ? '…たまご、だったのに' : '食べ物で遊ばないの。…もう一回' ); setTimeout(() => { this._told = false; }, 9000); }
  }

  /** A hard landing goes through the pack: some eggs crack where they sit and leak onto the table. */
  _breakPack(pack, v, p) {
    const eggs = Object.values(pack.parts).filter((o) => o.userData.egg != null && o.visible);
    const n = Math.min(eggs.length - 1, v > 2.4 ? 3 : v > 1.7 ? 2 : 1);           // one always survives: the recipe can go on
    for (let i = 0; i < n; i++) { const e = eggs[i], w = e.getWorldPosition(new V3()); e.visible = false; this.smashEgg(e, w, p.y > 0.5 ? TABLE_Y : 0.002); }
  }

  /** One egg meets a hard surface: jagged shell, glossy white running out, the yolk whole or not. */
  smashEgg(src, at, y, vel = new V3()) {
    const { s, phys } = this, [top, bot] = Bowl.shellHalves(src);
    s.audio.play('egg_crack', { vol: 0.8 }); setTimeout(() => s.audio.play('squeeze', { vol: 0.4, rate: 1.5 }), 90);
    if (y > 0.5) {
      for (let i = 0; i < 9; i++) { const a = Math.random() * 6.28, d = 0.006 + Math.random() * 0.026; s.game.mess.splat('wet', new V3(at.x + Math.cos(a) * d, y, at.z + Math.sin(a) * d), 0.012 + Math.random() * 0.016, [238, 226, 186], 0.42, new V3(Math.cos(a), 0, Math.sin(a)).multiplyScalar(0.7)); }
      for (let i = 0; i < 10; i++) { const a = Math.random() * 6.28, d = 0.04 + Math.random() * 0.07; s.game.mess.splat('wet', new V3(at.x + Math.cos(a) * d, y, at.z + Math.sin(a) * d), 0.0015 + Math.random() * 0.003, [238, 214, 140], 0.7, new V3(Math.cos(a), 0, Math.sin(a))); }
      const yolk = Math.random() < 0.5;
      for (let i = 0; i < (yolk ? 3 : 8); i++) { const a = Math.random() * 6.28, d = Math.random() * (yolk ? 0.003 : 0.018); s.game.mess.splat('wet', new V3(at.x + Math.cos(a) * d + vel.x * 0.01, y, at.z + Math.sin(a) * d), yolk ? 0.014 : 0.008 + Math.random() * 0.008, [240, 160, 28], 1); }
    }
    for (const h of [top, bot]) {
      h.scale.copy(src.getWorldScale(new V3())); s.k.scene.add(h); h.position.copy(at).y = Math.max(at.y, y + 0.02);
      h.quaternion.setFromEuler(new THREE.Euler(Math.random() * 3, Math.random() * 3, Math.random() * 3));
      phys.add(h, { mass: 0.004, friction: 0.7, bounce: 0.2, onHit: (v) => { if (v > 0.6) s.audio.play('crumbs', { vol: 0.12, rate: 1.5 }); } });
      phys.bodies.get(h).rb.setLinvel({ x: vel.x * 0.3 + (Math.random() - 0.5) * 0.7, y: 0.5 + Math.random() * 0.5, z: vel.z * 0.3 + (Math.random() - 0.5) * 0.7 }, true);
      this.broken.push(h);
    }
    s.game.profile.stat('eggs_dropped');
  }

  /** Where it came to rest decides what happens: on the floor or on top of your work it goes back; anywhere else it stays. */
  async _rest(c) {
    const { s, phys } = this, w = c.obj.getWorldPosition(new V3());
    await wait(0.8);
    if (this.holding || !phys.bodies.has(c.obj)) return;
    const work = ['Board', 'Bowl', 'Scale', 'Tray', 'Oven'].some((n) => { const o = s.k.p[n]; if (!o?.visible) return false; const b = new THREE.Box3().setFromObject(o), q = new THREE.Box3().setFromObject(c.obj); return b.intersectsBox(q.expandByScalar(-0.004)); });
    const floor = w.y < 0.5, spot = this.spots.get(c.name);
    if (floor) s.say('Five second rule. Five... four...', '三秒ルール。セーフ');
    if ((floor || work || !s.game.mess.on(w)) && spot) { phys.remove(c.obj); await arc(c.obj, spot, { dur: 0.9, height: 0.16, squash: 0.03 }); s.k.scene.attach(c.obj); s.audio.play(STUFF[c.name].snd, { vol: 0.25 }); this.spots.delete(c.name); }
  }

  /** The table gets wiped (she does it while the oven works). */
  tidy() { for (const h of this.broken) { this.phys.remove(h); h.removeFromParent(); } this.broken = []; this.s.game.mess.clear(); }

  update(dt) {
    const { s } = this;
    if (this.cand && s.input.down && this.cand.px.distanceTo(s.input.px) > 9) this._start();
    // open bags lying on their side lose what is in them, in a widening pile
    for (const [obj, b] of this.phys.bodies) {
      const name = Object.keys(STUFF).find((n) => s.k.p[n] === obj), S = STUFF[name]; if (!S?.bag) continue;
      const up = new V3(0, 1, 0).applyQuaternion(obj.quaternion); if (up.y > 0.35 || obj.position.y < 0.5) continue;
      b.spill = (b.spill || 0) + dt; if (b.spill > 2.2 || Math.random() > dt * 26) continue;
      const m = obj.position.clone().addScaledVector(up, 0.15 + b.spill * 0.012), j = () => (Math.random() - 0.5) * 0.02 * (1 + b.spill);
      s.game.mess.splat('dry', m.setY(TABLE_Y).add(new V3(j(), 0, j())), 0.014 + Math.random() * 0.018 + b.spill * 0.004, S.bag, 0.35);
      if (S.dust && Math.random() < 0.3) s.game.puffs.spawn(S.dust, m.setY(TABLE_Y + 0.01), 1, 0.03);
    }
  }

  dispose() { this.off.forEach((f) => f()); }
}
