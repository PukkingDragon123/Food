import * as THREE from 'three';
import { SkillDial } from '../ui/qte.js';
import { DoughVolume } from '../food/dough.js';
import { Pancake, toastRGB } from '../food/pancake.js';
import { boardFrame, squash, rayHit } from './board.js';
import { tween, wait, arc, ease } from './motion.js';
import { yaw, TABLE_Y } from './kitchen.js';
import { lookFor, makeFlame } from './puff.js';
import { batterStream } from './lemon.js';
import { bowlView, stir, pourInto, scaleOn } from './prep.js';
import { fault } from './fails.js';
import { B } from '../core/assets.js';

/**
 * Dorayaki: a honey batter, a ladle at a time on a cast-iron griddle. The bubbles tell you when: they rise, burst and close again, and once the
 * batter is nearly set they stay open. Then the turner goes under and the cake goes over. Bean paste between two, and a face in chocolate.
 *
 * On the griddle a cake is a Pancake (one mesh, its cooking drawn in the shader). Pressed together, two of them and their paste become one
 * DoughVolume, so a bite shows crumb and beans.
 */
const V3 = THREE.Vector3, X = new V3(1, 0, 0), Y = new V3(0, 1, 0), Q = () => new THREE.Quaternion();
const R0 = 0.036, SPOT = [[-0.0425, -0.0425], [0.0425, -0.0425], [-0.0425, 0.0425], [0.0425, 0.0425]];     // a ladleful, and where four of them fit
const BATTER = [246, 218, 146], INK = [62, 30, 18, 255];
const CAKE_T = 0.0108, FILL = 0.0044, VH = 0.00075;
const LEFT = B(1.74, 2.95, 1.0335);                  // the other burner stays cold: first the bowl stands there, then the plate
const COOK = 19, RIGHT = 0.86;                       // seconds on the iron to a full brown, and how brown is right for turning
const RAMP = Array.from({ length: 19 }, (_, i) => toastRGB(i / 10));
const clamp = THREE.MathUtils.clamp, smooth = THREE.MathUtils.smoothstep;

// ------------------------------------------------------------------ 1. sugar, before the egg
export async function phaseSugar(s) {
  await s.view(bowlView(s), { duration: 1.2 });
  await scaleOn(s);
  s.say('Sugar first. Forty.', 'まず砂糖。40g');
  const h = s.hint('sugar', '砂糖', () => s.k.world('Sugar').add(new V3(0, 0.05, 0)), { circle: 36 });
  await s.click(s.k.p.Sugar, 'sugar', '砂糖'); h.remove();
  s.state.sugar = await pourInto(s, 'Sugar', 40, { kind: 'sugar' });
}

// ------------------------------------------------------------------ 2. the griddle
const surfaceOf = (g) => g.tags.surface ?? 0.0072;
const onIron = (g, i) => g.getWorldPosition(new V3()).add(new V3(SPOT[i][0], surfaceOf(g), SPOT[i][1]));

/** The batter still in the ladle: a disc that sinks and shrinks with the bowl of it. */
function ladleful(ladle) {
  const r = ladle.tags.radius ?? 0.0335, H = ladle.tags.rim ?? 0.025;
  const m = new THREE.Mesh(new THREE.CircleGeometry(1, 48).rotateX(-Math.PI / 2), new THREE.MeshPhysicalMaterial({ color: new THREE.Color().setRGB(...BATTER.map((c) => c / 255), THREE.SRGBColorSpace), roughness: 0.25, clearcoat: 0.7, clearcoatRoughness: 0.2 }));
  m.receiveShadow = true; ladle.body.add(m);
  m.userData.level = (k) => { const y = 0.0012 + (H - 0.005) * Math.sqrt(k), t = Math.max(0, 1 - y / H); m.position.y = y; m.scale.setScalar(Math.max(0.001, (r - 0.0012) * Math.sqrt(1 - t * t))); m.visible = k > 0.03; };
  m.userData.level(0); return m;
}

/** A ring pencilled on the iron: the size one ladleful should come to. It warms to gold as the batter reaches it. */
function sizeRing(at) {
  const g = new THREE.Group(), mat = new THREE.MeshBasicMaterial({ color: 0xf4e6c8, transparent: true, opacity: 0.55, depthWrite: false });
  for (let i = 0; i < 28; i++) { const m = new THREE.Mesh(new THREE.RingGeometry(R0 + 0.0002, R0 + 0.0011, 3, 1, i / 28 * Math.PI * 2, Math.PI / 28 * 1.1), mat); m.rotation.x = -Math.PI / 2; g.add(m); }
  g.position.copy(at).add(new V3(0, 0.0004, 0)); g.userData.warm = (k) => { mat.color.setHex(0xf4e6c8).lerp(new THREE.Color(0xffa92e), k); mat.opacity = 0.55 + 0.4 * k; }; return g;
}

/** Everything that is on the iron, cooking by the clock. */
class Iron {
  constructor(s, g) {
    this.s = s; this.g = g; this.cakes = []; this.heat = 0; this.on = false; this.t = 0;
    this.flame = makeFlame(); this.flame.scale.set(1.9, 1.25, 1.9); this.flame.visible = false; this.flame.position.copy(g.getWorldPosition(new V3())).add(new V3(0, -0.015, 0)); s.k.scene.add(this.flame);
    this.fry = s.audio.loop('boil', { vol: 0, bus: 'sfx', fadeIn: 0.2 }); this.fry.setRate?.(1.9); this.off = s.game.engine.add((dt) => this.update(dt));
  }
  update(dt) {
    this.t += dt; this.heat += ((this.on ? 1 : 0) - this.heat) * (1 - Math.exp(-dt * 2.2)); const u = this.flame.userData.u; u.uOn.value = this.heat; u.uT.value += dt; this.flame.visible = this.heat > 0.01;
    let fry = 0;
    for (const c of this.cakes) {
      if (c.pouring) { c.a = Math.min(0.12, c.a + dt / COOK * 0.5); c.w = c.a * 0.9; c.look(); fry += 0.6; continue; }
      if (c.air || c.off) continue;
      const k = dt * this.heat;
      if (!c.flipped) {
        c.a += k / COOK * (c.a > 1.12 ? 0.42 : 1); c.w = Math.min(1, c.a * 0.93); fry += c.a < 0.9 ? 1 : 0.5;        // past its best it browns slowly: there is time to look
        const T = THREE.MathUtils.lerp(c.T0, CAKE_T * 0.80, smooth(c.a, 0.1, 0.95)); c.size(c.R, T);
        if (Math.random() < k * (0.10 + c.w * 0.32)) this.s.game.puffs.spawn('steam', c.holder.getWorldPosition(new V3()).add(new V3((Math.random() - 0.5) * 0.04, T + 0.004, (Math.random() - 0.5) * 0.04)), 1, 0.012);
        if (c.a > 1.5 && !c.warned) { c.warned = true; this.s.say('One of them is smoking. Turn it. Now.', '煙が出てる。返して、早く'); }
      } else {
        c.b = Math.min(1.3, c.b + k / 8 * (c.b > 0.6 ? 0.25 : 1)); c.size(c.R, THREE.MathUtils.lerp(c.T, CAKE_T, 1 - Math.exp(-dt * 1.4))); fry += 0.8;
      }
      c.look();
    }
    this.fry.set(Math.min(0.16, fry * 0.045) * this.heat, 0.15);
  }
  dispose() { this.off(); this.fry.stop(0.4); this.flame.removeFromParent(); }
}

/** How the turner lies to go under a cake: in from the open side, handle toward you. */
function reach(i) { const left = SPOT[i][0] < 0, d = new V3(left ? 0.86 : -0.86, 0, -0.5).normalize(); return { d, q: yaw(THREE.MathUtils.radToDeg(Math.atan2(-d.x, -d.z))) }; }

export async function phaseGriddle(s) {
  const k = s.k, apt = s.game.apartment, g = k.p.Griddle, ladle = k.p.Ladle, turner = k.p.Turner, bowl = k.p.Bowl, plate = k.p.SquarePlate;
  const at = g.getWorldPosition(new V3()), focus = at.clone().add(new V3(0.02, 0.012, 0.012)), view = (o = {}, d = 1.4) => s.view(k.frame(focus, { back: 0.30, up: 0.37, fov: 37, ...o }), { duration: d });
  // the bowl comes along to the stove
  s.say('Batter is ready. Bring the bowl to the stove.', '生地ができた。ボウルをコンロへ');
  let h = s.hint('the bowl', 'ボウル', () => k.world('Bowl').add(new V3(0, 0.09, 0)), { circle: 46 });
  await s.click(bowl, 'bowl of batter', '生地のボウル'); h.remove();
  k.scene.attach(bowl); const bowlHome = { pos: bowl.position.clone(), quat: bowl.quaternion.clone() }; s.audio.play('cloth', { vol: 0.2 }); view({ back: 0.46, up: 0.46, fov: 42 }, 1.9);
  await arc(bowl, { pos: LEFT, quat: yaw(30) }, { dur: 1.9, height: 0.26, squash: 0.02 }); s.audio.play('tray', { vol: 0.3, rate: 1.1 });
  // ---- light it, and let the iron get hot
  s.say('Low flame. Cast iron forgives nothing.', '弱火で。鉄は手かげんしてくれない');
  const knob = apt.nodes.Stove_Knob1; h = s.hint('stove knob', 'コンロのつまみ', () => knob.getWorldPosition(new V3()).add(new V3(0, 0.02, 0.01)), { circle: 26 });
  await s.click(knob, 'stove knob', 'つまみ'); h.remove();
  const k0 = knob.rotation.z; await tween(0.35, (e) => { knob.rotation.z = k0 - e * 0.9; }, ease.out);
  s.audio.play('knob', { vol: 0.4 }); s.audio.play('lighter_click', { vol: 0.5, delay: 0.15 }); await wait(0.25);
  const iron = new Iron(s, g), gas = s.audio.loop('gas_burner', { vol: 0.2, bus: 'sfx', fadeIn: 0.3 }); iron.on = true; s.iron = iron;
  const shimmer = s.game.engine.add((dt) => { if (Math.random() < dt * 0.9) s.game.puffs.spawn('steam', at.clone().add(new V3((Math.random() - 0.5) * 0.15, 0.02, (Math.random() - 0.5) * 0.15)), 1, 0.01); });
  await view(); await wait(0.8); shimmer();
  // ---- four ladles
  s.ov.keepClear(SPOT.map((_, i) => () => onIron(g, i)));
  s.say('One ladle each. Up to the ring, and let go.', 'おたま一杯ずつ。輪のところまで');
  const L0 = ladle.tags.lip, full = ladleful(ladle), inBowl = () => k.world('Bowl').add(new V3(0, 0.035, 0)), lip = new V3(...(L0 ? (typeof L0 === 'string' ? JSON.parse(L0) : [L0[0], L0[1], L0[2]]) : [0, 0.025, -0.0335]));
  const home = { pos: ladle.position.clone(), quat: ladle.quaternion.clone() }, stream = batterStream(BATTER, 0.0036); stream.visible = false; k.scene.add(stream);
  // the ladle comes in from your right with its handle toward you; tilting is a roll over its lip
  const hold = (tilt) => yaw(38).multiply(Q().setFromAxisAngle(X, -tilt)), over = (i, tilt) => { const q = hold(tilt); return { pos: onIron(g, i).add(new V3(0, 0.052, 0)).sub(lip.clone().applyQuaternion(q)), quat: q }; };
  const dip = async () => {
    const p = inBowl(); await arc(ladle, { pos: p.clone().add(new V3(0, 0.075, 0)), quat: hold(0.1) }, { dur: 0.62, height: 0.05, squash: 0 });
    const a = ladle.position.clone(); await tween(0.3, (e) => { ladle.position.y = a.y - 0.07 * e; }, ease.inOut); full.userData.level(1); s.audio.play('spoon_stir', { vol: 0.25, rate: 0.7, dur: 0.4 }); s.audio.play('squeeze', { vol: 0.16, rate: 0.6 });
    await tween(0.36, (e) => { ladle.position.y = a.y - 0.07 * (1 - e); }, ease.inOut); await wait(0.12);
  };
  const g0 = s.bowl.grams || 160, pourSnd = s.audio.loop('spoon_stir', { vol: 0, bus: 'sfx', fadeIn: 0.05 }); let used = 0, great = 0;
  for (let i = 0; i < 4; i++) {
    await dip(); await arc(ladle, over(i, 0.22), { dur: 0.6, height: 0.05, squash: 0 });
    const ring = sizeRing(onIron(g, i)); k.scene.add(ring);
    h = i === 0 ? s.hint('hold to pour', '押したまま流す', () => onIron(g, i).add(new V3(0, 0.05, 0)), { offset: [46, -46] }) : null;
    const c = new Pancake(i * 7.3 + Math.random() * 3); c.holder.position.copy(onIron(g, i)); c.holder.rotation.y = Math.random() * 6; c.mesh.visible = false; c.pouring = true; c.T0 = 0.0046; c.i = i; k.scene.add(c.holder); iron.cakes.push(c);
    let vol = 0, flow = 0, tilt = 0.22, sizz = false; const V = R0 * R0;          // the round grows as the square root of what went in, like the real thing
    await new Promise((res) => {
      const off = s.game.engine.add((dt) => {
        const on = s.input.down && vol < V * 1.24; flow += ((on ? 1 : 0) - flow) * (1 - Math.exp(-dt * (on ? 7 : 13))); tilt += ((on ? 0.95 + 0.35 * vol / V : 0.22) - tilt) * (1 - Math.exp(-dt * 7));
        const p = over(i, tilt); ladle.position.copy(p.pos); ladle.quaternion.copy(p.quat); full.userData.level(clamp(1 - vol / V * 0.86, 0.02, 1));
        if (flow > 0.12) vol += dt * V / 1.45 * flow; const R = Math.max(0.004, Math.sqrt(vol)); c.mesh.visible = vol > V * 0.012; c.size(R, 0.0046 * smooth(R, 0.002, 0.02) + 0.0008);
        if (c.mesh.visible && !sizz) { sizz = true; s.audio.play('boil', { vol: 0.3, rate: 2.1, dur: 1.1 }); s.game.puffs.spawn('steam', onIron(g, i).add(new V3(0, 0.01, 0)), 3, 0.02); }
        stream.visible = flow > 0.06; const L = lip.clone().applyQuaternion(ladle.quaternion).add(ladle.position), y = onIron(g, i).y + c.T; stream.position.copy(L); stream.scale.set(0.4 + flow * 0.75, Math.max(0.003, L.y - y), 0.4 + flow * 0.75); stream.userData.u.uT.value += dt * 0.6;
        ring.userData.warm(smooth(R, R0 * 0.86, R0 * 0.97) * (1 - smooth(R, R0 * 1.05, R0 * 1.09))); pourSnd.set(flow * 0.3, 0.05); s.bowl.vol.group.scale.y = 1 - 0.80 * clamp((used + vol / V) / 4.2, 0, 1);
        if (!s.input.down && flow < 0.05 && R > R0 * 0.80) { off(); res(); }
      });
    });
    used += vol / V; s.bowl.grams = g0 * (1 - 0.9 * Math.min(1, used / 4.2)); stream.visible = false; pourSnd.set(0, 0.1); h?.remove();
    const R = c.R, how = Math.abs(R - R0) < 0.0016 ? 'best' : Math.abs(R - R0) < 0.0042 ? 'good' : 'oops'; if (how === 'best') great++;
    const p = s.ov.project(onIron(g, i)); s.ov.word(how === 'best' ? 'perfect' : how === 'good' ? 'nice' : 'oops', p.x, p.y - 40, 62); if (how === 'oops') s.say(R > R0 ? 'That one is a pancake with ambitions.' : 'A small one. For a small mouth.', R > R0 ? '大きい。野心的だね' : '小さいの。小さい口のために');
    tween(0.4, (e) => { for (const m of ring.children) m.material.opacity = 0.9 * (1 - e); }).then(() => ring.removeFromParent()); c.pouring = false;
  }
  if (great === 4) s.game.profile.stat('pour_perfect'); pourSnd.stop(0.2); full.userData.level(0);
  arc(ladle, home, { dur: 0.9, height: 0.12, squash: 0 }).then(() => { k.scene.attach(ladle); full.removeFromParent(); s.audio.play('tray', { vol: 0.12, rate: 1.9 }); });
  stream.removeFromParent();
  // the empty bowl goes back to the table, a plate takes its place
  arc(bowl, bowlHome, { dur: 1.8, height: 0.24, squash: 0 }).then(() => { k.scene.attach(bowl); s.audio.play('tray', { vol: 0.25 }); });
  wait(0.7).then(() => arc(plate, { pos: LEFT, quat: yaw(8) }, { dur: 1.6, height: 0.2, squash: 0 })).then(() => { k.scene.attach(plate); s.audio.play('plate_set', { vol: 0.35, rate: 1.1 }); });
  // ---- wait for the bubbles, then turn them
  s.say('Now wait. Bubbles come, pop, close. When they stay open, flip.', '待つ。泡がはじけて、穴がそのまま残ったら返す');
  await turnAll(s, iron, turner, view);
  // ---- fire off, all four onto the plate
  const k1 = knob.rotation.z; tween(0.3, (e) => { knob.rotation.z = k1 + e * 0.9; }); s.audio.play('knob', { vol: 0.35, rate: 0.8 }); iron.on = false; gas.stop(0.4); await wait(0.5);
  s.state.cakes = iron.cakes; iron.dispose(); s.iron = null;
  s.game.profile.stat('pancakes', 4);
}

/** Turning and taking off. The turner follows you; press on a cake and it slides under; flick up to throw it, or just let go and it turns over neatly. */
async function turnAll(s, iron, turner, view) {
  const k = s.k, g = iron.g, eng = s.game.engine, home = { pos: turner.position.clone(), quat: turner.quaternion.clone() }, plate = k.p.SquarePlate, P = plate.tags.food_surface ?? 0.0074;
  const dial = new SkillDial(s.ov, eng, { anchor: () => g.getWorldPosition(new V3()).add(new V3(-0.10, 0, 0.01)), frames: ['pan_0', 'pan_1', 'pan_2', 'pan_3'], max: 1.6, zones: [['good', 0.62, 1.22], ['best', RIGHT - 0.08, 1.06], ['bad', 1.36, 1.6]] });
  const hover = new V3(), rest = { d: new V3(0, 0, -1), q: yaw(0) }; let busy = false, over = null, left = iron.cakes.length, off = 0, told = false, h = null, hc = null; const tilt = Q().setFromAxisAngle(X, 0.14);
  const cakeAt = () => { const hit = rayHit(s, iron.cakes.filter((c) => !c.off && !c.air).map((c) => c.mesh)); return hit && iron.cakes.find((c) => c.mesh === hit.object); };
  const ready = (c) => (c.flipped ? c.b > 0.42 : c.a > RIGHT - 0.1);
  await arc(turner, () => ({ pos: g.getWorldPosition(new V3()).add(new V3(0.09, 0.07, 0.12)), quat: rest.q.clone().multiply(tilt) }), { dur: 0.9, height: 0.1, squash: 0 });
  await new Promise((done) => {
    const live = eng.add((dt) => {
      // the picture on the dial is the cake you point at, or the one that will want you first
      if (!busy) over = cakeAt(); const wantsMe = iron.cakes.filter((c) => !c.flipped && !c.air).sort((a, b) => b.a - a.a)[0], c = over && !over.flipped ? over : wantsMe;
      if (c) dial.set(Math.min(1.55, c.a), clamp(c.a / RIGHT, 0, 1), c.a < RIGHT - 0.12 ? 'wait' : c.a < 1.08 ? 'flip!' : 'hurry'); else dial.set(1.0, 1, 'golden');
      const call = iron.cakes.filter((q) => !q.off && !q.air && ready(q)).sort((a, b) => (b.flipped ? b.b + 1 : b.a) - (a.flipped ? a.b + 1 : a.a))[0];
      if (call !== hc || (call && call.flipped !== h?.fl)) { h?.remove(); h = null; hc = call; if (call) { h = call.flipped ? s.hint('done: lift it off', '焼けた。お皿へ', () => call.holder.getWorldPosition(new V3()), { circle: 34 }) : s.hint(told ? 'flip' : 'flip: press, then flick up', told ? '返す' : '押して、上にはらう', () => call.holder.getWorldPosition(new V3()), { circle: 34 }); h.fl = call.flipped; } }
      if (busy) return;
      const p = s.input.planeHit(Y, g.getWorldPosition(new V3()).setY(g.getWorldPosition(new V3()).y + 0.012)); if (!p) return; const o = g.getWorldPosition(new V3()), d = p.sub(o).setY(0); if (d.length() > 0.17) d.setLength(0.17);
      hover.copy(o).add(d).add(new V3(0.034, 0.030, 0.112)); const e = 1 - Math.exp(-dt * 9); turner.position.lerp(hover, e); turner.quaternion.slerp(yaw(clamp(-d.x * 160, -20, 20) + 12).multiply(tilt), e);
    });
    const offIn = s.input.on((t) => { if (t !== 'down' || busy) return; const c = cakeAt(); if (c) go(c); });
    const go = async (c) => {
      busy = true; h?.remove(); h = null; hc = null; const { d, q } = reach(c.i), base = onIron(g, c.i), y0 = s.input.px.y, t0 = performance.now();
      const out = base.clone().addScaledVector(d, -0.088).add(new V3(0, 0.022, 0)), under = base.clone().addScaledVector(d, -0.004).add(new V3(0, 0.0006, 0)), qi = q.clone().multiply(Q().setFromAxisAngle(X, 0.20));
      const p0 = turner.position.clone(), q0 = turner.quaternion.clone(), up = p0.clone().setY(Math.max(p0.y, base.y + 0.05)); void up;
      await tween(0.16, (e) => { turner.position.lerpVectors(p0, out, e); turner.position.y += Math.sin(e * Math.PI) * 0.012; turner.quaternion.slerpQuaternions(q0, qi, e); }, ease.inOut);
      s.audio.play('butter_knife', { vol: 0.35, rate: 1.4 }); await tween(0.15, (e) => { turner.position.lerpVectors(out, under, e); turner.quaternion.slerpQuaternions(qi, q, e); }, ease.out);
      if (!c.flipped) {
        // it rides the blade while you hold; how fast you were going up when you let go is how high it goes
        let lift = 0, vy = 0, last = y0, held = true; const dn = c.air = true, H = innerHeight; void dn;
        await new Promise((res) => {
          if (!s.input.down) { held = false; res(); return; }
          const o2 = s.input.on((t) => { if (t === 'up') { held = false; o2(); f(); res(); } });
          const f = eng.add((dt) => {
            const y = s.input.px.y; vy += ((last - y) / H / Math.max(dt, 0.004) - vy) * Math.min(1, dt * 22); last = y; const want = clamp((y0 - y) / H * 0.30, 0, 0.075) + 0.007; lift += (want - lift) * (1 - Math.exp(-dt * 16));
            turner.position.copy(under).add(new V3(0, lift, 0)); c.holder.position.copy(base).add(new V3(0, lift + 0.0012, 0)); c.u.uDroop.value = 0.35 * (1 - smooth(c.w, 0.5, 0.9)) + 0.10;
            if (vy > 1.5 && lift > 0.012) { held = false; o2(); f(); res(); }            // a real flick does not wait for the button
          });
        });
        void held; told = true; const flick = clamp(vy, 0, 3.4), hgt = 0.045 + (flick > 0.35 ? 0.035 + flick * 0.052 : 0), turns = hgt > 0.225 ? 3 : 1, raw = c.w < 0.52, from = c.holder.position.clone(), ax = new V3(-d.z, 0, d.x).applyQuaternion(c.holder.quaternion.clone().invert());
        const mark = c.a > 1.36 ? 'bad' : c.a >= RIGHT - 0.08 && c.a <= 1.06 ? 'best' : c.a >= 0.62 && c.a <= 1.22 ? 'good' : c.a < 0.62 ? 'soft' : 'oops';
        s.audio.play('cloth', { vol: 0.35, rate: 1.7 - hgt * 2 }); if (hgt > 0.15) view({ back: 0.36, up: 0.44, fov: 44 }, 0.35);
        const dur = 0.34 + Math.sqrt(hgt) * 1.15, tp = turner.position.clone(), tq = turner.quaternion.clone(), tf = tq.clone().multiply(Q().setFromAxisAngle(X, 0.55));
        await tween(dur, (e, t) => {
          c.holder.position.lerpVectors(from, base, smooth(t, 0, 1)); c.holder.position.y = from.y + (base.y - from.y) * t + 4 * hgt * t * (1 - t);
          c.turn.quaternion.setFromAxisAngle(ax, -Math.PI * turns * (t < 0.92 ? t / 0.92 : 1)); c.u.uDroop.value = 0.12 * Math.sin(t * Math.PI * 3);
          const b = Math.min(1, t * 2.6); turner.position.copy(tp).addScaledVector(d, -0.10 * smooth(t, 0.15, 0.6)).add(new V3(0, 0.030 * Math.sin(b * Math.PI) + 0.018 * b, 0)); turner.quaternion.slerpQuaternions(tq, tf, Math.sin(b * Math.PI) * 0.9);
        }, ease.linear);
        c.holder.position.copy(base); c.flipped = true; c.air = false; c.u.uDroop.value = 0; c.b = 0.02; c.look(); squash(c.holder, 0.16 + hgt * 0.5, 0.6);
        s.audio.play('knead', { vol: 0.4 + hgt, rate: 1.5 }); s.audio.play('boil', { vol: 0.34, rate: 2.2, dur: 1.2 }); s.game.puffs.spawn('steam', base.clone().add(new V3(0, 0.008, 0)), 5, 0.03); s.rig.shake(0.001 + hgt * 0.012);
        const w = s.ov.project(base); s.ov.word(mark === 'best' ? 'perfect' : mark === 'good' ? 'nice' : mark === 'soft' ? 'soft' : 'oops', w.x, w.y - 46, turns > 1 ? 92 : 74); if (mark === 'best') s.ov.burst(w.x, w.y, 'star', turns > 1 ? 16 : 10, 150);
        (s.state.turned ||= []).push(mark); if (mark === 'best') s.game.profile.stat('flip_perfect');
        if (raw) { for (let i = 0; i < 12; i++) { const a = Math.random() * 6.28; s.game.drops.spawn(base.clone().add(new V3(Math.cos(a) * 0.03, 0.006, Math.sin(a) * 0.03)), new V3(Math.cos(a) * (0.2 + Math.random() * 0.4), 0.3 + Math.random() * 0.6, Math.sin(a) * (0.2 + Math.random() * 0.4)), 0.0014 + Math.random() * 0.002, BATTER); } fault(s, 'splatter'); s.say('Too soon. It is still soup on that side.', '早い。そっちはまだ液体'); }
        else if (mark === 'bad') { fault(s, 'burnt'); s.say('Well done. As in: very done.', 'よく焼けました。焼けすぎました'); }
        else if (turns > 1) s.say('Show-off. Again.', '目立ちたがり。もう一回'); else if (mark === 'best' && !s._foxed) { s._foxed = true; s.say('Look at that brown. Like a fox in autumn.', 'このきつね色。秋のきつねみたい'); }
        if (hgt > 0.15) view({}, 0.7);
      } else if (c.b < 0.30) { s.ov.word('soft', s.ov.project(base).x, s.ov.project(base).y - 46, 60); await tween(0.2, (e) => { turner.position.lerpVectors(under, out, e); }); }
      else {
        // off the iron, over to the plate, and it slides off the blade
        c.off = true; const n = off++, spot = plate.localToWorld(new V3((n % 2 ? 0.034 : -0.034) + (n > 1 ? 0.004 : 0), P + (n > 1 ? CAKE_T * 0.96 : 0), (n > 1 ? 0.010 : -0.006))), rel = c.holder.position.clone().sub(turner.position), ride = eng.add(() => c.holder.position.copy(turner.position).add(rel));
        await arc(turner, { pos: spot.clone().sub(rel).add(new V3(0, 0.012, 0)), quat: q.clone() }, { dur: 0.75, height: 0.055, squash: 0 }); ride();
        const a = c.holder.position.clone(), b = turner.position.clone(); await tween(0.2, (e) => { c.holder.position.lerpVectors(a, spot, e); turner.position.copy(b).addScaledVector(d, -0.09 * e); }, ease.in); plate.attach(c.holder); squash(c.holder, 0.10, 0.45); s.audio.play('cloth', { vol: 0.2, rate: 1.1 });
        if (--left === 0) { live(); offIn(); h?.remove(); dial.remove(300); void t0; arc(turner, home, { dur: 0.9, height: 0.1, squash: 0 }).then(() => k.scene.attach(turner)); done(); return; }
      }
      busy = false;
    };
  });
}

// ------------------------------------------------------------------ 3. bean paste between two
/** A pat of chunky paste, heaped: beans under a skin of their own syrup. Unit radius, unit height. */
function pasteMesh(seed = 1) {
  const geo = new THREE.SphereGeometry(1, 72, 40, 0, Math.PI * 2, 0, Math.PI * 0.56), p = geo.attributes.position, n = geo.attributes.normal, beans = [], rnd = (i) => { const x = Math.sin(i * 127.1 + seed * 311.7) * 43758.5453; return x - Math.floor(x); }, v = new V3(), t = new V3();
  for (let i = 0; i < 64; i++) { const a = i * 2.39996 + rnd(i) * 0.5, c = 1 - (i + 0.5) / 64 * 0.98, r = Math.sqrt(1 - c * c); beans.push([new V3(Math.cos(a) * r, c, Math.sin(a) * r), 0.13 + 0.07 * rnd(i + 90), rnd(i + 40) * 3.14]); }
  const col = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i).normalize(); let b = 0;
    for (const [q, r, a] of beans) { t.copy(v).sub(q); const x = t.x * Math.cos(a) + t.z * Math.sin(a), z = -t.x * Math.sin(a) + t.z * Math.cos(a), d = (x * x / 1.9 + z * z * 1.25 + t.y * t.y) / (r * r); if (d < 1) b = Math.max(b, Math.sqrt(1 - d)); }
    const k = 1 + 0.115 * b + 0.05 * Math.sin(v.x * 5 + seed) * Math.sin(v.z * 4.3 + seed * 2); p.setXYZ(i, v.x * k, Math.max(-0.12, v.y) ** 1 * (0.84 + 0.16 * k) + 0.09 * b * v.y, v.z * k); const s = 0.52 + 0.62 * b; col[i * 3] = s; col[i * 3 + 1] = s * 0.97; col[i * 3 + 2] = s * 0.95;
  }
  geo.computeVertexNormals(); geo.setAttribute('color', new THREE.BufferAttribute(col, 3)); void n;
  const m = new THREE.Mesh(geo, new THREE.MeshPhysicalMaterial({ vertexColors: true, color: new THREE.Color().setRGB(0.34, 0.145, 0.135, THREE.SRGBColorSpace), roughness: 0.44, clearcoat: 0.45, clearcoatRoughness: 0.3, specularIntensity: 0.5 })); m.castShadow = m.receiveShadow = true; return m;
}
const heap = (m, g, R = R0) => { const k = Math.cbrt(clamp(g, 0.01, 60) / 30); m.scale.set(R * 0.72 * k, 0.0088 * k, R * 0.72 * k); m.visible = g > 0.3; };

const spotsOnBoard = (s) => { const { center: C } = boardFrame(s); return { C, base: [-1, 1].map((x) => C.clone().add(new V3(x * 0.047, 0.0004, 0.034))), lid: [-1, 1].map((x) => C.clone().add(new V3(x * 0.047, 0.0004, -0.046))) }; };
const pairView = (s, o = {}) => s.k.frame(boardFrame(s).center.clone().add(new V3(0.0, 0.008, -0.006)), { back: 0.225, up: 0.30, fov: 38, ...o });

/** Lay the four on the board: two pale side up to be filled, two waiting behind them brown side up. */
async function layOut(s, animate = true) {
  const k = s.k, { base, lid } = spotsOnBoard(s), cs = [...s.state.cakes].sort((a, b) => b.R - a.R), order = [cs[0], cs[2], cs[1], cs[3]], jobs = [];        // like with like: a big one and its nearest under each lid
  order.forEach((c, i) => {
    const under = i < 2, p = under ? base[i] : lid[i - 2], brownUp = !under; k.scene.attach(c.holder); const q1 = yaw(Math.random() * 40), t0 = c.turn.quaternion.clone(), t1 = Q().setFromAxisAngle(X, brownUp ? Math.PI : 0);
    if (!animate) { c.holder.position.copy(p); c.holder.quaternion.copy(q1); c.turn.quaternion.copy(t1); return; }
    jobs.push(wait(0.16 * i).then(() => { if (under) tween(0.7, (e) => c.turn.quaternion.slerpQuaternions(t0, t1, e)); else c.turn.quaternion.copy(t1); return arc(c.holder, { pos: p, quat: q1 }, { dur: 0.75, height: 0.09, squash: 0.08 }); }).then(() => s.audio.play('cloth', { vol: 0.16, rate: 1.2 })));
  });
  await Promise.all(jobs); s.state.pairs = [0, 1].map((i) => ({ base: order[i], lid: order[i + 2], at: base[i], g: 0, ooze: 0 }));
}

export async function phaseAnko(s) {
  const k = s.k, jar = k.p.Anko, spat = k.p.Spatula, plate = k.p.SquarePlate, { C } = boardFrame(s) && spotsOnBoard(s);
  // plate and cakes go back to the table together
  s.say('Off the iron and over to the table.', 'テーブルへもどろう'); s.view(pairView(s, { back: 0.32, up: 0.42, fov: 44 }), { duration: 1.9 });
  await arc(plate, { pos: C.clone().add(new V3(0.235, 0, -0.02)).setY(TABLE_Y), quat: yaw(-6) }, { dur: 1.9, height: 0.24, squash: 0 }); k.scene.attach(plate); s.audio.play('plate_set', { vol: 0.5 });
  for (const c of s.state.cakes) k.scene.attach(c.holder);
  await layOut(s);
  arc(plate, { pos: B(2.02, 1.42, TABLE_Y), quat: yaw(-6) }, { dur: 1.0, height: 0.08, squash: 0 });
  await arc(jar, { pos: C.clone().add(new V3(0.02, 0, -0.205)).setY(TABLE_Y), quat: yaw(-8) }, { dur: 0.9, height: 0.08, squash: 0.02 }); k.scene.attach(jar); s.audio.play('ceramic_clink', { vol: 0.25, rate: 1.3 });
  await s.view(pairView(s, { back: 0.27, up: 0.36, fov: 41 }), { duration: 1.0 });
  s.ov.keepClear(s.state.pairs.flatMap((pr) => [() => pr.base.holder.getWorldPosition(new V3()), () => pr.lid.holder.getWorldPosition(new V3())]));
  s.say('Bean paste. The chunky kind. Lid off.', 'つぶあん。ふたをあけて');
  let h = s.hint('red bean paste', 'つぶあん', () => jar.getWorldPosition(new V3()).add(new V3(0, 0.10, 0)), { circle: 40 }); await s.click(jar, 'red bean paste', 'つぶあん'); h.remove();
  const lid = jar.parts.Anko_Lid, paste = jar.parts.Anko_Paste;
  if (lid) { s.audio.play('cardboard', { vol: 0.2, rate: 1.7 }); k.scene.attach(lid); await arc(lid, { pos: C.clone().add(new V3(0.14, 0, -0.2)).setY(TABLE_Y + 0.0143), quat: Q().setFromAxisAngle(X, Math.PI) }, { dur: 0.7, height: 0.05, squash: 0 }); s.audio.play('wood_tap', { vol: 0.25, rate: 1.3 }); }
  // ---- a scoop on each: it slides off the blade for as long as you hold
  const sh = { pos: spat.position.clone(), quat: spat.quaternion.clone() }, tipL = new V3(0, 0.011, -0.07), q = (x, y = 0.5) => Q().setFromEuler(new THREE.Euler(x, y, 0, 'YXZ')), at = (tip, quat) => ({ pos: tip.clone().sub(tipL.clone().applyQuaternion(quat)), quat }), dip = jar.getWorldPosition(new V3()).add(new V3(0, 0.07, 0));
  s.say('Thirty grams each. Heaped in the middle.', '30gずつ。まんなかにこんもり');
  for (const pr of s.state.pairs) {
    const lump = pasteMesh(pr === s.state.pairs[0] ? 4 : 9), pat = pr.pat = pasteMesh(pr === s.state.pairs[0] ? 2 : 7), top = () => pr.base.holder.getWorldPosition(new V3()).add(new V3(0, pr.base.T - 0.0006, 0)); k.scene.add(pat); heap(pat, 0); pat.rotation.y = Math.random() * 6;
    await arc(spat, at(dip.clone().add(new V3(0, 0.05, 0)), q(-1.2)), { dur: 0.7, height: 0.08, squash: 0 }); const push = (a, b) => (e) => spat.position.copy(at(dip.clone().add(new V3(0, a + (b - a) * e, 0)), q(-1.2)).pos);
    await tween(0.28, push(0.05, -0.03), ease.in); s.audio.play('squeeze', { vol: 0.45, rate: 0.8 }); spat.add(lump); lump.position.copy(tipL).add(new V3(0, 0.004, 0.004)); lump.scale.set(0.021, 0.013, 0.025); if (paste) paste.position.y -= 0.005; await tween(0.4, push(-0.03, 0.075), ease.out);
    const over = () => top().add(new V3(0, 0.040, 0)); await arc(spat, at(over(), q(-0.15)), { dur: 0.7, height: 0.03, squash: 0 });
    h = s.hint('hold: let it slide off', '押したまま、のせる', () => top(), { offset: [-40, 60] }); const dial = new SkillDial(s.ov, s.game.engine, { anchor: () => top(), side: pr === s.state.pairs[0] ? -1 : 1, art: 'i_anko', max: 52, zones: [['good', 22, 38], ['best', 27, 33], ['bad', 44, 52]], read: '0 g<small>30 g</small>', gap: 300 });
    let tip = 0; const snd = s.audio.loop('spoon_stir', { vol: 0, bus: 'sfx', fadeIn: 0.1 });
    await new Promise((res) => { const off = s.game.engine.add((dt) => {
      const on = s.input.down && pr.g < 52; tip += ((on ? 1 : 0) - tip) * (1 - Math.exp(-dt * 6)); if (tip > 0.35) pr.g = Math.min(52, pr.g + dt * 17 * tip); const o = at(over().add(new V3(0, 0.006 * tip + pr.g * 0.00012, 0.004 * tip)), q(-0.15 - 0.75 * tip)); spat.position.copy(o.pos); spat.quaternion.copy(o.quat);
      heap(pat, pr.g, pr.base.R); pat.position.copy(top()); const l = Math.max(0.05, 1 - pr.g / 54); lump.scale.set(0.021 * Math.cbrt(l), 0.013 * Math.cbrt(l), 0.025 * Math.cbrt(l)); lump.position.z = tipL.z + 0.004 - 0.012 * tip; lump.visible = l > 0.08; dial.set(pr.g, null, `${Math.round(pr.g)} g<small>30 g</small>`); snd.set(tip * 0.2, 0.1);
      if (!s.input.down && tip < 0.06 && pr.g >= 20) { off(); res(); }
    }); });
    h.remove(); snd.stop(0.2); lump.removeFromParent(); s.audio.play('knead', { vol: 0.4, rate: 1.1 }); squash(pat, 0.0, 0.01); const how = dial.read(pr.g); dial.cheer(how === 'bad' || (!how && pr.g > 38) ? 'oops' : how || 'good'); dial.remove(700); heap(pat, pr.g, pr.base.R);
    if (pr.g > 40) s.say('Generous. The lid will have opinions.', '気前がいい。ふたがしまるかな'); await tween(0.15, (e) => { spat.position.y += 0.004 * (1 - e); });
  }
  arc(spat, sh, { dur: 0.9, height: 0.12, squash: 0 }).then(() => { k.scene.attach(spat); });
  if (lid) arc(lid, { pos: jar.getWorldPosition(new V3()).add(new V3(0.02, 0.0, 0.0)).setY(TABLE_Y + 0.0143).add(new V3(0.10, 0, -0.02)), quat: Q().setFromAxisAngle(X, Math.PI) }, { dur: 0.6, height: 0.02, squash: 0 });
  // ---- lids on, and a careful push
  s.say('Lids. Brown side out. Then press, gently.', 'ふたをのせて、やさしくおさえる'); await s.view(pairView(s), { duration: 1.0 });
  s.state.cookies = [];
  for (const pr of s.state.pairs) await closeOne(s, pr);
  s.say('There. Two proper dorayaki.', 'できた。ちゃんとしたどら焼きがふたつ');
  await wait(0.6);
}

const opOf = (pr) => ({ op: 'dorayaki', R: clamp((pr.base.R + pr.lid.R) / 2, 0.030, 0.0385), T: CAKE_T * 0.82, F: FILL * Math.cbrt(clamp(pr.g, 12, 46) / 30), top: clamp(pr.lid.a, 0.3, 1.7), bottom: clamp(pr.base.a, 0.3, 1.7), ooze: pr.ooze, ramp: RAMP, seed: pr.seed ??= Math.random() * 40 });
async function sculpt(s, pr) {
  const o = opOf(pr), n = Math.round((o.R * 2 + 0.009) / VH), ny = Math.round((2 * (o.T + o.F) + 0.005) / VH), v = new DoughVolume([n, ny, n], VH), holder = new THREE.Group();
  lookFor(v, { uWet: 0, uGloss: 0.02, uGrain: 0.35, uSpecks: 0, uPores: 1, uCrumbStyle: 1, uSubK: 1.2, uCrack: 0, skin: 'sponge', inner: 'sponge', uSkinK: 0.3, uToast: 0 }); v.material.userData.uniforms.uDone.value = 1;
  await v.create([o]); holder.add(v.group); v.group.position.set(-(n - 1) * VH / 2, 0, -(n - 1) * VH / 2); s.k.scene.add(holder);
  const c = { vol: v, holder, kind: 'dorayaki', shape: 'dorayaki', face: null, decor: [], top: 2 * (o.T + o.F), R: o.R }; s.state.cookies.push(c); return c;
}
async function closeOne(s, pr) {
  const k = s.k, eng = s.game.engine, L = pr.lid.holder, B0 = pr.base.holder.getWorldPosition(new V3()), hPat = () => pr.pat.scale.y * 0.95;
  let h = s.hint('put the lid on', 'ふたをのせる', () => L.getWorldPosition(new V3()).add(new V3(0, 0.012, 0)), { circle: 36 }); await s.click(L, 'the lid', 'ふた'); h.remove();
  const rest = B0.clone().add(new V3(0, pr.base.T + hPat() - 0.0012, 0)); await arc(L, { pos: rest, quat: L.quaternion.clone() }, { dur: 0.7, height: 0.06, squash: 0.06 }); s.audio.play('cloth', { vol: 0.2, rate: 1 });
  const made = sculpt(s, pr); made.then((c) => { c.holder.visible = false; });
  h = s.hint('hold to press · let go in time', 'そっとおさえて、はなす', () => rest.clone().add(new V3(0, 0.01, 0)), { offset: [-30, 74] }); const dial = new SkillDial(s.ov, eng, { anchor: () => rest, side: B0.x < boardFrame(s).center.x ? -1 : 1, art: 'dish_dorayaki', max: 1, zones: [['good', 0.42, 0.82], ['best', 0.56, 0.70], ['bad', 0.86, 1]], gap: 300 });
  let v = 0, started = false; const p0 = pr.pat.scale.clone(), t0 = pr.base.T, full = pr.g / 30;
  await new Promise((res) => { const off = eng.add((dt) => {
    if (s.input.down) { started = true; v = Math.min(1, v + dt * 0.62 * (1 + v * 0.7)); } else if (started) { if (v > 0.3) { off(); res(); return; } v = Math.max(0, v - dt * 1.4); if (v === 0) started = false; }
    const sink = (hPat() * 0 + p0.y * 0.95 * 0.52) * v; pr.pat.scale.set(p0.x * (1 + 0.24 * v), p0.y * (1 - 0.42 * v), p0.z * (1 + 0.24 * v)); L.position.copy(rest).add(new V3(0, -sink, 0)); pr.lid.u.uDroop.value = 0.10 + 0.32 * v; pr.base.mesh.scale.y = t0 * (1 - 0.08 * v); dial.set(v);
  }); });
  h.remove(); const how = dial.read(v); dial.cheer(how === 'bad' || (!how && v > 0.8) ? 'oops' : how || 'good'); dial.remove(700);
  pr.ooze = clamp((v - 0.80) / 0.20, 0, 1) * 0.8 + clamp(full - 1.25, 0, 1) * 0.9; const c = await made; if (pr.ooze > 0.02) await c.vol.ops([opOf(pr)]);
  if (pr.ooze > 0.35) { fault(s, 'oozed'); s.say('And there go the beans.', 'あ。あんこが出た'); }
  c.holder.position.copy(B0); c.holder.quaternion.copy(yaw((Math.random() - 0.5) * 14)); c.holder.visible = true; for (const o of [pr.base, pr.lid]) o.dispose(); pr.pat.removeFromParent(); pr.pat.geometry.dispose(); pr.pat.material.dispose();
  s.audio.play('squeeze', { vol: 0.3, rate: 1.1 }); squash(c.holder, 0.14, 0.6); await wait(0.5);
}

// ------------------------------------------------------------------ 4. two dots and a line
/** The one face, in parts of the radius: two round dots a little wide apart, a short straight mouth just under them. */
const FACE = { eyes: [[-0.37, -0.03], [0.37, -0.03]], eye: 0.082, mouth: [[-0.115, 0.135], [0.115, 0.135]], line: 0.027 };
const choc = (a, b, r, lift) => ({ op: 'add', a: [a.x, a.y + lift, a.z], b: [b.x, b.y + lift, b.z], r, k: 0.0002, paint: INK, mat: 1, edge: VH * 0.8 });
const _ray = new THREE.Raycaster();
function onTop(c, x, z) { const m = c.vol.mesh; m.updateWorldMatrix(true, false); const o = c.holder.localToWorld(new V3(x * c.R, 0.08, z * c.R)); _ray.set(o, new V3(0, -1, 0)); return _ray.intersectObject(m, false)[0]?.point || c.holder.localToWorld(new V3(x * c.R, c.top, z * c.R)); }

export async function autoFace(s) {
  for (const c of s.state.cookies) { const P = (q) => c.vol.toLocal(onTop(c, ...q)), [a, b] = FACE.mouth.map(P); await c.vol.ops([...FACE.eyes.map((e) => { const p = P(e); return choc(p, p, FACE.eye * c.R, -FACE.eye * c.R * 0.38); }), choc(a, b, FACE.line * c.R, -FACE.line * c.R * 0.1)]); }
}

export async function phaseFace(s) {
  const k = s.k, eng = s.game.engine, cs = s.state.cookies, bag = k.p.PipingBag, C = boardFrame(s).center, mid = cs[0].holder.position.clone().lerp(cs[1].holder.position, 0.5);
  if (k.p.Anko) arc(k.p.Anko, { pos: B(1.42, 1.50, TABLE_Y), quat: yaw(8) }, { dur: 0.9, height: 0.12, squash: 0 }); if (k.p.Anko?.parts.Anko_Lid) { const l = k.p.Anko.parts.Anko_Lid; arc(l, { pos: B(1.56, 1.46, TABLE_Y + 0.0143), quat: l.quaternion.clone() }, { dur: 0.9, height: 0.1, squash: 0 }); }
  await s.view(k.frame(mid.clone().add(new V3(0, 0.014, -0.030)), { back: 0.150, up: 0.225, fov: 37 }), { duration: 1.3 }); eng.focus(0.25, 0.08, 1.2); void bag; void C;
  s.say('Now a face. Two dots and a line. That is all it needs.', '顔をかこう。点ふたつと、線ひとつ。それだけでいい');
  const chips = k.p.ChocoChips, chipsHome = chips && { pos: chips.position.clone(), quat: chips.quaternion.clone() }; if (chips) arc(chips, { pos: mid.clone().add(new V3(0.165, 0, -0.085)).setY(TABLE_Y), quat: yaw(-24) }, { dur: 0.9, height: 0.1, squash: 0.03 }).then(() => k.scene.attach(chips));
  // pencil marks where they go; each is rubbed out by the chocolate that covers it
  const marks = [], pencil = () => new THREE.MeshBasicMaterial({ color: 0x3c1d0e, transparent: true, opacity: 0.8, depthWrite: false, side: THREE.DoubleSide });
  for (const c of cs) {
    for (const e of FACE.eyes) { const m = new THREE.Mesh(new THREE.RingGeometry(FACE.eye * c.R * 1.12, FACE.eye * c.R * 1.12 + 0.00036, 36), pencil()); m.position.copy(onTop(c, ...e)).add(new V3(0, 0.0006, 0)); m.rotation.x = -Math.PI / 2; k.scene.add(m); marks.push({ c, m, kind: 'eye', at: m.position.clone(), done: false }); }
    const [a, b] = FACE.mouth.map((q) => onTop(c, ...q)), g = new THREE.Group(); for (let i = 0; i < 4; i++) { const d = new THREE.Mesh(new THREE.PlaneGeometry(a.distanceTo(b) / 5.4, 0.0005), pencil()); d.rotation.x = -Math.PI / 2; d.position.lerpVectors(a, b, (i + 0.5) / 4).add(new V3(0, 0.0007, 0)); g.add(d); } k.scene.add(g); marks.push({ c, m: g, kind: 'mouth', at: a.clone().lerp(b, 0.5), a, b, done: false, got: 0 });
  }
  s.ov.keepClear(cs.flatMap((c) => [-0.8, 0, 0.8].map((x) => () => c.holder.localToWorld(new V3(x * c.R, c.top, 0))))); s.state.marks = marks; const next = () => marks.find((m) => !m.done), hint = s.hint('click the dots · draw the line', '点はクリック・線はなぞる', () => (next()?.at || mid).clone(), { offset: [-70, -86] });
  const meshes = () => cs.map((c) => c.vol.mesh); let hold = null, placed = 0, finished = false, quiet = 0;
  const cover = (c, p, r) => { for (const m of marks) if (!m.done && m.c === c && (m.kind === 'eye' ? p.distanceTo(m.at) < FACE.eye * c.R * 1.5 + r * 0.4 : p.distanceTo(m.at) < Math.max(r, 0.0035))) { m.done = true; m.m.visible = false; greet(c); } };
  const greet = (c) => { if (c.awake || marks.some((m) => m.c === c && !m.done)) return; c.awake = true; setTimeout(() => { hop(s, c); s.say(cs.every((q) => q.awake) ? 'They are looking at us. Both of them.' : 'It blinked. Did it blink?', cs.every((q) => q.awake) ? 'こっちを見てる。ふたりとも' : 'まばたきした。…したよね？'); }, 260); };
  const drop = new THREE.Mesh(new THREE.SphereGeometry(1, 24, 16), new THREE.MeshPhysicalMaterial({ color: 0x3e1e12, roughness: 0.24, clearcoat: 0.6, clearcoatRoughness: 0.15 })); drop.visible = false; k.scene.add(drop);
  const sizeNow = (h) => Math.min(0.0044, FACE.eye * h.c.R * (0.72 + Math.min(1, (performance.now() - h.t0) / 420) * 0.36));
  const offIn = s.input.on((t) => {
    if (t === 'down') { const hit = rayHit(s, meshes()); hold = hit ? { c: cs.find((c) => c.vol.mesh === hit.object), t0: performance.now(), last: hit.point.clone(), first: hit.point.clone(), drew: 0 } : null; }
    if (t === 'up' && hold) {
      if (!hold.drew) {
        // a dot near a pencilled eye settles exactly into it; anywhere else it stays where you put it
        const e = marks.find((m) => !m.done && m.c === hold.c && m.kind === 'eye' && m.at.distanceTo(hold.first) < FACE.eye * hold.c.R * 1.7), mo = !e && marks.find((m) => !m.done && m.c === hold.c && m.kind === 'mouth' && m.at.distanceTo(hold.first) < 0.0048), r = e ? FACE.eye * hold.c.R : sizeNow(hold), p = hold.c.vol.toLocal(e ? e.at.clone().add(new V3(0, -0.0006, 0)) : hold.first);
        if (mo) { const A = hold.c.vol.toLocal(mo.a), Z = hold.c.vol.toLocal(mo.b); hold.c.vol.ops([choc(A, Z, FACE.line * hold.c.R, 0)]); mo.done = true; mo.m.visible = false; greet(hold.c); } else { hold.c.vol.ops([choc(p, p, r, -r * 0.60)]); cover(hold.c, hold.first, r); }
        s.audio.play('chocolate_snap', { vol: 0.2, rate: 1.7 }); squash(hold.c.holder, 0.035, 0.35); placed++;
      } else {                                                              // the last bit of the stroke, and a line drawn along the pencil becomes that line, whole and straight
        const hit = rayHit(s, [hold.c.vol.mesh]), end = hit ? hit.point : hold.last, V = hold.c.vol, mo = marks.find((m) => !m.done && m.c === hold.c && m.kind === 'mouth' && Math.min(hold.first.distanceTo(m.a) + end.distanceTo(m.b), hold.first.distanceTo(m.b) + end.distanceTo(m.a)) < m.a.distanceTo(m.b) * 1.1 + 0.004);
        if (mo) { V.ops([choc(V.toLocal(mo.a), V.toLocal(mo.b), FACE.line * hold.c.R, 0)]); mo.done = true; mo.m.visible = false; greet(hold.c); } else { if (hit && end.distanceTo(hold.last) > 0.0004) V.ops([choc(V.toLocal(hold.last), V.toLocal(end), FACE.line * hold.c.R, 0)]); cover(hold.c, hold.first.clone().lerp(end, 0.5), hold.first.distanceTo(end) * 0.6 + 0.002); }
        s.audio.play('chocolate_snap', { vol: 0.14, rate: 1.9 });
      }
      hold = null; drop.visible = false; quiet = 0;
    }
  });
  const doneOff = k.clickable(k.p.Board, { label: 'done', jp: 'できあがり', lift: 0, enabled: () => placed >= 1 && !hold && !rayHit(s, meshes()), onClick: () => { finished = true; } });      // the board, not the food on it
  await new Promise((res) => { const live = eng.add((dt) => {
    if (hold && s.input.down) {
      const hit = rayHit(s, [hold.c.vol.mesh]); if (hit) {
        const d = hit.point.distanceTo(hold.last);
        if (d > 0.0011 && (hold.drew || hit.point.distanceTo(hold.first) > 0.0022) && !hold.c.vol.busy) { const a = hold.c.vol.toLocal(hold.last), b = hold.c.vol.toLocal(hit.point); hold.c.vol.ops([choc(a, b, FACE.line * hold.c.R, 0)]); hold.last.copy(hit.point); if (hold.drew++ % 4 === 0) s.audio.play('squeeze', { vol: 0.07, rate: 2 }); placed++; drop.visible = false; }
        else if (!hold.drew) { const r = sizeNow(hold); drop.visible = true; drop.position.copy(hold.first).add(new V3(0, r * 0.1, 0)); drop.scale.set(r, r * 0.62, r); }
      }
    }
    if (!next() && !hold) { hint.remove(); quiet += dt; }
    if (finished || quiet > 2.6) { live(); res(); }                      // both awake and nobody drawing: on with it
  }); });
  if (chips) arc(chips, chipsHome, { dur: 1.0, height: 0.12, squash: 0.02 });
  offIn(); doneOff(); hint.remove(); drop.removeFromParent(); for (const m of marks) m.m.removeFromParent(); eng.focus(1.2, 0.5, 0); s.game.profile.stat('decorations', placed);
}

/** A finished one jumps: a crouch, up with a little twist, and down with a wobble. */
export async function hop(s, c, high = 0.022) {
  const h = c.holder, y = h.position.y, r = h.rotation.y; await tween(0.14, (e) => h.scale.set(1 + 0.07 * e, 1 - 0.13 * e, 1 + 0.07 * e), ease.out); s.audio.play('squeak', { vol: 0.22, rate: 1.5 + Math.random() * 0.3 });
  await tween(0.36, (e, t) => { h.position.y = y + 4 * high * t * (1 - t); h.rotation.y = r + Math.sin(t * Math.PI * 2) * 0.10; const k = Math.sin(t * Math.PI); h.scale.set(1 + 0.07 * (1 - t) * (1 - k) - 0.04 * k, 1 - 0.13 * (1 - t) * (1 - k) + 0.07 * k, 1 + 0.07 * (1 - t) * (1 - k) - 0.04 * k); }, ease.linear);
  h.position.y = y; h.rotation.y = r; s.audio.play('knead', { vol: 0.25, rate: 1.7 }); await squash(h, 0.16, 0.6);
}

// ------------------------------------------------------------------ dev: as if the earlier steps had been played
export async function skipDora(s, ph, order) {
  const k = s.k, at = order.indexOf(ph), past = (p) => at > order.indexOf(p); if (!past('sugar')) return;
  const BOWLC = { c: [0.105, 0.002, 0.105], r0: 0.0465, ax: 0.0565, ay: 0.0814 }, swirl = (n, o) => Array.from({ length: n }, (_, i) => { const a = i * 0.75, r = 0.032; return { op: 'smudge', c: [0.105 + Math.cos(a) * r, 0.013, 0.105 + Math.sin(a) * r], r: 0.02, delta: [-Math.sin(a) * 0.006, 0, Math.cos(a) * 0.006], flourKeep: 0.9, mix: 0.5, bowl: BOWLC, ...o }; });
  const lay = (y, r, color) => [{ op: 'ball', c: [0.105, y, 0.105], r, color, lump: 0.0004, k: 0.008 }, { op: 'contain', ...BOWLC }]; s.scale.power(true);
  if (!past('griddle')) {
    s.bowl.parts = { sugar: 40 }; s.bowl.grams = 40; await s.bowl.ops(lay(0.014, [0.032, 0.010, 0.030], [250, 246, 236]), { nomesh: true });
    if (past('egg')) { s.bowl.parts.egg = 50; s.bowl.grams += 50; await s.bowl.ops([...lay(0.022, [0.034, 0.010, 0.032], [246, 214, 140]), ...swirl(24, { toward: [246, 222, 160], towardK: 0.1 })], { nomesh: true }); }
    if (past('honey')) { s.bowl.parts.honey = 15; s.bowl.grams += 15; await s.bowl.ops(swirl(16, { toward: [244, 216, 150], towardK: 0.1 }), { nomesh: true }); }
    if (past('batter')) { s.bowl.parts.flour = 60; s.bowl.grams += 60; await s.bowl.ops([...lay(0.030, [0.044, 0.014, 0.044], BATTER), ...swirl(30, { toward: BATTER, towardK: 0.12 }), { op: 'tint', color: BATTER, t: 0.92, seed: 3 }], { nomesh: true }); lookFor(s.bowl.vol, { uWet: 1, uGloss: 0.45 }); }
    await s.bowl.vol.remesh(); if (past('batter')) await s.bowl.level(0.05, 9); return;
  }
  s.state.cakes = [0.92, 1.0, 0.86, 0.96].map((a, i) => { const c = new Pancake(i * 7.3 + 1); c.a = a; c.w = 0.93; c.b = 0.5; c.flipped = true; c.size(R0 * (1 + (i - 1.5) * 0.012), CAKE_T); c.turn.quaternion.setFromAxisAngle(X, Math.PI); c.look(); c.i = i; k.scene.add(c.holder); return c; });
  if (!past('anko')) { const pl = k.p.SquarePlate; pl.position.copy(LEFT); pl.quaternion.copy(yaw(8)); pl.updateWorldMatrix(true, false); s.state.cakes.forEach((c, n) => { c.holder.position.copy(pl.localToWorld(new V3(n % 2 ? 0.034 : -0.034, (pl.tags.food_surface ?? 0.0074) + (n > 1 ? CAKE_T * 0.96 : 0), n > 1 ? 0.010 : -0.006))); pl.attach(c.holder); }); return; }
  await layOut(s, false); s.state.cookies = [];
  for (const pr of s.state.pairs) { pr.g = 30; const c = await sculpt(s, pr); c.holder.position.copy(pr.at); pr.base.dispose(); pr.lid.dispose(); }
  if (past('face')) await autoFace(s);
}
