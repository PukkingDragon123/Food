import * as THREE from 'three';
import { B } from '../core/assets.js';
import { U } from './street.js';
import { Bees } from './bees.js';

/**
 * What lives on the three back walls (tools/blender/market_walls.py): honey that drips into its pots with bees all over it,
 * flour hanging in the light of Usu's moon, and small lights in Saru's jungle.
 */
const V3 = THREE.Vector3, M = new THREE.Matrix4(), Q = new THREE.Quaternion(), S = new V3(), P = new V3(), rand = (a, b) => a + Math.random() * (b - a);

export class Walls {
  constructor(street, keepers, audio) { this.street = street; this.keepers = keepers; this.audio = audio; this.t = 0; this.hiveAt = B(3.1, 5.0, 1.5); }
  async load() {
    const S = this.street.scene, w = this.street.walls; let X = {}; w.traverse((o) => { if (o.userData.cells) X = o.userData; }); const three = (l, n) => Array.from({ length: Math.floor(l.length / n) }, (_, i) => l.slice(i * n, i * n + n));
    const js = ([x, y, z]) => [x, z, -y], cells = three(X.cells, 3).map(js), rims = [3.40, 3.66, 3.97, 4.30, 5.72, 6.06, 6.36, 6.64].map((y, i) => { const k = [1, 0.8, 1.2, 0.9, 0.85, 1.25, 0.9, 1.05][i]; return js([3.72 + (i % 2) * 0.03 - 0.060 * k, y, 0.672 + 0.168 * k]); });
    const sweet = this.street.goods.get('honey'), jars = []; if (sweet) { const b = new THREE.Box3().setFromObject(sweet), c = b.getCenter(new V3()); jars.push([c.x, b.max.y, c.z]); }
    this.bees = await new Bees(S, { cells, rims, jars, keeper: this.keepers.bear, room: [B(1.35, 6.7, 1.0), B(3.60, 3.35, 2.25)] }).load(); this.bees.onvisit = () => { this.audio.play('bee', { vol: 0.16, rate: 1.1, verb: false }); this.onguest?.(); };
    this._drips(three(X.drips, 4)); S.add(this._air(150, B(-3.6, 4.5, 0.5), B(-2.2, 1.3, 2.3), 0), this._air(46, B(-3.75, 10.6, 0.55), B(-2.2, 7.4, 2.35), 1)); return this;
  }

  _drips(list) {
    const g = this.bees.geo, m = new THREE.MeshStandardMaterial({ color: 0xe07a10, emissive: 0x8a3400, emissiveIntensity: 0.9, roughness: 0.2, metalness: 0, envMapIntensity: 1 }), make = (n) => { const o = new THREE.InstancedMesh(g[n], m, list.length); o.frustumCulled = false; o.raycast = () => {}; this.street.scene.add(o); return o; };
    this.drop = make('Drop'); this.thread = make('Thread'); this.falls = list.map(([x, y, z, end]) => ({ at: B(x, y, z + 0.006), end, T: rand(5, 13), t: rand(0, 10), k: rand(0.8, 1.25) }));
  }
  /** it gathers, it lets go, it is in no hurry even then */
  _drip(dt) {
    this.falls.forEach((f, i) => {
      f.t += dt; const grow = Math.min(1, f.t / f.T), L = 0.021 * f.k; let y = 0, s = grow * grow, tail = 0.0, w = 0.0026 * f.k;
      if (f.t > f.T) { const a = f.t - f.T; y = 0.05 * a + 1.5 * a * a * Math.min(1, a * 2.2); s = 1; tail = Math.min(0.20, y); w *= 1 - 0.55 * Math.min(1, y / 0.25); const land = f.at.y - f.end; if (y + L > land) { const over = (y + L - land) / L; s = Math.max(0, 1 - over * 0.7); y = land - L * s; tail *= s; if (s <= 0.05) { f.t = 0; f.T = rand(5, 13); } } } else y = 0.004 * s;
      const sway = Math.sin(this.t * 1.7 + i) * 0.0006; P.copy(f.at); P.y -= y; P.x += sway; this.drop.setMatrixAt(i, M.compose(P, Q, S.set(L * s * (1.15 - 0.15 * s), L * (0.4 + 0.6 * s) * (s > 0.02 ? 1 : 0), L * s * (1.15 - 0.15 * s)))); P.y = f.at.y - y + tail; this.thread.setMatrixAt(i, M.compose(P, Q, S.set(tail > 0.002 ? w : 0, Math.max(1e-5, tail + L * 0.1), tail > 0.002 ? w : 0)));
    }); this.drop.instanceMatrix.needsUpdate = this.thread.instanceMatrix.needsUpdate = true;
  }

  /** kind 0: flour in moonlight; 1: small green lamps that come and go */
  _air(n, a, b, kind) {
    const p = new Float32Array(n * 3), s = new Float32Array(n); for (let i = 0; i < n; i++) { p[i * 3] = rand(a.x, b.x); p[i * 3 + 1] = rand(a.y, b.y); p[i * 3 + 2] = rand(a.z, b.z); s[i] = Math.random(); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('aS', new THREE.BufferAttribute(s, 1));
    const m = new THREE.ShaderMaterial({ uniforms: { uT: U.uT, uH: this.street.moteM.uniforms.uH }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      vertexShader: `attribute float aS; uniform float uT, uH; varying float vA; void main() { vec3 p = position; float t = uT * ${kind ? '.32' : '.10'} + aS * 40.; p += vec3(sin(t * 1.7 + aS * 5.) * .16, sin(t * 1.1 + aS * 9.) * .12, cos(t * 1.3) * .20); vec4 v = modelViewMatrix * vec4(p, 1.); gl_Position = projectionMatrix * v;
        gl_PointSize = clamp((${kind ? '.030 + .016 * aS' : '.0022 + .0040 * aS * aS'}) * uH / -v.z, 1., ${kind ? '60.' : '9.'}); vA = ${kind ? 'pow(.5 + .5 * sin(uT * (.9 + aS * .8) + aS * 60.), 4.)' : '(.35 + .65 * aS)'} * smoothstep(.2, .7, -v.z); }`,
      fragmentShader: `varying float vA; void main() { float d = length(gl_PointCoord - .5) * 2.; ${kind ? 'float c = smoothstep(.20, .06, d), h = pow(max(0., 1. - d), 3.); gl_FragColor = vec4((vec3(1.5, 1.9, .70) * c + vec3(.50, .80, .12) * h * .55) * vA, 1.);' : 'gl_FragColor = vec4(vec3(1., .90, .72) * smoothstep(1., .1, d) * vA * .34, 1.);'} }` }); const q = new THREE.Points(g, m); q.frustumCulled = false; q.raycast = () => {}; return q;
  }

  /** a hum that grows as you come nearer */
  open() { this.hum = this.audio.loop('bees', { vol: 0, fadeIn: 0.8 }); this.humT = 0; }
  close() { this.hum?.stop?.(0.6); this.hum = null; }
  update(dt, cam, here) {
    this.t += dt; const e = cam.position, d = Math.hypot(e.x - this.hiveAt.x, e.z - this.hiveAt.z), on = d < 10; if (on !== this.on) { this.on = on; this.bees.show(on); this.drop.visible = this.thread.visible = on; } if (on) { this.bees.update(dt, e, here, cam); this._drip(dt); }
    if (this.hum && (this.humT -= dt) < 0) { this.humT = 0.15; this.hum.set(here ? 0.34 * Math.max(0, 1 - d / 5.2) ** 1.6 : 0, 0.25); }
  }
}
