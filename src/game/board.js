import * as THREE from 'three';
import { SkillDial, Meter } from '../ui/qte.js';
import { DoughVolume, DOUGH_COLORS } from '../food/dough.js';
import { outline, sd2 } from '../food/shapes.js';
import { B } from '../core/assets.js';
import { MORE } from './more/index.js';
import { TABLE_Y, yaw } from './kitchen.js';
import { tween, wait, arc, ease, spring } from './motion.js';

const UP = new THREE.Vector3(0, 1, 0);
const SH = 0.002, SN = 125, SNY = 40, SHALF = ((SN - 1) * SH) / 2;    // work volume on the board: 24.8 cm square
const CH = 0.0009, CN = 80, CNY = 24, CHALF = ((CN - 1) * CH) / 2;   // one cookie (5 cm cutters at 0.8)
const CUT_SCALE = 0.8;
const CNY_DOME = 36;                                                 // domed cookies stand 3 cm tall
const FH = 0.0012, FN = 41, FNY = 30, FHALF = ((FN - 1) * FH) / 2;   // cocoa face dough
const SHEET = 0.007;                                                 // rolled thickness (Japanese cut-out cookies, a little thick)
const TART_SHEET = 0.0042;                                           // sweet pastry for a tart: thin
const sheetT = (s) => (s.base === 'tart' ? TART_SHEET : SHEET);
const HMN = 64;
const COCOA_DOUGH = DOUGH_COLORS.cocoa;
export const CUTTERS = [
  { shape: 'bear', en: 'bear', jp: 'くま' }, { shape: 'cat', en: 'cat', jp: 'ねこ' }, { shape: 'bunny', en: 'bunny', jp: 'うさぎ' },
  { shape: 'seal', en: 'seal', jp: 'あざらし' }, { shape: 'hedgehog', en: 'hedgehog', jp: 'はりねずみ' }, { shape: 'heart', en: 'heart', jp: 'ハート' },
];
const _rc = new THREE.Raycaster();
const clamp = THREE.MathUtils.clamp;

// ------------------------------------------------------------------ helpers
function rayHit(s, objs) {
  _rc.setFromCamera(s.input.ndc, s.game.engine.camera);
  return _rc.intersectObjects(objs, false)[0] || null;
}

/** Resolve on a click (press + release without dragging) whose press satisfied test(). */
function clickOn(s, test) {
  return new Promise((res) => {
    let hit0 = null;
    const off = s.input.on((t, e) => {
      if (t === 'down') hit0 = test();
      if (t === 'up' && hit0 && (e?.moved ?? 0) < 8) { off(); res(hit0); }
    });
  });
}

function boardFrame(s) {
  const b = s.k.p.Board;
  b.updateWorldMatrix(true, true);
  const bb = new THREE.Box3().setFromObject(b.body);
  const c = bb.getCenter(new THREE.Vector3());
  return { center: new THREE.Vector3(c.x, bb.max.y, c.z), top: bb.max.y };
}

const toLocal = (v, p) => { v.mesh.updateWorldMatrix(true, false); return v.mesh.worldToLocal(p.clone()); };
const toWorld = (v, p) => { v.mesh.updateWorldMatrix(true, false); return v.mesh.localToWorld(p.clone()); };
const dirLocal = (v, d) => { v.mesh.updateWorldMatrix(true, false); return d.clone().applyQuaternion(v.mesh.getWorldQuaternion(new THREE.Quaternion()).invert()); };

function heightmap(v) {
  const hm = v.hm; hm.fill(0);
  const pos = v.mesh.geometry.attributes.position;
  if (!pos) return;
  const sc = HMN / (2 * SHALF);
  let top = 0;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
    const cx = clamp((x * sc) | 0, 0, HMN - 1), cz = clamp((z * sc) | 0, 0, HMN - 1);
    if (y > hm[cx + cz * HMN]) hm[cx + cz * HMN] = y;
    if (y > top) top = y;
  }
  v.top = top;
}
/** world point on top of the sheet's middle: centroid of the dough's footprint, at its typical thickness */
export function sheetMiddle(v) {
  const sc = (2 * SHALF) / HMN;
  let sx = 0, sz = 0, sy = 0, n = 0;
  for (let cz = 0; cz < HMN; cz++) for (let cx = 0; cx < HMN; cx++) {
    const y = v.hm[cx + cz * HMN];
    if (y > 0.0012) { sx += cx; sz += cz; sy += y; n++; }
  }
  if (!n) return v.group.localToWorld(new THREE.Vector3(SHALF, 0.004, SHALF));
  return v.group.localToWorld(new THREE.Vector3((sx / n + 0.5) * sc, sy / n, (sz / n + 0.5) * sc));
}
function heightAt(v, x, z) {
  const sc = HMN / (2 * SHALF);
  if (x < 0 || z < 0 || x > 2 * SHALF || z > 2 * SHALF) return 0;
  return v.hm[clamp((x * sc) | 0, 0, HMN - 1) + clamp((z * sc) | 0, 0, HMN - 1) * HMN];
}

function makeSheet(s) {
  const { center } = boardFrame(s);
  const pivot = new THREE.Group();
  pivot.position.copy(center);
  s.k.scene.add(pivot);
  const v = new DoughVolume([SN, SNY, SN], SH); v.material.side = THREE.DoubleSide; v.material.shadowSide = THREE.BackSide;      // peeled up, the sheet is seen from below
  v.group.position.set(-SHALF, 0, -SHALF);
  pivot.add(v.group);
  v.hm = new Float32Array(HMN * HMN); v.half = SHALF;
  v.top = 0;
  v.onMesh = () => heightmap(v);
  v.middle = () => sheetMiddle(v);
  s.sheet = v; s.sheetPivot = pivot;
  return v;
}

/** Soft landing wobble on an object's scale (its origin is the contact point). */
function squash(obj, amt = 0.16, dur = 0.55) {
  return tween(dur, (e, t) => {
    const k = Math.sin(t * Math.PI * 2.4) * Math.exp(-t * 4.2) * amt;
    obj.scale.set(1 + k * 0.55, 1 - k, 1 + k * 0.55);
  }, ease.linear).then(() => obj.scale.set(1, 1, 1));
}

function doughVolume(s) {
  // a tart tin takes about half the batch of sweet pastry: the rest is wrapped for another day, so the sheet
  // rolls out to a round that lines the tin instead of spreading wall to wall
  const grams = Math.max(120, s.bowl.grams || 250) * (s.base === 'tart' ? 0.5 : 1);
  return { grams, V: (grams / 1.15) * 1e-6 };     // mixed dough ~1.15 g/cm3: the loose flour has hydrated and packed
}

// ------------------------------------------------------------------ turn out
async function turnOut(s) {
  const { k, bowl } = s;
  const v = makeSheet(s);
  const info = s.state.doughInfo || (await bowl.vol.info());
  const { V } = doughVolume(s);            // by weight: what the bowl's sculpture measures has lost a little to its walls
  const r = Math.cbrt((V * 3) / (4 * Math.PI) / 0.78);
  const color = info.color && info.color[0] ? info.color.map((c) => Math.round(c)) : [240, 222, 182];
  s.state.dough = { V, color };
  const { center } = boardFrame(s);
  const bowlAt = bowl.center();      // frame the bowl and the board together: the turn-out travels between them
  const mid = center.clone().lerp(new THREE.Vector3(bowlAt.x, center.y, bowlAt.z), 0.45);
  await s.view(k.frame(mid, { back: 0.44, up: 0.43, fov: 40 }), { duration: 1.3 });
  s.say(s.base === 'tart' ? 'Half of it. The rest goes in the fridge for next time.' : 'Out it comes. Onto the board.', s.base === 'tart' ? '半分だけ。のこりは冷蔵庫へ' : '台にとりだして');
  const h = s.hint('turn it out', 'とりだす', () => bowl.center().add(new THREE.Vector3(0, 0.1, 0)), { offset: [18, -40] });
  await s.click(k.p.Bowl, 'bowl', 'ボウル');
  h.remove();
  await v.create([
    { op: 'ball', c: [SHALF, r * 0.74, SHALF], r: [r, r * 0.78, r * 0.96], color, lump: 0.0026, k: 0, flatBottom: 0.0005, seed: Math.random() * 90 },
    { op: 'flour', c: [SHALF, r * 1.5, SHALF], r: r * 1.3, amt: 0.22 },
  ]);
  v.group.visible = false;
  const bo = k.p.Bowl, home = { pos: bo.position.clone(), quat: bo.quaternion.clone() };
  const Zax = new THREE.Vector3(0, 0, 1);
  const over = center.clone().add(new THREE.Vector3(0.11, 0.17, -0.005));
  await arc(bo, { pos: over, quat: new THREE.Quaternion().setFromAxisAngle(Zax, 0.45) }, { dur: 0.8, height: 0.07, squash: 0 });
  await tween(0.42, (e) => bo.quaternion.setFromAxisAngle(Zax, 0.45 + e * 1.6), ease.inOut);
  bowl.vol.group.visible = false;
  v.group.visible = true;
  const g = v.group, base = g.position.clone();
  s.audio.play('squeeze', { vol: 0.3, rate: 0.7 });
  await tween(0.3, (e) => g.position.set(base.x + 0.075 * (1 - e), base.y + 0.12 * (1 - e) * (1 - e * 0.3), base.z), ease.in);
  g.position.copy(base);
  s.audio.play('knead', { vol: 0.85, rate: 0.75 });
  s.rig.shake(0.006);
  bowl._spawnDust(center.clone().add(new THREE.Vector3(0, 0.012, 0)), 16, 0.09);
  squash(s.sheetPivot, 0.2, 0.6);
  await arc(bo, home, { dur: 0.9, height: 0.08, squash: 0.03 });
  bowl.grams = 0; bowl.parts = {};
}

// ------------------------------------------------------------------ pinch, pull, rub
/** Resolves on a press that satisfies test(): the start of something held. */
const pressOn = (s, test) => new Promise((res) => { const off = s.input.on((t) => { if (t !== 'down') return; const hit = test(); if (hit) { off(); res(hit); } }); });
const TEAR = 0.046;                                                  // how far a neck of dough stretches before it lets go

/**
 * Pinch and pull. The dough comes along on a neck that thins and lets go; let go of it too soon and it springs back.
 * r: the piece as a ball. make(): the piece itself, hidden, { holder, ... }. Resolves as it tears: the piece hangs where the pointer has it.
 */
async function tearOff(s, { r = 0.0165, make, first }) {
  const v = s.sheet, eng = s.game.engine, I = await v.info(), V = I.volume, rest = V - (4 / 3) * Math.PI * r ** 3 * 0.86, col = (I.color || s.state.dough.color).map((c) => Math.round(c));
  let piece = null;
  for (let tries = 0; ; tries++) {
    const hit = await pressOn(s, () => rayHit(s, [v.mesh])); piece ||= make(); first?.(); first = null;
    s.audio.play('squeeze', { vol: 0.35, rate: 1.25 });
    const L = toLocal(v, hit.point), out = new THREE.Vector3(L.x - I.centroid[0], 0, L.z - I.centroid[2]), dir = out.lengthSq() > 1e-6 ? out.clone().normalize() : new THREE.Vector3(1, 0, 0);
    const from = L.clone().addScaledVector(dir, -Math.min(out.length(), r * 0.5)); from.y = Math.max(L.y - r * 0.4, r * 0.72);
    const lo = r + 0.003, hi = 2 * SHALF - lo, tip = new THREE.Vector3(), reach = (len) => { tip.copy(from).addScaledVector(dir, len); tip.y += r * 0.7 * Math.min(1, len / TEAR); tip.x = clamp(tip.x, lo, hi); tip.z = clamp(tip.z, lo, hi); return tip; };
    const shape = (len) => {                                           // drawn again from the same start every time, so it stretches and never swells
      const u = clamp(len / TEAR, 0, 1), D = reach(len).clone().sub(from), X = (D.lengthSq() > 1e-8 ? D.clone() : dir.clone()).normalize(), Z = new THREE.Vector3().crossVectors(X, UP).normalize(), Y = new THREE.Vector3().crossVectors(Z, X), ax = [...X.toArray(), ...Y.toArray(), ...Z.toArray()], n = 8, ops = [{ op: 'back' }], fat = 0.55 + 0.45 * Math.min(1, u * 2.2);
      for (let i = 0; i <= n; i++) { const t = i / n, p = from.clone().addScaledVector(D, t), rr = r * fat * (i === n ? 0.97 : 0.94 * (1 - 0.86 * Math.pow(u, 0.85) * Math.sin(Math.PI * Math.pow(t, 0.8)))); p.y -= Math.sin(Math.PI * t) * u * 0.005; ops.push({ op: 'ball', c: p.toArray(), r: [Math.max(rr, D.length() / n), rr, rr], ax, color: col, lump: 0.0004, k: 0.005, seed: 7 }); }
      ops.push({ op: 'conserve', V }); return ops;
    };
    v.ops([{ op: 'snap' }]);
    const loop = s.audio.loop('knead_loop', { vol: 0, bus: 'sfx', fadeIn: 0.05, rate: 1.25 }); let len = 0, sent = -1;
    const torn = await new Promise((res) => {
      const off = eng.add((dt) => {
        const down = s.input.down, p = down && s.input.planeHit(UP, new THREE.Vector3(0, hit.point.y, 0)), was = len; let want = 0;
        if (p) { const d = toLocal(v, p).sub(L).setY(0); want = Math.min(d.length(), TEAR * 1.25); if (want > 0.004) dir.lerp(d.normalize(), 1 - Math.exp(-dt * 12)).setY(0).normalize(); }
        len += (want - len) * (1 - Math.exp(-dt * (down ? 12 : 20))); loop.set(Math.min(0.6, Math.abs(len - was) / Math.max(dt, 1e-3) * 4), 0.05);
        if (!v.busy && Math.abs(len - sent) > 0.0007) { sent = len; v.ops(shape(len)); }
        if (len > TEAR || (!down && was > TEAR * 0.6)) { off(); res(true); } else if (!down && len < 0.0012) { off(); res(false); }
      });
    });
    loop.stop(0.1);
    if (!torn && tries < 2) { v.ops([{ op: 'back', end: true }]); squash(s.sheetPivot, 0.09, 0.4); s.audio.play('squeeze', { vol: 0.2, rate: 1.6 }); continue; }
    const C = toWorld(v, reach(Math.max(len, TEAR * 0.7)).clone()), q = from.clone().addScaledVector(dir, r * 0.8), a = from.clone().addScaledVector(dir, r * 0.3), b = from.clone().addScaledVector(dir, r * 2); piece = await piece;
    await v.ops([{ op: 'back', end: true }, { op: 'carve', a: a.toArray(), b: b.toArray(), r: r * 0.8, k: 0.006 }, { op: 'ball', c: q.toArray(), r: [r * 0.75, r * 0.24, r * 0.24], ax: [dir.x, 0, dir.z, 0, 1, 0, -dir.z, 0, dir.x], color: col, lump: 0.0004, k: 0.007, seed: 2 }, { op: 'conserve', V: rest }]);
    piece.holder.position.copy(C).y -= r * 0.7; piece.holder.visible = true;
    s.audio.play('squeeze', { vol: 0.5, rate: 1.7 }); s.audio.play('knead', { vol: 0.3, rate: 1.5 }); squash(s.sheetPivot, 0.10, 0.5); s.ov.pointer?.feel('excited', 0.6);
    piece.heal = (async () => { for (const k of [0.16, 0.24, 0.34, 0.45, 0.5]) await v.ops([{ op: 'round', k }, { op: 'smooth', c: [SHALF, 0.012, SHALF], r: 0.09, s: 0.2 }, { op: 'conserve', V: rest }]); })();
    return piece;
  }
}

/** What you tore off hangs from the pointer, still quivering, until you let go of it. */
function carry(s, holder) {
  const pos = holder.position.clone(), y = pos.y + 0.010; let t = 0;
  return new Promise((res) => {
    const off = s.game.engine.add((dt) => {
      t += dt; const p = s.input.planeHit(UP, new THREE.Vector3(0, y + 0.01, 0)); if (p) { p.y = y; if (p.distanceTo(pos) < 0.5) pos.lerp(p, 1 - Math.exp(-dt * 15)); }
      const k = 0.24 * Math.exp(-t * 6) * Math.cos(t * 27); holder.position.copy(pos); holder.scale.set(1 - k * 0.5, 1 + k, 1 - k * 0.5);
      if (!s.input.down) { off(); holder.scale.set(1, 1, 1); res(); }
    });
  });
}

/** Something worked through a lump by rubbing it about: streaks first, then none. Only held, it still turns under you, slower. */
async function workIn(s, vol, pivot, { color, R, need = 0.5, seed = 3, flat, clean = false, first }) {
  const V = (await vol.info()).volume, home = pivot.position.clone(), mid = vol.half ?? SHALF, acc = new THREE.Vector3(), last = new THREE.Vector3(), sway = new THREE.Vector3(); let q = 0, sent = 0, on = false, was = false, beat = 0, washed = !clean;
  const loop = s.audio.loop('knead_loop', { vol: 0, bus: 'sfx', fadeIn: 0.05, rate: 1.1 });
  await new Promise((res) => {
    const off = s.game.engine.add((dt) => {
      const down = s.input.down; if (down && !was) { const hit = rayHit(s, [vol.mesh]); on = !!hit; if (hit) { last.copy(hit.point); first?.(); first = null; s.audio.play('knead', { vol: 0.45, rate: 1.1 }); } } was = down;
      const p = on && down && s.input.planeHit(UP, new THREE.Vector3(0, home.y + R * 0.7, 0)); sway.set(0, 0, 0);
      if (p) {
        const d = p.clone().sub(last).setY(0), l = Math.min(0.02, d.length()); last.copy(p); acc.add(d); q = Math.min(1, q + dt * 0.28 + l / need); loop.set(Math.min(0.7, 0.12 + l / Math.max(dt, 1e-3) * 1.6), 0.06);
        sway.copy(p).sub(home).setY(0).clampLength(0, R * 0.6).multiplyScalar(0.3); pivot.rotation.y += dt * 0.7 + l * 9;
        if (!vol.busy) {
          const at = toLocal(vol, p), c = new THREE.Vector3(at.x - mid, 0, at.z - mid).clampLength(0, R * 0.55), D = dirLocal(vol, acc).setY(0).clampLength(0, R * 0.34), ops = [{ op: 'smudge', c: [mid + c.x, R * 0.62, mid + c.z], r: R * 0.95, delta: [D.x, 0, D.z], mix: 0.22 }, { op: 'press', c: [mid + c.x, 0, mid + c.z], r: R * 0.7, amt: 0.05, floor: 0 }];
          if (!washed && q > 0.4) { washed = true; ops.push({ op: 'regather', c: [mid, 0, mid], lump: R * 0.05 }); }      // the powder on the outside is inside now
          if (q - sent > 0.05) { ops.push({ op: 'tint', color, t: q, seed }); sent = q; } if (++beat % 2 === 0) ops.push({ op: 'round', k: 0.24, flat }, { op: 'conserve', V }); acc.set(0, 0, 0); vol.ops(ops);
        }
      } else loop.set(0, 0.1);
      pivot.position.lerp(sway.add(home), 1 - Math.exp(-dt * 14));
      if (q >= 1) { off(); res(); }
    });
  });
  loop.stop(0.2); s.audio.play('knead', { vol: 0.5, rate: 1.2 });
  tween(0.2, () => pivot.position.lerp(home, 0.4)).then(() => pivot.position.copy(home));
  await vol.ops([{ op: 'tint', color, t: 1, seed }, { op: 'tint', color, t: 1, seed: seed + 9 }, { op: 'round', k: 0.35, flat }, { op: 'smooth', c: [mid, R * 0.6, mid], r: R * 2, s: 0.25 }, { op: 'conserve', V }]);
  squash(pivot, 0.16, 0.45);
}

// ------------------------------------------------------------------ knead
/** One knead: press with the heel of the hand and push away; on release the far half folds back over. */
async function kneadCycle(s, i, dial, N) {
  const mid = [0.080, 0.092, 0.070, 0.098, 0.084][i % 5], tight = i * 0.0008; dial?.zone([['good', mid - 0.028, mid + 0.028], ['best', mid - 0.012 + tight, mid + 0.012 - tight]]);
  const v = s.sheet, pv = s.sheetPivot;
  const at = () => pv.position.clone().add(new THREE.Vector3(0, (v.top || 0.03) + 0.01, 0.03));
  const g = i < 2 ? s.ov.gesture('drag-up', { anchor: at, size: 42 }) : null;
  const h = i === 0 ? s.hint('press, push away', '押して、向こうへ', () => pv.position.clone().add(new THREE.Vector3(0.09, 0.05, 0)), { offset: [24, -30] }) : null;
  const loop = s.audio.loop('knead_loop', { vol: 0, bus: 'sfx', fadeIn: 0.05 });
  let pushed = 0, pressT = 0, gave = false;
  const last = new THREE.Vector3(), acc = new THREE.Vector3();
  await new Promise((res) => {
    let was = false, on = false;
    const off = s.game.engine.add((dt) => {
      const down = s.input.down;
      if (down && !was) {
        const hit = rayHit(s, [v.mesh]);
        on = !!hit;
        if (hit) { last.copy(hit.point); acc.set(0, 0, 0); s.audio.play('knead', { vol: 0.45, rate: 1.1 }); g?.remove(); h?.remove(); }
      }
      if (!down && was && on) {
        on = false;
        if (pushed > 0.03) { off(); res(); if (dial) { const how = dial.read(pushed); dial.p = Math.min(1, (i + 1) / N); dial.cheer(how || (pushed > mid ? 'oops' : 'soft')); if (how === 'best') dial.best = (dial.best || 0) + 1; } return; }
      }
      was = down;
      if (!down || !on) { loop.set(0, 0.1); return; }
      const p = s.input.planeHit(UP, new THREE.Vector3(0, pv.position.y + (v.top || 0.02) * 0.8, 0));
      if (!p) return;
      const d = p.clone().sub(last); d.y = 0;
      if (-d.z > 0) pushed += -d.z;                 // only pushing away stretches the dough
      if (!gave && pushed > mid - 0.012) { gave = true; s.audio.play('squeeze', { vol: 0.32, rate: 1.15 }); squash(pv, 0.05, 0.3); }      // far enough: it gives under your palm
      dial?.set(pushed, (i + Math.min(1, pushed / mid) * 0.6) / N);
      acc.add(d); last.copy(p); pressT += dt;
      loop.set(Math.min(0.8, d.length() / Math.max(dt, 1e-3) * 2.5), 0.05);
      if (!v.busy) {
        const L = toLocal(v, p);
        const ops = [{ op: 'press', c: [L.x, 0, L.z], r: 0.03, amt: Math.min(0.1, 0.025 + pressT * 0.06), floor: 0 }];
        if (acc.lengthSq() > 4e-6) {
          const D = dirLocal(v, acc).multiplyScalar(0.85);
          ops.push({ op: 'grab', c: [L.x, Math.max(0.004, heightAt(v, L.x, L.z) * 0.55), L.z], r: 0.034, delta: [D.x, 0, D.z] });
        }
        v.ops(ops);
        acc.set(0, 0, 0); pressT = 0;
      }
    });
  });
  loop.stop(0.2);
  await foldOver(s); dial?.set(0);
  await recenter(s, true);
}

/** Half the breadth of the dough as it lies now. */
const halfWidth = (v) => { const g = v.mesh?.geometry; if (!g?.attributes.position) return 0.05; g.computeBoundingBox(); const b = g.boundingBox; return Math.min(0.12, Math.max(b.max.x - b.min.x, b.max.z - b.min.z) / 2) || 0.05; };

/** Pressed out under the palms until it is thin enough to fold: a fold doubles the height. */
async function flatten(v, h) {
  for (let n = 0; n < 9; n++) { const i = await v.info(); if (i.top <= h * 1.04) return i; const [x, , z] = i.centroid; await v.ops([{ op: 'press', c: [x, 0, z], r: 0.062, amt: Math.min(0.24, 1 - h / i.top), floor: 0 }]); }
  return v.info();
}

async function foldOver(s) {
  const v = s.sheet;
  await flatten(v, 0.026);
  const info = await v.info();
  const [cx, , cz] = info.centroid;
  const n = dirLocal(v, new THREE.Vector3(0, 0, -1)); n.y = 0; n.normalize();   // the far half comes up and over toward you
  const top = Math.max(0.008, info.top * 0.9);
  await v.ops([{ op: 'foldBegin' }], { nomesh: true });
  s.audio.play('cloth', { vol: 0.25, rate: 0.75 });
  for (const th of [0.55, 1.15, 1.75, 2.35, 2.85, Math.PI]) { await v.ops([{ op: 'foldStep', f: [cx, cz], n: [n.x, n.z], top, theta: th }]); }
  await v.ops([{ op: 'foldEnd' }, { op: 'knead', absorb: 0.45, diffuse: 0.3 }, { op: 'smooth', c: [cx, top, cz], r: 0.09, s: 0.22 }, { op: 'round', k: 0.34 }, ...(v.V0 ? [{ op: 'conserve', V: v.V0 }] : [])]);
  s.audio.play('knead', { vol: 0.75, rate: 0.85 });
  s.bowl._spawnDust(toWorld(v, new THREE.Vector3(cx, top * 0.6, cz)), 4, 0.05);
}

/** Slide the dough back to the middle of the board (data shift + visual glide), optionally a quarter turn. */
async function recenter(s, turn) {
  const v = s.sheet, pv = s.sheetPivot;
  const info = await v.info();
  const dx = SHALF - info.centroid[0], dz = SHALF - info.centroid[2];
  const jobs = [];
  if (Math.hypot(dx, dz) > 0.003) {
    await v.ops([{ op: 'shift', d: [dx, 0, dz] }]);
    const g = v.group;
    g.position.set(-SHALF - dx, 0, -SHALF - dz);
    jobs.push(tween(0.45, (e) => g.position.set(-SHALF - dx * (1 - e), 0, -SHALF - dz * (1 - e)), ease.inOut));
  }
  if (turn) {
    const r0 = pv.rotation.y;
    s.audio.play('cloth', { vol: 0.15, rate: 1.3 });
    jobs.push(tween(0.5, (e) => { pv.rotation.y = r0 + e * Math.PI / 2; }, ease.inOut));
  }
  await Promise.all(jobs);
}

/** Pinch off a little dough, dust it with cocoa and squish it brown: the faces. */
async function faceDough(s) {
  const v = s.sheet, k = s.k;
  const { center } = boardFrame(s);
  s.game.hands?.use('pinch');
  s.view(k.frame(s.sheetPivot.position.clone().add(new THREE.Vector3(-0.045, 0.01, 0.018)), { back: 0.25, up: 0.29, fov: 38 }), { duration: 0.9 });
  s.say('Pinch off a little for the faces.', '顔用に少しちぎって');
  s.ov.keepClear([0, -0.06].map((dx) => () => s.sheetPivot.position.clone().add(new THREE.Vector3(dx, 0.02, 0))));
  const edge = (dx) => () => s.sheetPivot.position.clone().add(new THREE.Vector3(-0.055 + dx, 0.03, 0.03)), h = s.hint('pinch and pull', 'つまんでひっぱる', edge(0), { offset: [30, 26] }), gp = s.ov.gesture('drag-right', { anchor: edge(-0.03), size: -46 });
  const V = (20 / 1.15) * 1e-6, rf = Math.cbrt((V * 3) / (4 * Math.PI) / 0.8), color = s.state.dough?.color || [240, 222, 182];
  const dest = center.clone().add(new THREE.Vector3(-0.132, 0, 0.082));
  const make = async () => {
    const fp = new THREE.Group(), f = new DoughVolume([FN, FNY, FN], FH); fp.visible = false; s.k.scene.add(fp); f.half = FHALF; f.group.position.set(-FHALF, 0, -FHALF); fp.add(f.group);
    await f.create([{ op: 'ball', c: [FHALF, rf * 0.74, FHALF], r: [rf, rf * 0.8, rf], color, lump: 0.0012, k: 0, flatBottom: 0.0005, seed: Math.random() * 40 }]); return { holder: fp, vol: f };
  };
  const { holder: fp, vol: f } = await tearOff(s, { r: 0.0155, make, first: () => { h.remove(); gp.remove(); } });
  await carry(s, fp);
  await arc(fp, { pos: dest, quat: new THREE.Quaternion() }, { dur: 0.45, height: 0.045, squash: 0.14 });
  s.audio.play('knead', { vol: 0.35, rate: 1.4 });
  if (s.recipe === 'hedgehog') {            // no cocoa here: plain dough for the little round ears
    s.state.face = { vol: f, pivot: fp, color };
    s.say('Keep that bit. Ears, later.', 'それは耳用。とっておいて');
    return;
  }
  // cocoa: tip the tin over the piece and tap it
  s.say('Cocoa. Tap, tap.', 'ココアをトントン');
  const tin = k.p.Cocoa, tinHome = { pos: tin.position.clone(), quat: tin.quaternion.clone() };
  const th = s.hint('cocoa', 'ココア', () => k.world('Cocoa').add(new THREE.Vector3(0, 0.1, 0)), { circle: 32 });
  await s.click(tin, 'cocoa', 'ココア');
  th.remove();
  const tip = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), -2.0);
  await arc(tin, { pos: dest.clone().add(new THREE.Vector3(-0.045, 0.1, 0)), quat: tip }, { dur: 0.75, height: 0.07, squash: 0 });
  const base = tin.position.clone();
  for (let i = 0; i < 3; i++) {
    await tween(0.12, (e) => { tin.position.y = base.y - Math.sin(e * Math.PI) * 0.012; }, ease.linear);
    s.audio.play('wood_tap', { vol: 0.3, rate: 1.7 });
    const a = Math.random() * 6.28, rr = Math.random() * 0.006;
    f.ops([{ op: 'paintBrush', c: [FHALF + Math.cos(a) * rr, rf * 1.55, FHALF + Math.sin(a) * rr], r: 0.012, paint: [92, 56, 38, 255], strength: 0.9, mat: 3 }]);
  }
  await arc(tin, tinHome, { dur: 0.7, height: 0.06, squash: 0.04 });
  s.k.scene.attach(tin);
  // rubbed in: streaks first, then brown all through
  await s.view(k.frame(dest.clone().add(new THREE.Vector3(0.012, 0.012, 0)), { back: 0.155, up: 0.175, fov: 36 }), { duration: 0.8 });
  s.say('Rub it in until it is all brown.', '茶色になるまでこねて');
  const on = () => fp.position.clone().add(new THREE.Vector3(0, 0.02, 0)), hk = s.hint('hold and rub', '押しながらこねる', on, { offset: [70, -46] }), gk = s.ov.gesture('circle', { anchor: on, size: 34 });
  await workIn(s, f, fp, { color: COCOA_DOUGH, R: rf, need: 0.42, flat: 0.62, clean: true, first: () => { hk.remove(); gk.remove(); } });
  const col = COCOA_DOUGH.slice();
  s.state.face = { vol: f, pivot: fp, color: col };
  s.say('Perfect little cocoa dough.', 'ココア生地のできあがり');
}

export async function phaseKnead(s) {
  if (!s.sheet) await turnOut(s);
  const tiny = s.recipe === 'seal', N = tiny ? 3 : 5, zoom = clamp(halfWidth(s.sheet) / 0.034, 1, 1.4); s.game.hands?.use('palm', false);       // two hands over a lump this small would hide all of it
  await s.view(s.k.frame(boardFrame(s).center.clone().add(new THREE.Vector3(0, 0.01, -0.012)), { back: 0.22 * zoom, up: 0.25 * zoom, fov: 38 }), { duration: 0.9 });
  s.say(tiny ? 'Knead. Push it away, it folds itself back.' : 'Knead. Heel of your hand: push it away, fold it back.', 'こねて。押して、たたむ');
  const v = s.sheet; v.V0 = (await v.info()).volume;
  const dial = new SkillDial(s.ov, s.game.engine, { anchor: () => boardFrame(s).center, side: -1, gap: 560, ...(tiny ? { art: 'dish_seal' } : { frames: ['dough_0', 'dough_1', 'dough_2', 'dough_3'] }), max: 0.15 });
  for (let i = 0; i < N; i++) { dial.text(`${i + 1} / ${N}`); await kneadCycle(s, i, dial, N); }
  // gathered up: it is tucked round and round into a smooth cushion
  { const pv = s.sheetPivot, r0 = pv.rotation.y; tween(1.5, (e, u) => { pv.rotation.y = r0 + e * Math.PI; const k = Math.sin(u * 19) * 0.03 * (1 - u); pv.scale.set(1 - k, 1 + k, 1 - k); }).then(() => pv.scale.set(1, 1, 1));
    for (let i = 0; i < 5; i++) { s.audio.play('cloth', { vol: 0.16, rate: 1.0 + i * 0.07 }); await Promise.all([v.ops([{ op: 'round', k: 0.34 + i * 0.06 }, { op: 'smooth', c: [SHALF, 0.015, SHALF], r: 0.1, s: 0.2 }, { op: 'conserve', V: v.V0 }]), wait(0.26)]); } }
  s.audio.play('knead', { vol: 0.6 });
  await v.ops([{ op: 'press', c: [SHALF, 0, SHALF], r: 0.06, amt: 0.22, floor: 0 }, { op: 'smooth', c: [SHALF, 0.01, SHALF], r: 0.1, s: 0.25 }]);
  await v.ops([{ op: 'press', c: [SHALF, 0, SHALF], r: 0.07, amt: 0.18, floor: 0 }, ...(s.recipe === 'seal' ? [] : [{ op: 'flour', c: [SHALF, 0.02, SHALF], r: 0.08, amt: 0.25 }])]);
  await v.ops([{ op: 'conserve', V: v.V0 }]);
  dial.set(0, 1); dial.cheer((dial.best || 0) >= N * 0.6 ? 'best' : 'good', 96); dial.remove(1100); if (dial.best >= N) s.game.profile.stat('knead_perfect');
  s.say('Smooth. You can feel it, right?', 'なめらか。わかるでしょ？');
  s.game.profile.stat('kneaded');
  if (s.base !== 'tart') await faceDough(s);
}

// ------------------------------------------------------------------ roll
function pinRig(pin) {
  if (pin.spin) return pin;
  pin.updateWorldMatrix(true, true);
  const q = pin.quaternion.clone();
  pin.quaternion.identity(); pin.updateWorldMatrix(true, true);
  const bb = new THREE.Box3().setFromObject(pin.body);
  const size = bb.getSize(new THREE.Vector3()), c = bb.getCenter(new THREE.Vector3());
  pin.quaternion.copy(q);
  const R = Math.min(size.y, size.z) / 2;
  const local = pin.worldToLocal(c.clone());
  const spin = new THREE.Group();
  pin.add(spin);
  spin.position.set(local.x, local.y, local.z);
  pin.updateWorldMatrix(true, true);
  spin.attach(pin.body);
  Object.assign(pin, { spin, R, L: size.x, axisY: local.y });
  return pin;
}

/** Player-driven rolling: the pin follows your hand front-to-back; holding presses it into the dough. */
async function rollOut(s, { quick = false } = {}) {
  const v = s.sheet, pv = s.sheetPivot, k = s.k;
  const pin = pinRig(k.p.RollingPin), V0 = (await v.info()).volume;
  const home = pin.userData.home || (pin.userData.home = { pos: pin.position.clone(), quat: pin.quaternion.clone() });
  const { center, top: boardY } = boardFrame(s);
  const z0 = center.z + 0.15;
  await arc(pin, { pos: new THREE.Vector3(center.x, boardY + (v.top || 0.03) + 0.02 - (pin.axisY - pin.R), z0), quat: new THREE.Quaternion() }, { dur: 0.9, height: 0.12, squash: 0 });
  s.audio.play('wood_tap', { vol: 0.3, rate: 0.9 });
  const h = quick ? null : s.hint('hold and roll', '押したまま転がす', () => pin.position.clone().add(new THREE.Vector3(0.14, 0.04, 0)), { offset: [10, -28] });
  const g = quick ? null : s.ov.gesture('drag-down', { anchor: () => pin.position.clone().add(new THREE.Vector3(0, 0.03, -0.06)), size: 44 });
  const meter = new Meter(s.ov, { frames: ['slab_0', 'slab_1', 'slab_2', 'slab_3'] }), mm = (x) => (x * 1000).toFixed(x < 0.0095 ? 1 : 0); let combo = 0, legT = 0, legD = 0;
  const loop = s.audio.loop('rolling_pin', { vol: 0, bus: 'sfx', fadeIn: 0.05 });
  const st = { tz: z0, y: pin.position.y, py: Math.max(sheetT(s), (v.top || 0.03) * 0.8), dir: 0, passes: 0, sinceTurn: 0, lastU: null, axis: null, top: v.top || 0.03, p90: v.top || 0.03, turning: false, travel: 0 };
  const lineMax = (z) => {
    let m = 0;
    for (let t = -0.12; t <= 0.12; t += 0.004) { const L = toLocal(v, new THREE.Vector3(center.x + t, boardY, z)); m = Math.max(m, heightAt(v, L.x, L.z)); }
    return m;
  };
  const sendPass = (zWorld) => {
    const d = dirLocal(v, new THREE.Vector3(0, 0, 1));
    const axis = Math.abs(d.x) > Math.abs(d.z) ? 'x' : 'z';
    const P = toLocal(v, new THREE.Vector3(center.x, boardY, zWorld));
    const A = toLocal(v, new THREE.Vector3(center.x - pin.L * 0.46, boardY, zWorld)), Bp = toLocal(v, new THREE.Vector3(center.x + pin.L * 0.46, boardY, zWorld));
    const u = axis === 'x' ? P.x : P.z;
    const a0 = Math.min(axis === 'x' ? A.z : A.x, axis === 'x' ? Bp.z : Bp.x), a1 = Math.max(axis === 'x' ? A.z : A.x, axis === 'x' ? Bp.z : Bp.x);
    if (st.axis !== axis || st.lastU == null) { st.axis = axis; st.lastU = u; return; }
    if (Math.abs(u - st.lastU) < 0.0015) return;
    const u0 = st.lastU; st.lastU = u;
    v.ops([{ op: 'rollPass', axis, u0, u1: u, a0, a1, py: st.py, w: 0.007 }]).then((r) => {
      const out = r?.results?.[0];
      if (out && out.top != null) { st.top = out.top; st.p90 = out.p90; }
    });
  };
  const t0 = st.p90;
  await new Promise((res) => {
    const off = s.game.engine.add((dt) => {
      { const thin = Math.max(sheetT(s), st.p90); meter.set((t0 - thin) / Math.max(1e-4, t0 - sheetT(s)), `${mm(thin)} mm<small>${mm(sheetT(s))} mm</small>`); }
      if (st.turning) return;
      const holding = s.input.down;
      const p = s.input.planeHit(UP, new THREE.Vector3(0, boardY + 0.01, 0));
      if (p) st.tz = clamp(p.z, center.z - 0.15, center.z + 0.15);
      const pz = pin.position.z;
      pin.position.z += (st.tz - pin.position.z) * Math.min(1, dt * (holding ? 9 : 6));
      const dz = pin.position.z - pz;
      const hU = lineMax(pin.position.z);
      const bottom = holding ? Math.max(st.py, Math.min(hU, st.py + 0.0008)) : hU + 0.0005;
      st.y += (boardY + bottom - (pin.axisY - pin.R) - st.y) * Math.min(1, dt * 14);
      pin.position.y = st.y;
      pin.position.x = center.x;
      pin.spin.rotation.x += dz / pin.R;
      const rolling = holding && Math.abs(dz) > 1e-4 && hU > 0.001;
      loop.set(rolling ? Math.min(0.9, Math.abs(dz) / dt * 3) : 0, 0.05);
      if (holding) { legT += dt; legD += Math.abs(dz); }
      if (holding && Math.abs(dz) > 2e-4) {
        g?.remove(); h?.remove();
        const sg = Math.sign(dz);
        if (st.dir && sg !== st.dir) { const even = legD > 0.07 && legD / Math.max(legT, 0.01) < 0.75; combo = even ? combo + 1 : 0; meter.combo(combo); if (even) { meter.bump(); s.audio.play('wood_tap', { vol: 0.12, rate: 1.2 + Math.min(1, combo * 0.08) }); } if (combo === 5) s.ov.word('nice', innerWidth / 2, innerHeight * 0.3); legT = legD = 0; st.passes++; st.sinceTurn++; st.py = Math.max(sheetT(s), Math.min(st.py, st.p90) * 0.77); }
        st.dir = sg;
        st.travel += Math.abs(dz);
        if (!v.busy) sendPass(pin.position.z);
      }
      if (!holding && st.travel > 0.05) {
        // between passes: quarter turn keeps it round; done when even and thin
        if (st.p90 <= sheetT(s) + 0.0008 && st.passes >= (quick ? 1 : 3)) { off(); res(); return; }
        if (st.sinceTurn >= 1) {
          st.sinceTurn = 0; st.turning = true; st.lastU = null; st.axis = null;
          tween(0.25, (e) => { pin.position.y = st.y + e * 0.03; }, ease.out).then(() => recenter(s, true)).then(() => v.ops([{ op: 'tidy', r: 6 }, { op: 'conserve', V: V0 }])).then(() => { st.turning = false; st.y = pin.position.y; });
        }
      }
    });
  });
  loop.stop(0.2); meter.set(1); if (!quick) { const c = s.ov.project(center); s.ov.word(combo >= 5 ? 'perfect' : 'done', c.x, c.y - innerHeight * 0.2, 92); } meter.remove(900);
  h?.remove(); g?.remove();
  await v.ops([{ op: 'tidy', r: 9 }, { op: 'conserve', V: V0 }]);
  await arc(pin, home, { dur: 0.9, height: 0.14, squash: 0 });
  s.k.scene.attach(pin);
  pin.spin.rotation.x = 0;
}

export async function phaseRoll(s) {
  const { center } = boardFrame(s);
  await s.view(s.k.frame(center, { back: 0.3, up: 0.44, fov: 40 }), { duration: 1.2 });
  if (s.base === 'tart') s.say('Roll it thin. Four millimetres, and keep it round.', '4ミリくらいに、うすく丸くのばして');
  else s.say('Roll it out. Seven millimetres, nice and even.', '7ミリくらいにのばして');
  await rollOut(s);
  s.say('Even. I am impressed. Slightly.', 'きれい。ちょっと感心');
  s.game.profile.stat('rolled');
}

// ------------------------------------------------------------------ cutters
const PROF = (() => {
  const th = 0.00026, Hc = 0.021, c = [0.0006, Hc - 0.0002], rb = 0.0011;   // same profile as the Blender bear cutter
  const p = [[-th, 0.0006], [0, 0], [th, 0.0006], [th, Hc - 0.0012]];
  for (let a = -100; a <= 200; a += 20) p.push([c[0] + rb * Math.cos((a * Math.PI) / 180), c[1] + rb * Math.sin((a * Math.PI) / 180)]);
  p.push([-th, Hc - 0.0008]);
  return p;
})();

/** Steel strip swept along the exact outline the dough worker cuts with. */
function cutterGeometry(shape) {
  const pts = outline(shape, 0.0011);
  const n = pts.length, m = PROF.length;
  const nor = pts.map((p, i) => {
    const a = pts[(i - 1 + n) % n], b = pts[(i + 1) % n];
    let tx = b[0] - a[0], tz = b[1] - a[1];
    const l = Math.hypot(tx, tz) || 1; tx /= l; tz /= l;
    let nx = tz, nz = -tx;
    if (sd2(shape, p[0] + nx * 0.001, p[1] + nz * 0.001) < 0) { nx = -nx; nz = -nz; }
    return [nx, nz];
  });
  const pos = new Float32Array(n * m * 3);
  for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) {
    const [u, y] = PROF[j], q = (i * m + j) * 3;
    pos[q] = pts[i][0] + nor[i][0] * u; pos[q + 1] = y; pos[q + 2] = pts[i][1] + nor[i][1] * u;
  }
  const idx = [];
  for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) {
    const a = i * m + j, b = ((i + 1) % n) * m + j, c = ((i + 1) % n) * m + ((j + 1) % m), d = i * m + ((j + 1) % m);
    idx.push(a, b, c, a, c, d);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

/** Dashed guide ribbon showing where the cutter will land. */
function guideRibbon(shape) {
  const pts = outline(shape, 0.0011), n = pts.length;
  const pos = new Float32Array(n * 2 * 3), u = new Float32Array(n * 2);
  let acc = 0;
  for (let i = 0; i < n; i++) {
    const p = pts[i], q = pts[(i + 1) % n], o = pts[(i - 1 + n) % n];
    let tx = q[0] - o[0], tz = q[1] - o[1]; const l = Math.hypot(tx, tz) || 1; tx /= l; tz /= l;
    const nx = tz * 0.0007, nz = -tx * 0.0007;
    pos.set([p[0] - nx, 0, p[1] - nz, p[0] + nx, 0, p[1] + nz], i * 6);
    u[i * 2] = u[i * 2 + 1] = acc;
    acc += Math.hypot(q[0] - p[0], q[1] - p[1]);
  }
  const idx = [];
  for (let i = 0; i < n; i++) { const a = i * 2, b = ((i + 1) % n) * 2; idx.push(a, b, a + 1, b, b + 1, a + 1); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('u', new THREE.BufferAttribute(u, 1));
  g.setIndex(idx);
  const m = new THREE.ShaderMaterial({
    uniforms: { uT: { value: 0 }, uA: { value: 0 } }, transparent: true, depthWrite: false, depthTest: false, side: THREE.DoubleSide,
    vertexShader: 'attribute float u; varying float vU; void main(){ vU = u; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }',
    fragmentShader: 'uniform float uT, uA; varying float vU; void main(){ float d = step(fract(vU * 160. - uT * 1.5), 0.55); gl_FragColor = vec4(vec3(0.98,0.95,0.88), d * uA); }',
  });
  const mesh = new THREE.Mesh(g, m);
  mesh.renderOrder = 10;
  return mesh;
}

/** Five more cutters beside the bear on the counter, swept from the same profile as the Blender one. */
export function setupCutters(s) {
  const k = s.k;
  const steel = Object.values(k.p.CutterBear.parts).find((o) => o.isMesh)?.material;
  const mat = steel ? steel.clone() : new THREE.MeshStandardMaterial({ color: 0xd8d8d6, metalness: 1, roughness: 0.28 });
  mat.side = THREE.DoubleSide; s.cutterMat = mat;
  s.cutters = [];
  const spots = [[1.5, 2.72], [1.39, 2.70], [1.29, 2.71], [1.42, 2.81], [1.31, 2.82], [1.21, 2.77]];
  CUTTERS.forEach((c, i) => {
    let w;
    if (c.shape === 'bear') w = k.p.CutterBear;
    else {
      w = new THREE.Group(); w.name = 'Cutter_' + c.shape;
      const body = new THREE.Mesh(cutterGeometry(c.shape), mat);
      body.castShadow = true; body.receiveShadow = true;
      w.add(body); w.body = body; w.parts = {}; w.tags = { tool: 'cutter', shape: c.shape };
      w.position.copy(B(spots[i][0], spots[i][1], 0.85)); w.quaternion.copy(yaw((i * 37) % 30 - 15));
      k.scene.add(w); k.p['Cutter_' + c.shape] = w;
    }
    w.scale.setScalar(CUT_SCALE);
    w.userData.cutter = c;
    s.cutters.push(w);
  });
  // plain round cutter for domed cookies (hedgehogs); the same swept steel profile
  const rc = new THREE.Group(); rc.name = 'Cutter_circle';
  const body = new THREE.Mesh(cutterGeometry('circle'), mat);
  body.castShadow = true; body.receiveShadow = true;
  rc.add(body); rc.body = body; rc.parts = {}; rc.tags = { tool: 'cutter', shape: 'circle' };
  rc.position.copy(B(1.12, 2.82, 0.85)); rc.scale.setScalar(HH_SCALE);
  rc.userData.cutter = { shape: 'circle', en: 'round cutter', jp: '丸型', scale: HH_SCALE };
  k.scene.add(rc); k.p.Cutter_circle = rc;
  s.roundCutter = rc;
}

const HH_SCALE = 0.86;                       // 5.2 cm round: a 3.6 cm hedgehog after rolling and doming
/** a recipe from elsewhere brings the one cutter it needs */
const ownCutter = (s) => { const c = MORE[s.recipe]?.cutter; if (!c) return null; return (s.special ||= {})[c.shape] ||= (() => { const w = new THREE.Group(), body = new THREE.Mesh(cutterGeometry(c.shape), s.cutterMat); body.castShadow = body.receiveShadow = true; w.add(body); Object.assign(w, { name: 'Cutter_' + c.shape, body, parts: {}, tags: { tool: 'cutter', shape: c.shape } }); w.position.copy(B(1.30, 2.66, 0.85)); w.scale.setScalar(CUT_SCALE); w.userData.cutter = c; s.k.scene.add(w); s.k.p[w.name] = w; return w; })(); };
const recipeCutters = (s) => (s.recipe === 'hedgehog' && s.roundCutter ? [s.roundCutter] : MORE[s.recipe]?.cutter ? [ownCutter(s)] : s.cutters);
const cutDims = (s) => (s.recipe === 'hedgehog' ? [CN, CNY_DOME, CN] : [CN, CNY, CN]);

// ------------------------------------------------------------------ tray
function traySlots(s) {
  const tray = s.k.p.Tray, parch = tray.parts.Tray_Parchment;
  tray.updateWorldMatrix(true, true);
  const out = [];
  for (const z of [-0.058, 0, 0.058]) for (const x of [-0.064, 0, 0.064]) {
    const wp = tray.localToWorld(new THREE.Vector3(x, 0.06, z));
    _rc.set(wp, new THREE.Vector3(0, -1, 0));
    const hit = parch ? _rc.intersectObject(parch, false)[0] : null;
    const y = hit ? hit.point.y : tray.position.y + 0.004;
    out.push({ local: tray.worldToLocal(new THREE.Vector3(wp.x, y + 0.0001, wp.z)), used: false });
  }
  return out;
}

/** A view of the pieces on the tray, however many there are and wherever they lie. tools: the near edge of the table is in it too, with what lies there. */
function onPieces(s, tools = false) {
  const b = new THREE.Box3(), at = (q) => () => q.holder.getWorldPosition(new THREE.Vector3()), c = new THREE.Vector3(); for (const q of s.state.cookies) b.expandByPoint(at(q)());
  b.getCenter(c).setY(TRAY_HOME.pos().y); s.ov.keepClear(s.state.cookies.map(at));
  const dx = b.max.x - b.min.x, dz = b.max.z - b.min.z, row = dz < 0.03, room = 0.142 - (c.z - TRAY_HOME.pos().z);
  let w = clamp(Math.max(dx + 0.075, (dz + 0.075) * 1.32) / 0.2, 0.8, 1.12); if (tools) w = Math.max(row ? 0.86 : 1.04, 1.12 * w * Math.min(1, room / 0.142)); else if (row) w *= 0.84;
  c.add(tools ? new THREE.Vector3(0.038 * w, 0, room / 2 - 0.025) : row ? new THREE.Vector3(0, 0, -0.034) : new THREE.Vector3(0.038, 0, 0.02));      // one row goes under the note and over the gauge, right in front of you
  return s.k.frame(c, { back: 0.195 * w, up: 0.24 * w, fov: 38 });
}

const TRAY_HOME = { pos: () => B(1.98, 1.49, TABLE_Y), yaw: 1 };

async function trayToTable(s) {
  const tray = s.k.p.Tray;
  if (tray.userData.onTable) return;
  tray.userData.onTable = true;
  await arc(tray, { pos: TRAY_HOME.pos(), quat: yaw(TRAY_HOME.yaw) }, { dur: 1.0, height: 0.18, squash: 0.02 });
  s.k.scene.attach(tray);
  s.audio.play('tray', { vol: 0.45 });
}

/** Cut one cookie where the cutter stands. It stays there, in its hole in the sheet, until the scraps are peeled away. */
async function cutCookie(s, cutter) {
  const v = s.sheet, pv = s.sheetPivot, L = toLocal(v, cutter.position), id = DoughVolume.reserveId(), dims = cutDims(s), ck = DoughVolume.adopt(id, dims, CH, v.wi), U = cutter.userData.cutter;
  const rel = cutter.rotation.y - pv.rotation.y, at = cutter.position.clone();
  const res = await v.ops([{ op: 'cut', shape: U.shape, c: [L.x, L.z], rot: -rel, scale: U.scale || CUT_SCALE, newId: id, dims, h: CH }]), o = res?.results?.[0]?.origin;
  if (!o || (ck.mesh.geometry.attributes.position?.count || 0) < 50) { ck.dispose(); return null; }
  const holder = new THREE.Group(); v.group.add(holder);
  holder.position.set(o[0] + CHALF, o[1], o[2] + CHALF); holder.scale.set(0.985, 1, 0.985);
  holder.add(ck.group); ck.group.position.set(-CHALF, 0, -CHALF);
  s.k.scene.attach(holder);
  const cookie = { vol: ck, holder, shape: s.recipe === 'hedgehog' ? 'hedgehog_dome' : U.shape, rel, cut: { x: at.x, z: at.z, r: reachOf(U), U, yaw: cutter.rotation.y } };
  s.state.cookies.push(cookie); return cookie;
}
/** How much room a cutter needs, on average round its edge. */
const edgeOf = (U) => (U.edge ||= outline(U.shape, 0.003)), reachOf = (U) => (U.reach ||= edgeOf(U).reduce((a, p, _, l) => a + Math.hypot(p[0], p[1]) / l.length, 0) * (U.scale || CUT_SCALE));

/** The edge of the sheet that lies nearest to you: where you would lift it. */
const rim = (v) => {
  const b = new THREE.Box3().setFromObject(v.mesh), x0 = (b.min.x + b.max.x) / 2, p = new THREE.Vector3(x0, b.min.y + 0.006, b.max.z - 0.006), q = new THREE.Vector3(); let best = -1e9;
  for (let dx = -0.036; dx < 0.037; dx += 0.006) for (let z = b.max.z; z > b.min.z; z -= 0.003) { const L = toLocal(v, q.set(x0 + dx, b.min.y, z)); if (heightAt(v, L.x, L.z) < 0.002) continue; const sc = z - Math.abs(dx) * 0.4; if (sc > best) { best = sc; p.x = x0 + dx; p.z = z - 0.006; } break; }
  return () => p.clone();
};
/** Dough here, or a fingertip away? */
const doughNear = (v, p) => { const q = new THREE.Vector3(); for (const r of [0, 0.007, 0.014]) for (let i = 0; i < (r ? 8 : 1); i++) { const L = toLocal(v, q.set(p.x + Math.cos(i * 0.785) * r, p.y, p.z + Math.sin(i * 0.785) * r)); if (heightAt(v, L.x, L.z) > 0.002) return true; } return false; };

/**
 * The scraps come off in one piece: drag them and the sheet curls up behind your fingers, and what you cut stays on the board. Strokes add up.
 * The curl is a bend of the finished mesh round a cylinder, so nothing waits for the dough worker.
 */
async function peelScraps(s, to, grip = null) {
  const v = s.sheet, pv = s.sheetPivot, eng = s.game.engine, src = v.mesh.geometry, P0 = src.attributes.position.array, N0 = src.attributes.normal.array, g = src.clone(), P = g.attributes.position.array, N = g.attributes.normal.array, D = new THREE.Vector3(), RHO = 0.021, PHI = 2.25;
  const m = new THREE.Mesh(g, v.material); m.receiveShadow = true; m.frustumCulled = false; m.visible = false; v.group.add(m);
  // its shadow is thrown from a little behind it, seen from the sun: thin and turned over, it would only shade itself
  const sun = s.game.apartment?.sun, away = sun ? sun.target.getWorldPosition(new THREE.Vector3()).sub(sun.getWorldPosition(new THREE.Vector3())).normalize() : UP.clone().negate(), sh = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false, side: THREE.DoubleSide, shadowSide: THREE.DoubleSide }));
  sh.castShadow = true; sh.frustumCulled = false; sh.position.copy(dirLocal(v, away)).multiplyScalar(0.009); m.add(sh);
  const near = rim(v), h = grip ? null : s.hint('peel the scraps off', 'まわりをはがす', near, { offset: [70, -8] }), ge = grip ? null : s.ov.gesture('drag-up', { anchor: () => near().add(new THREE.Vector3(0, 0, -0.045)), size: 58 });
  const loop = s.audio.loop('knead_loop', { vol: 0, bus: 'sfx', fadeIn: 0.05, rate: 1.45 }), last = new THREE.Vector3(), start = new THREE.Vector3(); let s0 = 0, W = 1, f = 0, want = 0, on = !!grip, was = !!grip, set = false, tick = 0; if (grip) { last.copy(grip); start.copy(grip); }
  const bend = (f) => {
    for (let i = 0; i < P.length; i += 3) {
      const x = P0[i], y = P0[i + 1], z = P0[i + 2], u = x * D.x + z * D.z - s0, a = f - u; if (a <= 0) { P[i] = x; P[i + 1] = y; P[i + 2] = z; N[i] = N0[i]; N[i + 1] = N0[i + 1]; N[i + 2] = N0[i + 2]; continue; }
      const th = Math.min(a / RHO, PHI), ex = Math.max(0, a - RHO * PHI), sn = Math.sin(th), cs = Math.cos(th), d = f - RHO * sn - ex * cs + sn * y - u, nd = N0[i] * D.x + N0[i + 2] * D.z, ny = N0[i + 1], tn = th < 1.2 ? th : 1.2 + (th - 1.2) * (Math.PI - 1.2) / (PHI - 1.2), cn = Math.cos(tn), nn = Math.sin(tn), k = nd * cn + ny * nn - nd;      // the turned-over side is lit as if it lay flat: raw dough glows, it does not go dark
      P[i] = x + D.x * d; P[i + 2] = z + D.z * d; P[i + 1] = RHO * (1 - cs) + ex * sn + cs * y; N[i] = N0[i] + D.x * k; N[i + 2] = N0[i + 2] + D.z * k; N[i + 1] = ny * cn - nd * nn;
    }
    g.attributes.position.needsUpdate = g.attributes.normal.needsUpdate = true;
  };
  await new Promise((res) => {
    const off = eng.add((dt) => {
      const down = s.input.down, p = s.input.planeHit(UP, new THREE.Vector3(0, pv.position.y + 0.01, 0));
      if (down && !was && p && rayHit(s, [v.mesh, s.k.p.Board.body, ...s.state.cookies.map((c) => c.vol.mesh)])) { on = true; last.copy(p); start.copy(p); }
      was = down; if (!down) on = false;
      if (on && p) {
        if (!set) {                                                    // whichever way you pull, it starts from the edge behind you
          const d = p.clone().sub(start).setY(0);
          if (d.length() > 0.007) { D.copy(dirLocal(v, d)).setY(0).normalize(); s0 = 1e9; let s1 = -1e9; for (let i = 0; i < P0.length; i += 3) { const u = P0[i] * D.x + P0[i + 2] * D.z; if (u < s0) s0 = u; if (u > s1) s1 = u; } W = s1 - s0; set = true; h?.remove(); ge?.remove(); m.visible = true; v.mesh.visible = false; s.audio.play('cloth', { vol: 0.3, rate: 0.8 }); last.copy(p); }
        } else { want = Math.min(W, want + Math.max(0, dirLocal(v, p.clone().sub(last)).dot(D)) * 1.45); last.copy(p); }
      }
      if (!set) return;
      const f0 = f; f += (want - f) * (1 - Math.exp(-dt * 11)); const sp = (f - f0) / Math.max(dt, 1e-3); loop.set(Math.min(0.55, sp * 3), 0.05);
      if (f > f0 + 1e-5) bend(f); tick += f - f0; if (tick > 0.028) { tick = 0; s.audio.play('squeeze', { vol: 0.10, rate: 1.7 + f * 3 }); }
      if (f > W * 0.78) { off(); res(); }
    });
  });
  loop.stop(0.15); h?.remove(); ge?.remove(); s.audio.play('cloth', { vol: 0.35, rate: 1.1 });
  // free: up it goes, and is squashed into a ball on the way
  const from = pv.position.clone(), f1 = f, ball = v.ops([{ op: 'regather', c: [SHALF, 0, SHALF], lump: 0.0024 }]);
  await tween(0.34, (e) => { bend(f1 + (W * 1.12 - f1) * e); pv.position.lerpVectors(from, to, e * 0.35).y = from.y + 0.075 * e; }, ease.out); await ball; const mid = pv.position.clone(); v.mesh.visible = true; s.audio.play('knead', { vol: 0.5, rate: 1.2 });
  const c0 = new THREE.Vector3(SHALF, 0.03, SHALF);
  await tween(0.36, (e) => { pv.position.lerpVectors(mid, to, e).y = mid.y + (to.y - mid.y) * e * e; const k = Math.max(0.02, 1 - e * 2.4); m.scale.setScalar(k); m.position.copy(c0).multiplyScalar(1 - k); m.visible = k > 0.03; const b = Math.min(1, 0.35 + e * 1.3); v.mesh.scale.setScalar(b); v.mesh.position.set(SHALF, 0, SHALF).multiplyScalar(1 - b); }, ease.linear);
  pv.position.copy(to); v.mesh.scale.setScalar(1); v.mesh.position.set(0, 0, 0); m.removeFromParent(); g.dispose(); sh.material.dispose(); s.audio.play('knead', { vol: 0.6, rate: 0.95 }); squash(pv, 0.22, 0.5);
}

export async function phaseCut(s) {
  const k = s.k, v = s.sheet, pv = s.sheetPivot, V3 = THREE.Vector3;
  const { center, top: boardY } = boardFrame(s);
  const wide = k.frame(center.clone().add(new V3(0.08, 0, -0.07)), { back: 0.46, up: 0.49, fov: 40 }), close = s.recipe === 'hedgehog' ? k.frame(center.clone().add(new V3(-0.01, 0, 0.018)), { back: 0.23, up: 0.32, fov: 40 }) : k.frame(center.clone().add(new V3(-0.055, 0, 0.030)), { back: 0.26, up: 0.36, fov: 40 }), over = k.frame(center.clone().add(new V3(0, 0.01, -0.005)), { back: 0.29, up: 0.33, fov: 40 });
  await s.view(wide, { duration: 1.3 });
  if (s.recipe === 'hedgehog') s.say('Round cutter. Same size each, so they bake evenly.', '丸型で。大きさをそろえると焼きむらがない');
  else if (MORE[s.recipe]?.cutter) s.say(`Tray. And the cutter: ${MORE[s.recipe].cutter.en}.`);
  else s.say('Tray. And cutters. Pick a shape.', '天板と型。好きな型をどうぞ');
  await trayToTable(s);
  const slots = traySlots(s);
  // cutters come off the counter and line up beside the board
  const lay = [[-0.208, -0.075], [-0.208, 0.005], [-0.208, 0.085], [-0.278, -0.075], [-0.278, 0.005], [-0.278, 0.085]];
  const rest = new Map();
  const cutters = recipeCutters(s);
  // the middle of a cutter is a hole: it still counts as the cutter, until you hold it
  for (const c of cutters) if (!c.userData.pad) { const pad = c.userData.pad = new THREE.Mesh(new THREE.CircleGeometry(0.031, 20).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ visible: false })); pad.position.y = 0.012; pad.userData.pickable = true; c.add(pad); }
  await Promise.all(cutters.map((c, i) => {
    const pos = center.clone().add(new V3(lay[i][0], 0, lay[i][1]));
    pos.y = TABLE_Y + 0.0002;
    rest.set(c, { pos, quat: yaw(-8 + i * 5) });
    return wait(i * 0.08).then(() => arc(c, rest.get(c), { dur: 0.75, height: 0.14, squash: 0.04 })).then(() => { s.k.scene.attach(c); s.audio.play('ceramic_clink', { vol: 0.12, rate: 1.8 }); });
  }));
  const hand = { c: null, yaw: 0, busy: false, ghost: null, open: true, near: false };
  const holdY = () => boardY + Math.min(0.012, v.top || SHEET) + 0.022;
  const take = (c) => {
    if (!hand.near) { hand.near = true; s.view(close, { duration: 0.9 }); }
    hand.c = c; hand.yaw = c.rotation.y; c.userData.pad.layers.disable(0); s.game.hands?.keep(c, 'Cutter');
    s.audio.play('ceramic_clink', { vol: 0.15, rate: 1.6 });
    hand.ghost = guideRibbon(c.userData.cutter.shape); hand.ghost.userData.fx = true;
    hand.ghost.scale.setScalar(c.userData.cutter.scale || CUT_SCALE);
    s.k.scene.add(hand.ghost);
  };
  const putBack = (c) => {
    if (hand.ghost) { hand.ghost.removeFromParent(); hand.ghost = null; }
    hand.c = null; c.userData.pad.layers.enable(0); s.game.hands?.drop(c);
    arc(c, rest.get(c), { dur: 0.55, height: 0.06, squash: 0.03 }).then(() => s.k.scene.attach(c));
  };
  // room for one here? Biscuits already cut keep their edges
  const _e = new V3(), whole = (c) => {      // and hardly any of it hangs over the edge of the sheet
    const U = c.userData.cutter, pts = edgeOf(U), sc = U.scale || CUT_SCALE, co = Math.cos(c.rotation.y), si = Math.sin(c.rotation.y); let n = 0, m = 0;
    for (let i = 0; i < pts.length; i += 3) { const [x, z] = pts[i]; m++; const L = toLocal(v, _e.set(c.position.x + (x * co + z * si) * sc, boardY, c.position.z + (z * co - x * si) * sc)); if (heightAt(v, L.x, L.z) > 0.002) n++; }
    return n >= m * (s.state.cookies.length ? 0.84 : 0.6);
  };
  const bites = (c, q) => {                  // would it bite into one that is there already?
    const U = c.userData.cutter, pts = edgeOf(U), sc = U.scale || CUT_SCALE, sq = q.cut.U.scale || CUT_SCALE, a = c.rotation.y, co = Math.cos(a), si = Math.sin(a), cq = Math.cos(q.cut.yaw), sq2 = Math.sin(q.cut.yaw), dx = c.position.x - q.cut.x, dz = c.position.z - q.cut.z;
    if (Math.hypot(dx, dz) > (q.cut.r + reachOf(U)) * 1.6) return false; let n = Math.hypot(dx, dz) < q.cut.r * 0.6 ? 9 : 0;
    for (const [x, z] of pts) { const X = dx + (x * co + z * si) * sc, Z = dz + (z * co - x * si) * sc; if (sd2(q.cut.U.shape, (X * cq - Z * sq2) / sq, (Z * cq + X * sq2) / sq) * sq < -0.0006) n++; }
    return n > 2;
  };
  const free = (c) => whole(c) && !s.state.cookies.some((q) => q.cut && bites(c, q));
  let hintCut = null, hintPeel = null, grip = null, done = false;
  const offs = cutters.map((c) => k.clickable(c, { label: c.userData.cutter.en, jp: c.userData.cutter.jp, enabled: () => hand.open, onClick: () => {
    if (hand.busy) return;
    if (hand.c === c) { putBack(c); return; }
    if (hand.c) putBack(hand.c);
    take(c);
    if (!hintCut) hintCut = s.hint('press it through · wheel turns', '押しこむ · ホイールで回転', () => c.position.clone().add(new V3(0.05, 0.03, 0)), { offset: [24, -20], life: 6 });
  } }));
  const meter = new Meter(s.ov, { icon: 'i_cutter', beads: slots.length });
  const trayOff = k.clickable(k.p.Tray.parts.Tray || k.p.Tray, { label: 'finished cutting', jp: '型抜きおわり', lift: 0, enabled: () => hand.open && s.state.cookies.length > 0, onClick: () => { if (!hand.busy) done = true; } });
  const offWheel = s.input.on((t, d) => {
    if (t === 'wheel' && hand.c) hand.yaw -= d * 0.22;
    if (t === 'key' && (d === 'r' || d === 'R') && hand.c) hand.yaw -= Math.PI / 8;
  });
  const follow = s.game.engine.add((dt) => {
    const c = hand.c;
    if (!c || hand.busy) return;
    const p = s.input.planeHit(UP, new V3(0, holdY(), 0));
    if (!p) return;
    p.x = clamp(p.x, center.x - 0.15, center.x + 0.15); p.z = clamp(p.z, center.z - 0.14, center.z + 0.14);
    c.position.lerp(p, Math.min(1, dt * 18));
    c.position.y += (holdY() - c.position.y) * Math.min(1, dt * 12);
    c.rotation.set(0, c.rotation.y + (hand.yaw - c.rotation.y) * Math.min(1, dt * 14), 0);
    if (hand.ghost) {
      const L = toLocal(v, c.position), a = hand.ghost.material.uniforms.uA;
      hand.ghost.position.set(c.position.x, boardY + Math.max(heightAt(v, L.x, L.z), 0.0005) + 0.0012, c.position.z);
      hand.ghost.rotation.y = c.rotation.y; a.value += ((free(c) ? 0.75 : 0.12) - a.value) * Math.min(1, dt * 12);
      hand.ghost.material.uniforms.uT.value += dt;
    }
  });
  // steel on dough: it rests, sinks, gives, and knocks on the wood. Hold on and it stays down for a twist
  const stamp = async (c) => {
    hand.busy = true; hand.ghost.visible = false;
    const y0 = c.position.y, L = toLocal(v, c.position), yD = boardY + Math.max(0.004, heightAt(v, L.x, L.z)), yB = boardY - 0.0004;
    await tween(0.07, (e) => { c.position.y = y0 + (yD - y0) * e; }, ease.in); s.audio.play('squeeze', { vol: 0.28, rate: 1.35 });
    const cutting = cutCookie(s, c);
    await tween(0.14, (e) => { c.position.y = yD + (yB - yD) * e; }, ease.in);
    s.audio.play('wood_tap', { vol: 0.5, rate: 1.25 }); s.rig.shake(0.002); squash(pv, 0.035, 0.3);
    const ck = await cutting, r0 = c.rotation.y; let t = 0;
    while (s.input.down) { await wait(0.016); t += 0.016; c.rotation.y = r0 + Math.sin(t * 16) * 0.045 * Math.min(1, t * 4); }
    if (ck) {
      squash(ck.holder, 0.10, 0.4).then(() => { if (ck.cut) ck.holder.scale.set(0.985, 1, 0.985); }); const n = s.state.cookies.length, q = s.ov.project(ck.holder.getWorldPosition(new V3())); meter.count(n); s.audio.play('knead', { vol: 0.16, rate: 1.5 + n * 0.05 }); s.ov.pointer?.feel('excited', 0.7);
      if (n === 1) s.say('Cute. Fit in as many as you can.', 'かわいい。すきまなくね');
      if (n >= 3) peelHint();
    }
    await tween(0.13, (e) => { c.position.y = yB + (y0 - yB) * e; }, ease.out);
    if (hand.ghost) hand.ghost.visible = true; hand.busy = false; if (s.state.cookies.length >= slots.length) done = true;
  };
  /** Cut until you say so, or the tray would be full. */
  const peelHint = () => { hintPeel ||= s.hint('done? peel the edge off', 'できたら、ふちをはがす', rim(v), { offset: [96, -64] }); };
  const cutting = () => new Promise((res) => {
    done = false; grip = null; hand.open = true;
    const offDown = s.input.on((t) => {
      if (t !== 'down' || done || hand.busy || s.input.pick() || !rayHit(s, [v.mesh, k.p.Board.body, ...s.state.cookies.map((c) => c.vol.mesh)])) return;          // a cutter or the tray: their own click handlers decide
      if (!hand.c && !s.state.cookies.some((c) => c.cut)) { s.hint('pick a cutter first', '先に型をえらぶ', () => cutters[0].position.clone().add(new V3(0.01, 0.03, 0)), { circle: 40, life: 2.6 }); return; }     // no room for a biscuit there: that is an edge to take hold of
      const p = s.input.planeHit(UP, new V3(0, boardY + 0.01, 0)), n = s.state.cookies.filter((c) => c.cut).length;
      if (hand.c && free(hand.c)) stamp(hand.c); else if (n && p && doughNear(v, p)) { grip = p; if (n > 1 || hand.c) peelHint(); } else { s.ov.pointer?.feel('confused', 0.6); s.audio.play('ceramic_clink', { vol: 0.12, rate: 1.3 }); }
    });
    const poll = s.game.engine.add(() => {
      if (grip && !done) { if (!s.input.down) { grip = null; s.ov.pointer?.feel('confused', 0.6); s.audio.play('ceramic_clink', { vol: 0.12, rate: 1.3 }); } else { const p = s.input.planeHit(UP, new V3(0, boardY + 0.01, 0)); if (p && p.distanceTo(grip) > 0.012) done = true; } }
      if (done && !hand.busy) { poll(); offDown(); hand.open = false; res(); }
    });
  });
  /** Off the board one after another, each onto its own place. */
  const trayUp = async () => {
    const tray = k.p.Tray, jobs = []; let i = 0;
    for (const c of s.state.cookies.filter((q) => q.cut)) {
      const slot = [7, 6, 8, 4, 3, 5, 1, 0, 2].map((q) => slots[q]).find((q) => !q.used), n = i++; if (!slot) break; slot.used = true; c.cut = null; c.holder.scale.set(1, 1, 1);
      const tq = tray.getWorldQuaternion(new THREE.Quaternion()).multiply(yaw((Math.random() - 0.5) * 14)).multiply(new THREE.Quaternion().setFromAxisAngle(UP, c.rel));
      s.audio.play('cloth', { vol: 0.12, rate: 1.4 + n * 0.05 });
      jobs.push(arc(c.holder, () => ({ pos: tray.localToWorld(slot.local.clone()), quat: tq }), { dur: 0.55, height: 0.09, squash: 0.12, onLand: () => s.audio.play('knead', { vol: 0.22, rate: 1.4 + n * 0.07 }) }).then(() => tray.attach(c.holder)));
      await wait(0.12);
    }
    await Promise.all(jobs);
  };
  const side = center.clone().add(new V3(0.128, 0, -0.082));
  for (;;) {
    await cutting(); hintCut?.remove(); hintPeel?.remove(); hintPeel = null; if (hand.c) putBack(hand.c);
    if (!grip) s.view(over, { duration: 0.8 }); s.game.hands?.use('off');
    await peelScraps(s, side, grip); s.game.hands?.use();
    s.view(wide, { duration: 0.8 }); await trayUp();
    const left = slots.filter((q) => !q.used).length, I = left > 2 && await v.info(); if (!I || I.volume < 4.2e-5) break;
    // enough scraps for a few more, if you like
    await arc(pv, { pos: center, quat: new THREE.Quaternion() }, { dur: 0.5, height: 0.05, squash: 0.12 }); s.audio.play('knead', { vol: 0.4 });
    const hr = s.hint('roll the scraps again', 'もう一回のばす', () => pv.position.clone().add(new V3(0.02, 0.05, 0)), { offset: [30, -40] }), hd = s.hint('or done', 'これでおわり', () => k.p.Tray.getWorldPosition(new V3()).add(new V3(-0.06, 0.02, 0.05)), { offset: [-20, 30] });
    done = false; hand.open = true;
    const again = await new Promise((res) => { const fin = (r) => { o(); p(); res(r); }, o = s.input.on((t) => { if (t === 'down' && !s.input.pick() && rayHit(s, [v.mesh])) fin(true); }), p = s.game.engine.add(() => { if (done) fin(false); }); });
    hand.open = false; hr.remove(); hd.remove(); if (!again) break;
    s.audio.play('knead', { vol: 0.6 }); s.view(close, { duration: 0.8 });
    await v.ops([{ op: 'press', c: [SHALF, 0, SHALF], r: 0.05, amt: 0.3, floor: 0 }, { op: 'flour', c: [SHALF, 0.02, SHALF], r: 0.06, amt: 0.2 }]);
    await rollOut(s, { quick: true });
  }
  meter.remove(); offs.forEach((f) => f()); trayOff(); offWheel(); follow();
  s.say(s.state.cookies.length >= 9 ? 'Tray is full. Lovely.' : 'That will do.', s.state.cookies.length >= 9 ? '天板いっぱい' : 'じゅうぶん');
  s.game.profile.stat('cookies_cut', s.state.cookies.length);
  await wait(0.3);
  // cutters go home to the counter
  cutters.forEach((c, i) => {
    const spots = [[1.5, 2.72], [1.39, 2.70], [1.29, 2.71], [1.42, 2.81], [1.31, 2.82], [1.21, 2.77]];
    arc(c, { pos: B(spots[i][0], spots[i][1], 0.85), quat: yaw(i * 9) }, { dur: 0.8, height: 0.15, squash: 0 }).then(() => s.k.scene.attach(c));
  });
}

// ------------------------------------------------------------------ decorate
const _dir = new THREE.Vector3();
const TOOLS = {
  face: { en: 'cocoa dough', jp: 'ココア生地', hint: 'click: dots · hold: bigger · drag: lines', hjp: 'クリックで点・長押しで大きく・なぞると線' },
  plain: { en: 'plain dough', jp: 'プレーン生地', hint: 'muzzles and tummies', hjp: '口もとやおなかに' },
  chips: { en: 'choco chips', jp: 'チョコチップ', hint: 'click to press a chip in', hjp: 'クリックでチップ' },
  skewer: { en: 'skewer', jp: '竹串', hint: 'drag to draw lines', hjp: 'なぞって線を描く' },
  blush: { en: 'strawberry powder', jp: 'いちごパウダー', hint: 'click for rosy cheeks', hjp: 'クリックでほっぺ' },
};

/** Apply one decoration at a cookie surface hit. */
function decorate(cookie, mode, hit, size, color, plainColor, prev) {
  const v = cookie.vol;
  const L = toLocal(v, hit.point);
  const n = hit.face ? hit.face.normal.clone() : new THREE.Vector3(0, 1, 0);
  if (mode === 'face' || mode === 'plain') {
    const r = size, col = mode === 'face' ? color : plainColor;
    if (cookie.shape === 'seal') {            // nerikiri eyes: small beads set into the soft paste, round from any side
      const rr = r * 0.55, c = L.clone().addScaledVector(n, -rr * 0.3);
      return v.ops([{ op: 'ball', c: [c.x, c.y, c.z], r: [rr, rr * 1.08, rr], color: col, paint: mode === 'face' ? [18, 13, 11, 255] : undefined, mat: mode === 'face' ? 1 : undefined, k: 0.0003, lump: 0, seed: Math.random() * 30 }]);
    }
    if (cookie.shape === 'hedgehog_dome') {   // round little ears / dots that sit up off the dome
      const c = L.clone().addScaledVector(n, r * 0.35);
      return v.ops([{ op: 'ball', c: [c.x, c.y, c.z], r: [r * 0.95, r * 0.9, r * 0.95], color: col, k: 0.0009, lump: 0.0001, seed: Math.random() * 30 }]);
    }
    const c = L.clone().addScaledVector(n, -r * 0.18);
    return v.ops([{ op: 'ball', c: [c.x, c.y, c.z], r: [r, r * 0.42, r * (mode === 'plain' ? 0.8 : 1)], color: col, k: 0.0011, lump: 0.0002, seed: Math.random() * 30 }]);
  }
  if (mode === 'chips') {
    const r = size * 0.9;
    const c = L.clone().addScaledVector(n, cookie.shape === 'hedgehog_dome' ? r * 0.15 : -r * 0.1);
    return v.ops([{ op: 'ball', c: [c.x, c.y, c.z], r: [r, r * 0.72, r], color: [40, 22, 14], paint: [38, 20, 12, 255], mat: 1, k: 0.0005, lump: 0.00015, seed: Math.random() * 30 }]);
  }
  if (mode === 'skewer' && prev) {
    const a = prev.clone().addScaledVector(n, -0.0003), b = L.clone().addScaledVector(n, -0.0003);
    return v.ops([{ op: 'carve', a: [a.x, a.y, a.z], b: [b.x, b.y, b.z], r: 0.0005, k: 0.0004 }]);
  }
  if (mode === 'blush') return v.ops([{ op: 'paintBrush', c: [L.x, L.y, L.z], r: cookie.shape === 'seal' ? 0.0036 : 0.0048, paint: [240, 146, 146, 225], strength: cookie.shape === 'seal' ? 0.85 : 0.62, mat: 3 }]);
  return null;
}

export async function phaseDecorate(s) {
  const k = s.k, tray = k.p.Tray;
  const tc = tray.getWorldPosition(new THREE.Vector3());
  await s.view(onPieces(s, true), { duration: 1.3 });
  s.game.engine.focus(0.36, 0.12, 1.4);
  const hh = s.recipe === 'hedgehog';
  if (s.recipe === 'seal') s.say('Cocoa paste. Two sleepy little lines for eyes, a dot for the nose. Tiny.', 'ココアで、ねむい目と鼻。ちいさくね');
  else if (hh) s.say('Ears from the plain dough. Chocolate for eyes and the nose tip.', '耳はプレーン生地、目と鼻はチョコで');
  else s.say('Faces. Make them yours.', '顔をつけて。自由にね');
  // tool spots along the near edge of the tray
  const near = (dx, dz = 0.142) => tray.localToWorld(new THREE.Vector3(dx, 0, dz)).setY(TABLE_Y + 0.0002);
  const tools = [];
  const face = s.state.face;
  if (face) { tools.push({ mode: hh ? 'plain' : 'face', obj: face.pivot, pick: () => [face.vol.mesh] }); arc(face.pivot, { pos: near(-0.1), quat: new THREE.Quaternion() }, { dur: 0.8, height: 0.12, squash: 0.1 }).then(() => k.scene.attach(face.pivot)); }
  const skw = k.p.Skewer;
  tools.push({ mode: 'skewer', obj: skw });
  arc(skw, { pos: near(0.02, 0.15), quat: yaw(-6) }, { dur: 0.9, height: 0.14, squash: 0 }).then(() => k.scene.attach(skw));
  if (s.state.have.has('ChocoChips')) { tools.push({ mode: 'chips', obj: k.p.ChocoChips }); arc(k.p.ChocoChips, { pos: near(0.16, 0.16), quat: yaw(-20) }, { dur: 0.9, height: 0.12, squash: 0.04 }).then(() => k.scene.attach(k.p.ChocoChips)); }
  if (s.state.have.has('Strawberry')) { tools.push({ mode: 'blush', obj: k.p.Strawberry }); arc(k.p.Strawberry, { pos: near(-0.2, 0.16), quat: yaw(15) }, { dur: 0.9, height: 0.12, squash: 0.04 }).then(() => k.scene.attach(k.p.Strawberry)); }
  const plainColor = (s.state.dough?.color || [240, 222, 182]).map((c) => Math.min(255, c + 8));
  const cur = { mode: face ? (hh ? 'plain' : 'face') : 'skewer', tool: null };
  let toolHint = null;
  const H = s.game.hands, skHome = { pos: near(0.02, 0.15), quat: yaw(-6) }, lay = () => { H?.drop(skw); arc(skw, skHome, { dur: 0.45, height: 0.03, squash: 0 }).then(() => k.scene.attach(skw)); };
  const grab = (t) => { t.off = k.clickable(t.obj, { label: TOOLS[t.mode].en, jp: TOOLS[t.mode].jp, onClick: () => select(t) }); };
  const select = (t) => {
    if (cur.tool?.mode === 'skewer' && t.mode !== 'skewer') { lay(); grab(cur.tool); }
    if (t.mode === 'skewer' && cur.tool !== t) { t.off?.(); t.off = null; H?.keep(skw, 'Skewer'); }
    H?.use(t.mode === 'face' ? 'finger' : 'pinch');
    cur.mode = t.mode;
    if (cur.tool && cur.tool !== t) { const st = k.lifts.get(cur.tool.obj); if (st) st.target = 0; }
    cur.tool = t;
    s.audio.play('cloth', { vol: 0.12, rate: 1.5 });
    toolHint?.remove();
    const T = { ...TOOLS[t.mode], ...(hh && t.mode === 'plain' ? { hint: 'two little ears', hjp: '小さな耳をふたつ' } : hh && t.mode === 'chips' ? { hint: 'eyes and a nose', hjp: '目と鼻' } : {}) };
    toolHint = s.hint(T.hint, T.hjp, () => t.obj.getWorldPosition(new THREE.Vector3()).add(new THREE.Vector3(0, 0.03, 0)), { offset: [44, 46], life: 4.5 });
  };
  tools.forEach(grab);
  if (tools.length) select(tools.find((t) => t.mode === cur.mode) || tools[0]);
  // what you are about to press on is there in your fingers: a real bead of it, above the spot, growing while you hold
  const srgb = (c) => new THREE.Color().setRGB(c[0] / 255, c[1] / 255, c[2] / 255, THREE.SRGBColorSpace), LOOK = { face: [srgb(face?.color || COCOA_DOUGH), 0.62], plain: [srgb(plainColor), 0.62], chips: [srgb([52, 29, 18]), 0.3], blush: [srgb([240, 146, 146]), 0.95] };
  const ghost = new THREE.Mesh(new THREE.SphereGeometry(1, 24, 16), new THREE.MeshPhysicalMaterial({ roughness: 0.6, clearcoat: 0.2, clearcoatRoughness: 0.5 }));
  ghost.visible = false; ghost.castShadow = true; k.scene.add(ghost); const bead = { s: 0, h: 0.006, wait: 0 }, _n = new THREE.Vector3(), _up = new THREE.Quaternion();
  const meshes = () => s.state.cookies.map((c) => c.vol.mesh);
  const cookieOf = (mesh) => s.state.cookies.find((c) => c.vol.mesh === mesh);
  let placed = 0, hold = null, finished = false; const sizeOf = (dt) => cur.mode === 'chips' ? (hh ? 0.0013 : 0.0021) + Math.min(1, dt / 0.9) * 0.001 : cur.mode === 'blush' ? 0.0030 : 0.0014 + Math.min(1, dt / 0.9) * 0.0028;
  const ovenOff = k.clickable(tray.parts.Tray || tray, { label: s.recipe === 'seal' ? 'they are done' : 'to the oven', jp: s.recipe === 'seal' ? 'できあがり' : 'オーブンへ', lift: 0, behind: () => s.state.cookies.map((c) => c.vol.mesh), onClick: () => { if (placed >= 1) finished = true; } });
  const offIn = s.input.on((t, e) => {
    if (t === 'down') {
      const hit = rayHit(s, meshes());
      hold = hit ? { hit, t0: performance.now(), cookie: cookieOf(hit.object), last: toLocal(cookieOf(hit.object).vol, hit.point), at: hit.point.clone(), drew: 0 } : null;
    }
    if (t === 'up' && hold) {
      const dt = (performance.now() - hold.t0) / 1000;
      if (!hold.drew && cur.mode !== 'skewer') {
        const size = sizeOf(dt);
        bead.wait = 0.16; bead.s = 0; squash(hold.cookie.holder, 0.05, 0.3); decorate(hold.cookie, cur.mode, hold.hit, size, face?.color || COCOA_DOUGH, plainColor);
        s.audio.play(cur.mode === 'chips' ? 'chocolate_snap' : cur.mode === 'blush' ? 'cloth' : 'knead', { vol: cur.mode === 'chips' ? 0.2 : 0.25, rate: cur.mode === 'knead' ? 1.8 : 1.5 });
        placed++;
      }
      hold = null;
    }
  });
  const lean = new THREE.Vector3(-0.50, -0.80, -0.42).normalize(), lq = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(1, 0, 0), lean), tip = new THREE.Vector3(); let had = false;
  const live = s.game.engine.add((dts) => {
    if (cur.tool?.mode === 'skewer') {                      // held like a pencil: the point goes where the pointer goes, and lifts off between lines
      const q = rayHit(s, meshes())?.point || s.input.planeHit(UP, new THREE.Vector3(0, tc.y + 0.012, 0));
      if (q) { q.y += s.input.down ? 0 : 0.012; if (!had) tip.copy(skw.position).addScaledVector(lean, 0.075); had = true; tip.lerp(q, 1 - Math.exp(-dts * (s.input.down ? 30 : 16))); skw.quaternion.slerp(lq, 1 - Math.exp(-dts * 12)); skw.position.copy(tip).addScaledVector(_dir.set(1, 0, 0).applyQuaternion(skw.quaternion), -0.075); }
    } else had = false;
    const lk = LOOK[cur.mode], over = lk && rayHit(s, meshes()); bead.wait -= dts; ghost.visible = !!over && bead.wait <= 0 && !hold?.drew;
    if (ghost.visible) {
      const K = 1 - Math.exp(-dts * 22), z = sizeOf(hold ? (performance.now() - hold.t0) / 1000 : 0), nn = _n.copy(over.face.normal).applyQuaternion(over.object.getWorldQuaternion(_up)); bead.s += (z - bead.s) * K; bead.h += ((hold ? 0 : 0.0045) - bead.h) * K;
      ghost.material.color.copy(lk[0]); ghost.material.roughness = lk[1]; ghost.position.copy(over.point).addScaledVector(nn, bead.h + bead.s * 0.3); const flatK = hold || cur.mode === 'blush' ? 0.55 : 0.85; ghost.quaternion.setFromUnitVectors(UP, nn); ghost.scale.set(bead.s, bead.s * flatK, bead.s);
    }
    if (!hold || !s.input.down) return;
    const dt = (performance.now() - hold.t0) / 1000;
    const hit = rayHit(s, [hold.cookie.vol.mesh]);
    if (!hit) return;
    const L = toLocal(hold.cookie.vol, hit.point);
    const pm = s.input.planeHit(UP, hold.hit.point), moved = pm ? pm.distanceTo(hold.at) : 0;      // how far the hand went, not the dough: held still, a line does not climb on itself
    if (cur.mode === 'skewer' && moved > 0.0012 && !hold.cookie.vol.busy) {
      decorate(hold.cookie, 'skewer', hit, 0, null, null, hold.last);
      hold.last.copy(L); hold.at.copy(pm); hold.drew++; placed++;
      if (hold.drew % 3 === 1) s.audio.play('paper_bag', { vol: 0.06, rate: 2.2 });
    } else if ((cur.mode === 'face' || cur.mode === 'plain') && moved > 0.0022 && !hold.cookie.vol.busy) {
      decorate(hold.cookie, cur.mode, hit, 0.001, face?.color || COCOA_DOUGH, plainColor);   // a thin rope of dough
      hold.last.copy(L); hold.at.copy(pm); hold.drew++; placed++;
    }
  });
  let nudged = false;
  await new Promise((res) => {
    const poll = s.game.engine.add(() => {
      if (!nudged && placed >= 6) { nudged = true; s.recipe === 'seal' ? s.say('When you are happy, click the tray.', 'できたら天板をクリック') : s.say('When you are happy, click the tray. Oven is hot.', 'できたら天板をクリック。オーブンは温まってる'); }
      if (finished) { poll(); res(); }
    });
  });
  tools.forEach((t) => t.off?.()); ovenOff(); offIn(); live(); if (cur.tool?.mode === 'skewer') lay();
  toolHint?.remove(); ghost.removeFromParent(); ghost.geometry.dispose(); ghost.material.dispose();
  s.game.engine.focus(1.2, 0.5, 0);
  s.game.profile.stat('decorations', placed);
}

// ------------------------------------------------------------------ dev: build the board state for later phases
export async function skipBoard(s, ph) {
  const order = s.recipe === 'hedgehog' ? ['knead', 'roll', 'cut', 'shape', 'almonds', 'decorate', 'bake', 'plate', 'photo', 'eat']
    : s.base === 'tart' ? ['knead', 'roll', 'line', 'bake', 'whip', 'fill', 'berries', 'decorate', 'plate', 'photo', 'eat'] : ['knead', 'roll', 'cut', 'decorate', 'bake', 'plate', 'photo', 'eat'];
  const idx = order.indexOf(ph);
  if (idx <= 0) return;
  const v = makeSheet(s);
  const { V } = doughVolume(s);
  const r = Math.cbrt((V * 3) / (4 * Math.PI) / 0.78);
  const color = s.state.doughInfo?.color?.map((c) => Math.round(c)) || [238, 218, 176];
  s.state.dough = { V, color };
  s.bowl.vol.group.visible = false; s.bowl.grams = 0;
  await v.create([{ op: 'ball', c: [SHALF, r * 0.74, SHALF], r: [r, r * 0.78, r * 0.96], color, lump: 0.0024, k: 0, flatBottom: 0.0005, seed: 7 },
    { op: 'press', c: [SHALF, 0, SHALF], r: 0.06, amt: 0.4, floor: 0 }, { op: 'flour', c: [SHALF, 0.02, SHALF], r: 0.08, amt: 0.25 }]);
  if (s.base !== 'tart') {
    // face dough
    const { center } = boardFrame(s);
    const fp = new THREE.Group(); fp.position.copy(center.clone().add(new THREE.Vector3(-0.132, 0, 0.082))); s.k.scene.add(fp);
    const f = new DoughVolume([FN, FNY, FN], FH); f.group.position.set(-FHALF, 0, -FHALF); fp.add(f.group);
    const rf = Math.cbrt(((20 / 1.15) * 1e-6 * 3) / (4 * Math.PI) / 0.8);
    await f.create([{ op: 'ball', c: [FHALF, rf * 0.74, FHALF], r: [rf, rf * 0.8, rf], color: s.recipe === 'hedgehog' ? color : COCOA_DOUGH, lump: 0.0012, k: 0, flatBottom: 0.0005, seed: 3 }]);
    s.state.face = { vol: f, pivot: fp, color: s.recipe === 'hedgehog' ? color : COCOA_DOUGH };
  }
  if (idx <= order.indexOf('roll')) return;
  if (s.base === 'tart') {
    // rolled out: the same dough as an uneven round at tart thickness, floured from the pin
    const t = TART_SHEET, R = Math.sqrt(V / (Math.PI * t * 0.93));
    await v.create([{ op: 'sheet', c: [SHALF, SHALF], R: Math.min(R, SHALF - 0.012), t, color, seed: 5 },
      { op: 'flour', c: [SHALF, 0.01, SHALF], r: 0.12, amt: 0.12 }]);
    const { skipTart } = await import('./tart.js'); return skipTart(s, ph, order);
  }
  // rolled: real passes, alternating axes
  const passes = [];
  for (let pass = 0, py = 0.024; pass < 14 && py > sheetT(s); pass++) {
    py = Math.max(sheetT(s), py * 0.8);
    const axis = pass % 2 ? 'x' : 'z';
    for (let u = 0.01; u < 2 * SHALF - 0.01; u += 0.008) passes.push({ op: 'rollPass', axis, u0: u, u1: u + 0.008, a0: 0.002, a1: 2 * SHALF - 0.002, py, w: 0.007 });
    for (let u = 2 * SHALF - 0.01; u > 0.01; u -= 0.008) passes.push({ op: 'rollPass', axis, u0: u, u1: u - 0.008, a0: 0.002, a1: 2 * SHALF - 0.002, py, w: 0.007 });
  }
  await v.ops(passes, { nomesh: true });
  await v.remesh();
  if (idx <= order.indexOf('cut')) return;
  if (s.recipe === 'hedgehog') return skipHedgehogBoard(s, ph, order, idx, v);
  s.state.have.add('ChocoChips'); s.state.have.add('Strawberry');
  const tray = s.k.p.Tray;
  tray.position.copy(TRAY_HOME.pos()); tray.quaternion.copy(yaw(TRAY_HOME.yaw)); tray.userData.onTable = true;
  const slots = traySlots(s);
  const own = MORE[s.recipe]?.cutter?.shape, shapes = own ? Array(6).fill(own) : ['bear', 'cat', 'bunny', 'seal', 'bear', 'heart'];
  // cut where the dough really is: a rolled sheet is rarely centred
  if (!v.hm) v.hm = new Float32Array(HMN * HMN);
  heightmap(v);
  let mw = 0, mx = 0, mz = 0; const hc = (2 * SHALF) / HMN;
  for (let j = 0; j < HMN; j++) for (let i = 0; i < HMN; i++) { const h = v.hm[i + j * HMN]; if (h > 0.0005) { mw += h; mx += h * (i + 0.5) * hc; mz += h * (j + 0.5) * hc; } }
  mx = mw ? mx / mw : SHALF; mz = mw ? mz / mw : SHALF;
  for (let i = 0; i < shapes.length; i++) {
    const id = DoughVolume.reserveId();
    const ck = DoughVolume.adopt(id, [CN, CNY, CN], CH, v.wi);
    await v.ops([{ op: 'cut', shape: shapes[i], c: [mx + ((i % 3) - 1) * 0.052, mz + (Math.floor(i / 3) - 0.5) * 0.052], rot: 0, scale: CUT_SCALE, newId: id, dims: [CN, CNY, CN], h: CH }]);
    const holder = new THREE.Group();
    holder.add(ck.group); ck.group.position.set(-CHALF, 0, -CHALF);
    tray.add(holder); holder.position.copy(slots[i].local); holder.quaternion.copy(yaw((i * 5) % 9 - 4));
    slots[i].used = true;
    s.state.cookies.push({ vol: ck, holder, shape: shapes[i] });
  }
  if (idx <= order.indexOf('decorate')) return; if (own) await (await MORE[s.recipe].code()).finish(s);
  const S = CUT_SCALE;
  for (const c of own ? [] : s.state.cookies) {
    const m = CHALF, rc = new THREE.Raycaster(), me = c.vol.mesh; me.updateWorldMatrix(true, false);
    // the dough is as thick as it was rolled: find its face where each detail goes
    const topAt = (x, z) => { const a = me.localToWorld(new THREE.Vector3(x, 0.05, z)), d = me.localToWorld(new THREE.Vector3(x, 0, z)).sub(a).normalize(); rc.set(a, d); const h = rc.intersectObject(me, false)[0]; return h ? me.worldToLocal(h.point.clone()).y : 0.0062; };
    const top = topAt(m, m + 0.004);
    const ears = c.shape === 'bear' ? [-1, 1].map((sx) => ({ op: 'ball', c: [m + sx * 0.0205 * S, topAt(m + sx * 0.0205 * S, m - 0.0185 * S) - 0.0008, m - 0.0185 * S], r: [0.0046, 0.0019, 0.0046], color: COCOA_DOUGH, k: 0.001, lump: 0.0003 })) : [];
    await c.vol.ops([...ears,
      { op: 'ball', c: [m, top - 0.001, m + 0.0064], r: [0.0078, 0.0028, 0.006], color: plainOf(s), k: 0.0014, lump: 0.0003 },
      ...[-1, 1].map((sx) => ({ op: 'ball', c: [m + sx * 0.0085, topAt(m + sx * 0.0085, m - 0.0008) - 0.0002, m - 0.0008], r: [0.0019, 0.0013, 0.0019], color: [40, 22, 14], paint: [38, 20, 12, 255], mat: 1, k: 0.0005, lump: 0 })),
      { op: 'ball', c: [m, top + 0.001, m + 0.0044], r: [0.002, 0.0014, 0.0016], color: COCOA_DOUGH, k: 0.0006, lump: 0 },
      ...[-1, 1].map((sx) => ({ op: 'paintBrush', c: [m + sx * 0.0138, top, m + 0.005], r: 0.0046, paint: [236, 142, 136, 205], strength: 0.6, mat: 3 })),
    ]);
  }
  const { bakeCookies } = await import('./bake.js');
  if (idx > order.indexOf('bake')) { s.sheetPivot.visible = false; await bakeCookies(s, 12, true); }
}

async function skipHedgehogBoard(s, ph, order, idx, v) {
  s.state.have.add('ChocoChips'); s.state.have.add('Almonds');
  const tray = s.k.p.Tray;
  tray.position.copy(TRAY_HOME.pos()); tray.quaternion.copy(yaw(TRAY_HOME.yaw)); tray.userData.onTable = true;
  const slots = traySlots(s);
  const dims = cutDims(s);
  // lay the 3x2 grid over the sheet that was actually rolled, so no cutter runs off its edge
  const sg = v.mesh.geometry; sg.computeBoundingBox();
  const sb = sg.boundingBox;
  // centre on the dough's mass, not its outline: a rolled sheet is rarely even
  if (!v.hm) v.hm = new Float32Array(HMN * HMN);
  heightmap(v);
  let sw = 0, sx = 0, sz = 0;
  for (let j = 0; j < HMN; j++) for (let i = 0; i < HMN; i++) {
    const h = v.hm[i + j * HMN];
    if (h > 0.0005) { sw += h; sx += h * (i + 0.5); sz += h * (j + 0.5); }
  }
  const cell = (2 * SHALF) / HMN;
  const scx = sw ? (sx / sw) * cell : (sb.min.x + sb.max.x) / 2, scz = sw ? (sz / sw) * cell : (sb.min.z + sb.max.z) / 2;
  const gx = Math.min(0.052, ((sb.max.x - sb.min.x) * 0.9 - 0.044) / 2), gz = Math.min(0.052, (sb.max.z - sb.min.z) * 0.9 - 0.044);
  for (let i = 0; i < 6; i++) {
    const id = DoughVolume.reserveId();
    const ck = DoughVolume.adopt(id, dims, CH, v.wi);
    await v.ops([{ op: 'cut', shape: 'circle', c: [scx + ((i % 3) - 1) * gx, scz + (Math.floor(i / 3) - 0.5) * gz], rot: 0, scale: HH_SCALE, newId: id, dims, h: CH }]);
    const holder = new THREE.Group();
    holder.add(ck.group); ck.group.position.set(-CHALF, 0, -CHALF);
    const sl = slots[[0, 1, 2, 6, 7, 8][i]];
    tray.add(holder); holder.position.copy(sl.local); holder.quaternion.copy(yaw((i * 7) % 11 - 5));
    sl.used = true;
    s.state.cookies.push({ vol: ck, holder, shape: 'hedgehog_dome' });
  }
  const { skipHedgehog, domeOf } = await import('./hedgehogCookie.js');
  if (idx <= order.indexOf('shape')) return;
  await skipHedgehog(s, idx <= order.indexOf('almonds') ? 'shape' : 'all');
  if (idx <= order.indexOf('decorate')) return;
  const plain = plainOf(s);
  for (const c of s.state.cookies) {
    const { ctr, R, top } = domeOf(c);
    const f = c.face, side = new THREE.Vector3(-f.z, 0, f.x);
    const at = (fw, sd, y) => ctr.clone().addScaledVector(f, fw).addScaledVector(side, sd).setY(y);
    // each snout was pulled to its own length: find the dough by casting in from the front, so nothing floats
    const m = c.vol.mesh, rc = new THREE.Raycaster();
    m.updateWorldMatrix(true, false);
    const onDough = (fw, sd, y, sink) => {
      const o = at(R * 3, sd, y), d = at(-R, sd, y).sub(o).normalize();
      const wo = m.localToWorld(o.clone()), wd = m.localToWorld(o.clone().add(d)).sub(wo).normalize();
      rc.set(wo, wd);
      const hit = rc.intersectObject(m, false)[0];
      return hit ? m.worldToLocal(hit.point.clone()).addScaledVector(f, -sink) : at(fw, sd, y);
    };
    const ops = [];
    for (const sx of [-1, 1]) {
      const e = at(R * 0.42, sx * R * 0.42, top * 0.84);
      ops.push({ op: 'ball', c: [e.x, e.y, e.z], r: [0.0026, 0.0024, 0.0026], color: plain, k: 0.0009, lump: 0.0001 });
      const y = onDough(R * 0.9, sx * R * 0.25, top * 0.6, 0.0006);
      ops.push({ op: 'ball', c: [y.x, y.y, y.z], r: [0.00155, 0.00155, 0.00155], color: [40, 22, 14], paint: [30, 16, 10, 255], mat: 1, k: 0.0004, lump: 0 });
    }
    const nz = onDough(R * 1.2, 0, top * 0.36, 0.0005);
    ops.push({ op: 'ball', c: [nz.x, nz.y, nz.z], r: [0.0016, 0.0015, 0.0016], color: [40, 22, 14], paint: [30, 16, 10, 255], mat: 1, k: 0.0005, lump: 0 });
    await c.vol.ops(ops);
  }
  const { bakeCookies } = await import('./bake.js');
  if (idx > order.indexOf('bake')) await bakeCookies(s, 14, true);
}

function plainOf(s) { return (s.state.dough?.color || [240, 222, 182]).map((c) => Math.min(255, c + 8)); }

export { cutterGeometry, onPieces, pressOn, tearOff, carry, workIn, SHALF, CHALF, CH, CN, CNY_DOME, COCOA_DOUGH, boardFrame, rayHit, clickOn, TRAY_HOME, makeSheet, traySlots, trayToTable, squash, toLocal, plainOf };
