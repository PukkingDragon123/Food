import { canvasMaterial } from './props.js';
import { drawLCD } from './paper.js';

/** Kitchen scale: real LCD on the modelled display, ON/OFF + TARE buttons, reading that settles like a load cell. */
export class Scale {
  constructor(game, kitchen, source) {
    this.game = game; this.k = kitchen; this.obj = kitchen.p.Scale;
    this.source = source;          // () => grams on the platform
    this.on = false; this.tare = 0; this.shown = 0; this.vel = 0; this.drawn = null; this.boot = 0;
    const lcd = Object.values(this.obj.parts).find((o) => o.isMesh && o.userData.lcd);
    this.lcd = lcd ? canvasMaterial(lcd, 512, 192, { emissive: true, rough: 0.25 }) : null;
    this.buttons = {};
    for (const o of Object.values(this.obj.parts)) if (o.userData.button) this.buttons[o.userData.button] = o;
    this._draw();
    game.engine.add((dt) => this.update(dt));
  }

  power(on = !this.on) {
    this.on = on; this.boot = on ? 0.6 : 0;
    this.tare = on ? this.source() : 0; this.shown = 0;
    this.game.audio.play('knob', { vol: 0.25, rate: 1.8 });
    this.press(this.buttons['ON/OFF']);
  }

  zero() { this.tare = this.source(); this.game.audio.play('knob', { vol: 0.22, rate: 2 }); this.press(this.buttons.TARE); }

  press(btn) {
    if (!btn) return;
    const y0 = btn.position.y;
    btn.position.y = y0 - 0.0008;
    setTimeout(() => { btn.position.y = y0; }, 120);
  }

  grams() { return this.source() - this.tare; }

  update(dt) {
    if (!this.lcd) return;
    if (this.boot > 0) { this.boot -= dt; this._draw(true); return; }
    // load cell: under-damped approach with a little last-digit flicker while loading
    const target = this.on ? this.grams() : 0;
    dt = Math.min(dt, 0.04);
    this.vel += ((target - this.shown) * 60 - this.vel * 11) * dt;
    this.shown += this.vel * dt;
    this._draw();
  }

  _draw(blink = false) {
    const g = Math.round(this.shown);
    const key = `${this.on}|${blink}|${g}`;
    if (key === this.drawn) return;
    this.drawn = key;
    drawLCD(this.lcd.ctx, 512, 192, { on: this.on, grams: Math.abs(g) < 1 ? 0 : g, blink });
    this.lcd.tex.needsUpdate = true;
    this.lcd.mat.emissiveIntensity = this.on ? 0.55 : 0;
  }
}
