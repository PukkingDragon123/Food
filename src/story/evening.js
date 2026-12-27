import * as THREE from 'three';
import { B } from '../core/assets.js';

const lerp = THREE.MathUtils.lerp;

/** Every light in the flat between a wet blue evening (0) and the sunny kitchen it normally is (1). */
export class Weather {
  constructor(apt) {
    this.apt = apt; const s = apt.scene, L = (o, i, c) => ({ o, i: o.intensity, c: o.color.clone(), wi: i, wc: new THREE.Color(c) });
    this.lights = [L(apt.sun, 0.10, 0x8fa6d8), L(apt.windowKey, 9, 0x9db8ea), L(apt.balconyLight, 2.6, 0x7f9fdc), L(apt.kitchenWinLight, 1.9, 0x7f9cd8), L(apt.hemi, 0.34, 0x7a90d4)];
    this.bg = s.backgroundIntensity; this.env = s.environmentIntensity; this.shafts = s.userData.shafts; this.out = rainyStreet(); s.add(this.out); this.set(0);
  }
  set(k) {
    const { apt } = this, s = apt.scene, e = k * k * (3 - 2 * k); this.k = k;
    if (!this.iced) { this.iced = []; s.traverse((o) => { const m = o.isMesh && o.material; if (m && m.emissiveMap && m.emissiveMap === m.map && m.emissiveIntensity === 0.16) this.iced.push(m); }); }
    for (const m of this.iced) m.emissiveIntensity = lerp(0.015, 0.16, e);      // the fridge magnets go dark with the room
    for (const l of this.lights) { l.o.intensity = lerp(l.wi, l.i, e); l.o.color.lerpColors(l.wc, l.c, e); }
    s.backgroundIntensity = lerp(0.34, this.bg, e); s.backgroundBlurriness = (1 - e) * 0.22; s.environmentIntensity = lerp(0.24, this.env, e);
    const [beams, power] = this.shafts || [[], 0]; apt.engine.shafts?.set(e > 0.02 ? beams : [], power * e); this.out.visible = k < 0.02; if (apt.motes) apt.motes.points.visible = k > 0.7; apt.rain = 1 - Math.min(1, k * 1.5);
  }
}

/** What the balcony looks out on that evening: wet blue haze, trees, a few lit windows, and rain coming down in strings. */
function rainyStreet() {
  const g = new THREE.Group(), c = document.createElement('canvas'); c.width = 1024; c.height = 512; const x = c.getContext('2d'), sky = x.createLinearGradient(0, 0, 0, 512); sky.addColorStop(0, '#5d7196'); sky.addColorStop(0.5, '#8d9fbd'); sky.addColorStop(1, '#4d5f80'); x.fillStyle = sky; x.fillRect(0, 0, 1024, 512);
  let n = 9; const r = () => ((n = (n * 16807) % 2147483647) - 1) / 2147483646;
  for (const [base, col, blur, k] of [[300, '#6f83a3', 9, 40], [345, '#4c607c', 7, 52], [400, '#33455c', 5, 66]]) {      // three banks of trees, the far ones already half gone in the haze
    x.filter = `blur(${blur}px)`; x.fillStyle = col; for (let i = 0; i < 46; i++) { x.beginPath(); x.ellipse(i * 23 + r() * 20, base + r() * 26, k * (0.5 + r() * 0.6), k * (0.6 + r() * 0.7), r(), 0, 7); x.fill(); } x.fillRect(0, base + 20, 1024, 400);
  }
  x.filter = 'blur(2.5px)'; for (let i = 0; i < 15; i++) { const px = 40 + r() * 940, py = 300 + r() * 70, w = 9 + r() * 9; x.fillStyle = `rgba(255, ${190 + r() * 40 | 0}, ${110 + r() * 60 | 0}, .95)`; x.fillRect(px, py, w, w * 1.25); if (r() < 0.6) x.fillRect(px + w * 1.35, py, w, w * 1.25); } x.filter = 'none';
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; const far = new THREE.Mesh(new THREE.PlaneGeometry(13, 6.5), new THREE.MeshBasicMaterial({ map: t, color: new THREE.Color(0.62, 0.66, 0.74), fog: false })); far.position.copy(B(10.6, 1.7, 1.75)); far.rotation.y = -Math.PI / 2; g.add(far);
  const N = 520, d = new Float32Array(N * 4), geo = new THREE.InstancedBufferGeometry().copy(new THREE.PlaneGeometry(0.0022, 0.17)); for (let i = 0; i < N; i++) d.set([7.45 + r() * 2.4, -0.4 + r() * 4.4, r(), 0.7 + r() * 0.6], i * 4); geo.setAttribute('aDrop', new THREE.InstancedBufferAttribute(d, 4)); geo.instanceCount = N;
  const rain = new THREE.Mesh(geo, new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: { uT: { value: 0 } }, vertexShader: 'uniform float uT; attribute vec4 aDrop; varying float a; void main() { float f = fract(aDrop.z + uT * 1.5 * aDrop.w); vec3 p = vec3(aDrop.x + position.y * .03, 3.0 - f * 3.6 + position.y * aDrop.w, -aDrop.y + position.x); a = uv.y; gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.); }', fragmentShader: 'varying float a; void main() { if (a < .04) discard; gl_FragColor = vec4(mix(vec3(.20, .26, .38), vec3(.52, .60, .74), a), 1.); }' }));
  rain.frustumCulled = false; rain.onBeforeRender = () => { rain.material.uniforms.uT.value = performance.now() / 1000; }; g.add(rain); g.userData.free = () => { t.dispose(); far.geometry.dispose(); far.material.dispose(); geo.dispose(); rain.material.dispose(); }; return g;
}
