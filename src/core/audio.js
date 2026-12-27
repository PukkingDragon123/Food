/**
 * WebAudio manager. Every key maps to several real recorded variations (see /assets/sfx/manifest.json).
 * One-shots get random variation + slight pitch/gain jitter; loops expose live gain/rate for motion-driven audio.
 */
export class Audio {
  constructor() {
    this.ctx = null;
    this.buffers = new Map();
    this.manifest = {};
    this.loading = new Map();
    this.loops = new Set();
    this.last = new Map();
    this.ready = false;
    const unlock = () => { this.unlock(); };
    window.addEventListener('pointerdown', unlock, { once: false });
    window.addEventListener('keydown', unlock, { once: false });
  }

  async init() {
    try { this.manifest = await (await fetch('/assets/sfx/manifest.json')).json(); } catch { this.manifest = {}; }
  }

  /** Louder or softer by kind, 1 is how it was mixed. */
  levels(l) { this.level = { ...this.level, ...l }; for (const k in l) if (this.buses?.[k]) this.buses[k].gain.setTargetAtTime(this.stock[k] * l[k], this.ctx.currentTime, 0.08); }

  unlock() {
    if (!this.ctx) {
      const C = window.AudioContext || window.webkitAudioContext;
      this.ctx = new C({ latencyHint: 'interactive' });
      const c = this.ctx;
      this.master = c.createGain(); this.master.gain.value = 0.9;
      this.lp = c.createBiquadFilter(); this.lp.type = 'lowpass'; this.lp.frequency.value = 20000; this.lp.Q.value = 0.4;
      this.comp = c.createDynamicsCompressor(); this.comp.threshold.value = -14; this.comp.ratio.value = 3; this.comp.attack.value = 0.004; this.comp.release.value = 0.2;
      this.master.connect(this.lp); this.lp.connect(this.comp); this.comp.connect(c.destination);
      this.buses = {};
      for (const [k, v] of Object.entries({ sfx: 1, amb: 0.55, music: 0.32, voice: 0.8 })) {
        const g = c.createGain(); g.gain.value = v * (this.level?.[k] ?? 1); g.connect(this.master); this.buses[k] = g; (this.stock ||= {})[k] = v;
      }
      // tiny room reverb for close foley (generated impulse: small kitchen)
      this.verb = c.createConvolver();
      this.verb.buffer = this._impulse(0.55, 3.2);
      const vg = c.createGain(); vg.gain.value = 0.16;
      this.verb.connect(vg); vg.connect(this.master);
      this.ready = true;
      for (const fn of this._pending || []) fn();
      this._pending = [];
    }
    if (this.ctx.state === 'suspended') this.ctx.resume();
  }

  _impulse(dur, decay) {
    const c = this.ctx, n = Math.floor(c.sampleRate * dur);
    const b = c.createBuffer(2, n, c.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const d = b.getChannelData(ch);
      for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / n, decay) * (i < 40 ? i / 40 : 1);
    }
    return b;
  }

  async _load(file) {
    if (this.buffers.has(file)) return this.buffers.get(file);
    if (this.loading.has(file)) return this.loading.get(file);
    const p = (async () => {
      const ab = await (await fetch('/assets/sfx/' + file)).arrayBuffer();
      const buf = await this.ctx.decodeAudioData(ab);
      this.buffers.set(file, buf);
      return buf;
    })();
    this.loading.set(file, p);
    return p;
  }

  preload(keys) {
    const go = () => { for (const k of keys) for (const f of this.manifest[k] || []) this._load(f).catch(() => {}); };
    if (this.ready) go(); else (this._pending ||= []).push(go);
  }

  _pick(key, variant) {
    const list = this.manifest[key];
    if (!list || !list.length) return null;
    if (variant != null) return list[variant % list.length];
    let i = Math.floor(Math.random() * list.length);
    if (list.length > 1 && i === this.last.get(key)) i = (i + 1) % list.length;
    this.last.set(key, i);
    return list[i];
  }

  /** One-shot. */
  play(key, o = {}) {
    if (!this.ready) return null;
    const file = this._pick(key, o.variant);
    if (!file) return null;
    const c = this.ctx;
    const buf = this.buffers.get(file);
    const start = (b) => {
      const src = c.createBufferSource(); src.buffer = b;
      const rv = o.rateVar ?? 0.06, vv = o.volVar ?? 0.12;
      src.playbackRate.value = (o.rate ?? 1) * (1 + (Math.random() * 2 - 1) * rv);
      const g = c.createGain(); g.gain.value = (o.vol ?? 1) * (1 + (Math.random() * 2 - 1) * vv);
      let node = src;
      if (o.lowpass) { const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = o.lowpass; node.connect(f); node = f; }
      node.connect(g);
      if (o.pan) { const p = c.createStereoPanner(); p.pan.value = Math.max(-1, Math.min(1, o.pan)); g.connect(p); p.connect(this.buses[o.bus || 'sfx']); if (o.verb !== false) p.connect(this.verb); }
      else { g.connect(this.buses[o.bus || 'sfx']); if (o.verb !== false) g.connect(this.verb); }
      const off = o.offset ?? 0;
      src.start(c.currentTime + (o.delay || 0), off, o.dur);
      return src;
    };
    if (buf) return start(buf);
    this._load(file).then(start).catch(() => {});
    return null;
  }

  /** Continuous loop with live controls. */
  loop(key, o = {}) {
    const h = { key, vol: o.vol ?? 1, rate: o.rate ?? 1, src: null, g: null, alive: true, file: null };
    const begin = () => {
      const file = this._pick(key, o.variant);
      if (!file) return;
      h.file = file;
      this._load(file).then((b) => {
        if (!h.alive) return;
        const c = this.ctx;
        const src = c.createBufferSource(); src.buffer = b; src.loop = true; src.playbackRate.value = h.rate;
        const g = c.createGain(); g.gain.value = 0;
        let node = src;
        if (o.lowpass) { h.f = c.createBiquadFilter(); h.f.type = 'lowpass'; h.f.frequency.value = o.lowpass; node.connect(h.f); node = h.f; }
        node.connect(g); g.connect(this.buses[o.bus || 'amb']);
        src.start(0, Math.random() * Math.max(0, b.duration - 0.1));
        h.src = src; h.g = g;
        g.gain.setTargetAtTime(h.vol, c.currentTime, o.fadeIn ?? 0.4);
      }).catch(() => {});
    };
    h.set = (vol, tc = 0.08) => { h.vol = vol; if (h.g) h.g.gain.setTargetAtTime(vol, this.ctx.currentTime, tc); };
    h.setRate = (r, tc = 0.08) => { h.rate = r; if (h.src) h.src.playbackRate.setTargetAtTime(r, this.ctx.currentTime, tc); };
    h.setLowpass = (f, tc = 0.2) => { if (h.f) h.f.frequency.setTargetAtTime(f, this.ctx.currentTime, tc); };
    h.stop = (fade = 0.4) => {
      h.alive = false; this.loops.delete(h);
      if (h.g) { h.g.gain.setTargetAtTime(0, this.ctx.currentTime, fade / 3); const s = h.src; setTimeout(() => { try { s.stop(); } catch {} }, fade * 1000 + 100); }
    };
    this.loops.add(h);
    if (this.ready) begin(); else (this._pending ||= []).push(begin);
    return h;
  }

  /** Muffle everything (memory replay, through-window) */
  muffle(freq = 20000, tc = 0.6) { if (this.ready) this.lp.frequency.setTargetAtTime(freq, this.ctx.currentTime, tc); }
}
