import * as THREE from 'three';
import { B } from '../core/assets.js';
import { tween, wait, ease as E } from '../game/motion.js';
import { layoutOf } from '../decor/layout.js';
import { write } from '../ui/sheet.js';
import { Messy, DEEP } from './room.js';

/**
 * The one moving box nobody unpacked. Its flaps swing open on a room that is bigger than the box: a second camera stands in there
 * where you stand out here, so you can lean over it, look round, and climb in without a cut. Wherever the box is put, the room is in it.
 */
const V3 = THREE.Vector3, M4 = THREE.Matrix4, PI = Math.PI, HX = 0.213, HZ = 0.253, K = 1.2 / (2 * HZ);       // opening of the box; the hatch in the room is 1.20 by 1.01, and what you see of its cardboard is 0.75 deep
export class MiscBox {
  constructor(game) { this.game = game; this.to = 0; this.a = this.v = 0; this.room = game.messy ||= new Messy(game); this.wake = 14; }
  async load() {
    const { game } = this, L = await layoutOf(game), it = this.it = L.items.get('box'); if (!it) return this; if (it.away) { it.away = false; L.put(it); } const root = this.root = it.root; root.updateMatrixWorld(true); let mesh; root.traverse((o) => { if (o.isMesh) mesh ||= o; }); const inv = root.matrixWorld.clone().invert(), G = mesh.geometry.clone().applyMatrix4(inv.multiply(mesh.matrixWorld)); if (G.index) G.computeBoundingBox();
    const b = G.boundingBox, top = this.top = b.max.y, P = G.attributes.position, I = G.index.array, cx = (b.min.x + b.max.x) / 2, cz = (b.min.z + b.max.z) / 2; this.c = new V3(cx, top, cz);
    // the two long flaps, cut off along the edge they fold on; whatever lies just under them goes with them
    const part = [[], [], []]; for (let i = 0; i < I.length; i += 3) { let x = 0, y = 0, z = 0; for (let k = 0; k < 3; k++) { x += P.getX(I[i + k]) / 3; y += P.getY(I[i + k]) / 3; z += P.getZ(I[i + k]) / 3; } const lid = y > top - 0.034 && Math.abs(x - cx) < HX - 0.006 && Math.abs(z - cz) < HZ - 0.004; part[lid ? (x < cx ? 1 : 2) : 0].push(I[i], I[i + 1], I[i + 2]); }
    const mat = mesh.material.clone(); mat.side = THREE.DoubleSide; const make = (idx, parent) => { const g = G.clone(); g.setIndex(idx); const o = new THREE.Mesh(g, mat); o.castShadow = o.receiveShadow = true; o.userData.decor = it; parent.add(o); return o; }; this.body = make(part[0], root); this.flaps = [-1, 1].map((s, i) => { const h = new THREE.Group(); h.position.set(cx + s * (HX - 0.004), top - 0.006, cz); root.add(h); const o = make(part[i + 1], h); o.position.copy(h.position).negate(); return { h, s, o }; }); mesh.visible = false; mesh.raycast = () => {};
    // what it says on it
    const cv = document.createElement('canvas'); cv.width = 512; cv.height = 256; const x = cv.getContext('2d'); x.translate(256, 150); x.rotate(-0.045); write(x, 'misc.', 0, 30, { size: 150, align: 'center', color: '#1b1613', seed: 4 }); x.lineWidth = 9; x.lineCap = 'round'; x.strokeStyle = '#1b1613'; x.beginPath(); x.moveTo(-150, 66); x.bezierCurveTo(-60, 52, 60, 78, 158, 56); x.stroke(); const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
    const lab = this.label = new THREE.Mesh(new THREE.PlaneGeometry(0.24, 0.12), new THREE.MeshStandardMaterial({ map: t, transparent: true, roughness: 0.6, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4, depthWrite: false, opacity: 0.88 })); lab.rotation.y = PI; lab.position.set(cx, top * 0.68, b.min.z - 0.0015);                 // the side that looks into the room
     lab.raycast = () => {}; root.add(lab); { const r = new THREE.Raycaster(new V3(cx, top * 0.68, b.min.z - 0.3).applyMatrix4(root.matrixWorld), new V3(0, 0, 1).transformDirection(root.matrixWorld)), h = r.intersectObject(this.body)[0]; if (h) lab.position.z = root.worldToLocal(h.point.clone()).z - 0.004; }
    // the way in
    this.cam = new THREE.PerspectiveCamera(); this.rt = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 4 }); const pane = this.pane = new THREE.Mesh(new THREE.PlaneGeometry(HX * 2 - 0.012, HZ * 2 - 0.012), new THREE.ShaderMaterial({ uniforms: { uMap: { value: this.rt.texture }, uSize: { value: new THREE.Vector2(1, 1) }, uK: { value: 0 }, uT: { value: 0 } }, vertexShader: 'varying vec2 vU; void main() { vU = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
      fragmentShader: 'varying vec2 vU; uniform sampler2D uMap; uniform vec2 uSize; uniform float uK, uT; void main() { vec2 e = min(vU, 1. - vU); float d = min(e.x * .84, e.y); vec3 g = vec3(1.1, .66, .30) * (.35 + .5 * exp(-pow(distance(vU, vec2(.5)) * 2.4, 2.))); vec3 c = mix(g, texture2D(uMap, gl_FragCoord.xy / uSize).rgb, uK) * (.45 + .55 * smoothstep(0., .035, d)); gl_FragColor = vec4(c, 1.); }' })); pane.rotation.x = -PI / 2; pane.position.set(cx, top - 0.022, cz); pane.visible = false; pane.raycast = () => {}; root.add(pane);
    const glow = this.glow = new THREE.PointLight(0xffb060, 0, 1.6, 1.8); glow.position.set(cx, top + 0.10, cz); root.add(glow);
    const on = () => game.walker?.on && !game.walker.still && !this.busy && !it.away, go = () => (this.to ? this.climb() : this.open()); for (const o of [this.body, ...this.flaps.map((f) => f.o)]) game.input.register(o, { cursor: 'hover', label: () => (this.to ? 'climb in' : 'a box marked “misc.”'), enabled: on, onEnter: () => this.room.load().catch((e) => console.error('messy', e)), onClick: go });
    this.hit = new THREE.Mesh(new THREE.BoxGeometry(HX * 2, 0.02, HZ * 2), new THREE.MeshBasicMaterial({ visible: false })); this.hit.position.copy(pane.position); this.hit.userData.pickable = true; root.add(this.hit); game.input.register(this.hit, { cursor: 'hover', label: 'climb in', enabled: () => this.to > 0 && on(), onClick: () => this.climb() });
    this.room.onhome = () => this.home(); game.engine.add((dt) => this.update(dt)); game.engine.late.add(() => { if (this.pane.visible && this.ready && game.engine.scene === game.apartment.scene) this.draw(game.engine.camera); }); return this;
  }
  /** from the flat into the room: the rim of the box is the top of the cardboard above the hatch */
  get M() { const J = this.room.J, h = J.hatch, to = B(h[0], h[1], J.size[3] + DEEP); this.root.updateWorldMatrix(true, false); return new M4().makeTranslation(to.x, to.y, to.z).multiply(new M4().makeRotationY(PI / 2)).multiply(new M4().makeScale(K, K, K)).multiply(new M4().makeTranslation(-this.c.x, -this.c.y, -this.c.z)).multiply(this.root.matrixWorld.clone().invert()); }

  async open() {
    const { game } = this, d = game.profile.data; this.to = 1; game.audio.play('paper_bag', { vol: 0.4, rate: 0.7 }); this.pane.visible = true; if (!d.seenMessy) wait(1.0).then(() => game.overlay.say('That is not socks.')); await this.room.load(); this.room.peek = true; this.room.look(); this.ready = true;
  }
  shut() { this.to = 0; this.room.peek = false; }

  /** One leg over the edge, then the other; the ladder is where it ought to be. */
  async climb() {
    if (this.busy) return; this.busy = true; const { game } = this, { walker, rig, audio, engine } = game; this.to = 1; walker.pause(true); await this.room.load(); this.room.peek = this.ready = true; walker.on = false; const was = walker._was; game.input.unlock();
    const c = this.pane.getWorldPosition(new V3()), p0 = rig.pos.clone(), d0 = rig.target.clone().sub(rig.pos).normalize(), over = c.clone().add(new V3(0, 0.70, 0)), M = this.M, back = new V3(0, 0, -1).transformDirection(M.clone().invert()), down = new V3(0, -1, 0).addScaledVector(back, 0.10).normalize(), look = new V3(); audio.play('cloth', { vol: 0.3 });
    // over the edge, looking down; which way is up in the picture must already be the way you will face in there
    const q0 = new THREE.Quaternion(), aim = (e, a, b) => { look.lerpVectors(a, b, e).normalize(); rig.target.copy(rig.pos).add(look); }; const mid = d0.clone().setY(0).normalize().lerp(back, 0.7).setY(-1.6).normalize(); void q0;
    await tween(1.1, (e) => { rig.pos.lerpVectors(p0, over, e); rig.pos.y += Math.sin(e * PI) * 0.06; e < 0.6 ? aim(e / 0.6, d0, mid) : aim((e - 0.6) / 0.4, mid, down); }, (x) => x * x * (3 - 2 * x)); audio.play('paper_bag', { vol: 0.35, rate: 0.75 });
    const end = c.clone().add(new V3(0, 0.030, 0)); await tween(0.95, (e) => { rig.pos.lerpVectors(over, end, e * e * (1.7 - 0.7 * e)); rig.pos.x += Math.sin(e * 9) * 0.006 * (1 - e); rig.target.copy(rig.pos).add(down); rig.roll = Math.sin(e * 9) * 0.02 * (1 - e); }, E.linear);
    const p = rig.pos.clone().applyMatrix4(M), d = down.clone().transformDirection(M); await this.room.enter({ cut: false }); rig.pos.copy(p); rig.target.copy(p).add(d); rig.roll = 0; const data = game.profile.data; if (!data.seenMessy) { data.seenMessy = true; game.profile.store(); }
    // and down the ladder, turning round at the bottom to see where you are
    for (let i = 0; i < 9; i++) setTimeout(() => audio.play('wood_tap', { vol: 0.14, rate: 0.60 + (i % 2) * 0.09 }), 160 + i * 250); const foot = B(0, 1.12, 1.36), e1 = new V3(0, 0.03, -1).normalize();
    await tween(2.7, (e) => { const k = e < 0.86 ? (e / 0.86) : 1; rig.pos.set(p.x + (foot.x - p.x) * k + Math.sin(e * 21) * 0.018 * (1 - e), p.y + (foot.y - p.y) * (k * k * (2.2 - 1.2 * k)) , p.z + (foot.z - p.z) * k); const q = Math.max(0, (e - 0.30) / 0.70); aim(q * q * (3 - 2 * q), d, e1); rig.roll = Math.sin(e * 21) * 0.010 * (1 - e); }, E.linear); audio.play('cloth', { vol: 0.2 });
    walker._was = was; walker.pos.set(0, 1.12); walker.vel.set(0, 0); walker.floor = 0; walker.yaw = walker.lookYaw = PI / 2; walker.pitch = walker.lookPitch = Math.asin(e1.y); walker.on = true; walker.still = false; this.busy = false; this.pane.visible = false; game.input.lock();
  }
  /** out again: beside the box, looking at it */
  home() { const { walker } = this.game, c = this.pane.getWorldPosition(new V3()), z = new V3(0, 0, -1).transformDirection(this.root.matrixWorld), p = walker.stand(c.x + z.x * 0.62, -(c.z + z.z * 0.62)); walker.pos.copy(p); walker.yaw = walker.lookYaw = Math.atan2(-(c.z + p.y), c.x - p.x); walker.pitch = walker.lookPitch = -0.92; this.shut(); }

  update(dt) {
    const { game } = this, { engine } = game; if (!this.root) return; const w = game.walker, far = w && !this.room.in ? Math.hypot(w.pos.x - this.root.position.x, w.pos.y + this.root.position.z) : 0; if (!this.busy && this.to && !this.room.in && far > 2.1) this.shut();
    // it would like to be opened
    this.wake -= dt; let hop = 0; if (!game.profile.data.seenMessy && !this.to && far < 2.6 && w?.on && !w.still) { if (this.wake < 0) { this.wake = 13 + Math.random() * 9; game.audio.play('paper_bag', { vol: 0.12, rate: 0.8 }); } hop = this.wake > 12.3 ? 0 : 0; const k = this.wake; if (k < 0.5) hop = Math.sin(k * 40) * 0.018 * k; } this.body.rotation.z = hop; for (const f of this.flaps) f.o.rotation.z = 0;
    const f = (this.to - this.a) * (this.to ? 26 : 40) - this.v * (this.to ? 6.4 : 11); this.v += f * dt; this.a += this.v * dt; if (this.a < 0) { if (this.v < -0.4) game.audio.play('paper_bag', { vol: Math.min(0.35, -this.v * 0.15), rate: 0.8 }); this.a = 0; this.v = 0; } for (const { h, s } of this.flaps) h.rotation.z = -s * this.a * (s > 0 ? 2.25 : 2.05) + (this.a ? 0 : -s * Math.abs(hop) * 4);
    const any = this.a > 0.004; this.pane.visible = any && !this.room.in; this.glow.intensity = this.a * 0.55; const u = this.pane.material.uniforms; u.uT.value += dt; if (this.pane.visible) u.uK.value += ((this.ready ? 1 : 0) - u.uK.value) * (1 - Math.exp(-dt * 3)); void engine;
  }

  /** the room, seen from where you are */
  draw(cam) {
    const r = this.game.engine.renderer, s = r.getDrawingBufferSize(new THREE.Vector2()), c = this.cam; cam.updateMatrixWorld(); const to = cam.getWorldPosition(new V3()); if (to.y < this.pane.getWorldPosition(new V3()).y + 0.002) return; const k = Math.min(1, 1100 / s.x); this.rt.setSize(Math.max(2, s.x * k | 0), Math.max(2, s.y * k | 0)); this.pane.material.uniforms.uSize.value.copy(s);
    const M = this.M, R = new THREE.Quaternion(), T = new V3(), Sc = new V3(); M.decompose(T, R, Sc); const p = to.applyMatrix4(M), q = cam.getWorldQuaternion(new THREE.Quaternion()).premultiply(R); c.matrixAutoUpdate = c.matrixWorldAutoUpdate = false; c.matrixWorld.compose(p, q, new V3(1, 1, 1)); c.matrixWorldInverse.copy(c.matrixWorld).invert(); c.projectionMatrix.copy(cam.projectionMatrix); c.projectionMatrixInverse.copy(cam.projectionMatrixInverse);
    const old = r.getRenderTarget(), au = r.shadowMap.autoUpdate, nu = r.shadowMap.needsUpdate; r.shadowMap.autoUpdate = r.shadowMap.needsUpdate = false; r.setRenderTarget(this.rt); r.clear(); r.render(this.room.scene, c); r.setRenderTarget(old); r.shadowMap.autoUpdate = au; r.shadowMap.needsUpdate = nu;
  }
}
