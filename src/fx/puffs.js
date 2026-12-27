import * as THREE from 'three';

/** What hangs in the air. a: densest opacity, size/life: ranges, grow: how far it spreads, up: buoyancy, drag, wisp: 0 powder .. 1 vapour. */
const KIND = {
  flour: { lit: [1.02, 0.97, 0.88], shade: [0.62, 0.56, 0.60], a: 0.5, size: [0.010, 0.026], life: [1.1, 2.8], grow: 2.4, up: -0.012, drag: 3.2, kick: 0.09, wisp: 0.25 },
  cocoa: { lit: [0.44, 0.25, 0.15], shade: [0.22, 0.12, 0.10], a: 0.5, size: [0.010, 0.022], life: [1.0, 2.4], grow: 2.2, up: -0.014, drag: 3.4, kick: 0.08, wisp: 0.25 },
  steam: { lit: [1.0, 0.97, 0.92], shade: [0.72, 0.70, 0.78], a: 0.36, size: [0.012, 0.026], life: [1.5, 3.0], grow: 3.6, up: 0.075, drag: 0.9, kick: 0.02, wisp: 1 },
  smoke: { lit: [0.46, 0.42, 0.42], shade: [0.16, 0.14, 0.18], a: 0.55, size: [0.028, 0.06], life: [1.8, 3.6], grow: 3.4, up: 0.13, drag: 0.8, kick: 0.05, wisp: 0.7 },
};
const N = 260;
const rnd = (a, b) => a + Math.random() * (b - a);

/**
 * Powder, steam and smoke. Every puff is a small volume seen from the front: warped noise gives it its body, the sun side
 * is warm and the far side falls to violet, and it tears into wisps as it thins. No sprites, so no two are alike.
 */
export class Puffs {
  constructor(scene, sunDir = new THREE.Vector3(0.8, 0.45, 0.4)) {
    const quad = new THREE.PlaneGeometry(1, 1), g = this.geo = new THREE.InstancedBufferGeometry();
    g.index = quad.index; g.setAttribute('position', quad.attributes.position);
    const A = (n) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(N * n), n); a.setUsage(THREE.DynamicDrawUsage); return a; };
    g.setAttribute('iPos', this.aPos = A(4));       // xyz, size
    g.setAttribute('iDat', this.aDat = A(4));       // alpha, age 0..1, seed, wisp
    g.setAttribute('iLit', this.aLit = A(3)); g.setAttribute('iShade', this.aShade = A(3));
    this.mat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, premultipliedAlpha: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
      uniforms: { uSun: { value: sunDir.clone().normalize() } },
      vertexShader: /* glsl */`
        attribute vec4 iPos, iDat; attribute vec3 iLit, iShade; uniform vec3 uSun;
        varying vec2 vP; varying vec4 vD; varying vec3 vLit, vShade, vS;
        void main() {
          vP = position.xy * 2.; vD = iDat; vLit = iLit; vShade = iShade;
          float a = iDat.z * 6.283 + iDat.y * (iDat.z - .5) * 1.6, c = cos(a), s = sin(a);
          vS = normalize((viewMatrix * vec4(uSun, 0.)).xyz); vS.xy = mat2(c, -s, s, c) * vS.xy;     // sun in the puff's own frame
          vec4 mv = viewMatrix * vec4(iPos.xyz, 1.);
          mv.xy += mat2(c, s, -s, c) * position.xy * iPos.w * 2.;
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: /* glsl */`
        varying vec2 vP; varying vec4 vD; varying vec3 vLit, vShade, vS;
        float h(vec3 p) { p = fract(p * vec3(.1031, .1030, .0973)); p += dot(p, p.yxz + 33.33); return fract((p.x + p.y) * p.z); }
        float vn(vec3 x) { vec3 i = floor(x), f = fract(x); f = f * f * (3. - 2. * f);
          return mix(mix(mix(h(i), h(i + vec3(1,0,0)), f.x), mix(h(i + vec3(0,1,0)), h(i + vec3(1,1,0)), f.x), f.y),
                     mix(mix(h(i + vec3(0,0,1)), h(i + vec3(1,0,1)), f.x), mix(h(i + vec3(0,1,1)), h(i + vec3(1,1,1)), f.x), f.y), f.z); }
        float fb(vec3 p) { return vn(p) * .55 + vn(p * 2.1 + 7.) * .28 + vn(p * 4.3 + 3.) * .17; }
        float body(vec2 p) {
          vec3 q = vec3(p * mix(2.1, 1.5, vD.w) + vD.z * 41., vD.y * mix(.8, 1.9, vD.w) + vD.z * 9.);
          vec2 w = vec2(fb(q), fb(q + 5.2)) - .5;
          float n = fb(q + vec3(w * mix(1.6, 3.4, vD.w), 0.)), r = length(p + w * .5);
          return clamp((1. - r * r) * 1.5, 0., 1.) * smoothstep(mix(.18, .36, vD.w) + vD.y * .3, .78, n + (1. - r) * .32);
        }
        void main() {
          float d = body(vP); if (d < .004) discard;
          float thick = d - body(vP + vS.xy * .22);                    // less stuff toward the sun: this face is lit
          float l = clamp(.55 + thick * 1.7 + vS.z * .12, 0., 1.);
          float a = d * vD.x;
          gl_FragColor = vec4(mix(vShade, vLit, l) * a, a);
        }`,
    });
    this.mesh = new THREE.Mesh(g, this.mat);
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 6; g.instanceCount = 0;
    scene.add(this.mesh);
    this.list = [];
  }

  /** n puffs of a kind at p (world), scattered over `spread` metres; o: {vel:Vector3, scale, a} */
  spawn(kind, p, n = 1, spread = 0.02, o = {}) {
    const K = KIND[kind];
    for (let i = 0; i < n; i++) {
      if (this.list.length >= N) this.list.shift();
      const th = Math.random() * 6.283, r = Math.sqrt(Math.random()) * spread / 2, max = rnd(...K.life);
      const v = new THREE.Vector3(Math.cos(th), 0, Math.sin(th)).multiplyScalar(K.kick * Math.random() * (0.4 + spread * 12)).setY(Math.max(0, K.up) * 0.6 + K.kick * Math.random() * 0.7);
      if (o.vel) v.add(o.vel);
      this.list.push({ K, p: new THREE.Vector3(p.x + Math.cos(th) * r, p.y + Math.random() * 0.006, p.z + Math.sin(th) * r), v, t: 0, max, s: rnd(...K.size) * (o.scale ?? 1), seed: Math.random(), a: K.a * (o.a ?? 1) * rnd(0.6, 1) });
    }
  }

  update(dt) {
    const L = this.list;
    if (!L.length && !this.geo.instanceCount) return;
    for (let i = L.length - 1; i >= 0; i--) if ((L[i].t += dt) >= L[i].max) L.splice(i, 1);
    L.forEach((c, i) => {
      const K = c.K, k = c.t / c.max;
      c.v.multiplyScalar(Math.exp(-dt * K.drag)); c.v.y += K.up * dt * (K.up > 0 ? 1.4 : 1);
      c.v.x += Math.sin(c.t * 2.3 + c.seed * 20) * dt * 0.02 * (1 + K.wisp); c.v.z += Math.cos(c.t * 1.9 + c.seed * 31) * dt * 0.02 * (1 + K.wisp);
      c.p.addScaledVector(c.v, dt);
      this.aPos.setXYZW(i, c.p.x, c.p.y, c.p.z, c.s * (1 + (K.grow - 1) * (1 - (1 - k) ** 2)));
      this.aDat.setXYZW(i, c.a * Math.min(1, c.t / 0.12) * (1 - k) ** 1.3, k, c.seed, K.wisp);
      this.aLit.setXYZ(i, ...K.lit); this.aShade.setXYZ(i, ...K.shade);
    });
    this.geo.instanceCount = L.length;
    for (const a of [this.aPos, this.aDat, this.aLit, this.aShade]) a.needsUpdate = true;
  }
  dispose() { this.mesh?.removeFromParent(); this.geo.dispose(); this.mat.dispose(); }
}
