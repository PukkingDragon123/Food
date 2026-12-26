import * as THREE from 'three';
import { loadGLTF, loadHDR } from '../core/assets.js';
import { finishAll, loadSurfaces } from '../world/surfaces.js';
import { wake } from '../core/activity.js';

export const wait = (ms) => new Promise((r) => setTimeout(r, ms));
export const el = (cls, parent, html = '') => { const e = document.createElement('div'); e.className = cls; e.innerHTML = html; parent?.appendChild(e); return e; };
export const damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt));

/** A small set with its own light and camera: the stall and the tool wall are both one of these. */
export class DecorSet {
  constructor(game, { eye, at, fov, lean = [0.10, 0.05] }) {
    this.game = game; this.scene = new THREE.Scene(); this.cam = new THREE.PerspectiveCamera(fov, innerWidth / innerHeight, 0.05, 40); this.eye = eye; this.at = at; this.lean = lean; this.e = eye.clone(); this.a = at.clone(); this.ndc = new THREE.Vector2(); this.t = 0; this.off = []; this.ticks = []; this.ray = new THREE.Raycaster(); this.mouse = { x: innerWidth / 2, y: innerHeight / 2 };
  }
  async load(url, hdr) {
    this.game.engine.behindVeil = true;
    const [g, h] = await Promise.all([loadGLTF(url), hdr ? loadHDR(hdr) : null, loadSurfaces(this.game.engine.renderer)]); this.set = g.scene; this.nodes = {}; const an = this.game.engine.renderer.capabilities.getMaxAnisotropy();
    g.scene.traverse((o) => { if (o.name) this.nodes[o.name] ||= o; if (!o.isMesh) return; o.castShadow = o.receiveShadow = true; for (const m of [o.material].flat()) { if (m.map) m.map.anisotropy = an; if (m.normalMap) m.normalMap.anisotropy = an; if (/Bulb/.test(m.name)) { m.emissiveIntensity = 7; o.castShadow = false; } } });
    finishAll(g.scene); this.scene.add(g.scene); if (h) this.scene.background = h; g.scene.updateMatrixWorld(true); return this;
  }
  spot(name) { return this.nodes[name].getWorldPosition(new THREE.Vector3()); }
  light(l, ...at) { l.position.set(...at); this.scene.add(l); if (l.target) this.scene.add(l.target); return l; }
  /** what the shiny things see: this very set */
  capture(at, power = 0.7) {
    const r = this.game.engine.renderer, rt = new THREE.WebGLCubeRenderTarget(128, { type: THREE.HalfFloatType }), cc = new THREE.CubeCamera(0.05, 30, rt); cc.position.copy(at); this.scene.add(cc); r.shadowMap.needsUpdate = true; cc.update(r, this.scene); const pm = new THREE.PMREMGenerator(r); this.env = pm.fromCubemap(rt.texture); this.scene.environment = this.env.texture; this.scene.environmentIntensity = power; rt.dispose(); pm.dispose(); this.scene.remove(cc);
  }
  listen(t, k, f, o) { t.addEventListener(k, f, o); this.off.push(() => t.removeEventListener(k, f, o)); }
  enter(focus = [2.4, 1.2, 0.8]) {
    const g = this.game, e = g.engine; e.behindVeil = false; g.engine.setScene(this.scene, this.cam); this.world = g.world; g.world = this; e.resize(); e.focus(...focus); const cursor = document.getElementById('cursor');
    this.listen(window, 'pointermove', (ev) => { this.mouse.x = ev.clientX; this.mouse.y = ev.clientY; cursor.style.transform = `translate(${ev.clientX}px, ${ev.clientY}px)`; this.ndc.set(ev.clientX / innerWidth * 2 - 1, 1 - ev.clientY / innerHeight * 2); });
    document.getElementById('world-ui').style.visibility = 'hidden'; g.overlay.clearHints(); g.overlay.hideSteps(true); g.overlay.showYen(g.profile.data.yen); g.overlay.purse.classList.add('solo');
  }
  pick(objs) { this.ray.setFromCamera(this.ndc, this.cam); return this.ray.intersectObjects(objs, true)[0] || null; }
  update(dt) {
    this.t += dt; const t = this.t; this.e.lerp(this.eye, 1 - Math.exp(-dt * 2.6)); this.a.lerp(this.at, 1 - Math.exp(-dt * 2.6)); const lx = this.ndc.x * this.lean[0], ly = this.ndc.y * this.lean[1]; this._l = [damp(this._l?.[0] ?? 0, lx, 2, dt), damp(this._l?.[1] ?? 0, ly, 2, dt)];
    this.cam.position.set(this.e.x + this._l[0] + Math.sin(t * 0.31) * 0.006, this.e.y + this._l[1] + Math.sin(t * 0.43) * 0.004, this.e.z); this.cam.lookAt(this.a.x + this._l[0] * 0.3, this.a.y, this.a.z); for (const f of this.ticks) f(dt, t); wake(0.2);
  }
  leave() { this.off.forEach((f) => f()); const g = this.game; g.world = this.world; document.getElementById('world-ui').style.visibility = ''; g.overlay.purse.classList.remove('solo'); for (const it of [...g.overlay.items]) if (it.kind === 'note') g.overlay._remove(it, true); document.getElementById('cursor').classList.remove('hover', 'grab'); this.env?.dispose(); this.scene.traverse((o) => { if (o.isLight) o.dispose?.(); }); this.scene.remove(this.set); }
}

/** Crumbs, dust: a pocketful of tiny irregular bits that fall, bounce once or twice and lie where they land. */
export class Bits {
  constructor(scene, n = 90, color = 0xc98a45) {
    const g = new THREE.IcosahedronGeometry(1, 0), p = g.attributes.position; for (let i = 0; i < p.count; i++) p.setXYZ(i, p.getX(i) * (0.7 + 0.5 * ((i * 7) % 5) / 5), p.getY(i) * (0.6 + 0.5 * ((i * 3) % 4) / 4), p.getZ(i)); g.computeVertexNormals();
    this.m = new THREE.InstancedMesh(g, new THREE.MeshStandardMaterial({ color, roughness: 0.9, flatShading: true }), n); this.m.castShadow = true; this.m.frustumCulled = false; this.n = n; this.i = 0; this.b = Array.from({ length: n }, () => ({ p: new THREE.Vector3(0, -9, 0), v: new THREE.Vector3(), r: new THREE.Euler(), w: new THREE.Vector3(), s: 0, life: 0 })); this.o = new THREE.Object3D(); scene.add(this.m); for (let i = 0; i < n; i++) this._w(i); 
  }
  _w(i) { const b = this.b[i], o = this.o; o.position.copy(b.p); o.rotation.copy(b.r); o.scale.setScalar(b.s * Math.min(1, b.life)); o.updateMatrix(); this.m.setMatrixAt(i, o.matrix); }
  spill(at, n = 10, { spread = 0.03, up = 0.5, out = 0.35, size = [0.0016, 0.0046], dir = null } = {}) { for (let k = 0; k < n; k++) { const b = this.b[this.i = (this.i + 1) % this.n]; b.p.copy(at).add(new THREE.Vector3((Math.random() - 0.5) * spread, (Math.random() - 0.5) * spread * 0.5, (Math.random() - 0.5) * spread)); b.v.set((Math.random() - 0.5) * out, Math.random() * up, (Math.random() - 0.5) * out); if (dir) b.v.add(dir); b.w.set(Math.random() * 14, Math.random() * 14, Math.random() * 14); b.s = size[0] + Math.random() ** 2 * (size[1] - size[0]); b.life = 9 + Math.random() * 6; } }
  update(dt, floor) { for (let i = 0; i < this.n; i++) { const b = this.b[i]; if (b.life <= 0) continue; b.life -= dt; b.v.y -= 6.5 * dt; b.p.addScaledVector(b.v, dt); const y = floor(b.p); if (b.p.y < y + b.s * 0.5) { b.p.y = y + b.s * 0.5; b.v.y *= -0.28; b.v.x *= 0.5; b.v.z *= 0.5; b.w.multiplyScalar(0.4); if (Math.abs(b.v.y) < 0.05) { b.v.set(0, 0, 0); b.w.set(0, 0, 0); } } b.r.x += b.w.x * dt; b.r.y += b.w.y * dt; if (b.life <= 0) b.p.y = -9; this._w(i); } this.m.instanceMatrix.needsUpdate = true; }
}
