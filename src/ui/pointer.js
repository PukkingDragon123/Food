import { url } from './icons.js';

/**
 * The pointer is somebody: a small dorayaki with one arm out. The mitten tip is the exact point; the face says how things are going.
 * Moods: happy (at rest), excited (over something you can use, or after a good one), focused (holding on), confused (a click on nothing),
 * surprised (oops), sleepy (left alone).
 */
const FACES = ['happy', 'excited', 'focused', 'confused', 'sleepy', 'surprised'];
export class Pointer {
  constructor(input, engine) {
    this.input = input; this.el = input.cursorEl; this.paw = this.el.querySelector('.paw'); this.now = null; this.hold = 0; this.quiet = 0; this.tilt = 0; this.spin = 0; this.sq = 1; this.sv = 0; this.x = input.px.x; this.y = input.px.y;
    this.paw.innerHTML = '<div class="who">' + FACES.map((f) => `<i data-f="${f}" style="background-image:url(${url('p_' + f)})"></i>`).join('') + '</div>'; this.who = this.paw.firstChild; this.pics = Object.fromEntries([...this.who.children].map((e) => [e.dataset.f, e])); this.face('happy');
    input.on((t) => { if (t === 'down') { this.sv -= 5; if (!input.hovered && !input.active && !input.playing) this.miss = 0.001; } if (t === 'up') this.sv += 3.4; });
    engine.late.add((dt) => this.update(dt));
  }
  face(f) { if (f === this.now) return; if (this.now) this.pics[this.now].classList.remove('on'); this.now = f; this.pics[f].classList.add('on'); }
  /** Show a mood for a moment whatever else is going on. */
  feel(f, s = 1.1) { this.mood = f; this.hold = s; this.sv += f === 'surprised' ? 6 : 4; }
  update(dt) {
    const { input } = this, dx = input.px.x - this.x, dy = input.px.y - this.y; this.x = input.px.x; this.y = input.px.y; dt = Math.min(dt, 0.05); if (dt <= 0) return;
    this.quiet = Math.abs(dx) + Math.abs(dy) > 0.5 || input.down ? 0 : this.quiet + dt; this.hold -= dt;
    // the body hangs from the mitten: it swings behind the way you move, and squashes when it presses
    const want = Math.max(-34, Math.min(34, (-dx * 0.9 + dy * 0.25) / Math.max(dt, 0.008) * 0.016)), n = Math.ceil(dt / 0.008), h = dt / n;
    for (let i = 0; i < n; i++) { this.spin += ((want - this.tilt) * 210 - this.spin * 15) * h; this.tilt += this.spin * h; this.sv += (((input.down ? 0.9 : 1) - this.sq) * 420 - this.sv * 17) * h; this.sq += this.sv * h; }
    this.who.style.transform = `rotate(${this.tilt.toFixed(2)}deg) scale(${(2 - this.sq).toFixed(3)}, ${this.sq.toFixed(3)})`;
    if (this.miss) { this.miss += dt; if (input.down && this.miss > 0.16) this.miss = 0; else if (!input.down) { this.miss = 0; } }
    this.face(this.hold > 0 ? this.mood : input.down ? 'focused' : this.el.classList.contains('hover') ? 'excited' : this.quiet > 22 ? 'sleepy' : 'happy');
  }
}
