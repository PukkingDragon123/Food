import * as THREE from 'three';
import { loadGLTF, loadTex } from '../core/assets.js';
import { misty } from './soldier.js';

/**
 * What Claude and the little ones are made of. This is the real one, from Crumbcraft Studio (studio/src/three/clawd.ts, brood.ts, craft.ts,
 * bamboo.ts on claude/confident-pascal-62fa5k): plush in shells, a cotton T-shirt with stitched hems, a chef's hat, glasses of old bamboo
 * tied with cord, and eyes of three by three squares. Body and clothes are bent by one small rig on the GPU. Units: he is 0.93 tall
 * without the hat and looks along +z; a little one is 0.87.
 */
/** eyes, three by three: one number for each side, a bit for each square */
export const EYES = { open: [0b010010000, 0b010010000], happy: [0b010101000, 0b010101000], blink: [0b000111000, 0b000111000], focus: [0b100010100, 0b100010100], dizzy: [0b101010101, 0b101010101], sad: [0b000101010, 0b000101010], star: [0b010111010, 0b010111010], wide: [0b010010010, 0b010010010] };
export const KIDS = [['Cherry', 0], ['Marigold', 1], ['Fern', 2], ['Sky', 4], ['Plum', 6], ['Oat', 8], ['Cocoa', 9]].map(([name, c]) => ({ name, c }));
const WOOL = { 0: '#a8322c', 1: '#dfa02e', 2: '#5a7f3a', 4: '#7fb0dc', 6: '#77426f', 8: '#eadcbb', 9: '#6a4128' }, SASH = { 0: '#f0e2c6', 1: '#7a3f22', 2: '#f0e2c6', 4: '#39577f', 6: '#e9b24a', 8: '#5d7c46', 9: '#c65a34' }, FIT = { 0: [0.855, 1.1], 1: [0.850, 1.15], 2: [0.850, 1.15], 4: [0.835, 1.1], 6: [0.858, 1.2], 8: [0.848, 1], 9: [0.845, 1.15] };
const SHELLS = { big: 16, kid: 7 }, PILE = { big: 0.021, kid: 0.040 };

const rig = (tall, legs) => /* glsl */`
  uniform mat4 uArm[2]; uniform mat4 uLeg[4]; uniform vec4 uPose; attribute float _arm; attribute float _leg; attribute float _ao; varying vec3 vRest, vRestN; varying float vAo;
  void bones(inout vec3 p, inout vec3 n) {
    vRest = p; vRestN = n; vAo = _ao; int a = p.x < 0. ? 0 : 1, l = p.x < -${legs} ? 0 : p.x < 0. ? 1 : p.x < ${legs} ? 2 : 3; p = mix(p, (uLeg[l] * vec4(p, 1.)).xyz, _leg); n = mix(n, mat3(uLeg[l]) * n, _leg); p = mix(p, (uArm[a] * vec4(p, 1.)).xyz, _arm); n = normalize(mix(n, mat3(uArm[a]) * n, _arm));
    float h = clamp(p.y / ${tall}, 0., 1.15), c = cos(uPose.x * h), s = sin(uPose.x * h); p.y *= uPose.w; p.xz /= sqrt(uPose.w); p.xy = vec2(c * p.x - s * p.y, s * p.x + c * p.y); n.xy = vec2(c * n.x - s * n.y, s * n.x + c * n.y);
    c = cos(uPose.y * h); s = sin(uPose.y * h); p.xz = vec2(c * p.x + s * p.z, -s * p.x + c * p.z); n.xz = vec2(c * n.x + s * n.z, -s * n.x + c * n.z);
    c = cos(uPose.z * h); s = sin(uPose.z * h); p.yz = vec2(c * p.y - s * p.z, s * p.y + c * p.z); n.yz = vec2(c * n.y - s * n.z, s * n.y + c * n.z); }`;
const RIGS = { big: rig('.93', '.225'), kid: rig('.87', '.175') };
/** cloth and old bamboo do not shine, however large the window is */
const MATTE = ['#include <aomap_fragment>', 'reflectedLight.directSpecular *= .10; reflectedLight.indirectSpecular *= .25;\n#include <aomap_fragment>'];
const NOISE = /* glsl */`
  float h13(vec3 p) { p = fract(p * .1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
  float vn(vec3 p) { vec3 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(mix(h13(i), h13(i + vec3(1,0,0)), f.x), mix(h13(i + vec3(0,1,0)), h13(i + vec3(1,1,0)), f.x), f.y), mix(mix(h13(i + vec3(0,0,1)), h13(i + vec3(1,0,1)), f.x), mix(h13(i + vec3(0,1,1)), h13(i + vec3(1,1,1)), f.x), f.y), f.z); }`;
const RELIEF = /* glsl */`
  uniform sampler2D uWeave; uniform vec3 uCraft;
  vec3 sides(vec3 n) { vec3 b = pow(abs(n), vec3(6.)); return b / (b.x + b.y + b.z); }
  float weave(vec3 p, vec3 b) { vec3 q = p / uCraft.x; return texture2D(uWeave, q.zy + .37).r * b.x + texture2D(uWeave, q.xz + .71).r * b.y + texture2D(uWeave, q.xy).r * b.z; }
  vec3 raise(vec3 N, vec3 P, vec3 h, float face) { vec3 X = dFdx(P), Y = dFdy(P), a = cross(Y, N), b = cross(N, X); float d = dot(X, a) * face; vec3 g = sign(d) * ((h.y - h.x) * a + (h.z - h.x) * b), r = abs(d) * N - g; return dot(r, r) > 1e-20 ? normalize(r) : N; }
  // a row of hand stitches: x is across the seam, y along it; answers how much thread lies here, and how high
  vec2 sewn(float x, float y, float pitch) { float f = abs(fract(y / pitch) - .5) * 2., u = f / .68, w = .0034 * sqrt(max(0., 1. - u * u * u * u)), k = 1. - abs(x) / max(w, 1e-5), on = u < 1. ? smoothstep(0., .5, k) : 0., dent = exp(-x * x / .00006) * (.55 + .45 * smoothstep(.7, 1., f)); return vec2(on, on * .0030 * sqrt(clamp(k, 0., 1.)) - dent * .0022); }`;
/** one repeat of the scan in his units, how far it changes the dye, how high it stands */
const CRAFT = { cotton: ['cotton', 0.40, 0.42, 0.0016], felt: ['felt', 0.34, 0.46, 0.0022], knit: ['knit', 0.62, 0.62, 0.0036], wood: ['wood', 0.42, 0.62, 0.0007], thread: ['cotton', 0.10, 0.30, 0.0010], reed: ['knit', 0.30, 0.60, 0.0030], teddy: ['felt', 0.20, 0.60, 0.0060], boucle: ['felt', 0.22, 0.55, 0.0050], paper: ['cotton', 0.50, 0.16, 0.0005] }, cloth = {}, done = new Map();
const craft = (kind, color, { ao, uv, double } = {}) => {
  const key = [kind, color, !!ao, !!uv, !!double].join(); if (done.has(key)) return done.get(key); const [tex, ...c] = CRAFT[kind], m = new THREE.MeshStandardMaterial({ color, roughness: 1, envMapIntensity: 0.85, side: double ? THREE.DoubleSide : THREE.FrontSide }), u = { uWeave: { value: cloth[tex] }, uCraft: { value: new THREE.Vector3(...c) } }; m.name = 'CRAFT_' + kind; done.set(key, m);
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, u); sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>\n${ao ? 'attribute float _ao;' : ''} ${uv ? 'attribute vec2 aUv;' : ''} varying vec3 vRest, vRestN; varying float vAo;`).replace('#include <begin_vertex>', `#include <begin_vertex>\nvRest = ${uv ? 'vec3(aUv * .30, 0.)' : 'position'}; vRestN = ${uv ? 'vec3(0., 0., 1.)' : 'normal'}; vAo = ${ao ? '_ao' : '1.'};`);
    sh.fragmentShader = sh.fragmentShader.replace(...MATTE).replace('#include <common>', `#include <common>\nvarying vec3 vRest, vRestN; varying float vAo;\n${RELIEF}`).replace('#include <map_fragment>', '#include <map_fragment>\n vec3 bw = sides(normalize(vRestN)); float hh = weave(vRest, bw); diffuseColor.rgb *= max(0., 1. + (hh - .5) * 2. * uCraft.y) * mix(vec3(.40, .34, .32), vec3(1.), vAo); if (!gl_FrontFacing) diffuseColor.rgb *= .5;').replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n normal = raise(normal, -vViewPosition, vec3(hh, weave(vRest + dFdx(vRest), bw), weave(vRest + dFdy(vRest), bw)) * uCraft.z, faceDirection);');
  }; return misty(m, `craft-${!!ao}-${!!uv}`);
};

// ---------------------------------------------------------------- his glasses
const V = (x, y, z) => new THREE.Vector3(x, y, z), hash = (n) => { const s = Math.sin(n * 127.1) * 43758.5453; return s - Math.floor(s); }, noise = (x) => { const i = Math.floor(x), f = x - i, u = f * f * (3 - 2 * f); return hash(i) * (1 - u) + hash(i + 1) * u; };
const SMOKE = new THREE.Color('#63351a'), GOLD = new THREE.Color('#b0763a'), SOOT = new THREE.Color('#2a150a'), PALE = new THREE.Color('#d9b272');
/** One cane along a path: a raised ring and a groove at every knuckle, a slight wander in between, and its age in the colour: dark at the knuckles, pale where a cord once lay. */
function cane(at, long, r, knots, o = {}) {
  const N = Math.max(24, Math.round(long / .0032)), M = 14, pos = [], nor = [], col = [], ix = [], seed = o.seed || 0, c = new THREE.Color(), side = V(0, 0, 1), T = V(0, 0, 0), A = V(0, 0, 0), B = V(0, 0, 0), e = 1e-3, rad = [], tone = [];
  for (let i = 0; i <= N; i++) { const u = i / N; let k = 1 + (noise(u * 9 + seed) - .5) * .10, d = 0; for (const q of knots) { let s = u - q; if (o.closed) s -= Math.round(s); const m = (s * long) / r; k += .34 * Math.exp(-((m + .12) ** 2) / .10) - .20 * Math.exp(-((m - .42) ** 2) / .05) + .12 * Math.exp(-((m - .95) ** 2) / .5); d = Math.max(d, Math.exp(-((m - .35) ** 2) / .9)); } if (!o.closed) k *= 1 - (o.thin || 0) * u; rad.push(r * k); tone.push(d); }
  for (let i = 0; i <= N; i++) {
    const u = i / N, p = at(u); T.copy(at(o.closed ? (u + e) % 1 : Math.min(1, u + e))).sub(at(o.closed ? (u - e + 1) % 1 : Math.max(0, u - e))).normalize(); A.crossVectors(T, side); if (A.lengthSq() < .02) A.crossVectors(T, V(0, 1, 0)); A.normalize(); B.crossVectors(A, T).normalize(); const slope = ((rad[Math.min(N, i + 1)] - rad[Math.max(0, i - 1)]) * N) / long / 2;
    for (let j = 0; j <= M; j++) { const a = (j / M) * Math.PI * 2, n = A.clone().multiplyScalar(Math.cos(a)).addScaledVector(B, Math.sin(a)), q = p.clone().addScaledVector(n, rad[i]); n.addScaledVector(T, -slope).normalize(); pos.push(q.x, q.y, q.z); nor.push(n.x, n.y, n.z);
      const jj = j % M, grain = hash(jj * 3.7 + seed) * .30 + noise(u * 26 + jj * 5.1 + seed) * .22; c.copy(SMOKE).lerp(GOLD, Math.min(1, .10 + noise(u * 5 + seed * 1.7) * .58 + grain * .55)).lerp(PALE, Math.max(0, noise(u * 7 + 40 + seed) - .70) * 1.9).lerp(SOOT, tone[i] * .72); col.push(c.r, c.g, c.b); }
  }
  for (let i = 0; i < N; i++) for (let j = 0; j < M; j++) { const a = i * (M + 1) + j, b = a + M + 1; ix.push(a, a + 1, b, b, a + 1, b + 1); }
  if (!o.closed) for (const [i, s] of [[0, -1], [N, 1]]) { const at0 = pos.length / 3, p = at(i ? 1 : 0), q = at(i ? .99 : .01), n = p.clone().sub(q).normalize(); pos.push(p.x + n.x * r * .25, p.y + n.y * r * .25, p.z + n.z * r * .25); nor.push(n.x, n.y, n.z); col.push(PALE.r, PALE.g, PALE.b); for (let j = 0; j < M; j++) { const a = i * (M + 1) + j; s < 0 ? ix.push(at0, a + 1, a) : ix.push(at0, a, a + 1); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(ix); return g;
}
/** Cord wound round a joint, with its two short ends. */
function lash(to, m, at, along, r, turns = 5, tail = true) {
  const g = new THREE.Group(), w = .0046; for (let i = 0; i < turns; i++) { const t = new THREE.Mesh(new THREE.TorusGeometry(r + (i % 2) * .0006, w * .62, 7, 22), m); t.position.z = (i - (turns - 1) / 2) * w * 1.02; t.rotation.set(.10 * (hash(i + r * 900) - .5), .16 * (hash(i * 3 + 2) - .5), i); g.add(t); }
  if (tail) for (const s of [-1, 1]) { const c = new THREE.CatmullRomCurve3([V(0, -r, s * w), V(s * .005, -r - .010, .002 + s * w * 1.4), V(s * .011, -r - .026, s * w * 2.2)]); g.add(new THREE.Mesh(new THREE.TubeGeometry(c, 10, w * .5, 6), m)); }
  g.position.copy(at); g.quaternion.setFromUnitVectors(V(0, 0, 1), along.clone().normalize()); to.add(g); return g;
}
function bambooGlasses() {
  const g = new THREE.Group(), lens = { uFlash: { value: 0 }, uSweep: { value: -.22 } }, R = .137, X = .227, Y = .742, Z = .345, r = .0150, wood = craft('wood', '#ffffff'), cord = craft('thread', '#8f3427'); wood.vertexColors = true;
  const glass = new THREE.MeshStandardMaterial({ color: '#f6fbff', roughness: 1, envMapIntensity: 0.6, transparent: true, depthWrite: false }); glass.onBeforeCompile = (sh) => { Object.assign(sh.uniforms, lens); sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vL;').replace('#include <begin_vertex>', `#include <begin_vertex>\nvL = position.xy / ${R.toFixed(4)};`); sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vL; uniform float uFlash, uSweep; float band(float x, float a, float b) { float w = fwidth(x) * .8 + .004; return smoothstep(a - w, a + w, x) * (1. - smoothstep(b - w, b + w, x)); }')
    .replace('#include <color_fragment>', `#include <color_fragment>
      float d = dot(vL, normalize(vec2(.86, -.50))) - uSweep * 1.6, edge = length(vL), low = smoothstep(.55, 1.05, edge) * smoothstep(-.1, -.95, vL.y);
      float streak = max(band(d, -.62, -.26) * .40, band(d, -.15, -.05) * .34) * smoothstep(1.02, .90, edge), full = smoothstep(0., .5, uFlash);
      diffuseColor.rgb = mix(mix(vec3(.72, .86, .92), vec3(1.), clamp(streak * 2.2, 0., 1.)), mix(vec3(.80, .90, .98), vec3(1.), smoothstep(-1., .6, vL.y)), full); diffuseColor.a = mix(max(.035 + low * .14, streak), .97, full);`).replace('#include <opaque_fragment>', 'outgoingLight += diffuseColor.rgb * full * .22;\n#include <opaque_fragment>'); }; glass.name = 'LENS';
  for (const x of [-1, 1]) {
    const w = new THREE.Group(), round = (u) => { const a = u * Math.PI * 2; return V(Math.cos(a) * R * (1 + .010 * Math.sin(a * 2 + x)), Math.sin(a) * R * (1 + .012 * Math.sin(a * 3 + 1)), .003 * Math.sin(a * 2)); }; w.add(new THREE.Mesh(cane(round, Math.PI * 2 * R, r, x < 0 ? [.09, .30, .47, .68, .87] : [.05, .20, .41, .63, .82], { closed: true, seed: x * 3 + 5 }), wood)); const l = new THREE.Mesh(new THREE.CircleGeometry(R - r * .4, 48), glass); l.renderOrder = 3; l.name = 'lens'; w.add(l);
    // the ring was one straight cane, bent over a flame: its two ends meet under a cord at the temple
    w.position.set(x * X, Y, Z); w.rotation.set(-.13, x * .13, 0); g.add(w); const out = x < 0 ? Math.PI - .30 : .30; lash(w, cord, V(Math.cos(out) * R, Math.sin(out) * R, 0), V(-Math.sin(out), Math.cos(out), 0), r * 1.32, 6);
    const hinge = V(x * (X + R * .93), Y + .046, Z - .030), ear = V(x * .452, Y + .050, .02); const path = new THREE.CatmullRomCurve3([V(x * (X + R * .94), Y + .044, Z - .006), hinge, V(x * .432, Y + .054, Z * .55), ear]); g.add(new THREE.Mesh(cane((u) => path.getPoint(u), .33, .0098, [.16, .55, .9], { thin: .2, seed: x + 21 }), wood));
  }
  const over = new THREE.CatmullRomCurve3([V(-X + R * .90, Y + .052, Z + .014), V(-.045, Y + .079, Z + .030), V(.045, Y + .079, Z + .030), V(X - R * .90, Y + .052, Z + .014)]); g.add(new THREE.Mesh(cane((u) => over.getPoint(u), .20, .0104, [.27, .70], { seed: 33 }), wood)); for (const x of [-1, 1]) lash(g, cord, V(x * (X - R * .93), Y + .052, Z + .008), V(x * .42, .9, 0), r * 1.42, 4, false);
  return { group: g, lens };
}

const eyeAt = (x, y, w, h) => `float eye(vec3 p) { if (p.z < .08) return 0.; float side = p.x < 0. ? uEyes.x : uEyes.y; vec2 e = vec2(sign(p.x) * (p.x - uGaze.x) - ${x}, p.y - ${y} - uGaze.y) / vec2(${w}, ${h}); ${x === '.232' ? 'e.x = sign(e.x) * (abs(e.x) < .74 ? abs(e.x) * .675 : .5 + (abs(e.x) - .74));' : ''} vec2 c = floor(e + 1.5); if (c.x < 0. || c.x > 2. || c.y < 0. || c.y > 2.) return 0.; return mod(floor(side / exp2(c.y * 3. + (2. - c.x))), 2.); }`;
const EYE = { big: eyeAt('.232', '.728', '.0590', '.0500'), kid: eyeAt('.175', '.610', '.066', '.060') };
/** where the T-shirt is hemmed */
const SEAM = { tee: 's = vec2(p.y - .186, run);', tee_sl: 's = vec2(abs(p.x) - .576, b.y > .5 || abs(p.y - .565) > .13 ? p.z : p.y);' };
const FUR = /* glsl */`outgoingLight += (1. - ey) * pow(1. - saturate(dot(normalize(vViewPosition), normal)), 2.6) * uFurB * .30 * (.20 + dot(irradiance, vec3(.33)) * .45);\n#include <opaque_fragment>`;

let kit = null;
const shapes = () => (kit ||= Promise.all([loadGLTF('/assets/models/claude.glb'), ...['cotton', 'felt', 'knit', 'wood'].map((k) => { cloth[k] = loadTex(`/assets/claude/${k}.webp`, { srgb: false, repeat: true }); }), (cloth.print = loadTex('/assets/claude/print.webp'), null)]).then(([g]) => {
  const o = {}, v = new THREE.Vector3(), f = new THREE.Matrix3(); g.scene.updateMatrixWorld(true); g.scene.traverse((m) => {
    if (!m.isMesh) return; const q = m.geometry.clone(), P = q.attributes.position, N = q.attributes.normal, p = new Float32Array(P.count * 3), n = new Float32Array(P.count * 3); f.getNormalMatrix(m.matrixWorld); for (let i = 0; i < P.count; i++) { v.fromBufferAttribute(P, i).applyMatrix4(m.matrixWorld).toArray(p, i * 3); v.fromBufferAttribute(N, i).applyMatrix3(f).normalize().toArray(n, i * 3); } q.setAttribute('position', new THREE.BufferAttribute(p, 3)); q.setAttribute('normal', new THREE.BufferAttribute(n, 3)); if (q.attributes.uv) { q.setAttribute('aUv', q.attributes.uv); q.deleteAttribute('uv'); } if (!q.attributes._cov && q.attributes._leg && m.name.endsWith('body')) q.setAttribute('_cov', new THREE.BufferAttribute(new Float32Array(P.count), 1)); o[m.name] = { g: q, of: m.userData.of };
  });
  // under a shirt the coat is pressed flat, or it would grow through
  { const q = o.big_body.g, P = q.attributes.position, a = new Float32Array(P.count), ss = (x0, x1, x) => { const t = Math.min(1, Math.max(0, (x - x0) / (x1 - x0))); return t * t * (3 - 2 * t); }; for (let i = 0; i < P.count; i++) { const x = Math.abs(P.getX(i)), y = P.getY(i), z = P.getZ(i), top = z > 0.02 ? Math.min(0.72, 0.498 + 1.02 * x * x) : 0.715; a[i] = Math.max(ss(0, 0.03, top - y) * ss(0.120, 0.146, y) * (x < 0.47 ? 1 : 0), ss(0.440, 0.465, x) * (1 - ss(0.572, 0.592, x)) * (y > 0.38 ? 1 : 0)); } q.setAttribute('_cov', new THREE.BufferAttribute(a, 1)); }
  for (const k of ['big', 'kid']) { const b = o[k + '_body'].g, i = new THREE.InstancedBufferGeometry(), n = SHELLS[k]; i.index = b.index; for (const a of Object.keys(b.attributes)) i.setAttribute(a, b.attributes[a]); i.instanceCount = n; i.setAttribute('aShell', new THREE.InstancedBufferAttribute(new Float32Array(n).map((_, j) => (j + 1) / n), 1)); o[k + '_fur'] = { g: i }; } return o;
}));

/** All that is seen of one of them, and the few numbers that move it */
export async function plush(little = null) {
  const S = await shapes(), K = little ? 'kid' : 'big', G = new THREE.Group(), R = RIGS[K], U = { uArm: { value: [new THREE.Matrix4(), new THREE.Matrix4()] }, uLeg: { value: [0, 1, 2, 3].map(() => new THREE.Matrix4()) }, uPose: { value: new THREE.Vector4(0, 0, 0, 1) }, uEyes: { value: new THREE.Vector2(...EYES.open) }, uGaze: { value: new THREE.Vector2() }, uFurA: { value: new THREE.Color(little ? WOOL[little.c] : '#d4653d') }, uFurB: { value: new THREE.Color(little ? WOOL[little.c] : '#ee8c5e') } }, own = [];
  const bent = (sh, more = '') => { Object.assign(sh.uniforms, U); sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>\n${R}\n${more}`).replace('#include <beginnormal_vertex>', 'vec3 objectNormal = normal, rp = position; bones(rp, objectNormal);').replace('#include <begin_vertex>', 'vec3 transformed = rp;'); };
  const depth = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking }); depth.onBeforeCompile = (sh) => { Object.assign(sh.uniforms, U); sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>\n${R}`).replace('#include <begin_vertex>', 'vec3 transformed = position, dn = normal; bones(transformed, dn);'); }; depth.customProgramCacheKey = () => 'plush-depth-' + K; own.push(depth);
  const mesh = (g, m, name, cast = true) => { const o = new THREE.Mesh(g, m); o.name = name; o.frustumCulled = false; o.castShadow = cast; o.receiveShadow = true; o.raycast = () => {}; o.userData.cloth = true; return o; }, soft = (n, m, cast) => { const o = mesh(S[`${K}_${n}`].g, m, n, cast); o.customDepthMaterial = depth; own.push(m); G.add(o); return o; };
  const fur = (shell) => {
    const m = new THREE.MeshStandardMaterial({ roughness: 1, envMapIntensity: 0.9 }); m.name = 'PLUSH'; m.onBeforeCompile = (sh) => {
      bent(sh, shell ? 'attribute float aShell, _cov; varying float vS, vCov;' : ''); if (shell) sh.vertexShader = sh.vertexShader.replace('vec3 transformed = rp;', `vec3 transformed = rp; vS = aShell; vCov = _cov; vec3 lie = normalize(vec3(sin(position.y * 9. + position.x * 5.) * .7, -.8, cos(position.x * 7. + position.z * 9.) * .5)); lie -= objectNormal * dot(lie, objectNormal); transformed += (objectNormal * aShell + lie * aShell * aShell * .75) * ${PILE[K]};`);
      const big = `vec3 cell = q * 215.; float rnd = h13(floor(cell)), r2 = h13(floor(cell) + 7.1); float open = ey; if (q.z > .08) for (int i = 0; i < 4; i++) { vec2 o = vec2(i < 2 ? -.0065 : .0065, (i & 1) == 0 ? -.0050 : .0125); open = max(open, eye(q + vec3(o, 0.))); } if (open > .5 && vS > .10 || vCov > .12 && vS > .16 - vCov * .2) discard; float px = fwidth(cell.x) + fwidth(cell.y) + fwidth(cell.z), thin = mix(1.02 - vS * .92, .62 - vS * .30, clamp(px - 1., 0., 1.)); if (rnd > thin + .10 || vS > .55 + r2 * .5) discard; pile *= mix(.60, 1.10, vS) * (.90 + .20 * r2);`;
      const kid = `vec3 cell = q * 118.; float rnd = h13(floor(cell)), r2 = h13(floor(cell) + 7.1); float px = fwidth(cell.x) + fwidth(cell.y) + fwidth(cell.z), thin = mix(1.08 - vS * .88, .74 - vS * .34, clamp(px - 1., 0., 1.)); if (ey > .5 && vS > .3 || abs(q.x) < .425 && abs(q.y - .29) < .074 && vS > .12 || rnd > thin || vS > .55 + r2 * .5) discard; pile *= mix(.62, 1.14, vS) * (.88 + .24 * r2);`;
      sh.fragmentShader = sh.fragmentShader.replace(...MATTE).replace('#include <common>', `#include <common>\n${NOISE}\nvarying float vAo; varying vec3 vRest, vRestN; ${shell ? 'varying float vS, vCov;' : ''} uniform vec2 uEyes, uGaze; uniform vec3 uFurA, uFurB;\n${EYE[K]}`)
        .replace('#include <color_fragment>', `#include <color_fragment>\n float ey = eye(vRest); vec3 q = vRest; ${little ? 'float br = vn(q * 5.) * .7 + vn(q * 14.) * .3; vec3 pile = uFurA * mix(.72, 1.28, smoothstep(.2, .8, br)) * mix(vec3(.55, .48, .46), vec3(1.), vAo);' : 'float br = smoothstep(.22, .78, vn(q * vec3(5.2, 4.2, 5.2) + 3.7) * .72 + vn(q * 13.) * .28); vec3 pile = mix(uFurA, uFurB, br) * mix(vec3(.50, .40, .38), vec3(1.), vAo);'} ${shell ? (little ? kid : big) : 'pile *= .58;'} diffuseColor.rgb = mix(pile, vec3(.020, .013, .011) * (.7 + .5 * abs(sin(q.y * 330.))), ey);`).replace('#include <opaque_fragment>', FUR);
    }; return misty(m, `plush-${K}-${shell}`);
  };
  soft('body', fur(false)); soft('fur', fur(true), false);
  const top = new THREE.Group(), face = new THREE.Group(); let lens = null; G.add(top, face); const hatted = (n, m) => top.add(mesh(S[n].g, m, n));
  if (little) {
    const c = little.c, sash = new THREE.Color(SASH[c]), dark = sash.r + sash.g + sash.b < 1, cloth_ = new THREE.MeshStandardMaterial({ roughness: 1, envMapIntensity: 0.85 }); cloth_.name = 'SASH'; const v = { uSash: { value: sash }, uBar: { value: new THREE.Color(dark ? '#f3e6c6' : '#8e2f25') }, uRank: { value: 1 + c % 4 } };
    cloth_.onBeforeCompile = (sh) => { bent(sh); Object.assign(sh.uniforms, v); sh.fragmentShader = sh.fragmentShader.replace(...MATTE).replace('#include <common>', `#include <common>\n${NOISE}\nvarying vec3 vRest, vRestN; varying float vAo; uniform vec3 uSash, uBar; uniform float uRank;`).replace('#include <color_fragment>', '#include <color_fragment>\n vec3 q = vRest; float bars = 0.; if (q.z > .1) for (int i = 0; i < 5; i++) if (float(i) < uRank) bars = max(bars, step(abs(q.x + .285 - float(i) * .062), .0165)); float th = .78 + .22 * sin((bars > .5 ? q.y : q.y + q.x) * 420.); diffuseColor.rgb = mix(uSash * (.84 + .22 * vn(q * 70.)), uBar, bars) * th * mix(.5, 1., vAo);'); }; misty(cloth_, 'plush-sash'); soft('sash', cloth_); soft('knot', cloth_);
    for (const n of Object.keys(S)) if (n.startsWith(`kid_hat${c}_`)) { const [kind, dye] = S[n].of.split('#'); hatted(n, craft(kind, '#' + dye, { ao: true, double: true })); } top.children.forEach((o) => o.scale.setScalar(FIT[c][1]));
  } else {
    for (const [part, dye] of [['tee', '#f4ead6'], ['tee_sl', '#f4ead6'], ['tee_rib', '#c4553a']]) {
      const m = new THREE.MeshStandardMaterial({ roughness: 1, envMapIntensity: 0.85, side: THREE.DoubleSide }), [tex, ...c] = CRAFT.cotton, u = { uWeave: { value: cloth[tex] }, uCraft: { value: new THREE.Vector3(...c) }, uTint: { value: new THREE.Color(dye) }, uPrint: { value: cloth.print } }; m.name = 'TEE'; m.onBeforeCompile = (sh) => {
        bent(sh); Object.assign(sh.uniforms, u); sh.fragmentShader = sh.fragmentShader.replace(...MATTE).replace('#include <common>', `#include <common>\n${NOISE}\n${RELIEF}\nvarying float vAo; varying vec3 vRest, vRestN; uniform vec3 uTint; uniform sampler2D uPrint; vec2 seam(vec3 p, vec3 b) { vec2 s = vec2(9.); float run = b.x > .5 ? p.z : p.x; ${SEAM[part] || ''} return sewn(s.x, s.y, .030); }`)
          .replace('#include <color_fragment>', `#include <color_fragment>\n vec3 bw = sides(normalize(vRestN)), dye = uTint; float hh = weave(vRest, bw); vec2 sw = seam(vRest, bw); dye *= 1. + (hh - .5) * 2. * uCraft.y; dye *= .92 + .14 * vn(vRest * 26.); ${part === 'tee' ? 'vec2 pu = vec2(vRest.x / .60 + .5, (vRest.y - .200) / .35); vec4 pr = vRest.z > .05 && pu.x > 0. && pu.x < 1. && pu.y > 0. && pu.y < 1. ? texture2D(uPrint, pu) : vec4(0.); dye = mix(dye, pr.rgb * (.85 + .3 * hh), pr.a * .94);' : ''} dye *= mix(vec3(.42, .38, .40), vec3(1.), vAo) * (1. + sw.y * 90. * (1. - sw.x)); dye = mix(dye, vec3(.80, .70, .52) * (.62 + 130. * max(sw.y, 0.)), sw.x); diffuseColor.rgb *= max(dye, 0.); if (!gl_FrontFacing) diffuseColor.rgb *= .45;`)
          .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n vec3 qx = vRest + dFdx(vRest), qy = vRest + dFdy(vRest); normal = raise(normal, -vViewPosition, vec3(hh, weave(qx, bw), weave(qy, bw)) * uCraft.z + vec3(sw.y, seam(qx, bw).y, seam(qy, bw).y), faceDirection);');
      }; soft(part, misty(m, 'plush-' + part));
    }
    const hat = { ao: true, uv: true, double: true }, w = new THREE.Group(); hatted('big_toque_band', craft('cotton', '#fbf7ee', hat)); hatted('big_toque_puff', craft('cotton', '#fbf7ee', hat)); hatted('big_toque_thread', craft('thread', '#d8c7a4', { ao: true })); hatted('big_toque_mark', craft('thread', '#c4532c', { ao: true })); w.add(...top.children); w.position.y = -0.030; w.rotation.set(-0.05, 0, 0.045); top.add(w);
    const b = bambooGlasses(); lens = b.lens; b.group.traverse((o) => { if (o.isMesh) { o.frustumCulled = false; o.castShadow = o.name !== 'lens'; o.raycast = () => {}; o.userData.cloth = true; } }); face.add(b.group);
  }
  return { G, U, top, face, lens, tall: little ? 0.87 : 0.93, crown: little ? FIT[little.c][0] : 0.925, dispose: () => own.forEach((m) => m.dispose()) };
}
