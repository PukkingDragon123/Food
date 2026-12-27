import * as THREE from 'three'; import { craft, type Kind } from './craft';
/** What flies about when something happens: small stuffed felt hearts, stars, notes and sleepy Zs, puffs of cotton dust and slips of paper. They are real little things with a thickness (scripts/art/brood.py), all of one kind drawn in one go. Nothing here fades: a piece shrinks away. */
export type Bit = 'heart' | 'star' | 'puff' | 'slip' | 'note' | 'zed';
const MOST: Record<Bit, number> = { heart: 40, star: 60, puff: 96, slip: 160, note: 24, zed: 24 };
interface Piece { p: THREE.Vector3; v: THREE.Vector3; r: THREE.Euler; w: THREE.Vector3; c: THREE.Color; age: number; life: number; size: number; g: number; drag: number; sway: number }
export interface Burst { up?: number; out?: number; size?: number; life?: number; g?: number; drag?: number; sway?: number; spin?: number; near?: number; colors?: string[] }
const O = new THREE.Object3D(), pick = <T,>(l: T[]) => l[Math.floor(Math.random() * l.length)], any = (a: number) => (Math.random() - .5) * 2 * a;
export class Fx {
  mats: THREE.Material[] = []; private sets = new Map<Bit, { m: THREE.InstancedMesh; l: Piece[] }>();
  /** `unit` is how tall one of the small ones is; every speed and size counts in it. */
  constructor(parent: THREE.Object3D, things: Map<string, THREE.Group>, private unit: () => number, private floor = 0) {
    for (const k of Object.keys(MOST) as Bit[]) { const o = things.get(k)?.children[0] as THREE.Mesh; if (!o) continue; const mat = craft((o.material as THREE.Material).userData.kind as Kind, '#ffffff', { ao: true, double: true }), m = new THREE.InstancedMesh(o.geometry, mat, MOST[k]); m.setColorAt(0, new THREE.Color()); m.count = 0; m.frustumCulled = false; m.visible = false; this.mats.push(mat); parent.add(m); this.sets.set(k, { m, l: [] }); }
  }
  burst(k: Bit, at: THREE.Vector3, n: number, o: Burst = {}) {
    const s = this.sets.get(k), u = this.unit(); if (!s) return; while (n-- > 0) { if (s.l.length >= MOST[k]) s.l.shift(); const a = Math.random() * Math.PI * 2, q = (o.out ?? 1) * (.45 + Math.random() * .75); s.l.push({ p: at.clone().add(new THREE.Vector3(any(o.near ?? .1), any((o.near ?? .1) * .5), any(o.near ?? .1)).multiplyScalar(u)), v: new THREE.Vector3(Math.cos(a) * q, (o.up ?? 2) * (.7 + Math.random() * .6), Math.sin(a) * q).multiplyScalar(u), r: k === 'zed' || k === 'note' || k === 'heart' ? new THREE.Euler(0, any(.4), any(.35)) : new THREE.Euler(any(3), any(3), any(3)), w: new THREE.Vector3(any(1), any(1), any(1)).multiplyScalar(o.spin ?? 3), c: new THREE.Color(pick(o.colors || ['#ffffff'])), age: 0, life: (o.life ?? 1.2) * (.75 + Math.random() * .5), size: (o.size ?? 1) * (.75 + Math.random() * .5), g: (o.g ?? 0) * u, drag: o.drag ?? 1.4, sway: o.sway ?? 0 }); }
  }
  update(dt: number) {
    const u = this.unit(); for (const { m, l } of this.sets.values()) { for (let i = l.length; i--; ) { const p = l[i]; p.age += dt; if (p.age >= p.life) { l.splice(i, 1); continue; } p.v.y -= p.g * dt; p.v.multiplyScalar(Math.exp(-p.drag * dt)); p.p.addScaledVector(p.v, dt); if (p.sway) p.p.x += Math.sin(p.age * 4 + p.size * 9) * p.sway * u * dt; const low = this.floor + .012; if (p.g > 0 && p.p.y < low) { p.p.y = low; p.v.set(0, 0, 0); p.w.set(0, 0, 0); p.r.x = Math.round(p.r.x / Math.PI) * Math.PI; p.r.z = 0; } p.r.x += p.w.x * dt; p.r.y += p.w.y * dt; p.r.z += p.w.z * dt; }
      l.forEach((p, i) => { const k = p.age / p.life, pop = Math.min(1, p.age / .14), s = u * p.size * (pop < 1 ? pop * (1.6 - .6 * pop) : 1) * (k > .68 ? Math.max(0, (1 - k) / .32) : 1); O.position.copy(p.p); O.rotation.copy(p.r); O.scale.setScalar(Math.max(1e-4, s)); O.updateMatrix(); m.setMatrixAt(i, O.matrix); m.setColorAt(i, p.c); }); m.count = l.length; m.visible = l.length > 0; if (l.length) { m.instanceMatrix.needsUpdate = true; m.instanceColor!.needsUpdate = true; } }
  }
  dispose() { for (const { m } of this.sets.values()) { m.removeFromParent(); m.dispose(); } this.mats.forEach((m) => m.dispose()); }
}
