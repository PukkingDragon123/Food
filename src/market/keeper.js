import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { Face } from './paint.js';
import { loadGLTF } from '../core/assets.js';
import { Puffs } from '../fx/puffs.js';

/**
 * The three who keep the stalls of the old market: Usu the rabbit (flour, sugar, beans), Kuma-san the bear (eggs, milk,
 * honey) and Saru the macaque (fruit). Sculpted in tools/make_keepers.py, packed in tools/blender/build_keepers.py; here
 * they get their coats, their cloth, their eyes and their manners. One bend runs through everything a keeper is and wears.
 * Local frame: metres, floor at y = 0, +z towards the customer. They end at the hips: stand them behind something.
 */
const damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt)), rand = (a, b) => a + Math.random() * (b - a), v = (x) => ({ value: x }), V3 = THREE.Vector3, clamp = THREE.MathUtils.clamp, S = THREE.MathUtils.smoothstep;

/** the bend. HEAD: skin and hair of the head; WORN: goes with the head as it is; LID: an eyelid; ARM: arms and clothes */
const BEND = /* glsl */`
uniform vec3 uHead, uNeck, uHinge, uBow, uHip, uChest, uWide, uCheek, uEarP[2], uEar[2], uSh[2], uEl[2], uWr[2], uTurn[6], uSlide[2], uEyeP[2]; uniform vec4 uBrow, uLid; uniform float uBreath, uJaw, uPuff, uGrin, uEyeR;
vec3 turn(vec3 p, vec3 r) { float a = length(r); if (a < 1e-5) return p; vec3 k = r / a; float c = cos(a), s = sin(a); return p * c + cross(k, p) * s + k * dot(k, p) * (1. - c); }
void about(inout vec3 p, inout vec3 n, vec3 c, vec3 r) { p = c + turn(p - c, r); n = turn(n, r); }
void bend(inout vec3 p, inout vec3 n) {
  vec3 r = p; int s = p.x > 0. ? 0 : 1; float side = p.x > 0. ? 1. : -1.;
#if PART == HEAD || PART == WORN
  if (_rig.y > 0.) { float a = _rig.y * (uJaw - uHinge.z); about(p, n, vec3(0., uHinge.xy), vec3(a, 0., 0.)); }
#endif
#if PART == HEAD
  // brows: how high (x left, y right), and how cross (z, w)
  float ax = abs(r.x) / uCheek.x, lr = smoothstep(-.45, .45, r.x / uCheek.x), up = mix(uBrow.y, uBrow.x, lr); p.y += _rig.w * (up + mix(uBrow.w, uBrow.z, lr) * (ax - .62)); p.z += _rig.w * .25 * max(up, 0.);
  vec3 q = vec3(abs(p.x), p.yz) - uCheek; float g = exp(-dot(q, q) / (uCheek.x * uCheek.x * .28)); p += normalize(vec3(side, .1, .5)) * g * uPuff; p.y += g * uGrin;
  about(p, n, uEarP[s], uEar[s] * _rig.z);
#endif
#if PART == LID
  s = _lid.w > .5 ? 0 : 1; float k = s == 0 ? (_lid.x > .5 ? uLid.x : uLid.z) : (_lid.x > .5 ? uLid.y : uLid.w); vec3 e = uEyeP[s], a0 = p - e, a1 = _shut - e; p = e + normalize(mix(a0, a1, k)) * mix(length(a0), length(a1), clamp(k, 0., 1.)); n = normalize(mix(n, normalize(p - e), .8));
#endif
#if PART == LID || PART == WORN
  about(p, n, uNeck, uHead);
#elif PART == HEAD
  about(p, n, uNeck, uHead * _rig.x);
#else
  s = _rig.w > .5 ? 0 : 1;
  #if PART == ARM
  about(p, n, uWr[s], uTurn[s * 3 + 2] * _rig.z);
  #else
  about(p, n, uNeck, uHead * _rig.z);
  #endif
  p += uSlide[s] * _rig.y;
  about(p, n, uEl[s], uTurn[s * 3 + 1] * _rig.y); about(p, n, uSh[s], uTurn[s * 3] * _rig.x);
#endif
  vec3 b = (p - uChest) / uWide; p += normalize(vec3(p.x, .02, p.z + .02)) * uBreath * exp(-dot(b, b)); p.y += uBreath * .6 * smoothstep(uHip.y + uWide.y * .5, uChest.y + uWide.y, p.y);
  about(p, n, uHip, uBow * smoothstep(uHip.y - .02, uHip.y + uWide.y * 1.6, p.y));
}
`;
const NOISE = /* glsl */`
float fh(vec3 p) { p = fract(p * .3183099 + .1); p *= 17.; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float vn3(vec3 x) { vec3 i = floor(x), f = fract(x); f = f * f * (3. - 2. * f); return mix(mix(mix(fh(i), fh(i + vec3(1, 0, 0)), f.x), mix(fh(i + vec3(0, 1, 0)), fh(i + vec3(1, 1, 0)), f.x), f.y), mix(mix(fh(i + vec3(0, 0, 1)), fh(i + vec3(1, 0, 1)), f.x), mix(fh(i + vec3(0, 1, 1)), fh(i + vec3(1, 1, 1)), f.x), f.y), f.z); }
vec3 rough_(vec3 n, vec3 p, float h) { vec3 a = dFdx(p), b = dFdy(p), r1 = cross(b, n), r2 = cross(n, a); float d = dot(a, r1); vec3 g = sign(d) * (dFdx(h) * r1 + dFdy(h) * r2); return normalize(abs(d) * n - g); }
`;
const PARTS = ['HEAD', 'WORN', 'LID', 'ARM', 'CLOTH'], DEF = PARTS.map((p, i) => `#define ${p} ${i}\n`).join('');
/** what a vertex carries, for each part */
const HAS = { HEAD: 'attribute vec4 _rig;', WORN: 'attribute vec4 _rig;', LID: 'attribute vec3 _shut; attribute vec4 _lid;', ARM: 'attribute vec4 _rig;', CLOTH: 'attribute vec4 _rig;' };
/** a material that bends; vert / frag: what else it does */
function bends(m, U, part, key, { head = '', pre = '', body = '', frag } = {}) {
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, U);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>\n${DEF}#define PART ${part}\n${HAS[part]}\n${BEND}${head}`)
      .replace('#include <beginnormal_vertex>', m.isMeshDepthMaterial ? '' : '#include <beginnormal_vertex>\n vec3 bent_ = position;\n { ' + pre + '\n bend(bent_, objectNormal); }')
      .replace('#include <begin_vertex>', (m.isMeshDepthMaterial ? 'vec3 bent_ = position, n_ = vec3(0., 1., 0.); bend(bent_, n_);' : '') + 'vec3 transformed = bent_;\n' + body);
    frag?.(sh);
  };
  m.customProgramCacheKey = () => 'kp' + part + key; return m;
}

const COAT_V = /* glsl */`
attribute vec4 _pal, _pam, _comb; attribute vec2 _fur; varying vec4 vPal, vPam; varying vec3 vRest, vComb; varying float vH, vFur, vSky; uniform float uH;
`;
const COAT_F = /* glsl */`
uniform vec3 uPal[6], uRoot, uTip, uShade; uniform float uDens; varying vec4 vPal, vPam; varying vec3 vRest, vComb; varying float vH, vFur, vSky;
/** the colours of the markings; j sharpens their edges hair by hair */
vec3 coatOf(float j) {
  vec4 a = vPal; float b = vPam.x; a.yzw = mix(a.yzw, smoothstep(.28, .72, a.yzw + (j - .5) * .42), .8);
  float s = a.x + a.y + a.z + a.w + b, k = s > 1. ? 1. / s : 1.; return (uPal[0] * max(0., 1. - s) + (uPal[1] * a.x + uPal[2] * a.y + uPal[3] * a.z + uPal[4] * a.w + uPal[5] * b) * k) * vPam.y * 2.;
}
vec3 shade_(float o) { return mix(uShade, vec3(1.), smoothstep(.0, .90, o)); }
` + NOISE;
const carry = 'vRest = position; vComb = _comb.xyz; vPal = _pal; vPam = _pam; vFur = _fur.x * .16; vSky = _comb.w;';
/** the skin under the hair; where there is no hair (a monkey's face, a palm, the mouth) it is all there is */
const skin = (sh) => {
  sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\n' + COAT_F).replace('#include <color_fragment>', `#include <color_fragment>
    float wet = smoothstep(.10, .60, vPam.z), bare = 1. - smoothstep(.002, .007, vFur), H_ = 0.; { float g = vn3(vRest * vec3(260., 120., 260.)), m = vn3(vRest * 38.) * .6 + vn3(vRest * 90.) * .4; vec3 c = coatOf(.5);
      vec3 hide = c * (.86 + .22 * m) * (.94 + .12 * g); float fl = vn3(vRest * 17. + 4.), cr = 1. - abs(2. * vn3(vRest * vec3(330., 520., 330.)) - 1.); hide *= mix(vec3(1.10, .88, .86), vec3(1.02, 1.05, 1.03), smoothstep(.25, .75, fl * .6 + m * .4)); hide *= 1. - .16 * smoothstep(.80, .98, cr) - .10 * step(.80, vn3(vRest * 240.)); vec3 under = coatOf(g) * mix(uRoot, vec3(1.), .30) * (.80 + .25 * g);
      diffuseColor.rgb = mix(mix(under, hide, bare) * shade_(vSky), vec3(.20, .036, .034) * (.75 + .5 * m) * smoothstep(.05, .55, vSky + .1), wet); H_ = m * .0022 * bare * (1. - smoothstep(.10, .35, length(fwidth(vRest)) * 60.)); }`)
    .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n roughnessFactor = mix(mix(.96, .80, bare), .58, wet);').replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n normal = rough_(normal, -vViewPosition, H_);');
};
/** hair: shells of it, one above the other; neighbouring hairs lean together into locks */
const hair = (sh) => {
  sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\n' + COAT_F).replace('#include <color_fragment>', `#include <color_fragment>
    {
      if (vFur < .0022) discard;
      const mat3 R1 = mat3(.6124, -.3536, .7071, .7803, .4886, -.3904, -.1074, .7976, .5934);
      vec3 q = R1 * vRest; float tuft = vn3(q * uDens * .17), tuft2 = vn3(q * uDens * .42 + 9.), l1 = vn3(q * uDens * .13 + 3.), l2 = vn3(q * uDens * .13 + 21.), lr = vn3(q * uDens * .26 + 5.), edge = .72 - 1.1 * abs(l1 - .5) - .9 * abs(l2 - .5); vec2 lean = (vec2(l1, l2) - .5) * 2.;
      float fine = 1. - smoothstep(.010, .020, vFur); vec3 cp = q * uDens * mix(1., 1.45, step(.5, fine)); cp.xy += lean * vH * vH * 2.2; cp.xy += (tuft2 - .5) * vH * 1.6; vec3 cell = floor(cp); float rnd = fh(cell);
      vec3 f = fract(cp) - .5 - (vec3(fh(cell + 3.1), fh(cell + 7.7), fh(cell + 1.3)) - .5) * .42;
      float len = (.56 + .44 * rnd) * (.64 + .48 * tuft) * (1.10 - .50 * smoothstep(.30, .72, edge)), k = vH / len; if (k > 1.) discard;
      float r = mix(.44, .58, fh(cell + 5.5)) * (1. - .80 * k * k), a = 1. - smoothstep(r * .45, r, length(f));
      // far away a hair is smaller than a pixel: then only its lock is seen
      float px = length(fwidth(vRest)) * uDens, far = smoothstep(.45, 1.3, px); a = mix(a, (1. - k) * .85, far); if (a < .03) discard;
      diffuseColor.a = a * (1. - .45 * k * k) * smoothstep(.002, .009, vFur);
      vec3 c = coatOf(rnd); float up = pow(vH, .8); c *= mix(uRoot, uTip, up) * (.92 + .16 * lr) * mix(.90 + .20 * fh(cell + 9.2), 1., far); c *= mix(1., .82 + .28 * smoothstep(.62, .20, edge), up);
      diffuseColor.rgb = c * mix(shade_(vSky), vec3(1.), up * .45);
    }`);
};
const hairV = /* glsl */`
  // hair leaves the skin upright, then gives in to the way it is combed and to its own weight
  float len_ = _fur.x * .16, close_ = 1. - smoothstep(.012, .028, len_); vec3 lay = normalize(_comb.xyz + vec3(0., -.22, 0.)); bent_ += normal * (len_ * uH * (1. - .46 * uH) * (1. - .42 * close_)) + lay * (len_ * uH * mix(uH * .86, 1.25, close_)); vH = uH;`;

/** cotton and hemp: threads, slubs, dye worn off the folds, stitches along the edges. dye() is each keeper's own wardrobe */
const cloth = (dye) => (sh) => {
  sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec4 vC; varying vec2 vW; varying vec3 vO;\n' + NOISE + `
    float line_(float x, float w) { float f = fwidth(x) + 1e-5; return (1. - smoothstep(w, w + f, abs(fract(x - .5) - .5))) * (1. - smoothstep(.25, .6, f)); }
    float WV = 1.;
    /** running stitches at a distance e from the edge */
    float sewn(float e, float at) { vec2 dx = vec2(dFdx(vW.x), dFdy(vW.x)), dy = vec2(dFdx(vW.y), dFdy(vW.y)), de = vec2(dFdx(e), dFdy(e)); float D = dx.x * dy.y - dx.y * dy.x, eu = (de.x * dy.y - de.y * dy.x), ev = (dx.x * de.y - dx.y * de.x), t = abs(eu) > abs(ev) ? vW.y : vW.x, f = fwidth(e) + 1e-5, l = 1. - smoothstep(.045, .045 + f, abs(e - at)); return l * smoothstep(.0, .12, abs(fract(t * 105.) - .5) - .16) * (1. - smoothstep(.12, .35, f)); }
    ${dye}
  `).replace('#include <color_fragment>', `#include <color_fragment>
    float H_ = 0.; { float id = floor(vC.x * 8. + .5), sky = vC.y; vec2 t = vW * 430.; float px = max(length(fwidth(t)) * .5, 1e-4), far = smoothstep(.25, .8, px), over = step(.5, fract((floor(t.x) + floor(t.y)) * .5)), weave = mix(mix(abs(sin(t.x * 3.1416)), abs(sin(t.y * 3.1416)), over), .637, far), slub = vn3(vec3(vW.x * 34., vW.y * 260., 1. + id)) * .5 + vn3(vec3(vW.x * 300., vW.y * 30., 5.)) * .5, wear = vn3(vO * 15.) * .6 + vn3(vO * 41.) * .4;
      vec3 c = dye(id, vW, vO, slub, wear, vC.z, sky); c = mix(c, vec3(.78, .73, .64) * (.9 + .2 * slub), clamp(vC.w * smoothstep(.35, .75, vn3(vO * 120.) * .55 + vn3(vO * 33.) * .6), 0., 1.) * .42);
      diffuseColor.rgb = c * mix(1., .80 + .31 * weave, WV) * mix(vec3(.30, .25, .27), vec3(1.05), smoothstep(.05, .95, sky)); H_ = (WV * weave * .0002 * (1. - smoothstep(.12, .35, px)) + slub * .0006 * (1. - smoothstep(.3, .9, px))) + wear * .0016; }`)
    .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n normal = rough_(normal, -vViewPosition, H_ * .6);');
};
/** eyes: the dorayaki's own. A dot of chocolate on either side, and a blink presses it to a line */
const EYE_V = 'attribute vec3 _e; attribute float _side;', EYE_P = '{ float k_ = clamp(_side > .5 ? uLid.x : uLid.y, 0., 1.); vec3 c_ = _side > .5 ? uEyeP[0] : uEyeP[1]; bent_.y = c_.y + (bent_.y - c_.y) * (1. - .84 * k_) + uEyeR * .55 * k_ * (.5 - _e.x * _e.x); bent_.z -= _e.z * .84 * k_; }';
const CHOC = 0x2a140b;
/** Spectacles, laid against this very face: rings, bridge, arms that vanish into the fur. S: {at, r, tilt, wire, one, arm} */
function specs(head, S) {
  const P = head.attributes.position, F = head.attributes._fur, [cx, cy] = S.at, r = S.r, k = Math.tan(S.tilt), cs = Math.cos(S.tilt), top = (x, y, e = 0.007) => { let z = -9; for (let i = 0; i < P.count; i++) if (Math.abs(P.getX(i) - x) < e && Math.abs(P.getY(i) - y) < e) z = Math.max(z, P.getZ(i) + (F ? F.getX(i) * 0.05 : 0)); return z; };
  let z = -9; for (let a = 0; a < 20; a++) { const dx = Math.cos(a * 0.314) * r, t = top(cx + dx, cy + Math.sin(a * 0.314) * r); if (t > 0) z = Math.max(z, t + dx * k); } z += S.wire * 0.6 - (S.dig || 0);
  const on = (dx, dy, dz = 0) => new V3(cx + dx * cs, cy + dy, z - dx * Math.sin(S.tilt) + dz), wires = [], tube = (pts, w, n = 40, closed = false) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, closed), n, w, 9, closed), flip = (g) => { const m = g.clone().scale(-1, 1, 1), I = m.index.array; for (let i = 0; i < I.length; i += 3) [I[i], I[i + 1]] = [I[i + 1], I[i]]; return m; };
  const ring = tube(Array.from({ length: 28 }, (_, i) => on(Math.cos(i * 0.2244) * r, Math.sin(i * 0.2244) * r * (S.flat ?? 1))), S.wire, 84, true), arm = tube([on(r, r * 0.12), on(r * 1.12, r * 0.14, -0.012), new V3(...S.arm)], S.wire * 0.85, 20);
  wires.push(ring); if (S.chain) wires.push(tube(S.chain.map((c, i) => (i ? new V3(...c) : on(r * 0.75, -r * 0.7))), 0.0011, 40)); else wires.push(arm);
  if (!S.one) { wires.push(flip(ring), flip(arm)); const a = on(-r, r * 0.25), y = a.y + r * 0.28; wires.push(tube([a, new V3(a.x * 0.5, y, Math.max(a.z, top(0, y) + 0.003)), new V3(0, y + r * 0.05, Math.max(a.z, top(0, y) + 0.004)), new V3(-a.x * 0.5, y, Math.max(a.z, top(0, y) + 0.003)), new V3(-a.x, a.y, a.z)], S.wire, 24)); }
  const g = mergeGeometries(wires.map((x) => { x.deleteAttribute('uv'); return x; })); g.setAttribute('_rig', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 4), 4)); return g;
}

/** an open paw towards the goods: the forearm along d, the palm up. A rotation vector for the elbow and one for the wrist */
const qv = (q) => { const a = 2 * Math.acos(clamp(q.w, -1, 1)), s = Math.sqrt(Math.max(1e-9, 1 - q.w * q.w)); return new V3(q.x, q.y, q.z).multiplyScalar(a < 1e-4 ? 2 : (a > Math.PI ? a - 2 * Math.PI : a) / s); };
const frame = (d, n) => { const z = d.clone().normalize(), y = n.clone().addScaledVector(z, -n.dot(z)).normalize(); return new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(new V3().crossVectors(y, z), y, z)); };
function reach(o, s, d, palm = new V3(0, 1, 0), along = d) {
  const { R } = o, m = s ? 1 : -1, fore = new V3(...R.wr[s]).sub(new V3(...R.el[s])).normalize(), f = new V3(...R.hand[0]), n = new V3(...R.hand[1]); f.x *= m; n.x *= m;                       // R.hand is the right one's (s = 1)
  const qf = new THREE.Quaternion().setFromUnitVectors(fore, d.clone().normalize()), qh = frame(along, palm).multiply(frame(f, n).invert()); return [qv(qf), qv(qf.clone().invert().multiply(qh))];
}
/** Both bones of an arm, and the paw: fingertips to T, fingers along f, palm towards n. Everything as rotations from how he stands at rest. */
function limb(o, s, T, f, n) {
  const { R } = o, m = s ? 1 : -1, v = (a) => new V3(...a), S = v(R.sh[s]), E = v(R.el[s]), W = v(R.wr[s]), f0 = v(R.hand[0]), n0 = v(R.hand[1]); f0.x *= m; n0.x *= m; const Q = frame(f, n).multiply(frame(f0, n0).invert()), w = T.clone().sub(f0.clone().multiplyScalar(o.tip).applyQuaternion(Q));
  const a = E.distanceTo(S), b = W.distanceTo(E), D = w.sub(S), d = clamp(D.length(), Math.abs(a - b) + 0.01, a + b - 0.004), dir = D.normalize(), pole = new V3(s ? -0.85 : 0.85, -0.55, -0.1); pole.addScaledVector(dir, -pole.dot(dir)).normalize(); const c = clamp((a * a + d * d - b * b) / (2 * a * d), -1, 1);
  const e = dir.clone().multiplyScalar(a * c).addScaledVector(pole, a * Math.sqrt(1 - c * c)), q1 = new THREE.Quaternion().setFromUnitVectors(E.clone().sub(S).normalize(), e.clone().normalize()), i1 = q1.clone().invert(), q2 = new THREE.Quaternion().setFromUnitVectors(W.clone().sub(E).normalize(), dir.clone().multiplyScalar(d).sub(e).applyQuaternion(i1).normalize());
  return [qv(q1), qv(q2), qv(q1.clone().multiply(q2).invert().multiply(Q))];
}
const rv = (v) => { const a = v.length(); return new THREE.Quaternion().setFromAxisAngle(a < 1e-6 ? U1 : v.clone().divideScalar(a), a); };
const hump = (a, c, w) => Math.max(0, 1 - ((a - c) / w) ** 2) ** 2, U1 = new V3(0, 1, 0);

/** who they are: colours, wardrobe, eyes, how they stand and what they do when nobody asks them to */
const KIND = {
  rabbit: {
    pal: [0xf0e5d2, 0xd2bfa6, 0x84694f, 0xfdf8ee, 0x4a352c, 0xd09a8a], shade: [0.70, 0.60, 0.56], root: [0.76, 0.68, 0.62], tip: [1.13, 1.11, 1.07], dens: 250, bits: [0xb87a70, 0xe9dcc0, 0xa8545a], body: [0.33, 1.15], gape: 0.34, breath: 1.9, slow: 0.24,
    dye: /* glsl */`vec3 dye(float id, vec2 w, vec3 p, float slub, float wear, float e, float sky) {
      vec3 ind = mix(vec3(.020, .034, .078), vec3(.052, .080, .150), slub * .6 + wear * .5), ecru = mix(vec3(.50, .43, .32), vec3(.64, .57, .45), slub), c;
      if (id < .5) { c = mix(vec3(.150, .185, .195), vec3(.245, .285, .290), slub * .5 + wear * .5); c = mix(c, vec3(.050, .068, .090), line_(w.x * 62., .12) * .8); c = mix(c, ecru * .7, line_(w.x * 62. + .30, .035) * .5); }           // a faded striped work jacket
      else if (id < 1.5) { c = mix(vec3(.018, .019, .026), vec3(.045, .046, .056), slub); c = mix(c, ecru, sewn(e, .30) * .4); }
      else if (id < 2.5) { c = ind; c = mix(c, ecru, sewn(e, .30) * .70); }
      else if (id < 3.5) { c = ecru; float y = (w.y - .322) * 26.; c = mix(c, vec3(.36, .055, .040) * (.8 + .4 * slub), step(abs(abs(y) - .34), .13)); }
      else { c = mix(vec3(.62, .57, .48), vec3(.76, .71, .62), slub); c = mix(c, vec3(.055, .085, .180), smoothstep(.60, .64, vn3(p * 46.))); }
      return c; }`,
    // clenched: brows down in the middle, chest out; he talks with his whole head
    pose(o, p, t, dt) {
      const k = p.syl; p.brow = [-0.25 + k * 0.5, -0.25 + k * 0.5, 1.25, 1.25]; p.lid[2] = p.lid[3] = 0.10; p.lid[0] = p.lid[1] = -0.25 * k; p.pitch += 0.05 - k * 0.12; p.puff = 0.004 * (0.5 + 0.5 * Math.sin(t * 1.9)); p.y = -Math.abs(Math.sin(t * 8.1)) * 0.004 * p.talk;
      p.ear[0].set(-0.10 + Math.sin(t * 0.7) * 0.05 - k * 0.12, 0, Math.sin(t * 0.9) * 0.05 - 0.02); p.ear[1].set(Math.sin(t * 0.8 + 1) * 0.04, 0, Math.sin(t * 1.1) * 0.05 + k * 0.10); const tw = Math.max(0, Math.sin(t * 0.61) - 0.985) * 60; p.ear[0].z -= tw * Math.sin(t * 34) * 0.18;
      const g = o.pt; if (g > 0.01) { const [e, w] = reach(o, 1, new V3(-0.04, -0.30, 0.95), new V3(0.45, 0.80, 0.30), new V3(0.02, -0.12, 0.98)); p.arm[1][1].copy(e).multiplyScalar(g); p.arm[1][2].copy(w).multiplyScalar(g); p.arm[1][0].set(-0.25 * g, 0, -0.10 * g); }
    },
    greet(o, p, g) { const k = hump(g, 0.6, 0.4); p.pitch -= 0.20 * k; p.brow[0] += 1.6 * k; p.brow[1] += 1.6 * k; p.jaw = Math.max(p.jaw, 0.42 * k); p.y += 0.018 * k; p.ear[0].x += 0.25 * k; },
    moods: {
      /** cheeks full, then out it goes, and a foot comes down: whoever stands near him goes home white */
      huff: { time: 2.4, run(o, p, a, t) { const f = S(a, 0, 0.32) * (1 - S(a, 0.40, 0.46)), b = hump(a, 0.52, 0.12), s = hump(a, 0.60, 0.07) + hump(a, 0.76, 0.07); p.puff = 0.046 * f; p.pitch += -0.12 * f + 0.20 * b; p.jaw = Math.max(p.jaw * (1 - f), 0.10 * b); p.lid[0] = p.lid[1] = 0.35 * f - 0.3 * b; p.brow[0] = p.brow[1] = -0.6 * f + 0.4 * b; p.ear[0].x -= 0.35 * f - 0.3 * b; p.ear[1].x -= 0.2 * f; p.y = 0.030 * s; for (const at of [0.665, 0.825]) if (a > at && (o.stamp ?? 0) < at) { o.stamp = at; o.dustOff(); } if (a < 0.1) o.stamp = 0; } },
      /** one eye wide, one nearly shut, and closer */
      glare: { time: 2.6, run(o, p, a) { const k = S(a, 0, 0.18) * (1 - S(a, 0.82, 1)); p.lid[0] = -0.45 * k; p.lid[1] = 0.45 * k; p.brow[0] = 1.4 * k; p.brow[1] = -0.9 * k; p.bow.x += 0.14 * k; p.roll += 0.12 * k; p.jaw *= 1 - 0.5 * k; } },
      /** the bent ear has a life of its own */
      flick: { time: 1.1, run(o, p, a) { const k = Math.sin(a * Math.PI) * Math.sin(a * 26); p.ear[1].z += 0.45 * k; p.ear[1].x += 0.2 * k; p.yaw += 0.05 * Math.sin(a * Math.PI); p.brow[1] += 0.5 * Math.sin(a * Math.PI); } },
    },
  },
  bear: {
    pal: [0x6e4c34, 0xa27b54, 0x46301f, 0xceae85, 0x2a1d15, 0xa9705c], shade: [0.48, 0.38, 0.35], root: [0.48, 0.40, 0.36], tip: [1.30, 1.23, 1.12], dens: 205, specs: { at: [0.060, 1.708], r: 0.037, tilt: 0.34, wire: 0.0027, dig: 0.004, arm: [0.168, 1.728, 0.03], frame: 0xc69a48 }, choc: 0x120804, bits: [0x1d1613, 0xe9dcc0, 0xa8545a], body: [0.62, 2.0], gape: 0.17, breath: 1.05, slow: 0.42, wall: 0.4,
    dye: /* glsl */`vec3 dye(float id, vec2 w, vec3 p, float slub, float wear, float e, float sky) {
      vec3 cream = mix(vec3(.52, .45, .33), vec3(.66, .59, .46), slub), c;
      if (id < .5) { c = mix(vec3(.078, .098, .036), vec3(.158, .182, .078), slub * .5 + wear * .55); vec2 g = vec2(w.x * 17., w.y * 17.); g.x += .5 * step(.5, fract(floor(g.y) * .5)); vec2 q = abs(fract(g) - .5); float k = max(step(q.x, .035) * step(q.y, .14), step(q.y, .035) * step(q.x, .14)); c = mix(c, vec3(.34, .36, .22), k * (.35 + .4 * slub)); c = mix(c, vec3(.42, .41, .27), sewn(e, .5) * .6); }     // moss cotton with little woven crosses
      else if (id < 1.5) { c = cream; c = mix(c, cream * .72, sewn(e, .34) * .8); }
      else if (id < 2.5) c = mix(vec3(.060, .034, .022), vec3(.110, .066, .042), slub);
      else if (id < 3.5) { c = mix(cream, vec3(.50, .36, .16), .45); float y = w.y * 44.; c = mix(c, vec3(.20, .085, .040), line_(y * .5, .055) * .75); c *= .90 + .14 * abs(sin(w.x * 700.)); }
      else if (id < 4.5) { WV = 0.; float r = w.y / .0125, f = vn3(vec3(w.x * 60., r * 9., 3.)) * .6 + vn3(vec3(w.x * 220., r * 22., 1.)) * .4; c = mix(vec3(.30, .185, .062), vec3(.60, .43, .185), f); c *= .72 + .36 * smoothstep(.0, .28, abs(fract(r) - .5) * -1. + .5); c = mix(c, vec3(.20, .11, .045), step(abs(fract(w.x * 72. / max(.25, w.y * 7.) + floor(r) * .5) - .5), .07) * smoothstep(.30, .12, abs(fract(r) - .5)) * .5); }                     // rice straw, sewn in rounds
      else { WV = 0.; c = mix(vec3(.16, .024, .020), vec3(.30, .055, .040), slub); }
      return c; }`,
    // everything about him apologises for being so large
    pose(o, p, t) {
      const k = p.syl, s = Math.sin(t * 0.55); p.brow = [0.35 + 0.25 * k, 0.35 + 0.25 * k, -1.1, -1.1]; p.pitch += 0.07 + 0.03 * k; p.roll += 0.05 * Math.sin(t * 0.38) + p.talk * 0.04 * Math.sin(t * 1.7); p.grin = 0.0035; p.lid[2] = p.lid[3] = 0.12; p.bow.x += 0.02; p.bow.z += 0.016 * s;
      p.ear[0].set(0, 0, 0.06 * Math.sin(t * 0.9)); p.ear[1].set(0, 0, -0.06 * Math.sin(t * 0.9 + 0.4)); const tw = Math.max(0, Math.sin(t * 0.47 + 2) - 0.985) * 60; p.ear[1].z += tw * Math.sin(t * 28) * 0.25; for (const i of [0, 1]) p.slide[i].set((i ? 1 : -1) * 0.003 * s, 0.004 * Math.sin(t * 1.05 + i), 0);
      const g = o.pt; if (g > 0.01) { const [e, w] = reach(o, 1, new V3(0.02, -0.24, 0.95), new V3(0.40, 0.80, 0.40), new V3(0.05, -0.05, 0.98)); p.arm[1][1].copy(e).multiplyScalar(g * 0.9); p.arm[1][2].copy(w).multiplyScalar(g * 0.9); p.arm[1][0].set(-0.10 * g, 0, -0.04 * g); p.pitch += 0.08 * g; }
    },
    greet(o, p, g) { const k = S(1 - g, 0, 0.35) * (1 - S(1 - g, 0.6, 1)); p.bow.x += 0.30 * k; p.pitch += 0.26 * k; p.lid[0] = p.lid[1] = 0.7 * k; },
    moods: {
      bow: { time: 2.8, run(o, p, a) { const k = S(a, 0, 0.30) * (1 - S(a, 0.60, 1)); p.bow.x += 0.34 * k; p.pitch += 0.30 * k; p.lid[0] = p.lid[1] = 0.85 * k; } },
      /** a smile that closes his eyes */
      beam: { time: 2.8, run(o, p, a, t) { const k = S(a, 0, 0.2) * (1 - S(a, 0.75, 1)); p.grin += 0.016 * k; p.lid[2] = p.lid[3] = 0.12 + 0.68 * k; p.lid[0] = p.lid[1] = 0.74 * k; p.roll += 0.13 * k; p.brow[0] += 0.8 * k; p.brow[1] += 0.8 * k; p.ear[0].z += 0.2 * k * Math.sin(t * 9); p.ear[1].z -= 0.2 * k * Math.sin(t * 9); } },
      /** he pats his own paw, to give it courage */
      pat: { time: 2.4, run(o, p, a) { const k = S(a, 0, 0.15) * (1 - S(a, 0.85, 1)), b = Math.abs(Math.sin(a * 13)); p.slide[0].add(new V3(0, 0.030 * b * k, 0.012 * b * k)); p.yaw += 0.10 * k; p.pitch += 0.10 * k; } },
    },
  },
  monkey: {
    pal: [0xab997f, 0xd2c3a8, 0x57493b, 0xece2cf, 0x7d342f, 0xd39083], shade: [0.46, 0.33, 0.31], root: [0.56, 0.49, 0.45], tip: [1.22, 1.18, 1.10], dens: 235, specs: { at: [0.0445, 1.317], r: 0.0295, tilt: 0.26, wire: 0.0026, dig: 0.006, one: true, chain: [0, [0.092, 1.272, 0.150], [0.118, 1.262, 0.120], [0.135, 1.285, 0.080]], arm: [0, 0, 0], frame: 0xb98a35 }, bits: [0x000000, 0xe6d8b8, 0xa8545a, 0xc08a2c], body: [0.34, 1.5], gape: 0.24, breath: 1.7, slow: 0.17, sewn: [2, 0, 3, 0],
    dye: /* glsl */`vec3 dye(float id, vec2 w, vec3 p, float slub, float wear, float e, float sky) {
      vec3 c;
      if (id < .5) { c = mix(vec3(.215, .040, .018), vec3(.400, .095, .042), slub * .45 + wear * .60); c = mix(c, vec3(.55, .30, .17), line_(w.x * 24., .018) * .35); }                    // rust, washed pink on the folds
      else if (id < 1.5) { c = mix(vec3(.016, .016, .022), vec3(.042, .042, .052), slub); c = mix(c, vec3(.50, .44, .34), sewn(e, .28) * .6); }
      else if (id < 2.5) c = mix(mix(vec3(.50, .40, .28), vec3(.64, .54, .40), slub), vec3(.40, .13, .070), .18 + .25 * line_(w.y * 120., .1));
      else if (id < 3.5) { c = mix(vec3(.60, .55, .46), vec3(.74, .69, .60), slub); vec2 g = w * 62.; g.x += .5 * step(.5, fract(floor(g.y) * .5)); float d = length(fract(g) - .5) + .10 * (slub - .5); c = mix(c, vec3(.045, .075, .165), smoothstep(.27, .20, d) * .9); }                                                    // a towel dyed with dots
      else c = mix(vec3(.022, .028, .050), vec3(.058, .070, .110), slub);
      return c; }`,
    // one brow up, for ever; he leans towards your purse
    pose(o, p, t) {
      const k = p.syl, s = Math.sin(t * 0.8); p.brow = [0.95 + 0.35 * k, -0.30 + 0.4 * k, -0.25, 0.55]; p.lid[0] = -0.12; p.lid[1] = 0.16; p.lid[2] = p.lid[3] = 0.10; p.grin = 0.005 + 0.002 * s; p.bow.x += 0.05 + 0.02 * s; p.pitch -= 0.03; p.roll += -0.06 + 0.04 * s + p.talk * 0.05 * Math.sin(t * 3.1); p.yaw += p.talk * 0.05 * Math.sin(t * 2.2); p.ear[0].set(0, 0.10 * Math.sin(t * 1.3), 0); p.ear[1].set(0, -0.10 * Math.sin(t * 1.3), 0);
      p.arm[0][0].set(0, 0, 0.03 * s); p.arm[1][0].set(0, 0, -0.03 * s); if (p.talk) { const r = 0.013 * Math.sin(t * 7) * p.talk; o.rub(p, r); }
      const g = o.pt; if (g > 0.01) { const [e, w] = reach(o, 1, new V3(-0.04, -0.20, 0.95), new V3(0.40, 0.74, 0.55), new V3(-0.10, 0.12, 0.95)); p.slide[1].multiplyScalar(1 - g); p.arm[1][1].copy(e).multiplyScalar(g); p.arm[1][2].copy(w).multiplyScalar(g); p.arm[1][0].set(-0.30 * g, 0, 0); p.roll -= 0.06 * g; }
    },
    greet(o, p, g) { const k = S(1 - g, 0, 0.25) * (1 - S(1 - g, 0.75, 1)), [e, w] = reach(o, 1, new V3(-0.10, 0.90, 0.42), new V3(0, 0.1, 1), new V3(-0.10 + 0.38 * Math.sin(g * 26), 0.95, 0.15)); p.arm[1][1].copy(e).multiplyScalar(k); p.arm[1][2].copy(w).multiplyScalar(k); p.brow[1] += 1.6 * k; p.jaw = Math.max(p.jaw, 0.10 * k); },
    moods: {
      rub: { time: 2.8, run(o, p, a) { const k = S(a, 0, 0.12) * (1 - S(a, 0.88, 1)); o.rub(p, 0.024 * k * Math.sin(a * 44)); p.bow.x += 0.07 * k; p.grin += 0.006 * k; p.lid[2] = p.lid[3] = 0.10 + 0.25 * k; p.y += 0.004 * Math.sin(a * 44) * k; } },
      brow: { time: 1.5, run(o, p, a) { const k = hump(a, 0.25, 0.2) + hump(a, 0.62, 0.2); p.brow[0] += 0.9 * k; p.lid[0] -= 0.3 * k; p.roll -= 0.10 * Math.sin(a * Math.PI); p.grin += 0.005 * k; } },
      /** between you and him */
      whisper: { time: 2.8, run(o, p, a) { const k = S(a, 0, 0.2) * (1 - S(a, 0.8, 1)); p.bow.x += 0.22 * k; p.pitch -= 0.12 * k; p.yaw += 0.35 * k * Math.sin(a * 9); p.lid[0] = p.lid[1] = 0.3 * k; p.brow[0] += 0.8 * k; } },
    },
  },
};

export class Keeper {
  constructor(kind, engine) {
    this.kind = kind; this.engine = engine; this.K = KIND[kind]; this.root = new THREE.Group(); this.root.name = 'Keeper_' + kind; this.t = rand(0, 9); this.look = new V3(0, 1.4, 3); this.yaw = this.pitch = 0; this.eyeYaw = this.eyePitch = 0; this.talking = this.nodding = this.greeting = 0; this.pointing = 0; this.blinkT = rand(1, 4); this.blink = 0; this.acts = {}; this.idleT = rand(5, 9);
    this.arm = [0, 1].map(() => [0, 1, 2].map(() => new V3())); this.slide = [new V3(), new V3()]; this.pt = 0;
  }

  async load() {
    const { K, kind } = this, g = await loadGLTF(`/assets/models/keeper_${kind}.glb`), P = {}, R = this.R = g.scene.userData; g.scene.traverse((o) => { if (o.isMesh) P[o.name] = o.geometry; }); const lite = this.engine.lite, vec = (a) => new V3(...a), two = (a) => [vec(a), vec([-a[0], a[1], a[2]])];
    const col = (c) => new THREE.Color(c), U = this.U = { uHead: v(new V3()), uNeck: v(vec(R.neck)), uHinge: v(new V3(R.hinge[1], R.hinge[2], R.open)), uBow: v(new V3()), uHip: v(vec(R.hip)), uChest: v(vec(R.chest)), uWide: v(vec(R.wide)), uCheek: v(vec(R.cheek)), uEarP: v(R.ears.map(vec)), uEar: v([new V3(), new V3()]), uSh: v(R.sh.map(vec)), uEl: v(R.el.map(vec)), uWr: v(R.wr.map(vec)), uTurn: v([0, 1, 2, 3, 4, 5].map(() => new V3())), uSlide: v([new V3(), new V3()]), uEyeP: v(two(R.eye)), uEyeR: v(R.er), uBrow: v(new THREE.Vector4()), uLid: v(new THREE.Vector4()), uBreath: v(0), uJaw: v(0), uPuff: v(0), uGrin: v(0), uPal: v(K.pal.map(col)), uRoot: v(vec(K.root)), uTip: v(vec(K.tip)), uDens: v(K.dens), uShade: v(vec(K.shade)) };
    const inner = this.inner = new THREE.Group(); this.root.add(inner); const std = (o) => new THREE.MeshStandardMaterial(o), depth = (part) => bends(new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking }), U, part, 'depth');
    const put = (geo, m, part) => { const q = new THREE.Mesh(geo, m); q.castShadow = q.receiveShadow = true; q.frustumCulled = false; if (part) q.customDepthMaterial = depth(part); inner.add(q); return q; };
    const hairy = (geo, part, n) => {
      put(geo, bends(std({ roughness: 0.95 }), { ...U, uH: v(0) }, part, 'skin', { head: COAT_V, body: carry + ' vH = 0.;', frag: skin }), part);
      for (let i = 1; i <= n; i++) { const h = i / n, m = bends(std({ roughness: 0.92, transparent: true, depthWrite: false, envMapIntensity: 0.8 }), { ...U, uH: v(h) }, part, 'hair', { head: COAT_V, pre: hairV, body: carry, frag: hair }), s = put(geo, m); s.castShadow = false; s.userData.cloth = true; s.renderOrder = 4 + i; (this.fur ||= []).push([s, n - i]); }
    };
    this.headGeo = P.Head; hairy(P.Head, 'HEAD', lite ? 7 : 14); hairy(P.Arms, 'ARM', lite ? 5 : 10);
    put(P.Cloth, bends(new THREE.MeshPhysicalMaterial({ roughness: 0.96, sheen: 0.25, sheenRoughness: 0.7, sheenColor: new THREE.Color(0.6, 0.55, 0.5) }), U, 'CLOTH', kind, { head: 'attribute vec4 _clo; attribute vec2 _wev; varying vec4 vC; varying vec2 vW; varying vec3 vO;', body: 'vC = _clo; vW = _wev * 2.; vO = position;', frag: cloth(K.dye) }), 'CLOTH');
    // eyes and scars: painted on
    const F = this.face = new Face(P.Head), [ex, ey, rx, ry] = R.dot, dots = [1, -1].map((k) => F.dot(ex * k, ey, rx, ry, k)); U.uEyeP.value = dots.map((g) => g.userData.at); U.uEyeR.value = ry; put(mergeGeometries(dots), bends(std({ roughness: 0.72, color: K.choc ?? CHOC, envMapIntensity: 0.35 }), U, 'HEAD', 'eye', { head: EYE_V, pre: EYE_P })).castShadow = false;
    if (R.scars?.length) { const cut = R.scars.map(([pts, w], i) => F.scar(pts, w, K.sewn?.[i])); [[0, 0xa8493c], [1, 0xf0c4ae]].forEach(([k, c]) => { put(mergeGeometries(cut.map((q) => q[k])), bends(std({ roughness: 0.8, color: c, envMapIntensity: 0.6 }), U, 'HEAD', 'scar')).castShadow = false; }); }
    const bits = K.bits ?? [0xb87a70, 0xe9dcc0, 0xa8545a]; put(P.Bits, bends(new THREE.MeshPhysicalMaterial({ roughness: 0.55, clearcoat: 0.18, clearcoatRoughness: 0.5 }), { ...U, uBit: v(bits.map(col)) }, 'WORN', 'bits' + bits.length, { head: 'attribute vec4 _clo; varying float vB; varying vec3 vO;', body: 'vB = _clo.x * 8.; vO = position;', frag: (sh) => { sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>\nuniform vec3 uBit[${bits.length}]; varying float vB; varying vec3 vO;\n` + NOISE).replace('#include <color_fragment>', '#include <color_fragment>\n diffuseColor.rgb = uBit[int(vB + .5)] * (.78 + .30 * vn3(vO * 160.) + .16 * vn3(vO * 700.));'); } }), 'WORN');
    if (K.specs) {
      const S = K.specs; put(this.specs = specs(P.Head, S), bends(std({ color: S.frame, roughness: 0.42, metalness: 0.5, envMapIntensity: 0.8 }), U, 'WORN', 'wire'), 'WORN');
    }
    // something simple to click on: a coat has far too many hairs for that
    const [r, h] = K.body, body = this.body = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.8, r, h, 14), new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false })); body.position.y = h / 2; body.name = 'Keeper_Body'; body.userData.keeper = this; this.root.add(body);
    this.root.traverse((o) => { if (o.isMesh && o !== body) { o.userData.cloth = true; o.raycast = () => {}; } }); this.update(0.4); this.update(0.4); this.blinkT = rand(1, 4); this.idleT = rand(5, 9); this.acts = {}; return this;                      // he has been standing here all morning
  }

  /** from across the street half the layers of his coat will do, and further off a quarter */
  detail(d) { const k = d < 3.4 ? 1 : d < 6.5 ? 2 : 4; if (k !== this.every) { this.every = k; for (const [m, i] of this.fur) m.visible = i % k === 0; } }

  /** seconds of talk */
  speak(s) { this.talking = s; }
  greet() { this.greeting = 1; }
  nod() { this.nodding = 1; }
  /** a paw towards the goods in front, k 0..1 */
  point(k) { this.pointing = k; }
  /** one of his own small habits; without a name, any of them */
  mood(name) { const m = this.K.moods || {}; name = m[name] ? name : Object.keys(m)[Math.floor(Math.random() * Object.keys(m).length)]; if (name) this.acts[name] = 0; return name; }

  /** Food. A paw (s: 1 = his right) goes where you say: {T, f, n} in his own space; k 0..1 how much of it. `grip()` is where the fingertips really are. */
  reach(s, at) { this.goal ||= [null, null]; this.goalK ||= [0, 0]; if (at) this.goal[s] = at; this.goalTo ||= [0, 0]; this.goalTo[s] = at ? 1 : 0; }
  grip(s = 1) { const { R, U } = this, v = (a) => new V3(...a), m = s ? 1 : -1, S = v(R.sh[s]), E = v(R.el[s]), W = v(R.wr[s]), T = U.uTurn.value, f = v(R.hand[0]); f.x *= m; f.multiplyScalar(this.tip).applyQuaternion(rv(T[s * 3 + 2])).add(W).add(U.uSlide.value[s]).sub(E).applyQuaternion(rv(T[s * 3 + 1])).add(E).sub(S).applyQuaternion(rv(T[s * 3])).add(S); f.y += this.inner.position.y; return this.root.localToWorld(f); }
  get tip() { return this.K.tipAt ?? { rabbit: 0.085, bear: 0.125, monkey: 0.105 }[this.kind]; }
  /** the front of the mouth in his own space, wherever his head is turned */
  mouth(out = 0) { const { R } = this, a = this.lips ||= this._lips(), n = new V3(...R.neck); return new V3(0, a.y, a.z + out).sub(n).applyQuaternion(this.headQ || new THREE.Quaternion()).add(n); }
  _lips() { const P = this.headGeo.attributes.position, y = this.R.hinge[1] - (this.kind === 'rabbit' ? 0.012 : 0.02); let z = 0; for (let i = 0; i < P.count; i++) if (Math.abs(P.getX(i)) < 0.02 && Math.abs(P.getY(i) - y) < 0.012) z = Math.max(z, P.getZ(i)); return new V3(0, y, z); }

  /** palm along palm */
  rub(p, r) { const f = new V3(...this.R.hand[0]); p.slide[0].copy(f).multiplyScalar(-r); p.slide[1].copy(f).multiplyScalar(r); }
  /** flour, out of everything he owns */
  dustOff() { const F = this.flour ||= new Puffs(this.root), at = (x, y, z) => this.root.localToWorld(new V3(x, y, z)); for (const s of [1, -1]) { F.spawn('flour', at(s * 0.27, 0.62, 0.06), 7, 0.18, { scale: 3.0, a: 0.8 }); F.spawn('flour', at(s * 0.12, 0.48, 0.32), 5, 0.20, { scale: 2.8, a: 0.7 }); } F.spawn('flour', at(0, 1.0, 0.05), 7, 0.26, { scale: 2.6, a: 0.7 }); F.mesh.raycast = () => {}; }

  update(dt) {
    const { U, K, R } = this, t = (this.t += dt), H = U.uHead.value; U.uBreath.value = (0.5 + 0.5 * Math.sin(t * (K.breath ?? 1.5))) * R.wide[2] * 0.035;
    // the head follows what he looks at, the eyes get there first
    const l = this.root.worldToLocal(this.look.clone()), ty = Math.atan2(l.x, l.z), tp = -Math.atan2(l.y - R.eye[1], Math.hypot(l.x, l.z)); this.yaw = damp(this.yaw, clamp(ty * 0.8, -0.6, 0.6), 3.2, dt); this.pitch = damp(this.pitch, clamp(tp * 0.7, -0.3, 0.35), 3.2, dt);
    this.nodding = Math.max(0, this.nodding - dt / 0.9); this.greeting = Math.max(0, this.greeting - dt / 1.5); this.talking = Math.max(0, this.talking - dt);
    const talk = this.talking > 0 ? Math.min(1, this.talking * 5) : 0, syl = talk * (0.25 + 0.75 * Math.abs(Math.sin(t * 8.1) * Math.sin(t * 4.7 + 1.1)));
    /** this moment's pose; each kind adds its own */
    const p = this.p = { yaw: this.yaw, pitch: this.pitch + (this.nodding > 0 ? Math.sin(this.nodding * Math.PI * 3) ** 2 * 0.16 : 0), roll: this.yaw * -0.12 + Math.sin(t * 0.47) * 0.018 + talk * Math.sin(t * 2.3) * 0.02, jaw: syl * (K.gape ?? 0.22), brow: [0, 0, 0, 0], lid: [0, 0, 0, 0], puff: 0, grin: 0, ear: [new V3(), new V3()], arm: [0, 1].map(() => [new V3(), new V3(), new V3()]), slide: [new V3(), new V3()], bow: new V3(Math.sin(t * 0.53) * 0.006, 0, Math.sin(t * 0.61) * 0.012), y: 0, talk, syl };
    this.pt = damp(this.pt, this.pointing, 5, dt); K.pose(this, p, t, dt); if (this.greeting > 0) K.greet(this, p, this.greeting);
    this.idleT -= dt; if (this.idleT < 0) { this.idleT = rand(7, 14); if (!p.talk && this.pointing < 0.1 && !this.goalTo?.some((v) => v) && !(this.chew > 0)) this.mood(); }
    for (const n in this.acts) { const m = K.moods[n], a = (this.acts[n] += dt / m.time); if (a >= 1) delete this.acts[n]; else m.run(this, p, a, t, dt); }
    if (this.chew > 0) { this.chew -= dt; p.jaw = Math.max(0, 0.10 * Math.sin(t * 11)) + 0.015; p.puff = Math.max(p.puff, 0.006 + 0.004 * Math.sin(t * 11 + 1)); p.roll += 0.02 * Math.sin(t * 5.5); } if (this.wide) p.jaw = Math.max(p.jaw, this.wide * (K.gulp ?? 0.42));
    if (this.goalTo) for (const s of [0, 1]) { const k = this.goalK[s] = damp(this.goalK[s], this.goalTo[s], 7, dt), g = this.goal[s]; if (!g || k < 0.004) continue; const { T, f, n } = typeof g === 'function' ? g() : g; limb(this, s, T, f, n).forEach((v, j) => p.arm[s][j].lerp(v, k)); p.slide[s].multiplyScalar(1 - k); }
    this.blinkT -= dt; if (this.blinkT < 0) { this.blinkT = Math.random() < 0.18 ? 0.28 : rand(1.8, 5.2); this.blink = 1; } this.blink = Math.max(0, this.blink - dt / (K.slow ?? 0.20)); const b = Math.sin(Math.min(1, this.blink) * Math.PI) ** 0.7;
    const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(p.pitch, p.yaw, p.roll, 'YXZ')), an = 2 * Math.acos(clamp(q.w, -1, 1)), sn = Math.sqrt(Math.max(1e-9, 1 - q.w * q.w)); this.headQ = q; H.set(q.x, q.y, q.z).multiplyScalar(an < 1e-4 ? 2 : an / sn);
    U.uJaw.value = damp(U.uJaw.value, p.jaw, 20, dt); const bv = U.uBrow.value, lv = U.uLid.value; for (let i = 0; i < 4; i++) { bv.setComponent(i, damp(bv.getComponent(i), p.brow[i] * R.cheek[0] * 0.2, 9, dt)); const o = (this.lid ||= [0, 0, 0, 0])[i] = damp(this.lid?.[i] ?? 0, p.lid[i], 9, dt); lv.setComponent(i, Math.max(o, b)); }
    U.uPuff.value = damp(U.uPuff.value, p.puff, 12, dt); U.uGrin.value = damp(U.uGrin.value, p.grin, 9, dt); U.uBow.value.lerp(p.bow, 1 - Math.exp(-9 * dt)); for (const s of [0, 1]) { U.uEar.value[s].lerp(p.ear[s], 1 - Math.exp(-10 * dt)); U.uSlide.value[s].lerp(p.slide[s], 1 - Math.exp(-14 * dt)); for (let j = 0; j < 3; j++) U.uTurn.value[s * 3 + j].lerp(p.arm[s][j], 1 - Math.exp(-(this.goalK?.[s] > 0.02 ? 12 : 7) * dt)); }
    this.inner.position.y = damp(this.inner.position.y, p.y, 26, dt); this.flour?.update(dt);
  }
  dispose() { this.flour?.dispose(); this.specs?.dispose(); this.body.geometry.dispose(); this.root.traverse((o) => { if (o.isMesh) { if (o.geometry.attributes._side) o.geometry.dispose(); o.material.dispose(); o.customDepthMaterial?.dispose?.(); } }); this.root.removeFromParent(); }
}
