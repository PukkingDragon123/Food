import * as THREE from 'three';
import { SkillDial, Meter } from '../ui/qte.js';
import { DoughVolume } from '../food/dough.js';
import { squash, trayToTable, traySlots } from './board.js';
import { tween, wait, arc, ease } from './motion.js';
import { yaw, TABLE_Y } from './kitchen.js';
import { lookFor } from './puff.js';
import { batterStream } from './lemon.js';
import { bowlView, stir, pourInto } from './prep.js';
import { B } from '../core/assets.js';

/**
 * Honeycomb bee cakes (ref0, top middle): a honey sponge batter poured into a seven-cell silicone honeycomb mold,
 * baked until the crowns stand over the rim, the domes sliced off level with it, then the whole mold turned out
 * onto a white square plate, so the mold floor's honeycomb relief ends up on top. Honey runs over them and into
 * the plate; white-chocolate bees with almond-slice wings land on top.
 *
 * All seven cakes are one DoughVolume (they bake, plate, photograph and get eaten together); the bees are real
 * meshes parented to it.
 */
const V3 = THREE.Vector3;
const H = 0.00075, HX = 0.0625;
const DIMS = [Math.round((HX * 2) / H) + 1, 57, Math.round((HX * 2) / H) + 1];
const BATTER = [248, 214, 116];          // honey, butter and egg: pale gold before the oven
const HONEY = [226, 162, 38, 245];
const SPLIT = { level: 0.62 };           // fill each cavity to here (of the depth): it rises the rest

const mold = (s) => s.k.p.HexMold;
function moldSpec(s) {
  const t = mold(s).tags;
  const cells = JSON.parse(t.cells);
  return { cells, rc: t.rc, depth: t.depth, floor: t.floor, ap: (t.rc * Math.sqrt(3)) / 2 };
}
const glazeOp = (M, amt, o = {}) => ({ op: 'glaze', cells: volCells(M), ap: M.ap, top: M.depth, amt, paint: HONEY, ...o });
const volCells = (M) => M.cells.map(([x, , z]) => [x + HX, z + HX]);

function newCakes(s) {
  const M = moldSpec(s);
  const holder = new THREE.Group();
  mold(s).add(holder);
  holder.position.set(0, M.floor, 0);
  const v = new DoughVolume(DIMS, H);
  // a sponge: fine pores where it is cut, a soft sheen on the crust, never wet once baked
  lookFor(v, { uWet: 0.55, uGloss: 0.25, uGrain: 0.35, uSpecks: 0, uPores: 1, uCrumbStyle: 1, uSubK: 1.4, uCrack: 0, skin: 'sponge', inner: 'sponge', uSkinK: 0.36, uToast: 0.2 });
  v.group.position.set(-HX, 0, -HX);
  v.create();                              // the worker answers in order, so the first pour can follow at once
  holder.add(v.group);
  const c = { vol: v, holder, kind: 'honey', shape: 'honeycomb bee cakes', face: null, decor: [], bees: [], level: new Array(M.cells.length).fill(0) };
  s.state.cookies = [c];
  return c;
}
const batterOp = (s, M, level, only, extra = {}) => ({ op: 'hexCake', mode: 'batter', cells: volCells(M), ap: M.ap, top: M.depth, level, only, color: BATTER, ...extra });

// ------------------------------------------------------------------ 1. honey, off the dipper
function honeyCoat(s, dip) {
  // the honey a dipper lifts: a glossy amber sleeve over its grooved head, slowly sliding to the tip
  const head = dip.userData.head;
  const prof = [];
  for (let i = 0; i <= 18; i++) {
    const t = i / 18;
    const r = head.r * (0.92 + 0.22 * Math.sin(t * Math.PI)) * (t > 0.85 ? 1 - (t - 0.85) * 4.5 : 1);
    prof.push(new THREE.Vector2(Math.max(0.0004, r), -head.len * 0.5 + t * head.len * 1.08));
  }
  const geo = new THREE.LatheGeometry(prof, 24);
  geo.rotateZ(-Math.PI / 2);
  const m = new THREE.Mesh(geo, s.k.kit.honeyMat);
  m.position.copy(head.c);
  m.castShadow = true;
  dip.body.add(m);
  return m;
}

function dipperInfo(dip) {
  // head: the grooved end, the far +x end of the model; measured, not assumed
  dip.updateWorldMatrix(true, true);
  const box = new THREE.Box3();
  dip.body.traverse((o) => { if (o.isMesh) { o.geometry.computeBoundingBox(); box.union(o.geometry.boundingBox.clone().applyMatrix4(new THREE.Matrix4().copy(dip.body.matrixWorld).invert().multiply(o.matrixWorld))); } });
  const len = (box.max.x - box.min.x) * 0.2;
  dip.userData.head = { c: new V3(box.max.x - len * 0.5, (box.max.y + box.min.y) / 2, (box.max.z + box.min.z) / 2), r: (box.max.y - box.min.y) * 0.5, len, tip: new V3(box.max.x, (box.max.y + box.min.y) / 2, 0) };
  return dip.userData.head;
}

export async function phaseHoney(s, want = 45) {
  const k = s.k, jar = k.p.HoneyJar, dip = k.p.HoneyDipper, lid = jar.parts.HoneyJar_Lid;
  await s.view(bowlView(s), { duration: 1.2 });
  s.say('Honey. Lid off.', 'はちみつ。ふたをあけて');
  let h = s.hint('honey', 'はちみつ', () => jar.getWorldPosition(new V3()).add(new V3(0, 0.09, 0)), { circle: 34 });
  await s.click(jar, 'honey', 'はちみつ');
  h.remove();
  // unscrew: three quarter-turns, the lid rising on its thread, then set down beside the jar
  if (lid) {
    const y0 = lid.position.y;
    for (let i = 0; i < 3; i++) {
      s.audio.play('knob', { vol: 0.2, rate: 0.7 + i * 0.05 });
      await tween(0.22, (e) => { lid.rotation.y -= 0.07; lid.position.y = y0 + (i + e) * 0.0012; }, ease.inOut);
    }
    const wl = lid.getWorldPosition(new V3()), aside = jar.getWorldPosition(new V3()).add(new V3(0.075, 0.004, 0.03));
    k.scene.attach(lid);
    lid.position.copy(wl);
    await arc(lid, { pos: aside, quat: new THREE.Quaternion().setFromEuler(new THREE.Euler(Math.PI, 0.4, 0)) }, { dur: 0.6, height: 0.05, squash: 0 });
    s.audio.play('tray', { vol: 0.12, rate: 2.2 });
  }
  s.say('The dipper. Twirl it, then let it run.', 'ハニーディッパー。くるっとまわして、たらす');
  h = s.hint('honey dipper', 'ハニーディッパー', () => dip.getWorldPosition(new V3()).add(new V3(0, 0.02, 0)), { circle: 34 });
  await s.click(dip, 'honey dipper', 'ハニーディッパー');
  h.remove();
  const head = dipperInfo(dip);
  const jarTop = jar.getWorldPosition(new V3()).add(new V3(0, 0.1, 0));
  // head down into the jar
  const qDown = new THREE.Quaternion().setFromAxisAngle(new V3(0, 0, 1), -Math.PI / 2 + 0.12);
  const into = (depth) => jarTop.clone().add(new V3(0, -depth, 0)).sub(head.c.clone().applyQuaternion(qDown));
  await arc(dip, { pos: into(-0.04), quat: qDown }, { dur: 0.8, height: 0.08, squash: 0 });
  k.scene.attach(dip);
  await tween(0.5, (e) => dip.position.copy(into(-0.04 + 0.085 * e)), ease.inOut);
  s.audio.play('spoon_stir', { vol: 0.25, rate: 0.6 });
  const coat = honeyCoat(s, dip);
  coat.scale.setScalar(0.01);
  await tween(1.0, (e) => { dip.rotateOnAxis(new V3(1, 0, 0), 0.16); coat.scale.setScalar(0.2 + 0.8 * e); }, ease.linear);
  await tween(0.6, (e) => { dip.position.copy(into(0.045 - 0.12 * e)); dip.rotateOnAxis(new V3(1, 0, 0), 0.08); }, ease.inOut);
  // over the bowl, tip down a little: follow the pointer over the bowl while it pours
  const C = s.bowl.center();
  const qPour = new THREE.Quaternion().setFromAxisAngle(new V3(0, 0, 1), -Math.PI / 2 + 0.5);
  const tipAt = (p) => p.clone().sub(head.tip.clone().applyQuaternion(qPour));
  const hover = C.clone().add(new V3(0, 0.13, 0));
  await arc(dip, { pos: tipAt(hover), quat: qPour }, { dur: 0.8, height: 0.04, squash: 0 });
  const stream = batterStream([214, 128, 18], 0.0014, { color: s.k.kit.honeyMat.color, roughness: 0.05, transmission: 0.85, thickness: 0.004, ior: 1.49, attenuationColor: s.k.kit.honeyMat.attenuationColor, attenuationDistance: 0.006 });
  stream.visible = false;
  k.scene.add(stream);
  h = s.hint('hold to drizzle, move to swirl', '押したまま、まわしながら', () => hover.clone(), { offset: [40, -30] });
  const loop = s.audio.loop('spoon_stir', { vol: 0, bus: 'sfx', fadeIn: 0.1 });
  let grams = 0, pend = false, flow = 0, t = 0; const dial = new SkillDial(s.ov, s.game.engine, { anchor: () => C, art: 'i_honey', max: want * 1.73, zones: [['good', want * 0.85, want * 1.24], ['best', want * 0.95, want * 1.11], ['bad', want * 1.47, want * 1.73]], read: `0 g<small>${want} g</small>` }), step = want < 30 ? 1 : 3;
  const ndc0 = s.input.ndc.clone();
  await new Promise((res) => {
    const off = s.game.engine.add((dt) => {
      t += dt;
      const on = s.input.down;
      flow += ((on ? 1 : 0) - flow) * (1 - Math.exp(-dt * 5));        // honey is slow to start and slow to stop
      // the hand drifts with the pointer, inside the bowl
      const dx = THREE.MathUtils.clamp((s.input.ndc.x - ndc0.x) * 0.12, -0.05, 0.05), dz = THREE.MathUtils.clamp(-(s.input.ndc.y - ndc0.y) * 0.12, -0.05, 0.05);
      const p = C.clone().add(new V3(dx, 0.13, dz));
      dip.position.lerp(tipAt(p), 1 - Math.exp(-dt * 8));
      const tipW = head.tip.clone().applyQuaternion(dip.quaternion).add(dip.position);
      const surf = C.y + 0.03 + s.bowl.heightLocal(dx, dz) * 0;
      stream.visible = flow > 0.04;
      loop.set(flow * 0.25, 0.1);
      if (stream.visible) {
        stream.position.copy(tipW);
        stream.scale.set(0.5 + flow * 0.5, Math.max(0.01, tipW.y - surf), 0.5 + flow * 0.5);
        stream.userData.u.uT.value += dt * 0.5;
        coat.scale.setScalar(Math.max(0.35, 1 - grams / want * 0.64));
      }
      if (on && !pend && flow > 0.5) {
        pend = true;
        const at = s.bowl.vol.group.worldToLocal(new V3(tipW.x, C.y, tipW.z));
        s.bowl.addLiquid('honey', step, HONEY.slice(0, 3), new V3(at.x, 0, at.z), { density: 1.4, r: 0.012, tan: 0.16 }).then(() => { pend = false; });
        grams += step;
        dial.set(grams, null, `${Math.round(grams)} g<small>${want} g</small>`);
      }
      if (grams >= want * 0.85 && !on && flow < 0.05) { off(); res(); }
    });
  });
  loop.stop(0.3);
  h.remove();
  stream.removeFromParent();
  dial.cheer(grams > want * 1.24 ? 'oops' : dial.read(grams)); dial.remove(900);
  s.say(grams > want * 1.24 ? `${grams} grams. The bees are flattered.` : `${grams} grams. A spoonful for me later.`, grams > want * 1.24 ? `${grams}g。はちもびっくり` : `${grams}g。あとでひとさじ、わたしに`);
  // the dipper rests across the jar mouth
  await arc(dip, { pos: jarTop.clone().add(new V3(-0.03, 0.012, 0)), quat: new THREE.Quaternion().setFromAxisAngle(new V3(0, 0, 1), 0.08) }, { dur: 0.8, height: 0.06, squash: 0 });
  coat.scale.setScalar(0.45);
  s.say('Whisk. Pale and thick, like ribbon.', '泡立て器で。白っぽく、もったりするまで');
  await stir(s, 'Whisk', { frames: 'egg', travel: 1.3, mix: 0.45, r: 0.022, toward: [242, 214, 146], towardK: 0.05, flow: 0.24 });
  s.bowl.level(0.14, 5);
  s.game.profile.stat('honey_drizzled');
}

// ------------------------------------------------------------------ 2. flour folded in: batter, not dough
export async function phaseBatter(s, want = 90) {
  s.say(`Cake flour. ${want === 90 ? 'Ninety' : want + ' grams'}. Sift it over.`, `薄力粉${want}g。ふるって`);
  await s.view(bowlView(s), { duration: 1 });
  const h = s.hint('flour', '薄力粉', () => s.k.world('Flour'), { circle: 40 });
  await s.click(s.k.p.Flour, 'cake flour', '薄力粉');
  h.remove();
  s.audio.play('paper_bag', { vol: 0.5 });
  s.state.flour = await pourInto(s, 'Flour', want, { kind: 'flour' });
  s.say('Fold. Bottom up, turn the bowl. Stop when the flour is gone.', '底からすくって、ボウルをまわして。粉が消えたらおしまい');
  await stir(s, 'Spatula', { frames: 'batter', travel: 1.5, mix: 0.42, r: 0.026, flourKeep: 0.6, toward: BATTER, towardK: 0.08, flow: 0.16, sound: 'spoon', hintText: 'hold and fold', hintJp: 'さっくり混ぜる' });
  lookFor(s.bowl.vol, { uWet: 1, uGloss: 0.45 });
  await s.bowl.ops([{ op: 'tint', color: BATTER, t: 0.92, seed: 3 }]);
  s.bowl.level(0.05, 9);
  s.say('Glossy. Good. It should fall off the spatula in a ribbon.', 'つやつや。へらからリボンみたいに落ちたら合格');
  await wait(0.6);
}

// ------------------------------------------------------------------ 3. into the honeycomb
const ASIDE = { Butter: [1.13, 1.04, -12], Eggs: [1.16, 1.22, 4], Flour: [1.12, 1.55, 2], Sugar: [1.29, 1.57, -4] };
async function moldToFront(s, animate = true) {
  const k = s.k, m = mold(s), spot = B(1.6, 1.42, TABLE_Y);
  const moves = [];
  for (const [name, [x, y, deg]] of Object.entries(ASIDE)) {
    const o = k.p[name];
    if (!o || o.position.distanceTo(spot) > 0.16) continue;
    const goal = { pos: B(x, y, TABLE_Y), quat: yaw(deg) };
    k.scene.attach(o);
    if (animate) moves.push(arc(o, goal, { dur: 0.9, height: 0.15, squash: 0.03 })); else { o.position.copy(goal.pos); o.quaternion.copy(goal.quat); }
  }
  await Promise.all(moves);
  if (animate) await arc(m, { pos: spot, quat: yaw(0) }, { dur: 1.1, height: 0.16, squash: 0.03 });
  else { m.position.copy(spot); m.quaternion.copy(yaw(0)); }
  k.scene.attach(m);
  return spot;
}

export async function phasePour(s) {
  const k = s.k, bowlObj = k.p.Bowl;
  s.say('The honeycomb mold. Seven cells.', 'はちの巣の型。七つの穴');
  const m = mold(s);
  let h = s.hint('honeycomb mold', 'はちの巣型', () => m.getWorldPosition(new V3()).add(new V3(0, 0.04, 0)), { circle: 46 });
  await s.click(m, 'honeycomb mold', 'はちの巣型');
  h.remove();
  const spot = await moldToFront(s);
  s.audio.play('tray', { vol: 0.2, rate: 1.9 });
  const M = moldSpec(s), c = newCakes(s);
  await s.view(k.frame(spot.clone().add(new V3(0, 0.02, 0)), { back: 0.3, up: 0.34, fov: 38 }), { duration: 1.3 });
  s.say('Two thirds full. It climbs in the oven.', '三分の二まで。オーブンでふくらむから');
  const home = { pos: bowlObj.position.clone(), quat: bowlObj.quaternion.clone(), parent: bowlObj.parent };
  const stream = batterStream(BATTER, 0.0032);
  stream.visible = false;
  k.scene.add(stream);
  const full = M.depth * SPLIT.level;
  const lipL = new V3(0.1, 0.081, 0);
  const cellW = (i) => m.localToWorld(new V3(M.cells[i][0], M.floor + M.depth, M.cells[i][2]));
  const pose = (target, tilt) => {
    const q = yaw(-90).multiply(new THREE.Quaternion().setFromAxisAngle(new V3(0, 0, 1), -tilt));
    return { pos: target.clone().add(new V3(0, 0.07, -0.012)).sub(lipL.clone().applyQuaternion(q)), quat: q };
  };
  // the order a hand pours: round the ring, then the middle
  const order = [1, 2, 3, 4, 5, 6, 0];
  await arc(bowlObj, pose(cellW(order[0]), 0.55), { dur: 1.0, height: 0.1, squash: 0 });
  k.scene.attach(bowlObj);
  h = s.hint('hold to pour', '押したまま流す', () => cellW(order[0]).add(new V3(0, 0.03, 0)), { offset: [30, -20] });
  const loop = s.audio.loop('spoon_stir', { vol: 0, bus: 'sfx', fadeIn: 0.05 });
  let n = 0, tilt = 0.55, pouring = 0, glide = null, want = 0;       // want runs on the clock, the batter follows
  const meter = new Meter(s.ov, { icon: 'i_hexmold', beads: order.length });
  const g0 = s.bowl.grams;
  const tgt = cellW(order[0]);
  await new Promise((res) => {
    const off = s.game.engine.add((dt) => {
      const ci = order[n];
      const on = s.input.down && !glide && n < order.length;
      pouring += ((on ? 1 : 0) - pouring) * (1 - Math.exp(-dt * 10));
      tilt += ((on ? 0.95 : 0.55) - tilt) * (1 - Math.exp(-dt * 6));
      if (glide) { tgt.lerp(glide, 1 - Math.exp(-dt * 7)); if (tgt.distanceTo(glide) < 0.002) glide = null; }
      const p = pose(tgt, tilt); bowlObj.position.copy(p.pos); bowlObj.quaternion.copy(p.quat);
      loop.set(pouring * 0.4, 0.05);
      const lipW = lipL.clone().applyQuaternion(p.quat).add(p.pos);
      stream.visible = pouring > 0.05;
      if (stream.visible) {
        const surf = m.localToWorld(new V3(0, M.floor + (c.level[ci] || 0), 0)).y;
        stream.position.copy(lipW);
        stream.scale.set(pouring, Math.max(0.005, lipW.y - surf), pouring);
        stream.userData.u.uT.value += dt;
      }
      if (on && pouring > 0.4) want = Math.min(full, want + dt * full / 1.1);
      if (n < order.length && !c.vol.busy && want > (c.level[ci] || 0)) {
        c.level[ci] = want;
        const used = c.level.reduce((x, y) => x + (y || 0), 0) / (full * 7);      // what leaves the bowl is gone from it: a smear stays behind
        s.bowl.vol.group.scale.y = 1 - 0.84 * used; s.bowl.grams = g0 * (1 - 0.93 * used);
        c.vol.ops([batterOp(s, M, c.level[ci], [ci], { men: 0.0012 * Math.min(1, c.level[ci] / full) })]);
        if (c.level[ci] >= full) {
          s.audio.play('squeeze', { vol: 0.2, rate: 0.8 + n * 0.05 });
          n++; want = 0; meter.count(n);
          if (n >= order.length) { /* all seven */ } else glide = cellW(order[n]);
        }
      }
      if (n >= order.length && pouring < 0.05) { off(); res(); }
    });
  });
  loop.stop(0.2); meter.remove();
  h.remove();
  stream.removeFromParent();
  await arc(bowlObj, { pos: home.pos.clone().applyMatrix4(home.parent.matrixWorld), quat: home.quat }, { dur: 1.0, height: 0.1, squash: 0.02 });
  home.parent.attach(bowlObj);
  s.say('Drop it on the table. Twice. Big bubbles out.', 'トントン、二回。大きな泡をぬいて');
  h = s.hint('tap tap', 'トントン', () => spot.clone().add(new V3(0, 0.05, 0)), { circle: 46 });
  for (let i = 0; i < 2; i++) {
    await s.click(m, 'tap', 'トントン', { lift: 0 });
    await tween(0.12, (e) => { m.position.y = spot.y + 0.012 * Math.sin(e * Math.PI); }, ease.linear);
    s.audio.play('tray', { vol: 0.35, rate: 1.2 + i * 0.1 });
    s.rig.shake(0.002);
    squash(m, 0.03, 0.3);
  }
  h.remove();
  await c.vol.ops([batterOp(s, M, full, null, { men: 0.0009 })]);
  s.say('Onto the tray.', '天板へ');
  await trayToTable(s);
  await arc(m, { pos: k.p.Tray.localToWorld(traySlots(s)[4].local.clone()), quat: yaw(0) }, { dur: 1.0, height: 0.12, squash: 0.02 });
  k.p.Tray.attach(m);
  s.audio.play('tray', { vol: 0.3, rate: 1.4 });
}

/** In the oven: four lifts toward the crown over the rim (bake.js calls this through the time-lapse). */
export function honeyRise(s, step) {
  const c = s.state.cookies[0], M = moldSpec(s);
  const rise = [0.25, 0.55, 0.82, 1][step] ?? 1;
  return c.vol.ops([{ op: 'hexCake', mode: 'rise', cells: volCells(M), ap: M.ap, top: M.depth, level: M.depth * SPLIT.level, rise, dome: 0.0075, color: BATTER }]);
}
export async function honeyFinish(s, amount) {
  const c = s.state.cookies[0];
  c.amount = amount;
  lookFor(c.vol, { uWet: 0, uGloss: 0.05 });
  await c.vol.ops([{ op: 'prepBake' }], { nomesh: true });
  await c.vol.ops([{ op: 'finishBake', amount, spread: 0, sink: 0, round: 0.0008, wobble: 0 }]);
}

// ------------------------------------------------------------------ 4. level the crowns, turn them out
export async function phaseTrim(s) {
  const k = s.k, m = mold(s), c = s.state.cookies[0], M = moldSpec(s);
  const spot = B(1.6, 1.42, TABLE_Y);
  await arc(m, { pos: spot, quat: yaw(0) }, { dur: 1.1, height: 0.14, squash: 0.02 });
  k.scene.attach(m);
  await s.view(k.frame(spot.clone().add(new V3(0, 0.035, 0)), { back: 0.26, up: 0.16, fov: 36 }), { duration: 1.2 });
  s.say('Crowns off, level with the rim, so they stand flat. The scraps are mine.', 'ふちに合わせて平らに切って。切れはしは、わたしの');
  const knife = k.p.Knife;
  if (!knife) { await c.vol.ops([{ op: 'clip', c: [HX, M.depth, HX], n: [0, 1, 0] }]); return; }
  let h = s.hint('knife', 'ナイフ', () => knife.getWorldPosition(new V3()).add(new V3(0, 0.02, 0)), { circle: 34 });
  await s.click(knife, 'knife', 'ナイフ');
  h.remove();
  // flat across the rim, blade along z, sweeping from the far left to the right
  const rimY = m.localToWorld(new V3(0, M.floor + M.depth + 0.0012, 0)).y;
  const qK = new THREE.Quaternion().setFromAxisAngle(new V3(0, 1, 0), Math.PI / 2).multiply(new THREE.Quaternion().setFromAxisAngle(new V3(1, 0, 0), Math.PI));   // edge first
  const x0 = -0.085, x1 = 0.085;
  const at = (x) => m.localToWorld(new V3(x, 0, 0)).setY(rimY);
  await arc(knife, { pos: at(x0), quat: qK }, { dur: 0.8, height: 0.08, squash: 0 });
  k.scene.attach(knife);
  h = s.hint('drag the knife across', 'ナイフをすべらせる', () => at(x0 + 0.02), { offset: [-20, -40] });
  const g = s.ov.gesture('drag-right', { anchor: () => at(0), size: 40 });
  let x = x0, cut = x0, pend = false, saw = 0, grip = null; const meter = new Meter(s.ov, { icon: 'i_knife' });
  await new Promise((res) => {
    const off = s.game.engine.add((dt) => {
      // the blade follows the hand's sideways travel from where the press began; it only goes forward
      if (s.input.down) {
        if (!grip) grip = { px: s.input.px.x, x };
        const want = THREE.MathUtils.clamp(grip.x + (s.input.px.x - grip.px) * 0.00035, x0, x1 + 0.01);
        x = Math.max(x, x + (want - x) * Math.min(1, dt * 10));
        saw += dt;
      } else grip = null;
      meter.set((x - x0) / (x1 - x0)); knife.position.copy(at(x)).add(new V3(0, 0, Math.sin(saw * 22) * 0.006));
      if (x > cut + 0.004 && !pend) {
        pend = true;
        const cx = x + HX;
        c.vol.ops([{ op: 'clip', c: [HX, M.depth, HX], n: [0, 1, 0], xMax: cx }]).then(() => { pend = false; });
        cut = x;
        s.audio.play('knife_cut', { vol: 0.2, rate: 1.2 + Math.random() * 0.2 });
      }
      if (x >= x1 && !pend) { off(); res(); }
    });
  });
  h.remove(); g.remove(); meter.remove();
  await c.vol.ops([{ op: 'clip', c: [HX, M.depth, HX], n: [0, 1, 0] }]);
  await arc(knife, { pos: B(1.3, 2.74, 0.85 + (knife.tags?.thick ?? 0.005)), quat: new THREE.Quaternion() }, { dur: 0.9, height: 0.1, squash: 0 });
  s.game.hedgehog?.react('happy');
  s.say('Mine. All mine.', 'わたしの。ぜんぶ');
}

export async function phaseUnmold(s) {
  const k = s.k, m = mold(s), c = s.state.cookies[0], M = moldSpec(s), plate = k.p.SquarePlate;
  s.say('The white square plate. Face down on the mold, then flip the lot.', '白い角皿。型にふせて、いっしょにひっくり返して');
  const spot = m.getWorldPosition(new V3());
  await s.station('plates', { duration: 1.6 });
  let h = s.hint('white square plate', '白い角皿', () => plate.getWorldPosition(new V3()).add(new V3(0, 0.03, 0)), { circle: 56 });
  await s.click(plate, 'square plate', '白い角皿');
  h.remove();
  s.audio.play('ceramic_clink', { vol: 0.4 });
  s.station('table', { duration: 1.6 });
  const P = plate.tags;
  // plate upside down on the mold: its food surface meets the rim
  const qFlip = new THREE.Quaternion().setFromAxisAngle(new V3(1, 0, 0), Math.PI);
  const rimY = spot.y + M.floor + M.depth;
  const facedown = new V3(spot.x, rimY + (P.food_surface ?? 0.0074) + 0.0005, spot.z);
  await arc(plate, { pos: facedown, quat: qFlip }, { dur: 1.2, height: 0.12, squash: 0 });
  k.scene.attach(plate);
  s.audio.play('ceramic_clink', { vol: 0.3, rate: 0.8 });
  await s.view(k.frame(spot.clone().add(new V3(0, 0.04, 0)), { back: 0.36, up: 0.2, fov: 38 }), { duration: 0.8 });
  h = s.hint('click to flip', 'ひっくり返す', () => spot.clone().add(new V3(0, 0.08, 0)), { circle: 50 });
  await s.click(plate, 'flip', 'ひっくり返す', { lift: 0 });
  h.remove();
  // the pair turns over about the rim, a little lift so it clears the table
  const pivot = new THREE.Group();
  pivot.position.set(spot.x, rimY, spot.z);
  k.scene.add(pivot);
  pivot.attach(m); pivot.attach(plate);
  s.audio.play('cloth', { vol: 0.25, rate: 0.8 });
  const turn = new V3(1, 0, 0);
  await tween(0.9, (e) => { pivot.quaternion.setFromAxisAngle(turn, Math.PI * e); pivot.position.y = rimY + Math.sin(e * Math.PI) * 0.05; }, ease.inOut);
  // set it down: the plate, now underneath, comes to rest on the table
  plate.updateWorldMatrix(true, true);
  const dy = spot.y - new THREE.Box3().setFromObject(plate.body).min.y, y0 = pivot.position.y;
  await tween(0.2, (e) => { pivot.position.y = y0 + dy * e; }, ease.in);
  s.audio.play('plate_set', { vol: 0.55 });
  s.rig.shake(0.003);
  k.scene.attach(m); k.scene.attach(plate);
  pivot.removeFromParent();
  plate.quaternion.copy(yaw(0));
  // the cakes, out: rebuilt standing on the plate, the relief on top
  const amount = c.amount ?? s.state.bake?.amount ?? 0.8;
  c.vol.mesh && (c.vol.mesh.visible = false);
  plate.add(c.holder);
  c.holder.position.set(0, P.food_surface ?? 0.0074, 0);
  c.holder.quaternion.identity();
  await c.vol.ops([{ op: 'hexCake', mode: 'unmold', cells: volCells(M), ap: M.ap, top: M.depth, color: BATTER, amount }]);
  if (c.vol.mesh) c.vol.mesh.visible = true;
  const u = c.vol.material.userData.uniforms;
  u.uBake.value = amount; u.uDone.value = 1;
  s.say('Now lift. Straight up. Slowly.', 'まっすぐ、ゆっくり持ちあげて');
  h = s.hint('lift the mold', '型をはずす', () => spot.clone().add(new V3(0, 0.07, 0)), { circle: 50 });
  await s.click(m, 'mold', '型', { lift: 0 });
  h.remove();
  s.audio.play('squeeze', { vol: 0.25, rate: 0.6 });
  const up0 = m.position.clone();
  await tween(0.9, (e) => { m.position.y = up0.y + e * 0.07; }, ease.inOut);
  await arc(m, { pos: B(2.0, 2.9, 0.85), quat: yaw(15) }, { dur: 1.0, height: 0.1, squash: 0 });
  s.audio.play('tray', { vol: 0.15, rate: 2 });
  s.state.plateObj = plate;
  s.state.plated = [c];
  s.say('Look at that. Honeycomb.', 'ほら、はちの巣');
  await wait(0.6);
}

// ------------------------------------------------------------------ 5. honey over, bees on
const BEE_SPOTS = 5;
export async function phaseBees(s) {
  const k = s.k, c = s.state.cookies[0], M = moldSpec(s), plate = s.state.plateObj || k.p.SquarePlate, dip = k.p.HoneyDipper;
  const centre = plate.getWorldPosition(new V3());
  await s.view(k.frame(centre.clone().add(new V3(0, 0.03, 0)), { back: 0.3, up: 0.3, fov: 36 }), { duration: 1.2 });
  s.say('Honey over the top. Let it run down the sides.', '上からはちみつ。側面にたれてもいい');
  let h = s.hint('honey dipper', 'ハニーディッパー', () => dip.getWorldPosition(new V3()).add(new V3(0, 0.02, 0)), { circle: 34 });
  await s.click(dip, 'honey dipper', 'ハニーディッパー');
  h.remove();
  const head = dip.userData.head || dipperInfo(dip);
  const qPour = new THREE.Quaternion().setFromAxisAngle(new V3(0, 0, 1), -Math.PI / 2 + 0.5);
  const hover = (p) => p.clone().add(new V3(0, 0.07, 0)).sub(head.tip.clone().applyQuaternion(qPour));
  await arc(dip, { pos: hover(centre), quat: qPour }, { dur: 0.8, height: 0.06, squash: 0 });
  k.scene.attach(dip);
  const stream = batterStream([214, 128, 18], 0.0011, { color: s.k.kit.honeyMat.color, roughness: 0.05, transmission: 0.85, thickness: 0.003, ior: 1.49, attenuationColor: s.k.kit.honeyMat.attenuationColor, attenuationDistance: 0.006 });
  stream.visible = false;
  k.scene.add(stream);
  h = s.hint('hold and move to drizzle', '押したまま動かして', () => centre.clone().add(new V3(0, 0.05, 0)), { offset: [40, -30] });
  const toLoc = (w) => c.vol.group.worldToLocal(w.clone());
  const topY = M.depth;
  let drizzled = 0, last = null, flow = 0, pend = false;
  const meshTargets = () => (c.vol.mesh ? [c.vol.mesh] : []);
  const rc = new THREE.Raycaster();
  await new Promise((res) => {
    const off = s.game.engine.add((dt) => {
      const on = s.input.down;
      flow += ((on ? 1 : 0) - flow) * (1 - Math.exp(-dt * 6));
      rc.setFromCamera(s.input.ndc, s.game.engine.camera);
      const hit = rc.intersectObjects(meshTargets(), false)[0];
      const aim = hit ? hit.point : centre.clone().add(new V3(0, topY, 0));
      dip.position.lerp(hover(aim), 1 - Math.exp(-dt * 9));
      const tipW = head.tip.clone().applyQuaternion(dip.quaternion).add(dip.position);
      stream.visible = flow > 0.05;
      if (stream.visible) {
        stream.position.copy(tipW);
        stream.scale.set(flow, Math.max(0.005, tipW.y - aim.y), flow);
        stream.userData.u.uT.value += dt * 0.5;
      }
      if (on && hit && !pend && flow > 0.4) {
        const p = toLoc(hit.point);
        if (!last || p.distanceTo(last) > 0.0025) {
          pend = true;
          const a = last && p.distanceTo(last) < 0.015 ? last : p;
          const ops = [{ op: 'add', a: [a.x, a.y + 0.0003, a.z], b: [p.x, p.y + 0.0003, p.z], r: 0.0007, k: 0.0014, paint: HONEY, mat: 6 }, glazeOp(M, 0.85, { c: [p.x, p.z], r: 0.0085 + Math.random() * 0.003 })];
          // over an edge: a drip runs down the side and gathers at the foot
          if (p.y < topY - 0.003 || Math.random() < 0.12) ops.push({ op: 'add', a: [p.x, p.y, p.z], b: [p.x, Math.max(0.0012, p.y - 0.012 - Math.random() * 0.014), p.z], r: 0.0009 + Math.random() * 0.0004, k: 0.001, paint: HONEY, mat: 6 });
          c.vol.ops(ops).then(() => { pend = false; });
          drizzled += last ? p.distanceTo(last) : 0.003;
          last = p;
        }
      }
      if (!on) last = null;
      if (drizzled > 0.22 && flow < 0.05) { off(); res(); }
    });
  });
  h.remove();
  stream.removeFromParent();
  for (const g of [0.55, 0.8, 1]) await c.vol.ops([glazeOp(M, g)]);       // it keeps moving after you stop: levels out, lets go over the edges
  await arc(dip, { pos: k.p.HoneyJar.getWorldPosition(new V3()).add(new V3(-0.03, 0.112, 0)), quat: new THREE.Quaternion().setFromAxisAngle(new V3(0, 0, 1), 0.08) }, { dur: 0.8, height: 0.06, squash: 0 });
  // the bees: white chocolate, made while you were busy; they wait on a sheet of parchment on the board
  s.say('I made the bees. Do not ask how. Put them where they look happy.', 'はちは、わたしがつくった。聞かないで。うれしそうな場所に置いて');
  const board = k.p.Board, bees = [];
  for (let i = 0; i < BEE_SPOTS; i++) {
    const b = k.kit.make('Bee');
    b.position.copy(board.localToWorld(new V3(-0.06 + i * 0.03, 0.012, 0.02 * (i % 2))));
    b.quaternion.copy(yaw(80 + i * 13));
    k.scene.add(b);
    b.userData.prop = 'Bee';
    bees.push(b);
  }
  h = s.hint('click a cake to land a bee', 'ケーキをクリックしてはちを置く', () => centre.clone().add(new V3(0, 0.05, 0)), { offset: [50, -30] });
  let placed = 0;
  await new Promise((res) => {
    const offs = [];
    const done = () => { offs.forEach((f) => f()); res(); };
    offs.push(k.clickable(c.holder, { label: 'land a bee', jp: 'はちを置く', lift: 0, onClick: () => {
      rc.setFromCamera(s.input.ndc, s.game.engine.camera);
      const hit = rc.intersectObjects(meshTargets(), false)[0];
      if (!hit || placed >= bees.length) return;
      const b = bees[placed++];
      const n = hit.face ? hit.face.normal.clone().transformDirection(hit.object.matrixWorld) : new V3(0, 1, 0);
      const q = new THREE.Quaternion().setFromUnitVectors(new V3(0, 1, 0), n.lerp(new V3(0, 1, 0), 0.5).normalize())
        .multiply(new THREE.Quaternion().setFromAxisAngle(new V3(0, 1, 0), Math.random() * Math.PI * 2));
      s.audio.play('cloth', { vol: 0.12, rate: 1.8 });
      arc(b, { pos: hit.point.clone().add(n.clone().multiplyScalar(-0.0006)), quat: q }, { dur: 0.75, height: 0.06, squash: 0.08 }).then(() => {
        c.holder.attach(b);
        c.decor.push(b); c.bees.push(b);
        s.audio.play('ceramic_clink', { vol: 0.05, rate: 2.4 });
        if (placed === 1) s.say('Bzz. Fine, that was cute.', 'ぶーん。…かわいい');
        if (placed >= bees.length) done();
      });
    } }));
    offs.push(k.clickable(plate.parts.SquarePlate_Body || plate, { label: 'done', jp: 'できあがり', lift: 0, onClick: () => { if (placed >= 3) done(); else s.say('At least three. They are a swarm.', '三匹はほしい。群れだから'); } }));
  });
  h.remove();
  for (const b of bees) if (!c.bees.includes(b)) b.removeFromParent();
  s.say('Bees on honeycomb. I could cry.', 'はちの巣に、はち。泣きそう');
}

// ------------------------------------------------------------------ dev skip
export async function skipHoney(s, ph, order) {
  const k = s.k, idx = (p) => order.indexOf(p), at = order.indexOf(ph);
  if (at <= idx('pour')) return;
  const M = moldSpec(s);
  const spot = await moldToFront(s, false);
  const c = newCakes(s);
  await c.vol.ops([batterOp(s, M, M.depth * SPLIT.level, null, { men: 0.0009 })]);
  if (at <= idx('bake')) {
    k.p.Tray.userData.onTable = true;
    k.p.Tray.position.copy(B(1.98, 1.49, TABLE_Y));
    m_onTray(s);
    return;
  }
  for (let i = 0; i < 4; i++) await honeyRise(s, i);
  await honeyFinish(s, 0.82);
  const u = c.vol.material.userData.uniforms; u.uBake.value = 0.82; u.uDone.value = 1;
  s.state.bake = { minutes: 20, amount: 0.82 };
  if (at <= idx('trim')) return;
  await c.vol.ops([{ op: 'clip', c: [HX, M.depth, HX], n: [0, 1, 0] }]);
  // turned out onto the plate
  const plate = k.p.SquarePlate, P = plate.tags;
  plate.position.copy(spot); plate.quaternion.copy(yaw(0)); k.scene.attach(plate);
  plate.add(c.holder);
  c.holder.position.set(0, P.food_surface ?? 0.0074, 0);
  await c.vol.ops([{ op: 'hexCake', mode: 'unmold', cells: volCells(M), ap: M.ap, top: M.depth, color: BATTER, amount: 0.82 }]);
  const m = mold(s); m.position.copy(B(2.0, 2.9, 0.85)); m.quaternion.copy(yaw(15));
  s.state.plateObj = plate; s.state.plated = [c];
  if (at <= idx('bees')) return;
  // honey and bees for the photo and eating skips
  const rnd = mulberry(7);
  const ops = [glazeOp(M, 1)];
  await c.vol.ops(ops);
  const spots = [[1, 0.2], [3, 2.1], [5, 4.0], [0, 1.2]];
  for (const [ci, ang] of spots) {
    const b = k.kit.make('Bee');
    b.userData.prop = 'Bee';
    c.holder.add(b);
    b.position.set(M.cells[ci][0] + (rnd() - 0.5) * 0.01, M.depth, M.cells[ci][2] + (rnd() - 0.5) * 0.01);
    b.quaternion.copy(yaw(THREE.MathUtils.radToDeg(ang)));
    c.decor.push(b); c.bees.push(b);
  }
}
function m_onTray(s) {
  const k = s.k, m = mold(s);
  m.position.copy(k.p.Tray.localToWorld(traySlots(s)[4].local.clone()));
  k.p.Tray.attach(m);
}
function mulberry(a) { return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
