import { url, icon } from './icons.js';

/** Title menu: the name in biscuit letters, three iced biscuits to press, and a soap bubble that floats up to the skill sky. */
const ITEMS = [
  { k: 'start', en: 'Start Cooking', tint: 'berry', ico: 'whiskicon' },
  { k: 'decorate', en: 'Decorate & Customize', tint: 'honey', ico: 'g_iso' },
  { k: 'community', en: 'Community', tint: 'matcha', ico: 'dish_honey' },
];

export class Menu {
  constructor(game) {
    this.game = game; this.audio = game.audio; this.handlers = {}; this.lastHover = null;
    const el = this.el = document.createElement('div'); el.id = 'menu';
    el.innerHTML = `<div class="menu-title" role="img" aria-label="Crumbcraft"></div>
      <nav class="menu-items">${ITEMS.map((it, i) => `<button class="ice mi ${it.tint}" data-k="${it.k}" style="--i:${i}"><span class="ico"><i style="background-image:url(${icon(it.ico)})"></i></span><span class="lbl">${it.en}</span></button>`).join('')}</nav>
      <div class="menu-sky"><button class="skybtn" data-k="sky" aria-label="Skill sky"><b></b></button><span class="tag">Skill sky</span></div>
      <div class="menu-note plate" aria-live="polite"><div></div></div>`;
    this.buttons = [...el.querySelectorAll('button')]; this.note = el.querySelector('.menu-note');
    for (const b of this.buttons) {
      b.addEventListener('pointerenter', () => { this._hover(b); game.input.cursorEl.classList.add('hover'); });
      b.addEventListener('pointerleave', () => { game.input.refreshCursor(); if (this.lastHover === b) this.lastHover = null; });
      b.addEventListener('focus', () => this._hover(b));
      b.addEventListener('click', () => this._pick(b.dataset.k, b));
    }
    // the biscuits hang in the air: they shift a little against the pointer
    this._move = (e) => {
      if (e.target !== game.engine.renderer.domElement) game.input._setPx(e);   // the canvas never sees moves over the buttons
      el.style.setProperty('--px', `${(-(e.clientX / innerWidth - 0.5) * 16).toFixed(2)}px`); el.style.setProperty('--py', `${(-(e.clientY / innerHeight - 0.5) * 10).toFixed(2)}px`);
    };
  }

  show(handlers) {
    this.handlers = handlers; document.getElementById('ui').appendChild(this.el); this.el.classList.remove('out');
    addEventListener('pointermove', this._move); void this.el.offsetWidth; requestAnimationFrame(() => this.el.classList.add('in')); setTimeout(() => this.el.classList.add('live'), 1600);
  }

  hide() {
    removeEventListener('pointermove', this._move); this.el.classList.remove('in', 'live'); this.el.classList.add('out');
    return new Promise((res) => setTimeout(() => { this.el.remove(); this.el.classList.remove('out'); res(); }, 700));
  }

  news(n) { const b = this.el.querySelector('.skybtn'); b.classList.toggle('new', n > 0); b.querySelector('b').textContent = n || ''; }

  say(text, jp = '') {
    this.note.firstElementChild.innerHTML = `${text}${jp ? `<small>${jp}</small>` : ''}`; this.note.classList.remove('show'); void this.note.offsetWidth; this.note.classList.add('show');
    clearTimeout(this._noteT); this._noteT = setTimeout(() => this.note.classList.remove('show'), 6000);
  }

  busy(b, on) { this.el.classList.toggle('busy', on); b?.classList.toggle('working', on); }

  _hover(b) {
    if (this.lastHover === b || this.el.classList.contains('busy')) return;
    this.lastHover = b; this.audio.play('ceramic_clink', { vol: 0.09, rate: 1.5 + Math.random() * 0.25 });
  }

  _pick(k, b) {
    if (this.el.classList.contains('busy')) return;
    this.audio.play('cookie_bite', { vol: 0.3, rate: 1.25 }); this.handlers[k]?.(b);
  }
}
export { url };
