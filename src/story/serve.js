import * as THREE from 'three';
import { B } from '../core/assets.js';
import { arc, tween, ease, wait } from '../game/motion.js';
import { verdict } from '../game/fails.js';
import { MORE } from '../game/more/index.js';

/**
 * Bringing somebody what you made. The plate is the plate you filled and the piece in his paws is the piece you shaped:
 * when he bites it, it is bitten.
 */
const V3 = THREE.Vector3, Q4 = THREE.Quaternion, TOP = 0.3425, SIT = B(6.02, 1.60, 1.00), ACROSS = B(4.62, 1.63, 0.47), PLACE = B(5.09, 1.615, TOP);
const FIRST = {
  dirt: ['Jelly. Good. I had to ask.', 'Biscuit, cocoa, cream. That is not dirt. That is a plan.'], dorayaki: ['Warm. The edges are soft.', 'You have been practising.'], bear: ['It looked at me until the end.', 'Butter. Real butter.'], hedgehog: ['Crunchy uncle.', 'The spines are the best part.'], seal: ['Smooth. Quiet. A good seal.', 'I almost could not.'], lemon: ['Cold. Sour. Good morning.', 'My whiskers stood up.'],
  puff: ['There is a lot of cream in there. Good.', 'It said something when I bit it.'], honey: ['I can hear the bees.', 'Sticky. I am not sharing.'], tart: ['The strawberries are still thinking about summer.', 'Crisp. Then soft. Then gone.'], tartgrape: ['Pop. Pop. Pop.', 'Better than the glass.'], tartcat: ['Do not tell the third floor.', 'Very good cat.'], tartmango: ['So this is 1974.', 'Sunny.'],
};

/** `bite(n)`: the nth bite out of piece `c`, from its -z side: the shell, the filling, the fruit and the almonds all lose their share. */
export function biter(s, c, mid, rad, { vol = 0.5, lowpass = 0, puff = null } = {}) {
  const cup = !!c.container, soft = MORE[s.recipe]?.soft ?? /seal|puff|dorayaki|honey|lemon|dirt/.test(s.recipe); return async (n) => {
    const a = [-0.55, 0.6, 0][n] ?? 0, out = new V3(Math.sin(a), 0, -Math.cos(a)), r = rad * (0.62 + 0.10 * n), bc = mid.clone().addScaledVector(out, rad * (0.86 - 0.42 * n)); s.audio.play(soft ? 'squeeze' : 'cookie_bite', { vol, rate: soft ? 0.62 : 0.8, ...(lowpass ? { lowpass } : {}) });
    if (c.cherry) c.cherry.visible = false; if (c.decor) for (const o of c.decor) if (o.visible && o.position.distanceTo(bc) < r * 1.2) o.visible = false;
    for (const xv of c.extra || []) { const l = xv.mesh.worldToLocal(c.vol.mesh.localToWorld(bc.clone())), d = out.clone().negate().transformDirection(c.vol.mesh.matrixWorld).transformDirection(xv.mesh.matrixWorld.clone().invert()); xv.ops([{ op: 'bite', c: l.toArray(), dir: d.toArray(), r }]); }
    if (c.nibble?.(bc, r)) s.audio.play('squelch', { vol: vol * 0.6, rate: 1.3, ...(lowpass ? { lowpass } : {}) }); s.almonds?.bite(c, bc, r); await c.vol.ops([{ op: 'bite', c: bc.toArray(), dir: [-out.x, 0, -out.z], r, ...(cup ? { spoon: true } : {}) }]); if (puff) s.game.puffs?.spawn('flour', puff(), 3, 0.02, { a: 0.35, scale: 0.5 });
  };
}

/** What leaned on the piece that was taken falls flat on the plate. */
export function flop(s, rest, plate) {
  if (rest.length !== 1) return;                                     // in a heap they still have each other
  const top = plate.getWorldPosition(new V3()).y + (plate.tags?.food_surface ?? 0.0116), up = new V3(), Y = new V3(0, 1, 0); for (const c of rest) {
    const h = c.holder, q0 = h.getWorldQuaternion(new Q4()); up.set(0, 1, 0).applyQuaternion(q0); if (up.y > 0.985 || c.container) continue; const g = c.vol.mesh.geometry; if (!g.boundingBox) g.computeBoundingBox();
    const pq = h.parent.getWorldQuaternion(new Q4()).invert(), flat = new Q4().setFromUnitVectors(up.clone().multiplyScalar(up.y < 0 ? -1 : 1).normalize(), Y).multiply(q0), a = h.quaternion.clone(), b = pq.multiply(flat), p0 = h.position.clone(); h.quaternion.copy(b); h.updateWorldMatrix(true, true); const low = new THREE.Box3().setFromObject(c.vol.mesh, true).min.y, w = h.getWorldPosition(new V3()); w.y += top - low; const p1 = h.parent.worldToLocal(w); h.quaternion.copy(a); h.updateWorldMatrix(true, true);
    tween(0.34, (k) => { h.quaternion.slerpQuaternions(a, b, k * k); h.position.lerpVectors(p0, p1, k * k); }, (x) => x).then(() => s.audio.play('cloth', { vol: 0.16, rate: 1.5 }));
  }
}

export async function serve(s, lord = s.game.landlord) {
  const k = s.k, { engine: eng, overlay: ov, rig, profile, apartment: apt } = s.game, him = lord.him, plate = s.state.plateObj || k.p.PlateRinka, life = s.game.life, cam = eng.camera, snd = (n, v = 0.4, r = 1) => s.audio.play(n, { vol: v, rate: r }), tea = s.game.layout?.items.get('tea')?.root, home = s.game.layout?.items.get('cushion_b');
  const orders = s.game.orders, order = orders?.now, wanted = order?.want === s.recipe, bad = verdict(s), face = () => cam.position.distanceTo(lord.at(0, 0.92, 0.3));
  // the window is behind you: its light falls on him while you sit there
  s.game.input.hideCursor(true); ov.clearHints(); snd('ceramic_clink', 0.4); await life.veil(true, 0.4); apt.sit = B(6.05, 0.95, 1.55); if (tea) tea.visible = false; him.clear();
  // across the flat, and down in front of him
  k.scene.attach(plate); plate.position.copy(PLACE).add(new V3(0.13, 0.16, 0)); plate.quaternion.premultiply(new Q4().setFromAxisAngle(new V3(0, 1, 0), Math.PI / 2)); rig.set(SIT, ACROSS, 43); rig.update(0); lord.gaze = () => plate.position; eng.focus(face(), 0.7, 0.8); life.veil(false, 0.5); await wait(0.35);
  await arc(plate, { pos: PLACE.clone(), quat: plate.quaternion.clone() }, { dur: 0.75, height: 0.01, squash: 0 }); snd('plate_set', 0.6); s.game.hands?.drop?.(plate); s.game.hands?.use?.('off'); await wait(0.35);
  him.curious = 1; him.gleam(); await lord.say(wanted ? 'Is that mine.' : 'I did not ask for that. Give it here.'); await wait(1.5); him.curious = 0;
  // he picks the one closest to him
  const left = s.state.plated.filter((c) => !c.eaten && c.vol), at = new V3(), c = left.sort((a, b) => a.holder.getWorldPosition(at).x - b.holder.getWorldPosition(at).x)[0]; let bites = 0;
  if (c) {
    k.lifts.delete(c.holder); await c.vol.info?.(); c.vol.mesh.geometry.computeBoundingBox(); const bb = c.vol.mesh.geometry.boundingBox.clone(), mid = bb.getCenter(new V3()), rad = Math.max(bb.max.x - bb.min.x, bb.max.z - bb.min.z) / 2; him.grip = rad * 1.16; him.rest = 0;
    snd('cloth', 0.2, 0.8); await arc(c.holder, () => him.holdPose(), { dur: 0.75, height: 0.07, squash: 0 }); him.arm.attach(c.holder); flop(s, left.slice(1), plate); lord.gaze = null; await wait(0.5);
    const bite = biter(s, c, mid, rad, { puff: () => lord.at(0, 0.84, 0.34) });
    for (; bites < 3; bites++) {
      him.onBite = () => bite(bites); him.eat = 0; him.munch(); await wait(1.05 + 1.15);
      if (bites === 0) { await wait(1.6); if (bad) { him.shake(); await lord.say(bad.line[0]); } else { him.cheer(); await lord.say((FIRST[s.recipe] || MORE[s.recipe]?.first || ['Hm. Good.', 'Good.'])[(profile.data.dishes?.[s.recipe] || 0) ? 1 : 0]); } await wait(2.0); }
      else await wait(1.2);
    }
    him.onBite = null; c.holder.removeFromParent(); c.eaten = true; c.vol.dispose(); (c.extra || []).forEach((x) => x.dispose()); snd('ceramic_clink', 0.1, 1.5);
  }
  him.grip = null; him.rest = 1; lord.gaze = () => plate.position; await wait(0.6);
  await lord.say(left.length > 1 ? 'The rest is for later. Later is soon.' : 'The plate you may keep.'); await wait(2.0); lord.gaze = null; let extra = 0;
  if (wanted) { him.nod = 1.6; await lord.say(order.thanks); extra = order.pay; await wait(2.2); await orders.done(); }
  s.game.input.hideCursor(false); s.game.hands?.use?.(null);
  return { extra, bad, wanted, after: async () => { him.clear(false); if (tea) tea.visible = true; const next = orders?.now; if (wanted && next) { await wait(0.4); lord.say(next.ask + ' I wrote it down.'); } } };
}
