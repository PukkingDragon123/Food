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
    return this.ops([{ op: 'ball', c: [atLocal.x, this.heightLocal(atLocal.x, atLocal.z) + 0.004, atLocal.z], r: [0.03, 0.007, 0.026], color: ING.egg.color, lump: 0.0004, k: 0.008 },
      { op: 'contain', ...BOWL }]);
  }

  _gain(kind, g) { this.parts[kind] = (this.parts[kind] || 0) + g; this.grams += g; }

  /** Whisk / spatula stroke at a local point, moving by delta (local). */
  stroke(pLocal, dLocal, o = {}) {
    return this.ops([{ op: 'smudge', c: [pLocal.x, pLocal.y, pLocal.z], r: o.r ?? 0.02, delta: [dLocal.x, dLocal.y, dLocal.z], mix: o.mix ?? 0.3, puff: o.puff ?? 0,
      flourKeep: o.flourKeep ?? 0.9, toward: o.toward, towardK: o.towardK, bowl: BOWL }]);
  }

  /** Bring the dough together: pull toward the middle, smooth, then one round ball. */
  async gather() {
    const c = [HALF, 0.02, HALF];
    for (let i = 0; i < 3; i++) await this.ops([{ op: 'pinch', c, r: 0.09, amt: 0.12 }, { op: 'smooth', c, r: 0.09, s: 0.4 }, { op: 'contain', ...BOWL }]);
    const info = await this.vol.info();
    await this.ops([{ op: 'regather', c: [HALF, 0, HALF] }, { op: 'contain', ...BOWL }]);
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
    // flour dust: soft billows that hang in the light
    const c = document.createElement('canvas'); c.width = c.height = 64;
    const x = c.getContext('2d'); const gr = x.createRadialGradient(32, 32, 0, 32, 32, 32);
    gr.addColorStop(0, 'rgba(255,255,255,0.9)'); gr.addColorStop(0.5, 'rgba(255,255,255,0.35)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
    x.fillStyle = gr; x.fillRect(0, 0, 64, 64);
    const dg = new THREE.BufferGeometry();
    this.dustN = 220;
    dg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(this.dustN * 3), 3));
    dg.setAttribute('alpha', new THREE.BufferAttribute(new Float32Array(this.dustN), 1));
    dg.setAttribute('size', new THREE.BufferAttribute(new Float32Array(this.dustN), 1));
    const dm = new THREE.ShaderMaterial({
      uniforms: { map: { value: new THREE.CanvasTexture(c) }, uScale: { value: 1 } }, transparent: true, depthWrite: false,
      vertexShader: 'attribute float alpha; attribute float size; varying float vA; uniform float uScale; void main(){ vA = alpha; vec4 mv = modelViewMatrix * vec4(position,1.); gl_PointSize = size * uScale / -mv.z; gl_Position = projectionMatrix * mv; }',
      fragmentShader: 'uniform sampler2D map; varying float vA; void main(){ vec4 t = texture2D(map, gl_PointCoord); gl_FragColor = vec4(vec3(0.97,0.95,0.9), t.a * vA); }',
    });
    this.dust = new THREE.Points(dg, dm); this.dust.frustumCulled = false; this.dust.renderOrder = 3;
    this.k.scene.add(this.dust);
    this.dustP = Array.from({ length: this.dustN }, () => ({ life: 0, p: new THREE.Vector3(), v: new THREE.Vector3(), max: 1 }));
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

  _spawnDust(p, n, spread = 0.01) {
    for (let i = 0; i < n; i++) {
      const d = this.dustP.find((q) => q.life <= 0);
      if (!d) return;
      d.life = d.max = 1.2 + Math.random() * 1.4;
      d.p.copy(p).add(new THREE.Vector3((Math.random() - 0.5) * spread, Math.random() * 0.006, (Math.random() - 0.5) * spread));
      d.v.set((Math.random() - 0.5) * 0.05, 0.02 + Math.random() * 0.05, (Math.random() - 0.5) * 0.05);
      d.size = 0.02 + Math.random() * 0.03;
    }
  }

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
      const ops = [];
      for (const [kd, o] of Object.entries(by)) {
        const ing = ING[kd], x = o.x / o.g, z = o.z / o.g;
        const V = o.g / ing.density * 1e-6;
        const r = Math.max(0.004, Math.cbrt(V * 3 / (4 * Math.PI) / 0.5));
        const y = this.heightLocal(x, z);
        ops.push({ op: 'ball', c: [x + (Math.random() - 0.5) * 0.004, y - r * 0.15, z + (Math.random() - 0.5) * 0.004], r: [r * 1.25, r * 0.55, r * 1.25], color: ing.color,
          lump: ing.lump, k: ing.k + r * 0.6, seed: Math.random() * 99 });
        if (ing.flour) ops.push({ op: 'flour', c: [x, y + r * 0.4, z], r: r * 2.4, amt: ing.flour / 255 });
      }
      ops.push({ op: 'contain', ...BOWL });
      this.ops(ops);
    }
    // dust
    const pa = this.dust.geometry.attributes;
    this.dust.material.uniforms.uScale.value = this.game.engine.height * this.game.engine.renderer.getPixelRatio() * 0.9;
    this.dustP.forEach((d, i) => {
      if (d.life > 0) {
        d.life -= dt; d.v.multiplyScalar(Math.exp(-dt * 1.8)); d.v.y += dt * 0.004; d.p.addScaledVector(d.v, dt);
        const k = d.life / d.max;
        pa.position.setXYZ(i, d.p.x, d.p.y, d.p.z); pa.alpha.setX(i, Math.sin(Math.PI * k) * 0.22); pa.size.setX(i, d.size * (2 - k));
      } else pa.alpha.setX(i, 0);
    });
    pa.position.needsUpdate = true; pa.alpha.needsUpdate = true; pa.size.needsUpdate = true;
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

  /** Raw egg contents: clear glossy white with a domed yolk; spreads where it lands. */
  dropEgg(fromWorld) {
    const white = new THREE.Mesh(new THREE.SphereGeometry(0.022, 40, 20), new THREE.MeshPhysicalMaterial({
      color: 0xfffbf0, roughness: 0.04, transmission: 0.92, thickness: 0.006, ior: 1.36, clearcoat: 1, clearcoatRoughness: 0.05, transparent: true, envMapIntensity: 1.4 }));
    const wp = white.geometry.attributes.position;
    for (let i = 0; i < wp.count; i++) {   // uneven, thicker near the middle
      const x = wp.getX(i), y = wp.getY(i), z = wp.getZ(i);
      const a = Math.atan2(z, x), w = 1 + 0.18 * Math.sin(a * 3 + 1) + 0.09 * Math.sin(a * 7);
      wp.setXYZ(i, x * w, y, z * w * 0.86);
    }
    white.geometry.computeVertexNormals();
    const yolk = new THREE.Mesh(new THREE.SphereGeometry(0.0145, 40, 24), new THREE.MeshPhysicalMaterial({
      color: 0xf0a020, roughness: 0.16, clearcoat: 1, clearcoatRoughness: 0.08, sheen: 0.3, sheenColor: new THREE.Color(1, 0.8, 0.4), transparent: true }));
    const grp = new THREE.Group();
    grp.add(white, yolk);
    white.scale.set(0.55, 1.1, 0.55); yolk.position.y = 0.004;
    this.k.scene.add(grp);
    grp.position.copy(fromWorld);
    const L = this.toLocal(fromWorld);
    const landX = HALF + (L.x - HALF) * 0.4, landZ = HALF + (L.z - HALF) * 0.4;
    const land = this.toWorld(new THREE.Vector3(landX, this.heightLocal(landX, landZ) + 0.002, landZ));
    const p0 = fromWorld.clone();
    let vy = 0;
    const bits = this.eggBits = { grp, white, yolk, land: new THREE.Vector3(landX, 0, landZ), absorbed: 0 };
    return new Promise((res) => {
      let t = 0, landed = false;
      bits.update = (dt) => {
        if (!landed) {
          t += dt; vy -= 9.81 * dt;
          grp.position.y += vy * dt;
          grp.position.x += (land.x - p0.x) * dt * 3.2; grp.position.z += (land.z - p0.z) * dt * 3.2;
          white.scale.y = 1.1 + Math.min(0.5, -vy * 0.08);
          if (grp.position.y <= land.y) {
            landed = true; grp.position.copy(land);
            this.game.audio.play('squeeze', { vol: 0.35, rate: 1.4 });
            tween(0.5, (k) => { white.scale.set(0.55 + k * 1.05, 1.1 - k * 0.82, 0.55 + k * 0.95); yolk.position.y = 0.004 + Math.sin(k * Math.PI) * 0.002; }, ease.out).then(res);
          }
        }
      };
    });
  }

  /** First whisk strokes break the yolk and the egg becomes batter. */
  async absorbEgg() {
    const b = this.eggBits;
    if (!b || b.absorbing) return;
    b.absorbing = true;
    this.addEgg(b.land);
    await tween(0.6, (k) => { b.white.material.opacity = 1 - k; b.yolk.material.opacity = 1 - k; b.yolk.scale.set(1 + k * 0.6, 1 - k * 0.7, 1 + k * 0.6); });
    b.grp.removeFromParent();
    this.eggBits = null;
  }
}

export { BOWL, HALF as BOWL_HALF };
