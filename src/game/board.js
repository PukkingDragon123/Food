import * as THREE from 'three';
import { SkillDial, Meter } from '../ui/qte.js';
import { DoughVolume, DOUGH_COLORS } from '../food/dough.js';
import { outline, sd2 } from '../food/shapes.js';
import { B } from '../core/assets.js';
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
  const v = new DoughVolume([SN, SNY, SN], SH);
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
  const { V: Vm } = doughVolume(s);
  const V = Math.min(info.volume > 2e-5 ? info.volume : Vm, Vm);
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

// ------------------------------------------------------------------ knead
/** One knead: press with the heel of the hand and push away; on release the far half folds back over. */
async function kneadCycle(s, i, dial) {
  const mid = [0.080, 0.092, 0.070, 0.098, 0.084][i % 5], tight = i * 0.0008; dial?.zone([['good', mid - 0.028, mid + 0.028], ['best', mid - 0.012 + tight, mid + 0.012 - tight]]);
  const v = s.sheet, pv = s.sheetPivot;
  const at = () => pv.position.clone().add(new THREE.Vector3(0, (v.top || 0.03) + 0.01, 0.03));
  const g = i < 2 ? s.ov.gesture('drag-up', { anchor: at, size: 42 }) : null;
  const h = i === 0 ? s.hint('press, push away', '押して、向こうへ', () => pv.position.clone().add(new THREE.Vector3(0.09, 0.05, 0)), { offset: [24, -30] }) : null;
  const loop = s.audio.loop('knead_loop', { vol: 0, bus: 'sfx', fadeIn: 0.05 });
  let pushed = 0, pressT = 0;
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
        if (pushed > 0.03) { off(); res(); if (dial) { const how = dial.read(pushed); dial.p = Math.min(1, (i + 1) / 5); dial.cheer(how || (pushed > mid ? 'oops' : 'soft')); if (how === 'best') dial.best = (dial.best || 0) + 1; } return; }
      }
      was = down;
      if (!down || !on) { loop.set(0, 0.1); return; }
      const p = s.input.planeHit(UP, new THREE.Vector3(0, pv.position.y + (v.top || 0.02) * 0.8, 0));
      if (!p) return;
      const d = p.clone().sub(last); d.y = 0;
      if (-d.z > 0) pushed += -d.z;                 // only pushing away stretches the dough
      dial?.set(pushed, (i + Math.min(1, pushed / mid) * 0.6) / 5);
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
  // two hands take the far edge, bring it up and over and press it down
  const H = s.game.hands, mid = toWorld(v, new THREE.Vector3(cx, top, cz)), R = halfWidth(v) * 0.85; let want = 0.3, th = 0.3;
  const fold = H?.job((side) => { if (side > 0) th += (want - th) * Math.min(1, H.dt * 11); return { at: new THREE.Vector3(mid.x + side * 0.040, mid.y + Math.sin(th) * R * 0.9 + 0.004, mid.z - Math.cos(th) * R), kind: 'palm', press: 1, dip: 0.15 - Math.sin(th) * 0.35, pose: th < 2.4 ? H.POSE.cradle : undefined }; });
  await v.ops([{ op: 'foldBegin' }], { nomesh: true });
  s.audio.play('cloth', { vol: 0.25, rate: 0.75 });
  for (const th of [0.55, 1.15, 1.75, 2.35, 2.85, Math.PI]) { want = th; await v.ops([{ op: 'foldStep', f: [cx, cz], n: [n.x, n.z], top, theta: th }]); }
  await v.ops([{ op: 'foldEnd' }, { op: 'knead', absorb: 0.45, diffuse: 0.3 }, { op: 'smooth', c: [cx, top, cz], r: 0.09, s: 0.22 }, { op: 'round', k: 0.34 }, ...(v.V0 ? [{ op: 'conserve', V: v.V0 }] : [])]);
  s.audio.play('knead', { vol: 0.75, rate: 0.85 });
  s.bowl._spawnDust(toWorld(v, new THREE.Vector3(cx, top * 0.6, cz)), 4, 0.05);
  fold?.();
}

/** Slide the dough back to the middle of the board (data shift + visual glide), optionally a quarter turn. */
async function recenter(s, turn) {
  const v = s.sheet, pv = s.sheetPivot;
  const info = await v.info();
  const dx = SHALF - info.centroid[0], dz = SHALF - info.centroid[2];
  const jobs = [];
  // turned with a hand on either side; if the pin is still held, the free one does it
  const H = s.game.hands, pinUp = s.k.p.RollingPin.position.distanceTo(pv.position) < 0.3; let turned = 0; const at = pv.position, rr = Math.min(0.095, halfWidth(v) + 0.012);
  const stop = turn && H?.job((side) => { if (pinUp && side > 0) return null; const a = (turned - 0.5) * 1.1; return { at: new THREE.Vector3(at.x + side * Math.cos(a) * rr, at.y + (v.top || 0.02) + 0.004, at.z - side * Math.sin(a) * rr), kind: 'palm', press: 1, dip: 0.05, yaw: -0.10 }; });
  if (Math.hypot(dx, dz) > 0.003) {
    await v.ops([{ op: 'shift', d: [dx, 0, dz] }]);
    const g = v.group;
    g.position.set(-SHALF - dx, 0, -SHALF - dz);
    jobs.push(tween(0.45, (e) => g.position.set(-SHALF - dx * (1 - e), 0, -SHALF - dz * (1 - e)), ease.inOut));
  }
  if (turn) {
    const r0 = pv.rotation.y;
    s.audio.play('cloth', { vol: 0.15, rate: 1.3 });
    jobs.push(tween(0.5, (e) => { pv.rotation.y = r0 + e * Math.PI / 2; turned = e; }, ease.inOut));
  }
  await Promise.all(jobs); stop?.();
}

/** Pinch off a little dough, dust it with cocoa and squish it brown: the faces. */
async function faceDough(s) {
  const v = s.sheet, k = s.k;
  const { center } = boardFrame(s);
  s.game.hands?.use('pinch');
  s.say('Pinch off a little for the faces.', '顔用に少しちぎって');
  const h = s.hint('pinch off a piece', '少しちぎる', () => s.sheetPivot.position.clone().add(new THREE.Vector3(0.07, 0.04, 0.02)), { offset: [20, -30] });
  const hit = await clickOn(s, () => rayHit(s, [v.mesh]));
  h.remove();
  s.audio.play('squeeze', { vol: 0.35, rate: 1.3 });
  const pL = toLocal(v, hit.point);
  const inward = new THREE.Vector3(SHALF - pL.x, 0, SHALF - pL.z).setLength(0.006);
  const cL = pL.clone().add(inward);
  const V = (20 / 1.15) * 1e-6, rf = Math.cbrt((V * 3) / (4 * Math.PI) / 0.8);
  const fp = new THREE.Group();
  const dest = center.clone().add(new THREE.Vector3(-0.132, 0, 0.082));
  fp.position.copy(hit.point);
  s.k.scene.add(fp);
  const f = new DoughVolume([FN, FNY, FN], FH);
  f.group.position.set(-FHALF, 0, -FHALF);
  fp.add(f.group);
  const color = s.state.dough?.color || [240, 222, 182];
  await Promise.all([
    v.ops([{ op: 'carve', a: [cL.x, cL.y, cL.z], b: [cL.x, cL.y + 0.004, cL.z], r: 0.0165, k: 0.004 }, { op: 'smooth', c: [cL.x, cL.y, cL.z], r: 0.03, s: 0.35 }]),
    f.create([{ op: 'ball', c: [FHALF, rf * 0.74, FHALF], r: [rf, rf * 0.8, rf], color, lump: 0.0012, k: 0, flatBottom: 0.0005, seed: Math.random() * 40 }]),
  ]);
  await arc(fp, { pos: dest, quat: new THREE.Quaternion() }, { dur: 0.6, height: 0.07, squash: 0.12 });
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
  // squish it in
  s.say('Squish until it is all brown.', '茶色になるまでこねて');
  const hk = s.hint('squish', 'こねる', () => fp.position.clone().add(new THREE.Vector3(0, 0.035, 0)), { offset: [18, -30] });
  const gk = s.ov.gesture('tap', { anchor: () => fp.position.clone().add(new THREE.Vector3(0, 0.03, 0)), size: 30 });
  let col = color.slice();
  const N = 4;
  for (let i = 0; i < N; i++) {
    await clickOn(s, () => rayHit(s, [f.mesh]));
    if (i === 1) gk.remove(); if (i === N - 1) hk.remove();
    s.audio.play('knead', { vol: 0.45, rate: 1.25 + i * 0.05 });
    squash(fp, 0.28, 0.45);
    const t = (i + 1) / N;
    col = color.map((c, j) => Math.round(c + (COCOA_DOUGH[j] - c) * t));
    const ops = [{ op: 'press', c: [FHALF, 0, FHALF], r: 0.02, amt: 0.3, floor: 0 }, { op: 'regather', c: [FHALF, 0, FHALF], color: col, lump: 0.0012 }];
    for (let m = 0; m < N - 1 - i; m++) {
      const a = Math.random() * 6.28, rr = 0.004 + Math.random() * 0.006;
      ops.push({ op: 'paintBrush', c: [FHALF + Math.cos(a) * rr, rf * 1.45, FHALF + Math.sin(a) * rr], r: 0.007, paint: [92, 56, 38, 255], strength: 0.75, mat: 3 });
    }
    await f.ops(ops);
  }
  s.state.face = { vol: f, pivot: fp, color: col };
  s.say('Perfect little cocoa dough.', 'ココア生地のできあがり');
}

export async function phaseKnead(s) {
  if (!s.sheet) await turnOut(s);
  await s.view(s.k.frame(boardFrame(s).center.clone().add(new THREE.Vector3(0, 0.01, 0.01)), { back: 0.36, up: 0.40, fov: 40 }), { duration: 0.9 });
  s.say('Knead. Heel of your hand: push it away, fold it back.', 'こねて。押して、たたむ');
  const v = s.sheet; v.V0 = (await v.info()).volume;
  const dial = new SkillDial(s.ov, s.game.engine, { anchor: () => boardFrame(s).center, side: -1, gap: 560, frames: ['dough_0', 'dough_1', 'dough_2', 'dough_3'], max: 0.15 });
  for (let i = 0; i < 5; i++) { dial.text(`${i + 1} / 5`); await kneadCycle(s, i, dial); }
  // gathered up: both hands go round it and tuck it into a smooth cushion
  { const H = s.game.hands, at = s.sheetPivot.position; let turn = 0, end = 0;
    const stop = H?.job((side) => { if (side > 0) turn += H.dt; const a = Math.sin(turn * 4.2) * 0.42 * (1 - end), R = halfWidth(v) + 0.016; return { at: new THREE.Vector3(at.x + side * Math.cos(a) * R, at.y + 0.020, at.z + side * Math.sin(a) * R), kind: 'cup', press: 1, yaw: 0.42, dip: 0.12 }; });
    for (let i = 0; i < 5; i++) { s.audio.play('cloth', { vol: 0.16, rate: 1.0 + i * 0.07 }); await Promise.all([v.ops([{ op: 'round', k: 0.34 + i * 0.06 }, { op: 'smooth', c: [SHALF, 0.015, SHALF], r: 0.1, s: 0.2 }, { op: 'conserve', V: v.V0 }]), wait(0.26)]); }
    end = 1; stop?.(); }
  s.audio.play('knead', { vol: 0.6 });
  await v.ops([{ op: 'press', c: [SHALF, 0, SHALF], r: 0.06, amt: 0.22, floor: 0 }, { op: 'smooth', c: [SHALF, 0.01, SHALF], r: 0.1, s: 0.25 }]);
  await v.ops([{ op: 'press', c: [SHALF, 0, SHALF], r: 0.07, amt: 0.18, floor: 0 }, ...(s.recipe === 'seal' ? [] : [{ op: 'flour', c: [SHALF, 0.02, SHALF], r: 0.08, amt: 0.25 }])]);
  await v.ops([{ op: 'conserve', V: v.V0 }]);
  dial.set(0, 1); dial.cheer((dial.best || 0) >= 3 ? 'best' : 'good', 96); dial.remove(1100); if (dial.best >= 5) s.game.profile.stat('knead_perfect');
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
          tween(0.25, (e) => { pin.position.y = st.y + e * 0.03; }, ease.out).then(() => recenter(s, true)).then(() => v.ops([{ op: 'tidy' }, { op: 'conserve', V: V0 }])).then(() => { st.turning = false; st.y = pin.position.y; });
        }
      }
    });
  });
  loop.stop(0.2); meter.set(1); if (!quick) { const c = s.ov.project(center); s.ov.word(combo >= 5 ? 'perfect' : 'done', c.x, c.y - innerHeight * 0.2, 92); s.ov.burst(c.x, c.y, 'star', 8, 170); } meter.remove(900);
  h?.remove(); g?.remove();
  await v.ops([{ op: 'tidy' }, { op: 'conserve', V: V0 }]);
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
  mat.side = THREE.DoubleSide;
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
const recipeCutters = (s) => (s.recipe === 'hedgehog' && s.roundCutter ? [s.roundCutter] : s.cutters);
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

const TRAY_HOME = { pos: () => B(1.98, 1.49, TABLE_Y), yaw: 1 };

async function trayToTable(s) {
  const tray = s.k.p.Tray;
  if (tray.userData.onTable) return;
  tray.userData.onTable = true;
  await arc(tray, { pos: TRAY_HOME.pos(), quat: yaw(TRAY_HOME.yaw) }, { dur: 1.0, height: 0.18, squash: 0.02 });
  s.k.scene.attach(tray);
  s.audio.play('tray', { vol: 0.45 });
}

/** Cut one cookie at the cutter's current spot; the piece hops onto the next tray slot. */
async function cutCookie(s, cutter, slot) {
  const v = s.sheet, pv = s.sheetPivot, tray = s.k.p.Tray;
  const { top: boardY } = boardFrame(s);
  const p = cutter.position.clone();
  const L = toLocal(v, p);
  const y0 = cutter.position.y;
  await tween(0.13, (e) => { cutter.position.y = y0 + (boardY - 0.0004 - y0) * e; }, ease.in);
  s.audio.play('wood_tap', { vol: 0.5, rate: 1.25 });
  s.audio.play('squeeze', { vol: 0.2, rate: 1.6 });
  s.rig.shake(0.002);
  const id = DoughVolume.reserveId();
  const dims = cutDims(s);
  const ck = DoughVolume.adopt(id, dims, CH, v.wi);
  const rel = cutter.rotation.y - pv.rotation.y;
  const res = await v.ops([{ op: 'cut', shape: cutter.userData.cutter.shape, c: [L.x, L.z], rot: -rel, scale: cutter.userData.cutter.scale || CUT_SCALE, newId: id, dims, h: CH }]);
  const o = res?.results?.[0]?.origin;
  if (!o) { ck.dispose(); await tween(0.15, (e) => { cutter.position.y = boardY - 0.0004 + (y0 - boardY) * e; }); return null; }
  const holder = new THREE.Group();
  v.group.add(holder);
  holder.position.set(o[0] + CHALF, o[1], o[2] + CHALF);
  holder.add(ck.group);
  ck.group.position.set(-CHALF, 0, -CHALF);
  s.k.scene.attach(holder);
  await tween(0.16, (e) => { cutter.position.y = boardY - 0.0004 + (y0 - boardY + 0.0004) * e; }, ease.out);
  if (!ck.mesh.geometry.attributes.position || ck.mesh.geometry.attributes.position.count < 50) { ck.dispose(); holder.removeFromParent(); return null; }
  slot.used = true;
  const tq = tray.getWorldQuaternion(new THREE.Quaternion()).multiply(yaw((Math.random() - 0.5) * 14));
  s.audio.play('cloth', { vol: 0.15, rate: 1.5 });
  await arc(holder, () => ({ pos: tray.localToWorld(slot.local.clone()), quat: tq.clone().multiply(new THREE.Quaternion().setFromAxisAngle(UP, rel)) }), { dur: 0.7, height: 0.1, squash: 0.1 });
  tray.attach(holder);
  s.audio.play('knead', { vol: 0.2, rate: 1.7 });
  const cookie = { vol: ck, holder, shape: s.recipe === 'hedgehog' ? 'hedgehog_dome' : cutter.userData.cutter.shape };
  s.state.cookies.push(cookie);
  return cookie;
}

export async function phaseCut(s) {
  const k = s.k, v = s.sheet;
  const { center, top: boardY } = boardFrame(s);
  await s.view(k.frame(center.clone().add(new THREE.Vector3(0.1, 0, -0.08)), { back: 0.5, up: 0.52, fov: 40 }), { duration: 1.3 });
  if (s.recipe === 'hedgehog') s.say('Round cutter. Same size each, so they bake evenly.', '丸型で。大きさをそろえると焼きむらがない');
  else s.say('Tray. And cutters. Pick a shape.', '天板と型。好きな型をどうぞ');
  await trayToTable(s);
  const slots = traySlots(s);
  // cutters come off the counter and line up beside the board
  const lay = [[-0.255, -0.055], [-0.255, 0.03], [-0.255, 0.115], [-0.335, -0.055], [-0.335, 0.03], [-0.335, 0.115]];
  const rest = new Map();
  const cutters = recipeCutters(s);
  // the middle of a cutter is a hole: it still counts as the cutter, until you hold it
  for (const c of cutters) if (!c.userData.pad) { const pad = c.userData.pad = new THREE.Mesh(new THREE.CircleGeometry(0.031, 20).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ visible: false })); pad.position.y = 0.012; pad.userData.pickable = true; c.add(pad); }
  await Promise.all(cutters.map((c, i) => {
    const pos = center.clone().add(new THREE.Vector3(lay[i][0], 0, lay[i][1]));
    pos.y = TABLE_Y + 0.0002;
    rest.set(c, { pos, quat: yaw(-8 + i * 5) });
    return wait(i * 0.08).then(() => arc(c, rest.get(c), { dur: 0.75, height: 0.14, squash: 0.04 })).then(() => { s.k.scene.attach(c); s.audio.play('ceramic_clink', { vol: 0.12, rate: 1.8 }); });
  }));
  const hand = { c: null, yaw: 0, busy: false, ghost: null };
  const holdY = () => boardY + (v.top || SHEET) + 0.022;
  const take = (c) => {
    hand.c = c; hand.yaw = c.rotation.y; c.userData.pad.layers.disable(0); s.game.hands?.keep(c, 'Cutter');
    s.audio.play('ceramic_clink', { vol: 0.15, rate: 1.6 });
    hand.ghost = guideRibbon(c.userData.cutter.shape);
    hand.ghost.scale.setScalar(c.userData.cutter.scale || CUT_SCALE);
    s.k.scene.add(hand.ghost);
    tween(0.3, (e) => { hand.ghost.material.uniforms.uA.value = e * 0.7; });
  };
  const putBack = (c) => {
    if (hand.ghost) { hand.ghost.removeFromParent(); hand.ghost = null; }
    hand.c = null; c.userData.pad.layers.enable(0); s.game.hands?.drop(c);
    arc(c, rest.get(c), { dur: 0.55, height: 0.06, squash: 0.03 }).then(() => s.k.scene.attach(c));
  };
  let hintCut = null;
  const offs = cutters.map((c) => k.clickable(c, { label: c.userData.cutter.en, jp: c.userData.cutter.jp, onClick: () => {
    if (hand.busy) return;
    if (hand.c === c) { putBack(c); return; }
    if (hand.c) putBack(hand.c);
    take(c);
    if (!hintCut) hintCut = s.hint('click to cut · wheel turns', 'クリックで型抜き · ホイールで回転', () => c.position.clone().add(new THREE.Vector3(0.05, 0.03, 0)), { offset: [24, -20], life: 6 });
  } }));
  let rerolls = 0, done = false; const meter = new Meter(s.ov, { icon: 'i_cutter', beads: slots.length }); meter.count(s.state.cookies.length);
  const trayOff = k.clickable(k.p.Tray.parts.Tray || k.p.Tray, { label: 'finished cutting', jp: '型抜きおわり', lift: 0, onClick: () => { if (s.state.cookies.length && !hand.busy) done = true; } });
  const offWheel = s.input.on((t, d) => {
    if (t === 'wheel' && hand.c) hand.yaw -= d * 0.22;
    if (t === 'key' && (d === 'r' || d === 'R') && hand.c) hand.yaw -= Math.PI / 8;
  });
  const follow = s.game.engine.add((dt) => {
    const c = hand.c;
    if (!c || hand.busy) return;
    const p = s.input.planeHit(UP, new THREE.Vector3(0, holdY(), 0));
    if (!p) return;
    p.x = clamp(p.x, center.x - 0.15, center.x + 0.15); p.z = clamp(p.z, center.z - 0.14, center.z + 0.14);
    c.position.lerp(p, Math.min(1, dt * 18));
    c.position.y += (holdY() - c.position.y) * Math.min(1, dt * 12);
    c.rotation.set(0, c.rotation.y + (hand.yaw - c.rotation.y) * Math.min(1, dt * 14), 0);
    if (hand.ghost) {
      const L = toLocal(v, c.position);
      hand.ghost.position.set(c.position.x, boardY + Math.max(heightAt(v, L.x, L.z), 0.0005) + 0.0012, c.position.z);
      hand.ghost.rotation.y = c.rotation.y;
      hand.ghost.material.uniforms.uT.value += dt;
    }
  });
  await new Promise((res) => {
    const offDown = s.input.on(async (t) => {
      if (t !== 'up' || done) return;
      if (s.input.pick()) return;          // a cutter or the tray: their own click handlers decide
      if (hand.c && !hand.busy) {
        if (!rayHit(s, [v.mesh, k.p.Board.body])) return;
        const slot = slots.find((q) => !q.used);
        if (!slot) return;
        hand.busy = true;
        if (hand.ghost) hand.ghost.visible = false;
        const ck = await cutCookie(s, hand.c, slot);
        if (hand.ghost) hand.ghost.visible = true;
        hand.busy = false;
        if (ck) { meter.count(s.state.cookies.length); const c = s.ov.project(ck.holder.getWorldPosition(new THREE.Vector3())); s.ov.burst(c.x, c.y, 'star', 5, 70); s.ov.pointer?.feel('excited', 0.7); }
        if (ck && s.state.cookies.length === 1) s.say('Cute. Keep going.', 'かわいい。どんどん');
        if (!slots.some((q) => !q.used)) { done = true; }
      } else if (!hand.c && !hand.busy && !s.state.cookies.length) {     // nothing cut yet: the dough is still whole, a cutter comes first
        const c = cutters[0], h = s.hint('pick a cutter first', '先に型をえらぶ', () => c.position.clone().add(new THREE.Vector3(0.01, 0.03, 0)), { circle: 40, life: 2.6 }); void h;
      } else if (!hand.c && !hand.busy && rayHit(s, [v.mesh])) {
        const info = await v.info();
        if (info.volume < 2.4e-5) { s.say('That is the last of it.', 'それで最後'); return; }
        hand.busy = true;
        rerolls++;
        s.say('Squash the scraps together and roll again.', 'まとめて、もう一回のばす');
        s.audio.play('knead', { vol: 0.6 });
        await v.ops([{ op: 'regather', c: [SHALF, 0, SHALF], lump: 0.0022 }]);
        await v.ops([{ op: 'press', c: [SHALF, 0, SHALF], r: 0.05, amt: 0.3, floor: 0 }, { op: 'flour', c: [SHALF, 0.02, SHALF], r: 0.06, amt: 0.2 }]);
        await rollOut(s, { quick: true });
        hand.busy = false;
      }
      if (done) { offDown(); res(); }
    });
    const poll = s.game.engine.add(() => { if (done && !hand.busy) { poll(); offDown(); res(); } });
  });
  meter.remove(); offs.forEach((f) => f()); trayOff(); offWheel(); follow();
  hintCut?.remove();
  if (hand.c) putBack(hand.c);
  s.say(s.state.cookies.length >= 9 ? 'Tray is full. Lovely.' : 'That will do.', s.state.cookies.length >= 9 ? '天板いっぱい' : 'じゅうぶん');
  s.game.profile.stat('cookies_cut', s.state.cookies.length);
  await wait(0.5);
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
  await s.view(k.frame(tc.clone().add(new THREE.Vector3(0, 0.0, 0.01)), { back: 0.2, up: 0.3, fov: 38 }), { duration: 1.3 });
  s.game.engine.focus(0.36, 0.12, 1.4);
  const hh = s.recipe === 'hedgehog';
  if (s.recipe === 'seal') s.say('Cocoa paste. Two sleepy little lines for eyes, a dot for the nose. Tiny.', 'ココアで、ねむい目と鼻。ちいさくね');
  else if (hh) s.say('Ears from the plain dough. Chocolate for eyes and the nose tip.', '耳はプレーン生地、目と鼻はチョコで');
  else s.say('Faces. Make them yours.', '顔をつけて。自由にね');
  // tool spots along the near edge of the tray
  const near = (dx, dz = 0.145) => tray.localToWorld(new THREE.Vector3(dx, 0, dz)).setY(TABLE_Y + 0.0002);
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
    const T = TOOLS[t.mode];
    toolHint = s.hint(T.hint, T.hjp, () => t.obj.getWorldPosition(new THREE.Vector3()).add(new THREE.Vector3(0, 0.03, 0)), { offset: [-60, -36], life: 4.5 });
  };
  tools.forEach(grab);
  if (tools.length) select(tools.find((t) => t.mode === cur.mode) || tools[0]);
  // live preview of the dot size while holding
  const ghost = new THREE.Mesh(new THREE.SphereGeometry(1, 20, 12), new THREE.MeshBasicMaterial({ color: 0xfff6e4, transparent: true, opacity: 0.35, depthWrite: false }));
  ghost.visible = false; ghost.renderOrder = 6;
  k.scene.add(ghost);
  const meshes = () => s.state.cookies.map((c) => c.vol.mesh);
  const cookieOf = (mesh) => s.state.cookies.find((c) => c.vol.mesh === mesh);
  let placed = 0, hold = null, finished = false;
  const ovenOff = k.clickable(tray.parts.Tray || tray, { label: 'to the oven', jp: 'オーブンへ', lift: 0, behind: () => s.state.cookies.map((c) => c.vol.mesh), onClick: () => { if (placed >= 1) finished = true; } });
  const offIn = s.input.on((t, e) => {
    if (t === 'down') {
      const hit = rayHit(s, meshes());
      hold = hit ? { hit, t0: performance.now(), cookie: cookieOf(hit.object), last: toLocal(cookieOf(hit.object).vol, hit.point), drew: 0 } : null;
    }
    if (t === 'up' && hold) {
      const dt = (performance.now() - hold.t0) / 1000;
      if (!hold.drew && cur.mode !== 'skewer') {
        const size = cur.mode === 'chips' ? (hh ? 0.0013 : 0.0021) + Math.min(1, dt / 0.9) * 0.001 : 0.0014 + Math.min(1, dt / 0.9) * 0.0028;
        decorate(hold.cookie, cur.mode, hold.hit, size, face?.color || COCOA_DOUGH, plainColor);
        s.audio.play(cur.mode === 'chips' ? 'chocolate_snap' : cur.mode === 'blush' ? 'cloth' : 'knead', { vol: cur.mode === 'chips' ? 0.2 : 0.25, rate: cur.mode === 'knead' ? 1.8 : 1.5 });
        placed++;
      }
      hold = null; ghost.visible = false;
    }
  });
  const lean = new THREE.Vector3(-0.50, -0.80, -0.42).normalize(), lq = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(1, 0, 0), lean), tip = new THREE.Vector3(); let had = false;
  const live = s.game.engine.add((dts) => {
    if (cur.tool?.mode === 'skewer') {                      // held like a pencil: the point goes where the pointer goes, and lifts off between lines
      const q = rayHit(s, meshes())?.point || s.input.planeHit(UP, new THREE.Vector3(0, tc.y + 0.012, 0));
      if (q) { q.y += s.input.down ? 0 : 0.012; if (!had) tip.copy(skw.position).addScaledVector(lean, 0.075); had = true; tip.lerp(q, 1 - Math.exp(-dts * (s.input.down ? 30 : 16))); skw.quaternion.slerp(lq, 1 - Math.exp(-dts * 12)); skw.position.copy(tip).addScaledVector(_dir.set(1, 0, 0).applyQuaternion(skw.quaternion), -0.075); }
    } else had = false;
    if (!hold || !s.input.down) return;
    const dt = (performance.now() - hold.t0) / 1000;
    const hit = rayHit(s, [hold.cookie.vol.mesh]);
    if (!hit) return;
    const L = toLocal(hold.cookie.vol, hit.point);
    const moved = L.distanceTo(hold.last);
    if (cur.mode === 'skewer' && moved > 0.0012 && !hold.cookie.vol.busy) {
      decorate(hold.cookie, 'skewer', hit, 0, null, null, hold.last);
      hold.last.copy(L); hold.drew++; placed++;
      if (hold.drew % 3 === 1) s.audio.play('paper_bag', { vol: 0.06, rate: 2.2 });
    } else if ((cur.mode === 'face' || cur.mode === 'plain') && moved > 0.0022 && !hold.cookie.vol.busy) {
      decorate(hold.cookie, cur.mode, hit, 0.001, face?.color || COCOA_DOUGH, plainColor);   // a thin rope of dough
      hold.last.copy(L); hold.drew++; placed++;
      ghost.visible = false;
    } else if (!hold.drew && cur.mode !== 'skewer') {
      const size = cur.mode === 'chips' ? (hh ? 0.0013 : 0.0021) + Math.min(1, dt / 0.9) * 0.001 : cur.mode === 'blush' ? 0.0048 : 0.0014 + Math.min(1, dt / 0.9) * 0.0028;
      ghost.visible = true;
      ghost.position.copy(hit.point);
      ghost.scale.set(size, size * (cur.mode === 'blush' ? 0.15 : 0.45), size);
    }
  });
  let nudged = false;
  await new Promise((res) => {
    const poll = s.game.engine.add(() => {
      if (!nudged && placed >= 6) { nudged = true; s.say('When you are happy, click the tray. Oven is hot.', 'できたら天板をクリック。オーブンは温まってる'); }
      if (finished) { poll(); res(); }
    });
  });
  tools.forEach((t) => t.off?.()); ovenOff(); offIn(); live(); if (cur.tool?.mode === 'skewer') lay();
  toolHint?.remove(); ghost.removeFromParent();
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
  const shapes = ['bear', 'cat', 'bunny', 'seal', 'bear', 'heart'];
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
  if (idx <= order.indexOf('decorate')) return;
  const S = CUT_SCALE;
  for (const c of s.state.cookies) {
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

export { SHALF, CHALF, CH, CN, CNY_DOME, COCOA_DOUGH, boardFrame, rayHit, clickOn, TRAY_HOME, makeSheet, traySlots, trayToTable, squash, toLocal, plainOf };
