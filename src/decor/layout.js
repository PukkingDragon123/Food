import * as THREE from 'three';
import CATALOG from './catalog.json';
import { loadGLTF, loadTex } from '../core/assets.js';
import { finish, finishAll } from '../world/surfaces.js';
import { save } from '../core/save.js';
import { wake } from '../core/activity.js';

export { CATALOG };
const clean = THREE.PropertyBinding.sanitizeNodeName, V3 = THREE.Vector3;

/** What stands in the flat from the first day. f: the node whose outline is the footprint; n: node names (several copies share a stem and are counted). */
const BUILT = [
  { id: 'chair_a', name: 'Dining chair', jp: '食卓のいす', kind: 'floor', tuck: true, n: [['Chair0']] },
  { id: 'chair_b', name: 'Dining chair', jp: '食卓のいす', kind: 'floor', tuck: true, n: [['Chair1']] },
  { id: 'cushion_a', name: 'Floor cushion', jp: '座布団', kind: 'rug', n: [['Zabuton0'], ['Zabuton0_Details']] },
  { id: 'cushion_b', name: 'Floor cushion', jp: '座布団', kind: 'rug', n: [['Zabuton1'], ['Zabuton1_Details']] },
  { id: 'lowtable', name: 'Low table', jp: 'ちゃぶ台', kind: 'floor', n: [['LowTable_Top'], ['LowTable_Base']] },
  { id: 'bed', name: 'Bed', jp: 'ベッド', kind: 'floor', n: [['Bed_Frame'], ['Bed_Mattress'], ['Bed_MattressPiping0.21'], ['Bed_MattressPiping0.38'], ['Bed_Duvet'], ['Bed_Pillow']] },
  { id: 'lowshelf', name: 'Low shelf', jp: 'ロー棚', kind: 'floor', n: [['LowShelf'], ['LowShelf_Books'], ['DR_wooden_crate_01', 1], ['DR_wicker_basket_01', 2]] },
  { id: 'plantstool', name: 'Plant on a stool', jp: 'いすの上の鉢', kind: 'floor', n: [['DR_painted_wooden_stool', 0], ['DR_planter_pot_clay', 4], ['DR_calathea_orbifolia_01', 1], ['Soil_calathea_orbifolia_01', 0]] },
  { id: 'calathea', name: 'Calathea', jp: 'カラテア', kind: 'floor', n: [['DR_planter_pot_clay', 3], ['DR_calathea_orbifolia_01', 0], ['Soil_calathea_orbifolia_01', 1]] },
  { id: 'palm', name: 'Big potted plant', jp: '大きな鉢植え', kind: 'floor', pad: -0.12, n: [['PH_potted_plant_02', 0]] },
  { id: 'can', name: 'Watering can', jp: 'じょうろ', kind: 'floor', n: [['DR_watering_can_metal_01', 0]] },
  { id: 'boxes', name: 'Moving boxes', jp: '引っ越しの箱', kind: 'floor', n: [['PH_cardboard_box_01', 0], ['PH_cardboard_box_01', 1]] },
  { id: 'box', name: 'Moving box', jp: '引っ越しの箱', kind: 'floor', n: [['PH_cardboard_box_01', 2]] },
  { id: 'home', name: 'Tiny house', jp: '小さなおうち', kind: 'floor', n: [['HedgehogHome']] },
  { id: 'mat', name: 'Kitchen mat', jp: 'キッチンマット', kind: 'rug', n: [['Kitchen_Mat']] },
  { id: 'tea', name: 'Tea set', jp: 'お茶のセット', kind: 'small', n: [['PH_tea_set_01', 0]] },
  { id: 'boombox', name: 'Radio cassette', jp: 'ラジカセ', kind: 'small', n: [['DR_boombox', 0]] },
  { id: 'mantel', name: 'Mantel clock', jp: '置き時計', kind: 'small', n: [['PH_mantel_clock_01', 0]] },
  { id: 'periwinkle', name: 'Periwinkle', jp: 'ニチニチソウ', kind: 'small', n: [['DR_ceramic_vase_02', 2], ['DR_periwinkle_plant', 3]] },
  { id: 'jug', name: 'Milk jug', jp: 'ミルクジャグ', kind: 'small', n: [['PH_jug_01', 0]] },
  { id: 'alarm', name: 'Alarm clock', jp: '目ざまし時計', kind: 'small', n: [['PH_alarm_clock_01', 0]] },
];

/** What never moves: recipes happen here, or the building needs it. [name, clear height] */
const FIXED = ['Countertop', 'Fridge_Body', 'Pantry_Carcass', 'Shokki_Lower', 'Shokki_Counter', 'Getabako', 'Table_Top', 'Rack_Shelf0', 'Rack_Shelf4', 'UmbrellaStand', 'DR_wooden_broom'];
/** Floors: [x0, z0, x1, z1, height] */
const FLOORS = [[0, -3.2, 3.4, -0.92, 0], [1.3, -0.92, 3.4, 0, 0], [3.5, -3.2, 7.0, 0, 0], [0.02, -0.88, 1.27, -0.02, -0.12], [7.12, -3.28, 8.28, 0.08, -0.13]];

// [id, name, jp, colour, paper: {w: metres per repeat, r: height / width, k: brightness}, price]
export const WALLS = [['plaster', 'Warm plaster', '土壁', 0xe6d8bd], ['white', 'Shell white', '白漆喰', 0xf1ebdf], ['sage', 'Sage', 'うぐいす', 0xb9c3a0], ['clay', 'Red clay', '赤土', 0xcf9a78], ['indigo', 'Faded indigo', '藍', 0x8b9db0], ['persimmon', 'Persimmon', '柿', 0xdba765],
  ['tulip', 'Green tulips', 'チューリップ', 0xc9d4bd, { w: 0.44, r: 1.008, k: 1.15 }, 900], ['marigold', 'Straw marigolds', 'マリーゴールド', 0xb8a88c, { w: 0.62, r: 0.9986, k: 1.3 }, 900], ['thief', 'Thrushes and strawberries', 'つぐみと苺', 0x4a5a5c, { w: 0.70, r: 1.1078, k: 1.45 }, 1400], ['snakeshead', 'Snakeshead lilies', '貝母の花', 0x6a7c92, { w: 0.42, r: 1.2917, k: 1.3 }, 1200], ['peony', 'Blue peonies', '青い牡丹', 0x7e8c96, { w: 0.50, r: 0.9473, k: 1.3 }, 1200], ['kennet', 'Night garden', '夜の庭', 0x4e5648, { w: 0.44, r: 2.6038, k: 1.4 }, 1400], ['flora', 'Terracotta damask', '素焼き色の唐草', 0xc27a5a, { w: 0.66, r: 1.5169, k: 1.15 }, 1100]];
// swatch colour, then the tint the boards need under this room's warm light to look like it; or a scanned floor: {tex, m: metres per tile, tint}, price
export const WOODS = [['oak', 'Oak', 'ナラ', 0xffffff, [1.35, 1.38, 1.38]], ['ash', 'Pale ash', 'タモ', 0xfff0d8, [2.1, 2.2, 2.2]], ['walnut', 'Walnut', 'クルミ', 0xa88a74, [0.74, 0.74, 0.74]], ['cherry', 'Cherry', 'サクラ', 0xd99a72, [1.3, 0.98, 0.86]], ['smoke', 'Smoked oak', '燻しナラ', 0x776a62, [0.34, 0.40, 0.47]],
  ['herring', 'Herringbone parquet', 'ヘリンボーン', 0xffffff, { tex: 'herring', m: 1.15, tint: [1.15, 1.12, 1.08] }, 1800], ['checker', 'Checkered stone', '市松の石', 0xffffff, { tex: 'checker', m: 1.7, tint: [1.55, 1.5, 1.45] }, 1900], ['diamond', 'Café tiles', 'カフェタイル', 0xffffff, { tex: 'diamond', m: 1.1, tint: [1.35, 1.32, 1.25] }, 1600], ['hexa', 'Hexagon tiles', '六角タイル', 0xffffff, { tex: 'hexa', m: 1.0, tint: [1.45, 1.42, 1.36] }, 1700], ['terrazzo', 'Terrazzo', 'テラゾー', 0xffffff, { tex: 'terrazzo', m: 1.2, tint: [1.5, 1.42, 1.36] }, 2000], ['terracotta', 'Terracotta', 'テラコッタ', 0xffffff, { tex: 'terracotta', m: 1.6, tint: [1.2, 1.1, 1.05] }, 1500]];
export const TATAMI = ['tatami', 'Tatami', '畳', 0xffffff];
/** What cloth, paint and lacquer can be dyed. */
export const DYES = [['', 'As it came', 0], ['ivory', 'Ivory', 0xe6dac2], ['mustard', 'Mustard', 0xc99a3c], ['rust', 'Rust', 0xa8502f], ['rose', 'Dusty rose', 0xc48a80], ['sage', 'Sage', 0x8b9b74], ['forest', 'Forest', 0x3f5a44], ['indigo', 'Indigo', 0x34507e], ['ink', 'Ink', 0x33343a]];
/** Walls: axis they stand on, where, which way they look into the room. */
export const SIDES = { N: { ax: 'z', at: -3.2, r: 0, lo: 0, hi: 7 }, S: { ax: 'z', at: 0, r: Math.PI, lo: 0, hi: 7 }, W: { ax: 'x', at: 0, r: Math.PI / 2, lo: -3.2, hi: 0 }, E: { ax: 'x', at: 7, r: -Math.PI / 2, lo: -3.2, hi: 0 } };

const corners = (x, z, r, hx, hz) => { const c = Math.cos(r), s = Math.sin(r); return [[1, 1], [1, -1], [-1, -1], [-1, 1]].map(([a, b]) => [x + a * hx * c + b * hz * s, z - a * hx * s + b * hz * c]); };
/** Do two convex quads overlap by more than eps? */
function hit(A, B, eps = 0.012) {
  for (const P of [A, B]) for (let i = 0; i < 2; i++) {
    const nx = P[i + 1][1] - P[i][1], nz = P[i][0] - P[i + 1][0], l = Math.hypot(nx, nz) || 1; let a0 = 1e9, a1 = -1e9, b0 = 1e9, b1 = -1e9;
    for (const p of A) { const d = (p[0] * nx + p[1] * nz) / l; a0 = Math.min(a0, d); a1 = Math.max(a1, d); } for (const p of B) { const d = (p[0] * nx + p[1] * nz) / l; b0 = Math.min(b0, d); b1 = Math.max(b1, d); }
    if (a1 - b0 < eps || b1 - a0 < eps) return false;
  }
  return true;
}

const pots = new Map();
function dyed(m, c) {
  const id = m.uuid + c; if (pots.has(id)) return pots.get(id); let L = 0.35;      // how bright the thing is on average, so that dark wood and white linen both take the same dye
  try { const im = m.map?.image; if (im) { const k = new OffscreenCanvas(24, 24), x = k.getContext('2d'); x.drawImage(im, 0, 0, 24, 24); const p = x.getImageData(0, 0, 24, 24).data; let s = 0, n = 0; for (let i = 0; i < p.length; i += 4) { const v = (a) => (a / 255) ** 2.2; const l = v(p[i]) * 0.3 + v(p[i + 1]) * 0.55 + v(p[i + 2]) * 0.15; if (l > 0.002) { s += l; n++; } } L = s / Math.max(1, n); } else L = 1; } catch { /* a compressed map cannot be read back */ }
  L = Math.max(0.01, L * (m.color.r * 0.3 + m.color.g * 0.55 + m.color.b * 0.15)); const d = m.clone(), U = { uDye: { value: new THREE.Color(c) }, uDyeL: { value: L } }; d.userData = {};
  d.onBeforeCompile = (sh, r) => { m.onBeforeCompile.call(m, sh, r); Object.assign(sh.uniforms, U); sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec3 uDye; uniform float uDyeL;').replace('#include <color_fragment>', '#include <color_fragment>\n{ float l = dot(diffuseColor.rgb, vec3(.3, .55, .15)) / uDyeL; diffuseColor.rgb = uDye * pow(clamp(l, .04, 3.2), .8); }'); }; d.customProgramCacheKey = () => m.customProgramCacheKey() + '|dye'; pots.set(id, d); return d;
}
/** Where everything in the flat stands: owns the furniture, answers "may it go there?", remembers it all. */
export class Layout {
  constructor(apt) { this.apt = apt; this.items = new Map(); this.finish = { wall: 'plaster', wall2: 'plaster', wood: 'oak', wood2: 'tatami' }; this.past = []; this.future = []; this.n = 0; }

  async load() {
    const scene = this.apt.scene, all = new Map(); scene.updateMatrixWorld(true);
    this.apt.root.traverse((o) => { if (o.name && !all.has(o.name)) all.set(o.name, o); });
    const stems = new Map(); for (const [k, o] of all) { const m = k.match(/^(.*?)_(\d+)$/); if (m) (stems.get(m[1]) || stems.set(m[1], []).get(m[1])).push([+m[2], o]); } for (const a of stems.values()) a.sort((p, q) => p[0] - q[0]);
    this.all = all;
    for (const d of BUILT) {
      const objs = d.n.map(([n, i]) => (i == null ? all.get(clean(n)) : stems.get(clean(n))?.[i]?.[1])).filter(Boolean); if (!objs.length) { console.warn('layout: missing', d.id); continue; }
      const f = new THREE.Box3().setFromObject(objs[0], true), b = new THREE.Box3(); for (const o of objs) b.union(new THREE.Box3().setFromObject(o, true));
      const c = f.getCenter(new V3()), root = new THREE.Group(); root.name = 'item_' + d.id; root.position.set(c.x, d.kind === 'small' ? f.min.y : 0, c.z); this.apt.root.add(root); root.updateMatrixWorld(true); for (const o of objs) root.attach(o);
      const pad = d.pad || 0; this._add(d.id, d, root, (f.max.x - f.min.x) / 2 + pad, (f.max.z - f.min.z) / 2 + pad, b.max.y - root.position.y);
    }
    { const c = this.items.get('cushion_a'), t = this.items.get('lowtable'); if (c && t) this.put(c, t.x - 0.63, 0, t.z + 0.06, 0.09); }      // it was half under the bed
    this.fixed = []; for (const n of FIXED) { const o = all.get(n) || stems.get(n)?.[0]?.[1]; if (!o) continue; const b = new THREE.Box3().setFromObject(o, true); this.fixed.push({ n, q: [[b.max.x, b.max.z], [b.max.x, b.min.z], [b.min.x, b.min.z], [b.min.x, b.max.z]], y0: n === 'Table_Top' ? 0 : b.min.y < 0.95 ? 0 : b.min.y, y1: b.max.y, b }); }
    for (const it of this.items.values()) if (it.kind === 'small') it.sup = this._under(it);
    this.first = this.state();
    const s = await save.get('layout', 'flat').catch(() => null); if (s) await this.restore(s);
    return this;
  }

  _add(uid, def, root, hx, hz, h) {
    const it = { uid, def, root, kind: def.kind, tuck: !!def.tuck, hx, hz, h, x: root.position.x, y: root.position.y, z: root.position.z, r: 0, away: false, sup: null, dye: '', side: null }; root.traverse((o) => { o.userData.decor = it; }); this.items.set(uid, it); return it;
  }

  /** Something from the shop arrives; it waits in the drawer until you put it down. */
  async give(id, uid = id + '_' + (++this.n) + Date.now().toString(36).slice(-3)) {
    const d = CATALOG.find((c) => c.id === id); if (!d) return null; const g = await loadGLTF(`/assets/decor/${id}.glb`), root = new THREE.Group(); root.name = 'item_' + uid; const o = g.scene.clone(true); root.add(o);
    o.traverse((m) => { if (m.isMesh) { m.castShadow = m.receiveShadow = true; if (m.material.map) m.material.map.anisotropy = 16; } }); finishAll(root); const b = new THREE.Box3().setFromObject(root, true); this.apt.root.add(root);
    const it = this._add(uid, d, root, (b.max.x - b.min.x) / 2, (b.max.z - b.min.z) / 2, d.kind === 'wall' ? (b.max.y - b.min.y) / 2 : b.max.y); it.away = true; it.dep = b.max.z; root.visible = false; it.bought = id; return it;
  }

  put(it, x = it.x, y = it.y, z = it.z, r = it.r) { it.x = x; it.y = y; it.z = z; it.r = r; it.root.position.set(x, y, z); it.root.rotation.y = r; it.root.visible = !it.away; wake(0.5); }
  quad(it, x = it.x, z = it.z, r = it.r, g = 0) { return corners(x, z, r, it.hx + g, it.hz + g); }
  riders(it) { return [...this.items.values()].filter((o) => o.sup === it.uid && !o.away); }
  _under(it) { let best = null; for (const o of this.items.values()) if (o !== it && o.kind !== 'small' && !o.away && it.y > 0.05 && it.y <= o.h + o.y + 0.03 && hit(this.quad(it), this.quad(o), 0.02)) if (!best || o.h > best.h) best = o; return best?.uid || null; }

  /** Carry an item somewhere, and with it whatever stands on it. */
  move(it, x, y, z, r) {
    const kids = this.riders(it), dr = r - it.r, c = Math.cos(dr), s = Math.sin(dr), ox = it.x, oz = it.z, oy = it.y;
    for (const k of kids) { const dx = k.x - ox, dz = k.z - oz; this.put(k, x + dx * c + dz * s, k.y + y - oy, z - dx * s + dz * c, k.r + dr); } this.put(it, x, y, z, r);
  }

  floorAt(x, z) { for (const f of FLOORS) if (x >= f[0] && x <= f[2] && z >= f[1] && z <= f[3]) return f; return null; }

  /** null if it may stand there, else why not */
  why(it, x, z, r, y) {
    if (it.kind === 'wall') return null; const q = this.quad(it, x, z, r), f = this.floorAt(x, z); if (!f) return 'Not inside the flat';
    if (it.kind === 'small') return q.every((p) => p[0] > -0.01 && p[0] < 8.3) ? null : 'It would fall';
    if (!q.every((p) => p[0] >= f[0] - 0.015 && p[0] <= f[2] + 0.015 && p[1] >= f[1] - 0.015 && p[1] <= f[3] + 0.015)) return 'Through the wall';
    if (f[4] < -0.125 && it.kind !== 'rug' && it.h > 1.3) return 'Too tall for the balcony';
    for (const o of this.fixed) if (y + it.h > o.y0 && y < o.y1 && hit(q, o.q)) { if (it.kind === 'rug' && o.n === 'Table_Top') continue; if (it.tuck && o.n === 'Table_Top' && !(x > o.b.min.x && x < o.b.max.x && z > o.b.min.z && z < o.b.max.z)) continue; return "That's built in"; }
    if (it.kind === 'floor') {
      if (it.h > 0.9 && hit(q, [[3.32, -0.45], [3.32, -2.6], [0.5, -2.6], [0.5, -0.45]])) return "In the cook's way";
      for (const o of this.items.values()) if (o !== it && o.kind === 'floor' && !o.away && Math.abs(o.y - y) < 0.2 && hit(q, this.quad(o))) { if ((it.tuck || o.tuck) && Math.max(it.h, o.h) < 1.1 && /table/.test(it.def.id + o.def.id)) continue; return 'Something stands there'; }
    }
    return null;
  }

  /** Pull an edge flush to a wall or a neighbour when it is nearly there. */
  snap(it, x, z, r) {
    const lim = 0.09, q = this.quad(it, x, z, r), x0 = Math.min(...q.map((p) => p[0])), x1 = Math.max(...q.map((p) => p[0])), z0 = Math.min(...q.map((p) => p[1])), z1 = Math.max(...q.map((p) => p[1])), f = this.floorAt(x, z); if (!f || it.kind === 'small') return [x, z];
    const X = [[f[0] + 0.004, 'a'], [f[2] - 0.004, 'b']], Z = [[f[1] + 0.004, 'a'], [f[3] - 0.004, 'b']]; let dx = lim, dz = lim;
    const add = (b) => { if (z1 > b[1] - 0.3 && z0 < b[3] + 0.3) X.push([b[2], 'a'], [b[0], 'b'], [b[0], 'a'], [b[2], 'b']); if (x1 > b[0] - 0.3 && x0 < b[2] + 0.3) Z.push([b[3], 'a'], [b[1], 'b'], [b[1], 'a'], [b[3], 'b']); };
    for (const o of this.fixed) if (o.y0 < 0.5) add([o.b.min.x, o.b.min.z, o.b.max.x, o.b.max.z]); if (it.kind !== 'rug') for (const o of this.items.values()) if (o !== it && o.kind === 'floor' && !o.away) { const p = this.quad(o); add([Math.min(...p.map((a) => a[0])), Math.min(...p.map((a) => a[1])), Math.max(...p.map((a) => a[0])), Math.max(...p.map((a) => a[1]))]); }
    for (const [v, k] of X) { const d = v - (k === 'a' ? x0 : x1); if (Math.abs(d) < Math.abs(dx)) dx = d; } for (const [v, k] of Z) { const d = v - (k === 'a' ? z0 : z1); if (Math.abs(d) < Math.abs(dz)) dz = d; }
    return [x + (dx === lim ? 0 : dx), z + (dz === lim ? 0 : dz)];
  }

  /** Keep a piece of furniture inside whichever floor it is nearest to: it slides along the walls instead of passing through them. */
  hold(it, x, z, r) {
    const c = Math.abs(Math.cos(r)), s = Math.abs(Math.sin(r)), ex = it.hx * c + it.hz * s, ez = it.hx * s + it.hz * c; let best = null;
    for (const f of FLOORS) { const w = f[2] - f[0] - 2 * ex, h = f[3] - f[1] - 2 * ez, px = w < 0 ? (f[0] + f[2]) / 2 : Math.min(f[2] - ex, Math.max(f[0] + ex, x)), pz = h < 0 ? (f[1] + f[3]) / 2 : Math.min(f[3] - ez, Math.max(f[1] + ez, z)), d = Math.hypot(px - x, pz - z) + (w < -0.02 || h < -0.02 ? 5 : 0); if (!best || d < best.d - 1e-6) best = { d, x: px, z: pz, y: f[4] }; }
    return best;
  }
  /** The closest spot around (x, z) where it may stand, or null. */
  near(it, x, z, r, R = 0.5) {
    for (let d = 0; d <= R; d += 0.04) for (let i = 0, n = d ? Math.ceil(d * 60) : 1; i < n; i++) { const a = i / n * Math.PI * 2, h = this.hold(it, x + Math.cos(a) * d, z + Math.sin(a) * d, r); if (!this.why(it, h.x, h.z, r, h.y)) return h; }
    return null;
  }

  // ------------------------------------------------------------------ colours
  /** The walls carry colour or printed paper, one for the kitchen and one for the living room, laid on in the room's own metres so every joint meets. */
  _walls() {
    if (this._wall) return this._wall; const v = (x) => ({ value: x }), white = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1); white.needsUpdate = true;
    const U = this._wall = { uPapA: v(white), uPapB: v(white), uTinA: v(new THREE.Color()), uTinB: v(new THREE.Color()), uPapS: v(new THREE.Vector4(1, 1, 1, 1)), uPapK: v(new THREE.Vector4(0, 1, 0, 1)) };
    this.apt.scene.traverse((o) => { if (o.isMesh) for (const m of [o.material].flat()) if (m.name === 'Wall' && !m.userData.papered) { m.userData.papered = true; m.color.set(0xffffff); const old = m.onBeforeCompile, key = m.customProgramCacheKey?.bind(m);
      m.onBeforeCompile = (sh, r) => { old?.call(m, sh, r); Object.assign(sh.uniforms, U); sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vPw, vPn;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvPw = (modelMatrix * vec4(position, 1.)).xyz; vPn = mat3(modelMatrix) * normal;');
        sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vPw, vPn; uniform sampler2D uPapA, uPapB; uniform vec3 uTinA, uTinB; uniform vec4 uPapS, uPapK;').replace('#include <color_fragment>', `#include <color_fragment>
          { bool b = vPw.x > 3.4; float u = abs(vPn.z) > abs(vPn.x) ? vPw.x : vPw.z; vec2 q = vec2(u, vPw.y) / (b ? uPapS.zw : uPapS.xy), gx = dFdx(q), gy = dFdy(q); vec3 t = b ? uTinB : uTinA; if (abs(vPn.y) < .5) { if (b && uPapK.z > .5) t = textureGrad(uPapB, q, gx, gy).rgb * uPapK.w; if (!b && uPapK.x > .5) t = textureGrad(uPapA, q, gx, gy).rgb * uPapK.y; } diffuseColor.rgb *= t; }`); };
      m.customProgramCacheKey = () => (key ? key() : '') + '|paper'; m.needsUpdate = true; } });
    return U;
  }
  /** A floor laid from a scan (or the flat's own boards), measured in metres from the room's corner. */
  _floor(id, base) {
    this._floors ||= new Map(); const row = WOODS.find((w) => w[0] === id); if (!row) return null; if (this._floors.has(id)) return this._floors.get(id);
    const d = row[4], own = Array.isArray(d), tint = new THREE.Color(...(own ? d : d.tint)), m = own ? base.clone() : new THREE.MeshStandardMaterial({ name: 'FloorScan', roughness: 1, metalness: 0 });
    if (own) { m.color.copy(base.userData.base || base.color).multiply(tint); m.userData = {}; } else { const t = (k, srgb) => loadTex(`/assets/decor/fl_${d.tex}_${k}.webp`, { repeat: true, srgb }); m.map = t('d', true); m.normalMap = t('n', false); m.roughnessMap = m.aoMap = t('r', false); m.aoMapIntensity = 0.7; m.color.copy(tint); m.normalScale.setScalar(0.8); for (const k of [m.map, m.normalMap, m.roughnessMap]) k.anisotropy = 12; }
    const s = own ? 1.6 : d.m; m.onBeforeCompile = (sh) => { sh.vertexShader = sh.vertexShader.replace('#include <uv_vertex>', `#include <uv_vertex>\n{ vec4 w = modelMatrix * vec4(position, 1.); vec2 q = ${own ? 'vec2(w.z, w.x)' : 'vec2(w.x, -w.z)'} / ${s.toFixed(3)}; vMapUv = q; vNormalMapUv = q; vRoughnessMapUv = q;\n#ifdef USE_AOMAP\nvAoMapUv = q;\n#endif\n#ifdef USE_METALNESSMAP\nvMetalnessMapUv = q;\n#endif\n}`); }; m.customProgramCacheKey = () => 'floor' + own + s; finish(m, own ? 'wood' : 'scan'); this._floors.set(id, m); return m;
  }
  /** kind: 'wall' | 'wood'; zone: 1 kitchen, 2 living room, 3 both */
  paint(kind, id, zone = 3) {
    if (kind === 'wall') {
      const row = WALLS.find((w) => w[0] === id); if (!row) return; const U = this._walls(), p = row[4], T = p && loadTex(`/assets/decor/paper_${id}.webp`, { repeat: true, srgb: true }); if (T) T.anisotropy = 12;
      if (zone & 1) { this.finish.wall = id; U.uTinA.value.set(row[3]); U.uPapK.value.x = p ? 1 : 0; if (p) { U.uPapA.value = T; U.uPapS.value.x = p.w; U.uPapS.value.y = p.w * p.r; U.uPapK.value.y = p.k; } }
      if (zone & 2) { this.finish.wall2 = id; U.uTinB.value.set(row[3]); U.uPapK.value.z = p ? 1 : 0; if (p) { U.uPapB.value = T; U.uPapS.value.z = p.w; U.uPapS.value.w = p.w * p.r; U.uPapK.value.w = p.k; } }
      return;
    }
    const F = (this._fl ||= (() => { const a = [], b = [], trim = []; this.apt.scene.traverse((o) => { if (!o.isMesh) return; if (/^Floor_DK/.test(o.name)) a.push([o, o.material]); if (/^Floor_Tatami/.test(o.name)) b.push([o, o.material]); if (/^Tatami_Heri/.test(o.name)) trim.push(o); }); const w = a[0]?.[1]; if (w) w.userData.base = w.color.clone(); return { a, b, trim, w }; })()), row = WOODS.find((w) => w[0] === id);
    if (zone & 1 && row) { this.finish.wood = id; for (const [o, m] of F.a) if (Array.isArray(row[4])) { o.material = m; m.color.copy(m.userData.base).multiply(new THREE.Color(...row[4])); } else o.material = this._floor(id, m); }
    if (zone & 2 && (row || id === 'tatami')) { this.finish.wood2 = id; for (const [o, m] of F.b) o.material = row ? this._floor(id, F.w) : m; for (const o of F.trim) o.visible = !row; }
  }
  /** Dye the biggest part of a thing: the grain, weave and wear of the scan stay, only the colour changes. */
  dye(it, id = '') {
    it.dye = id; const c = DYES.find((d) => d[0] === id)?.[2]; it.root.traverse((o) => { if (o.isMesh) o.userData.born ||= o.material; });
    if (!it.main) { const sum = new Map(), a = new V3(), b = new V3(), d = new V3(); it.root.traverse((o) => { if (!o.isMesh || Array.isArray(o.userData.born)) return; const p = o.geometry.attributes.position, ix = o.geometry.index, n = ix ? ix.count : p.count, g = (i) => (ix ? ix.getX(i) : i); let t = 0; const st = Math.max(1, Math.floor(n / 9000)) * 3; for (let i = 0; i < n - 2; i += st) { a.fromBufferAttribute(p, g(i)); b.fromBufferAttribute(p, g(i + 1)).sub(a); d.fromBufferAttribute(p, g(i + 2)).sub(a); t += b.cross(d).length(); } const e = o.matrixWorld.elements, s = Math.hypot(e[0], e[1], e[2]); sum.set(o.userData.born, (sum.get(o.userData.born) || 0) + t * st * s * s); }); it.main = [...sum].filter(([m]) => !m.transparent && !/glass/i.test(m.name)).sort((p, q) => q[1] - p[1])[0]?.[0] || null; }
    it.root.traverse((o) => { if (o.isMesh && o.userData.born === it.main) o.material = c ? dyed(it.main, c) : it.main; }); wake(0.4);
  }

  // ------------------------------------------------------------------ memory
  state() { const o = { v: 1, finish: { ...this.finish }, items: {} }; for (const it of this.items.values()) o.items[it.uid] = [it.bought || 0, +it.x.toFixed(4), +it.y.toFixed(4), +it.z.toFixed(4), +it.r.toFixed(5), it.away ? 1 : 0, it.sup || 0, it.dye || 0, it.side || 0]; return o; }
  async restore(s) {
    for (const [uid, a] of Object.entries(s.items || {})) { let it = this.items.get(uid); if (!it && a[0]) it = await this.give(a[0], uid).catch(() => null); if (!it) continue; it.away = !!a[5]; it.sup = a[6] || null; it.side = a[8] || null; this.put(it, a[1], a[2], a[3], a[4]); if ((a[7] || '') !== it.dye) this.dye(it, a[7] || ''); }
    const f = s.finish || {}; this.paint('wall', f.wall || 'plaster', 1); this.paint('wall', f.wall2 || f.wall || 'plaster', 2); this.paint('wood', f.wood || 'oak', 1); this.paint('wood', f.wood2 || 'tatami', 2);
  }
  mark() { this.past.push(JSON.stringify(this.state())); if (this.past.length > 60) this.past.shift(); this.future.length = 0; }
  async undo() { if (!this.past.length) return false; this.future.push(JSON.stringify(this.state())); await this.restore(JSON.parse(this.past.pop())); this.keep(); return true; }
  async redo() { if (!this.future.length) return false; this.past.push(JSON.stringify(this.state())); await this.restore(JSON.parse(this.future.pop())); this.keep(); return true; }
  keep() { return save.set('layout', 'flat', this.state()).catch(() => {}); }
}

export async function layoutOf(game) { return (game.layout ||= await new Layout(game.apartment).load()); }
