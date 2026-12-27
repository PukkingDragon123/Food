import * as THREE from 'three';
import { Sheet } from './sheet.js';

const v3 = new THREE.Vector3();
const div = (cls, parent, html = '') => { const e = document.createElement('div'); e.className = cls; if (html) e.innerHTML = html; parent?.appendChild(e); return e; };
const WORDS = { best: 'perfect', perfect: 'perfect', good: 'good', nice: 'nice', soft: 'a little harder', hard: 'too hard', bad: 'too much', unlock: 'yours', done: 'done', ready: 'ready' };
const at = (a) => (typeof a === 'function' ? a() : a);

/**
 * Floating words and nothing round them: a subtitle when somebody speaks, what to do beside the thing you do it to, a number beside
 * the hand while you pour or count, which step you are on in the corner, how it went. No frames, no panels, no gauges.
 * The recipe itself is on paper (sheet.js); everything that wants judging is in the food.
 */
export class Overlay {
  constructor(engine, audio) {
    this.engine = engine; this.audio = audio;
    this.world = document.getElementById('world-ui'); this.hud = document.getElementById('hud');
    this.items = new Set();
    const k = () => document.documentElement.style.setProperty('--k', this.k = Math.max(0.8, Math.min(1.7, Math.min(innerHeight / 740, innerWidth / 1240)))); k(); addEventListener('resize', k);      // everything grows with the window
    this.fader = div('', document.body); this.fader.id = 'fader';
    this.talk = div('talk', this.hud); this.subs = div('subs', this.talk); this.help = div('help', this.talk); this.num = div('num', this.world); this.where = div('where', this.hud, '<b></b><span></span>');
    this.purse = div('purse off', this.hud, '<div class="money"><span>0</span></div><div class="plus"></div>');
    this.sheet = new Sheet(this); this.idle = 0; this.sx = 0; this.sy = 0;
    engine.add((dt) => this.update(dt));
  }

  project(p, cam = this.engine.camera) {
    v3.copy(p).project(cam);
    return { x: (v3.x * 0.5 + 0.5) * innerWidth, y: (-v3.y * 0.5 + 0.5) * innerHeight, behind: v3.z > 1 };
  }

  // ------------------------------------------------------------ speech
  /** A subtitle. Resolves when it has gone. */
  say(text, { duration, voice = null, who = null } = {}) {
    for (const it of this.items) if (it.kind === 'note') this._remove(it, true);
    const el = div('sub', this.subs); el.textContent = text; if (who) { const n = div('who', el); n.textContent = who; el.prepend(n); } void el.offsetWidth; el.classList.add('on');
    const it = { kind: 'note', el, t: 0, life: duration ?? Math.max(2.6, text.length * 0.062 + 1.6), voice, beat: 0, beats: Math.min(14, Math.ceil(text.length / 5)) };
    this.items.add(it); return new Promise((res) => { it.done = res; });
  }

  // ------------------------------------------------------------ help
  /** One short line of help, floating over the thing it is about (bottom centre if it is about nothing in particular); `circle` puts a soft dot on the thing itself, `arrowTo` lets the dot drift to where it goes. */
  hint(text, { anchor, life = Infinity, arrowTo = null, circle = 0, choice = null, onEnter = null } = {}) {
    const el = div(anchor ? 'do float' : 'do', anchor ? this.world : this.help, `<span class="t">${text || ''}</span>`), it = { kind: 'hint', el, anchor, life, t: 0, arrowTo, circle, seen: 0, choice };
    if (choice) { el.classList.add('choice'); el.onpointerdown = (e) => { e.stopPropagation(); this.audio?.play('wood_tap', { vol: 0.2, rate: 1.7 }); choice(); }; el.onpointerenter = () => onEnter?.(); }        // words you can take: they stand side by side, right where they are put
    if (circle || arrowTo) it.dot = div('mark', this.world);
    this.items.add(it); this.idle = 0; return { remove: () => this._remove(it), el };
  }

  /** The movement itself, shown once by a dot that makes it; it stops as soon as you start. */
  gesture(kind, { anchor, size = 70, life = Infinity } = {}) {
    const it = { kind: 'gesture', anchor, size, life, t: 0, type: kind, dot: div('mark move', this.world) };
    this.items.add(it); return { remove: () => this._remove(it) };
  }

  _remove(it) {
    if (!this.items.has(it)) return;
    this.items.delete(it); for (const e of [it.el, it.dot]) if (e) { e.classList.remove('on'); e.classList.add('gone'); setTimeout(() => e.remove(), 380); }
    if (it.done) setTimeout(it.done, 200);
  }
  clearHints() { for (const it of [...this.items]) if (it.kind !== 'note') this._remove(it); }
  keepClear() {}

  /** One plain number beside the work, for what has no display of its own. null: gone, if it is still yours. */
  number(html, who) {
    if (html == null) { if (this.numOf === who) { this.numOf = null; this.num.classList.remove('on'); } return; }
    if (this.numOf !== who || this._num !== html) { this.numOf = who; this._num = html; this.num.innerHTML = html; } this.num.classList.add('on');
  }

  update(dt) {
    const I = this.input, P = I?.px; if (P) { this.idle = I.down || Math.abs(P.x - this.sx) + Math.abs(P.y - this.sy) > 2 ? 0 : this.idle + dt; this.sx = P.x; this.sy = P.y; }
    let top = null; for (const it of this.items) if (it.kind === 'hint' && !it.choice && it.el.firstChild?.textContent !== '') top = it;          // the newest word of help is the only one
    for (const it of [...this.items]) {
      it.t += dt; if (it.t > it.life) { this._remove(it); continue; }
      if (it.kind === 'note') { if (it.voice && it.beat < it.beats && it.t > it.beat * 0.11) { it.beat++; this.audio?.play(it.voice, { vol: 0.13, rate: 1.5 + Math.random() * 0.5, verb: false, bus: 'voice' }); } continue; }
      if (it.kind === 'hint') {
        const on = it === top || !!it.choice, a = it.anchor && on ? at(it.anchor) : null, s = a && this.project(a); it.el.classList.toggle('on', on && !(s && s.behind)); it.el.classList.toggle('quiet', !!I?.down);      // while you work it steps back
        if (s) {
          const k = this.k, w = it.w ||= it.el.offsetWidth / 2 + 16, X = Math.max(w, Math.min(innerWidth - w, s.x)), Y = Math.max(66 * k, Math.min(innerHeight - 118 * k, s.y - (it.choice ? 0 : Math.max(30, it.circle || 0) + 34) * k)) + Math.sin(it.t * 1.9) * 3 * k, q = it.at ? 1 - Math.exp(-dt * 12) : 1; it.at ||= { x: X, y: Y };
          it.at.x += (X - it.at.x) * q; it.at.y += (Y - it.at.y) * q; it.el.style.transform = `translate(${it.at.x.toFixed(1)}px, ${it.at.y.toFixed(1)}px) translate(-50%, -50%)`;
        }
      }
      if (!it.dot) continue;
      const a = it.anchor ? at(it.anchor) : null, s = a ? this.project(a) : { x: innerWidth / 2, y: innerHeight / 2 }; let x = s.x, y = s.y, o = s.behind ? 0 : 1;
      if (it.kind === 'gesture') { [x, y, o] = this._trace(it, s, o); if (I?.down) o = 0; }
      else if (it.arrowTo) { const b = this.project(at(it.arrowTo)), u = (it.t * 0.55) % 1, e = u * u * (3 - 2 * u); x += (b.x - x) * e; y += (b.y - y) * e - Math.sin(e * Math.PI) * 26; o *= Math.min(1, Math.min(u, 1 - u) * 7); if (I?.down) o = 0; }
      else if (P && Math.hypot(P.x - x, P.y - y) < 54 * this.k) o = 0;                      // you found it
      it.o = (it.o || 0) + (o - (it.o || 0)) * Math.min(1, dt * 9); it.dot.style.opacity = it.o.toFixed(3); it.dot.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`;
    }
    if (this.numOf && P) this.num.style.transform = `translate(${(P.x + 50 * this.k).toFixed(0)}px, ${(P.y - 34 * this.k).toFixed(0)}px)`;
  }

  _trace(it, s, o) {
    const S = it.size, u = (it.t * 0.8) % 1, e = u * u * (3 - 2 * u), swing = Math.sin(it.t * 3), fade = Math.min(1, Math.min(u, 1 - u) * 7);
    switch (it.type) {
      case 'circle': { const a = it.t * 4; return [s.x + Math.cos(a) * S, s.y + Math.sin(a) * S * 0.5, o]; }
      case 'drag-down': return [s.x, s.y + (e * 2 - 1) * S, o * fade];
      case 'drag-up': return [s.x, s.y - (e * 2 - 1) * S, o * fade];
      case 'drag-right': return [s.x + (e * 2 - 1) * S, s.y, o * fade];
      case 'back-forth': return [s.x + swing * S, s.y, o];
      case 'tilt': { const a = -1.77 + (swing * 0.5 + 0.5) * 1.3; return [s.x - Math.cos(a) * S, s.y + Math.sin(a) * S, o]; }
      default: return [s.x, s.y - Math.abs(Math.sin(it.t * 4)) * 14, o];
    }
  }

  // ------------------------------------------------------------ the recipe, on paper
  /** Which line you are on, floating in the corner. */
  setStep(i, data = null) {
    const st = data?.R?.steps?.[i - 1]; this.where.classList.toggle('on', !!st); if (!st) return; const [b, s] = this.where.children; if (s.textContent === st[1]) return;
    b.textContent = `${data.R.name}  ${i}/${data.R.steps.length}`; s.textContent = st[1]; s.style.animation = 'none'; void s.offsetWidth; s.style.animation = '';
  }
  hideSteps(on = true) { this.where.classList.toggle('away', on); }
  /** The recipe, read before you commit. Resolves true to cook it, false to look at another. */
  recipeBoard(id, R) { return this.sheet.show('recipe', { id, R }); }
  /** The dish, how it went, what it earned. */
  result(data) { return this.sheet.show('slip', data); }

  // ------------------------------------------------------------ money: only where you spend it
  showYen(total) {
    const num = this.purse.querySelector('.money span'), to = Math.round(total), from = this._yen ?? to, t0 = performance.now(); this._yen = to; this.purse.classList.remove('off'); if (from === to) { num.textContent = `¥${to.toLocaleString('en-US')}`; return; }
    const run = (t) => { const k = Math.min(1, (t - t0) / 700); num.textContent = `¥${Math.round(from + (to - from) * (1 - (1 - k) ** 3)).toLocaleString('en-US')}`; if (k < 1 && this._yen === to) requestAnimationFrame(run); }; requestAnimationFrame(run);
  }
  skyNews() {}

  /** Pointer manners for anything clickable in the interface: the pointer reacts, and the world underneath does not. */
  _ui(root) {
    const c = document.getElementById('cursor');
    for (const b of root.querySelectorAll('button')) { b.addEventListener('pointerenter', () => { c.classList.add('hover'); this.audio?.play('wood_tap', { vol: 0.1, rate: 1.8 }); }); b.addEventListener('pointerleave', () => c.classList.remove('hover')); b.addEventListener('click', () => c.classList.remove('hover')); }
    root.addEventListener('pointermove', (e) => { c.style.transform = `translate(${e.clientX}px, ${e.clientY}px)`; });
  }

  // ------------------------------------------------------------ how it went: the pointer knows, and a small sound
  feel(how) {
    const good = ['best', 'perfect', 'good', 'nice', 'done', 'ready', 'unlock'].includes(how), best = how === 'best' || how === 'perfect';
    this.pointer?.feel(good ? 'excited' : how === 'soft' ? 'confused' : 'surprised', 1.2); if (good) this.audio?.play('ceramic_clink', { vol: best ? 0.2 : 0.1, rate: best ? 1.5 : 1.2, verb: false });
  }
  /** ...and one floating word, where it happened. */
  word(name, x, y) {
    this.feel(name); const t = WORDS[name]; if (!t) return; const P = this.input?.px || { x: innerWidth / 2, y: innerHeight / 2 }; if (x == null) { x = P.x; y = P.y - 64 * this.k; }
    this._say?.remove(); const e = this._say = div(`word ${name === 'best' || name === 'perfect' ? 'best' : ''}`, this.world, t); e.style.left = Math.max(80, Math.min(innerWidth - 80, x)) + 'px'; e.style.top = Math.max(90, Math.min(innerHeight - 160, y)) + 'px'; setTimeout(() => e.remove(), 1500);
  }

  // ------------------------------------------------------------ captions & fades
  caption(text, jp = '', life = 3.5) {
    const el = div('caption gone', this.hud, `<div>${text}</div>`); requestAnimationFrame(() => el.classList.remove('gone'));
    return new Promise((res) => setTimeout(() => { el.classList.add('gone'); setTimeout(() => { el.remove(); res(); }, 600); }, life * 1000));
  }
  fade(on, ms = 1100) {
    this.fader.style.transitionDuration = ms + 'ms'; this.fader.classList.toggle('on', on);
    return new Promise((r) => setTimeout(r, ms));
  }
}
