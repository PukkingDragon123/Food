import * as THREE from 'three';
import { loadGLTF } from '../core/assets.js';

/**
 * Daifuku, your landlord: a very old tanuki with a beard down to his sash and glasses nobody has ever seen through.
 * Sculpted in tools/make_tanuki.py, dressed in tools/blender/build_tanuki.py; here he gets his coat (blended shells of combed
 * hair, tufted, with guard hairs), his cloth and his manners. One deformation runs through everything he wears, so beard,
 * glasses, hat and fur always move as one animal. He has no eyes to act with: the brows, the lenses and the beard do it.
 * Local frame: about 1.2 units tall sitting, +z towards you.
 */
const damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt)), rand = (a, b) => a + Math.random() * (b - a), v = (x) => ({ value: x }), V3 = THREE.Vector3;

/** how much of a point goes with his head: the whole of what he wears on it, none of his clothes, and the fur in between */
const HEAD = { all: '1.', none: '0.', fur: 'max(smoothstep(.72, .84, p.y), smoothstep(.27, .35, abs(p.x)) * smoothstep(.64, .70, p.y))', beard: 'smoothstep(.56, .83, p.y)' };
const POSE = (w = 'fur') => /* glsl */`
uniform float uBreath, uChew, uChewSide, uJaw, uJawX, uSquash, uLaugh; uniform vec2 uBrow, uSway; attribute float _jaw; uniform vec3 uHeadR;      // yaw, pitch, roll
mat3 rx(float a) { float c = cos(a), s = sin(a); return mat3(1., 0., 0., 0., c, s, 0., -s, c); }
mat3 ry(float a) { float c = cos(a), s = sin(a); return mat3(c, 0., -s, 0., 1., 0., s, 0., c); }
mat3 rz(float a) { float c = cos(a), s = sin(a); return mat3(c, s, 0., -s, c, 0., 0., 0., 1.); }
float headW(vec3 p) { return ${HEAD[w]}; }
vec3 posed(vec3 p) {
  vec3 r = p;
  // breath fills the belly first, then the chest; when he laughs it is mostly belly
  vec3 b1 = (p - vec3(0., .34, .08)) / vec3(.52, .28, .50), b2 = (p - vec3(0., .62, .0)) / vec3(.38, .18, .36); float belly = exp(-dot(b1, b1)), chest = exp(-dot(b2, b2));
  p += normalize(vec3(p.x, .02, p.z) + 1e-4) * (uBreath * (.013 * belly + .009 * chest) + uLaugh * .020 * belly); p.y += (uBreath * .006 + uLaugh * .012) * smoothstep(.45, .8, p.y);
  float side = smoothstep(-.06, .06, p.x), h = headW(r); vec3 cL = vec3(.215, .848, .11), cR = vec3(-.215, .848, .11); float gL = exp(-dot(p - cL, p - cL) / .0125), gR = exp(-dot(p - cR, p - cR) / .0125);
  p += normalize(p - vec3(0., .87, 0.)) * (gL * uChew * mix(.35, 1., uChewSide) + gR * uChew * mix(1., .35, uChewSide)) * .040;
  if (_jaw > 0.) { float a = _jaw * (uJaw * .30 - .084); vec2 q = p.yz - vec2(.852, .060); p.yz = vec2(.852, .060) + vec2(q.x * cos(a) - q.y * sin(a), q.x * sin(a) + q.y * cos(a)); p.x += _jaw * uJawX * .010; }
  ${w === 'beard' ? `// brows up, one or both; the moustache rides on what he chews; the beard swings after him
  float br = smoothstep(.90, .955, r.y) * smoothstep(.02, .10, r.z); p.y += br * mix(uBrow.y, uBrow.x, side) * .038 * (1. - .5 * smoothstep(.16, .28, abs(r.x))); p.z += br * .006 * max(uBrow.x, uBrow.y);
  float ta = smoothstep(.05, .16, abs(r.x)) * (1. - smoothstep(.86, .90, r.y)) * smoothstep(.19, .22, r.z + abs(r.x) * .2); p.y += ta * (uChew * .010 * sin(uJawX * 2. + r.x * 6.) + uJaw * .016); p.x += ta * sign(r.x) * uJaw * .016;
  float dn = clamp((.80 - r.y) / .38, 0., 1.); dn *= dn; p.xz += uSway * dn * .16; p.y += dot(uSway, uSway) * dn * .05;` : ''}
  vec3 c = vec3(0., .74, -.01); p = mix(p, c + ry(uHeadR.x) * rx(uHeadR.y) * rz(uHeadR.z) * (p - c), h);
  p.y *= 1. - uSquash * .06; p.xz *= 1. + uSquash * .035; return p;
}
vec3 posedN(vec3 p, vec3 n) { float h = headW(p); return normalize(mix(n, ry(uHeadR.x) * rx(uHeadR.y) * rz(uHeadR.z) * n, h)); }
`;
/** a part that only follows along; `extra` is the material's own shader */
function pose(m, U, w, key, extra) {
  m.onBeforeCompile = (sh) => { Object.assign(sh.uniforms, U); sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\n' + POSE(w)).replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\n objectNormal = posedN(position, objectNormal);').replace('#include <begin_vertex>', 'vec3 transformed = posed(position);'); extra?.(sh); };
  m.customProgramCacheKey = () => 'tk' + w + key; return m;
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
attribute float _fur; attribute vec3 _comb; uniform float uH; varying vec3 vRest, vComb; varying float vH, vFur;
`;
const NOISE = /* glsl */`
float fh(vec3 p) { p = fract(p * .3183099 + .1); p *= 17.; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float vn3(vec3 x) { vec3 i = floor(x), f = fract(x); f = f * f * (3. - 2. * f); return mix(mix(mix(fh(i), fh(i + vec3(1, 0, 0)), f.x), mix(fh(i + vec3(0, 1, 0)), fh(i + vec3(1, 1, 0)), f.x), f.y), mix(mix(fh(i + vec3(0, 0, 1)), fh(i + vec3(1, 0, 1)), f.x), mix(fh(i + vec3(0, 1, 1)), fh(i + vec3(1, 1, 1)), f.x), f.y), f.z); }
`;
const FUR_F = /* glsl */`
varying vec3 vRest, vComb; varying float vH, vFur;
` + NOISE;
/** his skin, under the hair: the same markings, in shade */
function skin(sh, U, rigid) {
  Object.assign(sh.uniforms, U); sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\n' + POSE(U.W) + COAT_V + 'attribute float _fur; varying float vWet; varying vec3 vSk;')
    .replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>\n ${rigid ? '' : 'objectNormal = posedN(position, objectNormal);'}`)
    .replace('#include <begin_vertex>', `vPal = _pal; vPam = _pam; vSk = position; vWet = clamp(-_fur, 0., 1.); vec3 transformed = position; ${rigid ? '' : 'transformed = posed(transformed);'}`);
  sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\n' + COAT_F + NOISE + 'varying vec3 vSk; varying float vWet;').replace('#include <color_fragment>', '#include <color_fragment>\n float wet = smoothstep(.10, .55, vWet), deep = 1. - smoothstep(.13, .315, vSk.z); { float g = vn3(vSk * vec3(210., 90., 210.)); diffuseColor.rgb = mix(coatOf(g) * (.50 + .30 * g)' + (U.W === 'beard' ? ' * 1.25' : '') + ', vec3(.235, .040, .036) * (.75 + .5 * vn3(vSk * 60.)) * (1. - .86 * deep), wet); }').replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n roughnessFactor = mix(roughnessFactor, .66, wet);').replace('#include <opaque_fragment>', 'outgoingLight *= 1. - wet * (.34 + .58 * deep);\n#include <opaque_fragment>');
}
function furry(sh, U, h) {
  Object.assign(sh.uniforms, U, { uH: { value: h } }); const body = !U.uRigid?.value, beard = U.W === 'beard';
  sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\n' + POSE(U.W) + FUR_V + COAT_V)
    .replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>\n ${body ? 'objectNormal = posedN(position, objectNormal);' : ''}`)
    .replace('#include <begin_vertex>', `vRest = position; vComb = _comb; vH = uH; vPal = _pal; vPam = _pam; float len_ = max(0., _fur); vFur = len_;
      // hair leaves the skin upright, then gives in to the way he is combed and to its own weight
      vec3 lay = normalize(_comb + vec3(0., -.25, 0.)); float close_ = 1. - smoothstep(.014, .030, len_); vec3 transformed = position + normal * (len_ * uH * (1. - .46 * uH) * (1. - .42 * close_)) + lay * (len_ * uH * mix(uH * .86, 1.35, close_));
      ${body ? 'transformed = posed(transformed);' : ''}`);
  sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\n' + COAT_F + FUR_F)
    .replace('#include <color_fragment>', `#include <color_fragment>
      {
        if (vFur < .003) discard;
        const mat3 R1 = mat3(.6124, -.3536, .7071, .7803, .4886, -.3904, -.1074, .7976, .5934);
        // locks: neighbouring hairs lean together and end in one point
        ${beard ? 'vec3 dr = normalize(vComb), o_ = vRest - vec3(0., .84, .26); o_ -= dr * dot(o_, dr) * .90; o_ += (vn3(vRest * 21.) - .5) * .010; vec3 q = R1 * o_, lk = q * 40.;' : 'vec3 q = R1 * vRest, lk = q * 27.;'} vec3 lc = floor(lk), lf = fract(lk) - .5; float lr = fh(lc + 2.7); vec3 lo = (vec3(fh(lc + 5.1), fh(lc + 8.3), lr) - .5) * .5; float edge = length(lf - lo);
        float tuft = vn3(q * 24.), tuft2 = vn3(q * 61. + 9.);
        float fine = ${beard ? '0.' : 'step(vFur + (vn3(q * 40.) - .5) * .016, .023)'}; vec3 cp = q * mix(DENS, 330., fine); cp += (lf - lo) * vH * vH * 1.9; cp.xy += (tuft2 - .5) * vH * 1.6 * (1. + fine); vec3 cell = floor(cp); float rnd = fh(cell);
        vec3 f = fract(cp) - .5 - (vec3(fh(cell + 3.1), fh(cell + 7.7), fh(cell + 1.3)) - .5) * .42;
        float len = (.56 + .44 * rnd) * (.62 + .50 * tuft) * (1.12 - .52 * smoothstep(.15, .72, edge)), k = vH / len; if (k > 1.) discard;
        float r = mix(.42, .56, fh(cell + 5.5)) * (1. - .80 * k * k), a = 1. - smoothstep(r * .50, r, length(f)); if (a < .03) discard;
        diffuseColor.a = a * (1. - .45 * k * k) * smoothstep(.003, .013, vFur);
        // deep shade at the skin, sun on the tips, and every lock a slightly different brown
        vec3 c = coatOf(rnd); float up = pow(vH, .85), guard = step(.93, fh(cell + 11.3)) * step(.55, k) * (1. - fine);
        c *= mix(${beard ? 'vec3(.58, .53, .48)' : 'vec3(.36, .31, .29)'}, vec3(1.30, 1.27, 1.20), up) * (.90 + .20 * lr) * (.92 + .16 * fh(cell + 9.2)); c *= mix(1., .80 + .32 * smoothstep(.62, .20, edge), up);
        diffuseColor.rgb = mix(c, uPal[3], guard * .16);
      }`.replace('DENS', beard ? '260.' : body ? '150.' : '140.'));
}
/** griddled batter: pores, a caramel face, a pale rim */
function griddle(m, bean) {
  m.onBeforeCompile = (sh) => { sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vG;').replace('#include <begin_vertex>', '#include <begin_vertex>\n vG = position;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vG;\n' + NOISE).replace('#include <color_fragment>', `#include <color_fragment>
      { ${bean ? 'float b = vn3(vG * 150.), s = vn3(vG * 420.); diffuseColor.rgb *= .55 + .7 * b + .35 * s; roughnessFactorK = .30 + .4 * b;' : 'float por = smoothstep(.62, .80, vn3(vG * 210.)) + .6 * smoothstep(.66, .84, vn3(vG * 430. + 7.)), bl = vn3(vG * 34.) * .6 + vn3(vG * 90.) * .4; float br = 1. - smoothstep(.10, .42, dot(diffuseColor.rgb, vec3(.33))); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.52, .215, .062), br * .55); diffuseColor.rgb *= (.80 + .42 * bl) * (1. - .34 * por); diffuseColor.rgb = pow(diffuseColor.rgb, vec3(.92)); roughnessFactorK = .62 + .3 * por;'} }`).replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n roughnessFactor = roughnessFactorK;').replace('void main() {', 'float roughnessFactorK = .6;\nvoid main() {'); };
  m.customProgramCacheKey = () => 'griddle' + (bean ? 1 : 0); return m;
}


/** what he wears: hand-woven, darned, and older than you. stuff: facing or cuff, robe, robe collar, sash (none of them: the jacket) */
function cloth(sh) {
  sh.vertexShader = 'attribute vec4 _stuff; varying vec4 vS; varying vec3 vO;\n' + sh.vertexShader.replace('vec3 transformed = ', 'vS = _stuff; vO = position; vec3 transformed = ');
  sh.fragmentShader = 'varying vec4 vS; varying vec3 vO; float H_ = 0.;\n' + NOISE + `
    vec3 rough_(vec3 n, vec3 p, float h) { vec3 a = dFdx(p), b = dFdy(p), r1 = cross(b, n), r2 = cross(n, a); float d = dot(a, r1); vec3 g = sign(d) * (dFdx(h) * r1 + dFdy(h) * r2); return normalize(abs(d) * n - g); }
    float line_(float x, float w) { float f = fwidth(x) + 1e-5; return 1. - smoothstep(w, w + f, abs(fract(x - .5) - .5)); }
  ` + sh.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
    { float ao = vColor.r, fac = smoothstep(.45, .55, vS.x), robe = smoothstep(.45, .55, vS.y), col = smoothstep(.45, .55, vS.z), sash = smoothstep(.45, .55, vS.w); vec3 p = vO; float a = atan(p.x, p.z), r = length(p.xz);
      vec2 t = vec2(a * .36 * 210., p.y * 210.); float px = max(length(fwidth(p)) * 210. * .5, 1e-4), far = smoothstep(.25, .8, px), over = step(.5, fract((floor(t.x) + floor(t.y)) * .5)), weave = mix(mix(abs(sin(t.x * 3.1416)), abs(sin(t.y * 3.1416)), over), .637, far), slub = vn3(vec3(a * 10., p.y * 74., 1.)) * .5 + vn3(vec3(a * 90., p.y * 9., 5.)) * .5, wear = vn3(p * 9.) * .6 + vn3(p * 23.) * .4;
      vec3 c = mix(vec3(.128, .052, .026), vec3(.235, .110, .056), wear * .55 + slub * .45);                                                    // persimmon-dyed hemp, faded on the folds
      // two darns: a square of indigo on the back and one on the elbow, held with running stitches
      vec2 b1 = vec2(p.x + .10, p.y - .40) / vec2(.085, .070), b2 = vec2(p.y - .455, p.z - .13) / vec2(.050, .060); float m1 = max(abs(b1.x), abs(b1.y)) + .03 * (vn3(p * 40.) - .5), m2 = max(abs(b2.x), abs(b2.y)); m1 = p.z < -.1 ? m1 : 9.; m2 = p.x > .42 ? m2 : 9.; float m = min(m1, m2), patch_ = 1. - smoothstep(1., 1.03, m);
      c = mix(c, mix(vec3(.030, .045, .085), vec3(.075, .100, .160), slub), patch_); { vec2 q = m1 < m2 ? b1 : b2; float st = line_(q.y * 3.5, .07) * step(.42, fract(q.x * 9. + floor(q.y * 3.5 + .5) * .5)) * (1. - far * .6); c = mix(c, vec3(.62, .56, .44), st * (1. - smoothstep(1.10, 1.16, m))); }
      vec3 rb = mix(vec3(.082, .095, .086), vec3(.150, .165, .145), slub * .6 + wear * .4); float s1 = line_(a * 15., .10), s2 = line_(a * 15. + .22, .035); rb = mix(rb, vec3(.040, .048, .050), s1 * .75); rb = mix(rb, vec3(.36, .33, .25), s2 * .45); c = mix(c, rb, robe);
      c = mix(c, mix(vec3(.022, .020, .024), vec3(.055, .050, .054), slub), fac); c = mix(c, vec3(.60, .54, .43) * (.78 + .3 * slub), col);
      vec3 sa = mix(vec3(.26, .150, .036), vec3(.42, .265, .075), slub); float zy = p.y * 58.; sa = mix(sa, vec3(.10, .040, .028), line_(zy * .5, .13) * .8); { float d = abs(fract(a * 9.) - .5) + abs(fract(zy * .5) - .5) * .8; sa = mix(sa, vec3(.60, .47, .24), smoothstep(.20, .16, d) * .6); } c = mix(c, sa, sash);
      diffuseColor.rgb = c * (.78 + .34 * weave) * mix(.30, 1.06, ao); H_ = weave * .0016 * (1. - far) + slub * .0022; }`)
    .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n normal = rough_(normal, -vViewPosition, H_ * .7);');
}
/** the lenses give back the room, white, with a hard bar of light across them; never him */
function lens(sh) {
  // drawn, not polished: one flat tone and two strokes of light with hard edges, which slide when he turns or when something occurs to him
  sh.fragmentShader = 'uniform float uGlint, uShine;\n' + sh.fragmentShader.replace('#include <color_fragment>', `
    vec2 q = vColor.xy * 2. - 1.; float R = length(q), s = q.x * .80 + q.y * .60 + vColor.z * .16 - 4. * (uGlint - step(.5, uGlint)), w = fwidth(q.x * .8 + q.y * .6) + 1e-4, k = max(smoothstep(.17 + w, .17 - w, abs(s - .32)), smoothstep(.055 + w, .055 - w, abs(s + .05))) * (1. - smoothstep(.80, .83, R)); vec3 g = mix(vec3(.50, .54, .50), vec3(.98, .95, .87), k); diffuseColor.rgb = g; float lens_ = .55 + .45 * k;`)
    .replace('#include <normal_fragment_maps>', 'normal = normalize(vViewPosition * vec3(.35, .35, 1.));').replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n totalEmissiveRadiance += g * lens_ * uShine;');
}

const PAL = [0x8f7a63, 0xb7a386, 0x40322a, 0xf7f1e4, 0x3a2e27, 0xb58674];

export class Tanuki {
  constructor(engine) { this.engine = engine; this.root = new THREE.Group(); this.root.name = 'Daifuku'; this.t = rand(0, 9); this.look = new V3(0, 0.9, 3); this.yaw = this.pitch = 0; this.eatT = 3; this.eat = this.chewing = this.hop = this.nod = this.no = this.talking = this.laughing = 0; this.sway = new THREE.Vector2(); this.swayV = new THREE.Vector2(); this.onChew = this.onCrumbs = null; this.curious = 0; this.scheme = 0; this.glintT = 3; this.glint = 0; }

  async load() {
    const g = await loadGLTF('/assets/models/tanuki.glb'), P = {}; g.scene.traverse((o) => { if (o.isMesh) P[o.name.replace('TK_', '')] = o.geometry; }); const lite = this.engine.lite, N = (n) => (lite ? Math.ceil(n / 2) : n);
    const U = this.U = { uBreath: v(0), uChew: v(0), uChewSide: v(1), uJaw: v(0), uJawX: v(0), uSquash: v(0), uLaugh: v(0), uBrow: v(new THREE.Vector2()), uSway: v(new THREE.Vector2()), uHeadR: v(new V3()), uGlint: v(0), uShine: v(0.10), uPal: v(PAL.map((c) => new THREE.Color(c))) };
    const uni = (W, rigid = false) => { const o = { ...U, uRigid: v(rigid) }; Object.defineProperty(o, 'W', { value: W }); return o; }; this.inner = new THREE.Group(); this.root.add(this.inner);
    const depth = (W, key) => pose(new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking }), U, W, 'd' + key), put = (geo, m, parent = this.inner, dm = null) => { const q = new THREE.Mesh(geo, m); q.castShadow = q.receiveShadow = true; q.frustumCulled = false; if (dm) q.customDepthMaterial = dm; parent.add(q); return q; };
    /** something with hair on it: the skin, then shells of fur one above the other */
    const hairy = (geo, parent, W, n, rigid = false) => {
      const UU = uni(W, rigid), sk = new THREE.MeshStandardMaterial({ roughness: 0.94 }); sk.onBeforeCompile = (sh) => skin(sh, UU, rigid); sk.customProgramCacheKey = () => 'tkskin' + W + rigid; put(geo, sk, parent, rigid ? null : depth(W, 'h'));
      for (let i = 1; i <= n; i++) { const h = i / n, m = new THREE.MeshStandardMaterial({ roughness: 0.88, transparent: true, depthWrite: i < n * 0.5, envMapIntensity: 0.8 }); m.onBeforeCompile = (sh) => furry(sh, UU, h); m.customProgramCacheKey = () => 'tkfur' + W + rigid; const s = put(geo, m, parent); s.castShadow = false; s.userData.cloth = true; s.renderOrder = 4 + i + (W === 'beard' ? 30 : 0); }
    };
    const thing = (n, W, m, extra, key = '') => put(P[n], pose(m, U, W, key || n, extra), this.inner, depth(W, n === 'Tongue' || n === 'Nose' ? 'j' : 'p')), phys = (o) => new THREE.MeshPhysicalMaterial(o), std = (o) => new THREE.MeshStandardMaterial(o);
    hairy(P.Body, this.inner, 'fur', N(20)); hairy(P.Beard, this.inner, 'beard', N(14));
    const wear = () => phys({ vertexColors: true, roughness: 0.95, sheen: 0.35, sheenRoughness: 0.6, sheenColor: new THREE.Color(0.7, 0.6, 0.5) }); thing('Clothes', 'none', wear(), cloth, 'cl');
    thing('Hat', 'all', std({ vertexColors: true, roughness: 0.70, envMapIntensity: 0.8 })); thing('Frames', 'all', phys({ vertexColors: true, roughness: 0.42, clearcoat: 0.25, clearcoatRoughness: 0.4 })); this.lenses = thing('Lenses', 'all', std({ vertexColors: true, roughness: 1, envMapIntensity: 0.5, side: THREE.DoubleSide }), lens); this.lenses.castShadow = false;
    thing('Nose', 'all', phys({ color: 0x17110f, roughness: 0.40, clearcoat: 0.5, clearcoatRoughness: 0.3 })); thing('Tongue', 'all', phys({ color: 0x9a4a4c, roughness: 0.46, clearcoat: 0.4, clearcoatRoughness: 0.35 })); thing('Fang', 'all', phys({ color: 0xe0d2ac, roughness: 0.35, clearcoat: 0.4 })); thing('Whiskers', 'all', std({ color: 0xf0ead9, roughness: 0.5 })).castShadow = false;
    thing('Cord', 'none', std({ color: 0x8c7f66, roughness: 0.95 })); thing('Keys', 'none', std({ color: 0xa67a38, metalness: 1, roughness: 0.40 }));
    // two arms and a cake: they swing from the shoulders together, up to his mouth and back
    const arms = this.arms = new THREE.Group(); arms.position.set(0, 0.640, 0.02); this.inner.add(arms); const arm = this.arm = new THREE.Group(); arm.position.copy(arms.position).negate(); arms.add(arm); this.sides = {}; for (const s of [1, -1]) { const g = this.sides[s] = new THREE.Group(); g.position.set(s * 0.25, 0.640, 0.02); g.inner = new THREE.Group(); g.inner.position.copy(g.position).negate(); g.add(g.inner); arm.add(g); }
    const flip = (geo) => { const q = geo.clone(); for (const k of ['position', 'normal', '_comb']) { const a = q.attributes[k]; if (a) for (let i = 0; i < a.count; i++) a.setX(i, -a.getX(i)); } const ix = q.index; for (let i = 0; i < ix.count; i += 3) { const a = ix.getX(i + 1); ix.setX(i + 1, ix.getX(i + 2)); ix.setX(i + 2, a); } return q; };
    for (const s of [1, -1]) { hairy(s > 0 ? P.Arm : flip(P.Arm), this.sides[s].inner, 'none', N(8), true); const m = wear(); m.onBeforeCompile = (sh) => { sh.vertexShader = sh.vertexShader.replace('#include <begin_vertex>', 'vec3 transformed = position;'); cloth(sh); }; m.customProgramCacheKey = () => 'tksleeve'; put(s > 0 ? P.Sleeve : flip(P.Sleeve), m, this.sides[s].inner); }
    this.dorayaki = [put(P.Cake, griddle(std({ vertexColors: true }), false), arm), put(P.Bean, griddle(phys({ vertexColors: true, clearcoat: 0.3, clearcoatRoughness: 0.4 }), true), arm)];
    const tail = this.tail = new THREE.Group(); tail.position.set(0.16, 0.14, -0.30); const ta = new THREE.Group(); ta.position.copy(tail.position).negate(); tail.add(ta); this.inner.add(tail); hairy(P.Tail, ta, 'none', N(16), true); return this;
  }

  /** paws empty and down: something is coming. clear(false) gives him back his own dorayaki */
  clear(on = true) { for (const o of this.dorayaki) o.visible = !on; this.rest = on ? 1 : 0; this.grip = null; this.eat = 0; this.eatT = on ? 1e9 : 3; }
  /** where a piece goes between his paws, standing on edge with its top towards you (world space) */
  holdPose() { const p = this.arm.localToWorld(new V3(0, 0.566, 0.532)), q = this.arm.getWorldQuaternion(new THREE.Quaternion()).multiply(new THREE.Quaternion().setFromAxisAngle(new V3(1, 0, 0), 1.22)); return { pos: p, quat: q }; }
  /** a bite now, please */
  munch() { if (this.eat <= 0) this.eatT = 0; }
  /** pleased with you */
  cheer() { this.hop = 1; this.nod = 1.6; this.eatT = Math.max(this.eatT, 2.6); }
  shake() { this.no = 1; }
  /** seconds of talk */
  speak(s) { this.talking = s; }
  laugh(s = 2) { this.laughing = s; this.eatT = Math.max(this.eatT, s + 2); }
  /** light runs across the glasses */
  gleam() { this.glint = 1; }

  update(dt) {
    const U = this.U, t = (this.t += dt), S = THREE.MathUtils.smoothstep; U.uBreath.value = Math.sin(t * 1.35) * 0.5 + 0.5 * Math.sin(t * 1.35 - 0.6) ** 3;
    // looking: an old head follows late, and tilts when it is curious
    const l = this.root.worldToLocal(this.look.clone()), hy = THREE.MathUtils.clamp(Math.atan2(l.x, l.z), -0.62, 0.62), hp = THREE.MathUtils.clamp(-Math.atan2(l.y - 0.92, Math.hypot(l.x, l.z)), -0.30, 0.36), busy = this.eat > 0 ? 0.25 : 1, y0 = this.yaw, p0 = this.pitch;
    this.yaw = damp(this.yaw, hy * busy, 2.6, dt); this.pitch = damp(this.pitch, hp * busy, 2.6, dt); this.nod = Math.max(0, this.nod - dt); this.no = Math.max(0, this.no - dt); this.laughing = Math.max(0, this.laughing - dt);
    // eating: up, one bite, down, and a good long chew
    this.eatT -= dt; if (this.eatT < 0 && this.eat <= 0) { this.eat = 1; this.bitten = false; }
    let up = 0; if (this.eat > 0) { this.eat -= dt / 2.1; const k = 1 - Math.max(0, this.eat); up = k < 0.4 ? S(k, 0, 0.36) : k < 0.58 ? 1 : 1 - S(k, 0.58, 1); if (k > 0.42 && !this.bitten) { this.bitten = true; this.chewing = 3.8; this.chewSide = Math.random() < 0.5 ? 0 : 1; this.onCrumbs?.(); this.onBite?.(); this.onChew?.(1); } if (this.eat <= 0) this.eatT = this.dorayaki[0].visible ? rand(6, 12) : 1e9; }
    this.chewing = Math.max(0, this.chewing - dt); const cw = Math.min(1, this.chewing * 1.6, (3.8 - this.chewing) * 3 + 0.2) * (this.chewing > 0 ? 1 : 0), beat = Math.sin(t * 10.2); if (this.chewing > 0.3 && beat > 0 && this._b <= 0) this.onChew?.(0); this._b = beat;
    U.uChew.value = damp(U.uChew.value, cw * (0.72 + 0.28 * beat), 18, dt); U.uChewSide.value = damp(U.uChewSide.value, this.chewSide ?? 1, 5, dt);
    this.talking = Math.max(0, this.talking - dt); const bite = this.eat > 0 && !this.bitten ? S(up, 0.45, 0.95) : 0, talk = this.talking > 0 ? Math.min(1, this.talking * 5) * (0.12 + 0.42 * Math.abs(Math.sin(t * 8.3) * Math.sin(t * 4.9 + 1.1))) : 0, ha = Math.min(1, this.laughing * 2), hah = ha * Math.abs(Math.sin(t * 9.5));
    U.uJaw.value = damp(U.uJaw.value, Math.max(bite, talk, ha * 0.55 + hah * 0.35, cw * (0.5 + 0.5 * beat) * 0.13, this.hop > 0.2 ? 0.34 : 0), bite > 0 || (this.bitten && this.eat > 0.4) ? 26 : 17, dt); U.uJawX.value = damp(U.uJawX.value, cw * Math.sin(t * 10.2 - 0.9) * (this.chewSide ? 1 : -1), 16, dt); U.uLaugh.value = damp(U.uLaugh.value, hah, 22, dt);
    const roll = this.yaw * -0.14 + Math.sin(t * 0.43) * 0.022 + (this.curious || 0) * 0.13; U.uHeadR.value.set(this.yaw + (this.no > 0 ? Math.sin(this.no * 16) * 0.16 * this.no : 0), this.pitch + up * 0.13 + (this.nod > 0 ? Math.sin(this.nod * 8) * 0.07 * Math.min(1, this.nod) : 0) + cw * beat * 0.012 - ha * 0.16 + hah * 0.03 + (this.scheme || 0) * 0.13, roll);
    // the beard comes after the head; the brows say what the eyes cannot
    const f = new THREE.Vector2(-(this.yaw - y0) * 13, (this.pitch - p0) * 9 + (U.uJaw.value - (this._j || 0)) * 0.6); this._j = U.uJaw.value; this.swayV.addScaledVector(this.sway, -46 * dt).multiplyScalar(Math.exp(-4.5 * dt)).add(f); this.sway.addScaledVector(this.swayV, dt).clampLength(0, 0.45); U.uSway.value.set(this.sway.x + Math.sin(t * 0.9) * 0.012, this.sway.y + U.uBreath.value * 0.02);
    const wob = this.talking > 0 ? 0.35 * Math.sin(t * 3.1) + 0.2 : 0, cu = this.curious || 0, sc = this.scheme || 0; U.uBrow.value.x = damp(U.uBrow.value.x, wob + cu * 1.1 + ha * 0.8 - sc * 0.5 + up * 0.7, 9, dt); U.uBrow.value.y = damp(U.uBrow.value.y, wob * 0.7 + cu * 0.1 + ha * 0.8 - sc * 0.5 + up * 0.7, 9, dt);
    this.glintT -= dt; if (this.glintT < 0) { this.glint = 1; this.glintT = rand(7, 15); } this.glint = Math.max(0, this.glint - dt * 1.15); U.uGlint.value = 1 - this.glint;
    this.restK = damp(this.restK || 0, this.rest || 0, 5, dt); this.gripK = damp(this.gripK ?? 0.075, this.grip != null ? this.grip / 0.70 : 0.075, 7, dt); for (const s of [1, -1]) this.sides[s].rotation.y = -s * THREE.MathUtils.clamp((0.082 - this.gripK) / 0.49, -0.1, 0.19); this.arms.rotation.x = this.restK * 0.20 - up * 0.50 - U.uBreath.value * 0.013 + this.pitch * 0.02 - hah * 0.02; this.arms.position.y = 0.640 + up * 0.030 + U.uBreath.value * 0.004 + hah * 0.008; this.arms.position.z = 0.02 + U.uBreath.value * 0.005 - up * 0.02;
    this.hop = Math.max(0, this.hop - dt * 1.7); const hh = this.hop > 0 ? Math.abs(Math.sin((1 - this.hop) * Math.PI * 2)) * this.hop : 0; this.inner.position.y = hh * 0.055; U.uSquash.value = damp(U.uSquash.value, this.hop > 0 ? (0.5 - hh) * 0.8 : 0, 14, dt); this.inner.rotation.z = Math.sin(t * 0.6) * 0.007;
    this.tail.rotation.z = Math.sin(t * 1.0) * 0.05 + (this.nod > 0 ? Math.sin(t * 8) * 0.06 : 0) + ha * Math.sin(t * 9) * 0.05; this.tail.rotation.x = Math.sin(t * 0.8 + 1) * 0.04;
  }
  dispose() { this.root.traverse((o) => { if (o.isMesh) { o.material.dispose(); o.customDepthMaterial?.dispose?.(); } }); }
}
