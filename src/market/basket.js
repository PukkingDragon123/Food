import * as THREE from 'three';
import { loadGLTF } from '../core/assets.js';
const V3 = THREE.Vector3, Q4 = THREE.Quaternion;
/** Your market basket: split bamboo with a spotted cloth in it (tools/blender/build_basket.py). Its handle folds down towards you when you hold it out. */
const HASH = 'float hb_(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); } float nb_(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(hb_(i), hb_(i + vec2(1., 0.)), f.x), mix(hb_(i + vec2(0., 1.)), hb_(i + 1.), f.x), f.y); }';
function bamboo() {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.56, envMapIntensity: 0.7 }); m.defines = { USE_UV: '' };
  m.onBeforeCompile = (sh) => { sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\n' + HASH).replace('#include <color_fragment>', '#include <color_fragment>\n float fib_ = nb_(vUv * vec2(26., 2600.)) * .6 + nb_(vUv * vec2(90., 5200.)) * .4; diffuseColor.rgb *= .80 + .36 * fib_; diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(.70, .56, .42), smoothstep(.74, .92, nb_(vUv * vec2(60., 420.))) * .5);').replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n roughnessFactor += (fib_ - .5) * .22;'); }; m.customProgramCacheKey = () => 'bamboo'; return m;
}
function cloth() {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.94, envMapIntensity: 0.6, side: THREE.DoubleSide }); m.defines = { USE_UV: '' };
  m.onBeforeCompile = (sh) => { sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\n' + HASH).replace('#include <color_fragment>', `#include <color_fragment>
    vec2 g_ = vUv * 52.; g_.x += .5 * mod(floor(g_.y), 2.); vec2 c_ = floor(g_), l_ = fract(g_) - .5 + (vec2(hb_(c_), hb_(c_ + 7.)) - .5) * .20; float d_ = length(l_ * vec2(1., 1.12)) + (nb_(vUv * 900.) - .5) * .10, w_ = fwidth(d_) + .03; float ring_ = smoothstep(.27 + w_, .27 - w_, d_), eye_ = smoothstep(.085 + w_, .085 - w_, d_);   // tied, dyed and untied again: a pale ring with a blue eye
    vec3 blue_ = mix(vec3(.030, .058, .150), vec3(.052, .095, .215), nb_(vUv * vec2(70., 50.))); vec3 k_ = mix(blue_, vec3(.80, .78, .70), ring_ * (1. - .85 * eye_)); vec2 t_ = vUv * 1500.; float far_ = smoothstep(.4, 1.6, fwidth(t_.x)), weave_ = mix(.5 + .5 * sin(t_.x * 3.1416) * sin(t_.y * 3.1416), .5, far_); diffuseColor.rgb *= k_ * (.84 + .32 * weave_);`); }; m.customProgramCacheKey = () => 'shibori'; return m;
}

export class Basket extends THREE.Group {
  async load() {
    const g = await loadGLTF('/assets/models/basket.glb'), B = bamboo(), C = cloth(), all = {};
    g.scene.traverse((o) => { if (o.isMesh) { const n = (o.name + ' ' + (o.parent?.name || '')).match(/Weave|Handle|Cloth/)?.[0]; all[n] = o; } });
    for (const [n, o] of Object.entries(all)) { const m = new THREE.Mesh(o.geometry, n === 'Cloth' ? C : B); o.updateWorldMatrix(true, false); m.applyMatrix4(o.matrixWorld); m.raycast = () => {}; m.receiveShadow = true; if (n === 'Handle') { this.handle = new THREE.Group(); this.handle.position.y = 0.112; this.handle.add(m); this.add(this.handle); } else this.add(m); }
    this.fold = 1; this.handle.rotation.x = 1.36; this.things = []; this.visible = false; return this;
  }

  /** where the next thing comes to lie, in the basket's own space */
  spot() { const i = this.things.length; return new V3([-0.062, 0.064, 0.0, -0.07, 0.07, 0.004][i % 6], 0.040 + 0.030 * Math.floor(i / 3), [-0.012, 0.010, 0.034, 0.028, -0.030, -0.036][i % 6]); }

  /** g is in the world: from now on it is in the basket */
  put(g) { this.attach(g); this.things.push(g); if (this.things.length > 6) this.things.shift().removeFromParent(); }
  empty() { const n = this.things.length; for (const t of this.things.splice(0)) t.removeFromParent(); return n; }

  /** how a thing with this rest rotation stands in it */
  stand(rest, turn = 0) { return this.getWorldQuaternion(new Q4()).multiply(new Q4().setFromAxisAngle(new V3(0, 1, 0), turn)).multiply(rest); }
}
