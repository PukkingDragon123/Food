import { thaw } from '../food/frozen.js';
import * as THREE from 'three';
import { RectAreaLightUniformsLib } from 'three/addons/lights/RectAreaLightUniformsLib.js';
import { loadGLTF, loadHDR, B } from '../core/assets.js';
import { clothWave } from './cloth.js';
import { finishAll, loadSurfaces } from './surfaces.js';

/**
 * The title screen: a sunlit window seat in a small kissaten (tools/blender/build_cafe.py).
 * The garden panorama is turned so its pond fills the window and its sun is the key light, which
 * lays the window's mullion shadows across the table. Hana sleeps beside the cake.
 */
const SUN_ELEV = THREE.MathUtils.degToRad(30);            // the panorama's own sun height
const PANO_SUN_AZ = THREE.MathUtils.degToRad(36);          // panorama sun azimuth (three: from +x toward +z)
const PANO_POND_AZ = THREE.MathUtils.degToRad(6);          // the pond and stone lantern
const OUT_AZ = THREE.MathUtils.degToRad(-90);              // looking out of the window: -z
const YAW = PANO_POND_AZ - OUT_AZ;                          // background rotation putting the pond in the window
const SUN_AZ = PANO_SUN_AZ - YAW;
const SUN_DIR = new THREE.Vector3(Math.cos(SUN_ELEV) * Math.cos(SUN_AZ), Math.sin(SUN_ELEV), Math.cos(SUN_ELEV) * Math.sin(SUN_AZ));
// GLTF puts a node's extras on the node; a multi-material mesh hangs its primitives below it
const tagOf = (o, k) => { for (let p = o; p; p = p.parent) if (p.userData?.[k] !== undefined) return p.userData[k]; return undefined; };
const named = (o, prefix) => { for (let p = o; p; p = p.parent) if (p.name?.startsWith(prefix)) return true; return false; };

// title framing: low across the table toward the window, the cake in the light (Blender coords)
export const CAFE_VIEW = {
  pos: B(0.392, -0.413, 1.03), target: B(-0.193, 0.447, 0.855), fov: 35,
  push: B(0.16, 0.02, 0.92), pushTarget: B(-0.12, 0.5, 0.79),
};

// what is on the table, and where (Blender coords)
const DISHES = [
  { file: 'tart', at: B(0.075, 0.175, 0.72), turn: 0.42 },
  { file: 'tartmango', at: B(0.295, 0.35, 0.72), turn: 0.3 },
  { file: 'tartgrape', at: B(-0.175, 0.31, 0.72), turn: 0.62 },
  { file: 'puff', at: B(0.034, 0.485, 0.72), turn: 0.45 },
  { file: 'honey', at: B(-0.228, 0.585, 0.72), turn: 0.5 },
];

/** Dust turning in the sunbeam: only motes the sun can reach through the window glow. */
function makeDust(count = 420) {
  const lo = new THREE.Vector3(-0.95, 0.74, -0.98), hi = new THREE.Vector3(0.95, 1.95, -0.05);
  const pos = new Float32Array(count * 3), seed = new Float32Array(count);
  for (let i = 0; i < count; i++) {
    pos[i * 3] = THREE.MathUtils.lerp(lo.x, hi.x, Math.random());
    pos[i * 3 + 1] = THREE.MathUtils.lerp(lo.y, hi.y, Math.random());
    pos[i * 3 + 2] = THREE.MathUtils.lerp(lo.z, hi.z, Math.random());
    seed[i] = Math.random();
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('aSeed', new THREE.BufferAttribute(seed, 1));
  g.boundingSphere = new THREE.Sphere(lo.clone().lerp(hi, 0.5), 2);
  const m = new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 }, uLo: { value: lo }, uHi: { value: hi }, uSun: { value: SUN_DIR }, uPx: { value: 1 },
      uColor: { value: new THREE.Color(1.0, 0.84, 0.6).multiplyScalar(1.6) } },
    vertexShader: /* glsl */`
      attribute float aSeed;
      uniform float uTime, uPx; uniform vec3 uLo, uHi, uSun;
      varying float vA;
      void main() {
        float t = uTime * (0.35 + aSeed * 0.5);
        vec3 p = position + vec3(sin(t * 0.31 + aSeed * 40.0), sin(t * 0.23 + aSeed * 17.0) * 0.5 + uTime * 0.006, cos(t * 0.27 + aSeed * 29.0)) * 0.04;
        vec3 sz = uHi - uLo;
        p = uLo + mod(p - uLo, sz);
        vec3 e = min(p - uLo, uHi - p) / (sz * 0.18);
        float edge = clamp(min(min(e.x, e.y), e.z), 0.0, 1.0);
        // follow the ray back to the window wall (z = -1): lit only through the opening, softly through the curtains
        vec3 w = p + uSun * ((-1.0 - p.z) / uSun.z);
        float open = step(-0.82, w.x) * step(w.x, 0.82) * step(0.95, w.y) * step(w.y, 2.15);
        float curtain = (w.y < 1.57 && abs(w.x) > 0.4) ? 0.25 : 1.0;
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        gl_Position = projectionMatrix * mv;
        gl_PointSize = uPx * (1.2 + 3.2 * aSeed * aSeed) / max(0.2, -mv.z);
        float twinkle = 0.45 + 0.55 * sin(uTime * (0.6 + aSeed * 1.4) + aSeed * 60.0);
        vA = edge * open * curtain * twinkle * (0.35 + 0.65 * fract(aSeed * 7.31));
      }`,
    fragmentShader: /* glsl */`
      uniform vec3 uColor; varying float vA;
      void main() {
        vec2 d = gl_PointCoord - 0.5;
        float a = exp(-dot(d, d) * 14.0) * vA;
        if (a < 0.004) discard;
        gl_FragColor = vec4(uColor * a, a);
      }`,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
  });
  const pts = new THREE.Points(g, m);
  pts.renderOrder = 20;
  return pts;
}

/** Steam off the tea: a soft wisp of drifting noise on a cylindrical billboard. */
function makeSteam(at) {
  const geo = new THREE.PlaneGeometry(0.07, 0.16, 1, 1); geo.translate(0, 0.08, 0);
  const m = new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 } },
    vertexShader: /* glsl */`varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: /* glsl */`
      uniform float uTime; varying vec2 vUv;
      float h(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float n(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
        return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + vec2(1, 1)), f.x), f.y); }
      float fbm(vec2 p) { float a = 0.5, s = 0.0; for (int i = 0; i < 4; i++) { s += a * n(p); p = p * 2.03 + 7.1; a *= 0.5; } return s; }
      void main() {
        float y = vUv.y;
        // the column leans and curls as it rises
        float sway = sin(y * 5.0 - uTime * 0.9) * 0.12 * y + sin(y * 11.0 - uTime * 1.7) * 0.04 * y;
        float x = (vUv.x - 0.5 - sway) / (0.16 + y * 0.32);
        float body = exp(-x * x * 4.0);
        float wisp = fbm(vec2(vUv.x * 3.0 - sway * 2.0, y * 2.4 - uTime * 0.42));
        float a = body * smoothstep(0.35, 0.85, wisp) * smoothstep(0.0, 0.18, y) * (1.0 - smoothstep(0.45, 1.0, y));
        gl_FragColor = vec4(vec3(1.0, 0.97, 0.92), a * 0.16);
      }`,
    transparent: true, depthWrite: false, side: THREE.DoubleSide,
  });
  const mesh = new THREE.Mesh(geo, m);
  mesh.position.copy(at);
  mesh.renderOrder = 21;
  return mesh;
}

export class Cafe {
  constructor(engine) {
    this.engine = engine;
    this.scene = new THREE.Scene();
    this.scene.name = 'Cafe';
    this.scene.userData.bloom = 0.16;       // white china in full sun: keep its edges
    this.t = 0;
    this.nodes = {};
    this.cloth = { uTime: { value: 0 }, uWind: { value: 0.016 } };
  }

  async load() {
    RectAreaLightUniformsLib.init();
    const [g, bg] = await Promise.all([loadGLTF('/assets/models/cafe.glb'), loadHDR('/assets/hdri/chinese_garden_2k.hdr'), loadSurfaces(this.engine.renderer)]);
    const s = this.scene;
    s.add(g.scene);
    s.background = bg;
    s.backgroundIntensity = 7.5;              // a garden in full sun: luminous greens, the way a painted background glows
    s.backgroundBlurriness = 0.02;
    s.backgroundRotation.set(0, YAW, 0);
    g.scene.traverse((o) => {
      if (o.name) this.nodes[o.name] = o;
      if (!o.isMesh) return;
      const m = o.material;
      for (const t of [m.map, m.normalMap, m.roughnessMap, m.metalnessMap, m.aoMap]) if (t) t.anisotropy = 16;   // crisp at grazing angles (capped by the GPU)
      o.castShadow = true; o.receiveShadow = true;
      if (named(o, 'Cafe_WinGlass')) {
        o.material = new THREE.MeshPhysicalMaterial({ color: 0xf2f6f4, roughness: 0.03, transmission: 0.96, thickness: 0.004, ior: 1.5 });
        o.castShadow = false;
      } else if (tagOf(o, 'cloth') === 'curtain') {
        // sheer linen: lit from behind by the sun, swaying in the draught from the open window
        o.material = new THREE.MeshPhysicalMaterial({ map: m.map, normalMap: m.normalMap, color: 0xfff8ee, roughness: 0.92, side: THREE.FrontSide,     // hung with its face to the room
         
          transmission: 0.35, thickness: 0.0006, sheen: 0.6, sheenColor: new THREE.Color(1, 0.95, 0.86), sheenRoughness: 0.6 });
        o.castShadow = false;
        clothWave(o, this.cloth);
      } else if (m.name === 'BulbWarm') {
        m.emissiveIntensity = 7; o.castShadow = false;
      } else if (m.name === 'round_wooden_table_01') {
        m.color.setRGB(1.2, 1.2, 1.02);        // the scan is very dark mahogany; lift it so sunlight reads on it, away from pink
      } else if (m.name === 'CafeWainscot') {
        m.color.setRGB(1.04, 0.98, 0.92); m.side = THREE.FrontSide;
      } else if (m.name === 'CafeShadeEnamel') {
        m.envMapIntensity = 1.3;
      }
    });
    finishAll(g.scene);
    const P = (n) => (this.nodes[n] ? this.nodes[n].getWorldPosition(new THREE.Vector3()) : new THREE.Vector3());
    this.cam = { pos: CAFE_VIEW.pos.clone(), target: CAFE_VIEW.target.clone(), fov: CAFE_VIEW.fov, push: CAFE_VIEW.push.clone(), pushTarget: CAFE_VIEW.pushTarget.clone() };
    // the table is laid with the game's own desserts: the scan's croissant makes room, the cup sits by the pot
    for (const n of ['PH_croissant', 'PH_tea_set_01002']) if (this.nodes[n]) this.nodes[n].visible = false;
    const cup = this.nodes.PH_tea_set_01001, shift = B(0.105, 0.29, 0);
    if (cup) cup.position.add(shift);
    this.hanaSpot = P('Cafe_HanaSpot');
    this.hanaLook = P('Cafe_HanaLook');

    // key: the afternoon sun through the window, tight shadow frustum around the table for crisp mullions
    const sun = this.sun = new THREE.DirectionalLight(0xffe4bf, 5.6);
    const tgt = P('Cafe_SunTarget');
    sun.position.copy(tgt).addScaledVector(SUN_DIR, 6); sun.target.position.copy(tgt);
    sun.castShadow = true;
    Object.assign(sun.shadow.camera, { left: -1.6, right: 1.6, top: 1.6, bottom: -1.6, near: 2, far: 10 });
    sun.shadow.camera.updateProjectionMatrix();
    sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -0.0003; sun.shadow.normalBias = 0.012; sun.shadow.radius = 2.5;
    s.add(sun, sun.target);
    // skylight through the window, and the pendant's warm pool on the table
    const sky = new THREE.RectAreaLight(0xcfe4ff, 10, 1.7, 1.25);
    sky.position.copy(P('Cafe_WinGlass')); sky.position.z += 0.05; sky.lookAt(sky.position.x, sky.position.y - 0.2, sky.position.z + 2);
    s.add(sky);
    const bulb = this.bulb = new THREE.PointLight(0xffc68a, 1.1, 3.0, 2);
    bulb.position.copy(P('Cafe_PendantBulb')).add(new THREE.Vector3(0, -0.04, 0));
    s.add(bulb);
    s.add(new THREE.HemisphereLight(0xeaf0ff, 0xa87c58, 0.72));
    this.dust = makeDust(this.engine.lite ? 160 : 420);
    s.add(this.dust);
    this.steam = makeSteam(B(0.22, 0.27, 0.785).add(shift));
    s.add(this.steam);
    return this;
  }

  /** The desserts on the table are the game's own: plates finished in the kitchen, kept with food/frozen.js. */
  async setTable(kit) {
    this.table = new THREE.Group();
    await Promise.all(DISHES.map(async ({ file, at, turn, scale = 1 }) => {
      const data = await fetch(`/assets/dishes/${file}.dish`).then((r) => (r.ok ? r.arrayBuffer() : null)).catch(() => null);
      if (!data) return;
      const d = await thaw(data, kit);
      d.position.copy(at); d.rotation.y = turn; d.scale.setScalar(scale);
      this.table.add(d);
    }));
    this.scene.add(this.table);
  }

  /** Reflections from the room itself, once lights are in. */
  captureEnvironment() {
    const r = this.engine.renderer;
    const rt = new THREE.WebGLCubeRenderTarget(128, { type: THREE.HalfFloatType });
    const cc = new THREE.CubeCamera(0.05, 20, rt);
    cc.position.set(0.1, 1.15, -0.2);
    this.scene.add(cc);
    cc.update(r, this.scene);
    const pm = new THREE.PMREMGenerator(r);
    this.scene.environment = pm.fromCubemap(rt.texture).texture;
    this.scene.environmentIntensity = 0.7;
    rt.dispose(); pm.dispose(); this.scene.remove(cc);
  }

  /** Slow handheld drift around the start framing. */
  drift(rig, ndc) {
    // a slow breathing dolly, and the view leans a little toward the pointer
    const t = this.t;
    this.lean ??= new THREE.Vector2();
    if (ndc) this.lean.lerp(ndc, 0.02);
    const p = this.cam.pos.clone().add(new THREE.Vector3(Math.sin(t * 0.13) * 0.05 * rig.sway + this.lean.x * 0.05, Math.sin(t * 0.19) * 0.015 + this.lean.y * 0.025, Math.cos(t * 0.11) * 0.03));
    const q = this.cam.target.clone().add(new THREE.Vector3(Math.sin(t * 0.09) * 0.02 + this.lean.x * 0.03, this.lean.y * 0.015, 0));
    const a = this.engine.camera.aspect, fov = a < 1.777 ? THREE.MathUtils.radToDeg(2 * Math.atan(Math.tan(THREE.MathUtils.degToRad(this.cam.fov / 2)) * 1.777 / a)) : this.cam.fov;   // a narrow window sees as wide, so the board stays in it
    rig.set(p, q, fov);
  }

  dispose() {
    // the dishes borrow the kitchen's materials: free only what is theirs
    this.table?.traverse((o) => { if (o.isMesh) { if (!o.userData.kit) o.geometry.dispose(); if (o.material.userData.uniforms) o.material.dispose(); } });
    this.table?.removeFromParent();
    const keep = this.scene.background;      // the garden panorama may be shared with the apartment
    this.scene.traverse((o) => {
      if (o.isMesh) {
        o.geometry.dispose();
        for (const m of [o.material].flat()) {
          for (const v of Object.values(m)) if (v?.isTexture && v !== keep) v.dispose();
          m.dispose();
        }
      }
      if (o.isLight) o.dispose?.();
    });
    this.scene.environment?.dispose();
    this.scene.clear();
  }

  update(dt) {
    this.t += dt;
    this.cloth.uTime.value = this.t;
    const du = this.dust.material.uniforms;
    du.uTime.value = this.t;
    du.uPx.value = this.engine.renderer.domElement.height / 720 * 2.2;
    this.steam.material.uniforms.uTime.value = this.t;
    const cam = this.engine.camera.position;            // cylindrical billboard: always faces the lens, stays upright
    this.steam.rotation.y = Math.atan2(cam.x - this.steam.position.x, cam.z - this.steam.position.z);
    this.bulb.intensity = 1.1 * (1 + Math.sin(this.t * 29) * 0.004 + Math.sin(this.t * 1.7) * 0.008);
  }
}
