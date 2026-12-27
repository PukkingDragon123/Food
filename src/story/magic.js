import * as THREE from 'three';

/** A candle flame: a leaf of light that always faces you, blue at the wick, never the same twice. */
export function makeFlame(h = 0.034) {
  const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, uniforms: { uT: { value: 0 }, uK: { value: 0 }, uGold: { value: 0 } },
    vertexShader: `uniform float uT, uK; varying vec2 v; void main() { v = uv; vec4 c = modelViewMatrix * vec4(0., 0., 0., 1.); float s = .92 + .08 * sin(uT * 9.) * sin(uT * 5.3); vec3 up = normalize((viewMatrix * vec4(0., 1., 0., 0.)).xyz); vec2 side = normalize(vec2(up.y, -up.x) + 1e-4); float t = uv.y; vec2 q = side * (position.x * uK + sin(uT * 7. + t * 3.) * .0016 * t * t + sin(uT * 2.3) * .0012 * t * t); c.xyz += up * position.y * s * uK; c.xy += q; gl_Position = projectionMatrix * c; }`,
    fragmentShader: `uniform float uT, uK, uGold; varying vec2 v; void main() { float y = v.y, w = .5 * pow(max(0., y * 1.06), .55) * pow(max(0., 1. - y), .62) * 1.22, x = abs(v.x - .5); float e = 1. - smoothstep(w * .55, w * 1.02 + .012, x), core = 1. - smoothstep(0., w * .75, x); vec3 c = mix(vec3(1., .42, .07), vec3(1., .80, .38), core * (1. - y * .5)); c = mix(vec3(.10, .22, .9), c, smoothstep(.02, .24, y)); float dark = 1. - .55 * (1. - smoothstep(.05, .22, length(vec2((v.x - .5) * 3.2, y - .13)))); c = mix(c, vec3(1., .62, .75), uGold * .4); gl_FragColor = vec4(c * e * dark * 2.7 * uK, 1.); }` });
  const g = new THREE.PlaneGeometry(h * 0.62, h, 1, 14); g.translate(0, h / 2, 0); const q = new THREE.Mesh(g, m); q.frustumCulled = false; q.renderOrder = 12; q.userData.u = m.uniforms; return q;
}

/** Hot sugar in the air: sparks that wind up around you. Hangs from the camera or stands in the room. */
export function makeSparks(n = 340, r = 0.5, h = 1.1) {
  const g = new THREE.BufferGeometry(), a = new Float32Array(n * 4); for (let i = 0; i < n; i++) a.set([Math.random() * 6.283, Math.random(), Math.random(), Math.random()], i * 4); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3)); g.setAttribute('aS', new THREE.BufferAttribute(a, 4));
  const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uT: { value: 0 }, uK: { value: 0 }, uR: { value: r }, uH: { value: h }, uPx: { value: 900 } },
    vertexShader: `uniform float uT, uK, uR, uH, uPx; attribute vec4 aS; varying float vA; varying float vC; void main() { float f = fract(aS.y + uT * (.16 + .2 * aS.z)), a = aS.x + uT * (1.3 + aS.w) + f * 5.; float rr = uR * (.35 + .75 * aS.z) * (1. - .35 * f); vec3 p = vec3(cos(a) * rr, (f - .5) * uH, sin(a) * rr); p += .03 * vec3(sin(uT * 3. + aS.x * 9.), sin(uT * 2. + aS.y * 9.), cos(uT * 2.6 + aS.z * 9.)); vec4 c = modelViewMatrix * vec4(p, 1.); vA = step(aS.w, uK) * sin(f * 3.1416) * (.45 + .55 * sin(uT * (9. + 9. * aS.z) + aS.x * 7.)); vC = aS.z; gl_Position = projectionMatrix * c; gl_PointSize = uPx * (.0035 + .006 * aS.w * aS.w) / max(.12, -c.z); }`,
    fragmentShader: `varying float vA, vC; void main() { vec2 q = gl_PointCoord - .5; float d = length(q), k = smoothstep(.5, .0, d); k = k * k * k + .35 * smoothstep(.10, .0, min(abs(q.x), abs(q.y)) * 3.) * smoothstep(.5, .1, d); if (vA * k < .004) discard; gl_FragColor = vec4(mix(vec3(1., .62, .22), vec3(1., .88, .62), vC) * k * vA * 2.2, 1.); }` });
  const p = new THREE.Points(g, m); p.frustumCulled = false; p.renderOrder = 40; p.userData.u = m.uniforms; return p;
}
