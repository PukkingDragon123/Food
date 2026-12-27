import * as THREE from 'three';

/**
 * Skill without gauges. These judge how well a thing was done (how much was poured, how hard the egg was hit, whether the whisk
 * keeps going round) and never draw anything: what the player reads is the food, the scale's own display, a height, a sound.
 */
class Skill {
  constructor(ov) { this.ov = ov; (ov.gauges ||= new Set()).add(this); }
  solid() { return []; }
  drop() { if (this.gone) return; this.gone = true; this.ov.gauges.delete(this); this.off?.(); this.ov.number(null, this); }
  remove(wait = 0) { if (wait && !this.gone) setTimeout(() => this.drop(), wait); else this.drop(); }
}

/** How hard the egg meets the rim: hold to lift it, let go to knock. Low is a tap, high is a mess. */
export class EggDial extends Skill {
  constructor(ov) { super(ov); ov.dial = this; this.v = 0; this.tries = 0; this.perk = window.game?.profile.data.unlocked.sky_eggs ? 0.05 : 0; }
  get z() { return [['best', 0.40 - this.perk, 0.66 + this.perk]]; }
  read() { const v = this.v, [, a, b] = this.z[0]; return v < 0.10 ? (this.tries ? 'good' : 'soft') : v > 0.88 ? 'hard' : v >= a && v <= b ? 'best' : 'good'; }
  flick(speed) { this.v = THREE.MathUtils.clamp(speed / 1.95, 0, 1); }
  show(how) { if (how === 'soft') this.tries++; this.v = 0; this.ov.word(how); }
  open() {}
}

/** Pours, pushes, thickness, colour in the oven. zones: [[kind, from, to]] in the units of `max`; `read` puts one plain number by the work. */
export class SkillDial extends Skill {
  constructor(ov, engine, { anchor, max = 1, zones = [], read = '' }) { super(ov); this.max = max; this.v = 0; this.p = 0; this.z = zones; this.anchor = anchor; this.num = !!read; ov.dial = this; if (read) this.text(read); }
  zone(list) { this.z = list; }
  text(html) { if (this.num && !this.gone) this.ov.number(html, this); }
  set(v, p = null, html = null) { this.v = v; if (p != null) this.p = p; if (html != null) this.text(html); return this; }
  /** Which zone a value lies in: the narrow best wins over the good around it. */
  read(v = this.v) { let how = null; for (const [k, a, b] of this.z) if (v >= a && v <= b && (how == null || k === 'best' || (k === 'bad' && how !== 'best'))) how = k; return how; }
  cheer(how) { if (how) this.ov.word(how); return how; }
}

/** How far a job has got. If there is a number of things to do, it floats by the hand: 3 / 8. */
export class Meter extends Skill {
  constructor(ov, { beads = 0 } = {}) { super(ov); this.p = 0; this.n = beads; }
  set(p) { this.p = THREE.MathUtils.clamp(p, 0, 1); }
  count(n) { if (this.n && !this.gone) this.ov.number(`${n}<small>${this.n}</small>`, this); }
  bump() {} combo() {}
}

/** Round and round at a steady pace: the smoother you stir, the faster it comes together (up to 1.9 times). */
export class WhiskRing extends Skill {
  constructor(ov, engine, audio, { center }) { super(ov); ov.ring = this; this.c = center; this.a = 0; this.sync = 0; this.total = 0; this.inside = 0; this.pace = 0; }
  update(dt, tip, holding) {
    const dx = tip.x - this.c.x, dz = tip.z - this.c.z, me = Math.atan2(dx, -dz), vel = this.prev == null ? 0 : Math.atan2(Math.sin(me - this.prev), Math.cos(me - this.prev)) / Math.max(dt, 1e-3); this.prev = this.a = me;
    this.pace += ((holding ? Math.abs(vel) : 0) - this.pace) * (1 - Math.exp(-dt * 5)); const ok = holding && this.pace > 2.2 && Math.hypot(dx, dz) > 0.008;
    this.sync += ((ok ? 1 : 0) - this.sync) * (1 - Math.exp(-dt * (ok ? 4 : 7))); if (holding) { this.total += dt; if (ok) this.inside += dt; }
    return 1 + 0.9 * this.sync;
  }
  /** 'best' | 'good' | 'ok' */
  finish() { const q = this.total > 0.4 ? this.inside / this.total : 0, how = q > 0.72 ? 'best' : q > 0.4 ? 'good' : 'ok'; this.drop(); if (how !== 'ok') this.ov.word(how); return how; }
}
