import * as THREE from 'three';
import { loadGLTF } from '../core/assets.js';
import { Knight, V3, Q4, clamp, lerp, S, damp, wrap, Y, q, eul, turn } from './knight.js';

/**
 * Nagi, who is about as big as a rice ball and lives in a helmet full of sea. The suit does the walking.
 * It was made by tools/blender/build_diver.py and walks like Sir Osric does (same bones, other joints); what is new here is
 * how it sits down (all at once), the window in front that swings open while the water stays where it is, the hose that
 * trails behind it, and the small person at the wheel (tools/make_octopus.py), who is bent and breathed in the shader.
 */
const INK = 0x2a1409, N = 10, noop = () => {};
const GLSL = /* glsl */`float h21(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f); return mix(mix(h21(i), h21(i+vec2(1,0)), f.x), mix(h21(i+vec2(0,1)), h21(i+vec2(1,1)), f.x), f.y); }
float caust(vec2 p, float t){ float a = vn(p + vec2(t*.31, t*.17)), b = vn(p*1.7 - vec2(t*.23, t*.29)); return pow(1. - abs(a + b - 1.), 7.); }`;

export class Diver extends Knight {
  constructor(engine) {
    super(engine); this.root.name = 'Diver'; this.file = 'diver'; this.size = 0.97; this.wide = 0.112; this.sole = { heel: -0.085, toe: 0.150, ankle: -0.018 }; this.palm = [0.036, -0.070, 0.075]; this.rest = [[-0.33, -0.63, 0.69], [-0.85, 0.10, -0.32]]; this.hinge = -2.05;
    this.wet = 0; this.wetTo = 0; this.inside = this.insideTo = 0; this.hug = this.hugTo = 0; this.flap = 0; this.pulse = 0; this.swirl = 0; this.o = { p: new V3(0, -0.012, 0.030), v: new V3(), yaw: 0, pitch: 0, roll: 0, blink: 0, next: 2 }; this.eyes = { yaw: 0, pitch: 0 }; this.floor = null; this.poke = 0;
  }

  // ---------------------------------------------------------------- what he is made of
  _dress(body) {
    this.u = { uT: { value: 0 }, uFlap: { value: 0 }, uPulse: { value: 0 }, uHug: { value: 0 }, uWet: { value: 0 }, uRip: { value: 0 }, uGlow: { value: 1 } }; const u = this.u;
    body.traverse((o) => {
      if (!o.isMesh) return; o.castShadow = o.receiveShadow = true; o.frustumCulled = false; o.userData.cloth = true; o.raycast = noop; const m = o.material, n = m.name;
      if (n === 'D_GLASS') { o.castShadow = false; o.renderOrder = 6; const pane = o.name.startsWith('PANE'); o.material = new THREE.MeshStandardMaterial({ name: n, color: 0xbfe3df, transparent: true, opacity: pane ? 0.10 : 0.16, roughness: 0.05, metalness: 0, envMapIntensity: 2.2, depthWrite: false }); return; }
      m.envMapIntensity = /HELMET|METAL|NECK/.test(n) ? 1.25 : 1; if (/HELMET|METAL|NECK|BODY|HANDS/.test(n)) m.side = THREE.DoubleSide;
      if (/BODY|HANDS|STRAPS|BOOTS/.test(n)) { m.onBeforeCompile = (sh) => { sh.uniforms.uWet = u.uWet; sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\n uniform float uWet;').replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n roughnessFactor *= 1. - .52 * uWet;').replace('#include <color_fragment>', '#include <color_fragment>\n diffuseColor.rgb *= 1. - .27 * uWet;'); }; m.customProgramCacheKey = () => 'wet'; }
    });
  }

  async load() {
    const [g] = await Promise.all([loadGLTF('/assets/models/octopus.glb')]); await super.load(); const { u } = this, tank = this.tank = new THREE.Group(); tank.name = 'Tank'; tank.position.set(0, 0.171, 0); this.B.head.add(tank); const quiet = (m, order = 0) => { m.raycast = noop; m.frustumCulled = false; m.userData.cloth = true; m.renderOrder = order; return m; };
    // the sea he brought along: light from the top window, deep at the back
    const sea = quiet(new THREE.Mesh(new THREE.SphereGeometry(0.1745, 40, 28), new THREE.ShaderMaterial({ side: THREE.BackSide, uniforms: u, vertexShader: 'varying vec3 vP; void main(){ vP = position / .1745; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }', fragmentShader: `uniform float uT, uGlow; varying vec3 vP; ${GLSL}
      void main(){ vec3 d = normalize(vP); float up = d.y * .5 + .5; vec3 c = mix(vec3(.008,.050,.062), vec3(.045,.235,.240), smoothstep(.05, .80, up)); c = mix(c, vec3(.32,.66,.60), smoothstep(.80, 1., up) * .8); vec2 q = vec2(atan(d.x, d.z) * 2.2, d.y * 3.4); c += vec3(.10,.26,.23) * caust(q * 1.5, uT) * smoothstep(-.7, .6, d.y) * .8; float ray = pow(max(0., vn(vec2(d.x * 7. + d.z * 3., uT * .22)) - .35), 2.) * smoothstep(-.6, .9, d.y); c += vec3(.12,.27,.24) * ray; gl_FragColor = vec4(c * uGlow, 1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
      }` }))); sea.castShadow = false; tank.add(sea);
    // ---- him
    const octo = this.octo = new THREE.Group(), mesh = this.skin = quiet(g.scene.getObjectByProperty('isMesh', true)); mesh.castShadow = mesh.receiveShadow = false; mesh.position.set(0, 0, 0); mesh.removeFromParent(); const m = mesh.material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.40, envMapIntensity: 0.9 });
    m.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, u); sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\n attribute vec4 _move; uniform float uT, uFlap, uPulse, uHug; varying float vThin; varying vec3 vO;').replace('#include <begin_vertex>', `vec3 transformed = position; vThin = color.a; vO = position;
        { float fin = _move.x, arm = _move.y, w = _move.z * 6.2832, high = _move.w, a2 = arm * arm; float f = sin(uT * 5.2 + 1.2) * (.35 + .65 * uFlap) + .25 * sin(uT * 1.7); transformed.y += fin * fin * .020 * f; transformed.x -= sign(position.x) * fin * fin * .006 * f * f; transformed.z -= fin * .010 * cos(uT * 5.2 + 1.2) * uFlap;
          float k = 1. - uPulse * a2 * .42 - uHug * a2 * .20; transformed.xz *= k; transformed.y -= uPulse * a2 * .020 + uHug * a2 * .030; float wave = sin(uT * 1.9 + w * 2. + arm * 2.4); transformed.y += a2 * .0055 * wave * (1. - .6 * uHug); transformed.xz += normalize(position.xz + 1e-5) * a2 * .0035 * cos(uT * 1.5 + w * 3.);
          float br = .022 * sin(uT * 1.5) * high; transformed.xz *= 1. + br; }`);
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>\n uniform float uT; varying float vThin; varying vec3 vO; ${GLSL}`).replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        { float c = caust(vO.xz * 34. + vO.y * 12., uT) * smoothstep(-.2, .7, normal.y); totalEmissiveRadiance += diffuseColor.rgb * (.20 + .26 * vThin + .30 * smoothstep(-.02, .06, vO.y)) * vec3(.86, 1., .98) + diffuseColor.rgb * c * vec3(.55, .80, .72); }`);
    };
    octo.add(mesh); tank.add(octo); const ink = new THREE.MeshStandardMaterial({ color: INK, roughness: 0.62, envMapIntensity: 0.35 }), dot = new THREE.SphereGeometry(1, 20, 14), arc = new THREE.TorusGeometry(0.0054, 0.0013, 8, 18, Math.PI); this.dots = []; this.arcs = [];
    for (const g_ of [1, -1]) { const p = [g_ * 0.0165, 0.0105, 0.0462], e = quiet(new THREE.Mesh(dot, ink)), h = quiet(new THREE.Mesh(arc, ink)); e.position.set(...p); e.rotation.y = g_ * 0.34; e.scale.set(0.0047, 0.0058, 0.0018); h.position.set(p[0], p[1] - 0.002, p[2] + 0.0004); h.rotation.y = g_ * 0.34; h.visible = false; octo.add(e, h); this.dots.push(e); this.arcs.push(h); }
    // ---- air: it comes in with the hose and leaves by the top
    const rim = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, vertexShader: 'varying vec3 vN, vV; void main(){ vec4 p = modelViewMatrix * instanceMatrix * vec4(position, 1.); vN = normalize(mat3(modelViewMatrix * instanceMatrix) * normal); vV = normalize(-p.xyz); gl_Position = projectionMatrix * p; }', fragmentShader: 'varying vec3 vN, vV; void main(){ float f = 1. - abs(dot(normalize(vN), normalize(vV))); float s = pow(max(0., dot(normalize(vN), normalize(vec3(-.4,.7,.6)))), 30.); gl_FragColor = vec4(vec3(.80,1.,.97) * (.25 + f) + s, clamp(pow(f, 2.2) * .85 + s + .05, 0., 1.)); \n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n }' });
    this.air = quiet(new THREE.InstancedMesh(new THREE.SphereGeometry(1, 12, 10), rim, 18), 3); this.air.castShadow = false; this.beads = Array.from({ length: 18 }, (_, i) => ({ p: new V3(0, 1, 0), r: 0, t: Math.random() * 9, on: false })); tank.add(this.air);
    const bit = new THREE.IcosahedronGeometry(1, 0); this.bits = quiet(new THREE.InstancedMesh(bit, new THREE.MeshStandardMaterial({ roughness: 0.9, emissive: 0x3a2410, emissiveIntensity: 0.5 }), 36)); this.bits.castShadow = false; this.crumbs = Array.from({ length: 36 }, () => ({ p: new V3(), v: new V3(), r: 0, t: 0, a: 0 })); for (let i = 0; i < 36; i++) this.bits.setColorAt(i, new THREE.Color([0xb9793a, 0xe2b777, 0x7a3b1c][i % 3])); tank.add(this.bits);
    // ---- the water in the open window: it knows him, so it stays
    const R = 0.0690, cap = new THREE.CircleGeometry(R, 48, 0, 6.2832), ring = new THREE.PlaneGeometry(2 * R, 2 * R, 30, 30), a = ring.attributes.position; for (let i = 0; i < a.count; i++) { let x = a.getX(i) / R, y = a.getY(i) / R; const X = x * Math.sqrt(1 - y * y / 2), Yy = y * Math.sqrt(1 - x * x / 2), r = Math.hypot(X, Yy); a.setXYZ(i, X * R, Yy * R, 0.0150 * (1 - r * r)); } ring.computeVertexNormals(); cap.dispose();
    this.film = quiet(new THREE.Mesh(ring, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: u, vertexShader: 'uniform float uT, uRip; varying vec3 vN, vV; varying vec2 vQ; void main(){ vec2 q = position.xy / .069; float r = length(q); vQ = q; float w = sin(r * 17. - uT * 11.) * uRip * .0042 * (1. - r * r) + sin(q.x * 5. + uT * 2.1) * cos(q.y * 4. - uT * 1.7) * .0011 * (1. - r * r); vec3 n = normalize(normal + vec3(-q * cos(r * 17. - uT * 11.) * uRip * .55 + vec2(cos(q.x * 5. + uT * 2.1), sin(q.y * 4. - uT * 1.7)) * .06, 0.)); vec4 p = modelViewMatrix * vec4(position + vec3(0, 0, w), 1.); vN = normalize(normalMatrix * n); vV = normalize(-p.xyz); gl_Position = projectionMatrix * p; }', fragmentShader: 'varying vec3 vN, vV; varying vec2 vQ; void main(){ vec3 n = normalize(vN), v = normalize(vV); float f = pow(1. - max(0., dot(n, v)), 2.6); vec3 h = normalize(v + normalize((viewMatrix * vec4(.35, .85, .40, 0.)).xyz)); float s = pow(max(0., dot(n, h)), 160.) + .25 * pow(max(0., dot(n, h)), 24.); vec3 c = mix(vec3(.10,.34,.34), vec3(.78,.94,.90), f); gl_FragColor = vec4(c + s, clamp(.10 + f * .62 + s, 0., .95)); \n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n }' })), 5); this.film.position.set(0, 0, 0.1880); this.film.castShadow = false; tank.add(this.film);
    // ---- the hose
    this.rope = Array.from({ length: N + 1 }, () => new V3()); this.was = this.rope.map((p) => p.clone()); this.restDir = []; this.link = []; for (let i = 0; i < N; i++) { const a_ = this.J['h' + i], b = this.J['h' + (i + 1)] || a_.clone().add(a_.clone().sub(this.J['h' + (i - 1)])); this.restDir.push(b.clone().sub(a_)); this.link.push(b.distanceTo(a_)); }
    this.loose = true; this.place(this.root.position.clone(), this.heading); for (let i = 0; i < 40; i++) this.update(1 / 60); return this;
  }
  place(p, yaw) { super.place(p, yaw); this.loose = true; }

  // ---------------------------------------------------------------- sitting down: a little, and then all at once
  _kneels() { this.sitZ = -0.13 * this.size; this.seat = 0.14 * this.size; }
  _legs(u) { return [0, 0, 0, 0, 0, 0, lerp(0, 0.34, S(u, 0, 0.36)) - 0.40 * S(u, 0.44, 0.60) + 0.10 * S(u, 0.62, 0.9)]; }
  _down(u) { const fall = clamp((u - 0.42) / 0.16, 0, 1) ** 2, hop = u > 0.58 ? 0.030 * Math.abs(Math.sin((u - 0.58) * 22)) * (1 - S(u, 0.58, 0.80)) : 0; return [lerp(lerp(this.L.hip, 0.44, S(u, 0, 0.42)), 0.138, fall) + hop, lerp(0, -0.13, S(u, 0.05, 0.58))]; }
  sitFoot(u, g, an, fq, pel) { const k = S(u, 0.40, 0.64), hop = Math.sin(clamp((u - 0.42) / 0.26, 0, 1) * Math.PI) * 0.07; this.kneeUp = k * 1.1; an.lerp(new V3(g * 0.215, 0.098, pel.z + 0.425), k); an.y += hop; return fq.clone().slerp(eul(-1.12, g * 0.42), k); }
  lap(g, P, breath) { const s = g > 0 ? 'L' : 'R', a = P['thigh' + s], b = P['calf' + s]; return b ? a.clone().lerp(b, 0.80).add(new V3(g * 0.010, 0.105 + 0.002 * breath, 0.0)) : new V3(g * 0.15, 0.3, 0.2); }
  lapHand(g) { return [[-g * 0.30, -0.42, 0.86], [-g * 0.22, -0.88, -0.36]]; }

  // ---------------------------------------------------------------- he looks; the helmet follows, as far as it wants to
  _look(dt, pel) { const G = super._look(dt, pel); this.eyes.yaw = G.yaw * 0.72; this.eyes.pitch = G.pitch * 0.55; return { yaw: G.yaw * 0.46, pitch: clamp(G.pitch, -0.35, 0.45) * 0.42 }; }

  _more(dt, P, R) {
    if (!this.rope) return;
    const { u, t, o } = this; u.uT.value = t; this.wet = damp(this.wet, this.wetTo, 0.7, dt); u.uWet.value = this.wet; this.poke = damp(this.poke, 0, 2.6, dt); u.uRip.value = this.poke; this.film.visible = this.visor > 0.02;
    if (this.meal) { this.inside = damp(this.inside, this.insideTo, this.insideTo ? 3.0 : 6, dt); } else this.inside = 0; this.hug = damp(this.hug, this.hugTo, 4, dt); u.uHug.value = this.hug;
    // ---- him: he floats, he kicks when he wants to be somewhere, he looks out of whichever window is nearest
    this.swim = (this.swim || 0) + dt; const yaw = clamp(this.eyes.yaw * 1.5, -1.45, 1.45), happy = this.pleased, talk = this.talk ? 0.6 + 0.4 * Math.sin(t * 17) : 0, goal = new V3(Math.sin(yaw) * 0.052, -0.016 + 0.006 * Math.sin(t * 0.9) + 0.016 * happy * Math.abs(Math.sin(t * 3.4)), 0.024 + Math.cos(yaw) * 0.034 + (this.near || 0) * 0.012); if (this.hug > 0.02) goal.lerp(new V3(0, -0.008 + 0.006 * Math.sin(t * 8) * Math.min(1, this.munch), 0.030), this.hug); goal.x += this.sway * -0.35; goal.y -= 0.018 * this.jolt; goal.z -= 0.05 * this.v * 0.3;
    const pull = goal.sub(o.p), far = pull.length(); o.v.addScaledVector(pull, 26 * dt).multiplyScalar(Math.exp(-3.8 * dt)); o.p.addScaledVector(o.v, dt); if (far > 0.022 && this.swim > 0.55) { this.swim = 0; } const kick = this.swim < 0.5 ? Math.sin(this.swim / 0.5 * Math.PI) : 0; this.pulse = damp(this.pulse, Math.max(kick * 0.75, 0.10 + 0.08 * Math.sin(t * 1.5)) * (1 - this.hug), 14, dt); u.uPulse.value = this.pulse; this.flap = damp(this.flap, Math.max(kick, happy * 0.9, this.stride * 0.55, talk * 0.5), 6, dt); u.uFlap.value = this.flap;
    o.yaw += wrap(yaw - o.yaw) * (1 - Math.exp(-5 * dt)); o.pitch = damp(o.pitch, this.eyes.pitch * 0.9 + 0.25 * this.hug, 5, dt); o.roll = damp(o.roll, -o.v.x * 1.8 + 0.12 * happy * Math.sin(t * 3.4), 6, dt); const sq = 0.10 * kick + 0.05 * talk - 0.05 * this.jolt + 0.05 * Math.sin(t * 9) * Math.min(1, this.munch); this.octo.position.copy(o.p); this.octo.rotation.set(o.pitch, o.yaw, o.roll, 'YXZ'); this.octo.scale.set(1 - sq * 0.5, 1 + sq, 1 - sq * 0.5).multiplyScalar(1.12);
    o.next -= dt; if (o.next < 0) { o.blink = 1; o.next = 1.6 + Math.random() * 4.5; } o.blink = Math.max(0, o.blink - dt / 0.17); const open = 1 - Math.sin(Math.min(1, o.blink) * Math.PI) * 0.92, smile = happy > 0.62; this.dots.forEach((e) => { e.visible = !smile; e.scale.y = 0.0058 * open; }); this.arcs.forEach((e) => { e.visible = smile; });
    // ---- air and crumbs
    const M = this._m ||= new THREE.Matrix4(), zero = this._0 ||= new THREE.Matrix4().makeScale(0, 0, 0), Q = this._q ||= new Q4(), sc = this._s ||= new V3(), rate = 0.35 + 2.6 * (this.talk ? 1 : 0) + 1.6 * kick;
    this.beads.forEach((b, i) => { if (!b.on) { b.t -= dt * rate; if (b.t < 0) { const mouth = this.talk && i % 2; b.on = true; b.r = 0.0013 + 0.0030 * Math.random() ** 2; b.p.set(mouth ? o.p.x + (Math.random() - 0.5) * 0.02 : (Math.random() - 0.5) * 0.17, mouth ? o.p.y - 0.01 : -0.13, mouth ? o.p.z + 0.055 : (Math.random() - 0.5) * 0.12 - 0.02); b.w = Math.random() * 9; } this.air.setMatrixAt(i, zero); return; } b.p.y += dt * (0.055 + b.r * 14); b.p.x += Math.sin(t * 7 + b.w) * dt * 0.018; const lim = Math.sqrt(Math.max(0, 0.166 ** 2 - b.p.x ** 2 - b.p.z ** 2)); if (b.p.y > lim) { b.on = false; b.t = 0.6 + Math.random() * 7; } const w = 1 + 0.12 * Math.sin(t * 20 + b.w); this.air.setMatrixAt(i, M.compose(b.p, Q.identity(), sc.set(b.r * w, b.r / w, b.r * w))); }); this.air.instanceMatrix.needsUpdate = true;
    this.crumbs.forEach((c, i) => { if (c.t <= 0) { this.bits.setMatrixAt(i, zero); return; } c.t -= dt; c.v.multiplyScalar(Math.exp(-1.6 * dt)); c.v.y -= 0.010 * dt; c.v.x += Math.sin(t * 1.4 + i) * 0.012 * dt; c.v.z += Math.cos(t * 1.1 + i * 2) * 0.012 * dt; c.p.addScaledVector(c.v, dt); const l = c.p.length(); if (l > 0.155) c.p.multiplyScalar(0.155 / l); c.a += dt; this.bits.setMatrixAt(i, M.compose(c.p, Q.setFromEuler(new THREE.Euler(c.a, c.a * 1.7, i)), sc.setScalar(c.r * Math.min(1, c.t)))); }); this.bits.instanceMatrix.needsUpdate = true; this.bits.visible = this.crumbs.some((c) => c.t > 0);
    this._hose(dt, P, R);
  }
  /** a bite in the water: what falls off does not fall */
  crumble(n = 10, at = this.o.p) { for (const c of this.crumbs) { if (!n) break; if (c.t > 0.5) continue; n--; c.t = 9 + Math.random() * 8; c.r = 0.0011 + 0.0021 * Math.random(); c.a = Math.random() * 6; c.p.copy(at).add(new V3((Math.random() - 0.5) * 0.07, -0.045 + Math.random() * 0.03, 0.03 + Math.random() * 0.04)); c.v.set((Math.random() - 0.5) * 0.13, 0.02 + Math.random() * 0.07, 0.02 + (Math.random() - 0.3) * 0.08); } }

  _hose(dt, P, R) {
    const { rope, was, link, size, root } = this, H = this.heading, world = (v) => v.multiplyScalar(size).applyAxisAngle(Y, H).add(root.position), a0 = world(P.chest.clone().add(this.J.h0.clone().sub(this.J.chest).applyQuaternion(R.chest))), back = new V3(-Math.sin(H), 0, -Math.cos(H)), low = (p) => (this.floor ? this.floor(p) : root.position.y) + 0.018;
    if (this.loose) { this.loose = false; const p = a0.clone(); rope[0].copy(p); for (let i = 1; i <= N; i++) { const l = link[i - 1] * size, down = Math.min(l, Math.max(0, p.y - low(p))); p.y -= down; p.addScaledVector(back, Math.sqrt(Math.max(0, l * l - down * down)) + 0.01); rope[i].copy(p); } rope.forEach((q_, i) => was[i].copy(q_)); }
    const n = Math.max(1, Math.round(dt / (1 / 60))), h = dt / n, tmp = new V3(); for (let s = 0; s < n; s++) {
      for (let i = 1; i <= N; i++) { const p = rope[i], old = was[i], ground = p.y < low(p) + 0.004, keep = ground ? 0.55 : 0.965; tmp.copy(p); p.x += (p.x - old.x) * keep; p.z += (p.z - old.z) * keep; p.y += (p.y - old.y) * 0.965 - 9.8 * h * h; old.copy(tmp); }
      rope[0].copy(a0); for (let k = 0; k < 14; k++) {
        for (let i = 0; i < N; i++) { const a = rope[i], b = rope[i + 1], d = tmp.subVectors(b, a), l = d.length() || 1e-6, e = (l - link[i] * size) / l; if (i === 0) b.addScaledVector(d, -e); else { a.addScaledVector(d, e / 2); b.addScaledVector(d, -e / 2); } }
        for (let i = 0; i < N - 1; i++) { const a = rope[i], b = rope[i + 2], d = tmp.subVectors(b, a), l = d.length() || 1e-6, want = (link[i] + link[i + 1]) * size * 0.93; if (l < want) { const e = (want - l) / l * 0.32; if (i > 0) a.addScaledVector(d, -e); b.addScaledVector(d, e); } }       // rubber does not fold
        for (let i = 1; i <= N; i++) { const p = rope[i], y = low(p); if (p.y < y) p.y = y; const dx = p.x - root.position.x, dz = p.z - root.position.z, f = dx * -back.x + dz * -back.z, sd = Math.abs(dx * back.z - dz * back.x), lim = this.kneel > 0.4 ? this.sitZ - 0.17 : -0.175; if (sd < 0.22 && f > lim && f < 0.3 && p.y - root.position.y > 0.05) { p.addScaledVector(back, (f - lim) * 0.6); } }
      }
    }
    const inv = q(Y, -H); for (let i = 0; i < N; i++) { const d = tmp.subVectors(rope[i + 1], rope[i]).applyQuaternion(inv), k = this.restDir[i], ax = new V3(1, 0, 0); R['h' + i].copy(turn(k, ax, d.clone(), ax)); }
  }

  // ---------------------------------------------------------------- eating, if one lives in water
  take(obj, r) {
    this.meal = { obj, r, k: 0, up: 0, from: obj.getWorldPosition(new V3()), turned: obj.getWorldQuaternion(new Q4()) }; this.bring = 0; this.inside = this.insideTo = 0;
    for (const i of [0, 1]) this.reach(i, (me, h) => { const f = me.food(true), d = new V3(h.g, 0, 0).applyAxisAngle(Y, me.heading); return { p: f.pos.clone().addScaledVector(d, r + 0.012).add(new V3(0, -0.012, 0)), fingers: [-h.g * 0.34, 0.12, 0.93], palm: [-h.g * 0.86, 0.42, -0.30] }; }, { speed: 3.4 });
  }
  /** `hands`: where his hands think it is, which is never further in than the window */
  food(hands = false) {
    const m = this.meal, k = m?.k ?? 0, r = m?.r ?? 0.04, H = this.R.head, a = this.chestAt.clone().add(new V3(0, 0.06, 0.300)), w = this.headAt.clone().add(new V3(0, 0.165, 0.200 + r * (hands ? 0.9 : 0.5)).applyQuaternion(H)), p = a.lerp(w, S(k, 0, 1)), rot = q(Y, this.heading).multiply(eul(-0.10 + 1.15 * S(k, 0.3, 1), 0));
    if (this.inside > 0 && !hands) { const e = S(this.inside, 0, 1), i = new V3(0.004 * Math.sin(this.t * 1.1), 0.171 - 0.056 + 0.004 * Math.sin(this.t * 1.7), 0.088 + 0.040 * (1 - e)).applyQuaternion(H).add(this.headAt); p.lerp(i, e); rot.slerp(q(Y, this.heading).multiply(H).multiply(eul(0.16 * Math.sin(this.t * 0.8) + 0.12, -1.0 + 0.3 * Math.sin(this.t * 0.35), 0.10 * Math.sin(this.t * 1.1))), e); }
    p.multiplyScalar(this.size).applyAxisAngle(Y, this.heading).add(this.root.position); if (m && m.up < 1) { const e = S(m.up, 0, 1); p.lerpVectors(m.from, p, e); p.y += 0.05 * Math.sin(e * Math.PI); rot.copy(m.turned.clone().slerp(rot, e)); } return { pos: p, quat: rot };
  }
  letGo() { this.insideTo = this.hugTo = 0; return super.letGo(); }
  /** a mitten in the air */
  wave(on = true) { this.reach(0, on ? (me) => ({ p: me.root.localToWorld(new V3(0.34 + 0.035 * Math.sin(me.t * 6.5), 1.24, 0.20)), fingers: [0.16 + 0.34 * Math.sin(me.t * 6.5), 0.95, 0.10], palm: [0.1, 0.05, 1] }) : null, { speed: 3 }); }
  mouth(out = 0) { const b = this.B.head; b.updateWorldMatrix(true, false); return b.localToWorld(new V3(0, 0.171, 0.200 + out / this.size)); }
  helmet() { const b = this.B.head; b.updateWorldMatrix(true, false); return b.localToWorld(new V3(0, 0.165, 0.10)); }
}
