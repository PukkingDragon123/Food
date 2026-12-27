import * as THREE from 'three';
import { B, loadGLTF } from '../core/assets.js';
import { tween, ease as E } from '../game/motion.js';
import { WALLS, WOODS } from '../decor/layout.js';
import { write, pen, tick, RED, PENCIL } from '../ui/sheet.js';

/**
 * "House & Box", the only catalogue the gnome ever kept. It lies on a stool by the ladder: samples of wallpaper and floor cut out with
 * pinking shears and taped in, two to a page. The pages are paper and bend when you turn them; point at a sample to order it.
 */
const V3 = THREE.Vector3, PI = Math.PI, W = 0.176, H = 0.240, PX = 760, PY = 1036, NU = 26, yen = (n) => '¥' + n.toLocaleString('en-US');
const QUIP = { tulip: 'cheerful until June', marigold: 'smells of nothing. checked', thief: 'they took the strawberries', snakeshead: 'not real snakes', peony: 'for a room with a clock', kennet: 'best by one lamp', flora: 'warm on cold days', herring: 'no herring was used', checker: 'pawns not included', diamond: 'like the good café', hexa: 'bees approve', terrazzo: 'hides every crumb', terracotta: 'warm under bare feet' };
const GOODS = [...WALLS.filter((r) => r[5]).map((r) => ({ id: r[0], name: r[1], price: r[5], src: `paper_${r[0]}`, wall: 1 })), ...WOODS.filter((r) => r[5]).map((r) => ({ id: r[0], name: r[1], price: r[5], src: `fl_${r[4].tex}_d` }))], N = 1 + Math.ceil(GOODS.length / 2), SPREADS = Math.ceil(N / 2);
const img = (src) => new Promise((r) => { const i = new Image(); i.onload = () => r(i); i.onerror = () => r(null); i.src = src; });

export class Book {
  constructor(room) { this.room = room; this.game = room.game; this.at = 0; this.open = false; this.pages = new Map(); }
  async load() {
    const { room, game } = this, g = await loadGLTF('/assets/decor/stool.glb'), st = g.scene.clone(true), b = new THREE.Box3().setFromObject(st, true); st.position.copy(B(0.69, 0.50, 0)); st.rotation.y = 0.5; st.traverse((m) => { if (m.isMesh) { m.raycast = () => {}; m.material = m.material.clone(); m.material.envMapIntensity = 0.8; } }); room.scene.add(st);
    // where the stool keeps the light off the floor
    const sh = new THREE.Mesh(new THREE.PlaneGeometry(0.62, 0.62), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, vertexShader: 'varying vec2 vU; void main() { vU = uv * 2. - 1.; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }', fragmentShader: 'varying vec2 vU; void main() { gl_FragColor = vec4(0., 0., 0., .62 * pow(max(0., 1. - length(vU)), 1.5)); }' })); sh.rotation.x = -PI / 2; sh.position.copy(B(0.69, 0.50, 0.004)); sh.raycast = () => {}; room.scene.add(sh);
    const root = this.root = new THREE.Group(); root.position.copy(B(0.69, 0.50, b.max.y - 0.004)); root.rotation.y = PI - 0.14; room.scene.add(root);
    const cloth = new THREE.MeshStandardMaterial({ color: 0x5a2018, roughness: 0.92 }), edge = this._edge(), box = (w, h, d, m, x, y, z) => { const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); o.position.set(x, y, z); o.raycast = () => {}; root.add(o); return o; }; box(W * 2 + 0.014, 0.003, H + 0.012, cloth, 0, 0.0015, 0); this.stack = [-1, 1].map((s) => box(W - 0.002, 0.012, H - 0.003, edge, s * W / 2, 0.009, 0));
    const page = (s) => { const q = this._sheet(); this._bend(q, s < 0 ? PI : 0, 0, 0.0152); const o = new THREE.Mesh(q, new THREE.MeshStandardMaterial({ roughness: 0.86, side: THREE.DoubleSide, color: 0xe9e2d4 })); o.raycast = () => {}; root.add(o); return o; }; this.flat = [page(-1), page(1)];
    const q = this._sheet(); this.leaf = [THREE.FrontSide, THREE.BackSide].map((side) => { const o = new THREE.Mesh(q, new THREE.MeshStandardMaterial({ roughness: 0.86, side, color: 0xe9e2d4 })); o.visible = false; o.raycast = () => {}; root.add(o); return o; });
    const lampe = this.lamp = new THREE.PointLight(0xffd9a8, 0, 1.4, 1.6); lampe.position.set(-0.12, 0.42, 0.10); root.add(lampe);
    // where a finger may point
    const { input, walker } = game, zone = (x, z, w, d, h) => { const o = new THREE.Mesh(new THREE.BoxGeometry(w, 0.004, d), new THREE.MeshBasicMaterial({ visible: false })); o.position.set(x, 0.019, z); o.userData.pickable = true; root.add(o); input.register(o, { cursor: 'hover', ...h }); return o; }, ready = () => this.open && !this.turning && !this.asking;
    const all = new THREE.Mesh(new THREE.BoxGeometry(W * 2, 0.03, H), new THREE.MeshBasicMaterial({ visible: false })); all.position.y = 0.012; all.userData.pickable = true; root.add(all); input.register(all, { cursor: 'hover', label: 'the catalogue', enabled: () => walker.on && !walker.still && !room.busy && !this.open, onClick: () => this.read() });
    for (const s of [-1, 1]) for (const k of [0, 1]) zone(s * (W / 2 - 0.006), (k ? 1 : -1) * H * 0.225 + 0.012, W * 0.72, H * 0.40, { cursor: 'grab', label: () => { const t = this.good(s, k); return t ? this.mine(t) ? `${t.name}, yours` : `${t.name} · ${yen(t.price)}` : ''; }, enabled: () => ready() && !!this.good(s, k), onClick: () => this.order(this.good(s, k), s, k) });
    for (const s of [-1, 1]) zone(s * (W + 0.004), 0, 0.050, H, { label: s < 0 ? 'back' : 'turn the page', enabled: () => ready() && (s < 0 ? this.at > 0 : this.at < SPREADS - 1), onClick: () => this.turn(s) });
    input.on((t, e) => { if (!this.open) return; if (t === 'key') { if (e === 'Escape') this._no ? this._no() : this._shut?.(); if ((e === 'KeyD' || e === 'ArrowRight') && ready()) this.turn(1); if ((e === 'KeyA' || e === 'ArrowLeft') && ready()) this.turn(-1); } }); this._show(); return this;
  }
  mine(g) { return !!this.game.profile.data.papers?.[g.id]; }
  num(s) { return this.at * 2 + (s > 0 ? 1 : 0); }
  good(s, k) { return GOODS[(this.num(s) - 1) * 2 + k]; }
  _edge() { const c = document.createElement('canvas'); c.width = 8; c.height = 64; const x = c.getContext('2d'); for (let i = 0; i < 64; i++) { x.fillStyle = `hsl(40,34%,${68 + Math.random() * 16}%)`; x.fillRect(0, i, 8, 1); } const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return new THREE.MeshStandardMaterial({ map: t, roughness: 0.95 }); }

  /** a sheet of paper hinged at the spine: u runs away from it */
  _sheet() { const g = new THREE.PlaneGeometry(1, 1, NU, 1); return g; }
  _bend(g, a, curl, lift) {
    const P = g.attributes.position, U = g.attributes.uv; let x = 0, y = 0; const X = [0], Y = [0]; for (let i = 0; i < NU; i++) { const u = (i + 0.5) / NU, rise = Math.exp(-u * 9) * 0.75, f = a < PI / 2 ? a + rise * (1 - a / (PI / 2)) : a - rise * (a / (PI / 2) - 1), q = f + curl * (u * u - 0.25); x += Math.cos(q) * W / NU; y += Math.sin(q) * W / NU; X.push(x); Y.push(y); }
    const back = a > PI / 2 && !curl && g.userData.leaf !== 1; for (let j = 0; j < 2; j++) for (let i = 0; i <= NU; i++) { const k = j * (NU + 1) + i; P.setXYZ(k, X[i], lift + Y[i] * (y < 0 ? 0 : 1), (j ? 0.5 : -0.5) * H); U.setXY(k, back ? 1 - i / NU : i / NU, j ? 0 : 1); } P.needsUpdate = U.needsUpdate = true; g.computeVertexNormals();
  }
  tex(n) {
    if (n < 0 || n >= SPREADS * 2) return null; if (!this.pages.has(n)) { const c = document.createElement('canvas'); c.width = PX; c.height = PY; const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; this.pages.set(n, { c, t }); this._draw(n); } return this.pages.get(n).t;
  }
  async _draw(n) {
    const { c, t } = this.pages.get(n), x = c.getContext('2d'), paper = await (this.sheetImg ||= img('/assets/ui/paper.jpg')); x.globalAlpha = 1; x.fillStyle = '#efe6d2'; x.fillRect(0, 0, PX, PY); if (paper) x.drawImage(paper, 0, 0, PX, PY); const left = n % 2 === 0, g = x.createLinearGradient(left ? PX : 0, 0, left ? PX - 120 : 120, 0); g.addColorStop(0, 'rgba(70,46,20,.42)'); g.addColorStop(1, 'rgba(70,46,20,0)'); x.fillStyle = g; x.fillRect(0, 0, PX, PY);
    if (n === 0) {
      write(x, 'House & Box', PX / 2 - 14, 300, { size: 104, align: 'center', seed: 8, color: RED }); pen(x, [[120, 338], [380, 326], [640, 342]], { color: RED, width: 6 }); write(x, 'things for walls', PX / 2 - 14, 440, { size: 54, align: 'center', seed: 2 }); write(x, 'and things for floors', PX / 2 - 14, 510, { size: 54, align: 'center', seed: 5 }); write(x, 'cut from the last roll of each.', PX / 2 - 14, 700, { size: 36, align: 'center', color: PENCIL, seed: 7 }); write(x, 'if you order it, it is yours, and I cut more.', PX / 2 - 14, 750, { size: 32, align: 'center', color: PENCIL, seed: 9, fit: 640 }); write(x, 'G.', 590, 880, { size: 60, seed: 3 });
    } else for (const k of [0, 1]) {
      const d = GOODS[(n - 1) * 2 + k]; if (!d) { if (k) { write(x, 'the rest is still in the wall.', PX / 2, 760, { size: 38, align: 'center', color: PENCIL, seed: 4 }); } continue; } const im = await img(`/assets/decor/${d.src}.webp`), w = 560, h = 312, cx = PX / 2 + (left ? -16 : 16), cy = 216 + k * 496, a = (k ? 1 : -1) * (0.012 + (n % 3) * 0.008), q = 14;
      x.save(); x.translate(cx, cy); x.rotate(a); x.beginPath(); const zig = (x0, y0, x1, y1) => { const L = Math.hypot(x1 - x0, y1 - y0), m = Math.round(L / q), nx = -(y1 - y0) / L, ny = (x1 - x0) / L; for (let i = 0; i <= m; i++) { const f = i / m, o = i % 2 ? 6 : 0; x.lineTo(x0 + (x1 - x0) * f + nx * o, y0 + (y1 - y0) * f + ny * o); } }; zig(-w / 2, -h / 2, w / 2, -h / 2); zig(w / 2, -h / 2, w / 2, h / 2); zig(w / 2, h / 2, -w / 2, h / 2); zig(-w / 2, h / 2, -w / 2, -h / 2); x.closePath(); x.shadowColor = 'rgba(48,30,12,.55)'; x.shadowBlur = 16; x.shadowOffsetX = 3; x.shadowOffsetY = 7; x.fillStyle = '#8a7a62'; x.fill(); x.shadowColor = 'transparent'; x.clip(); if (im) { const s = Math.max(w / im.width, h / im.height) * 1.02; x.drawImage(im, -im.width * s / 2, -im.height * s / 2, im.width * s, im.height * s); } x.restore();
      x.fillStyle = 'rgba(226,204,148,.80)'; for (const [dx, r] of [[-w / 2 + 6, -0.7], [w / 2 - 6, 0.66]]) { x.save(); x.translate(cx + dx, cy - h / 2 + 4); x.rotate(r); x.fillRect(-46, -15, 92, 30); x.restore(); }
      const ty = cy + h / 2 + 62; write(x, d.name, cx - w / 2 + 6, ty, { size: 46, seed: 12 + n * 3 + k, fit: 390 }); write(x, yen(d.price), cx + w / 2 - 6, ty, { size: 42, align: 'right', color: RED, seed: 31 + n + k }); write(x, QUIP[d.id] || '', cx - w / 2 + 6, ty + 46, { size: 31, color: PENCIL, seed: 50 + n + k, fit: 420 }); if (this.mine(d)) { pen(x, tick(cx + w / 2 - 74, ty + 34, 46), { color: RED, width: 8, seed: 3 }); write(x, 'yours', cx + w / 2 - 128, ty + 48, { size: 32, align: 'right', color: RED, seed: 6 }); }
    } t.needsUpdate = true;
  }
  _put(o, n) { const t = this.tex(n); if (o.material.map !== t) { o.material.map = t; o.material.needsUpdate = true; } }
  _show() { this._put(this.flat[0], this.at * 2); this._put(this.flat[1], this.at * 2 + 1); const k = this.at / (SPREADS - 1); this.stack[0].scale.y = 0.45 + 0.55 * k; this.stack[1].scale.y = 1 - 0.55 * k; for (const s of this.stack) s.position.y = 0.003 + 0.006 * s.scale.y; this.tex(this.at * 2 + 2); this.tex(this.at * 2 + 3); }

  /** One leaf goes over: the near side lifts first, the rest follows because it is paper. */
  async turn(s) {
    if (this.turning) return; this.turning = true; const { audio } = this.game, to = this.at + s, L = this.leaf, [f, b] = s > 0 ? [this.at * 2 + 1, to * 2] : [to * 2 + 1, this.at * 2]; this._put(L[0], f); this._put(L[1], b); L[0].geometry.userData.leaf = 1; const flip = L[1].material.map; if (flip) { flip.wrapS = THREE.RepeatWrapping; }
    if (s > 0) this._put(this.flat[1], to * 2 + 1); else this._put(this.flat[0], to * 2); audio.play('page_turn', { vol: 0.34, rate: 0.95 + Math.random() * 0.1 }); this._mirror(L[1], true); for (const o of L) o.visible = true;
    await tween(0.72, (e) => { const k = s > 0 ? e : 1 - e; this._bend(L[0].geometry, Math.max(0.012, Math.min(PI - 0.012, k * PI)), (s > 0 ? -1 : 1) * Math.sin(e * PI) * 1.5, 0.0162); }, E.inOut); this.at = to; this._show(); this._mirror(L[1], false); for (const o of L) o.visible = false; this.turning = false;
  }
  /** the back of the leaf reads the right way round */
  _mirror(o, on) { const m = o.material; m.onBeforeCompile = (sh) => { sh.vertexShader = sh.vertexShader.replace('#include <uv_vertex>', '#include <uv_vertex>\n vMapUv = vec2(1. - uv.x, uv.y);'); }; m.customProgramCacheKey = () => 'leafback'; if (on) m.needsUpdate = true; }

  async read() {
    const { game, room } = this, { walker, rig, input, overlay: ov, audio, engine } = game; if (this.open || room.busy) return; room.busy = true; walker.pause(true); walker.on = false; input.release(); input.unlock(); const was = { p: rig.pos.clone(), t: rig.target.clone(), f: rig.fov ?? engine.camera.fov }; audio.play('cloth', { vol: 0.2 }); if (!this.seen) { this.seen = true; ov.say('House & Box. Nobody ever ordered the last page.', { who: 'The gnome' }); }
    const at = (x, y, z) => this.root.localToWorld(new V3(x, y, z)); tween(1, (e) => { this.lamp.intensity = 0.42 * e; }); engine.focus(0.50, 0.6, 0); await rig.goTo(at(0, 0.485, 0.175), at(0, 0.0, 0.012), { fov: 36, duration: 1.15 }); this.open = true;
    await new Promise((res) => { this._shut = res; this.bye = ov.hint('put it down', { anchor: () => at(-W - 0.072, 0.0, H / 2 - 0.030), choice: () => { if (!this.asking && !this.turning) res(); } }); }); this.bye.remove(); this._shut = null; this.open = false; input.release(); audio.play('page_turn', { vol: 0.2, rate: 0.8 }); tween(0.8, (e) => { this.lamp.intensity = 0.42 * (1 - e); }); ov.purse.classList.add('off'); engine.focus(2.6, 4, 0);
    await rig.goTo(was.p, was.t, { fov: was.f, duration: 0.95 }); walker.on = true; walker.pause(false); room.busy = false; input.lock();
  }
  async order(g, s, k) {
    const { game, room } = this, { profile, overlay: ov, audio, input } = game, data = profile.data; if (!g || this.asking) return; if (this.mine(g)) return ov.say('It is rolled up with your things already.', { who: 'The gnome' }); this.asking = true; input.release(); ov.showYen(data.yen); audio.play('wood_tap', { vol: 0.12, rate: 1.6 });
    const at = (dz) => () => this.root.localToWorld(new V3(s * (W + 0.070), 0.0, (k ? 1 : -1) * H * 0.225 + dz)), hs = []; const yes = await new Promise((res) => { this._no = () => res(false); hs.push(ov.hint(`${yen(g.price)}, order it`, { anchor: at(-0.026), choice: () => res(true) }), ov.hint('no', { anchor: at(0.008), choice: () => res(false) })); }); hs.forEach((h) => h.remove()); this._no = null;
    if (yes && data.yen < g.price) { room.say('poor'); audio.play('wood_tap', { vol: 0.35, rate: 0.55 }); } else if (yes) { data.yen -= g.price; (data.papers ||= {})[g.id] = 1; ov.showYen(data.yen); audio.play('keys', { vol: 0.32, rate: 1.5 }); profile.stat('bought'); profile.store(); (room.new ||= []).push(g.name); await this._draw(this.num(s)); audio.play('pen', { vol: 0.3 }); ov.say(g.wall ? 'I will cut you a roll. Hang it in the plan.' : 'It is heavy. It is already on its way.', { who: 'The gnome' }); }
    setTimeout(() => { if (!this.asking) ov.purse.classList.add('off'); }, 1800); this.asking = false;
  }
}
