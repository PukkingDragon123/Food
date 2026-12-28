import * as THREE from 'three';
import { clone as copySkin } from 'three/addons/utils/SkeletonUtils.js';
import { loadGLTF, loadTex } from '../core/assets.js';
import { V3, Q4, clamp, lerp, S, damp, wrap, X, Y, Z, q, eul } from './knight.js';

/**
 * What is left of Iwao: a head as high as a door, two hands that broke off at the wrist, and the old rope he tied them on with.
 * Nothing holds him up. The stone is a photograph of stone laid on from three sides, the moss is moss (tools/make_giant.py put every sprig
 * where it grows), and he carries the light of his wood with him: outside the door it falls on him through leaves, inside it is the lamp's turn.
 */
const LOOK = /* glsl */`varying vec3 vRest, vRestN, vAx, vAy, vAz, vAt; varying vec4 vGrow;`, FACE = /* glsl */`uniform float uJaw, uBrow, uSmile;
  vec3 face(vec3 p, vec3 w){ float a = uJaw * w.x, c = cos(a), s = sin(a); vec2 h = vec2(p.y + .42, p.z + .10); p.y = h.x * c - h.y * s - .42; p.z = h.x * s + h.y * c - .10; p.y += uBrow * w.y * .055 + uSmile * w.z * .060; p.z += uSmile * w.z * .020; return p; }`;
/** the light of the wood: sky through leaves, sun through gaps in them, and whatever the open door lets out */
const LIGHT = /* glsl */`uniform float uT, uOpen; float dapple(vec3 p){ vec2 c = p.xy + p.z * vec2(.62, -.35); float d = sin(c.x * 5.1 + 1.6 * sin(c.y * 3.1 + uT * .30)) * sin(c.y * 4.3 + 1.8 * sin(c.x * 2.7 - uT * .23)) + .35 * sin(c.x * 13. + c.y * 9. + uT * .4); return smoothstep(-.10, .55, d); }
  vec3 wood(vec3 at, vec3 n, float ao){ vec3 f = mix(vec3(.130, .150, .095), vec3(.520, .620, .470), smoothstep(-1., 1., n.y)) * ao; f += vec3(2.55, 2.12, 1.42) * max(0., dot(n, vec3(-.50, .78, -.38))) * (.16 + .84 * dapple(at)) * (.35 + .65 * ao); f += vec3(.62, .82, .66) * pow(max(0., dot(n, vec3(.74, .25, .62))), 1.6) * ao; vec3 d = vec3(.65, .95, -.25) - at; float r = dot(d, d); f += vec3(.95, .60, .32) * uOpen * .55 * max(0., dot(n, d / sqrt(r)) * .75 + .25) / (1. + r * .9) * ao; return f; }`;
const LIT = (ao, k = '1.') => `#include <lights_fragment_end>
  { float o = smoothstep(-.14, .30, vAt.z), ao = ${ao}; reflectedLight.directDiffuse *= 1. - .94 * o; reflectedLight.directSpecular *= 1. - .92 * o; reflectedLight.indirectDiffuse *= ao * (1. - .90 * o); reflectedLight.indirectSpecular *= ao * (1. - .86 * o); reflectedLight.indirectDiffuse += diffuseColor.rgb * wood(vAt, inverseTransformDirection(normal, viewMatrix), ao) * max(o, .62 * uOpen * exp(min(0., vAt.z) * 1.15)) * ${k}; }`;
const HAZE = `{ float h = 1. - exp(-max(0., vAt.z - 1.35) * .22); outgoingLight = mix(outgoingLight, vec3(.150, .215, .170), h * step(.3, vAt.z)); }\n#include <opaque_fragment>`;
const put = (s, ...R) => { for (let i = 0; i < R.length; i += 2) { if (!s.includes(R[i])) console.warn('giant: no', R[i]); s = s.replace(R[i], R[i + 1]); } return s; };

/** Stone, bark or rope: `over` says what happens to the photograph before the light gets to it. */
function solid({ u, tex, scale = 1, relief = 1, bent = false, over, key }) {
  const m = new THREE.MeshStandardMaterial({ roughness: 1, metalness: 0, envMapIntensity: 0.55 });
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, u, { tD: { value: tex[0] }, tN: { value: tex[1] } });
    sh.vertexShader = put(sh.vertexShader, '#include <common>', `#include <common>\n attribute vec4 color; ${LOOK} ${FACE} ${bent ? 'attribute vec3 _w;' : ''}`,
      '#include <defaultnormal_vertex>', `#include <defaultnormal_vertex>
        { mat3 g = normalMatrix;
        #ifdef USE_SKINNING
          g = g * mat3(skinMatrix);
        #endif
        vAx = g[0]; vAy = g[1]; vAz = g[2]; vRestN = normal; }`,
      '#include <begin_vertex>', `#include <begin_vertex>\n vRest = position; vGrow = color; ${bent ? 'transformed = face(transformed, _w);' : ''}`, '#include <project_vertex>', '#include <project_vertex>\n vAt = (modelMatrix * vec4(transformed, 1.)).xyz;');
    sh.fragmentShader = put(sh.fragmentShader, '#include <common>', `#include <common>\n ${LOOK} ${LIGHT} uniform sampler2D tD, tN; uniform vec2 uGaze; uniform float uLid; vec3 NR; float dull = 1., open_ = 0.;
        vec4 tri(sampler2D t, vec3 p, vec3 w){ return texture2D(t, p.zy) * w.x + texture2D(t, p.xz) * w.y + texture2D(t, p.xy) * w.z; }`,
      '#include <map_fragment>', `vec3 nr = normalize(vRestN), tw = pow(abs(nr), vec3(6.)), tp = vRest * ${scale.toFixed(3)}; tw /= tw.x + tw.y + tw.z; vec3 c = tri(tD, tp, tw).rgb; vec3 rx = texture2D(tN, tp.zy).xyz, ry = texture2D(tN, tp.xz).xyz, rz = texture2D(tN, tp.xy).xyz; dull = dot(tw, vec3(rx.z, ry.z, rz.z)); rx.xy = rx.xy * 2. - 1.; ry.xy = ry.xy * 2. - 1.; rz.xy = rz.xy * 2. - 1.;
        float re = ${relief.toFixed(2)}, lu = dot(c, vec3(.3, .6, .1)), ao = vGrow.r; vec3 pr = vec3(0., rx.y, rx.x) * tw.x + vec3(ry.x, 0., ry.y) * tw.y + vec3(rz.x, rz.y, 0.) * tw.z; ${over} NR = normalize(nr + pr * re); diffuseColor.rgb = c;`,
      '#include <roughnessmap_fragment>', 'float roughnessFactor = clamp(.45 + .55 * dull, 0., 1.);', '#include <normal_fragment_maps>', 'normal = normalize(vAx * NR.x + vAy * NR.y + vAz * NR.z);', '#include <lights_fragment_end>', LIT('mix(vGrow.r, 1., open_)'), '#include <opaque_fragment>', HAZE);
  }; m.customProgramCacheKey = () => 'giant:' + key; return m;
}
const MOSS = 'float fz = tri(tD, tp * 6.7, tw).g * .6 + tri(tD, tp * 17., tw).g * .6; vec3 fn = tri(tN, tp * 9., tw).xyz * 2. - 1.; float mo = smoothstep(.22, .70, vGrow.g + (lu - .22) * .7); c = mix(c, mix(vec3(.018, .032, .007), vec3(.085, .125, .026), clamp(lu * 2.6, 0., 1.)) * mix(.42, 1.30, smoothstep(.25, .85, vGrow.b)) * mix(.45, 1.75, smoothstep(.12, .55, fz)), mo * .88); pr += vec3(fn.x, fn.y, fn.x - fn.y) * .55 * mo; re *= 1. - .25 * mo; dull = mix(dull, 1., mo);';
const STONE = `c = mix(c, vec3(lu) * vec3(1.04, 1., .90), .45); c = mix(vec3(.150, .142, .118), c, .62) * 1.55; lu = dot(c, vec3(.3, .6, .1)); float cv = smoothstep(.18, .80, vGrow.b); c *= mix(.38, 1.15, cv); c = mix(c, vec3(.33, .35, .25), smoothstep(.60, .92, tri(tD, tp * .37 + 3.1, tw).g * 2.1) * .35); ${MOSS}`;
const EYES = `for (int i = 0; i < 2; i++) { vec2 e = i == 0 ? vec2(-.352, -.118) : vec2(.300, -.112), k = (vRest.xy - e - uGaze * vec2(.036, .018)) / vec2(.057, .064); float o = max(.11, 1. - uLid); k.y = (k.y + (1. - o) * .28 * (k.x * k.x - .3)) / o; float d = length(k), w = fwidth(d) * 1.2; open_ = max(open_, (1. - smoothstep(1. - w, 1. + w, d)) * step(.1, vRest.z)); } c = mix(c, vec3(.0185, .0088, .0050), open_); re *= 1. - .75 * open_; dull = mix(dull, .85, open_);`;

/** one plant many times over; `move` is the part of the shader that knows where each of them stands */
function sprouts(geo, rows, { u, map, size = 1, soft = 0.5, tint = [1, 1, 1], root = 0.35, on = true, key }) {
  const g = new THREE.InstancedBufferGeometry(); g.index = geo.index; const p = geo.attributes.position.clone(), b = new THREE.Box3().setFromBufferAttribute(p), c = b.getCenter(new V3()); for (let i = 0; i < p.count; i++) p.setXYZ(i, p.getX(i) - c.x, p.getY(i) - b.min.y, p.getZ(i) - c.z); g.setAttribute('position', p); g.setAttribute('normal', geo.attributes.normal); g.setAttribute('uv', geo.attributes.uv);
  const n = rows.length / 12, pick = (o, k) => { const a = new Float32Array(n * k); for (let i = 0; i < n; i++) for (let j = 0; j < k; j++) a[i * k + j] = rows[i * 12 + o + j]; return new THREE.InstancedBufferAttribute(a, k); }; g.setAttribute('iP', pick(0, 3)); g.setAttribute('iN', pick(3, 3)); g.setAttribute('iS', pick(6, 2)); g.setAttribute('iW', pick(8, 3)); g.setAttribute('iC', pick(11, 1)); g.instanceCount = n;
  const m = new THREE.MeshStandardMaterial({ map, alphaTest: 0.42, side: THREE.DoubleSide, roughness: 0.86, envMapIntensity: 0.5 }), H = (b.max.y - b.min.y).toFixed(4);
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, u); sh.vertexShader = put(sh.vertexShader, '#include <common>', `#include <common>\n ${LOOK} ${FACE} attribute vec3 iP, iN, iW; attribute vec2 iS; attribute float iC; uniform float uT; mat3 iM;`,
      '#include <beginnormal_vertex>', `vec3 iu = normalize(iN), it = normalize(cross(iu, vec3(sin(iS.y * 6.283), .21, cos(iS.y * 6.283)))); iM = mat3(it, iu, cross(it, iu)); vec3 objectNormal = normalize(mix(iM * normal, iu, ${soft.toFixed(2)}));`,
      '#include <begin_vertex>', `float hi = position.y / ${H}; vec3 transformed = ${on ? 'face(iP, iW)' : 'iP'} + iM * position * (iS.x * ${size.toFixed(3)}); transformed.xz += vec2(sin(uT * 1.1 + iP.x * 5. + iS.y * 9.), cos(uT * .9 + iP.z * 4. + iS.y * 7.)) * hi * hi * iS.x * ${(size * 0.018).toFixed(4)}; vGrow = vec4(mix(${root.toFixed(2)}, 1., hi) * (.55 + .45 * iC), iS.y, hi, 0.);`,
      '#include <project_vertex>', '#include <project_vertex>\n vAt = (modelMatrix * vec4(transformed, 1.)).xyz;');
    sh.fragmentShader = put(sh.fragmentShader, '#include <common>', `#include <common>\n ${LOOK} ${LIGHT}`, '#include <map_fragment>', `#include <map_fragment>\n diffuseColor.rgb *= vec3(${tint.join(',')}) * mix(vec3(.80, .92, .72), vec3(1.22, 1.08, 1.0), vGrow.y) * mix(.45, 1.15, vGrow.x);`, '#include <lights_fragment_end>', LIT('vGrow.x', '1.25'), '#include <opaque_fragment>', HAZE);
  }; m.customProgramCacheKey = () => 'sprout:' + key; const o = new THREE.Mesh(g, m); o.frustumCulled = false; o.raycast = () => {}; o.userData.cloth = true; o.name = 'Prop_' + key; return o;
}

/** where the beard was too long for the sculptor: threads, hanging, each in no hurry of its own */
function threads(rows, u) {
  const N = 9, M = 3, pos = [], ix = []; for (let i = 0; i <= N; i++) for (let j = 0; j < M; j++) { const a = j / M * 6.2832; pos.push(Math.cos(a), i / N, Math.sin(a)); if (i < N) { const p = i * M + j, r = i * M + (j + 1) % M; ix.push(p, r, p + M, r, r + M, p + M); } }
  const g = new THREE.InstancedBufferGeometry(); g.setIndex(ix); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(pos, 3)); const n = rows.length / 12, pick = (o, k) => { const a = new Float32Array(n * k); for (let i = 0; i < n; i++) for (let j = 0; j < k; j++) a[i * k + j] = rows[i * 12 + o + j]; return new THREE.InstancedBufferAttribute(a, k); }; g.setAttribute('iP', pick(0, 3)); g.setAttribute('iN', pick(3, 3)); g.setAttribute('iS', pick(6, 2)); g.setAttribute('iW', pick(8, 3)); g.instanceCount = n;
  const m = new THREE.MeshStandardMaterial({ roughness: 0.95, side: THREE.DoubleSide, envMapIntensity: 0.4 }); m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, u); sh.vertexShader = put(sh.vertexShader, '#include <common>', `#include <common>\n ${LOOK} ${FACE} attribute vec3 iP, iN, iW; attribute vec2 iS; uniform float uT; uniform vec3 uDrag;
        vec3 hang(float t){ float s = iS.y; vec3 p = face(iP, iW) + iN * .050 * sin(min(1., t * 1.7) * 1.57); float l = (.08 + .85 * s * s * s) * smoothstep(-.60, -1.05, iP.y) + .07; p.y -= l * pow(t, 1.25); p.xz += vec2(sin(t * 5. + s * 40.), cos(t * 4.3 + s * 63.)) * (.020 + .045 * fract(s * 17.)) * t + vec2(sin(uT * .7 + s * 6. + iP.x * 2.), cos(uT * .55 + s * 9.)) * .020 * t * t; return p + uDrag * t * t; }`,
      '#include <beginnormal_vertex>', 'float th = position.y; vec3 hT = normalize(hang(th + .02) - hang(th - .02)), hU = normalize(cross(hT, vec3(.31, .2, .93))), hV = cross(hT, hU); vec3 objectNormal = normalize(hU * position.x + hV * position.z + iN * .8);', '#include <begin_vertex>', 'vec3 transformed = hang(th) + (hU * position.x + hV * position.z) * (.0052 * (1. - .75 * th)); vGrow = vec4(mix(.30, 1., th), iS.y, th, 0.);', '#include <project_vertex>', '#include <project_vertex>\n vAt = (modelMatrix * vec4(transformed, 1.)).xyz;');
    sh.fragmentShader = put(sh.fragmentShader, '#include <common>', `#include <common>\n ${LOOK} ${LIGHT}`, '#include <map_fragment>', 'diffuseColor.rgb = mix(vec3(.050, .078, .020), vec3(.235, .265, .150), smoothstep(.35, .95, fract(vGrow.y * 7.31))) * mix(.55, 1.15, vGrow.z);', '#include <lights_fragment_end>', LIT('vGrow.x', '1.2'), '#include <opaque_fragment>', HAZE);
  }; m.customProgramCacheKey = () => 'threads'; const o = new THREE.Mesh(g, m); o.frustumCulled = false; o.raycast = () => {}; o.userData.cloth = true; o.name = 'Prop_Threads'; return o;
}

/** A rope between two things that move. It hangs as much as it is too long, goes straight when it is not, and sings when it is pulled. */
class Rope {
  constructor(u, tex, r) {
    const N = 72, M = 9, pos = [], ix = []; for (let i = 0; i <= N; i++) for (let j = 0; j <= M; j++) { const a = j / M * 6.28319; pos.push(a, i / N, 0); if (i < N && j < M) { const p = i * (M + 1) + j; ix.push(p, p + M + 1, p + 1, p + 1, p + M + 1, p + M + 2); } }
    const g = new THREE.BufferGeometry(); g.setIndex(ix); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(pos, 3)); const U = this.u = { uA: { value: new V3() }, uB: { value: new V3() }, uS: { value: new THREE.Vector4(0, 0, r, 1) }, uSide: { value: new V3(1, 0, 0) } };
    const m = new THREE.MeshStandardMaterial({ roughness: 0.96, envMapIntensity: 0.5, side: THREE.DoubleSide }); m.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, u, U, { tD: { value: tex } }); const AT = 'uniform vec3 uA, uB, uSide; uniform vec4 uS; varying vec2 vS; varying vec3 vT; vec3 rope(float t){ vec3 p = mix(uA, uB, t); p.y -= uS.x * 4. * t * (1. - t); return p + uSide * sin(3.14159 * t) * uS.y; }';
      sh.vertexShader = put(sh.vertexShader, '#include <common>', `#include <common>\n ${LOOK} ${AT}`, '#include <beginnormal_vertex>', 'float t = position.y; vec3 rT = normalize(rope(t + .004) - rope(t - .004)), rU = normalize(cross(rT, vec3(.31, .9, .2))), rV = cross(rT, rU); vec3 objectNormal = rU * cos(position.x) + rV * sin(position.x); vS = vec2(position.x, t * uS.w); vT = normalMatrix * rT;', '#include <begin_vertex>', 'vec3 transformed = rope(t) + objectNormal * uS.z; vGrow = vec4(1.);', '#include <project_vertex>', '#include <project_vertex>\n vAt = (modelMatrix * vec4(transformed, 1.)).xyz;');
      sh.fragmentShader = put(sh.fragmentShader, '#include <common>', `#include <common>\n ${LOOK} ${LIGHT} varying vec2 vS; varying vec3 vT; uniform sampler2D tD; float lay;`, '#include <map_fragment>', 'float ph = 1.5 * (vS.x + vS.y * 66.); lay = abs(cos(ph)); vec3 fb = texture2D(tD, vec2(vS.x * .16 + vS.y * 2.4, vS.y * 1.3)).rgb; diffuseColor.rgb = vec3(.470, .350, .205) * (.60 + 1.5 * fb.g) * mix(.24, 1.08, pow(lay, .7)) * mix(vec3(1.), vec3(.62, .85, .45), smoothstep(.55, .9, sin(vS.y * 7.) * .5 + .5) * .6);', '#include <normal_fragment_maps>', 'normal = normalize(normal + vT * sin(2. * ph) * .55 + cross(vT, normal) * sin(2. * ph) * .35);', '#include <lights_fragment_end>', LIT('mix(.35, 1., lay)'), '#include <opaque_fragment>', HAZE);
    }; m.customProgramCacheKey = () => 'giantrope'; const o = this.mesh = new THREE.Mesh(g, m); o.frustumCulled = false; o.raycast = () => {}; o.userData.cloth = true; o.castShadow = false; o.name = 'Prop_String'; this.L = 0; this.v = this.amp = 0; this.slack = 0.045; this.t = Math.random() * 9;
  }
  set(a, b, dt) {
    const U = this.u, d = a.distanceTo(b), want = d * (1 + this.slack); if (!this.L) this.L = want; this.L += (want - this.L) * (1 - Math.exp(-dt * (want < this.L ? 3.4 : 0.9))); if (this.L < d) { this.amp = Math.min(0.030, this.amp + (d - this.L) * 0.9); this.L = d; }
    this.t += dt; this.amp *= Math.exp(-dt * 2.6); U.uA.value.copy(a); U.uB.value.copy(b); U.uS.value.x = Math.sqrt(Math.max(0, 3 * d * (this.L - d) / 8)); U.uS.value.y = this.amp * Math.sin(this.t * 46) + 0.006 * Math.sin(this.t * 0.8); U.uS.value.w = d; U.uSide.value.set(b.z - a.z, 0, a.x - b.x).normalize();
  }
  pluck(a = 0.02) { this.amp = Math.max(this.amp, a); }
}

/** One of his two hands. g: 1 the right one, -1 the left. It is sent places and goes there; the fingers have their own mind. */
const FINGERS = ['index', 'middle', 'ring', 'little'], DIR = { index: [-0.102, -0.408], middle: [0.002, -0.462], ring: [0.086, -0.426], little: [0.128, -0.334], thumb: [-0.29, -0.16] };
export const POSE = { rest: { f: [0.22, 0.30, 0.20], th: [0.05, 0.20, 0.15], sp: 0.62 }, bowl: { f: [0.34, 0.46, 0.34], th: [0.20, 0.42, 0.30], sp: 0.86 }, flat: { f: [0.05, 0.12, 0.08], th: [0, 0.10, 0.05], sp: 0.50 }, fist: { f: [1.25, 1.45, 0.85], th: [0.55, 0.75, 0.6], sp: 0.95 }, grip: { f: [-0.06, 1.34, 0.10], th: [0.02, 0.05, 0.05], sp: 0.80, lit: 0.12 }, shy: { f: [0.75, 0.85, 0.5], th: [0.25, 0.5, 0.4], sp: 0.8 }, wide: { f: [-0.14, 0.02, 0.02], th: [-0.15, 0, 0], sp: 0 } };
class Hand {
  constructor(k, src, g) {
    this.k = k; this.g = g; const r = this.root = new THREE.Group(), o = this.o = copySkin(src); o.scale.x = g; r.add(o); r.name = 'GiantHand'; this.B = {}; o.traverse((x) => { if (x.isBone) this.B[x.name] = x; }); this.p = new V3(); this.q = new Q4(); this.pose = structuredClone(POSE.rest); this.to = structuredClone(POSE.rest); this.phase = g > 0 ? 0 : 2.1; this.float = 1; this.tap = 0; this.wiggle = 0; this.fn = () => ({ p: new V3(0, 1, 2), q: new Q4() }); this.t = 1; this.dur = 1; this.a = new V3(); this.b = new Q4(); this.last = new V3();
    this.R = {}; for (const n of [...FINGERS, 'thumb']) { const d = new V3(DIR[n][0], 0, DIR[n][1]).normalize(); this.R[n] = { ax: d.clone().cross(new V3(0, -1, 0)).normalize(), yaw: Math.atan2(d.x, -d.z) }; }
  }
  set(pose, now) { const s = typeof pose === 'string' ? POSE[pose] : pose; this.to = structuredClone(s); if (now) this.pose = structuredClone(s); return this; }
  /** where it should be: a function, so that it can hold on to something that moves */
  go(fn, dur = 1.4, how = (x) => x * x * (3 - 2 * x)) { this.a.copy(this.p); this.b.copy(this.q); this.fn = fn; this.t = dur ? 0 : 1; this.dur = dur || 1; this.how = how; return new Promise((ok) => { this.done?.(); this.done = ok; if (!dur) { this.done = null; ok(); } }); }
  update(dt) {
    const T = this.k.t, w = this.fn(), P = this.pose, A = this.to, e = 1 - Math.exp(-dt * 5); if (this.t < 1) { this.t = Math.min(1, this.t + dt / this.dur); const x = this.how(this.t); this.p.lerpVectors(this.a, w.p, x); this.q.slerpQuaternions(this.b, w.q, x); if (this.t >= 1) { const d = this.done; this.done = null; d?.(); } } else { this.p.lerp(w.p, 1 - Math.exp(-dt * 9)); this.q.slerp(w.q, 1 - Math.exp(-dt * 9)); }
    const f = this.float, h = this.phase; this.root.position.copy(this.p).add(_v.set(0.010 * Math.sin(T * 0.61 + h), 0.016 * Math.sin(T * 0.93 + h * 1.7), 0.008 * Math.sin(T * 0.47 + h)).multiplyScalar(f)); this.root.quaternion.copy(this.q).multiply(_q.setFromEuler(_e.set(0.022 * Math.sin(T * 0.7 + h) * f, 0.018 * Math.sin(T * 0.53 + h) * f, 0.030 * Math.sin(T * 0.81 + h * 2) * f)));
    for (let i = 0; i < 3; i++) { P.f[i] += (A.f[i] - P.f[i]) * e; P.th[i] += (A.th[i] - P.th[i]) * e; } P.sp += (A.sp - P.sp) * e; this.lit = (this.lit ?? 1) + ((A.lit ?? 1) - (this.lit ?? 1)) * e; this.tap = Math.max(0, this.tap - dt * 0.8); this.wiggle = Math.max(0, this.wiggle - dt * 0.55);
    FINGERS.forEach((n, i) => { const r = this.R[n], live = 0.035 * Math.sin(T * 0.8 + i * 0.7 + h) + this.wiggle * 0.55 * Math.sin(T * 7 - i * 1.1) + (this.tap ? 0.30 * Math.max(0, Math.sin(this.tap * 14 + i * 0.9)) * Math.min(1, this.tap) : 0), more = (1 + 0.10 * (i - 1)) * (i === 3 ? this.lit : 1); for (let j = 0; j < 3; j++) { const b = this.B[n + j]; b.quaternion.setFromAxisAngle(r.ax, P.f[j] * more + live * (j ? 0.7 : 1)); if (!j) b.quaternion.premultiply(_q.setFromAxisAngle(Y, r.yaw * P.sp)); } });
    const th = this.R.thumb; for (let j = 0; j < 3; j++) { const b = this.B['thumb' + j]; b.quaternion.setFromAxisAngle(th.ax, P.th[j] + 0.02 * Math.sin(T * 0.6 + h)); if (!j) b.quaternion.premultiply(_q.setFromAxisAngle(Y, -0.45 * P.th[0] - 0.25 * P.sp)); }
    this.root.updateMatrixWorld(true); this.v = this.root.position.distanceTo(this.last) / Math.max(dt, 1e-3); this.last.copy(this.root.position);
  }
  /** a point of the hand as it was carved (x across, y out of its back, z towards the wrist), where it is now */
  at(x, y, z) { return this.B.hand.localToWorld(new V3(x, y, z)); }
  palm(up = 0) { return this.at(-0.02, -0.092 - up, -0.33); }
  tie(to) { const c = this.B.hand.localToWorld(new V3(0.020, -0.003, 0.050)), ax = _v.set(0.10, 0.03, 1).normalize().applyQuaternion(this.root.quaternion), d = to.clone().sub(c); d.addScaledVector(ax, -d.dot(ax)).normalize(); return c.addScaledVector(d, 0.122); }
}
const _v = new V3(), _q = new Q4(), _e = new THREE.Euler();

export class Giant {
  constructor(engine) {
    this.engine = engine; this.t = 0; this.all = new THREE.Group(); this.all.name = 'Prop_Iwao'; this.root = new THREE.Group(); this.head = new THREE.Group(); this.all.add(this.head); this.body = this.all; this.at = new V3(0.65, 1.45, 1.75); this.pos = this.at.clone(); this.vel = new V3(); this.yaw = Math.PI; this.pitch = this.roll = 0; this.peek = 0; this.reach_ = 1; this.talk = 0; this.nod = this.shake = this.jolt = 0; this.jawTo = this.jaw = 0; this.pleased = this.pleasedTo = 0; this.brow = this.browTo = 0; this.lid = 0; this.lidTo = 0; this.next = 2; this.gx = this.gy = 0; this.lookAt = null; this.look = new V3(0, 1.3, -1); this.tilt = 0; this.tiltTo = 0;
    Object.assign(this, { kneel: 0, sitZ: 0, heading: Math.PI, path: null, held: false, v: 0 }); this.u = { uT: { value: 0 }, uOpen: { value: 0 }, uJaw: { value: 0 }, uBrow: { value: 0 }, uSmile: { value: 0 }, uGaze: { value: new THREE.Vector2() }, uLid: { value: 0 }, uDrag: { value: new V3() } };
  }
  async load() {
    const D = '/assets/giant/', rep = { repeat: true }, [gl, grow, rd, rn, bd, bn, moss, fern] = await Promise.all([loadGLTF('/assets/models/giant.glb'), fetch(D + 'growth.bin').then((r) => r.arrayBuffer()), loadTex(D + 'rock_d.webp', { srgb: true, ...rep }), loadTex(D + 'rock_n.webp', rep), loadTex(D + 'bark_d.webp', { srgb: true, ...rep }), loadTex(D + 'bark_n.webp', rep), ...['moss', 'fern'].map((n) => loadTex(D + n + '.webp', { srgb: true }))]); for (const t of [rd, rn, bd, bn, moss, fern]) { t.anisotropy = 8; t.flipY = t !== moss && t !== fern; t.needsUpdate = true; }
    const { u } = this, N = this.N = {}; gl.scene.traverse((o) => { if (o.isMesh) N[o.name] = o; }); const count = new Int32Array(grow, 0, 4), all = new Float32Array(grow, 16), parts = []; { let o = 0; for (const c of count) { parts.push(all.subarray(o, o + c * 12)); o += c * 12; } } const [tuft, beard, ferns, onhand] = parts; this.tex = { rd, rn, bd, bn, moss, fern };
    const stone = { u, tex: [rd, rn], scale: 0.62, relief: 0.95 }, face = solid({ ...stone, bent: true, over: STONE + EYES, key: 'face' }), skin = solid({ ...stone, scale: 0.85, over: STONE, key: 'hand' }), maw = solid({ ...stone, bent: true, over: 'c = c * vec3(.30, .17, .11) * .40 * vGrow.r;', key: 'maw' }), wood = solid({ u, tex: [bd, bn], scale: 1.6, relief: 1.1, over: `c *= vec3(.62, .52, .40) * mix(.6, 1.1, vGrow.b); ${MOSS}`, key: 'antler' }), rope = solid({ u, tex: [bd, bn], scale: 6, relief: 0.35, over: 'c = vec3(.450, .335, .198) * (.60 + 1.5 * c.g) * mix(.24, 1.06, pow(vGrow.b, .7)); c = mix(c, vec3(.075, .100, .026), smoothstep(.55, .8, tri(tD, tp * .21, tw).g * 1.9) * .55);', key: 'lash' }); maw.side = THREE.DoubleSide; this.mats = [face, skin, maw, wood, rope];
    const wear = (o, m, p) => { o.material = m; o.frustumCulled = false; o.raycast = () => {}; o.userData.cloth = true; o.castShadow = false; o.receiveShadow = false; o.position.set(0, 0, 0); o.quaternion.identity(); p?.add(o); return o; }; wear(N.Head, face, this.head); wear(N.Mouth, maw, this.head); wear(N.Antlers, wood, this.head); wear(N.LashAntlerL, rope, this.head); wear(N.LashAntlerR, rope, this.head);
    // sprigs: six kinds, dealt out in turn
    const deal = (rows, k, n) => { const c = rows.length / 12, o = []; for (let i = k; i < c; i += n) o.push(...rows.subarray(i * 12, i * 12 + 12)); return new Float32Array(o); }; for (let i = 0; i < 6; i++) this.head.add(sprouts(N['moss_' + i].geometry, deal(tuft, i, 6), { u, map: moss, size: i > 3 ? 1.75 : 2.05, soft: 0.62, tint: [1.02, 1.0, 0.80], root: 0.30, key: 'Moss' }));
    for (const [i, k] of [[0, 1], [1, 3]]) this.head.add(sprouts(N['fern_' + k].geometry, deal(ferns, i, 2), { u, map: fern, size: 0.42, soft: 0.25, root: 0.45, key: 'Fern' })); this.head.add(threads(beard, u));
    // two hands out of one. He tied them on the wrong way round: the left one hangs where the right one should
    const arm = gl.scene.getObjectByName('Arm') || N.Hand.parent; wear(N.Hand, skin); wear(N.LashHand, rope); N.LashHand.removeFromParent(); this.hands = [-1, 1].map((g) => { const h = new Hand(this, arm, g); h.B.hand.add(N.LashHand.clone()); for (let i = 0; i < 6; i += 2) h.B.hand.add(sprouts(N['moss_' + i].geometry, deal(onhand, i / 2, 3), { u, map: moss, size: 1.7, soft: 0.62, tint: [1.02, 1.0, 0.80], root: 0.30, on: false, key: 'MossHand' })); h.o.traverse((x) => { if (x.isSkinnedMesh) { x.castShadow = true; x.receiveShadow = true; x.frustumCulled = false; x.raycast = () => {}; x.userData.cloth = true; } }); this.all.add(h.root); return h; }); [this.give, this.hold] = this.hands;
    // and what keeps them together: antler to wrist, cheek to wrist, wrist to wrist
    const R = this.give, L = this.hold, H = (x, y, z) => () => this.head.localToWorld(new V3(x, y, z)); this.ropes = [[R, H(...this.tied[0]), 0.0155], [L, H(...this.tied[1]), 0.0155], [R, H(-0.40, -0.60, 0.47), 0.0125], [L, H(0.42, -0.60, 0.45), 0.0125], [R, L, 0.0135]].map(([a, b, r]) => { const s = new Rope(u, bd, r); this.all.add(s.mesh); return { s, a, b }; }); this.ropes[4].s.slack = 0.16; this.ropes[2].s.slack = this.ropes[3].s.slack = 0.09; this.all.traverse((o) => { o.userData.keep = true; }); this.update(1 / 60); return this;
  }
  /** where the strings are tied round the antlers */
  get tied() { const c = (o) => { o.geometry.computeBoundingSphere(); const p = o.geometry.boundingSphere.center; return [p.x, p.y - 0.03, p.z + 0.05]; }; return this._tied ||= [c(this.N.LashAntlerL), c(this.N.LashAntlerR)]; }
  /** in front of his mouth, in the room; `d` further out */
  mouth(d = 0) { return this.head.localToWorld(new V3(0.02, -0.735 - this.jaw * 0.16, 0.50 + d)); }
  helmet() { return this.head.localToWorld(new V3(0, -0.12, 0.45)); }
  eye(i) { return this.head.localToWorld(i ? new V3(0.300, -0.112, 0.36) : new V3(-0.352, -0.118, 0.36)); }
  letGo() {}
  place(p) { this.at.copy(p); this.pos.copy(p); this.vel.set(0, 0, 0); }
  /** all his strings go tight before anything moves */
  pull(h) { for (const r of this.ropes) if (!h || r.a === h || r.b === h) r.s.pluck(0.022); }
  update(dt) {
    if (!this.hands) return; const { u, head } = this, cam = this.engine.camera; this.t += dt; const T = this.t; u.uT.value = T; const h = Math.min(dt, 0.05), goal = _v.copy(this.at);
    // he looks in through the door at you, so he is always where the door lets you see him
    if (this.peek) { const c = cam.position, in_ = Math.max(0.35, -c.z), x = clamp(0.65 + (0.65 - c.x) * this.at.z / in_ * 0.92, -0.95, 1.45); goal.x = lerp(this.at.x, x, this.peek); }
    const k = this.stiff ?? 5.5, c = 2 * Math.sqrt(k) * 0.95; this.vel.addScaledVector(goal.sub(this.pos), k * h).multiplyScalar(Math.max(0, 1 - c * h)); this.pos.addScaledVector(this.vel, h); const at = this.lookAt?.() ?? cam.position; this.look.lerp(at, 1 - Math.exp(-dt * 4));
    const d = _v.copy(this.look).sub(this.pos), yaw = Math.atan2(d.x, d.z), pitch = -Math.atan2(d.y + 0.12, Math.hypot(d.x, d.z)); this.yaw += wrap(yaw * 1 - this.yaw) * (1 - Math.exp(-dt * 1.6)); this.pitch += (clamp(pitch, -0.28, 0.34) * 0.75 - this.pitch) * (1 - Math.exp(-dt * 1.6)); this.gx = damp(this.gx, clamp(wrap(yaw - this.yaw) * 3, -1, 1), 5, dt); this.gy = damp(this.gy, clamp((this.pitch - pitch) * 2.5, -1, 1), 5, dt); u.uGaze.value.set(this.gx, this.gy);
    this.nod = Math.max(0, this.nod - dt * 0.9); this.shake = Math.max(0, this.shake - dt * 0.7); this.jolt = Math.max(0, this.jolt - dt * 1.5); this.tilt = damp(this.tilt, this.tiltTo, 1.8, dt); head.position.copy(this.pos).add(_v.set(0.012 * Math.sin(T * 0.37), 0.032 * Math.sin(T * 0.62) - 0.03 * this.jolt * Math.sin(T * 30), 0)); head.rotation.set(this.pitch + 0.012 * Math.sin(T * 0.5) + 0.16 * Math.sin(Math.min(1, this.nod) * Math.PI) * (this.nod > 0 ? 1 : 0), this.yaw + 0.16 * Math.sin(this.shake * 9) * Math.min(1, this.shake * 1.6), 0.020 * Math.sin(T * 0.43 + 1) + this.tilt - this.vel.x * 0.05, 'YXZ'); head.updateMatrixWorld(true);
    this.next -= dt; if (this.next < 0) { this.blink = 1; this.next = 2.5 + Math.random() * 5; } this.blink = Math.max(0, (this.blink || 0) - dt * 2.6); this.lid = damp(this.lid, this.lidTo, 5, dt); u.uLid.value = Math.max(this.lid, Math.sin(Math.min(1, this.blink) * Math.PI));
    const say = this.talk ? 0.055 + 0.060 * Math.max(0, Math.sin(T * 7.4) + 0.6 * Math.sin(T * 11.3 + 1)) : 0; this.jaw = damp(this.jaw, Math.max(this.jawTo, say), 9, dt); u.uJaw.value = this.jaw; this.pleased = damp(this.pleased, this.pleasedTo, 3, dt); this.brow = damp(this.brow, this.browTo, 3.5, dt); u.uBrow.value = this.brow + this.pleased * 0.35; u.uSmile.value = this.pleased; u.uDrag.value.set(this.vel.x, 0, -this.vel.z).multiplyScalar(-0.10).clampLength(0, 0.14);
    for (const x of this.hands) x.update(dt); for (const r of this.ropes) { if (r.b === this.hold) { const a = r.a.tie(r.b.root.position), b = r.b.tie(r.a.root.position); r.s.set(a, b, dt); } else { const b = r.b(); r.s.set(r.a.tie(b), b, dt); } } this.root.position.copy(head.position);
  }
  dispose() { this.all.removeFromParent(); this.all.traverse((o) => { if (o.isMesh) { o.geometry.dispose(); } }); for (const t of Object.values(this.tex || {})) t.dispose(); }
}
export { solid, sprouts, LIGHT, LOOK, LIT, HAZE, put };
