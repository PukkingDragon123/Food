import * as THREE from 'three';
import { loadGLTF } from '../core/assets.js';
import { cloth } from './hero.js';

/** Look down: a festival coat, a sash, two short legs in wooden sandals. They walk when you do and turn a moment after you. */
const SIZE = 0.62, SOLE = 1.965, damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt));
export class Body {
  constructor(game) { this.game = game; this.root = new THREE.Group(); this.root.name = 'OwnBody'; this.root.userData.keep = true; this.root.visible = false; this.yaw = null; this.lean = 0; }
  async load() {
    const g = await loadGLTF('/assets/models/hero.glb'), P = {}; g.scene.traverse((o) => { if (o.isMesh) P[o.name] = o.geometry; }); const v = (x) => ({ value: x }), m = cloth({ uBare: v(0), uCoat: v(new THREE.Color(0x27406e)), uTrim: v(new THREE.Color(0xefe5cf)), uSash: v(new THREE.Color(0xb23a2a)) });
    const put = (geo, parent, x = 0, y = 0, z = 0) => { const q = new THREE.Mesh(geo, m), p = new THREE.Group(); p.position.set(x, y, z); q.receiveShadow = true; q.raycast = () => {}; p.add(q); parent.add(p); return p; };
    this.coat = put(P.Hero_Coat, this.root); this.legs = [1, -1].map((s) => { const l = put(P.Hero_Leg, this.root, s * 0.215, -1.42, -0.02); l.children[0].scale.x = s; return l; }); this.root.scale.setScalar(SIZE); return this;
  }
  update(dt, w) {
    // only there while you can see it
    const on = w.on && w.pitch < -0.62 && this.game.profile.data.introDone; this.root.visible = !!on; if (!on) { this.yaw = null; return; } const scene = w.scene || this.game.apartment.scene; if (this.root.parent !== scene) scene.add(this.root);
    if (this.yaw == null) this.yaw = w.yaw; let d = w.yaw - this.yaw; d = Math.atan2(Math.sin(d), Math.cos(d)); this.yaw += d * (1 - Math.exp(-dt * (Math.abs(d) > 0.6 || w.bob > 0.2 ? 9 : 2.5)));
    const c = Math.cos(this.yaw), s = Math.sin(this.yaw), ph = w.stride * Math.PI, k = Math.min(1, w.bob), back = 0.27; this.root.position.set(w.pos.x - c * back, w.floor + SOLE * SIZE + Math.abs(Math.cos(ph)) * 0.014 * k, -(w.pos.y - s * back)); this.root.rotation.set(0, this.yaw + Math.PI / 2, Math.sin(ph) * 0.03 * k);
    this.legs.forEach((l, i) => { const a = Math.sin(ph + i * Math.PI); l.rotation.x = -a * 0.55 * k; l.position.y = -1.42 + Math.max(0, Math.cos(ph + i * Math.PI)) * 0.06 * k; }); this.coat.rotation.y = Math.sin(ph) * 0.05 * k;
  }
}
