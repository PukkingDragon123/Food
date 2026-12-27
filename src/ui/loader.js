import { CookieRow } from './row.js';

// The loading screen: cookies lie in a hollow log and bake golden one by one as things really arrive, and along the top of it a small dorayaki
// chases another who is rolling away. The chase is worked out once and handed over as keyframes that only move and fade,
// so the browser plays it by itself while the main thread is busy building the kitchen.
const $ = (s) => document.querySelector(s), W = 1180, TOP = 70;                 // the log in its own units, and where its back is
const url = (n) => `/assets/ui/${n}.webp`;

const TIPS = [
  ['i_whiskicon', 'Follow the amber on the ring. That is the whisk at its best.'],
  ['i_egg', 'Eggs like confidence. One tap, right on the amber.'],
  ['i_butter', 'Soft butter holds air. Cold butter just sits there.'],
  ['i_pin', 'Even strokes with the pin. The dough remembers a hurried one.'],
  ['i_tray', 'Watch the colour, not the clock. Golden is ready.'],
  ['i_piping', 'Piping: hold to squeeze, let go on the amber.'],
  ['i_flour', 'Flour goes in last, and gently. Stir too long and it turns tough.'],
  ['i_griddle', 'Dorayaki are named after a gong. “Dora” means gong.'],
  ['i_choco', 'Chocolate melts best slowly. Too hot and it goes grainy.'],
  ['i_honey', 'Honey keeps for years. If it turns cloudy, warm it a little.'],
  ['i_scale', 'A few grams too many is not a disaster. It is a recipe of your own.'],
  ['i_lemon', 'Roll a lemon under your palm before you cut it. More juice.'],
];

/** The chase as poses over time: { roll: [{x, y, r, f}], run: [...], puffs: [[t, x, y]] }, positions in log units. */
function choreograph(T, fps) {
  const n = Math.round(T * fps), dt = 1 / fps, roll = [], run = [], puffs = [], ease = (a, b, t) => { t = Math.min(1, Math.max(0, (t - a) / (b - a))); return t * t * (3 - 2 * t); };
  const mush = (x, h) => (x > 58 && x < 178 ? h * Math.sin((x - 58) / 120 * Math.PI) : 0), leaf = (x, h) => (x > 1006 && x < 1110 ? h * Math.sin((x - 1006) / 104 * Math.PI) : 0);
  const off = (x) => (x > W - 46 ? -((x - W + 46) ** 2) * 0.030 : x < 34 ? -((34 - x) ** 2) * 0.030 : 0);          // on from below on the left, off over the end on the right
  let x = -70, v = 0, spin = 0, hop = 0, X = -86, V = 0, ph = 0, state = 'run', since = 0;
  for (let i = 0; i <= n; i++) {
    const t = i * dt;
    // the one who rolls: away, looks back when there is a thud, rocks with laughter, away again
    const wait = ease(3.75, 4.25, t) * (1 - ease(5.35, 5.8, t)), want = t < 0.05 ? 0 : 205 * (1 - wait) * (1 + 0.45 * ease(5.6, 6.5, t)); v += (want - v) * 0.16;
    const rock = wait * Math.sin((t - 4.1) * 13) * 7; x += v * dt; spin += v * dt; hop += dt * (v / 95);
    const y = Math.abs(Math.sin(hop * Math.PI)) * (9 + 13 * Math.abs(Math.sin(hop * 0.61))) * Math.min(1, v / 90) + mush(x, 46) + leaf(x, 40) + off(x) + wait * Math.abs(Math.sin((t - 4.1) * 13)) * 5;
    roll.push({ x: x + rock, y, r: 0, f: Math.floor(((spin + rock) / 290) * 16 + 1600) % 16, s: y < 3 ? 1 : 0 });
    // the one who runs: trips on nothing at all, sits a moment, then goes for it
    since += dt; if (state === 'run' && t > 3.45 && t < 3.6) { state = 'trip'; since = 0; } else if (state === 'trip' && since > 0.42) { state = 'sit'; since = 0; puffs.push([t, X + 6]); } else if (state === 'sit' && since > 1.15) { state = 'up'; since = 0; puffs.push([t, X - 20]); }
    const go = t < 0.95 ? 0 : state === 'sit' ? 0 : state === 'trip' ? 250 : state === 'up' ? 300 : 196; V += (go - V) * (state === 'sit' ? 0.32 : 0.14); X += V * dt; ph += V * dt / 13.5;
    const trip = state === 'trip' ? Math.sin(Math.min(1, since / 0.42) * Math.PI) * 34 : 0, jolt = state === 'sit' ? Math.exp(-since * 7) * Math.abs(Math.sin(since * 22)) * 10 : 0;
    run.push({ x: X, y: mush(X, 52) + leaf(X, 46) + off(X) + trip + jolt, r: state === 'sit' ? Math.sin(since * 5.2) * 5 * Math.exp(-since * 0.7) : state === 'up' ? 5 : 0, f: state === 'trip' ? 10 : state === 'sit' ? 11 : Math.floor(ph) % 10, s: 1 });
  }
  return { roll, run, puffs, n };
}

export class Loader {
  constructor() {
    this.root = $('#loader'); this.line = 'Warming the oven…'; this.row = new CookieRow($('.ld-tray'), 12); this.p = 0; this.shown = true; this.anims = []; this.tip = (Math.random() * TIPS.length) | 0;
    // how many files a visit fetches is remembered, so the baking does not race ahead before everything has been asked for
    this.expect = +(localStorage.getItem('crumb.files') || 120);
    this.stage(); this.nextTip(true); this.ticker = setInterval(() => this.nextTip(), 6500);
    let w = innerWidth; addEventListener('resize', () => { if (this.shown && Math.abs(innerWidth - w) > 2) { w = innerWidth; this.stage(); } });
    this.root.querySelector('.ld-again').onclick = () => location.reload();
    this.moved = performance.now(); this.watch = setInterval(() => { if (this.shown && !this.failed && performance.now() - this.moved > 30000) this.slow(); }, 3000);
  }

  stage() {
    for (const a of this.anims) a.cancel(); this.anims = [];
    const lane = this.root.querySelector('.ld-lane'), k = lane.offsetWidth / W; if (!k) return; const T = 8.4, { roll, run, puffs, n } = choreograph(T, 30), still = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const play = (el, frames) => { const a = el.animate(frames, { duration: T * 1000, iterations: Infinity, easing: 'linear' }); if (still) { a.pause(); a.currentTime = 2300; } this.anims.push(a); };
    for (const [name, track, frames, size] of [['roll', roll, 16, 146], ['run', run, 12, 184]]) {
      const el = lane.querySelector('.ld-' + name), strip = el.querySelector('i'), sh = lane.querySelector(`.ld-${name}-sh`), S = size * k; el.style.width = el.style.height = S + 'px'; strip.style.width = frames * 100 + '%';
      const base = (TOP + (name === 'roll' ? 19 : 32) - size) * k;
      play(el, track.map((q, i) => ({ offset: i / n, transform: `translate(${(q.x * k - S / 2).toFixed(1)}px, ${(base - q.y * k).toFixed(1)}px) rotate(${q.r.toFixed(1)}deg)` })));
      play(strip, track.map((q, i) => ({ offset: i / n, easing: 'steps(1, end)', transform: `translateX(${(-q.f / frames * 100).toFixed(3)}%)` })));
      play(sh, track.map((q, i) => { const on = q.x > 30 && q.x < W - 50; return { offset: i / n, opacity: on ? Math.max(0.12, 0.62 - Math.max(0, q.y) / 90) : 0, transform: `translate(${(q.x * k - 40 * k).toFixed(1)}px, ${((TOP - 8) * k).toFixed(1)}px) scale(${Math.max(0.5, 1 - Math.max(0, q.y) / 130).toFixed(2)})` }; }));
    }
    lane.querySelectorAll('.ld-puff').forEach((el, j) => { const [t, x] = puffs[j % puffs.length], a = t / T, b = Math.min(1, a + 0.075), s = 78 * k, at = (dx, dy, sc) => `translate(${(x * k - s / 2 + dx * k).toFixed(1)}px, ${((TOP - 30) * k - dy * k).toFixed(1)}px) scale(${sc})`, side = j % 4 < 2 ? -1 : 1;
      el.style.width = el.style.height = s + 'px'; play(el, [{ offset: 0, opacity: 0, transform: at(0, 0, 0.2) }, { offset: a, opacity: 0, transform: at(0, 0, 0.2) }, { offset: a + 0.006, opacity: 0.85, transform: at(side * 12, 4, 0.5) }, { offset: b, opacity: 0, transform: at(side * 52, 30, 1.15) }, { offset: 1, opacity: 0, transform: at(0, 0, 0.2) }]); });
  }

  nextTip(first = false) {
    if (!this.shown || this.failed) return; const box = this.root.querySelector('.ld-tip'), [icon, text] = TIPS[this.tip = (this.tip + 1) % TIPS.length], set = () => { box.querySelector('.pic').style.backgroundImage = `url(${url(icon)})`; box.querySelector('p').textContent = text; box.classList.remove('turn'); };
    if (first) set(); else { box.classList.add('turn'); setTimeout(set, 340); }
  }

  /** Files that arrived, out of files asked for. */
  files(loaded, total) { this.total = total; this.waiting = loaded < total; this.set(Math.min(0.97, loaded / Math.max(total, this.expect))); }
  set(p) {
    if (p <= this.p) return; this.p = p; this.moved = performance.now(); if (!this.failed && this.late) { this.late = false; this.root.classList.remove('stuck'); this.say(this.line); }
    const n = Math.round(p * 100); this.row.set(p); this.root.querySelector('.ld-n').textContent = `${n}%`; this.root.querySelector('.ld-log').setAttribute('aria-valuenow', n);
  }
  say(text, keep = false) { if (keep) this.line = text; this.root.querySelector('.ld-say').textContent = text; }

  show(text) { if (this.shown) return; this.shown = true; this.moved = performance.now(); this.root.classList.remove('done', 'gone'); this.p = 0; this.set(0.02); this.say(text, true); this.stage(); this.nextTip(true); }
  async done() {
    if (!this.shown) return; if (this.total) localStorage.setItem('crumb.files', this.total);
    this.set(1); this.shown = false; await new Promise((r) => setTimeout(r, 260)); this.root.classList.add('done');
    setTimeout(() => { if (this.shown) return; this.root.classList.add('gone'); for (const a of this.anims) a.cancel(); this.anims = []; }, 1200);
  }

  /** Thirty quiet seconds: either something has not arrived, or everything has and the machine is still setting it out. */
  slow() { this.late = true; if (this.waiting) { this.root.classList.add('stuck'); this.say('This is taking a while. The connection may be slow.'); } else this.say('Everything is here. Setting the table…'); }
  fail(message) {
    this.failed = true; this.shown = true; this.root.classList.remove('done', 'gone'); this.root.classList.add('stuck', 'burnt'); this.say('Something burnt. The kitchen did not open.');
    this.root.querySelector('.ld-tip p').textContent = message; for (const a of this.anims) { a.pause(); a.currentTime = 4300; } this.root.querySelector('.ld-again').focus();
  }
}
