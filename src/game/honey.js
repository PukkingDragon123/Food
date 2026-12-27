import * as THREE from 'three';
import { SkillDial, Meter } from '../ui/qte.js';
import { DoughVolume } from '../food/dough.js';
import { squash, trayToTable, traySlots } from './board.js';
import { tween, wait, arc, ease } from './motion.js';
import { yaw, TABLE_Y } from './kitchen.js';
import { lookFor } from './puff.js';
import { batterStream, batterTongue } from './lemon.js';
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
/** the honey a dipper lifts: a fat glossy skin over its grooved head, the grooves just showing, gathering in a drop at the tip */
function honeyCoat(s, dip) {
  const { c, prof: P, x0, x1, out } = dip.userData.head, pts = [], n = 44, L = x1 - x0, env = (t) => { let m = 0; for (let d = -2; d <= 2; d++) m = Math.max(m, P[Math.max(0, Math.min(P.length - 1, Math.round(t * (P.length - 1)) + d))]); return m; };
  pts.push(new THREE.Vector2(0.0002, -0.0022));
  for (let i = 0; i <= n; i++) { const t = i / n, raw = P[Math.round(t * (P.length - 1))], end = Math.sqrt(Math.max(0, 1 - Math.pow(Math.max(0, Math.abs(t - 0.5) * 2 - 0.86) / 0.14, 2))); pts.push(new THREE.Vector2((env(t) * 0.72 + raw * 0.28 + 0.0011 + 0.0009 * t) * (0.35 + 0.65 * end), t * L)); }
  pts.push(new THREE.Vector2(0.0042, L + 0.0022), new THREE.Vector2(0.0022, L + 0.0050), new THREE.Vector2(0.0003, L + 0.0064));
  const geo = new THREE.LatheGeometry(pts, 36); geo.translate(0, -L / 2, 0); geo.rotateZ(out < 0 ? Math.PI / 2 : -Math.PI / 2); geo.computeVertexNormals();
  const m = new THREE.Mesh(geo, s.k.kit.honeyMat);
  m.position.copy(c);
  m.castShadow = true;
  dip.body.add(m);
  return m;
}

/** Which end is the grooved head, how long, how thick along its length: read off the model itself. */
function dipperInfo(dip) {
  dip.updateWorldMatrix(true, true);
  const inv = new THREE.Matrix4().copy(dip.body.matrixWorld).invert(), box = new THREE.Box3(), all = [], v = new V3(), mx = new THREE.Matrix4();
  dip.body.traverse((o) => { if (!o.isMesh || o.material === honeyOf(dip)) return; const p = o.geometry.attributes.position; mx.multiplyMatrices(inv, o.matrixWorld); for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i).applyMatrix4(mx); all.push(v.x, v.y, v.z); box.expandByPoint(v); } });
  const L = box.max.x - box.min.x, N = 120, bin = new Float32Array(N), bc = Array.from({ length: N }, () => [1, -1, 1, -1]), at = (x) => Math.min(N - 1, Math.floor((x - box.min.x) / L * N));
  for (let i = 0; i < all.length; i += 3) { const q = bc[at(all[i])]; q[0] = Math.min(q[0], all[i + 1]); q[1] = Math.max(q[1], all[i + 1]); q[2] = Math.min(q[2], all[i + 2]); q[3] = Math.max(q[3], all[i + 2]); }
  for (let i = 0; i < N; i++) bin[i] = Math.max(0, bc[i][1] - bc[i][0], bc[i][3] - bc[i][2]) / 2;
  const peak = (a, b) => Math.max(...bin.slice(a, b)), out = peak(0, N / 3 | 0) > peak(N * 2 / 3 | 0, N) ? -1 : 1, R = peak(0, N), order = Array.from({ length: N }, (_, i) => (out < 0 ? i : N - 1 - i));     // from the head's end inward
  let len = 6; while (len < N / 2 && Math.max(bin[order[len]], bin[order[len + 1]], bin[order[len + 2]], bin[order[len + 3]]) > R * 0.5) len++;
  const prof = order.slice(0, len).map((i) => bin[i]).reverse(), hl = len / N * L, end = out < 0 ? box.min.x : box.max.x, ax = [(bc[order[len >> 1]][0] + bc[order[len >> 1]][1]) / 2, (bc[order[len >> 1]][2] + bc[order[len >> 1]][3]) / 2];
  dip.userData.head = { c: new V3(end - out * hl / 2, ax[0], ax[1]), r: R, len: hl, x0: 0, x1: hl, prof, out, tip: new V3(end + out * 0.004, ax[0], ax[1]) };
  return dip.userData.head;
}
const honeyOf = (dip) => dip.userData.honeyMat || null;
/** head down, handle leaning `lean` to the right, whichever way round the model was made */
const headDown = (head, lean) => (head.out > 0 ? new THREE.Quaternion().setFromAxisAngle(new V3(0, 0, 1), -Math.PI / 2 - lean).multiply(new THREE.Quaternion()) : new THREE.Quaternion().setFromAxisAngle(new V3(0, 0, 1), Math.PI / 2 - lean));
/** back in the jar: the head sinks into the honey, the handle leans on the rim */
const inJar = (jar, head) => { const q = headDown(head, 0.42); return { pos: jar.getWorldPosition(new V3()).add(new V3(-0.006, 0.062, 0)).sub(head.c.clone().applyQuaternion(q)), quat: q }; };

/** clear honey, thin: what threads and streams of it are made of */
const honeyLook = (s, thickness) => ({ color: s.k.kit.honeyMat.color, roughness: 0.05, transmission: 0.85, thickness, ior: 1.49, attenuationColor: s.k.kit.honeyMat.attenuationColor, attenuationDistance: 0.006 });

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
  s.say(`The dipper. Twirl it, then ${want} grams.`, `ハニーディッパー。くるっとまわして、${want}g`);
  h = s.hint('honey dipper', 'ハニーディッパー', () => dip.getWorldPosition(new V3()).add(new V3(0, 0.02, 0)), { circle: 34 });
  await s.click(dip, 'honey dipper', 'ハニーディッパー');
  h.remove();
  const head = dipperInfo(dip);
  const jarTop = jar.getWorldPosition(new V3()).add(new V3(0, 0.1, 0));
  // head down into the jar; your circles wind the honey on
  const qDown = headDown(head, 0.10), spun = new THREE.Quaternion();
  const into = (depth, a = 0, r = 0) => jarTop.clone().add(new V3(Math.cos(a) * r, -depth, Math.sin(a) * r)).sub(head.c.clone().applyQuaternion(dip.quaternion));
  s.view(k.frame(jarTop.clone().add(new V3(0, -0.012, 0)), { back: 0.25, up: 0.27, fov: 36 }), { duration: 1.1 });
  await arc(dip, () => ({ pos: jarTop.clone().add(new V3(0, 0.04, 0)).sub(head.c.clone().applyQuaternion(qDown)), quat: qDown }), { dur: 0.8, height: 0.08, squash: 0 });
  k.scene.attach(dip);
  await tween(0.45, (e) => dip.position.copy(into(-0.04 + 0.085 * e)), ease.inOut);
  s.audio.play('spoon_stir', { vol: 0.25, rate: 0.6 });
  dip.userData.honeyMat = s.k.kit.honeyMat; const coat = honeyCoat(s, dip);
  coat.scale.set(1, 0.5, 0.5);
  const jarAt = () => jarTop.clone().add(new V3(0, -0.02, 0)), gw = s.ov.gesture('circle', { anchor: jarAt, size: 44 }), swish = s.audio.loop('spoon_stir', { vol: 0, bus: 'sfx', fadeIn: 0.1 });
  h = s.hint('hold and twirl', '押したまま、くるくる', () => jarTop.clone().add(new V3(0.04, 0, 0)), { offset: [24, -10] });
  let wound = 0, twist = 0, turnA = -1, was = null;
  await new Promise((res) => {
    const off = s.game.engine.add((dt) => {
      const o = s.ov.project(jarAt()), a = Math.atan2(s.input.px.y - o.y, s.input.px.x - o.x), on = s.input.down; let da = 0;
      if (on && was != null) da = THREE.MathUtils.clamp(Math.atan2(Math.sin(a - was), Math.cos(a - was)), -dt * 14, dt * 14); was = on ? a : null;
      twist += ((on ? Math.max(Math.abs(da) / Math.max(dt, 1e-3), 0.9) : 0) - twist) * (1 - Math.exp(-dt * 6));      // thick honey: it takes up your hand slowly
      turnA += twist * dt * (Math.sign(da) || 1) * 0.8; wound = Math.min(1, wound + twist * dt / 13); if (wound > 0.12) gw.remove();
      dip.quaternion.copy(qDown).multiply(spun.setFromAxisAngle(new V3(1, 0, 0), wound * 15)); dip.position.copy(into(0.045 - 0.012 * wound, turnA, 0.0045 * Math.min(1, twist / 3)));
      { const q = 0.5 + 0.5 * wound; coat.scale.set(1, q, q); } swish.set(Math.min(0.32, twist * 0.06), 0.08); swish.setRate?.(0.55 + Math.min(0.25, twist * 0.03));
      if (wound >= 1) { off(); res(); }
    });
  });
  h.remove(); gw.remove(); swish.stop(0.3); s.audio.play('squeeze', { vol: 0.25, rate: 0.7 });
  // up it comes, fat with honey, a thread still holding on to the jar
  const thread = batterStream([214, 128, 18], 0.0013, honeyLook(s, 0.004)); k.scene.add(thread);
  s.view(bowlView(s), { duration: 1.4 });
  await tween(0.75, (e) => { dip.position.copy(into(0.033 - 0.115 * e)); dip.rotateOnAxis(new V3(1, 0, 0), 0.05); const tp = head.tip.clone().applyQuaternion(dip.quaternion).add(dip.position), d = tp.y - jarTop.y + 0.04, w = Math.max(0, 1.2 - e * 0.95); thread.visible = d > 0.008; thread.position.copy(tp); thread.scale.set(w, Math.max(0.005, d), w); thread.userData.u.uT.value += 0.01; }, ease.inOut);
  tween(0.3, (e) => { thread.scale.x = thread.scale.z = 0.25 * (1 - e) + 0.001; }).then(() => { thread.removeFromParent(); });
  // over the bowl, tip down a little: follow the pointer over the bowl while it pours
  const C = s.bowl.center();
  const qPour = headDown(head, 0.5);
  const tipAt = (p) => p.clone().sub(head.tip.clone().applyQuaternion(qPour));
  const hover = C.clone().add(new V3(0, 0.13, 0));
  await arc(dip, { pos: tipAt(hover), quat: qPour }, { dur: 0.8, height: 0.04, squash: 0 });
  const stream = batterStream([214, 128, 18], 0.0014, honeyLook(s, 0.004));
  stream.visible = false;
  k.scene.add(stream);
  if (!s.scale.on) s.scale.power(true); else s.scale.zero();                    // the bowl on zero: the scale itself counts the honey
  h = s.hint(`hold: ${want} g`, `押して、${want}g`, () => hover.clone(), { offset: [40, -30] });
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
        { const q = Math.max(0.6, 1 - grams / want * 0.3); coat.scale.set(1, q, q); }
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
  // the dipper goes back in the jar
  await arc(dip, inJar(jar, head), { dur: 0.9, height: 0.12, squash: 0 });
  coat.scale.setScalar(0.8);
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
  s.ov.keepClear([-0.05, 0, 0.05].map((x) => () => spot.clone().add(new V3(x, 0.02, 0.02))));
  await s.view(k.frame(spot.clone().add(new V3(0, 0.024, -0.016)), { back: 0.215, up: 0.27, fov: 38 }), { duration: 1.3 });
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
  // your hand aims the lip: it leans toward whichever cell it is over, and pours as long as you hold.
  // a pencilled line in every cell shows two thirds; more than that and its crown stands taller in the oven
  const N = M.cells.length, want = new Array(N).fill(0), ok = (i) => want[i] >= full * 0.88, most = Math.min(M.depth * 0.92, full * 1.38), lines = new THREE.Group(), lm = new THREE.LineBasicMaterial({ color: 0x4a2c14, transparent: true, opacity: 0.75 });
  for (const [x, , z] of M.cells) { const g = new THREE.BufferGeometry().setFromPoints(Array.from({ length: 6 }, (_, i) => new V3(x + Math.cos(i * Math.PI / 3) * (M.rc - 0.0006), M.floor + full, z + Math.sin(i * Math.PI / 3) * (M.rc - 0.0006)))); lines.add(new THREE.LineLoop(g, lm)); }
  m.add(lines);
  await arc(bowlObj, pose(cellW(1), 0.55), { dur: 1.0, height: 0.1, squash: 0 });
  k.scene.attach(bowlObj);
  let todo = 1;
  h = s.hint('hold to pour, to the line', '押して、線まで', () => cellW(0).add(new V3(0.062, 0, 0.012)), { offset: [22, 6] });
  const paw = s.ov.gesture('tap', { anchor: () => cellW(todo), size: 30 });
  const loop = s.audio.loop('spoon_stir', { vol: 0, bus: 'sfx', fadeIn: 0.05 });
  let tilt = 0.55, pouring = 0, count = 0, ci = 1, base = null;
  const meter = new Meter(s.ov, { icon: 'i_hexmold', beads: N }), tongue = batterTongue(s, BATTER);
  const g0 = s.bowl.grams, tgt = cellW(1), rim = tgt.y, aim = tgt.clone(), mid = cellW(0);
  await new Promise((res) => {
    const off = s.game.engine.add((dt) => {
      const p0 = s.input.planeHit(new V3(0, 1, 0), new V3(0, rim, 0));
      if (p0 && !base) base = p0.clone(); if (p0 && base && p0.distanceTo(base) > 0.004) base.set(9, 9, 9);          // until you move, it waits over the first cell
      if (p0 && base && base.x === 9) {
        const d = p0.sub(mid); d.y = 0; if (d.length() > 0.05) d.setLength(0.05); aim.copy(mid).add(d);
        let bd = 1; for (let i = 0; i < N; i++) { const q = cellW(i), e = Math.hypot(q.x - aim.x, q.z - aim.z); if (e < bd) { bd = e; ci = i; } } aim.lerp(cellW(ci), 0.72);
      }
      tgt.lerp(aim, 1 - Math.exp(-dt * 11));
      let near = ci, bd = 1; for (let i = 0; i < N; i++) { const q = cellW(i), e = Math.hypot(q.x - tgt.x, q.z - tgt.z); if (e < bd) { bd = e; near = i; } }      // where the stream really falls
      const on = s.input.down && want[near] < most && !(count === N && want.every((w) => w >= full));
      pouring += ((on ? 1 : 0) - pouring) * (1 - Math.exp(-dt * (on ? 9 : 13)));
      tilt += ((on ? 0.98 : 0.6) - tilt) * (1 - Math.exp(-dt * 7));
      const p = pose(tgt, tilt); bowlObj.position.copy(p.pos); bowlObj.quaternion.copy(p.quat);
      loop.set(pouring * 0.4, 0.05); loop.setRate?.(0.8 + 0.55 * Math.min(1.2, want[near] / full));            // a cell sings higher as it fills
      const lipW = lipL.clone().applyQuaternion(p.quat).add(p.pos), run = tongue.reach(s.input.down ? 1 : 0.25, dt);
      stream.visible = pouring > 0.05 && run > 0.5;
      if (stream.visible) {
        const surf = m.localToWorld(new V3(0, M.floor + (c.level[near] || 0), 0)).y, w = pouring * (0.8 + 0.2 * Math.sin(stream.userData.u.uT.value * 5));
        stream.position.copy(lipW);
        stream.scale.set(w, Math.max(0.005, lipW.y - surf), w);
        stream.userData.u.uT.value += dt;
        const was = ok(near); want[near] = Math.min(most, want[near] + dt * pouring * full / 0.85);             // on the clock; the batter follows
        if (!was && ok(near)) { count++; meter.count(count); s.audio.play('squeeze', { vol: 0.2, rate: 0.8 + count * 0.05 }); }
      }
      if (ok(todo)) { const n = [1, 2, 3, 4, 5, 6, 0].find((i) => !ok(i)); if (n !== undefined) todo = n; }
      const up = want.map((w, i) => i).filter((i) => want[i] > (c.level[i] || 0) + 1e-6);
      if (!c.vol.busy && up.length) {
        c.vol.ops(up.map((i) => { c.level[i] = want[i]; return batterOp(s, M, want[i], [i], { men: 0.0012 * Math.min(1, want[i] / full) }); }));
        const used = Math.min(1, c.level.reduce((x, y) => x + (y || 0), 0) / (full * 7));      // what leaves the bowl is gone from it: a smear stays behind
        s.bowl.vol.group.scale.y = 1 - 0.84 * used; s.bowl.grams = g0 * (1 - 0.93 * used);
      }
      if (count === N && pouring < 0.05 && !c.vol.busy && !up.length) { off(); res(); }
    });
  });
  loop.stop(0.2); meter.remove(); tongue.remove(); lines.removeFromParent(); lm.dispose();
  h.remove(); paw.remove();
  { const even = want.every((w) => w > full * 0.9 && w < full * 1.14), q = s.ov.project(mid); s.ov.word(even ? 'perfect' : 'nice', q.x, q.y - innerHeight * 0.2); if (even) s.ov.burst(q.x, q.y, 'star', 10, 170); else if (Math.max(...want) > full * 1.25) s.say('That one will wear a hat.', 'ひとつ、帽子みたいになるよ'); }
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
  await c.vol.ops(want.map((w, i) => batterOp(s, M, w, [i], { men: 0.0009 })));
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
  const full = M.depth * SPLIT.level;       // a fuller cell climbs higher
  return c.vol.ops(M.cells.map((_, i) => { const l = c.level[i] || full; return { op: 'hexCake', mode: 'rise', only: [i], cells: volCells(M), ap: M.ap, top: M.depth, level: l, rise, dome: THREE.MathUtils.clamp(0.0075 + (l / full - 1) * 0.012, 0.0045, 0.0105), color: BATTER }; }));
}
export async function honeyFinish(s, amount) {
  const c = s.state.cookies[0];
  c.amount = amount;
  lookFor(c.vol, { uWet: 0, uGloss: 0.05 });
  await c.vol.ops([{ op: 'prepBake' }], { nomesh: true });
  await c.vol.ops([{ op: 'finishBake', amount, spread: 0, sink: 0, round: 0.0008, wobble: 0 }]);
}

// ------------------------------------------------------------------ 4. level the crowns, turn them out
/** The crowns as pieces of their own: the same voxels above the rim, one mesh per cake, so each comes away on the blade. */
async function crownsOff(c, M) {
  const up = new DoughVolume(DIMS, H); await up.importData(await c.vol.exportData());
  const a = c.vol.material.userData.uniforms, b = up.material.userData.uniforms; for (const key of Object.keys(a)) if (b[key] && a[key].value !== undefined) b[key].value = a[key].value?.clone ? a[key].value.clone() : a[key].value;
  up.material.sheen = c.vol.material.sheen;
  await Promise.all([c.vol.ops([{ op: 'clip', c: [HX, M.depth, HX], n: [0, 1, 0] }]), up.ops([{ op: 'clip', c: [HX, M.depth, HX], n: [0, -1, 0], k: 0.0003 }])]);
  const g = up.mesh.geometry, pos = g.attributes.position, idx = g.index.array, cells = volCells(M), of = new Uint8Array(pos.count), lists = cells.map(() => []);
  for (let i = 0; i < pos.count; i++) { let bd = 1e9; cells.forEach(([x, z], n) => { const d = (pos.getX(i) - x) ** 2 + (pos.getZ(i) - z) ** 2; if (d < bd) { bd = d; of[i] = n; } }); }
  for (let i = 0; i < idx.length; i += 3) lists[of[idx[i]]].push(idx[i], idx[i + 1], idx[i + 2]);
  const list = cells.map(([x, z], i) => {
    const q = new THREE.BufferGeometry(); for (const [n, at] of Object.entries(g.attributes)) q.setAttribute(n, at); q.setIndex(lists[i]); q.boundingSphere = new THREE.Sphere(new V3(x, M.depth, z), 0.03);
    const mesh = new THREE.Mesh(q, up.material), piv = new THREE.Group(); mesh.castShadow = mesh.receiveShadow = true; mesh.position.set(-x, -M.depth, -z); piv.add(mesh); piv.position.set(x - HX, M.depth, z - HX); c.holder.add(piv);
    return { piv, x: x - HX, z: z - HX, t: 0, off: false };
  });
  return { list, dispose() { list.forEach((q) => q.piv.removeFromParent()); up.dispose(); } };
}

export async function phaseTrim(s) {
  const k = s.k, m = mold(s), c = s.state.cookies[0], M = moldSpec(s);
  const spot = B(1.6, 1.42, TABLE_Y);
  await arc(m, { pos: spot, quat: yaw(0) }, { dur: 1.1, height: 0.14, squash: 0.02 });
  k.scene.attach(m);
  s.ov.keepClear([-0.06, 0, 0.06].map((x) => () => spot.clone().add(new V3(x, 0.04, 0))));
  await s.view(k.frame(spot.clone().add(new V3(-0.012, 0.03, 0)), { back: 0.235, up: 0.165, fov: 36 }), { duration: 1.2 });
  s.say('Crowns off, level with the rim, so they stand flat. The scraps are mine.', 'ふちに合わせて平らに切って。切れはしは、わたしの');
  const knife = k.p.Knife, making = knife && crownsOff(c, M);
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
  h = s.hint('drag the knife across', 'ナイフをすべらせる', () => spot.clone().add(new V3(0.066, 0.02, 0.012)), { offset: [22, 0] });
  const g = s.ov.gesture('drag-right', { anchor: () => at(0), size: 40 });
  const tops = await making, crumb = (q, n = 2) => { for (let i = 0; i < n; i++) s.game.drops.spawn(q.clone().add(new V3((Math.random() - 0.5) * 0.02, 0, (Math.random() - 0.5) * 0.03)), new V3((Math.random() - 0.3) * 0.12, 0.12 + Math.random() * 0.15, (Math.random() - 0.3) * 0.16), 0.0005 + Math.random() * 0.0007, [226, 176, 92]); };
  let x = x0, saw = 0, grip = null, heard = x0, fell = 0; const meter = new Meter(s.ov, { icon: 'i_knife' });
  await new Promise((res) => {
    const off = s.game.engine.add((dt) => {
      // the blade follows the hand's sideways travel from where the press began; it only goes forward
      const x1b = x;
      if (s.input.down) {
        if (!grip) grip = { px: s.input.px.x, x };
        const want = THREE.MathUtils.clamp(grip.x + (s.input.px.x - grip.px) / innerWidth * 0.34, x0, x1 + 0.01);
        x = Math.min(x + dt * 0.16, Math.max(x, x + (want - x) * Math.min(1, dt * 10)));         // sponge pushes back: hurry and the blade still takes its time
        saw += dt;
      } else grip = null;
      if (x > x1b + 1e-5 && grip) saw += dt;
      meter.set((x - x0) / (x1 - x0)); knife.position.copy(at(x)).add(new V3(0, 0, Math.sin(saw * 15) * 0.006));
      for (const q of tops.list) {
        if (q.off) continue;
        q.t = THREE.MathUtils.clamp((x - q.x + M.ap) / (M.ap * 2.1), 0, 1);             // the edge goes under it and it rides up on the blade
        q.piv.position.y = M.depth + 0.0012 * Math.min(1, q.t * 6) + 0.0045 * q.t * q.t; q.piv.rotation.set(Math.sin(saw * 15) * 0.02 * q.t, 0, -0.16 * q.t);
        if (q.t >= 1) {                                                                 // through: it slides off behind the knife and tumbles down beside the mold
          q.off = true; const i = fell++, w = q.piv.getWorldPosition(new V3()); crumb(w, 5); s.audio.play('crumbs', { vol: 0.3, rate: 1 + Math.random() * 0.3 });
          arc(q.piv, { pos: spot.clone().add(new V3(-0.105 - (i % 2) * 0.026 + (i > 4 ? 0.013 : 0), 0.0012 + (i > 4 ? 0.009 : 0), -0.03 + (i % 5 >> 1) * 0.036)), quat: new THREE.Quaternion().setFromEuler(new THREE.Euler((Math.random() - 0.5) * 0.12, Math.random() * 6, (Math.random() - 0.5) * 0.12)) }, { dur: 0.6, height: 0.035, squash: 0.08 }).then(() => s.audio.play('cloth', { vol: 0.12, rate: 1.4 }));
        }
      }
      if (x > heard + 0.011) { heard = x; s.audio.play('knife_cut', { vol: 0.2, rate: 1.2 + Math.random() * 0.2 }); crumb(at(x), 1); if (x - x0 > 0.03) g.remove(); }
      if (x >= x1) { off(); res(); }
    });
  });
  h.remove(); g.remove(); meter.remove();
  await wait(0.35);
  await arc(knife, { pos: B(1.3, 2.74, 0.85 + (knife.tags?.thick ?? 0.005)), quat: new THREE.Quaternion() }, { dur: 0.9, height: 0.1, squash: 0 });
  s.game.hedgehog?.react('happy');
  s.say('Mine. All mine.', 'わたしの。ぜんぶ');
  // and off they go, one after another, over the edge of the picture
  const cam = s.game.engine.camera, out = cam.localToWorld(new V3(-0.34, 0.02, -0.4));
  await Promise.all(tops.list.map((q, i) => wait(0.25 + i * 0.13).then(() => { s.audio.play('cloth', { vol: 0.12, rate: 1.7 + i * 0.05 }); return arc(q.piv, { pos: out.clone(), quat: new THREE.Quaternion().setFromEuler(new THREE.Euler(2, i, 1)) }, { dur: 0.45, height: 0.05, squash: 0 }); })));
  s.audio.play('crumbs', { vol: 0.35, rate: 1.3 }); tops.dispose();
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
  h = s.hint('hold and turn it over', '押したまま、上へ返す', () => spot.clone().add(new V3(0.07, 0.03, 0)), { offset: [20, 0] });
  // the pair turns over about the rim, a little lift so it clears the table
  const pivot = new THREE.Group();
  pivot.position.set(spot.x, rimY, spot.z);
  k.scene.add(pivot);
  pivot.attach(m); pivot.attach(plate);
  // plate and mold in both hands: they turn as far as you bring them, and past the top their own weight takes them over
  const turn = new V3(-1, 0, 0), gf = s.ov.gesture('drag-up', { anchor: () => spot.clone().add(new V3(0, 0.05, 0)), size: 52 }), hold = (a) => { pivot.quaternion.setFromAxisAngle(turn, a); pivot.position.y = rimY + Math.sin(a) * 0.052; };
  let a = 0; { let got = 0, was = null, rub = 0; await new Promise((res) => {
    const off = s.game.engine.add((dt) => {
      const y = s.input.down ? s.input.px.y : null; if (y != null) { if (was != null) got += Math.max(0, was - y) / (innerHeight * 0.42); got = Math.min(1, got + dt * 0.12); was = y; } else was = null;
      const a1 = a; a += (got * 1.9 - a) * (1 - Math.exp(-dt * 9)); hold(a); rub += Math.abs(a - a1); if (rub > 0.35) { rub = 0; s.audio.play('cloth', { vol: 0.16, rate: 0.8 + a * 0.15 }); } if (a > 0.3) gf.remove();
      if (a > 1.62) { off(); res(); }
    }); }); }
  h.remove(); gf.remove(); { const a0 = a; await tween(0.42, (e) => hold(a0 + (Math.PI - a0) * e), (t) => t * t); }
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
  h = s.hint('hold and peel it up', '押したまま、上へ', () => spot.clone().add(new V3(0.07, 0.03, 0)), { offset: [20, 0] });
  // silicone: it stretches and clings to the cakes, then lets go with a pop
  const up0 = m.position.clone(), HM = M.floor + M.depth, gl = s.ov.gesture('drag-up', { anchor: () => spot.clone().add(new V3(0, 0.05, 0)), size: 48 }), r0 = m.quaternion.clone(); let pull = 0, seen = 0, free = 0, hop = 0;
  { let was = null, eek = 0; await new Promise((res) => {
    const off = s.game.engine.add((dt) => {
      const y = s.input.down ? s.input.px.y : null; if (y != null) { const d = was != null ? Math.max(0, was - y) : 0; pull = Math.min(1, pull + d / (innerHeight * 0.5) + dt * 0.12); eek += d; was = y; } else was = null;
      seen += (pull - seen) * (1 - Math.exp(-dt * 12)); const st = free ? 0 : Math.min(1, seen / 0.5); hop += ((free ? 1 : 0) - hop) * (1 - Math.exp(-dt * 10));
      const sy = 1 + 0.16 * st * st + (free ? 0.10 * Math.exp(-free * 7) * Math.cos(free * 30) : 0), sx = 1 - 0.035 * st; m.scale.set(sx, sy, sx);
      m.position.y = up0.y + (sy - 1) * HM + (free ? 0.014 * hop + 0.05 * Math.max(0, seen - 0.5) * 2 : 0); m.quaternion.copy(r0).multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(0.02 * Math.sin(seen * 40) * st, 0, 0.03 * Math.sin(seen * 26) * st)));
      if (!free && eek > innerHeight * 0.08) { eek = 0; s.audio.play('squeeze', { vol: 0.12, rate: 1.7 + seen }); } if (pull > 0.1) gl.remove();
      if (free) free += dt; else if (seen > 0.5) { free = 1e-3; pull = Math.max(pull, 0.6); s.audio.play('squeeze', { vol: 0.45, rate: 0.6 }); s.audio.play('wood_tap', { vol: 0.15, rate: 0.7 }); s.rig.shake(0.002); squash(c.holder, 0.09, 0.6); }
      if (free && pull >= 1 && seen > 0.98) { off(); res(); }
    }); }); }
  h.remove(); gl.remove(); m.scale.setScalar(1); m.quaternion.copy(r0);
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
  s.ov.keepClear([-0.06, 0, 0.06].map((x) => () => centre.clone().add(new V3(x, 0.02, 0))));
  await s.view(k.frame(centre.clone().add(new V3(-0.012, 0.03, 0)), { back: 0.3, up: 0.3, fov: 36 }), { duration: 1.2 });
  s.say('Honey over the top. Let it run down the sides.', '上からはちみつ。側面にたれてもいい');
  let h = s.hint('honey dipper', 'ハニーディッパー', () => dip.getWorldPosition(new V3()).add(new V3(0, 0.02, 0)), { circle: 34 });
  await s.click(dip, 'honey dipper', 'ハニーディッパー');
  h.remove();
  const head = dip.userData.head || dipperInfo(dip);
  const qPour = headDown(head, 0.5);
  const hover = (p) => p.clone().add(new V3(0, 0.07, 0)).sub(head.tip.clone().applyQuaternion(qPour));
  await arc(dip, { pos: hover(centre), quat: qPour }, { dur: 0.8, height: 0.06, squash: 0 });
  k.scene.attach(dip);
  const stream = batterStream([214, 128, 18], 0.0011, honeyLook(s, 0.003));
  stream.visible = false;
  k.scene.add(stream);
  h = s.hint('hold and move to drizzle', '押したまま動かして', () => centre.clone().add(new V3(0.07, 0.03, 0.01)), { offset: [24, 0] });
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
  await arc(dip, inJar(k.p.HoneyJar, head), { dur: 0.9, height: 0.12, squash: 0 });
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
  s.view(k.frame(centre.clone().add(new V3(-0.016, 0.022, 0)), { back: 0.225, up: 0.235, fov: 36 }), { duration: 1.2 });
  h = s.hint('click: a bee lands', 'クリックで、とまる', () => centre.clone().add(new V3(0.06, 0.02, 0.02)), { offset: [24, 0] });
  let placed = 0, air = null, tt = 0; const vel = new V3(), away = centre.clone().add(new V3(-0.05, 0.075, 0.02)), upY = new V3(0, 1, 0);
  // the next bee takes off by itself and follows you about, bobbing, nose first
  const takeOff = () => { const b = bees[placed]; if (b) { air = { b, k: 0, yaw: 0 }; s.audio.play('cloth', { vol: 0.08, rate: 2.2 }); } };
  await wait(0.5); takeOff();
  const fly = s.game.engine.add((dt) => {
    if (!air) return; tt += dt; air.k = Math.min(1, air.k + dt * 1.6);
    rc.setFromCamera(s.input.ndc, s.game.engine.camera); const hit = rc.intersectObjects(meshTargets(), false)[0], over = hit ? hit.point.clone().add(new V3(0, 0.013, 0)) : s.input.planeHit(upY, centre.clone().add(new V3(0, 0.055, 0))) || away.clone(), d = over.clone().sub(centre).setY(0); if (d.length() > 0.11) over.copy(d.setLength(0.11).add(centre).setY(over.y));
    over.y += Math.sin(tt * 5.2) * 0.0022; over.x += Math.sin(tt * 3.1) * 0.002;
    const p0 = air.b.position.clone(); air.b.position.lerp(over, 1 - Math.exp(-dt * (2 + 7 * air.k))); vel.lerp(air.b.position.clone().sub(p0).divideScalar(Math.max(dt, 1e-3)), 0.2);
    if (Math.hypot(vel.x, vel.z) > 0.02) { const want = Math.atan2(-vel.z, vel.x) + (air.b.tags?.nose ?? 0); air.yaw += Math.atan2(Math.sin(want - air.yaw), Math.cos(want - air.yaw)) * (1 - Math.exp(-dt * 6)); }
    air.b.quaternion.setFromEuler(new THREE.Euler(Math.sin(tt * 21) * 0.05, air.yaw, Math.sin(tt * 17) * 0.06, 'YXZ'));
  });
  await new Promise((res) => {
    const offs = [];
    const done = () => { offs.forEach((f) => f()); fly(); res(); };
    offs.push(k.clickable(c.holder, { label: 'land a bee', jp: 'はちを置く', lift: 0, onClick: () => {
      rc.setFromCamera(s.input.ndc, s.game.engine.camera);
      const hit = rc.intersectObjects(meshTargets(), false)[0];
      if (!hit || !air || placed >= bees.length) return;
      const b = air.b, yw = air.yaw; air = null; placed++;
      const n = hit.face ? hit.face.normal.clone().transformDirection(hit.object.matrixWorld) : new V3(0, 1, 0);
      const q = new THREE.Quaternion().setFromUnitVectors(new V3(0, 1, 0), n.lerp(new V3(0, 1, 0), 0.5).normalize())
        .multiply(new THREE.Quaternion().setFromAxisAngle(new V3(0, 1, 0), yw));
      arc(b, { pos: hit.point.clone().add(n.clone().multiplyScalar(-0.0006)), quat: q }, { dur: 0.32, height: 0.004, squash: 0.16 }).then(() => {
        c.holder.attach(b);
        c.decor.push(b); c.bees.push(b);
        s.audio.play('ceramic_clink', { vol: 0.05, rate: 2.4 }); s.audio.play('squeeze', { vol: 0.08, rate: 2.4 }); squash(c.holder, 0.012, 0.3);
        if (placed === 1) s.say('Bzz. Fine, that was cute.', 'ぶーん。…かわいい');
        if (placed >= bees.length) done(); else takeOff();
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
