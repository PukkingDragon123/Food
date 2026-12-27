import * as THREE from 'three';
import { EggDial, WhiskRing, SkillDial } from '../ui/qte.js';
import { B } from '../core/assets.js';
import { TABLE_Y, yaw } from './kitchen.js';
import { Bowl } from './bowl.js';
import { tween, wait, arc, ease, spring } from './motion.js';
import { HOME } from './session.js';
import { fault } from './fails.js';

const UP = new THREE.Vector3(0, 1, 0);
const Z = new THREE.Vector3(0, 0, 1);

export function bowlView(s) { return s.k.frame(s.bowl.center().add(new THREE.Vector3(0.012, 0.062, 0)), { back: 0.35, up: 0.335, side: 0, fov: 41 }); }

/** Turn the scale on (its real ON/OFF button). */
export async function scaleOn(s) {
  if (s.scale.on) return;
  const btn = s.scale.buttons['ON/OFF'] || s.k.p.Scale;
  const at = () => btn.getWorldPosition(new THREE.Vector3());
  const h = s.hint('switch the scale on', 'はかりをオン', at, { offset: [-170, 10] });
  const g = s.ov.gesture('tap', { anchor: at, size: 30 });
  await s.click(s.k.p.Scale, 'scale', 'はかり', { lift: 0.0015 });
  h.remove(); g.remove();
  s.scale.power(true);
  await wait(0.7);
}

/** Hold-to-pour with a real container: tilt follows how long and how high you drag. */
export async function pourInto(s, name, target, { kind, label, jp }) {
  const bag = s.k.p[name];
  const home = { pos: bag.position.clone(), quat: bag.quaternion.clone() };
  const bb = new THREE.Box3().setFromObject(bag.body);
  const hTop = bb.max.y - bag.position.y;
  const mouthLocal = new THREE.Vector3(0, hTop * 0.98, 0);
  const C = s.bowl.center();
  const rest = C.clone().add(new THREE.Vector3(0.13, 0.11, 0.02));
  const st = { tilt: { x: 0, v: 0 }, want: 0, holding: false, y0: 0 };
  const pose = (tilt) => {
    const q = new THREE.Quaternion().setFromAxisAngle(Z, tilt).multiply(yaw(-90));
    const k = Math.min(1, tilt / 1.75);
    const M = rest.clone().lerp(C.clone().add(new THREE.Vector3(0.03, 0.115, 0.005)), k);   // mouth glides over the bowl as it tips
    const pos = M.clone().sub(mouthLocal.clone().applyQuaternion(q));
    return { pos, quat: q };
  };
  await arc(bag, pose(0.15), { dur: 0.8, height: 0.08, squash: 0 });
  const h = s.hint(`hold to pour · ${target}g`, `長押しで注ぐ · ${target}g`, () => rest.clone().add(new THREE.Vector3(0.02, 0.1, 0)), { offset: [10, -20] });
  const g = s.ov.gesture('tilt', { anchor: () => rest.clone().add(new THREE.Vector3(0, 0.05, 0)), size: 46 });
  const start = s.bowl.parts[kind] || 0;
  const dial = new SkillDial(s.ov, s.game.engine, { anchor: () => C, art: 'i_' + kind, max: target * 1.7, zones: [['good', target * 0.85, target * 1.18], ['best', target * 0.95, target * 1.06], ['bad', target * 1.4, target * 1.7]], read: `0 g<small>${target} g</small>` });
  if (s.scale.on && Math.abs(s.scale.grams()) > 0.5) s.scale.zero();            // the display starts from nought: what it says is what you added
  s.bowl.startPour(kind, () => bag.localToWorld(mouthLocal.clone().add(new THREE.Vector3(0, 0, 0))).add(new THREE.Vector3(0, 0, 0)),
    () => (st.tilt.x < 1.25 ? 0 : (st.tilt.x - 1.25) / 0.6 * (kind === 'flour' ? 34 : 24)));
  const offIn = s.input.on((t) => {
    if (t === 'down') { st.holding = true; st.y0 = s.input.px.y; g.remove(); }
    if (t === 'up') st.holding = false;
  });
  if (s.input.down) { st.holding = true; st.y0 = s.input.px.y; }      // already pressing when the bag arrives: that counts
  let settled = 0;
  await new Promise((res) => {
    const off = s.game.engine.add((dt) => {
      const drag = st.holding ? THREE.MathUtils.clamp((st.y0 - s.input.px.y) / 220, -0.35, 0.45) : 0;
      st.want = st.holding ? 1.62 + drag : 0.15;
      spring(st.tilt, st.want, dt, 1.8, 0.8);
      const p = pose(st.tilt.x);
      bag.position.copy(p.pos); bag.quaternion.copy(p.quat);
      const got = (s.bowl.parts[kind] || 0) - start;
      dial.set(got, null, `${Math.round(got)} g<small>${target} g</small>`);
      settled = !st.holding && got >= target * 0.85 ? settled + dt : 0;
      if (settled > 1.0) { off(); res(); }
    });
  });
  offIn(); h.remove(); g.remove();
  s.bowl.stopPour();
  const got = Math.round((s.bowl.parts[kind] || 0) - start), how = dial.set(got).cheer(dial.read(got) === 'bad' || got > target * 1.18 ? 'oops' : dial.read(got)); dial.remove(900); if (how === 'best') s.game.profile.stat('pour_perfect');
  if (got > target * 1.3) s.say(`${got} grams. I said ${target}. We will see.`, `${got}g？ ${target}gって言ったのに`);
  await arc(bag, home, { dur: 0.8, height: 0.08, squash: 0.04 });
  s.k.scene.attach(bag);
  return got;
}

/**
 * Stirring tool in the bowl. Hold the button to dip it in; the stroke you draw is the stroke that
 * happens to the batter, scaled by how fast you move. Resolves when `travel` metres of work are done.
 */
export async function stir(s, name, { travel, mix = 0.3, puff = 0, toward, towardK = 0.04, flourKeep = 0.9, r = 0.02, sound = 'whisk', onFirst, hintText, hintJp, flow = 0, frames = 'bowl' }) {
  travel *= 2.4;                                  // six or seven good seconds of it: long enough to find the rhythm
  const tool = s.k.p[name];
  const home = { pos: tool.position.clone(), quat: tool.quaternion.clone(), parent: tool.parent };
  const C = s.bowl.center();
  const isWhisk = name === 'Whisk';
  // the handle leans to your side and tips over as the wrist goes round, so it never knocks the rim; dir only turns it in the fingers
  const holdQ = (lean, dir) => { const x = THREE.MathUtils.clamp(tip.x - C.x, -0.08, 0.08), z = THREE.MathUtils.clamp(tip.z - C.z, -0.08, 0.08); return new THREE.Quaternion().setFromEuler(new THREE.Euler(0.40 - z * 3.4 + lean.y, 0, -0.38 + x * 3.4 + lean.x)).multiply(new THREE.Quaternion().setFromAxisAngle(UP, dir)); };
  // the tool body is authored lying down; stand it up: whisk wires down, spatula blade down
  const tipOff = isWhisk ? new THREE.Vector3(0, -0.15, 0) : new THREE.Vector3(0, -0.09, 0);
  tool.body.quaternion.copy(isWhisk ? new THREE.Quaternion() : new THREE.Quaternion().setFromEuler(new THREE.Euler(-Math.PI / 2, 0, 0)));
  tool.body.position.set(0, 0, 0);
  const tipTarget = C.clone().add(new THREE.Vector3(0, 0.05, 0));
  const tip = tipTarget.clone();
  const vel = new THREE.Vector3();
  const place = (lean = new THREE.Vector2(), dir = 0) => {
    const q = holdQ(lean, dir);
    tool.quaternion.copy(q);
    tool.position.copy(tip).sub(tipOff.clone().applyQuaternion(q));
  };
  await arc(tool, () => { const q = holdQ(new THREE.Vector2(), 0); return { pos: tip.clone().sub(tipOff.clone().applyQuaternion(q)), quat: q }; }, { dur: 0.9, height: 0.15, squash: 0 });
  s.audio.play('wood_tap', { vol: 0.2, rate: 1.4 });
  const h = s.hint(hintText || 'hold and stir', hintJp || '押したまま混ぜる', () => C.clone().add(new THREE.Vector3(0.17, 0.06, 0)), { offset: [10, -30] });
  const ring = new WhiskRing(s.ov, s.game.engine, s.audio, { center: C, speed: isWhisk ? 4.6 : 3.4, frames, wsk: isWhisk });
  const g = s.ov.gesture('circle', { anchor: () => C.clone().add(new THREE.Vector3(0, 0.03, 0)), size: 46 });
  const loop = s.audio.loop(sound === 'whisk' ? 'whisk' : 'spoon_stir', { vol: 0, bus: 'sfx', fadeIn: 0.05 });
  const V0 = await s.bowl.volume(), V1 = s.bowl.mass() * (isWhisk && puff ? 1.2 : 1), air = (p) => THREE.MathUtils.lerp(V0, V1, p);            // loose flour packs down, whisked things take in air, nothing is lost: the grams on the scale decide
  let weave = 0, mixed = 0, flung = 0, done = 0, first = true, acc = new THREE.Vector3(), lean = new THREE.Vector2(), spin = 0, hintGone = false;
  const prevTip = tip.clone();
  await new Promise((res) => {
    const off = s.game.engine.add((dt) => {
      const holding = s.input.down;
      const surf = s.bowl.toWorld(new THREE.Vector3(0, (s.bowl.topLocal || 0.01), 0)).y;
      const plane = s.input.planeHit(UP, new THREE.Vector3(0, surf, 0));
      if (plane) {
        const d = plane.clone().sub(C); d.y = 0;
        // the tool is where the pointer is; wide of the bowl it keeps to the food, and breathes in and out so nothing is left at the side
        weave += dt * (holding ? 1.5 : 0); const m = d.length(); if (m > 1e-4) d.setLength((m < 0.036 ? m : 0.036 + 0.016 * (1 - Math.exp((0.036 - m) / 0.03))) * (holding ? 1 - 0.16 * (1 + Math.sin(weave)) : 1));
        tipTarget.set(C.x + d.x, holding ? surf - 0.006 : surf + 0.03, C.z + d.z);
      }
      const k = 1 - Math.exp(-dt * (holding ? 16 : 9));
      tip.lerp(tipTarget, k);
      vel.copy(tip).sub(prevTip).divideScalar(Math.max(dt, 1e-3));
      lean.lerp(new THREE.Vector2(THREE.MathUtils.clamp(-vel.x * 0.9, -0.35, 0.35), THREE.MathUtils.clamp(vel.z * 0.9, -0.3, 0.3)), 1 - Math.exp(-dt * 8));
      spin += vel.length() * dt * (isWhisk ? 7 : 4);
      place(lean, isWhisk ? spin : Math.atan2(vel.x, vel.z) * 0.15);
      const moved = tip.clone().sub(prevTip);
      prevTip.copy(tip);
      const speed = vel.length(), worth = ring.update(dt, tip, holding, Math.min(1, done / travel));
      loop.set(holding ? Math.min(0.8, speed * 3.5) : 0, 0.05);
      loop.setRate(0.85 + Math.min(0.4, speed));
      if (holding && moved.length() > 1e-5) {
        if (!hintGone) { hintGone = true; g.remove(); }
        acc.add(moved);
        const wild = THREE.MathUtils.smoothstep(speed, 0.62, 0.95);                  // past a brisk stir it sloshes round instead of mixing
        done += moved.length() * (0.6 + Math.min(1.2, speed * 2.5)) * (1 - 0.72 * wild) * worth;
        if (Math.random() < speed * dt * 4) s.game.rig.shake(0.0012);
        if (Math.random() < wild * dt * 9) {       // too wild: it leaves the bowl
          const dir = vel.clone().setY(0).normalize(), rim = C.clone().addScaledVector(dir, 0.085).setY(C.y + 0.088);
          if (flourKeep < 0.9) s.game.puffs.spawn('flour', rim, 3, 0.05, { vel: dir.clone().multiplyScalar(0.18) });
          else s.game.drops.spawn(rim, dir.multiplyScalar(0.25 + Math.random() * 0.55).add(new THREE.Vector3((Math.random() - 0.5) * 0.3, 0.5 + Math.random() * 0.7, (Math.random() - 0.5) * 0.3)), 0.002 + Math.random() * 0.0034, toward || [246, 226, 176]);
          s.bowl.grams = Math.max(1, (s.bowl.grams || 0) - 0.4);
          if (++flung === 7) { s.say('Slower. The batter is leaving.', 'ゆっくり。生地が逃げてる'); fault(s, 'splatter'); }
        }
      }
      if (holding && acc.length() > 0.002 && !s.bowl.vol.busy) {
        if (first) { first = false; onFirst?.(); }
        const L = s.bowl.toLocal(tip), D = acc.clone().transformDirection(s.bowl.vol.mesh.matrixWorld.clone().invert()).multiplyScalar(Math.min(r * 1.2, acc.length() * 1.35));
        s.bowl.stroke(L, D, { mix: mix * (0.7 + Math.min(0.8, speed * 2)), puff, toward, towardK, flourKeep, r, flow, V: air(mixed) });
        const p = Math.min(1, done / travel); if (p - mixed > 0.05) { s.bowl.blend(p - mixed, { toward, flourKeep, V: air(p), flow, gather: !isWhisk }); mixed = p; }
        acc.set(0, 0, 0);
      }
      if (done >= travel) { off(); res(); }
    });
  });
  if (mixed < 1) await s.bowl.blend(1 - mixed, { toward, flourKeep, V: air(1), flow, gather: !isWhisk });
  loop.stop(0.3); h.remove(); g.remove();
  const how = ring.finish(); s.game.profile.stat('whisked'); if (how === 'best') s.game.profile.stat('whisk_perfect');
  await arc(tool, home, { dur: 0.9, height: 0.15, squash: 0 });
  home.parent.attach(tool);
  tool.body.quaternion.copy(s.k.kit.src[name].quaternion);
  tool.body.position.set(0, s.k.kit.src[name].position.y, 0);
}

// ------------------------------------------------------------------ cream
export async function phaseCream(s) {
  await s.view(bowlView(s), { duration: 1.4 });
  await scaleOn(s);
  // butter: cut a slab by eye; the slab weight is what you chose
  s.say('Fifty grams of butter. Soft, from the fridge an hour ago. Magic.', 'バター50g。やわらかくしておいたよ');
  const box = s.k.p.Butter;
  const blockSrc = Object.values(box.parts).find((o) => o.userData.unwrapped);
  const at = () => box.getWorldPosition(new THREE.Vector3());
  let h = s.hint('butter', 'バター', at, { circle: 30 });
  await s.click(box, 'butter', 'バター');
  h.remove();
  s.audio.play('paper_bag', { vol: 0.35, rate: 1.3 });
  for (const o of Object.values(box.parts)) if (o.isMesh && !o.userData.unwrapped) o.visible = false;
  const block = blockSrc;
  const C = s.bowl.center();
  const holdPos = C.clone().add(new THREE.Vector3(0.0, 0.12, 0.03));
  await arc(block, { pos: holdPos, quat: new THREE.Quaternion() }, { dur: 0.8, height: 0.06, squash: 0 });
  block.geometry.computeBoundingBox();
  const bb = block.geometry.boundingBox, L = bb.max.x - bb.min.x;
  const guide = new THREE.Mesh(new THREE.PlaneGeometry(0.0012, (bb.max.z - bb.min.z) * 1.06), new THREE.MeshBasicMaterial({ color: 0x3a2a1c, transparent: true, opacity: 0.75, depthTest: false }));
  guide.rotation.x = -Math.PI / 2; guide.position.y = bb.max.y + 0.0006; guide.renderOrder = 5;
  block.add(guide);
  const tag = s.hint('click to cut', 'ここで切る', () => block.localToWorld(guide.position.clone()), { offset: [14, -46] });
  const dial = new SkillDial(s.ov, s.game.engine, { anchor: () => C, art: 'i_butter', max: 120, zones: [['good', 38, 62], ['best', 46, 54]], read: '0 g<small>50 g</small>' });
  let frac = 0.25;
  const off = s.game.engine.add(() => {
    const p = s.input.planeHit(UP, holdPos);
    if (p) frac = THREE.MathUtils.clamp(0.5 + (block.worldToLocal(p.clone()).x - (bb.min.x + bb.max.x) / 2) / L, 0.08, 0.6);
    guide.position.x = bb.max.x - frac * L;
    dial.set(frac * 200, null, `${Math.round(frac * 200)} g<small>50 g</small>`);
  });
  await s.anyClick();
  off(); tag.remove(); guide.removeFromParent(); dial.cheer(dial.read(Math.round(frac * 200)) || 'oops'); dial.remove(900);
  s.audio.play('butter_knife', { vol: 0.6 });
  const grams = Math.round(frac * 200);
  const slab = new THREE.Mesh(block.geometry, block.material);
  slab.castShadow = true;
  block.add(slab);
  slab.scale.x = frac; slab.position.x = bb.max.x * (1 - frac) - 0.002;
  block.scale.x = 1;
  const rest = new THREE.Group(); block.add(rest);
  s.k.scene.attach(slab);
  const drop = s.bowl.toWorld(new THREE.Vector3(0.105, s.bowl.heightLocal(0.105, 0.105) + 0.012, 0.105));
  tween(0.45, (k) => { slab.position.lerpVectors(slab.position.clone(), drop, k * k); slab.rotation.z += 0.04; }, ease.in).then(async () => {
    s.audio.play('knead', { vol: 0.5, rate: 0.9 });
    slab.removeFromParent();
    await s.bowl.addButter(grams, new THREE.Vector3(0.105, 0, 0.105));
  });
  block.scale.x = 1 - frac; block.position.x -= (frac * L) / 2;
  await wait(0.5);
  await arc(block, { pos: box.localToWorld(blockSrc.position.clone()), quat: box.getWorldQuaternion(new THREE.Quaternion()) }, { dur: 0.7, height: 0.06, squash: 0.03 });
  box.body.attach(block);
  s.state.butter = grams;
  if (Math.abs(grams - 50) > 12) s.say(grams > 50 ? 'Generous. I approve.' : 'Hm. Frugal butter.', grams > 50 ? '多め。いいね' : 'ちょっと少なめ');
  await wait(0.6);
  // sugar
  s.say('Forty grams of sugar.', '砂糖40g');
  h = s.hint('sugar', '砂糖', () => s.k.world('Sugar'), { circle: 34 });
  await s.click(s.k.p.Sugar, 'sugar', '砂糖');
  h.remove();
  s.state.sugar = await pourInto(s, 'Sugar', 40, { kind: 'sugar' });
  // cream
  s.say('Now cream it. Pale and fluffy, not just mixed.', 'ふんわり白っぽくなるまで混ぜて');
  await stir(s, 'Whisk', { frames: 'butter', travel: 1.6, mix: 0.36, puff: 0.00006, toward: [251, 239, 206], towardK: 0.05, r: 0.024, flow: 1.0 });
  s.say('See how it lightened? That is air. Air is flavour.', '白っぽくなった。空気がおいしさ');
  s.game.profile.stat('creamed');
}

// ------------------------------------------------------------------ egg
/** The crack is made; hold and draw the halves apart. */
async function pullOpen(s, held, part) {
  const h = s.hint('hold and pull it open', '押したまま、左右にひらく', () => held.position, { offset: [30, -40] }), g = s.ov.gesture('back-forth', { anchor: () => held.position, size: 44 });
  let k = 0, last = null, snd = 0;
  await new Promise((res) => {
    const off = s.game.engine.add((dt) => {
      const x = s.input.px.x; if (s.input.down) { if (last != null) k += Math.abs(x - last) / 210; last = x; } else { last = null; k = Math.max(0, k - dt * 0.5); }
      if (k > 0.25 && !snd) { snd = 1; s.audio.play('egg_crack', { vol: 0.4, rate: 1.35, dur: 0.2 }); }
      part(Math.min(1, k)); if (k >= 1) { off(); res(); }
    });
  });
  h.remove(); g.remove();
}

export async function phaseEgg(s) {
  const pack = s.k.p.Eggs, lid = pack.parts.Eggs_Lid;
  if (s.game.engine.camera.position.distanceTo(s.bowl.center()) > 0.8) await s.view(bowlView(s), { duration: 1.2 });
  const at = () => pack.getWorldPosition(new THREE.Vector3());
  s.say('One egg. Crack it on the rim. Confidently.', 'たまご一個。ふちで割って。思いきって');
  let h = s.hint('egg', 'たまご', at, { circle: 36 });
  await s.click(pack, 'eggs', 'たまご');
  h.remove();
  const piv = lid?.userData.pivot;
  if (piv) { s.audio.play('tray', { vol: 0.3, rate: 1.7 }); await tween(0.45, (k) => { piv.rotation.x = -k * 1.9; }, ease.back); }
  const C = s.bowl.center(), rimY = C.y + 0.083, RR = 0.024;
  const shellSpot = B(HOME.Eggs[0] - 0.13, HOME.Eggs[1] - 0.06, TABLE_Y);
  // the egg is in your hand: it goes where the pointer goes, in the upright plane through the front of the bowl
  const above = C.clone().add(new THREE.Vector3(0.05, 0.155, 0.075));
  let shards = [];
  for (let drops = 0; ; drops++) {
    let eggs = Object.values(pack.parts).filter((o) => o.userData.egg != null && o.visible);
    if (!eggs.length) { for (const o of Object.values(pack.parts)) if (o.userData.egg != null) o.visible = true; eggs = Object.values(pack.parts).filter((o) => o.userData.egg != null); s.say('Neighbour lent us a new pack. Do not tell them why.', 'お隣さんが新しいのくれた。理由は秘密'); }
    const egg = eggs[eggs.length - 1], held = new THREE.Group();
    s.k.scene.add(held); egg.getWorldPosition(held.position);
    const em = egg.clone(); held.add(em); em.position.set(0, 0, 0); em.rotation.set(0, 0, 0); egg.visible = false; s.game.hands?.keep(held, 'Egg');
    await arc(held, { pos: above, quat: new THREE.Quaternion().setFromEuler(new THREE.Euler(0, 0.4, Math.PI / 2)) }, { dur: 0.75, height: 0.08, squash: 0 });
    h = s.hint('hold to lift the egg, let go to crack it on the rim', '', () => held.position);
    const dial = new EggDial(s.ov);
    const n = s.game.engine.camera.getWorldDirection(new THREE.Vector3()).setY(0).normalize(), pos = above.clone(), vel = new THREE.Vector3(), prev = pos.clone(), hitV = new THREE.Vector3(), up0 = held.quaternion.clone();
    const out = { how: null, v: 0, best: false }; let taps = 0, lock = 0, grace = 0.3, base = null, dip = null, lift = null, up = 0;
    await new Promise((res) => {
      const offUp = s.input.on((t) => { if (t === 'down') { if (grace <= 0 && !dip && lock <= 0) lift = 0; return; } if (t !== 'up' || lift == null) return; lift = null; if (Math.abs(pos.x - C.x) > 0.115) return end('drop', 0); dip = { t: 0, how: dial.read(), y: pos.y, s: 0.24 - 0.10 * dial.v }; });
      const end = (how, v) => { if (out.how) return; out.how = how; out.v = v; off(); offUp(); res(); };
      const off = s.game.engine.add((dt) => {
        grace -= dt; lock -= dt;
        // it follows your hand from where it is, not from where the pointer happens to be
        const at = s.input.planeHit(n, above); if (grace > 0 || !base) { if (at) base = at.clone().sub(above); }
        const want = at && base ? at.sub(base) : pos.clone();
        const overBowl = Math.abs(want.x - C.x) < 0.108;
        want.x = THREE.MathUtils.clamp(want.x, C.x - 0.19, C.x + 0.17); want.y = Math.min(want.y, C.y + 0.26); want.z = above.z;
        const floor = (Math.abs(pos.x - C.x) < 0.108 ? rimY : TABLE_Y) + RR * 0.9;
        // the higher you lift it, the harder it lands; right at the top your hand begins to shake
        if (lift != null) { lift = Math.min(1, lift + dt / 1.15); dial.v = lift * (2 - lift) * 0.5 + lift * 0.5; } up += ((lift != null ? dial.v : 0) - up) * (1 - Math.exp(-dt * 14)); want.y += up * 0.062 + (up > 0.86 ? Math.sin(performance.now() * 0.045) * 0.0009 : 0);
        prev.copy(pos); pos.lerp(want, 1 - Math.exp(-dt * (grace > 0 ? 6 : 24)));
        if (dip) {                                       // the timed knock: down onto the rim, as hard as the dial said
          dip.t += dt / dip.s; pos.y = dip.t < 1 ? THREE.MathUtils.lerp(dip.y, rimY + RR * 0.9, dip.t * dip.t) : rimY + RR * 0.9; held.position.copy(pos); if (dip.t < 1) return;
          const how = dip.how; dip = null; lock = 0.35; dial.show(how); prev.copy(pos);
          if (how === 'soft') { taps++; s.audio.play('egg_crack', { vol: 0.25, rate: 1.3, dur: 0.12 }); return; }
          out.best = how === 'best'; return end(how === 'hard' ? 'smash' : 'crack', how === 'hard' ? 2.4 : 1);
        }
        vel.copy(pos).sub(prev).divideScalar(Math.max(dt, 1e-3));
        if (pos.y <= floor) {
          pos.y = floor; const v = -vel.y; hitV.copy(vel);
          if (lock <= 0 && v > 0.05) {
            lock = 0.28;
            if (floor < rimY) { if (v > 0.7) return end('table', v); s.audio.play('wood_tap', { vol: 0.15, rate: 1.5 }); }
            else if (v > 1.7) { dial.flick(v); dial.show('hard'); return end('smash', v); }
            else if (v > 0.32 || taps >= 3) { dial.flick(v); out.best = dial.read() === 'best'; dial.show(out.best ? 'best' : 'good'); return end('crack', v); }
            else { taps++; dial.flick(v); dial.show('soft'); s.audio.play('egg_crack', { vol: 0.25, rate: 1.3, dur: 0.12 }); if (taps === 1) s.say('Harder. It is an egg, not a secret.', 'もっと強く'); }
          }
        }
        held.position.copy(pos);
        held.quaternion.copy(up0).premultiply(new THREE.Quaternion().setFromAxisAngle(Z, THREE.MathUtils.clamp(-vel.x * 0.5, -0.5, 0.5)));
      });
    });
    h.remove();
    if (out.how === 'drop' && Math.abs(held.position.x - C.x) > 0.1) {          // let go over the table: it has a second to regret it
      let v = 0; await new Promise((res) => { const off = s.game.engine.add((dt) => { v += 9.81 * dt; held.position.y -= v * dt; if (held.position.y < TABLE_Y + RR * 0.8) { off(); res(); } }); });
      out.how = 'table'; hitV.set(0, -v, 0);
    }
    if (out.how === 'table') {
      dial.show('hard'); setTimeout(() => dial.remove(), 700);
      s.game.rig.shake(0.005); held.updateMatrixWorld(true);
      s.loose.smashEgg(em, held.position.clone(), TABLE_Y, hitV); held.removeFromParent();
      s.say(['The bowl is the round thing.', 'We have ' + Math.max(0, eggs.length - 1) + ' left. I am counting.', 'At this point just lick the table.'][Math.min(2, drops)], ['ボウルはあっちの丸いやつ', 'あと' + Math.max(0, eggs.length - 1) + '個だよ', 'もうテーブル舐めて'][Math.min(2, drops)]);
      await wait(1.1); continue;
    }
    // cracked: gently and the halves open clean; hard, or dropped in, and shell goes with it
    const rough = out.how !== 'crack';
    s.audio.play('egg_crack', { vol: rough ? 1 : 0.8, rate: rough ? 0.9 : 1 }); s.game.rig.shake(rough ? 0.008 : 0.004);
    const [top, bot] = Bowl.shellHalves(em); if (rough) shards = Bowl.shards(em, 3 + Math.min(3, Math.floor(out.v)));
    held.remove(em); held.add(top, bot); s.game.hands?.keep(held, 'Shell');
    const part = (k) => { top.rotation.z = k * 0.9; top.position.set(-k * 0.012, k * 0.012, 0); bot.rotation.z = -k * 0.7; bot.position.set(k * 0.014, -k * 0.004, 0); };
    if (!rough) await pullOpen(s, held, part);
    dial.open(); setTimeout(() => dial.remove(), 900);
    const fall = s.bowl.dropEgg(held.position.clone().add(new THREE.Vector3(-0.02, -0.01, -0.01)));
    if (rough) for (let i = 0; i < 8; i++) { const a = Math.random() * 6.28; s.game.drops.spawn(held.position, new THREE.Vector3(Math.cos(a) * 0.7, 0.5 + Math.random() * 0.7, Math.sin(a) * 0.7), 0.0014 + Math.random() * 0.0016, [244, 226, 170]); }
    if (rough) await tween(0.4, part, ease.out); else s.game.profile.stat('eggs_clean');
    if (out.best) s.game.profile.stat('eggs_perfect');
    await fall;
    const L = s.bowl.eggBits.land;
    shards.forEach((f, i) => {
      const a = i * 2.4 + 0.6, r = 0.0185 + i * 0.0022, x = L.x + Math.cos(a) * r, z = L.z + Math.sin(a) * r, w = s.bowl.toWorld(new THREE.Vector3(x, s.bowl.eggBits.topAt(x, z) + 0.0009, z));      // it floats on the white, an edge standing proud
      s.k.scene.add(f); f.position.copy(held.position); f.rotation.set(Math.random() * 6, Math.random() * 6, 0);
      const p0 = f.position.clone(), q0 = f.quaternion.clone(), q1 = new THREE.Quaternion().setFromEuler(new THREE.Euler((Math.random() - 0.5) * 0.9, Math.random() * 6, (Math.random() - 0.5) * 0.9));
      tween(0.3 + i * 0.05, (k) => { f.position.lerpVectors(p0, w, k); f.quaternion.slerpQuaternions(q0, q1, k); }, ease.in);
    });
    await arc(held, { pos: shellSpot.clone().add(new THREE.Vector3(0, 0.012, 0)), quat: new THREE.Quaternion().setFromEuler(new THREE.Euler(0, 1.2, 0.15)) }, { dur: 0.8, height: 0.08, squash: 0.05 }); s.game.hands?.drop(held);
    break;
  }
  if (shards.length) {
    s.say('Shell. In the bowl. Fish it out, or call it texture.', '殻が入った。取る？ それとも食感ってことにする？');
    const hs = shards.map((f) => s.hint('', '', () => f.position, { circle: 16 })), hb = s.hint('or leave it in', 'そのままにする', () => C.clone().add(new THREE.Vector3(0.09, 0.05, 0)), { offset: [16, 20] });
    const offs = []; let left = shards.length;
    await new Promise((res) => {
      shards.forEach((f, i) => { const off = s.k.clickable(f, { label: 'shell', jp: 'から', lift: 0.003, onClick: () => {
        off(); hs[i].remove(); left--; s.audio.play('crumbs', { vol: 0.4, rate: 1.4 }); shards[i] = null;
        arc(f, { pos: shellSpot.clone().add(new THREE.Vector3(0.02 + i * 0.008, 0.003, 0.03 - i * 0.006)), quat: f.quaternion.clone() }, { dur: 0.55, height: 0.05, squash: 0 });
        if (!left) res(); } }); offs.push(off); });
      offs.push(s.k.clickable(s.k.p.Bowl, { label: 'leave it in', jp: 'そのまま', lift: 0, onClick: res }));
    });
    offs.forEach((f) => f()); hs.forEach((x) => x.remove()); hb.remove();
    if (left) { fault(s, 'shell', left); s.say('Texture it is.', '食感ってことで'); } else s.say('Surgeon hands. Good.', '外科医の手だね');
    for (const f of shards) if (f) tween(1.6, (k) => { f.position.y -= k * 0.0006; f.scale.multiplyScalar(1 - k * 0.04); }).then(() => f.removeFromParent());
  }
  if (piv) tween(0.4, (k) => { piv.rotation.x = -1.9 * (1 - k); }, ease.out);
  s.say('Now whisk it in.', '混ぜて');
  await stir(s, 'Whisk', { frames: 'yolk', travel: 1.1, mix: 0.45, r: 0.022, toward: [246, 222, 160], towardK: 0.02, flow: 0.4, onFirst: () => s.bowl.absorbEgg() });
  s.game.profile.stat('eggs_cracked');
}

// ------------------------------------------------------------------ flour
export async function phaseFlour(s) {
  if (s.game.engine.camera.position.distanceTo(s.bowl.center()) > 0.8) await s.view(bowlView(s), { duration: 1.2 });
  s.say('Cake flour. A hundred and ten. Gently.', '薄力粉110g。そっとね');
  const h = s.hint('flour', '薄力粉', () => s.k.world('Flour'), { circle: 40 });
  await s.click(s.k.p.Flour, 'cake flour', '薄力粉');
  h.remove();
  s.audio.play('paper_bag', { vol: 0.5 });
  s.state.flour = await pourInto(s, 'Flour', 110, { kind: 'flour' });
  s.say('Fold, do not beat. Cut through the middle and turn.', '切るように混ぜて');
  await stir(s, 'Spatula', { frames: 'dough', travel: 1.3, mix: 0.4, r: 0.026, flourKeep: 0.72, toward: [240, 222, 182], towardK: 0.03, sound: 'spoon', hintText: 'hold and fold', hintJp: 'さっくり混ぜる' });
  s.audio.play('knead', { vol: 0.5 });
  s.state.doughInfo = await s.bowl.gather();
  s.say('There. Dough.', 'ほら、生地になった');
  await wait(0.8);
}
