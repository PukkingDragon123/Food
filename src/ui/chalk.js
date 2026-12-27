import * as THREE from 'three';
import { loadGLTF } from '../core/assets.js';

/**
 * The title menu is the board outside every small café, standing by the table: a scanned A-board (Poly Haven, CC0), written on in
 * chalk. Point at a line and it is underlined; click and it happens. The settings are on the same board, wiped and written again.
 */
const W = 1024, WHITE = '#f3efe4', SOFT = '#b9b6aa', PINK = '#f0b9a6', YELL = '#f2dc9a';
const HAND = (s) => `600 ${s}px Hand, "Klee One", cursive`, SIGN = (s) => `${s}px Sign, serif`;
const rnd = (seed) => { let s = seed * 9301 + 49297; return () => (s = (s * 9301 + 49297) % 233280) / 233280; };

function stroke(ctx, pts, { color = WHITE, width = 7, upto = 1, seed = 2 } = {}) {
  const c = new THREE.CatmullRomCurve3(pts.map(([x, y]) => new THREE.Vector3(x, y, 0))), n = 40, r = rnd(seed); ctx.strokeStyle = color; ctx.lineCap = 'round';
  for (let i = 0, a = c.getPoint(0); i < n * upto; i++) { const b = c.getPoint((i + 1) / n); ctx.lineWidth = width * (0.8 + r() * 0.3); ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke(); a = b; }
}
const ring = (cx, cy, rx, ry, seed = 5) => { const r = rnd(seed); return Array.from({ length: 13 }, (_, i) => { const a = -2.2 + i / 11 * 6.283, k = 1 + (r() - 0.5) * 0.06 + i * 0.004; return [cx + Math.cos(a) * rx * k, cy + Math.sin(a) * ry * k]; }); };

/** Handwriting in chalk: two passes, because one never covers. */
function say(ctx, text, x, y, { size = 60, color = WHITE, align = 'left', seed = 1, font = HAND } = {}) {
  const r = rnd(seed); ctx.font = font(size); const w = ctx.measureText(text).width; let X = align === 'center' ? x - w / 2 : align === 'right' ? x - w : x;
  ctx.fillStyle = ctx.strokeStyle = color; ctx.lineJoin = 'round';
  for (const word of text.split(/(?<= )/)) { const ww = ctx.measureText(word).width; ctx.save(); ctx.translate(X, y + (r() - 0.5) * size * 0.06); ctx.rotate((r() - 0.5) * 0.02); ctx.globalAlpha = 0.86; ctx.fillText(word, 0, 0); ctx.lineWidth = size * 0.05; ctx.strokeText(word, 0, 0); ctx.restore(); X += ww; }
  return w;
}
/** The name, lettered the way sign writers do it: an outline, filled in with slanting strokes, with a shade down one side. */
function lettering(ctx, text, cx, y, width) {
  let size = 220; ctx.font = SIGN(size); size *= width / ctx.measureText(text).width; ctx.font = SIGN(size); ctx.textAlign = 'center'; ctx.lineJoin = 'round';
  const L = Object.assign(document.createElement('canvas'), { width: W, height: Math.ceil(size * 1.6) }), g = L.getContext('2d'), by = size * 1.1, r = rnd(8); g.font = SIGN(size); g.textAlign = 'center'; g.lineJoin = 'round';
  g.fillText(text, cx, by); g.globalCompositeOperation = 'source-in'; g.fillStyle = WHITE; g.globalAlpha = 0.6; g.fillRect(0, 0, L.width, L.height); g.globalAlpha = 1; g.globalCompositeOperation = 'source-atop'; g.strokeStyle = WHITE;
  for (let x = -L.height; x < W; x += 7) { g.lineWidth = 3 + r() * 3.5; g.globalAlpha = 0.65 + r() * 0.35; g.beginPath(); g.moveTo(x + r() * 4, L.height); g.lineTo(x + L.height * 0.55 + r() * 4, 0); g.stroke(); }
  ctx.save(); ctx.strokeStyle = PINK; ctx.globalAlpha = 0.85; ctx.lineWidth = 6; ctx.translate(size * 0.045, size * 0.05); ctx.strokeText(text, cx, y); ctx.restore();
  ctx.save(); ctx.globalCompositeOperation = 'destination-out'; ctx.lineWidth = 9; ctx.fillText(text, cx, y); ctx.strokeText(text, cx, y); ctx.restore();          // the letter stands in front of its own shade
  ctx.drawImage(L, 0, y - by); ctx.strokeStyle = WHITE; ctx.lineWidth = 3.4; ctx.strokeText(text, cx, y); ctx.textAlign = 'left';
}

function grain() {
  const n = 512, c = Object.assign(document.createElement('canvas'), { width: n, height: n }), g = c.getContext('2d'), im = g.createImageData(n, n), r = rnd(3), base = Float32Array.from({ length: n * n }, r);
  const at = (x, y) => base[((y + n) % n) * n + ((x + n) % n)];
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const fine = at(x, y), pore = (at(x >> 1, y >> 1) + at((x >> 1) + 1, y >> 1) + at(x >> 1, (y >> 1) + 1)) / 3, drag = (at((x + y) >> 2, (y - x) >> 4)); const v = (fine * 0.34 + pore * 0.44 + drag * 0.22) * 255, i = (y * n + x) * 4; im.data[i] = im.data[i + 1] = im.data[i + 2] = v; im.data[i + 3] = 255; }
  g.putImageData(im, 0, 0); const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.generateMipmaps = true; return t;
}

export class ChalkMenu {
  constructor(game, cafe) { this.game = game; this.cafe = cafe; this.audio = game.audio; this.fresh = 0; this.on = null; this.busyLine = null; this.page = 'main'; this.live = false; }

  async load() {
    const g = await loadGLTF('/assets/decor/chalkboard.glb'), root = this.root = g.scene; let board = null;
    root.traverse((o) => { if (!o.isMesh) return; o.castShadow = o.receiveShadow = true; if (/board$/.test(o.material.name) && !/frame/.test(o.material.name)) board = o; });
    root.scale.setScalar(0.86); root.position.set(-1.135, 0, -0.715); root.rotation.y = 0.84; this.cafe.scene.add(root); root.updateWorldMatrix(true, true);
    // the slate that faces the room: find it in the scan, lay the chalk a hair in front of it
    const P = board.geometry.attributes.position, I = board.geometry.index, inv = root.matrixWorld.clone().invert().multiply(board.matrixWorld), v = (i) => new THREE.Vector3().fromBufferAttribute(P, I.getX(i)).applyMatrix4(inv), all = [], pts = [], N = new THREE.Vector3();
    for (let i = 0; i < I.count; i += 3) { const a = v(i), b = v(i + 1), c = v(i + 2), n = b.clone().sub(a).cross(c.clone().sub(a)), A = n.length(); if (n.z > A * 0.6) all.push({ p: [a, b, c], n: n.normalize(), A, d: a.dot(n) }); }
    const far = Math.max(...all.map((f) => f.d)); for (const f of all) if (f.d > far - 0.012) { pts.push(...f.p); N.addScaledVector(f.n, f.A); }
    N.normalize(); const X = new THREE.Vector3(1, 0, 0), Y = N.clone().cross(X).normalize(), ext = (A) => { const q = pts.map((p) => p.dot(A)); return [Math.min(...q), Math.max(...q)]; }, [x0, x1] = ext(X), [y0, y1] = ext(Y), w = x1 - x0, h = y1 - y0;
    this.H = Math.round(W * h / w); this.cv = Object.assign(document.createElement('canvas'), { width: W, height: this.H }); this.ctx = this.cv.getContext('2d'); this.base = Object.assign(document.createElement('canvas'), { width: W, height: this.H });
    const tex = this.tex = new THREE.CanvasTexture(this.cv); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = this.game.engine.renderer.capabilities.getMaxAnisotropy();
    const U = this.U = { uGrain: { value: grain() }, uShow: { value: 0 }, uGone: { value: 0 } }, mat = new THREE.MeshStandardMaterial({ map: tex, transparent: true, roughness: 1, metalness: 0, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 });
    mat.onBeforeCompile = (s) => { Object.assign(s.uniforms, U); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D uGrain; uniform float uShow, uGone;').replace('#include <map_fragment>', /* glsl */`#include <map_fragment>
      { vec2 q = vMapUv * vec2(2.0, 2.8); float g = texture2D(uGrain, q).r * 0.72 + texture2D(uGrain, q * 0.31).r * 0.28, a = diffuseColor.a;
        float down = (1.0 - vMapUv.y) * 0.9 + vMapUv.x * 0.1, cloth = (1.0 - vMapUv.y) * 0.62 + 0.38 * abs(fract(vMapUv.y * 2.5) * 2.0 - 1.0) * 0.3 + vMapUv.x * 0.2;
        float line = smoothstep(g * 0.95 - 0.12, g * 0.95 + 0.26, a) * (0.72 + 0.28 * a);                    // chalk only catches the high grain of the slate
        line *= smoothstep(uShow * 1.06, uShow * 1.06 - 0.03, down); float gone = smoothstep(uGone * 1.3 - 0.2, uGone * 1.3 - 0.32, cloth); line *= 1.0 - gone * 0.955;      // written from the top; wiped, it leaves a ghost
        diffuseColor.a = line; }`); };
    const mesh = this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat); mesh.receiveShadow = true; mesh.matrixAutoUpdate = false;
    mesh.matrix.makeBasis(X, Y, N).setPosition(X.clone().multiplyScalar((x0 + x1) / 2).addScaledVector(Y, (y0 + y1) / 2).addScaledVector(N, pts[0].dot(N) + 0.0016)); root.add(mesh); mesh.matrixWorldNeedsUpdate = true; mesh.updateWorldMatrix(true, false);
    const C = new THREE.Vector3().setFromMatrixPosition(mesh.matrixWorld), out = N.clone().transformDirection(root.matrixWorld); this.near = { pos: C.clone().addScaledVector(out, 1.32).add(new THREE.Vector3(0, 0.02, 0)), target: C.clone() }; this.far = { pos: this.cafe.cam.pos.clone(), target: this.cafe.cam.target.clone() }; this.closer = 0;
    await Promise.all([document.fonts.load(HAND(60)), document.fonts.load(SIGN(120))]).catch(() => {});
    return this;
  }

  // ---------------------------------------------------------------- what is written
  _lines() {
    const H = this.H, S = this.game.settings, y = (f) => H * f;
    if (this.page === 'main') { const L = [['start', 'Start cooking'], ['decorate', 'Decorate the room'], ['sky', this.fresh ? `Skills (${this.fresh} new)` : 'Skills'], ['settings', 'Settings']]; return L.map(([k, text], i) => ({ k, text, x: W / 2, y: y(0.465) + i * y(0.128), size: i ? 86 : 108, align: 'center' })); }
    const row = (i) => y(0.265) + i * y(0.112); return [
      { k: 'picture', text: 'Picture', y: row(0), opts: ['light', 'good', 'best'], v: S.v.picture }, { k: 'music', text: 'Music', y: row(1), bars: S.v.music }, { k: 'sound', text: 'Sounds', y: row(2), bars: S.v.sound }, { k: 'mouse', text: 'Mouse speed', y: row(3), bars: S.v.mouse, min: 1 },
      { k: 'sway', text: 'Camera sway', y: row(4), opts: ['off', 'on'], v: +S.v.sway }, { k: 'back', text: 'back', y: y(0.9), x: W / 2, size: 66, align: 'center' }].map((l) => ({ x: 92, size: 58, align: 'left', ...l }));
  }

  _write() {
    const c = this.base.getContext('2d'), H = this.H; c.clearRect(0, 0, W, H); c.globalAlpha = 1; this.lines = this._lines(); this.spots = [];
    if (this.page === 'main') { lettering(c, 'Crumbcraft', W / 2, H * 0.215, 920); stroke(c, [[150, H * 0.31], [420, H * 0.306], [874, H * 0.312]], { width: 5, color: SOFT }); stroke(c, [[210, H * 0.322], [500, H * 0.318], [814, H * 0.324]], { width: 3, color: SOFT, seed: 9 }); }
    else { say(c, 'Settings', W / 2, H * 0.135, { size: 104, align: 'center', font: SIGN }); stroke(c, [[250, H * 0.168], [500, H * 0.163], [774, H * 0.17]], { width: 5, color: SOFT }); }
    for (const [i, l] of this.lines.entries()) {
      l.w = say(c, l.text, l.x, l.y, { size: l.size, align: l.align, seed: i + 3 }); l.x0 = l.align === 'center' ? l.x - l.w / 2 : l.x; l.k0 ??= 0;
      if (l.opts) { let x = W - 84; for (let j = l.opts.length - 1; j >= 0; j--) { c.font = HAND(54); const w = c.measureText(l.opts[j]).width, on = j === l.v; say(c, l.opts[j], x, l.y, { size: 54, align: 'right', color: on ? YELL : SOFT, seed: j + 20 }); if (on) stroke(c, ring(x - w / 2, l.y - 17, w / 2 + 26, 42, j + 4), { color: YELL, width: 5 }); this.spots.push({ l, v: j, x0: x - w - 20, x1: x + 20 }); x -= w + 62; } }
      if (l.bars !== undefined) for (let j = 1; j <= 5; j++) { const x = W - 84 - (5 - j) * 62, on = j <= l.bars, hgt = 26 + j * 8; stroke(c, [[x - 5, l.y + 4], [x + 1, l.y - hgt * 0.5], [x + 6, l.y - hgt]], { color: on ? YELL : SOFT, width: on ? 22 : 5, seed: j }); this.spots.push({ l, v: j, x0: x - 31, x1: x + 31 }); }
    }
    this._draw();
  }

  _draw() {
    const c = this.ctx; c.clearRect(0, 0, W, this.H); c.drawImage(this.base, 0, 0);
    for (const l of this.lines) if (l.k0 > 0.02) stroke(c, [[l.x0 - 14, l.y + 24], [l.x0 + l.w * 0.5, l.y + 17], [l.x0 + l.w + 16, l.y + 25]], { color: PINK, width: 9, upto: l.k0, seed: 6 });
    if (this.busyLine) { const l = this.lines.find((q) => q.k === this.busyLine); if (l) for (let i = 0; i < 1 + (Math.floor(this.t * 2.5) % 3); i++) stroke(c, [[l.x0 + l.w + 30 + i * 26, l.y - 6], [l.x0 + l.w + 33 + i * 26, l.y - 5]], { width: 11 }); }
    this.tex.needsUpdate = true;
  }

  async _turn(page) { this.live = false; this._mark(null); this.closer = page === 'main' ? 0 : 1;          // to read the small print you step up to it
    await this._run('uGone', 0.55); this.page = page; this._write(); this.U.uShow.value = 0; this.U.uGone.value = 0; this.audio.play('cloth', { vol: 0.2, rate: 1.3 }); await this._run('uShow', 0.9); this.live = true; }
  _run(u, dur) { return new Promise((res) => { let t = 0; const off = this.game.engine.add((dt) => { t = Math.min(1, t + dt / dur); this.U[u].value = t; if (t >= 1) { off(); res(); } }); }); }

  // ---------------------------------------------------------------- pointing at it
  show(handlers) {
    this.handlers = handlers; this._write(); this.t = 0; const { engine, input } = this.game, ray = new THREE.Raycaster(), ndc = new THREE.Vector2(), dom = engine.renderer.domElement;
    const here = (e) => { if (!this.live || engine.scene !== this.cafe.scene || e.target !== dom) return null; ndc.set(e.clientX / innerWidth * 2 - 1, 1 - e.clientY / innerHeight * 2); ray.setFromCamera(ndc, engine.camera); const h = ray.intersectObject(this.mesh)[0]; return h ? { x: h.uv.x * W, y: (1 - h.uv.y) * this.H } : null; };
    const line = (p) => p && this.lines.find((l) => p.y > l.y - this.H * 0.075 && p.y < l.y + this.H * 0.036 && (l.align === 'left' || Math.abs(p.x - W / 2) < l.w / 2 + 70));
    const move = (e) => this._mark(line(here(e)) || null), click = (e) => { const p = here(e), l = line(p); if (l) this._pick(l, p); };
    const key = (e) => {
      if (!this.live || engine.scene !== this.cafe.scene || document.querySelector('.screen, .hold')) return; const i = this.lines.indexOf(this.on), n = this.lines.length;
      if (e.key === 'ArrowDown') this._mark(this.lines[(i + 1) % n]); else if (e.key === 'ArrowUp') this._mark(this.lines[(i + n - (i < 0 ? 0 : 1)) % n]); else if ((e.key === 'Enter' || e.key === ' ') && this.on) this._pick(this.on); else if (e.key === 'Escape' && this.page !== 'main') this._turn('main');
      else if ((e.key === 'ArrowLeft' || e.key === 'ArrowRight') && this.on) this._step(this.on, e.key === 'ArrowRight' ? 1 : -1); else return; e.preventDefault();
    };
    addEventListener('pointermove', move); dom.addEventListener('click', click); addEventListener('keydown', key);
    let near = 0; const off = engine.add((dt) => { this.t += dt; near += (this.closer - near) * (1 - Math.exp(-dt * 2.6)); const e = near * near * (3 - 2 * near); if (!this.game.leaving) for (const q of ['pos', 'target']) this.cafe.cam[q].lerpVectors(this.far[q], this.near[q], e); let dirty = !!this.busyLine; for (const l of this.lines) { const to = l === this.on || l.k === this.busyLine ? 1 : 0, n = l.k0 + (to - l.k0) * (1 - Math.exp(-dt * 11)); if (Math.abs(n - l.k0) > 0.003) { l.k0 = n; dirty = true; } } if (dirty) this._draw(); });
    this._off = () => { removeEventListener('pointermove', move); dom.removeEventListener('click', click); removeEventListener('keydown', key); off(); input.cursorEl.classList.remove('hover'); };
    setTimeout(() => this._run('uShow', 1.5).then(() => { this.live = true; }), 500);
  }
  hide() { this.live = false; this._off?.(); this._off = null; }
  news(n) { if (n === this.fresh) return; this.fresh = n; if (this.lines && this.page === 'main') this._write(); }
  busy(k, on) { this.live = !on; this.busyLine = on ? k : null; if (this.lines) this._draw(); }

  _mark(l) { if (this.on === l) return; this.on = l; this.game.input.cursorEl.classList.toggle('hover', !!l); if (l) this.audio.play('cloth', { vol: 0.1, rate: 1.8 + Math.random() * 0.2 }); }
  _set(l, v) { if (this.game.settings.v[l.k] === v) return; this.game.settings.set(l.k, l.k === 'sway' ? !!v : v); const k = l.k; this._write(); this.on = this.lines.find((q) => q.k === k); this.on.k0 = 1; this._draw(); this.audio.play('ceramic_clink', { vol: 0.16, rate: 1.5 }); }
  _step(l, d) { if (l.opts) this._set(l, Math.max(0, Math.min(l.opts.length - 1, l.v + d))); else if (l.bars !== undefined) this._set(l, Math.max(l.min || 0, Math.min(5, l.bars + d))); }
  _pick(l, p) {
    if (l.opts || l.bars !== undefined) { const s = p && this.spots.find((q) => q.l === l && p.x >= q.x0 && p.x <= q.x1); if (s) this._set(l, l.bars === 1 && s.v === 1 && !l.min ? 0 : s.v); else if (!p) this._step(l, l.opts && l.v === l.opts.length - 1 ? -9 : 1); return; }
    this.audio.play('ceramic_clink', { vol: 0.22, rate: 1.2 }); if (l.k === 'settings') return this._turn('settings'); if (l.k === 'back') return this._turn('main'); this.handlers[l.k]?.(l.k);
  }
}
