import * as THREE from 'three';
import { DoughVolume } from '../food/dough.js';
import { tween, ease } from './motion.js';

// steel bowl inner surface (tools/blender/build_props.py bowl()): flat floor r0, quarter-ellipse wall
const H = 0.0025, N = 85, NY = 37, HALF = ((N - 1) * H) / 2;
const BOWL = { c: [HALF, 0.002, HALF], r0: 0.0465, ax: 0.0565, ay: 0.0814 };
const G = new THREE.Vector3(0, -9.81, 0);
const HM = 48;                                      // heightmap cells across the bowl

export const ING = {
  butter: { color: [238, 214, 150], density: 0.92 },
  sugar: { color: [250, 248, 241], density: 0.8, flour: 110, k: 0.004, lump: 0.0012 },
  flour: { color: [246, 241, 228], density: 0.5, flour: 255, k: 0.007, lump: 0.0016 },
  cocoa: { color: [104, 62, 40], density: 0.5, flour: 200, k: 0.006, lump: 0.001 },
  egg: { color: [236, 178, 64], density: 1.03 },
};

function bowlFloorY(r) {
  if (r <= BOWL.r0) return BOWL.c[1];
  const s = Math.min(1, (r - BOWL.r0) / BOWL.ax);
  return 0.0006 + BOWL.ay * (1 - Math.cos(Math.asin(s)));
}

/**
 * Mixing bowl contents as a sculptable volume (every stir is a real deformation + colour blend in the
 * worker), a heightmap of the live surface so poured grains land on what is actually there, and the
 * egg (split shell + glassy white + glossy yolk) that falls in and gets whisked through.
 */
export class Bowl {
  constructor(game, kitchen) {
    this.game = game; this.k = kitchen;
    this.obj = kitchen.p.Bowl;
    this.grams = 0;
    this.parts = {};               // grams by ingredient
    this.hm = new Float32Array(HM * HM);
    this.pending = [];             // landed grains waiting to become volume
    this.pour = null;
    this.eggBits = null;
  }

  async init() {
    const v = this.vol = new DoughVolume([N, NY, N], H);
    v.group.position.set(-HALF, 0, -HALF);
    this.obj.add(v.group);
    v.onMesh = () => this._heightmap();
    await v.create([]);
    this._buildPour();
    this.game.engine.add((dt) => this.update(dt));
    return this;
  }

  /** world <-> volume local */
  toLocal(p) { this.vol.mesh.updateWorldMatrix(true, false); return this.vol.mesh.worldToLocal(p.clone()); }
  toWorld(p) { this.vol.mesh.updateWorldMatrix(true, false); return this.vol.mesh.localToWorld(p.clone()); }
  center() { return this.toWorld(new THREE.Vector3(HALF, 0, HALF)); }

  _heightmap() {
    const hm = this.hm; hm.fill(0);
    const pos = this.vol.mesh.geometry.attributes.position;
    if (!pos) return;
    const s = HM / (2 * HALF);
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
      const cx = Math.min(HM - 1, Math.max(0, (x * s) | 0)), cz = Math.min(HM - 1, Math.max(0, (z * s) | 0));
      if (y > hm[cx + cz * HM]) hm[cx + cz * HM] = y;
    }
    let top = 0; for (let i = 0; i < hm.length; i++) top = Math.max(top, hm[i]);
    this.topLocal = top;
  }

  /** surface height (local) at local x,z: contents if any, else the steel. */
  heightLocal(x, z) {
    const s = HM / (2 * HALF);
    const cx = Math.min(HM - 1, Math.max(0, (x * s) | 0)), cz = Math.min(HM - 1, Math.max(0, (z * s) | 0));
    return Math.max(this.hm[cx + cz * HM], bowlFloorY(Math.hypot(x - HALF, z - HALF)));
  }

  ops(list, opts) { return this.vol.ops(list, opts); }

  /** Butter slab dropped in: a soft rounded block that slumps a little. */
  addButter(grams, atLocal) {
    const V = grams / ING.butter.density * 1e-6;
    const rx = Math.cbrt(V / (4 / 3 * Math.PI) * 1.6), rz = rx * 0.72, ry = V / (4 / 3 * Math.PI * rx * rz);
    this._gain('butter', grams);
    return this.ops([{ op: 'ball', c: [atLocal.x, bowlFloorY(0) + ry * 0.85, atLocal.z], r: [rx, ry, rz], color: ING.butter.color, lump: 0.0015, k: 0, seed: Math.random() * 50 },
      { op: 'contain', ...BOWL }]);
  }

  /** A soft lump (cream cheese, lemon pulp) set down where it lands. */
  addLump(kind, grams, color, atLocal, { density = 1, lump = 0.0015, k = 0.002, flat = 0.7 } = {}) {
    const V = grams / density * 1e-6;
    const rx = Math.cbrt(V / (4 / 3 * Math.PI) / flat), rz = rx * 0.86, ry = V / (4 / 3 * Math.PI * rx * rz);
    this._gain(kind, grams);
    return this.ops([{ op: 'ball', c: [atLocal.x, this.heightLocal(atLocal.x, atLocal.z) + ry * 0.75, atLocal.z], r: [rx, ry, rz], color, lump, k, seed: Math.random() * 50 },
      { op: 'contain', ...BOWL }]);
  }

  /** Egg contents become part of the batter where they lie. */
  addEgg(atLocal) {
    this._gain('egg', 50);
    return this._liquid(50 / ING.egg.density, ING.egg.color, atLocal, 0.034, 0.3);
  }

  /** Something runny added: its true volume, flowing out until it is no steeper than it can hold. */
  addLiquid(kind, grams, color, atLocal, { density = 1, r = 0.014, tan = 0.2 } = {}) { this._gain(kind, grams); return this._liquid(grams / density, color, atLocal, r, tan); }
  _liquid(cm3, color, at, r, tan) {
    return this.ops([{ op: 'avalanche', bowl: BOWL, wet: true, tan, passes: 10, rate: 0.16, add: [{ x: at.x, z: at.z, V: cm3 * 1e-6, r, color, dust: 0 }] }, { op: 'contain', ...BOWL }]);
  }

  _gain(kind, g) { this.parts[kind] = (this.parts[kind] || 0) + g; this.grams += g; }

  /** Whisk / spatula stroke at a local point, moving by delta (local). */
  stroke(pLocal, dLocal, o = {}) {
    return this.ops([{ op: 'smudge', c: [pLocal.x, pLocal.y, pLocal.z], r: o.r ?? 0.02, delta: [dLocal.x, dLocal.y, dLocal.z], mix: o.mix ?? 0.3, puff: o.puff ?? 0,
      flourKeep: o.flourKeep ?? 0.9, toward: o.toward, towardK: o.towardK, bowl: BOWL },
      ...(o.flow ? [{ op: 'avalanche', bowl: BOWL, wet: true, tan: o.flow, passes: 16, rate: 0.2, V: o.V }, { op: 'contain', ...BOWL }] : [])]);
  }

  /** What is in the bowl stays in the bowl: strokes against the wall must not eat it. */
  _keep(V) { return V ? [{ op: 'conserve', V }, { op: 'contain', ...BOWL }, { op: 'conserve', V }, { op: 'contain', ...BOWL }] : []; }
  /** the room these grams take once they are mixed, m3 */
  mass() { return this.grams / 1.15 * 1e-6; }
  async volume() { return (await this.vol.info())?.volume || 0; }

  /** All of it comes together a little, wherever the tool is: `part` of the whole job (0..1), so when the work is done it is mixed, on any machine. */
  blend(part, { toward, flourKeep = 0.9, V = 0, flow = 0, gather = false } = {}) {
    // runny things settle to their own slope; dough is drawn in from the sides into one shaggy lump
    const c = [HALF, 0.02, HALF], n = part * 20, body = flow ? [{ op: 'smooth', c, r: 0.1, s: 0.10 * Math.min(2, n) }, { op: 'avalanche', bowl: BOWL, wet: true, tan: flow, passes: 8, rate: 0.16, V }, { op: 'contain', ...BOWL }] : !gather ? [] : [{ op: 'round', k: 1 - Math.exp(-0.16 * n), flat: 0.5 }, { op: 'smooth', c, r: 0.1, s: 0.10 * Math.min(2, n) }];
    return this.ops([...body, { op: 'smudge', c: [HALF, 0.016, HALF], r: 0.105, delta: [0, 0, 0], mix: 1 - Math.exp(-4.6 * part), flourKeep: Math.exp(-(1.25 - flourKeep) * 7 * part), toward, towardK: toward ? 1 - Math.exp(-1.8 * part) : 0, bowl: BOWL }, ...(flow ? [] : this._keep(V))]);
  }

  /** Batter left alone finds its level: slowly, a few visible steps. */
  async level(tan = 0.05, steps = 8) {
    const V = await this.volume();
    for (let i = 0; i < steps; i++) { await this.ops([{ op: 'smooth', c: [HALF, 0.03, HALF], r: 0.1, s: 0.3 }, { op: 'avalanche', bowl: BOWL, wet: true, clear: true, tan, passes: 14, rate: 0.2, V }, { op: 'contain', ...BOWL }]); await new Promise((r) => setTimeout(r, 40)); }
  }

  /** Bring the dough together: pull toward the middle, smooth, then one round ball. */
  async gather() {
    const c = [HALF, 0.02, HALF], V = this.mass();
    for (let i = 0; i < 3; i++) await this.ops([{ op: 'round', k: 0.34, flat: 0.5 }, { op: 'smooth', c, r: 0.09, s: 0.3 }, ...this._keep(V)]);          // (pinching it together would eat it)
    await this.ops(this._keep(V)); const info = await this.vol.info();
    await this.ops([{ op: 'regather', c: [HALF, 0, HALF], V }, { op: 'contain', ...BOWL }]);
    return info;
  }

  // ------------------------------------------------------------------ pouring
  _buildPour() {
    const geo = new THREE.IcosahedronGeometry(0.00045, 0);
    const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.35, metalness: 0 });
    const im = this.grains = new THREE.InstancedMesh(geo, mat, 1400);
    im.count = 0; im.frustumCulled = false; im.castShadow = false;
    im.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.k.scene.add(im);
    this.parts3 = [];
  }

  /** Begin pouring `kind` from a container; mouth() returns the world position of the opening. rate(): g/s */
  startPour(kind, mouth, rate) {
    this.pour = { kind, mouth, rate, acc: 0, grams: 0 };
    this.grains.material.color.setRGB(...ING[kind].color.map((c) => (c / 255) ** 2.2));
    this.pourLoop = this.game.audio.loop('pour_sugar', { vol: 0, bus: 'sfx', fadeIn: 0.05 });
  }

  stopPour() {
    this.pour = null;
    this.pourLoop?.stop(0.25); this.pourLoop = null;
  }

  _spawnDust(p, n, spread = 0.01) { this.game.puffs?.spawn('flour', p, n, spread); }

  update(dt) {
    const P = this.parts3;
    // emit
    if (this.pour) {
      const pr = this.pour, rate = Math.max(0, pr.rate());
      const gramsPerGrain = pr.kind === 'flour' ? 0.03 : 0.022;
      pr.acc += rate * dt / gramsPerGrain;
      const m = pr.mouth();
      while (pr.acc >= 1 && P.length < 1400) {
        pr.acc -= 1;
        P.push({ p: m.clone().add(new THREE.Vector3((Math.random() - 0.5) * 0.008, 0, (Math.random() - 0.5) * 0.008)),
          v: new THREE.Vector3((Math.random() - 0.5) * 0.06, -0.15 - Math.random() * 0.1, (Math.random() - 0.5) * 0.06), g: gramsPerGrain, r: Math.random() * 6 });
      }
      this.pourLoop?.set(Math.min(0.7, rate / 28), 0.06);
      this.pourLoop?.setRate(pr.kind === 'flour' ? 0.75 : 1.0);
      if (pr.kind === 'flour' && rate > 2 && Math.random() < 0.35) this._spawnDust(m, 1, 0.02);
    }
    // integrate grains; land on the live surface
    const im = this.grains, mtx = new THREE.Matrix4(), q = new THREE.Quaternion(), sc = new THREE.Vector3(1, 1, 1);
    let landed = 0, lx = 0, lz = 0, kind = this.pour?.kind || this._lastKind;
    this.vol.mesh.updateWorldMatrix(true, false);
    const inv = this._inv || (this._inv = new THREE.Matrix4());
    inv.copy(this.vol.mesh.matrixWorld).invert();
    const L = new THREE.Vector3();
    for (let i = P.length - 1; i >= 0; i--) {
      const g = P[i];
      g.v.addScaledVector(G, dt); g.p.addScaledVector(g.v, dt); g.r += dt * 9;
      L.copy(g.p).applyMatrix4(inv);
      const inside = Math.hypot(L.x - HALF, L.z - HALF) < 0.1;
      if (inside && L.y <= this.heightLocal(L.x, L.z)) {
        landed += g.g; lx += L.x * g.g; lz += L.z * g.g;
        if (kind === 'flour' && Math.random() < 0.05) this._spawnDust(g.p, 1, 0.03);
        P.splice(i, 1);
      } else if (L.y < -0.05) P.splice(i, 1);
    }
    if (this.pour) this._lastKind = this.pour.kind;
    if (landed > 0 && kind) {
      this._gain(kind, landed);
      this.pending.push({ kind, g: landed, x: lx / landed, z: lz / landed });
    }
    im.count = P.length;
    for (let i = 0; i < P.length; i++) {
      q.setFromEuler(new THREE.Euler(P[i].r, P[i].r * 0.7, 0));
      im.setMatrixAt(i, mtx.compose(P[i].p, q, sc));
    }
    im.instanceMatrix.needsUpdate = true;
    // landed grains become heap (batched so the worker is never flooded)
    this._heapT = (this._heapT || 0) + dt;
    if (this.pending.length && this._heapT > 0.12 && !this.vol.busy) {
      this._heapT = 0;
      const batch = this.pending.splice(0);
      const by = {};
      for (const b of batch) { const o = by[b.kind] ||= { g: 0, x: 0, z: 0 }; o.g += b.g; o.x += b.x * b.g; o.z += b.z * b.g; }
      const ops = [], add = [];
      for (const [kd, o] of Object.entries(by)) {
        const ing = ING[kd], x = o.x / o.g, z = o.z / o.g;
        const V = o.g / ing.density * 1e-6;
        const r = Math.max(0.004, Math.cbrt(V * 3 / (4 * Math.PI) / 0.5));
        add.push({ x: x + (Math.random() - 0.5) * 0.004, z: z + (Math.random() - 0.5) * 0.004, V, r: r * 1.3, color: ing.color, dust: ing.flour });
      }
      ops.push({ op: 'avalanche', bowl: BOWL, add, tan: by.flour || by.cocoa ? 0.72 : 0.6 }, { op: 'contain', ...BOWL });      // a heap slides, it does not stack
      this.ops(ops);
    }
    // egg contents settling
    if (this.eggBits?.update) this.eggBits.update(dt);
  }

  // ------------------------------------------------------------------ egg
  /** Split an egg mesh into two jagged shell halves (outer brown, inner membrane white). */
  static shellHalves(eggMesh) {
    const geo = eggMesh.geometry, pos = geo.attributes.position, idx = geo.index.array;
    geo.computeBoundingBox();
    const bb = geo.boundingBox, mid = (bb.min.y + bb.max.y) / 2 + (bb.max.y - bb.min.y) * 0.06;
    const A = [], Bv = [];
    const v = new THREE.Vector3();
    for (let t = 0; t < idx.length; t += 3) {
      v.set(0, 0, 0);
      for (let k = 0; k < 3; k++) v.add(new THREE.Vector3().fromBufferAttribute(pos, idx[t + k]));
      v.multiplyScalar(1 / 3);
      const th = Math.atan2(v.z, v.x);
      const crack = mid + Math.sin(th * 5 + 0.7) * 0.0022 + Math.sin(th * 13) * 0.0009;
      (v.y > crack ? A : Bv).push(idx[t], idx[t + 1], idx[t + 2]);
    }
    const make = (list) => {
      const g = new THREE.BufferGeometry();
      for (const [k, a] of Object.entries(geo.attributes)) g.setAttribute(k, a);
      g.setIndex(list);
      const grp = new THREE.Group();
      const outer = new THREE.Mesh(g, eggMesh.material); outer.castShadow = true;
      const inner = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color: 0xf4efe4, roughness: 0.55, side: THREE.BackSide }));
      inner.scale.setScalar(0.985);
      grp.add(outer, inner);
      return grp;
    };
    return [make(A), make(Bv), mid];
  }

  /** Splinters of shell: straight snapped edges, curved like the egg they came from, brown outside, white membrane inside. */
  static shards(eggMesh, n) {
    const inner = new THREE.MeshStandardMaterial({ color: 0xf6efe2, roughness: 0.62 }), out = [], RC = 0.0205, RINGS = 5, SUB = 4;
    const ec = eggMesh.geometry.attributes.color, tint = [1, 1, 1];
    if (ec) for (let c = 0; c < 3; c++) { let q = 0, k = 0; for (let i = 0; i < ec.count; i += 7) { q += ec.array[i * ec.itemSize + c] / (ec.normalized ? (ec.array instanceof Uint16Array ? 65535 : 255) : 1); k++; } tint[c] = q / k; }
    for (let s = 0; s < n; s++) {
      const m = 5 + (Math.random() * 3 | 0), size = 0.0042 + Math.random() * 0.0034, stretch = 0.72 + Math.random() * 0.5, ph = Math.random() * 6.28, V = [], rim = [];
      for (let i = 0; i < m; i++) { const a = ph + (i + (Math.random() - 0.5) * 0.7) / m * Math.PI * 2, r = size * (0.62 + Math.random() * 0.62); V.push([Math.cos(a) * r * stretch, Math.sin(a) * r]); }
      for (let i = 0; i < m; i++) for (let k = 0; k < SUB; k++) {      // each break runs straight, with a small nick in it
        const [ax, az] = V[i], [bx, bz] = V[(i + 1) % m], t = k / SUB, j = k ? (Math.random() - 0.5) * size * 0.07 : 0;
        rim.push([ax + (bx - ax) * t + j, az + (bz - az) * t - j]);
      }
      const M = rim.length, pos = [], nor = [], uv = [], ia = [], ib = [], eu = eggMesh.geometry.attributes.uv, ui = (Math.random() * eu.count) | 0, u0 = eu.getX(ui), v0 = eu.getY(ui);
      const dome = (x, z, d) => { const q = Math.sqrt(Math.max(1e-9, RC * RC - x * x - z * z)); return [x * (1 - d / RC), q - RC - d * q / RC, z * (1 - d / RC), x / RC, q / RC, z / RC]; };
      for (const d of [0, 0.00042]) for (let r = 0; r <= RINGS; r++) for (const [x, z] of rim) {
        const f = r / RINGS, p = dome(x * f, z * f, d), sg = d ? -1 : 1;
        pos.push(p[0], p[1], p[2]); nor.push(p[3] * sg, p[4] * sg, p[5] * sg); uv.push(u0 + x * f * 2, v0 + z * f * 2);
      }
      const L = (RINGS + 1) * M;
      for (let r = 0; r < RINGS; r++) for (let i = 0; i < M; i++) {
        const k = (i + 1) % M, a = r * M + i, b = r * M + k, c = a + M, e = b + M;
        ia.push(a, b, c, b, e, c); ib.push(L + a, L + c, L + b, L + b, L + c, L + e);
      }
      const R0 = pos.length / 3;                                        // the broken edge itself
      for (let i = 0; i < M; i++) for (const d of [0, 0.00042]) { const p = dome(rim[i][0], rim[i][1], d), l = Math.hypot(...rim[i]) || 1; pos.push(p[0], p[1], p[2]); nor.push(rim[i][0] / l, 0, rim[i][1] / l); uv.push(0, 0); }
      for (let i = 0; i < M; i++) { const a = R0 + i * 2, b = R0 + ((i + 1) % M) * 2; ib.push(a, b, a + 1, b, b + 1, a + 1); }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
      if (ec) g.setAttribute('color', new THREE.Float32BufferAttribute(Array.from({ length: pos.length }, (_, i) => tint[i % 3]), 3));
      g.setIndex([...ia, ...ib]); g.addGroup(0, ia.length, 0); g.addGroup(ia.length, ib.length, 1);
      const shell = [eggMesh.material].flat()[0].clone(); shell.side = inner.side = THREE.DoubleSide;
      const o = new THREE.Mesh(g, [shell, inner]), grp = new THREE.Group(); o.castShadow = o.receiveShadow = true;
      if (Math.random() < 0.4) o.rotation.x = Math.PI;                   // some land cup side up
      grp.add(o); out.push(grp);
    }
    return out;
  }

  /** the live surface, smoothed: what a liquid lying on it would feel */
  _bed(x, z) { let s = 0; for (const [i, j] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1], [.7, .7], [-.7, .7], [.7, -.7], [-.7, -.7]]) s += this.heightLocal(x + i * 0.0042, z + j * 0.0042); return s / 9; }

  /** Raw egg: a cloudy mound of thick white holding the yolk, a thin clear skirt that follows whatever it lands on and
   *  pools in the dips, a rounded lip where it stops, two twisted cords either side of a yolk that sags under its own weight. */
  dropEgg(fromWorld) {
    const AN = 112, RN = 30, ph = Array.from({ length: 6 }, () => Math.random() * 6.28), S1 = (a, k, i) => Math.sin(a * k + ph[i]);
    const edge = (a) => 0.0355 * (1 + 0.085 * S1(a, 2, 0) + 0.06 * S1(a, 3, 1) + 0.035 * S1(a, 5, 2) + 0.016 * S1(a, 9, 3)), thick = (a) => 0.0232 * (1 + 0.09 * S1(a, 2, 4) + 0.06 * S1(a, 4, 5));
    const sm = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
    const film = (a, r) => { const e = Math.max(0, (r - edge(a) + 0.0026) / 0.0026); return 0.0017 * Math.sqrt(Math.max(0, 1 - Math.min(1, e) ** 2)) + 0.0046 * sm(1.08, 0.66, r / thick(a)) + 0.00022 * S1(a, 6, 1) * sm(0.2, 0.7, r / edge(a)) * (e > 0 ? 0 : 1); };
    const L = this.toLocal(fromWorld), landX = HALF + (L.x - HALF) * 0.4, landZ = HALF + (L.z - HALF) * 0.4, y0 = this._bed(landX, landZ);
    // the bed is read once, where the egg lands
    const bed = new Float32Array((RN + 1) * AN);
    for (let j = 0; j <= RN; j++) for (let i = 0; i < AN; i++) { const a = i / AN * Math.PI * 2, r = (j / RN) ** 0.9 * edge(a); bed[j * AN + i] = this._bed(landX + Math.cos(a) * r, landZ + Math.sin(a) * r) - y0; }
    for (let n = 0; n < 14; n++) {
      const b0 = bed.slice(); let c0 = 0; for (let i = 0; i < AN; i++) c0 += b0[AN + i] / AN;
      for (let j = 0; j <= RN; j++) for (let i = 0; i < AN; i++) {
        if (!j) { bed[i] = c0; continue; }
        const l = b0[j * AN + (i + AN - 1) % AN], r = b0[j * AN + (i + 1) % AN], u = b0[(j - 1) * AN + i], d = b0[Math.min(RN, j + 1) * AN + i];
        const w = Math.min(3, RN / j / 2); bed[j * AN + i] = (b0[j * AN + i] + (l + r) * w + u + d) / (3 + 2 * w);
      }
    }
    let mean = 0; for (const b of bed) mean += b; mean /= bed.length;
    const bedAt = (a, r) => { const fj = Math.min(RN - 1e-3, (Math.min(1, r / edge(a))) ** (1 / 0.9) * RN), fi = ((a / (Math.PI * 2)) % 1 + 1) % 1 * AN, j = fj | 0, i = Math.min(AN - 1, fi | 0), k = (i + 1) % AN, u = fi - i, w = fj - j;
      return (bed[j * AN + i] * (1 - u) + bed[j * AN + k] * u) * (1 - w) + (bed[(j + 1) * AN + i] * (1 - u) + bed[(j + 1) * AN + k] * u) * w; };
    const pool = (b) => Math.min(0.0042, Math.max(0, (mean - b) * 0.55));
    const geo = new THREE.BufferGeometry(), P = new Float32Array((RN + 1) * AN * 2 * 3), ix = [], O = (RN + 1) * AN;
    for (let j = 0; j < RN; j++) for (let i = 0; i < AN; i++) { const k = (i + 1) % AN, a = j * AN + i, b = j * AN + k, c = a + AN, e = b + AN; ix.push(a, b, c, b, e, c, O + a, O + c, O + b, O + b, O + c, O + e); }
    for (let i = 0; i < AN; i++) { const k = (i + 1) % AN, a = RN * AN + i, b = RN * AN + k; ix.push(a, b, O + a, b, O + b, O + a); }
    geo.setAttribute('position', new THREE.BufferAttribute(P, 3)); geo.setIndex(ix);
    const pose = (k, fall) => {      // k: how far it has spread, fall: hanging in the air
      const sr = 0.40 + 0.60 * k, hh = 1 + 1.9 * (1 - k);
      for (let j = 0; j <= RN; j++) for (let i = 0; i < AN; i++) {
        const a = i / AN * Math.PI * 2, r = (j / RN) ** 0.9 * edge(a), q = j * AN + i, b = bed[q] * k, h = (film(a, r) + pool(bed[q]) * k) * hh, x = Math.cos(a) * r * sr, z = Math.sin(a) * r * sr;
        P[q * 3] = x; P[q * 3 + 1] = b + h + 0.0004; P[q * 3 + 2] = z;
        P[(O + q) * 3] = x; P[(O + q) * 3 + 1] = b + 0.0003 - fall * h * 1.1; P[(O + q) * 3 + 2] = z;
      }
      geo.attributes.position.needsUpdate = true; geo.computeVertexNormals(); geo.computeBoundingSphere();
    };
    pose(0, 1);
    const white = new THREE.Mesh(geo, new THREE.MeshPhysicalMaterial({ color: 0xfffaea, roughness: 0.06, transmission: 0.9, thickness: 0.004, ior: 1.36, attenuationColor: new THREE.Color(1, 0.95, 0.78), attenuationDistance: 0.03,
      clearcoat: 1, clearcoatRoughness: 0.06, transparent: true, envMapIntensity: 1.1 }));
    const yg = new THREE.SphereGeometry(0.0148, 64, 40), yp = yg.attributes.position, yc = new Float32Array(yp.count * 3), c1 = new THREE.Color(0xf6a41e), c2 = new THREE.Color(0xe07a0c), cc = new THREE.Color();
    for (let i = 0; i < yp.count; i++) {   // a sac of yolk: flat underneath, sagging into its shoulders, never a ball
      const x = yp.getX(i), y = yp.getY(i), z = yp.getZ(i), t = y / 0.0148, a = Math.atan2(z, x), sag = 1 + 0.07 * (1 - t * t) + 0.016 * Math.sin(a * 2 + ph[0]) + 0.010 * Math.sin(a * 3 + ph[2]);
      yp.setXYZ(i, x * sag, y > 0 ? y * 0.73 : y * 0.34, z * sag); cc.copy(c1).lerp(c2, sm(0.75, -0.1, t)); cc.toArray(yc, i * 3);
    }
    yg.setAttribute('color', new THREE.BufferAttribute(yc, 3)); yg.computeVertexNormals();
    const yolk = new THREE.Mesh(yg, new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.3, clearcoat: 0.8, clearcoatRoughness: 0.12, sheen: 0.4, sheenColor: new THREE.Color(1, 0.75, 0.35) }));
    yolk.castShadow = true;
    const grp = new THREE.Group(), cord = new THREE.MeshStandardMaterial({ color: 0xf7f1e2, roughness: 0.45 }), ca = Math.random() * 6.28;
    const cords = [0, 1].map((q) => {
      const pts = []; for (let i = 0; i <= 26; i++) { const t = i / 26, w = 0.0006 * (1 - t * 0.6); pts.push(new THREE.Vector3(0.0135 + t * 0.0078, 0.0017 + Math.sin(t * 15) * w - t * 0.0007, Math.cos(t * 15) * w + Math.sin(t * 3 + q) * 0.0013)); }
      const m = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 60, 0.00052, 7), cord); m.rotation.y = ca + q * (Math.PI + 0.3); return m;
    });
    const seat = 0.0058; yolk.position.set(0.0012, seat, -0.0008); grp.add(white, yolk, ...cords);
    this.k.scene.add(grp);
    grp.position.copy(fromWorld);
    const land = this.toWorld(new THREE.Vector3(landX, y0, landZ)), p0 = fromWorld.clone();
    let vy = 0;
    // height of the egg's skin over a point in the bowl (local), for whatever ends up floating on it
    const topAt = (x, z) => { const dx = x - landX, dz = z - landZ, a = Math.atan2(dz, dx), r = Math.hypot(dx, dz); if (r > edge(a)) return this.heightLocal(x, z); const b = bedAt(a, r); return y0 + b + film(a, r) + pool(b) + 0.0004; };
    const bits = this.eggBits = { grp, white, yolk, cords, topAt, land: new THREE.Vector3(landX, 0, landZ), absorbed: 0 };
    return new Promise((res) => {
      let landed = false;
      bits.update = (dt) => {
        if (landed) return;
        vy -= 9.81 * dt; grp.position.y += vy * dt;
        grp.position.x += (land.x - p0.x) * dt * 3.2; grp.position.z += (land.z - p0.z) * dt * 3.2;
        grp.scale.y = 1 + Math.min(0.5, -vy * 0.1);
        if (grp.position.y > land.y) return;
        landed = true; grp.position.copy(land); grp.scale.y = 1;
        this.game.audio.play('squeeze', { vol: 0.35, rate: 1.4 });
        tween(0.55, (k) => { pose(k, 1 - Math.min(1, k * 5)); const w = Math.sin(k * 11) * (1 - k); yolk.scale.set(1 + w * 0.10, 1 - w * 0.16, 1 + w * 0.10); yolk.position.y = seat + bed[0] * k; for (const c of cords) c.scale.setScalar(0.4 + 0.6 * k); }, ease.out).then(res);
      };
    });
  }

  /** First whisk strokes break the yolk and the egg becomes batter. */
  async absorbEgg() {
    const b = this.eggBits;
    if (!b || b.absorbing) return;
    b.absorbing = true;
    for (const m of [b.yolk.material, b.cords[0].material]) { m.transparent = true; m.needsUpdate = true; }
    this.addEgg(b.land);
    await tween(0.6, (k) => { b.white.material.opacity = 1 - k; b.yolk.material.opacity = 1 - k; b.yolk.scale.set(1 + k * 0.6, 1 - k * 0.7, 1 + k * 0.6); for (const c of b.cords) c.material.opacity = 1 - k; });
    b.grp.removeFromParent();
    this.eggBits = null;
  }
}

export { BOWL, HALF as BOWL_HALF };
