import * as THREE from 'three'; import { craft } from './craft'; import { made } from '../../shared/wardrobe'; import type { Made } from '../../shared/made';
/** Turns a small drawing into a solid thing: the drawing says what is there, a thin skin is laid around it, and the skin is smoothed until it looks sewn, turned or carved. One unit is the height of the whole sheet; the foot stands on y = 0. */
export function solid(m: Made): THREE.BufferGeometry {
  const n = m.n, R = 2, G = n * R + 2, at = (x: number, y: number) => (x < 0 || y < 0 || x >= n || y >= n ? 0 : parseInt(m.px[(n - 1 - y) * n + x], 17)), mid = n / 2, vol = new Uint8Array(G * G * G), id = (x: number, y: number, z: number) => x + G * (y + G * z);
  for (let z = 1; z < G - 1; z++) for (let y = 1; y < G - 1; y++) for (let x = 1; x < G - 1; x++) {
    const X = (x - .5) / R, Y = (y - .5) / R, Z = (z - .5) / R, cx = Math.floor(X), cy = Math.floor(Y), cz = Math.floor(Z); let c = 0;
    if (m.how === 'pull') { c = at(cx, cy); if (c && Math.abs(Z - mid) > (m.deep[c - 1] || 1) / 2) c = 0; } else if (m.how === 'spin') { const r = Math.hypot(X - mid, Z - mid); c = r < mid ? at(Math.floor(mid + r), cy) : 0; } else { const a = at(cx, cy), b = at(cz, cy); if (a && b) c = Math.abs(Z - mid) >= Math.abs(X - mid) ? a : b; }
    vol[id(x, y, z)] = c;
  }
  const slot = new Int32Array(G * G * G).fill(-1), P: number[] = [], C: number[] = [], I: number[] = [], pal = m.pal.map((h) => new THREE.Color(h)), corner = [0, 1, G, G + 1, G * G, G * G + 1, G * G + G, G * G + G + 1];
  for (let z = 0; z < G - 1; z++) for (let y = 0; y < G - 1; y++) for (let x = 0; x < G - 1; x++) {
    const o = id(x, y, z); let k = 0, in_ = 0; const v = corner.map((d) => vol[o + d]); for (let i = 0; i < 8; i++) if (v[i]) { k |= 1 << i; in_++; } if (!in_ || in_ === 8) continue;
    let sx = 0, sy = 0, sz = 0, e = 0; for (let i = 0; i < 8; i++) for (const b of [1, 2, 4]) if (!(i & b) && !!v[i] !== !!v[i | b]) { sx += (i & 1) + (b === 1 ? .5 : 0); sy += ((i >> 1) & 1) + (b === 2 ? .5 : 0); sz += ((i >> 2) & 1) + (b === 4 ? .5 : 0); e++; }
    const t = new Map<number, number>(); for (const c of v) if (c) t.set(c, (t.get(c) || 0) + 1); const c = pal[[...t].sort((a, b) => b[1] - a[1])[0][0] - 1]; slot[o] = P.length / 3; P.push(x + sx / e, y + sy / e, z + sz / e); C.push(c.r, c.g, c.b);
  }
  const S = [1, G, G * G]; for (let z = 1; z < G - 1; z++) for (let y = 1; y < G - 1; y++) for (let x = 1; x < G - 1; x++) { const o = id(x, y, z), a = !!vol[o]; for (let d = 0; d < 3; d++) { if (a === !!vol[o + S[d]]) continue; const u = S[(d + 1) % 3], w = S[(d + 2) % 3], q = [slot[o - u - w], slot[o - w], slot[o], slot[o - u]]; if (q.some((s) => s < 0)) continue; if (a) I.push(q[0], q[1], q[2], q[0], q[2], q[3]); else I.push(q[0], q[2], q[1], q[0], q[3], q[2]); } }
  // smoothing: every point drifts to the middle of its neighbours, then a little back, so nothing shrinks away
  const nb: number[][] = Array.from({ length: P.length / 3 }, () => []); for (let i = 0; i < I.length; i += 3) for (let k = 0; k < 3; k++) { const a = I[i + k], b = I[i + ((k + 1) % 3)]; if (!nb[a].includes(b)) nb[a].push(b); if (!nb[b].includes(a)) nb[b].push(a); } const p = new Float32Array(P);
  for (let r = 0; r < 1 + m.soft; r++) for (const f of [.62, -.40]) { const was = p.slice(); nb.forEach((l, i) => { if (!l.length) return; for (let k = 0; k < 3; k++) { let s = 0; for (const j of l) s += was[j * 3 + k]; p[i * 3 + k] += (s / l.length - was[i * 3 + k]) * f; } }); }
  let low = 1e9; for (let i = 1; i < p.length; i += 3) low = Math.min(low, p[i]); for (let i = 0; i < p.length; i += 3) { p[i] = (p[i] - G / 2) / (n * R); p[i + 1] = (p[i + 1] - low) / (n * R); p[i + 2] = (p[i + 2] - G / 2) / (n * R); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); g.setIndex(I); g.computeVertexNormals(); g.computeBoundingBox(); return g;
}
const kept = new Map<string, THREE.BufferGeometry>();
export const solidOf = (m: Made) => { const k = [m.n, m.px, m.pal, m.how, m.deep, m.soft].join('|'); let g = kept.get(k); if (!g) { g = solid(m); kept.set(k, g); if (kept.size > 40) kept.delete(kept.keys().next().value!); } return g; };
/** The finished thing, as tall as it was meant to be, or as wide as asked. */
export function sculpture(m: Made, tall = m.tall, wide = 0) { const g = solidOf(m), b = g.boundingBox!, k = wide ? wide / Math.max(b.max.x - b.min.x, b.max.y - b.min.y, .01) : tall / Math.max(.01, b.max.y - b.min.y), mt = craft(m.stuff, 0xffffff, { size: 1 / k }); mt.vertexColors = true; mt.customProgramCacheKey = () => 'craft-own'; const o = new THREE.Mesh(g, mt); o.scale.setScalar(k); o.castShadow = o.receiveShadow = true; const w = new THREE.Group(); w.add(o); return w; }
/** One of his own pieces, worn on the head or carried. */
export const mine = (id: string, wide: number, y = 0) => { const m = made(id); if (!m || m.kind !== 'thing') return null; const o = sculpture(m, m.tall, wide); o.position.y = y; return o; };
