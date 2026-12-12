/**
 * Title menu: three floating lines of type over the café. No panels, no boxes: each option is just
 * words, and a pen stroke draws itself under the one you point at. Every stroke is different.
 */
const ITEMS = [
  { k: 'start', en: 'Start Cooking', jp: '料理をはじめる' },
  { k: 'decorate', en: 'Decorate & Customize', jp: '部屋をととのえる' },
  { k: 'community', en: 'Community', jp: 'みんなのレシピ' },
];

// a hand underline: a long slightly bowed stroke that lifts at the end, then a short return flick
function penStroke(seed, w = 300) {
  let s = seed * 9301 + 49297;
  const r = () => ((s = (s * 9301 + 49297) % 233280) / 233280);
  const y0 = 9 + r() * 3, sag = 2 + r() * 3, lift = -3 - r() * 4;
  const x1 = w * (0.93 + r() * 0.05);
  const main = `M${2 + r() * 6},${y0} C${w * 0.3},${y0 + sag} ${w * 0.62},${y0 + sag * 0.6 - 1} ${x1},${y0 + lift}`;
  const fx = x1 - w * (0.18 + r() * 0.08);
  const flick = `M${x1 - 6},${y0 + lift + 3} Q${(x1 + fx) / 2},${y0 + 5 + r() * 2} ${fx},${y0 + 4 + r() * 3}`;
  return { main, flick };
}

export class Menu {
  constructor(game) {
    this.game = game;
    this.audio = game.audio;
    const el = this.el = document.createElement('div');
    el.id = 'menu';
    el.innerHTML = `
      <header class="menu-title">
        <div class="menu-kicker">こむぎこ日和</div>
        <h1>Crumbcraft</h1>
        <div class="menu-tag">a little kitchen of your own, flour on everything</div>
      </header>
      <nav class="menu-items"></nav>
      <div class="menu-note" aria-live="polite"></div>`;
    const nav = el.querySelector('.menu-items');
    this.buttons = ITEMS.map((it, i) => {
      const b = document.createElement('button');
      b.className = 'mi'; b.dataset.k = it.k;
      b.style.setProperty('--i', i);
      b.innerHTML = `<span class="mi-en">${it.en}</span><span class="mi-jp">${it.jp}</span>
        <svg class="mi-ink" aria-hidden="true"><path class="stroke" pathLength="1"/><path class="flick" pathLength="1"/></svg>`;
      b.addEventListener('pointerenter', () => { this._hover(b); game.input.cursorEl.classList.add('hover'); });
      b.addEventListener('pointerleave', () => { game.input.refreshCursor(); if (this.lastHover === b) this.lastHover = null; });
      b.addEventListener('focus', () => this._hover(b));
      b.addEventListener('click', () => this._pick(it.k, b));
      nav.appendChild(b);
      return b;
    });
    this.note = el.querySelector('.menu-note');
    this.handlers = {};
    this.lastHover = null;
    // the type floats against the pointer, very slightly
    this._move = (e) => {
      if (e.target !== game.engine.renderer.domElement) game.input._setPx(e);   // the canvas never sees moves over the type
      const x = e.clientX / innerWidth - 0.5, y = e.clientY / innerHeight - 0.5;
      el.style.setProperty('--px', `${(-x * 10).toFixed(2)}px`);
      el.style.setProperty('--py', `${(-y * 6).toFixed(2)}px`);
    };
  }

  show(handlers) {
    this.handlers = handlers;
    document.getElementById('ui').appendChild(this.el);
    // each underline is drawn to the width of its own words
    this.buttons.forEach((b, i) => {
      const w = Math.ceil(b.querySelector('.mi-en').getBoundingClientRect().width) + 18;
      const svg = b.querySelector('.mi-ink'), { main, flick } = penStroke(i + 3, w);
      svg.setAttribute('viewBox', `0 0 ${w} 22`); svg.style.width = `${w}px`;
      svg.querySelector('.stroke').setAttribute('d', main); svg.querySelector('.flick').setAttribute('d', flick);
    });
    addEventListener('pointermove', this._move);
    requestAnimationFrame(() => this.el.classList.add('in'));
  }

  /** Words drift up and dissolve; resolves when gone. */
  hide() {
    removeEventListener('pointermove', this._move);
    this.el.classList.remove('in');
    this.el.classList.add('out');
    return new Promise((res) => setTimeout(() => { this.el.remove(); this.el.classList.remove('out'); res(); }, 1100));
  }

  /** A handwritten line under the options (honest status, hints). */
  say(text, jp = '') {
    this.note.classList.remove('show');
    void this.note.offsetWidth;
    this.note.innerHTML = `<span class="en">${text}</span>${jp ? `<span class="jp">${jp}</span>` : ''}`;
    this.note.classList.add('show');
    clearTimeout(this._noteT);
    this._noteT = setTimeout(() => this.note.classList.remove('show'), 7000);
  }

  busy(b, on) { this.el.classList.toggle('busy', on); b?.classList.toggle('working', on); }

  _hover(b) {
    if (this.lastHover === b || this.el.classList.contains('busy')) return;
    this.lastHover = b;
    this.audio.play('page_turn', { vol: 0.07, rate: 1.35 + Math.random() * 0.15 });
  }

  _pick(k, b) {
    if (this.el.classList.contains('busy')) return;
    b.classList.remove('tap'); void b.offsetWidth; b.classList.add('tap');
    this.handlers[k]?.(b);
  }
}
