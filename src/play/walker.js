import * as THREE from 'three';
import { B } from '../core/assets.js';
import { Body } from './body.js';

/**
 * Your own two feet. Walks the flat at the height of a small person, bumps softly into whatever really stands there
 * (the floor plan is read from the furniture itself, so it follows every rearrangement) and hands the camera over to
 * the close-up stations and back without a cut.
 */
const CELL = 0.02, X0 = -0.1, Y0 = -0.1, W = 365, H = 175;             // 7.3 x 3.5 m, in Blender floor coordinates
const EYE = 1.36, BODY = 0.17, LOW = 0.14, HIGH = 1.22, FOV = 60;
const GENKAN = { x: 1.3, y: 0.95, drop: 0.12 };
const damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt)), clamp = THREE.MathUtils.clamp;

/** Distance in metres from every floor cell to the nearest thing you would walk into. */
export function readFloor(scene, skip = () => false) {
  const solid = new Uint8Array(W * H), box = new THREE.Box3(), a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
  const mark = (x, y) => { const i = Math.floor((x - X0) / CELL), j = Math.floor((y - Y0) / CELL); if (i >= 0 && j >= 0 && i < W && j < H) solid[j * W + i] = 1; };
  const edge = (p, q) => { const n = Math.ceil(Math.hypot(q.x - p.x, q.z - p.z) / (CELL * 0.7)) || 1; for (let i = 0; i <= n; i++) { const k = i / n; mark(p.x + (q.x - p.x) * k, -(p.z + (q.z - p.z) * k)); } };
  scene.updateMatrixWorld(true);
  scene.traverseVisible((o) => {
    if (!o.isMesh || o.isInstancedMesh || o.userData.cloth || skip(o)) return;
    const g = o.geometry; if (!g.attributes.position) return; if (!g.boundingBox) g.computeBoundingBox();
    box.copy(g.boundingBox).applyMatrix4(o.matrixWorld);
    if (box.max.y < LOW || box.min.y > HIGH || box.max.x < X0 || box.min.x > X0 + W * CELL || -box.min.z < Y0 || -box.max.z > Y0 + H * CELL) return;
    if (box.max.x - box.min.x < 0.03 && box.max.z - box.min.z < 0.03) { mark((box.min.x + box.max.x) / 2, -(box.min.z + box.max.z) / 2); return; }
    const P = g.attributes.position, I = g.index, n = I ? I.count : P.count;
    if (n > 60000) {          // a dense scan: its outline is enough
      for (let i = 0; i < P.count; i += 3) { a.fromBufferAttribute(P, i).applyMatrix4(o.matrixWorld); if (a.y > LOW && a.y < HIGH) mark(a.x, -a.z); }
      return;
    }
    for (let i = 0; i < n; i += 3) {
      const v = [a, b, c]; for (let k = 0; k < 3; k++) v[k].fromBufferAttribute(P, I ? I.getX(i + k) : i + k).applyMatrix4(o.matrixWorld);
      if (Math.max(a.y, b.y, c.y) < LOW || Math.min(a.y, b.y, c.y) > HIGH) continue;
      edge(a, b); edge(b, c); edge(c, a);
      const area = Math.abs((b.x - a.x) * (c.z - a.z) - (c.x - a.x) * (b.z - a.z));
      if (area > 0.004) {     // a tabletop: fill it
        const x0 = Math.min(a.x, b.x, c.x), x1 = Math.max(a.x, b.x, c.x), z0 = Math.min(a.z, b.z, c.z), z1 = Math.max(a.z, b.z, c.z), s = (p, q, x, z) => (q.x - p.x) * (z - p.z) - (q.z - p.z) * (x - p.x);
        for (let x = x0; x <= x1; x += CELL * 0.8) for (let z = z0; z <= z1; z += CELL * 0.8) { const d1 = s(a, b, x, z), d2 = s(b, c, x, z), d3 = s(c, a, x, z); if ((d1 >= 0 && d2 >= 0 && d3 >= 0) || (d1 <= 0 && d2 <= 0 && d3 <= 0)) mark(x, -z); }
      }
    }
  });
  const D = new Float32Array(W * H).fill(60), R2 = Math.SQRT2;
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
    const x = X0 + (i + 0.5) * CELL, y = Y0 + (j + 0.5) * CELL;
    if (solid[j * W + i] || x < 0.02 || y < 0.02 || x > 6.98 || y > 3.18) D[j * W + i] = 0;
  }
  const relax = (i, j, di, dj, w) => { const x = i + di, y = j + dj; if (x >= 0 && y >= 0 && x < W && y < H) { const d = D[y * W + x] + w; if (d < D[j * W + i]) D[j * W + i] = d; } };
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) { relax(i, j, -1, 0, 1); relax(i, j, 0, -1, 1); relax(i, j, -1, -1, R2); relax(i, j, 1, -1, R2); }
  for (let j = H - 1; j >= 0; j--) for (let i = W - 1; i >= 0; i--) { relax(i, j, 1, 0, 1); relax(i, j, 0, 1, 1); relax(i, j, 1, 1, R2); relax(i, j, -1, 1, R2); }
  for (let i = 0; i < D.length; i++) D[i] *= CELL;
  return D;
}

export class Walker {
  constructor(game) {
    this.game = game; this.on = false; this.pos = new THREE.Vector2(1.85, 0.55); this.vel = new THREE.Vector2();
    this.yaw = 0; this.pitch = 0; this.lookYaw = 0; this.lookPitch = 0; this.stride = 0; this.bob = 0; this.floor = 0; this.step = 0; this.lean = 0;
    this.set = { look: 1, bob: 1, fov: FOV, invert: false, ...(game.profile.data.settings?.walk || {}) };
    game.engine.add((dt) => { this.update(dt); this.body?.update(dt, this); }); new Body(game).load().then((b) => { this.body = b; }, (e) => console.error('body', e));
    game.input.on((t, e) => {
      if (!this.on || this.still) return;
      if (t === 'look') this._look(e.movementX, e.movementY);
      else if (t === 'down' && !game.input.locked) game.input.lock();
    });
  }

  /** Learn the floor again: after furniture moved. */
  scan() { const cards = new Set(this.game.session?.k?.cards?.keys() || []); this.D = readFloor(this.game.apartment.scene, (o) => { for (let p = o; p; p = p.parent) if (p === this.game.engine.camera || p.name.startsWith('Prop_') || cards.has(p) || this.game.room?.yields(p)) return true; return false; }); }

  dist(x, y) {
    if (this.place) return this.place.dist(x, y); let d = this._dist(x, y); if (this.folk) for (const f of this.folk) { const o = f(); if (o) d = Math.min(d, Math.max(0, Math.hypot(x - o.x, y - o.y) - o.r)); } return d;
  }
  _dist(x, y) {
    const fx = (x - X0) / CELL - 0.5, fy = (y - Y0) / CELL - 0.5, i = Math.floor(fx), j = Math.floor(fy); if (i < 0 || j < 0 || i >= W - 1 || j >= H - 1) return 0;
    const u = fx - i, v = fy - j, D = this.D, k = j * W + i; return (D[k] * (1 - u) + D[k + 1] * u) * (1 - v) + (D[k + W] * (1 - u) + D[k + W + 1] * u) * v;
  }

  /** A way for somebody else from a to b (floor metres), as wide of the furniture as it goes: [[x, y], …], or null. */
  route(a, b, { r = 0.125, easy = 0.36, also = [] } = {}) {
    if (!this.D) this.scan(); const K = 2, w = Math.floor(W / K), h = Math.floor(H / K), at = (i, j) => [X0 + (i + 0.5) * K * CELL, Y0 + (j + 0.5) * K * CELL], cell = ([x, y]) => [clamp(Math.round((x - X0) / (K * CELL) - 0.5), 0, w - 1), clamp(Math.round((y - Y0) / (K * CELL) - 0.5), 0, h - 1)], stools = [...(this.game.room?.chairs || []).map((c) => [c.root.position.x, -c.root.position.z, 0.22]), ...also];
    const room = new Float32Array(w * h); for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const [x, y] = at(i, j); let d = this._dist(x, y); for (const c of stools) d = Math.min(d, Math.hypot(x - c[0], y - c[1]) - c[2]); room[j * w + i] = d; }
    const ends = [a, b], cost = (k, x, y) => { const d = room[k], end = Math.min(...ends.map((e) => Math.hypot(e[0] - x, e[1] - y))); if (d < r && end > 0.42) return Infinity; const s = Math.max(0, easy - d) / easy; return 1 + 7 * s * s + (d < r ? 5 : 0); };
    const [si, sj] = cell(a), [ti, tj] = cell(b), G = new Float64Array(w * h).fill(Infinity), shut = new Uint8Array(w * h), from = new Int32Array(w * h).fill(-1), heap = [], push = (f, k) => { heap.push([f, k]); let i = heap.length - 1; while (i) { const p = (i - 1) >> 1; if (heap[p][0] <= heap[i][0]) break; [heap[p], heap[i]] = [heap[i], heap[p]]; i = p; } }, pop = () => { const t = heap[0], l = heap.pop(); if (heap.length) { heap[0] = l; let i = 0; for (;;) { let c = 2 * i + 1; if (c >= heap.length) break; if (c + 1 < heap.length && heap[c + 1][0] < heap[c][0]) c++; if (heap[c][0] >= heap[i][0]) break; [heap[c], heap[i]] = [heap[i], heap[c]]; i = c; } } return t; };
    const S = sj * w + si, T = tj * w + ti; G[S] = 0; push(0, S); while (heap.length) { const [, k] = pop(); if (k === T) break; if (shut[k]) continue; shut[k] = 1; const i = k % w, j = (k / w) | 0; for (const [u, v] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]]) { const x = i + u, y = j + v; if (x < 0 || y < 0 || x >= w || y >= h) continue; const n = y * w + x, g = G[k] + Math.hypot(u, v) * cost(n, ...at(x, y)); if (g < G[n] - 1e-6) { G[n] = g; from[n] = k; push(g + Math.hypot(x - ti, y - tj), n); } } }
    if (from[T] < 0 && T !== S) return null; const P = []; for (let k = T; k >= 0; k = from[k]) P.push(at(k % w, (k / w) | 0)); P.reverse(); P[0] = a; P[P.length - 1] = b;
    // straight where straight is as good: a corner stays only if cutting it would bring him closer to something
    const free = ([x, y]) => { let d = this._dist(x, y); for (const c of stools) d = Math.min(d, Math.hypot(x - c[0], y - c[1]) - c[2]); return d; }, out = []; for (let i = 0; i < P.length - 1;) { let j = P.length - 1; for (; j > i + 1; j--) { let own = 9; for (let q = i; q <= j; q++) own = Math.min(own, free(P[q])); const n = Math.ceil(Math.hypot(P[j][0] - P[i][0], P[j][1] - P[i][1]) / 0.04); let ok = true; for (let q = 1; q < n && ok; q++) ok = free([P[i][0] + (P[j][0] - P[i][0]) * q / n, P[i][1] + (P[j][1] - P[i][1]) * q / n]) >= Math.max(0.07, Math.min(own - 0.02, easy)); if (ok) break; } out.push(P[j]); i = j; }
    return out;
  }

  /** Out of whatever we are standing in, along the shortest way. */
  _push(p, r = BODY) {
    for (let n = 0; n < 6; n++) {
      const d = this.dist(p.x, p.y); if (d >= r - 1e-3) return true;
      const e = 0.03, gx = this.dist(p.x + e, p.y) - this.dist(p.x - e, p.y), gy = this.dist(p.x, p.y + e) - this.dist(p.x, p.y - e), l = Math.hypot(gx, gy); if (l < 1e-5) return false;
      p.x += (gx / l) * (r - d); p.y += (gy / l) * (r - d);
    }
    return this.dist(p.x, p.y) > r * 0.75;
  }

  /** The closest place to stand near a point, that you could have walked to from where you last stood. */
  stand(x, y, r = BODY + 0.02) {
    let best = null, bd = 1e9; const ok = this._reachable(r);
    for (let j = 0; j < H; j += 2) for (let i = 0; i < W; i += 2) if (ok[j * W + i]) { const px = X0 + (i + 0.5) * CELL, py = Y0 + (j + 0.5) * CELL, d = (px - x) ** 2 + (py - y) ** 2; if (d < bd) { bd = d; best = [px, py]; } }
    return best ? new THREE.Vector2(...best) : this.pos.clone();
  }
  _reachable(r) {
    const ok = new Uint8Array(W * H), q = []; let s = null, bd = 1e9;       // the hub: the middle of the kitchen floor
    for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) if (this.D[j * W + i] >= r) { const d = (X0 + i * CELL - 1.85) ** 2 + (Y0 + j * CELL - 0.62) ** 2; if (d < bd) { bd = d; s = j * W + i; } }
    if (s == null) return ok; ok[s] = 1; q.push(s);
    while (q.length) { const k = q.pop(), i = k % W, j = (k / W) | 0; for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const x = i + a, y = j + b, n = y * W + x; if (x >= 0 && y >= 0 && x < W && y < H && !ok[n] && this.D[n] >= r) { ok[n] = 1; q.push(n); } } }
    return ok;
  }

  eye(p = this.pos) { return B(p.x, p.y, EYE + this.floor); }
  aim(yaw = this.yaw, pitch = this.pitch) { const c = Math.cos(pitch); return new THREE.Vector3(Math.cos(yaw) * c, Math.sin(pitch), -Math.sin(yaw) * c); }

  /** Get up from wherever the camera is and stand in the room. */
  async enter({ at = null, look = null, cut = false, duration } = {}) {
    const { rig, input, engine } = this.game; if (!this.D) this.scan();
    const p = at ? new THREE.Vector2(...at) : new THREE.Vector2(rig.pos.x, -rig.pos.z); this.pos.copy(this.stand(p.x, p.y)); this.vel.set(0, 0);
    this.floor = this._ground(); const e = this.eye(), t = look ? B(...look) : rig.target.clone(), d = t.sub(e).normalize();
    this.yaw = this.lookYaw = Math.atan2(-d.z, d.x); this.pitch = this.lookPitch = clamp(Math.asin(d.y), -1.0, 0.9);
    const to = e.clone().add(this.aim()); engine.focus(2.2, 3, 0);
    if (cut) { rig.set(e, to, this.set.fov); rig.update(0); } else await rig.goTo(e, to, { fov: this.set.fov, duration: duration ?? 1.3, lift: 0.02 });
    this._was = { parallax: rig.parallax, breath: rig.breath }; rig.parallax = 0; rig.breath = 0.55 * this.set.bob; input.reach = 1.75; input.soft = true; this.on = true; this.still = false; document.body.classList.add('walking');
  }

  leave() {
    if (!this.on) return; const { rig, input } = this.game; this.on = false; this.still = false; rig.parallax = this._was.parallax; rig.breath = this._was.breath; rig.roll = 0; input.reach = Infinity; input.soft = false; input.unlock(); document.body.classList.remove('walking');
  }

  /** Stand still for a moment: reading a card, a menu. The mouse is free. */
  pause(on) { this.still = on; this.vel.set(0, 0); if (on) this.game.input.unlock(); }

  _look(dx, dy) {
    if (Math.abs(dx) > 260 || Math.abs(dy) > 260) return;                     // browsers sometimes deliver one wild jump after locking
    const k = 0.0021 * this.set.look; this.lookYaw -= dx * k; this.lookPitch = clamp(this.lookPitch - dy * k * (this.set.invert ? -1 : 1), -1.25, 1.1);
  }
  _ground() { return this.place ? 0 : this.pos.x < GENKAN.x && this.pos.y < GENKAN.y ? -GENKAN.drop : 0; }

  update(dt) {
    if (!this.on) return; const { rig, input, audio } = this.game, K = input.keys, k = (a, b) => (K.has(a) || K.has(b) ? 1 : 0);
    let f = k('KeyW', 'ArrowUp') - k('KeyS', 'ArrowDown'), s = k('KeyD', '') - k('KeyA', '');
    if (this.still) f = s = 0; else {
      const turn = k('ArrowLeft', '') - k('ArrowRight', ''); if (turn) this.lookYaw += turn * dt * 2.1;
      // no pointer lock (refused, or not clicked yet): the view leans after the pointer near the edges
      if (!input.locked && document.hasFocus()) { const n = input.ndc, e = (v, z) => Math.sign(v) * Math.max(0, Math.abs(v) - z) / (1 - z); if (!input.active && input.lockRefused) { this.lookYaw -= e(n.x, 0.45) * dt * 2.2; this.lookPitch = clamp(this.lookPitch + e(n.y, 0.55) * dt * 1.3, -1.25, 1.1); } }
    }
    this.yaw = damp(this.yaw, this.lookYaw, 32, dt); this.pitch = damp(this.pitch, this.lookPitch, 32, dt);
    const l = Math.hypot(f, s) || 1, speed = K.has('ShiftLeft') || K.has('ShiftRight') ? 2.1 : 1.35, cy = Math.cos(this.yaw), sy = Math.sin(this.yaw);
    const wx = ((cy * f + sy * s) / l) * speed, wy = ((sy * f - cy * s) / l) * speed;
    this.vel.x = damp(this.vel.x, wx, 11, dt); this.vel.y = damp(this.vel.y, wy, 11, dt);
    const n = Math.max(1, Math.ceil((this.vel.length() * dt) / 0.05)), was = this.pos.clone();
    for (let i = 0; i < n; i++) { const p = this.pos.clone().addScaledVector(this.vel, dt / n); if (this._push(p)) this.pos.copy(p); }
    const moved = this.pos.distanceTo(was), v = dt > 0 ? moved / dt : 0; if (dt > 0) this.vel.lerp(this.pos.clone().sub(was).divideScalar(dt), 0.5);
    this.floor = damp(this.floor, this._ground(), 14, dt);
    // steps: a soft dip on each foot, a little sway between them
    this.stride += moved / 0.62; this.bob = damp(this.bob, clamp(v / 1.35, 0, 1.3), 9, dt);
    if (Math.floor(this.stride) !== this.step) { this.step = Math.floor(this.stride); if (v > 0.3) audio.play('footsteps', { vol: 0.11 + 0.05 * Math.min(1, v), rate: 0.95 + Math.random() * 0.16, dur: 0.32 }); }
    const ph = this.stride * Math.PI, b = this.bob * this.set.bob, e = this.eye(); e.y -= Math.abs(Math.cos(ph)) * 0.011 * b; const side = Math.sin(ph) * 0.006 * b; e.x += sy * side; e.z += cy * side;
    this.lean = damp(this.lean, -s * 0.008 * b, 6, dt); rig.roll = this.lean;
    rig.pos.copy(e); rig.target.copy(e).add(this.aim()); rig.fov = damp(rig.fov, this.set.fov + (v > 1.7 ? 2.5 : 0), 6, dt);
  }
}
