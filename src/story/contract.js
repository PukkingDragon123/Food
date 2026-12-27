import * as THREE from 'three';
import { loadGLTF } from '../core/assets.js';
import { canvasMaterial } from '../game/props.js';

/** The paper things of the first evening: the contract, the pen, the wallet and its lodger. Models: tools/blender/build_contract.py. */
const V3 = THREE.Vector3, W = 2048, H = 2896, MM = W / 210;                    // the sheet is 210 x 297 mm
const load = (src) => new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = src; });
export const LINE = { x0: 22, x1: 118, y: 236 };                                 // where you sign, in millimetres from the top left
const INK = '#2a2620', BLUE = '#1c2a66', ROSE = '#a8281c';

function paper(ctx, img, w, h, k = 1) {
  ctx.fillStyle = '#ece0c6'; ctx.fillRect(0, 0, w, h); ctx.globalAlpha = 0.9 * k; ctx.globalCompositeOperation = 'multiply'; ctx.drawImage(img, 0, 0, w, h); ctx.globalAlpha = 1;
  const g = ctx.createRadialGradient(w / 2, h / 2, h * 0.3, w / 2, h / 2, h * 0.72); g.addColorStop(0, 'rgba(160,110,50,0)'); g.addColorStop(1, 'rgba(140,88,34,.34)'); ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
  // somebody has put a cup on it
  ctx.strokeStyle = 'rgba(120,66,20,.20)'; ctx.lineWidth = 11; ctx.beginPath(); ctx.arc(w * 0.815, h * 0.125, w * 0.085, 0.5, 5.9); ctx.stroke(); ctx.strokeStyle = 'rgba(120,66,20,.10)'; ctx.lineWidth = 26; ctx.beginPath(); ctx.arc(w * 0.815, h * 0.125, w * 0.082, 0.9, 4.0); ctx.stroke(); ctx.globalCompositeOperation = 'source-over';
}
export async function drawContract(ctx) {
  await Promise.all(['400 60px Sign', '60px Hand'].map((f) => document.fonts.load(f).catch(() => {}))); const img = await load('/assets/ui/paper.jpg'); paper(ctx, img, W, H);
  ctx.save(); ctx.scale(MM, MM); ctx.fillStyle = INK; ctx.textBaseline = 'alphabetic'; const T = (t, x, y, s, f = 'Sign', a = 'left', al = 0.92) => { ctx.globalAlpha = al; ctx.textAlign = a; ctx.font = `400 ${s}px ${f}`; ctx.fillText(t, x, y); };
  T('Tenancy agreement', 105, 34, 13.2, 'Sign', 'center'); ctx.globalAlpha = 0.7; ctx.lineWidth = 0.45; ctx.strokeStyle = INK; ctx.beginPath(); ctx.moveTo(46, 41.4); ctx.lineTo(164, 41.4); ctx.moveTo(46, 42.6); ctx.lineTo(164, 42.6); ctx.stroke();
  T('for the small flat on the second floor, with the big window', 105, 51, 5.0, 'Sign', 'center', 0.8); T('between', 22, 68, 5.0, 'Sign', 'left', 0.75); T('Daifuku', 45, 68, 8.4, 'Hand'); T('(the landlord)', 78, 68, 5.0, 'Sign', 'left', 0.75); T('and', 22, 79, 5.0, 'Sign', 'left', 0.75); T('you', 45, 79, 8.4, 'Hand'); T('(the tenant)', 78, 79, 5.0, 'Sign', 'left', 0.75);
  const R = [['1.', 'The rent is nothing.'], ['2.', 'The tenant makes sweets. The landlord eats them.'], ['3.', 'Spilling is allowed. Burning is allowed.', 'Running out of sweets is not.'], ['4.', 'The shop opens when you feel like it.'], ['5.', 'Some doors here go further than you think.', 'Kindly close them behind you.']]; let y = 98;
  for (const [n, a, b] of R) { T(n, 22, y, 6.4); T(a, 34, y, 6.4); if (b) { y += 9; T(b, 34, y, 6.4); } y += 13.6; }
  // a dorayaki, drawn by the landlord to show which kind
  ctx.globalAlpha = 0.85; ctx.strokeStyle = INK; ctx.lineCap = 'round'; ctx.lineWidth = 0.55; ctx.save(); ctx.translate(178, 208); const wob = (r0, r1, k) => { ctx.beginPath(); for (let i = 0; i <= 60; i++) { const a = i / 60 * 6.2832, q = 1 + 0.018 * Math.sin(a * 3 + k) + 0.012 * Math.sin(a * 5 + k * 2); ctx[i ? 'lineTo' : 'moveTo'](Math.cos(a) * r0 * q, Math.sin(a) * r1 * q); } ctx.stroke(); }; wob(13, 11.6, 1); ctx.beginPath(); ctx.arc(1.5, 1.6, 14.2, -0.75, 1.5); ctx.stroke(); ctx.fillStyle = INK; for (const s of [-1, 1]) { ctx.beginPath(); ctx.arc(s * 4, 0, 0.95, 0, 7); ctx.fill(); } ctx.beginPath(); ctx.moveTo(-1.2, 2.1); ctx.lineTo(1.2, 2.0); ctx.stroke(); ctx.restore(); T('this kind', 178, 227, 5.0, 'Hand', 'center', 0.8);
  ctx.globalAlpha = 0.75; ctx.lineWidth = 0.35; ctx.beginPath(); ctx.moveTo(LINE.x0, LINE.y); ctx.lineTo(LINE.x1, LINE.y); ctx.stroke(); T('the tenant', LINE.x0, LINE.y + 6.5, 4.4, 'Sign', 'left', 0.7); T('the landlord', 178, 262, 4.4, 'Sign', 'center', 0.7);
  ctx.restore();
}
/** his paw, in red ink */
export function stampPaw(ctx, k = 1) {
  ctx.save(); ctx.scale(MM, MM); ctx.translate(178, 243); ctx.rotate(-0.18); ctx.globalCompositeOperation = 'multiply'; ctx.fillStyle = ROSE; ctx.globalAlpha = 0.86 * k; const e = (x, y, a, b, r = 0) => { ctx.beginPath(); ctx.ellipse(x, y, a, b, r, 0, 7); ctx.fill(); };
  ctx.beginPath(); ctx.moveTo(0, -1.4); ctx.bezierCurveTo(5, -2.0, 8.4, 3.0, 7.0, 6.6); ctx.bezierCurveTo(5.8, 9.4, 2.6, 7.2, 0, 7.2); ctx.bezierCurveTo(-2.6, 7.2, -5.8, 9.4, -7.0, 6.6); ctx.bezierCurveTo(-8.4, 3.0, -5, -2.0, 0, -1.4); ctx.fill(); e(-7.9, -2.4, 2.1, 3.0, -0.5); e(-3.0, -6.0, 2.2, 3.3, -0.14); e(3.0, -6.0, 2.2, 3.3, 0.14); e(7.9, -2.4, 2.1, 3.0, 0.5);
  ctx.globalCompositeOperation = 'destination-out'; ctx.globalAlpha = 0; let n = 5; const r = () => ((n = (n * 16807) % 2147483647) - 1) / 2147483646; ctx.globalCompositeOperation = 'screen'; ctx.fillStyle = '#d9c9a6'; for (let i = 0; i < 420; i++) { ctx.globalAlpha = r() * 0.5; e((r() - 0.5) * 21, (r() - 0.35) * 20, r() * 0.35, r() * 0.22, r() * 3); } ctx.restore();      // dry fur leaves gaps
}
/** Nobody has ever read this far. Letters of two millimetres, on a strip of their own so that they stay sharp when you finally look. */
export const SMALL = { x: 20, y: 274.4, w: 122, h: 13.2 };
function drawSmall(ctx, w) {
  const k = w / SMALL.w; ctx.scale(k, k); ctx.fillStyle = INK; ctx.globalAlpha = 0.9; ctx.font = '400 2.42px Sign'; ctx.textBaseline = 'alphabetic';
  ['The tenant agrees, by signing, to be a dorayaki: at once, all the way through, and for good.', 'The landlord is not to blame for the smell of honey, for ants, or for hungry looks.', 'No refunds.'].forEach((t, i) => ctx.fillText(t, 2, 4 + i * 3.7));
}
function drawCard(ctx, w, h) {
  ctx.fillStyle = '#efe0c0'; ctx.fillRect(0, 0, w, h); ctx.save(); ctx.translate(w / 2, h / 2); ctx.rotate(Math.PI / 2); ctx.fillStyle = INK; ctx.textAlign = 'center'; ctx.font = '400 50px Sign'; ctx.fillText('Bean cake club', 0, -h * 0.0 - 96); ctx.font = '400 25px Sign'; ctx.globalAlpha = 0.75; ctx.fillText('the tenth is free', 0, -60); ctx.globalAlpha = 1;
  for (let i = 0; i < 10; i++) { const x = (i % 5 - 2) * 92, y = 8 + (i > 4 ? 88 : 0); ctx.strokeStyle = 'rgba(42,38,32,.5)'; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(x, y, 33, 0, 7); ctx.stroke(); if (i < 9) { ctx.save(); ctx.translate(x + Math.sin(i * 7) * 5, y + Math.cos(i * 5) * 4); ctx.rotate(Math.sin(i * 3) * 0.5); ctx.fillStyle = ROSE; ctx.globalAlpha = 0.78; ctx.beginPath(); ctx.arc(0, 0, 27, 0, 7); ctx.fill(); ctx.fillStyle = '#efe0c0'; for (const s of [-1, 1]) { ctx.beginPath(); ctx.arc(s * 9, -1, 3.4, 0, 7); ctx.fill(); } ctx.fillRect(-4, 6, 8, 2.6); ctx.restore(); } } ctx.restore();
}

export class Papers {
  async load() {
    const g = (await loadGLTF('/assets/models/contract.glb')).scene.clone(true), P = {}; g.traverse((o) => { P[o.name] = o; if (o.isMesh) { o.castShadow = o.receiveShadow = true; } }); this.P = P;
    const own = (n) => { const o = P['Prop_' + n]; o.removeFromParent(); o.position.set(0, 0, 0); return o; }; this.sheet = own('Contract'); this.pen = own('Pen'); this.wallet = own('Wallet'); this.moth = own('Moth'); this.candle = own('Candle'); this.floss = own('Floss');
    this.page = canvasMaterial(P.Contract_Sheet, W, H, { rough: 0.94 }); this.page.tex.flipY = false; this.page.tex.anisotropy = 16; await drawContract(this.page.ctx); this.page.tex.needsUpdate = true;
    const card = canvasMaterial(P.Wallet_Card, 400, 640, { rough: 0.7 }); card.tex.flipY = false; drawCard(card.ctx, 400, 640); card.tex.needsUpdate = true; this.flap(0);
    const lay = (tex, x, y, w, h, order, rough) => { const q = new THREE.Mesh(new THREE.PlaneGeometry(w / 1000, h / 1000).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ map: tex, transparent: true, roughness: rough, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -6, polygonOffsetUnits: -6 })); q.position.set((x + w / 2 - 105) / 1000, 0.0022, (y + h / 2 - 148.5) / 1000); q.receiveShadow = true; q.renderOrder = order; this.sheet.add(q); return q; };
    const f = document.createElement('canvas'); f.width = 3072; f.height = Math.round(3072 * SMALL.h / SMALL.w); drawSmall(f.getContext('2d'), f.width); this.ftex = new THREE.CanvasTexture(f); this.ftex.colorSpace = THREE.SRGBColorSpace; this.ftex.anisotropy = 16; lay(this.ftex, SMALL.x, SMALL.y, SMALL.w, SMALL.h, 1, 0.9).position.y = 0.0046;
    // what you write lies on a strip of its own, so a stroke does not redraw the whole page
    const s = this.sign = document.createElement('canvas'); s.width = 1280; s.height = 420; this.sctx = s.getContext('2d'); this.stex = new THREE.CanvasTexture(s); this.stex.colorSpace = THREE.SRGBColorSpace; this.stex.anisotropy = 8;
    const w = LINE.x1 - LINE.x0 + 10, h = w * s.height / s.width; this.box = { x: (LINE.x0 - 5 - 105) / 1000, z: (LINE.y - h * 0.74 - 148.5) / 1000, w: w / 1000, h: h / 1000 }; lay(this.stex, LINE.x0 - 5, LINE.y - h * 0.74, w, h, 2, 0.5); this.drawn = 0; return this;
  }
  /** 0 shut .. 1 open */
  flap(k) { this.P.Wallet_Lid.rotation.z = -Math.PI * (1 - k) - 0.10 * k; this.P.Wallet_Lid.position.set(-0.0015 * k, 0.0118 * (1 - k), 0); }
  /** 0 in .. 1 out, with the little spring in the knob */
  click(out, press = 0) { this.P.Pen_Nib.position.y = out ? 0 : 0.0042; this.P.Pen_Plunger.position.y = -(out ? 0.0036 : 0) - press * 0.002; this.out = out; }
  /** ink from one spot on the strip to the next: fast is thin, slow is wet */
  ink(a, b, dt) {
    const c = this.sctx, K = this.sign.width / this.box.w, d = Math.hypot(b.x - a.x, b.z - a.z), v = d / Math.max(dt, 1e-3), w = THREE.MathUtils.clamp(8.2 - v * 13, 4.2, 8.2); this.lw = this.lw ? this.lw + (w - this.lw) * 0.35 : w; c.strokeStyle = c.fillStyle = BLUE; c.lineCap = c.lineJoin = 'round'; c.globalAlpha = 0.93; c.lineWidth = this.lw; c.beginPath(); c.moveTo(a.x * K, a.z * K); c.lineTo(b.x * K, b.z * K); c.stroke(); this.drawn += d; this.stex.needsUpdate = true;
  }
  dot(p) { const c = this.sctx, K = this.sign.width / this.box.w; c.fillStyle = BLUE; c.globalAlpha = 0.95; c.beginPath(); c.arc(p.x * K, p.z * K, 4.6, 0, 7); c.fill(); this.stex.needsUpdate = true; }
  wipe() { this.sctx.clearRect(0, 0, this.sign.width, this.sign.height); this.stex.needsUpdate = true; this.drawn = 0; }
  paw() { stampPaw(this.page.ctx); this.page.tex.needsUpdate = true; }
  /** your name, kept: it goes in the notebook later */
  picture() { const c = document.createElement('canvas'); c.width = 640; c.height = 210; c.getContext('2d').drawImage(this.sign, 0, 0, 640, 210); return c.toDataURL('image/webp', 0.8); }
  dispose() { for (const o of [this.sheet, this.pen, this.wallet, this.moth, this.candle]) o.removeFromParent(); this.page.tex.dispose(); this.ftex.dispose(); this.stex.dispose(); }
}
