import * as THREE from 'three'; import { PARTS, PART, ground, placed, type Plan, type Put } from '../../shared/house';
/** The flat was built in one piece, and its light painted on it in one go. Every corner of it still knows which thing it belongs to (scripts/art/things.py), so any of them can be taken out, stood somewhere else, or put away. */
interface Bit { m: THREE.Mesh; all: Uint16Array | Uint32Array; /** For each thing, where its triangles start. */ at: Map<number, Uint32Array>; box: THREE.Matrix4 }
export interface Slice { g: THREE.BufferGeometry; from: THREE.Mesh; area: number }
const V = THREE.Vector3, no = (id: string) => PARTS.findIndex((p) => p.id === id) + 1;
export class Parts {
  private bits: Bit[] = []; private off = new Set<number>(); private cut = new Map<string, Slice[]>(); ready = false;
  /** Goes through the whole flat once and notes what belongs to what. */
  learn(root: THREE.Object3D) {
    root.updateMatrixWorld(true); root.traverse((o: any) => { const t = o.isMesh && o.geometry.attributes._thg, ix = o.isMesh && o.geometry.index; if (!t || !ix) return; const all = ix.array.slice(), n = all.length / 3, own = new Uint8Array(n), many = new Map<number, number>(); for (let i = 0; i < n; i++) { const k = (own[i] = Math.round(t.getX(all[i * 3]))); many.set(k, (many.get(k) || 0) + 1); } const at = new Map<number, Uint32Array>(), put = new Map<number, number>(); for (const [k, c] of many) { at.set(k, new Uint32Array(c)); put.set(k, 0); } for (let i = 0; i < n; i++) { const p = put.get(own[i])!; at.get(own[i])![p] = i * 3; put.set(own[i], p + 1); } this.bits.push({ m: o, all, at, box: o.matrixWorld.clone().invert() }); }); this.ready = true;
  }
  /** Takes these out of the picture, and puts all others back in. Only what changes is gone through. */
  lift(ids: string[]) {
    const want = new Set(ids.map(no)), change = [...new Set([...want, ...this.off])].filter((k) => want.has(k) !== this.off.has(k)); if (!change.length) return; this.off = want; for (const b of this.bits) { if (!change.some((k) => b.at.has(k))) continue; const ix = b.m.geometry.index!, a = ix.array as Uint16Array; let n = 0; for (const [k, l] of b.at) { if (want.has(k)) continue; for (let i = 0; i < l.length; i++) { const f = l[i]; a[n++] = b.all[f]; a[n++] = b.all[f + 1]; a[n++] = b.all[f + 2]; } } b.m.geometry.setDrawRange(0, n); b.m.visible = n > 0; ix.needsUpdate = true; }
  }
  /** One thing by itself, standing on the floor in the middle, facing you. */
  slices(id: string): Slice[] {
    let l = this.cut.get(id); if (l) return l; l = []; const k = no(id), q = PART[id], turn = new THREE.Matrix4().makeRotationY(-q.r).multiply(new THREE.Matrix4().makeTranslation(-q.x, -q.y, -q.z)); for (const b of this.bits) {
      const f = b.at.get(k); if (!f) continue; const src = b.m.geometry.attributes, now = new Map<number, number>(), from: number[] = [], ix = new Uint32Array(f.length * 3); for (let i = 0; i < f.length; i++) for (let j = 0; j < 3; j++) { const v = b.all[f[i] + j]; let n = now.get(v); if (n === undefined) { n = from.length; now.set(v, n); from.push(v); } ix[i * 3 + j] = n; }
      const g = new THREE.BufferGeometry(), M = turn.clone().multiply(b.m.matrixWorld), N = new THREE.Matrix3().getNormalMatrix(M), v = new V(); for (const [name, a] of Object.entries(src) as [string, THREE.BufferAttribute][]) { const w = a.itemSize, out = new Float32Array(from.length * w); from.forEach((s, i) => { if (name === 'position') v.fromBufferAttribute(a, s).applyMatrix4(M).toArray(out, i * 3); else if (name === 'normal') v.fromBufferAttribute(a, s).applyMatrix3(N).normalize().toArray(out, i * 3); else for (let c = 0; c < w; c++) out[i * w + c] = a.getComponent(s, c); if (name === 'tangent') { v.fromArray(out, i * 4).transformDirection(M).toArray(out, i * 4); } }); g.setAttribute(name, new THREE.BufferAttribute(out, w)); }
      g.setIndex(new THREE.BufferAttribute(ix, 1)); g.computeBoundingBox(); g.computeBoundingSphere(); const s = g.boundingBox!.getSize(new V()); l.push({ g, from: b.m, area: s.x * s.y + s.y * s.z + s.x * s.z });
    } this.cut.set(id, l); return l;
  }
  /** What still stands in its old place and lies under the pointer. `seen` says whether a point is not cut away just now. */
  hit(ray: THREE.Ray, seen: (p: THREE.Vector3, m: THREE.Mesh) => boolean): { id: string; d: number } | null {
    const near: { k: number; id: string; d: number }[] = [], p = new V(), box = new THREE.Box3(); PARTS.forEach((q, i) => { if (this.off.has(i + 1)) return; box.min.set(q.box[0], q.box[1], q.box[2]); box.max.set(q.box[3], q.box[4], q.box[5]); box.expandByScalar(.004); const inside = box.containsPoint(ray.origin); if (inside || ray.intersectBox(box, p)) near.push({ k: i + 1, id: q.id, d: inside ? 0 : p.distanceTo(ray.origin) }); }); near.sort((a, b) => a.d - b.d); let best: { id: string; d: number } | null = null; const r = new THREE.Ray(), A = new V(), B = new V(), C = new V();
    for (const n of near) { if (best && n.d > best.d) break; for (const b of this.bits) { const f = b.at.get(n.k); if (!f) continue; r.copy(ray).applyMatrix4(b.box); const at = b.m.geometry.attributes.position as THREE.BufferAttribute; for (let i = 0; i < f.length; i++) { A.fromBufferAttribute(at, b.all[f[i]]); B.fromBufferAttribute(at, b.all[f[i] + 1]); C.fromBufferAttribute(at, b.all[f[i] + 2]); if (!r.intersectTriangle(A, B, C, false, p)) continue; p.applyMatrix4(b.m.matrixWorld); const d = p.distanceTo(ray.origin); if ((!best || d < best.d) && seen(p, b.m)) best = { id: n.id, d }; } } } return best;
  }
}
// ------------------------------------------------------------ the light where something used to stand
const W = 96, H = 48, X = -3.8, Z = -1.6, SX = 7.4, SZ = 3.7; export const GONE = new THREE.Vector4(X, Z, 1 / SX, 1 / SZ);
/** A map of the floor: how much of the old shadow is no longer true here (red), and from where to where above the floor (green, blue; three metres are one). */
export function gone(off: string[], tex: THREE.DataTexture) {
  const a = tex.image.data as unknown as Uint8Array; a.fill(0); const l = off.map((k) => PART[k]).filter(Boolean); for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) { const x = X + ((i + .5) / W) * SX, z = Z + ((j + .5) / H) * SZ; let w = 0, hi = 0, lo = 9; for (const q of l) { const [x0, y0, z0, x1, y1, z1] = q.box, d = Math.hypot(Math.max(x0 - x, 0, x - x1), Math.max(z0 - z, 0, z - z1)), far = .16 + Math.min(.34, (y1 - y0) * .5), k = 1 - THREE.MathUtils.smoothstep(d, .02, far); if (k <= 0) continue; w = 1 - (1 - w) * (1 - k); hi = Math.max(hi, y1); lo = Math.min(lo, y0); } const n = (j * W + i) * 4; a[n] = Math.round(w * 255); a[n + 1] = Math.round(Math.min(1, hi / 3) * 255); a[n + 2] = Math.round(Math.min(1, (lo > 8 ? 0 : lo) / 3) * 255); a[n + 3] = 255; } tex.needsUpdate = true;
}
export const goneMap = () => { const t = new THREE.DataTexture(new Uint8Array(W * H * 4), W, H); t.magFilter = t.minFilter = THREE.LinearFilter; t.needsUpdate = true; return t; };
// ------------------------------------------------------------ places that belong to a thing go where it goes
/** Moves a point along with a thing of the flat that no longer stands where it stood. Null when it was put away. */
export function along(p: Plan, id: string, at: [number, number, number]): [number, number, number] | null { const q = PART[id], i = placed(p, `f:${id}`); if (!i) return null; return p.off.includes(id) ? swing(q, i, at) : at; }
export const swing = (q: { x: number; y: number; z: number; r: number }, i: Put, [x, y, z]: [number, number, number]): [number, number, number] => { const a = i.r - q.r, k = i.s || 1, c = Math.cos(a), n = Math.sin(a), dx = (x - q.x) * k, dz = (z - q.z) * k; return [i.x + dx * c + dz * n, i.y + (y - q.y) * k, i.z - dx * n + dz * c]; };
export { ground };
