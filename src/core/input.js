import { wake } from './activity.js';
import * as THREE from 'three';
import './pointing.js';

const _n = new THREE.Vector2();

/**
 * Pointer + interaction manager.
 * register(obj, { label, jp, cursor:'hover'|'grab', enabled(), onDown(hit,ev), onDrag(p), onUp(p), onClick(hit), onEnter, onLeave })
 */
export class Input {
  constructor(dom, camera) {
    this.dom = dom;
    this.camera = camera;
    this.ndc = new THREE.Vector2();
    this.px = new THREE.Vector2(innerWidth / 2, innerHeight / 2);
    this.vel = new THREE.Vector2();
    this.speed = 0;
    this.down = false;
    this.button = 0;
    this.holdTime = 0;
    this.pressure = 0;
    this.items = [];
    this.hovered = null;
    this.active = null;
    this.ray = new THREE.Raycaster();
    this.enabled = true;
    this.listeners = new Set();
    this.wheel = 0;
    this.locked = false;           // walking about: the pointer is the middle of the view
    this.reach = Infinity;         // how far away a thing may be and still be touched
    this.keys = new Set();
    this._last = performance.now();
    this._prev = new THREE.Vector2(this.px.x, this.px.y);
    this.cursorEl = document.getElementById('cursor');
    this._buildCursor();

    dom.addEventListener('pointermove', (e) => this._move(e));
    dom.addEventListener('pointerdown', (e) => this._down(e));
    window.addEventListener('pointerup', (e) => this._up(e));
    window.addEventListener('pointercancel', (e) => this._up(e));
    // the window loses focus mid-stir: the hand opens, as if the button had been let go
    const lost = () => { this.keys.clear(); if (this.down) this._up(null); this.emit('lost'); };
    window.addEventListener('blur', lost);
    document.addEventListener('visibilitychange', () => { if (document.hidden) lost(); });
    document.addEventListener('pointerlockchange', () => {
      const on = document.pointerLockElement === dom; if (on === this.locked) return;
      this.locked = on; if (on) this._centre(); const asked = this._unlocking; this._unlocking = false;
      this.emit(on ? 'locked' : 'unlocked', asked);
    });
    document.addEventListener('pointerlockerror', () => { this.lockRefused = true; this.emit('unlocked', true); });
    dom.addEventListener('contextmenu', (e) => e.preventDefault());
    dom.addEventListener('wheel', (e) => { this.wheel += Math.sign(e.deltaY); this.emit('wheel', Math.sign(e.deltaY)); }, { passive: true });
    window.addEventListener('keydown', (e) => { this.keys.add(e.code); if (!e.repeat) this.emit('key', e.key); });
    window.addEventListener('keyup', (e) => this.keys.delete(e.code));
    document.addEventListener('mouseleave', () => this.cursorEl.classList.add('hidden'));
    document.addEventListener('mouseenter', () => this.cursorEl.classList.remove('hidden'));
  }

  _buildCursor() {
    this.cursorEl.innerHTML = '<div class="paw"></div><div class="label"></div>';       // a cat's paw biscuit
    this.labelEl = this.cursorEl.querySelector('.label');
  }

  on(fn) { this.listeners.add(fn); return () => this.listeners.delete(fn); }
  emit(type, data) { for (const fn of this.listeners) fn(type, data); }

  register(obj, h) {
    const item = { obj, ...h };
    obj.traverse((o) => { o.userData._interact = item; });
    this.items.push(item);
    return () => {
      this.items = this.items.filter((i) => i !== item);
      obj.traverse((o) => { if (o.userData._interact === item) delete o.userData._interact; });   // no stale ownership
      if (this.hovered === item) { this.hovered = null; this._applyCursor(null); }
      if (this.active === item) this.active = null;
    };
  }

  /** Forget whatever is being pressed, pointed at or dragged, without telling anybody. */
  release() { this.down = false; this.active = this.hovered = null; this.holdTime = this.pressure = 0; this.cursorEl.classList.remove('grab'); this._applyCursor(null); }

  lock() {
    if (this.locked || this.lockRefused) return;
    try { const p = this.dom.requestPointerLock({ unadjustedMovement: false }); p?.catch?.(() => { this.lockRefused = !document.hasFocus() ? false : true; }); } catch { this.lockRefused = true; }
  }
  unlock() { if (this.locked) { this._unlocking = true; document.exitPointerLock(); } }
  _centre() { this.px.set(innerWidth / 2, innerHeight / 2); this.ndc.set(0, 0); this._prev.copy(this.px); this.cursorEl.style.transform = `translate(${this.px.x}px, ${this.px.y}px)`; }

  unregister(obj) { this.items = this.items.filter((i) => i.obj !== obj); }

  _setPx(e) {
    if (this.locked || !e) return;
    this.px.set(e.clientX, e.clientY);
    this.ndc.set((e.clientX / innerWidth) * 2 - 1, -(e.clientY / innerHeight) * 2 + 1);
    this.cursorEl.style.transform = `translate(${e.clientX}px, ${e.clientY}px)`;
  }

  _move(e) {
    wake();
    if (this.locked) { this.emit('look', e); return; }
    this._setPx(e);
    if (e.pressure && e.pointerType === 'pen') this.pressure = e.pressure;
    if (this.active && this.active.onDrag) this.active.onDrag(this._dragInfo());
  }

  _down(e) {
    wake();
    if (!this.enabled) return;
    this._setPx(e);
    this.down = true; this.button = e.button; this.holdTime = 0;
    this._downPx = this.px.clone();
    this.emit('down', e);
    const hit = this.pick();
    const it = hit && hit.item;
    if (it && (it.onDown || it.onClick || it.onDrag || it.onUp) && (!it.enabled || it.enabled())) {
      this.active = it;
      it._hit = hit;
      this.cursorEl.classList.add('grab');
      it.onDown?.(hit, e);
    }
  }

  _up(e) {
    if (!this.down) return;
    this.down = false;
    const a = this.active;
    this.active = null;
    this.cursorEl.classList.remove('grab');
    const moved = this._downPx ? this._downPx.distanceTo(this.px) : 0;
    if (a) {
      a.onUp?.(this._dragInfo());
      if (moved < 6 && a.onClick) { this.clicked = { hit: a._hit, t: performance.now() }; a.onClick(a._hit, e); }
    }
    this.emit('up', { e, moved, item: a });
  }

  _dragInfo() {
    return { ndc: this.ndc, px: this.px, vel: this.vel, speed: this.speed, hold: this.holdTime, ray: this.rayFromPointer() };
  }

  rayFromPointer() {
    this.ray.setFromCamera(this.ndc, this.camera);
    return this.ray.ray;
  }

  /** Intersect pointer ray with plane (normal, point). */
  planeHit(normal, point, out = new THREE.Vector3()) {
    const plane = new THREE.Plane().setFromNormalAndCoplanarPoint(normal, point);
    return this.rayFromPointer().intersectPlane(plane, out);
  }

  /** What is under the pointer. On foot the aim is forgiving: a near miss finds the thing right beside it. */
  pick() {
    const hit = this._pick(0, 0); if (hit || !this.soft) return hit;
    const a = this.camera.aspect; for (const r of [0.03, 0.065]) for (let i = 0; i < 6; i++) { const h = this._pick(Math.cos(i * 1.047 + r * 9) * r / a, Math.sin(i * 1.047 + r * 9) * r); if (h) return h; }
    return null;
  }

  _pick(dx, dy) {
    _n.set(this.ndc.x + dx, this.ndc.y + dy); this.ray.setFromCamera(_n, this.camera);
    const objs = this.items.filter((i) => (!i.enabled || i.enabled()) && i.obj.visible).map((i) => i.obj);
    const hits = this.ray.intersectObjects(objs, true);
    for (const h of hits) {
      if (h.distance > this.reach) break;
      let o = h.object;
      if (o.material && o.material.visible === false && !o.userData.pickable) continue;
      while (o && !o.userData._interact) o = o.parent;
      if (!o) continue;
      const it = o.userData._interact;
      // food lying in front of a tray belongs to the hand working on it, not to the tray behind
      const front = it.behind && this.ray.intersectObjects(it.behind(), true)[0];
      if (front && front.distance < h.distance + 0.004) return null;
      return { ...h, item: it };
    }
    return null;
  }

  update(dt) {
    const now = performance.now();
    const d = this.px.clone().sub(this._prev);
    const inst = d.divideScalar(Math.max(dt, 1e-3));
    this.vel.lerp(inst, 1 - Math.exp(-dt * 18));
    this.speed = this.vel.length();
    this._prev.copy(this.px);
    if (this.down) {
      this.holdTime += dt;
      if (!this.pressure || this.pressure === 0.5) this.pressure = Math.min(1, 0.25 + this.holdTime * 0.6);
    } else this.pressure = 0;
    this._last = now;
    if (!this.active) {
      const hit = this.enabled ? this.pick() : null;
      const item = hit ? hit.item : null; this.at = hit;
      if (item !== this.hovered) {
        this.hovered?.onLeave?.();
        this.hovered = item;
        item?.onEnter?.(hit);
        this._applyCursor(item);
      }
      if (item && item.onHover) item.onHover(hit);
    }
    if (this.active?.onHold) this.active.onHold(this._dragInfo(), dt);
  }

  _applyCursor(item) {
    const c = this.cursorEl;
    c.classList.toggle('hover', !!item);
    const label = item && (typeof item.label === 'function' ? item.label() : item.label);
    if (label) {
      const jp = item.jp ? `<small>${typeof item.jp === 'function' ? item.jp() : item.jp}</small>` : '';
      this.labelEl.innerHTML = `<span class="t">${label}</span>${jp}`;
      this.labelEl.classList.add('on');
    } else this.labelEl.classList.remove('on');
  }

  refreshCursor() { this._applyCursor(this.hovered); }
  hideCursor(h) { this.cursorEl.classList.toggle('hidden', h); }
}
