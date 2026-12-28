import * as THREE from 'three';
import { B, loadGLTF } from '../core/assets.js';
import { tween, ease as E } from '../game/motion.js';
import { WALLS, WOODS } from '../decor/layout.js';
import { write, pen, tick, RED, PENCIL } from '../ui/sheet.js';
import { Pages, W, H, PX, PY, img } from '../ui/pages.js';

/**
 * "House & Box", the only catalogue the gnome ever kept. It lies on a stool by the ladder: samples of wallpaper and floor cut out with
 * pinking shears and taped in, two to a page. The pages are paper and bend when you turn them; point at a sample to order it.
 */
const V3 = THREE.Vector3, PI = Math.PI, yen = (n) => '¥' + n.toLocaleString('en-US');
const QUIP = { tulip: 'cheerful until June', marigold: 'smells of nothing. checked', thief: 'they took the strawberries', snakeshead: 'not real snakes', peony: 'for a room with a clock', kennet: 'best by one lamp', flora: 'warm on cold days', herring: 'no herring was used', checker: 'pawns not included', diamond: 'like the good café', hexa: 'bees approve', terrazzo: 'hides every crumb', terracotta: 'warm under bare feet' };
const GOODS = [...WALLS.filter((r) => r[5]).map((r) => ({ id: r[0], name: r[1], price: r[5], src: `paper_${r[0]}`, wall: 1 })), ...WOODS.filter((r) => r[5]).map((r) => ({ id: r[0], name: r[1], price: r[5], src: `fl_${r[4].tex}_d` }))], N = 1 + Math.ceil(GOODS.length / 2), SPREADS = Math.ceil(N / 2);

export class Book extends Pages {
  constructor(room) { super(SPREADS); this.room = room; this.game = room.game; }
  async load() {
    const { room, game } = this, g = await loadGLTF('/assets/decor/stool.glb'), st = g.scene.clone(true), b = new THREE.Box3().setFromObject(st, true); st.position.copy(B(0.69, 0.50, 0)); st.rotation.y = 0.5; st.traverse((m) => { if (m.isMesh) { m.raycast = () => {}; m.material = m.material.clone(); m.material.envMapIntensity = 0.8; } }); room.scene.add(st);
    // where the stool keeps the light off the floor
    const sh = new THREE.Mesh(new THREE.PlaneGeometry(0.62, 0.62), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, vertexShader: 'varying vec2 vU; void main() { vU = uv * 2. - 1.; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }', fragmentShader: 'varying vec2 vU; void main() { gl_FragColor = vec4(0., 0., 0., .62 * pow(max(0., 1. - length(vU)), 1.5)); }' })); sh.rotation.x = -PI / 2; sh.position.copy(B(0.69, 0.50, 0.004)); sh.raycast = () => {}; room.scene.add(sh);
    const root = this.root = new THREE.Group(); root.position.copy(B(0.69, 0.50, b.max.y - 0.004)); root.rotation.y = PI - 0.14; room.scene.add(root);
    this._bind(root, 0x5a2018);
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

  async _draw(n) {
    const { x, t, left } = await this._paper(n);
    if (n === 0) {
      write(x, 'House & Box', PX / 2 - 14, 300, { size: 104, align: 'center', seed: 8, color: RED }); pen(x, [[120, 338], [380, 326], [640, 342]], { color: RED, width: 6 }); write(x, 'things for walls', PX / 2 - 14, 440, { size: 54, align: 'center', seed: 2 }); write(x, 'and things for floors', PX / 2 - 14, 510, { size: 54, align: 'center', seed: 5 }); write(x, 'cut from the last roll of each.', PX / 2 - 14, 700, { size: 36, align: 'center', color: PENCIL, seed: 7 }); write(x, 'if you order it, it is yours, and I cut more.', PX / 2 - 14, 750, { size: 32, align: 'center', color: PENCIL, seed: 9, fit: 640 }); write(x, 'G.', 590, 880, { size: 60, seed: 3 });
    } else for (const k of [0, 1]) {
      const d = GOODS[(n - 1) * 2 + k]; if (!d) { if (k) { write(x, 'the rest is still in the wall.', PX / 2, 760, { size: 38, align: 'center', color: PENCIL, seed: 4 }); } continue; } const im = await img(`/assets/decor/${d.src}.webp`), w = 560, h = 312, cx = PX / 2 + (left ? -16 : 16), cy = 216 + k * 496, a = (k ? 1 : -1) * (0.012 + (n % 3) * 0.008), q = 14;
      x.save(); x.translate(cx, cy); x.rotate(a); x.beginPath(); const zig = (x0, y0, x1, y1) => { const L = Math.hypot(x1 - x0, y1 - y0), m = Math.round(L / q), nx = -(y1 - y0) / L, ny = (x1 - x0) / L; for (let i = 0; i <= m; i++) { const f = i / m, o = i % 2 ? 6 : 0; x.lineTo(x0 + (x1 - x0) * f + nx * o, y0 + (y1 - y0) * f + ny * o); } }; zig(-w / 2, -h / 2, w / 2, -h / 2); zig(w / 2, -h / 2, w / 2, h / 2); zig(w / 2, h / 2, -w / 2, h / 2); zig(-w / 2, h / 2, -w / 2, -h / 2); x.closePath(); x.shadowColor = 'rgba(48,30,12,.55)'; x.shadowBlur = 16; x.shadowOffsetX = 3; x.shadowOffsetY = 7; x.fillStyle = '#8a7a62'; x.fill(); x.shadowColor = 'transparent'; x.clip(); if (im) { const s = Math.max(w / im.width, h / im.height) * 1.02; x.drawImage(im, -im.width * s / 2, -im.height * s / 2, im.width * s, im.height * s); } x.restore();
      x.fillStyle = 'rgba(226,204,148,.80)'; for (const [dx, r] of [[-w / 2 + 6, -0.7], [w / 2 - 6, 0.66]]) { x.save(); x.translate(cx + dx, cy - h / 2 + 4); x.rotate(r); x.fillRect(-46, -15, 92, 30); x.restore(); }
      const ty = cy + h / 2 + 62; write(x, d.name, cx - w / 2 + 6, ty, { size: 46, seed: 12 + n * 3 + k, fit: 390 }); write(x, yen(d.price), cx + w / 2 - 6, ty, { size: 42, align: 'right', color: RED, seed: 31 + n + k }); write(x, QUIP[d.id] || '', cx - w / 2 + 6, ty + 46, { size: 31, color: PENCIL, seed: 50 + n + k, fit: 420 }); if (this.mine(d)) { pen(x, tick(cx + w / 2 - 74, ty + 34, 46), { color: RED, width: 8, seed: 3 }); write(x, 'yours', cx + w / 2 - 128, ty + 48, { size: 32, align: 'right', color: RED, seed: 6 }); }
    } t.needsUpdate = true;
  }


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
