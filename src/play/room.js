import * as THREE from 'three';
import { makeFlame } from '../game/puff.js';
import { tween, spring, ease } from '../game/motion.js';
import { wake } from '../core/activity.js';
import { TapWater } from '../fx/tap.js';

/** Everything in the flat that gives when you touch it, for as long as you are on your feet. */
const DOORS = {
  Fridge_Door: ['fridge', '冷蔵庫'], Fridge_FreezerDoor: ['freezer', '冷凍庫'], Pantry_DoorL: ['pantry', '食品棚'], Pantry_DoorR: ['pantry', '食品棚'],
  Cab_SinkL: ['under the sink', '流しの下'], Cab_SinkR: ['under the sink', '流しの下'], Cab_Stove: ['pan cupboard', '鍋の棚'], Shokki_GlassDoor0: ['good china', '食器棚'], Shokki_GlassDoor1: ['good china', '食器棚'],
  Shokki_LowDoor0: ['sideboard', '戸棚'], Shokki_LowDoor1: ['sideboard', '戸棚'], Oven_Door: ['toaster oven', 'オーブン'],
};
const PAIRS = { Pantry_DoorL: 'Pantry_DoorR', Pantry_DoorR: 'Pantry_DoorL' };
const DRAWERS = { Drawer_Mid0: 0.26, Drawer_Mid1: 0.26, Drawer_Mid2: 0.26, Drawer_Stove: 0.3 };

export class Room {
  constructor(game, walker) {
    this.game = game; this.walker = walker; this.apt = game.apartment; this.slides = []; this.offs = [];
    const { apt } = this, N = apt.nodes, { audio } = game, live = (more) => () => walker.on && !walker.still && (!more || more());
    const touch = (node, h) => { if (N[node] || node.isObject3D) this.offs.push(game.input.register(node.isObject3D ? node : N[node], { cursor: 'hover', ...h, enabled: live(h.enabled), onClick: (hit) => { game.hands?.touch(hit.point); h.onClick(hit); } })); };
    this.touch = touch;
    /** small or spindly things get a generous invisible grip around them */
    const grip = (names, pad, h) => { const b = new THREE.Box3(); for (const n of names) if (N[n]) b.union(new THREE.Box3().setFromObject(N[n])); if (b.isEmpty()) return; b.expandByScalar(pad); const s = b.getSize(new THREE.Vector3()), m = new THREE.Mesh(new THREE.BoxGeometry(s.x, s.y, s.z), new THREE.MeshBasicMaterial({ visible: false })); b.getCenter(m.position); m.userData.pickable = true; m.name = 'grip'; apt.scene.add(m); touch(m, h); };

    for (const [n, [en, jp]] of Object.entries(DOORS)) {
      const H = apt.hinges[n]; if (!H) continue; const mate = apt.hinges[PAIRS[n]];
      const ajar = (a) => { for (const d of [H, mate]) if (d && !d.wide) d.set(a); };
      touch(n, { label: () => (H.wide ? 'close' : en), jp: () => (H.wide ? 'しめる' : jp), onEnter: () => ajar(0.045), onLeave: () => ajar(0), onClick: () => { const o = !H.wide; for (const d of [H, mate]) if (d) { d.wide = o; d.toggle(o); } } });
    }
    for (const [n, out] of Object.entries(DRAWERS)) {
      const o = N[n]; if (!o) continue; const z0 = o.position.z, S = { x: 0, v: 0, to: 0 }; this.slides.push((dt) => { if (Math.abs(S.x - S.to) < 1e-4 && Math.abs(S.v) < 1e-3) return; spring(S, S.to, dt, 2.6, 0.85); o.position.z = z0 + Math.max(0, S.x); wake(); });
      touch(n, { label: () => (S.to > 0.1 ? 'close' : 'drawer'), jp: () => (S.to > 0.1 ? 'しめる' : '引き出し'), onEnter: () => { if (S.to < 0.1) S.to = 0.012; }, onLeave: () => { if (S.to < 0.1) S.to = 0; }, onClick: () => { const open = S.to < 0.1; S.to = open ? out : 0; audio.play('drawer', { vol: 0.5, rate: open ? 1 : 1.12 }); } });
      (this.shutters ||= []).push(() => { S.x = S.v = S.to = 0; o.position.z = z0; });
    }

    // the tap: lift the lever, water runs
    const lever = N.Faucet_LeverPivot, spout = N.Faucet_Aerator; if (lever && spout) {
      const at = new THREE.Box3().setFromObject(spout), c = at.getCenter(new THREE.Vector3()); c.y = at.min.y;
      this.water = new TapWater(apt.scene, c, 0.695, audio); const r0 = lever.rotation.x, S = { x: 0, v: 0, to: 0 };
      this.slides.push((dt) => { spring(S, S.to, dt, 4, 0.7); lever.rotation.x = r0 - S.x * 0.42; this.water.update(dt, S.x); });
      const turn = () => { S.to = S.to ? 0 : 1; audio.play('knob', { vol: 0.35, rate: 1.4 }); };
      grip(['Faucet_LeverPivot', 'Faucet_Lever', 'Faucet_Body', 'Faucet_Neck'], 0.018, { label: () => (S.to ? 'turn it off' : 'tap'), jp: () => (S.to ? '止める' : '蛇口'), onClick: turn });
      (this.shutters ||= []).push(() => { S.to = 0; });
    }

    // two gas rings: push, turn, the spark catches
    this.rings = [0, 1].map((i) => {
      const knob = N['Stove_Knob' + i], burner = N['Stove_Burner' + i]; if (!knob || !burner) return null;
      const flame = makeFlame(), bb = new THREE.Box3().setFromObject(burner), c = bb.getCenter(new THREE.Vector3()); flame.position.set(c.x, bb.max.y - 0.019, c.z); flame.visible = false; apt.scene.add(flame);
      const R = { on: false, k: 0, flame, light: null, loop: null }, q0 = knob.quaternion.clone(), turn = (a) => knob.quaternion.copy(q0).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), -a));
      R.set = (on) => {
        if (R.on === on) return; R.on = on; const a0 = R.k; audio.play('knob', { vol: 0.55 }); if (on) audio.play('lighter_click', { vol: 0.4, delay: 0.12 });
        tween(0.34, (k) => { R.k = a0 + ((on ? 1 : 0) - a0) * k; turn(R.k * 1.45); }).then(() => { flame.visible = R.on; if (R.on) R.loop ||= audio.loop('gas_burner', { vol: 0.12, fadeIn: 0.3 }); else { R.loop?.stop(0.25); R.loop = null; } });
      };
      grip(['Stove_Knob' + i], 0.012, { label: () => (R.on ? 'turn it off' : 'light the ring'), jp: () => (R.on ? '火を消す' : '火をつける'), onClick: () => R.set(!R.on) });
      return R;
    });
    for (const n of ['Switch_Main', 'Switch_Genkan']) grip([n], 0.02, { label: () => (apt.lamp ? 'light off' : 'light on'), jp: '電気', onClick: () => { audio.play('lighter_click', { vol: 0.3, rate: 0.8 }); apt.lampOn(!apt.lamp); wake(); } });
    if (game.landlord?.body) touch(game.landlord.body, { label: 'Daifuku', jp: '大福', onClick: () => game.landlord.chat() });
    // chairs left out in the way: brush past and they slide back under the table
    const top = new THREE.Box3().setFromObject(N.Table_Top); this.chairs = ['chair_a', 'chair_b'].map((id) => {
      const it = game.layout?.items.get(id); if (!it || it.away) return null; const c = new THREE.Box3().setFromObject(it.root).getCenter(new THREE.Vector3()), near = top.clampPoint(c.clone().setY(top.min.y), new THREE.Vector3()), d = near.sub(c).setY(0), l = d.length();
      if (l < 0.05 || l > 0.5) return null; const C = { root: it.root, c, from: it.root.position.clone(), dir: d.divideScalar(l), far: Math.abs(d.x) > 0.7 ? 0.36 : 0.30, k: 0, busy: false }; return C;
    }).filter(Boolean);
    this.slides.push(() => { if (walker.on) for (const C of this.chairs) if (!C.busy && Math.hypot(walker.pos.x - C.c.x, -walker.pos.y - C.c.z) < 0.46) { C.busy = true; audio.play('drawer', { vol: 0.22, rate: 0.62 }); tween(0.5, (k) => { C.root.position.copy(C.from).addScaledVector(C.dir, C.far * k); wake(); }, ease.out); } });
    game.engine.add((dt) => { for (const f of this.slides) f(dt); for (const R of this.rings) if (R?.flame.visible) { const u = R.flame.userData.u; u.uT.value += dt; u.uOn.value += ((R.on ? 1 : 0) - u.uOn.value) * Math.min(1, dt * 14); } });
  }

  /** Things that make way for you instead of standing in it. */
  yields(o) { return this.chairs.some((C) => C.root === o); }

  /** Everything closed, off and dry: before the close-up scenes take over. */
  tidy() {
    for (const [n, H] of Object.entries(this.apt.hinges)) if (H.wide || DOORS[n]) { H.wide = false; H.set(0); }
    for (const f of this.shutters || []) f(); for (const R of this.rings) if (R?.on) R.set(false);
  }
}
