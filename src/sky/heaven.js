import * as THREE from 'three';
import { thaw, bareDish } from '../food/frozen.js';
import { loadTex } from '../core/assets.js';
import { SKILLS, stateOf } from './skills.js';
import { url } from '../ui/icons.js';
import { Bowl } from '../game/bowl.js';

const SUN = new THREE.Vector3(-0.62, 0.55, 0.42).normalize();
const seeded = (n) => () => ((n = (n * 16807) % 2147483647) - 1) / 2147483646;

/** Soap film: interference colours that drain down the wall of the bubble, a window's worth of highlights, a wobble. */
const FILM_V = /* glsl */`
uniform float uTime; attribute float aSeed; varying vec3 vN, vV, vP; varying float vS;
float seedOf() {
#ifdef USE_INSTANCING
  return aSeed;
#else
  return uSeed;
#endif
}
void main() {
  float s = seedOf(); vS = s; vec3 p = position, n = normal; float t = uTime * 1.6 + s * 20.;
  float w = sin(n.y * 3.1 + t) * cos(n.x * 2.3 - t * .8) + .6 * sin(n.z * 4. + t * 1.3); p += n * w * uWob * length(position);
  vP = n;
#ifdef USE_INSTANCING
  mat4 m = modelMatrix * instanceMatrix;
#else
  mat4 m = modelMatrix;
#endif
  vec4 wp = m * vec4(p, 1.); vN = normalize(mat3(m) * n); vV = normalize(cameraPosition - wp.xyz); gl_Position = projectionMatrix * viewMatrix * wp;
}`;
const FILM_F = /* glsl */`
uniform float uTime, uMilk, uGlow, uGold, uFade; uniform vec3 uSun; varying vec3 vN, vV, vP; varying float vS;
float h(vec3 p) { return fract(sin(dot(p, vec3(12.99, 78.23, 37.72))) * 43758.5); }
float ns(vec3 p) { vec3 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
  return mix(mix(mix(h(i), h(i + vec3(1,0,0)), f.x), mix(h(i + vec3(0,1,0)), h(i + vec3(1,1,0)), f.x), f.y), mix(mix(h(i + vec3(0,0,1)), h(i + vec3(1,0,1)), f.x), mix(h(i + vec3(0,1,1)), h(i + vec3(1,1,1)), f.x), f.y), f.z); }
void main() {
  vec3 N = normalize(vN), V = normalize(vV); float nv = clamp(dot(N, V), 0., 1.), f = 1. - nv;
  vec3 q = vP * 1.7 + vS * 9.; q.y -= uTime * .10; float sw = ns(q + 1.6 * ns(q * 1.3 + uTime * .12)) ;
  float th = .55 + sw * 1.15 + f * 1.25 - vP.y * .32;                                       // the film is thinner at the top
  vec3 irid = .5 + .5 * cos(6.2831 * (th * vec3(1., 1.18, 1.42) + vec3(.02, .30, .62))); irid = mix(vec3(dot(irid, vec3(.33))), irid, 1.35);
  vec3 R = reflect(-V, N); float key = smoothstep(.945, .975, dot(R, uSun)), k2 = smoothstep(.985, .995, dot(R, normalize(vec3(.55, -.62, .56))));
  float rim = pow(f, 2.6), a = .018 + rim * .86; vec3 c = irid * (1.05 + rim * .55) + vec3(1., .97, .92) * pow(f, 7.) * .5;
  c = mix(c, vec3(.88, .94, 1.08), uMilk * .55); a = mix(a, .13 + rim * .62, uMilk);
  c = mix(c, vec3(1.35, .92, .36), uGlow * rim); a = max(a, uGlow * rim);
  c = mix(c, vec3(1.55, 1.02, .34) * (.82 + .36 * sw), uGold * (.80 + rim * .2)); a = max(a, uGold * (.30 + sw * .16 + rim * .7));      // ripe: the film has turned to honey
  c += vec3(1., .96, .88) * (key * 2.4 + k2 * 1.1); a = clamp(a + key * .85 + k2 * .5, 0., 1.);
  gl_FragColor = vec4(c, a * uFade);
}`;
const film = (o = {}) => new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { uTime: { value: 0 }, uSun: { value: SUN }, uWob: { value: 0.012 }, uSeed: { value: Math.random() }, uMilk: { value: 0 }, uGlow: { value: 0 }, uGold: { value: 0 }, uFade: { value: 1 }, ...o }, vertexShader: 'uniform float uWob, uSeed;\n' + FILM_V, fragmentShader: FILM_F });

/** Clouds: the volume render gives the form; its shade becomes a painter's lavender and peach, its light a warm cream. */
const cloudMat = (map, o, far) => { const m = new THREE.MeshBasicMaterial({ map, transparent: true, depthWrite: false, opacity: o }), u = { value: far };
  m.onBeforeCompile = (sh) => { sh.uniforms.uFar = u; sh.fragmentShader = 'uniform float uFar;\n' + sh.fragmentShader.replace('#include <map_fragment>', `#include <map_fragment>
    { float l = clamp(dot(diffuseColor.rgb, vec3(.333)), 0., 1.), k = smoothstep(.40, .97, l), up = vMapUv.y; vec3 shade = mix(vec3(.90, .46, .42), vec3(.40, .45, .84), smoothstep(.12, .55, up)), lit = mix(vec3(.96, .80, .70), vec3(.98, .945, .90), k);
      vec3 c = mix(shade, lit, smoothstep(.0, .95, k) * .90 + .10) * mix(.80, 1., smoothstep(.15, .7, up)); diffuseColor.rgb = mix(c, c * vec3(.62, .80, 1.06) + vec3(.04, .08, .12), uFar); }`); }; return m; };

export class Heaven {
  constructor(game, kit) {
    this.game = game; this.kit = kit; this.engine = game.engine; this.scene = new THREE.Scene(); this.cam = new THREE.PerspectiveCamera(36, innerWidth / innerHeight, 0.1, 400);
    this.pos = new THREE.Vector2(0, 3.4); this.want = this.pos.clone(); this.zoom = this.zoomT = 17; this.time = 0; this.nodes = []; this.adrift = []; this.scene.userData.bloom = 0.42; this.films = [];
  }

  async build() {
    const s = this.scene, r = seeded(77);
    s.add(this._dome());
    const sun = new THREE.DirectionalLight(0xffe6c4, 3.6); sun.position.copy(SUN).multiplyScalar(30); const fill = new THREE.DirectionalLight(0xa9c4ff, 0.9); fill.position.set(9, -4, 8); s.add(sun, fill, new THREE.HemisphereLight(0xbcd6ff, 0xffd9bc, 1.15));
    // everything edible reflects the sky it hangs in
    const pm = new THREE.PMREMGenerator(this.engine.renderer), env = new THREE.Scene(); env.add(this._dome()); s.environment = pm.fromScene(env, 0.02, 0.1, 500).texture; s.environmentIntensity = 0.6; pm.dispose();
    this.clouds = await Promise.all([0, 1, 2].map((i) => loadTex(url('cloud_' + i))));
    this._clouds(r); this._rays(); this._bubbles(r); this._links();
    for (const k of SKILLS) this._node(k);
    this._drift(r); this.refresh(); this._dishes();
    return this;
  }

  _dome() {
    return new THREE.Mesh(new THREE.SphereGeometry(180, 48, 32), new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, uniforms: { uSun: { value: SUN.clone().setZ(-0.5).normalize() } }, vertexShader: 'varying vec3 d; void main() { d = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
      fragmentShader: `varying vec3 d; uniform vec3 uSun; void main() { vec3 n = normalize(d); float y = n.y; vec3 c = mix(vec3(1.0, .52, .42), vec3(1.0, .74, .55), smoothstep(-.34, -.14, y)); c = mix(c, vec3(.42, .72, .96), smoothstep(-.17, .05, y)); c = mix(c, vec3(.075, .30, .80), smoothstep(.0, .40, y));
        float s = max(dot(n, uSun), 0.); c += vec3(1., .78, .50) * (pow(s, 6.) * .28 + pow(s, 60.) * .7 + pow(s, 900.) * 6.); gl_FragColor = vec4(c, 1.); }` }));
  }

  _clouds(r) {
    this.cloudGroup = new THREE.Group(); this.scene.add(this.cloudGroup);
    const add = (x, y, z, w, i, warm, o = 1, flip = 1) => {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(w, w / 2), cloudMat(this.clouds[i], o, warm)); m.position.set(x, y, z); m.scale.x = flip; m.renderOrder = -200 + z; m.userData = { x, v: 0.05 + r() * 0.09, bob: r() * 6 }; this.cloudGroup.add(m);
    };
    for (let i = 0; i < 9; i++) add((r() - 0.5) * 120, 6 + r() * 34, -62 - r() * 30, 30 + r() * 26, i % 3, 0.75, 0.8, r() < 0.5 ? -1 : 1);     // far towers, already blue
    for (let i = 0; i < 9; i++) add((r() - 0.5) * 58, -2 + r() * 17, -13 - r() * 20, 11 + r() * 11, i % 3, 0.32, 0.92, r() < 0.5 ? -1 : 1);
    for (let k = 0; k < 4; k++) for (let i = 0; i < 7; i++) add((i - 3) * (13 - k * 1.6) + r() * 5, -7.8 + k * 1.05 - r() * 1.4, -34 + k * 11.5 + r() * 3, 24 - k * 2.6 + r() * 6, (i + k) % 3, 0.45 - k * 0.14, 1, r() < 0.5 ? -1 : 1);       // the sea of cloud below
    for (let i = 0; i < 3; i++) add((i - 1) * 13 + r() * 3, -5.6 - r(), 3.5 + r() * 2, 12 + r() * 4, i, 0, 0.9);                                      // and a little in front of everything
  }

  _rays() {
    const c = document.createElement('canvas'); c.width = 256; c.height = 512; const x = c.getContext('2d'), g = x.createLinearGradient(0, 0, 0, 512); g.addColorStop(0, 'rgba(255,240,208,.95)'); g.addColorStop(1, 'rgba(255,240,208,0)'); x.fillStyle = g; x.fillRect(0, 0, 256, 512); const e = x.createLinearGradient(0, 0, 256, 0); e.addColorStop(0, '#000'); e.addColorStop(0.5, 'rgba(0,0,0,0)'); e.addColorStop(1, '#000'); x.globalCompositeOperation = 'destination-out'; x.fillStyle = e; x.fillRect(0, 0, 256, 512);
    const t = new THREE.CanvasTexture(c); this.rays = [];
    for (let i = 0; i < 6; i++) { const m = new THREE.Mesh(new THREE.PlaneGeometry(3.2 + (i % 3) * 2.2, 44), new THREE.MeshBasicMaterial({ map: t, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0.1 })); m.position.set(-17 + i * 6.6, 7, -9 - i); m.rotation.z = -0.52 + i * 0.035; m.renderOrder = -120; this.rays.push(m); this.scene.add(m); }
  }

  _bubbles(r) {
    const n = 150, geo = new THREE.SphereGeometry(1, 28, 20), seed = new Float32Array(n); this.small = Array.from({ length: n }, (_, i) => { seed[i] = r(); const far = r(); return { x: (r() - 0.5) * (26 + far * 26), y: -9 + r() * 30, z: 5 - far * 26, s: 0.05 + r() ** 3 * 0.42, v: 0.22 + r() * 0.4, p: r() * 6.28 }; });
    geo.setAttribute('aSeed', new THREE.InstancedBufferAttribute(seed, 1)); this.smallMesh = new THREE.InstancedMesh(geo, film({ uWob: { value: 0.03 } }), n); this.smallMesh.frustumCulled = false; this.smallMesh.renderOrder = 40; this.films.push(this.smallMesh.material); this.scene.add(this.smallMesh);
  }

  /** A dotted line of icing from each bubble to the ones it opens. */
  _links() {
    const pts = []; this.links = [];
    for (const k of SKILLS) {
      const p = SKILLS.find((q) => q.id === k.parent); if (!p) continue;
      const a = new THREE.Vector3(...p.at, 0), b = new THREE.Vector3(...k.at, 0), d = b.clone().sub(a), L = d.length(), side = new THREE.Vector3(-d.y, d.x, 0).normalize().multiplyScalar(L * 0.12 * (k.at[0] > p.at[0] ? 1 : -1)), c = new THREE.CatmullRomCurve3([a, a.clone().lerp(b, 0.5).add(side).setZ(-0.6), b]);
      const n = Math.max(3, Math.round((L - 2.5) / 0.34)), from = pts.length; for (let i = 0; i < n; i++) pts.push(c.getPointAt((1.28 + (L - 2.56) * (i + 0.5) / n) / L)); this.links.push({ k, from, n });
    }
    const g = new THREE.IcosahedronGeometry(0.082, 3), pos = g.attributes.position, v = new THREE.Vector3(); for (let i = 0; i < pos.count; i++) { v.fromBufferAttribute(pos, i); const a = Math.atan2(v.z, v.x); v.multiplyScalar(1 + 0.13 * Math.cos(a * 6) * (1 - Math.abs(v.y) / 0.09)); v.y *= 0.86; pos.setXYZ(i, v.x, v.y, v.z); } g.rotateX(Math.PI / 2); g.computeVertexNormals();     // piped rosettes, seen from above
    this.beads = new THREE.InstancedMesh(g, new THREE.MeshStandardMaterial({ roughness: 0.55 }), pts.length); this.beadPts = pts; this.beads.frustumCulled = false; const m = new THREE.Matrix4(); pts.forEach((p, i) => { this.beads.setMatrixAt(i, m.makeTranslation(p)); this.beads.setColorAt(i, new THREE.Color(1, 1, 1)); }); this.scene.add(this.beads);
  }

  /** Any kitchen thing, centred and sized to hang in a bubble. */
  _fit(o, size) {
    o.updateMatrixWorld(true); const box = new THREE.Box3(), b1 = new THREE.Box3(); o.traverseVisible((m) => { if (m.isMesh) box.union(b1.setFromObject(m, true)); }); const c = box.getCenter(new THREE.Vector3()), k = size / box.getBoundingSphere(new THREE.Sphere()).radius;
    const g = new THREE.Group(), hold = new THREE.Group(); o.position.sub(c); g.scale.setScalar(k); g.add(o); hold.add(g); return hold;
  }
  /** An egg from the carton, cracked open the same way the game cracks one. */
  egg(size) {
    const box = this.kit.make('Eggs'), e = Object.values(box.parts).find((o) => o.userData.egg != null); if (!e) return null;
    const [top, bot] = Bowl.shellHalves(e), g = new THREE.Group(), c = new THREE.Box3().setFromObject(bot).getSize(new THREE.Vector3()); g.add(top, bot);
    top.position.set(c.x * 0.52, c.y * 0.30, 0); top.rotation.z = -0.95; bot.position.set(-c.x * 0.34, -c.y * 0.12, 0); bot.rotation.z = 0.42; return this._fit(g, size);
  }
  prop(name, size) { if (name === 'egg') return this.egg(size); if (!this.kit.src[name]) return null; const o = this.kit.make(name); if (name === 'PipingBag' && o.parts.PipingBag_Cream) o.parts.PipingBag_Cream.visible = false; return this._fit(o, size); }

  _node(k) {
    const root = new THREE.Group(); root.position.set(...k.at, 0); const mat = film(), bub = new THREE.Mesh(this.bubGeo ||= new THREE.SphereGeometry(1.22, 72, 48), mat); bub.renderOrder = 60; root.add(bub);
    const food = new THREE.Group(); food.rotation.x = k.model.startsWith('dish') ? 0.62 : 0.28; root.add(food); this.films.push(mat); this.scene.add(root);
    const n = { k, root, bub, mat, food, ph: Math.random() * 6.28, hov: 0, spin: 0, burst: 0 }; this.nodes.push(n);
    if (k.model.startsWith('dish')) {      // its portrait floats in the bubble until the real thing is ready
      new THREE.TextureLoader().load(url('dish_' + k.model.slice(5)), (map) => { map.colorSpace = THREE.SRGBColorSpace; if (this.gone || n.grow) return; n.card = new THREE.Sprite(new THREE.SpriteMaterial({ map, transparent: true, depthWrite: false })); const a = map.image.width / map.image.height; n.card.scale.set(1.62 * Math.min(1, a), 1.62 / Math.max(1, a), 1); n.card.renderOrder = 40; root.add(n.card); });
    } else { const p = this.prop(k.model, 0.92); if (p) food.add(p); }
  }

  /** Finished dishes are heavy; they arrive one by one while you look around. */
  async _dishes() {
    for (const n of this.nodes) {
      if (!n.k.model.startsWith('dish') || this.gone) continue;
      const d = await fetch(`/assets/dishes/${n.k.model.slice(5)}.dish`).then((r) => (r.ok ? r.arrayBuffer() : null)).catch(() => null); if (!d || this.gone) continue;
      const o = bareDish(await thaw(d, this.kit)); const h = this._fit(o, 0.98); h.scale.setScalar(0.001); n.food.add(h); n.grow = h; if (n.card) { const s = n.card; n.card = null; n.fade = s; } await new Promise((r) => setTimeout(r, 60));
    }
  }

  /** Loose ingredients drifting between the clouds. */
  _drift(r) {
    const L = ['FreshStrawberry', 'Cherry', 'Muscat', 'Lemon', 'Blueberry', 'MangoBlock0', 'FreshStrawberry', 'Bee', 'MangoBall', 'Cherry', 'HoneyDipper', 'FreshStrawberry', 'Blueberry', 'Lemon', 'Muscat', 'HoneyJar', 'Butter', 'CreamJug', 'FreshStrawberry', 'Spatula', 'Cherry', 'MangoBlock1', 'RollingPin', 'Muscat'].filter((n) => this.kit.src[n]);
    const big = { HoneyJar: 1.3, Butter: 1.2, CreamJug: 1.3, Lemon: 1.2, HoneyDipper: 1.4, RollingPin: 1.7, Spatula: 1.5, Bee: 0.9, Blueberry: 0.62, Cherry: 1.05 };
    // a jittered grid, so the sky is full everywhere and nothing piles up
    for (let i = 0, n = 0; i < 9; i++) for (let j = 0; j < 7; j++) {
      const z = -1.9 - r() * 9.5, w = 12.5 + -z * 0.62, x = ((i + 0.15 + r() * 0.7) / 9 - 0.5) * 2 * w, y = -4.2 + ((j + 0.15 + r() * 0.7) / 7) * 20; if (r() < 0.1) continue;
      const name = L[n++ % L.length], h = this.prop(name, (0.30 + r() * 0.30) * (big[name] || 1)); if (!h) continue;
      h.position.set(x, y, z); h.rotation.set(r() * 6, r() * 6, r() * 6); this.adrift.push({ h, x, y, p: r() * 6.28, sx: (r() - 0.5) * 0.4, sy: (r() - 0.5) * 0.5 }); this.scene.add(h);
    }
  }

  refresh() {
    const d = this.game.profile.data, C = { done: new THREE.Color(1.0, 0.62, 0.16), ready: new THREE.Color(1.0, 0.36, 0.34), open: new THREE.Color(1, 0.96, 0.88), locked: new THREE.Color(0.72, 0.80, 0.95) };
    for (const n of this.nodes) n.state = stateOf(d, n.k);
    for (const l of this.links) { const st = this.nodes.find((n) => n.k === l.k).state; for (let i = 0; i < l.n; i++) this.beads.setColorAt(l.from + i, C[st]); } this.beads.instanceColor.needsUpdate = true;
  }

  pop(n) { n.burst = 0.001; }

  update(dt) {
    this.time += dt; const t = this.time, m = new THREE.Matrix4(), v = new THREE.Vector3(), q = new THREE.Quaternion(), sc = new THREE.Vector3();
    this.pos.lerp(this.want, 1 - Math.exp(-dt * 5)); this.zoom += (this.zoomT - this.zoom) * (1 - Math.exp(-dt * 6)); const px = this.ptr || { x: 0, y: 0 };
    this.cam.position.set(this.pos.x + px.x * 0.5 + Math.sin(t * 0.13) * 0.25, this.pos.y + px.y * 0.3 + Math.sin(t * 0.17) * 0.18, this.zoom); this.cam.lookAt(this.pos.x, this.pos.y, 0);
    for (const f of this.films) f.uniforms.uTime.value = t;
    for (const c of this.cloudGroup.children) { c.position.x = c.userData.x + Math.sin(t * c.userData.v * 0.5 + c.userData.bob) * 2.2; }
    this.rays.forEach((r, i) => { r.material.opacity = 0.05 + 0.055 * (0.5 + 0.5 * Math.sin(t * 0.3 + i * 1.7)); });
    this.small.forEach((b, i) => { b.y += b.v * dt; if (b.y > 21) b.y = -9; const s = b.s * Math.min(1, (b.y + 9) / 1.5); this.smallMesh.setMatrixAt(i, m.compose(v.set(b.x + Math.sin(t * 0.6 + b.p) * 0.35, b.y, b.z), q, sc.setScalar(s))); }); this.smallMesh.instanceMatrix.needsUpdate = true;
    for (const a of this.adrift) { a.h.rotation.x += a.sx * dt; a.h.rotation.y += a.sy * dt; a.h.position.set(a.x + Math.sin(t * 0.21 + a.p) * 0.5, a.y + Math.sin(t * 0.33 + a.p * 2) * 0.4, a.h.position.z); }
    for (const n of this.nodes) {
      const hot = this.hot === n ? 1 : 0; n.hov += (hot - n.hov) * (1 - Math.exp(-dt * 9)); const u = n.mat.uniforms, rdy = n.state === 'ready' ? 1 : 0;
      n.root.position.set(n.k.at[0] + Math.sin(t * 0.5 + n.ph) * 0.07, n.k.at[1] + Math.sin(t * 0.72 + n.ph * 2) * 0.12, n.hov * 0.6); n.root.scale.setScalar(1 + n.hov * 0.14 + rdy * Math.sin(t * 4) * 0.03);
      u.uWob.value = 0.011 + n.hov * 0.03 + rdy * 0.012; u.uMilk.value += ((n.state === 'locked' ? 1 : 0) - u.uMilk.value) * (1 - Math.exp(-dt * 4)); u.uGold.value += (rdy * (0.86 + 0.14 * Math.sin(t * 4)) - u.uGold.value) * (1 - Math.exp(-dt * 5)); u.uGlow.value = n.state === 'done' ? 0.35 : 0;
      n.spin += dt * (0.32 + n.hov * 1.6 + (n.burst > 0 && n.burst < 1 ? 7 : 0)); n.food.children.forEach((c) => { c.rotation.y = n.spin; });
      if (n.grow && n.grow.scale.x < 1) n.grow.scale.setScalar(Math.min(1, n.grow.scale.x + dt * 2.2 * (1.15 - n.grow.scale.x)));
      if (n.fade && (n.fade.material.opacity -= dt * 2.6) <= 0) { n.root.remove(n.fade); n.fade.material.dispose(); n.fade = null; }
      if (n.burst > 0) { n.burst = Math.min(1.6, n.burst + dt * 3.4); const b = n.burst; n.bub.scale.setScalar(b < 1 ? 1 + b * 0.38 : 0.6 + (b - 1) * 0.667); u.uFade.value = b < 1 ? 1 - b : (b - 1) / 0.6; if (b >= 1.6) { n.burst = 0; n.bub.scale.setScalar(1); u.uFade.value = 1; } }
    }
  }

  pick(x, y) { this.ray ||= new THREE.Raycaster(); this.ray.setFromCamera(new THREE.Vector2(x / innerWidth * 2 - 1, 1 - y / innerHeight * 2), this.cam); const h = this.ray.intersectObjects(this.nodes.map((n) => n.bub))[0]; return h ? this.nodes.find((n) => n.bub === h.object) : null; }
  dispose() { this.gone = true; for (const f of this.films) f.dispose(); this.scene.environment?.dispose(); this.scene.traverse((o) => { if (o.isInstancedMesh) o.dispose(); }); }
}
