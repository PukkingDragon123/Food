import * as THREE from 'three';
import { B, loadGLTF } from '../../core/assets.js';
import { DoughVolume } from '../../food/dough.js';
import { arc, tween, wait, ease } from '../motion.js';
import { squash } from '../board.js';
import { yaw, TABLE_Y } from '../kitchen.js';
import { Meter } from '../../ui/qte.js';
import { PanSim } from '../puff.js';

/**
 * The handful of moves the recipes from elsewhere are made of: bring a thing, pound, pull a piece off, roll and pull it into shape, sift, dot, melt, pour.
 * Every one of them also has an instant form (s.skipping), so a later step can be reached with everything before it really made.
 */
export const V3 = THREE.Vector3, Q4 = THREE.Quaternion, UP = new V3(0, 1, 0), clamp = THREE.MathUtils.clamp, lerp = THREE.MathUtils.lerp, rnd = (a, b) => a + Math.random() * (b - a), PI = Math.PI;
export const CHOC = [66, 36, 21], MAT = { choc: 1, icing: 2, powder: 3, caramel: 4 };
const rc = new THREE.Raycaster();
export const hitOn = (s, objs) => { rc.setFromCamera(s.input.ndc, s.game.engine.camera); return rc.intersectObjects(objs, false)[0] || null; };
/** the piece under the pointer, or the one right beside it: nobody should have to aim at dough */
export const nearest = (s, cs, reach = 0.027) => { const q = hitOn(s, cs.map((c) => c.vol.mesh)); if (q) return cs.find((c) => c.vol.mesh === q.object); let best = null, d = reach; for (const c of cs) { const o = c.holder.getWorldPosition(new V3()), p = onPlane(s, o.y + 0.008), l = p ? Math.hypot(p.x - o.x, p.z - o.z) : 9; if (l < d) { d = l; best = c; } } return best; };
export const onPlane = (s, y) => s.input.planeHit(UP, new V3(0, y, 0));
const now = Promise.resolve(), val = (f) => (typeof f === 'function' ? f() : f);
export const T = (s, d, f, e = ease.inOut) => (s.skipping ? (f(1), now) : tween(d, f, e));
export const A = (s, o, to, opt) => { if (!s.skipping) return arc(o, to, opt); const g = val(to); if (g.pos) o.position.copy(g.pos); if (g.quat) o.quaternion.copy(g.quat); o.updateMatrixWorld(true); return now; };
export const W = (s, t) => (s.skipping ? now : wait(t));
export const look = (s, target, o = {}, d = 1.1) => (s.skipping ? now : s.view(s.k.frame(target, { back: 0.26, up: 0.30, fov: 38, ...o }), { duration: d }));
export const say = (s, en, jp = '') => { if (!s.skipping) s.say(en, jp); };
export const snd = (s, n, vol = 0.3, rate = 1, o = {}) => { if (!s.skipping) s.audio.play(n, { vol, rate, ...o }); };
/** s.want: what is being asked for right now, for the robot that plays the game through (tools/autoplay.js) */
export const hint = (s, text, at, o = {}) => { if (s.skipping) return { remove() {} }; s.want = { t: text, at, ph: s.phase }; return s.hint(text, '', at, o); };
export const gest = (s, kind, at, size = 44) => { if (s.skipping) return { remove() {} }; s.want = { ...(s.want?.ph === s.phase ? s.want : {}), g: kind, at, ph: s.phase }; return s.ov.gesture(kind, { anchor: at, size }); };
export const ask = async (s, o, text, lift = 0.07) => { if (s.skipping) return; const h = hint(s, text, () => o.getWorldPosition(new V3()).add(new V3(0, lift, 0)), { circle: 40 }); await s.click(o, text, ''); h.remove(); };
export const loop = (s, n) => (s.skipping ? { set() {}, stop() {}, setRate() {} } : s.audio.loop(n, { vol: 0, bus: 'sfx', fadeIn: 0.05 }));
export const beads = (s, n, icon = 'dish_seal') => (s.skipping ? { count() {}, bump() {}, remove() {} } : new Meter(s.ov, { icon, beads: n }));
/** the middle of the board you work on */
export const mid = (s, x = 0, z = 0, y = 0) => { const b = s.k.p.Board; b.updateWorldMatrix(true, true); const q = new THREE.Box3().setFromObject(b.body), c = q.getCenter(new V3()); return new V3(c.x + x, q.max.y + y, c.z + z); };
/** each frame until fn says it is done */
export const until = (s, fn) => new Promise((res) => { const off = s.game.engine.add((dt) => { if (fn(dt)) { off(); res(); } }); });

// ------------------------------------------------------------------ the things
let kitting = null;
export const moreKit = (kit) => (kitting ||= loadGLTF('/assets/models/more.glb').then((g) => {
  g.scene.updateMatrixWorld(true);
  g.scene.traverse((o) => { if (!o.isMesh) return; o.castShadow = o.receiveShadow = true; const m = o.material; m.envMapIntensity = 0.85; if (m.map) { m.map.anisotropy = 8; } if (m.name === 'Glass') { o.castShadow = false; o.material = new THREE.MeshPhysicalMaterial({ color: 0xffffff, roughness: 0.04, transparent: true, opacity: 0.17, depthWrite: false, envMapIntensity: 1.8, side: THREE.DoubleSide }); o.renderOrder = 4; } });
  return g;
})).then((g) => { for (const o of [...g.scene.children]) if (o.name.startsWith('Prop_')) { o.userData.noHand = true; kit.src[o.name.slice(5)] = o; } return kit; });
/** a tool from the counter, and back to where it was */
export async function bring(s, name, pos, deg = 0, o = {}) { const t = typeof name === 'string' ? s.k.p[name] : name; t.visible = true; t.userData.was ||= { pos: t.position.clone(), quat: t.quaternion.clone() }; await A(s, t, { pos, quat: o.quat || yaw(deg) }, { dur: 0.9, height: 0.16, squash: 0.03, ...o }); s.k.scene.attach(t); snd(s, o.sound || 'wood_tap', 0.3, o.rate || 1); return t; }
export async function away(s, name) { const t = typeof name === 'string' ? s.k.p[name] : name, w = t.userData.was; if (!w) return; s.k.scene.attach(t); await A(s, t, w, { dur: 0.9, height: 0.16, squash: 0.02 }); }

/** a piece of food of its own: grid of n voxels, standing at the origin of its holder */
export async function piece(s, n, h, parts, o = {}) {
  const vol = new DoughVolume(n, h), holder = new THREE.Group(); holder.add(vol.group); vol.group.position.set(-(n[0] - 1) * h / 2, 0, -(n[2] - 1) * h / 2); s.k.scene.add(holder);
  const c = { vol, holder, shape: o.shape || s.recipe, n, h, o: [(n[0] - 1) * h / 2, 0, (n[2] - 1) * h / 2], decor: [], extra: [], ...o.more }; skinOf(vol, o.look); await vol.create([{ op: 'clear' }, form(c, parts, o)]); return c;
}
/** parts are written about the middle of the piece's foot; the grid wants them from its corner */
export const form = (c, parts, o = {}) => ({ op: 'form', parts: parts.map((p) => ({ ...p, c: add(p.c, c.o), ...(p.b ? { b: add(p.b, c.o) } : {}) })), floor: 0.0003, t: 1, ...o, ...(o.vein ? { vein: { ...o.vein, c: add(o.vein.c || [0, 0, 0], c.o) } } : {}), shape: undefined, look: undefined, more: undefined });
const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
export const skinOf = (vol, set = {}) => { const m = vol.material, u = m.userData.uniforms; for (const [k, v] of Object.entries({ uSpecks: 0, uGrain: 0.15, uWet: 0.25, uCrack: 0, ...set })) if (u[k]) u[k].value = v; else if (k in m) m[k] = v; };
export const topOf = (c) => { c.vol.mesh.updateWorldMatrix(true, false); return c.holder.localToWorld(new V3(0, c.vol.mesh.geometry.boundingBox?.max.y || 0.02, 0)); };

// ------------------------------------------------------------------ pounding
/** The mallet hangs over the mortar; every press is a blow. Steady blows do more. hit(k, good) after each, k 0..1. */
export async function pound(s, { usu, top, hits = 10, hit, text = 'bring it down · keep a rhythm' }) {
  if (s.skipping) { for (let i = 1; i <= hits; i++) if (i === hits) await hit(1, true); return; }
  s.game.hands?.use?.('off'); const kine = s.k.p.Kine, K = kine.tags, piv = usu.position.clone().add(new V3(K.reach + 0.004, 0, 0)), h = hint(s, text, () => usu.position.clone().add(new V3(0.02, 0.20, 0)), { offset: [60, -40] }), m = beads(s, hits); kine.userData.was ||= { pos: kine.position.clone(), quat: kine.quaternion.clone() };
  const q = (a) => new Q4().setFromAxisAngle(new V3(0, 0, 1), -a), at = () => piv.clone().setY(usu.position.y + top() + K.face); let a = 0.95, v = 0, last = -9, t = 0, k = 0, n = 0, busy = false;
  await A(s, kine, () => ({ pos: at().add(new V3(0, 0.02, 0)), quat: q(a) }), { dur: 1, height: 0.12, squash: 0 }); s.k.scene.attach(kine); let down = false; const off = s.input.on((e) => { if (e === 'down') down = true; });
  await until(s, (dt) => {
    t += dt; if (down && !busy) { down = false; busy = true; h.remove(); const gap = t - last, good = last < 0 || (gap > 0.42 && gap < 1.5); last = t; n++;
      (async () => { const a0 = a; await tween(0.085, (e) => { a = lerp(a0, -0.03, e); }, ease.in); s.audio.play('wood_tap', { vol: 0.75, rate: rnd(0.62, 0.72) }); s.audio.play('squelch', { vol: 0.22, rate: rnd(0.8, 1.05) }); s.rig.shake(0.004); squash(usu, 0.03, 0.3); k = Math.min(1, k + (good ? 1.18 : 0.72) / hits); m.count(Math.round(k * hits)); const w = hit(k, good); if (good) s.ov.pointer?.feel?.('excited', 0.4); await tween(0.16, (e) => { a = lerp(-0.03, 0.06, e); }, ease.out); await tween(0.30, (e) => { a = lerp(0.06, 0.95, e); }, ease.inOut); await w; busy = false; down = false; })(); }
    if (!busy) { v += ((0.95 + 0.03 * Math.sin(t * 2.2)) - a) * dt * 30; v *= Math.exp(-dt * 8); a += v * dt; }
    kine.position.copy(at()).add(new V3(0, clamp(a, 0, 1) * 0.018, 0)); kine.quaternion.copy(q(a)); return k >= 0.999 && !busy;
  });
  off(); h.remove(); m.remove(); void n; await away(s, kine);
}

// ------------------------------------------------------------------ pulling pieces off
/** n times: take hold of the lump, pull, and a piece comes away. make(i) -> piece; spot(i) -> where it is set down. lump: {o: what you grab, c: () => middle, less(k)} */
export async function tear(s, { lump, n, make, spot, text = 'pull a piece off', quatOf = (i) => yaw(i * 37 - 30), onto = null }) {
  s.game.hands?.use?.('off'); const cs = [], h = s.skipping ? null : hint(s, text, () => lump.c().add(new V3(0.02, 0.04, 0)), { offset: [70, -56] }), g = gest(s, 'drag-right', () => lump.c().add(new V3(0.03, 0.02, 0)), 50), m = beads(s, n); let fly = now;
  for (let i = 0; i < n; i++) {
    const c = await make(i); cs.push(c); c.holder.visible = false; if (s.skipping) lump.less?.((i + 1) / n);
    if (s.skipping) { c.holder.visible = true; await A(s, c.holder, { pos: spot(i), quat: quatOf(i) }); onto?.attach(c.holder); continue; }
    await new Promise((res) => {
      let held = false, a = 0; const y = lump.c().y + 0.012, H = c.holder; const off = s.input.on((e) => { if (e === 'down' && (hitOn(s, [].concat(lump.o)) || (onPlane(s, lump.c().y)?.distanceTo(lump.c()) ?? 1) < 0.026)) { held = true; lump.less?.((i + 1) / n); H.visible = true; H.position.copy(lump.c()); snd(s, 'squeeze', 0.3, 1.1); } if (e === 'up' && held && a < 1) { held = false; H.visible = false; lump.less?.(i / n); } });
      const o2 = s.game.engine.add((dt) => { if (!held) return; const p = onPlane(s, y), C = lump.c(); if (!p) return; const d = p.sub(C).setY(0), l = d.length(); a = clamp(l / 0.062, 0, 1); const k = Math.min(l, 0.085); d.setLength(Math.max(k, 1e-4)); H.position.lerp(C.clone().add(d).setY(y + 0.018 * a), 1 - Math.exp(-dt * 16)); const st = 1 + 0.35 * Math.sin(a * PI); H.scale.set(st, 1 / Math.sqrt(st), 1 / Math.sqrt(st)).multiplyScalar(0.55 + 0.45 * a); H.rotation.set(0, -Math.atan2(d.z, d.x), 0);
        if (a >= 1) { off(); o2(); H.scale.setScalar(1); res(); } });
    });
    h?.remove(); g.remove(); snd(s, 'pop', 0.3, 0.8 + i * 0.07); snd(s, 'squelch', 0.18, 1.3); squash(c.holder, 0.2, 0.5); m.count(i + 1); fly = A(s, c.holder, { pos: spot(i), quat: quatOf(i) }, { dur: 0.6, height: 0.05, squash: 0.16, onLand: () => snd(s, 'knead', 0.2, 1.4) }).then(() => onto?.attach(c.holder)); if (i === n - 1 || lump.wait) await fly;
  }
  m.remove(); s.game.hands?.use?.(null); return cs;
}

// ------------------------------------------------------------------ shaping
/** kind: rub (round and round on it) | pull (away from you) | push (hold it down). shape(c, k) -> op; done(c). Each in turn, in any order. */
export async function work(s, cs, { kind = 'rub', text, shape, done, sound = 'knead', rate = 1.5, len = 1, icon }) {
  const doneOf = new Set(); if (s.skipping) { for (const c of cs) { const o = shape(c, 1); if (o) await c.vol.ops([o].flat()); done?.(c, 1); } return; }
  s.game.hands?.use?.('off'); const at = () => topOf(cs.find((c) => !doneOf.has(c)) || cs[0]).add(new V3(0, 0.006, 0)); let h = hint(s, text, at, { offset: [78, -54] }), g = gest(s, { rub: 'circle', pull: 'drag-up', push: 'tap' }[kind], at, 38); const m = beads(s, cs.length, icon); let cur = null, last = null; const lp = loop(s, 'knead_loop');
  const end = async (c) => { cur = null; doneOf.add(c); c.busy = true; while (c.vol.busy) await wait(0.02); const o = shape(c, 1); if (o) await c.vol.ops([o].flat()); squash(c.holder, 0.16, 0.5); snd(s, 'pop', 0.22, rnd(0.9, 1.1)); m.count(doneOf.size); c.busy = false; done?.(c, doneOf.size); };
  const off = s.input.on((e) => { if (e === 'down') { cur = nearest(s, cs.filter((c) => !doneOf.has(c))); if (cur) { cur.k ||= 0; cur.sent ||= 0; last = { x: s.input.px.x, y: s.input.px.y, y0: s.input.px.y, k0: cur.k }; h?.remove(); g?.remove(); h = g = null; snd(s, sound, 0.25, rate); } } if (e === 'up') cur = null; });
  await until(s, (dt) => {
    const c = cur; lp.set(c ? 0.25 : 0, 0.08); if (c) {
      const dx = s.input.px.x - last.x, dy = s.input.px.y - last.y, d = Math.hypot(dx, dy); last.x = s.input.px.x; last.y = s.input.px.y;
      if (kind === 'rub') { c.k += d / (innerHeight * 2.0 * len); c.holder.rotation.y += (dx - dy) * 0.006; const w = Math.min(1, d / 14); c.holder.scale.set(1 + 0.03 * w, 1 - 0.05 * w, 1 - 0.02 * w); } else if (kind === 'pull') c.k = Math.max(c.k, clamp(last.k0 + (last.y0 - s.input.px.y) / (innerHeight * 0.17 * len), 0, 1)); else { c.k += dt / (0.9 * len); c.holder.scale.set(1 + 0.04 * c.k, 1 - 0.10 * Math.sin(c.k * PI), 1 + 0.04 * c.k); }
      if (!c.vol.busy && c.k - c.sent > 0.09 && c.k < 1) { c.sent = c.k; const o = shape(c, c.k); if (o) c.vol.ops([o].flat()); } if (c.k >= 1) { c.holder.scale.setScalar(1); end(c); }
    }
    for (const q of cs) if (q !== c && !q.busy) q.holder.scale.lerp(new V3(1, 1, 1), 1 - Math.exp(-dt * 10)); return doneOf.size === cs.length && cs.every((q) => !q.busy);
  });
  off(); lp.stop(0.2); m.remove(); h?.remove(); g?.remove();
}

// ------------------------------------------------------------------ powder
class Fall {
  constructor(scene, color, size = 0.0011) { const n = this.n = 420, g = new THREE.BufferGeometry(); this.p = new Float32Array(n * 3).fill(-9); this.v = new Float32Array(n * 3); this.l = new Float32Array(n); g.setAttribute('position', new THREE.BufferAttribute(this.p, 3)); this.o = new THREE.Points(g, new THREE.PointsMaterial({ color: new THREE.Color().setRGB(...color.map((c) => c / 255), THREE.SRGBColorSpace), size, sizeAttenuation: true, transparent: true, opacity: 0.9 })); this.o.frustumCulled = false; this.i = 0; scene.add(this.o); }
  add(q, r) { const i = this.i = (this.i + 1) % this.n, a = Math.random() * 6.283, d = Math.sqrt(Math.random()) * r; this.p.set([q.x + Math.cos(a) * d, q.y, q.z + Math.sin(a) * d], i * 3); this.v.set([rnd(-0.01, 0.01), rnd(-0.12, 0), rnd(-0.01, 0.01)], i * 3); this.l[i] = 1; }
  step(dt, floor) { for (let i = 0; i < this.n; i++) { if (this.l[i] <= 0) continue; const j = i * 3; this.v[j + 1] = Math.max(this.v[j + 1] - 3.2 * dt, -0.42); for (let k = 0; k < 3; k++) this.p[j + k] += this.v[j + k] * dt; if (this.p[j + 1] < floor) { this.l[i] = 0; this.p[j + 1] = -9; } } this.o.geometry.attributes.position.needsUpdate = true; }
  drop() { this.o.removeFromParent(); this.o.geometry.dispose(); }
}
/** The strainer goes where you point; hold and it rains. Every piece wants `need` of it; the board keeps what misses. */
export async function sift(s, cs, { tin, color, need = 1, r = 0.017, fur = 0, text = 'hold and shake', y = 0.072, floor = null, extra = null }) {
  const ops = (c, p, amt) => ({ op: 'sift', c: [p.x, 0, p.z], r, color, amt, fur, seed: rnd(0, 50) }); if (s.skipping) { for (const c of cs) await c.vol.ops([0, 1, 2, 3, 4, 5, 6].map((i) => { const a = i * 1.05, q = i ? 0.0165 : 0; return ops(c, { x: c.o[0] + Math.cos(a) * q, z: c.o[2] + Math.sin(a) * q }, 0.55); })); return; }
  const k = s.k, sv = k.p.Sieve, pw = sv.parts.Sieve_Powder, C = new THREE.Box3(); for (const c of cs) C.expandByPoint(c.holder.getWorldPosition(new V3())); const ctr = C.getCenter(new V3()), F0 = floor ?? ctr.y; if (pw) { pw.material = pw.material.clone(); pw.material.map = null; pw.material.color.setRGB(...color.map((c) => c / 255), THREE.SRGBColorSpace); pw.visible = false; }
  if (tin) { await ask(s, k.p[tin], { MatchaTin: 'matcha', GoldTin: 'gold sand', Cocoa: 'cocoa', SquashTin: 'kabocha' }[tin] || tin); snd(s, 'cardboard', 0.3, 1.5); }
  await bring(s, sv, ctr.clone().add(new V3(0.03, y, 0.02)), 0, { sound: 'ceramic_clink', rate: 1.8 }); if (pw) { pw.visible = true; pw.scale.setScalar(0.2); T(s, 0.4, (e) => pw.scale.setScalar(0.2 + 0.8 * e)); snd(s, 'pour_sugar', 0.3, 1.2); }
  const fall = new Fall(k.scene, color), h = hint(s, text, () => ctr.clone().add(new V3(0.06, 0.03, 0)), { offset: [70, -30] }), lp = loop(s, 'pour_sugar'), got = new Map(cs.map((c) => [c, 0])), m = beads(s, cs.length); let acc = 0, t = 0, sh = 0;
  await until(s, (dt) => {
    t += dt; const on = s.input.down, p = onPlane(s, F0 + 0.02); if (p) { p.x = clamp(p.x, ctr.x - 0.14, ctr.x + 0.14); p.z = clamp(p.z, ctr.z - 0.12, ctr.z + 0.12); sh += ((on ? 1 : 0) - sh) * (1 - Math.exp(-dt * 12)); sv.position.lerp(new V3(p.x + Math.sin(t * 46) * 0.0016 * sh, F0 + y, p.z), 1 - Math.exp(-dt * 16)); sv.rotation.set(0, -0.35, Math.sin(t * 46) * 0.05 * sh); }
    lp.set(sh * 0.22, 0.05); if (on) { h.remove(); acc += dt; for (let i = 0; i < 5; i++) fall.add(sv.position.clone().add(new V3(0, -0.018, 0)), r * 0.85); } fall.step(dt, F0 + 0.002);
    if (on && acc > 0.07) { acc = 0; for (const c of cs) { const L = c.vol.toLocal(sv.position.clone()); if (Math.hypot(L.x - c.o[0], L.z - c.o[2]) > r + c.o[0] * 0.8 || c.vol.busy) continue; c.vol.ops([ops(c, L, 0.26)]); const g0 = got.get(c), g1 = g0 + 0.10; got.set(c, g1); if (g0 < need && g1 >= need) { snd(s, 'page_turn', 0.15, 1.8); squash(c.holder, 0.06, 0.3); } } extra?.(sv.position, r); m.count([...got.values()].filter((g) => g >= need).length); }
    return !on && [...got.values()].every((g) => g >= need);
  });
  lp.stop(0.1); h.remove(); m.remove(); await wait(0.25); fall.drop(); if (pw) pw.visible = false; await away(s, sv);
}

// ------------------------------------------------------------------ dots
/** One press, one dot, wherever it lands. put(c, L, n) -> ops in the piece's own grid. Enough on every piece and it is done. */
export async function dots(s, cs, { each, put, text, auto, icon, sound = ['pop', 1.6], free = true }) {
  if (s.skipping) { for (const c of cs) for (let i = 0; i < each; i++) { const q = auto(c, i); if (q) await c.vol.ops([put(c, q, i)].flat()); } return; }
  const n = new Map(cs.map((c) => [c, 0])), at = () => { const c = cs.find((q) => n.get(q) < each) || cs[0]; if (free) return topOf(c).add(new V3(0, -0.006, 0.004)); const q = auto(c, Math.min(each - 1, n.get(c))); return c.vol.toWorld(new V3(q[0], q[1], q[2])); }, m = beads(s, each * cs.length, icon);      // the dot lies on the thing itself: pressing it works
  let h = hint(s, text, at, { offset: [70, -50] }), g = gest(s, 'tap', at, 34), all = 0;
  const off = s.input.on((e) => { if (e !== 'down') return; const q = hitOn(s, cs.map((c) => c.vol.mesh)); if (!q) return; const c = cs.find((x) => x.vol.mesh === q.object), i = n.get(c); if (i >= each + (free ? 6 : 0)) return; n.set(c, i + 1); h?.remove(); g?.remove(); h = g = null; const P = c.vol.toLocal(q.point), N = q.face ? q.face.normal.clone() : UP; c.vol.ops([put(c, free ? [P.x, P.y, P.z] : auto(c, i), i, N)].flat()); snd(s, sound[0], 0.2, sound[1] * rnd(0.92, 1.1)); squash(c.holder, 0.05, 0.3); all++; m.count(Math.min(all, each * cs.length)); });
  await until(s, () => !s.input.down && [...n.values()].every((v) => v >= each) && cs.every((c) => !c.vol.busy)); off(); m.remove(); h?.remove(); g?.remove(); await wait(0.3);
}

// ------------------------------------------------------------------ the stove
/** The little pan on the ring, something in it, a flame under it. */
export class Pot {
  constructor(s) { this.s = s; this.sim = s.panSim ||= new PanSim(s); this.sim.temp = 0; this.pan = s.k.p.Pan; this.pan.visible = true; this.col = new THREE.Color(1, 1, 1); }
  get c() { return this.pan.getWorldPosition(new V3()).add(new V3(0.012, 0.02, 0)); }
  /** the pan comes over to the board, where everything stands that goes into it */
  async toTable(x = 0.005, z = -0.005) { const { s, pan } = this; if (s.skipping) return; if (!this.was) { pan.updateWorldMatrix(true, true); const foot = new THREE.Box3().setFromObject(pan.body || pan).min.y; this.was = { pos: pan.getWorldPosition(new V3()), quat: pan.getWorldQuaternion(new Q4()), parent: pan.parent }; this.foot = this.was.pos.y - foot; } const at = mid(s, x, z, this.foot + 0.0005), C = at.clone().add(new V3(0.02, 0.015, 0)); s.view(s.k.frame(C, { back: 0.37, up: 0.40, fov: 40 }), { duration: 1.3 }); await A(s, pan, { pos: at, quat: this.was.quat }, { dur: 1.15, height: 0.16, squash: 0 }); s.k.scene.attach(pan); snd(s, 'wood_tap', 0.35, 0.7); await W(s, 0.2); }
  /** and back onto its burner: when you say so, or by itself */
  async toStove(text = 'onto the stove') { const { s, pan, was } = this; if (s.skipping || !was) return; if (text) { await ask(s, pan, text); this.view(1.5, was.pos); } await A(s, pan, { pos: was.pos, quat: was.quat }, { dur: 1.25, height: 0.18, squash: 0 }); was.parent.attach(pan); snd(s, 'clang', 0.10, 1.5); this.was = null; }
  async view(d = 1.3, at = null) { const s = this.s; if (s.skipping) return; await s.view(s.k.frame((at ? at.clone().add(new V3(0.012, 0.02, 0)) : this.c).add(new V3(0.03, 0.015, 0)), { back: 0.33, up: 0.34, fov: 36 }), { duration: d }); }
  /** what is in it: millilitres, colour (0..255), how clear 0..1 */
  set(ml, rgb, clear = 0) { const m = this.sim; m.setMl(ml); m.liqMat.color.setRGB(...rgb.map((c) => c / 255), THREE.SRGBColorSpace); m.liqMat.transmission = clear; m.u.uCalm.value = clamp(1.25 - 1.3 * clear, 0, 1); m.liqMat.roughness = lerp(0.16, 0.04, clear); m.bubMat.color.copy(m.liqMat.color); m.bubMat.transmission = clear; }
  async fire(on = true) { const { s, sim } = this; if (!on) { sim.setFlame(false); this.gas?.stop(0.3); this.boil?.stop(0.4); this.tick?.(); const kn = s.game.apartment.nodes.Stove_Knob1; if (this.k0 != null) kn.rotation.z = this.k0; snd(s, 'knob', 0.3); return; } const kn = s.game.apartment.nodes.Stove_Knob1; this.k0 = kn.rotation.z; if (s.skipping) return; await ask(s, kn, 'the knob', 0.02); await tween(0.3, (e) => { kn.rotation.z = this.k0 - e * 1.4; }, ease.out); snd(s, 'knob', 0.4); snd(s, 'lighter_click', 0.5, 1, { delay: 0.1 }); sim.setFlame(true); this.cap ??= 1; this.gas = s.audio.loop('gas_burner', { vol: 0.24, bus: 'sfx', fadeIn: 0.3 }); this.boil = s.audio.loop('boil', { vol: 0, bus: 'sfx', fadeIn: 0.1 }); this.tick = s.game.engine.add(() => { sim.temp = Math.min(sim.temp, this.cap); this.boil.set(Math.max(0, sim.temp - 0.3) * 0.55, 0.1); }); }
  /** go round in it with a spoon until it has become what it should: on(k) */
  async stir(text, on, { dur = 5, tool = 'Spoon' } = {}) { const { s } = this; if (s.skipping) { on(1); return; } if (!this.was) s.game.hands?.use?.(null);      // at the stove a hand holds the spoon; at the table the arm would lie across the food
    const sp = s.k.p[tool] || s.k.p.Spatula, h = hint(s, text, () => this.c.add(new V3(0.07, 0.04, 0)), { offset: [40, -30] }), g = gest(s, 'circle', () => this.c, 46), lp = loop(s, 'spoon_stir'); sp.userData.was ||= { pos: sp.position.clone(), quat: sp.quaternion.clone() }; const box = new THREE.Box3().setFromObject(sp.body), sz = box.getSize(new V3()), long = Math.max(sz.x, sz.y, sz.z), ax = sz.x >= long * 0.99 ? new V3(1, 0, 0) : sz.z >= long * 0.99 ? new V3(0, 0, 1) : UP.clone(); void ax;
    const yLiq = () => this.pan.localToWorld(new V3(0, this.sim.level || 0.01, 0)).y; let k = 0, a = 0, r = 0, px = null, sent = 0; const tip = this.c; await until(s, (dt) => { const p = onPlane(s, yLiq()), C = this.c, d = p ? p.sub(C).setY(0) : new V3(); if (d.length() > 0.040) d.setLength(0.040); tip.lerp(C.clone().add(d).setY(yLiq() + (s.input.down ? 0.001 : 0.02)), 1 - Math.exp(-dt * 14)); const sx = s.input.px, v = px ? Math.hypot(sx.x - px.x, sx.y - px.y) : 0; px = { x: sx.x, y: sx.y }; const w = s.input.down ? clamp(v / (innerHeight * 0.012), 0, 1.3) : 0; r += (w - r) * (1 - Math.exp(-dt * 8)); k = Math.min(1, k + dt * r / dur); a += r * dt * 5; if (w > 0.2) { h.remove(); g.remove(); } lp.set(Math.min(0.4, r * 0.4), 0.06); this.spoonAt(sp, tip, a); if (k - sent > 0.01 || k >= 1) { sent = k; on(k); } return k >= 1; }); h.remove(); g.remove(); lp.stop(0.2); await away(s, sp); s.game.hands?.use?.('off'); }
  /** bowl of the spoon at the tip, handle leaning to the right and towards you */
  spoonAt(sp, tip, a) { const st = sp.userData.stand ||= (() => { const b = new THREE.Box3(), inv = sp.matrixWorld.clone().invert(); sp.body.traverse((o) => { if (o.isMesh) { o.geometry.computeBoundingBox(); b.union(o.geometry.boundingBox.clone().applyMatrix4(o.matrixWorld).applyMatrix4(inv)); } }); const z = b.getSize(new V3()), ax = z.x > z.z ? 'x' : 'z', T = sp.tags; if (typeof T.tip === 'number') { const at = (v) => new V3(ax === 'x' ? v : 0, 0, ax === 'z' ? v : 0); return { ax, t: at(T.tip * 0.75), d: at(Math.sign(T.end - T.tip)) }; } return { ax, t: new V3(ax === 'x' ? b.min.x + 0.008 : (b.min.x + b.max.x) / 2, 0, ax === 'z' ? b.min.z + 0.008 : (b.min.z + b.max.z) / 2), d: new V3(ax === 'x' ? 1 : 0, 0, ax === 'z' ? 1 : 0) }; })(); const dir = new V3(0.50 + 0.10 * Math.sin(a), 0.78, 0.36 + 0.10 * Math.cos(a)).normalize(), q = new Q4().setFromUnitVectors(st.d, dir); sp.quaternion.copy(q); sp.position.copy(tip).sub(st.t.clone().applyQuaternion(q)); }
  hide() { this.sim.liq.visible = false; this.sim.ml = 0; }
}
/** something small tips over the pan: a tin, a jar, a packet. on(k) while it runs out */
export async function tip(s, name, over, on, { dur = 1.1, ang = 1.9, sound = 'pour_sugar', rgb = null, h = 0.085, text } = {}) {
  const o = s.k.p[name]; if (s.skipping) { on(1); return; } if (text) await ask(s, o, text); const was = { pos: o.position.clone(), quat: o.quaternion.clone() }, H = o.tags.spout ? o.tags.spout[1] : new THREE.Box3().setFromObject(o.body).getSize(new V3()).y, q = (a) => new Q4().setFromAxisAngle(new V3(0, 0, 1), a), pose = (a) => ({ pos: over.clone().add(new V3(0, h, 0)).sub(new V3(0, H, 0).applyQuaternion(q(a))), quat: q(a) });
  await arc(o, pose(0.5), { dur: 0.9, height: 0.14, squash: 0 }); const fall = rgb && new Fall(s.k.scene, rgb, 0.0014), lp = loop(s, sound); const off = fall && s.game.engine.add((dt) => { fall.step(dt, over.y); }); await tween(0.3, (e) => { const p = pose(lerp(0.5, ang, e)); o.position.copy(p.pos); o.quaternion.copy(p.quat); }); lp.set(0.4, 0.05); snd(s, sound, 0.35);
  await tween(dur, (e) => { on(e); if (fall) for (let i = 0; i < 4; i++) fall.add(over.clone().add(new V3(0, h * 0.95, 0)), 0.006); const p = pose(ang + 0.06 * Math.sin(e * 40)); o.position.copy(p.pos); o.quaternion.copy(p.quat); }, ease.linear); lp.stop(0.15); await arc(o, was, { dur: 0.9, height: 0.12, squash: 0.03 }); off?.(); fall?.drop();
}
/** hours go by behind the fridge door */
export async function cold(s, hs, { text = 'to the fridge', line = 'Cold does the rest. Three hours.', cap = 'Three hours later', hours = 3, then } = {}) {
  if (s.skipping) { then?.(); return; } const k = s.k, apt = s.game.apartment, off = [], _s = new V3(); say(s, line); const h = hint(s, text, () => hs[0].getWorldPosition(new V3()).add(new V3(0, 0.06, 0)), { circle: 40 }); await new Promise((res) => { const offs = hs.map((o) => k.clickable(o, { label: text, jp: '', lift: 0, onClick: () => { offs.forEach((f) => f()); res(); } })); }); h.remove();
  const back = hs.map((o) => ({ pos: o.getWorldPosition(new V3()), quat: o.getWorldQuaternion(new Q4()) })); await s.station('fridge', { duration: 1.4 }); apt.hinges.Fridge_Door.toggle(true); snd(s, 'fridge_open', 0.5); await s.station('fridgeIn', { duration: 1.0 });
  { const box = new THREE.Box3(), q = new THREE.Box3(), mine = new Set(hs); box.setFromObject(hs[0]).getSize(_s); const c = B(2.52 + 0.0525 * Math.min(2, hs.length - 1), 2.84 + (hs.length > 3 ? 0.035 : 0), 0.556), w = [_s.x / 2 + 0.0525 * Math.min(2, hs.length - 1), _s.z / 2 + (hs.length > 3 ? 0.035 : 0)]; for (const o of Object.values(k.p)) if (o?.isObject3D && o.visible && !mine.has(o)) { q.setFromObject(o); if (q.min.y > c.y - 0.05 && q.min.y < c.y + 0.08 && q.min.x < c.x + w[0] && q.max.x > c.x - w[0] && q.min.z < c.z + w[1] && q.max.z > c.z - w[1]) { o.visible = false; off.push(o); } } }      // whatever lies there makes room
  for (let i = 0; i < hs.length; i++) { await arc(hs[i], { pos: B(2.52 + (i % 3) * 0.105, 2.84 + (i > 2 ? 0.07 : 0), 0.556), quat: yaw(i * 9) }, { dur: 0.6, height: 0.08, squash: 0.03 }); k.scene.attach(hs[i]); snd(s, 'plate_set', 0.25, 1.5); } await wait(0.2); apt.hinges.Fridge_Door.toggle(false); snd(s, 'fridge_close', 0.5); await wait(0.4); s.ov.caption(cap, '', 2.6); const t0 = apt.clockOffset || 0; snd(s, 'clock_tick', 0.3); await tween(2.2, (e) => { apt.clockOffset = t0 + e * hours * 3600e3; }); then?.();
  apt.hinges.Fridge_Door.toggle(true); snd(s, 'fridge_open', 0.5); await wait(0.5); await Promise.all(hs.map((o, i) => wait(i * 0.12).then(() => arc(o, back[i], { dur: 0.9, height: 0.12, squash: 0.03 })).then(() => k.scene.attach(o)))); apt.hinges.Fridge_Door.toggle(false); snd(s, 'fridge_close', 0.4);
  for (const o of off) o.visible = true;
}

/** The pan leaves the ring and leans over something; hold and it runs. fill(k-per-second amount, place) says how full it all is, 0..1 */
export async function pourPan(s, { at, rgb, r0 = 0.005, text, fill, height = 0.075, hintAt, span = [0, 0] }) {
  s.game.hands?.use?.('off'); const pan = s.k.p.Pan, { batterStream, batterTongue } = await import('../lemon.js'), home = { pos: pan.position.clone(), quat: pan.quaternion.clone(), parent: pan.parent }, st = batterStream(rgb, r0), tg = batterTongue(s, rgb), base = pan.getWorldQuaternion(new Q4()); st.visible = false; s.k.scene.add(st); void base;
  const spot = at.clone(), q = (a) => yaw(20).multiply(new Q4().setFromAxisAngle(new V3(0, 0, 1), a)), lip = new V3(-0.084, 0.036, 0), pose = (a) => { const w = q(a); return { pos: spot.clone().add(new V3(0, height, 0)).sub(lip.clone().applyQuaternion(w)), quat: w }; }; await arc(pan, pose(0.25), { dur: 1.1, height: 0.14, squash: 0 }); s.k.scene.attach(pan);
  const h = hint(s, text || 'hold to pour', hintAt || (() => at.clone().add(new V3(0.03, 0.05, 0))), { offset: [64, -20] }), lp = loop(s, 'spoon_stir'), m = new Meter(s.ov, { icon: 'dish_seal' }); let run = 0, a = 0.25, k = 0;
  await until(s, (dt) => { const p = onPlane(s, at.y); if (p) spot.lerp(new V3(clamp(p.x, at.x - span[0], at.x + span[0]), at.y, clamp(p.z, at.z - span[1], at.z + span[1])), 1 - Math.exp(-dt * 8)); const on = s.input.down && k < 1; if (on) h.remove(); run += ((on ? 1 : 0) - run) * (1 - Math.exp(-dt * 9)); a += ((on ? 0.72 + 0.5 * k : 0.28) - a) * (1 - Math.exp(-dt * 5)); const o = pose(a); pan.position.copy(o.pos); pan.quaternion.copy(o.quat); lp.set(run * 0.35, 0.05); const r = tg.reach(s.input.down ? 1 : 0.2, dt); st.visible = run > 0.05 && r > 0.5; if (st.visible) { const w = pan.localToWorld(lip.clone()); k = fill(dt * run, w); m.set(k); st.position.copy(w); st.scale.set(run, Math.max(0.005, w.y - (st.userData.floor ?? at.y)), run); st.userData.u.uT.value += dt; } return k >= 1 && run < 0.05; });
  lp.stop(0.2); m.remove(); tg.remove(); st.removeFromParent(); h.remove(); await arc(pan, { pos: home.pos.clone().applyMatrix4(home.parent.matrixWorld), quat: home.quat }, { dur: 1, height: 0.14, squash: 0.02 }); home.parent.attach(pan);
}
/** small things that follow the pointer through the air one after another, and settle where you click. place(thing, hit, yaw) -> {pos, quat, piece, done?} or null */
export async function flock(s, things, targets, place, { text, y = 0.016, nose = 0, bob = 0.0022, sound = ['squeeze', 2.2] }) {
  let i = 0, air = null, t = 0, yw = 0, busy = 0; const away0 = things.map((o) => o.position.clone()), h = hint(s, text, () => targets[0].getWorldPosition(new V3()).add(new V3(0.02, 0.04, 0)), { offset: [70, -40] }), m = new Meter(s.ov, { icon: 'dish_honey', beads: things.length }), vel = new V3(), C = new THREE.Box3(); for (const o of targets) C.expandByObject(o); const F = C.max.y; air = things[0];
  const off = s.input.on((e) => { if (e !== 'down' || !air) return; const q = hitOn(s, targets); if (!q) return; const o = air, g = place(o, q, yw, i); if (!g) return; h.remove(); air = null; busy++; arc(o, { pos: g.pos, quat: g.quat }, { dur: g.dur || 0.34, height: g.height ?? 0.004, squash: 0.14 }).then(() => { snd(s, sound[0], 0.12, sound[1]); g.done?.(); busy--; }); i++; m.count(i); air = things[i] || null; });
  await until(s, (dt) => { t += dt; if (air) { const q = hitOn(s, targets), p = q ? q.point.clone().add(new V3(0, y, 0)) : onPlane(s, F + y) || away0[i].clone(); p.y = Math.max(p.y, q ? p.y : F + y) + Math.sin(t * 5.2) * bob; p.x += Math.sin(t * 3.1) * bob; const a = air.position.clone(); air.position.lerp(p, 1 - Math.exp(-dt * 7)); vel.lerp(air.position.clone().sub(a).divideScalar(Math.max(dt, 1e-3)), 0.2); if (Math.hypot(vel.x, vel.z) > 0.02) { const w = Math.atan2(-vel.z, vel.x) + nose; yw += Math.atan2(Math.sin(w - yw), Math.cos(w - yw)) * (1 - Math.exp(-dt * 6)); } air.quaternion.setFromEuler(new THREE.Euler(Math.sin(t * 9) * 0.05, yw, Math.sin(t * 7) * 0.08, 'YXZ')); } return i >= things.length && !busy; }); off(); h.remove(); m.remove();
}

// ------------------------------------------------------------------ small crisp things stuck to a piece: eyes, smiles, sprinkles
const srgb_ = (c) => new THREE.Color().setRGB(...c.map((q) => q / 255), THREE.SRGBColorSpace), mats = new Map(), matte = (c, rough = 0.6) => { const k = c.join() + rough; if (!mats.has(k)) mats.set(k, new THREE.MeshStandardMaterial({ color: srgb_(c), roughness: rough, userData: { keep: true } })); return mats.get(k); };
const DOT = new THREE.SphereGeometry(1, 22, 12), ROD = new THREE.CapsuleGeometry(0.00068, 0.0021, 3, 8).rotateZ(PI / 2), COCOA = [40, 22, 17], rc_ = new THREE.Raycaster(); DOT.userData.keep = ROD.userData.keep = true;
/** from a towards b (the piece's own coordinates): where its skin is, and which way it faces */
export function shoot(c, a, b) { const m = c.vol.mesh; m.updateWorldMatrix(true, false); const A_ = m.localToWorld(a.clone()); rc_.set(A_, m.localToWorld(b.clone()).sub(A_).normalize()); rc_.far = Infinity; const q = rc_.intersectObject(m, false)[0]; return q ? { p: m.worldToLocal(q.point.clone()), n: q.face.normal.clone() } : null; }
export const shootDown = (c, x, z) => shoot(c, new V3(c.o[0] + x, 0.09, c.o[2] + z), new V3(c.o[0] + x, 0, c.o[2] + z));
/** it rides on the piece from now on, and goes when that bite goes */
export function stick(c, o) { o.raycast = () => {}; o.castShadow = false; o.receiveShadow = true; o.userData.keep = true; c.vol.mesh.add(o); (c.decor ||= []).push(o); return o; }
export function dot(c, { p, n }, r, color = COCOA, flat = 0.42) { const o = new THREE.Mesh(DOT, matte(color)); o.position.copy(p).addScaledVector(n, -r * flat * 0.25); o.quaternion.setFromUnitVectors(UP, n); o.scale.set(r, r * flat, r); return stick(c, o); }
export function line(c, pts, r = 0.00055, color = COCOA) { const P = pts.filter(Boolean).map((q) => q.p.clone().addScaledVector(q.n, r * 0.35)); if (P.length < 2) return null; const mid_ = P[P.length >> 1].clone(), g = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(P.map((q) => q.clone().sub(mid_))), 24, r, 8), o = new THREE.Group(), m = matte(color); const t = new THREE.Mesh(g, m); for (const q of [P[0], P[P.length - 1]]) { const e = new THREE.Mesh(DOT, m); e.scale.setScalar(r); e.position.copy(q).sub(mid_); e.raycast = () => {}; o.add(e); } t.raycast = () => {}; o.add(t); o.position.copy(mid_); return stick(c, o); }
export function rod(c, { p, n }, color, a = rnd(0, 6.28)) { const o = new THREE.Mesh(ROD, matte(color, 0.45)); o.position.copy(p).addScaledVector(n, 0.00035); o.quaternion.setFromUnitVectors(UP, n).multiply(new Q4().setFromAxisAngle(UP, a)); return stick(c, o); }
/** once the piece has finished changing shape */
export const settled = async (c) => { while (c.vol.busy) await wait(0.02); };
