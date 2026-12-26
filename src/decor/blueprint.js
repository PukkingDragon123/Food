import * as THREE from 'three';
import { Pass } from 'postprocessing';
import { wake } from '../core/activity.js';
import { layoutOf, WALLS, WOODS } from './layout.js';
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
      uniforms: { tCol: { value: null }, tId: { value: this.rt.texture }, tSheet: { value: sheet }, uRes: { value: new THREE.Vector2(1, 1) }, uInk: { value: 0 }, uC: { value: new THREE.Vector2(0.5, 0.5) }, uLens: { value: new THREE.Vector3(0.5, 0.5, 0) }, uT: { value: 0 }, uBad: { value: 0 }, uDesk: { value: 0 }, uSheetA: { value: 16 / 9 } },
      vertexShader: 'varying vec2 vUv; void main() { vUv = position.xy * 0.5 + 0.5; gl_Position = vec4(position.xy, 1.0, 1.0); }',
      fragmentShader: /* glsl */`
        uniform sampler2D tCol, tId, tSheet; uniform vec2 uRes, uC; uniform vec3 uLens; uniform float uInk, uT, uBad, uSheetA, uDesk; varying vec2 vUv;
        float h21(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
        float vn(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h21(i), h21(i + vec2(1, 0)), f.x), mix(h21(i + vec2(0, 1)), h21(i + vec2(1, 1)), f.x), f.y); }
        float lum(vec3 c) { return dot(c, vec3(0.3, 0.6, 0.1)); }
        float own(float a) { return floor(a + 0.5); }
        vec2 edge(vec2 uv, float w) {                    // x: outlines, y: creases and fine joints
          vec2 p = w / uRes; vec4 c = texture2D(tId, uv); float o = 0.0, n = 0.0, w0 = own(c.w), flat_ = w0 > 399.5 ? 1.0 - smoothstep(0.6, 0.85, length(c.xy)) : 1.0, thing = step(2.5, w0) * step(w0, 899.5) * flat_;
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
          float a = uRes.x / uRes.y; vec2 suv = a > uSheetA ? vec2(uv.x, (uv.y - 0.5) * uSheetA / a + 0.5) : vec2((uv.x - 0.5) * a / uSheetA + 0.5, uv.y); vec3 sheet = texture2D(tSheet, suv).rgb;
          float chalk = 0.66 + 0.5 * vn(px / (1.6 * sc)) * vn(px / (7.0 * sc) + 9.0), ln = clamp(e.x + e.y * 0.8, 0.0, 1.0) * chalk;
          float hatch = wall && id.z > 2.0 ? smoothstep(0.32, 0.12, abs(fract((px.x + px.y) / (9.0 * sc) + wob.x * 120.0) - 0.5) - 0.18) * 0.55 + 0.12 : 0.0;
          float body = who > 2.5 && who < 899.5 ? 0.075 + 0.05 * clamp(id.z, 0.0, 1.5) : 0.0;
          vec3 ink = vec3(0.80, 0.88, 0.92), blue = mix(sheet, ink, clamp(max(ln * 0.92, max(hatch, body)), 0.0, 1.0));
          // real colour: where the ink has not reached yet, under the lens, and whatever you are holding
          float dc = distance(uv * vec2(a, 1.0), uC * vec2(a, 1.0)), front = uInk * 2.6 - 0.16 - dc + (vn(px / (60.0 * sc)) - 0.5) * 0.22 + (vn(px / (9.0 * sc)) - 0.5) * 0.05, k = smoothstep(0.0, 0.05, front);
          float dl = distance(uv * vec2(a, 1.0), uLens.xy * vec2(a, 1.0)) + (vn(px / (30.0 * sc) + uT * 0.25) - 0.5) * 0.030, L = (1.0 - smoothstep(uLens.z * 0.86, uLens.z, dl)) * step(0.001, id.w + 0.002 + step(0.5, who)); if (who < 0.5) L = 0.0;
          float rim = smoothstep(0.03, 0.0, front) * step(0.0, front) * step(uInk, 0.995);
          vec3 real = col;
          // once the camera is up, the whole flat stands on the desk like a model: paper under it, its shadow on the paper
          if (who < 0.5 && uDesk > 0.0) { float sd = 0.0; for (int i = 0; i < 14; i++) { float f = float(i) + 0.5, an = f * 2.4, rr = sqrt(f / 14.0) * 46.0 * sc; sd += step(0.5, texture2D(tId, uv + (vec2(-16.0, 20.0) * sc + vec2(cos(an), sin(an)) * rr) / uRes).w); } real = mix(col, sheet * (1.0 - 0.62 * sd / 14.0), uDesk); blue = mix(blue, blue * (1.0 - 0.40 * sd / 14.0), uDesk); }
          vec3 c = mix(real, blue, k * (1.0 - L)); c += rim * vec3(0.10, 0.16, 0.22);
          float ringL = smoothstep(0.006, 0.0, abs(dl - uLens.z * 0.93)) * step(0.01, uLens.z) * k; c = mix(c, ink, ringL * 0.35 * step(0.5, who));
          // the thing in your hand stands up off the paper: in colour, with its shadow
          float sh = 0.0; for (int i = 0; i < 6; i++) { vec2 o = vec2(-7.0, 9.0) * sc + vec2(cos(float(i) * 1.05), sin(float(i) * 1.05)) * 6.0 * sc; sh += step(990.5, own(texture2D(tId, uv + o / uRes).w)); }
          if (sel) c = mix(col * 1.06, vec3(0.62, 0.05, 0.03), uBad * (0.35 + 0.15 * sin(uT * 14.0))); else c *= 1.0 - 0.075 * sh;
          gl_FragColor = vec4(c, 1.0);
          #include <colorspace_fragment>
        }`,
      depthTest: false, depthWrite: false, toneMapped: false,
    });
  }
  get u() { return this.fullscreenMaterial.uniforms; }
  /** Every mesh learns whose it is: 0 building, 1.. furniture, 900 cut wall, 999 in the hand. */
  own(root, layout, caps) {
    const m = this.idm, self = this; let n = 0, fl = 0; const num = new Map(); this.meshes = [];
    root.traverse((o) => { if (!o.isMesh) return; const it = o.userData.decor; if (it && !num.has(it)) num.set(it, ++n * 3); const base = o.userData.cap ? 900 : it ? num.get(it) : -1; let p = o, top = o; while (p && p !== root) { top = p; p = p.parent; }
      const id = base > 0 ? base : 400 + (top.id * 37) % 460, floor = /^(Floor_|Tatami|Balcony_Pavers|Kitchen_Mat)/.test(o.name); const old = o.onBeforeRender;
      const fid = floor ? 1 + (fl++ % 2) : 0; o.onBeforeRender = function (r, s, c, g, mat, gr) { if (mat !== m) return old.call(this, r, s, c, g, mat, gr); m.uniforms.uId.value = it && self.pick.has(it) ? 999 : fid || id; m.uniformsNeedUpdate = true; }; this.meshes.push([o, old]); });
  }
  release() { for (const [o, f] of this.meshes || []) o.onBeforeRender = f; this.rt.dispose(); this.idm.dispose(); this.fullscreenMaterial.dispose(); }
  setSize(w, h) { this.rt.setSize(w, h); this.u.uRes.value.set(w, h); this.dirty = true; }
  render(renderer, input, output) {
    if (this.dirty) { const s = this.s3, bg = s.background, om = s.overrideMaterial, au = renderer.shadowMap.autoUpdate, nu = renderer.shadowMap.needsUpdate, cc = renderer.getClearColor(new THREE.Color()), ca = renderer.getClearAlpha(); s.background = null; s.overrideMaterial = this.idm; renderer.shadowMap.needsUpdate = false; renderer.setRenderTarget(this.rt); renderer.setClearColor(0, 0); renderer.clear(); renderer.render(s, this.cam); s.background = bg; s.overrideMaterial = om; renderer.setClearColor(cc, ca); renderer.shadowMap.needsUpdate = nu; this.dirty = false; }
    this.u.tCol.value = input.texture; renderer.setRenderTarget(this.renderToScreen ? null : output); renderer.render(this.scene, this.camera);
  }
}

/** The flat from above, as a plan you can rearrange. Resolves with where to go next: 'back' | 'shelf' | 'shop'. */
export async function openBlueprint(game, { from = null } = {}) {
  const { engine, input, audio, overlay: ov, rig, profile } = game, apt = game.apartment, cam = engine.camera, ui = document.getElementById('ui'), cursor = document.getElementById('cursor'), D = [];
  const L = await layoutOf(game), sheet = await new THREE.TextureLoader().loadAsync(url('sheet')); sheet.colorSpace = THREE.SRGBColorSpace; sheet.anisotropy = 4;
  input.enabled = false; rig.hold = true; ov.clearHints(); const off = (f) => D.push(f);

  // ---- slice the building open
  const hidden = []; apt.root.traverse((o) => { if (o.name && HIDE.test(o.name) && o.visible) { o.visible = false; hidden.push(o); } }); off(() => hidden.forEach((o) => { o.visible = true; }));
  for (const o of [apt.motes?.points || apt.motes?.mesh || apt.motes]) if (o?.isObject3D && o.visible) { o.visible = false; hidden.push(o); }
  const caps = new THREE.Group(), cm = new THREE.MeshBasicMaterial({ color: 0x9c8a6c }); apt.root.updateMatrixWorld(true);
  for (const [n, o] of L.all) if (/^Wall_/.test(n) || /^Balcony_(Wall|Parapet)/.test(n)) { const b = new THREE.Box3().setFromObject(o, true); if (b.min.y > 0.2) continue; const m = new THREE.Mesh(new THREE.PlaneGeometry(b.max.x - b.min.x, b.max.z - b.min.z).rotateX(-Math.PI / 2), cm); m.position.set((b.min.x + b.max.x) / 2, Math.min(b.max.y + 0.002, CUT - 0.004), (b.min.z + b.max.z) / 2); if (b.max.y < 1.5 && !/Parapet/.test(n)) continue; m.userData.cap = true; m.receiveShadow = true; caps.add(m); }
  apt.root.add(caps); off(() => { apt.root.remove(caps); caps.children.forEach((c) => c.geometry.dispose()); cm.dispose(); });
  const ink = new InkPass(apt.scene, cam, sheet); ink.own(apt.root, L, caps); engine.composer.addPass(ink); engine.resize(); off(() => { engine.composer.removePass(ink); ink.release(); sheet.dispose(); engine.resize(); });
  const dof = engine.dof.bokehScale, aoR = { ...engine.ao.configuration }; engine.shafts.set([], 0); off(() => engine.shafts.set(...(apt.scene.userData.shafts || [[], 0])));

  const env = apt.scene.environmentIntensity; apt.scene.environmentIntensity = env * 1.85; off(() => { apt.scene.environmentIntensity = env; });
  // ---- up through the ceiling
  const A = { p: rig.pos.clone(), q: cam.quaternion.clone(), f: rig.fov }, FOV = 18, B = { p: new V3(), q: new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().lookAt(new V3(0, 1, 0), new V3(), new V3(0, 0, -1))) }; let at = 0, target = 1;
  const frame = () => { const a = innerWidth / innerHeight, w = Math.max(8.62 / 0.86, 4.0 / 0.63 * a), h = w / a / 2 / Math.tan(FOV / 2 * Math.PI / 180); B.p.set(4.17, h, -1.60 + w / a * 0.055); };
  const pose = () => { frame(); const e = ease(clamp(at, 0, 1)); cam.position.lerpVectors(A.p, B.p, e); cam.position.y = THREE.MathUtils.lerp(A.p.y, B.p.y, ease(clamp(at * 1.05, 0, 1)) ** 1.25); cam.quaternion.slerpQuaternions(A.q, B.q, ease(clamp(at * 1.35, 0, 1))); cam.fov = THREE.MathUtils.lerp(A.f, FOV, e); cam.near = Math.max(0.02, (cam.position.y - CUT) * clamp((at - 0.55) / 0.4, 0, 1)); cam.far = 80; cam.updateProjectionMatrix(); cam.updateMatrixWorld(); };
  off(() => { cam.near = 0.02; cam.far = 80; cam.updateProjectionMatrix(); rig.hold = false; });

  // ---- the desk: drawer, counters, signs
  const root = el('plan off', ui); root.innerHTML = `<button class="backbtn" aria-label="Back"></button>
    <div class="tools"><button class="chipb undo" aria-label="Undo"><i></i></button><button class="chipb redo" aria-label="Redo"><i></i></button><button class="chipb eye" aria-label="See it for real"><i></i></button></div>
    <div class="ways"><button class="ice small blue" data-go="shelf"><span class="lbl">Tool shelf</span></button><button class="ice small" data-go="shop"><span class="lbl">The stall</span></button></div>
    <svg class="dims"></svg><div class="tip tag dark off"></div>
    <div class="drawer"><div class="tabs"><button class="tab on" data-t="store">In the drawer</button><button class="tab" data-t="wall">Walls</button><button class="tab" data-t="wood">Floor</button></div><div class="row"></div></div>`;
  ov._ui(root); const q = (s) => root.querySelector(s), row = q('.row'), dims = q('.dims'), tip = q('.tip'), drawer = q('.drawer'); const worldUi = document.getElementById('world-ui'); worldUi.style.visibility = 'hidden'; off(() => { worldUi.style.visibility = ''; }); ov.hideSteps(true); ov.showYen(profile.data.yen); ov.purse.classList.add('solo'); off(() => ov.purse.classList.remove('solo'));

  const ray = new THREE.Raycaster(), ndc = new THREE.Vector2(), hitP = new V3(), pl = new THREE.Plane(new V3(0, 1, 0), 0), mouse = { x: innerWidth / 2, y: innerHeight / 2 };
  const aim = (x, y) => { ndc.set(x / innerWidth * 2 - 1, 1 - y / innerHeight * 2); ray.setFromCamera(ndc, cam); ray.near = cam.near * 0.98; }, ground = (y = 0) => { pl.constant = -y; return ray.ray.intersectPlane(pl, hitP) ? hitP.clone() : null; };
  const pickAt = (x, y) => { aim(x, y); let best = null; for (const it of L.items.values()) { if (it.away || it === held) continue; const h = ray.intersectObject(it.root, true)[0]; if (h && (!best || h.distance < best.d - (it.kind === 'small' ? 0.02 : 0))) best = { it, d: h.distance }; } return best?.it || null; };
  const surfaces = []; apt.root.traverse((o) => { if (o.isMesh && !o.userData.cap && !HIDE.test(o.name)) surfaces.push(o); });
  const down = new THREE.Raycaster(), topAt = (x, z, skip) => { down.set(new V3(x, 1.62, z), new V3(0, -1, 0)); down.camera = cam; for (const h of down.intersectObjects(surfaces, false)) { if (h.object.userData.decor && skip.has(h.object.userData.decor)) continue; let v = h.object; while (v && v.visible) v = v.parent; if (v) continue; return { y: h.point.y, it: h.object.userData.decor || null, up: h.face ? h.face.normal.clone().transformDirection(h.object.matrixWorld).y : 1 }; } return null; };

  let held = null, hover = null, tab = 'store', bad = null, lens = 0, busy = true, real = 0, lift = 0, done = null, last = 0;
  const say = (t, x, y) => { tip.innerHTML = t; tip.classList.toggle('off', !t); if (t) { const w = tip.offsetWidth; tip.style.transform = `translate(${clamp(x - w / 2, 8, innerWidth - w - 8)}px, ${y}px)`; } };
  const icon = (it) => url('i_d_' + (it.bought || it.def.id));
  const fill = () => {
    row.innerHTML = tab === 'store' ? [...L.items.values()].filter((i) => i.away).map((i) => `<button class="thing" data-u="${i.uid}" aria-label="${i.def.name}"><i style="background-image:url(${icon(i)})"></i></button>`).join('') || `<p class="empty">Drag furniture in here to put it away. Daifuku sells more.</p>`
      : (tab === 'wall' ? WALLS : WOODS).map(([id, n, jp, c]) => `<button class="swatch ${tab} ${L.finish[tab] === id ? 'on' : ''}" data-c="${id}" style="--c:#${new THREE.Color(c).getHexString()}"><i></i><span>${n}<small>${jp}</small></span></button>`).join('');
    q('.undo').classList.toggle('dull', !L.past.length); q('.redo').classList.toggle('dull', !L.future.length); ov._ui(row);
  };
  const setPick = () => { ink.pick.clear(); const t = held || hover; if (t) { ink.pick.add(t); if (held) L.riders(t).forEach((k) => ink.pick.add(k)); } ink.dirty = true; };

  const drawDims = () => {
    if (!held || !cam) { dims.innerHTML = ''; return; } const f = L.floorAt(held.x, held.z); if (!f || held.kind === 'small') { dims.innerHTML = ''; return; }
    const Q = L.quad(held), x0 = Math.min(...Q.map((p) => p[0])), x1 = Math.max(...Q.map((p) => p[0])), z0 = Math.min(...Q.map((p) => p[1])), z1 = Math.max(...Q.map((p) => p[1])), P = (x, z) => ov.project(new V3(x, held.y, z)); let s = '';
    const line = (a, b, d) => { if (d < 0.03) return; const A1 = P(...a), B1 = P(...b), hz = Math.abs(A1.y - B1.y) < 2, mx = (A1.x + B1.x) / 2, my = (A1.y + B1.y) / 2, tk = hz ? [0, 6] : [6, 0]; for (const p of [A1, B1]) s += `<path d="M${p.x - tk[0]} ${p.y - tk[1]}L${p.x + tk[0]} ${p.y + tk[1]}"/>`; s += `<path d="M${A1.x} ${A1.y}L${B1.x} ${B1.y}" class="d"/><text x="${mx + (hz ? 0 : 9)}" y="${my + (hz ? -7 : 5)}" text-anchor="${hz ? 'middle' : 'start'}">${Math.round(d * 100)}</text>`; };
    line([f[0], held.z], [x0, held.z], x0 - f[0]); line([x1, held.z], [f[2], held.z], f[2] - x1); line([held.x, f[1]], [held.x, z0], z0 - f[1]); line([held.x, z1], [held.x, f[3]], f[3] - z1); dims.innerHTML = s;
  };

  // ---- hands
  let grab = null;
  const take = (it, x, y, fresh = false) => { L.mark(); held = it; hover = null; grab = { x: it.x, y: it.y, z: it.z, r: it.r, away: it.away, sup: it.sup, fresh, sx: x, sy: y, ox: 0, oz: 0, moved: fresh }; aim(x, y); const g = ground(it.y); if (g && !fresh) { grab.ox = it.x - g.x; grab.oz = it.z - g.z; } if (fresh) { it.away = false; it.sup = null; } it.want = [it.x, it.z]; audio.play('wood_tap', { vol: 0.25, rate: 0.9 }); cursor.classList.add('grab'); setPick(); };
  const follow = (x, y) => {
    const it = held; aim(x, y); let g = ground(it.kind === 'small' ? Math.max(0, it.y) : 0); if (!g) return; let nx = g.x + grab.ox, nz = g.z + grab.oz, ny = it.y; const f = L.floorAt(nx, nz); bad = null;
    if (it.kind === 'small') {
      const skip = new Set([it]), t = topAt(nx, nz, skip), k = 0.62; if (!t) bad = 'Not inside the flat'; else { ny = t.y; it.sup = t.it && t.it.kind !== 'small' ? t.it.uid : t.it?.sup || null; for (const [a, b] of L.quad(it, nx, nz, it.r, -Math.min(it.hx, it.hz) * (1 - k))) { const c = topAt(a, b, skip); if (!c || Math.abs(c.y - ny) > 0.035) { bad = 'It would fall'; break; } } if (t.y < 0.02 && t.y > -0.02) it.sup = null; for (const o of L.items.values()) if (!bad && o !== it && o.kind === 'small' && !o.away && Math.abs(o.y - ny) < 0.1 && Math.hypot(o.x - nx, o.z - nz) < (Math.min(o.hx, o.hz) + Math.min(it.hx, it.hz)) * 0.9) bad = 'Something stands there'; }
    } else { [nx, nz] = L.snap(it, nx, nz, it.r); ny = f ? f[4] : 0; bad = L.why(it, nx, nz, it.r, ny); }
    L.move(it, nx, ny, nz, it.r); wake(0.4); ink.dirty = true; drawDims(); const over = y > innerHeight - drawer.offsetHeight * (ov.k || 1) * 0.92; drawer.classList.toggle('open', over); grab.over = over; ink.u.uBad.value = bad && !over ? 1 : 0; say(over ? 'Put away' : bad || '', x, y - 74);
  };
  const turn = (d) => { if (!held) { if (hover) { const it = hover; L.mark(); const r = it.r + d, w = L.why(it, it.x, it.z, r, it.y); if (w) { L.past.pop(); say(w, mouse.x, mouse.y - 74); setTimeout(() => !held && say(''), 900); audio.play('wood_tap', { vol: 0.2, rate: 0.6 }); return; } L.move(it, it.x, it.y, it.z, r); L.keep(); ink.dirty = true; wake(0.5); audio.play('wood_tap', { vol: 0.2, rate: 1.3 }); fill(); } return; } L.move(held, held.x, held.y, held.z, held.r + d); audio.play('wood_tap', { vol: 0.14, rate: 1.5 }); follow(mouse.x, mouse.y); };
  const drop = () => {
    const it = held, g = grab; held = grab = null; cursor.classList.remove('grab'); drawer.classList.remove('open'); dims.innerHTML = ''; say(''); ink.u.uBad.value = 0;
    if (g.over || (bad && g.fresh)) { for (const k of L.riders(it)) { k.away = true; k.sup = null; L.put(k); } it.away = true; it.sup = null; L.put(it); audio.play('paper_bag', { vol: 0.25 }); if (g.fresh) L.past.pop(); }
    else if (bad) { L.move(it, g.x, g.y, g.z, g.r); it.sup = g.sup; L.past.pop(); audio.play('wood_tap', { vol: 0.3, rate: 0.6 }); }
    else if (!g.moved) L.past.pop(); else { audio.play('plate_set', { vol: 0.34, rate: it.kind === 'small' ? 1.25 : 0.72 }); puff(it); }
    bad = null; L.keep(); hover = pickAt(mouse.x, mouse.y); setPick(); fill(); wake(0.8);
  };
  /** dust knocked out of the floor where it lands, drawn as chalk */
  const puff = (it) => { for (const [x, z] of L.quad(it)) for (let i = 0; i < 3; i++) { const p = ov.project(new V3(x, it.y, z)), e = el('chalk', root), a = Math.random() * 6.28, d = 12 + Math.random() * 26; e.animate([{ transform: `translate(${p.x}px,${p.y}px) scale(.4)`, opacity: 0.8 }, { transform: `translate(${p.x + Math.cos(a) * d}px,${p.y + Math.sin(a) * d}px) scale(1.4)`, opacity: 0 }], { duration: 420 + Math.random() * 260, easing: 'cubic-bezier(.1,.7,.3,1)' }).onfinish = () => e.remove(); } };

  const on = (t, e, f, o) => { t.addEventListener(e, f, o); off(() => t.removeEventListener(e, f, o)); };
  on(window, 'pointermove', (e) => { mouse.seen = true; mouse.x = e.clientX; mouse.y = e.clientY; cursor.style.transform = `translate(${e.clientX}px, ${e.clientY}px)`; if (busy) return; if (held) { if (!grab.moved && Math.hypot(e.clientX - grab.sx, e.clientY - grab.sy) > 4) grab.moved = true; if (grab.moved) follow(e.clientX, e.clientY); return; } if (e.target.closest?.('.plan button, .drawer')) { if (hover) { hover = null; setPick(); say(''); } return; } const h = pickAt(e.clientX, e.clientY); if (h !== hover) { hover = h; setPick(); cursor.classList.toggle('hover', !!h); if (h) audio.play('wood_tap', { vol: 0.05, rate: 2.2 }); } if (h) say(`${h.def.name}<small>${h.def.jp}</small>`, e.clientX, e.clientY - 82); else say(''); });
  on(engine.renderer.domElement, 'pointerdown', (e) => { if (busy) return; if (e.button === 2) { turn(Math.PI / 4); return; } if (hover) take(hover, e.clientX, e.clientY); });
  on(window, 'pointerup', () => { if (held) drop(); });
  on(window, 'wheel', (e) => { if (!busy) turn(Math.sign(e.deltaY) * Math.PI / 12); }, { passive: true });
  on(row, 'pointerdown', (e) => { const b = e.target.closest('.thing'); if (!b || busy) return; const it = L.items.get(b.dataset.u); if (!it) return; b.style.opacity = 0; take(it, e.clientX, e.clientY, true); follow(e.clientX, e.clientY); });
  on(row, 'click', (e) => { const b = e.target.closest('.swatch'); if (!b || busy) return; L.mark(); L.paint(tab, b.dataset.c); L.keep(); audio.play('page_turn', { vol: 0.22, rate: 1.3 }); fill(); flash(); });
  root.querySelectorAll('.tab').forEach((t) => { t.onclick = () => { tab = t.dataset.t; root.querySelectorAll('.tab').forEach((o) => o.classList.toggle('on', o === t)); audio.play('page_turn', { vol: 0.16, rate: 1.4 }); fill(); }; });
  const step = async (k) => { if (busy || held) return; busy = true; if (await (k ? L.redo() : L.undo())) audio.play('page_turn', { vol: 0.2, rate: k ? 1.4 : 1.1 }); busy = false; hover = null; setPick(); fill(); wake(0.8); }; q('.undo').onclick = () => step(0); q('.redo').onclick = () => step(1);
  const see = (v) => { real = v; q('.eye').classList.toggle('on', !!v); audio.play('page_turn', { vol: 0.14 }); }; q('.eye').onclick = () => see(real ? 0 : 1);
  let fl = 0; const flash = () => { fl = 2.2; };       // a new colour shows itself for a moment
  on(window, 'keydown', (e) => { if (busy) return; const k = e.key.toLowerCase(); if ((e.ctrlKey || e.metaKey) && k === 'z') { e.preventDefault(); step(e.shiftKey ? 1 : 0); } else if ((e.ctrlKey || e.metaKey) && k === 'y') step(1); else if (k === 'r') turn(Math.PI / 2); else if (k === ' ') { e.preventDefault(); if (!e.repeat) see(1); } else if (k === 'escape') done?.('back'); });
  on(window, 'keyup', (e) => { if (e.key === ' ') see(0); }); on(window, 'contextmenu', (e) => e.preventDefault());

  // ---- every frame
  const upd = engine.add((dt) => {
    last += dt; const was = at; at = clamp(at + (target ? dt : -dt) / 2.5, 0, 1); if (at !== was || at < 1) { pose(); ink.dirty = true; wake(0.2); } else { const y = B.p.y; frame(); if (Math.abs(B.p.y - y) > 1e-4) { pose(); ink.dirty = true; } }
    fl = Math.max(0, fl - dt); const want = target && at > 0.93 && !real && !fl ? 1 : 0, u = ink.u; u.uInk.value = clamp(u.uInk.value + Math.sign(want - u.uInk.value) * dt / (want ? 1.5 : 0.7), 0, 1); u.uT.value = last; u.uDesk.value = THREE.MathUtils.smoothstep(at, 0.62, 0.95);
    if (want < u.uInk.value) u.uC.value.set(real || fl ? mouse.x / innerWidth : 0.5, real || fl ? 1 - mouse.y / innerHeight : 0.5); else if (u.uInk.value < 0.02) u.uC.value.set(0.42, 0.55);
    const lw = mouse.seen && !held && !hover && !busy && mouse.y < innerHeight * 0.8 ? 0.085 : held ? 0 : 0.0; lens += (lw - lens) * (1 - Math.exp(-dt * 7)); u.uLens.value.set(mouse.x / innerWidth, 1 - mouse.y / innerHeight, lens);
    engine.dof.bokehScale = 0; Object.assign(engine.ao.configuration, { aoRadius: 0.16, distanceFalloff: 0.3 });
    const t = held || null; lift += ((t ? 1 : 0) - lift) * (1 - Math.exp(-dt * 14)); for (const it of L.items.values()) { const up = t && (it === t || it.sup === t.uid) ? lift * 0.07 : 0; if (Math.abs((it._up || 0) - up) > 1e-4) { it._up = up; it.root.position.y = it.y + up; ink.dirty = true; } }
  }); off(upd);

  audio.play('furin', { vol: 0.22 }); setTimeout(() => audio.play('page_turn', { vol: 0.3, rate: 0.8 }), 1900); fill(); await wait(from === 'cut' ? 300 : 2500); root.classList.remove('off'); await wait(1300); busy = false;
  if (!profile.data.stats.plan_seen) { profile.stat('plan_seen'); profile.store(); say('Drag to move · wheel or R to turn · hold Space to see it for real', innerWidth / 2, innerHeight * 0.16); setTimeout(() => !held && !hover && say(''), 6500); }
  game.plan = { L, ink, root, pickAt, take, follow, drop, turn, step, see, get held() { return held; }, get bad() { return bad; }, finish: (v) => done?.(v) };
  const next = await new Promise((res) => { done = res; q('.backbtn').onclick = () => res('back'); root.querySelectorAll('[data-go]').forEach((b) => { b.onclick = () => res(b.dataset.go); }); });
  if (held) drop(); busy = true; say(''); root.classList.add('off'); L.keep(); target = 0; real = 1; audio.play('page_turn', { vol: 0.25, rate: 0.9 }); await wait(next === 'back' ? 900 : 700);
  return { next, close() { D.reverse().forEach((f) => f()); root.remove(); cursor.classList.remove('hover', 'grab'); engine.dof.bokehScale = dof; Object.assign(engine.ao.configuration, aoR); input.enabled = true; game.plan = null; wake(1); } };
}
