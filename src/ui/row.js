import { url } from './icons.js';

/**
 * A row of the café's own cookies on baking paper: raw dough that turns golden, one after another. Every progress bar is one.
 * The pictures are the real cookies out of the game at three points of their bake (tools/ui/cookies_row.py).
 */
const KINDS = ['bear', 'bunny', 'cat'], STAGES = ['raw', 'half', 'done'];
export class CookieRow {
  constructor(parent, n) {
    this.n = n; this.root = document.createElement('div'); this.root.className = 'ckrow'; parent.appendChild(this.root); this.at = Array(n).fill(-1);
    this.root.innerHTML = Array.from({ length: n }, (_, i) => `<b style="--r:${[-5, 4, -2, 6, -4, 3, -6][i % 7]}deg">${STAGES.map((s) => `<i class="${s}" style="background-image:url(${url(`ck_${KINDS[i % 3]}_${s}`)})"></i>`).join('')}</b>`).join('');
    this.els = [...this.root.children].map((b) => ({ b, half: b.children[1], done: b.children[2] })); this.set(0);
  }
  /** 0 to 1 over the whole row; the cookie whose turn it is goes from dough to gold. */
  set(p) { this.els.forEach((_, i) => this.bake(i, p * this.n - i)); }
  /** One cookie, by itself. */
  bake(i, v) {
    v = Math.round(Math.min(1, Math.max(0, v)) * 40) / 40; const e = this.els[i], was = this.at[i]; if (!e || v === was) return; this.at[i] = v;
    e.half.style.opacity = Math.min(1, v * 2); e.done.style.opacity = Math.max(0, v * 2 - 1); e.b.classList.toggle('hot', v > 0 && v < 1); if (v === 1 && was >= 0) { e.b.classList.remove('pop'); void e.b.offsetWidth; e.b.classList.add('pop'); } else if (v < 1) e.b.classList.remove('pop');
  }
}
