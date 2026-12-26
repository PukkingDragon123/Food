import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import type { Ref } from '../../shared/types';
import { call } from '../store';
import { fileUrl } from './kit';

/** Measured colors, not guessed ones: the picture is made small, its pixels are grouped, and the largest groups are named by their average. */
export function palette(c: HTMLCanvasElement, n = 6) {
  const s = document.createElement('canvas'); s.width = s.height = 64; const x = s.getContext('2d', { willReadFrequently: true })!; x.drawImage(c, 0, 0, 64, 64);
  const d = x.getImageData(0, 0, 64, 64).data, px: number[][] = []; for (let i = 0; i < d.length; i += 4) if (d[i + 3] > 128) px.push([d[i], d[i + 1], d[i + 2]]); if (!px.length) return [];
  let mid = [px[0]]; const far = (p: number[]) => Math.min(...mid.map((m) => (m[0] - p[0]) ** 2 + (m[1] - p[1]) ** 2 + (m[2] - p[2]) ** 2));
  while (mid.length < n) { let best = px[0], bd = -1; for (let i = 0; i < px.length; i += 7) { const q = far(px[i]); if (q > bd) { bd = q; best = px[i]; } } mid.push(best); }
  let size: number[] = []; for (let k = 0; k < 9; k++) { const sum = mid.map(() => [0, 0, 0, 0]); for (const p of px) { let b = 0, bd = 1e9; mid.forEach((m, i) => { const q = (m[0] - p[0]) ** 2 + (m[1] - p[1]) ** 2 + (m[2] - p[2]) ** 2; if (q < bd) { bd = q; b = i; } }); sum[b][0] += p[0]; sum[b][1] += p[1]; sum[b][2] += p[2]; sum[b][3]++; } mid = mid.map((m, i) => (sum[i][3] ? [sum[i][0] / sum[i][3], sum[i][1] / sum[i][3], sum[i][2] / sum[i][3]] : m)); size = sum.map((v) => v[3]); }
  return mid.map((m, i) => ({ m, n: size[i] })).filter((v) => v.n > px.length * 0.012).sort((a, b) => b.n - a.n).map((v) => '#' + v.m.map((q) => Math.round(q).toString(16).padStart(2, '0')).join(''));
}
const canvas = (src: CanvasImageSource, w: number, h: number, max: number) => { const k = Math.min(1, max / Math.max(w, h)), c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w * k)); c.height = Math.max(1, Math.round(h * k)); c.getContext('2d')!.drawImage(src, 0, 0, c.width, c.height); return c; };
const once = (el: any, ev: string, ms = 20000) => new Promise<void>((ok, no) => { const t = setTimeout(() => no(new Error('It took too long to open.')), ms); el.addEventListener(ev, () => { clearTimeout(t); ok(); }, { once: true }); el.addEventListener('error', () => { clearTimeout(t); no(new Error('It could not be opened.')); }, { once: true }); });

/** A calm lit table for looking at a model. */
export class Table {
  r: THREE.WebGLRenderer; scene = new THREE.Scene(); cam = new THREE.PerspectiveCamera(32, 1, 0.01, 200); ctl: OrbitControls | null = null; raf = 0; mix: THREE.AnimationMixer | null = null; clips: THREE.AnimationClip[] = []; private last = 0; private span = 1;
  constructor(public cv: HTMLCanvasElement, live = true) {
    this.r = new THREE.WebGLRenderer({ canvas: cv, antialias: true, alpha: true, preserveDrawingBuffer: !live }); this.r.toneMapping = THREE.ACESFilmicToneMapping; this.r.setPixelRatio(live ? Math.min(devicePixelRatio, 2) : 1);
    const sky = new THREE.Scene(); sky.add(new THREE.Mesh(new THREE.SphereGeometry(10, 32, 16), new THREE.ShaderMaterial({ side: THREE.BackSide, vertexShader: 'varying vec3 d; void main(){ d = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }', fragmentShader: 'varying vec3 d; void main(){ vec3 n = normalize(d); vec3 c = mix(vec3(.34,.24,.17), vec3(1.0,.93,.82), smoothstep(-.5,.7,n.y)); c += vec3(2.4,2.0,1.5) * smoothstep(.80,.98, dot(n, normalize(vec3(-.6,.55,.6)))); gl_FragColor = vec4(c,1.); }' }))); this.scene.environment = new THREE.PMREMGenerator(this.r).fromScene(sky, 0.03).texture; this.scene.environmentIntensity = 0.85;
    const k = new THREE.DirectionalLight(0xffe2c0, 2.2); k.position.set(-2, 4, 3); const b = new THREE.DirectionalLight(0x9db7ff, 0.9); b.position.set(3, 2, -3); this.scene.add(k, b); if (live) { this.ctl = new OrbitControls(this.cam, cv); this.ctl.enableDamping = true; this.ctl.autoRotate = !document.documentElement.classList.contains('still'); this.ctl.autoRotateSpeed = 0.9; this.ctl.addEventListener('start', () => { this.ctl!.autoRotate = false; }); }
  }
  async open(url: string) {
    const g = await new GLTFLoader().loadAsync(url), box = new THREE.Box3().setFromObject(g.scene), size = box.getSize(new THREE.Vector3()), mid = box.getCenter(new THREE.Vector3()); this.span = Math.max(size.x, size.y, size.z) || 1; g.scene.position.sub(mid); this.scene.add(g.scene); this.cam.near = this.span / 100; this.cam.far = this.span * 60; const d = this.span * 1.95; this.cam.position.set(d * 0.52, d * 0.36, d * 0.78); this.cam.lookAt(0, 0, 0); this.clips = g.animations; if (g.animations[0]) { this.mix = new THREE.AnimationMixer(g.scene); this.mix.clipAction(g.animations[0]).play(); }
    let tris = 0; const mats = new Set<any>(); g.scene.traverse((o: any) => { if (o.isMesh) { tris += (o.geometry.index?.count || o.geometry.attributes.position?.count || 0) / 3; for (const m of [o.material].flat()) mats.add(m); } }); return { tris: Math.round(tris), mats: mats.size, clips: g.animations.length, size: size.toArray() };
  }
  size(w: number, h: number) { this.r.setSize(w, h, false); this.cam.aspect = w / h; this.cam.updateProjectionMatrix(); this.r.render(this.scene, this.cam); }
  run() { const f = (t: number) => { this.raf = requestAnimationFrame(f); if (document.hidden) return; this.mix?.update(Math.min(0.05, (t - this.last) / 1000)); this.last = t; this.ctl?.update(); this.r.render(this.scene, this.cam); }; this.raf = requestAnimationFrame(f); }
  close() { cancelAnimationFrame(this.raf); this.ctl?.dispose(); this.scene.traverse((o: any) => { o.geometry?.dispose(); for (const m of [o.material].flat()) if (m) { for (const v of Object.values(m)) if ((v as any)?.isTexture) (v as any).dispose(); m.dispose(); } }); this.r.dispose(); this.r.forceContextLoss(); }
}

/** Films show themselves as six moments on one sheet: enough to see how something moves, and a sixth of the price of six pictures. */
async function film(url: string) {
  const v = document.createElement('video'); v.muted = true; v.preload = 'auto'; v.crossOrigin = 'anonymous'; const ready = once(v, 'loadeddata'); v.src = url; await ready; const W = v.videoWidth, H = v.videoHeight, len = isFinite(v.duration) ? v.duration : 1, tw = 480, th = Math.round((tw * H) / W), c = document.createElement('canvas'); c.width = tw * 3; c.height = th * 2; const x = c.getContext('2d')!;
  for (let i = 0; i < 6; i++) { const s = once(v, 'seeked', 8000); v.currentTime = Math.min(len - 0.05, (len * (i + 0.5)) / 6); await s; x.drawImage(v, (i % 3) * tw, Math.floor(i / 3) * th, tw, th); } v.src = ''; return { c, w: W, h: H };
}
const busy = new Set<string>();
/** Makes what a reference needs to be seen: a small picture, its true size, its colors. Runs once for each file. */
export async function develop(r: Ref): Promise<boolean> {
  if (busy.has(r.id) || (r.thumb && r.palette.length) || !['image', 'video', 'model', 'blend', 'web'].includes(r.kind)) return false; busy.add(r.id);
  try {
    let c: HTMLCanvasElement, w = r.w, h = r.h; if (r.kind === 'video') { const f = await film(fileUrl(r.file)); c = f.c; w = f.w; h = f.h; }
    else if (r.kind === 'model') { if (!/\.gl(b|tf)$/i.test(r.file)) return false; c = document.createElement('canvas'); const t = new Table(c, false); try { await t.open(fileUrl(r.file)); t.size(960, 720); const flat = canvas(c, 960, 720, 960); c = flat; w = 960; h = 720; } finally { t.close(); } }
    else { const i = new Image(), src = r.kind === 'blend' ? r.thumb : r.file; if (!/\.(png|jpe?g|webp|gif|bmp|avif|svg)$/i.test(src)) return false; i.src = fileUrl(src); await i.decode(); w = i.naturalWidth || 512; h = i.naturalHeight || 512; c = canvas(i, w, h, 900); }
    const extra = { w, h, palette: palette(c) }; if (r.kind === 'blend') await call('ref.set', { id: r.id, palette: extra.palette }); else await call('ref.thumb', { id: r.id, data: c.toDataURL(r.kind === 'model' ? 'image/png' : 'image/webp', 0.86), extra }); return true;
  } catch { return false; } finally { setTimeout(() => busy.delete(r.id), 60000); }
}
