import { clearTweens } from '../game/motion.js';
import { volumesSince, volumeMark } from '../food/dough.js';

/**
 * A stage for one dish. A cooking session never touches the real engine, input, overlay or audio: it gets stand-ins
 * that write down everything it hooks up. close() takes it all back at once, wherever in a step the player walked away:
 * updaters, click targets, notes, loops, tweens, props, food volumes, and the room exactly as it was. After that the
 * stand-ins are deaf and their promises never settle, so whatever was still waiting inside a step simply ends there.
 */
const NEVER = new Promise(() => {}), noop = () => {};
const inertHandle = () => ({ remove: noop, el: document.createElement('i'), set: noop, setRate: noop, setLowpass: noop, stop: noop });

/** a stand-in for `target`: `over` wins, methods stay bound to the real thing, writes go through */
function standIn(target, over, dead, deadOver = {}) {
  const bound = new Map();
  return new Proxy(target, {
    get(t, k) {
      const o = dead() && k in deadOver ? deadOver[k] : over[k];
      if (o !== undefined) return o;
      const v = t[k];
      if (typeof v !== 'function' || k === 'constructor') return v;
      if (!bound.has(v)) bound.set(v, (...a) => v.apply(t, a));
      return bound.get(v);
    },
    set(t, k, v) { if (!dead()) t[k] = v; return true; },
  });
}

export class Scope {
  constructor(base) {
    this.base = base; this.closed = false; this.undo = new Set();
    const { engine, input, overlay, audio, rig } = base, dead = () => this.closed, keep = (off) => { this.undo.add(off); return () => { this.undo.delete(off); off(); }; };
    const handle = (h, end) => { const off = () => h[end](); this.undo.add(off); const was = h[end].bind(h); h[end] = (...a) => { this.undo.delete(off); was(...a); }; return h; };
    this.game = Object.create(base, {
      engine: { value: standIn(engine, { add: (fn) => keep(engine.add(fn)) }, dead, { add: () => noop, focus: noop, aoScale: noop }) },
      input: { value: standIn(input, { register: (o, h) => keep(input.register(o, h)), on: (fn) => keep(input.on(fn)) }, dead, { register: () => noop, on: () => noop, hideCursor: noop }) },
      overlay: { value: standIn(overlay, {
        hint: (...a) => handle(overlay.hint(...a), 'remove'), gesture: (...a) => handle(overlay.gesture(...a), 'remove'),
      }, dead, { hint: inertHandle, gesture: inertHandle, say: () => NEVER, caption: () => NEVER, recipeBoard: () => NEVER, result: () => NEVER, fade: () => NEVER, word: noop, burst: noop, setStep: noop, setRecipe: noop, showYen: noop, hideSteps: noop, keepClear: noop, number: noop, feel: noop }) },
      audio: { value: standIn(audio, { loop: (...a) => handle(audio.loop(...a), 'stop') }, dead, { play: noop, loop: inertHandle }) },
      rig: { value: standIn(rig, {}, dead, { goTo: () => NEVER, goToStation: () => NEVER, set: noop, shake: noop }) },
      scope: { value: this },
    });
    this._remember();
  }

  onClose(fn) { this.undo.add(fn); return fn; }

  /** the room before anyone cooked: who is in it, where, how bright */
  _remember() {
    const { apartment: apt, engine, rig } = this.base; this.nodes = new Map(); this.vol = volumeMark();
    const cam = engine.camera, each = (o, fn) => { if (o.userData.keep) return; fn(o); if (o !== cam) for (const c of o.children) each(c, fn); }; this.each = each;        // what hangs from the view (hands) and whoever is visiting look after themselves
    each(apt.scene, (o) => this.nodes.set(o, { parent: o.parent, visible: o.visible, p: o.position.clone(), q: o.quaternion.clone(), s: o.scale.clone(), i: o.isLight ? o.intensity : 0, m: o.material }));
    this.shared = new Set(); const know = (o) => { if (o.geometry) this.shared.add(o.geometry); for (const m of [o.material].flat()) if (m) this.shared.add(m); };
    apt.scene.traverse(know); for (const src of Object.values(this.base.kit?.src || {})) (src.scene || src).traverse?.(know);
    this.rig = { parallax: rig.parallax, breath: rig.breath }; this.env = apt.scene.environmentIntensity; this.dof = engine.dof.bokehScale;
  }

  close() {
    if (this.closed) return; this.closed = true;
    const { apartment: apt, engine, input, overlay, rig } = this.base, scene = apt.scene;
    for (const off of [...this.undo]) { try { off(); } catch (e) { console.error('scope', e); } } this.undo.clear();
    clearTweens(); input.release?.(); apt.hood = false; apt.work = null;
    for (const g of [...(overlay.gauges || [])]) g.drop(); overlay.clearHints(); for (const it of [...overlay.items]) overlay._remove(it, true); overlay.sheet.close(); overlay.setStep(0);
    document.body.classList.remove('shooting'); for (const e of document.querySelectorAll('.viewfinder, .print, .flash, .hold')) e.remove();
    for (const v of volumesSince(this.vol)) v.dispose();
    // whatever the dish added leaves; whatever it moved goes home
    const cam = engine.camera, gone = [];
    this.each(scene, (o) => { if (!this.nodes.has(o) && this.nodes.has(o.parent)) gone.push(o); }); for (const o of cam.children) if (!o.userData.keep) gone.push(o);
    for (const o of gone) { o.removeFromParent(); o.traverse((c) => { if (c.geometry && !this.shared.has(c.geometry)) c.geometry.dispose(); for (const m of [c.material].flat()) if (m && !this.shared.has(m)) m.dispose(); if (c.isInstancedMesh) c.dispose(); }); }
    for (const [o, w] of this.nodes) {
      if (o.parent !== w.parent) { if (w.parent) w.parent.add(o); else if (o.parent) o.removeFromParent(); }
      if (o === cam) continue; o.visible = w.visible; o.position.copy(w.p); o.quaternion.copy(w.q); o.scale.copy(w.s); if (o.isLight) o.intensity = w.i; if (w.m) o.material = w.m;
    }
    this.nodes.clear(); this.shared.clear();
    for (const h of Object.values(apt.hinges)) h.shut?.(); apt.ovenHeat = 0; if (apt.ovenElement) apt.ovenElement.emissiveIntensity = 0;
    scene.environmentIntensity = this.env; Object.assign(rig, this.rig); rig.shakeAmt = 0; rig.roll = 0; engine.dof.bokehScale = this.dof;
  }
}

