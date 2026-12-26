import * as THREE from 'three';
import { loadGLTF } from '../core/assets.js';

/**
 * Daifuku, who runs the stall and eats most of the stock. Sculpted in tools/make_raccoon.py, dressed in
 * tools/blender/build_raccoon.py; here he gets his coat (blended shells of combed hair, tufted, with guard hairs) and
 * his manners: he breathes, looks at the pointer, blinks two very small eyes, chews with both cheeks and is proud of his wares.
 * One deformation runs through everything he wears, so eyes, nose, headband and fur always move as one animal.
 * Local frame: 1.15 units tall, +z towards the customer.
 */
const damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt)), rand = (a, b) => a + Math.random() * (b - a);

const POSE = /* glsl */`
uniform float uBreath, uChew, uChewSide, uGulp, uProud, uSquash;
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
  float jaw = exp(-dot((p - vec3(0., .795, .23)) / vec3(.12, .05, .14), (p - vec3(0., .795, .23)) / vec3(.12, .05, .14))); p.y -= jaw * uGulp * .022;
  vec3 c = vec3(0., .72, -.01); p = mix(p, c + ry(uHeadR.x) * rx(uHeadR.y) * rz(uHeadR.z) * (p - c), h);
  p.y *= 1. - uSquash * .06; p.xz *= 1. + uSquash * .035;
  return p;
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

const FUR_V = /* glsl */`
attribute float _fur; attribute vec3 _comb; uniform float uH; varying vec3 vRest; varying float vH, vFur;
`;
const FUR_F = /* glsl */`
varying vec3 vRest; varying float vH, vFur;
float fh(vec3 p) { p = fract(p * .3183099 + .1); p *= 17.; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float vn3(vec3 x) { vec3 i = floor(x), f = fract(x); f = f * f * (3. - 2. * f); return mix(mix(mix(fh(i), fh(i + vec3(1, 0, 0)), f.x), mix(fh(i + vec3(0, 1, 0)), fh(i + vec3(1, 1, 0)), f.x), f.y), mix(mix(fh(i + vec3(0, 0, 1)), fh(i + vec3(1, 0, 1)), f.x), mix(fh(i + vec3(0, 1, 1)), fh(i + vec3(1, 1, 1)), f.x), f.y), f.z); }
`;
function furry(sh, U, h) {
  Object.assign(sh.uniforms, U, { uH: { value: h } });
  const body = sh.vertexShader.includes('posed(') || !U.uRigid?.value;
  sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\n' + POSE + FUR_V)
    .replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>\n ${body ? 'objectNormal = posedN(position, objectNormal);' : ''}`)
    .replace('#include <begin_vertex>', `vRest = position; vH = uH; vFur = _fur;
      // hair leaves the skin upright, then gives in to the way he is combed and to its own weight
      vec3 lay = normalize(_comb + vec3(0., -.25, 0.)); vec3 transformed = position + normal * (_fur * uH * (1. - .42 * uH)) + lay * (_fur * uH * uH * .80);
      ${body ? 'transformed = posed(transformed);' : ''}`);
  sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\n' + FUR_F)
    .replace('#include <color_fragment>', `#include <color_fragment>
      {
        if (vFur < .003) discard;
        const mat3 R1 = mat3(.6124, -.3536, .7071, .7803, .4886, -.3904, -.1074, .7976, .5934);
        vec3 q = R1 * vRest; float tuft = vn3(q * 34.), tuft2 = vn3(q * 78. + 9.);
        vec3 cp = q * 300.; cp.xy += (tuft2 - .5) * vH * 2.6; vec3 cell = floor(cp); float rnd = fh(cell);
        vec3 f = fract(cp) - .5 - (vec3(fh(cell + 3.1), fh(cell + 7.7), fh(cell + 1.3)) - .5) * .5;
        float len = (.42 + .58 * rnd) * (.60 + .55 * tuft) * (.78 + .34 * tuft2), k = vH / len; if (k > 1.) discard;
        float r = mix(.36, .50, fh(cell + 5.5)) * (1. - .75 * k * k), a = 1. - smoothstep(r * .45, r, length(f)); if (a < .03) discard;
        diffuseColor.a = a * (1. - .55 * k * k) * smoothstep(.003, .013, vFur);
        // dense shade at the skin, light on the tips; now and then a pale guard hair
        float guard = step(.90, fh(cell + 11.3)) * step(.45, k);
        diffuseColor.rgb *= mix(vec3(.50, .45, .42), vec3(1.36, 1.33, 1.27), pow(vH, .75)) * (.84 + .32 * fh(cell + 9.2)) * (.86 + .28 * tuft); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.86, .79, .68), guard * .20);
      }`);
}

export class Raccoon {
  constructor(engine) { this.engine = engine; this.root = new THREE.Group(); this.root.name = 'Daifuku'; this.t = rand(0, 9); this.look = new THREE.Vector3(0, 0.9, 3); this.yaw = this.pitch = this.roll = 0; this.blinkT = 2; this.blink = 0; this.eatT = 3; this.eat = 0; this.chewing = 0; this.hop = 0; this.nod = 0; this.onChew = null; this.onCrumbs = null; }

  async load() {
    const g = await loadGLTF('/assets/models/raccoon.glb'), P = {}; g.scene.traverse((o) => { if (o.isMesh) P[o.name] = o; });
    const v = (x) => ({ value: x }), U = this.U = { uBreath: v(0), uChew: v(0), uChewSide: v(1), uGulp: v(0), uProud: v(0), uSquash: v(0), uHeadR: v(new THREE.Vector3()), uBlink: v(0) }, zero = new THREE.Vector3(), lite = this.engine.lite, N = lite ? 9 : 20;
    this.inner = new THREE.Group(); this.root.add(this.inner); this.shells = [];
    const skinM = () => new THREE.MeshStandardMaterial({ vertexColors: true, color: 0xcbbcac, roughness: 0.95 }), shade = (m, at, key) => { m.onBeforeCompile = (sh) => pose(sh, U, at); m.customProgramCacheKey = () => 'rc' + key; return m; };
    const posedMesh = (o, m, at = zero, key = '') => { const q = new THREE.Mesh(o.geometry, shade(m, at, key)); q.position.copy(at); q.castShadow = q.receiveShadow = true; q.frustumCulled = false; q.customDepthMaterial = shade(new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking }), at, 'd' + key); this.inner.add(q); return q; };
    const shells = (geo, parent, rigid) => { const UU = { ...U, uRigid: v(rigid) }; for (let i = 1; i <= N; i++) { const h = i / N, m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.88, transparent: true, depthWrite: i < N * 0.5, envMapIntensity: 0.8 }); m.onBeforeCompile = (sh) => furry(sh, UU, h); m.customProgramCacheKey = () => 'rcfur' + (rigid ? 1 : 0); const s = new THREE.Mesh(geo, m); s.renderOrder = 4 + i; s.frustumCulled = false; s.receiveShadow = true; parent.add(s); this.shells.push(s); } };
    posedMesh(P.RC_Body, skinM()); shells(P.RC_Body.geometry, this.inner, false);
    const M = {
      Nose: new THREE.MeshPhysicalMaterial({ color: 0x17110f, roughness: 0.36, clearcoat: 0.6, clearcoatRoughness: 0.25 }), Mouth: new THREE.MeshStandardMaterial({ color: 0x3a1a12, roughness: 0.6 }), Eye: new THREE.MeshPhysicalMaterial({ color: 0x040303, roughness: 0.08, clearcoat: 1, clearcoatRoughness: 0.03, envMapIntensity: 1.7 }),
      Indigo: cloth(0x263a66, 420), Cotton: cloth(0xeee2c8, 460), Red: cloth(0xa2362a, 460),
    };
    for (const [n, m] of [['RC_Nose', 'Nose'], ['RC_Mouth', 'Mouth'], ['RC_Seam', 'Mouth'], ['RC_Apron', 'Indigo'], ['RC_Pocket', 'Indigo'], ['RC_Stitches', 'Cotton'], ['RC_BandA', 'Cotton'], ['RC_BandB', 'Red'], ['RC_Knot', 'Cotton'], ['RC_KnotEndA', 'Cotton'], ['RC_KnotEndB', 'Red']]) if (P[n]) { const mm = M[m].clone(); mm.userData.weave = M[m].userData.weave; const q = posedMesh(P[n], mm, zero, m + (mm.userData.weave || '')); if (mm.userData.weave) weave(q.material, mm.userData.weave); }
    for (const n of ['RC_EyeL', 'RC_EyeR']) posedMesh(P[n], M.Eye.clone(), P[n].position.clone(), n).castShadow = false;
    // two arms and a cake: they swing from the shoulders together, up to his mouth and back
    const arms = this.arms = new THREE.Group(); arms.position.set(0, 0.625, 0.03); this.inner.add(arms); const at = arms.position.clone().negate(), arm = new THREE.Group(); arm.position.copy(at); arms.add(arm);
    const mir = P.RC_Arm.geometry.clone(); { const p = mir.attributes.position, n = mir.attributes.normal, c = mir.attributes._comb, ix = mir.index; for (let i = 0; i < p.count; i++) { p.setX(i, -p.getX(i)); n.setX(i, -n.getX(i)); c?.setX(i, -c.getX(i)); } for (let i = 0; i < ix.count; i += 3) { const a = ix.getX(i + 1); ix.setX(i + 1, ix.getX(i + 2)); ix.setX(i + 2, a); } }
    for (const geo of [P.RC_Arm.geometry, mir]) { const m = new THREE.Mesh(geo, skinM()); m.castShadow = m.receiveShadow = true; m.frustumCulled = false; arm.add(m); shells(geo, arm, true); }
    const cake = new THREE.Mesh(P.RC_Cake.geometry, new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.82, sheen: 0.25, sheenColor: new THREE.Color(1, 0.8, 0.5) })), bean = new THREE.Mesh(P.RC_Bean.geometry, new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.38, clearcoat: 0.35, clearcoatRoughness: 0.35 })); for (const m of [cake, bean]) { m.castShadow = m.receiveShadow = true; m.frustumCulled = false; arm.add(m); }
    const tail = this.tail = new THREE.Group(); tail.position.set(0.18, 0.16, -0.30); const ta = new THREE.Group(); ta.position.copy(tail.position).negate(); tail.add(ta); this.inner.add(tail); const tm = new THREE.Mesh(P.RC_Tail.geometry, skinM()); tm.castShadow = true; tm.frustumCulled = false; ta.add(tm); shells(P.RC_Tail.geometry, ta, true);
    return this;
  }

  /** a bite now, please */
  munch() { if (this.eat <= 0) this.eatT = 0; }
  /** pleased with you */
  cheer() { this.hop = 1; this.nod = 1.6; this.eatT = Math.max(this.eatT, 2.6); }
  shake() { this.no = 1; }

  update(dt) {
    const U = this.U, t = (this.t += dt); U.uBreath.value = Math.sin(t * 1.55) * 0.5 + 0.5 * Math.sin(t * 1.55 - 0.6) ** 3;
    // looking: the head follows a moment late, and tilts when it is curious
    const l = this.root.worldToLocal(this.look.clone()), hy = THREE.MathUtils.clamp(Math.atan2(l.x, l.z), -0.62, 0.62), hp = THREE.MathUtils.clamp(-Math.atan2(l.y - 0.92, Math.hypot(l.x, l.z)), -0.32, 0.36), busy = this.eat > 0 ? 0.25 : 1;
    this.yaw = damp(this.yaw, hy * busy, 3.2, dt); this.pitch = damp(this.pitch, hp * busy, 3.2, dt); this.nod = Math.max(0, this.nod - dt); this.no = Math.max(0, (this.no || 0) - dt);
    // eating: up, one bite, down, and a good long chew
    this.eatT -= dt; if (this.eatT < 0 && this.eat <= 0) { this.eat = 1; this.bitten = false; }
    let up = 0; if (this.eat > 0) { this.eat -= dt / 1.9; const k = 1 - Math.max(0, this.eat); up = k < 0.4 ? THREE.MathUtils.smoothstep(k, 0, 0.36) : k < 0.58 ? 1 : 1 - THREE.MathUtils.smoothstep(k, 0.58, 1); if (k > 0.42 && !this.bitten) { this.bitten = true; this.chewing = 3.4; this.chewSide = Math.random() < 0.5 ? 0 : 1; this.onCrumbs?.(); this.onChew?.(1); } if (this.eat <= 0) this.eatT = rand(5.5, 11); }
    this.chewing = Math.max(0, this.chewing - dt); const cw = Math.min(1, this.chewing * 1.6, (3.4 - this.chewing) * 3 + 0.2) * (this.chewing > 0 ? 1 : 0), beat = Math.sin(t * 11.5); if (this.chewing > 0.3 && beat > 0 && this._b <= 0) this.onChew?.(0); this._b = beat;
    U.uChew.value = damp(U.uChew.value, cw * (0.72 + 0.28 * beat), 18, dt); U.uChewSide.value = damp(U.uChewSide.value, this.chewSide ?? 1, 5, dt); U.uGulp.value = damp(U.uGulp.value, this.eat > 0 && !this.bitten && up > 0.7 ? 1.5 : cw * (0.5 + 0.5 * beat) * 0.55, 16, dt);
    U.uHeadR.value.set(this.yaw + (this.no > 0 ? Math.sin(this.no * 16) * 0.16 * this.no : 0), this.pitch + up * 0.17 + (this.nod > 0 ? Math.sin(this.nod * 10) * 0.07 * Math.min(1, this.nod) : 0) + cw * beat * 0.012, this.yaw * -0.16 + Math.sin(t * 0.43) * 0.025 + (this.curious || 0) * 0.13);
    this.arms.rotation.x = -up * 0.47 - U.uBreath.value * 0.015 + this.pitch * 0.02; this.arms.position.y = 0.625 + up * 0.035 + U.uBreath.value * 0.004; this.arms.position.z = 0.03 + U.uBreath.value * 0.006 - up * 0.02;
    this.blinkT -= dt; if (this.blinkT < 0) { this.blink = 1; this.blinkT = Math.random() < 0.2 ? 0.28 : rand(2, 5.5); } this.blink = Math.max(0, this.blink - dt * 6.5); U.uBlink.value = Math.max(Math.sin(this.blink * Math.PI), up > 0.6 ? 1 : 0);
    this.hop = Math.max(0, this.hop - dt * 1.7); const hh = this.hop > 0 ? Math.abs(Math.sin((1 - this.hop) * Math.PI * 2)) * this.hop : 0; this.inner.position.y = hh * 0.07; U.uSquash.value = damp(U.uSquash.value, this.hop > 0 ? (0.5 - hh) * 0.8 : 0, 14, dt); this.inner.rotation.z = Math.sin(t * 0.7) * 0.008;
    this.tail.rotation.z = Math.sin(t * 1.1) * 0.05 + (this.nod > 0 ? Math.sin(t * 9) * 0.07 : 0); this.tail.rotation.x = Math.sin(t * 0.8 + 1) * 0.04;
  }
  dispose() { this.root.traverse((o) => { if (o.isMesh) o.material.dispose(); }); }
}

function cloth(c, w) { const m = new THREE.MeshPhysicalMaterial({ color: c, roughness: 0.92, sheen: 0.45, sheenRoughness: 0.6, sheenColor: new THREE.Color(c).lerp(new THREE.Color(1, 1, 1), 0.55) }); m.userData.weave = w; return m; }
/** thread by thread: a plain weave in his own space, a little uneven, worn pale where it rubs */
function weave(m, n) {
  const old = m.onBeforeCompile; m.onBeforeCompile = (sh, r) => { old?.call(m, sh, r); sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vR; varying vec3 vRN;').replace('vec3 transformed = position;', 'vR = position; vRN = normal; vec3 transformed = position;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vR; varying vec3 vRN;\n' + FUR_F.slice(FUR_F.indexOf('float fh'))).replace('#include <color_fragment>', `#include <color_fragment>
      { vec2 q = abs(vRN.z) > abs(vRN.x) ? vR.xy : vR.zy; if (abs(vRN.y) > .8) q = vR.xz; q *= ${n}.; vec2 c = floor(q), f = fract(q) - .5; float over = mod(c.x + c.y, 2.), th = over > .5 ? f.x : f.y, al = over > .5 ? f.y : f.x; float lit = (1. - th * th * 3.2) * (1. - al * al * 1.1); float slub = vn3(vec3(c.x * .11, c.y * 1.7, 1.)) * .5 + vn3(vec3(c.x * 1.7, c.y * .11, 5.)) * .5, wear = smoothstep(.52, .78, vn3(vR * 13.)); diffuseColor.rgb *= (.62 + .46 * lit) * (.82 + .36 * slub); diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * 1.5 + .03, wear * .4); }`); };
}
