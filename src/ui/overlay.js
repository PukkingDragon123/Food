import * as THREE from 'three';
import { url, icon, itemIcon } from './icons.js';

const v3 = new THREE.Vector3();
const div = (cls, parent, html = '') => { const e = document.createElement('div'); e.className = cls; if (html) e.innerHTML = html; parent?.appendChild(e); return e; };
const esc = (c) => c.replace('&', '&amp;').replace('<', '&lt;');
const at = (a) => (typeof a === 'function' ? a() : a);

/** Everything on screen that is not the world: wood, brass, enamel and paper that point, count and celebrate. */
export class Overlay {
  constructor(engine, audio) {
    this.engine = engine; this.audio = audio;
    this.world = document.getElementById('world-ui'); this.hud = document.getElementById('hud');
    this.items = new Set();
    const k = () => document.documentElement.style.setProperty('--k', this.k = Math.max(0.8, Math.min(1.7, Math.min(innerHeight / 740, innerWidth / 1240)))); k(); addEventListener('resize', k);      // everything grows with the window
    this.fader = div('', document.body); this.fader.id = 'fader';
    this.stepsEl = div('steps off', this.hud);
    this.purse = div('purse off', this.hud, '<div class="money tag dark"><i></i><span>0</span></div><div class="plus"></div><button class="skybtn" aria-label="Skill sky"><b></b></button>');
    this.skyBtn = this.purse.querySelector('.skybtn');
    engine.add((dt) => this.update(dt));
  }

  project(p, cam = this.engine.camera) {
    v3.copy(p).project(cam);
    return { x: (v3.x * 0.5 + 0.5) * innerWidth, y: (-v3.y * 0.5 + 0.5) * innerHeight, behind: v3.z > 1 };
  }

  // ------------------------------------------------------------ speech
  /** text: english; jp: small japanese line; anchor: () => Vector3 */
  say(text, { jp = '', anchor, alt = null, duration, voice = null } = {}) {
    for (const it of this.items) if (it.kind === 'note') this._remove(it, true);
    const el = div('note', this.hud), tilt = ((Math.random() - 0.5) * 3).toFixed(2);
    // letters stay separate so the note is written while you watch, but each word is kept whole when the line wraps
    const chars = text.split(' ').map((w) => `<span class="w">${[...w].map((c) => `<span class="ch">${esc(c)}</span>`).join('')}</span>`).join(' ');
    el.innerHTML = `<div class="twine"></div><div class="in"><div class="leaf" style="--tilt:${tilt}deg">${chars}${jp ? `<span class="jp">${jp}</span>` : ''}</div><i class="peg"></i></div>`;
    const it = { kind: 'note', el, box: el.querySelector('.leaf'), t: -0.25, life: duration ?? Math.max(2.8, text.length * 0.075 + 1.9), revealed: 0, spans: el.querySelectorAll('.ch'), voice };
    this.items.add(it); this._dock(it); this.audio?.play('page_turn', { vol: 0.2, rate: 1.25 });
    return new Promise((res) => { it.done = res; });
  }

  // ------------------------------------------------------------ hints
  /** A small wooden tag at a place in the world; `circle` rings the thing itself with twisted brass, `arrowTo` lays a trail of brass beads. */
  hint(text, { jp = '', anchor, offset = [24, -34], life = Infinity, arrowTo = null, circle = 0 } = {}) {
    const el = div('hint' + (text ? '' : ' bare'), this.world, text ? `<span class="t">${text}</span>${jp ? `<small>${jp}</small>` : ''}` : '');
    el.style.setProperty('--gx', -Math.random() * 400 + 'px'); el.style.setProperty('--gy', -Math.random() * 180 + 'px');
    const it = { kind: 'hint', el, anchor, offset, life, t: Math.random() * 3, t0: 0, arrowTo, circle };
    if (circle) it.spot = div('spot', this.world);
    if (arrowTo) it.beads = Array.from({ length: 9 }, () => div('bead', this.world));
    this.items.add(it);
    return { remove: () => this._remove(it), el };
  }

  /** Animated motion guide: a bigger brass bead going through the movement along a line of small ones. */
  gesture(kind, { anchor, size = 70, life = Infinity } = {}) {
    const n = kind === 'tap' ? 0 : kind === 'circle' ? 16 : 7;
    const it = { kind: 'gesture', anchor, size, life, t: 0, type: kind, beads: Array.from({ length: n }, () => div('bead', this.world)), paw: div('guide', this.world) };
    this.items.add(it);
    return { remove: () => this._remove(it) };
  }

  _remove(it, fast = false) {
    if (!this.items.has(it)) return;
    this.items.delete(it);
    const all = [it.el, it.spot, it.paw, ...(it.beads || [])].filter(Boolean);
    if (it.kind === 'note') it.el.classList.add('out'); else for (const e of all) e.classList.add('hide');
    setTimeout(() => { for (const e of all) e.remove(); it.done?.(); }, it.kind === 'note' ? 520 : fast ? 200 : 360);
  }

  /** World points a note must not cover (the tray pieces land on, a pan...). */
  keepClear(pts) { this.clear = pts || []; }

  /** What a note must not sit on: [x0, y0, x1, y1, weight] for every hint, gauge, kept-clear point and busy pointer. */
  _busy() {
    const out = [], dot = (p, r, w = 1) => { if (p && !p.behind) out.push([p.x - r, p.y - r, p.x + r, p.y + r, w]); }, k = this.k || 1;
    for (const o of this.items) if (o.kind !== 'note' && o.anchor) dot(this.project(at(o.anchor)), 34 * k);
    for (const c of this.clear || []) dot(this.project(at(c)), 24 * k);
    for (const g of this.gauges || []) for (const el of g.solid?.() || []) { const r = el.getBoundingClientRect(); if (r.width > 4) out.push([r.left, r.top, r.right, r.bottom, 2]); }
    if (this.input?.down) dot({ x: this.input.px.x, y: this.input.px.y }, 46 * k, 1.5);
    return out;
  }

  /** Notes hang top right; if something you need is behind, or gets behind, they hang on the left under the steps instead. */
  _dock(it) {
    const side = (left) => { it.el.classList.toggle('left', left); const r = it.box.getBoundingClientRect(); return [r.left - 14, r.top - 30, r.right + 14, r.bottom + 14]; }, busy = this._busy();
    const over = (r) => busy.reduce((sum, b) => sum + b[4] * Math.max(0, Math.min(r[2], b[2]) - Math.max(r[0], b[0])) * Math.max(0, Math.min(r[3], b[3]) - Math.max(r[1], b[1])) / ((b[2] - b[0]) * (b[3] - b[1])), 0);
    const was = it.el.classList.contains('left'), here = side(was), a = over(here); it.rect = here; if (a < 0.05) return;
    const there = side(!was); if (over(there) > a * 0.6) { side(was); return; }
    it.rect = there; if (it.t > 0) { it.moved = true; it.el.animate([{ opacity: 0, translate: '0 -26px' }, { opacity: 1, translate: '0 0' }], { duration: 320, easing: 'cubic-bezier(.2,.8,.3,1)' }); this.audio?.play('page_turn', { vol: 0.12, rate: 1.5, verb: false }); }
  }

  clearHints() { for (const it of [...this.items]) if (it.kind !== 'note') this._remove(it); }

  update(dt) {
    const lab = this.input?.labelEl, says = lab?.classList.contains('on') && lab.firstChild?.textContent;      // a hint already says it: the pointer need not
    lab?.classList.toggle('echo', !!says && [...this.items].some((i) => i.kind === 'hint' && i.el.firstChild?.textContent === says));
    if (says) {          // the pointer's label keeps off what is being said and off the edge of the screen: to his other side, or under the note
      if (this._says !== says) { this._says = says; this._lw = lab.offsetWidth; this._lh = lab.offsetHeight; }
      const P = this.input.px, k = this.k, w = this._lw, h = this._lh, x = P.x + 76 * k, y = P.y + 20 * k, note = [...this.items].find((i) => i.kind === 'note' && i.rect)?.rect;
      const on = (X, Y) => note && X < note[2] + 6 && X + w > note[0] - 6 && Y < note[3] + 6 && Y + h > note[1] - 6, bad = (X, Y) => X < 8 || X + w > innerWidth - 8 || Y + h > innerHeight - 8 || on(X, Y), L = P.x - w - 14 * k;
      const [X, Y] = !bad(x, y) ? [x, y] : !bad(L, y) ? [L, y] : note && !bad(x, note[3] + 10) ? [x, note[3] + 10] : [Math.min(x, innerWidth - w - 8), Math.min(y, innerHeight - h - 8)], tr = `translate(${(X - x).toFixed(0)}px, ${(Y - y).toFixed(0)}px)`;
      if (tr !== this._ltr) lab.style.transform = this._ltr = tr;
    }
    for (const it of [...this.items]) {
      it.t += dt;
      const a = it.anchor ? at(it.anchor) : null, s = a ? this.project(a) : { x: innerWidth / 2, y: innerHeight / 2, behind: false };
      if (it.kind === 'note') this._note(it);
      else if (it.kind === 'hint') this._hint(it, s, dt);
      else this._gesture(it, s);
      if (it.kind !== 'note' && it.t > it.life) this._remove(it);
    }
  }

  _note(it) {
    const n = it.spans.length, want = Math.min(n, Math.floor(Math.max(0, it.t) * 42));
    while (it.revealed < want) {
      it.spans[it.revealed].classList.add('on');
      if (it.voice && it.revealed % 4 === 0 && it.spans[it.revealed].textContent.trim()) this.audio?.play(it.voice, { vol: 0.16, rate: 1.5 + Math.random() * 0.5, verb: false, bus: 'voice' });
      it.revealed++;
    }
    if (it.t > it.life + n / 42) this._remove(it); else if (!it.moved && it.t > 0.4 && (it.look = (it.look || 0) + 1) % 18 === 0) this._dock(it);
  }

  _hint(it, s, dt) {
    const vis = s.behind ? 0 : 1, w = (it.w ||= it.el.offsetWidth), hh = (it.hh ||= it.el.offsetHeight), near = s.x + it.offset[0], x = Math.max(12, Math.min(innerWidth - w - 14, near)), y0 = Math.max(near + w > innerWidth - 330 * this.k || near < 520 ? 178 * this.k : 60, Math.min(innerHeight - 50, s.y + it.offset[1])); let y = y0; for (const o of this.items) if (o.kind === 'note' && o.rect && x < o.rect[2] && x + w > o.rect[0] && y - 24 < o.rect[3] && y - 24 + hh > o.rect[1]) y = Math.min(innerHeight - hh - 8, o.rect[3] + 28);      // never on top of what is being said
    it.t0 += dt;
    // the pointer is somebody with a body: the words step out from under it, whichever way is shorter
    const P = this.input?.px, b = 104 * this.k; let want = 0;
    if (P && x < P.x + b * 0.82 && x + w > P.x - 10 && y - 24 < P.y + b * 0.76 && y - 24 + hh > P.y - 12) { const down = P.y + b * 0.76 - y + 24, up = y - 24 + hh - P.y + 12; want = (down <= up && y - 24 + down + hh < innerHeight - 8) || y - 24 - up < 60 * this.k ? down : -up; }
    it.dodge = (it.dodge || 0) + (want - (it.dodge || 0)) * Math.min(1, dt * 11);
    it.el.style.transform = `translate(${x.toFixed(1)}px, ${(y - 24 + it.dodge + Math.sin(it.t * 2.1) * 2).toFixed(1)}px)`; it.el.style.opacity = vis;
    if (it.spot) {
      const r = it.circle * 2.5 * (1 + Math.sin(it.t * 3) * 0.05) * Math.min(1, it.t0 * 4);
      it.spot.style.cssText = `width:${r}px;height:${r}px;opacity:${vis};transform:translate(${s.x - r / 2}px, ${s.y - r / 2}px) rotate(${(it.t * 22) % 360}deg)`;
    }
    if (it.beads) {
      const b = this.project(at(it.arrowTo)), x0 = x + 22, y0 = y + 22, dx = b.x - x0, dy = b.y - y0, L = Math.hypot(dx, dy) || 1, k = 26 / L;
      it.beads.forEach((e, i) => {
        const u = ((i + it.t * 1.3) % it.beads.length) / it.beads.length, q = k + u * (1 - 2 * k), bow = Math.sin(q * Math.PI) * Math.min(40, L * 0.16);
        e.style.transform = `translate(${x0 + dx * q - dy / L * bow}px, ${y0 + dy * q + dx / L * bow}px) scale(${0.7 + u * 0.6})`; e.style.opacity = vis && L > 40 ? Math.sin(u * Math.PI) ** 0.5 : 0;
      });
    }
  }

  _gesture(it, s) {
    const S = it.size, ph = (it.t * 0.9) % 1, swing = Math.sin(it.t * 3) * 0.5 + 0.5; let path, tip, press = 1;
    const line = (dx, dy) => (u) => [s.x + dx * (u * 2 - 1) * S, s.y + dy * (u * 2 - 1) * S];
    if (it.type === 'circle') { path = (u) => { const a = u * Math.PI * 2; return [s.x + Math.cos(a) * S, s.y + Math.sin(a) * S * 0.5]; }; tip = ph; }
    else if (it.type === 'drag-down') { path = line(0, 1); tip = ph; }
    else if (it.type === 'drag-up') { path = line(0, -1); tip = ph; }
    else if (it.type === 'drag-right') { path = line(1, 0); tip = ph; }
    else if (it.type === 'back-forth') { path = line(1, 0); tip = swing; }
    else if (it.type === 'tilt') { path = (u) => { const a = -0.2 + u * 1.3 - Math.PI / 2; return [s.x - Math.cos(a) * S, s.y + Math.sin(a) * S]; }; tip = swing; }
    else { const k = Math.abs(Math.sin(it.t * 4)); path = () => [s.x, s.y + 6 - k * 22]; tip = 0; press = k > 0.3 ? 1 : 0.82; }
    it.beads.forEach((e, i) => { const n = it.beads.length, p = path(it.type === 'circle' ? i / n : i / (n - 1)); e.style.transform = `translate(${p[0]}px, ${p[1]}px) scale(${0.62 + 0.4 * Math.max(0, 1 - Math.abs(i / n - tip) * 6)})`; e.style.opacity = s.behind ? 0 : 0.92; });
    const p = path(tip), fade = it.type.startsWith('drag') ? Math.min(1, Math.min(ph, 1 - ph) * 7) : 1;
    it.paw.style.transform = `translate(${p[0]}px, ${p[1]}px) rotate(-14deg) scale(${press})`; it.paw.style.opacity = s.behind ? 0 : fade;
  }

  // ------------------------------------------------------------ steps
  /** steps: [{ jp, en, icon }] in playing order */
  setRecipe(steps) {
    this.steps = steps;
    this.stepsEl.innerHTML = steps.map((s) => `<div class="st"><i style="background-image:url(${icon(s.icon)})"></i></div>`).join('') + '<div class="cap tag dark"></div>';
    this.cap = this.stepsEl.querySelector('.cap');
    [...this.stepsEl.querySelectorAll('.st')].forEach((e, i) => { e.onpointerenter = () => { this._cap(i); this.audio?.play('wood_tap', { vol: 0.08, rate: 2 }); }; e.onpointerleave = () => this._cap(this.stepAt); });
    this.stepAt = -1; this.stepsEl.classList.remove('off');
  }
  _cap(i) { const s = this.steps?.[i]; if (s) this.cap.innerHTML = `${s.en}<small>${s.jp}</small>`; }
  setStep(i) {
    if (!this.steps || i === this.stepAt) return;
    const fwd = i > 0 && this.stepAt >= 0; this.stepAt = i;
    this.stepsEl.querySelectorAll('.st').forEach((e, k) => { e.classList.toggle('done', k < i); e.classList.toggle('now', k === i); });
    this._cap(i);
    if (fwd) this.audio?.play('wood_tap', { vol: 0.3, rate: 1.7 });
  }
  hideSteps(on = true) { this.stepsEl.classList.toggle('off', on); }

  // ------------------------------------------------------------ purse
  showYen(total, gain = 0) {
    const num = this.purse.querySelector('.money span'), fmt = (n) => Math.round(n).toLocaleString('en-US');
    this.purse.classList.remove('off', 'gain');
    if (!gain) { num.textContent = fmt(total); return; }
    this.purse.querySelector('.plus').textContent = '+' + fmt(gain); void this.purse.offsetWidth; this.purse.classList.add('gain');
    const t0 = performance.now(), run = (t) => { const k = Math.min(1, (t - t0) / 1100); num.textContent = fmt(total - gain * (1 - k) ** 3); if (k < 1) requestAnimationFrame(run); }; requestAnimationFrame(run);
    this.audio?.play('coin', { vol: 0.5 });
  }
  skyNews(n) { this.skyBtn.classList.toggle('new', n > 0); this.skyBtn.querySelector('b').textContent = n || ''; }

  // ------------------------------------------------------------ boards
  /** The recipe, read before you commit. Resolves true to cook it, false to look at another. */
  recipeBoard(id, R) {
    const el = div('board', this.hud, `<div class="grid"><h2>${R.name}<small>${R.title}</small></h2><div class="dish" style="background-image:url(/assets/ui/dish_${id}.webp)"></div>
      <div><ul class="ing">${R.items.map(([jp, en, q]) => `<li><i style="background-image:url(${icon(itemIcon(en))})"></i>${en}<b>${q}</b></li>`).join('')}</ul>
      <ul class="way">${R.steps.map(([, en], i) => `<li><b>${i + 1}</b>${en}</li>`).join('')}</ul></div>
      <div class="go"><button class="backbtn" aria-label="Back"></button><button class="ice berry"><span class="lbl">Let's cook!</span></button></div></div>`);
    this._ui(el);
    return new Promise((res) => {
      const end = (v) => { this.audio?.play(v ? 'plate_set' : 'wood_tap', { vol: 0.4, rate: 1.3 }); el.classList.add('out'); setTimeout(() => el.remove(), 420); res(v); };
      el.querySelector('.ice').onclick = () => end(true); el.querySelector('.backbtn').onclick = () => end(false);
    });
  }

  /** The dish, its stars, what it earned. */
  result({ id, name, jp, stars, line, gain, words = 'Done!' }) {
    const el = div('board result', this.hud, `<div class="stars">${[0, 1, 2].map((i) => `<i class="${i < stars ? 'on' : ''}" style="--d:${0.5 + i * 0.28}s"></i>`).join('')}</div>
      <h2>${name}</h2><div class="dish" style="background-image:url(/assets/ui/dish_${id}.webp)"></div><p>${line}</p><div class="go"><span class="pay">+ ${gain.toLocaleString('en-US')} yen</span><button class="ice small"><span class="lbl">Yum!</span></button></div>`);
    this._ui(el);
    for (let i = 0; i < stars; i++) setTimeout(() => { this.audio?.play('coin', { vol: 0.32, rate: 1 + i * 0.18 }); const r = el.querySelectorAll('.stars i')[i].getBoundingClientRect(); this.burst(r.x + r.width / 2, r.y + r.height / 2, 'star', 7); }, 620 + i * 280);
    return new Promise((res) => { el.querySelector('.ice').onclick = () => { el.classList.add('out'); setTimeout(() => el.remove(), 420); res(); }; });
  }

  /** Pointer manners for anything clickable in the interface: the pointer reacts, and the world underneath does not. */
  _ui(root) {
    const c = document.getElementById('cursor');
    for (const b of root.querySelectorAll('button')) { b.addEventListener('pointerenter', () => { c.classList.add('hover'); this.audio?.play('wood_tap', { vol: 0.1, rate: 1.8 }); }); b.addEventListener('pointerleave', () => c.classList.remove('hover')); b.addEventListener('click', () => c.classList.remove('hover')); }
    root.addEventListener('pointermove', (e) => { c.style.transform = `translate(${e.clientX}px, ${e.clientY}px)`; });
  }

  // ------------------------------------------------------------ cheers
  /** A word in enamel letters: perfect nice oops ready done soft unlock */
  word(name, x = innerWidth / 2, y = innerHeight * 0.36, h = 92, root = this.world) {
    this.pointer?.feel(name === 'oops' ? 'surprised' : name === 'soft' ? 'confused' : 'excited', 1.3);
    const e = div('word', root, `<img src="${url('w_' + name)}" alt="">`); e.style.height = h + 'px'; e.style.left = x + 'px'; e.style.top = y - h / 2 + 'px'; e.style.translate = '-50% 0';
    setTimeout(() => e.remove(), 960);
  }
  burst(x, y, kind = 'star', n = 8, r = 110, root = this.world) {
    for (let i = 0; i < n; i++) {
      const e = div('burst', root), a = (i / n) * 6.283 + Math.random() * 0.5, d = r * (0.6 + Math.random() * 0.6), s = 0.5 + Math.random() * 0.8; e.style.backgroundImage = `url(${url(kind)})`;
      e.animate([{ transform: `translate(${x}px, ${y}px) scale(0)` }, { transform: `translate(${x + Math.cos(a) * d * 0.8}px, ${y + Math.sin(a) * d * 0.8 - 20}px) scale(${s}) rotate(${a * 60}deg)`, offset: 0.45 }, { transform: `translate(${x + Math.cos(a) * d}px, ${y + Math.sin(a) * d + 60}px) scale(0) rotate(${a * 160}deg)` }], { duration: 800 + Math.random() * 300, easing: 'cubic-bezier(.2,.7,.4,1)' }).onfinish = () => e.remove();
    }
  }

  // ------------------------------------------------------------ captions & fades
  caption(text, jp = '', life = 3.5) {
    const el = div('caption plate hide', this.hud, `<div>${text}${jp ? `<small>${jp}</small>` : ''}</div>`);
    requestAnimationFrame(() => el.classList.remove('hide'));
    return new Promise((res) => setTimeout(() => { el.classList.add('hide'); setTimeout(() => { el.remove(); res(); }, 600); }, life * 1000));
  }
  fade(on, ms = 1100) {
    this.fader.style.transitionDuration = ms + 'ms'; this.fader.classList.toggle('on', on);
    return new Promise((r) => setTimeout(r, ms));
  }
}
