import { wake } from '../core/activity.js';
import { moving } from '../game/motion.js';
import * as THREE from 'three';
import { RectAreaLightUniformsLib } from 'three/addons/lights/RectAreaLightUniformsLib.js';
import { loadGLTF, loadHDR, B } from '../core/assets.js';
import { RainMaps } from './rainglass.js';
import { clothWave } from './cloth.js';
import { SunMotes } from '../fx/motes.js';
import { finishAll, loadSurfaces, relay } from './surfaces.js';
import { HDRLoader } from 'three/addons/loaders/HDRLoader.js';

// sun: 24° above the horizon, coming in from the balcony (+x) and a little from the front (-y)
const SUN_ELEV = THREE.MathUtils.degToRad(24), SUN_AZ = THREE.MathUtils.degToRad(30); // three.js azimuth from +x toward +z
const SUN_DIR = new THREE.Vector3(Math.cos(SUN_ELEV) * Math.cos(SUN_AZ), Math.sin(SUN_ELEV), Math.cos(SUN_ELEV) * Math.sin(SUN_AZ));
const SUN_YAW = THREE.MathUtils.degToRad(36) - SUN_AZ; // panorama sun azimuth minus the wanted one

/** Door / hinge controller with spring physics and drag-to-open. */
class Hinge {
  constructor(node, axis, sign, max, audio, sounds = {}) {
    Object.assign(this, { node, axis, sign, max, audio, sounds });
    this.base = node.rotation[axis];
    this.angle = 0; this.vel = 0; this.target = 0; this.drag = null;
    this.open = false;
  }
  set(a) { this.target = THREE.MathUtils.clamp(a, 0, this.max); }
  /** closed this instant, without a sound */
  shut() { this.target = this.angle = this.vel = 0; this.open = this.wide = false; this.node.rotation[this.axis] = this.base; }
  toggle(force) { const o = force ?? this.target < this.max * 0.5; this.set(o ? this.max : 0); moving.swing?.(this.node, o); }
  update(dt) {
    const k = 60, c = 13;
    const f = (this.target - this.angle) * k - this.vel * c;
    this.vel += f * dt;
    const prev = this.angle;
    this.angle += this.vel * dt;
    if (this.angle < 0) { if (this.vel < -0.6) this.audio?.play(this.sounds.close || 'cabinet', { vol: Math.min(1, -this.vel * 0.25) }); this.angle = 0; this.vel = 0; }
    if (this.angle > this.max) { this.angle = this.max; this.vel = -this.vel * 0.2; }
    const wasOpen = this.open;
    this.open = this.angle > 0.05;
    if (this.open && !wasOpen && prev <= 0.05) this.audio?.play(this.sounds.open || 'cabinet', { vol: 0.6 });
    this.node.rotation[this.axis] = this.base + this.angle * this.sign;
    if (Math.abs(this.vel) > 1e-3 || Math.abs(this.target - this.angle) > 1e-3) wake();
  }
}

export class Apartment {
  constructor(engine, audio, input) {
    this.engine = engine; this.audio = audio; this.input = input;
    this.scene = new THREE.Scene();
    this.root = new THREE.Group();
    this.scene.add(this.root);
    this.nodes = {};
    this.hinges = {};
    this.curtains = [];
    this.time = 0;
    this.rain = 0;          // clear afternoon; the move-in cinematic turns the rain on
    this.stations = {};
  }

  async load() {
    RectAreaLightUniformsLib.init();
    const [g, dr, bg] = await Promise.all([loadGLTF('/assets/models/apartment.glb'), loadGLTF('/assets/models/dressing.glb'), loadHDR('/assets/hdri/chinese_garden_2k.hdr'), loadSurfaces(this.engine.renderer)]);
    this.root.add(g.scene);
    this.scene.background = bg;
    this.scene.backgroundIntensity = 2.1;            // a bright summer garden: overexposed the way an interior drawing leaves it
    this.scene.backgroundBlurriness = 0.0;
    // the garden's sun sits at 36° in the panorama; this turns it to the balcony side so the
    // window view, the reflection probe and the key light all agree
    this.scene.backgroundRotation.set(0, SUN_YAW, 0);
    this.rainMaps = new RainMaps(this.engine.renderer, 1024);
    const rainMat = this.rainMaps.material();
    const curtainUniforms = { uTime: { value: 0 }, uWind: { value: 0.012 } };
    this.curtainUniforms = curtainUniforms;

    g.scene.traverse((o) => {
      if (o.name) this.nodes[o.name] = o;
      if (!o.isMesh) return;
      if (/^Pendant_/.test(o.name)) { o.visible = false; o.raycast = () => {}; return; }              // nothing hangs over the table
      o.castShadow = !/^(Curtain_|Ceiling$|CeilingLight|Floor_)/.test(o.name); o.receiveShadow = true;
      const m = o.material;
      for (const t of [m.map, m.normalMap, m.roughnessMap, m.metalnessMap, m.aoMap]) if (t) t.anisotropy = 16;   // crisp at grazing angles (capped by the GPU)
      const n = o.name;
      if (n.startsWith('RainGlass')) {
        o.material = rainMat; o.castShadow = false;
        this._planarUV(o, 0.8);
      } else if (m.name === 'OvenGlassTint') {
        o.material = new THREE.MeshPhysicalMaterial({ color: 0x3a2a20, metalness: 0, roughness: 0.04, transmission: 0.82, thickness: 0.004, ior: 1.5, envMapIntensity: 1.2 });
        o.castShadow = false;
        this.ovenGlass = o;
      } else if (m.transparent || m.name.includes('Glass') || m.name.includes('Plastic') && m.opacity < 1) {
        const pm = new THREE.MeshPhysicalMaterial({ color: m.color, roughness: Math.min(m.roughness, 0.1), metalness: 0, transmission: 0.9, thickness: 0.006, ior: 1.5 });
        if (m.name.includes('Crisper') || m.name.includes('Pocket')) { pm.roughness = 0.25; pm.transmission = 0.7; }
        o.material = pm; o.castShadow = false;
      } else if (m.name === 'BulbWarm') {
        m.emissiveIntensity = 8; o.castShadow = false;
      } else if (m.name === 'OvenElement') {
        this.ovenElement = m; m.emissive = new THREE.Color(1.0, 0.32, 0.06); m.emissiveIntensity = 0;
        o.castShadow = false;
      } else if (m.name === 'FridgeChampagne') {
        m.envMapIntensity = 1.3;
      } else if (m.name === 'Stainless' || m.name === 'Chrome') {
        m.envMapIntensity = 1.4;
      }
      if (o.userData.cloth === 'curtain') {
        o.material = o.material.clone();
        o.material.side = THREE.DoubleSide;
        clothWave(o, curtainUniforms);
        this.curtains.push(o);
      }
    });
    g.scene.add(dr.scene);                    // the lived-in layer: scans and artist models placed by build_dressing.py
    // the flat's palette: painted sage joinery, warm earth-plaster walls, butter enamel, handmade cream tile
    const PALETTE = { CabinetCream: 0x8fa58c, CabinetCreamShadow: 0x5d6f5e, TileGlaze: 0xe9e6d6, FridgeChampagne: 0xe8d9b8, Wall: 0xe6d8bd, SkirtingWhite: 0x9a7650 };
    const tinted = new Set();
    g.scene.traverse((o) => { if (o.isMesh) for (const m of [o.material].flat()) if (PALETTE[m.name] && !tinted.has(m)) { tinted.add(m); m.color.set(PALETTE[m.name]); } });
    this._joinery(g.scene);
    finishAll(g.scene);
    this._canopy([g.scene, dr.scene]);
    this.baked = new URLSearchParams(location.search).has('lm') ? await this._lightmaps(g.scene) : false;
    this._lights();
    if (this.baked) {
      // sky light and window light are in the bake; real-time lights stay for speculars and dynamic shadows
      this.balconyLight.intensity = 0; this.kitchenWinLight.intensity = 0; this.hemi.intensity = 0;
      this.sun.intensity = 0.32;
    }
    this._hollow(); this._hinges();
    this._clock();
    this._stations();
    return this;
  }

  /** Three different old woods where one new veneer used to be: cupboards of worn boards, a scrubbed table, a knotty floor. */
  _joinery(root) {
    const mats = new Map(), pick = (o, m) => (/^FloorWood$/.test(m.name) ? ['floor', 1, 1, {}] : /^Oak$/.test(m.name) ? (/^(Table_|LowTable|Bed_|HHome)/.test(o.name) || /^(Table_|LowTable|Bed_)/.test(o.parent?.name || '') ? ['table', 0.49 / 1.15, 0.49 / 0.62, {}] : ['boards', 0.49 / 1.1, 0.49 / 0.55, {}]) : null);
    root.traverse((o) => {
      if (!o.isMesh || Array.isArray(o.material)) return; const w = pick(o, o.material); if (!w) return; const id = o.material.uuid + w[0];
      if (!mats.has(id)) mats.set(id, relay(o.material.clone(), ...w)); o.material = mats.get(id);
    });
  }

  /** Cycles-baked lightmaps: layer A = sky (direct+bounce), layer B = pendant bounce. Mixed live. */
  async _lightmaps(root) {
    const need = new Set();
    root.traverse((o) => { if (o.isMesh && o.userData.lm != null && o.geometry.attributes.uv1) need.add(o.userData.lm); });
    if (!need.size) return false;
    const loader = new HDRLoader().setDataType(THREE.HalfFloatType);
    const load = (f) => new Promise((res) => loader.load(f, res, undefined, () => res(null)));
    const maps = {};
    await Promise.all([...need].map(async (k) => {
      const [a, b] = await Promise.all([load(`/assets/lightmaps/lmA${k}.hdr`), load(`/assets/lightmaps/lmB${k}.hdr`)]);
      for (const t of [a, b]) if (t) {
        Object.assign(t, { flipY: false, channel: 1, colorSpace: THREE.LinearSRGBColorSpace, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: false });
        t.needsUpdate = true;
      }
      maps[k] = { a, b };
    }));
    const U = this.lmUniforms = { uDay: { value: 1 }, uLamp: { value: 1 } };
    const cache = new Map();
    const bakeMat = (m, k) => {
      const key = m.uuid + ':' + k;
      if (cache.has(key)) return cache.get(key);
      const mm = maps[k];
      if (!mm?.a || m.transparent || m.transmission > 0) { cache.set(key, m); return m; }
      const c = m.clone();
      c.lightMap = mm.a; c.lightMapIntensity = Math.PI;
      const lb = mm.b || mm.a;
      c.onBeforeCompile = (sh) => {
        Object.assign(sh.uniforms, U, { lightMapB: { value: lb } });
        sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uDay, uLamp; uniform sampler2D lightMapB;')
          .replace('#include <lights_fragment_maps>', THREE.ShaderChunk.lights_fragment_maps.replace(
            'vec3 lightMapIrradiance = lightMapTexel.rgb * lightMapIntensity;',
            'vec3 lightMapIrradiance = (lightMapTexel.rgb * uDay + texture2D( lightMapB, vLightMapUv ).rgb * uLamp) * lightMapIntensity;'));
      };
      c.customProgramCacheKey = () => 'lm2';
      cache.set(key, c);
      return c;
    };
    let n = 0;
    root.traverse((o) => {
      if (!o.isMesh || o.userData.lm == null || !o.geometry.attributes.uv1) return;
      o.material = Array.isArray(o.material) ? o.material.map((m) => bakeMat(m, o.userData.lm)) : bakeMat(o.material, o.userData.lm);
      n++;
    });
    console.info('lightmapped meshes', n);
    return n > 0;
  }

  _planarUV(mesh, scale) {
    const geo = mesh.geometry;
    geo.computeBoundingBox();
    const s = new THREE.Vector3(); geo.boundingBox.getSize(s);
    const pos = geo.attributes.position;
    const uv = new Float32Array(pos.count * 2);
    mesh.updateWorldMatrix(true, false);
    const v = new THREE.Vector3();
    const facingX = s.x < s.z;
    for (let i = 0; i < pos.count; i++) {
      v.fromBufferAttribute(pos, i).applyMatrix4(mesh.matrixWorld);
      uv[i * 2] = (facingX ? v.z : v.x) / scale;
      uv[i * 2 + 1] = v.y / scale;
    }
    geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  }

  /** A tree outside the balcony, seen only as its shadow: leaves flicker across the sun patches on wall and floor. */
  _canopy(src) {
    const find = (re) => { let m = null; src.forEach((r) => r.traverse((o) => { if (o.isMesh && re.test(o.name)) m = o; })); return m; };
    // [x, y, z] the spot each bough shades (wall, pantry, fridge, cabinet, floor), how far out it hangs, size, lean, turn
    const sets = [[find(/^fern_02_b/), [[0, 2.72, 1.95, 7.0, 1.25, 1.9, 0.4], [1.30, 3.2, 2.22, 6.8, 1.3, 2.5, 3.1], [2.62, 2.6, 1.38, 6.2, 1.05, 1.2, 4.4], [4.6, 1.5, 0, 6.0, 1.6, 2.4, 5.9], [1.1, 1.2, 0.72, 7.4, 1.3, 1.1, 3.9]]],
      [find(/^potted_plant_02_leaves/), [[0.2, 1.75, 2.1, 6.6, 1.5, 2.8, 1.9], [1.95, 2.58, 0.72, 6.6, 1.25, 2.2, 5.2], [0.5, 2.7, 0.72, 7.2, 1.1, 1.6, 0.9], [2.80, 3.2, 2.12, 6.4, 1.2, 2.9, 2.2], [5.6, 2.2, 0, 6.4, 1.6, 2.4, 1.2]]]].filter(([m]) => m);
    const q = new THREE.Quaternion(), e = new THREE.Euler(), m = new THREE.Matrix4(), off = new THREE.Vector3(), sc = new THREE.Vector3();
    const ims = sets.map(([leaf, boughs]) => {
      const im = new THREE.InstancedMesh(leaf.geometry, new THREE.MeshBasicMaterial({ map: leaf.material.map, alphaTest: 0.5, side: THREE.DoubleSide, colorWrite: false, depthWrite: false }), boughs.length);
      leaf.geometry.computeBoundingBox();
      Object.assign(im, { castShadow: true, receiveShadow: false, frustumCulled: false, renderOrder: -5 });
      this.scene.add(im);
      return { im, boughs, c: leaf.geometry.boundingBox.getCenter(new THREE.Vector3()) };
    });
    this.canopy = { t: 0, step: (dt) => {
      const t = (this.canopy.t += dt);
      for (const { im, boughs, c } of ims) {
        boughs.forEach(([x, y, z, d, k, lean, turn], i) => {
          const w = 0.035 * (0.5 + 0.5 * Math.sin(t * 0.23 + i));                       // gusts come and go
          e.set(lean + Math.sin(t * 0.9 + i * 1.7) * w, turn + Math.sin(t * 0.6 + i * 2.3) * w, Math.sin(t * 1.3 + i) * w * 1.4); q.setFromEuler(e);
          off.copy(c).multiplyScalar(-k).applyQuaternion(q);
          im.setMatrixAt(i, m.compose(B(x, y, z).addScaledVector(SUN_DIR, d).add(off), q, sc.setScalar(k)));
        });
        im.instanceMatrix.needsUpdate = true;
      }
    } };
    this.canopy.step(0);
  }

  _lights() {
    const s = this.scene;
    // the key: low golden sun through the balcony door, long patches over floor, table and back wall. Direction
    // matches the panorama's sun.
    const sun = this.sun = new THREE.DirectionalLight(0xfff0da, 4.15);
    const tgt = B(3.6, 1.6, 0.8);
    sun.position.copy(tgt).addScaledVector(SUN_DIR, 12); sun.target.position.copy(tgt);
    sun.castShadow = true;
    Object.assign(sun.shadow.camera, { left: -4.6, right: 4.6, top: 3.4, bottom: -3.4, near: 4, far: 22 });
    sun.shadow.mapSize.set(4096, 4096); sun.shadow.bias = -0.00008; sun.shadow.normalBias = 0.0045; sun.shadow.radius = 1.8;
    s.add(sun, sun.target);
    // the kitchen window behind the table: this is the light food is photographed in, low, warm and from behind, so
    // crumb, cream and steam glow at their edges
    const key = this.windowKey = new THREE.SpotLight(0xffecd2, 46, 0, 0.36, 0.75, 2);
    key.position.copy(B(0.78, 3.55, 2.02)); key.target.position.copy(B(1.58, 1.32, 0.76)); key.castShadow = true;
    key.shadow.mapSize.set(2048, 2048); key.shadow.bias = -0.00012; key.shadow.normalBias = 0.002; key.shadow.radius = 2.6;   // a cookie is 9 mm tall: more bias than this and its shadow is gone
    Object.assign(key.shadow.camera, { near: 0.6, far: 4 });
    s.add(key, key.target);
    // sky through both openings, clearly blue: this is what colours the shade
    const bal = this.balconyLight = new THREE.RectAreaLight(0xa3c0ff, 2.3, 2.3, 1.95);
    bal.position.copy(B(6.98, 1.6, 1.03)); bal.lookAt(B(3, 1.6, 0.9)); s.add(bal);
    const kw = this.kitchenWinLight = new THREE.RectAreaLight(0xb8d0ff, 4, 0.68, 0.62);
    kw.position.copy(B(0.7, 3.10, 1.57)); kw.lookAt(B(0.7, 1.5, 1.2)); s.add(kw);
    // the kitchen light, up at the ceiling: a soft pool on the table by day (the evening light is lampOn(true, true))
    this.pendantBase = 1.6;
    const pend = this.pendant = new THREE.SpotLight(0xffc48c, this.pendantBase, 0, 1.25, 1, 2);
    pend.position.copy(B(1.6, 1.3, 2.3)); pend.target.position.copy(B(1.6, 1.3, 0.72));
    s.add(pend, pend.target);
    const pendFill = this.pendantFill = new THREE.PointLight(0xffcf9e, 0.12, 4, 2);
    pendFill.position.copy(B(1.6, 1.3, 2.05)); s.add(pendFill);
    // a strip of warm light under the crockery cupboard: this is where you choose the plate
    const strip = new THREE.SpotLight(0xffd3a0, 0.62, 1.5, 1.25, 1, 2);
    strip.position.copy(B(2.84, 0.27, 1.095)); strip.target.position.copy(B(2.84, 0.2, 0.6)); s.add(strip, strip.target);
    // one appliance light, moved to whichever interior glows (fridge opened, oven baking)
    const app = this.applianceLight = new THREE.PointLight(0xeaf4ff, 0, 1.2, 2);
    s.add(app);
    this.ovenHeat = 0;
    // air: violet-blue from above, honey bounced off the sunlit floor
    const hemi = this.hemi = new THREE.HemisphereLight(0x9cb0f2, 0xd79a62, 0.36); s.add(hemi);
    this.lampOn(true);
    // visible sunbeams through the two openings, and dust turning in them
    const kdir = key.position.clone().sub(key.target.position).normalize();
    s.userData.shafts = [[
      { dir: SUN_DIR, axis: 'x', at: 6.95, across: [-2.78, -0.42], y: [0.1, 2.04], color: new THREE.Color(1.0, 0.72, 0.42).multiplyScalar(1.5), bar: [-1.6, 0.035] },
      { dir: kdir, axis: 'z', at: -3.18, across: [0.38, 1.02], y: [1.27, 1.88], color: new THREE.Color(1.0, 0.86, 0.66).multiplyScalar(1.1), bar: [0.7, 0.016] },
    ], 0.085];
    this.motes = new SunMotes(s.userData.shafts[0], this.engine.lite ? 200 : 900);
    s.add(this.motes.points);
  }

  lampOn(on, evening = false) {
    this.lamp = on; this.evening = evening;
    this.pendantBase = evening ? 13 : 1.6;
    this.pendant.intensity = on ? this.pendantBase : 0;
    this.pendantFill.intensity = on ? (evening ? 1.5 : 0.18) : 0;
    if (this.lmUniforms) this.lmUniforms.uLamp.value = on ? 1 : 0;
  }

  /** The tall cupboard was modelled as a block: take its front off and give it an inside, so there is something behind the doors. */
  _hollow() {
    const c = this.nodes.Pantry_Carcass, inner = this.nodes.Pantry_Inner; if (!c) return; if (inner) inner.visible = false; c.updateWorldMatrix(true, false);
    const g = c.geometry.index ? c.geometry.toNonIndexed() : c.geometry.clone(), M = c.matrixWorld, inv = M.clone().invert(), box = new THREE.Box3().setFromObject(c), T = 0.018, P = [], N = [], U = [], v = [0, 1, 2].map(() => new THREE.Vector3()), n = new THREE.Vector3(), pa = g.attributes.position, na = g.attributes.normal, ua = g.attributes.uv;
    for (let i = 0; i < pa.count; i += 3) { v.forEach((q, j) => q.fromBufferAttribute(pa, i + j).applyMatrix4(M)); n.copy(v[1]).sub(v[0]).cross(new THREE.Vector3().copy(v[2]).sub(v[0])).normalize(); if (n.x > 0.9 && v[0].x > box.max.x - 0.004) continue; for (let j = i; j < i + 3; j++) { P.push(pa.getX(j), pa.getY(j), pa.getZ(j)); N.push(na.getX(j), na.getY(j), na.getZ(j)); U.push(ua.getX(j), ua.getY(j)); } }
    const { min: a, max: b } = box, quad = (o, e1, e2, uv) => { const nn = new THREE.Vector3().crossVectors(e1, e2).normalize().transformDirection(inv), at = [[0, 0], [1, 0], [1, 1], [0, 0], [1, 1], [0, 1]]; for (const [s, t] of at) { const w = o.clone().addScaledVector(e1, s).addScaledVector(e2, t), l = w.clone().applyMatrix4(inv); P.push(l.x, l.y, l.z); N.push(nn.x, nn.y, nn.z); U.push(...uv(w)); } }, V = (x, y, z) => new THREE.Vector3(x, y, z), side = (w) => [w.x / 0.8 + 0.37, w.y / 0.8], back = (w) => [w.z / 0.8 + 0.11, w.y / 0.8], flat = (w) => [w.x / 0.8 + 0.2, w.z / 0.8];
    const x0 = a.x + 0.008, y0 = a.y + T, y1 = b.y - T, z0 = a.z + T, z1 = b.z - T, dx = b.x - x0, dy = y1 - y0, dz = z1 - z0;
    quad(V(x0, y0, z1), V(0, 0, -dz), V(0, dy, 0), back); quad(V(x0, y0, z0), V(dx, 0, 0), V(0, dy, 0), side); quad(V(b.x, y0, z1), V(-dx, 0, 0), V(0, dy, 0), side); quad(V(x0, y0, z1), V(dx, 0, 0), V(0, 0, -dz), flat); quad(V(x0, y1, z0), V(dx, 0, 0), V(0, 0, dz), flat);
    for (const [y, z, h, d] of [[a.y, b.z, T, b.z - a.z], [y1, b.z, T, b.z - a.z], [y0, b.z, dy, T], [y0, z0, dy, T]]) quad(V(b.x, y, z), V(0, 0, -d), V(0, h, 0), back);
    const f = new THREE.BufferGeometry(); f.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); f.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); f.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); c.geometry = f;
  }

  _hinges() {
    const N = this.nodes, a = this.audio;
    const add = (name, axis, sign, max, snd) => { if (N[name]) this.hinges[name] = new Hinge(N[name], axis, sign, max, a, snd); };
    add('Fridge_Door', 'y', 1, 1.75, { open: 'fridge_open', close: 'fridge_close' });
    add('Fridge_FreezerDoor', 'y', 1, 1.6, { open: 'fridge_open', close: 'fridge_close' });
    add('Pantry_DoorL', 'y', -1, 1.9); add('Pantry_DoorR', 'y', 1, 1.9);
    add('Cab_SinkL', 'y', -1, 1.6); add('Cab_SinkR', 'y', 1, 1.6); add('Cab_Stove', 'y', 1, 1.6);
    add('Cab_Upper0', 'y', -1, 1.6); add('Cab_Upper1', 'y', 1, 1.6);
    add('Shokki_GlassDoor0', 'y', 1, 1.7); add('Shokki_GlassDoor1', 'y', -1, 1.7);
    add('Shokki_LowDoor0', 'y', 1, 1.6); add('Shokki_LowDoor1', 'y', -1, 1.6);
    add('Oven_Door', 'x', 1, 1.45, { open: 'cabinet', close: 'oven_close' });
    add('Entrance_Door', 'y', 1, 1.6, { open: 'door_open', close: 'door_open' });
  }

  _stations() {
    const S = (name, pos, target, fov = 42) => { this.stations[name] = { name, pos, target, fov }; };
    S('overview', B(2.95, 0.42, 1.62), B(1.25, 2.55, 0.92), 50);
    S('fridge', B(2.62, 1.55, 1.3), B(2.62, 2.85, 0.72), 44);
    S('fridgeDoor', B(2.63, 1.67, 1.29), B(2.64, 2.55, 1.215), 40);      // the recipe magnets, face on
    S('fridgeIn', B(2.45, 1.95, 1.05), B(2.62, 2.9, 0.6), 46);
    S('pantry', B(1.35, 1.9, 1.35), B(0.25, 1.9, 0.95), 46);
    S('pantryIn', B(1.05, 1.9, 1.25), B(0.2, 1.9, 0.95), 48);
    S('prep', B(1.6, 0.36, 1.26), B(1.6, 1.2, 0.71), 40);
    S('prepClose', B(1.6, 0.66, 1.06), B(1.6, 1.2, 0.72), 36);
    S('oven', B(3.02, 2.05, 1.12), B(3.12, 2.95, 0.97), 38);
    S('ovenClose', B(3.08, 2.40, 1.13), B(3.12, 2.95, 0.955), 34);       // from a little above: you look down into the tray, not at its lip
    S('plates', B(2.84, 0.93, 1.33), B(2.84, 0.235, 0.89), 38);   // the plates waiting on the cupboard, the display above
    S('table', B(1.6, 0.5, 1.12), B(1.6, 1.25, 0.74), 34);
    S('gallery', B(4.55, 1.85, 1.35), B(4.55, 3.2, 1.38), 46);
    S('hhHome', B(5.7, 1.95, 0.75), B(6.35, 2.75, 0.15), 42);
    S('entrance', B(2.35, 1.35, 1.42), B(0.6, 0.0, 0.98), 46);      // past the lantern, not into it
    S('sink', B(0.75, 1.9, 1.5), B(0.72, 2.95, 0.92), 44);
    S('hana', B(1.83, 1.13, 0.83), B(2.08, 1.27, 0.757), 30);      // close-up on the hedgehog at her table perch
  }

  pos(name) { const o = this.nodes[name]; if (!o) return new THREE.Vector3(); return o.getWorldPosition(new THREE.Vector3()); }

  /** Capture an interior reflection probe once lights/materials are ready. */
  captureEnvironment() {
    const r = this.engine.renderer;
    const rt = new THREE.WebGLCubeRenderTarget(256, { type: THREE.HalfFloatType });
    const cc = new THREE.CubeCamera(0.05, 30, rt);
    cc.position.copy(B(1.8, 1.6, 1.35));
    this.scene.add(cc);
    const bgI = this.scene.backgroundIntensity;
    cc.update(r, this.scene);
    const pm = new THREE.PMREMGenerator(r);
    const env = pm.fromCubemap(rt.texture).texture;
    this.scene.environment = env;
    this.scene.environmentIntensity = 0.5;
    this.scene.backgroundIntensity = bgI;
    rt.dispose(); pm.dispose(); this.scene.remove(cc);
  }

  /** The wall clock (Poly Haven) has separate hands: find how each is posed, then keep it on real local time. */
  _clock() {
    const find = (re) => { let o = null; this.scene.traverse((x) => { if (!o && re.test(x.name)) o = x; }); return o; };
    const body = find(/^wall_clock(_\d+)?$/), hands = { h: find(/^wall_clock_hours_hand/), m: find(/^wall_clock_minute_hand/), s: find(/^wall_clock_second_hand/) };
    if (!body || !hands.h || !hands.m || !hands.s) return;
    this.scene.updateMatrixWorld(true);
    const box = new THREE.Box3(), c = new THREE.Vector3();
    box.setFromObject(body).getCenter(c);
    const n = new THREE.Vector3(-1, 0, 0), up = new THREE.Vector3(0, 1, 0), right = new THREE.Vector3(0, 0, 1);   // face looks into the room (-x)
    this.clockHands = Object.entries(hands).map(([k, o]) => {
      const tip = box.setFromObject(o).getCenter(new THREE.Vector3()).sub(c);
      const rest = Math.atan2(tip.dot(right), tip.dot(up));                    // clockwise from twelve
      const pq = o.parent.getWorldQuaternion(new THREE.Quaternion()).invert();
      return { k, o, rest, q0: o.quaternion.clone(), axis: n.clone().applyQuaternion(pq) };
    });
    this._tick = -1;
  }

  _clockUpdate() {
    const d = new Date(Date.now() + (this.clockOffset || 0)), s = d.getSeconds() + d.getMilliseconds() / 1000;
    if (Math.floor(s) === this._tick) return;
    this._tick = Math.floor(s);                                                  // the second hand steps, like a real quartz movement
    const sec = Math.floor(s), min = d.getMinutes() + sec / 60, hr = (d.getHours() % 12) + min / 60;
    const ang = { s: sec / 60, m: min / 60, h: hr / 12 };
    for (const h of this.clockHands) {
      const q = new THREE.Quaternion().setFromAxisAngle(h.axis, -(ang[h.k] * Math.PI * 2 - h.rest));
      h.o.quaternion.copy(q).multiply(h.q0);
    }
  }

  update(dt) {
    this.time += dt;
    if (this.clockHands) this._clockUpdate();
    this.rainMaps?.update(dt, this.rain);
    this.canopy?.step(dt);
    this.curtainUniforms.uTime.value = this.time;
    this.motes?.update(dt, this.engine);
    for (const h of Object.values(this.hinges)) h.update(dt);
    const fd = this.hinges.Fridge_Door, app = this.applianceLight;
    const fridge = fd && (fd.open || fd.angle > 0.01);
    if (this.sit) {                                                  // somebody sits at the low table: the window's light falls on them
      app.position.copy(this.sit); app.color.setHex(0xffe0b4); app.distance = 5; app.decay = 1.2; app.intensity = 2.4;
    } else if (fridge) {
      app.position.copy(B(2.64, 2.69, 0.86)); app.color.setHex(0xfff0da); app.distance = 1.2; app.decay = 1.1;
      app.intensity = THREE.MathUtils.lerp(app.intensity, fd.open ? 0.3 : 0, 1 - Math.exp(-dt * 12));
    } else if (this.ovenHeat > 0.001) {
      app.position.copy(B(3.1, 2.95, 0.99)); app.color.setHex(0xff7a2a); app.distance = 0.9; app.decay = 2;
      app.intensity = 0.9 * this.ovenHeat;
    } else if (this.hood || this.hoodGlow > 0.004) {                 // the lamp in the cooker hood, on while something is on the stove
      this.hoodGlow = THREE.MathUtils.lerp(this.hoodGlow || 0, this.hood ? 1 : 0, 1 - Math.exp(-dt * 7));
      app.position.copy(B(1.95, 2.72, 1.70)); app.color.setHex(0xffdcae); app.distance = 1.9; app.decay = 1.6; app.intensity = 1.5 * this.hoodGlow;
      const lens = this.nodes.Hood_LightLens; if (lens?.isMesh) { if (!lens.userData.own) { lens.userData.own = true; lens.material = lens.material.clone(); } lens.material.emissive?.setRGB(1, 0.80, 0.55); lens.material.emissiveIntensity = 3.2 * this.hoodGlow; }
    } else if (this.work || this.workGlow > 0.004) {                 // a warm light over the bowl, so what is in it looks like food
      this.workGlow = THREE.MathUtils.lerp(this.workGlow || 0, this.work ? 1 : 0, 1 - Math.exp(-dt * 4)); const at = this.work?.(); if (at) app.position.copy(at);
      app.color.setHex(0xffe2ba); app.distance = 1.0; app.decay = 1.4; app.intensity = 0.42 * this.workGlow;
    } else app.intensity = 0;
    // lamp: faint living flicker of the bulb filament
    if (this.lamp) this.pendant.intensity = this.pendantBase * (1 + Math.sin(this.time * 31.0) * 0.004 + Math.sin(this.time * 2.3) * 0.006);
  }
}
