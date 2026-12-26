import * as THREE from 'three';
import { loadGLTF, loadTex } from '../core/assets.js';
import { WEAR, START, wearOf } from '../decor/wardrobe.js';

/**
 * Daifuku, who runs the stall and eats most of the stock. Sculpted in tools/make_raccoon.py, dressed in
 * tools/blender/build_raccoon.py; here he gets his coat (blended shells of combed hair, tufted, with guard hairs) and
 * his manners: he breathes, looks at the pointer, blinks two very small eyes, chews with both cheeks and is proud of his wares.
 * One deformation runs through everything he wears, so eyes, nose, headband and fur always move as one animal.
 * Local frame: 1.15 units tall, +z towards the customer.
 */
const damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt)), rand = (a, b) => a + Math.random() * (b - a);

const POSE = /* glsl */`
uniform float uBreath, uChew, uChewSide, uJaw, uJawX, uProud, uSquash; attribute float _jaw;
uniform vec3 uHeadR;                                 // yaw, pitch, roll
mat3 rx(float a) { float c = cos(a), s = sin(a); return mat3(1., 0., 0., 0., c, s, 0., -s, c); }
mat3 ry(float a) { float c = cos(a), s = sin(a); return mat3(c, 0., -s, 0., 1., 0., s, 0., c); }
mat3 rz(float a) { float c = cos(a), s = sin(a); return mat3(c, s, 0., -s, c, 0., 0., 0., 1.); }
float headW(vec3 p) { return smoothstep(0.62, 0.84, p.y) * smoothstep(-0.34, -0.12, p.z + smoothstep(0.7, 0.9, p.y)); }
vec3 posed(vec3 p) {
  // breath fills the belly first, then the chest
  float belly = exp(-dot((p - vec3(0., .36, .05)) / vec3(.50, .30, .50), (p - vec3(0., .36, .05)) / vec3(.50, .30, .50)));
  float chest = exp(-dot((p - vec3(0., .62, .0)) / vec3(.36, .18, .36), (p - vec3(0., .62, .0)) / vec3(.36, .18, .36)));
  p += normalize(vec3(p.x, 0.02, p.z) + 1e-4) * (uBreath * (0.016 * belly + 0.010 * chest)); p.y += uBreath * 0.007 * smoothstep(.45, .8, p.y);
  float side = smoothstep(-.06, .06, p.x), h = headW(p);
  // cheeks: whatever he is eating is on one side at a time
  vec3 cL = vec3(.205, .835, .13), cR = vec3(-.205, .835, .13); float gL = exp(-dot(p - cL, p - cL) / .0125), gR = exp(-dot(p - cR, p - cR) / .0125);
  p += normalize(p - vec3(0., .85, 0.)) * (gL * uChew * mix(.35, 1., uChewSide) + gR * uChew * mix(1., .35, uChewSide)) * .042;
  // the jaw hangs on its hinge, and slides sideways when he grinds; the cheeks and throat are drawn along with it
  if (_jaw > 0.) { float a = _jaw * (uJaw * .315 - .060); vec2 q = p.yz - vec2(.836, .070); p.yz = vec2(.836, .070) + vec2(q.x * cos(a) - q.y * sin(a), q.x * sin(a) + q.y * cos(a)); p.x += _jaw * uJawX * .010; }
  vec3 c = vec3(0., .72, -.01); p = mix(p, c + ry(uHeadR.x) * rx(uHeadR.y) * rz(uHeadR.z) * (p - c), h);
  p.y *= 1. - uSquash * .06; p.xz *= 1. + uSquash * .035;
  return p;
}
uniform float uEar, uBand; uniform vec4 uCap;
float earW(vec3 r) { return smoothstep(1.070, 1.125, r.y) * smoothstep(.125, .165, abs(r.x)); }
/** ears lie down sideways when a hat wants the room; r is where the point is at rest */
vec3 ears(vec3 p, vec3 r) { float s = sign(r.x), a = -s * uEar * earW(r); vec3 c = vec3(s * .222, 1.075, 0.); vec3 q = p - c; q.xy = mat2(cos(a), sin(a), -sin(a), cos(a)) * q.xy; return c + q + vec3(s * .030, -.030, 0.) * uEar * earW(r); }
/** hair pressed flat by whatever he has on his head */
float trimmed(vec3 r) {
  float l = max(1e-3, length(r.xz)), yb = 1.040 + .030 * r.z / l, t = mix(1., max(.07, smoothstep(.026, .060, abs(r.y - yb))), uBand * step(.93, r.y));
  return t * (1. - uCap.w * smoothstep(-.018, .012, r.y - uCap.x - uCap.y * r.z) * (1. - smoothstep(uCap.z - .03, uCap.z, l)) * (1. - earW(r) * smoothstep(.3, .8, uEar)));
}
vec3 posedN(vec3 p, vec3 n) { float h = headW(p); return normalize(mix(n, ry(uHeadR.x) * rx(uHeadR.y) * rz(uHeadR.z) * n, h)); }
`;
/** Rest-space offset: parts that hang on a node of their own (eyes) are posed as if they were vertices of the body. */
function pose(sh, U, at) {
  Object.assign(sh.uniforms, U, { uAt: { value: at }, uBlink: U.uBlink });
  sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\n' + POSE + 'uniform vec3 uAt; uniform float uBlink;')
    .replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\n objectNormal = posedN(position + uAt, objectNormal);')
    .replace('#include <begin_vertex>', 'vec3 transformed = position; if (length(uAt) > 0.01) transformed.y *= mix(1., .10, uBlink); transformed = posed(transformed + uAt) - uAt;');
}

const COAT_V = /* glsl */`
attribute vec3 _pal, _pam; varying vec3 vPal, vPam;
`;
const COAT_F = /* glsl */`
uniform vec3 uPal[6]; varying vec3 vPal, vPam;
/** the colours of his markings; j sharpens their edges hair by hair */
vec3 coatOf(float j) {
  vec3 a = vPal, b = vPam; a.yz = mix(a.yz, smoothstep(.30, .70, a.yz + (j - .5) * .42), .85); b.xy = mix(b.xy, smoothstep(.2, .8, b.xy + (j - .5) * .3), .5);
  float s = a.x + a.y + a.z + b.x + b.y, k = s > 1. ? 1. / s : 1.; return (uPal[0] * max(0., 1. - s) + (uPal[1] * a.x + uPal[2] * a.y + uPal[3] * a.z + uPal[4] * b.x + uPal[5] * b.y) * k) * b.z;
}
`;
const FUR_V = /* glsl */`
attribute float _fur; attribute vec3 _comb; uniform float uH; varying vec3 vRest; varying float vH, vFur;
`;
const NOISE = /* glsl */`
float fh(vec3 p) { p = fract(p * .3183099 + .1); p *= 17.; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float vn3(vec3 x) { vec3 i = floor(x), f = fract(x); f = f * f * (3. - 2. * f); return mix(mix(mix(fh(i), fh(i + vec3(1, 0, 0)), f.x), mix(fh(i + vec3(0, 1, 0)), fh(i + vec3(1, 1, 0)), f.x), f.y), mix(mix(fh(i + vec3(0, 0, 1)), fh(i + vec3(1, 0, 1)), f.x), mix(fh(i + vec3(0, 1, 1)), fh(i + vec3(1, 1, 1)), f.x), f.y), f.z); }
`;
const FUR_F = /* glsl */`
varying vec3 vRest; varying float vH, vFur;
` + NOISE;
/** his skin, under the hair: the same markings, in shade */
function skin(sh, U, rigid) {
  Object.assign(sh.uniforms, U); sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\n' + POSE + COAT_V + 'attribute float _fur; varying float vWet; varying vec3 vSk;')
    .replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>\n ${rigid ? '' : 'objectNormal = posedN(position, objectNormal);'}`)
    .replace('#include <begin_vertex>', `vPal = _pal; vPam = _pam; vSk = position; vWet = clamp(-_fur, 0., 1.); vec3 transformed = position; ${rigid ? '' : 'transformed = posed(ears(transformed, position));'}`);
  sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\n' + COAT_F + NOISE + 'varying vec3 vSk; varying float vWet;').replace('#include <color_fragment>', '#include <color_fragment>\n float wet = smoothstep(.10, .55, vWet), deep = 1. - smoothstep(.13, .315, vSk.z); { float g = vn3(vSk * vec3(210., 90., 210.)); diffuseColor.rgb = mix(coatOf(g) * (.50 + .30 * g), vec3(.235, .040, .036) * (.75 + .5 * vn3(vSk * 60.)) * (1. - .86 * deep), wet); }').replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n roughnessFactor = mix(roughnessFactor, .66, wet);').replace('#include <opaque_fragment>', 'outgoingLight *= 1. - wet * (.34 + .58 * deep);\n#include <opaque_fragment>');
}
function furry(sh, U, h) {
  Object.assign(sh.uniforms, U, { uH: { value: h } }); const body = !U.uRigid?.value;
  sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\n' + POSE + FUR_V + COAT_V)
    .replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>\n ${body ? 'objectNormal = posedN(position, objectNormal);' : ''}`)
    .replace('#include <begin_vertex>', `vRest = position; vH = uH; vPal = _pal; vPam = _pam; float len_ = max(0., _fur)${body ? ' * trimmed(position)' : ''}; vFur = len_;
      // hair leaves the skin upright, then gives in to the way he is combed and to its own weight
      vec3 lay = normalize(_comb + vec3(0., -.25, 0.)); float close_ = 1. - smoothstep(.014, .030, len_); vec3 transformed = position + normal * (len_ * uH * (1. - .46 * uH) * (1. - .42 * close_)) + lay * (len_ * uH * mix(uH * .86, 1.35, close_));
      ${body ? 'transformed = posed(ears(transformed, position));' : ''}`);
  sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\n' + COAT_F + FUR_F)
    .replace('#include <color_fragment>', `#include <color_fragment>
      {
        if (vFur < .003) discard;
        const mat3 R1 = mat3(.6124, -.3536, .7071, .7803, .4886, -.3904, -.1074, .7976, .5934);
        // locks: neighbouring hairs lean together and end in one point
        vec3 q = R1 * vRest, lk = q * 27.; vec3 lc = floor(lk), lf = fract(lk) - .5; float lr = fh(lc + 2.7); vec3 lo = (vec3(fh(lc + 5.1), fh(lc + 8.3), lr) - .5) * .5; float edge = length(lf - lo);
        float tuft = vn3(q * 24.), tuft2 = vn3(q * 61. + 9.);
        float fine = step(vFur + (vn3(q * 40.) - .5) * .016, .023); vec3 cp = q * mix(DENS, 330., fine); cp += (lf - lo) * vH * vH * 1.9; cp.xy += (tuft2 - .5) * vH * 1.6 * (1. + fine); vec3 cell = floor(cp); float rnd = fh(cell);
        vec3 f = fract(cp) - .5 - (vec3(fh(cell + 3.1), fh(cell + 7.7), fh(cell + 1.3)) - .5) * .42;
        float len = (.56 + .44 * rnd) * (.62 + .50 * tuft) * (1.12 - .52 * smoothstep(.15, .72, edge)), k = vH / len; if (k > 1.) discard;
        float r = mix(.42, .56, fh(cell + 5.5)) * (1. - .80 * k * k), a = 1. - smoothstep(r * .50, r, length(f)); if (a < .03) discard;
        diffuseColor.a = a * (1. - .45 * k * k) * smoothstep(.003, .013, vFur);
        // deep shade at the skin, sun on the tips, and every lock a slightly different brown
        vec3 c = coatOf(rnd); float up = pow(vH, .85), guard = step(.93, fh(cell + 11.3)) * step(.55, k) * (1. - fine);
        c *= mix(vec3(.36, .31, .29), vec3(1.30, 1.27, 1.20), up) * (.90 + .20 * lr) * (.92 + .16 * fh(cell + 9.2)); c *= mix(1., .80 + .32 * smoothstep(.62, .20, edge), up);
        diffuseColor.rgb = mix(c, uPal[3], guard * .16);
      }`.replace('DENS', body ? '150.' : '140.'));
}
/** griddled batter: pores, a caramel face, a pale rim */
function griddle(m, bean) {
  m.onBeforeCompile = (sh) => { sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vG;').replace('#include <begin_vertex>', '#include <begin_vertex>\n vG = position;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vG;\n' + NOISE).replace('#include <color_fragment>', `#include <color_fragment>
      { ${bean ? 'float b = vn3(vG * 150.), s = vn3(vG * 420.); diffuseColor.rgb *= .55 + .7 * b + .35 * s; roughnessFactorK = .30 + .4 * b;' : 'float por = smoothstep(.62, .80, vn3(vG * 210.)) + .6 * smoothstep(.66, .84, vn3(vG * 430. + 7.)), bl = vn3(vG * 34.) * .6 + vn3(vG * 90.) * .4; float br = 1. - smoothstep(.10, .42, dot(diffuseColor.rgb, vec3(.33))); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.52, .215, .062), br * .55); diffuseColor.rgb *= (.80 + .42 * bl) * (1. - .34 * por); diffuseColor.rgb = pow(diffuseColor.rgb, vec3(.92)); roughnessFactorK = .62 + .3 * por;'} }`).replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n roughnessFactor = roughnessFactorK;').replace('void main() {', 'float roughnessFactorK = .6;\nvoid main() {'); };
  m.customProgramCacheKey = () => 'griddle' + (bean ? 1 : 0); return m;
}

const LENS = /^Fingerprints/;
export class Raccoon {
  constructor(engine) { this.engine = engine; this.root = new THREE.Group(); this.root.name = 'Daifuku'; this.t = rand(0, 9); this.look = new THREE.Vector3(0, 0.9, 3); this.yaw = this.pitch = this.roll = 0; this.blinkT = 2; this.blink = 0; this.eatT = 3; this.eat = 0; this.chewing = 0; this.hop = 0; this.nod = 0; this.onChew = null; this.onCrumbs = null; }

  /** on: what he is wearing today (see dress) */
  async load(on = {}) {
    const g = await loadGLTF('/assets/models/raccoon.glb'), P = {}; g.scene.traverse((o) => { if (o.isMesh) P[o.name] = o; });
    const v = (x) => ({ value: x }), U = this.U = { uBreath: v(0), uChew: v(0), uChewSide: v(1), uJaw: v(0), uJawX: v(0), uProud: v(0), uSquash: v(0), uHeadR: v(new THREE.Vector3()), uBlink: v(0), uEar: v(0), uBand: v(1), uCap: v(new THREE.Vector4()), uPal: v(wearOf(START.coat).pal.map((c) => new THREE.Color(c))) }, zero = new THREE.Vector3(), lite = this.engine.lite, N = lite ? 10 : 22;
    this.inner = new THREE.Group(); this.root.add(this.inner); this.shells = [];
    const skinM = (rigid) => { const m = new THREE.MeshStandardMaterial({ roughness: 0.92 }); m.onBeforeCompile = (sh) => skin(sh, U, rigid); m.customProgramCacheKey = () => 'rcskin' + (rigid ? 1 : 0); return m; }, shade = (m, at, key) => { m.onBeforeCompile = (sh) => pose(sh, U, at); m.customProgramCacheKey = () => 'rc' + key; return m; };
    const posedMesh = (o, m, at = zero, key = '') => { const q = new THREE.Mesh(o.geometry, shade(m, at, key)); q.position.copy(at); q.castShadow = q.receiveShadow = true; q.frustumCulled = false; q.customDepthMaterial = shade(new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking }), at, 'd' + key); this.inner.add(q); return q; };
    const shells = this.shells_ = (geo, parent, rigid, own, n = N) => { const out = [], UU = { ...U, uRigid: v(rigid), ...own }; for (let i = 1; i <= n; i++) { const h = i / n, m = new THREE.MeshStandardMaterial({ roughness: 0.86, transparent: true, depthWrite: i < n * 0.5, envMapIntensity: 0.8 }); m.onBeforeCompile = (sh) => furry(sh, UU, h); m.customProgramCacheKey = () => 'rcfur' + (rigid ? 1 : 0); const s = new THREE.Mesh(geo, m); s.renderOrder = 4 + i; s.frustumCulled = false; s.receiveShadow = true; parent.add(s); out.push(s); } return out; };
    { const b = new THREE.Mesh(P.RC_Body.geometry, skinM(false)); b.castShadow = b.receiveShadow = true; b.frustumCulled = false; b.customDepthMaterial = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking }); b.customDepthMaterial.onBeforeCompile = (sh) => { Object.assign(sh.uniforms, U); sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\n' + POSE).replace('#include <begin_vertex>', 'vec3 transformed = posed(ears(position, position));'); }; b.customDepthMaterial.customProgramCacheKey = () => 'rcbodyd'; this.inner.add(b); } shells(P.RC_Body.geometry, this.inner, false);
    const M = {
      Nose: new THREE.MeshPhysicalMaterial({ color: 0x17110f, roughness: 0.36, clearcoat: 0.6, clearcoatRoughness: 0.25 }), Mouth: new THREE.MeshStandardMaterial({ color: 0x3a1a12, roughness: 0.6 }), Lip: new THREE.MeshPhysicalMaterial({ color: 0x2a1512, roughness: 0.46, clearcoat: 0.25, clearcoatRoughness: 0.4 }), Tongue: new THREE.MeshPhysicalMaterial({ color: 0xb65a5e, roughness: 0.42, clearcoat: 0.45, clearcoatRoughness: 0.35 }), Teeth: new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.3, clearcoat: 0.5, clearcoatRoughness: 0.2 }), Eye: new THREE.MeshPhysicalMaterial({ color: 0x040303, roughness: 0.08, clearcoat: 1, clearcoatRoughness: 0.03, envMapIntensity: 1.7 }),
      Indigo: cloth(0x263a66, 420), Cotton: cloth(0xeee2c8, 460), Red: cloth(0xa2362a, 460),
    };
    const S = this.parts = {}; M.Wool = new THREE.MeshStandardMaterial({ color: 0x93301f, roughness: 0.97 }); M.Wool.envMapIntensity = 0.7; M.Cord = cloth(0xa82e24, 420); M.Brass = new THREE.MeshPhysicalMaterial({ color: 0xd9a441, metalness: 1, roughness: 0.26 }); M.Hair = new THREE.MeshStandardMaterial({ color: 0xf3ead8, roughness: 0.5 });
    for (const [n, m] of [['RC_Nose', 'Nose'], ['RC_LipU', 'Lip'], ['RC_LipL', 'Lip'], ['RC_Tongue', 'Tongue'], ['RC_TeethU', 'Teeth'], ['RC_TeethL', 'Teeth'], ['RC_Whiskers', 'Hair'], ['RC_Stitches', 'Cotton'], ['RC_BandA', 'Cotton'], ['RC_BandB', 'Red'], ['RC_Knot', 'Cotton'], ['RC_KnotEndA', 'Cotton'], ['RC_KnotEndB', 'Red'], ['RC_CordA', 'Cord'], ['RC_Bell', 'Brass'], ['RC_BellRing', 'Brass'], ['RC_BellSlit', 'Mouth'], ['RC_ScarfRing', 'Wool'], ['RC_ScarfEnd', 'Wool']]) if (P[n]) { const mm = M[m].clone(); mm.userData.weave = M[m].userData.weave; const q = posedMesh(P[n], mm, zero, m + (mm.userData.weave || '') + (n === 'RC_ScarfEnd' ? 'e' : '')); if (/Scarf/.test(n)) knit(q.material, n === 'RC_ScarfEnd'); else if (mm.userData.weave) weave(q.material, mm.userData.weave); S[n.slice(3)] = q; if (/^RC_(Cord|Bell|Scarf)/.test(n)) q.visible = false; if (n === 'RC_Whiskers') q.castShadow = false; }
    this.P = P; this.posedMesh = posedMesh; this.on = {}; this.worn = {};
    for (const n of ['RC_EyeL', 'RC_EyeR']) posedMesh(P[n], M.Eye.clone(), P[n].position.clone(), n).castShadow = false;
    for (const n of ['RC_EyeL', 'RC_EyeR']) posedMesh({ geometry: new THREE.SphereGeometry(0.0050, 12, 10).scale(1.15, 1, 0.5) }, new THREE.MeshBasicMaterial({ color: 0xfff6e6 }), P[n].position.clone().add(new THREE.Vector3(-0.0068, 0.0082, 0.0112)), 'glint').castShadow = false;
    // two arms and a cake: they swing from the shoulders together, up to his mouth and back
    const arms = this.arms = new THREE.Group(); arms.position.set(0, 0.625, 0.03); this.inner.add(arms); const at = arms.position.clone().negate(), arm = new THREE.Group(); arm.position.copy(at); arms.add(arm);
    const mir = P.RC_Arm.geometry.clone(); { const p = mir.attributes.position, n = mir.attributes.normal, c = mir.attributes._comb, ix = mir.index; for (let i = 0; i < p.count; i++) { p.setX(i, -p.getX(i)); n.setX(i, -n.getX(i)); c?.setX(i, -c.getX(i)); } for (let i = 0; i < ix.count; i += 3) { const a = ix.getX(i + 1); ix.setX(i + 1, ix.getX(i + 2)); ix.setX(i + 2, a); } }
    this.hands = [P.RC_Arm.geometry, mir].map((geo) => { const h = new THREE.Group(), m = new THREE.Mesh(geo, skinM(true)); m.castShadow = m.receiveShadow = true; m.frustumCulled = false; h.add(m); arm.add(h); shells(geo, h, true); return h; });
    this.arm = arm; const cake = new THREE.Mesh(P.RC_Cake.geometry, griddle(new THREE.MeshStandardMaterial({ vertexColors: true }), false)), bean = new THREE.Mesh(P.RC_Bean.geometry, griddle(new THREE.MeshPhysicalMaterial({ vertexColors: true, clearcoat: 0.3, clearcoatRoughness: 0.4 }), true)); this.dorayaki = [cake, bean]; for (const m of [cake, bean]) { m.castShadow = m.receiveShadow = true; m.frustumCulled = false; arm.add(m); }
    const tail = this.tail = new THREE.Group(); tail.position.set(0.18, 0.16, -0.30); const ta = new THREE.Group(); ta.position.copy(tail.position).negate(); tail.add(ta); this.inner.add(tail); const tm = new THREE.Mesh(P.RC_Tail.geometry, skinM(true)); tm.castShadow = true; tm.frustumCulled = false; ta.add(tm); shells(P.RC_Tail.geometry, ta, true);
    await this.dress(on); return this;
  }

  /** change of clothes: { hat, eyes, neck, apron, snack, coat }, by id; anything left out goes back to his own */
  async dress(w) { const W = { ...START, ...w }; for (const k of Object.keys(START)) if (this.on[k] !== W[k]) { this.on[k] = W[k]; await this._put(k, W[k] ? wearOf(W[k]) : null); } }
  async _put(slot, w) {
    const U = this.U, S = this.parts, still = () => this.on[slot] === (w?.id || ''); let news = [];
    if (slot === 'coat') { (w || wearOf(START.coat)).pal.forEach((c, i) => U.uPal.value[i].set(c)); return; }
    if (slot === 'apron') {
      const m = cloth(w.col ?? 0xffffff, w.map ? 300 : 420); if (w.map) { const t = (await loadTex(w.map, { repeat: true })).clone(); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.setScalar(w.rep); t.needsUpdate = true; m.map = t; } if (!still()) return;
      news = ['RC_Apron', 'RC_Pocket'].map((n) => { const mm = m.clone(); mm.userData.weave = m.userData.weave; const q = this.posedMesh(this.P[n], mm, undefined, 'apron' + (w.map ? 1 : 0)); weave(mm, m.userData.weave, !!w.map); return q; });
    } else if (w?.src) {
      const g = (await loadGLTF(`/assets/wear/${w.src}.glb`)).scene; if (!still()) return; g.updateMatrixWorld(true); const f = w.fit || { s: 0.44, p: [0, 0.932, 0.096], r: [0, 0, 0] }, sc = [f.s].flat(), M = new THREE.Matrix4().compose(new THREE.Vector3(...f.p), new THREE.Quaternion().setFromEuler(new THREE.Euler(...f.r)), new THREE.Vector3(sc[0], sc[1] ?? sc[0], sc[2] ?? sc[0]));
      g.traverse((o) => { if (!o.isMesh) return; const geo = o.geometry.clone().applyMatrix4(slot === 'snack' ? o.matrixWorld : M.clone().multiply(o.matrixWorld)); let m = o.material.clone(), key = 'wear';
        if (w.cloth != null) geo.computeBoundingBox(); if (w.cloth != null && !(/PM3D_Cylinder3D_[69]/.test(m.name) && geo.boundingBox.max.x - geo.boundingBox.min.x < 0.6)) { m = cloth(w.cloth, 260); key = 'wcloth'; } else if (/PM3D/.test(m.name)) m = new THREE.MeshStandardMaterial({ color: 0xc9973c, metalness: 1, roughness: 0.34 });
        if (/Fell|Bobbel/.test(m.name)) {                       // the white trim is real fluff, not a picture of it
          const n = geo.attributes.position.count, c3 = (x, y, z) => { const a = new Float32Array(n * 3); for (let i = 0; i < n; i++) a.set([x, y, z], i * 3); return new THREE.BufferAttribute(a, 3); }; geo.setAttribute('_fur', new THREE.BufferAttribute(new Float32Array(n).fill(0.036), 1)); geo.setAttribute('_comb', c3(0.15, -0.8, 0.2)); geo.setAttribute('_pal', c3(0, 0, 1)); geo.setAttribute('_pam', c3(0, 0, 1.04));
          const own = { uBand: { value: 0 }, uEar: { value: 0 }, uCap: { value: new THREE.Vector4() } }, f = this.posedMesh({ geometry: geo }, new THREE.MeshStandardMaterial({ color: 0xcfc4b2, roughness: 1 }), undefined, 'fluff'); news.push(f, ...this.shells_(geo, this.inner, false, own, 14)); return; }
        if (w.matte) { m.metalness = 0; m.metalnessMap = m.roughnessMap = null; m.roughness = 0.94; m.envMapIntensity = 0.7; if (m.normalScale) m.normalScale.setScalar(1.2); }
        if (w.lens && m.name === 'Metal') { const a = geo.attributes.position, n = geo.attributes.normal; for (let i = 0; i < a.count; i++) a.setXYZ(i, a.getX(i) + n.getX(i) * 0.0021, a.getY(i) + n.getY(i) * 0.0021, a.getZ(i) + n.getZ(i) * 0.0021); m = new THREE.MeshPhysicalMaterial({ color: w.wire, metalness: w.wire === 0x15110f ? 0 : 1, roughness: 0.28, clearcoat: 0.5 }); key = 'wire'; }
        else if (w.lens && LENS.test(m.name)) { // coloured glass takes light away; what it gives back is only the shine on top
          const t = new THREE.MeshBasicMaterial({ color: new THREE.Color(1, 1, 1).lerp(new THREE.Color(w.lens[0]), w.lens[1]), blending: THREE.MultiplyBlending, premultipliedAlpha: true, transparent: true, depthWrite: false, toneMapped: false, side: THREE.FrontSide }), q = this.posedMesh({ geometry: geo }, t, undefined, 'tint'); q.castShadow = false; q.renderOrder = 40; news.push(q);
          m = new THREE.MeshPhysicalMaterial({ color: 0x000000, transparent: true, opacity: 0.16, roughness: 0.26, clearcoat: 1, clearcoatRoughness: 0.2, envMapIntensity: 2.0, depthWrite: false }); key = 'lens'; }
        if (w.tint && m.color) m.color.set(w.tint); if (m.metalness === 1 && !m.metalnessMap && m.name === 'None') m.roughness = 0.3; m.side = THREE.DoubleSide;
        if (slot === 'snack') { const q = new THREE.Mesh(geo, m); q.castShadow = q.receiveShadow = true; q.frustumCulled = false; news.push(q); return; }
        const q = this.posedMesh({ geometry: geo }, m, undefined, key + (m.userData.weave || '') + (w.grey ? 'g' : '')); if (m.userData.weave) weave(m, m.userData.weave); if (w.grey) grey(m); if (key === 'lens') { q.castShadow = false; q.renderOrder = 41; } news.push(q); });
      if (slot === 'snack') { const h = new THREE.Group(); h.position.set(f.p[0], 0.600 + f.p[1], 0.485 + f.p[2]); h.rotation.set(...f.r); h.scale.set(sc[0], sc[1] ?? sc[0], sc[2] ?? sc[0]); h.add(...news); this.arm.add(h); news = [h]; }
    }
    for (const o of this.worn[slot] || []) { o.removeFromParent(); o.traverse((q) => { if (q.isMesh) q.material.dispose(); }); } this.worn[slot] = news;
    if (slot === 'hat') { const band = !!w && w.band != null; for (const k of ['BandA', 'BandB', 'Knot', 'KnotEndA', 'KnotEndB']) S[k].visible = band; if (band) for (const k of ['BandB', 'KnotEndB']) S[k].material.color.set(w.band); U.uBand.value = band ? 1 : 0; U.uEar.value = w?.ear || 0; w?.cap ? U.uCap.value.set(...w.cap, 1) : U.uCap.value.set(0, 0, 0, 0); }
    if (slot === 'neck') { for (const k of ['CordA', 'Bell', 'BellRing', 'BellSlit']) S[k].visible = w?.part === 'bell'; for (const k of ['ScarfRing', 'ScarfEnd']) { S[k].visible = w?.part === 'scarf'; if (w?.part === 'scarf') S[k].material.color.set(w.col); } if (w?.part === 'bell') S.CordA.material.color.set(w.col); }
    if (slot === 'snack') { this.dorayaki.forEach((o) => { o.visible = !w?.src; }); this.hands.forEach((h, i) => { h.position.x = (i ? 1 : -1) * (w?.grip || 0); }); }
  }

  /** a bite now, please */
  munch() { if (this.eat <= 0) this.eatT = 0; }
  /** pleased with you */
  cheer() { this.hop = 1; this.nod = 1.6; this.eatT = Math.max(this.eatT, 2.6); }
  shake() { this.no = 1; }
  /** seconds of talk */
  speak(s) { this.talking = s; }

  update(dt) {
    const U = this.U, t = (this.t += dt); U.uBreath.value = Math.sin(t * 1.55) * 0.5 + 0.5 * Math.sin(t * 1.55 - 0.6) ** 3;
    // looking: the head follows a moment late, and tilts when it is curious
    const l = this.root.worldToLocal(this.look.clone()), hy = THREE.MathUtils.clamp(Math.atan2(l.x, l.z), -0.62, 0.62), hp = THREE.MathUtils.clamp(-Math.atan2(l.y - 0.92, Math.hypot(l.x, l.z)), -0.32, 0.36), busy = this.eat > 0 ? 0.25 : 1;
    this.yaw = damp(this.yaw, hy * busy, 3.2, dt); this.pitch = damp(this.pitch, hp * busy, 3.2, dt); this.nod = Math.max(0, this.nod - dt); this.no = Math.max(0, (this.no || 0) - dt);
    // eating: up, one bite, down, and a good long chew
    this.eatT -= dt; if (this.eatT < 0 && this.eat <= 0) { this.eat = 1; this.bitten = false; }
    let up = 0; if (this.eat > 0) { this.eat -= dt / 1.9; const k = 1 - Math.max(0, this.eat); up = k < 0.4 ? THREE.MathUtils.smoothstep(k, 0, 0.36) : k < 0.58 ? 1 : 1 - THREE.MathUtils.smoothstep(k, 0.58, 1); if (k > 0.42 && !this.bitten) { this.bitten = true; this.chewing = 3.4; this.chewSide = Math.random() < 0.5 ? 0 : 1; this.onCrumbs?.(); this.onChew?.(1); } if (this.eat <= 0) this.eatT = rand(5.5, 11); }
    this.chewing = Math.max(0, this.chewing - dt); const cw = Math.min(1, this.chewing * 1.6, (3.4 - this.chewing) * 3 + 0.2) * (this.chewing > 0 ? 1 : 0), beat = Math.sin(t * 11.5); if (this.chewing > 0.3 && beat > 0 && this._b <= 0) this.onChew?.(0); this._b = beat;
    U.uChew.value = damp(U.uChew.value, cw * (0.72 + 0.28 * beat), 18, dt); U.uChewSide.value = damp(U.uChewSide.value, this.chewSide ?? 1, 5, dt);
    // the mouth: opens for the bite and snaps shut on it, grinds with the lips closed, then has a word to say about it
    this.talking = Math.max(0, (this.talking || 0) - dt); const bite = this.eat > 0 && !this.bitten ? THREE.MathUtils.smoothstep(up, 0.45, 0.95) : 0, talk = this.talking > 0 ? Math.min(1, this.talking * 5) * (0.10 + 0.34 * Math.abs(Math.sin(t * 9.1) * Math.sin(t * 5.3 + 1.1))) : 0;
    U.uJaw.value = this.hold ?? damp(U.uJaw.value, Math.max(bite, talk, cw * (0.5 + 0.5 * beat) * 0.13, this.hop > 0.2 ? 0.34 : 0), bite > 0 || this.bitten && this.eat > 0.4 ? 26 : 17, dt); U.uJawX.value = damp(U.uJawX.value, cw * Math.sin(t * 11.5 - 0.9) * (this.chewSide ? 1 : -1), 16, dt);
    U.uHeadR.value.set(this.yaw + (this.no > 0 ? Math.sin(this.no * 16) * 0.16 * this.no : 0), this.pitch + up * 0.17 + (this.nod > 0 ? Math.sin(this.nod * 10) * 0.07 * Math.min(1, this.nod) : 0) + cw * beat * 0.012, this.yaw * -0.16 + Math.sin(t * 0.43) * 0.025 + (this.curious || 0) * 0.13);
    this.arms.rotation.x = -up * 0.47 - U.uBreath.value * 0.015 + this.pitch * 0.02; this.arms.position.y = 0.625 + up * 0.035 + U.uBreath.value * 0.004; this.arms.position.z = 0.03 + U.uBreath.value * 0.006 - up * 0.02;
    this.blinkT -= dt; if (this.blinkT < 0) { this.blink = 1; this.blinkT = Math.random() < 0.2 ? 0.28 : rand(2, 5.5); } this.blink = Math.max(0, this.blink - dt * 6.5); U.uBlink.value = Math.max(Math.sin(this.blink * Math.PI), up > 0.6 ? 1 : 0);
    this.hop = Math.max(0, this.hop - dt * 1.7); const hh = this.hop > 0 ? Math.abs(Math.sin((1 - this.hop) * Math.PI * 2)) * this.hop : 0; this.inner.position.y = hh * 0.07; U.uSquash.value = damp(U.uSquash.value, this.hop > 0 ? (0.5 - hh) * 0.8 : 0, 14, dt); this.inner.rotation.z = Math.sin(t * 0.7) * 0.008;
    this.tail.rotation.z = Math.sin(t * 1.1) * 0.05 + (this.nod > 0 ? Math.sin(t * 9) * 0.07 : 0); this.tail.rotation.x = Math.sin(t * 0.8 + 1) * 0.04;
  }
  dispose() { this.root.traverse((o) => { if (o.isMesh) o.material.dispose(); }); }
}

function cloth(c, w) { const m = new THREE.MeshPhysicalMaterial({ color: c, roughness: 0.92, sheen: 0.45, sheenRoughness: 0.6, sheenColor: new THREE.Color(c).lerp(new THREE.Color(1, 1, 1), 0.55) }); m.userData.weave = w; return m; }
/** stocking stitch: columns of little Vs, thick yarn, a halo of loose fibres */
function knit(m, hang) {
  const old = m.onBeforeCompile; m.onBeforeCompile = (sh, r) => { old?.call(m, sh, r); sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vR;').replace('vec3 transformed = position;', 'vR = position; vec3 transformed = position;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vR;\n' + NOISE + `
      float knitH(vec3 p, out float hue) { vec2 q = ${hang ? 'vec2(p.x + p.y * .16, p.y) * vec2(74., 88.)' : 'vec2(p.y * 74. + 2. * vn3(vec3(atan(p.x, p.z) * 3., 0., 0.)), atan(p.x, p.z) * 26.)'}; float side = fract(q.x) - .5; q.y += abs(side) * 1.25; float row = fract(q.y) - .5, leg = 1. - smoothstep(.0, .30, abs(abs(side) - .25)); hue = fh(vec3(floor(q), 3.)); return sqrt(max(0., leg)) * (1. - 1.6 * row * row) + .10 * vn3(p * 420.); }`)
      .replace('#include <color_fragment>', '#include <color_fragment>\n float hueK; float hK = knitH(vR, hueK); hK = mix(.62, hK, 1. - smoothstep(.0055, .014, length(fwidth(vR)))); diffuseColor.rgb *= (.34 + .78 * hK) * (.92 + .16 * hueK);')
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
      { vec3 sx = dFdx(-vViewPosition), sy = dFdy(-vViewPosition), R1k = cross(sy, normal), R2k = cross(normal, sx); float dt = dot(sx, R1k) * faceDirection; vec2 dh = vec2(dFdx(hK), dFdy(hK)) * .0055; normal = normalize(abs(dt) * normal - sign(dt) * (dh.x * R1k + dh.y * R2k)); }`); };
}
/** take a printed cloth down to its light and dark, ready to be dyed */
function grey(m) { const old = m.onBeforeCompile; m.onBeforeCompile = (sh, r) => { old?.call(m, sh, r); sh.fragmentShader = sh.fragmentShader.replace('#include <map_fragment>', '#include <map_fragment>\n diffuseColor.rgb = diffuse * pow(dot(sampledDiffuseColor.rgb, vec3(.5, .3, .2)), .55) * 3.4;'); }; }
/** thread by thread: a plain weave in his own space, a little uneven, worn pale where it rubs */
function weave(m, n, print) {
  const old = m.onBeforeCompile; m.onBeforeCompile = (sh, r) => { old?.call(m, sh, r); sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vR; varying vec3 vRN;').replace('vec3 transformed = position;', 'vR = position; vRN = normal; vec3 transformed = position;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vR; varying vec3 vRN;\n' + NOISE).replace('#include <color_fragment>', `#include <color_fragment>
      { vec2 q = abs(vRN.z) > abs(vRN.x) ? vR.xy : vR.zy; if (abs(vRN.y) > .8) q = vR.xz; q *= ${n}.; vec2 c = floor(q), f = fract(q) - .5; float over = mod(c.x + c.y, 2.), th = over > .5 ? f.x : f.y, al = over > .5 ? f.y : f.x; float lit = mix(.68, (1. - th * th * 3.2) * (1. - al * al * 1.1), 1. - smoothstep(.22, .60, max(length(dFdx(q)), length(dFdy(q))))); float slub = vn3(vec3(c.x * .11, c.y * 1.7, 1.)) * .5 + vn3(vec3(c.x * 1.7, c.y * .11, 5.)) * .5, wear = smoothstep(.52, .78, vn3(vR * 13.)); diffuseColor.rgb *= (.62 + .46 * lit) * (.82 + .36 * slub); diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * 1.5 + .03, wear * ${print ? '.12' : '.4'}); }`); };
}
