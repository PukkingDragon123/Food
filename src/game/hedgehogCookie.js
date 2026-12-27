import * as THREE from 'three';
import { Meter } from '../ui/qte.js';
import { rayHit, CHALF, squash, onPieces } from './board.js';
import { tween, wait, arc, ease } from './motion.js';
import { TABLE_Y, yaw } from './kitchen.js';

/**
 * Hedgehog almond cookies (はりねずみクッキー): the round pieces from the cutter are rolled into domes, a nose is
 * pinched out with a drag, then caramel almond slices are pressed into the back as spines.
 */
const V3 = THREE.Vector3;
const UP = new V3(0, 1, 0);
const CARAMEL = [168, 98, 34, 235];
const _rc = new THREE.Raycaster();

const toLocal = (v, p) => { v.mesh.updateWorldMatrix(true, false); return v.mesh.worldToLocal(p.clone()); };
const toWorld = (v, p) => { v.mesh.updateWorldMatrix(true, false); return v.mesh.localToWorld(p.clone()); };

/** Dome size from the current mesh (local): centre on the floor, radius, height. */
function domeOf(c) {
  const g = c.vol.mesh.geometry;
  g.computeBoundingBox();
  const b = g.boundingBox;
  return { ctr: new V3((b.min.x + b.max.x) / 2, 0, (b.min.z + b.max.z) / 2), R: Math.max(b.max.x - b.min.x, b.max.z - b.min.z) / 2, top: b.max.y };
}

/** Roll the round piece into a ball, set it down and press it into a dome. */
async function roll(s, c) {
  c.busy = true;
  const h = c.holder, y0 = h.position.y, q0 = h.quaternion.clone(); unroll(c, CHALF);
  s.audio.play('knead', { vol: 0.4, rate: 1.5 });
  const lift = tween(0.55, (e) => {
    h.position.y = y0 + Math.sin(e * Math.PI) * 0.03;
    h.quaternion.copy(q0).multiply(new THREE.Quaternion().setFromAxisAngle(UP, Math.sin(e * Math.PI) * 0.9));
  }, ease.inOut);
  const u = (c.vol.material || c.vol.mesh?.material)?.userData?.uniforms;
  if (u?.uCrack) u.uCrack.value = 0.3; // a soft dome bakes with only a few hairline cracks
  await c.vol.ops([{ op: 'regather', c: [CHALF, 0, CHALF], lump: 0.0006 }]);
  await lift;
  h.position.y = y0; h.quaternion.copy(q0);
  s.audio.play('squeeze', { vol: 0.25, rate: 1.6 });
  await c.vol.ops([{ op: 'press', c: [CHALF, 0, CHALF], r: 0.02, amt: 0.1, floor: 0 }, { op: 'smooth', c: [CHALF, 0.012, CHALF], r: 0.03, s: 0.32 }, { op: 'smooth', c: [CHALF, 0.012, CHALF], r: 0.03, s: 0.2 }]);
  c.domed = true; c.busy = false;
}

/** Back to lying square on its slot, however it was turned. */
const unroll = (c, half) => { c.vol.group.position.set(-half, 0, -half); c.vol.group.quaternion.identity(); };

/**
 * Rolled under the palm: press a piece and go round and round. It tumbles after the pointer and its lumps go; held still it rolls by itself,
 * slower. Keep holding and the next one you come to rolls too. half: middle of its volume; settle(c): the form it takes when it is put down.
 */
export function rubbing(s, cs, { half, settle, done, first }) {
  const _d = new V3(), _w = new V3(), _q = new THREE.Quaternion(), _h = new THREE.Quaternion(), loop = s.audio.loop('knead_loop', { vol: 0, bus: 'sfx', fadeIn: 0.05, rate: 1.35 });
  let c = null, armed = false, last = null;
  const pose = (c) => { const r = c.rub, g = c.vol.group; g.quaternion.copy(r.q4); g.position.set(-half, -r.cy, -half).applyQuaternion(r.q4); g.position.x += r.off.x; g.position.z += r.off.z; g.position.y += r.y; };
  const ball = (c, t, lump) => { const r = c.rub; return { op: 'morph', keep: false, t, lump, seed: r.seed, floor: -0.01, parts: [{ c: [half, r.cy, half], r: [r.R, r.R, r.R], ax: [1, 0, 0, 0, 1, 0, 0, 0, 1], k: 0 }] }; };
  const take = (k) => {
    c = k; c.busy = true; s.audio.play('knead', { vol: 0.3, rate: 1.5 }); first?.(); first = null;
    if (!c.rub) { const r = c.rub = { q: 0, sent: 0, off: new V3(), q4: new THREE.Quaternion(), R: 0, cy: 0, y: 0, a: Math.random() * 6, seed: Math.random() * 60, spin: 0 }; c.vol.info().then((I) => { r.R = Math.min(Math.cbrt((I.volume * 3) / (4 * Math.PI)), (c.vol.size.y - 0.0022) / 2); r.cy = r.R + 0.0012; r.y = r.R; r.V = I.volume; c.vol.ops([...[1, 2, 3].map((n) => ({ op: 'tint', color: I.color, t: 1, seed: n * 7 })), ball(c, 0.6, 0.0011), ball(c, 0.55, 0.0011)]).then(() => { r.round = true; }); }); }
  };
  const put = async (k) => {
    const r = k.rub, q0 = r.q4.clone(), o0 = r.off.clone(); s.audio.play('squeeze', { vol: 0.25, rate: 1.7 });
    await tween(0.2, (e) => { r.q4.slerpQuaternions(q0, _h.identity(), e); r.off.copy(o0).multiplyScalar(1 - e); r.y = r.R + (r.cy - r.R) * e; pose(k); }, ease.inOut);
    unroll(k, half); squash(k.holder, 0.17, 0.5); await settle(k); k.domed = true; k.busy = false; done?.(k);
  };
  const offIn = s.input.on((t) => { if (t === 'down') armed = !!open(); if (t === 'up') armed = false; });
  const open = () => { const hit = rayHit(s, cs.filter((k) => !k.domed && !k.busy).map((k) => k.vol.mesh)); return hit && cs.find((k) => k.vol.mesh === hit.object); };
  const off = s.game.engine.add((dt) => {
    const down = armed && s.input.down; if (!c && down) { const k = open(); if (k) { take(k); last = null; } }
    if (!c) { loop.set(0, 0.1); return; }
    const r = c.rub; if (!r.R) return;
    if (!down) { c.busy = false; c = null; return; }
    c.holder.getWorldPosition(_w); const p = s.input.planeHit(UP, _d.set(0, _w.y + r.R, 0)), l = p && last ? Math.min(0.03, p.distanceTo(last)) : 0; last = p?.clone() || last;
    r.q = Math.min(1, r.q + dt * 0.42 + l / 0.34); r.a += dt * (6 + Math.min(8, l / Math.max(dt, 1e-3) * 25)); loop.set(0.15 + Math.min(0.45, l / Math.max(dt, 1e-3)), 0.06);
    // it follows the palm, a little behind, and turns by exactly as far as it goes
    const to = p ? p.clone().sub(_w).setY(0).clampLength(0, 0.006) : new V3(); to.x += Math.cos(r.a) * 0.0045; to.z += Math.sin(r.a) * 0.0045; c.holder.getWorldQuaternion(_h).invert(); to.applyQuaternion(_h);
    const was = r.off.clone(); r.off.lerp(to, 1 - Math.exp(-dt * 16)); const d = was.sub(r.off).negate(), len = d.length();
    if (r.round && len > 1e-6) r.q4.premultiply(_q.setFromAxisAngle(_d.set(d.z / len, 0, -d.x / len), len / r.R)).normalize(); if (r.round) pose(c); else c.vol.group.position.set(-half + r.off.x * 0.4, 0, -half + r.off.z * 0.4);
    if (r.round && !c.vol.busy && r.q - r.sent > 0.1) { r.sent = r.q; c.vol.ops([ball(c, 0.5, 0.0011 * (1 - r.q) + 0.00012)]); }
    if (r.q >= 1 && r.round) { const k = c; c = null; put(k); }
  });
  return () => { offIn(); off(); loop.stop(0.2); };
}

/** One pull of the nose: drag dough at p (local) by d (local). */
function pull(c, p, d) {
  return c.vol.ops([{ op: 'grab', c: [p.x, p.y, p.z], r: 0.0068, delta: [d.x, d.y, d.z] }]);
}

async function autoNose(s, c, rng = Math.random) {
  const { ctr, R, top } = domeOf(c);
  // face the room (toward the camera) with a little personality in the angle
  const cam = s.game.engine.camera.getWorldPosition(new V3());
  const f = toLocal(c.vol, cam).sub(ctr).setY(0).normalize().applyAxisAngle(UP, (rng() - 0.5) * 0.9);
  const p = ctr.clone().addScaledVector(f, R * 0.78).setY(top * 0.42);
  const step = f.clone().multiplyScalar(0.0011).addScaledVector(UP, 0.00018);
  for (let i = 0; i < 6; i++) { await pull(c, p, step); p.add(step); }
  c.face = f; c.back = f.clone().negate(); c.nosed = true;
}

export async function phaseShape(s) {
  const k = s.k, tray = k.p.Tray, cs = s.state.cookies;
  await s.view(onPieces(s), { duration: 1.3 });
  s.game.engine.focus(0.36, 0.12, 1.2);
  s.say('Roll them round under your palm. Then pinch out a little nose.', 'てのひらで丸めて、鼻をつまみだして'); s.game.hands?.use('off');
  const meshes = () => cs.map((c) => c.vol.mesh);
  const of = (m) => cs.find((c) => c.vol.mesh === m);
  const over = () => cs[0].holder.getWorldPosition(new V3()).add(new V3(0, 0.012, 0)); let h = s.hint('hold and go round', '押しながらくるくる', over, { offset: [64, -52] }), g = s.ov.gesture('circle', { anchor: over, size: 34 });
  let hNose = null, drag = null, finished = false; const meter = new Meter(s.ov, { icon: 'dish_hedgehog', beads: cs.length }); let made = -1;
  const rubOff = rubbing(s, cs, { half: CHALF, first: () => { h.remove(); g.remove(); h = g = null; },
    settle: async (c) => {
      const u = (c.vol.material || c.vol.mesh?.material)?.userData?.uniforms; if (u?.uCrack) u.uCrack.value = 0.3;
      await c.vol.ops([{ op: 'regather', c: [CHALF, 0, CHALF], lump: 0.0003 }, { op: 'press', c: [CHALF, 0, CHALF], r: 0.02, amt: 0.1, floor: 0 }, { op: 'smooth', c: [CHALF, 0.012, CHALF], r: 0.03, s: 0.32 }, { op: 'smooth', c: [CHALF, 0.012, CHALF], r: 0.03, s: 0.2 }]);
    },
    done: (c) => { if (!hNose && !cs.some((q) => q.nosed)) hNose = s.hint('pull a nose from the edge', 'ふちをひっぱって鼻', () => c.holder.getWorldPosition(new V3()).add(new V3(0, 0.025, 0)), { offset: [30, -40], life: 9 }); } });
  const offIn = s.input.on((t) => {
    if (t === 'down') {
      const hit = rayHit(s, meshes());
      const c = hit && of(hit.object);
      if (!c || c.busy) return;
      if (c.domed && !c.nosed) {
        const L = toLocal(c.vol, hit.point);
        drag = { c, p: L, total: 0, y: hit.point.y, last: hit.point.clone() };
      }
    }
    if (t === 'up' && drag) {
      const c = drag.c;
      if (drag.total > 0.0035) {
        const { ctr } = domeOf(c);
        c.face = drag.p.clone().sub(ctr).setY(0).normalize();
        c.back = c.face.clone().negate();
        c.nosed = true;
        s.audio.play('squeeze', { vol: 0.3, rate: 1.9 }); squash(c.holder, 0.12, 0.45);
        hNose?.remove();
        if (cs.filter((q) => q.nosed).length === 1) s.say('Oh. That is a face. Do the others.', 'あ、顔になった。ほかのも');
      }
      drag = null;
    }
  });
  const live = s.game.engine.add(() => {
    if (!drag || drag.c.vol.busy) return;
    const w = s.input.planeHit(UP, new V3(0, drag.y, 0));
    if (!w) return;
    const L = toLocal(drag.c.vol, w);
    const d = L.sub(drag.p).setY(0);
    const len = d.length();
    if (len < 0.0011 || drag.total > 0.0085) return;
    d.setLength(Math.min(0.0013, len)).addScaledVector(UP, 0.0002);
    pull(drag.c, drag.p, d);
    drag.p.add(d); drag.total += d.length();
    if (Math.random() < 0.35) s.audio.play('squeeze', { vol: 0.08, rate: 2.1 });
  });
  const trayOff = k.clickable(tray.parts.Tray || tray, { label: 'shape the rest', jp: '残りもまとめて', lift: 0, behind: () => s.state.cookies.map((c) => c.vol.mesh), onClick: () => { if (cs.some((c) => c.nosed)) finished = true; } });
  await new Promise((res) => {
    const poll = s.game.engine.add(() => {
      const n = cs.filter((c) => c.nosed).length; if (n !== made) { made = n; meter.count(n); if (n) { const c = cs.filter((q) => q.nosed).pop(), q = s.ov.project(c.holder.getWorldPosition(new V3())); s.ov.burst(q.x, q.y, 'star', 5, 70); } }
      if (finished || (cs.length && cs.every((c) => c.nosed))) { poll(); res(); }
    });
  });
  offIn(); rubOff(); live(); trayOff(); h?.remove(); g?.remove(); hNose?.remove(); meter.count(cs.length); meter.remove(); s.game.hands?.use();
  while (cs.some((c) => c.busy)) await wait(0.05);
  // the ones you did not get to: same hands, faster
  for (const c of cs) {
    if (!c.domed) await roll(s, c);
    if (!c.nosed) await autoNose(s, c);
  }
  s.game.profile.stat('hedgehogs_shaped', cs.length);
}

/** Random point on the back of a dome (local), found by casting at the real mesh. */
function backSurface(c) {
  const { ctr, R, top } = domeOf(c);
  const back = c.back || new V3(0, 0, -1);
  const v = c.vol;
  return (rng) => {
    const a = (rng() - 0.5) * Math.PI * 1.25;                    // ±112° around the tail
    const rr = R * (0.12 + Math.sqrt(rng()) * 0.86);
    const dir = back.clone().applyAxisAngle(UP, a);
    const oL = ctr.clone().addScaledVector(dir, rr).setY(top + 0.02);
    const o = toWorld(v, oL), e = toWorld(v, oL.clone().setY(-0.01));
    _rc.set(o, e.sub(o).normalize());
    const hit = _rc.intersectObject(v.mesh, false)[0];
    if (!hit) return null;
    const p = toLocal(v, hit.point);
    if (p.y < top * 0.16) return null;                             // not into the tray
    return { p, n: hit.face.normal.clone() };
  };
}

function isFace(c, p) {
  const { ctr } = domeOf(c);
  const r = p.clone().sub(ctr).setY(0);
  return c.face && r.length() > 0.004 && r.normalize().dot(c.face) > 0.5;
}

function caramelUnder(c, p) {
  return c.vol.ops([{ op: 'paintBrush', c: [p.x, p.y, p.z], r: 0.0024, paint: CARAMEL, strength: 0.3, mat: 4 }]);
}

export async function phaseAlmonds(s) {
  const k = s.k, tray = k.p.Tray, cs = s.state.cookies, al = s.almonds;
  const bowl = k.p.Almonds; s.view(onPieces(s), { duration: 1.0 }); s.game.hands?.use('off');
  const near = (dx, dz) => tray.localToWorld(new V3(dx, 0, dz)).setY(TABLE_Y + 0.0002);
  if (bowl) { await arc(bowl, { pos: near(0.19, 0.06), quat: yaw(20) }, { dur: 0.9, height: 0.12, squash: 0.03 }); k.scene.attach(bowl); s.audio.play('wood_tap', { vol: 0.3, rate: 1.2 }); }
  s.say('Spines. Caramel almonds on her back, leaning toward the tail.', 'トゲはキャラメルアーモンド。しっぽに向けてさしてね');
  const meshes = () => cs.map((c) => c.vol.mesh);
  const of = (m) => cs.find((c) => c.vol.mesh === m);
  const h = s.hint('click or drag on the back', '背中をクリック・なぞる', () => cs[0].holder.getWorldPosition(new V3()).add(new V3(0, 0.03, 0)), { offset: [30, -40], life: 6 });
  let hold = null, total = 0, warned = false, finished = false, nudged = false; const meter = new Meter(s.ov, { icon: 'i_almond', cap: `0 / ${cs.length}` });
  // they go in by the pinch: another beside the one you point at
  const beside = (c, p, n) => {
    const u = new V3().crossVectors(n, UP).normalize(), o = p.clone().addScaledVector(u.lengthSq() ? u : new V3(1, 0, 0), (Math.random() < 0.5 ? -1 : 1) * (0.0026 + Math.random() * 0.0016)).addScaledVector(n, 0.004);
    _rc.set(toWorld(c.vol, o), toWorld(c.vol, o.clone().sub(n)).sub(toWorld(c.vol, o)).normalize()); const hit = _rc.intersectObject(c.vol.mesh, false)[0]; if (!hit) return;
    const q = toLocal(c.vol, hit.point); if (!isFace(c, q) && q.y > 0.002 && al.place(c, q, hit.face.normal.clone(), { push: () => {} })) caramelUnder(c, q);
  };
  const put = (c, hit) => {
    const p = toLocal(c.vol, hit.point), n = hit.face.normal.clone();
    if (isFace(c, p)) {
      if (!warned) { warned = true; s.say('Not on the face. She has to see.', '顔はやめて。前が見えない'); }
      return false;
    }
    const click = () => { s.audio.play(total % 3 ? 'crumbs' : 'chocolate_snap', { vol: 0.13, rate: 1.7 + Math.random() * 0.3 }); };
    if (!al.place(c, p, n, { push: click })) return false;
    caramelUnder(c, p); beside(c, p, n);
    total++; meter.set(cs.reduce((a, q) => a + Math.min(36, q.almonds?.length || 0), 0) / (36 * cs.length), `${cs.filter((q) => (q.almonds?.length || 0) >= 36).length} / ${cs.length}`); if (total % 4 === 0) meter.bump();
    return true;
  };
  const offIn = s.input.on((t) => {
    if (t === 'down') {
      const hit = rayHit(s, meshes());
      const c = hit && of(hit.object);
      hold = c ? { c } : null;
      if (c) { h.remove(); put(c, hit); }
    }
    if (t === 'up') hold = null;
  });
  const live = s.game.engine.add(() => {
    if (!hold || !s.input.down) return;
    const hit = rayHit(s, [hold.c.vol.mesh]);
    if (hit) put(hold.c, hit);
  });
  const trayOff = k.clickable(tray.parts.Tray || tray, { label: 'done with spines', jp: 'トゲおわり', lift: 0, behind: () => s.state.cookies.map((c) => c.vol.mesh), onClick: () => { if (total >= 6) finished = true; } });
  await new Promise((res) => {
    const poll = s.game.engine.add(() => {
      if (!nudged && total >= 24) { nudged = true; s.say('Click the tray when they look prickly enough.', 'トゲトゲになったら天板をクリック'); }
      if (finished || cs.every((c) => (c.almonds?.length || 0) >= 36)) { poll(); res(); }       // all of them prickly: no need to say so
    });
  });
  offIn(); live(); trayOff(); meter.set(1, `${cs.length} / ${cs.length}`); meter.remove();
  // fill in any bald backs so no hedgehog leaves the board half dressed
  for (const c of cs) {
    const have = c.almonds?.length || 0;
    if (have < 36) {
      const surf = backSurface(c);
      for (let i = have; i < 52; i++) {
        let hit = null;
        for (let t = 0; t < 20 && !hit; t++) { hit = surf(Math.random); if (hit && !al.place(c, hit.p, hit.n)) hit = null; }
        if (hit) { caramelUnder(c, hit.p); if (i % 4 === 0) { s.audio.play('crumbs', { vol: 0.06, rate: 1.9 }); await wait(0.03); } }
      }
    }
  }
  s.game.hands?.use();
  if (bowl) arc(bowl, { pos: near(0.27, 0.16), quat: yaw(35) }, { dur: 0.8, height: 0.1, squash: 0.02 }).then(() => k.scene.attach(bowl));
  s.game.profile.stat('almonds', total);
}

/** Dev/test: shape + spine every cookie without input (used by skipBoard). */
export async function skipHedgehog(s, upto) {
  const cs = s.state.cookies;
  let seed = 11;
  const rng = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (const c of cs) { await roll(s, c); await autoNose(s, c, rng); }
  if (upto === 'shape') return;
  for (const c of cs) {
    const surf = backSurface(c);
    const placed = s.almonds.autoPlace(c, surf, 56, rng);
    await c.vol.ops(placed.map((hit) => ({ op: 'paintBrush', c: [hit.p.x, hit.p.y, hit.p.z], r: 0.0024, paint: CARAMEL, strength: 0.3, mat: 4 })));
  }
}

export { domeOf, roll, pull, toLocal, toWorld, unroll };
