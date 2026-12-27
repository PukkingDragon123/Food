import * as THREE from 'three';

/**
 * A little cake on the griddle. One closed skin with two sides that each remember what happened to them:
 *   a: how far the side that met the iron first has browned (1 = the even fox-brown of a dorayaki)
 *   w: how far the wet side has set. Bubbles rise through it, burst, and close again; once the batter is nearly set they stay open. That is the
 *      sign to turn it, so it is drawn from the same number the cooking runs on.
 *   b: how far that second side has browned: in spots, never on the holes.
 * The shape is made once with radius 1 and thickness 1; the mesh is scaled to the real cake.
 */
const NR = 30, NA = 96;
let skinT = null;
const skin = () => { if (!skinT) { skinT = new THREE.TextureLoader().load('/assets/surf/dora_skin.webp'); skinT.wrapS = skinT.wrapT = THREE.MirroredRepeatWrapping; skinT.anisotropy = 8; } return skinT; };

function shape(seed) {
  const pos = [], ix = [], rows = 2 * NR + 1, S = (a, k) => Math.sin(a * k + seed * (k + 1.7));
  for (let j = 0; j < rows; j++) {
    const top = j > NR, t = (top ? rows - 1 - j : j) / NR, q = 1 - (1 - t) ** 1.9;                       // from under the middle, round the rim, up to the crown
    const y = top || j === NR ? 0.5 + 0.5 * (1 - q ** 3.0) ** 0.52 : 0.5 - 0.5 * (1 - q ** 7) ** 0.46;
    for (let i = 0; i < NA; i++) { const a = i / NA * Math.PI * 2, r = q * (1 + (0.016 * S(a, 2) + 0.010 * S(a, 3) + 0.006 * S(a, 5) + 0.0025 * S(a, 11)) * q * q); pos.push(Math.cos(a) * r, y, Math.sin(a) * r); }
  }
  for (let j = 0; j < rows - 1; j++) for (let i = 0; i < NA; i++) { const k = (i + 1) % NA, a = j * NA + i, b = j * NA + k, c = a + NA, d = b + NA; ix.push(a, c, b, b, c, d); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(ix); g.computeVertexNormals();
  const n = g.attributes.normal; for (let i = 0; i < NA; i++) { n.setXYZ(i, 0, -1, 0); n.setXYZ((rows - 1) * NA + i, 0, 1, 0); }
  return g;
}

const GLSL = /* glsl */`
  uniform float uA, uB, uW, uR, uWet; uniform vec2 uSeed; uniform sampler2D uSkinT;
  varying vec3 vU, vUn, vTx, vTz; float gR, gC, gH; vec2 gG;
  float h21(vec2 p) { p = fract(p * vec2(123.34, 345.45)); p += dot(p, p + 34.345); return fract(p.x * p.y); }
  vec2 h22(vec2 p) { return vec2(h21(p), h21(p + 17.31)); }
  float vn2(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h21(i), h21(i + vec2(1, 0)), f.x), mix(h21(i + vec2(0, 1)), h21(i + vec2(1, 1)), f.x), f.y); }
  vec3 lin(vec3 c) { return pow(c, vec3(2.2)); }
  // raw batter, straw, gold, fox-brown, dark, charcoal
  vec3 toast(float b) {
    vec3 c0 = vec3(.965, .855, .590), c1 = vec3(.930, .730, .390), c2 = vec3(.820, .545, .250), c3 = vec3(.630, .355, .150), c4 = vec3(.360, .190, .085), c5 = vec3(.095, .062, .048);
    return lin(b < .35 ? mix(c0, c1, b / .35) : b < .7 ? mix(c1, c2, (b - .35) / .35) : b < 1. ? mix(c2, c3, (b - .7) / .3) : b < 1.4 ? mix(c3, c4, (b - 1.) / .4) : mix(c4, c5, clamp((b - 1.4) / .4, 0., 1.)));
  }
  // one size of bubble: xy which way the surface leans, z how open the hole, w the thin film of a bubble about to burst
  vec4 bubbles(vec2 p, float cell, float dens, float from, float to, float r0, float r1) {
    vec2 i = floor(p / cell), f = fract(p / cell); vec4 o = vec4(0.);
    for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
      vec2 g = vec2(x, y), id = i + g + uSeed; if (h21(id + 3.7) > dens) continue;
      float birth = mix(from, to, h21(id + 9.1)), t = uW - birth; if (t < 0.) continue;
      float r = mix(r0, r1, h21(id + 4.4)) * (0.35 + 0.65 * smoothstep(0., .09, t)), pop = .085 + .05 * h21(id + 7.7);
      vec2 q = (f - g - .5 - (h22(id) - .5) * .62) * cell; q *= 1. + .12 * sin(atan(q.y, q.x) * 3. + id.x);
      float d = max(length(q) / r, 1e-3), keep = smoothstep(.46, .72, birth + pop), done = smoothstep(pop, pop + .012, t);
      if (d > 1.7) continue;
      float life = done * mix(1. - smoothstep(pop, pop + .09, t), 1., keep), u = clamp((1. - d) / .42, 0., 1.), hole = u * u * (3. - 2. * u) * life, e = (d - 1.10) / .20;
      float lean = (d < 1. ? -(1. - done) * .75 * min(1.4, d / sqrt(max(.03, 1. - d * d))) * smoothstep(1., .93, d) : 0.) + life * (1.05 * 4. * u * (1. - u) - .55 * e * exp(-e * e));
      o.xy += q / (d * r) * lean; o.z = max(o.z, hole); o.w = max(o.w, (1. - done) * smoothstep(1., .75, d));
    }
    return o;
  }
  vec3 bumped(vec3 pos, vec3 n, float hgt) {
    vec3 sx = dFdx(pos), sy = dFdy(pos), r1 = cross(sy, n), r2 = cross(n, sx); float det = dot(sx, r1);
    return normalize(abs(det) * n - sign(det) * (dFdx(hgt) * r1 + dFdy(hgt) * r2));
  }`;

export function pancakeMaterial() {
  const m = new THREE.MeshPhysicalMaterial({ shadowSide: THREE.DoubleSide, color: 0xffffff, roughness: 0.5, clearcoat: 1, clearcoatRoughness: 0.12, sheen: 0.25, sheenRoughness: 0.6, sheenColor: new THREE.Color(1, 0.9, 0.7), specularIntensity: 0.5 });
  const u = m.userData.uniforms = { uA: { value: 0 }, uB: { value: 0 }, uW: { value: 0 }, uR: { value: 0.037 }, uWet: { value: 1 }, uDroop: { value: 0 }, uSeed: { value: new THREE.Vector2(Math.random() * 90 | 0, Math.random() * 90 | 0) }, uSkinT: { value: skin() } };
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, u);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vU, vUn, vTx, vTz; uniform float uDroop;')
      .replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\n vUn = normal; { float q = length(position.xz); objectNormal.xz += uDroop * 3. * q * q * normalize(position.xz + 1e-5) * step(0., normal.y) * .30; }')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\n vU = position; vTx = normalize((modelViewMatrix * vec4(1., 0., 0., 0.)).xyz); vTz = normalize((modelViewMatrix * vec4(0., 0., 1., 0.)).xyz); { float q = length(position.xz); transformed.y -= uDroop * q * q * q; }');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\n' + GLSL)
      .replace('#include <color_fragment>', `
        {
          float q = length(vU.xz), up = smoothstep(-.12, .22, vUn.y); vec2 p = vU.xz * uR;
          vec3 sk = texture2D(uSkinT, p * 16. + uSeed * .137).rgb; float lum = dot(sk, vec3(.35, .5, .15)), pat = vn2(p * 260. + uSeed) * .6 + vn2(p * 720. + uSeed) * .4;
          // the side that lay on the iron: one even brown to a clean pale edge, every pore of the skin a little darker
          float flat_ = smoothstep(.62, .97, -vUn.y), edge = 1. - smoothstep(.90, 1.0, q);
          float ba = uA * mix(.12, 1., flat_ * mix(.55, 1., edge)) * (1. + (pat - .5) * .10) + (0.5 - lum) * .22 * min(uA, 1.);
          vec3 under = toast(max(0., ba)) * mix(vec3(1.), clamp(sk * 2., .5, 1.4), .75 * min(uA * 1.4, 1.));
          float hu = (lum - .5) * .00016 * min(uA * 2., 1.);
          // the open side
          float set = smoothstep(0., .34, uW * 1.18 - .40 * (1. - q) - .34 + (pat - .5) * .10), hw = 0., px = length(fwidth(p)); vec4 b1 = vec4(0.), b2 = vec4(0.), b3 = vec4(0.);
          if (vUn.y > -.1 && uW > .1) { b1 = bubbles(p, .0084, .62, .24, .80, .00095, .00185); b2 = bubbles(p + 3.1, .0046, .70, .30, .92, .00045, .00095); b3 = bubbles(p + 7.7, .0021, .75, .48, 1.0, .00018, .00042) * (1. - smoothstep(.00022, .0005, px)); }
          float inn = 1. - smoothstep(.88, .97, q), hole = max(max(b1.z, b2.z), b3.z * .8) * inn, film = max(b1.w, b2.w) * inn; gG = (b1.xy + b2.xy + b3.xy * .8) * inn * up;
          vec3 top = mix(lin(vec3(.925, .770, .455)), lin(vec3(.955, .835, .560)), set) * (.96 + .08 * pat);
          top = mix(top, top * vec3(.80, .66, .46), hole); top = mix(top, top * 1.10 + .012, film * .6);
          float bb = uB * (.42 + .85 * pat) * (1. - .85 * hole) * (1. - smoothstep(.84, .98, q)); if (uB > .01) top = mix(top, toast(max(0., bb)) * mix(vec3(1.), clamp(sk * 2., .5, 1.4), .5), min(1., uB * 3.));
          hw += (pat - .5) * .00010 * set;
          diffuseColor.rgb = mix(under, top, up); gH = mix(hu, hw, up);
          gR = mix(mix(.62, .56, min(uA, 1.)) + (pat - .5) * .08, mix(.20, .74, set) + hole * .1, up); gC = up * (1. - set) * uWet * (1. - hole * .7) + (1. - up) * .10 * min(uA, 1.);
        }`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n roughnessFactor = gR;')
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n normal = bumped(-vViewPosition, normal, gH); normal = normalize(normal - vTx * gG.x - vTz * gG.y);')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n totalEmissiveRadiance += diffuseColor.rgb * .05;')
      .replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\n #ifdef USE_CLEARCOAT\n material.clearcoat = clamp(gC, 0., 1.);\n #endif');
  };
  m.customProgramCacheKey = () => 'pancake-v2';
  return m;
}

export class Pancake {
  constructor(seed = Math.random() * 40) {
    this.holder = new THREE.Group(); this.turn = new THREE.Group(); this.holder.add(this.turn);            // turn: spins about the middle of the cake
    this.mesh = new THREE.Mesh(shape(seed), pancakeMaterial()); this.mesh.castShadow = this.mesh.receiveShadow = true; this.turn.add(this.mesh);
    this.u = this.mesh.material.userData.uniforms; this.a = this.b = this.w = 0; this.R = 0.002; this.T = 0.001; this.flipped = false; this.size(0.002, 0.001);
  }
  size(R, T) { this.R = R; this.T = T; this.mesh.scale.set(R, T, R); this.mesh.position.y = -T / 2; this.turn.position.y = T / 2; this.u.uR.value = R; }
  look() { const u = this.u; u.uA.value = this.a; u.uB.value = this.b; u.uW.value = this.w; u.uWet.value = this.flipped ? 0 : 1; }
  dispose() { this.holder.removeFromParent(); this.mesh.geometry.dispose(); this.mesh.material.dispose(); }
}

/** The brown of a side, as the sculpted volume wants it (sRGB bytes): the same ramp as in the shader. */
export function toastRGB(b) {
  const K = [[0, .965, .855, .590], [.35, .930, .730, .390], [.7, .820, .545, .250], [1, .630, .355, .150], [1.4, .360, .190, .085], [1.8, .095, .062, .048]]; b = Math.max(0, Math.min(1.8, b));
  let i = 0; while (i < K.length - 2 && b > K[i + 1][0]) i++; const t = (b - K[i][0]) / (K[i + 1][0] - K[i][0]); return [1, 2, 3].map((c) => Math.round((K[i][c] + (K[i + 1][c] - K[i][c]) * t) * 255));
}
