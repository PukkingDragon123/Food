import * as THREE from 'three';
import { loadGLTF, loadTex } from '../core/assets.js';

/**
 * Nagi himself: head, skin and suckers of one real octopus (tools/blender/scan_octopus.py, tools/make_octopus.py).
 * One arm was modelled; it is drawn eight times, each along its own curve. The curves are worked out here every frame: they
 * grow outwards, turn up at the tips, lie flat on the glass (suckers out) where there is glass, trail when he kicks, and
 * close round whatever he has been given. Everything is in his own space: y up, z the way he looks, metres.
 */
const V3 = THREE.Vector3, Q4 = THREE.Quaternion, INK = 0x24120a, J = 32, LEN = 0.2166, ARMS = 8, WS = 11, WV = 9, WEB = 0.062, noop = () => {};
const lerp = (a, b, k) => a + (b - a) * k, damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt)), clamp = THREE.MathUtils.clamp, S = (x, a, b) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const GLSL = /* glsl */`float h21(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f); return mix(mix(h21(i), h21(i+vec2(1,0)), f.x), mix(h21(i+vec2(0,1)), h21(i+vec2(1,1)), f.x), f.y); }
float caust(vec2 p, float t){ float a = vn(p + vec2(t*.31, t*.17)), b = vn(p*1.7 - vec2(t*.23, t*.29)); return pow(1. - abs(a + b - 1.), 7.); }`;

export class Octopus extends THREE.Group {
  /** glass: how far from the middle of the tank his arms may be */
  constructor(u, glass = 0.1585) { super(); this.name = 'Nagi'; this.u = u; this.glass = glass; this.prey = null; this.t = 0; this.open = 0; this.arm = Array.from({ length: ARMS }, (_, a) => ({ az: (a + 0.5) / ARMS * Math.PI * 2, s: a * 2.399, P: Array.from({ length: J + 1 }, () => new V3()), D: Array.from({ length: J + 1 }, () => new V3(0, 1, 0)), T: Array.from({ length: J + 1 }, () => new V3(0, 0, 1)) })); }

  async load() {
    const g = await loadGLTF('/assets/models/octopus.glb'), G = {}, u = this.u; let eyes; g.scene.traverse((o) => { if (o.isMesh) G[o.name] = o.geometry; if (o.userData.eyes) eyes = o.userData.eyes; });
    const pic = (n, srgb) => { const t = loadTex(`/assets/octopus/${n}.webp`, { srgb }); t.flipY = false; return t; }, quiet = (m) => { m.raycast = noop; m.frustumCulled = false; m.userData.cloth = true; m.castShadow = m.receiveShadow = false; this.add(m); return m; };
    Object.assign(u, { uCurve: { value: null }, uMood: { value: 0.3 }, uSwell: { value: 0 } }); this.data = new Float32Array((J + 1) * 2 * ARMS * 4); this.curve = u.uCurve.value = new THREE.DataTexture(this.data, (J + 1) * 2, ARMS, THREE.RGBAFormat, THREE.FloatType);
    // wet skin: it shines, light goes a little way into it, and its colour is never quite still
    const skin = (o, vert = '', norm = '', head = '') => {
      const m = new THREE.MeshPhysicalMaterial({ roughness: 0.42, metalness: 0, envMapIntensity: 0.85, clearcoat: 0.35, clearcoatRoughness: 0.28, ...o }); m.onBeforeCompile = (sh) => {
        Object.assign(sh.uniforms, u); sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>\n uniform float uT, uSwell; varying vec3 vO; ${head}`).replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>\n ${norm}`).replace('#include <begin_vertex>', `#include <begin_vertex>\n ${vert}\n vO = transformed;`);
        sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>\n uniform float uT, uMood, uGlow; varying vec3 vO; ${GLSL}`).replace('#include <color_fragment>', `#include <color_fragment>
          { vec2 q = vO.xy * 34. + vO.z * 21.; float n = vn(q + vec2(uT * .55, -uT * .8)) * .65 + vn(q * 2.7 - uT * .6) * .35, k = smoothstep(.40, .72, n) * uMood; vec3 c = diffuseColor.rgb; float y = dot(c, vec3(.3, .6, .1)); c = mix(c, mix(vec3(y), c, 1.30) * vec3(.74, .52, .46), k); c = mix(c, mix(vec3(y), c, .72) * 1.32, smoothstep(.42, .20, n) * uMood * .7); diffuseColor.rgb = c; }`).replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
          { float up = normalize((vec4(normal, 0.) * viewMatrix).xyz).y, rim = pow(1. - abs(dot(normal, normalize(vViewPosition))), 2.5); vec3 c = diffuseColor.rgb; totalEmissiveRadiance += c * (.27 + .24 * smoothstep(-.6, .9, up)) * vec3(.88, 1., .98) * uGlow + c * vec3(1., .55, .42) * rim * .16 * uGlow + c * caust(vO.xz * 34. + vO.y * 14., uT) * smoothstep(-.1, .8, up) * vec3(.75, 1., .92) * .9; }`); }; m.customProgramCacheKey = () => 'octo' + vert.length + norm.length + head.length; return m; };
    const swell = '{ float h = _high; transformed.xz *= 1. + h * uSwell; transformed.y += h * h * uSwell * .012; }';
    this.head = quiet(new THREE.Mesh(G.Head, skin({ map: pic('head_c', true), normalMap: pic('head_n', false), normalScale: new THREE.Vector2(1.3, 1.3) }, swell, '', 'attribute float _high;')));
    const ids = new THREE.InstancedBufferAttribute(new Float32Array(Array.from({ length: ARMS }, (_, a) => a)), 1); G.Arm.setAttribute('aId', ids);
    this.limbs = quiet(new THREE.InstancedMesh(G.Arm, skin({ map: pic('arm_c', true), normalMap: pic('arm_n', false), normalScale: new THREE.Vector2(0.9, 0.9), side: THREE.DoubleSide }, 'transformed = pA_ + turn_(qA_, transformed);', 'float j_ = clamp(_along, 0., .9999) * float(' + J + '); int i_ = int(j_), r_ = int(aId + .5); float f_ = fract(j_); vec3 pA_ = mix(texelFetch(uCurve, ivec2(i_ * 2, r_), 0).xyz, texelFetch(uCurve, ivec2(i_ * 2 + 2, r_), 0).xyz, f_); vec4 qa_ = texelFetch(uCurve, ivec2(i_ * 2 + 1, r_), 0), qb_ = texelFetch(uCurve, ivec2(i_ * 2 + 3, r_), 0); if (dot(qa_, qb_) < 0.) qb_ = -qb_; vec4 qA_ = normalize(mix(qa_, qb_, f_)); objectNormal = turn_(qA_, objectNormal);', 'attribute float _along, aId; uniform sampler2D uCurve; vec3 turn_(vec4 q, vec3 v){ return v + 2. * cross(q.xyz, cross(q.xyz, v) + q.w * v); }'), ARMS)); for (let a = 0; a < ARMS; a++) this.limbs.setMatrixAt(a, new THREE.Matrix4());
    // the web between them
    const n = WS * WV * ARMS, web = this.web = new THREE.BufferGeometry(), uv = new Float32Array(n * 2), ix = []; web.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3)); web.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(n * 3), 3)); web.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    for (let a = 0; a < ARMS; a++) for (let i = 0; i < WS; i++) for (let j = 0; j < WV; j++) { const k = (a * WS + i) * WV + j, v = (a + j / (WV - 1)) / 4; uv[k * 2] = 1 - i / (WS - 1) * 0.96; uv[k * 2 + 1] = 1 - Math.abs((v % 2) - 1); if (i < WS - 1 && j < WV - 1) ix.push(k, k + WV, k + 1, k + 1, k + WV, k + WV + 1); } web.setIndex(ix); quiet(new THREE.Mesh(web, skin({ map: pic('web_c', true), side: THREE.DoubleSide, roughness: 0.46 })));
    // the beak, in its ring of folded skin
    const mouth = this.mouth = new THREE.Group(); mouth.position.set(0, 0.0068, 0.0060); mouth.rotation.x = 0.10; mouth.scale.setScalar(1.26); this.add(mouth); const flesh = skin({ vertexColors: true, roughness: 0.38 }), horn = new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.30, metalness: 0, envMapIntensity: 1.1, clearcoat: 0.6, clearcoatRoughness: 0.22, emissive: 0x2a1206, emissiveIntensity: 0.25 }), put = (geo, m, p) => { const o = quiet(new THREE.Mesh(geo, m)); p.add(o); return o; };
    this.lip = put(G.Lip, flesh, mouth); this.jaw = [new THREE.Group(), new THREE.Group()]; mouth.add(...this.jaw); this.jaw[0].position.set(0, 0.0010, 0.0006); this.jaw[1].position.set(0, -0.0010, 0.0002); put(G.BeakU, horn, this.jaw[0]); put(G.BeakL, horn, this.jaw[1]);
    // his eyes: two flat drops of chocolate, and two smiles
    const ink = new THREE.MeshStandardMaterial({ color: INK, roughness: 0.66, envMapIntensity: 0.3 }), dot = new THREE.SphereGeometry(1, 24, 16), arc = new THREE.TorusGeometry(0.0058, 0.00135, 8, 20, Math.PI); this.dots = []; this.arcs = [];
    for (const [i, e] of eyes.entries()) { const s = i ? -1 : 1, p = new V3((Math.abs(eyes[0][0]) + Math.abs(eyes[1][0])) / 2 * s, (eyes[0][1] + eyes[1][1]) / 2 + 0.0004, (eyes[0][2] + eyes[1][2]) / 2), d = new V3(s * 0.50, 0.02, 0.86).normalize(), q = new Q4().setFromUnitVectors(new V3(0, 0, 1), d), o = quiet(new THREE.Mesh(dot, ink)), h = quiet(new THREE.Mesh(arc, ink)); o.position.copy(p).addScaledVector(d, 0.0002); o.quaternion.copy(q); o.scale.set(0.0062, 0.0074, 0.0022); h.position.copy(p).addScaledVector(d, 0.0016); h.position.y -= 0.0022; h.quaternion.copy(q); h.visible = false; this.dots.push(o); this.arcs.push(h); }
    return this;
  }

  /** s: { t, pulse 0..1 (a kick), hug 0..1, talk, munch 0..1, happy, blink 0..1 }; this.prey: what he holds, in the tank's space, with its radius in .r */
  update(dt, s) {
    this.t += dt; const t = this.t, { u } = this; u.uSwell.value = 0.035 * Math.sin(t * 1.55) - 0.10 * s.pulse; u.uMood.value = damp(u.uMood.value, 0.30 + 0.5 * s.happy + 0.35 * s.hug + (s.talk ? 0.25 : 0), 1.5, dt);
    const smile = s.happy > 0.62, lid = 1 - Math.sin(Math.min(1, s.blink) * Math.PI) * 0.92; this.dots.forEach((e) => { e.visible = !smile; e.scale.y = 0.0074 * lid; }); this.arcs.forEach((e) => { e.visible = smile; });
    const want = s.munch > 0.05 ? 0.5 + 0.5 * Math.sin(t * 15) : s.talk ? 0.18 + 0.55 * Math.abs(Math.sin(t * 9.1) * Math.sin(t * 3.7 + 1)) : 0.10 + 0.05 * Math.sin(t * 1.2); this.open = damp(this.open, want, 24, dt); this.jaw[0].rotation.x = -0.30 * this.open; this.jaw[1].rotation.x = 0.62 * this.open; const b = 1.26 * (1 + 0.06 * this.open); this.mouth.scale.set(b, b * (1 + 0.10 * this.open), b * (1 + 0.10 * s.munch * this.open));
    this._arms(dt, s); this._web();
  }

  _arms(dt, s) {
    const A = this._a ||= Array.from({ length: 12 }, () => new V3()), [T, D, X, c, n, p, w, v, prey, q0, q1, m] = A, Q = this._q ||= new Q4(), R = this._r ||= new Q4(), M = this._m ||= new THREE.Matrix4(), t = this.t, ds = LEN / J, sc = this.scale.x, first = !this.set; this.set = true;
    this.updateMatrix(); R.copy(this.quaternion).invert(); c.copy(this.position).negate().applyQuaternion(R).divideScalar(sc); const glass = this.glass / sc, has = this.prey && s.hug > 0.01; if (has) prey.copy(this.prey).sub(this.position).applyQuaternion(R).divideScalar(sc); const pr = (this.prey?.r || 0.03) / sc;
    for (const a of this.arm) {
      const front = Math.cos(a.az), slow = t * 0.55 + a.s, kick = s.pulse, e0 = lerp(-0.42 + 0.16 * Math.sin(slow * 1.3) - 0.12 * front, -1.32, kick), az = a.az + 0.13 * Math.sin(slow) * (1 - kick), cx = Math.sin(az), cz = Math.cos(az); T.set(cx * Math.cos(e0), Math.sin(e0), cz * Math.cos(e0)); D.set(-cx * Math.sin(e0), Math.cos(e0), -cz * Math.sin(e0)); p.set(cx * 0.0065, 0.0005, cz * 0.0065 - 0.002);
      const hug = has ? S(s.hug, 0, 1) * (front > -0.2 ? 1 : front > -0.5 ? 0.45 : 0) : 0, curl = (1 - 0.85 * kick) * (1 + 0.35 * Math.sin(slow * 0.9 + 2) + 0.5 * s.happy * Math.sin(t * 3.1 + a.s));
      for (let j = 0; j <= J; j++) {
        const f = j / J, rad = (0.262 * (1 - f) ** 0.92 + 0.014) * 0.0285;
        // where it is, eased, so that nothing it does is sudden
        const k = first ? 1 : 1 - Math.exp(-dt * lerp(16, 6.5, f)); a.P[j].lerp(p, k); a.D[j].lerp(D, k); a.T[j].lerp(T, k);
        if (j === J) break;
        // left to itself: up and round at the tip, with a slow wave running down it
        const up = (0.30 + 2.6 * f + 9.5 * f ** 4) * curl / J * 2.1 + 0.035 * Math.sin(t * 1.25 + a.s - f * 6.5), side = 0.055 * Math.sin(t * 0.8 + a.s * 2 - f * 5) * (0.3 + f) + 0.09 * f * f * Math.sin(a.s * 3 + t * 0.21) + 0.075 * Math.sign(cx) * Math.max(0, front) ** 4 * S(f, 0.05, 0.3);
        X.crossVectors(D, T).normalize(); v.copy(T).addScaledVector(D, up).addScaledVector(X, side).normalize(); m.copy(D);
        if (hug > 0) {                                                              // round the thing he has: along it, suckers to it
          w.copy(p).sub(prey); const l = w.length(), stand = pr * 0.93 + rad * 0.72; w.divideScalar(l || 1); q0.copy(v).addScaledVector(w, -v.dot(w)); if (l < stand * 1.9) { q1.set(0, 0, 0).crossVectors(w, n.set(Math.sin(a.s), Math.cos(a.s * 1.7) * 0.6, 0.4)).normalize(); if (q1.dot(q0) < 0) q1.negate(); q0.normalize().lerp(q1, 0.10); } q0.normalize().addScaledVector(w, clamp((stand - l) / ds * 0.55, -1.7, 1.3)).normalize(); v.lerp(q0, hug * S(f, 0.0, 0.10)).normalize(); m.lerp(w, hug * S(stand * 2.4 - l, 0, stand)).normalize();
        }
        p.addScaledVector(v, ds); n.copy(p).sub(c); const d = n.length(), lim = glass - rad * 0.80; if (d > lim) { n.divideScalar(d); q0.copy(p).addScaledVector(n, lim - d); p.copy(q0); v.addScaledVector(n, -Math.max(0, v.dot(n)) * 0.92).normalize(); m.addScaledVector(n, -0.55).normalize(); }        // glass: lie down on it, suckers out
        T.copy(v); D.copy(m).addScaledVector(T, -m.dot(T)); if (D.lengthSq() < 1e-5) D.set(0, 1, 0).addScaledVector(T, -T.y); D.normalize();
      }
      const row = (this.arm.indexOf(a)) * (J + 1) * 8, N = this.data; for (let j = 0; j <= J; j++) { const P = a.P[j]; T.copy(a.P[Math.min(J, j + 1)]).sub(a.P[Math.max(0, j - 1)]).normalize(); D.copy(a.D[j]).addScaledVector(T, -a.D[j].dot(T)).normalize(); X.crossVectors(D, T); Q.setFromRotationMatrix(M.makeBasis(X, D, T)); const i = row + j * 8; N[i] = P.x; N[i + 1] = P.y; N[i + 2] = P.z; N[i + 4] = Q.x; N[i + 5] = Q.y; N[i + 6] = Q.z; N[i + 7] = Q.w; }
    }
    this.curve.needsUpdate = true;
  }

  _web() {
    const p = this.web.attributes.position, [A, B, C, E] = this._w ||= [new V3(), new V3(), new V3(), new V3()], at = (a, s, P, D) => { const x = s / LEN * J, i = Math.min(J - 1, Math.floor(x)), f = x - i; P.lerpVectors(a.P[i], a.P[i + 1], f); D.lerpVectors(a.D[i], a.D[i + 1], f); P.addScaledVector(D, (0.262 * (1 - s / LEN) + 0.014) * 0.0285 * 0.62); };
    for (let k = 0; k < ARMS; k++) { const a = this.arm[k], b = this.arm[(k + 1) % ARMS]; for (let i = 0; i < WS; i++) for (let j = 0; j < WV; j++) { const v = j / (WV - 1), m = Math.sin(v * Math.PI), s = i / (WS - 1) * WEB * (1 - 0.50 * m ** 0.8); at(a, s, A, B); at(b, s, C, E); A.lerp(C, v); B.lerp(E, v); A.addScaledVector(B, m * 0.0035 * Math.sin(Math.min(1, s / 0.03) * Math.PI / 2)); p.setXYZ((k * WS + i) * WV + j, A.x, A.y, A.z); } }
    p.needsUpdate = true; this.web.computeVertexNormals();
  }
}
