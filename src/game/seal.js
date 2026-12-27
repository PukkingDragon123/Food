import * as THREE from 'three';
import { Meter } from '../ui/qte.js';
import { DoughVolume } from '../food/dough.js';
import {
  SHALF, COCOA_DOUGH, boardFrame, rayHit, clickOn, makeSheet, traySlots, trayToTable, squash, toLocal as boardLocal,
} from './board.js';
import { domeOf, toLocal } from './hedgehogCookie.js';
import { tween, wait, arc, ease } from './motion.js';
import { yaw, TABLE_Y } from './kitchen.js';

/**
 * Seal nerikiri (あざらし練り切り). Sweet white bean paste comes out of its jar onto the board, is kneaded
 * smooth, pinched into 25 g pieces, and each piece is rolled into a round mochi of a seal with a tiny
 * pinched muzzle. A spoon of black sesame turns the rest grey, and that becomes penguin chicks: a pear of paste
 * with a dark cap, a white heart of a face, a beak and two flippers. Cocoa-tinted paste draws the sleepy eyes and the nose. Nothing is baked: the paste
 * stays soft, matte and a little satiny, which is exactly how the real thing looks.
 */
const V3 = THREE.Vector3;
const UP = new V3(0, 1, 0);
const PASTE = [252, 250, 246];
const PASTE_DENSITY = 1.3;            // g/cm3, shiro-an kneaded with a little gyuhi
const SCOOP_G = 150, PIECE_G = 25, PIECES = 3;
const CHICK_G = 19, CHICKS = 3, CNY = 72;      // penguin chicks: lighter, taller
const GREY = [172, 170, 177], CAP = [66, 64, 73], FACE_WHITE = [250, 248, 245];
const PH = 0.00058, PN = 72, PNY = 58, PHALF = ((PN - 1) * PH) / 2;   // one piece: 4 cm square, 3.3 cm tall

/** Bean paste is not cookie dough: no vanilla specks, no flour, a satin skin instead of a wet one. */
function pasteLook(vol) {
  const m = vol.material, u = m?.userData?.uniforms;
  if (!u) return;
  u.uSpecks.value = 0; u.uWet.value = 0.2; if (u.uGrain) u.uGrain.value = 0.12; if (u.uSubK) u.uSubK.value = 2.6;
  m.clearcoat = 0.35; m.clearcoatRoughness = 0.4; m.sheen = 0.55; m.sheenRoughness = 0.5;
}

const ballR = (g) => Math.cbrt(((g / PASTE_DENSITY) * 1e-6 * 3) / (4 * Math.PI) / 0.8);

// ------------------------------------------------------------------ scoop
export async function phaseScoop(s) {
  const k = s.k, jar = k.p.ShiroAn, spat = k.p.Spatula;
  const { center } = boardFrame(s);
  await s.view(k.frame(center.clone().add(new V3(0.04, 0, -0.08)), { back: 0.44, up: 0.42, fov: 40 }), { duration: 1.3 });
  s.say('Bean paste. Get it out of the jar.', '白あんを瓶からとりだして');
  let h = s.hint('white bean paste', '白あん', () => jar.getWorldPosition(new V3()).add(new V3(0, 0.13, 0)), { circle: 46 });
  await s.click(jar, 'white bean paste', '白あん');
  h.remove();
  // the jar slides over beside the board, the lid comes off and is set down upside down
  const jarAt = center.clone().add(new V3(0.05, 0, -0.2)).setY(TABLE_Y);      // behind the board, out of the way
  await arc(jar, { pos: jarAt, quat: yaw(10) }, { dur: 0.8, height: 0.06, squash: 0.02 });
  k.scene.attach(jar);
  s.audio.play('ceramic_clink', { vol: 0.25, rate: 1.4 });
  const lid = jar.parts.ShiroAn_Lid;
  if (lid) {
    s.audio.play('cardboard', { vol: 0.2, rate: 1.7 });
    k.scene.attach(lid);
    const flip = new THREE.Quaternion().setFromAxisAngle(new V3(1, 0, 0), Math.PI);
    await arc(lid, { pos: center.clone().add(new V3(0.16, 0, -0.2)).setY(TABLE_Y + 0.0143), quat: flip }, { dur: 0.7, height: 0.05, squash: 0 });
    s.audio.play('wood_tap', { vol: 0.25, rate: 1.3 });
  }
  const paste = jar.parts.ShiroAn_Paste;
  s.say('Scoop out about a hundred and fifty grams.', '150gくらいすくって');
  h = s.hint('scoop', 'すくう', () => jar.getWorldPosition(new V3()).add(new V3(0, 0.09, 0)), { circle: 40 });
  await clickOn(s, () => rayHit(s, paste ? [paste] : [jar.body]));
  h.remove();
  // spatula: in, lift, over the board, tap it off
  const v = makeSheet(s);
  const r = ballR(SCOOP_G) * 1.02;
  s.state.dough = { V: (SCOOP_G / PASTE_DENSITY) * 1e-6, color: PASTE };
  if (spat) {
    const home = { pos: spat.position.clone(), quat: spat.quaternion.clone() };
    const dip = jar.getWorldPosition(new V3()).add(new V3(0, 0.07, 0));
    const q = (x) => new THREE.Quaternion().setFromEuler(new THREE.Euler(x, 0.5, 0, 'YXZ'));
    const steep = q(-1.2), flat = q(-0.16), tipL = new V3(0, 0.011, -0.07);
    const at = (tip, quat) => ({ pos: tip.clone().sub(tipL.clone().applyQuaternion(quat)), quat });
    const g = s.sheetPivot, base = g.position.clone(), n = new V3();
    // the lump rides on the blade: its middle sits just off the silicone, whichever way the spatula is turned
    const ride = () => { n.set(0, 1, 0).applyQuaternion(spat.quaternion); g.position.copy(g.parent.worldToLocal(spat.localToWorld(tipL.clone()).addScaledVector(n, r * (0.94 - 0.24 * n.y)).add(new V3(0, -r * 0.7, 0)))); };
    await arc(spat, at(dip.clone().add(new V3(0, 0.06, 0)), steep), { dur: 0.7, height: 0.08, squash: 0 });
    const push = (a, b) => (e) => { const o = at(dip.clone().add(new V3(0, a + (b - a) * e, 0)), steep); spat.position.copy(o.pos); if (g.visible) ride(); };
    g.visible = false;
    await tween(0.32, push(0.06, -0.03), ease.in);
    s.audio.play('squeeze', { vol: 0.45, rate: 0.75 });
    await v.create([{ op: 'ball', c: [SHALF, r * 0.7, SHALF], r: [r, r * 0.74, r * 0.92], color: PASTE, lump: 0.0016, k: 0, flatBottom: 0.0006, seed: Math.random() * 60 }]);
    pasteLook(v);
    if (paste) paste.position.y -= 0.009;                                  // the level in the jar drops by a spoonful
    g.visible = true; ride();
    await tween(0.45, push(-0.03, 0.075), ease.out);
    const off = s.game.engine.add(ride);
    await arc(spat, at(center.clone().add(new V3(0, 0.075, 0)), flat), { dur: 0.75, height: 0.04, squash: 0 });
    off();
    // tip the blade and it lets go, all at once
    const f0 = g.position.clone(), q0 = spat.quaternion.clone(), p0 = spat.position.clone(), tipped = q(-0.95), up = at(center.clone().add(new V3(0, 0.085, 0)), tipped);
    await tween(0.34, (e) => { spat.quaternion.slerpQuaternions(q0, tipped, Math.min(1, e * 1.5)); spat.position.lerpVectors(p0, up.pos, Math.min(1, e * 1.5)); g.position.lerpVectors(f0, base, e * e); }, ease.linear);
    g.position.copy(base);
    s.audio.play('knead', { vol: 0.75, rate: 0.7 });
    squash(g, 0.24, 0.65);
    await tween(0.14, (e) => { spat.position.y = up.pos.y - Math.sin(e * Math.PI) * 0.012; }, ease.linear);
    s.audio.play('wood_tap', { vol: 0.25, rate: 1.6 });
    arc(spat, home, { dur: 0.8, height: 0.08, squash: 0.02 });
  } else {
    if (paste) paste.position.y -= 0.009;
    await v.create([{ op: 'ball', c: [SHALF, r * 0.7, SHALF], r: [r, r * 0.74, r * 0.92], color: PASTE, lump: 0.0016, k: 0, flatBottom: 0.0006, seed: 3 }]);
    pasteLook(v);
    squash(s.sheetPivot, 0.24, 0.65);
  }
  s.say('Cold and stiff. Knead it and it goes silky.', '冷たくてかたい。こねるとなめらかになるよ');
}

// ------------------------------------------------------------------ divide
async function spawnPiece(s, at, slot, g = PIECE_G, seed = 1, kind = 'seal') {
  const tray = s.k.p.Tray;
  const ck = new DoughVolume([PN, kind === 'penguin' ? CNY : PNY, PN], PH);
  const holder = new THREE.Group();
  holder.position.copy(at);
  s.k.scene.add(holder);
  holder.add(ck.group);
  ck.group.position.set(-PHALF, 0, -PHALF);
  const r = ballR(g);
  await ck.create([{ op: 'ball', c: [PHALF, r * 0.62, PHALF], r: [r * 1.05, r * 0.66, r], color: kind === 'penguin' ? GREY : s.state.dough?.color || PASTE, lump: 0.0012, k: 0, flatBottom: 0.0005, seed }]);
  pasteLook(ck);
  const cookie = { vol: ck, holder, shape: kind };
  slot.used = true;
  const tq = tray.getWorldQuaternion(new THREE.Quaternion()).multiply(yaw((Math.random() - 0.5) * 30));
  await arc(holder, () => ({ pos: tray.localToWorld(slot.local.clone()), quat: tq }), { dur: 0.7, height: 0.1, squash: 0.12 });
  tray.attach(holder);
  s.audio.play('knead', { vol: 0.25, rate: 1.6 });
  s.state.cookies.push(cookie);
  return cookie;
}

const SLOTS = [3, 4, 5];   // the middle row of the tray
const CHICK_SLOTS = [6, 7, 8];

export async function phaseDivide(s) {
  const k = s.k, v = s.sheet;
  await trayToTable(s);
  const { center } = boardFrame(s);
  const tc = k.p.Tray.getWorldPosition(new V3());
  const slots = traySlots(s);
  s.ov.keepClear(SLOTS.map((i) => () => k.p.Tray.localToWorld(slots[i].local.clone())));
  await s.view(k.frame(center.clone().lerp(tc, 0.5), { back: 0.44, up: 0.5, fov: 40 }), { duration: 1.2 });
  s.say('Pinch off three pieces. Twenty-five grams each, roughly.', '3つにちぎって。ひとつ25gくらい');
  const meter = new Meter(s.ov, { icon: 'i_scale', beads: PIECES + CHICKS, cap: `${PIECE_G} g` });
  let h = s.hint('pinch off a piece', 'ちぎる', () => s.sheetPivot.position.clone().add(new V3(0.03, 0.035, 0.02)), { offset: [20, -30] });
  for (let i = 0; i < PIECES; i++) {
    const hit = await clickOn(s, () => rayHit(s, [v.mesh]));
    if (i === 0) { h.remove(); h = null; }
    s.audio.play('squeeze', { vol: 0.4, rate: 1.15 + i * 0.08 });
    const pL = boardLocal(v, hit.point);
    const piece = spawnPiece(s, hit.point.clone(), slots[SLOTS[i]], PIECE_G, i * 13 + 5);
    // the piece comes away from where you pinched; the rest is pressed back together into a smaller mound
    await v.ops([{ op: 'carve', a: [pL.x, pL.y - 0.006, pL.z], b: [pL.x, pL.y + 0.006, pL.z], r: 0.0165, k: 0.005 }]);
    await v.ops([{ op: 'regather', c: [SHALF, 0, SHALF], lump: 0.0007 }, { op: 'press', c: [SHALF, 0, SHALF], r: 0.05, amt: 0.28, floor: 0 },
      { op: 'smooth', c: [SHALF, 0.008, SHALF], r: 0.06, s: 0.3 }]);
    squash(s.sheetPivot, 0.12, 0.45);
    const c = await piece;
    if (i === 0) s.say('Like that. A bit of a stretch as it lets go.', 'そう。ちぎるとき少しのびるでしょ');
    c.weight = PIECE_G; meter.count(i + 1);
  }
  // black sesame through the rest: a dab, then fold and press until the streaks are gone
  const kg = k.p.KuroGoma;
  s.say('Now the penguins. A dab of black sesame in what is left.', 'つぎはペンギン。残りに黒ごまを少し');
  if (kg) {
    h = s.hint('black sesame paste', '黒ごまペースト', () => kg.getWorldPosition(new V3()).add(new V3(0, 0.12, 0)), { circle: 40 });
    await s.click(kg, 'black sesame paste', '黒ごまペースト');
    h.remove();
    const home = { pos: kg.position.clone(), quat: kg.quaternion.clone() };
    const over = s.sheetPivot.position.clone().add(new V3(0.03, 0.10, -0.01)), tip = new THREE.Quaternion().setFromAxisAngle(new V3(0, 0, 1), 1.15);
    const lid = kg.parts?.KuroGoma_Lid || kg.parts?.ShiroAn_Lid;
    if (lid) lid.visible = false;
    await arc(kg, { pos: over, quat: tip }, { dur: 0.8, height: 0.06, squash: 0 });
    s.audio.play('squeeze', { vol: 0.4, rate: 0.8 });
    const top = v.top || 0.03;
    await v.ops([{ op: 'ball', c: [SHALF - 0.006, Math.max(0.02, top - 0.001), SHALF], r: [0.0105, 0.005, 0.009], color: [44, 41, 40], k: 0.004, lump: 0.0008, seed: 4 }]);
    squash(s.sheetPivot, 0.08, 0.35);
    await arc(kg, home, { dur: 0.8, height: 0.06, squash: 0.02 });
    if (lid) lid.visible = true;
  }
  s.game.hands?.use('palm', true);
  s.say('Fold it through. Streaky is fine. Then it is not.', 'まぜこんで。しましまが消えるまで');
  h = s.hint('fold and press', 'たたんで押す', () => s.sheetPivot.position.clone().add(new V3(0.03, 0.035, 0.02)), { offset: [20, -30] });
  for (const t of [0.28, 0.5, 0.76, 1]) {
    await clickOn(s, () => rayHit(s, [v.mesh]));
    h?.remove(); h = null;
    s.audio.play('knead', { vol: 0.55, rate: 0.9 + t * 0.2 });
    await v.ops([{ op: 'tint', color: GREY, t, seed: 3 }, { op: 'press', c: [SHALF + (Math.random() - 0.5) * 0.02, 0, SHALF], r: 0.04, amt: 0.25, floor: 0 }, { op: 'regather', c: [SHALF, 0, SHALF], lump: 0.0009 }]);
    squash(s.sheetPivot, 0.16, 0.45);
  }
  s.game.hands?.use();
  s.say('Penguin grey. Three little pieces.', 'ペンギン色。小さく3つ');
  for (let i = 0; i < CHICKS; i++) {
    const hit = await clickOn(s, () => rayHit(s, [v.mesh]));
    s.audio.play('squeeze', { vol: 0.4, rate: 1.3 + i * 0.08 });
    const pL = boardLocal(v, hit.point), piece = spawnPiece(s, hit.point.clone(), slots[CHICK_SLOTS[i]], CHICK_G, i * 11 + 60, 'penguin');
    await v.ops([{ op: 'carve', a: [pL.x, pL.y - 0.006, pL.z], b: [pL.x, pL.y + 0.006, pL.z], r: 0.015, k: 0.005 }]);
    await v.ops([{ op: 'regather', c: [SHALF, 0, SHALF], lump: 0.0007 }, { op: 'smooth', c: [SHALF, 0.008, SHALF], r: 0.06, s: 0.3 }]);
    squash(s.sheetPivot, 0.12, 0.45);
    (await piece).weight = CHICK_G; meter.count(PIECES + i + 1);
  }
  meter.remove();
  // what is left goes back in the jar for another day
  const g = s.sheetPivot;
  s.audio.play('squeeze', { vol: 0.25, rate: 0.9 });
  await tween(0.5, (e) => g.scale.setScalar(1 - e * 0.98), ease.in);
  g.visible = false; g.scale.setScalar(1);
  const paste = k.p.ShiroAn?.parts.ShiroAn_Paste;
  if (paste) paste.position.y += 0.004;
  s.game.profile.stat('nerikiri_pieces', PIECES);
}

// ------------------------------------------------------------------ shape
// The nerikiri seal is a plump round mochi of paste: a soft skirt where it sits, the back a little fuller so it
// leans forward, and a tiny muzzle of two puffs pinched out at the front. Each shaping step eases the paste
// toward that form while keeping its mass, so it moves like real paste rather than snapping.
const MM = 0.001;
function axes(dir, pitch = 0) {
  const ex = dir.clone().addScaledVector(UP, pitch).normalize();
  const ez = new V3().crossVectors(ex, UP).normalize();
  const ey = new V3().crossVectors(ez, ex).normalize();
  return [ex.x, ex.y, ex.z, ey.x, ey.y, ey.z, ez.x, ez.y, ez.z];
}
const latOf = (c) => new V3().crossVectors(UP, c.face).normalize();

function sealParts(c, { muzzle = false } = {}) {
  const o = c.base, w = c.var, f = c.face || new V3(0, 0, 1);
  const l = new V3().crossVectors(UP, f).normalize();
  const P = (a, b, y) => o.clone().addScaledVector(f, a * MM).addScaledVector(l, b * MM).setY(y * MM);
  const part = (at, dir, r, k, pitch = 0) => ({ c: at.toArray(), r: r.map((x) => x * MM), ax: axes(dir, pitch), k: k * MM });
  const ps = [
    part(P(0, 0, 14.6 * w.h), f, [15.0 * w.len, 14.3 * w.h, 14.8], 0),     // the round body, nearly a ball
    part(P(-0.3, 0, 4.6), f, [11.4 * w.len, 4.4, 11.2], 3.5),                // where it sits: a little give, then it curves in
  ];
  if (c.face) ps.push(part(P(-5.5, 0, 10.5), f, [11.5, 9.5, 12.5], 6));     // a fuller back: it leans forward
  if (muzzle) for (const sx of [-1, 1]) {
    ps.push(part(P(14.0 * w.len, sx * 1.8, 13.7 * w.h), f.clone().applyAxisAngle(UP, sx * 0.3), [1.9, 1.7, 1.95], 1.1));
  }
  return { op: 'morph', parts: ps, base: [o.x, 0, o.z], floor: 0.0004, lump: 0.00018, seed: w.seed };
}
const morphTo = (c, opts, t) => c.vol.ops([{ ...(c.shape === 'penguin' ? chickParts(c) : sealParts(c, opts)), t }]);

/** a penguin chick's form: a low pear with a round head sunk into its shoulders. Everything on it is measured from here */
const chickP = (c, a, b, y) => {
  const f = c.face || new V3(0, 0, 1), l = new V3().crossVectors(UP, f).normalize(), q = MM * c.var.s;
  return c.base.clone().addScaledVector(f, a * q).addScaledVector(l, b * q).setY(y * q);
};
function chickParts(c) {
  const f = c.face || new V3(0, 0, 1), q = c.var.s;
  const part = (a, y, r, k) => ({ c: chickP(c, a, 0, y).toArray(), r: r.map((x) => x * MM * q), ax: axes(f), k: k * MM });
  return { op: 'morph', keep: false, parts: [part(0, 11.6, [12.3, 11.7, 12.7], 0), part(0, 4.2, [10.4, 4.2, 10.8], 3), part(1.6, 12.4, [11.4, 9, 10.4], 4), part(0.9, 25.6, [7.8, 7.3, 8.0], 5)],
    base: [c.base.x, 0, c.base.z], floor: 0.0004, lump: 0.00016, seed: c.var.seed };
}
/** the chick's pieces, thin sheets and crumbs of coloured paste pressed on in order: cap, face, peak, flippers, beak, eyes */
async function dressChick(s, c, animate) {
  const f = c.face, l = new V3().crossVectors(UP, f).normalize(), q = MM * c.var.s, P = (a, b, y) => chickP(c, a, b, y).toArray();
  const R = (...r) => r.map((x) => x * q), dark = CAP, wh = FACE_WHITE;
  const steps = [
    [{ op: 'ball', c: P(-0.15, 0, 27.2), r: R(8.15, 7.1, 8.3), ax: axes(f), color: dark, k: 0.0005, lump: 0.0001, seed: 5 }],
    [-1, 1].map((b) => ({ op: 'ball', c: P(4.2, b * 2.95, 24.9), r: R(4.95, 4.5, 4.4), ax: axes(f.clone().addScaledVector(l, b * 0.35)), color: wh, k: 0.0005, lump: 0.0001, seed: 7 + b }))
      .concat([{ op: 'add', a: P(5.7, 0, 31.5), b: P(7.7, 0, 28.3), r: 0.8 * q, paint: [96, 93, 103, 255], mat: 3, k: 0.0004 }]),
    [-1, 1].map((b) => ({ op: 'ball', c: P(-0.4, b * 12.5, 14.4), r: R(6.9, 1.5, 3.7), ax: axes(new V3(0, -0.9, 0).addScaledVector(l, b * (0.42 + c.var.wing)).addScaledVector(f, -0.12)), color: [158, 156, 164], k: 0.0009, lump: 0.0001, seed: 12 + b })),
    [{ op: 'add', a: P(8.4, 0, 24.6), b: P(10.2, 0, 24.0), r: 0.68 * q, color: [44, 42, 46], paint: [40, 38, 42, 255], mat: 3, k: 0.0004 }],
  ];
  for (const ops of steps) { await c.vol.ops(ops); if (animate) { s.audio.play('squeeze', { vol: 0.16, rate: 2 + Math.random() * 0.3 }); await wait(0.16); } }
  const eyes = [-1, 1].map((b) => side(c, f.clone().applyAxisAngle(UP, b * 0.40), 26.0 * q, chickP(c, 0.9, 0, 26))).filter(Boolean);
  await c.vol.ops(eyes.map((h) => ({ op: 'ball', c: h.p.clone().addScaledVector(h.n, -0.0002).toArray(), r: R(0.74, 0.78, 0.74), color: [20, 18, 18], paint: [12, 10, 10, 255], mat: 1, k: 0.0002, lump: 0 })));
}

/** Roll it between the palms into a ball, set it down: it settles into a round mochi. */
async function rollSeal(s, c, rng = Math.random) {
  c.busy = true;
  const h = c.holder, y0 = h.position.y, q0 = h.quaternion.clone(), still = s.game.hands?.roll(h, 0.030);
  s.audio.play('knead', { vol: 0.35, rate: 1.55 });
  const lift = tween(0.7, (e) => {
    h.position.y = y0 + Math.sin(e * Math.PI) * 0.03;
    h.quaternion.copy(q0).multiply(new THREE.Quaternion().setFromAxisAngle(UP, Math.sin(e * Math.PI) * 1.3));
  }, ease.inOut);
  await c.vol.ops([{ op: 'regather', c: [PHALF, 0, PHALF], lump: 0.0002 }]);
  c.base = new V3(PHALF, 0, PHALF);
  c.var = { h: 0.96 + rng() * 0.07, len: 0.97 + rng() * 0.07, seed: rng() * 50, s: 1.0 + rng() * 0.05, wing: rng() * 0.25 };
  await morphTo(c, {}, 0.55);
  await lift;
  h.position.y = y0; h.quaternion.copy(q0);
  s.audio.play('squeeze', { vol: 0.22, rate: 1.7 });
  await morphTo(c, {}, 1);
  still?.(); c.domed = true; c.busy = false;
}

const _rc = new THREE.Raycaster();
/** Point on the real surface: cast from outside along -dir at height y (local), toward from (or the centre). */
function side(c, dir, y, from = null) {
  const ctr = from || domeOf(c).ctr;
  const v = c.vol;
  v.mesh.updateWorldMatrix(true, false);
  const oL = ctr.clone().setY(y).addScaledVector(dir, 0.08);
  const o = v.mesh.localToWorld(oL.clone()), e = v.mesh.localToWorld(oL.clone().addScaledVector(dir, -1));
  _rc.set(o, e.sub(o).normalize());
  const hit = _rc.intersectObject(v.mesh, false)[0];
  if (!hit) return null;
  return { p: v.mesh.worldToLocal(hit.point.clone()), n: hit.face.normal.clone() };
}

/** Pinch a little muzzle at the front: that side becomes the face. */
async function pinchMuzzle(s, c, face) {
  c.busy = true;
  c.face = face.clone().setY(0).normalize();
  const H = s.game.hands, nose = c.vol.mesh.localToWorld(c.base.clone().addScaledVector(c.face, 0.0145).setY(0.0135)), stop = H?.job((side) => side === (H.side < 0 ? -1 : 1) ? { at: nose, kind: 'pinch', w: 0.010 } : null);
  await morphTo(c, { muzzle: true }, 0.45);
  s.audio.play('squeeze', { vol: 0.18, rate: 2.1 });
  await morphTo(c, { muzzle: true }, 1); stop?.();
  if (c.shape === 'penguin') await dressChick(s, c, !s.skipping);
  c.muzzled = true; c.busy = false;
}

async function autoSeal(s, c, rng = Math.random) {
  if (!c.domed) await rollSeal(s, c, rng);
  if (!c.muzzled) {
    const cam = s.game.engine.camera.getWorldPosition(new V3());
    const f = toLocal(c.vol, cam).sub(c.base).setY(0).normalize().applyAxisAngle(UP, (rng() - 0.5) * 0.9);
    await pinchMuzzle(s, c, f);
  }
}

export async function phaseSealShape(s) {
  const k = s.k, tray = k.p.Tray, cs = s.state.cookies;
  const tc = tray.getWorldPosition(new V3());
  await s.view(k.frame(tc, { back: 0.22, up: 0.27, fov: 38 }), { duration: 1.3 });
  s.game.engine.focus(0.36, 0.12, 1.2);
  s.say('Roll each one round. Smooth, no cracks.', 'ひとつずつ、まんまるに');
  const meshes = () => cs.map((c) => c.vol.mesh);
  const of = (m) => cs.find((c) => c.vol.mesh === m);
  const above = (c) => () => c.holder.getWorldPosition(new V3()).add(new V3(0, 0.032, 0));
  let h = s.hint('click: roll it round', 'クリックで丸める', above(cs[0]), { offset: [30, -36], life: 6 });
  let hFace = null, finished = false; const meter = new Meter(s.ov, { icon: 'dish_seal', beads: cs.length }); let made = -1;
  const offIn = s.input.on((t) => {
    if (t !== 'down') return;
    const hit = rayHit(s, meshes());
    const c = hit && of(hit.object);
    if (!c || c.busy) return;
    if (!c.domed) {
      h?.remove(); h = null;
      rollSeal(s, c).then(() => {
        if (!hFace && !cs.some((q) => q.muzzled)) hFace = s.hint('click its face: pinch a tiny muzzle', '顔をクリックで口もと', above(c), { offset: [30, -40], life: 6 });
      });
    } else if (!c.muzzled) {
      // wherever you pinch becomes the front
      hFace?.remove(); hFace = null;
      const f = toLocal(c.vol, hit.point).sub(c.base).setY(0);
      pinchMuzzle(s, c, f.lengthSq() > 1e-8 ? f : new V3(0, 0, 1)).then(() => {
        const first = c.shape === 'penguin' ? 'toldP' : 'told';
        if (!s.state[first]) { s.state[first] = true; if (first === 'told') s.say('There. A seal. Do the others.', 'あざらしだ。ほかのもね'); else s.say('Cap, face, beak, flippers. It is judging you already.', 'ぼうし、かお、くちばし、はね。もう見られてる'); }
      });
    }
  });
  const trayOff = k.clickable(tray.parts.Tray || tray, { label: 'shape the rest', jp: '残りもまとめて', lift: 0, behind: () => s.state.cookies.map((c) => c.vol.mesh), onClick: () => { if (cs.some((c) => c.muzzled)) finished = true; } });
  await new Promise((res) => {
    const poll = s.game.engine.add(() => {
      const n = cs.filter((c) => c.muzzled).length; if (n !== made) { made = n; meter.count(n); if (n) { const c = cs.filter((q) => q.muzzled).pop(), q = s.ov.project(c.holder.getWorldPosition(new V3())); s.ov.burst(q.x, q.y, 'star', 5, 70); } }
      if (finished || (cs.length && cs.every((c) => c.muzzled && !c.busy))) { poll(); res(); }
    });
  });
  offIn(); trayOff(); h?.remove(); hFace?.remove(); meter.count(cs.length); meter.remove();
  while (cs.some((c) => c.busy)) await wait(0.05);
  for (const c of cs) await autoSeal(s, c);
  s.game.profile.stat('seals_shaped', cs.length);
}

// ------------------------------------------------------------------ face (skip path / auto)
/** Sleepy little eyes drawn as short lines of cocoa paste, a nose dot just above the muzzle. */
export async function sealFace(s, c) {
  const { top } = domeOf(c);
  const f = c.face;
  const hc = c.base.clone();
  const ink = [16, 13, 12], paint = [10, 8, 7, 255];
  const ops = [];
  const on = (ang, y, inset) => {
    const h = side(c, f.clone().applyAxisAngle(UP, ang), y, hc);
    return h && { p: h.p.addScaledVector(h.n, -inset), n: h.n };
  };
  for (const sx of [-1, 1]) {
    const e = on(sx * 0.27, top * 0.70, 0.0001);
    if (!e) continue;
    const t = new V3().crossVectors(UP, e.n).setY(0).normalize();
    const a = e.p.clone().addScaledVector(t, -0.0014), b = e.p.clone().addScaledVector(t, 0.0014);
    a.y += sx * 0.00034; b.y -= sx * 0.00034;   // the outer ends dip a hair: sleepy, not cross
    ops.push({ op: 'add', a: a.toArray(), b: b.toArray(), r: 0.00024, edge: PH * 0.8, paint, mat: 1, k: 0.0001 });
  }
  const n = on(0, top * 0.615, 0.00015);
  if (n) ops.push({ op: 'ball', c: n.p.toArray(), r: [0.0007, 0.00062, 0.00066], color: ink, paint, mat: 1, k: 0.0002, lump: 0 });
  await c.vol.ops(ops);
}

export async function skipSeal(s, ph) {
  const order = s.phases;
  const idx = order.indexOf(ph);
  const k = s.k;
  if (idx <= order.indexOf('scoop')) return;
  const jar = k.p.ShiroAn;
  const { center } = boardFrame(s);
  if (jar) {
    jar.position.copy(center.clone().add(new V3(0.05, 0, -0.2)).setY(TABLE_Y)); jar.quaternion.copy(yaw(10));
    const lid = jar.parts.ShiroAn_Lid;
    if (lid) { k.scene.attach(lid); lid.position.copy(center.clone().add(new V3(0.16, 0, -0.2)).setY(TABLE_Y + 0.0143)); lid.quaternion.setFromAxisAngle(new V3(1, 0, 0), Math.PI); }
    if (jar.parts.ShiroAn_Paste) jar.parts.ShiroAn_Paste.position.y -= 0.009;
  }
  s.state.dough = { V: (SCOOP_G / PASTE_DENSITY) * 1e-6, color: PASTE };
  const v = makeSheet(s);
  const r = ballR(SCOOP_G);
  await v.create([{ op: 'ball', c: [SHALF, r * 0.7, SHALF], r: [r, r * 0.74, r * 0.92], color: PASTE, lump: 0.0006, k: 0, flatBottom: 0.0006, seed: 9 },
    { op: 'press', c: [SHALF, 0, SHALF], r: 0.06, amt: 0.3, floor: 0 }, { op: 'smooth', c: [SHALF, 0.01, SHALF], r: 0.08, s: 0.3 }]);
  pasteLook(v);
  if (idx <= order.indexOf('knead')) return;
  // cocoa paste for the eyes
  const FH = 0.0012, FN = 41, FNY = 30, FHALF = ((FN - 1) * FH) / 2;
  const fp = new THREE.Group(); fp.position.copy(center.clone().add(new V3(-0.132, 0, 0.082))); k.scene.add(fp);
  const f = new DoughVolume([FN, FNY, FN], FH); f.group.position.set(-FHALF, 0, -FHALF); fp.add(f.group);
  const rf = ballR(6);
  await f.create([{ op: 'ball', c: [FHALF, rf * 0.74, FHALF], r: [rf, rf * 0.8, rf], color: COCOA_DOUGH, lump: 0.0006, k: 0, flatBottom: 0.0005, seed: 3 }]);
  pasteLook(f);
  s.state.face = { vol: f, pivot: fp, color: COCOA_DOUGH };
  if (idx <= order.indexOf('divide')) return;
  // pieces on the tray
  const tray = k.p.Tray;
  const { TRAY_HOME } = await import('./board.js');
  tray.position.copy(TRAY_HOME.pos()); tray.quaternion.copy(yaw(TRAY_HOME.yaw)); tray.userData.onTable = true;
  k.scene.attach(tray);
  const slots = traySlots(s);
  const ALL = [...SLOTS, ...CHICK_SLOTS];
  for (let i = 0; i < PIECES + CHICKS; i++) {
    const chick = i >= PIECES, g = chick ? CHICK_G : PIECE_G;
    const ck = new DoughVolume([PN, chick ? CNY : PNY, PN], PH);
    const holder = new THREE.Group();
    holder.add(ck.group); ck.group.position.set(-PHALF, 0, -PHALF);
    tray.add(holder); holder.position.copy(slots[ALL[i]].local); holder.quaternion.copy(yaw(i * 23 - 20));
    slots[ALL[i]].used = true;
    const rr = ballR(g);
    await ck.create([{ op: 'ball', c: [PHALF, rr * 0.62, PHALF], r: [rr * 1.05, rr * 0.66, rr], color: chick ? GREY : PASTE, lump: 0.0012, k: 0, flatBottom: 0.0005, seed: i * 13 + 5 }]);
    pasteLook(ck);
    s.state.cookies.push({ vol: ck, holder, shape: chick ? 'penguin' : 'seal', weight: g });
  }
  s.sheetPivot.visible = false;
  if (idx <= order.indexOf('shape')) return;
  let seed = 21;
  const rng = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  s.skipping = true;
  for (const c of s.state.cookies) await autoSeal(s, c, rng);
  s.skipping = false;
  if (idx <= order.indexOf('decorate')) return;
  for (const c of s.state.cookies) if (c.shape === 'seal') await sealFace(s, c);
}

export { pasteLook };
