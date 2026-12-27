import * as THREE from 'three';
import { Meter } from '../ui/qte.js';
import { DoughVolume } from '../food/dough.js';
import { boardFrame, sheetMiddle, rayHit, squash, toLocal, trayToTable, traySlots, TRAY_HOME } from './board.js';
import { tween, wait, arc, ease } from './motion.js';
import { yaw, TABLE_Y } from './kitchen.js';
import { bagHome, bagFill, bagOver, pearl, lookFor } from './puff.js';
import { B } from '../core/assets.js';
import { RECIPES } from './paper.js';

/**
 * Strawberry bear tart (the middle one in the photo): sweet pastry lined into a fluted tin, blind baked, a dome of
 * whipped cream with hulled strawberries standing round it like a skirt, and a rough spatula-textured cream bear
 * on top with round pink ears, chocolate-pearl eyes, a blush and one more strawberry on its head.
 *
 * The blueberry cat (the front one) shares every step up to the decoration: blueberries tumbled on in rows, then a
 * lavender blueberry-cream cat with pointed ears, jam specks and piped purple glasses.
 *
 * The other two in the photo: a white bear in a wavy ribbon of green cream on Shine Muscat grapes, with cocoa paw pads,
 * cornflower petals and a blueberry hat; and a yellow chick on thick blocks of mango, in a piped bonnet with a bow.
 *
 * The tart is one DoughVolume: pastry, then cream piped into it. The strawberries and pearls are real meshes
 * parented to it, so they plate, photograph and get eaten with it.
 */
const V3 = THREE.Vector3;
const TH = 0.00075, TN = [120, 138, 120], THALF = ((TN[0] - 1) * TH) / 2;
// the tin as built in tools/blender/build_tart.py; the pastry sits a metal's thickness above its origin
const TIN = { rb: 0.0305, rt: 0.0362, H: 0.0201, base: 0.00042, nf: 22, af: 0.0015 };
const T = 0.0032;                                   // pastry thickness
const PASTRY = [238, 216, 172];
const PINK = [238, 150, 150, 230];
const CREAM = [253, 250, 243, 255];                 // its own copy: puff.js loads after this file, and LOOK below reads it at once
const shellOp = (o = {}) => ({ op: 'tartShell', c: [THALF, 0, THALF], rb: TIN.rb, rt: TIN.rt, H: TIN.H, T, nf: TIN.nf, af: TIN.af, color: PASTRY, seed: 5, ...o });
const sucree = (v, raw = true) => lookFor(v, { uWet: raw ? 0.35 : 0, uGloss: 0, uGrain: raw ? 0.3 : 0.75, uSpecks: 0.2, uPores: 0.35, uCrumbStyle: 0, uSubK: 1, uCrack: 0.15, uToast: 0.6, skin: 'biscuit', inner: 'cookie', uSkinK: 0.7 });
// the cream dome inside the shell, and the bear's head on it
const MOUND = { c: [THALF, 0.013, THALF], r: [0.0265, 0.046, 0.0265] };
const moundOp = (k) => ({ op: 'ball', c: MOUND.c, r: MOUND.r.map((x) => x * k), paint: CREAM, color: [252, 249, 240], mat: 2, lump: 0.0004, k: 0.0014, seed: 9, flatBottom: T + 0.0003 });
// proportions from the photo (a berry is ~3.6 cm): a head about 4 cm across on a frill not much wider
const HEAD = { c: [THALF, 0.0748, THALF + 0.0015], r: [0.0199, 0.0176, 0.019] };
/** which animal: the strawberry bear (default) or the blueberry cat */
const kindOf = (s) => RECIPES[s.recipe]?.kind || 'bear';
// the cream each animal is piped in: the bear plain whipped cream, the cat folded through with blueberry jam
const LOOK = {
  bear: { paint: CREAM, color: [252, 249, 240], bag: [253, 250, 243] },
  cat: { paint: [204, 200, 222, 255], color: [206, 202, 224], bag: [204, 200, 222] },
  grape: { paint: CREAM, color: [252, 249, 240], bag: [178, 200, 122] },
  mango: { paint: [254, 234, 146, 255], color: [254, 236, 152], bag: [254, 234, 146] },
};
const GREEN = [170, 188, 122, 255];                // muscat cream: a soft, milky sage green
const NAMES = { bear: 'strawberry bear tart', cat: 'blueberry cat tart', grape: 'muscat bear tart', mango: 'mango chick tart' };
const headOp = (k, L = LOOK.bear) => ({ op: 'ball', c: HEAD.c, r: HEAD.r.map((x) => x * k), paint: L.paint, color: L.color, mat: 2, lump: 0.0006, ruffle: 0.00035, k: 0.009, seed: 13 });
// a frill of cream laid over the strawberries' shoulders, all the way round under the head
const COLLAR_N = 14;
function collarOp(i, L = LOOK.bear) {
  // every other dollop sits lower and further out, drooping over a berry: the scalloped edge in the photo
  const th = (i / COLLAR_N) * Math.PI * 2 + 0.1, j = Math.sin(i * 12.9898) * 0.5, droop = i % 2;
  const rr = 0.0168 + droop * 0.0026 + j * 0.001, y = 0.0572 - droop * 0.0028 + Math.sin(i * 4.1) * 0.0008;
  return { op: 'ball', c: [THALF + Math.cos(th) * rr, y, THALF + Math.sin(th) * rr], r: [0.0079 + j * 0.0008, 0.0062, 0.0079 - j * 0.0008], paint: L.paint, color: L.color, mat: 2, lump: 0.0007, ruffle: 0.0006, k: 0.003, seed: 31 + i };
}
const ray = new THREE.Raycaster();
const mulberry = (a) => () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };

function newTart(s, tin) {
  const holder = new THREE.Group();
  tin.add(holder);
  holder.position.set(0, TIN.base, 0);
  const v = new DoughVolume(TN, TH);
  // whipped cream carries light through itself: its shadows stay bright, never the grey of a solid
  lookFor(v, { uSubK: 4 });
  v.group.position.set(-THALF, 0, -THALF);
  holder.add(v.group);
  const kind = kindOf(s);
  const c = { vol: v, holder, kind, shape: NAMES[kind], face: new V3(0, 0, 1), decor: [], berries: [] };
  s.state.cookies = [c];
  return c;
}

/** a hulled strawberry seated on the cream: its cut face on the surface, tip along dir */
function berry(s, c, at, dir, scale = 1) {
  const b = s.k.kit.make('FreshStrawberry');
  b.userData.prop = 'FreshStrawberry';
  b.scale.setScalar(scale);
  b.position.copy(at);
  b.quaternion.setFromUnitVectors(new V3(0, 1, 0), dir.clone().normalize()).multiply(yaw(Math.random() * 360));   // spun on its own axis
  c.vol.mesh.add(b);
  c.decor.push(b); c.berries.push(b);
  return b;
}
/** where a skirt strawberry goes for an angle round the dome: its cut shoulder high against the cream, leaning on the
 *  dome, the tip out past the rim (the photo's berries stand on the rim and flare out like a skirt) */
const skirt = (th) => ({ at: new V3(THALF + Math.cos(th) * 0.0192, 0.0474, THALF + Math.sin(th) * 0.0192), dir: new V3(Math.cos(th) * 0.53, -0.848, Math.sin(th) * 0.53) });     // leaning out, tips resting over the crust's rim
const SKIRT_N = 8;
const yUp = new V3(0, 1, 0);
/** a muscat or a block of mango standing on the crust's rim against the cream, at angle th round the dome */
function bigFruit(s, c, kind, th, rnd = Math.random) {
  const out = new V3(Math.cos(th), 0, Math.sin(th)), j = () => rnd() - 0.5, C = new V3(THALF, 0, THALF);
  let name, pos, q = new THREE.Quaternion();
  if (kind === 'grape') {
    name = 'Muscat';                                        // sitting on the rim, the stalk scar tipped in under the ribbon
    pos = C.addScaledVector(out, 0.0290 + j() * 0.0006).setY(0.0316 + j() * 0.0007);
    q.setFromUnitVectors(yUp, out.clone().multiplyScalar(-0.45).add(new V3(j() * 0.4, 1, j() * 0.4)).normalize()).multiply(yaw(rnd() * 360));
  } else {
    name = 'MangoBlock' + Math.floor(rnd() * 2.999);        // thick blocks, faces out, shoulder to shoulder, none quite straight
    pos = C.addScaledVector(out, 0.0257 + j() * 0.001).setY(0.0186 + j() * 0.0008);
    q.setFromAxisAngle(new V3(out.z, 0, -out.x), 0.07 + j() * 0.08).multiply(new THREE.Quaternion().setFromAxisAngle(yUp, Math.atan2(out.x, out.z) + j() * 0.16 + (rnd() < 0.5 ? Math.PI : 0)));
  }
  const b = s.k.kit.make(name);
  b.userData.prop = name;
  b.position.copy(pos); b.quaternion.copy(q); b.scale.setScalar((kind === 'grape' ? 1.12 : 1.13) * (0.97 + rnd() * 0.05));
  c.vol.mesh.add(b); c.decor.push(b); c.berries.push(b);
  return b;
}
const ROUND = {
  bear: { n: SKIRT_N, near: 0.42, bowl: 'FreshStrawberries', part: /Strawberries_S\d/, press: 0.006, mark: 0.0474, stat: 'strawberries',
    say: ['Strawberries round the cream. Points out, like a skirt.', 'クリームのまわりにいちご。先を外に、スカートみたいに'],
    make: (s, c, th) => { const sk = skirt(th + (Math.random() - 0.5) * 0.06); return berry(s, c, sk.at, sk.dir, 0.88 + Math.random() * 0.06); } },
  grape: { n: 8, near: 0.6, bowl: 'FreshMuscat', part: /Muscats_B\d/, press: 0.008, mark: 0.036, stat: 'muscats',
    say: ['Muscats. Big ones. One row, right on the edge of the crust.', '大つぶのマスカット。ふちにのせて、ぐるっと一列'],
    make: (s, c, th) => bigFruit(s, c, 'grape', th) },
  mango: { n: 8, near: 0.6, bowl: 'FreshMango', part: /Mangos_B\d/, press: 0.007, mark: 0.036, stat: 'mango_blocks',
    say: ['Mango, in thick blocks. Stand them up, all the way round.', 'マンゴーは大きく。立てて、ぐるっと一周'],
    make: (s, c, th) => bigFruit(s, c, 'mango', th) },
};
/** the cream that shows between the fruit takes its colour */
const gapOps = (paint) => [0.0185, 0.024, 0.032, 0.040].flatMap((y, k) => Array.from({ length: 22 }, (_, i) => { const th = (i / 22) * Math.PI * 2 + k * 0.4, rr = MOUND.r[0] * Math.sqrt(Math.max(0, 1 - ((y - MOUND.c[1]) / MOUND.r[1]) ** 2)); return { op: 'paintBrush', c: [THALF + Math.cos(th) * rr, y, THALF + Math.sin(th) * rr], r: 0.0062, paint, strength: 1, mat: 3 }; }));
/** strawberry jam spooned round the foot of the cream: what shows between the berries is red and glossy, not bare cream */
const jamOps = (k = 1) => Array.from({ length: Math.round(26 * k) }, (_, i) => { const th = (i / 26) * Math.PI * 2, j = Math.sin(i * 5.3) * 0.0012; return { op: 'paintBrush', c: [THALF + Math.cos(th) * 0.0268, 0.0225 + j, THALF + Math.sin(th) * 0.0268], r: 0.0085, paint: [168, 22, 28, 255], strength: 1.6, mat: 6 }; });

/** a point on the head, seen from the front at (x, y) volume-local, with its normal */
function frontPoint(c, x, y) {
  const m = c.vol.mesh; m.updateWorldMatrix(true, false);
  const o = m.localToWorld(new V3(x, y, THALF + 0.08)), d = m.localToWorld(new V3(x, y, THALF - 1)).sub(o).normalize();
  ray.set(o, d);
  const h = ray.intersectObject(m, false)[0];
  return h ? { p: m.worldToLocal(h.point.clone()), n: h.face.normal.clone().normalize() } : null;
}

/** where the tin waits on the table beside the board */
const tinSpot = (s) => boardFrame(s).center.clone().add(new V3(0.2, 0, 0.02)).setY(TABLE_Y);

// ------------------------------------------------------------------ 1. line the tin
const SPREAD = new THREE.Quaternion().setFromEuler(new THREE.Euler(-0.75, 0.9, 0, 'YXZ')), SPREAD_TIP = new THREE.Vector3(0, 0.004, -0.094).applyQuaternion(SPREAD);
export async function phaseTartLine(s) {
  const k = s.k, tin = k.p.TartTin, pin = k.p.RollingPin, v = s.sheet;
  const { center, top: boardY } = boardFrame(s);
  // the tin waits on the counter: look over at it, then bring it to the board
  const boardView = k.frame(center.clone().add(new V3(0.1, 0, 0)), { back: 0.42, up: 0.4, fov: 40 });
  await s.view(k.frame(tin.getWorldPosition(new V3()), { back: 0.5, up: 0.32, fov: 38 }), { duration: 1.2 });
  s.say('The tin. On the counter. Bring it over to the pastry.', 'カウンターのタルト型を、生地のとなりへ');
  let h = s.hint('tart tin', 'タルト型', () => tin.getWorldPosition(new V3()).add(new V3(0, 0.05, 0)), { circle: 34 });
  await s.click(tin, 'tart tin', 'タルト型');
  h.remove();
  await Promise.all([arc(tin, { pos: tinSpot(s), quat: yaw(0) }, { dur: 1.2, height: 0.16, squash: 0.03 }), s.view(boardView, { duration: 1.3 })]);
  k.scene.attach(tin);
  s.audio.play('tray', { vol: 0.25, rate: 1.7 });
  // lift the sheet on the pin: a disc of it comes away and drapes over the tin
  s.say('Roll it round the pin and lay it over. Do not stretch it.', '麺棒に巻いて、型にかぶせて。のばさないで');
  const mid = sheetMiddle(v);
  h = s.hint('click the pastry', '生地をクリック', () => mid.clone().add(new V3(0.0, 0.03, 0.0)), { offset: [20, -30] });
  const hit = await new Promise((res) => {
    const off = s.input.on((t) => { if (t !== 'up') return; const r = rayHit(s, [v.mesh]); if (r) { off(); res(r); } });
  });
  h.remove();
  const L = toLocal(v, hit.point);
  const pinHome = { pos: pin.position.clone(), quat: pin.quaternion.clone() };
  await arc(pin, { pos: hit.point.clone().setY(boardY + 0.02), quat: yaw(90) }, { dur: 0.7, height: 0.08, squash: 0 });
  s.audio.play('cloth', { vol: 0.3, rate: 0.8 });
  const c = newTart(s, tin);
  await Promise.all([
    v.ops([{ op: 'carve', a: [L.x, -0.02, L.z], b: [L.x, 0.04, L.z], r: 0.047, k: 0.002 }]),
    c.vol.create([shellOp({ drape: true, flap: 0.007 })]),
  ]);
  sucree(c.vol, true);
  c.holder.visible = false;
  await arc(pin, { pos: tin.position.clone().add(new V3(0, 0.05, 0)), quat: yaw(90) }, { dur: 0.8, height: 0.06, squash: 0 });
  c.holder.visible = true;
  squash(c.holder, 0.1, 0.4);
  s.audio.play('knead', { vol: 0.3, rate: 1.4 });
  arc(pin, pinHome, { dur: 0.9, height: 0.1, squash: 0 }).then(() => k.scene.attach(pin));
  // press it into the flutes: round the rim, the pastry settles in where the finger goes
  const T0 = tin.getWorldPosition(new V3());
  await s.view(k.frame(T0.clone().add(new V3(0, 0.015, 0)), { back: 0.2, up: 0.2, fov: 36 }), { duration: 1.0 });
  s.say('Now press it into the corners. All the way round. Gently.', 'ふちに沿って、すみまで押しこむ。そっと');
  const g = s.ov.gesture('circle', { anchor: () => T0.clone().add(new V3(0, 0.02, 0)), size: 70 });
  h = s.hint('drag round the rim', 'ふちをなぞる', () => T0.clone().add(new V3(0.05, 0.03, 0)), { offset: [20, -20] });
  const bins = new Float32Array(32);
  const rimY = T0.y + TIN.base + TIN.H;
  // the finger's angle runs on without a break; the pastry follows it in short arcs as fast as it can
  let last = null, run = 0, sunk = 0, pend = false; let meter = new Meter(s.ov, { icon: 'i_tin' });
  const loop = s.audio.loop('knead_loop', { vol: 0, bus: 'sfx', fadeIn: 0.05 });
  await new Promise((res) => {
    const off = s.game.engine.add(() => {
      const p = s.input.down ? s.input.planeHit(new V3(0, 1, 0), new V3(0, rimY, 0)) : null, lp = p && tin.worldToLocal(p.clone()), r = lp ? Math.hypot(lp.x, lp.z) : 1;
      if (r > 0.085 || r < 0.012) { last = null; loop.set(0, 0.1); } else {
        const a = Math.atan2(lp.z, lp.x);            // the worker's angle round the tin
        loop.set(0.25, 0.05);
        if (last === null) { run = sunk = a; } else {
          const da = Math.atan2(Math.sin(a - last), Math.cos(a - last)); run += da;
          for (let b = 0; b < 32; b++) {
            const ba = (b / 32) * Math.PI * 2, dd = Math.atan2(Math.sin(ba - (last + da / 2)), Math.cos(ba - (last + da / 2))), w = Math.abs(da) / 2 + 0.12;
            if (Math.abs(da) > 0.004 && Math.abs(dd) < w) bins[b] = Math.min(2, bins[b] + Math.min(1, Math.abs(da) / 0.24));
          }
          meter.set(bins.reduce((x, y) => x + Math.min(1.5, y), 0) / 48);
        }
        last = a;
      }
      if (!pend && Math.abs(run - sunk) > 0.05) {
        const to = sunk + Math.max(-1.6, Math.min(1.6, run - sunk)); pend = true;
        c.vol.ops([shellOp({ flap: 0.007, a0: Math.min(sunk, to), a1: Math.max(sunk, to), t: 0.42, soft: 0.3 })]).then(() => { pend = false; }); sunk = to;
      }
      if (!pend && bins.every((x) => x >= 1.5)) { off(); res(); }
    });
  });
  loop.stop(0.2); meter.set(1); meter.bump(); meter.remove(300);
  g.remove(); h.remove();
  await c.vol.ops([shellOp({ flap: 0.007 })]);            // whatever the finger missed settles too
  s.say('Good. Now the pin across the top: it trims itself.', 'いいね。麺棒を上でころがすと、ふちが切れる');
  // trim: roll the pin over the rim
  await arc(pin, { pos: T0.clone().add(new V3(-0.07, TIN.H + 0.008, 0)), quat: yaw(0) }, { dur: 0.8, height: 0.08, squash: 0 });
  const gd = s.ov.gesture('back-forth', { anchor: () => T0.clone().add(new V3(0, 0.03, 0)), size: 60 });
  h = s.hint('drag the pin across', '麺棒をころがす', () => T0.clone().add(new V3(0, 0.05, 0)), { offset: [20, -30] });
  // the pin goes where the hand goes, both ways, and every bit of rolling counts: short strokes trim it just as well as one long one
  let at = -0.07, was = null, rolled = 0, tick = 0;
  await new Promise((res) => {
    const off = s.game.engine.add((dt) => {
      const p = s.input.down ? s.input.planeHit(new V3(0, 1, 0), new V3(0, rimY + 0.008, 0)) : null, x = p ? tin.worldToLocal(p.clone()).x : null;
      if (x === null) was = null;
      else { const d = was === null ? 0 : x - was; was = x; const to = THREE.MathUtils.clamp(at + d * 1.25, -0.075, 0.075), go = Math.abs(to - at); at = to; rolled += Math.max(go, Math.min(Math.abs(d), 0.01) * 0.5); tick += go; pin.rotation.x += (d * 1.25) / 0.017; if (tick > 0.045) { tick = 0; s.audio.play('butter_knife', { vol: 0.2, rate: 1.35 }); } }
      pin.position.lerp(T0.clone().add(new V3(at, TIN.base + TIN.H + 0.017, 0)), 1 - Math.exp(-dt * 18));
      if (rolled >= 0.2) { off(); res(); }
    });
  });
  gd.remove(); h.remove();
  s.audio.play('butter_knife', { vol: 0.5, rate: 1.2 });
  await c.vol.ops([shellOp({})]);
  // scraps fall off the rim: a few crumbs
  for (let i = 0; i < 14; i++) s.bowl._spawnDust?.(T0.clone().add(new V3(Math.cos(i) * 0.04, TIN.H, Math.sin(i) * 0.04)), 1, 0.02);
  s.audio.play('crumbs', { vol: 0.35 });
  arc(pin, pinHome, { dur: 0.9, height: 0.12, squash: 0 }).then(() => k.scene.attach(pin));
  // dock the base so it does not balloon
  s.say('Holes in the bottom with the skewer, or it puffs up like a pillow.', '底に竹串で穴を。でないと、ふくらむ');
  const sk = k.p.Skewer;
  const skHome = sk ? { pos: sk.position.clone(), quat: sk.quaternion.clone() } : null;
  h = s.hint('click the base, a few times', '底を何回かクリック', () => T0.clone().add(new V3(0.0, 0.02, 0)), { offset: [30, -30] });
  let holes = 0; meter = new Meter(s.ov, { icon: 'i_skewer', beads: 7 });
  await new Promise((res) => {
    const off = s.input.on(async (t) => {
      if (t !== 'up') return;
      const r = rayHit(s, [c.vol.mesh]);
      if (!r) return;
      const q = c.vol.mesh.worldToLocal(r.point.clone());
      if (Math.hypot(q.x - THALF, q.z - THALF) > 0.026 || q.y > T + 0.002) return;
      holes++; meter.count(holes);
      if (sk) { sk.position.copy(r.point).add(new V3(0, 0.06, 0)); sk.quaternion.setFromAxisAngle(new V3(1, 0, 0), Math.PI / 2 * 0); k.scene.attach(sk); tween(0.18, (e) => { sk.position.y = r.point.y + 0.06 - e * 0.012; }, ease.out); }
      s.audio.play('knead', { vol: 0.15, rate: 2.2 });
      c.vol.ops([{ op: 'carve', a: [q.x, 0.0003, q.z], b: [q.x, T + 0.001, q.z], r: 0.00055, k: 0.0002 }]);
      if (holes >= 7) { off(); res(); }
    });
  });
  h.remove(); meter.remove();
  if (sk && skHome) arc(sk, skHome, { dur: 0.7, height: 0.08, squash: 0 }).then(() => k.scene.attach(sk));
  s.say('Into the oven it goes. Tray.', '天板にのせて、オーブンへ');
  await trayToTable(s);
  await arc(tin, { pos: k.p.Tray.localToWorld(traySlots(s)[4].local.clone()), quat: yaw(0) }, { dur: 1.0, height: 0.12, squash: 0.02 });
  k.p.Tray.attach(tin);
  s.audio.play('tray', { vol: 0.3, rate: 1.5 });
  s.game.profile.stat('tart_lined');
}

/** the oven's end for a blind-baked shell: no spread, a little shrink from the rim */
export function tartFinish(s, amount) {
  const c = s.state.cookies[0];
  return c.vol.ops([{ op: 'finishBake', amount, spread: 0, sink: 0.015, round: 0.0011, wobble: 0.00012 }]).then(() => sucree(c.vol, false));
}

// ------------------------------------------------------------------ 2. cream dome
/** butter, eggs and cream move over to the left end of the table so the tart has its corner to itself */
const ASIDE = { Butter: [1.13, 1.04, -12], Eggs: [1.16, 1.22, 4], CreamJug: [1.27, 1.32, 160] };
async function tartToFront(s, animate = true) {
  const k = s.k, tin = k.p.TartTin;
  const spot = B(1.6, 1.47, TABLE_Y);
  const moves = [];
  for (const [name, [x, y, deg]] of Object.entries(ASIDE)) {
    const o = k.p[name];
    if (!o || o.position.distanceTo(spot) > 0.3) continue;
    const goal = { pos: B(x, y, TABLE_Y), quat: yaw(deg) };
    k.scene.attach(o);
    if (animate) moves.push(arc(o, goal, { dur: 0.9, height: 0.15, squash: 0.03 }));
    else { o.position.copy(goal.pos); o.quaternion.copy(goal.quat); }
  }
  await Promise.all(moves);
  if (tin.getWorldPosition(new V3()).distanceTo(spot) > 0.01) {
    await arc(tin, { pos: spot, quat: yaw(0) }, { dur: 1.0, height: 0.12, squash: 0.02 });
    k.scene.attach(tin);
  }
  return spot;
}

/** out of the tin: it cooled in it, now the tin comes away and the fluted crust stands on its own */
async function unmold(s, animate) {
  const tin = s.k.p.TartTin, body = tin.body, c = s.state.cookies[0];
  if (!body || !body.visible) return;
  if (!animate) { body.visible = false; return; }
  const ghost = body.clone(true);
  s.k.scene.add(ghost);
  body.updateWorldMatrix(true, false);
  body.matrixWorld.decompose(ghost.position, ghost.quaternion, ghost.scale);
  body.visible = false;
  const h0 = c.holder.position.y;
  s.audio.play('tray', { vol: 0.22, rate: 1.5 });
  await tween(0.32, (e) => { c.holder.position.y = h0 + 0.034 * e; }, ease.out);            // lift the tart clear
  const aside = ghost.position.clone().add(new V3(-0.14, 0, 0.06));
  await arc(ghost, { pos: aside, quat: ghost.quaternion.clone() }, { dur: 0.6, height: 0.04, squash: 0 });
  s.audio.play('tray', { vol: 0.14, rate: 1.9 });
  await tween(0.28, (e) => { c.holder.position.y = h0 + 0.034 * (1 - e); }, ease.in);       // and set it down on its own crust
  squash(c.holder, 0.05, 0.3);
}

export async function phaseTartFill(s) {
  const k = s.k, bag = k.p.PipingBag, c = s.state.cookies[0];
  await s.view(k.frame(bag.getWorldPosition(new V3()), { back: 0.5, up: 0.36, fov: 40 }), { duration: 1.2 });
  s.say('Cream into the bag. Then a dome in the tart, high in the middle.', 'クリームを袋に。タルトにこんもり');
  let h = s.hint('piping bag', '絞り袋', () => bag.getWorldPosition(new V3()).add(new V3(0, 0.05, 0)), { circle: 40 });
  await s.click(bag, 'piping bag', '絞り袋');
  h.remove();
  await bagOver(s, s.bowl.center(), { height: 0.09 });
  await tween(1.0, (e) => bagFill(s, [253, 250, 243], e), ease.inOut);
  await s.bowl.vol.ops([{ op: 'clear' }]);
  const spot = await tartToFront(s);
  await s.view(k.frame(spot.clone().add(new V3(0, 0.03, 0)), { back: 0.22, up: 0.17, fov: 36 }), { duration: 1.2 });
  s.say('Out of the tin first. Gently.', 'まず型からはずして。そっと');
  await unmold(s, true);
  await arc(bag, { pos: c.holder.localToWorld(new V3(0, 0.06, 0)), quat: bag.quaternion.clone() }, { dur: 0.7, height: 0.05, squash: 0 });
  h = s.hint('hold to pipe', '押して絞る', () => c.holder.localToWorld(new V3(0.045, 0.04, 0)), { offset: [20, -20] });
  const loop = s.audio.loop('knead_loop', { vol: 0, bus: 'sfx', fadeIn: 0.05 });
  let kk = 0.3, kT = 0.3, pend = false, held = 0; const meter = new Meter(s.ov, { icon: 'i_piping' });
  c.vol.ops([{ op: 'snap' }]);
  await new Promise((res) => {
    const off = s.game.engine.add((dt) => {
      const on = s.input.down;
      loop.set(on ? 0.35 : 0, 0.05);
      const top = MOUND.c[1] + MOUND.r[1] * kk; meter.set((kk - 0.3) / 0.7);
      bag.position.lerp(c.holder.localToWorld(new V3(Math.sin(held * 5) * 0.01 * (1 - kk), top + 0.016, Math.cos(held * 5) * 0.01 * (1 - kk))), 1 - Math.exp(-dt * 10));
      if (on) {
        held += dt;
        bagFill(s, [253, 250, 243], 1 - Math.min(1, held / 4) * 0.6);
        kT = Math.min(1, kT + dt * 0.36);
        if (!pend && kk < kT) { kk = kT; pend = true; c.vol.ops([{ op: 'back', end: kk >= 1 }, moundOp(kk)]).then(() => { pend = false; }); }
      }
      if (kk >= 1 && !pend) { off(); res(); }
    });
  });
  loop.stop(0.2); meter.set(1); meter.bump(); meter.remove(300);
  h.remove();
  lookFor(c.vol, { uSubK: 2.4 });                   // cream again after the oven's settings: light carries through it
  await c.vol.ops([{ op: 'smooth', c: [THALF, 0.03, THALF], r: 0.03, s: 0.2 }]);
  s.audio.play('squeeze', { vol: 0.3, rate: 1.3 });
  bag.position.add(new V3(0, 0.03, 0));
  if (kindOf(s) === 'bear') {
    s.say('And jam, round the foot of it. So the berries have something to hold on to.', 'まわりにジャム。いちごの足もとに');
    const ring = jamOps();
    for (let i = 0; i < ring.length; i += 2) { await c.vol.ops(ring.slice(i, i + 2)); if (i % 6 === 0) s.audio.play('squeeze', { vol: 0.12, rate: 1.7 }); await wait(0.05); }
  }
  if (kindOf(s) === 'mango') s.say('Keep the bag. There is a chick coming.', '袋はそのまま。このあと、ひよこをつくる');
  else s.say('Keep the bag. There is a bear coming.', '袋はそのまま。このあと、くまをつくる');
}

// ------------------------------------------------------------------ 3. strawberries round it
export async function phaseTartBerries(s) {
  if (kindOf(s) === 'cat') return phaseCatBerries(s);
  const F = ROUND[kindOf(s)], k = s.k, c = s.state.cookies[0], bowl = k.p[F.bowl];
  const P = c.holder.getWorldPosition(new V3());
  await s.view(k.frame(P.clone().add(new V3(0, 0.03, 0)), { back: 0.24, up: 0.2, fov: 36 }), { duration: 1.0 });
  s.say(...F.say);
  if (c.kind !== 'bear') c.vol.ops(gapOps(c.kind === 'grape' ? GREEN : LOOK.mango.paint));
  const left = () => Object.values(bowl.parts).filter((o) => F.part.test(o.name) && o.visible);
  // faint pencil marks where they look good
  const guides = new THREE.Group();
  const gm = new THREE.MeshBasicMaterial({ color: 0x4a3a2e, transparent: true, opacity: 0.4, depthWrite: false });
  for (let i = 0; i < F.n; i++) {
    const th = (i / F.n) * Math.PI * 2 + 0.25, sk = c.kind === 'bear' ? skirt(th) : { at: new V3(THALF + Math.cos(th) * 0.0222, F.mark, THALF + Math.sin(th) * 0.0222), dir: new V3(Math.cos(th) * 0.3, 0, Math.sin(th) * 0.3) };
    const m = new THREE.Mesh(new THREE.RingGeometry(0.0052, 0.0057, 24), gm);
    m.position.copy(sk.at).addScaledVector(sk.dir, 0.006); m.lookAt(m.position.clone().add(new V3(Math.cos(th), 0.6, Math.sin(th))));
    guides.add(m);
  }
  c.vol.mesh.add(guides);
  const h = s.hint('click round the cream', 'クリームのまわりをクリック', () => P.clone().add(new V3(0.05, 0.05, 0)), { offset: [20, -20] });
  let placed = 0, done = false, turning = false; const meter = new Meter(s.ov, { icon: { grape: 'i_muscat', mango: 'i_mango' }[kindOf(s)] || 'i_strawberry', beads: F.n });
  const tin = k.p.TartTin;
  // a turntable: after each berry the widest gap swings round to the front, so the back of the dome is never out of reach
  const NEAR = F.near;                                       // radians: closer than this and two berries squash each other
  const widestGap = () => {
    const angs = c.berries.map((b) => Math.atan2(b.position.z - THALF, b.position.x - THALF)).sort((x, y) => x - y);
    let best = 0, gap = -1;
    for (let i = 0; i < angs.length; i++) {
      const a0 = angs[i], a1 = i + 1 < angs.length ? angs[i + 1] : angs[0] + Math.PI * 2;
      if (a1 - a0 > gap) { gap = a1 - a0; best = a0 + (a1 - a0) / 2; }
    }
    return { best, gap };
  };
  const turnToGap = async () => {
    if (!c.berries.length) return;
    const { best, gap } = widestGap();
    if (gap < NEAR * 2.1) { done = true; turning = false; if (c.kind === 'bear') s.say('That is the skirt. Full.', 'スカートのできあがり'); else s.say('All the way round. Good.', 'ぐるっと一周、いいね'); return; }   // nowhere left for another
    const r0 = tin.rotation.y;
    let goal = best - Math.PI / 2;                         // local angle best faces the camera (+z) when rotation = best - pi/2
    goal = r0 + Math.atan2(Math.sin(goal - r0), Math.cos(goal - r0));
    turning = true;
    s.audio.play('tray', { vol: 0.08, rate: 2.2 });
    await tween(0.55, (e) => { tin.rotation.y = r0 + (goal - r0) * e; }, ease.inOut);
    turning = false;
  };
  const doneOff = k.clickable(k.p.TartTin.body || k.p.TartTin, { label: 'done', jp: 'できあがり', lift: 0, onClick: () => { if (placed >= 5) done = true; else s.say('Five at least. It looks lonely.', 'せめて5つ。さみしそう'); } });
  const offIn = s.input.on(async (t) => {
    if (t !== 'up' || done || turning) return;
    const r = rayHit(s, [c.vol.mesh]);
    if (!r) return;
    const q = c.vol.mesh.worldToLocal(r.point.clone());
    const th = Math.atan2(q.z - THALF, q.x - THALF);
    if (c.berries.some((b) => { const a = Math.atan2(b.position.z - THALF, b.position.x - THALF); return Math.abs(Math.atan2(Math.sin(a - th), Math.cos(a - th))) < NEAR; })) {
      s.say('Squashed. Give them room.', 'つぶれちゃう。間をあけて'); return;
    }
    const src = left().pop();
    const b = F.make(s, c, th), at = b.position.toArray();
    const goal = { pos: b.getWorldPosition(new V3()), quat: b.getWorldQuaternion(new THREE.Quaternion()) };
    k.scene.attach(b);
    if (src) { src.getWorldPosition(b.position); src.visible = false; } else bowl.getWorldPosition(b.position);
    turning = true;
    arc(b, goal, { dur: 0.6, height: 0.08, squash: 0.05 }).then(() => {
      c.vol.mesh.attach(b);
      s.audio.play('squeeze', { vol: 0.22, rate: 1.6 + Math.random() * 0.3 });
      c.vol.ops([{ op: 'press', c: at, r: F.press, amt: 0.08, floor: 0 }]);
      if (placed < F.n) turnToGap(); else turning = false;
    });
    placed++; meter.count(placed);
    if (placed === 3) s.say('Lovely. Keep going round.', 'いいね。ぐるっと');
    if (placed >= F.n) done = true;
  });
  await new Promise((res) => { const poll = s.game.engine.add(() => { if (done && !turning) { poll(); res(); } }); });
  await wait(0.7);
  offIn(); doneOff(); h.remove(); guides.removeFromParent(); meter.remove();
  // face the bear's side to the front again
  const r0 = tin.rotation.y, r1 = Math.round(r0 / (Math.PI * 2)) * Math.PI * 2;
  if (Math.abs(r1 - r0) > 1e-3) await tween(0.6, (e) => { tin.rotation.y = r0 + (r1 - r0) * e; }, ease.inOut);
  tin.rotation.y = 0;
  s.game.profile.stat(F.stat, placed);
}

// ------------------------------------------------------------------ 3b. blueberries, for the cat
// rows of slots round the dome, from the rim up to where the frill will sit; each a little proud of the cream
const BB_ROWS = [{ r: 0.0298, y: 0.0232, n: 14 }, { r: 0.0274, y: 0.0328, n: 13 }, { r: 0.0238, y: 0.0418, n: 10 }, { r: 0.0192, y: 0.0498, n: 7 }];
const bbSlots = () => BB_ROWS.flatMap((row, ri) => Array.from({ length: row.n }, (_, i) => {
  const th = (i / row.n) * Math.PI * 2 + ri * 0.37 + Math.sin(i * 7.3 + ri) * 0.06;     // staggered, not in columns
  return { at: new V3(THALF + Math.cos(th) * row.r, row.y, THALF + Math.sin(th) * row.r), n: new V3(Math.cos(th), 0.2 + ri * 0.22, Math.sin(th)).normalize() };
}));

/** a blueberry pressed into the cream at a slot: its middle on the slot, the crown turned roughly outward */
function blueberry(s, c, at, n, scale = 1) {
  const b = s.k.kit.make('Blueberry');
  b.userData.prop = 'Blueberry';
  b.scale.setScalar(scale);
  const d = n.clone().add(new V3(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).multiplyScalar(0.9)).normalize();
  b.quaternion.setFromUnitVectors(new V3(0, 1, 0), d).multiply(yaw(Math.random() * 360));
  b.position.copy(at).addScaledVector(d, -0.006 * scale);         // the mesh sits on its base
  c.vol.mesh.add(b);
  c.decor.push(b); c.berries.push(b);
  return b;
}

async function phaseCatBerries(s) {
  const k = s.k, c = s.state.cookies[0], bowl = k.p.FreshBlueberries, tin = k.p.TartTin;
  const P = c.holder.getWorldPosition(new V3());
  await s.view(k.frame(P.clone().add(new V3(0, 0.03, 0)), { back: 0.24, up: 0.2, fov: 36 }), { duration: 1.0 });
  s.say('Blueberries all round the cream. Hold and drag; they tumble on.', 'クリームのまわりにブルーベリー。押したままなぞって');
  const left = () => Object.values(bowl.parts).filter((o) => /Blueberries_B\d/.test(o.name) && o.visible);
  const slots = bbSlots(), free = new Set(slots.map((_, i) => i)), many = slots.length, bm = new Meter(s.ov, { icon: 'i_blueberry' });
  const h = s.hint('hold and drag round the cream', '押したままクリームをなぞる', () => P.clone().add(new V3(0.05, 0.04, 0)), { offset: [20, -20] });
  let placed = 0, cool = 0, flying = 0;
  await new Promise((res) => {
    const off = s.game.engine.add((dt) => {
      cool -= dt;
      if (s.input.down) tin.rotation.y += dt * 0.55;             // a turntable under the hand: the back comes round
      if (s.input.down && cool <= 0 && free.size) {
        const r = rayHit(s, [c.vol.mesh]);
        const q = r && c.vol.mesh.worldToLocal(r.point.clone());
        let best = -1, bd = 0.016;
        if (q) for (const i of free) { const d = slots[i].at.distanceTo(q); if (d < bd) { bd = d; best = i; } }
        if (best >= 0) {
          free.delete(best); cool = 0.1; placed++; flying++;
          const j = () => (Math.random() - 0.5) * 0.0018, at = slots[best].at.clone().add(new V3(j(), j(), j()));
          const b = blueberry(s, c, at, slots[best].n, 0.98 + Math.random() * 0.14);
          const goal = { pos: b.getWorldPosition(new V3()), quat: b.getWorldQuaternion(new THREE.Quaternion()) };
          k.scene.attach(b);
          const src = left().pop();
          if (src) { src.getWorldPosition(b.position); src.visible = false; } else bowl.getWorldPosition(b.position);
          arc(b, goal, { dur: 0.45, height: 0.06, squash: 0.08 }).then(() => {
            c.vol.mesh.attach(b); flying--;
            s.audio.play('squeeze', { vol: 0.1, rate: 2.2 + Math.random() * 0.5 });
            c.vol.ops([{ op: 'press', c: at.toArray(), r: 0.0042, amt: 0.05, floor: 0 }]);
          });
          if (placed === 6) s.say('Pile them up. Row on row.', 'どんどん重ねて');
        }
      }
      bm.set(1 - free.size / many); if (!free.size && !flying) { off(); res(); }
    });
  });
  h.remove(); bm.bump(); bm.remove();
  s.say('A blueberry skirt.', 'ブルーベリーのスカート');
  const r0 = tin.rotation.y, r1 = Math.round(r0 / (Math.PI * 2)) * Math.PI * 2;
  await tween(0.7, (e) => { tin.rotation.y = r0 + (r1 - r0) * e; }, ease.inOut);
  tin.rotation.y = 0;
  s.game.profile.stat('blueberries', placed);
}

// ------------------------------------------------------------------ cat parts
const CAT_FACE = { eyes: [[-0.0056, 0.0772, 0.00075], [0.0056, 0.0772, 0.00075]], nose: [[0, 0.0742, 0.0007]] };
const CAT_EARS = [[-0.0122, 0.0898], [0.0122, 0.0898]];

/** a pointed cat ear: four rounds of cream stacked and tapering, blended into one cone; a darker jam-pink inside */
function catEarOps(fp, L) {
  const n = fp.n.clone().setZ(Math.max(fp.n.z, 0.05)).normalize(), side = Math.sign(fp.p.x - THALF) || 1;
  const up = new V3(side * 0.38, 1, 0.04).normalize().lerp(n, 0.25).normalize();
  const b0 = fp.p.clone().addScaledVector(n, 0.0008), at = (d) => b0.clone().addScaledVector(up, d).toArray();
  const base = { op: 'ball', paint: L.paint, color: L.color, mat: 2, lump: 0.0002, seed: 23 };
  const inner = b0.clone().addScaledVector(up, 0.0034).add(new V3(0, 0, 0.0026));
  return [
    { ...base, c: at(0), r: [0.0056, 0.0042, 0.0044], k: 0.0016 },
    { ...base, c: at(0.0036), r: [0.0036, 0.0034, 0.003], k: 0.0016 },
    { ...base, c: at(0.0064), r: [0.0021, 0.0022, 0.0019], k: 0.0014 },
    { ...base, c: at(0.0083), r: [0.001, 0.0012, 0.001], k: 0.001 },
    ...Array.from({ length: 6 }, (_, i) => { const a = (i / 6) * 6.283; return knife(b0.clone().addScaledVector(up, 0.001 + (i % 3) * 0.0022).add(new V3(Math.cos(a) * 0.0034, 0, Math.sin(a) * 0.0028)), new V3(Math.cos(a), 0.2, Math.sin(a)).normalize(), up, i * 9.1 + side * 30, 0.0011); }),
    { op: 'paintBrush', c: inner.toArray(), r: 0.0026, paint: [150, 112, 178, 235], strength: 0.75 },
  ];
}

/** drop a volume-local point onto the cream, cast toward ctr from outside */
function onCream(c, q, ctr) {
  const m = c.vol.mesh; m.updateWorldMatrix(true, false);
  const dir = q.clone().sub(ctr).normalize(), o = m.localToWorld(q.clone().addScaledVector(dir, 0.012));
  ray.set(o, m.localToWorld(ctr.clone()).sub(o).normalize());
  const hh = ray.intersectObject(m, false)[0];
  return hh ? { p: m.worldToLocal(hh.point.clone()), n: hh.face.normal.clone().normalize() } : null;
}

/** blueberry jam specks through the cat's cream (lighter on the face, so the eyes read) */
function speckOps(c, rnd) {
  const ops = [], ctr = new V3(...HEAD.c);
  for (let i = 0; i < 70; i++) {
    const a = rnd() * Math.PI * 2, yN = 1 - rnd() * 1.75, rr = Math.sqrt(Math.max(0, 1 - Math.min(1, yN * yN)));
    const q = yN > -0.6 ? ctr.clone().add(new V3(Math.cos(a) * rr * HEAD.r[0], yN * HEAD.r[1], Math.sin(a) * rr * HEAD.r[2]))
      : new V3(THALF + Math.cos(a) * 0.022, 0.054 + rnd() * 0.006, THALF + Math.sin(a) * 0.022);
    const face = q.z - ctr.z > HEAD.r[2] * 0.5 && Math.abs(q.x - THALF) < 0.012 && Math.abs(q.y - 0.0755) < 0.009;
    if (face && rnd() < 0.75) continue;
    const hit = onCream(c, q, yN > -0.6 ? ctr : new V3(THALF, q.y, THALF));
    if (hit) ops.push({ op: 'paintBrush', c: hit.p.toArray(), r: 0.0008 + rnd() * 0.0007, paint: [128, 108, 164, 245], strength: 0.5 });
  }
  return ops;
}

let glassMat = null;
/** piped purple icing glasses: two wobbly rings round the eyes, a bridge and short arms, all lying on the cream */
function glassesCurves(c, eyes) {
  const ctr = new V3(...HEAD.c), R = 0.0039;
  const ring = (e, i0) => {
    const n = e.n.clone().setY(e.n.y * 0.5).normalize(), t1 = new V3(0, 1, 0).cross(n).normalize(), t2 = n.clone().cross(t1).normalize();
    const pts = [];
    for (let i = 0; i < 28; i++) {
      const a = (i / 28) * Math.PI * 2, rr = R * (1 + 0.05 * Math.sin(a * 3 + i0));
      const g = e.p.clone().addScaledVector(t1, Math.cos(a) * rr).addScaledVector(t2, Math.sin(a) * rr * 0.9);
      const hit = onCream(c, g, ctr);
      pts.push(hit ? hit.p.addScaledVector(hit.n, 0.00035) : g);
    }
    return { curve: new THREE.CatmullRomCurve3(pts, true, 'centripetal'), t1 };
  };
  const [lr, rr] = [ring(eyes[0], 1.3), ring(eyes[1], 4.1)];
  const along = (pts) => pts.map((g) => { const hit = onCream(c, g, ctr); return hit ? hit.p.addScaledVector(hit.n, 0.00035) : g; });
  const inL = eyes[0].p.clone().addScaledVector(lr.t1, R), inR = eyes[1].p.clone().addScaledVector(rr.t1, -R);
  const mid = inL.clone().lerp(inR, 0.5).add(new V3(0, 0.0005, 0));
  const bridge = new THREE.CatmullRomCurve3(along([inL, inL.clone().lerp(mid, 0.5).add(new V3(0, 0.0003, 0)), mid, mid.clone().lerp(inR, 0.5).add(new V3(0, 0.0003, 0)), inR]));
  const arm = (e, t1, sgn) => {
    const o = e.p.clone().addScaledVector(t1, -sgn * R);
    return new THREE.CatmullRomCurve3(along([o, o.clone().addScaledVector(t1, -sgn * 0.003).add(new V3(0, 0.0004, -0.0025)), o.clone().addScaledVector(t1, -sgn * 0.005).add(new V3(0, 0.0006, -0.0065))]));
  };
  return [lr.curve, rr.curve, bridge, arm(eyes[0], lr.t1, -1), arm(eyes[1], rr.t1, 1)];
}
let cordMat = null;
/** white icing, matte, a little light under it */
const cordWhite = () => (cordMat ||= new THREE.MeshPhysicalMaterial({ color: new THREE.Color().setRGB(0.985, 0.965, 0.92, THREE.SRGBColorSpace), roughness: 0.6, sheen: 0.4, sheenRoughness: 0.7, sheenColor: new THREE.Color(1, 0.97, 0.9), emissive: new THREE.Color(0.09, 0.08, 0.065) }));
function pipeTube(c, curve, closed, { mat = null, r = 0.0006, seg = closed ? 110 : 40 } = {}) {
  glassMat ||= new THREE.MeshPhysicalMaterial({ color: new THREE.Color().setRGB(0.43, 0.29, 0.63, THREE.SRGBColorSpace), roughness: 0.38, clearcoat: 0.6, clearcoatRoughness: 0.2, sheen: 0.3, sheenColor: new THREE.Color(0.8, 0.7, 1) });
  const g = new THREE.TubeGeometry(curve, seg, r, 8, closed);
  // piped icing is never a perfect cord: swell and pinch it along its length
  const pos = g.attributes.position, nrm = g.attributes.normal, v = new V3(), nn = new V3(), rad = 9;
  for (let i = 0; i < pos.count; i++) {
    const ring = Math.floor(i / rad), w = 1 + 0.18 * Math.sin(ring * 0.9) * Math.sin(ring * 0.23 + 1.7);
    v.fromBufferAttribute(pos, i); nn.fromBufferAttribute(nrm, i);
    v.addScaledVector(nn, r * (w - 1)); pos.setXYZ(i, v.x, v.y, v.z);
  }
  g.computeVertexNormals();
  const m = new THREE.Mesh(g, mat || glassMat);
  m.castShadow = true; m.receiveShadow = true;
  c.vol.mesh.add(m); c.decor.push(m);
  return m;
}
async function pipeGrow(s, m, dur) {
  const n = m.geometry.index.count;
  m.geometry.setDrawRange(0, 0);
  const loop = s && s.audio.loop('knead_loop', { vol: 0.25, bus: 'sfx', fadeIn: 0.05 });
  await tween(dur, (e) => m.geometry.setDrawRange(0, Math.floor((n * e) / 6) * 6), ease.inOut);
  m.geometry.setDrawRange(0, Infinity);
  loop && loop.stop(0.1);
}

// ------------------------------------------------------------------ 4. the bear
const FACE = { eyes: [[-0.0039, 0.0792, 0.00098], [0.0039, 0.0792, 0.00098]], nose: [[0, 0.0766, 0.00088]], blush: [[-0.0082, 0.0726], [0.0082, 0.0726]] };
const EARS = [[-0.0138, 0.0886], [0.0138, 0.0886]];
/** one pass of the palette knife at q (volume-local) on a surface with normal n, moving along tan */
/** ease the crease where the head sits down into the frill, all the way round */
const creaseOps = () => Array.from({ length: 10 }, (_, i) => { const th = (i / 10) * Math.PI * 2; return { op: 'smooth', c: [THALF + Math.cos(th) * 0.0165, 0.0585, THALF + 0.0015 + Math.sin(th) * 0.0165], r: 0.0075, s: 0.55 }; });
const knife = (q, n, tan, seed, amp = 0.0016) => ({ op: 'spatula', c: q.toArray(), r: 0.0054, n: n.toArray(), dir: tan.toArray(), amp, seed });

// ------------------------------------------------------------------ the muscat bear and the mango chick
/** what each head stands in, piped a piece at a time: { op, at (where the nozzle is) } */
const COLLAR = {
  bear: { n: COLLAR_N, op: (i) => collarOp(i) }, cat: { n: COLLAR_N, op: (i) => collarOp(i, LOOK.cat) },
  // a wavy ribbon standing up out of the grapes, on a floor of the same cream
  grape: { n: 18, pre: [{ op: 'ball', c: [THALF, 0.0445, THALF], r: [0.0262, 0.0055, 0.0262], paint: GREEN, color: GREEN.slice(0, 3), mat: 2, lump: 0.0003, k: 0.002, seed: 3 }],
    op: (i) => { const a0 = (i / 18) * Math.PI * 2 - 0.03, a1 = ((i + 1) / 18) * Math.PI * 2 + 0.03; return { op: 'ribbon', c: [THALF, 0.0428, THALF], rb: 0.0252, rt: 0.0338, H: 0.0162, T: 0.0031, a0, a1, waves: [[7, 0.0017, 0.4], [4, 0.0012, 1.9], [11, 0.0005, 0.7]], paint: GREEN, color: GREEN.slice(0, 3), mat: 2 }; } },
  // fat draped dollops of mango cream, hanging over the corners of the blocks
  mango: { n: 18, op: (i) => {
    const row = i < 10 ? 0 : 1, m = row ? 8 : 10, th = ((i - row * 10) / m) * Math.PI * 2 + 0.2 + row * 0.35, j = Math.sin(i * 12.9898) * 0.5, L = LOOK.mango;
    const rr = row ? 0.0172 : 0.0232 + j * 0.0012, y = row ? 0.0566 : 0.0497 + Math.sin(i * 4.1) * 0.0008;
    return { op: 'ball', c: [THALF + Math.cos(th) * rr, y, THALF + Math.sin(th) * rr], r: row ? [0.0078, 0.0058, 0.0078] : [0.0094 + j * 0.0008, 0.0068, 0.0094 - j * 0.0008], paint: L.paint, color: L.color, mat: 2, lump: 0.0006, ruffle: 0.0004, k: 0.0024, seed: 31 + i };
  } },
};
/** the spatula only ever touches the bear: outside this ring the ribbon stays smooth piped cream */
const ribbonLook = (c) => lookFor(c.vol, { uTornR: new THREE.Vector4(THALF, THALF, 0.0222, 1) });
const collarAt = (o, i, n) => (o.op === 'ribbon' ? [THALF + Math.cos((o.a0 + o.a1) / 2) * 0.0315, 0.058, THALF + Math.sin((o.a0 + o.a1) / 2) * 0.0315] : o.c);
// the bear sits in the ribbon: a chest under the head, and a small muzzle once the head is on
const CHEST = { op: 'ball', c: [THALF, 0.0565, THALF + 0.0008], r: [0.0212, 0.0125, 0.0206], paint: CREAM, color: [252, 249, 240], mat: 2, lump: 0.0007, ruffle: 0.0005, k: 0.0022, seed: 19 };
const MUZZLE = { op: 'ball', c: [THALF, 0.0722, THALF + 0.0178], r: [0.0052, 0.0040, 0.0038], paint: CREAM, color: [252, 249, 240], mat: 2, lump: 0.0003, k: 0.0026, seed: 27 };
const GRAPE_FACE = { eyes: [[-0.0049, 0.0777, 0.00108], [0.0049, 0.0777, 0.00108]], nose: [[0, 0.0751, 0.00098]] };
const GRAPE_EARS = [[-0.0134, 0.0884], [0.0134, 0.0884]];
const CHICK_FACE = { eyes: [[-0.0061, 0.0788, 0.00098], [0.0061, 0.0788, 0.00098]], nose: [] };
const PAWS = [-0.0104, 0.0104].map((x) => new V3(THALF + x, 0.0618, THALF + 0.0232));
const pawOps = (p) => [{ op: 'ball', c: p.toArray(), r: [0.0058, 0.0053, 0.0056], paint: CREAM, color: [252, 249, 240], mat: 2, lump: 0.0003, k: 0.0014, seed: p.x * 900 }];
/** cocoa pads on a paw: one wide one low, three little toes over it */
function pawPads(c, p) {
  for (const [dx, dy, rr, sx] of [[0, -0.0010, 0.00118, 1.25], [-0.0021, 0.0011, 0.00062, 0.9], [0, 0.0019, 0.00066, 0.9], [0.0021, 0.0011, 0.00062, 0.9]]) {
    const fp = frontPoint(c, p.x + dx, p.y + 0.0012 + dy);
    if (!fp) continue;
    pearl(c, fp.p.addScaledVector(fp.n, -rr * 0.25), fp.n, rr, false);
    const m = c.vol.mesh.children.at(-1); m.scale.x *= sx; m.scale.z *= 0.6;
  }
}
/** cornflower petals caught on the lip of the ribbon */
const PETALS = [[1.02, 'PetalBlue'], [2.62, 'PetalBlue'], [2.42, 'PetalOrange'], [0.86, 'PetalOrange'], [4.3, 'PetalBlue'], [5.6, 'PetalOrange']];
function petalAt(s, c, [th, name], i) {
  const o = s.k.kit.make(name); o.userData.prop = name;
  const m = c.vol.mesh; m.updateWorldMatrix(true, false);
  const out = new V3(Math.cos(th), 0, Math.sin(th)), from = new V3(THALF, 0.0545 + (i % 3) * 0.0012, THALF).addScaledVector(out, 0.06);
  ray.set(m.localToWorld(from.clone()), m.localToWorld(from.clone().sub(out)).sub(m.localToWorld(from.clone())).normalize());
  const h = ray.intersectObject(m, false)[0];
  const at = h ? m.worldToLocal(h.point.clone()) : from.clone().addScaledVector(out, -0.026);
  // lying against the ribbon, the tip pointing down and out or up over the lip
  const dir = new V3(0, i % 2 ? -1 : 0.9, 0).addScaledVector(out, 0.55).add(new V3(-out.z, 0, out.x).multiplyScalar((i % 3 - 1) * 0.7)).normalize();
  const x = dir.clone().cross(out).normalize(), z = dir.clone().negate(), y = z.clone().cross(x).normalize();
  o.position.copy(at).addScaledVector(out, 0.0006).addScaledVector(dir, -0.003);
  o.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, z));
  m.add(o); c.decor.push(o);
  return o;
}
let beakMat = null, cheekMat = null;
/** the chick's beak (two soft wedges of orange) and its pink sugar-bead cheeks */
function chickFace(c) {
  const srgb = (r, g, b) => new THREE.Color().setRGB(r, g, b, THREE.SRGBColorSpace);
  beakMat ||= new THREE.MeshPhysicalMaterial({ color: srgb(0.93, 0.50, 0.13), roughness: 0.42, clearcoat: 0.3, clearcoatRoughness: 0.3, emissive: srgb(0.24, 0.10, 0.02) });
  cheekMat ||= new THREE.MeshPhysicalMaterial({ color: srgb(0.96, 0.68, 0.74), roughness: 0.3, clearcoat: 0.6, clearcoatRoughness: 0.18, sheen: 0.4, sheenColor: srgb(1, 0.9, 0.95), emissive: srgb(0.22, 0.12, 0.14) });
  const put = (x, y, rr, mat, sc, sink) => {
    const fp = frontPoint(c, THALF + x, y); if (!fp) return;
    pearl(c, fp.p.addScaledVector(fp.n, -rr * sink), fp.n, rr, false);
    const m = c.vol.mesh.children.at(-1); m.material = mat; m.scale.set(rr * sc[0], rr * sc[1], rr * sc[2]);
  };
  put(0, 0.0762, 0.0021, beakMat, [1.25, 0.52, 1.25], 0.15);
  put(0, 0.0745, 0.0018, beakMat, [1.05, 0.46, 0.95], 0.2);
  put(-0.0089, 0.0752, 0.0028, cheekMat, [1, 1, 0.85], 0.1);
  put(0.0089, 0.0752, 0.0028, cheekMat, [1, 1, 0.85], 0.1);
}
/** the bonnet: a cord round the face, a bow under the chin, a wavy frill on the crown. Returns the curves in piping order */
function bonnetCurves(c) {
  const ctr = new V3(...HEAD.c), W = new V3(...HEAD.r);
  const on = (d, lift) => { const q = ctr.clone().add(new V3(d.x * W.x, d.y * W.y, d.z * W.z)), hh = onCream(c, q, ctr); return hh ? hh.p.addScaledVector(hh.n, lift) : q; };
  const side = (sg) => Array.from({ length: 22 }, (_, i) => {
    const t = i / 21, a = 0.42 + t * 1.98, wob = Math.sin(i * 1.9 + sg) * 0.035;
    return on(new V3(sg * Math.sin(a) * 0.9, Math.cos(a), 0.30 + 0.62 * t * t + wob).normalize(), 0.0004);
  });
  const L = side(-1), R = side(1), chin = L.at(-1).clone().lerp(R.at(-1), 0.5);
  const kn = onCream(c, new V3(THALF, chin.y + 0.0006, THALF + 0.026), new V3(THALF, chin.y + 0.0006, THALF)), K = kn ? kn.p.addScaledVector(kn.n, 0.0008) : chin;
  L.push(K.clone()); R.push(K.clone());
  const p2 = (sg, pts) => pts.map(([x, y, z]) => K.clone().add(new V3(sg * x, y, z)));
  const loop = (sg) => p2(sg, [[0, 0, 0.0004], [0.0022, 0.0016, 0.0010], [0.0046, 0.0024, 0.0008], [0.0060, 0.0010, 0.0004], [0.0048, -0.0008, 0.0008], [0.0022, -0.0006, 0.0012], [0, 0, 0.0008]]);
  const tail = (sg) => p2(sg, [[0, 0, 0.0006], [0.0012, -0.0020, 0.0014], [0.0019, -0.0040, 0.0022], [0.0033, -0.0058, 0.0030]]);
  const frill = Array.from({ length: 44 }, (_, i) => { const a = (i / 44) * Math.PI * 2, rr = 0.42 + 0.10 * Math.sin(a * 11); return on(new V3(Math.cos(a) * rr, Math.sqrt(1 - rr * rr), Math.sin(a) * rr), 0.0005 + 0.0004 * Math.sin(a * 11 + 1)); });
  const C = (pts, cl = false) => new THREE.CatmullRomCurve3(pts, cl, 'centripetal');
  return [[C(frill, true), true, 0.0011, 0.9], [C(L), false, 0.00078, 0.7], [C(R), false, 0.00078, 0.7], [C(loop(-1)), false, 0.0007, 0.3], [C(loop(1)), false, 0.0007, 0.3], [C(tail(-1)), false, 0.0007, 0.2], [C(tail(1)), false, 0.0007, 0.2]];
}
/** something small set on the crown: a blueberry for the bear, a scoop of mango for the chick */
function hat(s, c) {
  const top = onCream(c, new V3(THALF, HEAD.c[1] + HEAD.r[1] + 0.01, THALF + 0.001), new V3(THALF, HEAD.c[1], THALF + 0.001))?.p || new V3(THALF, HEAD.c[1] + HEAD.r[1], THALF);
  if (c.kind === 'grape') {
    const b = blueberry(s, c, top.clone().add(new V3(0, 0.0052, 0.001)), new V3(0, 1, 0), 1.08);
    b.quaternion.setFromAxisAngle(new V3(1, 0, 0), 0.7); b.position.copy(top).add(new V3(0, -0.0012, -0.004));     // the crown tipped toward you
    return b;
  }
  const b = s.k.kit.make('MangoBall'); b.userData.prop = 'MangoBall';
  b.position.copy(top).add(new V3(0, -0.0014, 0)); c.vol.mesh.add(b); c.decor.push(b);
  return b;
}
/** everything that makes them who they are, after the head: animate walks the player through it */
async function character(s, c, animate) {
  const grape = c.kind === 'grape', k = s.k;
  const fly = async (o, from, opt = {}) => {
    if (!animate) return;
    const goal = { pos: o.getWorldPosition(new V3()), quat: o.getWorldQuaternion(new THREE.Quaternion()) };
    k.scene.attach(o); o.position.copy(from); await arc(o, goal, { dur: 0.7, height: 0.07, squash: 0.05, ...opt }); c.vol.mesh.attach(o);
  };
  if (grape) {
    if (animate) s.say('Two paws, over the edge of the ribbon.', 'リボンのふちに、おててをふたつ');
    for (const p of PAWS) {
      if (animate) { const hh = s.hint('paw', 'おてて', () => c.vol.mesh.localToWorld(p.clone()), { circle: 14 }); await s.click(c.holder, 'paw', 'おてて', { lift: 0 }); hh.remove(); s.audio.play('squeeze', { vol: 0.2, rate: 1.9 }); }
      await c.vol.ops(pawOps(p));
      pawPads(c, p);
    }
    if (animate) { s.say('Petals, wherever they land.', '花びらは、気まぐれに'); await wait(0.4); }
    for (let i = 0; i < PETALS.length; i++) {
      const o = petalAt(s, c, PETALS[i], i);
      if (animate) { fly(o, o.getWorldPosition(new V3()).add(new V3((Math.random() - 0.5) * 0.05, 0.1, 0.02)), { height: 0.01, dur: 1.1 }); await wait(0.22); }
    }
    if (animate) await wait(1.1);
  } else {
    chickFace(c);
    if (animate) s.say('Now its bonnet. White icing: a frill, two cords, a bow.', 'ボンネット。白いクリームで、フリルとひもとリボン');
    for (const [cv, cl, rr, dur] of bonnetCurves(c)) { const m = pipeTube(c, cv, cl, { mat: cordWhite(), r: rr, seg: cl ? 220 : 60 }); if (animate) await pipeGrow(s, m, dur); }
    const K = c.vol.mesh.children.at(-1).geometry.attributes.position;      // a knot where the tails start
    const m = pipeTube(c, new THREE.CatmullRomCurve3([new V3(-0.0008, 0, 0), new V3(0, 0.0002, 0.0005), new V3(0.0008, 0, 0)].map((d) => d.add(new V3(K.getX(0), K.getY(0), K.getZ(0) + 0.0004)))), false, { mat: cordWhite(), r: 0.00125, seg: 10 });
    void m;
  }
  if (animate) s.say(...(grape ? ['And a blueberry, as a hat.', 'ブルーベリーの帽子'] : ['And a little ball of mango on top.', 'てっぺんに、まるいマンゴー']));
  const h = hat(s, c), src = k.p[grape ? 'FreshBlueberries' : 'FreshMango'];
  if (animate && src) { const one = grape && Object.values(src.parts).filter((o) => /Blueberries_B\d/.test(o.name) && o.visible).pop(); await fly(h, (one || src).getWorldPosition(new V3()), { height: 0.1 }); if (one) one.visible = false; s.audio.play('squeeze', { vol: 0.2, rate: 1.7 }); }
}

export async function phaseTartDecorate(s) {
  const k = s.k, c = s.state.cookies[0], bag = k.p.PipingBag;
  const kind = kindOf(s), L = LOOK[kind], cat = kind === 'cat', K = COLLAR[kind], extra = kind === 'grape' || kind === 'mango';
  const P = c.holder.getWorldPosition(new V3());
  await s.view(k.frame(P.clone().add(new V3(0, 0.062, 0)), { back: 0.28, up: 0.1, fov: 34 }), { duration: 1.2 });
  s.game.engine.focus(0.28, 0.09, 1.2);
  // a frill of cream over the strawberries' shoulders, round and round
  if (cat) s.say('Blueberry cream now. A frill over the berries. Hold, and go round.', 'ブルーベリークリームで、フリル。押して、ぐるっと');
  else if (kind === 'grape') s.say('Green cream, in a ribbon. Hold, and go all the way round.', 'みどりのクリームをリボンに。押して、ぐるっと');
  else if (kind === 'mango') s.say('Mango cream, draped over the corners. Hold, and go round.', 'マンゴークリームを、角にかぶせて。押して、ぐるっと');
  else s.say('First a frill of cream over the strawberry tops. Hold, and go round.', 'いちごの上にクリームのフリル。押して、ぐるっと');
  if (K.pre) c.vol.ops(K.pre);
  if (cat || extra) await tween(0.6, (e) => bagFill(s, L.bag, 0.4 + e * 0.1), ease.inOut);
  let h = s.hint('hold to pipe round', '押してぐるっと絞る', () => c.holder.localToWorld(new V3(0.045, 0.055, 0)), { offset: [20, -20] });
  const loop = s.audio.loop('knead_loop', { vol: 0, bus: 'sfx', fadeIn: 0.05 });
  let pend = false, ci = 0, ct = 0;
  await new Promise((res) => {
    const off = s.game.engine.add((dt) => {
      const on = s.input.down;
      loop.set(on ? 0.35 : 0, 0.05);
      const o = collarAt(K.op(Math.min(ci, K.n - 1)));
      bag.position.lerp(c.vol.mesh.localToWorld(new V3(o[0], o[1] + 0.016, o[2])), 1 - Math.exp(-dt * 8));
      if (on) ct += dt;
      if (on && !pend && ct > 0.2 && ci < K.n) { ct = 0; pend = true; bagFill(s, L.bag, 0.4 * (1 - ci / K.n)); c.vol.ops([K.op(ci++)]).then(() => { pend = false; }); }
      if (ci >= K.n && !pend) { off(); res(); }
    });
  });
  h.remove();
  const headBag = kind === 'grape' ? CREAM.slice(0, 3) : L.bag;                        // plain cream for the white bear
  if (kind === 'grape') { ribbonLook(c); bagFill(s, headBag, 0.5); await c.vol.ops([CHEST]); }
  // the head: a big round of cream on the dome
  s.say('A head. Big and round, on top.', 'てっぺんに、大きくまるい頭');
  h = s.hint('hold to pipe the head', '押して頭を絞る', () => c.holder.localToWorld(new V3(0.045, 0.085, 0)), { offset: [20, -20] });
  let kk = 0.3;
  c.vol.ops([{ op: 'snap' }]);
  await new Promise((res) => {
    const off = s.game.engine.add((dt) => {
      const on = s.input.down;
      loop.set(on ? 0.35 : 0, 0.05);
      bag.position.lerp(c.holder.localToWorld(new V3(0, HEAD.c[1] + HEAD.r[1] * kk + 0.014, 0.002)), 1 - Math.exp(-dt * 10));
      if (on && !pend && kk < 1) { kk = Math.min(1, kk + dt * 0.45); pend = true; bagFill(s, headBag, 0.4 * (1 - kk)); c.vol.ops([{ op: 'back', end: kk >= 1 }, headOp(kk, L)]).then(() => { pend = false; }); }
      if (kk >= 1 && !pend) { off(); res(); }
    });
  });
  loop.stop(0.2); h.remove();
  bagFill(s, headBag, 0);
  bagHome(s);
  c.vol.ops(kind === 'grape' ? [MUZZLE] : [...creaseOps(), ...creaseOps()]);
  // rough it up with the spatula: the photo's bear is all soft knife peaks
  if (cat) s.say('Now rough it up with the spatula. Short strokes. Cats are fluffy too.', 'へらでざっくり。ねこもふわふわ');
  else if (kind === 'mango') s.say('A few strokes with the spatula. Chicks are mostly fluff.', 'へらで、かるくざっくり。ひよこは、ほぼ綿毛');
  else s.say('Now rough it up with the spatula. Short strokes, all over. Bears are fluffy.', 'へらでざっくり。くまはふわふわ');
  const sp = k.p.Spatula, spHome = sp ? { pos: sp.position.clone(), quat: sp.quaternion.clone() } : null;
  h = s.hint('drag over the cream', 'クリームをなでる', () => c.holder.localToWorld(new V3(0.045, 0.085, 0)), { offset: [20, -20] });
  const gd = s.ov.gesture('back-forth', { anchor: () => c.holder.localToWorld(new V3(0, 0.075, 0.025)), size: 50 });
  let dabs = 0, lastP = null;
  await new Promise((res) => {
    const off = s.game.engine.add(() => {
      if (!s.input.down) { lastP = null; return; }
      const r = rayHit(s, [c.vol.mesh]);
      if (!r || pend) return;
      const q = c.vol.mesh.worldToLocal(r.point.clone());
      if (q.y < (kind === 'grape' ? 0.0615 : 0.0525)) return;               // the ribbon stays as piped
      if (sp) { sp.quaternion.slerp(SPREAD, 0.4); sp.position.lerp(r.point.clone().sub(SPREAD_TIP), 0.5); }          // the end of the blade meets the cream, the handle leans out of the way
      if (lastP && lastP.distanceTo(q) < 0.0025) return;
      const tan = lastP ? q.clone().sub(lastP).normalize() : new V3(1, 0, 0);
      lastP = q.clone();
      pend = true;
      dabs++;
      c.vol.material.userData.uniforms.uTorn.value = Math.min(kind === 'mango' ? 0.45 : 1, dabs / 34);        // the surface tears a little more with every stroke
      c.vol.ops([knife(q, r.face.normal.clone(), tan, Math.random() * 100)]).then(() => { pend = false; });
      if (dabs % 4 === 0) s.audio.play('squeeze', { vol: 0.08, rate: 2 + Math.random() * 0.4 });
      if (dabs >= (kind === 'mango' ? 26 : 46)) { off(); res(); }
    });
  });
  gd.remove(); h.remove();
  if (sp && spHome) arc(sp, spHome, { dur: 0.8, height: 0.1, squash: 0 }).then(() => k.scene.attach(sp));
  if (cat) {
    // the jam folded through shows as purple flecks once the surface is broken up
    await c.vol.ops(speckOps(c, mulberry(5)));
    tween(0.8, (e) => { c.vol.material.userData.uniforms.uFleck.value = e; });
    s.say('See the blueberry bits? That is the jam showing through.', 'ジャムのつぶつぶが見えるね');
    await wait(1.2);
  }
  // ears
  if (cat) s.say('Two pointy ears.', 'とがった耳をふたつ');
  else if (kind !== 'mango') s.say('Two round ears.', 'まるい耳をふたつ');
  for (const [x, y] of { bear: EARS, cat: CAT_EARS, grape: GRAPE_EARS, mango: [] }[kind]) {
    const fp = frontPoint(c, THALF + x, y) || { p: new V3(THALF + x, y, THALF + 0.008), n: new V3(Math.sign(x) * 0.6, 0.8, 0.2) };
    const hh = s.hint('ear', '耳', () => c.vol.mesh.localToWorld(fp.p.clone()), { circle: 14 });
    await s.click(c.holder, 'ear', '耳', { lift: 0 });
    hh.remove();
    await c.vol.ops(cat ? catEarOps(fp, L) : earOps(fp, kind === 'bear'));
    s.audio.play('squeeze', { vol: 0.2, rate: 1.8 });
  }
  // face: chocolate pearls, blush
  const F = { bear: FACE, cat: CAT_FACE, grape: GRAPE_FACE, mango: CHICK_FACE }[kind];
  if (extra) s.say(...(kind === 'grape' ? ['Two eyes and a nose, close together.', '目と鼻は、ぎゅっと近くに'] : ['Two little eyes.', 'ちいさな目をふたつ']));
  else if (cat) s.say('Little chocolate eyes and a nose.', 'チョコの目と鼻');
  else s.say('Chocolate eyes, a nose, and pink cheeks.', 'チョコの目と鼻、ピンクのほっぺ');
  for (const [part, pts] of [['eyes', F.eyes], ['nose', F.nose]]) for (const [x, y, r] of pts) {
    const fp = frontPoint(c, THALF + x, y);
    if (!fp) continue;
    const hh = s.hint(part === 'nose' ? 'nose' : 'eye', part === 'nose' ? '鼻' : '目', () => c.vol.mesh.localToWorld(fp.p.clone()), { circle: 10 });
    await s.click(c.holder, part, part === 'nose' ? '鼻' : '目', { lift: 0 });
    hh.remove();
    pearl(c, fp.p, fp.n, r, part === 'nose');
    s.audio.play('chocolate_snap', { vol: 0.15, rate: 1.8 });
  }
  if (cat) { await catGlasses(s, c, true); return; }
  if (extra) { await character(s, c, true); s.game.engine.focus(1.2, 0.5, 0); s.say(...(kind === 'grape' ? ['It looks like it lives there.', 'そこに住んでるみたい'] : ['Off to a picnic, clearly.', 'おでかけかな'])); return; }
  for (const [x, y] of FACE.blush) {
    const fp = frontPoint(c, THALF + x, y);
    if (!fp) continue;
    const hh = s.hint('cheek', 'ほっぺ', () => c.vol.mesh.localToWorld(fp.p.clone()), { circle: 14 });
    await s.click(c.holder, 'cheek', 'ほっぺ', { lift: 0 });
    hh.remove();
    await c.vol.ops([{ op: 'paintBrush', c: fp.p.toArray(), r: 0.004, paint: PINK, strength: 0.6 }]);
    s.audio.play('cloth', { vol: 0.1, rate: 1.9 });
  }
  // one more strawberry, on its head
  s.say('And a strawberry hat.', 'いちごの帽子');
  const bowl = k.p.FreshStrawberries;
  h = s.hint('strawberries', 'いちご', () => bowl.getWorldPosition(new V3()).add(new V3(0, 0.05, 0)), { circle: 34 });
  await s.click(bowl, 'strawberries', 'いちご');
  h.remove();
  await topBerry(s, c, true);
  s.game.engine.focus(1.2, 0.5, 0);
  s.say('Look at that face.', 'この顔、見て');
}

function earOps(fp, pink = true) {
  const n = fp.n.clone().setZ(Math.max(fp.n.z, 0.1)).normalize();
  const cc = fp.p.clone().addScaledVector(n, 0.0016);
  const front = cc.clone().add(new V3(0, 0, 0.0033)).addScaledVector(n, 0.0007);
  return [
    { op: 'ball', c: cc.toArray(), r: [0.0066, 0.0070, 0.0044], paint: CREAM, color: [252, 249, 240], mat: 2, lump: 0.0007, ruffle: 0.0006, k: 0.0022, seed: 21 + fp.p.x * 900 },
    // torn with the knife like the rest of it, round the edge
    ...Array.from({ length: 9 }, (_, i) => { const a = (i / 9) * 6.283, e = new V3(Math.cos(a), Math.sin(a), 0.25).normalize(); return knife(cc.clone().add(new V3(e.x * 0.0058, e.y * 0.0062, 0.0012)), e, new V3(-e.y, e.x, 0.3), i * 7.7 + fp.p.x * 500, 0.0015); }),
    ...(pink ? [{ op: 'paintBrush', c: front.toArray(), r: 0.0034, paint: PINK, strength: 0.85 }] : []),
  ];
}

/** the cat's glasses: click each eye and a ring of purple icing pipes itself round it; then the bridge and arms */
async function catGlasses(s, c, animate) {
  const eyes = CAT_FACE.eyes.map(([x, y]) => frontPoint(c, THALF + x, y)).filter(Boolean);
  if (eyes.length < 2) return;
  // the lenses: a flat little pool of plain white cream (material 3: no jam in it)
  await c.vol.ops(eyes.map((e) => ({ op: 'paintBrush', c: e.p.toArray(), r: 0.0046, paint: [252, 250, 246, 255], strength: 2, mat: 3 })));
  const [ringL, ringR, bridge, armL, armR] = glassesCurves(c, eyes);
  if (!animate) { for (const [cv, cl] of [[ringL, true], [ringR, true], [bridge, false], [armL, false], [armR, false]]) pipeTube(c, cv, cl); return; }
  s.say('And glasses. Purple icing, round each eye.', 'むらさきのクリームで、めがね');
  const bag = s.k.p.PipingBag;
  for (const [i, cv] of [[0, ringL], [1, ringR]]) {
    const at = () => c.vol.mesh.localToWorld(eyes[i].p.clone());
    const hh = s.hint('pipe round the eye', '目のまわりに絞る', at, { circle: 16 });
    await s.click(c.holder, 'glasses', 'めがね', { lift: 0 });
    hh.remove();
    if (bag) bag.position.copy(at()).add(new V3(0, 0.02, 0.012));
    await pipeGrow(s, pipeTube(c, cv, true), 0.9);
  }
  await pipeGrow(s, pipeTube(c, bridge, false), 0.35);
  await Promise.all([pipeGrow(s, pipeTube(c, armL, false), 0.35), pipeGrow(null, pipeTube(c, armR, false), 0.35)]);
  if (bag) bagHome(s);
  s.game.engine.focus(1.2, 0.5, 0);
  s.say('Very clever looking.', 'かしこそう');
}

async function topBerry(s, c, animate) {
  const at = new V3(THALF + 0.001, HEAD.c[1] + HEAD.r[1] - 0.003, THALF + 0.001);
  const b = berry(s, c, at, new V3(0.08, 1, 0.05), 0.5);
  if (animate) {
    const bowl = s.k.p.FreshStrawberries;
    const goal = { pos: b.getWorldPosition(new V3()), quat: b.getWorldQuaternion(new THREE.Quaternion()) };
    const src = Object.values(bowl.parts).filter((o) => /Strawberries_S\d/.test(o.name) && o.visible).pop();
    s.k.scene.attach(b);
    if (src) { src.getWorldPosition(b.position); src.visible = false; }
    await arc(b, goal, { dur: 0.7, height: 0.1, squash: 0.05 });
    c.vol.mesh.attach(b);
    s.audio.play('squeeze', { vol: 0.2, rate: 1.7 });
  }
}

/** the palette knife, all over the head and the frill: short strokes in every direction, gentler on the face */
function roughOps(seed, { head = 120, frill = 70, amp = 1 } = {}) {
  const ops = [], rnd = mulberry(seed);
  for (let i = 0; i < head; i++) {
    const a = rnd() * Math.PI * 2, yN = 1 - rnd() * 1.45, rr = Math.sqrt(Math.max(0, 1 - yN * yN));
    const n = new V3(Math.cos(a) * rr, yN, Math.sin(a) * rr);
    const q = new V3(...HEAD.c).add(new V3(n.x * HEAD.r[0], n.y * HEAD.r[1], n.z * HEAD.r[2]));
    const t0 = new V3(rnd() - 0.5, rnd() - 0.5, rnd() - 0.5).cross(n).normalize();
    const face = n.z > 0.6 && Math.abs(n.y) < 0.45 && Math.abs(n.x) < 0.6;
    ops.push(knife(q, n, t0, rnd() * 100, (face ? 0.0007 : 0.0017) * amp));
  }
  for (let i = 0; i < frill; i++) {
    const th = rnd() * Math.PI * 2, rr = 0.019 + rnd() * 0.007;
    const n = new V3(Math.cos(th) * 0.8, 0.6, Math.sin(th) * 0.8).normalize();
    const q = new V3(THALF + Math.cos(th) * rr, 0.0545 + rnd() * 0.0055, THALF + Math.sin(th) * rr);
    ops.push(knife(q, n, new V3(-Math.sin(th), (rnd() - 0.5) * 0.8, Math.cos(th)), rnd() * 100, 0.0019));
  }
  return ops;
}

// ------------------------------------------------------------------ dev: build the state for a later phase
export async function skipTart(s, ph, order) {
  const idx = order.indexOf(ph), at = (p) => order.indexOf(p);
  const k = s.k, tin = k.p.TartTin, tray = k.p.Tray;
  if (idx <= at('line')) return;
  s.sheet && (s.sheet.group.visible = false);
  tray.position.copy(TRAY_HOME.pos()); tray.quaternion.copy(yaw(TRAY_HOME.yaw)); tray.userData.onTable = true;
  tin.position.copy(tray.localToWorld(traySlots(s)[4].local.clone())); tin.quaternion.copy(yaw(0)); tray.attach(tin);
  const c = newTart(s, tin);
  await c.vol.create([shellOp({})]);
  sucree(c.vol, true);
  for (let i = 0; i < 7; i++) { const a = (i / 7) * Math.PI * 2 + 0.3, r = 0.008 + (i % 3) * 0.006; await c.vol.ops([{ op: 'carve', a: [THALF + Math.cos(a) * r, 0.0003, THALF + Math.sin(a) * r], b: [THALF + Math.cos(a) * r, T + 0.001, THALF + Math.sin(a) * r], r: 0.00055, k: 0.0002 }]); }
  if (idx <= at('bake')) return;
  const { bakeAmount } = await import('./bake.js');
  const amt = bakeAmount(12);
  await c.vol.ops([{ op: 'prepBake' }], { nomesh: true });
  await tartFinish(s, amt);
  const u = c.vol.material.userData.uniforms; u.uBake.value = amt; u.uDone.value = 1;
  s.state.bake = { minutes: 15, amount: amt };
  if (idx <= at('whip')) return;
  s.bowl.vol.group.visible = false;
  await tartToFront(s, false);
  await unmold(s, false);
  await c.vol.ops([moundOp(1), { op: 'smooth', c: [THALF, 0.03, THALF], r: 0.03, s: 0.2 }]);
  lookFor(c.vol, { uSubK: 2.4, uTorn: 1 });
  if (idx <= at('berries')) return;
  if (c.kind === 'cat') return skipCat(s, c, idx, at);
  if (c.kind !== 'bear') return skipCharacter(s, c, idx, at);
  await c.vol.ops(jamOps());
  const bowl = k.p.FreshStrawberries;
  const src = Object.values(bowl.parts).filter((o) => /Strawberries_S\d/.test(o.name));
  for (let i = 0; i < SKIRT_N; i++) {
    const sk = skirt((i / SKIRT_N) * Math.PI * 2 + 0.25);
    berry(s, c, sk.at, sk.dir, 0.98 + (i % 3) * 0.03);
    const t = src[src.length - 1 - i];      // the top layer goes first, as a hand would take them
    if (t) t.visible = false;
  }
  if (idx <= at('decorate')) return;
  await c.vol.ops([...Array.from({ length: COLLAR_N }, (_, i) => collarOp(i)), headOp(1), ...creaseOps(), ...creaseOps()]);
  await c.vol.ops(roughOps(77));
  for (const [x, y] of EARS) {
    const fp = frontPoint(c, THALF + x, y) || { p: new V3(THALF + x, y, THALF + 0.008), n: new V3(Math.sign(x) * 0.6, 0.8, 0.2) };
    await c.vol.ops(earOps(fp));
  }
  for (const [part, pts] of [['eyes', FACE.eyes], ['nose', FACE.nose]]) for (const [x, y, r] of pts) {
    const fp = frontPoint(c, THALF + x, y);
    if (fp) pearl(c, fp.p, fp.n, r, part === 'nose');
  }
  for (const [x, y] of FACE.blush) {
    const fp = frontPoint(c, THALF + x, y);
    if (fp) await c.vol.ops([{ op: 'paintBrush', c: fp.p.toArray(), r: 0.004, paint: PINK, strength: 0.6 }]);
  }
  await topBerry(s, c, false);
  if (src[SKIRT_N]) src[SKIRT_N].visible = false;
}

/** dev skip for the cat: blueberries, blueberry cream, pointed ears, specks, eyes, glasses */
async function skipCat(s, c, idx, at) {
  const bowl = s.k.p.FreshBlueberries, L = LOOK.cat;
  const src = bowl ? Object.values(bowl.parts).filter((o) => /Blueberries_B\d/.test(o.name)) : [];
  bbSlots().forEach((sl, i) => {
    const r = mulberry(100 + i), j = () => (r() - 0.5) * 0.0018;
    blueberry(s, c, sl.at.clone().add(new V3(j(), j(), j())), sl.n, 0.98 + r() * 0.14);
    const t = src[src.length - 1 - i];
    if (t) t.visible = false;
  });
  if (idx <= at('decorate')) return;
  await c.vol.ops([...Array.from({ length: COLLAR_N }, (_, i) => collarOp(i, L)), headOp(1, L), ...creaseOps(), ...creaseOps()]);
  await c.vol.ops(roughOps(78));
  await c.vol.ops(speckOps(c, mulberry(5)));
  lookFor(c.vol, { uFleck: 1 });
  for (const [x, y] of CAT_EARS) {
    const fp = frontPoint(c, THALF + x, y) || { p: new V3(THALF + x, y, THALF + 0.008), n: new V3(Math.sign(x) * 0.6, 0.8, 0.2) };
    await c.vol.ops(catEarOps(fp, L));
  }
  for (const [part, pts] of [['eyes', CAT_FACE.eyes], ['nose', CAT_FACE.nose]]) for (const [x, y, r] of pts) {
    const fp = frontPoint(c, THALF + x, y);
    if (fp) pearl(c, fp.p, fp.n, r, part === 'nose');
  }
  await catGlasses(s, c, false);
}

/** dev skip for the muscat bear and the mango chick */
async function skipCharacter(s, c, idx, at) {
  const F = ROUND[c.kind], K = COLLAR[c.kind], L = LOOK[c.kind], grape = c.kind === 'grape', rnd = mulberry(grape ? 41 : 12);
  await c.vol.ops(gapOps(grape ? GREEN : L.paint));
  const src = Object.values(s.k.p[F.bowl]?.parts || {}).filter((o) => F.part.test(o.name));
  for (let i = 0; i < F.n; i++) { bigFruit(s, c, c.kind, (i / F.n) * Math.PI * 2 + (grape ? 0.05 : 0.02), rnd); const t = src[src.length - 1 - i]; if (t) t.visible = false; }
  if (idx <= at('decorate')) return;
  await c.vol.ops([...(K.pre || []), ...Array.from({ length: K.n }, (_, i) => K.op(i)), ...(grape ? [CHEST] : []), headOp(1, L), ...(grape ? [MUZZLE] : [...creaseOps(), ...creaseOps()])]);
  await c.vol.ops(roughOps(79, grape ? { frill: 0 } : { head: 60, frill: 40, amp: 0.7 }));
  if (grape) ribbonLook(c);
  lookFor(c.vol, { uTorn: grape ? 1 : 0.45 });
  if (grape) for (const [x, y] of GRAPE_EARS) {
    const fp = frontPoint(c, THALF + x, y) || { p: new V3(THALF + x, y, THALF + 0.008), n: new V3(Math.sign(x) * 0.6, 0.8, 0.2) };
    await c.vol.ops(earOps(fp, false));
  }
  const face = grape ? GRAPE_FACE : CHICK_FACE;
  for (const [part, pts] of [['eyes', face.eyes], ['nose', face.nose]]) for (const [x, y, rr] of pts) { const fp = frontPoint(c, THALF + x, y); if (fp) pearl(c, fp.p, fp.n, rr, part === 'nose'); }
  await character(s, c, false);
}
