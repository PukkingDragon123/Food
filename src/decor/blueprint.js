import * as THREE from 'three';
import { Pass } from 'postprocessing';
import { wake } from '../core/activity.js';
import { layoutOf, CATALOG, WALLS, WOODS, TATAMI, DYES, SIDES } from './layout.js';
import { url } from '../ui/icons.js';

const wait = (ms) => new Promise((r) => setTimeout(r, ms)), V3 = THREE.Vector3, clamp = THREE.MathUtils.clamp, ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);
const CUT = 2.12;                                     // the flat is sliced here, like any floor plan
const HIDE = /^(Ceiling|Cornice|Beam_|Pendant_|SmokeDetector|Hood_|Upper_|Cab_Upper|PanRail|Hook_|AC_|Balcony_(Ceiling|Pole|Hanger)|BWin_Curtain(Box|Rail)|PH_wall_clock|Partition_Head|Furin|KWin_Rod)/;
const el = (cls, parent, html = '') => { const e = document.createElement('div'); e.className = cls; if (html) e.innerHTML = html; parent?.appendChild(e); return e; };

/** Redraws the picture as a cyanotype: the real room is rendered as always, and its edges are drawn in white on the sheet that lies on the desk. */
class InkPass extends Pass {
  constructor(scene, camera, sheet) {
    super('InkPass'); this.s3 = scene; this.cam = camera; this.dirty = true; this.pick = new Set();
    this.rt = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, samples: 0 });
    // what every pixel is: which way it faces, how high it is, and whose it is
    this.idm = new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: { uId: { value: 0 } }, vertexShader: 'varying vec3 vN; varying float vY; void main() { vec4 w = modelMatrix * vec4(position, 1.0); vY = w.y; vN = mat3(modelMatrix) * normal; gl_Position = projectionMatrix * viewMatrix * w; }',
      fragmentShader: 'uniform float uId; varying vec3 vN; varying float vY; void main() { vec3 n = normalize(vN); gl_FragColor = vec4(n.xz, vY, uId); }' });
    this.fullscreenMaterial = new THREE.ShaderMaterial({
      uniforms: { tCol: { value: null }, tId: { value: this.rt.texture }, tSheet: { value: sheet }, uRes: { value: new THREE.Vector2(1, 1) }, uInk: { value: 0 }, uC: { value: new THREE.Vector2(0.5, 0.5) }, uLens: { value: new THREE.Vector3(0.5, 0.5, 0) }, uT: { value: 0 }, uBad: { value: 0 }, uDesk: { value: 0 }, uPI: { value: new THREE.Matrix4() }, uCam: { value: new THREE.Vector3() }, uMap: { value: new THREE.Vector4(4.17, -1.30, 25.2, 18.2) }, uIso: { value: 0 }, uRise: { value: 1 }, uGrid: { value: 0 } },
      vertexShader: 'varying vec2 vUv; void main() { vUv = position.xy * 0.5 + 0.5; gl_Position = vec4(position.xy, 1.0, 1.0); }',
      fragmentShader: /* glsl */`
        uniform sampler2D tCol, tId, tSheet; uniform vec2 uRes, uC; uniform vec3 uLens; uniform float uInk, uT, uBad, uDesk, uIso, uRise, uGrid; uniform mat4 uPI; uniform vec3 uCam; uniform vec4 uMap; varying vec2 vUv;
        float box(vec2 p, vec4 r) { vec2 d = abs(p - (r.xy + r.zw) * 0.5) - (r.zw - r.xy) * 0.5; return length(max(d, 0.0)) + min(max(d.x, d.y), 0.0); }
        float flat2(vec2 p) { return min(box(p, vec4(-0.12, -3.32, 7.12, 0.12)), box(p, vec4(7.12, -3.47, 8.42, 0.27))); }
        float h21(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
        float vn(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h21(i), h21(i + vec2(1, 0)), f.x), mix(h21(i + vec2(0, 1)), h21(i + vec2(1, 1)), f.x), f.y); }
        float lum(vec3 c) { return dot(c, vec3(0.3, 0.6, 0.1)); }
        float own(float a) { return floor(a + 0.5); }
        vec2 edge(vec2 uv, float w) {                    // x: outlines, y: creases and fine joints
          vec2 p = w / uRes; vec4 c = texture2D(tId, uv); float o = 0.0, n = 0.0, w0 = own(c.w), flat_ = w0 > 399.5 ? 1.0 - smoothstep(0.6, 0.85, length(c.xy)) * (1.0 - uIso) : 1.0, thing = step(2.5, w0) * step(w0, 899.5) * flat_;
          for (int i = 0; i < 4; i++) { vec2 d = i == 0 ? vec2(1, 0) : i == 1 ? vec2(0, 1) : i == 2 ? vec2(.7, .7) : vec2(.7, -.7); vec4 a = texture2D(tId, uv + d * p), b = texture2D(tId, uv - d * p);
            float dy = abs(a.z + b.z - 2.0 * c.z); o = max(o, smoothstep(0.02, 0.05, dy) * flat_); o = max(o, step(0.5, abs(own(a.w) - own(b.w))) * 0.9); n = max(n, smoothstep(0.35, 0.9, length(a.xy - b.xy))); }
          float l0 = lum(texture2D(tCol, uv + vec2(p.x, 0.)).rgb), l1 = lum(texture2D(tCol, uv - vec2(p.x, 0.)).rgb), l2 = lum(texture2D(tCol, uv + vec2(0., p.y)).rgb), l3 = lum(texture2D(tCol, uv - vec2(0., p.y)).rgb), m = l0 + l1 + l2 + l3 + 0.12;
          return vec2(o, max(n * 0.7, smoothstep(0.10, 0.34, (abs(l0 - l1) + abs(l2 - l3)) / m * 2.0) * 0.42 * thing));
        }
        void main() {
          vec2 uv = vUv, px = uv * uRes; float sc = uRes.y / 1080.0; vec3 col = texture2D(tCol, uv).rgb;
          vec4 id = texture2D(tId, uv); float who = own(id.w); bool wall = who > 899.5 && who < 990.5, sel = who > 990.5;
          // the hand that drew it was steady, not perfect
          vec2 wob = (vec2(vn(px / (46.0 * sc)), vn(px / (46.0 * sc) + 71.0)) - 0.5) * 2.4 * sc / uRes; vec2 e = edge(uv + wob, 1.15 * sc);
          // the sheet lies on the desk under the flat: every pixel looks down onto it
          float a = uRes.x / uRes.y; vec4 far = uPI * vec4(uv * 2.0 - 1.0, 1.0, 1.0); vec3 rd = normalize(far.xyz / far.w - uCam); float dn = min(rd.y, -0.02); vec2 pap = uCam.xz + rd.xz * ((-0.30 - uCam.y) / dn), suv = vec2((pap.x - uMap.x) / uMap.z + 0.5, 0.5 - (pap.y - uMap.y) / uMap.w); vec3 sheet = texture2D(tSheet, suv).rgb;
          vec2 at = uCam.xz + rd.xz * ((id.z - uCam.y) / dn);
          float chalk = 0.66 + 0.5 * vn(px / (1.6 * sc)) * vn(px / (7.0 * sc) + 9.0), ln = clamp(e.x + e.y * 0.8, 0.0, 1.0) * chalk;
          float hatch = wall ? smoothstep(0.32, 0.12, abs(fract((px.x + px.y) / (9.0 * sc) + wob.x * 120.0) - 0.5) - 0.18) * 0.55 + 0.12 : 0.0;
          float body = who > 2.5 && who < 899.5 ? 0.075 + 0.05 * clamp(id.z, 0.0, 1.5) : 0.0;
          vec3 ink = vec3(0.80, 0.88, 0.92), blue = mix(sheet, ink, clamp(max(ln * 0.92, max(hatch, body)), 0.0, 1.0));
          // real colour: where the ink has not reached yet, under the lens, and whatever you are holding
          float dc = distance(uv * vec2(a, 1.0), uC * vec2(a, 1.0)), front = uInk * 2.6 - 0.16 - dc + (vn(px / (60.0 * sc)) - 0.5) * 0.22 + (vn(px / (9.0 * sc)) - 0.5) * 0.05, k = smoothstep(0.0, 0.05, front);
          float dl = distance(uv * vec2(a, 1.0), uLens.xy * vec2(a, 1.0)) + (vn(px / (30.0 * sc) + uT * 0.25) - 0.5) * 0.030, L = (1.0 - smoothstep(uLens.z * 0.86, uLens.z, dl)) * step(0.001, id.w + 0.002 + step(0.5, who)); if (who < 0.5) L = 0.0;
          float rim = smoothstep(0.03, 0.0, front) * step(0.0, front) * step(uInk, 0.995);
          vec3 real = col;
          // once the camera is up, the whole flat stands on the desk like a model: paper under it, its shadow on the paper
          if (who < 0.5) { float sd = 0.0; for (int i = 0; i < 9; i++) { float t = (float(i) + 0.5) / 9.0, w = 0.05 + 0.5 * t; sd = max(sd, (1.0 - smoothstep(-w * 0.4, w, flat2(pap - vec2(0.95, 1.05) * t * uRise))) * (1.0 - 0.28 * t)); } sd = max(sd * 0.60, 0.72 * exp(-max(flat2(pap), 0.0) * 9.0)); real = mix(col, sheet * (1.0 - sd * vec3(0.92, 0.88, 0.80)), uDesk); blue = mix(blue, blue * (1.0 - 0.55 * sd), uDesk); }
          // a grid chalked on the floor while you measure
          if (uGrid > 0.0 && who > 0.5 && who < 2.5) { vec2 g = abs(fract(at / 0.5 + 0.5) - 0.5) * 0.5, wd = fwidth(at) * 0.75 + 0.0015; float gl = max(1.0 - smoothstep(wd.x * 0.6, wd.x * 1.6, g.x), 1.0 - smoothstep(wd.y * 0.6, wd.y * 1.6, g.y)) * uGrid * chalk; real = mix(real, vec3(0.95, 0.93, 0.84), gl * 0.55); blue = mix(blue, ink, gl * 0.5); }
          vec3 c = mix(real, blue, k * (1.0 - L)); c += rim * vec3(0.10, 0.16, 0.22);
          float ringL = smoothstep(0.006, 0.0, abs(dl - uLens.z * 0.93)) * step(0.01, uLens.z) * k; c = mix(c, ink, ringL * 0.35 * step(0.5, who));
          // the thing in your hand stands up off the paper: in colour, with its shadow
          float sh = 0.0; for (int i = 0; i < 6; i++) { vec2 o = vec2(-7.0, 9.0) * sc + vec2(cos(float(i) * 1.05), sin(float(i) * 1.05)) * 6.0 * sc; sh += step(990.5, own(texture2D(tId, uv + o / uRes).w)); }
          float line = 0.0; if (!sel) for (int i = 0; i < 8; i++) line = max(line, step(990.5, own(texture2D(tId, uv + vec2(cos(float(i) * 0.785), sin(float(i) * 0.785)) * 2.3 * sc / uRes).w)));
          if (sel) c = mix(col * 1.05, vec3(0.62, 0.05, 0.03), uBad * (0.35 + 0.15 * sin(uT * 14.0))); else c = mix(c * (1.0 - 0.075 * sh * (1.0 - uIso * (1.0 - k))), mix(vec3(1.0, 0.93, 0.76), vec3(1.0, 0.30, 0.20), uBad), line * 0.92);
          gl_FragColor = vec4(c, 1.0);
          #include <colorspace_fragment>
        }`,
      depthTest: false, depthWrite: false, toneMapped: false,
    });
  }
  get u() { return this.fullscreenMaterial.uniforms; }
  /** Every mesh learns whose it is: 0 building, 1.. furniture, 900 cut wall, 999 in the hand. */
  own(root, layout, caps) {
    const m = this.idm, self = this; let fl = 0; const num = (this.num ||= new Map()); this.meshes ||= [];
    root.traverse((o) => { if (!o.isMesh || o.userData.inked === self) return; o.userData.inked = self; const it = o.userData.decor; if (it && !num.has(it)) num.set(it, 3 + (num.size * 3) % 390); const base = o.userData.cap ? 900 : it ? num.get(it) : -1; let p = o, top = o; while (p && p !== root) { top = p; p = p.parent; }
      const id = base > 0 ? base : 400 + (top.id * 37) % 460, floor = /^(Floor_|Tatami|Balcony_Pavers|Kitchen_Mat)/.test(o.name); const old = o.onBeforeRender;
      const fid = floor ? 1 + (fl++ % 2) : 0; o.onBeforeRender = function (r, s, c, g, mat, gr) { if (mat !== m) return old.call(this, r, s, c, g, mat, gr); m.uniforms.uId.value = it && self.pick.has(it) ? 999 : fid || id; m.uniformsNeedUpdate = true; }; this.meshes.push([o, old]); });
  }
  release() { for (const [o, f] of this.meshes || []) { o.onBeforeRender = f; delete o.userData.inked; } this.rt.dispose(); this.idm.dispose(); this.fullscreenMaterial.dispose(); }
  setSize(w, h) { this.rt.setSize(w, h); this.u.uRes.value.set(w, h); this.dirty = true; }
  render(renderer, input, output) {
    if (this.dirty) { const s = this.s3, bg = s.background, om = s.overrideMaterial, au = renderer.shadowMap.autoUpdate, nu = renderer.shadowMap.needsUpdate, cc = renderer.getClearColor(new THREE.Color()), ca = renderer.getClearAlpha(); s.background = null; s.overrideMaterial = this.idm; renderer.shadowMap.needsUpdate = false; renderer.setRenderTarget(this.rt); renderer.setClearColor(0, 0); renderer.clear(); renderer.render(s, this.cam); s.background = bg; s.overrideMaterial = om; renderer.setClearColor(cc, ca); renderer.shadowMap.needsUpdate = nu; this.dirty = false; }
    this.u.uCam.value.setFromMatrixPosition(this.cam.matrixWorld); this.u.uPI.value.multiplyMatrices(this.cam.matrixWorld, this.cam.projectionMatrixInverse); this.u.tCol.value = input.texture; renderer.setRenderTarget(this.renderToScreen ? null : output); renderer.render(this.scene, this.camera);
  }
}

const TAU = Math.PI * 2, RAD = Math.PI / 180, TOP = Math.PI / 2, TILT = 35 * RAD, CORNERS = [35, 145, 215, 325].map((d) => d * RAD), BOX = [[-0.12, -0.3, -3.47], [8.42, 2.4, 0.27]];
const sm = THREE.MathUtils.smoothstep, lerp = THREE.MathUtils.lerp, damp = THREE.MathUtils.damp, yen = (n) => n.toLocaleString('en-US'), wrap = (a) => ((a % TAU) + TAU) % TAU, short = (a, b) => { const d = wrap(b - a); return d > Math.PI ? d - TAU : d; };

/** The flat as a model on the desk: turn it, tip it, come closer, rearrange it. Seen from straight above it is the paper plan.
 *  Resolves with where to go next: 'back' | 'shelf'. */
export async function openBlueprint(game, { from = null } = {}) {
  const { engine, input, audio, overlay: ov, rig, profile } = game, apt = game.apartment, cam = engine.camera, ui = document.getElementById('ui'), cursor = document.getElementById('cursor'), D = [], data = profile.data; data.papers ||= {};
  const L = await layoutOf(game), sheet = await new THREE.TextureLoader().loadAsync(url('desk')); sheet.colorSpace = THREE.SRGBColorSpace; sheet.anisotropy = 12; sheet.wrapS = sheet.wrapT = THREE.MirroredRepeatWrapping;
  input.enabled = false; rig.hold = true; ov.clearHints(); const off = (f) => D.push(f), on = (t, e, f, o) => { t.addEventListener(e, f, o); off(() => t.removeEventListener(e, f, o)); };

  // ---- open the building: no ceiling, and every wall can be lowered out of the way with everything that hangs on it
  const hidden = []; apt.root.traverse((o) => { if (o.name && HIDE.test(o.name) && o.visible) { o.visible = false; hidden.push(o); } }); off(() => hidden.forEach((o) => { o.visible = true; }));
  for (const o of apt.scene.children) if (o !== apt.root && !o.isLight && o.visible && (o.isMesh || o.isPoints || o.isGroup)) { o.visible = false; hidden.push(o); }
  const caps = new THREE.Group(), cm = new THREE.MeshBasicMaterial({ color: 0x9c8a6c }); apt.root.updateMatrixWorld(true);
  const W = {}; for (const k of ['N', 'S', 'E', 'W', 'P']) { const g = new THREE.Group(); g.name = 'side_' + k; W[k] = { k, g, open: 0, far: [], caps: [] }; }
  const side = (n, b) => { const cx = (b.min.x + b.max.x) / 2, cz = (b.min.z + b.max.z) / 2, m = n.match(/^(?:Wall|Balcony_Wall)_?([NSEWP])/); if (m) return m[1]; if (b.max.y < 0.08) return null;
    if (/^Partition|^Switch_Main|wall_clock/.test(n)) return 'P'; if (/^(KWin|RainGlass_K|Backsplash|Countertop_Upstand|Towel|PaperTowel|Gallery|Outlet_(Counter|Shelf)|Curtain_Kitchen|GasTap|WallShelf|DR_brass_pan)/.test(n)) return 'N'; if (/^(BWin|RainGlass_B|Curtain_Balcony)/.test(n)) return 'E'; if (/^(Door_|Entrance|Intercom|Switch_|Outlet_Bed|Peg_|DR_fishermans|DR_wooden_broom|Shokki_(Crown|Glass|Upper))/.test(n)) return 'S';
    if (cx < 0.07 && b.max.x < 0.16) return 'W'; if (b.min.y > 1.0 && cz < -2.95 && !(cx > 2.35 && cx < 3.4)) return 'N'; if (b.min.y > 1.0 && cz > -0.1 && cx < 2.2) return 'S'; return null; };
  const ink = new InkPass(apt.scene, cam, sheet), moved = [];
  for (const [n, o] of L.all) if (/^Wall_/.test(n) || /^Balcony_(Wall|Parapet)/.test(n)) { const b = new THREE.Box3().setFromObject(o, true), above = b.min.y > 0.2; if (b.max.y < 1.5 && !/Parapet/.test(n)) continue; const m = new THREE.Mesh(new THREE.PlaneGeometry(b.max.x - b.min.x, b.max.z - b.min.z).rotateX(-Math.PI / 2), cm), k = side(n, b); m.position.set((b.min.x + b.max.x) / 2, Math.min(b.max.y + 0.002, CUT - 0.004), (b.min.z + b.max.z) / 2); m.userData.cap = true; Object.assign(m.userData, { above, cut: m.position.y, full: b.max.y + 0.003 }); if (k && !/Parapet/.test(n)) W[k].caps.push(m); caps.add(m); }
  apt.root.add(caps); ink.own(apt.root, L, caps); engine.composer.addPass(ink); engine.resize(); off(() => { engine.composer.removePass(ink); ink.release(); sheet.dispose(); engine.resize(); });
  { const tops = [], walk = (o) => { for (const c of o.children) { if (c.userData.decor || c === caps) continue; if (c.isMesh || (c.name && c.children.length && !/^(Scene|AuxScene)?$/.test(c.name) && c.parent !== apt.root)) tops.push(c); else walk(c); } }; walk(apt.root); const b = new THREE.Box3();
    for (const o of tops) { b.setFromObject(o, true); if (b.isEmpty()) continue; const k = side(o.name, b); if (!k) continue; moved.push([o, o.parent, W[k], b.min.y > 0.25]); } }
  for (const w of Object.values(W)) { apt.root.add(w.g); w.g.updateMatrixWorld(true); } for (const [o, , w, high] of moved) { w.g.attach(o); if (high) w.far.push([o, o.visible]); } for (const w of Object.values(W)) for (const c of w.caps) w.g.attach(c);
  apt.root.traverse((o) => { const m = o.material; if (m?.name === 'Concrete' && m.map) { m.map = null; m.color.set(0xb9ab93); m.roughness = 1; m.needsUpdate = true; } });        // the balcony: sun-bleached render, not wet stone
  const hang = (it) => { const p = it.kind === 'wall' && !it.away && it.side ? W[it.side].g : apt.root; if (it.root.parent !== p) { p.add(it.root); } }; for (const it of L.items.values()) hang(it);
  off(() => { for (const w of Object.values(W)) { w.g.scale.y = 1; w.g.updateMatrixWorld(true); w.far.forEach(([o, v]) => { o.visible = v; }); w.caps.forEach((c) => c.removeFromParent()); } for (const it of L.items.values()) if (it.kind === 'wall') apt.root.add(it.root); for (const [o, p] of moved) p.attach(o); for (const w of Object.values(W)) apt.root.remove(w.g); apt.root.remove(caps); apt.root.scale.y = 1; cm.dispose(); });
  const dof = engine.dof.bokehScale, aoR = { ...engine.ao.configuration }; engine.shafts.set([], 0); off(() => engine.shafts.set(...(apt.scene.userData.shafts || [[], 0])));
  const env = apt.scene.environmentIntensity; apt.scene.environmentIntensity = env * 1.85; off(() => { apt.scene.environmentIntensity = env; });

  // ---- the camera: a direction around the model, a tilt, a distance, and a point on the floor
  const A = { p: rig.pos.clone(), q: cam.quaternion.clone(), f: rig.fov }, B = { p: new V3(), q: new THREE.Quaternion(), f: 18, near: 1 }, V = { az: 0, el: TOP, zoom: 1, x: 0, z: 0, room: 0, rise: 1, up: 1 }, T = { ...V }; let at = 0, target = 1, D0 = 30, unit = 0.01;
  const eu = new THREE.Euler(0, 0, 0, 'YXZ'), dir = new V3(), right = new V3(), up = new V3(), look = new V3(), v = new V3();
  const frame = () => {
    const t = sm((TOP - V.el) / (TOP - TILT), 0, 1), a = innerWidth / innerHeight, ca = Math.cos(V.az), sa = Math.sin(V.az), ce = Math.cos(V.el), se = Math.sin(V.el); dir.set(ce * sa, se, ce * ca); right.set(ca, 0, -sa); up.set(-se * sa, ce, -se * ca);
    let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9; const h0 = lerp(0, 1.9, t); for (const x of [BOX[0][0], BOX[1][0]]) for (const y of [-0.3, h0]) for (const z of [BOX[0][2], BOX[1][2]]) { v.set(x, y, z); const p = v.dot(right), q = v.dot(up); x0 = Math.min(x0, p); x1 = Math.max(x1, p); y0 = Math.min(y0, q); y1 = Math.max(y1, q); }
    const w = Math.max((x1 - x0) / lerp(0.735, 0.90, t), (y1 - y0) / lerp(lerp(0.60, 0.70, V.room), lerp(0.735, 0.80, V.room), t) * a) / V.zoom, h = w / a; B.f = lerp(12, 11, t); const dist = h / 2 / Math.tan(B.f / 2 * RAD); unit = w / innerWidth; D0 = dist;
    look.copy(right).multiplyScalar((x0 + x1) / 2 + w * 0.045 * (1 - t)).addScaledVector(up, (y0 + y1) / 2 - h * lerp(lerp(0.055, 0.012, V.room), lerp(0.068, 0.018, V.room), t)); const r = look.dot(dir); look.addScaledVector(dir, -r); // on the plane through the origin, then down to the floor
    { const k = look.y / Math.max(0.2, dir.y); look.addScaledVector(dir, -k); } look.x += V.x; look.z += V.z;
    B.p.copy(look).addScaledVector(dir, dist); eu.set(-V.el, V.az, 0); B.q.setFromEuler(eu); const s = sm(V.el, 84 * RAD, 89.4 * RAD); B.near = lerp(Math.max(0.05, dist - 11), B.p.y - CUT, s); };
  const pose = () => { frame(); const e = ease(clamp(at, 0, 1)); cam.position.lerpVectors(A.p, B.p, e); if (at < 1) cam.position.y = lerp(A.p.y, B.p.y, ease(clamp(at * 1.05, 0, 1)) ** 1.25); cam.quaternion.slerpQuaternions(A.q, B.q, ease(clamp(at * 1.35, 0, 1))); cam.fov = lerp(A.f, B.f, e); cam.near = Math.max(0.02, B.near * clamp((at - 0.55) / 0.4, 0, 1)); cam.far = 160; cam.updateProjectionMatrix(); cam.updateMatrixWorld(); };
  off(() => { cam.near = 0.02; cam.far = 80; cam.updateProjectionMatrix(); rig.hold = false; });
  const isTop = () => V.el > 88 * RAD, lowered = (k) => { if (V.el > 88.5 * RAD || !target) return false; const c = Math.cos(V.az), s = Math.sin(V.az); return k === 'P' || (k === 'N' ? c < -0.06 : k === 'S' ? c > 0.06 : k === 'E' ? s > 0.06 : s < -0.06); };

  // ---- the desk: buttons, turntable, drawer
  const root = el('plan off', ui); root.innerHTML = `<button class="backbtn" aria-label="Back"></button>
    <div class="tools"><button class="chipb undo" aria-label="Undo" data-say="undo"><i></i></button><button class="chipb redo" aria-label="Redo" data-say="redo"><i></i></button><button class="chipb eye" aria-label="Blueprint or colour" data-say="ink"><i></i></button><button class="chipb grid" aria-label="Grid" data-say="grid"><i></i></button></div>
    <div class="ways"><button class="ice" data-go="shelf"><span class="lbl">Tool shelf</span></button></div>
    <svg class="dims"></svg>
    <div class="turner"><button class="chipb tl" aria-label="Turn left" data-say="‹ turn"><i></i></button><div class="compass"><svg viewBox="-60 -60 120 120"><g><path d="M-42 -17H34V17H-42V-17M-8 -17V-7M-8 7V17M34 -17H44V17H34M-42 6H-32V17"/><path class="n" d="M0 -48L5 -37H-5Z"/></g></svg></div><button class="chipb tr" aria-label="Turn right" data-say="turn ›"><i></i></button><button class="chipb flat" aria-label="From above" data-say="from above"><i></i></button></div>
    <div class="ring off"><button class="chipb turnl" aria-label="Turn left" data-say="‹ turn"><i></i></button><button class="chipb turnr" aria-label="Turn right" data-say="turn ›"><i></i></button><button class="chipb dyeb" aria-label="Colour" data-say="paint"><i></i></button><button class="chipb copy" aria-label="Another one" data-say="another"><i></i><b></b></button><button class="chipb away" aria-label="Put away" data-say="put away"><i></i></button><div class="pots off"></div></div>
    <div class="tip tag off"></div>
    <div class="drawer"><div class="tabs"><button class="tab on" data-t="store">In the drawer</button><button class="tab" data-t="floor">Furniture</button><button class="tab" data-t="small">Small things</button><button class="tab" data-t="wall">Walls</button><button class="tab" data-t="wood">Floors</button></div><div class="zone off"><button data-z="3">Whole flat</button><button data-z="1">Kitchen</button><button data-z="2">Living room</button></div><button class="nudge l" aria-label="Back"></button><div class="row"></div><button class="nudge r" aria-label="More"></button></div>`;
  ov._ui(root); const q = (s) => root.querySelector(s), row = q('.row'), dims = q('.dims'), tip = q('.tip'), drawer = q('.drawer'), ring = q('.ring'), pots = q('.pots'), needle = q('.compass g'); const worldUi = document.getElementById('world-ui'); worldUi.style.visibility = 'hidden'; off(() => { worldUi.style.visibility = ''; }); ov.hideSteps(true); ov.showYen(data.yen); ov.purse.classList.add('solo'); off(() => ov.purse.classList.remove('solo'));

  const ray = new THREE.Raycaster(), ndc = new THREE.Vector2(), hitP = new V3(), pl = new THREE.Plane(new V3(0, 1, 0), 0), mouse = { x: innerWidth / 2, y: innerHeight / 2 };
  const aim = (x, y) => { ndc.set(x / innerWidth * 2 - 1, 1 - y / innerHeight * 2); ray.setFromCamera(ndc, cam); ray.near = cam.near * 0.98; ray.far = 200; }, ground = (y = 0) => { pl.constant = -y; return ray.ray.intersectPlane(pl, hitP) ? hitP.clone() : null; };
  const seen = (o) => { while (o) { if (!o.visible) return false; o = o.parent; } return true; };
  const pickAt = (x, y) => { aim(x, y); let best = null; for (const it of L.items.values()) { if (it.away || it === held || (it.side && it.kind === 'wall' && W[it.side].open > 0.5)) continue; const h = ray.intersectObject(it.root, true)[0]; if (h && (!best || h.distance < best.d - (it.kind === 'small' ? 0.02 : 0))) best = { it, d: h.distance }; } return best?.it || null; };
  const surfaces = [], solid = (r) => r.traverse((o) => { if (o.isMesh && !o.userData.cap && !HIDE.test(o.name)) surfaces.push(o); }); solid(apt.root);
  const down = new THREE.Raycaster(), topAt = (x, z, skip) => { down.set(new V3(x, 1.62, z), new V3(0, -1, 0)); down.far = 4; down.camera = cam; for (const h of down.intersectObjects(surfaces, false)) { const d = h.object.userData.decor; if ((d && skip.has(d)) || !seen(h.object)) continue; return { y: h.point.y, it: d || null, up: h.face ? h.face.normal.clone().transformDirection(h.object.matrixWorld).y : 1 }; } return null; };
  /** the shelf, table or floor under the pointer, as the eye sees it */
  const under = (skip) => { ray.camera = cam; for (const h of ray.intersectObjects(surfaces, false)) { const d = h.object.userData.decor; if ((d && skip.has(d)) || !seen(h.object)) continue; if (h.face && h.face.normal.clone().transformDirection(h.object.matrixWorld).y > 0.75) return h.point; } return ground(0); };
  /** may this hang here? the wall must be bare behind every corner */
  const back = new THREE.Raycaster(), whyWall = (it, k, u, y) => {
    const s = SIDES[k], o = new V3(), n = s.ax === 'z' ? new V3(0, 0, s.at === 0 ? 1 : -1) : new V3(s.at === 0 ? -1 : 1, 0, 0), hx = it.hx * 0.96, hy = it.h * 0.96; if (y - hy < 0.05 || y + hy > 2.34) return 'Off the wall';
    for (const o of L.items.values()) if (o !== it && o.kind === 'wall' && !o.away && o.side === k && Math.abs((s.ax === 'z' ? o.x : o.z) - u) < it.hx + o.hx - 0.01 && Math.abs(o.y - y) < it.h + o.h - 0.01) return 'Something hangs there';
    for (const [a, b] of [[0, 0], [1, 1], [1, -1], [-1, -1], [-1, 1], [1, 0], [-1, 0], [0, 1], [0, -1], [0.5, 1], [-0.5, 1], [0.5, -1], [-0.5, -1]]) { const p = u + a * hx, d = (it.dep || 0.05) + 0.03; if (p < s.lo || p > s.hi) return 'Off the wall'; if (s.ax === 'z') o.set(p, y + b * hy, s.at - n.z * d); else o.set(s.at - n.x * d, y + b * hy, p); back.set(o, n); back.far = d + 0.05; back.camera = cam; const h = back.intersectObjects(surfaces, false).find((t) => t.object.userData.decor !== it && seen(t.object)); if (!h) return 'No wall there'; if (!/^Wall_/.test(h.object.name)) return 'Something hangs there'; }
    return null; };

  let held = null, hover = null, sel = null, tab = 'store', zone = 3, bad = null, lens = 0, busy = true, real = 0, peek = 0, lift = 0, done = null, last = 0, trial = null, shutUp = 0;
  const say = (t, x, y, ms = 0) => { tip.innerHTML = t; tip.classList.toggle('off', !t); clearTimeout(shutUp); if (t) { const w = tip.offsetWidth; tip.style.transform = `translate(${clamp(x - w / 2, 8, innerWidth - w - 8)}px, ${Math.max(8, y)}px)`; if (ms) shutUp = setTimeout(() => !held && say(''), ms); } };
  const icon = (it) => url('i_d_' + (it.bought || it.def.id)), owned = (r) => !r[5] || data.papers[r[0]];
  const swatch = (r, kind) => { const [id, n, jp, c, p] = r, z = kind === 'wall' ? [L.finish.wall, L.finish.wall2] : [L.finish.wood, L.finish.wood2], is = zone === 1 ? z[0] === id : zone === 2 ? z[1] === id : z[0] === id && z[1] === id, pic = id === 'tatami' ? 'fl_tatami_d' : kind === 'wall' ? p && 'paper_' + id : p?.tex && `fl_${p.tex}_d`;
    return `<button class="swatch ${kind} ${is ? 'on' : ''} ${pic ? 'pic' : ''}" data-c="${id}" style="--c:#${new THREE.Color(c).getHexString()}${pic ? `;--p:url(/assets/decor/${pic}.webp)` : ''}"><i></i>${owned(r) ? '' : `<b>${is && trial?.id === id ? 'Keep it · ' : ''}¥${yen(r[5])}</b>`}<span>${n}<small>${jp}</small></span></button>`; };
  const goods = () => (tab === 'floor' || tab === 'small' ? CATALOG.filter((d) => d.price && (tab === 'floor' ? d.kind === 'floor' || d.kind === 'rug' : d.kind === 'small' || d.kind === 'wall')).sort((a, b) => a.price - b.price) : null);
  const fill = (keep) => {
    const x = row.scrollLeft; q('.zone').classList.toggle('off', tab !== 'wall' && tab !== 'wood'); root.querySelectorAll('.zone button').forEach((b) => b.classList.toggle('on', +b.dataset.z === zone));
    row.innerHTML = tab === 'store' ? [...L.items.values()].filter((i) => i.away).map((i) => `<button class="thing" data-u="${i.uid}" aria-label="${i.def.name}"><i style="background-image:url(${icon(i)})"></i></button>`).join('') || `<p class="empty">Drag furniture in here to put it away.</p>`
      : goods() ? goods().map((d) => `<button class="thing" data-g="${d.id}" aria-label="${d.name}"><b>¥${yen(d.price)}</b></button>`).join('')
      : (tab === 'wall' ? WALLS : zone === 2 ? [TATAMI, ...WOODS] : WOODS).map((r) => swatch(r, tab)).join('');
    slim(); if (keep) row.scrollLeft = x; drawer.classList.toggle('long', row.scrollWidth > row.clientWidth + 4); q('.undo').classList.toggle('dull', !L.past.length); q('.redo').classList.toggle('dull', !L.future.length); ov._ui(row);
  };
  const slim = () => { const s = tab === 'store' && !held && ![...L.items.values()].some((i) => i.away); drawer.classList.toggle('slim', s); T.room = s ? 1 : 0; };
  const setPick = () => { ink.pick.clear(); const t = held || hover || sel; for (const i of new Set([t, sel])) if (i) { ink.pick.add(i); if (i === held) L.riders(i).forEach((k) => ink.pick.add(k)); } ink.dirty = true; };
  const inkOn = () => (real ? 0 : 1) ^ peek;

  const drawDims = () => {
    const it = held || sel; if (!it || it.kind === 'wall' || it.kind === 'small') { dims.innerHTML = ''; return; } const P = (x, z) => ov.project(v.set(x, it.y + 0.004, z)), Q = L.quad(it), c = Q.map((p) => P(...p)); let s = `<path class="foot ${bad ? 'bad' : ''}" d="M${c.map((p) => `${p.x} ${p.y}`).join('L')}Z"/>`; const f = held && L.floorAt(it.x, it.z);
    if (f) { const xs = Q.map((p) => p[0]), zs = Q.map((p) => p[1]), x0 = Math.min(...xs), x1 = Math.max(...xs), z0 = Math.min(...zs), z1 = Math.max(...zs);
      const line = (a, b, d) => { if (d < 0.03) return; const p = P(...a), r = P(...b), l = Math.hypot(r.x - p.x, r.y - p.y) || 1, nx = -(r.y - p.y) / l, ny = (r.x - p.x) / l, g = ny > 0 ? -1 : 1; for (const e of [p, r]) s += `<path d="M${e.x - nx * 6} ${e.y - ny * 6}L${e.x + nx * 6} ${e.y + ny * 6}"/>`; s += `<path d="M${p.x} ${p.y}L${r.x} ${r.y}" class="d"/>`; if (l > 26) s += `<text x="${(p.x + r.x) / 2 + nx * 15 * g}" y="${(p.y + r.y) / 2 + ny * 15 * g + 6}" text-anchor="middle">${Math.round(d * 100)}</text>`; };
      line([f[0], it.z], [x0, it.z], x0 - f[0]); line([x1, it.z], [f[2], it.z], f[2] - x1); line([it.x, f[1]], [it.x, z0], z0 - f[1]); line([it.x, z1], [it.x, f[3]], f[3] - z1); } dims.innerHTML = s;
  };

  // ---- hands
  let grab = null; const step1 = () => (data.planGrid ? 0.1 : 0), onGrid = (n) => { const s = step1(); return s ? Math.round(n / s) * s : n; };
  const take = (it, x, y, fresh = false) => { L.mark(); held = it; hover = null; if (sel !== it) choose(null); grab = { x: it.x, y: it.y, z: it.z, r: it.r, away: it.away, sup: it.sup, side: it.side, fresh, ox: 0, oz: 0, moved: fresh }; aim(x, y); const g = it.kind === 'floor' || it.kind === 'rug' ? ground(it.y) : null; if (g && !fresh) { grab.ox = it.x - g.x; grab.oz = it.z - g.z; } if (fresh) { it.away = false; it.sup = null; } audio.play('wood_tap', { vol: 0.25, rate: 0.9 }); cursor.classList.add('grab'); ring.classList.add('off'); if (it.kind === 'wall' && isTop()) tilt(false); drawer.classList.remove('slim'); setPick(); };
  const follow = (x, y) => {
    const it = held; aim(x, y); bad = null; const over = y > innerHeight - drawer.offsetHeight * (ov.k || 1) * 0.92;
    if (it.kind === 'wall') {
      let best = null; for (const [k, s] of Object.entries(SIDES)) { if (W[k].open > 0.3 || lowered(k)) continue; if (s.ax === 'z') pl.normal.set(0, 0, 1); else pl.normal.set(1, 0, 0); pl.constant = -s.at; const p = ray.ray.intersectPlane(pl, hitP); if (!p) continue; const u = s.ax === 'z' ? p.x : p.z, m = Math.max(0, s.lo - u, u - s.hi, p.y - 2.4, -p.y); if (!best || m < best.m - 1e-4) best = { k, s, m, u, y: p.y }; } pl.normal.set(0, 1, 0);
      if (best) { const { k, s } = best, u = clamp(onGrid(best.u), s.lo + it.hx + 0.01, s.hi - it.hx - 0.01), h = clamp(onGrid(best.y), it.h + 0.1, 2.33 - it.h); it.side = k; hang(it); L.put(it, s.ax === 'z' ? u : s.at + (s.at ? -0.002 : 0.002), h, s.ax === 'z' ? s.at + (s.at ? 0.002 : -0.002) : u, s.r); if (s.ax === 'z') it.root.position.z = s.at + (s.at === 0 ? -0.002 : 0.002); it.root.updateMatrixWorld(true); bad = whyWall(it, k, u, h); }
    } else if (it.kind === 'small') {
      const skip = new Set([it]), p = under(skip); if (!p) return; const nx = p.x, nz = p.z, t = topAt(nx, nz, skip), k = 0.62; let ny = it.y; if (!t) bad = 'Not inside the flat'; else { ny = t.y; it.sup = t.it && t.it.kind !== 'small' ? t.it.uid : t.it?.sup || null; for (const [a, b] of L.quad(it, nx, nz, it.r, -Math.min(it.hx, it.hz) * (1 - k))) { const c = topAt(a, b, skip); if (!c || Math.abs(c.y - ny) > 0.035) { bad = 'It would fall'; break; } } if (Math.abs(t.y) < 0.02) it.sup = null; for (const o of L.items.values()) if (!bad && o !== it && o.kind === 'small' && !o.away && Math.abs(o.y - ny) < 0.1 && Math.hypot(o.x - nx, o.z - nz) < (Math.min(o.hx, o.hz) + Math.min(it.hx, it.hz)) * 0.9) bad = 'Something stands there'; } L.move(it, nx, ny, nz, it.r);
    } else { const g = ground(it.y); if (!g) return; let nx = onGrid(g.x + grab.ox), nz = onGrid(g.z + grab.oz); const h = L.hold(it, nx, nz, it.r); [nx, nz] = L.snap(it, h.x, h.z, it.r); bad = L.why(it, nx, nz, it.r, h.y); if (bad) { const n = L.near(it, h.x, h.z, it.r, 0.14); if (n) { nx = n.x; nz = n.z; bad = null; } } L.move(it, nx, h.y, nz, it.r); }
    wake(0.4); ink.dirty = true; drawDims(); drawer.classList.toggle('open', over); grab.over = over; ink.u.uBad.value = bad && !over ? 1 : 0; say(over ? 'Put away' : bad || '', x, y - 74);
  };
  const turn = (d) => {
    if (held) { if (held.kind === 'wall') return; L.move(held, held.x, held.y, held.z, held.r + d); audio.play('wood_tap', { vol: 0.14, rate: 1.5 }); follow(mouse.x, mouse.y); return; }
    const it = sel || hover; if (!it || it.kind === 'wall') return; L.mark(); const r = it.r + d; let p = { x: it.x, z: it.z, y: it.y }, w = null; if (it.kind !== 'small') { p = L.near(it, it.x, it.z, r, 0.4); if (!p) w = 'No room to turn'; } if (w) { L.past.pop(); say(w, mouse.x, mouse.y - 74, 900); audio.play('wood_tap', { vol: 0.2, rate: 0.6 }); return; }
    it._spin = (it._spin || 0) + d; L.move(it, p.x, p.y, p.z, r); L.keep(); ink.dirty = true; wake(0.8); audio.play('wood_tap', { vol: 0.2, rate: 1.3 }); fill(true); drawDims(); };
  const drop = () => {
    const it = held, g = grab; held = grab = null; cursor.classList.remove('grab'); drawer.classList.remove('open'); say(''); ink.u.uBad.value = 0;
    if (!g.over && bad && it.kind !== 'wall' && it.kind !== 'small') { const n = L.near(it, it.x, it.z, it.r, 0.6); if (n) { L.move(it, n.x, n.y, n.z, it.r); bad = null; } }          // it finds the free spot next to it by itself
    if (!g.over && bad === 'Something stands there') { const n = spot(it, it.x, it.z, it.y, it.r); if (n) { L.move(it, n.x, n.y, n.z, it.r); bad = null; } }
    if (g.over || (bad && g.fresh)) { stow(it); if (g.fresh) L.past.pop(); }
    else if (bad) { it.side = g.side; hang(it); L.move(it, g.x, g.y, g.z, g.r); it.sup = g.sup; L.past.pop(); audio.play('wood_tap', { vol: 0.3, rate: 0.6 }); choose(it); }
    else if (!g.moved) L.past.pop(); else { audio.play(it.kind === 'wall' ? 'wood_tap' : 'plate_set', { vol: 0.34, rate: it.kind === 'small' ? 1.25 : 0.72 }); puff(it); choose(it); }
    bad = null; L.keep(); hover = null; setPick(); fill(true); drawDims(); wake(0.8);
  };
  const stow = (it) => { if (it.def.id === 'box') { L.put(it, ...(grab && held === it ? [grab.x, grab.y, grab.z, grab.r] : [])); audio.play('wood_tap', { vol: 0.35, rate: 0.55 }); say('It holds on to the floor', innerWidth / 2, innerHeight * 0.2, 1800); return; } for (const k of L.riders(it)) { k.away = true; k.sup = null; L.put(k); } it.away = true; it.sup = null; L.put(it); if (sel === it) choose(null); audio.play('paper_bag', { vol: 0.25 }); };
  const choose = (it) => { if (sel === it) return; sel = it; pots.classList.add('off'); ring.classList.toggle('off', !it); if (it) { q('.copy').style.display = it.bought ? '' : 'none'; q('.copy b').textContent = it.bought ? '¥' + yen(it.def.price) : ''; q('.dyeb').style.display = it.def.dye === false || /plant|palm|calathea|periwinkle|tea|mantel|alarm|boombox/.test(it.def.id) ? 'none' : ''; root.querySelectorAll('.turnl, .turnr').forEach((b) => { b.style.display = it.kind === 'wall' ? 'none' : ''; });
      const c = [...ring.children].filter((b) => b.classList.contains('chipb') && b.style.display !== 'none'); const w = c.map((b) => b.offsetWidth), all = w.reduce((a, b) => a + b, 26 * (c.length - 1)); let X = -all / 2; c.forEach((b, i) => { b.style.translate = `${X}px -34px`; X += w[i] + 26; b.style.animationDelay = i * 0.03 + 's'; }); ring.classList.remove('pop'); void ring.offsetWidth; ring.classList.add('pop'); } setPick(); drawDims(); };
  /** the nearest clear patch of the same table top */
  const spot = (n, x0, z0, y, r, d0 = 0.02) => { const skip = new Set([n]), big = Math.min(n.hx, n.hz); for (let k = 0; k < 60; k++) { const a = k * 2.4, d = d0 + k * 0.0075, x = x0 + Math.cos(a) * d, z = z0 + Math.sin(a) * d; if (![[x, z], ...L.quad(n, x, z, r, -big * 0.38)].every(([p, q]) => { const t = topAt(p, q, skip); return t && Math.abs(t.y - y) < 0.03; })) continue; let hit = false; for (const o of L.items.values()) if (o !== n && o.kind === 'small' && !o.away && Math.abs(o.y - y) < 0.1 && Math.hypot(o.x - x, o.z - z) < (Math.min(o.hx, o.hz) + big) * 0.9) { hit = true; break; } if (!hit) return { x, y, z }; } return null; };
  const copy = async () => { const it = sel; if (!it?.bought || busy) return; const p = it.def.price; if (data.yen < p) { audio.play('wood_tap', { vol: 0.35, rate: 0.55 }); say(`¥${yen(p - data.yen)} short`, mouse.x, mouse.y - 74, 1400); return; }
    busy = true; L.mark(); const n = await L.give(it.bought); data.yen -= p; ov.showYen(data.yen); audio.play('timer_bell', { vol: 0.22, rate: 1.6 }); profile.stat('bought'); profile.store(); ink.own(n.root, L); solid(n.root); if (it.dye) L.dye(n, it.dye); n.away = false; let ok = null;
    if (it.kind === 'wall') { n.side = it.side; hang(n); const s = SIDES[it.side], u0 = s.ax === 'z' ? it.x : it.z; for (let k = 1; k < 24 && !ok; k++) for (const g of [1, -1]) { const u = u0 + g * (it.hx * 2 + 0.03 + (k - 1) * 0.1); if (!whyWall(n, it.side, u, it.y)) { ok = { x: s.ax === 'z' ? u : it.x, y: it.y, z: s.ax === 'z' ? it.z : u }; break; } } }
    else if (it.kind === 'small') { ok = spot(n, it.x, it.z, it.y, it.r, Math.max(it.hx, it.hz) * 1.6); n.sup = ok ? it.sup : null; }
    else ok = L.near(n, it.x + it.hx * 2.1, it.z, it.r, 1.6); if (ok) { L.put(n, ok.x, ok.y, ok.z, it.r); puff(n); choose(n); } else { n.away = true; L.put(n); say('No room beside it. It is in the drawer.', innerWidth / 2, innerHeight * 0.2, 2200); } L.keep(); fill(true); setPick(); wake(1); busy = false; };
  /** dust knocked out of the floor where it lands, drawn as chalk */
  const puff = (it) => { const pts = it.kind === 'wall' ? [] : L.quad(it); for (const [x, z] of pts) for (let i = 0; i < 3; i++) { const p = ov.project(new V3(x, it.y, z)), e = el('chalk', root), a = Math.random() * 6.28, d = 12 + Math.random() * 26; e.animate([{ transform: `translate(${p.x}px,${p.y}px) scale(.4)`, opacity: 0.8 }, { transform: `translate(${p.x + Math.cos(a) * d}px,${p.y + Math.sin(a) * d}px) scale(1.4)`, opacity: 0 }], { duration: 420 + Math.random() * 260, easing: 'cubic-bezier(.1,.7,.3,1)' }).onfinish = () => e.remove(); } };

  // ---- walking round the model
  const corner = (d) => { if (busy && !game.plan) return; const top = T.el > 88 * RAD, list = top ? [0, 90, 180, 270].map((a) => a * RAD) : CORNERS, now = wrap(T.az); let best = null; for (const c of list) { const g = d > 0 ? wrap(c - now) : wrap(now - c); if (g > 0.05 && g < TAU - 0.05 && (!best || g < best.g)) best = { g }; } T.az += (best ? best.g : 0) * d; audio.play('knob', { vol: 0.24 }); };
  const tilt = (top) => { T.el = top ? TOP : TILT; if (top) { T.az = Math.round(T.az / TOP) * TOP; if (T.zoom <= 1.02) T.x = T.z = 0; real = 0; choose(null); } else { const now = wrap(T.az); let b = CORNERS[0]; for (const c of CORNERS) if (Math.abs(short(now, c)) < Math.abs(short(now, b))) b = c; T.az += short(now, b); real = 1; } q('.flat').classList.toggle('iso', top); root.classList.toggle('above', top); q('.eye').classList.toggle('on', !inkOn()); audio.play('page_turn', { vol: 0.18, rate: top ? 1.2 : 0.95 }); };
  const zoomAt = (k, x, y) => { const z0 = T.zoom, z1 = clamp(z0 * k, 0.8, 4.2); if (z1 === z0) return; aim(x, y); const g = ground(0); T.zoom = z1; if (g) { const f = 1 - z0 / z1, cx = look.x, cz = look.z; T.x = clamp(T.x + (g.x - cx) * f, -4.6, 4.6); T.z = clamp(T.z + (g.z - cz) * f, -2.4, 2.4); } if (z1 <= 1) { T.x *= 0.5; T.z *= 0.5; } };
  let drag = null, press = null;
  on(window, 'pointermove', (e) => { const dx = e.clientX - mouse.x, dy = e.clientY - mouse.y; mouse.seen = true; mouse.x = e.clientX; mouse.y = e.clientY; cursor.style.transform = `translate(${e.clientX}px, ${e.clientY}px)`; if (busy) return;
    if (press && Math.hypot(e.clientX - press.x, e.clientY - press.y) > 5) { const p = press; press = null; if (p.it) { take(p.it, p.x, p.y); grab.moved = true; } else { drag = p.pan ? 'pan' : 'orbit'; cursor.classList.add('grab'); say(''); } }
    if (held) { follow(e.clientX, e.clientY); return; }
    if (drag === 'orbit') { T.az -= dx * 0.0062; T.el = clamp(T.el + dy * 0.0046, 20 * RAD, TOP); V.az = lerp(V.az, T.az, 0.5); return; }
    if (drag === 'pan') { const s = 1 / Math.max(0.3, Math.sin(V.el)); T.x = clamp(T.x - (right.x * dx - (-Math.sin(V.az)) * dy * s) * unit, -4.6, 4.6); T.z = clamp(T.z - (right.z * dx - (-Math.cos(V.az)) * dy * s) * unit, -2.4, 2.4); V.x = lerp(V.x, T.x, 0.6); V.z = lerp(V.z, T.z, 0.6); return; }
    if (e.target.closest?.('.plan button, .drawer, .turner')) { if (hover) { hover = null; setPick(); say(''); } return; } const h = pickAt(e.clientX, e.clientY); if (h !== hover) { hover = h; setPick(); cursor.classList.toggle('hover', !!h); if (h) audio.play('wood_tap', { vol: 0.05, rate: 2.2 }); } if (h && h !== sel) say(`${h.def.name}<small>${h.def.jp}</small>`, e.clientX, e.clientY - 82); else say(''); });
  on(engine.renderer.domElement, 'pointerdown', (e) => { if (busy) return; if (e.button === 2 && held) { turn(Math.PI / 4); return; } if (held) return; const it = e.button === 0 && !e.shiftKey ? pickAt(e.clientX, e.clientY) : null; press = { it, x: e.clientX, y: e.clientY, pan: e.button !== 0 || e.shiftKey || isTop() }; });
  on(window, 'pointerup', (e) => { if (held && e.button === 0) { drop(); return; } if (press) { if (press.it) { audio.play('wood_tap', { vol: 0.16, rate: 1.6 }); choose(press.it === sel ? null : press.it); say(''); } else if (!e.target.closest?.('.plan button')) choose(null); } if (drag === 'orbit' && T.el > 76 * RAD) tilt(true); else if (drag === 'orbit') q('.flat').classList.remove('iso'); press = drag = null; cursor.classList.remove('grab'); });
  on(window, 'wheel', (e) => { if (busy) return; if (e.target.closest?.('.drawer')) { row.scrollBy({ left: Math.sign(e.deltaY) * 220, behavior: 'smooth' }); return; } if (held) turn(Math.sign(e.deltaY) * (data.planGrid ? Math.PI / 4 : Math.PI / 12)); else zoomAt(Math.exp(-clamp(e.deltaY, -160, 160) * 0.0016), e.clientX, e.clientY); }, { passive: true });
  // ordering: one click, and it is in the drawer
  on(row, 'click', async (e) => {
    const b = e.target.closest('.thing[data-g]'); if (!b || busy || b.dataset.wait) return; const g = CATALOG.find((d) => d.id === b.dataset.g), p = b.getBoundingClientRect(), x = p.x + p.width / 2;
    if (data.yen < g.price) { audio.play('wood_tap', { vol: 0.35, rate: 0.55 }); return say(`¥${yen(g.price - data.yen)} short`, x, p.y - 34, 1600); }
    b.dataset.wait = 1; data.yen -= g.price; ov.showYen(data.yen); audio.play('timer_bell', { vol: 0.28, rate: 1.5 }); audio.play('paper_bag', { vol: 0.3 }); await L.give(g.id); await L.keep(); profile.stat('bought'); await profile.store();
    delete b.dataset.wait; tab = 'store'; root.querySelectorAll('.tab').forEach((t) => t.classList.toggle('on', t.dataset.t === tab)); fill(); row.scrollLeft = 1e5; say('yours: drag it in', innerWidth / 2, p.y - 34, 2600);
  });
  on(row, 'pointerdown', (e) => { const b = e.target.closest('.thing[data-u]'); if (!b || busy) return; const it = L.items.get(b.dataset.u); if (!it) return; b.style.opacity = 0; take(it, e.clientX, e.clientY, true); follow(e.clientX, e.clientY); });
  for (const [c, d] of [['l', -1], ['r', 1]]) q('.nudge.' + c).onclick = () => { row.scrollBy({ left: d * 440, behavior: 'smooth' }); audio.play('wood_tap', { vol: 0.12 }); };

  // ---- paper and paint: look at it on the wall first, pay when you keep it
  const undoTrial = () => { if (!trial) return; const t = trial; trial = null; L.paint(t.kind, t.was[0], 1); L.paint(t.kind, t.was[1], 2); };
  on(row, 'click', (e) => { const b = e.target.closest('.swatch'); if (!b || busy) return; const id = b.dataset.c, r = (tab === 'wall' ? WALLS : [TATAMI, ...WOODS]).find((w) => w[0] === id), k2 = tab + '2';
    if (!owned(r) && trial?.id === id) { if (data.yen < r[5]) { audio.play('wood_tap', { vol: 0.35, rate: 0.55 }); say(`¥${yen(r[5] - data.yen)} short`, e.clientX, e.clientY - 120, 1400); return; } data.yen -= r[5]; data.papers[id] = 1; ov.showYen(data.yen); profile.stat('bought'); profile.store(); trial = null; const p = b.getBoundingClientRect(); audio.play('timer_bell', { vol: 0.25, rate: 1.5 }); L.keep(); fill(true); return; }
    undoTrial(); const was = [L.finish[tab], L.finish[k2]]; if (owned(r)) { L.mark(); L.paint(tab, id, zone); L.keep(); } else { trial = { id, kind: tab, was }; L.paint(tab, id, zone); } audio.play('page_turn', { vol: 0.22, rate: 1.3 }); fill(true); ink.dirty = true; wake(0.5); if (isTop() && !real) flash(); });
  root.querySelectorAll('.zone button').forEach((b) => { b.onclick = () => { undoTrial(); zone = +b.dataset.z; audio.play('wood_tap', { vol: 0.14, rate: 1.5 }); fill(true); }; });
  root.querySelectorAll('.tab').forEach((t) => { t.onclick = () => { undoTrial(); tab = t.dataset.t; root.querySelectorAll('.tab').forEach((o) => o.classList.toggle('on', o === t)); audio.play('page_turn', { vol: 0.16, rate: 1.4 }); row.scrollLeft = 0; fill(); }; });

  // ---- buttons and keys
  const step = async (k) => { if (busy || held) return; busy = true; undoTrial(); if (await (k ? L.redo() : L.undo())) audio.play('page_turn', { vol: 0.2, rate: k ? 1.4 : 1.1 }); busy = false; hover = null; for (const it of L.items.values()) hang(it); if (sel?.away) choose(null); setPick(); fill(true); drawDims(); wake(0.8); }; q('.undo').onclick = () => step(0); q('.redo').onclick = () => step(1);
  const see = (r) => { real = r; q('.eye').classList.toggle('on', !!r); audio.play('page_turn', { vol: 0.14 }); }; q('.eye').onclick = () => see(real ? 0 : 1);
  const gridOn = (g) => { data.planGrid = g; q('.grid').classList.toggle('on', !!g); audio.play('wood_tap', { vol: 0.14, rate: 1.5 }); profile.store(); }; q('.grid').onclick = () => gridOn(data.planGrid ? 0 : 1); q('.grid').classList.toggle('on', !!data.planGrid);
  q('.tl').onclick = () => corner(-1); q('.tr').onclick = () => corner(1); q('.flat').onclick = () => tilt(T.el < 88 * RAD); q('.turnl').onclick = () => turn(Math.PI / 4); q('.turnr').onclick = () => turn(-Math.PI / 4); q('.copy').onclick = copy; q('.away').onclick = () => { if (!sel) return; L.mark(); stow(sel); L.keep(); fill(true); setPick(); };
  q('.dyeb').onclick = () => { const it = sel; if (!it) return; pots.innerHTML = DYES.map(([id, n, c]) => `<button class="pot ${it.dye === id ? 'on' : ''}" data-d="${id}" aria-label="${n}" style="--c:${c ? '#' + c.toString(16).padStart(6, '0') : 'transparent'}"></button>`).join(''); ov._ui(pots); pots.classList.toggle('off'); audio.play('wood_tap', { vol: 0.14, rate: 1.4 }); };
  pots.onclick = (e) => { const b = e.target.closest('.pot'); if (!b || !sel) return; L.mark(); L.dye(sel, b.dataset.d); L.keep(); pots.querySelectorAll('.pot').forEach((o) => o.classList.toggle('on', o === b)); audio.play('cloth', { vol: 0.24, rate: 1.3 }); fill(true); wake(0.5); };
  { const c = q('.compass'); let g = null; const a = (e) => { const b = c.getBoundingClientRect(); return Math.atan2(e.clientY - b.y - b.height / 2, e.clientX - b.x - b.width / 2); }; on(c, 'pointerdown', (e) => { g = a(e); e.preventDefault(); }); on(window, 'pointermove', (e) => { if (g == null || busy) return; const n = a(e); T.az += short(g, n) * -1; g = n; }); on(window, 'pointerup', () => { if (g != null && T.el > 88 * RAD) T.az = Math.round(T.az / TOP) * TOP; g = null; }); }
  let fl = 0; const flash = () => { fl = 2.2; };       // a new colour shows itself for a moment
  const nudge = (dx, dz, big) => { const it = sel; if (!it || it.kind === 'wall') return; const a = Math.round(V.az / TOP) * TOP, s = (step1() || 0.02) * (big ? 5 : 1), x = it.x + (dx * Math.cos(a) + dz * Math.sin(a)) * s, z = it.z + (-dx * Math.sin(a) + dz * Math.cos(a)) * s; if (it.kind === 'small') { const t = topAt(x, z, new Set([it])); if (!t || Math.abs(t.y - it.y) > 0.03) return; L.mark(); L.move(it, x, it.y, z, it.r); } else { const h = L.hold(it, x, z, it.r); if (L.why(it, h.x, h.z, it.r, h.y)) { audio.play('wood_tap', { vol: 0.15, rate: 0.6 }); return; } L.mark(); L.move(it, h.x, h.y, h.z, it.r); } L.keep(); ink.dirty = true; drawDims(); fill(true); wake(0.4); audio.play('wood_tap', { vol: 0.1, rate: 1.7 }); };
  on(window, 'keydown', (e) => { if (busy) return; const k = e.key.toLowerCase(), c = e.ctrlKey || e.metaKey; if (c && k === 'z') { e.preventDefault(); step(e.shiftKey ? 1 : 0); } else if (c && k === 'y') step(1); else if (c && k === 'd') { e.preventDefault(); copy(); } else if (k === 'r') turn(e.shiftKey ? -Math.PI / 2 : Math.PI / 2); else if (k === 'q') corner(-1); else if (k === 'e') corner(1); else if (k === 't' || k === 'tab') { e.preventDefault(); if (!held) tilt(T.el < 88 * RAD); } else if (k === 'g') gridOn(data.planGrid ? 0 : 1); else if ((k === 'delete' || k === 'backspace') && sel) q('.away').onclick(); else if (k === 'f' && sel) { T.zoom = 2.4; T.x += sel.x - look.x; T.z += sel.z - look.z; } else if (k.startsWith('arrow')) { e.preventDefault(); nudge(k === 'arrowleft' ? -1 : k === 'arrowright' ? 1 : 0, k === 'arrowup' ? -1 : k === 'arrowdown' ? 1 : 0, e.shiftKey); } else if (k === ' ') { e.preventDefault(); if (!e.repeat) peek = 1; } else if (k === 'escape') { if (sel) choose(null); else done?.('back'); } });
  on(window, 'keyup', (e) => { if (e.key === ' ') peek = 0; }); on(window, 'contextmenu', (e) => e.preventDefault()); on(window, 'blur', () => { peek = 0; });

  // ---- every frame
  let sig = ''; const upd = engine.add((dt) => {
    dt = Math.min(dt, 0.1); last += dt; const was = at; at = clamp(at + (target ? dt : -dt) / 2.5, 0, 1); for (const [k, r] of [['az', 6], ['el', 5.2], ['zoom', 8], ['room', 6], ['x', 8], ['z', 8]]) V[k] = Math.abs(T[k] - V[k]) < 1e-4 ? T[k] : damp(V[k], T[k], r, dt); if (V.el > T.el - 0.004 && T.el === TOP) V.el = TOP;
    if (V.rise !== T.rise) { V.up = Math.min(1, (V.up ?? 0) + dt / 1.5); const p = V.up, b = 1 + 2.1 * (p - 1) ** 3 + 1.1 * (p - 1) ** 2; V.rise = p >= 1 ? 1 : Math.max(0.012, b); apt.root.scale.y = V.rise; wake(0.3); ink.dirty = true; }
    for (const w of Object.values(W)) { const to = lowered(w.k) ? 1 : 0, o = w.open; w.open = Math.abs(to - o) < 0.002 ? to : damp(o, to, 7, dt); if (w.open !== o || w.g.userData.top !== isTop()) { const e = w.open * w.open * (3 - 2 * w.open); w.g.scale.y = lerp(1, 0.042, e); w.g.userData.top = isTop(); w.far.forEach(([x, vis]) => { x.visible = vis && w.open < 0.96; }); w.caps.forEach((c) => { c.position.y = isTop() ? c.userData.cut : c.userData.full; c.visible = isTop() ? !c.userData.above : !(c.userData.above && w.open > 0.9); }); ink.dirty = true; wake(0.3); } }
    pose(); const s = `${at.toFixed(4)}|${V.az.toFixed(4)}|${V.el.toFixed(4)}|${V.zoom.toFixed(4)}|${V.x.toFixed(4)}|${V.z.toFixed(4)}|${innerWidth}`; if (s !== sig) { sig = s; ink.dirty = true; if (held || sel) drawDims(); wake(at < 1 ? 0.2 : 0.05); }
    fl = Math.max(0, fl - dt); const want = target && at > 0.93 && inkOn() && !fl ? 1 : 0, u = ink.u; u.uInk.value = clamp(u.uInk.value + Math.sign(want - u.uInk.value) * dt / (want ? 1.3 : 0.8), 0, 1); u.uT.value = last; u.uDesk.value = sm(at, 0.42, 0.76); u.uIso.value = 1 - sm(V.el, 80 * RAD, 89 * RAD); u.uRise.value = V.rise; const gw = (held && held.kind !== 'wall') || (data.planGrid && sel) ? 1 : data.planGrid ? 0.55 : 0; u.uGrid.value = damp(u.uGrid.value, gw, 9, dt);
    if (want < u.uInk.value) u.uC.value.set(peek || fl ? mouse.x / innerWidth : 0.5, peek || fl ? 1 - mouse.y / innerHeight : 0.5); else if (u.uInk.value < 0.02) u.uC.value.set(0.42, 0.55);
    const lw = mouse.seen && inkOn() && !held && !hover && !sel && !drag && !busy && mouse.y < innerHeight * 0.8 ? 0.085 : 0; lens += (lw - lens) * (1 - Math.exp(-dt * 7)); u.uLens.value.set(mouse.x / innerWidth, 1 - mouse.y / innerHeight, lens);
    engine.dof.bokehScale = 0; Object.assign(engine.ao.configuration, { aoRadius: 0.16, distanceFalloff: 0.3 });
    lift += ((held ? 1 : 0) - lift) * (1 - Math.exp(-dt * 14)); for (const it of L.items.values()) { const h = held && it.kind !== 'wall' && (it === held || it.sup === held.uid) ? lift * 0.07 : 0; if (Math.abs((it._up || 0) - h) > 1e-4) { it._up = h; it.root.position.y = it.y + h; ink.dirty = true; } if (it._spin) { it._spin = Math.abs(it._spin) < 0.002 ? 0 : damp(it._spin, 0, 13, dt); it.root.rotation.y = it.r - it._spin; ink.dirty = true; } }
    needle.setAttribute('transform', `scale(1 ${Math.max(0.42, Math.sin(V.el)).toFixed(3)}) rotate(${(V.az / RAD).toFixed(2)})`);
    if (sel && !held) { const p = ov.project(v.set(sel.x, sel.y + (sel.kind === 'wall' ? sel.h : sel.h * V.rise) + 0.05, sel.z)), k = ov.k || 1; ring.style.transform = `translate(${clamp(p.x, 190 * k, innerWidth - 190 * k) / k}px, ${clamp(p.y - 26 * k, 170 * k, innerHeight - 250 * k) / k}px)`; ring.classList.toggle('off', drag != null); }
  }); off(upd);

  // ---- up through the ceiling; the plan is drawn; the flat stands up out of the paper
  const first = !data.stats.plan_seen, name = (t, y, ms) => say(t, innerWidth / 2, innerHeight * y, ms);
  audio.play('furin', { vol: 0.22 }); setTimeout(() => audio.play('page_turn', { vol: 0.3, rate: 0.8 }), 1900); fill();
  // each beat waits for the picture, not for the clock: a slow computer sees the same film
  const when = async (f, least, most) => { const t = performance.now(); await wait(least); while (!f() && performance.now() - t < most) await wait(60); };
  await when(() => at >= 0.999, from === 'cut' ? 300 : 2500, 14000); root.classList.remove('off'); await when(() => ink.u.uInk.value > 0.68, first ? 1500 : 900, 9000);
  if (target) { apt.root.scale.y = V.rise = 0.012; V.up = 0; T.rise = 1; tilt(false); audio.play('wood_tap', { vol: 0.2, rate: 0.7 }); await when(() => V.rise > 0.98, 1500, 9000); } busy = false; fill();
  if (first) { profile.stat('plan_seen'); profile.store(); name('Drag the paper to look around · wheel to come closer<br>drag furniture to move it · click it for more', 0.13, 8000); }
  game.plan = { L, ink, root, W, V, T, pickAt, take, follow, drop, turn, step, see, choose, copy, corner, tilt, zoomAt, whyWall, get held() { return held; }, get sel() { return sel; }, get bad() { return bad; }, get busy() { return busy; }, finish: (r) => done?.(r) };
  const next = await new Promise((res) => { done = res; q('.backbtn').onclick = () => res('back'); root.querySelectorAll('[data-go]').forEach((b) => { b.onclick = () => res(b.dataset.go); }); });
  if (held) drop(); undoTrial(); choose(null); busy = true; say(''); root.classList.add('off'); L.keep(); target = 0; real = 1; peek = 0; audio.play('page_turn', { vol: 0.25, rate: 0.9 }); await wait(next === 'back' ? 900 : 700);
  return { next, close() { D.reverse().forEach((f) => f()); root.remove(); cursor.classList.remove('hover', 'grab'); engine.dof.bokehScale = dof; Object.assign(engine.ao.configuration, aoR); input.enabled = true; game.plan = null; wake(1); } };
}
