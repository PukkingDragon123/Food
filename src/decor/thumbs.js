import * as THREE from 'three';
import { loadHDR } from '../core/assets.js';
import { TOOLS, skinMaterial, tagTools } from './finishes.js';

/** Product photography: every tool in every finish, shot once with the game's own materials on a small lit table. */
const N = 232, POSE = { bowl: [0, 0, 0, 0.62], whisk: [0, 0, -0.62, 0.12], pin: [0, 0, 0.42, 0.16], spatula: [0, 0.35, -0.62, 0.1], knife: [0, 0.12, 0.62, 0.1], board: [1.42, 0, 0, 0.16], cutter: [1.1, 0, 0, 0.1] };
let ready = null; const shots = new Map();
export const thumbOf = (id, kind) => shots.get(id + ':' + kind) || '';
export function shootTools(kit, renderer) { return (ready ||= shoot(kit, renderer).catch((e) => { console.error('thumbs', e); ready = null; })); }

async function shoot(kit, r) {
  tagTools(kit);
  const hdr = await loadHDR('/assets/hdri/comfy_cafe_2k.hdr'), pm = new THREE.PMREMGenerator(r), env = pm.fromEquirectangular(hdr), s = new THREE.Scene(), cam = new THREE.PerspectiveCamera(16, 1, 0.01, 20); s.environment = env.texture; s.environmentIntensity = 0.85; s.environmentRotation.y = 1.9;
  const key = new THREE.DirectionalLight(0xffe6c4, 2.6), rim = new THREE.DirectionalLight(0xc8d8ff, 1.5); key.position.set(-1.6, 2.4, 2); rim.position.set(2, 1.2, -1.4); s.add(key, rim, new THREE.HemisphereLight(0xffffff, 0xa08060, 0.55));
  const list = [], COL = 6, ROW = Math.ceil(TOOLS.reduce((a, t) => a + t.kinds.length, 0) / COL), rt = new THREE.WebGLRenderTarget(N * COL, N * ROW, { samples: r.capabilities.isWebGL2 ? 4 : 0, type: THREE.HalfFloatType }), px = new Uint16Array(N * COL * N * ROW * 4), cv = document.createElement('canvas'), cx = cv.getContext('2d'), im = cx.createImageData(N, N), hf = THREE.DataUtils.fromHalfFloat; cv.width = cv.height = N;
  const lut = new Uint8Array(1024); for (let i = 0; i < 1024; i++) { let v = i / 256; v = v < 0.6 ? v : 0.6 + 0.4 * (1 - Math.exp(-(v - 0.6) / 0.4)); lut[i] = Math.round(255 * Math.min(1, v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055)); }
  for (const t of TOOLS) {
    const o = kit.make(t.prop), w = new THREE.Group(), [ax, ay, az, el] = POSE[t.id]; w.add(o); w.updateMatrixWorld(true); const z = new THREE.Box3().setFromObject(o, true).getSize(new THREE.Vector3());
    if (t.hang && t.id !== 'cutter') { if (z.x > z.y && z.x > z.z) o.rotation.z = t.id === 'knife' ? -Math.PI / 2 : Math.PI / 2; else if (z.z > z.y) o.rotation.x = -Math.PI / 2; } w.rotation.set(ax, ay, az); s.add(w); w.updateMatrixWorld(true);
    const b = new THREE.Box3().setFromObject(w, true), c = b.getCenter(new THREE.Vector3()), q = b.getSize(new THREE.Vector3()), R = Math.max(q.x, q.y * Math.cos(el) + q.z * Math.sin(el)) / 2 * 1.06, d = R / Math.tan(THREE.MathUtils.degToRad(8)) + q.z / 2; cam.position.set(c.x, c.y + Math.sin(el) * d, c.z + Math.cos(el) * d); cam.lookAt(c); cam.updateMatrixWorld(true);
    for (const k of t.kinds) {
      o.traverse((m) => { if (m.isMesh && m.userData.skin) m.material = skinMaterial(kit, t, k[0], m.userData.skin.split(':')[1]); }); const n = list.length, X = (n % COL) * N, Y = Math.floor(n / COL) * N, old = r.getRenderTarget(), ca = r.getClearAlpha(), cc = r.getClearColor(new THREE.Color()), ac = r.autoClear; r.autoClear = false; r.setClearColor(0x000000, 0); rt.viewport.set(X, Y, N, N); rt.scissor.set(X, Y, N, N); rt.scissorTest = true; r.setRenderTarget(rt); r.clear(); r.render(s, cam);
      r.setRenderTarget(old); r.setClearColor(cc, ca); r.autoClear = ac; list.push([t.id + ':' + k[0], X, Y]);          // one sheet of pictures, everything put back before anyone else draws
    } s.remove(w);
  }
  await r.readRenderTargetPixelsAsync(rt, 0, 0, N * COL, N * ROW, px);
  for (const [id, X, Y] of list) {
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const i = ((Y + N - 1 - y) * N * COL + X + x) * 4, j = (y * N + x) * 4, a = Math.min(1, hf(px[i + 3])); if (a < 0.004) { im.data[j + 3] = 0; continue; } for (let n = 0; n < 3; n++) im.data[j + n] = lut[Math.max(0, Math.min(1023, Math.round(hf(px[i + n]) / a * 256)))]; im.data[j + 3] = Math.round(a * 255); }
    cx.putImageData(im, 0, 0); shots.set(id, await new Promise((res) => cv.toBlob((bl) => res(URL.createObjectURL(bl)), 'image/webp', 0.92)));
  }
  rt.dispose(); pm.dispose(); env.dispose(); return shots;
}
