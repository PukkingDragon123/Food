import * as THREE from 'three';
import { B } from '../core/assets.js';
import { TABLE_Y, yaw } from './kitchen.js';
import { Bowl } from './bowl.js';
import { tween, wait, arc, ease, spring } from './motion.js';
import { HOME } from './session.js';

const UP = new THREE.Vector3(0, 1, 0);
const Z = new THREE.Vector3(0, 0, 1);

export function bowlView(s) { return s.k.frame(s.bowl.center().add(new THREE.Vector3(0, 0.045, 0)), { back: 0.33, up: 0.3, side: -0.02, fov: 38 }); }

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
  s.bowl.startPour(kind, () => bag.localToWorld(mouthLocal.clone().add(new THREE.Vector3(0, 0, 0))).add(new THREE.Vector3(0, 0, 0)),
    () => (st.tilt.x < 1.25 ? 0 : (st.tilt.x - 1.25) / 0.6 * (kind === 'flour' ? 34 : 24)));
  const offIn = s.input.on((t) => {
    if (t === 'down') { st.holding = true; st.y0 = s.input.px.y; g.remove(); }
    if (t === 'up') st.holding = false;
  });
  let settled = 0;
  await new Promise((res) => {
    const off = s.game.engine.add((dt) => {
      const drag = st.holding ? THREE.MathUtils.clamp((st.y0 - s.input.px.y) / 220, -0.35, 0.45) : 0;
      st.want = st.holding ? 1.62 + drag : 0.15;
      spring(st.tilt, st.want, dt, 1.8, 0.8);
      const p = pose(st.tilt.x);
      bag.position.copy(p.pos); bag.quaternion.copy(p.quat);
      const got = (s.bowl.parts[kind] || 0) - start;
      settled = !st.holding && got >= target * 0.85 ? settled + dt : 0;
      if (settled > 1.0) { off(); res(); }
    });
  });
  offIn(); h.remove(); g.remove();
  s.bowl.stopPour();
  const got = Math.round((s.bowl.parts[kind] || 0) - start);
  await arc(bag, home, { dur: 0.8, height: 0.08, squash: 0.04 });
  s.k.scene.attach(bag);
  return got;
}

/**
 * Stirring tool in the bowl. Hold the button to dip it in; the stroke you draw is the stroke that
 * happens to the batter, scaled by how fast you move. Resolves when `travel` metres of work are done.
 */
export async function stir(s, name, { travel, mix = 0.3, puff = 0, toward, towardK = 0.04, flourKeep = 0.9, r = 0.02, sound = 'whisk', onFirst, hintText, hintJp }) {
  const tool = s.k.p[name];
  const home = { pos: tool.position.clone(), quat: tool.quaternion.clone(), parent: tool.parent };
  const C = s.bowl.center();
  const isWhisk = name === 'Whisk';
  const holdQ = (lean, dir) => new THREE.Quaternion().setFromEuler(new THREE.Euler(-0.32 + lean.y, dir, -0.22 + lean.x, 'YXZ'));
  // the tool body is authored lying down; stand it up: whisk wires down, spatula blade down
  const tipOff = isWhisk ? new THREE.Vector3(0, -0.15, 0) : new THREE.Vector3(0, -0.09, 0);
  tool.body.quaternion.copy(isWhisk ? new THREE.Quaternion() : new THREE.Quaternion().setFromEuler(new THREE.Euler(Math.PI / 2, 0, 0)));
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
  const h = s.hint(hintText || 'hold and stir', hintJp || '押したまま混ぜる', () => C.clone().add(new THREE.Vector3(0.09, 0.06, 0)), { offset: [10, -30] });
  const g = s.ov.gesture('circle', { anchor: () => C.clone().add(new THREE.Vector3(0, 0.03, 0)), size: 46 });
  const loop = s.audio.loop(sound === 'whisk' ? 'whisk' : 'spoon_stir', { vol: 0, bus: 'sfx', fadeIn: 0.05 });
  let done = 0, first = true, acc = new THREE.Vector3(), lean = new THREE.Vector2(), spin = 0, hintGone = false;
  const prevTip = tip.clone();
  await new Promise((res) => {
    const off = s.game.engine.add((dt) => {
      const holding = s.input.down;
      const surf = s.bowl.toWorld(new THREE.Vector3(0, (s.bowl.topLocal || 0.01), 0)).y;
      const plane = s.input.planeHit(UP, new THREE.Vector3(0, surf, 0));
      if (plane) {
        const d = plane.clone().sub(C); d.y = 0;
        const R = 0.072;
        if (d.length() > R) d.setLength(R);
        tipTarget.set(C.x + d.x, holding ? surf - 0.006 : surf + 0.03, C.z + d.z);
      }
      const k = 1 - Math.exp(-dt * (holding ? 16 : 9));
      tip.lerp(tipTarget, k);
      vel.copy(tip).sub(prevTip).divideScalar(Math.max(dt, 1e-3));
      lean.lerp(new THREE.Vector2(THREE.MathUtils.clamp(-vel.x * 0.9, -0.35, 0.35), THREE.MathUtils.clamp(vel.z * 0.9, -0.3, 0.3)), 1 - Math.exp(-dt * 8));
      spin += vel.length() * dt * (isWhisk ? 30 : 4);
      place(lean, isWhisk ? spin : Math.atan2(vel.x, vel.z) * 0.15);
      const moved = tip.clone().sub(prevTip);
      prevTip.copy(tip);
      const speed = vel.length();
      loop.set(holding ? Math.min(0.8, speed * 3.5) : 0, 0.05);
      loop.setRate(0.85 + Math.min(0.4, speed));
      if (holding && moved.length() > 1e-5) {
        if (!hintGone) { hintGone = true; g.remove(); }
        acc.add(moved);
        done += moved.length() * (0.6 + Math.min(1.2, speed * 2.5));
        if (Math.random() < speed * dt * 4) s.game.rig.shake(0.0012);
      }
      if (holding && acc.length() > 0.002 && !s.bowl.vol.busy) {
        if (first) { first = false; onFirst?.(); }
        const L = s.bowl.toLocal(tip), D = acc.clone().transformDirection(s.bowl.vol.mesh.matrixWorld.clone().invert()).multiplyScalar(acc.length() * 1.35);
        s.bowl.stroke(L, D, { mix: mix * (0.7 + Math.min(0.8, speed * 2)), puff, toward, towardK, flourKeep, r });
        acc.set(0, 0, 0);
      }
      if (done >= travel) { off(); res(); }
    });
  });
  loop.stop(0.3); h.remove(); g.remove();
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
  const tag = s.hint('', '', () => block.localToWorld(guide.position.clone()), { offset: [14, -46] });
  let frac = 0.25;
  const off = s.game.engine.add(() => {
    const p = s.input.planeHit(UP, holdPos);
    if (p) frac = THREE.MathUtils.clamp(0.5 + (block.worldToLocal(p.clone()).x - (bb.min.x + bb.max.x) / 2) / L, 0.08, 0.6);
    guide.position.x = bb.max.x - frac * L;
    tag.el.innerHTML = `≈ ${Math.round(frac * 200)}g<small>ここで切る · click to cut</small>`;
  });
  await s.anyClick();
  off(); tag.remove(); guide.removeFromParent();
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
  await stir(s, 'Whisk', { travel: 1.6, mix: 0.32, puff: 0.00006, toward: [251, 239, 206], towardK: 0.05, r: 0.02 });
  s.say('See how it lightened? That is air. Air is flavour.', '白っぽくなった。空気がおいしさ');
  s.game.profile.stat('creamed');
}

// ------------------------------------------------------------------ egg
export async function phaseEgg(s) {
  const pack = s.k.p.Eggs, lid = pack.parts.Eggs_Lid;
  const at = () => pack.getWorldPosition(new THREE.Vector3());
  s.say('One egg. Crack it on the rim. Confidently.', 'たまご一個。ふちで割って。思いきって');
  let h = s.hint('egg', 'たまご', at, { circle: 36 });
  await s.click(pack, 'eggs', 'たまご');
  h.remove();
  const piv = lid?.userData.pivot;
  if (piv) { s.audio.play('tray', { vol: 0.3, rate: 1.7 }); await tween(0.45, (k) => { piv.rotation.x = -k * 1.9; }, ease.back); }
  const eggs = Object.values(pack.parts).filter((o) => o.userData.egg != null && o.visible);
  const egg = eggs[eggs.length - 1];
  const C = s.bowl.center();
  const rim = C.clone().add(new THREE.Vector3(0.072, 0.083, 0.06));
  const above = rim.clone().add(new THREE.Vector3(0.01, 0.07, 0.02));
  const held = new THREE.Group();
  s.k.scene.add(held);
  egg.getWorldPosition(held.position);
  const em = egg.clone(); held.add(em); em.position.set(0, 0, 0); em.rotation.set(0, 0, 0);
  egg.visible = false;
  const qHold = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, 0.4, Math.PI / 2));
  await arc(held, { pos: above, quat: qHold }, { dur: 0.75, height: 0.08, squash: 0 });
  h = s.hint('flick down onto the rim', 'ふちにコンッ', () => held.position, { offset: [24, -40] });
  const g = s.ov.gesture('drag-down', { anchor: () => held.position.clone().add(new THREE.Vector3(0, -0.02, 0)), size: 34 });
  // follow the pointer vertically; a fast hit on the rim cracks, a soft one just taps
  let y = above.y, vy = 0, taps = 0, cracked = false, py = s.input.ndc.y;
  await new Promise((res) => {
    const off = s.game.engine.add((dt) => {
      const ny = s.input.ndc.y;
      const want = THREE.MathUtils.clamp(above.y + (ny - py) * 0.25, rim.y + 0.021, above.y + 0.04);
      const ny0 = y;
      y += (want - y) * Math.min(1, dt * 22);
      vy = (y - ny0) / Math.max(dt, 1e-3);
      held.position.set(above.x, y, above.z);
      if (y <= rim.y + 0.0215 && vy < -0.05) {
        if (vy < -0.32 || taps >= 2) { cracked = true; off(); res(); }
        else if (!held.userData.tapLock) {
          taps++; held.userData.tapLock = true;
          s.audio.play('egg_crack', { vol: 0.25, rate: 1.3, dur: 0.12 });
          setTimeout(() => { held.userData.tapLock = false; }, 300);
          if (taps === 1) s.say('Harder. It is an egg, not a secret.', 'もっと強く');
        }
      }
      if (s.input.down === false && Math.abs(ny - py) > 0.6) py = ny;   // recentre if the hand drifts
    });
  });
  h.remove(); g.remove();
  s.audio.play('egg_crack', { vol: 0.8 });
  s.game.rig.shake(0.004);
  const [top, bot] = Bowl.shellHalves(em);
  held.remove(em); held.add(top, bot);
  const crackPt = held.position.clone();
  const fall = s.bowl.dropEgg(crackPt.clone().add(new THREE.Vector3(-0.02, -0.01, -0.01)));
  await tween(0.4, (k) => { top.rotation.z = k * 0.9; top.position.set(-k * 0.012, k * 0.012, 0); bot.rotation.z = -k * 0.7; bot.position.set(k * 0.014, -k * 0.004, 0); }, ease.out);
  await fall;
  const shellSpot = B(HOME.Eggs[0] - 0.13, HOME.Eggs[1] - 0.06, TABLE_Y);
  await arc(held, { pos: shellSpot.clone().add(new THREE.Vector3(0, 0.012, 0)), quat: new THREE.Quaternion().setFromEuler(new THREE.Euler(0, 1.2, 0.15)) }, { dur: 0.8, height: 0.08, squash: 0 });
  if (piv) tween(0.4, (k) => { piv.rotation.x = -1.9 * (1 - k); }, ease.out);
  s.say('Now whisk it in.', '混ぜて');
  await stir(s, 'Whisk', { travel: 1.1, mix: 0.45, r: 0.022, toward: [246, 222, 160], towardK: 0.02, onFirst: () => s.bowl.absorbEgg() });
  s.game.profile.stat('eggs_cracked');
}

// ------------------------------------------------------------------ flour
export async function phaseFlour(s) {
  s.say('Cake flour. A hundred and ten. Gently.', '薄力粉110g。そっとね');
  const h = s.hint('flour', '薄力粉', () => s.k.world('Flour'), { circle: 40 });
  await s.click(s.k.p.Flour, 'cake flour', '薄力粉');
  h.remove();
  s.audio.play('paper_bag', { vol: 0.5 });
  s.state.flour = await pourInto(s, 'Flour', 110, { kind: 'flour' });
  s.say('Fold, do not beat. Cut through the middle and turn.', '切るように混ぜて');
  await stir(s, 'Spatula', { travel: 1.3, mix: 0.4, r: 0.026, flourKeep: 0.72, toward: [240, 222, 182], towardK: 0.03, sound: 'spoon', hintText: 'hold and fold', hintJp: 'さっくり混ぜる' });
  s.audio.play('knead', { vol: 0.5 });
  s.state.doughInfo = await s.bowl.gather();
  s.say('There. Dough.', 'ほら、生地になった');
  await wait(0.8);
}
