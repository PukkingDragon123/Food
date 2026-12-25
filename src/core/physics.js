import * as THREE from 'three';
import { wake } from './activity.js';

const STEP = 1 / 120, _v = new THREE.Vector3(), _q = new THREE.Quaternion(), _m = new THREE.Matrix4(), _i = new THREE.Matrix4();

/** Every vertex under `obj`, in obj's own unscaled frame (what a hull is built from). */
function points(obj, max = 900) {
  obj.updateWorldMatrix(true, true);
  const inv = _i.compose(obj.getWorldPosition(new THREE.Vector3()), obj.getWorldQuaternion(new THREE.Quaternion()), new THREE.Vector3(1, 1, 1)).invert().clone();
  const ms = []; let total = 0;
  obj.traverse((o) => { if (o.isMesh && !o.isInstancedMesh && o.visible && o.geometry?.attributes.position) { ms.push(o); total += o.geometry.attributes.position.count; } });
  const step = Math.max(1, Math.floor(total / max)), out = [];
  for (const o of ms) {
    const p = o.geometry.attributes.position; _m.multiplyMatrices(inv, o.matrixWorld);
    for (let i = 0; i < p.count; i += step) { _v.fromBufferAttribute(p, i).applyMatrix4(_m); out.push(_v.x, _v.y, _v.z); }
  }
  return new Float32Array(out);
}

/**
 * Rigid bodies (Rapier, WASM). Things on the table have weight: pick one up and it swings from your fingers, let go
 * and it lands, rolls, tips or breaks. Fixed 120 Hz steps with interpolation, asleep (and free) when nothing moves.
 */
export class Physics {
  constructor() { this.bodies = new Map(); this.statics = []; this.acc = 0; this.held = null; }

  async init() {
    if (this._p) return this._p;
    return (this._p = (async () => {
      const R = (await import('@dimforge/rapier3d-compat')).default;
      await R.init();
      this.R = R; this.world = new R.World({ x: 0, y: -9.81, z: 0 }); this.world.timestep = STEP;
      const box = (x0, x1, y0, y1, z0, z1, f = 0.6) => this.world.createCollider(R.ColliderDesc.cuboid((x1 - x0) / 2, (y1 - y0) / 2, (z1 - z0) / 2).setTranslation((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2).setFriction(f).setRestitution(0.12));
      box(1.0, 2.2, 0.66, 0.72, -1.67, -0.92);               // prep table
      box(-0.5, 7.5, -0.3, 0, -3.6, 0.6, 0.8);               // floor
      box(0.18, 2.32, 0.5, 0.85, -3.2, -2.57);               // counter
      box(-0.5, 7.5, 0, 3, -3.5, -3.2);                      // back wall
      this.ready = true;
    })());
  }

  /** The things that hold still right now (bowl, board, scale...): rebuilt each time you pick something up. */
  setStatics(objs) {
    for (const c of this.statics) this.world.removeCollider(c, false);
    this.statics = [];
    for (const o of objs) {
      const p = o.getWorldPosition(new THREE.Vector3()), q = o.getWorldQuaternion(new THREE.Quaternion());
      let d;
      if (o.userData.hollow) {                               // bowls and tins keep their inside
        const pts = [], idx = []; let base = 0;
        const inv = new THREE.Matrix4().compose(p, q, new THREE.Vector3(1, 1, 1)).invert();
        o.traverse((m) => { if (!m.isMesh || !m.visible || m.userData.dough) return; const a = m.geometry.attributes.position, ix = m.geometry.index, M = new THREE.Matrix4().multiplyMatrices(inv, m.matrixWorld);
          for (let i = 0; i < a.count; i++) { _v.fromBufferAttribute(a, i).applyMatrix4(M); pts.push(_v.x, _v.y, _v.z); }
          for (let i = 0; i < (ix ? ix.count : a.count); i++) idx.push(base + (ix ? ix.getX(i) : i)); base += a.count; });
        if (idx.length) d = this.R.ColliderDesc.trimesh(new Float32Array(pts), new Uint32Array(idx));
      } else { const pts = points(o, 400); if (pts.length >= 12) d = this.R.ColliderDesc.convexHull(pts); }
      if (d) this.statics.push(this.world.createCollider(d.setTranslation(p.x, p.y, p.z).setRotation(q).setFriction(0.6).setRestitution(0.1)));
    }
  }

  /** Give obj a body. o: {mass, friction, bounce, spin, onHit(speed, point), onRest(), keep} */
  add(obj, o = {}) {
    if (this.bodies.has(obj)) return this.bodies.get(obj);
    let root = obj; while (root.parent) root = root.parent;
    root.attach(obj);
    const R = this.R, p = obj.position, q = obj.quaternion;
    const rb = this.world.createRigidBody(R.RigidBodyDesc.dynamic().setTranslation(p.x, p.y, p.z).setRotation(q).setCcdEnabled(true).setAngularDamping(o.spin ?? 0.8).setLinearDamping(0.05));
    const hull = R.ColliderDesc.convexHull(o.points || points(obj)) || R.ColliderDesc.ball(0.01);
    this.world.createCollider(hull.setMass(o.mass ?? 0.2).setFriction(o.friction ?? 0.55).setRestitution(o.bounce ?? 0.12), rb);
    const b = { obj, rb, o, p0: p.clone(), q0: q.clone(), p1: p.clone(), q1: q.clone(), v: new THREE.Vector3(), quiet: 0, hitT: 0 };
    this.bodies.set(obj, b);
    obj.userData.body = { free: () => this.remove(obj) };       // motion.js lets go of the body before it carries something
    return b;
  }

  remove(obj) {
    const b = this.bodies.get(obj); if (!b) return;
    if (this.held?.b === b) this.held = null;
    this.world.removeRigidBody(b.rb); this.bodies.delete(obj); delete obj.userData.body;
  }

  /** Hold a body by a point on it: it hangs and swings from there. target() is where your fingers are. */
  grab(obj, at, target) {
    const b = this.bodies.get(obj);
    this.held = { b, local: at.clone().sub(obj.position).applyQuaternion(obj.quaternion.clone().invert()), target };
    b.rb.setAngularDamping(4);
  }

  release() { if (!this.held) return null; const b = this.held.b; b.rb.setAngularDamping(b.o.spin ?? 0.8); this.held = null; return b; }

  update(dt) {
    if (!this.ready || !this.bodies.size) return;
    this.acc = Math.min(this.acc + dt, 0.1);
    let moving = false;
    while (this.acc >= STEP) {
      this.acc -= STEP;
      if (this.held) {
        const { b, local, target } = this.held, t = b.rb.translation(), r = b.rb.rotation(), lv = b.rb.linvel(), m = b.rb.mass();
        const w = local.clone().applyQuaternion(_q.set(r.x, r.y, r.z, r.w)).add(t), av = b.rb.angvel();
        const arm = w.clone().sub(t), pv = new THREE.Vector3(av.x, av.y, av.z).cross(arm).add(lv);
        const f = target().clone().sub(w).multiplyScalar(420).addScaledVector(pv, -34).clampLength(0, 90).setY(0).add(new THREE.Vector3(0, THREE.MathUtils.clamp((target().y - w.y) * 420 - pv.y * 34, -90, 90) + 9.81, 0));
        b.rb.applyImpulseAtPoint(f.multiplyScalar(m * STEP), w, true);
      }
      for (const b of this.bodies.values()) { const v = b.rb.linvel(); b.v.set(v.x, v.y, v.z); b.p0.copy(b.p1); b.q0.copy(b.q1); }
      this.world.step();
      for (const b of [...this.bodies.values()]) {
        const v = b.rb.linvel(), t = b.rb.translation(), r = b.rb.rotation();
        b.p1.set(t.x, t.y, t.z); b.q1.set(r.x, r.y, r.z, r.w); b.hitT -= STEP;
        const hit = Math.hypot(v.x - b.v.x, v.y - b.v.y + 9.81 * STEP, v.z - b.v.z);        // speed lost in one step: a knock
        if (hit > 0.35 && b.hitT <= 0 && this.held?.b !== b) { b.hitT = 0.09; b.o.onHit?.(hit, b.p1.clone(), b.v.clone()); }
        const sp = Math.hypot(v.x, v.y, v.z);
        if (sp > 0.012 || this.held?.b === b) { b.quiet = 0; moving = true; } else if ((b.quiet += STEP) > 0.45 && b.quiet < 10) { b.quiet = 10; b.o.onRest?.(b); }
      }
    }
    if (moving) wake();
    const k = this.acc / STEP;
    for (const b of this.bodies.values()) { b.obj.position.lerpVectors(b.p0, b.p1, k); b.obj.quaternion.slerpQuaternions(b.q0, b.q1, k); }
  }
}
