import * as THREE from 'three';
import { SkillDial, Meter } from '../ui/qte.js';
import { DoughVolume } from '../food/dough.js';
import { boardFrame, rayHit, squash } from './board.js';
import { tween, wait, arc, ease } from './motion.js';
import { yaw, TABLE_Y } from './kitchen.js';
import { stir, pourInto, bowlView, scaleOn } from './prep.js';
import { B } from '../core/assets.js';

/**
 * Lemon seal cheesecake (レモンのあざらしチーズケーキ). A lemon is halved the long way, the flesh is scooped out
 * with a spoon (it goes into the bowl as juice), cream cheese and sugar are beaten smooth with it and poured into the
 * two peel cups. Three hours in the fridge, then a face: chocolate bead eyes, a black-sesame muzzle and brows,
 * two dabs of filling for paws.
 *
 * Each cup carries one volume on the voxel lattice of the cup's baked hollow (lemon_cavity.bin): the flesh, and
 * later the cheesecake, fill exactly the space inside the pith, so scooping and pouring follow the real cup.
 */
const V3 = THREE.Vector3;
const UP = new V3(0, 1, 0);
const CAKE = [250, 242, 212];             // cream cheese, sugar, lemon juice: butter ivory
const CHEESE = [246, 242, 230];
const PULP = [238, 204, 84];
const EXTRA = 16;                          // voxels above the hollow's grid: room for the face
const INK = { choc: [4, 3, 3, 255], goma: [108, 117, 122, 255], cream: [248, 240, 210, 255] };
const MAT = { choc: 1, goma: 2, cream: 2 };

const grid = (s) => s.k.kit.lemonGrid;
const cupLevel = (G, inset = 0) => G.cut - G.origin[1] - inset;           // the cut plane in volume-local y
const axisOf = (G) => [G.cut - G.origin[1], -G.origin[2]];

/** Flesh up to just under the cut: juice sacs in segments, the core and the segment walls white. */
const fleshOp = (G) => ({ op: 'fill', level: cupLevel(G, 0.0003), grow: 0.0008, color: PULP, pattern: 'lemon', axis: axisOf(G), n: 10, k: 0.0006,
  cx: -G.origin[0], hx: (G.dims[0] - 1) * G.h / 2 - 0.002, hr: (G.dims[2] - 1) * G.h / 2 - 0.003 });

function fleshLook(v, G) {
  const u = v.material.userData.uniforms, f = fleshOp(G);
  u.uSpecks.value = 0; u.uWet.value = 0.6; u.uGloss.value = 0.07; u.uGrain.value = 0.3; u.uPores.value = 0; u.uSubK.value = 1.3;
  u.uLemon.value = 1; u.uLemonAx.value.set(f.axis[0], f.axis[1], f.cx, f.hx); u.uLemonR.value = f.hr;
  v.material.sheen = 0;
}

function cakeLook(v, set) {
  const u = v.material.userData.uniforms;
  u.uLemon.value = 0;
  u.uSpecks.value = 0; u.uWet.value = set ? 0.3 : 0.85; u.uGloss.value = set ? 0.06 : 0.4; u.uGrain.value = set ? 0.1 : 0.04; u.uPores.value = 0; u.uSubK.value = 2.4;
  v.material.sheen = set ? 0.45 : 0.2; v.material.sheenRoughness = 0.5;
}

/** A half-lemon cup with its own volume, aligned to the baked hollow. */
async function makeCup(s, flesh = true) {
  const G = grid(s), cup = s.k.kit.make('LemonCup');
  s.k.scene.add(cup);
  const v = new DoughVolume([G.dims[0], G.dims[1] + EXTRA, G.dims[2]], G.h);
  v.group.position.set(...G.origin);
  cup.body.add(v.group);
  await v.create([{ op: 'setGrid', dims: G.dims, data: G.data, unit: G.unit },
    flesh ? fleshOp(G) : { op: 'fill', empty: true }]);
  if (flesh) fleshLook(v, G); else cakeLook(v, true);
  return { cup, vol: v };
}

// ------------------------------------------------------------------ halve
export async function phaseHalve(s) {
  const k = s.k, lemon = k.p.Lemon, knife = k.p.Knife, G = grid(s);
  const { center } = boardFrame(s);
  const at = center.clone().add(new V3(0.05, 0, 0.01));
  // see the lemon where it waits and the board it is going to
  const lp = lemon.getWorldPosition(new V3());
  await s.view(k.frame(at.clone().lerp(lp, 0.45).add(new V3(0, 0.02, 0)), { back: 0.42, up: 0.46, fov: 40 }), { duration: 1.3 });
  s.say('Lemon first. Halve it the long way. Two little boats.', 'まずレモン。たてに半分。小舟をふたつ');
  let h = s.hint('lemon', 'レモン', () => lemon.getWorldPosition(new V3()).add(new V3(0, 0.07, 0)), { circle: 40 });
  await s.click(lemon, 'lemon', 'レモン');
  h.remove();
  const halves = Promise.all([makeCup(s), makeCup(s)]);               // the flesh is built while you line up the knife
  await arc(lemon, { pos: at, quat: yaw(0) }, { dur: 0.8, height: 0.08, squash: 0.03 });
  k.scene.attach(lemon);
  s.audio.play('wood_tap', { vol: 0.3, rate: 1.5 });
  s.view(k.frame(at.clone().add(new V3(0, 0.03, 0)), { back: 0.3, up: 0.3, fov: 36 }), { duration: 1.0 });
  const H = 2 * (G.cut + 0.0052);                                      // the whole lemon's height (the cup lost a sliver)
  // the knife comes over, edge down, along the lemon
  const home = { pos: knife.position.clone(), quat: knife.quaternion.clone(), parent: knife.parent };
  knife.body.quaternion.identity(); knife.body.position.set(0, 0, 0);
  const top = at.y + H + 0.004;
  let slide = 0, depth = 0;
  const kpose = () => ({ pos: new V3(at.x + slide, top - depth * (H + 0.004), at.z), quat: yaw(180) });          // handle to your right
  await arc(knife, kpose, { dur: 0.9, height: 0.08, squash: 0 });
  k.scene.attach(knife); s.game.hands?.keep(knife, 'Knife'); s.game.hands?.keep(lemon, 'Steady');
  s.audio.play('butter_knife', { vol: 0.25, rate: 1.3 });
  // a pencil line along the top shows where it goes
  const guide = dashedLine(new V3(at.x - 0.05, top - 0.0035, at.z), new V3(at.x + 0.05, top - 0.0035, at.z));
  k.scene.add(guide);
  h = s.hint('hold and saw back and forth', '押したまま前後に動かして切る', () => new V3(at.x + 0.06, top + 0.01, at.z), { offset: [16, -30] });
  const g = s.ov.gesture('tap', { anchor: () => knife.getWorldPosition(new V3()).add(new V3(0, 0.02, 0)), size: 36 });
  let lastX = null, lastDir = 0, strokes = 0, leg = 0, combo = 0; const meter = new Meter(s.ov, { icon: 'i_lemon' });
  await new Promise((res) => {
    const off = s.game.engine.add((dt) => {
      const p = s.input.planeHit(new V3(0, 0, 1), at);
      if (s.input.down && p) {
        const x = THREE.MathUtils.clamp(p.x - at.x, -0.012, 0.06);
        if (lastX !== null) {
          const dx = x - lastX;
          // sawing cuts; pushing straight down through the peel helps a little too
          depth = Math.min(1, depth + Math.abs(dx) * 3.4 + Math.max(0, (top - p.y) - depth * H) * dt * 2);
          const dir = Math.sign(dx);
          if (dir && dir !== lastDir && Math.abs(dx) > 0.0004) {
            if (strokes) { combo = leg > 0.02 ? combo + 1 : 0; meter.combo(combo); if (combo) meter.bump(); } leg = 0;      // long, even strokes keep the streak
            lastDir = dir; strokes++;
            if (strokes === 2) { h.remove(); guide.visible = false; }
            s.audio.play('butter_knife', { vol: 0.35 + depth * 0.25, rate: 0.95 + Math.random() * 0.2 });
            if (strokes % 2 === 0) squash(lemon, 0.03, 0.25);
          }
        }
        if (lastX !== null) leg += Math.abs(x - lastX); lastX = x; meter.set(depth);
        slide += (x - slide) * (1 - Math.exp(-dt * 18));
        g.remove();
      } else lastX = null;
      const kp = kpose(); knife.position.copy(kp.pos);
      if (depth >= 1) { off(); res(); }
    });
  });
  h.remove(); guide.removeFromParent(); guide.geometry.dispose();
  meter.set(1); meter.remove(); { const c = s.ov.project(at); s.ov.word(combo >= 5 ? 'perfect' : 'nice', c.x, c.y - innerHeight * 0.22); s.ov.burst(c.x, c.y, 'star', 8, 150); }
  // through: two halves fall open, cut faces up
  s.game.hands?.drop(knife); s.game.hands?.drop(lemon);
  const [A, Bc] = await halves;
  s.audio.play('squeeze', { vol: 0.55, rate: 1.1 });
  s.audio.play('wood_tap', { vol: 0.3, rate: 1.2 });
  lemon.visible = false;
  const cy = at.y + H / 2;
  const qa = new THREE.Quaternion().setFromAxisAngle(new V3(1, 0, 0), Math.PI / 2), qb = new THREE.Quaternion().setFromAxisAngle(new V3(1, 0, 0), -Math.PI / 2);
  A.cup.position.set(at.x, cy, at.z - G.cut); A.cup.quaternion.copy(qa);
  Bc.cup.position.set(at.x, cy, at.z + G.cut); Bc.cup.quaternion.copy(qb);
  s.state.cups = [A, Bc];
  arc(knife, { pos: new V3(at.x + 0.02, top + 0.03, at.z - 0.12), quat: yaw(172) }, { dur: 0.6, height: 0.02, squash: 0 });
  await Promise.all([
    arc(A.cup, { pos: new V3(at.x, at.y, at.z - 0.042), quat: yaw(-3) }, { dur: 0.55, height: 0.012, squash: 0.05 }),
    arc(Bc.cup, { pos: new V3(at.x + 0.004, at.y, at.z + 0.042), quat: yaw(3) }, { dur: 0.6, height: 0.012, squash: 0.05 }),
  ]);
  s.audio.play('knead', { vol: 0.3, rate: 1.5 });
  // the knife goes back to the counter
  knife.body.quaternion.setFromAxisAngle(new V3(1, 0, 0), Math.PI / 2);
  arc(knife, { pos: home.pos.clone().applyMatrix4(home.parent.matrixWorld), quat: home.quat }, { dur: 0.9, height: 0.1, squash: 0 }).then(() => home.parent.attach(knife));
  s.state.cookies = s.state.cups.map((c) => ({ vol: c.vol, holder: c.cup, shape: 'lemon seal', face: new V3(0, 0, 1), container: 'LemonCup' }));
  s.say('Juicy. Good lemon. Now empty them.', 'みずみずしい。いいレモン。中身をくりぬいて');
}

/** A pencil-dash guide line just above a surface. */
function dashedLine(a, b, n = 14) {
  const pts = [];
  for (let i = 0; i < n; i++) { const t0 = i / n, t1 = (i + 0.55) / n; pts.push(a.clone().lerp(b, t0), a.clone().lerp(b, t1)); }
  const geo = new THREE.BufferGeometry().setFromPoints(pts);
  const line = new THREE.LineSegments(geo, new THREE.LineBasicMaterial({ color: 0x3a2e24, transparent: true, opacity: 0.7, depthTest: false }));
  line.renderOrder = 6;
  return line;
}

// ------------------------------------------------------------------ hollow
export async function phaseHollow(s) {
  const k = s.k, spoon = k.p.Spoon, cups = s.state.cups, bowl = s.bowl;
  const mid = cups[0].cup.getWorldPosition(new V3()).lerp(cups[1].cup.getWorldPosition(new V3()), 0.5);
  const bc = bowl.center();
  await s.view(k.frame(mid.clone().lerp(bc, 0.2).add(new V3(0, 0.02, 0.006)), { back: 0.2, up: 0.27, fov: 38 }), { duration: 1.3 });
  s.say('Scoop the flesh into the bowl. Keep the white pith, that is the cup.', '果肉をボウルへ。白いわたは残してね');
  const home = { pos: spoon.position.clone(), quat: spoon.quaternion.clone(), parent: spoon.parent };
  const info0 = await Promise.all(cups.map((c) => c.vol.info()));
  // spoon pose: bowl of the spoon at the point, its tip dipped into the flesh
  const tipPose = (p, dirA = 0, dig = 0) => {
    const q = yaw(THREE.MathUtils.radToDeg(dirA)).multiply(new THREE.Quaternion().setFromAxisAngle(new V3(0, 0, 1), -0.55 - dig * 0.5));
    return { pos: p.clone().add(new V3(0, 0.004, 0)), quat: q };
  };
  const rest = mid.clone().add(new V3(0.07, 0.05, 0));
  await arc(spoon, tipPose(rest, Math.PI * 0.9), { dur: 0.8, height: 0.08, squash: 0 });
  k.scene.attach(spoon); s.game.hands?.keep(spoon, 'Spoon');
  s.audio.play('ceramic_clink', { vol: 0.2, rate: 1.7 });
  let h = s.hint('hold and drag through the flesh', '押したまま果肉をすくう', () => cups[0].cup.getWorldPosition(new V3()).add(new V3(0, 0.05, 0)), { offset: [20, -40] });
  const meshes = () => cups.map((c) => c.vol.mesh);
  let hold = null, busy = false, left = [1, 1], finished = false, scoops = 0; const meter = new Meter(s.ov, { icon: 'i_spoon', cap: '0 / 2' });
  const offIn = s.input.on((t) => {
    if (busy) return;
    if (t === 'down') {
      const hit = rayHit(s, meshes());
      hold = hit ? { cup: cups.find((c) => c.vol.mesh === hit.object), last: null, carved: 0 } : null;
    }
    if (t === 'up' && hold) {
      const c = hold, n = c.carved;
      hold = null;
      if (n > 0) flick(c.cup.cup).catch((e) => { console.error(e); busy = false; });
    }
  });
  // each spoonful is flicked into the bowl
  const flick = async (cupObj) => {
    busy = true;
    scoops++;
    const lip = bowl.center().add(new V3(-0.02 + Math.random() * 0.04, 0.07, 0.02));
    await arc(spoon, tipPose(lip, Math.PI * 0.9, 0.2), { dur: 0.42, height: 0.05, squash: 0 });
    await tween(0.12, (e) => { spoon.quaternion.multiply(new THREE.Quaternion().setFromAxisAngle(new V3(0, 0, 1), -0.05 * e)); }, ease.in);
    s.audio.play('squeeze', { vol: 0.3, rate: 1.3 + Math.random() * 0.2 });
    const L = bowl.toLocal(lip);
    for (let q = 0; q < 3; q++) bowl.addLump('lemon', 2.4, PULP.map((c) => c * (0.92 + Math.random() * 0.12)), new V3(L.x + (Math.random() - 0.5) * 0.024, 0, L.z + (Math.random() - 0.5) * 0.024), { density: 1, lump: 0.0026, k: 0.0015, flat: 0.5 });
    const p = cupObj.getWorldPosition(new V3()).add(new V3(0, 0.05, 0));
    await arc(spoon, tipPose(p, Math.PI * 0.9), { dur: 0.38, height: 0.02, squash: 0 });
    busy = false;
    const inf = await Promise.all(cups.map((c) => c.vol.info()));
    left = inf.map((x, i) => x.volume / Math.max(1e-9, info0[i].volume));
    meter.set(left.reduce((a, x) => a + THREE.MathUtils.clamp((1 - x) / 0.68, 0, 1), 0) / left.length, `${left.filter((x) => x < 0.32).length} / 2`); meter.bump();
    if (scoops === 2) { h.remove(); h = null; }
    if (left.every((x) => x < 0.32)) finished = true;
    if (scoops === 6 && !finished) s.say('Scrape right to the walls. The pith stays.', 'かべまでこそげて。わたは残す');
  };
  const live = s.game.engine.add(() => {
    if (!hold || busy || !s.input.down) return;
    const hit = rayHit(s, [hold.cup.vol.mesh]);
    if (!hit) return;
    const v = hold.cup.vol;
    const L = v.toLocal(hit.point);
    const n = hit.face ? hit.face.normal.clone() : UP.clone();
    const dirA = Math.PI * 0.9 + (hold.last ? 0.4 * Math.sin(Math.atan2(-(L.z - hold.last.z), L.x - hold.last.x) - Math.PI * 0.9) : 0);   // the wrist turns with the stroke; the handle stays yours
    const sp = tipPose(hit.point, dirA, 0.5);
    spoon.position.lerp(sp.pos, 0.5); spoon.quaternion.slerp(sp.quat, 0.5);
    if (hold.last && L.distanceTo(hold.last) < 0.0015) return;
    if (v.busy) return;
    const r = 0.0062;
    const a = (hold.last || L).clone().addScaledVector(n, -r * 0.45), b = L.clone().addScaledVector(n, -r * 0.45);
    v.ops([{ op: 'carve', a: a.toArray(), b: b.toArray(), r, k: 0.0012 }]);
    if (hold.carved % 3 === 0) s.audio.play('squeeze', { vol: 0.16, rate: 1.5 + Math.random() * 0.3 });
    hold.last = L; hold.carved++;
  });
  // after enough, you can call it done; scraping clean finishes the last bits
  const doneOff = k.clickable(k.p.Board, { label: 'scrape the rest', jp: 'のこりをこそげる', lift: 0, enabled: () => !hold && !busy && left.every((x) => x < 0.6), onClick: () => { if (left.every((x) => x < 0.6)) finished = true; } });
  await new Promise((res) => { const poll = s.game.engine.add(() => { if (finished && !busy) { poll(); res(); } }); });
  offIn(); live(); doneOff(); h?.remove(); s.game.hands?.drop(spoon); meter.set(1, '2 / 2'); meter.remove();
  s.audio.play('squeeze', { vol: 0.4, rate: 0.9 });
  await Promise.all(cups.map((c) => c.vol.ops([{ op: 'fill', empty: true }])));
  s.state.lemonJuice = scoops;
  await arc(spoon, { pos: home.pos.clone().applyMatrix4(home.parent.matrixWorld), quat: home.quat }, { dur: 0.8, height: 0.08, squash: 0 });
  home.parent.attach(spoon);
  s.say('Clean little cups. The juice is in the bowl for the filling.', 'きれいなカップ。果汁はフィリングに使うよ');
}

// ------------------------------------------------------------------ mix
export async function phaseLemonMix(s) {
  const k = s.k, box = k.p.CreamCheese;
  await s.view(bowlView(s), { duration: 1.4 });
  await scaleOn(s);
  s.say('Cream cheese. The whole block, soft from the fridge door.', 'クリームチーズ。ひと箱ぜんぶ');
  let h = s.hint('cream cheese', 'クリームチーズ', () => box.getWorldPosition(new V3()).add(new V3(0, 0.04, 0)), { circle: 34 });
  await s.click(box, 'cream cheese', 'クリームチーズ');
  h.remove();
  // unwrap: the foil opens out flat under the block
  s.audio.play('paper_bag', { vol: 0.45, rate: 1.5 });
  const wrap = box.parts.CreamCheese_Wrap, foil = box.parts.CreamCheese_Foil, block = box.parts.CreamCheese_Block;
  if (wrap) {
    await tween(0.3, (e) => wrap.scale.set(1 + e * 0.08, 1 - e * 0.5, 1 + e * 0.12), ease.in);
    wrap.visible = false;
  }
  if (foil) { foil.visible = true; foil.scale.set(0.6, 1, 0.6); tween(0.35, (e) => foil.scale.set(0.6 + 0.4 * e, 1, 0.6 + 0.4 * e), ease.back); }
  s.audio.play('paper_bag', { vol: 0.3, rate: 1.9 });
  await wait(0.3);
  const C = s.bowl.center();
  if (block) {
    await arc(block, { pos: C.clone().add(new V3(0, 0.1, 0.01)), quat: yaw(30) }, { dur: 0.8, height: 0.06, squash: 0 });
    await tween(0.35, (e) => { block.position.y -= e * e * 0.02; block.rotation.z += 0.05; }, ease.in);
    block.visible = false;
  }
  s.audio.play('knead', { vol: 0.55, rate: 0.85 });
  await s.bowl.addLump('cheese', 100, CHEESE, new V3(0.105, 0, 0.1), { density: 1.05, lump: 0.0011, k: 0.002, flat: 0.62 });
  await wait(0.3);
  s.say('Twenty grams of sugar.', '砂糖20g');
  h = s.hint('sugar', '砂糖', () => k.world('Sugar'), { circle: 34 });
  await s.click(k.p.Sugar, 'sugar', '砂糖');
  h.remove();
  s.state.sugar = await pourInto(s, 'Sugar', 20, { kind: 'sugar' });
  s.say('Beat it smooth. No lumps, or the face goes bumpy.', 'なめらかに。だまがあると顔がでこぼこに');
  await stir(s, 'Spatula', { frames: 'lemon', travel: 1.5, mix: 0.36, toward: CAKE, towardK: 0.08, r: 0.022, flow: 0.34, sound: 'spoon', hintText: 'hold and beat', hintJp: '押したまま混ぜる' });
  await s.bowl.ops([{ op: 'tint', color: CAKE, t: 0.92, seed: 5 }]);
  s.bowl.level(0.1, 7);
  s.say('Silky. Taste it. No? Fine, I will.', 'なめらか。味見する？ じゃあ私が');
  s.game.profile.stat('creamed');
}

// ------------------------------------------------------------------ fill
/** A ribbon of batter falling from the bowl's lip: a tapered lathe that thins as it falls, rippling as it pours. */
/** A falling ribbon of liquid, one unit tall (scale y = drop height): batter, cream, water. */
export function batterStream(rgb = CAKE, r0 = 0.0034, matOpts = null) {
  const prof = [];
  for (let i = 0; i <= 16; i++) { const t = i / 16; prof.push(new THREE.Vector2(r0 * (1 - t * 0.5) + Math.sin(t * 9) * r0 * 0.06, -t)); }
  const geo = new THREE.LatheGeometry(prof, 14);
  const mat = new THREE.MeshPhysicalMaterial(matOpts || { color: new THREE.Color().setRGB(...rgb.map((c) => c / 255), THREE.SRGBColorSpace), roughness: 0.28, clearcoat: 0.5, clearcoatRoughness: 0.25, sheen: 0.3 });
  const u = { uT: { value: 0 } };
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uT = u.uT;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nuniform float uT;').replace('#include <begin_vertex>', `#include <begin_vertex>
      float rip = 1.0 + 0.16 * sin(position.y * 60.0 + uT * 18.0) + 0.08 * sin(position.y * 23.0 - uT * 11.0);
      transformed.xz *= rip;`);
  };
  const m = new THREE.Mesh(geo, mat);
  m.userData.u = u;
  m.castShadow = true;
  return m;
}

/** What joins the puddle in a tipped bowl to the stream at its lip: a tongue of batter up the wall, narrowing to the pour.
 *  `reach` 0..1 is how far up the wall it has run. */
export function batterTongue(s, rgb = CAKE, w0 = 0.034, w1 = 0.0062) {
  const N = 26, M = 10, pos = [], idx = [], wall = (y) => 0.0465 + 0.0565 * Math.sqrt(Math.max(0, 1 - ((0.0814 - y) / 0.0814) ** 2));
  for (let i = 0; i <= N; i++) {
    const t = i / N, y = 0.0014 + 0.0804 * Math.pow(t, 1.5), R = wall(y), w = w1 + (w0 - w1) * Math.pow(1 - t, 1.6), dy = 0.0016 + 0.0026 * (1 - t);
    for (let j = 0; j <= M; j++) { const u = j / M * 2 - 1, a = u * w / R, th = dy * Math.sqrt(Math.max(0, 1 - u * u)) - 0.0004, ny = 1 - t * 0.75, nr = Math.sqrt(1 - ny * ny); const rr = R - th * nr; pos.push(rr * Math.cos(a), y + 0.0004 + th * ny, rr * Math.sin(a)); }
    if (i < N) for (let j = 0; j < M; j++) { const q = i * (M + 1) + j; idx.push(q, q + 1, q + M + 1, q + 1, q + M + 2, q + M + 1); }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
  const m = new THREE.Mesh(g, new THREE.MeshPhysicalMaterial({ color: new THREE.Color().setRGB(...rgb.map((c) => c / 255), THREE.SRGBColorSpace), roughness: 0.28, clearcoat: 0.5, clearcoatRoughness: 0.25, sheen: 0.3, side: THREE.DoubleSide }));
  m.receiveShadow = true; m.visible = false; s.k.p.Bowl.add(m); let k = 0;
  return { reach(to, dt) { k += (to - k) * (1 - Math.exp(-dt * (to > k ? 7 : 3))); m.visible = k > 0.03; g.setDrawRange(0, Math.floor(N * Math.min(1, k * 1.04)) * M * 6); return k; }, remove() { m.removeFromParent(); g.dispose(); m.material.dispose(); } };
}

/** A drop too much: it runs over the brim and down the outside of the cup, and hangs there. a: the angle it goes over at */
function runDown(s, cup, a) {
  const rc = new THREE.Raycaster(), G = grid(s), pts = [], meshes = []; cup.updateWorldMatrix(true, true); cup.body.traverse((o) => { if (o.isMesh && !o.userData.dough && o.visible) meshes.push(o); });
  const dir = new V3(Math.cos(a), 0, Math.sin(a)), end = 0.3 + Math.random() * 0.35;
  for (let i = 0; i <= 12; i++) {
    const y = G.cut * (1.0 - (1 - end) * i / 12) - 0.0012, o = cup.localToWorld(dir.clone().multiplyScalar(0.09).setY(y)), t = cup.localToWorld(new V3(0, y, 0)).sub(o).normalize(); rc.set(o, t);
    const h = rc.intersectObjects(meshes, false)[0]; if (h) pts.push(cup.worldToLocal(h.point.clone()).addScaledVector(dir, 0.0002));
  }
  if (pts.length < 6) return;
  pts.unshift(pts[0].clone().addScaledVector(dir, -0.0035).setY(G.cut + 0.0006));
  const cv = new THREE.CatmullRomCurve3(pts), mat = new THREE.MeshPhysicalMaterial({ color: new THREE.Color().setRGB(...CAKE.map((x) => x / 255), THREE.SRGBColorSpace), roughness: 0.28, clearcoat: 0.5, clearcoatRoughness: 0.25 });
  const tube = new THREE.Mesh(new THREE.TubeGeometry(cv, 40, 0.0014, 8), mat), bead = new THREE.Mesh(new THREE.SphereGeometry(1, 16, 12), mat), n = tube.geometry.index.count, p = new V3();
  for (const m of [tube, bead]) { m.castShadow = true; cup.body.add(m); }
  tween(1.5, (e) => { cv.getPointAt(Math.max(0.02, e), p); bead.position.copy(p); bead.scale.set(0.0021, 0.0027, 0.0021); tube.geometry.setDrawRange(0, Math.floor(n * e / 6) * 6); }, ease.out);
}

export async function phaseFill(s) {
  const k = s.k, bowlObj = k.p.Bowl, cups = s.state.cups, G = grid(s);
  const mid = cups[0].cup.getWorldPosition(new V3()).lerp(cups[1].cup.getWorldPosition(new V3()), 0.5);
  const see = (p) => s.view(k.frame(p.clone().add(new V3(0.004, 0.012, -0.012)), { back: 0.2, up: 0.27, fov: 38 }), { duration: 1.2 });
  await see(cups[0].cup.getWorldPosition(new V3()));
  s.say('Pour it in. Up to the rim, not over it.', 'ふちまで流して。こぼさないで');
  const home = { pos: bowlObj.position.clone(), quat: bowlObj.quaternion.clone(), parent: bowlObj.parent };
  const stream = batterStream(CAKE, 0.0046), tongue = batterTongue(s);
  stream.visible = false;
  k.scene.add(stream);
  const full = cupLevel(G, FILL_INSET), most = cupLevel(G, 0.0004);         // the brim itself: past it, it runs down the peel
  const bottom = 0.002, g0 = s.bowl.grams, U = (l) => (l - bottom) / (full - bottom), top = U(most);
  for (let i = 0; i < cups.length; i++) {
    const c = cups[i];
    cakeLook(c.vol, false);
    const target = c.cup.localToWorld(new V3(0, G.cut, 0));
    // lip at +x of the bowl, tipped toward the cup from behind it
    const lipL = new V3(0.1, 0.081, 0);
    const pose = (tilt) => {
      const q = yaw(-90).multiply(new THREE.Quaternion().setFromAxisAngle(new V3(0, 0, 1), -tilt));
      const lipW = lipL.clone().applyQuaternion(q);
      return { pos: target.clone().add(new V3(0, 0.062, -0.006)).sub(lipW), quat: q };
    };
    if (i) see(c.cup.getWorldPosition(new V3()));
    await arc(bowlObj, pose(0.55), { dur: 1.0, height: 0.1, squash: 0 });
    k.scene.attach(bowlObj);
    const h = s.hint('hold, stop at the rim', '押して、ふちで止める', () => target.clone().add(new V3(0.035, 0.0, 0.012)), { offset: [30, 0] });
    // it is your hand that stops: a drop too much and it runs down the peel
    let level = c.level ?? bottom, want = level, tilt = 0.55, pouring = 0, spilt = 0, runs = 0; const dial = new SkillDial(s.ov, s.game.engine, { anchor: () => target, art: 'i_lemon', max: top + 0.06, zones: [['good', 0.88, 1.07], ['best', 0.95, 1.035], ['bad', 1.07, top + 0.06]], read: `${i + 1} / ${cups.length}`, gap: 410 });
    const loop = s.audio.loop('spoon_stir', { vol: 0, bus: 'sfx', fadeIn: 0.05 });
    await new Promise((res) => {
      const off = s.game.engine.add((dt) => {
        const on = s.input.down && spilt < 0.9; dial.set(U(want));
        pouring += ((on ? 1 : 0) - pouring) * (1 - Math.exp(-dt * (on ? 7 : 11)));
        tilt += ((on ? 0.98 : 0.55) - tilt) * (1 - Math.exp(-dt * 6));
        const p = pose(tilt); bowlObj.position.copy(p.pos); bowlObj.quaternion.copy(p.quat);
        loop.set(pouring * 0.4, 0.05); loop.setRate?.(0.8 + 0.55 * U(want));            // it sings higher as it fills
        const lipW = lipL.clone().applyQuaternion(p.quat).add(p.pos), run = tongue.reach(on ? 1 : 0, dt);
        const surf = c.cup.localToWorld(new V3(0, G.origin[1] + level, 0)).y;
        stream.visible = pouring > 0.05 && run > 0.5;
        if (stream.visible) {
          const w = pouring * (0.75 + 0.25 * Math.sin(stream.userData.u.uT.value * 5));
          stream.position.copy(lipW);
          stream.scale.set(w, Math.max(0.005, lipW.y - surf), w);
          stream.userData.u.uT.value += dt;
          want = Math.min(most, want + dt * pouring * (full - bottom) / 2.1);       // on the clock; the batter follows
          if (want >= most) {                                                        // over the brim
            spilt += dt; if (spilt > 0.08 + runs * 0.26) { runDown(s, c.cup, [0.9, 2.3, 1.55, 0.2][runs % 4] + Math.random() * 0.25); runs++; s.audio.play('squeeze', { vol: 0.2, rate: 0.6 }); }
          }
        }
        if (!c.vol.busy && want > level) {
          level = want;
          const used = (i + Math.min(1, U(level))) / cups.length;      // what is in the cups has left the bowl
          s.bowl.vol.group.scale.y = 1 - 0.82 * used; s.bowl.grams = g0 * (1 - 0.92 * used);
          c.vol.ops([{ op: 'fill', level, grow: 0.0009, color: CAKE, k: 0.0006, men: 0.0011 * Math.min(1, level / full) }]);
        }
        if (!on && U(want) >= 0.88 && pouring < 0.05 && !c.vol.busy && level >= want) { off(); res(); }
      });
    });
    loop.stop(0.2);
    const u = U(want), how = u > 1.07 ? 'oops' : u >= 0.95 && u <= 1.035 ? 'best' : 'good'; h.remove(); dial.cheer(how); dial.remove(700);
    if (how === 'best') s.say(i ? 'Again. Show-off.' : 'Stop. Perfect.', i ? 'また完璧。やるね' : 'ストップ。完璧'); else if (how === 'oops') s.say('Over. The board had some too.', 'こぼれた。まな板も味見');
    s.audio.play('squeeze', { vol: 0.3, rate: 0.7 }); squash(c.cup, 0.03, 0.4);
    c.level = level;
    stream.visible = false;
  }
  tongue.remove();
  stream.removeFromParent();
  await arc(bowlObj, { pos: home.pos.clone().applyMatrix4(home.parent.matrixWorld), quat: home.quat }, { dur: 1.0, height: 0.1, squash: 0.02 });
  home.parent.attach(bowlObj);
  // tap the board: bubbles rise and the tops level out
  s.view(k.frame(mid.clone().add(new V3(0, 0.012, 0.01)), { back: 0.24, up: 0.28, fov: 38 }), { duration: 1.0 });
  s.say('Tap the board. Bubbles out, tops flat.', 'まな板をトントン。泡をぬいて平らに');
  const h = s.hint('tap tap', 'トントン', () => mid.clone().add(new V3(0.062, 0, 0.03)), { circle: 30 });
  for (let n = 0; n < 2; n++) {
    await s.click(k.p.Board, 'tap tap', 'トントン', { lift: 0 });
    s.audio.play('wood_tap', { vol: 0.5, rate: 1.0 + n * 0.1 });
    s.rig.shake(0.002);
    cups.forEach((c) => { squash(c.cup, 0.04, 0.35); c.vol.ops([{ op: 'fill', ...CAKE_FILL(n ? full : (c.level + full) / 2) }]); });      // each knock settles it
  }
  h.remove();
  await Promise.all(cups.map((c) => c.vol.ops([{ op: 'fill', ...CAKE_FILL(full) }])));
}

// ------------------------------------------------------------------ chill
export async function phaseChill(s) {
  const k = s.k, apt = s.game.apartment, cups = s.state.cups;
  s.say('Fridge. Three hours. Do not open the door every five minutes.', '冷蔵庫で3時間。何回もあけないでね');
  const h = s.hint('to the fridge', '冷蔵庫へ', () => cups[0].cup.getWorldPosition(new V3()).add(new V3(0, 0.05, 0)), { circle: 40 });
  await new Promise((res) => { const offs = cups.map((c) => k.clickable(c.cup, { label: 'to the fridge', jp: '冷蔵庫へ', onClick: () => { offs.forEach((f) => f()); res(); } })); });
  h.remove();
  const back = cups.map((c) => ({ pos: c.cup.position.clone(), quat: c.cup.quaternion.clone() }));
  await s.station('fridge', { duration: 1.5 });
  apt.hinges.Fridge_Door.toggle(true);
  s.audio.play('fridge_open', { vol: 0.5 });
  await s.station('fridgeIn', { duration: 1.1 });
  const shelf = [B(2.5, 2.84, 0.556), B(2.79, 2.86, 0.556)];
  for (let i = 0; i < cups.length; i++) {
    await arc(cups[i].cup, { pos: shelf[i], quat: yaw(-6 + i * 10) }, { dur: 0.8, height: 0.08, squash: 0.03 });
    k.scene.attach(cups[i].cup);
    s.audio.play('plate_set', { vol: 0.25, rate: 1.5 });
  }
  await wait(0.3);
  apt.hinges.Fridge_Door.toggle(false);
  s.audio.play('fridge_close', { vol: 0.5 });
  await wait(0.5);
  // three hours on the wall clock
  s.ov.caption('Three hours later', '3時間後', 3.2);
  const t0 = apt.clockOffset || 0;
  s.audio.play('clock_tick', { vol: 0.3 });
  await tween(2.6, (e) => { apt.clockOffset = t0 + e * 3 * 3600e3; }, ease.inOut);
  cups.forEach((c) => cakeLook(c.vol, true));
  apt.hinges.Fridge_Door.toggle(true);
  s.audio.play('fridge_open', { vol: 0.5 });
  await wait(0.6);
  s.say('Set. Firm, cold, wobbly in the middle.', 'かたまった。ひんやり、まんなかふるふる');
  for (let i = 0; i < cups.length; i++) {
    await arc(cups[i].cup, back[i], { dur: 0.9, height: 0.12, squash: 0.03 });
    k.scene.attach(cups[i].cup);
  }
  apt.hinges.Fridge_Door.toggle(false);
  s.audio.play('fridge_close', { vol: 0.4 });
  await s.station('prep', { duration: 1.4 });
}

// ------------------------------------------------------------------ decorate
/** The face, measured off the photo (cup-local metres; x along the lemon, z toward the paws). Each mark is a dot or a
 *  short stroke: [x, z, radius, half-length, angle]. Bead eyes, a flat sesame ω round a tiny nose, two little dashes
 *  for brows, and two low white-chocolate paws near the front corners. */
const FC = [0.0015, 0.001];
const FACE = {
  eyes: [[-0.0105, -0.0035, 0.00175, 0, 0], [0.0105, -0.0035, 0.00175, 0, 0]],
  brows: [[-0.0038, -0.0062, 0.00078, 0.0009, 0.12], [0.0038, -0.0062, 0.00078, 0.0009, -0.12]],
  muzzle: [[-0.0029, 0.0021, 0.0021, 0.0006, -0.18], [0.0029, 0.0021, 0.0021, 0.0006, 0.18]],
  nose: [[0, -0.0003, 0.00105, 0, 0]],
  paws: [[-0.0232, 0.0092, 0.0035, 0.0003, 0], [0.0232, 0.0092, 0.0035, 0.0003, 0]],
};
const SIZES = { eyes: 0.00175, brows: 0.0009, nose: 0.00105, muzzle: 0.0019, paws: 0.0035 };
const TOOL_OF = { eyes: 'choc', nose: 'choc', brows: 'goma', muzzle: 'goma', paws: 'cream' };
const FILL_INSET = 0.0030;                 // poured almost to the brim, as in the photo; the cut pith frames it
const CAKE_FILL = (level) => ({ level, grow: 0.0009, color: CAKE, k: 0.0006, men: 0.0011, menW: 0.0018 });

/** One decoration: a dot (a == b) or a piped line, sitting on the cheesecake's top. */
function decoOp(G, tool, a, b, r, flat = false) {
  const y = cupLevel(G, FILL_INSET);
  // beads sit up proud; piped sesame cream lies low; the paws are soft low domes
  const lift = tool === 'choc' ? r * 0.3 : tool === 'cream' ? -r * 0.16 : flat ? -r * 0.55 : -r * 0.3;
  const ya = a[1] ?? y, yb = b[1] ?? y;
  return { op: 'add', a: [a[0], ya + lift, a[2]], b: [b[0], yb + lift, b[2]], r, k: tool === 'choc' ? 0.0004 : 0.0009, paint: INK[tool], mat: MAT[tool], edge: G.h * 0.9 };
}

/** cup-local (x, z) on the top -> volume-local point. */
const topPt = (G, x, z) => [x - G.origin[0], undefined, z - G.origin[2]];

/** The reference face, laid by hand for tests and for the photo memory. */
export async function autoFace(s) {
  const G = grid(s);
  for (const c of s.state.cups) {
    const ops = [];
    for (const [part, pts] of Object.entries(FACE)) {
      for (const [x, z, r, hl, ang] of pts) {
        const dx = Math.cos(ang) * hl, dz = Math.sin(ang) * hl;
        ops.push(decoOp(G, TOOL_OF[part], topPt(G, FC[0] + x - dx, FC[1] + z - dz), topPt(G, FC[0] + x + dx, FC[1] + z + dz), r, part !== 'eyes' && part !== 'nose'));
      }
    }
    await c.vol.ops(ops);
  }
}

export async function phaseLemonDecorate(s) {
  const k = s.k, cups = s.state.cups, G = grid(s);
  const mid = cups[0].cup.getWorldPosition(new V3()).lerp(cups[1].cup.getWorldPosition(new V3()), 0.5);
  await s.view(k.frame(mid.clone().add(new V3(0, 0.03, 0)), { back: 0.1, up: 0.27, fov: 36 }), { duration: 1.3 });
  s.game.engine.focus(0.28, 0.1, 1.2);
  s.say('Faces. Chocolate eyes, sesame muzzle and brows, two dabs of filling for paws.', 'チョコの目、ごまの口もとと眉、フィリングで手');
  // tools within reach along the near edge of the board
  const near = (dx, dz = 0.12) => mid.clone().add(new V3(dx, 0, dz)).setY(TABLE_Y);
  const tools = [];
  const add = (mode, obj, pos, deg = 0) => {
    if (!obj) return;
    tools.push({ mode, obj });
    arc(obj, { pos, quat: yaw(deg) }, { dur: 0.9, height: 0.1, squash: 0.03 }).then(() => k.scene.attach(obj));
  };
  add('choc', k.p.ChocoChips, near(-0.14, 0.1), -12);
  add('goma', k.p.KuroGoma, near(0.13, 0.1), 8);
  add('cream', k.p.Spatula, near(0.0, 0.135), 90);
  const TOOLS = {
    choc: { en: 'melted chocolate', jp: 'とかしたチョコ', hint: 'click: a dot · drag: a line', hjp: 'クリックで点・なぞって線' },
    goma: { en: 'black sesame cream', jp: '黒ごまクリーム', hint: 'click: a dot · drag: a line', hjp: 'クリックで点・なぞって線' },
    cream: { en: 'filling (paws)', jp: 'フィリング（手）', hint: 'click: a soft dab', hjp: 'クリックでぽってり' },
  };
  const cur = { mode: 'choc' };
  let toolHint = null;
  const select = (t) => {
    cur.mode = t.mode;
    s.audio.play('cloth', { vol: 0.12, rate: 1.5 });
    toolHint?.remove();
    const T = TOOLS[t.mode];
    toolHint = s.hint(T.hint, T.hjp, () => t.obj.getWorldPosition(new V3()).add(new V3(0, 0.035, 0)), { offset: [-60, -36], life: 4.5 });
  };
  const offs = tools.map((t) => k.clickable(t.obj, { label: TOOLS[t.mode].en, jp: TOOLS[t.mode].jp, onClick: () => select(t) }));
  if (tools[0]) select(tools[0]);
  // translucent pencil marks on the first cup show the photo's layout; you can ignore them
  const guides = new THREE.Group();
  const gm = new THREE.MeshBasicMaterial({ color: 0x4a3a2e, transparent: true, opacity: 0.45, depthWrite: false });
  for (const [part, pts] of Object.entries(FACE)) {
    for (const [x0, z0] of pts) {
      const x = FC[0] + x0, z = FC[1] + z0;
      const r = SIZES[part] * 1.25;
      for (let d = 0; d < 8; d++) {
        const ring = new THREE.Mesh(new THREE.RingGeometry(r, r + 0.00028, 4, 1, (d / 8) * Math.PI * 2, Math.PI / 8), gm);
        ring.rotation.x = -Math.PI / 2; ring.position.set(x, G.cut - FILL_INSET + 0.0004, z);
        guides.add(ring);
      }
    }
  }
  cups[0].cup.body.add(guides);
  const ghost = new THREE.Mesh(new THREE.SphereGeometry(1, 20, 12), new THREE.MeshBasicMaterial({ color: 0xfff6e4, transparent: true, opacity: 0.35, depthWrite: false }));
  ghost.visible = false; ghost.renderOrder = 6;
  k.scene.add(ghost);
  const meshes = () => cups.map((c) => c.vol.mesh);
  const cupOf = (m) => cups.find((c) => c.vol.mesh === m);
  let placed = 0, hold = null, finished = false;
  const sizeOf = (mode, dt) => (mode === 'choc' ? 0.0011 + Math.min(1, dt / 0.9) * 0.0012 : mode === 'goma' ? 0.0011 + Math.min(1, dt / 0.9) * 0.0024 : 0.0028 + Math.min(1, dt / 0.9) * 0.002);
  const doneOff = k.clickable(k.p.Board, { label: 'done', jp: 'できあがり', lift: 0, onClick: () => { if (placed >= 2) finished = true; } });
  const offIn = s.input.on((t) => {
    if (t === 'down') {
      const hit = rayHit(s, meshes());
      hold = hit ? { cup: cupOf(hit.object), t0: performance.now(), last: hit.point.clone(), drew: 0 } : null;
    }
    if (t === 'up' && hold) {
      if (!hold.drew) {
        const r = sizeOf(cur.mode, (performance.now() - hold.t0) / 1000);
        const L = hold.cup.vol.toLocal(hold.last).toArray();
        hold.cup.vol.ops([decoOp(G, cur.mode, [L[0], L[1], L[2]], [L[0], L[1], L[2]], r)]);
        s.audio.play(cur.mode === 'choc' ? 'chocolate_snap' : 'knead', { vol: 0.2, rate: cur.mode === 'choc' ? 1.6 : 1.9 });
        placed++;
      }
      hold = null; ghost.visible = false;
    }
  });
  const live = s.game.engine.add(() => {
    if (!hold || !s.input.down) return;
    const hit = rayHit(s, [hold.cup.vol.mesh]);
    if (!hit) return;
    const moved = hit.point.distanceTo(hold.last);
    if (cur.mode !== 'cream' && moved > 0.0016 && !hold.cup.vol.busy) {
      const a = hold.cup.vol.toLocal(hold.last).toArray(), b = hold.cup.vol.toLocal(hit.point).toArray();
      hold.cup.vol.ops([decoOp(G, cur.mode, a, b, cur.mode === 'choc' ? 0.0007 : 0.0009)]);
      hold.last.copy(hit.point); hold.drew++; placed++;
      if (hold.drew % 4 === 1) s.audio.play('squeeze', { vol: 0.08, rate: 2 });
      ghost.visible = false;
    } else if (!hold.drew) {
      const r = sizeOf(cur.mode, (performance.now() - hold.t0) / 1000);
      ghost.visible = true; ghost.position.copy(hit.point); ghost.scale.set(r, r * 0.6, r);
    }
  });
  let nudged = false;
  await new Promise((res) => {
    const poll = s.game.engine.add(() => {
      if (!nudged && placed >= 8) { nudged = true; s.say('When it looks back at you, click the board.', '目が合ったら、まな板をクリック'); }
      if (finished) { poll(); res(); }
    });
  });
  offs.forEach((f) => f()); doneOff(); offIn(); live();
  toolHint?.remove(); ghost.removeFromParent(); guides.removeFromParent();
  s.game.engine.focus(1.2, 0.5, 0);
  s.game.profile.stat('decorations', placed);
}

// ------------------------------------------------------------------ dev: arrange the world as if earlier steps were played
export async function skipLemon(s, ph) {
  const order = ['halve', 'hollow', 'mix', 'fill', 'chill', 'decorate', 'plate', 'photo', 'eat'];
  const idx = order.indexOf(ph);
  if (idx <= 0) return;
  const k = s.k, G = grid(s);
  const { center } = boardFrame(s);
  const at = center.clone().add(new V3(0.05, 0, 0.01));
  k.p.Lemon.visible = false;
  const [A, Bc] = await Promise.all([makeCup(s, idx < order.indexOf('hollow') + 1), makeCup(s, false)]);
  if (idx > order.indexOf('hollow')) await A.vol.ops([{ op: 'fill', empty: true }]);
  A.cup.position.set(at.x, at.y, at.z - 0.042); A.cup.quaternion.copy(yaw(-3));
  Bc.cup.position.set(at.x + 0.004, at.y, at.z + 0.042); Bc.cup.quaternion.copy(yaw(3));
  if (idx === order.indexOf('hollow')) await Bc.vol.ops([fleshOp(G)]).then(() => fleshLook(Bc.vol, G));
  s.state.cups = [A, Bc];
  s.state.cookies = s.state.cups.map((c) => ({ vol: c.vol, holder: c.cup, shape: 'lemon seal', face: new V3(0, 0, 1), container: 'LemonCup' }));
  if (idx > order.indexOf('hollow')) {
    s.bowl.addLump('lemon', 20, PULP, new V3(0.1, 0, 0.11), { lump: 0.002, k: 0.003, flat: 0.5 });
  }
  if (idx > order.indexOf('mix')) {
    const box = k.p.CreamCheese;
    box.parts.CreamCheese_Wrap && (box.parts.CreamCheese_Wrap.visible = false);
    box.parts.CreamCheese_Block && (box.parts.CreamCheese_Block.visible = false);
    box.parts.CreamCheese_Foil && (box.parts.CreamCheese_Foil.visible = true);
    s.scale.power(true);
    await s.bowl.addLump('cheese', 100, CAKE, new V3(0.105, 0, 0.1), { density: 1.05, lump: 0.0004, k: 0.004, flat: 0.45 });
  }
  if (idx > order.indexOf('fill')) {
    for (const c of s.state.cups) { cakeLook(c.vol, idx > order.indexOf('chill')); await c.vol.ops([{ op: 'fill', ...CAKE_FILL(cupLevel(G, FILL_INSET)) }]); }
  }
  if (idx > order.indexOf('decorate')) await autoFace(s);
}
