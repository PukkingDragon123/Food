import * as THREE from 'three';
import { manager } from '../core/assets.js';

/**
 * Night over the market, and in it another earth, hanging upside down and a long way off: Fuji points at the stars from the
 * end of the street and the old road runs over your head. The land is one photograph of a model (tools/make_sky_map.py, then
 * tools/blender/build_sky.py, then tools/pack_sky.py; zenith in the middle, horizon at the rim). Everything that moves up
 * there is made here: weather, cloud shadows, the lamps of their towns, their geese, and the paper lanterns they let go,
 * which rise away from them and so come down to us.
 */
const V3 = THREE.Vector3;
/** drawn at infinity: only the direction counts */
const FAR = 'gl_Position = projectionMatrix * vec4(mat3(viewMatrix) * p_, 1.); gl_Position.z = gl_Position.w * .99998;';

export async function makeSky(scene, U, NOISE) {
  const [tex, lamps] = await Promise.all([new THREE.TextureLoader(manager).loadAsync('/assets/market/earth.webp'), fetch('/assets/market/lamps.json').then((r) => r.json())]), S = (tex.colorSpace = THREE.SRGBColorSpace, tex.anisotropy = 4, { uT: U.uT, uEarth: { value: tex }, uH: { value: 720 }, uA: { value: new V3(0, 1, 0) }, uB: { value: new V3(1, 0, 0) }, uFall: { value: -1 } });
  const dome = new THREE.Mesh(new THREE.SphereGeometry(40, 48, 32), new THREE.ShaderMaterial({ uniforms: S, side: THREE.BackSide, depthWrite: false, fog: false,
    vertexShader: 'varying vec3 vD; void main() { vD = position; gl_Position = projectionMatrix * vec4(mat3(viewMatrix) * position, 1.); gl_Position.z = gl_Position.w * .99999; }',
    fragmentShader: `varying vec3 vD; uniform float uT; uniform sampler2D uEarth; ${NOISE}
      float fb(vec3 p) { return mn(p) * .52 + mn(p * 2.07 + 3.1) * .27 + mn(p * 4.3 + 7.7) * .14 + mn(p * 8.9 + 1.3) * .07; }
      uniform vec3 uA, uB; uniform float uFall;
      void main() {
        vec3 d = normalize(vD); float h = max(0., d.y); vec3 c = mix(vec3(.034, .046, .098), vec3(.018, .029, .080), smoothstep(0., .22, h)); c = mix(c, vec3(.006, .011, .040), smoothstep(.16, .72, h));
        c += vec3(.085, .040, .014) * exp(-h * 11.);                                                    // the glow of a town with its lamps lit
        // the river of stars, with its dark banks
        float a = dot(d, normalize(vec3(.62, .50, .30))), w = exp(-a * a * 26.), dust = fb(d * 5.2 + 4.), fine = mn(d * 46.) * .5 + mn(d * 93.) * .5; c += mix(vec3(.075, .098, .200), vec3(.190, .150, .180), exp(-a * a * 120.)) * w * smoothstep(.30, .72, dust) * (.55 + .8 * fine) * smoothstep(.02, .22, h);
        // now and then one falls
        vec3 n = normalize(cross(uA, uB)); float along = dot(d - uA, uB - uA) / dot(uB - uA, uB - uA), off = dot(d, n); float tail = uFall * 1.35; c += vec3(.75, .88, 1.) * step(0., uFall) * exp(-off * off * 420000.) * smoothstep(tail - .34, tail, along) * smoothstep(tail + .012, tail, along) * smoothstep(1., .45, uFall) * 1.6;
        // the other earth
        float th = acos(clamp(d.y, -1., 1.)) * .63662; vec2 uv = .5 + .5 * th * normalize(d.xz + 1e-6); vec4 e = th < .985 ? texture2D(uEarth, uv) : vec4(0.);
        // its weather hugs its own ground: soft heaps in the moonlight, each with a shadow on the land behind it
        vec2 g = d.xz / (h + .06), sun = normalize(vec2(.62, .79)) * .10; float t = uT * .0035; vec3 q = vec3(g * 1.35 + vec2(t, t * .4), 3. + uT * .004);
        float clear = smoothstep(.16, .42, distance(d, vec3(-.03, .40, -.91))), m = fb(q) - .10 * (1. - clear), cover = smoothstep(.60, .80, m), shade = smoothstep(.60, .82, fb(q + vec3(sun * .9, 0.))); float up = smoothstep(.50, .66, h); e.rgb *= 1. - .45 * shade * up;
        c = mix(c, e.rgb, e.a); float lit = clamp((m - fb(q + vec3(sun, .06))) * 5. + .55, 0., 1.); vec3 fluff = mix(vec3(.030, .044, .100), vec3(.260, .340, .540), lit); c = mix(c, fluff, cover * up * .55);
        // and closer to us long thin clouds of our own, their bellies warm from the lamps below
        vec2 p = d.xz / (h + .16); float k_ = mn(vec3(p.x * 1.1 + uT * .004, p.y * 3.2, 2.)) * .55 + mn(vec3(p.x * 2.6 - uT * .006, p.y * 8., 5.)) * .30 + mn(vec3(p.x * 6., p.y * 17., 9.)) * .15, k = smoothstep(.54, .82, k_) * smoothstep(.02, .10, h) * smoothstep(.50, .18, h);
        c = mix(c, mix(vec3(.130, .078, .066), vec3(.070, .088, .165), smoothstep(.06, .30, h)) * (.55 + .7 * k_), k * .60 * (.35 + .65 * clear));
        gl_FragColor = vec4(c, 1.);
      }` })); dome.frustumCulled = false; dome.renderOrder = -10; scene.add(dome);

  // the lamps of their towns, strung along the road
  const pts = (geo, m, order) => { const o = new THREE.Points(geo, m); o.frustumCulled = false; o.renderOrder = order; o.raycast = () => {}; scene.add(o); return o; }, attr = (a, n) => new THREE.BufferAttribute(new Float32Array(a), n);
  const add = { transparent: true, depthWrite: false, fog: false, blending: THREE.AdditiveBlending, uniforms: S };
  { const p = [], q = [], R = Math.random, put = (v, mag, warm) => { p.push(v.x, v.y, v.z); q.push(mag, warm, R()); }, v = new V3(), pole = new V3(0.62, 0.50, 0.30).normalize();
    for (let i = 0; i < 2600; i++) { do v.set(R() * 2 - 1, R() * 1.04 - 0.04, R() * 2 - 1); while (v.lengthSq() > 1 || v.lengthSq() < 0.01); v.normalize(); const near = Math.exp(-(v.dot(pole) ** 2) * 14); if (R() > 0.42 + near) continue; put(v, 0.10 + 0.75 * R() ** 7, R()); }
    // two everyone knows. The Dipper hangs over the gate and pours the wrong way; Orion stands behind you, over the cupboard
    const sky = (list, az, el, k, turn) => { for (const [x, y, m, w] of list) { const c = Math.cos(turn), s = Math.sin(turn), a = az + (x * c - y * s) * k / Math.cos(el), e = el + (x * s + y * c) * k; put(new V3(Math.sin(a) * Math.cos(e), Math.sin(e), -Math.cos(a) * Math.cos(e)), m, w); } };
    sky([[-3.0, 0.9, 0.95, 0.2], [-1.75, 0.95, 0.95, 0.2], [-0.85, 0.45, 0.95, 0.1], [0, 0, 0.62, 0.2], [0.35, -1.0, 0.90, 0.2], [1.95, -0.85, 0.92, 0.2], [1.9, 0.35, 1.0, 0.85]], 0.42, 0.40, 0.085, 2.75);
    sky([[-0.95, 1.6, 1.0, 1.0], [0.75, 1.45, 0.9, 0], [-0.32, -0.12, 0.88, 0], [0, 0, 0.88, 0], [0.32, 0.14, 0.86, 0], [-0.65, -1.5, 0.82, 0], [0.95, -1.35, 1.05, 0], [-0.12, -0.75, 0.55, 0.3], [-0.05, 2.1, 0.5, 0.1]], Math.PI + 0.10, 0.36, 0.075, 0.25);
    const g = new THREE.BufferGeometry(); g.setAttribute('position', attr(p, 3)); g.setAttribute('aS', attr(q, 3));
    pts(g, new THREE.ShaderMaterial({ ...add, vertexShader: `attribute vec3 aS; uniform float uT, uH; uniform sampler2D uEarth; varying vec4 vC; void main() { vec3 p_ = position * 39.; ${FAR} float th = acos(clamp(position.y, -1., 1.)) * .63662, e = texture2D(uEarth, .5 + .5 * th * normalize(position.xz + 1e-6)).a, f = uH / 900., air = smoothstep(.02, .30, position.y); gl_PointSize = max(1.6, f * (2.5 + 5.6 * aS.x * aS.x)); float tw = 1. + (.42 - .24 * air) * sin(uT * (2. + 5. * aS.z) + aS.z * 90.) * sin(uT * .9 + aS.z * 31.); vC = vec4(mix(vec3(.62, .78, 1.), vec3(1., .74, .48), smoothstep(.55, 1., aS.y)), (.75 + 1.9 * aS.x) * tw * (.45 + .55 * air) * smoothstep(.55, .10, e)); }`,
      fragmentShader: 'varying vec4 vC; void main() { float r = length(gl_PointCoord - .5) * 2.; gl_FragColor = vec4(vC.rgb * (exp(-r * r * 9.) * 1.5 + exp(-r * r * 3.) * .22) * smoothstep(1., .75, r) * vC.a, 1.); }' }), -9.5); }
  { const g = new THREE.BufferGeometry(), n = lamps.length / 3; g.setAttribute('position', attr(lamps, 3)); g.setAttribute('aS', attr(Array.from({ length: n }, () => Math.random()), 1));
    pts(g, new THREE.ShaderMaterial({ ...add, vertexShader: `attribute float aS; uniform float uT, uH; varying float vA; void main() { vec3 p_ = position * 38.; ${FAR} float f = uH / 900.; gl_PointSize = f * (2.4 + 3.2 * aS * aS) * mix(.75, 1.25, position.y); vA = (.62 + .38 * sin(uT * (1.1 + 2.3 * aS) + aS * 71.) * sin(uT * .37 + aS * 19.)) * smoothstep(.50, .58, position.y); }`,
      fragmentShader: 'varying float vA; void main() { float r = length(gl_PointCoord - .5) * 2.; gl_FragColor = vec4(vec3(1., .60, .24) * (exp(-r * r * 6.) * 1.55 + exp(-r * r * 2.2) * .16) * smoothstep(1., .7, r) * vA, 1.); }' }), -9); }

  // paper lanterns they let go
  { const n = 34, g = new THREE.BufferGeometry(), p = [], s = []; for (let i = 0; i < n; i++) { const a = (Math.random() < 0.5 ? 0 : Math.PI) + (Math.random() - 0.5) * 1.5, r = 26 + Math.random() * 60; p.push(Math.sin(a) * r, 0, -Math.cos(a) * r); s.push(Math.random(), Math.random()); } g.setAttribute('position', attr(p, 3)); g.setAttribute('aS', attr(s, 2));
    pts(g, new THREE.ShaderMaterial({ ...add, blending: THREE.NormalBlending, vertexShader: `attribute vec2 aS; uniform float uT, uH; varying float vA, vF; void main() { float t = fract(aS.x + uT * (.0032 + .0016 * aS.y)); vec3 p_ = position; p_.y = mix(74., 13., t) * (.8 + .4 * aS.y); p_.xz += vec2(sin(uT * .11 + aS.x * 40.), cos(uT * .09 + aS.y * 40.)) * 1.6; float far = length(p_); ${FAR} gl_PointSize = max(3., uH * 1.15 / far); vF = aS.y; vA = smoothstep(0., .12, t) * smoothstep(1., .80, t) * (.86 + .14 * sin(uT * 2.3 + aS.x * 90.)); }`,
      fragmentShader: `varying float vA, vF; void main() { vec2 q = gl_PointCoord * 2. - 1.; float w = .40 * (1. - .22 * smoothstep(-.1, .55, -q.y)) , body = smoothstep(w, w - .10, abs(q.x)) * smoothstep(.52, .44, abs(q.y)), mouth = exp(-dot((q - vec2(0., -.42)) * vec2(2.4, 3.), (q - vec2(0., -.42)) * vec2(2.4, 3.)) * 2.4), halo = exp(-dot(q, q) * 3.4) * .30 * smoothstep(1., .6, length(q)); vec3 c = mix(vec3(.78, .26, .07), vec3(1.25, .74, .30), mouth); float a = max(body * .95, halo); gl_FragColor = vec4(mix(vec3(1., .46, .15), c, body), a * vA); }` }), -8); }

  // their geese, flying on their backs as far as we can tell
  const n = 13, gg = new THREE.BufferGeometry(); gg.setAttribute('position', attr(Array.from({ length: n * 3 }, () => 0), 3)); gg.setAttribute('aS', attr(Array.from({ length: n }, () => Math.random()), 1)); gg.setAttribute('aI', attr(Array.from({ length: n }, (_, i) => i), 1));
  const flock = pts(gg, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, fog: false, uniforms: { ...S, uFrom: { value: new V3() }, uDir: { value: new V3(1, 0, 0) }, uSide: { value: new V3() }, uGo: { value: 0 } },
    vertexShader: `attribute float aS, aI; uniform float uT, uH, uGo; uniform vec3 uFrom, uDir, uSide; varying float vW, vA; varying vec2 vR; void main() { float row = ceil(aI * .5), sg = mod(aI, 2.) * 2. - 1.; vec3 p_ = uFrom + uDir * (uGo - row * 1.35 + sin(uT * .5 + aS * 20.) * .18) + uSide * sg * row * 1.05 + vec3(0., sin(uT * .8 + aS * 30.) * .16, 0.); vW = sin(uT * 7.4 - row * .7 + aS); float far = length(p_); vec4 a = projectionMatrix * vec4(mat3(viewMatrix) * p_, 1.), b = projectionMatrix * vec4(mat3(viewMatrix) * (p_ + uDir), 1.); vR = normalize(b.xy / b.w - a.xy / a.w + 1e-5); ${FAR} gl_PointSize = uH * 1.9 / far; vA = smoothstep(0., 9., uGo) * smoothstep(90., 78., uGo); }`,
    fragmentShader: `varying float vW, vA; varying vec2 vR; void main() { vec2 q = gl_PointCoord * 2. - 1.; q.y = -q.y; vec2 f = vec2(dot(q, vR), dot(q, vec2(-vR.y, vR.x))); float x = abs(f.y), wing = smoothstep(.13 * (1. - x) + .02, .0, abs(f.x + .30 * x * x - .06 + .10 * vW * x)) * smoothstep(.86 - .12 * abs(vW), .80 - .12 * abs(vW), x), body = smoothstep(.085, .03, length(vec2(max(0., abs(f.x - .08) - .34), f.y))); float a = max(wing, body); if (a < .02) discard; gl_FragColor = vec4(mix(vec3(.030, .036, .070), vec3(.30, .38, .58), .40 * wing), a * vA * .9); }` }), -7); flock.visible = false;
  let wait = 14, wish = 7; const G = flock.material.uniforms, F = S.uFall;
  return { dome, flock, uniforms: S,
    /** a falling star, always somewhere the earth is not */
    fall() { const back = Math.random() < 0.3 ? Math.PI : 0, at = (az, el) => new V3(Math.sin(az + back) * Math.cos(el), Math.sin(el), -Math.cos(az + back) * Math.cos(el)), a = (Math.random() - 0.5) * 0.7, s = Math.random() < 0.5 ? 1 : -1; S.uA.value.copy(at(a, 0.46 + Math.random() * 0.06)); S.uB.value.copy(at(a + s * (0.24 + Math.random() * 0.2), 0.25 + Math.random() * 0.08)); F.value = 0; },
    geese() { const a = Math.random() < 0.5 ? 1 : -1, w = 0.35 + Math.random() * 0.5; G.uDir.value.set(a, 0, -w * (Math.random() < 0.5 ? 1 : -1)).normalize(); G.uSide.value.set(-G.uDir.value.z, 0, G.uDir.value.x); G.uFrom.value.copy(G.uDir.value).multiplyScalar(-44).add(new V3(0, 27 + Math.random() * 12, Math.random() < 0.6 ? -26 : 16)); G.uGo.value = 0; flock.visible = true; },
    update(dt, height) { S.uH.value = height; if (F.value >= 0) { if ((F.value += dt / 0.85) > 1) { F.value = -1; wish = 9 + Math.random() * 26; } } else if ((wish -= dt) < 0) this.fall(); if (flock.visible) { if ((G.uGo.value += dt * 2.3) > 90) { flock.visible = false; wait = 20 + Math.random() * 40; } } else if ((wait -= dt) < 0) this.geese(); } };
}
