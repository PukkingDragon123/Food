import * as THREE from 'three';
import { B } from '../core/assets.js';
import { arc, tween, ease, wait } from '../game/motion.js';
import { verdict } from '../game/fails.js';
import { biter, flop } from '../story/serve.js';
import { Crumbs } from '../game/finish.js';
import { recipeCard } from '../story/recipe.js';
import { NAMES } from '../game/paper.js';
import { ASKS } from './asks.js';
import { GOODS, BASKET } from './goods.js';

/**
 * You carry the plate through the shoe cupboard and hold it over the counter. A paw comes across, takes one, and it is eaten in front of you: the
 * piece you shaped, bite by bite. Then the coins, the baskets, and the first time the recipe of the house.
 */
const V3 = THREE.Vector3, Q4 = THREE.Quaternion, UP = new V3(0, 1, 0), clamp = THREE.MathUtils.clamp;
/** seen from: the eye over the counter, then close by for the bites; where the plate hovers */
const SEEN = {
  bear: { eye: [1.10, 4.92, 1.52], look: [2.62, 5.0, 1.12], fov: 50, near: [1.42, 4.80, 1.64], face: [2.62, 5.0, 1.57], nf: 36, plate: [1.76, 4.965, 1.035] },
  rabbit: { eye: [-1.34, 2.98, 1.28], look: [-2.70, 2.9, 0.90], fov: 46, near: [-1.50, 3.10, 1.16], face: [-2.70, 2.9, 1.14], nf: 36, plate: [-1.93, 2.94, 0.915] },
  monkey: { eye: [-1.26, 9.08, 1.44], look: [-2.58, 9.0, 1.10], fov: 44, near: [-1.46, 9.20, 1.42], face: [-2.58, 9.0, 1.365], nf: 32, plate: [-1.84, 9.035, 1.015] },
};
const CARD = { rabbit: { back: '#dccfae', print: 'RICE|10 kg', note: 'if it sticks, you were too slow', by: 'Usu' }, bear: { back: '#e7c987', print: 'HONEY', note: 'mind your fingers. it is very hot. sorry', by: 'Kuma' }, monkey: { back: '#efd08a', print: 'FRUIT|No. 1', note: 'tell NOBODY (tell everybody)', by: 'Saru' } };
const TEACH = { rabbit: ['Mochi. You hit it until it forgives you.', 'Take it. Do not fold it.'], bear: ['It is sugar and honey. Then a little soda, and it turns into a cloud with holes.', 'I wrote it very small. So that it would not be a bother.'], monkey: ['On a stick! In chocolate! With a FACE!', 'I drew it. Badly. With love.'] };

export async function treat(s, who) {
  const { game } = s, M = game.market, asks = game.asks, A = ASKS[who], a = asks.now(who), me = asks.me(who), { engine: eng, overlay: ov, rig, audio, profile, life, input } = game, k = (await M.load(), M.keepers[who]), S = SEEN[who], P = (v) => B(...v), snd = (n, vol = 0.4, rate = 1, o = {}) => audio.play(n, { vol, rate, ...o }), cam = eng.camera, plate = s.state.plateObj || s.k.p.PlateRinka, bad = verdict(s), taught = me.n === 0, say = (t, o) => M.speak(who, t, o), to = (v) => k.root.worldToLocal(v.clone()), out = (v) => k.root.localToWorld(v.clone());
  input.hideCursor(true); ov.clearHints(); snd('ceramic_clink', 0.4); await life.veil(true, 0.4); await M.enter({ cut: false }); M.busy = true; game.hands?.use?.('off'); game.hands?.drop?.(plate);
  const crumbs = new Crumbs(M.scene, () => 0.70), offC = eng.add((dt) => crumbs.update(dt, () => {})), feel = (v, l, f, d) => rig.goTo(P(v), P(l), { fov: f, duration: d }); M.scene.attach(plate); const at = P(S.plate), q = new Q4().setFromAxisAngle(UP, k.root.rotation.y + Math.PI); plate.position.copy(at).add(new V3(k.root.position.x > 0 ? -0.34 : 0.34, -0.22, 0)); plate.quaternion.copy(q);
  rig.set(P(S.eye), P(S.look), S.fov); rig.update(0); k.gaze = () => plate.position; eng.focus(1.25, 0.9, 0.5); life.veil(false, 0.6); await wait(0.5); let t = 0, held = true; await arc(plate, { pos: at.clone(), quat: q.clone() }, { dur: 1.0, height: 0.02, squash: 0 }); const hover = eng.add((dt) => { if (!held) return; t += dt; plate.position.y = at.y + Math.sin(t * 1.4) * 0.0022; plate.rotation.z = Math.sin(t * 1.1) * 0.006; });
  await say(a.ask); await wait(1.3);

  // one goes across the counter
  const left = s.state.plated.filter((c) => !c.eaten && c.vol), pw = new V3(), c = left.sort((x, y) => x.holder.getWorldPosition(new V3()).distanceTo(k.root.position) - y.holder.getWorldPosition(new V3()).distanceTo(k.root.position))[0];
  if (c) {
    s.k.lifts.delete(c.holder); await c.vol.info?.(); const g = c.vol.mesh.geometry; g.computeBoundingBox(); const bb = g.boundingBox.clone(), mid = bb.getCenter(new V3()), rad = Math.max(bb.max.x - bb.min.x, bb.max.z - bb.min.z) / 2, tall = bb.max.y - bb.min.y, cup = !!c.container; M.scene.attach(c.holder); const ctr = () => c.vol.mesh.localToWorld(mid.clone());
    k.reach(1, () => ({ T: to(ctr().add(new V3(0, tall * 0.5 + 0.012, 0))), f: new V3(0.25, -0.42, 0.88), n: new V3(0.1, -0.88, -0.45) })); await wait(0.95); snd('cloth', 0.25, 0.9); flop(s, left.filter((x) => x !== c), plate);
    // from now on it goes where the paw goes: first as it was taken, then standing on the fingertips with its back to him
    const h = c.holder, off = new V3().copy(h.position).sub(k.grip()), q0 = h.quaternion.clone(), stand = k.root.quaternion.clone().multiply(new Q4().setFromAxisAngle(UP, c.face ? Math.atan2(c.face.x, c.face.z) * -1 : 0)), L = mid.clone().applyQuaternion(c.vol.mesh.quaternion); c.vol.mesh.parent.updateWorldMatrix(true, false); const inH = h.worldToLocal(ctr()); void L;
    const lift = { rabbit: 0.024, bear: 0.034, monkey: 0.020 }[who], front = new V3(0, 0, 0.022).applyQuaternion(k.root.quaternion);      // it sits on top of the closed paw, towards you
    let u = 0, mouth = 0; const hold = eng.add(() => { const gp = k.grip(), want = new V3(0, lift + tall * 0.5, 0).add(gp).add(front).sub(inH.clone().applyQuaternion(stand)), raw = gp.clone().add(off); h.quaternion.slerpQuaternions(q0, stand, u); h.position.lerpVectors(raw, want, u); void mouth; });
    const gape = Math.min(rad, 0.06), rest = () => ({ T: to(out(k.mouth(0.17))).add(new V3(0, -0.13, 0.02)), f: new V3(0.62, 0.30, 0.45), n: new V3(-0.1, 0.9, -0.35) }), bite = (n) => () => ({ T: k.mouth(gape * (0.86 - 0.34 * n) - 0.022).add(new V3(0, -lift - tall * 0.5, 0)), f: new V3(0.80, 0.30, -0.10), n: new V3(-0.15, 0.90, -0.30) });
    k.reach(1, rest); feel(S.near, S.face, S.nf, 1.3); eng.focus(1.05, 0.7, 0.6); await tween(0.7, (e) => { u = e; }); k.gaze = () => h.position; await wait(0.7); held = true;
    const eat = biter(s, c, mid, rad, { vol: 0.5 }), dish = s.recipe; for (let i = 0; i < 3; i++) {
      k.reach(1, bite(i)); k.gaze = () => out(k.mouth(0.9)); await wait(0.34); k.wide = 1; await wait(0.42); await eat(i); k.wide = 0; k.chew = 1.7; for (let j = 0; j < 7; j++) crumbs.spawn(out(k.mouth(0.01)), [[190, 128, 66], [226, 180, 110], [120, 74, 40]][j % 3], new V3((Math.random() - 0.5) * 0.25, 0.1 * Math.random(), (Math.random() - 0.5) * 0.25)); await wait(0.25); k.reach(1, rest); k.gaze = () => cam.position; for (let j = 0; j < 3; j++) setTimeout(() => snd('crunch_eat', 0.14, 0.8 + j * 0.05), 300 + j * 420); await wait(1.5);
      if (i === 0) { await wait(0.3); if (bad) { k.mood(); await say(bad.line[0]); } else { k.nod(); await say(a.taste); } await wait(0.5); }
    }
    hold(); h.removeFromParent(); c.eaten = true; c.vol.dispose(); (c.extra || []).forEach((x) => x.dispose()); k.reach(1, null); void dish; void cup; void pw;
  }
  feel(S.eye, S.look, S.fov, 1.3); eng.focus(1.25, 0.9, 0.5); await wait(0.7); k.nod(); await say(a.thanks); await wait(1.4); await asks.done(who); snd('coin', 0.5); profile.data.yen += 0;

  // the recipe of the house, once
  const dish = A.list[1].want; if (taught && NAMES[dish]) {
    for (const [i, line] of TEACH[who].entries()) {
      if (i) { const card = await recipeCard(dish, CARD[who]); M.scene.add(card); const here = () => k.grip(), face = new Q4(); k.reach(1, () => ({ T: new V3(-0.14, k.R.sh[0][1] - 0.12, k.R.wide[2] + 0.06), f: new V3(0.5, 0.2, 0.85), n: new V3(0, 0.95, -0.2) })); k.gaze = () => card.position; await wait(0.9); snd('page_turn', 0.35, 1.2); const end = () => cam.localToWorld(new V3(0, -0.008, -0.27)), fq = () => cam.getWorldQuaternion(face).multiply(new Q4().setFromAxisAngle(new V3(1, 0, 0), Math.PI / 2 - 0.12)); card.position.copy(here()); card.quaternion.copy(fq()); card.scale.setScalar(0.4);
        tween(0.5, (e) => card.scale.setScalar(0.4 + 0.6 * e)); await arc(card, () => ({ pos: end(), quat: fq() }), { dur: 1.1, height: 0.05, squash: 0 }); k.reach(1, null); k.gaze = () => cam.position; eng.focus(0.30, 0.1, 0.9); say(line); input.hideCursor(false); await new Promise((res) => { const hh = ov.hint('take the recipe', { anchor: () => cam.localToWorld(new V3(0.088, -0.045, -0.27)), choice: () => { hh.remove(); res(); } }); }); input.hideCursor(true); snd('page_turn', 0.4); await arc(card, () => ({ pos: cam.localToWorld(new V3(0.03, -0.20, -0.14)), quat: fq() }), { dur: 0.7, height: 0.02, squash: 0 }); card.removeFromParent(); eng.focus(1.25, 0.9, 0.5); ov.say(`New on the fridge: ${NAMES[dish]}`); snd('furin', 0.25); await wait(1.6); }
      else { await say(line); await wait(1.2); }
    }
  }
  // three baskets on the house
  game.stock.put(A.wares); say(`${{ rabbit: 'And beans. Three baskets. Carry them yourself.', bear: 'And some honey. They said you may have it.', monkey: 'And mangoes! Three! I am ruined! Take them!' }[who]}`); k.point(0.7); const it = M.items.get(A.wares); if (it) it.to = 1; snd('paper_bag', 0.35, 0.9); ov.hint(`${GOODS[A.wares].name} for ${BASKET} dishes`, { anchor: () => it.node.getWorldPosition(new V3()).add(new V3(0, 0.16, 0)), life: 2.4 }); await wait(2.4); k.point(0); if (it) it.to = 0;
  await life.veil(true, 0.45); offC(); hover(); k.gaze = null; k.chew = 0; s.k.scene.attach(plate); M.busy = false; M.exit(); input.hideCursor(false); game.hands?.use?.(null); life.veil(false, 0.5);
  return { extra: a.pay, bad, wanted: true, note: { rabbit: 'Usu wrote it on the wall. In flour.', bear: 'Kuma kept one crumb for the queen.', monkey: 'Saru has already told the whole street.' }[who], back: { at: [0.95, 0.62], look: [1.6, 1.6, 0.9] }, after: () => {} };
}
