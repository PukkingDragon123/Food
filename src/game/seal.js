import * as THREE from 'three';
import { Meter } from '../ui/qte.js';
import { DoughVolume } from '../food/dough.js';
import {
  SHALF, COCOA_DOUGH, boardFrame, rayHit, makeSheet, traySlots, trayToTable, squash, tearOff, carry, workIn, onPieces,
} from './board.js';
import { domeOf, toLocal, rubbing, unroll } from './hedgehogCookie.js';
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
  s.view(k.frame(center.clone().add(new V3(0.035, 0.012, -0.085)), { back: 0.30, up: 0.32, fov: 38 }), { duration: 1.2 });
  const lid = jar.parts.ShiroAn_Lid;
  if (lid) {
    s.audio.play('cardboard', { vol: 0.2, rate: 1.7 });
    k.scene.attach(lid);
    const flip = new THREE.Quaternion().setFromAxisAngle(new V3(1, 0, 0), Math.PI);
    await arc(lid, { pos: center.clone().add(new V3(0.16, 0, -0.2)).setY(TABLE_Y + 0.0143), quat: flip }, { dur: 0.7, height: 0.05, squash: 0 });
    s.audio.play('wood_tap', { vol: 0.25, rate: 1.3 });
  }
  const paste = jar.parts.ShiroAn_Paste, v = makeSheet(s), pv = s.sheetPivot, base = pv.position.clone(), n = new V3(), r = ballR(SCOOP_G) * 1.02;
  const lump = (g) => { const R = r * Math.cbrt(g / SCOOP_G); return [{ op: 'ball', c: [SHALF, R * 0.7, SHALF], r: [R, R * 0.74, R * 0.92], color: PASTE, lump: 0.0016, k: 0, flatBottom: 0.0006, seed: 23 }]; };
  await v.create(lump(SCOOP_G)); pasteLook(v); pv.visible = false;
  // the spatula is yours: press it into the jar, keep pressing for more, carry it over the board and let go
  const home = { pos: spat.position.clone(), quat: spat.quaternion.clone() }, q = (x) => new THREE.Quaternion().setFromEuler(new THREE.Euler(x, 0.5, 0, 'YXZ')), steep = q(-1.2), flat = q(-0.16), tipL = new V3(0, 0.011, -0.07);
  const mouth = jar.getWorldPosition(new V3()).add(new V3(0, 0.07, 0)), tip = mouth.clone().add(new V3(0, 0.06, 0)), quat = steep.clone(), to = new V3(), pose = () => { spat.quaternion.copy(quat); spat.position.copy(tip).sub(n.copy(tipL).applyQuaternion(quat)); };
  // the lump rides on the blade: its middle sits just off the silicone, whichever way the spatula is turned
  const ride = (g) => { const R = r * Math.cbrt(g / SCOOP_G); n.set(0, 1, 0).applyQuaternion(quat); pv.position.copy(tip).addScaledVector(n, R * (0.94 - 0.24 * n.y)); pv.position.y -= R * 0.7; };
  await arc(spat, { pos: tip.clone().sub(tipL.clone().applyQuaternion(steep)), quat: steep }, { dur: 0.7, height: 0.08, squash: 0 });
  s.say('Scoop some out. One spatula, heaped.', 'ひとすくい、山もりで');
  const lip = () => mouth.clone().add(new V3(0, 0.012, 0)), gd = s.ov.gesture('drag-down', { anchor: lip, size: 26 }); h = s.hint('press into the jar', '瓶におしこむ', lip, { offset: [70, -30] });
  const loop = s.audio.loop('knead_loop', { vol: 0, bus: 'sfx', fadeIn: 0.05, rate: 0.8 }), y0 = paste?.position.y ?? 0;
  let g = 0, dig = 0, digging = false, full = false, was = true, out = false;
  await new Promise((res) => {
    const off = s.game.engine.add((dt) => {
      const down = s.input.down, p = s.input.planeHit(UP, to.set(0, center.y + 0.05, 0))?.clone(), m = s.ov.project(mouth), px = s.input.px, by = Math.hypot(px.x - m.x, (px.y - m.y) * 0.8) / innerHeight, inJar = by < 0.15, K = (w) => 1 - Math.exp(-dt * w);
      if (down && !was && inJar && !out) { digging = true; gd.remove(); s.audio.play('squeeze', { vol: 0.45, rate: 0.75 }); } was = down;
      if (digging && !down && g >= 120 || (digging && !inJar && g >= 120)) { digging = false; out = true; h.remove(); h = s.hint('let go over the board', '台の上ではなす', () => center.clone().add(new V3(-0.02, 0.01, 0.0)), { offset: [-150, 40] }); }
      dig += ((digging ? 1 : 0) - dig) * K(9);
      if (digging && dig > 0.6) { g = Math.min(172, g + dt * (g < 120 ? 190 : 48)); if (paste) paste.position.y = y0 - 0.009 * g / SCOOP_G; if (!pv.visible) { pv.visible = true; h.remove(); } if (g > 140 && !full) { full = true; s.audio.play('knead', { vol: 0.4, rate: 1.35 }); } }      // heaped: it is heard and felt, no number needed
      loop.set(digging && g < 172 ? 0.5 : 0, 0.06);
      // in the jar it stands steep; carried, it lies flat under its load
      if (out && p) { to.set(THREE.MathUtils.clamp(p.x, center.x - 0.13, center.x + 0.15), center.y + 0.072, THREE.MathUtils.clamp(p.z, center.z - 0.2, center.z + 0.10)); if (Math.hypot(to.x - mouth.x, to.z - mouth.z) < 0.07) to.y = mouth.y + 0.055; tip.lerp(to, K(9)); quat.slerp(flat, K(7)); }
      else { to.copy(mouth).y += 0.055 - dig * 0.085 - (full && digging ? Math.sin(Math.min(1, (g - 140) / 14) * Math.PI) * 0.008 : 0); if (p && !digging) { to.x += THREE.MathUtils.clamp((px.x - m.x) / innerHeight, -0.1, 0.1) * 0.12; } if (digging) { to.x += Math.sin(g * 0.13) * 0.006; } tip.lerp(to, K(14)); quat.slerp(steep, K(9)); }
      pose(); if (pv.visible) { pv.scale.setScalar(Math.cbrt(Math.max(4, g) / SCOOP_G)); ride(g); }
      if (out && !down && tip.y < mouth.y + 0.03 && Math.abs(tip.x - center.x) < 0.10 && Math.abs(tip.z - center.z) < 0.07) { off(); res(); }
    });
  });
  loop.stop(0.1); h.remove(); g = Math.round(g); const near = g > 140 && g < 160;
  s.state.dough = { V: (g / PASTE_DENSITY) * 1e-6, color: PASTE }; await v.ops([{ op: 'regather', c: [SHALF, 0, SHALF], lump: 0.0016 }]);
  // tip the blade and it lets go, all at once
  const f0 = pv.position.clone(), q0 = quat.clone(), p0 = tip.clone(), tipped = q(-0.95), land = base.clone().add(new V3(THREE.MathUtils.clamp(tip.x - base.x, -0.02, 0.02), 0, THREE.MathUtils.clamp(tip.z - base.z, -0.015, 0.02))), sc = pv.scale.x;
  await tween(0.32, (e) => { quat.slerpQuaternions(q0, tipped, Math.min(1, e * 1.5)); tip.copy(p0).y += Math.min(1, e * 1.5) * 0.022; pose(); pv.position.lerpVectors(f0, land, e * e); }, ease.linear);
  pv.position.copy(land); s.audio.play('knead', { vol: 0.75, rate: 0.7 }); s.rig.shake(0.004);
  if (near) { const c = s.ov.project(land); s.ov.word('nice', c.x, c.y - innerHeight * 0.16, 84); s.ov.burst(c.x, c.y, 'star', 6, 120); }
  tween(0.6, (e, t) => { const w = Math.sin(t * Math.PI * 2.4) * Math.exp(-t * 4.2) * 0.26; pv.scale.set(sc * (1 + w * 0.55), sc * (1 - w), sc * (1 + w * 0.55)); }, ease.linear).then(() => v.create(lump(g))).then(() => { pasteLook(v); pv.scale.set(1, 1, 1); s.audio.play('wood_tap', { vol: 0.2, rate: 1.6 }); });
  await arc(spat, home, { dur: 0.75, height: 0.08, squash: 0.02 });
  tween(0.3, (e) => pv.position.lerpVectors(land, base, e));
  s.say('Cold and stiff. Knead it and it goes silky.', '冷たくてかたい。こねるとなめらかになるよ');
  await wait(0.35);
}

// ------------------------------------------------------------------ divide
/** A piece of paste, hidden until it is torn off. */
async function makePiece(s, g = PIECE_G, seed = 1, kind = 'seal') {
  const ck = new DoughVolume([PN, kind === 'penguin' ? CNY : PNY, PN], PH);
  const holder = new THREE.Group();
  holder.visible = false;
  s.k.scene.add(holder);
  holder.add(ck.group);
  ck.group.position.set(-PHALF, 0, -PHALF);
  const r = ballR(g);
  await ck.create([...[1, 2, 3].map((n) => ({ op: 'tint', color: kind === 'penguin' ? GREY : PASTE, t: 1, seed: n * 7 })), { op: 'ball', c: [PHALF, r * 0.62, PHALF], r: [r * 1.05, r * 0.66, r], color: kind === 'penguin' ? GREY : s.state.dough?.color || PASTE, lump: 0.0012, k: 0, flatBottom: 0.0005, seed }]);
  pasteLook(ck);
  return { vol: ck, holder, shape: kind, weight: g };
}
/** Off to its place on the tray. */
async function trayUp(s, cookie, slot) {
  const { holder } = cookie, tray = s.k.p.Tray;
  slot.used = true;
  const tq = tray.getWorldQuaternion(new THREE.Quaternion()).multiply(yaw((Math.random() - 0.5) * 30));
  await arc(holder, () => ({ pos: tray.localToWorld(slot.local.clone()), quat: tq }), { dur: 0.55, height: 0.07, squash: 0.14 });
  tray.attach(holder);
  s.audio.play('knead', { vol: 0.25, rate: 1.6 });
}

const SLOTS = [3, 4, 5];   // the middle row of the tray
const CHICK_SLOTS = [6, 7, 8];

export async function phaseDivide(s) {
  const k = s.k, v = s.sheet;
  await trayToTable(s);
  const { center } = boardFrame(s), tc = k.p.Tray.getWorldPosition(new V3());
  const slots = traySlots(s);
  s.ov.keepClear(SLOTS.map((i) => () => k.p.Tray.localToWorld(slots[i].local.clone())));
  const work = k.frame(center.clone().lerp(tc, 0.30).add(new V3(0, 0, 0.062)), { back: 0.27, up: 0.36, fov: 40 }), pv = s.sheetPivot;
  await s.view(work, { duration: 1.2 });
  s.say('Tear off three pieces. Twenty-five grams each, roughly.', '3つにちぎって。ひとつ25gくらい');
  const meter = new Meter(s.ov, { icon: 'i_scale', beads: PIECES + CHICKS, cap: `${PIECE_G} g` }), flying = [];
  const edge = (dx) => () => pv.position.clone().add(new V3(0.03 + dx, 0.028, 0.004));
  let h = s.hint('pinch and pull', 'つまんでひっぱる', edge(0), { offset: [-40, -84] }), gp = s.ov.gesture('drag-right', { anchor: edge(0.035), size: 52 });
  const off = () => { h?.remove(); gp?.remove(); h = gp = null; };
  // one after another off the same lump: it stretches, it tears, you set it down on the tray
  const tear = async (i, slot, r, g, seed, kind) => {
    const c = await tearOff(s, { r, make: () => makePiece(s, g, seed, kind), first: off });
    s.state.cookies.push(c); meter.count(i + 1); meter.bump(); flying.push(carry(s, c.holder).then(() => trayUp(s, c, slot))); return c;
  };
  for (let i = 0; i < PIECES; i++) { await tear(i, slots[SLOTS[i]], 0.0165, PIECE_G, i * 13 + 5, 'seal'); if (i === 0) s.say('Like that. See it stretch before it lets go?', 'そう。ちぎれる前にのびるでしょ'); }
  await Promise.all(flying);
  // black sesame through the rest: a dab, then rub it about until the streaks are gone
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
  s.game.hands?.use('off');
  await s.view(k.frame(pv.position.clone().add(new V3(0.012, 0.006, 0.012)), { back: 0.175, up: 0.215, fov: 38 }), { duration: 0.9 });
  s.say('Rub it through. Streaky is fine. Then it is not.', 'まぜこんで。しましまが消えるまで');
  const on = () => pv.position.clone().add(new V3(0, 0.024, 0)); h = s.hint('hold and rub', '押しながらまぜる', on, { offset: [96, -60] }); gp = s.ov.gesture('circle', { anchor: on, size: 52 });
  await workIn(s, v, pv, { color: GREY, R: 0.027, need: 0.85, seed: 3, first: off });
  s.game.hands?.use();
  await s.view(work, { duration: 0.9 });
  s.say('Penguin grey. Three little pieces.', 'ペンギン色。小さく3つ');
  for (let i = 0; i < CHICKS; i++) await tear(PIECES + i, slots[CHICK_SLOTS[i]], 0.0148, CHICK_G, i * 11 + 60, 'penguin');
  await Promise.all(flying);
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

function sealParts(c, { muzzle = 0 } = {}) {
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
    const m = Math.min(1.25, +muzzle), z = 0.62 + 0.38 * m; ps.push(part(P((11.4 + 2.6 * m) * w.len, sx * 1.8 * z, 13.7 * w.h), f.clone().applyAxisAngle(UP, sx * 0.3), [1.9 * z, 1.7 * z, 1.95 * z], 1.1));
  }
  return { op: 'morph', parts: ps, base: [o.x, 0, o.z], floor: 0.0004, lump: 0.00018, seed: w.seed };
}
const morphTo = (c, opts, t) => c.vol.ops([{ ...(c.shape === 'penguin' ? chickParts(c, opts) : sealParts(c, opts)), t }]);

/** a penguin chick's form: a low pear with a round head sunk into its shoulders. Everything on it is measured from here */
const chickP = (c, a, b, y) => {
  const f = c.face || new V3(0, 0, 1), l = new V3().crossVectors(UP, f).normalize(), q = MM * c.var.s;
  return c.base.clone().addScaledVector(f, a * q).addScaledVector(l, b * q).setY(y * q);
};
function chickParts(c, { muzzle = 0 } = {}) {
  const f = c.face || new V3(0, 0, 1), q = c.var.s;
  const part = (a, y, r, k) => ({ c: chickP(c, a, 0, y).toArray(), r: r.map((x) => x * MM * q), ax: axes(f), k: k * MM });
  return { op: 'morph', keep: false, parts: [part(0, 11.6, [12.3, 11.7, 12.7], 0), part(0, 4.2, [10.4, 4.2, 10.8], 3), part(1.6, 12.4, [11.4, 9, 10.4], 4), part(0.9, 25.6, [7.8, 7.3, 8.0], 5), ...(muzzle > 0.05 ? [part(6.4 + 2.4 * muzzle, 24.4, [2.2, 1.0, 1.4], 1.6)] : [])],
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
  const h = c.holder, y0 = h.position.y, q0 = h.quaternion.clone(); unroll(c, PHALF);
  s.audio.play('knead', { vol: 0.35, rate: 1.55 });
  const lift = tween(0.7, (e) => {
    h.position.y = y0 + Math.sin(e * Math.PI) * 0.03;
    h.quaternion.copy(q0).multiply(new THREE.Quaternion().setFromAxisAngle(UP, Math.sin(e * Math.PI) * 1.3));
  }, ease.inOut);
  await c.vol.ops([{ op: 'regather', c: [PHALF, 0, PHALF], lump: 0.0002 }]);
  own(c, rng);
  await morphTo(c, {}, 0.55);
  await lift;
  h.position.y = y0; h.quaternion.copy(q0);
  s.audio.play('squeeze', { vol: 0.22, rate: 1.7 });
  await morphTo(c, {}, 1);
  c.domed = true; c.busy = false;
}
/** No two alike: its own height, length and tilt of the wing. */
const own = (c, rng = Math.random) => { c.base = new V3(PHALF, 0, PHALF); c.var = { h: 0.96 + rng() * 0.07, len: 0.97 + rng() * 0.07, seed: rng() * 50, s: 1.0 + rng() * 0.05, wing: rng() * 0.25 }; };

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

/** Pinch a little muzzle at the front: that side becomes the face. from: how far it is out already. */
async function pinchMuzzle(s, c, face, size = 1) {
  c.busy = true;
  if (face) c.face = face.clone().setY(0).normalize();
  if (!s.skipping) s.audio.play('squeeze', { vol: 0.18, rate: 2.1 });
  await morphTo(c, { muzzle: size }, 0.6); await morphTo(c, { muzzle: size }, 1);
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

const toWorldDir = (c, d) => d.clone().applyQuaternion(c.vol.mesh.getWorldQuaternion(new THREE.Quaternion())).setY(0).normalize();

export async function phaseSealShape(s) {
  const k = s.k, tray = k.p.Tray, cs = s.state.cookies;
  s.game.hands?.use('off');
  await s.view(onPieces(s), { duration: 1.3 });
  s.game.engine.focus(0.36, 0.12, 1.2);
  s.say('Roll them round under your palm. Smooth, no cracks.', 'てのひらで、まんまるに');
  const meshes = () => cs.map((c) => c.vol.mesh);
  const of = (m) => cs.find((c) => c.vol.mesh === m);
  const above = (c) => () => c.holder.getWorldPosition(new V3()).add(new V3(0, 0.032, 0));
  const over = () => cs[0].holder.getWorldPosition(new V3()).add(new V3(0, 0.014, 0));
  let h = s.hint('hold and go round', '押しながらくるくる', over, { offset: [70, -56] }), g = s.ov.gesture('circle', { anchor: over, size: 36 });
  let hFace = null, finished = false, pinch = null; const meter = new Meter(s.ov, { icon: 'dish_seal', beads: cs.length }); let made = -1;
  const rubOff = rubbing(s, cs, { half: PHALF, first: () => { h.remove(); g.remove(); h = g = null; }, settle: async (c) => { own(c); await morphTo(c, {}, 0.6); await morphTo(c, {}, 1); },
    done: (c) => { if (!hFace && !cs.some((q) => q.muzzled)) hFace = s.hint('pull out a muzzle', 'ひっぱって口もと', above(c), { offset: [30, -52], life: 9 }); } });
  // wherever you pinch becomes the front, and the further you pull the more nose it has
  const offIn = s.input.on((t) => {
    if (t === 'down') {
      const hit = rayHit(s, meshes()), c = hit && of(hit.object); if (!c || c.busy || !c.domed || c.muzzled) return;
      const f = toLocal(c.vol, hit.point).sub(c.base).setY(0); c.busy = true; c.face = (f.lengthSq() > 1e-8 ? f : new V3(0, 0, 1)).normalize(); hFace?.remove(); hFace = null; s.audio.play('squeeze', { vol: 0.18, rate: 1.9 });
      const w = toWorldDir(c, c.face); pinch = { c, w, at: hit.point.clone(), m: 0, sent: 0, t: 0 };
    }
    if (t === 'up' && pinch) {
      const { c, m } = pinch; pinch = null; squash(c.holder, 0.14, 0.45);
      pinchMuzzle(s, c, null, m < 0.35 ? 0.9 : Math.max(0.75, m)).then(() => {
        const first = c.shape === 'penguin' ? 'toldP' : 'told';
        if (!s.state[first]) { s.state[first] = true; if (first === 'told') s.say('There. A seal. Do the others.', 'あざらしだ。ほかのもね'); else s.say('Cap, face, beak, flippers. It is judging you already.', 'ぼうし、かお、くちばし、はね。もう見られてる'); }
      });
    }
  });
  const pull = s.game.engine.add((dt) => {
    if (!pinch) return; const { c, w, at } = pinch, p = s.input.planeHit(UP, at); pinch.t += dt;
    const want = THREE.MathUtils.clamp(Math.max(p ? p.sub(at).setY(0).dot(w) / 0.012 : 0, pinch.t * 0.7 > 0.8 ? 0.8 : pinch.t * 0.7), 0, 1.25); pinch.m += (want - pinch.m) * (1 - Math.exp(-dt * 14));
    c.holder.scale.set(1 - 0.03 * pinch.m, 1 + 0.03 * pinch.m, 1 - 0.03 * pinch.m);
    if (!c.vol.busy && Math.abs(pinch.m - pinch.sent) > 0.06) { pinch.sent = pinch.m; morphTo(c, { muzzle: pinch.m }, 0.75); }
  });
  const trayOff = k.clickable(tray.parts.Tray || tray, { label: 'shape the rest', jp: '残りもまとめて', lift: 0, behind: () => s.state.cookies.map((c) => c.vol.mesh), onClick: () => { if (cs.some((c) => c.muzzled)) finished = true; } });
  await new Promise((res) => {
    const poll = s.game.engine.add(() => {
      const n = cs.filter((c) => c.muzzled).length; if (n !== made) { made = n; meter.count(n); if (n) { const c = cs.filter((q) => q.muzzled).pop(), q = s.ov.project(c.holder.getWorldPosition(new V3())); s.ov.burst(q.x, q.y, 'star', 5, 70); } }
      if (finished || (cs.length && cs.every((c) => c.muzzled && !c.busy))) { poll(); res(); }
    });
  });
  offIn(); rubOff(); pull(); trayOff(); h?.remove(); g?.remove(); hFace?.remove(); meter.count(cs.length); meter.remove(); s.game.hands?.use();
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
