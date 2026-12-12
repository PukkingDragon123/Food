import * as THREE from 'three';
import { RectAreaLightUniformsLib } from 'three/addons/lights/RectAreaLightUniformsLib.js';
import { loadGLTF, loadHDR, B } from '../core/assets.js';
import { RainMaps } from './rainglass.js';
import { HDRLoader } from 'three/addons/loaders/HDRLoader.js';

/** Door / hinge controller with spring physics and drag-to-open. */
class Hinge {
  constructor(node, axis, sign, max, audio, sounds = {}) {
    Object.assign(this, { node, axis, sign, max, audio, sounds });
    this.base = node.rotation[axis];
    this.angle = 0; this.vel = 0; this.target = 0; this.drag = null;
    this.open = false;
  }
  set(a) { this.target = THREE.MathUtils.clamp(a, 0, this.max); }
  toggle(force) { const o = force ?? this.target < this.max * 0.5; this.set(o ? this.max : 0); }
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
    this.rain = 0.85;
    this.stations = {};
  }

  async load() {
    RectAreaLightUniformsLib.init();
    const [g, bg] = await Promise.all([loadGLTF('/assets/models/apartment.glb'), loadHDR('/assets/hdri/residential_garden_2k.hdr')]);
    this.root.add(g.scene);
    this.scene.background = bg;
    this.scene.backgroundIntensity = 0.75;
    this.scene.backgroundBlurriness = 0.0;
    this.scene.backgroundRotation.set(0, Math.PI * 0.62, 0);
    this.rainMaps = new RainMaps(this.engine.renderer, 1024);
    const rainMat = this.rainMaps.material();
    const curtainUniforms = { uTime: { value: 0 }, uWind: { value: 0.012 } };
    this.curtainUniforms = curtainUniforms;

    g.scene.traverse((o) => {
      if (o.name) this.nodes[o.name] = o;
      if (!o.isMesh) return;
      o.castShadow = !/^(Pendant_|Curtain_|Ceiling$|CeilingLight|Floor_)/.test(o.name); o.receiveShadow = true;
      const m = o.material;
      if (m.map) m.map.anisotropy = 8;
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
      } else if (m.name === 'Washi') {
        o.material = new THREE.MeshPhysicalMaterial({ color: 0xf6ecd8, roughness: 0.9, emissive: new THREE.Color(1.0, 0.72, 0.42), emissiveIntensity: 0, side: THREE.DoubleSide, sheen: 0.4, sheenColor: new THREE.Color(1, 0.9, 0.75) });
        o.castShadow = false;
        this.washi = o.material;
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
        this._curtainShader(o, curtainUniforms);
        this.curtains.push(o);
      }
    });
    this.baked = new URLSearchParams(location.search).has('lm') ? await this._lightmaps(g.scene) : false;
    this._lights();
    if (this.baked) {
      // sky light and window light are in the bake; real-time lights stay for speculars and dynamic shadows
      this.balconyLight.intensity = 0; this.kitchenWinLight.intensity = 0; this.hemi.intensity = 0;
      this.sun.intensity = 0.32;
    }
    this._hinges();
    this._stations();
    return this;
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

  _curtainShader(mesh, uniforms) {
    const geo = mesh.geometry; geo.computeBoundingBox();
    const top = geo.boundingBox.max.y, len = geo.boundingBox.max.y - geo.boundingBox.min.y;
    mesh.material.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, uniforms, { uTop: { value: top }, uLen: { value: len } });
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nuniform float uTime, uWind, uTop, uLen;')
        .replace('#include <begin_vertex>', `#include <begin_vertex>
          float hh = clamp((uTop - position.y) / uLen, 0., 1.);
          float w = sin(uTime * 0.7 + position.x * 2.6 + position.z * 1.9) * 0.6 + sin(uTime * 1.9 + position.x * 9.0 - position.z * 7.0) * 0.25 + sin(uTime * 0.31) * 0.4;
          transformed.x += w * hh * hh * uWind * 0.6;
          transformed.z += w * hh * hh * uWind;
          transformed.y += abs(w) * hh * hh * uWind * 0.15;`);
    };
  }

  _lights() {
    const s = this.scene;
    // overcast daylight through the balcony: soft directional with wide penumbra
    const sun = this.sun = new THREE.DirectionalLight(0xdfe7f2, 0.75);
    sun.position.copy(B(11, 2.2, 5.5)); sun.target.position.copy(B(2.5, 1.6, 0.6));
    sun.castShadow = true;
    Object.assign(sun.shadow.camera, { left: -5, right: 5, top: 4, bottom: -4, near: 0.5, far: 20 });
    sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.02; sun.shadow.radius = 6;
    s.add(sun, sun.target);
    // window area lights (sky panels)
    const bal = this.balconyLight = new THREE.RectAreaLight(0xcad8ea, 5.0, 2.3, 1.95);
    bal.position.copy(B(6.98, 1.6, 1.03)); bal.lookAt(B(3, 1.6, 0.9)); s.add(bal);
    const kw = this.kitchenWinLight = new THREE.RectAreaLight(0xd2deec, 9, 0.68, 0.62);
    kw.position.copy(B(0.7, 3.17, 1.57)); kw.lookAt(B(0.7, 1.5, 1.2)); s.add(kw);
    // warm pendant over the table (the heart of the room)
    const pend = this.pendant = new THREE.PointLight(0xffc98a, 4.0, 0, 2);
    pend.position.copy(B(1.6, 1.3, 1.33)); pend.castShadow = true;
    pend.shadow.mapSize.set(1024, 1024); pend.shadow.bias = -0.001; pend.shadow.radius = 5; pend.shadow.camera.near = 0.05;
    s.add(pend);
    const pendFill = this.pendantFill = new THREE.PointLight(0xffd7a8, 0.7, 4, 2);
    pendFill.position.copy(B(1.6, 1.3, 1.45)); s.add(pendFill);
    // hood light (warm task light over stove)
    const hood = this.hoodLight = new THREE.SpotLight(0xffe2b8, 0, 2.2, Math.PI / 3.2, 0.8, 2);
    hood.position.copy(B(1.9, 2.75, 1.8)); hood.target.position.copy(B(1.9, 2.85, 0.85)); s.add(hood, hood.target);
    // main room ceiling (off in daytime)
    const ceil = this.ceilLight = new THREE.PointLight(0xfff1dc, 0, 0, 2);
    ceil.position.copy(B(5.2, 1.6, 2.2)); s.add(ceil);
    // fridge & oven interiors
    this.fridgeLight = new THREE.PointLight(0xeaf4ff, 0, 1.2, 2);
    this.fridgeLight.position.copy(B(2.64, 2.85, 0.92)); s.add(this.fridgeLight);
    this.ovenLight = new THREE.PointLight(0xff7a2a, 0, 0.9, 2);
    this.ovenLight.position.copy(B(3.1, 2.95, 0.99)); s.add(this.ovenLight);
    // gentle bounce fill so shadows are never dead
    const hemi = this.hemi = new THREE.HemisphereLight(0xe9eef5, 0x8a6a4c, 0.08); s.add(hemi);
    this.lampOn(true);
  }

  lampOn(on) {
    this.lamp = on;
    this.pendant.intensity = on ? 4.0 : 0;
    this.pendantFill.intensity = on ? 0.7 : 0;
    if (this.lmUniforms) this.lmUniforms.uLamp.value = on ? 1 : 0;
    if (this.washi) this.washi.emissiveIntensity = on ? 0.55 : 0;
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
    S('fridgeIn', B(2.45, 1.95, 1.05), B(2.62, 2.9, 0.6), 46);
    S('pantry', B(1.35, 1.9, 1.35), B(0.25, 1.9, 0.95), 46);
    S('pantryIn', B(1.05, 1.9, 1.25), B(0.2, 1.9, 0.95), 48);
    S('prep', B(1.6, 0.36, 1.26), B(1.6, 1.2, 0.71), 40);
    S('prepClose', B(1.6, 0.66, 1.06), B(1.6, 1.2, 0.72), 36);
    S('oven', B(3.02, 2.05, 1.12), B(3.12, 2.95, 0.97), 38);
    S('ovenClose', B(3.08, 2.42, 1.02), B(3.12, 2.95, 0.98), 34);
    S('plates', B(2.8, 1.15, 1.48), B(2.8, 0.15, 1.42), 44);
    S('table', B(1.6, 0.5, 1.12), B(1.6, 1.25, 0.74), 34);
    S('gallery', B(4.55, 1.85, 1.35), B(4.55, 3.2, 1.38), 46);
    S('hhHome', B(5.7, 1.95, 0.75), B(6.35, 2.75, 0.15), 42);
    S('entrance', B(1.7, 1.6, 1.6), B(0.65, 0.0, 1.0), 50);
    S('sink', B(0.75, 1.9, 1.5), B(0.72, 2.95, 0.92), 44);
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
    this.scene.environmentIntensity = 0.55;
    this.scene.backgroundIntensity = bgI;
    rt.dispose(); pm.dispose(); this.scene.remove(cc);
  }

  update(dt) {
    this.time += dt;
    this.rainMaps?.update(dt, this.rain);
    this.curtainUniforms.uTime.value = this.time;
    for (const h of Object.values(this.hinges)) h.update(dt);
    const fd = this.hinges.Fridge_Door;
    if (fd) this.fridgeLight.intensity = THREE.MathUtils.lerp(this.fridgeLight.intensity, fd.open ? 1.4 : 0, 1 - Math.exp(-dt * 12));
    // lamp: faint living flicker of the bulb filament
    if (this.lamp) this.pendant.intensity = 4.0 * (1 + Math.sin(this.time * 31.0) * 0.004 + Math.sin(this.time * 2.3) * 0.006);
  }
}
