import * as THREE from 'three';
import { tween, ease as E } from '../game/motion.js';

/** A book of real paper: two flat pages, two stacks that grow and shrink, and one leaf that bends while it goes over. What is on a page is up to `_draw(n)`. */
export const W = 0.176, H = 0.240, PX = 760, PY = 1036; const PI = Math.PI, NU = 26;
export const img = (src) => new Promise((r) => { const i = new Image(); i.onload = () => r(i); i.onerror = () => r(null); i.src = src; });

export class Pages {
  constructor(spreads) { this.spreads = spreads; this.at = 0; this.open = false; this.pages = new Map(); }
  /** cloth boards, the two stacks, the pages */
  _bind(root, color) {
    const cloth = new THREE.MeshStandardMaterial({ color: color, roughness: 0.92 }), edge = this._edge(), box = (w, h, d, m, x, y, z) => { const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); o.position.set(x, y, z); o.raycast = () => {}; root.add(o); return o; }; box(W * 2 + 0.014, 0.003, H + 0.012, cloth, 0, 0.0015, 0); this.stack = [-1, 1].map((s) => box(W - 0.002, 0.012, H - 0.003, edge, s * W / 2, 0.009, 0));
    const page = (s) => { const q = this._sheet(); this._bend(q, s < 0 ? PI : 0, 0, 0.0152); const o = new THREE.Mesh(q, new THREE.MeshStandardMaterial({ roughness: 0.86, side: THREE.DoubleSide, color: 0xe9e2d4 })); o.raycast = () => {}; root.add(o); return o; }; this.flat = [page(-1), page(1)];
    const q = this._sheet(); this.leaf = [THREE.FrontSide, THREE.BackSide].map((side) => { const o = new THREE.Mesh(q, new THREE.MeshStandardMaterial({ roughness: 0.86, side, color: 0xe9e2d4 })); o.visible = false; o.raycast = () => {}; root.add(o); return o; });
  }
  /** a clean page: old paper, darker toward the spine */
  async _paper(n) {
    const { c, t } = this.pages.get(n), x = c.getContext('2d'), paper = await (this.sheetImg ||= img('/assets/ui/paper.jpg')); x.globalAlpha = 1; x.fillStyle = '#efe6d2'; x.fillRect(0, 0, PX, PY); if (paper) x.drawImage(paper, 0, 0, PX, PY); const left = n % 2 === 0, g = x.createLinearGradient(left ? PX : 0, 0, left ? PX - 120 : 120, 0); g.addColorStop(0, 'rgba(70,46,20,.42)'); g.addColorStop(1, 'rgba(70,46,20,0)'); x.fillStyle = g; x.fillRect(0, 0, PX, PY); return { x, t, left };
  }
  _edge() { const c = document.createElement('canvas'); c.width = 8; c.height = 64; const x = c.getContext('2d'); for (let i = 0; i < 64; i++) { x.fillStyle = `hsl(40,34%,${68 + Math.random() * 16}%)`; x.fillRect(0, i, 8, 1); } const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return new THREE.MeshStandardMaterial({ map: t, roughness: 0.95 }); }
  /** a sheet of paper hinged at the spine: u runs away from it */
  _sheet() { const g = new THREE.PlaneGeometry(1, 1, NU, 1); return g; }
  _bend(g, a, curl, lift) {
    const P = g.attributes.position, U = g.attributes.uv; let x = 0, y = 0; const X = [0], Y = [0]; for (let i = 0; i < NU; i++) { const u = (i + 0.5) / NU, rise = Math.exp(-u * 9) * 0.75, f = a < PI / 2 ? a + rise * (1 - a / (PI / 2)) : a - rise * (a / (PI / 2) - 1), q = f + curl * (u * u - 0.25); x += Math.cos(q) * W / NU; y += Math.sin(q) * W / NU; X.push(x); Y.push(y); }
    const back = a > PI / 2 && !curl && g.userData.leaf !== 1; for (let j = 0; j < 2; j++) for (let i = 0; i <= NU; i++) { const k = j * (NU + 1) + i; P.setXYZ(k, X[i], lift + Y[i] * (y < 0 ? 0 : 1), (j ? 0.5 : -0.5) * H); U.setXY(k, back ? 1 - i / NU : i / NU, j ? 0 : 1); } P.needsUpdate = U.needsUpdate = true; g.computeVertexNormals();
  }
  tex(n) {
    if (n < 0 || n >= this.spreads * 2) return null; if (!this.pages.has(n)) { const c = document.createElement('canvas'); c.width = PX; c.height = PY; const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; this.pages.set(n, { c, t }); this._draw(n); } return this.pages.get(n).t;
  }
  _put(o, n) { const t = this.tex(n); if (o.material.map !== t) { o.material.map = t; if (this.lit != null) o.material.emissiveMap = t; o.material.needsUpdate = true; } }
  /** a dark corner: the paper catches a little more light while you read */
  light(k) { this.lit = k; for (const o of [...this.flat, ...this.leaf]) { o.material.emissive.setRGB(1, 0.90, 0.74); o.material.emissiveIntensity = k; } }
  _show() { this._put(this.flat[0], this.at * 2); this._put(this.flat[1], this.at * 2 + 1); const k = this.at / (this.spreads - 1); this.stack[0].scale.y = 0.45 + 0.55 * k; this.stack[1].scale.y = 1 - 0.55 * k; for (const s of this.stack) s.position.y = 0.003 + 0.006 * s.scale.y; this.tex(this.at * 2 + 2); this.tex(this.at * 2 + 3); }
  /** One leaf goes over: the near side lifts first, the rest follows because it is paper. */
  async turn(s) {
    if (this.turning) return; this.turning = true; const { audio } = this.game, to = this.at + s, L = this.leaf, [f, b] = s > 0 ? [this.at * 2 + 1, to * 2] : [to * 2 + 1, this.at * 2]; this._put(L[0], f); this._put(L[1], b); L[0].geometry.userData.leaf = 1; const flip = L[1].material.map; if (flip) { flip.wrapS = THREE.RepeatWrapping; }
    if (s > 0) this._put(this.flat[1], to * 2 + 1); else this._put(this.flat[0], to * 2); audio.play('page_turn', { vol: 0.34, rate: 0.95 + Math.random() * 0.1 }); this._mirror(L[1], true); for (const o of L) o.visible = true;
    await tween(0.72, (e) => { const k = s > 0 ? e : 1 - e; this._bend(L[0].geometry, Math.max(0.012, Math.min(PI - 0.012, k * PI)), (s > 0 ? -1 : 1) * Math.sin(e * PI) * 1.5, 0.0162); }, E.inOut); this.at = to; this._show(); this._mirror(L[1], false); for (const o of L) o.visible = false; this.turning = false;
  }
  /** the back of the leaf reads the right way round */
  _mirror(o, on) { const m = o.material; m.onBeforeCompile = (sh) => { sh.vertexShader = sh.vertexShader.replace('#include <uv_vertex>', '#include <uv_vertex>\n vMapUv = vec2(1. - uv.x, uv.y);'); }; m.customProgramCacheKey = () => 'leafback'; if (on) m.needsUpdate = true; }
}
