import * as THREE from 'three';
import { loadGLTF, loadTex, B } from '../core/assets.js';

/**
 * The street at dusk. Its lantern light is baked into the points of the model (tools/blender/build_market.py -- bake):
 * how much arrives, how much of the sky it sees, and from which side the light comes, so that the relief of the scanned
 * wood and plaster still catches the lamps. Only the shopkeepers stand in real light.
 */
const D = '/assets/market/', C3 = (r, g, b) => new THREE.Color(r, g, b);
// what each surface is made of: scan, tint, relief, roughness when it has no scan
const SURF = {
  Beam: ['dark_wooden_planks', [1.55, 1.05, 0.74], 1.1], Plank: ['weathered_planks', [1.6, 1.15, 0.86], 1.1], Old: ['weathered_brown_planks', [1.12, 0.92, 0.76], 1.2], Raw: ['raw_plank_wall', [0.84, 0.80, 0.74], 0.9],
  Plaster: ['clay_plaster', [2.1, 2.5, 3.6], 0.8], Clay: ['clay_plaster', [1.55, 1.62, 1.95], 1.0], Ground: ['dirt_floor', [0.62, 0.56, 0.54], 1.2], Stone: ['rock_boulder_dry', [0.92, 0.96, 1.06], 1.1],
  Sack: ['hessian_230', [1.1, 0.98, 0.86], 1.0], Linen: ['rough_linen', [1, 1, 1], 0.8], Straw: ['bamboo_wall_02', [1, 0.86, 0.62], 1.0],
  Tile: [null, [0.105, 0.112, 0.128], 0, 0.52], Bamboo: [null, [0.62, 0.47, 0.24], 0, 0.55], Rope: [null, [0.50, 0.37, 0.21], 0, 0.95], Iron: [null, [0.05, 0.05, 0.055], 0, 0.5], Glaze: [null, [1, 1, 1], 0, 0.24], Food: [null, [1, 1, 1], 0, 0.62], Lacquer: [null, [0.012, 0.010, 0.010], 0, 0.34],
};
const NOISE = /* glsl */`
float mh(vec3 p) { p = fract(p * .3183099 + .1); p *= 17.; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float mn(vec3 x) { vec3 i = floor(x), f = fract(x); f = f * f * (3. - 2. * f); return mix(mix(mix(mh(i), mh(i + vec3(1, 0, 0)), f.x), mix(mh(i + vec3(0, 1, 0)), mh(i + vec3(1, 1, 0)), f.x), f.y), mix(mix(mh(i + vec3(0, 0, 1)), mh(i + vec3(1, 0, 1)), f.x), mix(mh(i + vec3(0, 1, 1)), mh(i + vec3(1, 1, 1)), f.x), f.y), f.z); }
`;
/** uniforms every surface shares */
export const U = { uT: { value: 0 }, uLamp: { value: 1.75 }, uDusk: { value: C3(0.55, 0.62, 1.05) }, uDuskI: { value: 1.6 }, uWalk: { value: new THREE.Vector3(0, -9, 0) }, uGust: { value: 0 } };

/** Turns a standard material into one lit by what was baked. `cloth`: it hangs and moves; `lift`: a picked-up thing comes into your own light. */
function baked(m, { packed = false, cloth = 0, wet = 0, damp = 1, own = null } = {}) {
  m.envMapIntensity = 1; const extra = { uCloth: { value: cloth }, uOwn: own || { value: 0 } };
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, U, extra);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>
      attribute vec3 _lit, _dir; attribute float _sky; varying vec3 vLit, vDir, vAt; varying float vSee; uniform float uT, uGust; uniform vec3 uWalk;`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
      vLit = _lit * _lit * 6.; vSee = _sky * _sky * 2.; vDir = mat3(viewMatrix) * _dir; ${cloth ? `
      { // it hangs from the pole: the lower, the freer; you brush it aside as you pass
        float q = 1. - uv.y, ph = modelMatrix[3].z * 2.3; vec3 w0 = (modelMatrix * vec4(position, 1.)).xyz; float k = 1. / length(modelMatrix[0].xyz);
        float s = sin(uT * 1.15 + ph + w0.z * 1.7) * .6 + sin(uT * 2.3 + ph * 1.7 + w0.y * 5.) * .25 + sin(uT * 4.1 + w0.z * 9.) * .10;
        vec3 d = w0 - uWalk; float near = exp(-dot(d.xz, d.xz) * 9.); transformed.x += (s * (.022 + uGust * .05) + near * .16 * sign(d.x + .001)) * q * q * k; transformed.y += abs(s) * .006 * q * k + near * .03 * q * k; }` : ''}`)
      .replace('#include <project_vertex>', '#include <project_vertex>\n vAt = (modelMatrix * vec4(transformed, 1.)).xyz;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
      varying vec3 vLit, vDir, vAt; varying float vSee; uniform float uT, uLamp, uDuskI, uOwn; uniform vec3 uDusk; ${NOISE}`)
      .replace('#include <roughnessmap_fragment>', `float roughnessFactor = roughness; ${packed ? 'vec4 nr_ = texture2D(normalMap, vNormalMapUv); roughnessFactor = mix(.35, 1., nr_.b);' : ''}
        ${wet ? `float puddle = smoothstep(.52, .70, mn(vAt * vec3(2.1, 1., 1.3)) * .7 + mn(vAt * 7.) * .3) * ${wet.toFixed(2)}; roughnessFactor = mix(roughnessFactor * .80, .16, puddle); diffuseColor.rgb *= 1. - .42 * puddle;` : ''}`)
      .replace('#include <normal_fragment_maps>', packed ? `{ vec3 mapN; mapN.xy = (nr_.xy * 2. - 1.) * normalScale${wet ? ' * (1. - puddle * .85)' : ''}; mapN.z = sqrt(max(.02, 1. - dot(mapN.xy, mapN.xy))); normal = normalize(tbn * mapN); }` : m.normalMap ? '#include <normal_fragment_maps>' : '')
      .replace('#include <lights_fragment_begin>', `vec3 geometryPosition = - vViewPosition, geometryNormal = normal, geometryViewDir = isOrthographic ? vec3(0., 0., 1.) : normalize(vViewPosition), geometryClearcoatNormal = vec3(0.);
        vec3 iblIrradiance = vec3(0.), irradiance = vec3(0.), radiance = vec3(0.), clearcoatRadiance = vec3(0.);`)
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
        {
          vec3 d_ = normalize(vDir); float a0 = max(dot(nonPerturbedNormal, d_), 0.), a1 = max(dot(normal, d_), 0.), rel = clamp((a1 + .24) / (a0 + .24), .2, 2.4);
          float breathe = 1. + .035 * sin(uT * 6.1 + vAt.z * .8) * sin(uT * 2.3 + vAt.x) + .05 * (mn(vec3(uT * 1.7, vAt.z * .35, 3.)) - .5);
          vec3 lamp = vLit * uLamp * breathe, sky = uDusk * vSee * uDuskI * clamp(.62 + .38 * (viewMatrix * vec4(0., 1., 0., 0.)).y * normal.y + .25 * dot(normal, normalize((viewMatrix * vec4(0., 1., 0., 0.)).xyz)), .2, 1.3);
          vec3 own = vec3(1.10, .80, .54) * (.46 + .95 * max(0., dot(normal, normalize((viewMatrix * vec4(.35, .9, .2, 0.)).xyz)))) * uOwn; lamp = mix(lamp, own, uOwn);
          reflectedLight.directDiffuse = vec3(0.); reflectedLight.indirectDiffuse = (lamp * mix(rel, 1., uOwn) + sky * (1. - uOwn)) * material.diffuseColor;
          float lum = dot(lamp, vec3(.3, .6, .1)) + dot(sky, vec3(.3, .6, .1)) * .7;
          reflectedLight.directSpecular = lamp * 1.9 * a1 * BRDF_GGX(d_, geometryViewDir, normal, material); reflectedLight.indirectSpecular *= clamp(lum * 1.6, .02, 1.) * ${damp.toFixed(2)};
        }`);
  };
  m.customProgramCacheKey = () => ['mk', packed, cloth, wet, damp, !!m.normalMap].join(); return m;
}

const SKY = {
  vertexShader: 'varying vec3 vD; void main() { vD = position; gl_Position = projectionMatrix * vec4(mat3(viewMatrix) * position, 1.); gl_Position.z = gl_Position.w * .99999; }',
  fragmentShader: `varying vec3 vD; uniform float uT; ${NOISE}
    void main() {
      vec3 d = normalize(vD); float h = max(0., d.y); vec3 c = mix(vec3(.95, .43, .25), vec3(.80, .42, .40), smoothstep(0., .13, h)); c = mix(c, vec3(.36, .33, .58), smoothstep(.10, .34, h)); c = mix(c, vec3(.105, .155, .40), smoothstep(.30, .78, h)); c *= .66;
      // long thin clouds, lit from below by what is left of the sun
      vec2 p = d.xz / (h + .16); float n = mn(vec3(p.x * 1.1 + uT * .004, p.y * 3.2, 2.)) * .55 + mn(vec3(p.x * 2.6 - uT * .006, p.y * 8., 5.)) * .30 + mn(vec3(p.x * 6., p.y * 17., 9.)) * .15; float k = smoothstep(.50, .78, n) * smoothstep(.02, .12, h) * smoothstep(.95, .35, h);
      c = mix(c, mix(vec3(.92, .40, .28), vec3(.42, .30, .46), smoothstep(.10, .45, h)) * (.55 + .5 * n), k * .75);
      vec3 q = floor(d * 190.); float s = step(.9975, mh(q)) * smoothstep(.34, .75, h) * (1. - k); vec3 f = fract(d * 190.) - .5; c += vec3(.9, .92, 1.) * s * smoothstep(.28, .0, length(f)) * (.5 + .4 * sin(uT * 2. + mh(q + 3.) * 40.));
      vec3 M = normalize(vec3(.30, .52, -.62)); float m = distance(d, M), bite = distance(d, normalize(M + vec3(.016, .012, .004))); c += vec3(1., .90, .70) * (smoothstep(.026, .0245, m) * smoothstep(.0245, .027, bite) * 1.5 + .05 * exp(-m * 16.));
      gl_FragColor = vec4(c, 1.);
    }`,
};

export class Street {
  constructor(engine) { this.engine = engine; this.scene = new THREE.Scene(); this.goods = new Map(); this.own = new Map(); }

  async load() {
    const [g, bin] = await Promise.all([loadGLTF('/assets/models/market.glb'), fetch(D + 'floor.bin').then((r) => r.arrayBuffer())]);
    this.floor = new Uint8Array(bin); const root = this.root = g.scene, mats = new Map(), S = this.scene; S.name = 'Market'; S.add(root); S.fog = new THREE.FogExp2(C3(0.215, 0.135, 0.165), 0.021); S.userData.bloom = 0.42;
    const scan = (n, srgb) => { const t = loadTex(`${D}${n}_${srgb ? 'c' : 'n'}.webp`, { srgb, repeat: true }); t.flipY = false; return t; };
    const make = (kind, tint, own) => {
      const [tex, col, rel, rough = 1] = SURF[kind] || SURF.Raw, m = new THREE.MeshStandardMaterial({ color: C3(...col), roughness: rough, metalness: 0, vertexColors: tint, side: ['Linen', 'Sack', 'Clay', 'Plaster', 'Tile', 'Straw', 'Food', 'Old'].includes(kind) ? THREE.DoubleSide : THREE.FrontSide });
      if (tex) { m.map = scan(tex, true); m.normalMap = scan(tex, false); m.normalScale.set(rel, rel); } m.name = 'Mk_' + kind; return baked(m, { packed: !!tex, wet: kind === 'Stone' ? 0.85 : kind === 'Ground' ? 0.5 : 0, damp: kind === 'Glaze' || kind === 'Stone' || kind === 'Lacquer' ? 1 : kind === 'Tile' ? 0.8 : 0.45, own });
    };
    const meshes = []; root.traverse((o) => { if (o.isMesh) meshes.push(o); });
    for (const o of meshes) {
      let n = o.name, sell = null; for (let p = o; p; p = p.parent) if (/^Sell_[a-z]+$/.test(p.name)) sell = p.name.slice(5); const k = /Mk_([A-Za-z]+)/.exec(n)?.[1], cloth = /^Noren_([a-z]+)_\d/.exec(n)?.[1]; o.castShadow = o.receiveShadow = false; const tint = !!o.geometry.attributes.color;
      if (sell && !this.own.has(sell)) this.own.set(sell, { value: 0 }); const own = sell ? this.own.get(sell) : null, key = [k || cloth || o.material.uuid, tint, sell].join();
      if (k === 'Paper') { o.material = this._paper(); continue; } if (k === 'Shoji') { o.material = this._shoji(); continue; }
      if (!mats.has(key)) {
        if (cloth) { const t = loadTex(`${D}noren_${cloth}.webp`); t.flipY = false; const nm = scan('rough_linen', false), m = new THREE.MeshStandardMaterial({ map: t, roughness: 0.95, side: THREE.DoubleSide }); mats.set(key, baked(m, { cloth: 1, damp: 0.2 })); void nm; }
        else if (k) mats.set(key, make(k, tint, own));
        else { const m = o.material.clone(); m.vertexColors = false; m.metalness = 0; m.metalnessMap = null; m.aoMap = null; if (!m.roughnessMap) m.roughness = Math.min(m.roughness, 0.6); mats.set(key, baked(m, { damp: 0.7, own })); }
      }
      o.material = mats.get(key); if (cloth || k === 'Tile') o.frustumCulled = k === 'Tile';
    }
    root.updateMatrixWorld(true); root.traverse((o) => { if (/^Sell_[a-z]+$/.test(o.name)) this.goods.set(o.name.slice(5), o); });
    const sky = new THREE.Mesh(new THREE.SphereGeometry(40, 48, 32), new THREE.ShaderMaterial({ ...SKY, uniforms: { uT: U.uT }, side: THREE.BackSide, depthWrite: false, fog: false })); sky.frustumCulled = false; sky.renderOrder = -10; S.add(sky);
    this._motes(); S.add(new THREE.HemisphereLight(C3(0.42, 0.40, 0.72), C3(0.42, 0.22, 0.12), 0.9)); this._reflections(); return this;
  }

  _paper() {
    const m = new THREE.MeshBasicMaterial({ color: 0xffffff, fog: true }); m.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, U); sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 _lamp; varying vec3 vL, vAt, vNv, vVv;').replace('#include <project_vertex>', '#include <project_vertex>\n vL = _lamp; vAt = (modelMatrix * vec4(transformed, 1.)).xyz; vNv = normalize(normalMatrix * normal); vVv = normalize(-mvPosition.xyz);');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vL, vAt, vNv, vVv; uniform float uT; ${NOISE}`).replace('#include <opaque_fragment>', `
        { float id = floor(vL.x * 64. + .5), f = 1. + .10 * (mn(vec3(uT * 3.1, id * 7.3, 1.)) - .5) + .10 * (mn(vec3(uT * 9.7, id * 3.1, 5.)) - .5), h = vL.y, face = abs(dot(normalize(vNv), normalize(vVv)));
          float heart = exp(-pow((h - .40) / .30, 2.)) * smoothstep(.0, .9, face), fib = mn(vAt * vec3(60., 400., 60.)) * .5 + mn(vAt * vec3(240., 60., 240.)) * .5, rib = smoothstep(.0, .22, abs(fract(h * 17.) - .5));
          vec3 c = mix(vec3(.62, .155, .030), vec3(1.05, .52, .175), smoothstep(.0, .75, heart)); c = mix(c, vec3(1.9, 1.22, .60), smoothstep(.55, 1.15, heart)); outgoingLight = c * f * (.80 + .28 * fib) * (.80 + .20 * rib) * 1.12; }
        #include <opaque_fragment>`);
    }; m.customProgramCacheKey = () => 'mkpaper'; return m;
  }
  _shoji() {
    const m = new THREE.MeshBasicMaterial({ color: C3(0.92, 0.50, 0.22), side: THREE.DoubleSide }); m.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, U); sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vAt;').replace('#include <project_vertex>', '#include <project_vertex>\n vAt = (modelMatrix * vec4(transformed, 1.)).xyz;');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vAt; uniform float uT; ${NOISE}`).replace('#include <opaque_fragment>', `{ float fib = mn(vAt * vec3(34., 180., 34.)) * .6 + mn(vAt * 90.) * .4, warm = mn(vAt * vec3(1.6, 1.2, 1.6) + uT * .05); outgoingLight *= (.74 + .30 * fib) * (.72 + .55 * warm); }\n#include <opaque_fragment>`);
    }; m.customProgramCacheKey = () => 'mkshoji'; return m;
  }
  /** dust and small flying things that found the lamps */
  _motes() {
    const n = 150, p = new Float32Array(n * 3), s = new Float32Array(n); for (let i = 0; i < n; i++) { p[i * 3] = (Math.random() - 0.5) * 3.4; p[i * 3 + 1] = 0.4 + Math.random() * 2.3; p[i * 3 + 2] = -0.4 - Math.random() * 15; s[i] = Math.random(); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('aS', new THREE.BufferAttribute(s, 1));
    const m = this.moteM = new THREE.ShaderMaterial({ uniforms: { uT: U.uT, uH: { value: 720 } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, vertexShader: 'attribute float aS; uniform float uT, uH; varying float vA; void main() { vec3 p = position; float t = uT * (.05 + .07 * aS) + aS * 40.; p += vec3(sin(t * 1.7) * .22, sin(t * 1.1 + aS * 9.) * .16, cos(t * 1.3) * .25); vec4 v = modelViewMatrix * vec4(p, 1.); gl_Position = projectionMatrix * v; gl_PointSize = clamp((.0035 + .004 * aS) * uH / -v.z, 1., 7.); vA = (.25 + .75 * pow(.5 + .5 * sin(uT * (.6 + aS) + aS * 60.), 2.)) * smoothstep(.15, .6, -v.z) * smoothstep(9., 4., -v.z); }', fragmentShader: 'varying float vA; void main() { float d = length(gl_PointCoord - .5); gl_FragColor = vec4(vec3(1., .62, .28) * smoothstep(.5, .1, d) * vA * .42, 1.); }' });
    const q = new THREE.Points(g, m); q.frustumCulled = false; this.scene.add(q);
  }
  /** what wet stone and glaze reflect: the street itself */
  _reflections() {
    const r = this.engine.renderer, rt = new THREE.WebGLCubeRenderTarget(256, { type: THREE.HalfFloatType }), cc = new THREE.CubeCamera(0.05, 60, rt); cc.position.copy(B(0, 5.4, 1.25)); this.scene.add(cc); cc.update(r, this.scene); const pm = new THREE.PMREMGenerator(r); this.scene.environment = pm.fromCubemap(rt.texture).texture; this.scene.environmentIntensity = 0.85; rt.dispose(); pm.dispose(); cc.removeFromParent();
  }

  /** metres to the nearest thing you would walk into, in floor coordinates */
  dist(x, y) {
    const fx = (x + 2.2) / 0.04 - 0.5, fy = (y + 0.2) / 0.04 - 0.5, i = Math.floor(fx), j = Math.floor(fy); if (i < 0 || j < 0 || i >= 109 || j >= 424) return 0; const u = fx - i, v = fy - j, F = this.floor, k = j * 110 + i;
    return ((F[k] * (1 - u) + F[k + 1] * u) * (1 - v) + (F[k + 110] * (1 - u) + F[k + 111] * u) * v) / 100;
  }
  update(dt) { U.uT.value += dt; U.uGust.value = Math.max(0, Math.sin(U.uT.value * 0.21) * Math.sin(U.uT.value * 0.083 + 1)) ** 2; this.moteM.uniforms.uH.value = this.engine.renderer.domElement.height; }
}
