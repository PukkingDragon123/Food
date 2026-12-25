import * as THREE from 'three';

/** Dust in the light: motes drift through the whole room but only show where a window's beam reaches them. */
export class SunMotes {
  constructor(openings, count = 900) {
    const lo = new THREE.Vector3(0.1, 0.35, -3.1), hi = new THREE.Vector3(6.9, 2.3, -0.1), sz = hi.clone().sub(lo);
    const pos = new Float32Array(count * 3), seed = new Float32Array(count * 2);
    for (let i = 0; i < count; i++) {
      // a third of them live round the table, where you actually look
      const near = i % 3 === 0;
      pos[i * 3] = near ? 0.6 + Math.random() * 2.0 : lo.x + Math.random() * sz.x;
      pos[i * 3 + 1] = near ? 0.74 + Math.random() * 1.0 : lo.y + Math.random() * sz.y;
      pos[i * 3 + 2] = near ? -2.6 + Math.random() * 2.0 : lo.z + Math.random() * sz.z;
      seed[i * 2] = Math.random(); seed[i * 2 + 1] = Math.random();
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('aSeed', new THREE.BufferAttribute(seed, 2));
    const o = openings, V4 = (x) => new THREE.Vector4(x.across[0], x.across[1], x.y[0], x.y[1]);
    this.mat = new THREE.ShaderMaterial({
      uniforms: { uTime: { value: 0 }, uPx: { value: 1 }, uDir: { value: o.map((x) => x.dir) }, uRect: { value: o.map(V4) }, uPlane: { value: o.map((x) => new THREE.Vector2(x.axis === 'x' ? 0 : 1, x.at)) }, uCol: { value: o.map((x) => x.color) } },
      vertexShader: /* glsl */`
        attribute vec2 aSeed; uniform float uTime, uPx; uniform vec3 uDir[2]; uniform vec4 uRect[2]; uniform vec2 uPlane[2]; uniform vec3 uCol[2];
        varying vec3 vC;
        float open(int i, vec3 p) {
          bool ax = uPlane[i].x < .5; float k = (uPlane[i].y - (ax ? p.x : p.z)) / (ax ? uDir[i].x : uDir[i].z);
          if (k < 0.) return 0.; vec3 q = p + uDir[i] * k; float a = ax ? q.z : q.x;
          return step(uRect[i].x, a) * step(a, uRect[i].y) * step(uRect[i].z, q.y) * step(q.y, uRect[i].w);
        }
        void main() {
          float t = uTime * (.25 + aSeed.x * .5);
          vec3 p = position + vec3(sin(t * .41 + aSeed.x * 40.), sin(t * .29 + aSeed.y * 17.) * .7, cos(t * .33 + aSeed.x * 29.)) * .055;
          vec4 mv = viewMatrix * vec4(p, 1.); gl_Position = projectionMatrix * mv;
          // a flake turns as it falls: it flashes when its face meets the sun
          float flash = pow(.5 + .5 * sin(uTime * (.7 + aSeed.y * 1.9) + aSeed.x * 60.), 3.);
          vec3 l = uCol[0] * open(0, p) + uCol[1] * open(1, p);
          float z = max(.12, -mv.z);
          vC = l * (.12 + .88 * flash) * smoothstep(.1, .35, z) * (.35 + .65 * aSeed.y);
          gl_PointSize = uPx * (1.1 + 2.6 * aSeed.x * aSeed.x) / pow(z, .75);
        }`,
      fragmentShader: /* glsl */`varying vec3 vC; void main() { vec2 d = gl_PointCoord - .5; float a = exp(-dot(d, d) * 15.); if (a * vC.r < .004) discard; gl_FragColor = vec4(vC * a * 1.5, a); }`,
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    });
    this.points = new THREE.Points(g, this.mat); this.points.frustumCulled = false; this.points.renderOrder = 20;
  }
  update(dt, engine) { this.mat.uniforms.uTime.value += dt; this.mat.uniforms.uPx.value = engine.renderer.domElement.height / 720 * 1.9; }
}
