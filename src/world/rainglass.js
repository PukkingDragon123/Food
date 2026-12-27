import * as THREE from 'three';

/**
 * Procedural rain-on-glass maps (tileable), re-rendered every frame:
 *  - normal map: lens normals of beads, running drops and their wet trails
 *  - roughness map: condensation fog that running drops wipe clear
 * Feeds a MeshPhysicalMaterial with transmission so the real scene refracts through.
 */
const frag = /* glsl */`
precision highp float;
varying vec2 vUv;
uniform float uTime;
uniform float uRain;   // 0..1 intensity
uniform int uMode;     // 0 normal, 1 roughness

float h11(float p) { p = fract(p * .1031); p *= p + 33.33; p *= p + p; return fract(p); }
vec3 h32(vec2 p) { vec3 q = fract(vec3(p.xyx) * vec3(.1031, .1030, .0973)); q += dot(q, q.yxz + 33.33); return fract((q.xxy + q.yzz) * q.zyx); }

// static beads at one scale: returns (dh/dx, dh/dy, height)
vec3 beads(vec2 uv, float cells, float t, float seed) {
  vec2 g = uv * cells;
  vec3 acc = vec3(0.);
  vec2 id0 = floor(g);
  for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) {
    vec2 id = id0 + vec2(i, j);
    vec2 wid = mod(id, cells);               // tileable
    vec3 n = h32(wid + seed);
    vec2 c = id + 0.15 + n.xy * 0.7;
    float life = fract(t * (0.03 + n.z * 0.05) + n.x * 7.0);
    float grow = smoothstep(0.0, 0.2, life) * (1.0 - smoothstep(0.8, 1.0, life));
    float r = (0.18 + 0.3 * n.z * n.z) * grow;
    if (n.y < 0.25) r = 0.0; // empty cells
    vec2 d = (g - c) * vec2(1.0, 0.85); // slightly sagging
    float q = dot(d, d) / max(r * r, 1e-5);
    if (q < 1.0) {
      float hgt = sqrt(1.0 - q) * r;
      vec2 grad = -d / max(sqrt(1.0 - q) * r, 1e-3) * 0.9;
      acc = mix(acc, vec3(grad, hgt), step(acc.z, hgt));
    }
  }
  return acc;
}

// running drops in columns: returns (gx, gy, drop mask, trail mask)
vec4 runners(vec2 uv, float t) {
  const float COLS = 14.0;
  float cx = floor(uv.x * COLS);
  float wid = mod(cx, COLS);
  vec4 res = vec4(0.);
  for (int k = 0; k < 2; k++) {
    float s = h11(wid * 13.7 + float(k) * 91.3);
    float s2 = h11(wid * 3.1 + float(k) * 17.9);
    float isOn = step(0.35 - uRain * 0.3, s2);
    float speed = 0.05 + 0.12 * s;
    // stick-slip descent
    float tt = t * speed + s * 10.0;
    float y = 1.0 - fract(tt + 0.08 * sin(tt * 6.2831 * 3.0 + s * 20.0));
    float lx = fract(uv.x * COLS);
    float wob = 0.18 * sin(uv.y * 28.0 + s * 40.0) * (0.4 + 0.6 * s2);
    float x0 = 0.5 + (s - 0.5) * 0.4 + wob;
    vec2 d = vec2((lx - x0) / COLS, uv.y - y);
    d.y = d.y - floor(d.y + 0.5); // wrap vertically (tileable)
    float rad = 0.0085 + 0.006 * s2;
    vec2 e = d / vec2(rad, rad * 1.35);
    float q = dot(e, e);
    if (q < 1.0 && isOn > 0.5) {
      float hgt = sqrt(1.0 - q);
      vec2 grad = -e / max(hgt, 0.05) * 0.8;
      if (hgt > res.z) res.xyz = vec3(grad, hgt);
    }
    // trail above the head (drop travels downward, trail is at larger y? uv.y up means above)
    float above = d.y; // positive = above head
    if (above > 0.0 && above < 0.45 && isOn > 0.5) {
      float tw = rad * 0.55 * (1.0 - above / 0.45);
      float tr = smoothstep(tw, tw * 0.3, abs(d.x)) * (1.0 - above / 0.45);
      res.w = max(res.w, tr);
      // tiny left-behind droplets along the trail
      float seg = fract(above * 60.0 + s * 3.0);
      float bead = smoothstep(0.35, 0.0, length(vec2(d.x / (rad * 0.4), (seg - 0.5) * 1.6))) * step(0.55, h11(floor(above * 60.0) + s * 77.0));
      if (bead > 0.0 && bead * 0.5 > res.z) res.xyz = vec3(-d.x / rad * 2.0, (0.5 - seg), bead * 0.5);
    }
  }
  return res;
}

void main() {
  vec2 uv = vUv;
  float t = uTime;
  vec3 b1 = beads(uv, 46.0, t, 1.0);
  vec3 b2 = beads(uv, 23.0, t * 0.8, 7.0);
  vec3 b3 = beads(uv + 0.37, 90.0, t * 1.3, 13.0);
  vec4 rn = runners(uv, t);
  vec3 bd = b1;
  if (b2.z > bd.z) bd = b2;
  if (b3.z * 0.6 > bd.z) bd = vec3(b3.xy, b3.z * 0.6);
  // trails wipe away beads and fog
  float wipe = rn.w;
  bd *= (1.0 - wipe);
  vec2 g = bd.xy * step(0.001, bd.z);
  float drop = step(0.001, bd.z);
  if (rn.z > 0.0) { g = rn.xy; drop = 1.0; }
  if (uMode == 0) {
    vec3 n = normalize(vec3(g * 0.9, 1.0));
    gl_FragColor = vec4(n * 0.5 + 0.5, 1.0);
  } else {
    float fog = 0.32 * uRain + 0.08;
    float r = mix(fog, 0.02, max(drop, wipe * 0.85));
    gl_FragColor = vec4(r, r, r, 1.0);
  }
}`;

export class RainMaps {
  constructor(renderer, size = 1024) {
    this.renderer = renderer;
    const opt = { type: THREE.UnsignedByteType, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: true, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping };
    this.normal = new THREE.WebGLRenderTarget(size, size, opt);
    this.rough = new THREE.WebGLRenderTarget(size / 2, size / 2, opt);
    for (const rt of [this.normal, this.rough]) { rt.texture.wrapS = rt.texture.wrapT = THREE.RepeatWrapping; }
    this.mat = new THREE.ShaderMaterial({
      vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }',
      fragmentShader: frag,
      uniforms: { uTime: { value: 0 }, uRain: { value: 0.8 }, uMode: { value: 0 } },
      depthTest: false, depthWrite: false,
    });
    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.mat);
    this.scene = new THREE.Scene(); this.scene.add(this.quad);
    this.cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    this.acc = 0;
  }
  update(dt, rain = 0.8) {
    this.mat.uniforms.uTime.value += dt;
    this.mat.uniforms.uRain.value = rain;
    this.acc += dt;
    if (this.acc < 1 / 30 || (rain < 0.002 && this.dry)) return;   // 30 Hz is plenty, and a dry pane is drawn once
    this.dry = rain < 0.002;
    this.acc = 0;
    const r = this.renderer;
    const prev = r.getRenderTarget();
    this.mat.uniforms.uMode.value = 0; r.setRenderTarget(this.normal); r.render(this.scene, this.cam);
    this.mat.uniforms.uMode.value = 1; r.setRenderTarget(this.rough); r.render(this.scene, this.cam);
    r.setRenderTarget(prev);
  }
  material() {
    return new THREE.MeshPhysicalMaterial({
      color: 0xffffff, metalness: 0, roughness: 1, transmission: 1, thickness: 0.02, ior: 1.33,
      normalMap: this.normal.texture, normalScale: new THREE.Vector2(1.4, 1.4),
      roughnessMap: this.rough.texture, specularIntensity: 1, envMapIntensity: 0.6,
      attenuationColor: new THREE.Color(0xe8f0f0), attenuationDistance: 2.5,
    });
  }
}
