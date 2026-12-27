import * as THREE from 'three';
import { url } from './icons.js';
import { CookieRow } from './row.js';
import { Goo, Pot, GOO } from './goo.js';

/**
 * Timing games played on a kitchen timer. They never replace the real thing: the dial only decides how hard the egg
 * meets the rim or how well the whisk keeps its rhythm, and the kitchen's own physics does the rest.
 */
const R_MID = 215, R_IN = 184;                 // the dial picture is 520 wide: groove centre and inner edge
const el = (cls, parent, html = '') => { const e = document.createElement('div'); e.className = cls; e.innerHTML = html; parent?.appendChild(e); return e; };
const v4 = new THREE.Vector4(), m4 = new THREE.Matrix4();

class Dial {
  constructor(ov, { art = true } = {}) {
    this.ov = ov; (ov.gauges ||= new Set()).add(this); this.root = el('qte'); ov.world.prepend(this.root); this.in = el('in', this.root); el('l base', this.in);
    this.zones = el('', this.in); if (art) this.artEl = el('art idle', this.in); this.pinEl = el('pin', this.in); this.pin(-135);
  }
  /** zones: [{ kind: good|best|bad, a: from, w: width }] in degrees, 0 at the top, clockwise */
  setZones(list) {
    if (this.zones.childElementCount !== list.length) this.zones.innerHTML = list.map((z) => `<div class="l ${z.kind}"></div>`).join('');
    list.forEach((z, i) => { const s = this.zones.children[i].style; s.setProperty('--a', z.a.toFixed(1)); s.setProperty('--w', z.w.toFixed(1)); });
  }
  pin(deg, k = 1) { const a = deg * Math.PI / 180; this.pinEl.style.transform = `translate(${Math.sin(a) * R_MID}px, ${-Math.cos(a) * R_MID}px) rotate(${deg}deg) scale(${k})`; }
  art(name, hit = false) { this.artEl.style.backgroundImage = `url(${url(name)})`; if (hit) { this.artEl.classList.remove('idle', 'hit'); void this.artEl.offsetWidth; this.artEl.classList.add('hit'); setTimeout(() => this.artEl.classList.add('idle'), 330); } }
  at(x, y, k) { this.x = x; this.y = y; this.root.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) scale(${k})`; }
  /** Lay the dial flat in the world around c: the same perspective the kitchen is drawn with. */
  lay(c, metresPerPx, cam) {
    m4.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse); const W = innerWidth, H = innerHeight;
    const col = (x, y, z, w) => { v4.set(x, y, z, w).applyMatrix4(m4); return [(v4.x * 0.5 + v4.w * 0.5) * W, (-v4.y * 0.5 + v4.w * 0.5) * H, v4.w]; };
    const u = col(metresPerPx, 0, 0, 0), v = col(0, 0, metresPerPx, 0), t = col(c.x, c.y, c.z, 1), n = 1 / t[2], f = (q) => (q * n).toFixed(8);
    this.root.style.transform = `matrix3d(${f(u[0])},${f(u[1])},0,${f(u[2])},${f(v[0])},${f(v[1])},0,${f(v[2])},0,0,1,0,${f(t[0])},${f(t[1])},0,1)`;
  }
  solid() { return [this.in]; }
  /** The dish was left: gone at once. */
  drop() { this.ov.gauges.delete(this); this.gone = true; this.off?.(); this.root.remove(); }
  remove() { this.ov.gauges.delete(this); this.root.classList.add('hide'); setTimeout(() => this.root.remove(), 320); }
}

/** How hard to hit the egg: the brass knob runs up and down the dial, press while it is on the amber. */
export class EggDial extends Dial {
  constructor(ov, engine, anchor) {
    super(ov); ov.dial = this; this.t = 0; this.v = 0; this.perk = window.game?.profile.data.unlocked.sky_eggs ? 0.045 : 0; this.tries = 0; this.art('egg_0'); this._zones(); this.frozen = 0;
    this.off = engine.add((dt) => {
      const s = ov.project(anchor()), k = Math.min(0.68, innerHeight / 1080 * 0.72); this.at(s.x - 372 * k / 0.68, s.y + 20, k);
      if (this.frozen > 0) { this.frozen -= dt; return; }
      this.t += dt * (0.62 + 0.05 * this.tries); const p = this.t % 2, tri = p < 1 ? p : 2 - p; this.v = tri * tri * (3 - 2 * tri); this.pin(-135 + this.v * 270, 1 + Math.sin(this.t * 9) * 0.05);
    });
  }
  _zones() { const g = Math.min(0.12, this.tries * 0.05); this.lo = 0.45 - g; this.hi = 0.79; this.b0 = 0.57 - g * 0.3 - this.perk; this.b1 = 0.69 + this.perk * 0.6; const A = (v) => -135 + v * 270; this.setZones([{ kind: 'good', a: A(this.lo), w: (this.hi - this.lo) * 270 }, { kind: 'best', a: A(this.b0), w: (this.b1 - this.b0) * 270 }, { kind: 'bad', a: A(this.hi), w: (1 - this.hi) * 270 }]); }
  /** Where the knob is right now: soft | good | best | hard */
  read() { const v = this.v; return v < this.lo ? 'soft' : v > this.hi ? 'hard' : v >= this.b0 && v <= this.b1 ? 'best' : 'good'; }
  hold(s) { this.frozen = s; }
  /** A real flick of the wrist moves the knob too, so both ways of cracking teach the same thing. */
  flick(speed) { this.v = THREE.MathUtils.clamp(speed < 0.32 ? speed / 0.32 * 0.42 : 0.5 + (speed - 0.32) / 1.38 * 0.29, 0, 1); this.pin(-135 + this.v * 270, 1.2); this.frozen = 0.5; }
  show(how) {
    const y = this.y - 190 * 0.7;
    if (how === 'soft') { this.tries++; this._zones(); this.art('egg_1', true); this.ov.word('soft', this.x, y, 70); }
    else if (how === 'hard') { this.art('egg_x', true); this.ov.word('oops', this.x, y, 82); }
    else { this.art('egg_2', true); this.ov.word(how === 'best' ? 'perfect' : 'nice', this.x, y, 84); this.ov.burst(this.x, this.y, 'star', how === 'best' ? 12 : 6, 150); }
  }
  open() { this.art('egg_3', true); }
  remove() { this.off(); super.remove(); }
}

/**
 * A dial for one job: pours, pushes, thickness, colour in the oven. The picture in the middle is the food itself, changing as you go.
 *   zones: [[kind, from, to]] in the units of `max`; frames: pictures that melt into one another, or art: one picture.
 */
export class SkillDial extends Dial {
  constructor(ov, engine, { anchor, side = -1, frames = null, art = null, max = 1, zones = [], read = '', size = 1, gap = 330 }) {
    super(ov); this.engine = engine; this.max = max; this.v = 0; this.shown = 0; this.p = 0; ov.dial = this; this.artEl.classList.toggle('icon', !!art);
    if (frames) { this.artEl.remove(); this.artEl = el('art idle frames', this.in, frames.map((f, i) => `<i style="background-image:url(${url(f)});opacity:${i ? 0 : 1}"></i>`).join('')); this.in.insertBefore(this.artEl, this.pinEl); this.fr = [...this.artEl.children]; } else this.art(art);
    if (art && GOO[art]) {                                                    // poured things pile up in a real little bowl, the bag or jug stands beside it
      this.goo = new Goo(GOO[art], true); const c = this.goo.cv; c.className = 'goo'; this.in.insertBefore(c, this.artEl); this.artEl.classList.add('side'); this.poured = 0; this.gt = 0;
    }
    this.readEl = el('read tag dark', this.in); this.text(read); this.zone(zones);
    this.off = engine.add((dt) => {
      const s = ov.project(anchor()), k = Math.min(0.68, innerHeight / 1080 * 0.72) * size, r = 262 * k, U = ov.k || 1, x = Math.max(r + 14, Math.min(innerWidth - r - 14, s.x + side * gap * k / 0.68)), y = Math.max(r + 128 * U, Math.min(innerHeight - r - 34 * U, s.y + 10)); this.at(x, y, k);
      this.shown += (this.v - this.shown) * (1 - Math.exp(-dt * 16)); this.pin(this._deg(Math.max(0, Math.min(this.max, this.shown))), this.beat ? 1 + Math.sin((this.bt = (this.bt || 0) + dt) * 10) * 0.05 : 1);
      if (this.goo) { const d = Math.max(0, this.shown - this.poured) / this.max; if (d > 1e-5) { this.gt += dt; this.poured = this.shown; const t = this.gt, r = 0.13 + 0.10 * Math.sin(t * 1.7); this.goo.amount += d; this.goo.pour(Math.cos(t * 10) * r + 0.14 * Math.sin(t * 2.3), Math.sin(t * 10) * r + 0.12 * Math.cos(t * 1.9), d * 1.7); } this.goo.update(dt); }
      if (this.fr) { const f = this.p * (this.fr.length - 1); this.fr.forEach((e, i) => { e.style.opacity = i === 0 ? 1 : THREE.MathUtils.clamp(f - i + 1, 0, 1); }); }
    });
  }
  _deg(v) { return -135 + v / this.max * 270; }
  zone(list) { this.z = list; this.setZones(list.map(([kind, a, b]) => ({ kind, a: this._deg(a), w: Math.max(0, this._deg(b) - this._deg(a)) }))); }
  text(html) { if (html === this._html) return; this._html = html; this.readEl.innerHTML = html; this.readEl.style.display = html ? '' : 'none'; }
  /** the pin, how far the picture has got (0..1), what the plate says */
  set(v, p = null, html = null) { this.v = v; if (p != null) this.p = p; if (html != null) this.text(html); return this; }
  /** Which zone a value lies in: the narrow amber wins over the green around it. */
  read(v = this.v) { let how = null; for (const [k, a, b] of this.z) if (v >= a && v <= b && (how == null || k === 'best' || (k === 'bad' && how !== 'best'))) how = k; return how; }
  cheer(how, h = 84) {
    const y = this.y - 190 * 0.7; this.artEl.classList.remove('idle', 'hit'); void this.artEl.offsetWidth; this.artEl.classList.add('hit'); setTimeout(() => { this.artEl.classList.remove('hit'); this.artEl.classList.add('idle'); }, 330);
    if (how === 'best' || how === 'good') { this.ov.word(how === 'best' ? 'perfect' : 'nice', this.x, y, h); this.ov.burst(this.x, this.y, 'star', how === 'best' ? 12 : 6, 150); } else if (how) this.ov.word(how, this.x, y, h * 0.9); return how;
  }
  remove(wait = 0) { if (this.gone) return; this.gone = true; setTimeout(() => { this.off(); super.remove(); }, wait); }
}

/** A long brass bar along the bottom with the work itself at its left end; beads count pieces, a number counts a streak. */
export class Meter {
  constructor(ov, { frames = null, icon = null, beads = 0, cap = '' }) {
    this.ov = ov; this.n = beads; this.root = el('meter off' + (beads ? ' count' : ''), ov.hud, `<div class="bowl${icon ? ' one' : ''}">${(frames || [icon]).map((f, i) => `<i style="background-image:url(${url(f)});opacity:${i ? 0 : 1}"></i>`).join('')}</div><div class="bar"><div class="combo"></div></div>`);
    this.fr = [...this.root.querySelectorAll('.bowl i')]; this.barEl = this.root.querySelector('.bar'); this.row = new CookieRow(this.barEl, beads || 8); this.comboEl = this.root.querySelector('.combo'); this.pic = this.root.querySelector('.bowl'); if (cap) { this.capEl = el('cap tag dark', this.root, cap); }
    requestAnimationFrame(() => this.root.classList.remove('off')); this.set(0); (ov.gauges ||= new Set()).add(this);
  }
  set(p, cap = null) {
    p = THREE.MathUtils.clamp(p, 0, 1); this.p = p; if (!this.n) this.row.set(p); const f = p * (this.fr.length - 1); this.fr.forEach((e, i) => { e.style.opacity = i === 0 ? 1 : THREE.MathUtils.clamp(f - i + 1, 0, 1); });
    if (cap != null && cap !== this._cap) { this._cap = cap; (this.capEl ||= el('cap tag dark', this.root)).innerHTML = cap; }
  }
  count(k) { this.row.els.forEach((_, i) => this.row.bake(i, i < k ? 1 : 0)); this.bump(); }
  bump() { this.pic.classList.remove('hit'); void this.pic.offsetWidth; this.pic.classList.add('hit'); }
  combo(n) { this.comboEl.textContent = n > 1 ? 'x' + n : ''; this.comboEl.classList.remove('hit'); void this.comboEl.offsetWidth; if (n > 1) this.comboEl.classList.add('hit'); }
  solid() { return [this.root]; }
  drop() { this.ov.gauges.delete(this); this.root.remove(); }
  remove(wait = 500) { this.ov.gauges.delete(this); setTimeout(() => this.root.classList.add('off'), wait); setTimeout(() => this.root.remove(), wait + 700); }
}

/** Keep the whisk inside the amber arc as it runs round the bowl: the closer you follow, the faster it comes together. */
export class WhiskRing {
  constructor(ov, engine, audio, { center, rim = 0.083, y = 0.082, bowl = true, speed = 4.4, frames = 'bowl', wsk = true }) {
    ov.ring = this; (ov.gauges ||= new Set()).add(this); this.ov = ov; this.audio = audio; this.engine = engine; this.dial = new Dial(ov, { art: false }); this.c = center; this.mpp = rim * 1.1 / R_IN; this.y = y; this.a = 0; this.dir = 1; this.sync = 0; this.turn = 0; this.combo = 0; this.inside = 0; this.total = 0; this.base = speed; this.lost = 0; this.prev = null; this.p = 0;
    this.dial.pinEl.remove(); this.heart = el('pin3', ov.world); ov.world.prepend(this.heart); ov.world.prepend(this.dial.root);
    if (bowl) {                                                              // the same mix in small, in the corner: it thickens under your hand
      this.c0 = center; this.rim = rim; this.pot = new Pot(ov, engine, { kind: GOO[frames] || frames, whisk: wsk }); this.meter = this.pot.el; el('cap tag dark', this.meter, 'Follow the amber'); this.comboEl = el('combo', this.meter);
    }
  }
  /** tip: world position of the whisk; returns how much the work is worth this frame (1 = just stirring, up to 1.9 in rhythm) */
  update(dt, tip, holding, p) {
    const w = 96 - 26 * p + (window.game?.profile.data.unlocked.sky_round ? 22 : 0), omega = this.base * (1 + 0.35 * p), dx = tip.x - this.c.x, dz = tip.z - this.c.z, r = Math.hypot(dx, dz), me = Math.atan2(dx, -dz);
    let vel = 0; if (this.prev != null) { vel = Math.atan2(Math.sin(me - this.prev), Math.cos(me - this.prev)); } this.prev = me;
    if (holding && Math.abs(vel) > 0.002 && this.sync < 0.3 && Math.sign(vel) !== this.dir) { this.back = (this.back || 0) + dt; if (this.back > 0.25) { this.dir = Math.sign(vel); this.back = 0; } } else this.back = 0;    // it runs whichever way you like to stir
    this.a += this.dir * omega * dt * (holding ? 1 : 0.45);
    let diff = Math.atan2(Math.sin(me - this.a), Math.cos(me - this.a)); const half = w / 2 * Math.PI / 180;
    if (holding && Math.abs(diff) > half * 1.8 && this.lost > 0.55) { this.a = me; diff = 0; this.lost = 0; }         // lost it for good: it comes to you
    const ok = holding && r > 0.014 && Math.abs(diff) < half; this.lost = ok ? 0 : this.lost + dt;
    this.sync += ((ok ? 1 : 0) - this.sync) * (1 - Math.exp(-dt * (ok ? 5 : 9))); if (holding) { this.total += dt; if (ok) this.inside += dt; }
    if (ok) { this.turn += Math.abs(vel); if (this.turn > 6.283) { this.turn -= 6.283; this._combo(this.combo + 1); } } else if (this.lost > 0.6 && this.combo) { this._combo(0); this.turn = 0; }
    const deg = (x) => x * 180 / Math.PI; this.dial.setZones([{ kind: 'best', a: deg(this.a) - w / 2, w }]); const rr = R_MID * this.mpp, hp = this.ov.project(new THREE.Vector3(this.c.x + Math.sin(me) * rr, this.c.y + this.y, this.c.z - Math.cos(me) * rr)); this.heart.style.transform = `translate(${hp.x.toFixed(1)}px, ${hp.y.toFixed(1)}px) scale(${ok ? 1.12 + Math.sin(this.a * 6) * 0.06 : 0.86})`; this.heart.classList.toggle('lost', !ok);
    this.dial.lay(new THREE.Vector3(this.c.x, this.c.y + this.y, this.c.z), this.mpp, this.engine.camera);
    this.pot?.stir(dx / (this.rim * 0.87), dz / (this.rim * 0.87), holding, p, dt);
    return 1 + 0.9 * this.sync;
  }
  _combo(n) {
    this.combo = n; if (!this.comboEl) return;
    this.comboEl.textContent = n > 1 ? 'x' + n : ''; this.comboEl.classList.remove('hit'); void this.comboEl.offsetWidth; if (n) this.comboEl.classList.add('hit');
    if (n) this.audio.play('ceramic_clink', { vol: 0.14, rate: 1 + Math.min(1, n * 0.09) });
    if (n === 3 || n === 7) { const s = this.ov.project(this.c); this.ov.word(n === 7 ? 'perfect' : 'nice', s.x, s.y - innerHeight * 0.3, 84); }
  }
  solid() { return this.meter ? [this.meter] : []; }
  drop() { this.ov.gauges.delete(this); this.dial.drop(); this.heart.remove(); this.pot?.drop(); }
  /** 'best' | 'good' | 'ok' */
  finish(x) {
    const q = this.total > 0.4 ? this.inside / this.total : 0, how = q > 0.72 ? 'best' : q > 0.4 ? 'good' : 'ok'; this.dial.remove(); this.heart.remove();
    if (this.pot) { this.pot.goo.set(1); this.pot.stir(this.pot.wx, this.pot.wy, false, 1, 0.02); this.pot.remove(1100); }
    this.ov.gauges.delete(this); const s = this.ov.project(this.c); this.ov.word(how === 'best' ? 'perfect' : 'done', s.x, s.y - innerHeight * 0.28, 96); if (how !== 'ok') this.ov.burst(s.x, s.y, 'star', how === 'best' ? 14 : 7, 200);
    return how;
  }
}
