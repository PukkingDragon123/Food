import * as THREE from 'three';
import { Meter } from '../ui/qte.js';
import { rayHit, CHALF } from './board.js';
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
  const h = c.holder, y0 = h.position.y, q0 = h.quaternion.clone(), still = s.game.hands?.roll(h, 0.026);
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
  still?.(); c.domed = true; c.busy = false;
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
  const H = s.game.hands, stop = H?.job((side) => side === (H.side < 0 ? -1 : 1) ? { at: toWorld(c.vol, p), kind: 'pinch', w: 0.012 } : null);
  for (let i = 0; i < 6; i++) { await pull(c, p, step); p.add(step); }
  stop?.();
  c.face = f; c.back = f.clone().negate(); c.nosed = true;
}

export async function phaseShape(s) {
  const k = s.k, tray = k.p.Tray, cs = s.state.cookies;
  const tc = tray.getWorldPosition(new V3());
  await s.view(k.frame(tc, { back: 0.22, up: 0.27, fov: 38 }), { duration: 1.3 });
  s.game.engine.focus(0.36, 0.12, 1.2);
  s.say('Roll each one into a ball. Then pinch out a little nose.', 'ひとつずつ丸めて、鼻をつまみだして');
  const meshes = () => cs.map((c) => c.vol.mesh);
  const of = (m) => cs.find((c) => c.vol.mesh === m);
  let h = s.hint('click a circle: roll it into a ball', 'クリックで丸める', () => cs[0].holder.getWorldPosition(new V3()).add(new V3(0, 0.02, 0)), { offset: [30, -36], life: 6 });
  let hNose = null, drag = null, finished = false; const meter = new Meter(s.ov, { icon: 'dish_hedgehog', beads: cs.length }); let made = -1;
  const offIn = s.input.on((t) => {
    if (t === 'down') {
      const hit = rayHit(s, meshes());
      const c = hit && of(hit.object);
      if (!c || c.busy) return;
      if (!c.domed) {
        h?.remove(); h = null;
        roll(s, c).then(() => {
          if (!hNose) hNose = s.hint('drag from the edge: pull a nose', 'ふちからドラッグで鼻', () => c.holder.getWorldPosition(new V3()).add(new V3(0, 0.025, 0)), { offset: [30, -40], life: 6 });
        });
      } else if (!c.nosed) {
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
        s.audio.play('squeeze', { vol: 0.3, rate: 1.9 });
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
      const n = cs.filter((c) => c.nosed).length; if (n !== made) { made = n; meter.count(n); }
      if (finished || (cs.length && cs.every((c) => c.nosed))) { poll(); res(); }
    });
  });
  offIn(); live(); trayOff(); h?.remove(); hNose?.remove(); meter.count(cs.length); meter.remove();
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
  const bowl = k.p.Almonds;
  const near = (dx, dz) => tray.localToWorld(new V3(dx, 0, dz)).setY(TABLE_Y + 0.0002);
  if (bowl) { await arc(bowl, { pos: near(0.19, 0.06), quat: yaw(20) }, { dur: 0.9, height: 0.12, squash: 0.03 }); k.scene.attach(bowl); s.audio.play('wood_tap', { vol: 0.3, rate: 1.2 }); }
  s.say('Spines. Caramel almonds on her back, leaning toward the tail.', 'トゲはキャラメルアーモンド。しっぽに向けてさしてね');
  const meshes = () => cs.map((c) => c.vol.mesh);
  const of = (m) => cs.find((c) => c.vol.mesh === m);
  const h = s.hint('click or drag on the back', '背中をクリック・なぞる', () => cs[0].holder.getWorldPosition(new V3()).add(new V3(0, 0.03, 0)), { offset: [30, -40], life: 6 });
  let hold = null, total = 0, warned = false, finished = false, nudged = false; const meter = new Meter(s.ov, { icon: 'i_almond', cap: `0 / ${cs.length}` });
  const put = (c, hit) => {
    const p = toLocal(c.vol, hit.point), n = hit.face.normal.clone();
    if (isFace(c, p)) {
      if (!warned) { warned = true; s.say('Not on the face. She has to see.', '顔はやめて。前が見えない'); }
      return false;
    }
    if (!al.place(c, p, n)) return false;
    caramelUnder(c, p);
    total++; meter.set(cs.reduce((a, q) => a + Math.min(36, q.almonds?.length || 0), 0) / (36 * cs.length), `${cs.filter((q) => (q.almonds?.length || 0) >= 36).length} / ${cs.length}`); if (total % 4 === 0) meter.bump();
    s.audio.play(total % 3 ? 'crumbs' : 'chocolate_snap', { vol: 0.12, rate: 1.7 + Math.random() * 0.3 });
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

export { domeOf, roll, pull, toLocal, toWorld };
