import * as THREE from 'three';
import { B } from '../core/assets.js';
import { tween, wait, ease as E } from '../game/motion.js';
import { Market } from './market.js';

/**
 * The shoe cupboard by the entrance has no shoes in it. Its two doors open onto the street: a real window, drawn by a
 * second camera that stands in the street exactly where you stand in the hall, so you can crawl through without a cut.
 */
const V3 = THREE.Vector3, M4 = THREE.Matrix4, X = 0.3408, Y0 = 0.125, Y1 = 0.815, Z0 = -0.052, Z1 = 0.712, W = Y1 - Y0, H = Z1 - Z0, K = 0.90 / W;       // the opening; the market's doorway is 0.90 wide
export class CupboardDoor {
  /** where a slip of paper can hang: in a row on the wall above the shoes */
  slips() { const x = 0.0075; return [0, 1, 2].map((i) => ({ pos: new V3(x, 1.235 + [0, 0.018, -0.006][i], -(0.44 + i * 0.112)), quat: new THREE.Quaternion().setFromAxisAngle(new V3(0, 1, 0), Math.PI / 2) })); }
  constructor(game) {
    this.game = game; this.open = 0; this.to = 0; const apt = game.apartment, N = apt.nodes, S = apt.scene; this.market = game.market ||= new Market(game);
    // the doors swing on their outer edges
    this.leaf = [[N.Getabako_Door0, Y0 - 0.004, 1], [N.Getabako_Door1, Y1 + 0.004, -1]].map(([node, y, s]) => { const p = new THREE.Group(); p.position.copy(B(0.36, y, 0)); S.add(p); p.updateWorldMatrix(true, false); p.attach(node); return { p, node, s, a: 0, v: 0 }; });
    // from the hall into the street: turn, scale, move
    const from = B(X, (Y0 + Y1) / 2, Z0), to = B(0, 0, 0.012); this.M = new M4().makeTranslation(to.x, to.y, to.z).multiply(new M4().makeRotationY(-Math.PI / 2)).multiply(new M4().makeScale(K, K, K)).multiply(new M4().makeTranslation(-from.x, -from.y, -from.z));
    this.cam = new THREE.PerspectiveCamera(); this.rt = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 4 });
    const pane = this.pane = new THREE.Mesh(new THREE.PlaneGeometry(W, H), new THREE.ShaderMaterial({ uniforms: { uMap: { value: this.rt.texture }, uSize: { value: new THREE.Vector2(1, 1) }, uK: { value: 0 }, uOpen: { value: 0 }, uT: { value: 0 } },
      vertexShader: 'varying vec2 vU; void main() { vU = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
      fragmentShader: `varying vec2 vU; uniform sampler2D uMap; uniform vec2 uSize; uniform float uK, uOpen, uT;
        void main() { vec2 e = min(vU, 1. - vU) * vec2(${(W / H).toFixed(3)}, 1.); float edge = min(e.x, e.y); vec3 glow = vec3(1.25, .62, .24) * (.65 + .5 * exp(-pow(distance(vU, vec2(.5, .42)) * 2.2, 2.))); vec3 c = mix(glow, texture2D(uMap, gl_FragCoord.xy / uSize).rgb, uK);
          c *= .42 + .58 * smoothstep(0., .055, edge); c += vec3(1., .5, .18) * .16 * smoothstep(.05, .0, edge) * (.8 + .2 * sin(uT * 3.)); gl_FragColor = vec4(c, 1.); }` }));
    pane.position.copy(B(X + 0.0006, (Y0 + Y1) / 2, (Z0 + Z1) / 2)); pane.rotation.y = Math.PI / 2; pane.visible = false; pane.raycast = () => {}; pane.userData.keep = true; S.add(pane);
    // lantern light that falls out onto the tiles
    const g = new THREE.PlaneGeometry(0.95, 1.15); this.spill = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uO: { value: 0 } }, vertexShader: 'varying vec2 vU; void main() { vU = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }', fragmentShader: 'varying vec2 vU; uniform float uO; void main() { float d = 1. - vU.y, w = mix(.30, .50, d), s = smoothstep(w, w - .16 - .12 * d, abs(vU.x - .5)); gl_FragColor = vec4(vec3(1., .47, .15) * s * exp(-d * 3.1) * smoothstep(1., .75, d) * uO, 1.); }' }));
    this.spill.rotation.set(-Math.PI / 2, 0, -Math.PI / 2); this.spill.position.copy(B(X + 0.03 + 0.575, (Y0 + Y1) / 2, -0.1085)); this.spill.renderOrder = 3; this.spill.raycast = () => {}; S.add(this.spill);
    const go = () => (this.to ? this.crawl() : this.show()); for (const l of this.leaf) game.input.register(l.node, { cursor: 'hover', label: () => (this.to ? 'crawl in' : 'shoe cupboard'), enabled: () => game.walker?.on && !game.walker.still && !this.busy, onEnter: () => this.market.load().catch((e) => console.error('market', e)), onClick: go });
    this.hit = new THREE.Mesh(new THREE.BoxGeometry(0.03, H, W), new THREE.MeshBasicMaterial({ visible: false })); this.hit.position.copy(pane.position).add(new V3(0.01, 0, 0)); this.hit.userData.pickable = true; S.add(this.hit); game.input.register(this.hit, { cursor: 'hover', label: 'crawl in', enabled: () => this.to > 0 && game.walker?.on && !game.walker.still && !this.busy, onClick: () => this.crawl() });
    game.engine.add((dt) => this.update(dt)); game.engine.late.add(() => { if (this.pane.visible && this.ready && game.engine.scene === apt.scene) this.draw(game.engine.camera); });
  }

  async show() {
    const { game } = this; this.to = 1; game.audio.play('cabinet', { vol: 0.5, rate: 0.9 }); this.pane.visible = true; if (!game.profile.data.seenMarket) { await wait(0.9); game.audio.play('furin', { vol: 0.28 }); game.overlay.say('There were never any shoes in here.'); }
    await this.market.load(); this.market.peek = true; this.ready = true;
  }
  /** you want something the house has not got: it opens by itself */
  async call() { if (this.to) return; this.called = 40; this.game.audio.play('furin', { vol: 0.32 }); await this.show(); }
  shut() { this.to = 0; this.market.peek = false; }

  /** On hands and knees, through, and up again on the other side. */
  async crawl() {
    if (this.busy) return; this.busy = true; const { game } = this, { walker, rig, audio, engine } = game; this.to = 1; walker.pause(true); await this.market.load(); this.market.peek = this.ready = true; walker.on = false; const was = walker._was, mid = B(X, (Y0 + Y1) / 2, 0.30); game.input.unlock();
    const a = { p: rig.pos.clone(), t: rig.target.clone().sub(rig.pos).normalize() }, face = new V3(-1, 0, 0), front = B(1.02, (Y0 + Y1) / 2, 0.36), look = new V3(), ease = (x) => x * x * (3 - 2 * x); audio.play('cloth', { vol: 0.3 });
    await tween(1.15, (e) => { const k = ease(e); rig.pos.lerpVectors(a.p, front, k); rig.pos.y -= Math.sin(k * Math.PI) * 0.05; look.lerpVectors(a.t, face, Math.min(1, k * 1.25)).normalize(); rig.target.copy(rig.pos).add(look); rig.roll = Math.sin(k * Math.PI) * 0.04; }, E.linear);
    for (let i = 0; i < 3; i++) setTimeout(() => audio.play('wood_tap', { vol: 0.16, rate: 0.62 + i * 0.05 }), i * 300);
    const end = mid.clone().add(new V3(0.0236, 0, 0)); await tween(1.05, (e) => { const k = e * e * (2 - e); rig.pos.lerpVectors(front, end, k); rig.pos.y += Math.sin(e * 9.4) * 0.010 * (1 - e); rig.target.copy(rig.pos).add(look.set(-1, 0.02, Math.sin(e * 9.4) * 0.012 * (1 - e))); rig.roll = Math.sin(e * 9.4) * 0.018 * (1 - e); }, E.linear);
    // the same view, on the other side
    const p = rig.pos.clone().applyMatrix4(this.M), d = rig.target.clone().sub(rig.pos).transformDirection(this.M); p.z = Math.min(p.z, -0.032); await this.market.enter({ cut: false }); engine.focus(3.2, 6, 0); rig.pos.copy(p); rig.target.copy(p).add(d); rig.roll = 0;
    const up = B(0, 0.78, 1.36), e0 = d.clone(), e1 = new V3(0, 0.05, -1).normalize(); if (!game.profile.data.seenMarket) { game.profile.data.seenMarket = true; game.profile.store(); }
    await tween(1.9, (e) => { const k = ease(e); rig.pos.set(p.x + (up.x - p.x) * k, p.y + (up.y - p.y) * ease(Math.min(1, Math.max(0, e - 0.06) * 1.12)), p.z + (up.z - p.z) * (1 - (1 - e) ** 2.2)); look.lerpVectors(e0, e1, k); look.y += Math.sin(e * Math.PI) * 0.22; rig.target.copy(rig.pos).add(look.normalize()); rig.roll = Math.sin(e * 6.28) * 0.012; }, E.linear); audio.play('furin', { vol: 0.22 });
    walker._was = was; walker.pos.set(0, 0.78); walker.vel.set(0, 0); walker.floor = 0; walker.yaw = walker.lookYaw = Math.PI / 2; walker.pitch = walker.lookPitch = Math.asin(e1.y); walker.on = true; walker.still = false; this.busy = false; this.pane.visible = false; game.input.lock();
  }

  update(dt) {
    const { game } = this, { engine } = game, m = this.pane.material.uniforms;
    if (!this.busy && this.to && !this.market.in && game.walker?.on && Math.hypot(game.walker.pos.x - X, game.walker.pos.y - 0.47) > 2.3 && !((this.called -= dt) > 0)) this.shut();                      // walk away and it is a shoe cupboard again
    let any = false; for (const l of this.leaf) { const f = (this.to * 1.75 - l.a) * (this.to ? 34 : 46) - l.v * (this.to ? 8.5 : 11); l.v += f * dt; l.a += l.v * dt; if (l.a < 0) { if (l.v < -0.5) game.audio.play('cabinet', { vol: Math.min(0.6, -l.v * 0.2) }); l.a = 0; l.v = 0; } l.p.rotation.y = -l.s * l.a; if (l.a > 0.004) any = true; }
    this.open = Math.min(1, this.leaf[0].a / 1.5); this.pane.visible = any && !this.market.in; m.uT.value += dt; this.spill.material.uniforms.uO.value = this.open * 0.55; this.spill.visible = any; if (!this.pane.visible || engine.scene !== game.apartment.scene) return;
    m.uK.value += ((this.ready ? 1 : 0) - m.uK.value) * (1 - Math.exp(-dt * 3));
  }

  /** the street, seen from where you are */
  draw(cam) {
    const r = this.game.engine.renderer, s = r.getDrawingBufferSize(new THREE.Vector2()), c = this.cam; cam.updateMatrixWorld(); this.pane.updateWorldMatrix(true, false); const n = new V3(1, 0, 0), to = cam.getWorldPosition(new V3()).sub(this.pane.position); if (to.dot(n) < 0.002) return;
    const k = Math.min(1, 1100 / s.x); this.rt.setSize(Math.max(2, s.x * k | 0), Math.max(2, s.y * k | 0)); this.pane.material.uniforms.uSize.value.copy(s);
    const p = cam.getWorldPosition(new V3()).applyMatrix4(this.M), q = cam.getWorldQuaternion(new THREE.Quaternion()).premultiply(new THREE.Quaternion().setFromAxisAngle(new V3(0, 1, 0), -Math.PI / 2)); c.matrixAutoUpdate = false; c.matrixWorldAutoUpdate = false; c.matrixWorld.compose(p, q, new V3(1, 1, 1)); c.matrixWorldInverse.copy(c.matrixWorld).invert(); c.projectionMatrix.copy(cam.projectionMatrix);
    // nothing in front of the doorway may be in the picture: the near plane is laid into it
    const plane = new THREE.Plane().setFromNormalAndCoplanarPoint(new V3(0, 0, -1), B(0, 0.03, 0)).applyMatrix4(c.matrixWorldInverse), v = new THREE.Vector4(plane.normal.x, plane.normal.y, plane.normal.z, plane.constant), P = c.projectionMatrix.elements, Q = new THREE.Vector4((Math.sign(v.x) + P[8]) / P[0], (Math.sign(v.y) + P[9]) / P[5], -1, (1 + P[10]) / P[14]); v.multiplyScalar(2 / v.dot(Q)); P[2] = v.x; P[6] = v.y; P[10] = v.z + 1; P[14] = v.w; c.projectionMatrixInverse.copy(c.projectionMatrix).invert();
    const old = r.getRenderTarget(), au = r.shadowMap.autoUpdate, nu = r.shadowMap.needsUpdate; r.shadowMap.autoUpdate = r.shadowMap.needsUpdate = false; r.setRenderTarget(this.rt); r.clear(); r.render(this.market.scene, c); r.setRenderTarget(old); r.shadowMap.autoUpdate = au; r.shadowMap.needsUpdate = nu;
  }
}
