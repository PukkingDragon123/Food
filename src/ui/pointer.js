import { url } from './icons.js';

/**
 * The mouse pointer is a dorayaki cut to an arrow, and its tip is the exact point. No limbs: the little fellow himself lives on the loading
 * screen and nowhere else. One face, two dots and a line of chocolate; the moods are in how it moves, always about that tip so it stays true. excited: a wag (something you can use, or a good one), confused: a shake of
 * the head (a click on nothing), surprised: a stretch (oops), focused: squashed down (holding on), sleepy: a slow sway (left alone).
 */
const MOVES = { excited: (t) => 7 * Math.sin(t * 15) * Math.exp(-t * 3.2), confused: (t) => 13 * Math.sin(t * 27) * Math.exp(-t * 5), surprised: (t) => -9 * Math.exp(-t * 4), sleepy: (t) => 5 * Math.sin(t * 1.5) * Math.min(1, t) };
export class Pointer {
  constructor(input, engine) {
    this.input = input; this.el = input.cursorEl; this.paw = this.el.querySelector('.paw'); this.now = null; this.hold = 0; this.quiet = 0; this.tilt = 0; this.spin = 0; this.sq = 1; this.sv = 0; this.x = input.px.x; this.y = input.px.y;
    this.paw.innerHTML = `<div class="who" style="background-image:url(${url('mouse')})"></div>`; this.who = this.paw.firstChild; this.mt = 0;
    input.on((t) => { if (t === 'down') { this.sv -= 5; if (!input.hovered && !input.active && !input.playing) this.miss = 0.001; } if (t === 'up') this.sv += 3.4; });
    engine.late.add((dt) => this.update(dt));
  }
  face(f) { if (f !== this.now) { this.now = f; this.mt = 0; } }
  /** Show a mood for a moment whatever else is going on. */
  feel(f, s = 1.1) { this.mood = f; this.hold = s; this.mt = 0; this.sv += f === 'surprised' ? 6 : 4; }
  update(dt) {
    const { input } = this, dx = input.px.x - this.x, dy = input.px.y - this.y; this.x = input.px.x; this.y = input.px.y; dt = Math.min(dt, 0.05); if (dt <= 0) return;
    this.quiet = Math.abs(dx) + Math.abs(dy) > 0.5 || input.down ? 0 : this.quiet + dt; this.hold -= dt;
    // the body hangs from the mitten: it swings behind the way you move, and squashes when it presses
    const want = Math.max(-16, Math.min(16, (-dx * 0.9 + dy * 0.25) / Math.max(dt, 0.008) * 0.009)), n = Math.ceil(dt / 0.008), h = dt / n;
    for (let i = 0; i < n; i++) { this.spin += ((want - this.tilt) * 210 - this.spin * 15) * h; this.tilt += this.spin * h; this.sv += (((input.down ? 0.9 : 1) - this.sq) * 420 - this.sv * 17) * h; this.sq += this.sv * h; }
    this.mt += dt; const lean = this.tilt + (MOVES[this.now]?.(this.mt) || 0);
    this.who.style.transform = `rotate(${lean.toFixed(2)}deg) scale(${(2 - this.sq).toFixed(3)}, ${this.sq.toFixed(3)})`;
    if (this.miss) { this.miss += dt; if (input.down && this.miss > 0.16) this.miss = 0; else if (!input.down) { this.miss = 0; if (this.hold <= 0) this.feel('confused', 0.7); } }          // a quick click on nothing
    this.face(this.hold > 0 ? this.mood : input.down ? 'focused' : this.el.classList.contains('hover') ? 'excited' : this.quiet > 22 ? 'sleepy' : 'happy');
  }
}
