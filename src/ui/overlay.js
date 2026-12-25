import * as THREE from 'three';
import { brush, center, arrow, scribbleCircle, rng } from './ink.js';

const NS = 'http://www.w3.org/2000/svg';
const v3 = new THREE.Vector3();

/** Handwritten, physical-feeling overlay: speech scraps, ink hints, arrows, notepad, purse, captions. */
export class Overlay {
  constructor(engine, audio) {
    this.engine = engine;
    this.audio = audio;
    this.world = document.getElementById('world-ui');
    this.hud = document.getElementById('hud');
    this.items = new Set();
    this.svg = document.createElementNS(NS, 'svg');
    this.svg.setAttribute('class', 'stroke-layer');
    this.world.appendChild(this.svg);
    this._defs();
    this.fader = document.createElement('div'); this.fader.id = 'fader'; document.body.appendChild(this.fader);
    this._buildNotepad();
    this._buildPurse();
    engine.add((dt) => this.update(dt));
  }

  _defs() {
    // torn paper clip path (objectBoundingBox)
    const r = rng(11);
    const pts = [];
    const edge = (x0, y0, x1, y1, n, amp) => {
      for (let i = 0; i < n; i++) {
        const t = i / n;
        const jx = (y0 === y1) ? 0 : (r() - 0.5) * amp; const jy = (x0 === x1) ? 0 : (r() - 0.5) * amp;
        pts.push(`${(x0 + (x1 - x0) * t + jx).toFixed(4)},${(y0 + (y1 - y0) * t + jy).toFixed(4)}`);
      }
    };
    edge(0.01, 0.02, 0.99, 0.0, 26, 0.03); edge(0.99, 0.0, 1.0, 0.98, 10, 0.012);
    edge(1.0, 0.98, 0.0, 1.0, 30, 0.045); edge(0.0, 1.0, 0.01, 0.02, 10, 0.012);
    const defs = document.createElementNS(NS, 'svg');
    defs.setAttribute('width', 0); defs.setAttribute('height', 0); defs.style.position = 'absolute';
    defs.innerHTML = `<defs><clipPath id="tornClip" clipPathUnits="objectBoundingBox"><polygon points="${pts.join(' ')}"/></clipPath></defs>`;
    document.body.appendChild(defs);
  }

  project(p) {
    v3.copy(p).project(this.engine.camera);
    return { x: (v3.x * 0.5 + 0.5) * innerWidth, y: (-v3.y * 0.5 + 0.5) * innerHeight, behind: v3.z > 1 };
  }

  // ------------------------------------------------------------ speech
  /** text: english; jp: small japanese line; anchor: () => Vector3 */
  say(text, { jp = '', anchor, alt = null, duration, voice = 'squeak', side = 1 } = {}) {
    for (const it of this.items) if (it.kind === 'speech') this._remove(it, true);
    const el = document.createElement('div');
    el.className = 'speech';
    const sc = document.createElement('div'); sc.className = 'scrap';
    // characters stay separate spans for the typewriter reveal, but each word is kept whole when the note wraps
    const esc = (c) => c.replace('&', '&amp;').replace('<', '&lt;');
    const chars = text.split(' ').map((w) => `<span class="w">${[...w].map((c) => `<span class="ch">${esc(c)}</span>`).join('')}</span>`).join('<span class="ch"> </span>');
    sc.innerHTML = chars + (jp ? `<span class="jp">${jp}</span>` : '');
    el.appendChild(sc);
    const tail = document.createElementNS(NS, 'svg'); tail.setAttribute('class', 'tail'); tail.setAttribute('viewBox', '0 0 40 30');
    tail.innerHTML = `<path d="M6 2 C 10 12, 4 18, 14 27"/>`;
    sc.appendChild(tail);
    this.world.appendChild(el);
    const spans = sc.querySelectorAll('.ch');
    const it = { kind: 'speech', el, anchor, alt, t: 0, side, life: duration ?? Math.max(2.6, text.length * 0.075 + 1.6), revealed: 0, spans, voice, rot: (Math.random() - 0.5) * 3 };
    this.items.add(it);
    return new Promise((res) => { it.done = res; });
  }

  // ------------------------------------------------------------ hints
  hint(text, { jp = '', anchor, offset = [24, -34], life = Infinity, arrowTo = null, circle = 0 } = {}) {
    const el = document.createElement('div');
    el.className = 'hint';
    el.innerHTML = `${text}${jp ? `<small>${jp}</small>` : ''}`;
    this.world.appendChild(el);
    const g = document.createElementNS(NS, 'g');
    this.svg.appendChild(g);
    const it = { kind: 'hint', el, g, anchor, offset, life, t: 0, arrowTo, circle, seed: Math.floor(Math.random() * 1e6), draw: 0 };
    this.items.add(it);
    return { remove: () => this._remove(it), el };
  }

  /** Animated motion guide: looping ink path with a moving fingertip (e.g. whisk circles). */
  gesture(kind, { anchor, size = 70, life = Infinity } = {}) {
    const g = document.createElementNS(NS, 'g');
    this.svg.appendChild(g);
    const it = { kind: 'gesture', g, anchor, size, life, t: 0, type: kind, seed: Math.floor(Math.random() * 1e6) };
    this.items.add(it);
    return { remove: () => this._remove(it) };
  }

  _remove(it, fast = false) {
    if (!this.items.has(it)) return;
    this.items.delete(it);
    const kill = () => { it.el?.remove(); it.g?.remove(); it.done?.(); };
    if (it.el) { it.el.classList.add(it.kind === 'speech' ? 'out' : 'hide'); }
    if (it.g) it.g.style.transition = 'opacity .4s', it.g.style.opacity = 0;
    setTimeout(kill, fast ? 250 : 520);
  }

  /** World points the speech note must not cover (the tray pieces land on, a pan...). */
  keepClear(pts) { this.clear = pts || []; }

  _placeSpeech(it, s, w, h) {
    const rect = (p, sd) => {
      let x = p.x + 26 * sd - (sd < 0 ? w : 0), y = p.y - h - 40;
      x = Math.max(16, Math.min(innerWidth - w - 16, x)); y = Math.max(16, Math.min(innerHeight - h - 16, y));
      return [x - 24, y - 24, x + w + 24, y + h + 24];
    };
    const pts = [];
    for (const o of this.items) if (o.kind !== 'speech' && o.anchor) pts.push(this.project(typeof o.anchor === 'function' ? o.anchor() : o.anchor));
    for (const c of this.clear || []) pts.push(this.project(typeof c === 'function' ? c() : c));
    const hits = (r) => pts.filter((p) => !p.behind && p.x > r[0] && p.x < r[2] && p.y > r[1] && p.y < r[3]).length;
    const a = hits(rect(s, it.side)), b = hits(rect(this.project(it.alt()), -1));
    it.flip = b < a;
    return true;
  }

  clearHints() { for (const it of [...this.items]) if (it.kind !== 'speech') this._remove(it); }

  update(dt) {
    for (const it of [...this.items]) {
      it.t += dt;
      const a = it.anchor ? (typeof it.anchor === 'function' ? it.anchor() : it.anchor) : null;
      const s = a ? this.project(a) : { x: innerWidth / 2, y: innerHeight / 2, behind: false };
      if (it.kind === 'speech') {
        const n = it.spans.length;
        const want = Math.min(n, Math.floor(it.t * 38));
        while (it.revealed < want) {
          it.spans[it.revealed].classList.add('on');
          if (it.voice && it.revealed % 4 === 0 && it.spans[it.revealed].textContent.trim()) this.audio?.play(it.voice, { vol: 0.16, rate: 1.5 + Math.random() * 0.5, verb: false, bus: 'voice' });
          it.revealed++;
        }
        const w = it.el.firstChild.offsetWidth, h = it.el.firstChild.offsetHeight;
        if (it.alt && !it.placed && w) it.placed = this._placeSpeech(it, s, w, h);
        const ss = it.flip ? this.project(it.alt()) : s, sd = it.flip ? -1 : it.side;
        let x = ss.x + 26 * sd - (sd < 0 ? w : 0), y = ss.y - h - 40;
        x = Math.max(16, Math.min(innerWidth - w - 16, x)); y = Math.max(16, Math.min(innerHeight - h - 16, y));
        const bob = Math.sin(it.t * 1.6) * 2;
        it.el.style.transform = `translate(${x}px, ${y + bob}px) rotate(${it.rot}deg) scale(${Math.min(1, 0.85 + it.t * 1.5)})`;
        it.el.style.opacity = s.behind ? 0 : 1;
        if (it.t > it.life + n / 38) this._remove(it);
      } else if (it.kind === 'hint') {
        const x = s.x + it.offset[0], y = s.y + it.offset[1];
        it.el.style.transform = `translate(${x}px, ${y}px)`;
        it.el.style.opacity = s.behind ? 0 : '';
        it.draw = Math.min(1, it.draw + dt * 1.6);
        let html = '';
        if (it.arrowTo) {
          const b = this.project(typeof it.arrowTo === 'function' ? it.arrowTo() : it.arrowTo);
          const from = [x + 10, y + 26];
          const to = [from[0] + (b.x - from[0]) * it.draw, from[1] + (b.y - from[1]) * it.draw];
          if (Math.hypot(b.x - from[0], b.y - from[1]) > 30) for (const d of arrow(from, to, { seed: it.seed })) html += `<path class="brush" d="${d}"/>`;
        }
        if (it.circle) {
          const r = it.circle * (0.9 + Math.sin(it.t * 2.2) * 0.03);
          html += `<path class="brush" style="opacity:${it.draw}" d="${scribbleCircle(s.x, s.y, r * 1.25, r, it.seed)}"/>`;
        }
        it.g.innerHTML = html;
        if (it.t > it.life) this._remove(it);
      } else if (it.kind === 'gesture') {
        const S = it.size;
        let pts = [], tip;
        const ph = (it.t * 0.9) % 1;
        if (it.type === 'circle') {
          for (let i = 0; i <= 30; i++) { const an = (i / 30) * Math.PI * 1.8; pts.push([s.x + Math.cos(an) * S, s.y + Math.sin(an) * S * 0.45]); }
          const an = ph * Math.PI * 2; tip = [s.x + Math.cos(an) * S, s.y + Math.sin(an) * S * 0.45];
        } else if (it.type === 'drag-down') {
          pts = [[s.x, s.y - S], [s.x + 4, s.y], [s.x, s.y + S]];
          tip = [s.x + 2, s.y - S + ph * 2 * S];
        } else if (it.type === 'drag-up') {
          pts = [[s.x, s.y + S], [s.x - 4, s.y], [s.x, s.y - S]];
          tip = [s.x - 2, s.y + S - ph * 2 * S];
        } else if (it.type === 'drag-right') {
          pts = [[s.x - S, s.y + 3], [s.x, s.y - 4], [s.x + S, s.y]];
          tip = [s.x - S + ph * 2 * S, s.y - 4 * Math.sin(ph * Math.PI)];
        } else if (it.type === 'back-forth') {
          pts = [[s.x - S, s.y], [s.x, s.y - 6], [s.x + S, s.y]];
          const k = Math.sin(it.t * 3) * 0.5 + 0.5; tip = [s.x - S + k * 2 * S, s.y - Math.sin(k * Math.PI) * 6];
        } else if (it.type === 'tap') {
          const k = Math.abs(Math.sin(it.t * 4));
          pts = [];
          tip = [s.x, s.y - k * 18];
        } else if (it.type === 'tilt') {
          for (let i = 0; i <= 14; i++) { const an = -0.2 + (i / 14) * 1.3; pts.push([s.x + Math.cos(an - Math.PI / 2) * -S, s.y + Math.sin(an - Math.PI / 2) * S]); }
          const an = -0.2 + ((Math.sin(it.t * 2) * 0.5 + 0.5)) * 1.3; tip = [s.x + Math.cos(an - Math.PI / 2) * -S, s.y + Math.sin(an - Math.PI / 2) * S];
        }
        tip ||= [s.x, s.y];
        let html = pts.length ? `<path class="ghost" d="${center(pts)}"/>` : '';
        if (pts.length > 2) { const e = pts[pts.length - 1], p = pts[pts.length - 3]; for (const d of arrow(p, e, { seed: it.seed, width: 3 }).slice(1)) html += `<path class="brush" d="${d}"/>`; }
        const pulse = 9 + Math.sin(it.t * 8) * 1.5;
        html += `<circle cx="${tip[0]}" cy="${tip[1]}" r="${pulse}" fill="rgba(246,239,226,.28)" stroke="rgba(246,239,226,.9)" stroke-width="2"/>`;
        html += `<circle cx="${tip[0]}" cy="${tip[1]}" r="3.5" fill="#f6efe2"/>`;
        it.g.innerHTML = html;
        if (it.t > it.life) this._remove(it);
      }
    }
  }

  // ------------------------------------------------------------ notepad
  _buildNotepad() {
    const el = this.notepad = document.createElement('div');
    el.className = 'notepad tucked';
    el.style.opacity = 0;
    this.hud.appendChild(el);
  }
  setRecipe(title, jp, steps, tip = '') {
    this.steps = steps;
    this.notepad.innerHTML = `<h3>${title}<small>${jp}</small></h3><ol>${steps.map((s) => `<li><span class="t">${s}</span><span class="strike"></span></li>`).join('')}</ol>${tip ? `<div class="tip">${tip}</div>` : ''}`;
    this.notepad.style.opacity = 1;
    this.notepad.classList.remove('tucked');
    this.notepad.onclick = () => this.notepad.classList.toggle('tucked');
  }
  setStep(i) {
    const lis = this.notepad.querySelectorAll('li');
    lis.forEach((li, k) => { li.classList.toggle('done', k < i); li.classList.toggle('now', k === i); });
    if (i > 0 && lis[i - 1]) this.audio?.play('pencil', { vol: 0.35, dur: 0.6 });
  }
  tuck(t = true) { this.notepad.classList.toggle('tucked', t); }
  hideNotepad() { this.notepad.style.opacity = 0; }

  // ------------------------------------------------------------ purse
  _buildPurse() {
    this.purse = document.createElement('div');
    this.purse.className = 'purse';
    this.hud.appendChild(this.purse);
  }
  showYen(total, gain = 0) {
    const fmt = (n) => '¥' + n.toLocaleString('ja-JP');
    this.purse.innerHTML = `<span>${fmt(total)}</span>${gain ? `<span class="yen-gain">+${fmt(gain)}</span>` : ''}`;
    this.purse.classList.add('show');
    clearTimeout(this._pt);
    this._pt = setTimeout(() => this.purse.classList.remove('show'), 3800);
    if (gain) this.audio?.play('coin', { vol: 0.5 });
  }

  // ------------------------------------------------------------ captions & fades
  caption(text, jp = '', life = 3.5) {
    const el = document.createElement('div');
    el.className = 'caption hide';
    el.innerHTML = `${text}${jp ? `<small>${jp}</small>` : ''}`;
    this.hud.appendChild(el);
    requestAnimationFrame(() => el.classList.remove('hide'));
    return new Promise((res) => setTimeout(() => { el.classList.add('hide'); setTimeout(() => { el.remove(); res(); }, 600); }, life * 1000));
  }
  fade(on, ms = 1100) {
    this.fader.style.transitionDuration = ms + 'ms';
    this.fader.classList.toggle('on', on);
    return new Promise((r) => setTimeout(r, ms));
  }
}
