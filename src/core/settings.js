/** What the player has set on the blackboard, and what each setting does. Kept with the profile. */
const DEF = { picture: 2, music: 3, sound: 3, mouse: 3, sway: true };
const LOOK = [0.45, 0.7, 1, 1.45, 2], loud = (n) => (n / 3) ** 1.5;

export class Settings {
  constructor(game) { this.game = game; const s = game.profile.data.settings ||= {}; this.v = Object.assign(s, { ...DEF, ...s }); this.apply(); }

  set(k, v) { if (this.v[k] === v) return; this.v[k] = v; this.apply(k); clearTimeout(this._t); this._t = setTimeout(() => this.game.profile.store(), 400); }

  apply(only) {
    const { engine, audio, rig, walker } = this.game, v = this.v, on = (k) => !only || only === k;
    if (on('picture') && !engine.lite && !engine.pinned) {
      // light: no contact shadow pass, no edge samples; good: some of each; best: everything the screen can show
      const dpr = window.devicePixelRatio || 1, q = engine.maxQuality = Math.min(dpr, [0.8, 1, 1.5][v.picture]);
      engine.quality = q; Object.assign(engine._ft, { ceil: q, sum: 0, n: 0, cool: 2 }); engine.composer.multisampling = [0, 2, 4][v.picture]; if (engine.ao) engine.ao.enabled = v.picture > 0;
      engine.renderer.setPixelRatio(q); engine.resize();
    }
    if (on('music') || on('sound')) audio.levels({ music: loud(v.music), sfx: loud(v.sound), amb: loud(v.sound), voice: loud(v.sound) });
    if (on('sway')) { rig.sway = v.sway ? 1 : 0; }
    v.walk = { ...(v.walk || {}), look: LOOK[v.mouse - 1], bob: v.sway ? 1 : 0 }; if (walker) Object.assign(walker.set, v.walk);
  }
}
