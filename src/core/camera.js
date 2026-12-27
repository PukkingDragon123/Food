import * as THREE from 'three';

const ease = (t) => (t < 0.5 ? 16 * t ** 5 : 1 - (-2 * t + 2) ** 5 / 2); // quintic in-out
const easeSoft = (t) => t * t * (3 - 2 * t);

/** Cinematic station camera: arcing spline moves, handheld breathing, mouse parallax, shake. */
export class CameraRig {
  constructor(camera, input) {
    this.cam = camera;
    this.input = input;
    this.pos = new THREE.Vector3(0, 1.5, 2);
    this.target = new THREE.Vector3(0, 1, 0);
    this.fov = 42;
    this.move = null;
    this.parallax = 1;
    this.breath = 1; this.sway = 1;          // 0: a still camera, for those it makes ill
    this.shakeAmt = 0;
    this.t = 0;
    this._lp = new THREE.Vector2();
    this.roll = 0;
  }

  set(pos, target, fov = this.fov) {
    // a cut ends any glide in progress: whoever awaits it carries on
    const m = this.move;
    this.pos.copy(pos); this.target.copy(target); this.fov = fov; this.move = null;
    m?.onDone();
  }

  /** Move with an arc. opts: duration, lift (m), fov, onDone */
  goTo(pos, target, opts = {}) {
    const from = { p: this.pos.clone(), t: this.target.clone(), f: this.fov };
    const to = { p: pos.clone(), t: target.clone(), f: opts.fov ?? this.fov };
    const dist = from.p.distanceTo(to.p);
    const dur = opts.duration ?? THREE.MathUtils.clamp(0.9 + dist * 0.35, 0.9, 2.4);
    const mid = from.p.clone().lerp(to.p, 0.5);
    const lift = opts.lift ?? Math.min(0.35, dist * 0.12);
    // pull mid point away from both targets so we glide around rather than through
    const away = mid.clone().sub(from.t.clone().lerp(to.t, 0.5)).setY(0).normalize().multiplyScalar(Math.min(0.5, dist * 0.18));
    mid.add(away).add(new THREE.Vector3(0, lift, 0));
    const curve = new THREE.CatmullRomCurve3([from.p, mid, to.p], false, 'centripetal');
    const was = this.move; this.move = null; was?.onDone();            // a new glide takes over: whoever waited for the last one carries on
    return new Promise((res) => {
      this.move = { from, to, curve, dur, k: 0, onDone: () => { opts.onDone?.(); res(); } };
    });
  }

  goToStation(st, opts) { return this.goTo(st.pos, st.target, { fov: st.fov, ...opts }); }

  shake(a = 0.01) { a *= this.sway; this.shakeAmt = Math.max(this.shakeAmt, a); }

  update(dt) {
    this.t += dt;
    if (this.hold) return;                 // someone else is flying the camera (the floor plan)
    if (this.move) {
      const m = this.move;
      m.k = Math.min(1, m.k + dt / m.dur);
      const e = ease(m.k);
      this.pos.copy(m.curve.getPointAt(e));
      // target leads slightly so the camera "looks where it goes"
      const te = easeSoft(Math.min(1, e * 1.08));
      this.target.copy(m.from.t).lerp(m.to.t, te);
      this.fov = THREE.MathUtils.lerp(m.from.f, m.to.f, e) + Math.sin(e * Math.PI) * 2.5;
      if (m.k >= 1) { this.move = null; m.onDone(); }
    }
    // handheld breathing
    const b = this.breath * this.sway;
    const t = this.t;
    const off = new THREE.Vector3(
      Math.sin(t * 0.61) * 0.0035 + Math.sin(t * 1.37 + 1.3) * 0.0012,
      Math.sin(t * 0.83 + 0.4) * 0.0028 + Math.sin(t * 1.91) * 0.0008,
      Math.sin(t * 0.47 + 2.1) * 0.002,
    ).multiplyScalar(b);
    // mouse parallax look-around (smoothed)
    const ndc = this.input ? this.input.ndc : new THREE.Vector2();
    this._lp.lerp(ndc, 1 - Math.exp(-dt * 3));
    const dir = this.target.clone().sub(this.pos);
    const dist = dir.length();
    const right = new THREE.Vector3().crossVectors(dir, this.cam.up).normalize();
    const up = new THREE.Vector3().crossVectors(right, dir).normalize();
    const par = this.parallax * dist * 0.035 * this.sway;
    const tgt = this.target.clone().addScaledVector(right, this._lp.x * par).addScaledVector(up, this._lp.y * par * 0.6);
    // shake
    if (this.shakeAmt > 1e-5) {
      off.x += (Math.random() - 0.5) * this.shakeAmt;
      off.y += (Math.random() - 0.5) * this.shakeAmt;
      this.shakeAmt *= Math.exp(-dt * 9);
    }
    this.cam.position.copy(this.pos).add(off);
    this.cam.lookAt(tgt);
    if (this.roll) this.cam.rotateZ(this.roll);
    if (Math.abs(this.cam.fov - this.fov) > 1e-3) { this.cam.fov = this.fov; this.cam.updateProjectionMatrix(); }
  }
}
