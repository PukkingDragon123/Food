import * as THREE from 'three';

/**
 * The only "screen" in the game is a sheet of paper you hold up: the recipe before you cook it, the same recipe with its ticks
 * while you do, and the slip you get when the dish is finished. It is a real sheet in the room, lit by the room.
 */
const W = 1080, H = 1480, INK = '#15121b', PENCIL = '#4d453a', RED = '#a01c12';
const FONT = (s) => `600 ${s}px Hand, "Klee One", cursive`;
const pics = new Map(), load = (src) => { if (!pics.has(src)) pics.set(src, new Promise((res) => { const i = new Image(); i.onload = () => res(i); i.onerror = () => res(null); i.src = src; })); return pics.get(src); };
const rnd = (seed) => { let s = seed * 9301 + 49297; return () => (s = (s * 9301 + 49297) % 233280) / 233280; };

/** One line of handwriting: every word sits a hair off the line, as it does when you write. */
export function write(ctx, text, x, y, { size = 40, color = INK, align = 'left', seed = 1, fit = 0 } = {}) {
  ctx.font = FONT(size); if (fit) while (ctx.measureText(text).width > fit && size > 18) ctx.font = FONT(--size);
  const r = rnd(seed), sp = ctx.measureText(' ').width, words = text.split(' '), w = words.map((t) => ctx.measureText(t).width), total = w.reduce((a, b) => a + b, 0) + sp * (words.length - 1);
  let X = align === 'center' ? x - total / 2 : align === 'right' ? x - total : x; ctx.fillStyle = color; ctx.textBaseline = 'alphabetic';
  words.forEach((t, i) => { ctx.save(); ctx.translate(X, y + (r() - 0.5) * size * 0.07); ctx.rotate((r() - 0.5) * 0.016); ctx.globalAlpha *= 0.9 + r() * 0.1; ctx.fillText(t, 0, 0); ctx.strokeStyle = color; ctx.lineWidth = size * 0.036; ctx.lineJoin = 'round'; ctx.strokeText(t, 0, 0); ctx.restore(); X += w[i] + sp; });
  return total;
}
/** A pen line through some points, thicker where the hand slows down. */
export function pen(ctx, pts, { color = INK, width = 4, upto = 1, seed = 3 } = {}) {
  const c = new THREE.CatmullRomCurve3(pts.map(([x, y]) => new THREE.Vector3(x, y, 0))), n = 48, r = rnd(seed); ctx.strokeStyle = color; ctx.lineCap = 'round';
  for (let i = 0, a = c.getPoint(0); i < n * upto; i++) { const b = c.getPoint((i + 1) / n); ctx.lineWidth = width * (0.75 + 0.45 * Math.sin(i / n * Math.PI) + r() * 0.12); ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke(); a = b; }
}
const loop = (cx, cy, rx, ry, seed = 5) => { const r = rnd(seed); return Array.from({ length: 13 }, (_, i) => { const a = -2.3 + i / 11 * 6.283, k = 1 + (r() - 0.5) * 0.05 + i * 0.004; return [cx + Math.cos(a) * rx * k, cy + Math.sin(a) * ry * k]; }); };
export const tick = (x, y, s) => [[x - s * 0.45, y - s * 0.1], [x - s * 0.12, y + s * 0.28], [x + s * 0.7, y - s * 0.75]];

export async function paper(ctx, taped = false) {
  const p = await load('/assets/ui/paper.jpg'); ctx.fillStyle = '#efe6d2'; ctx.fillRect(0, 0, W, H);
  if (p) for (let y = 0; y < H; y += 740) for (let x = 0; x < W; x += 540) ctx.drawImage(p, x, y, 540, 740);
  for (const v of [0.5]) { const y = H * v, g = ctx.createLinearGradient(0, y - 16, 0, y + 16); g.addColorStop(0, 'rgba(90,66,36,0)'); g.addColorStop(0.46, 'rgba(90,66,36,.13)'); g.addColorStop(0.5, 'rgba(255,252,240,.55)'); g.addColorStop(1, 'rgba(255,252,240,0)'); ctx.fillStyle = g; ctx.fillRect(0, y - 16, W, 32); }     // it was folded once
  if (taped) { ctx.save(); ctx.translate(W / 2 + 14, 58); ctx.rotate(0.03); ctx.fillStyle = 'rgba(214,190,132,.86)'; ctx.shadowColor = 'rgba(60,40,10,.3)'; ctx.shadowBlur = 8; ctx.shadowOffsetY = 3; ctx.beginPath(); ctx.moveTo(-190, -46); for (let i = 0; i <= 9; i++) ctx.lineTo(190 + (i % 2 ? 7 : -5), -46 + i * 10); for (let i = 0; i <= 9; i++) ctx.lineTo(-190 + (i % 2 ? -7 : 5), 44 - i * 10); ctx.fill(); ctx.shadowColor = 'transparent'; ctx.fillStyle = 'rgba(255,246,214,.22)'; for (let i = 0; i < 40; i++) ctx.fillRect(-190 + i * 9.6, -46, 3, 90); ctx.restore(); }
}
/** The dish as a print stuck on with tape. */
async function photo(ctx, id, cx, cy, w, tilt) {
  const [dish, wood] = await Promise.all([load(`/assets/ui/dish_${id}.webp`), load('/assets/ui/bed_maple.webp')]), h = w * 0.86, m = w * 0.045;
  ctx.save(); ctx.translate(cx, cy); ctx.rotate(tilt); ctx.shadowColor = 'rgba(50,32,14,.42)'; ctx.shadowBlur = 20; ctx.shadowOffsetY = 9; ctx.fillStyle = '#f7f2e6'; ctx.fillRect(-w / 2 - m, -h / 2 - m, w + m * 2, h + m * 2); ctx.shadowColor = 'transparent';
  ctx.beginPath(); ctx.rect(-w / 2, -h / 2, w, h); ctx.save(); ctx.clip(); ctx.fillStyle = '#d8b98a'; ctx.fillRect(-w / 2, -h / 2, w, h); if (wood) ctx.drawImage(wood, -w / 2, -h / 2, w, h);
  if (dish) { const k = Math.min(w * 0.86 / dish.width, h * 0.84 / dish.height), dw = dish.width * k, dh = dish.height * k; ctx.shadowColor = 'rgba(48,24,6,.55)'; ctx.shadowBlur = 24; ctx.shadowOffsetY = 12; ctx.shadowOffsetX = 6; ctx.drawImage(dish, -dw / 2, -dh / 2, dw, dh); }
  ctx.restore(); ctx.fillStyle = 'rgba(228,206,150,.72)'; for (const [x, a] of [[-w * 0.44, -0.62], [w * 0.44, 0.6]]) { ctx.save(); ctx.translate(x, -h / 2 - m * 0.4); ctx.rotate(a); ctx.fillRect(-58, -17, 116, 34); ctx.restore(); }
  ctx.restore();
}
/** Read it, and at the bottom make up your mind; with `at` it is the working copy, ticked as far as you have got. */
const LACK = { azuki: /bean/i, shiroan: /bean/i, almonds: /almond/i, honey: /honey/i, lemon: /lemon/i, cherries: /cherr/i, strawberries: /strawberr/i, blueberries: /blueberr/i, muscat: /muscat|grape/i, mango: /mango/i };
async function drawRecipe(ctx, { id, R, at = null, short = null }) {
  await paper(ctx); await photo(ctx, id, 300, 292, 372, -0.045);
  write(ctx, R.name, 575, 150, { size: 62, fit: 440, seed: 11 }); pen(ctx, [[578, 176], [760, 171], [1000, 178]], { color: RED, width: 3.4 });
  const step = Math.min(56, 330 / R.items.length);
  R.items.forEach(([, en, q], i) => { const y = 236 + i * step; write(ctx, en, 580, y, { size: 35, seed: 20 + i, fit: 300 }); write(ctx, q, 1014, y, { size: 33, color: PENCIL, align: 'right', seed: 40 + i }); if (short && LACK[short].test(en)) { const w = Math.min(300, ctx.measureText(en).width + 14); pen(ctx, [[574, y - 9], [574 + w * 0.5, y - 14], [590 + w, y - 8]], { color: RED, width: 4.5, seed: 3 }); write(ctx, 'none left!', 612 + w, y + 2, { size: 34, color: RED, fit: 330 - w, seed: 8 }); } });
  const top = 668, gap = Math.min(at == null ? 106 : 122, (at == null ? 640 : 760) / R.steps.length);
  R.steps.forEach(([, en], i) => {
    const y = top + i * gap, done = at != null && i + 1 < at, now = at === i + 1; ctx.globalAlpha = done ? 0.5 : 1;
    write(ctx, `${i + 1}.`, 78, y, { size: 42, color: RED, seed: 60 + i }); write(ctx, en, 146, y, { size: 44, seed: 70 + i, fit: 860 }); ctx.globalAlpha = 1;
    if (done) pen(ctx, tick(52, y - 8, 40), { color: RED, width: 6, seed: i }); if (now) pen(ctx, [[146, y + 17], [420, y + 13], [Math.min(980, 160 + en.length * 21), y + 18]], { color: RED, width: 4, seed: i });
  });
}
export { INK, PENCIL, RED };
const CHOICES = { short: [{ v: 'go', text: 'the market has some', x: 740, y: 1392, w: 420 }, { v: false, text: 'put it back', x: 236, y: 1392, w: 190, soft: true }], note: [{ v: true, text: 'I will make it', x: 330, y: 1392, w: 330 }, { v: false, text: 'later', x: 900, y: 1392, w: 110, soft: true }], recipe: [{ v: true, text: "Let's make it", x: 760, y: 1392, w: 300 }, { v: false, text: 'put it back', x: 236, y: 1392, w: 190, soft: true }] };
async function drawSlip(ctx, { id, name, stars, line, gain }) {
  await paper(ctx); await photo(ctx, id, W / 2, 430, 640, 0.028); write(ctx, name, W / 2, 878, { size: 74, align: 'center', fit: 900, seed: 5 });
  for (let i = 0; i < 3; i++) { const cx = W / 2 + (i - 1) * 118, cy = 966, p = Array.from({ length: 6 }, (_, k) => { const a = -1.571 + k * 2.513; return [cx + Math.cos(a) * 42, cy + Math.sin(a) * 42]; }); ctx.globalAlpha = i < stars ? 1 : 0.22; for (let k = 0; k < 5; k++) pen(ctx, [p[k], [(p[k][0] + p[k + 1][0]) / 2 + 1.5, (p[k][1] + p[k + 1][1]) / 2 + 1], p[k + 1]], { color: i < stars ? RED : PENCIL, width: i < stars ? 6 : 3, seed: k + i }); ctx.globalAlpha = 1; }
  const words = line.split(' '), rows = ['']; ctx.font = FONT(44); for (const w of words) { if (ctx.measureText(rows.at(-1) + w).width > 820) rows.push(''); rows[rows.length - 1] += w + ' '; }
  rows.forEach((t, i) => write(ctx, t.trim(), W / 2, 1106 + i * 60, { size: 44, align: 'center', seed: 80 + i })); if (gain) write(ctx, `+ ${gain.toLocaleString('en-US')} yen`, W / 2, 1390, { size: 58, color: RED, align: 'center', seed: 9 });
}

export class Sheet {
  constructor(ov) { this.ov = ov; this.engine = ov.engine; this.open = null; }

  /** kind: recipe (choose), steps (look), slip (the end). Resolves with what was chosen. */
  async show(kind, data) {
    if (this.open && !this.open.leaving) return false; if (this.open) await this.open.gone;          // one sheet at a time: the next waits until this one is put down
    const { engine, ov } = this, cam = engine.camera, me = this.open = { kind }; me.gone = new Promise((r) => { me.bye = r; }); await document.fonts.load(FONT(40)).catch(() => {});
    const base = Object.assign(document.createElement('canvas'), { width: W, height: H }), cv = Object.assign(document.createElement('canvas'), { width: W, height: H }), ctx = cv.getContext('2d');
    await (data.draw || (kind === 'slip' ? drawSlip : drawRecipe))(base.getContext('2d'), data);
    const marks = (CHOICES[kind] || []).map((c) => ({ ...c, k: 0, to: 0 })), tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = engine.renderer.capabilities.getMaxAnisotropy();
    const draw = () => { ctx.drawImage(base, 0, 0); for (const m of marks) { write(ctx, m.text, m.x, m.y, { size: m.soft ? 38 : 54, color: m.soft ? PENCIL : INK, align: 'center', seed: 3 }); if (m.k > 0.02) pen(ctx, m.soft ? [[m.x - m.w / 2, m.y + 16], [m.x, m.y + 12], [m.x + m.w / 2, m.y + 17]] : loop(m.x, m.y - 17, m.w * 0.70, 58), { color: RED, width: m.soft ? 4 : 6, upto: m.k }); } tex.needsUpdate = true; }; draw();
    // the sheet itself: a little curl from being held, one corner lifting
    const h = 0.148, w = h * W / H, geo = new THREE.PlaneGeometry(w, h, 24, 32), p = geo.attributes.position, z0 = new Float32Array(p.count);
    for (let i = 0; i < p.count; i++) { const u = p.getX(i) / w * 2, v = p.getY(i) / h * 2; z0[i] = -0.0035 * u * u - 0.0016 * v * v + 0.006 * Math.max(0, u + v - 1.25) ** 2 + 0.004 * Math.max(0, -u - v - 1.3) ** 2; p.setZ(i, z0[i]); } geo.computeVertexNormals();
    const mat = new THREE.MeshStandardMaterial({ map: tex, alphaTest: 0.5, roughness: 0.94, metalness: 0, side: THREE.DoubleSide, emissiveMap: tex, color: 0xcfc6b6, emissive: 0xffffff, emissiveIntensity: 0.13 }), mesh = new THREE.Mesh(geo, mat), rig = new THREE.Group(); mesh.frustumCulled = false; rig.add(mesh);
    if (!cam.parent) (window.game?.apartment.scene || engine.scene).add(cam); cam.add(rig);
    const coc = engine.dof?.cocMaterial, was = coc && [coc.focusDistance, coc.focusRange, engine.dof.bokehScale];
    const lamps = [], at = cam.getWorldPosition(new THREE.Vector3()), lp = new THREE.Vector3(); engine.scene.traverse((l) => { if (l.isPointLight && l.getWorldPosition(lp).distanceTo(at) < 0.7) lamps.push([l, l.intensity]); });       // a lamp at your shoulder would burn the page out
    const veil = document.createElement('div'); veil.className = 'hold'; ov.hud.appendChild(veil); ov._ui(veil); const ray = new THREE.Raycaster(), ndc = new THREE.Vector2(), P = { x: 0, y: 0 }; let on = null;
    const hit = (e) => { ndc.set(e.clientX / innerWidth * 2 - 1, 1 - e.clientY / innerHeight * 2); P.x = ndc.x; P.y = ndc.y; ray.setFromCamera(ndc, cam); const q = ray.intersectObject(mesh)[0]; if (!q) return { off: true }; const X = q.uv.x * W, Y = (1 - q.uv.y) * H; return { mark: marks.find((m) => Math.abs(X - m.x) < m.w * 0.72 && Y > m.y - 86 && Y < m.y + 46) || null }; };
    const cursor = document.getElementById('cursor'); let t = 0, k = 0, want = 1, rx = 0, ry = 0, done;
    const end = (v) => { if (want === 0) return; want = 0; me.leaving = true; veil.remove(); cursor.classList.remove('hover'); ov.audio?.play(v === true ? 'plate_set' : 'page_turn', { vol: 0.32, rate: 1.25 }); done(v); };
    const got = new Promise((res) => { done = res; }); me.end = end;
    veil.addEventListener('pointermove', (e) => { const m = hit(e).mark || null; if (m !== on) { on = m; cursor.classList.toggle('hover', !!m); for (const x of marks) x.to = x === m ? 1 : 0; if (m) ov.audio?.play('cloth', { vol: 0.12, rate: 1.7 }); } });
    veil.addEventListener('click', (e) => { if (k < 0.7) return; const q = hit(e); if (q.mark) end(q.mark.v); else if (!marks.length || q.off) end(false); });
    const key = (e) => { if (want === 0) return; if (e.key === 'Enter') end(kind === 'short' ? 'go' : kind === 'recipe' || kind === 'note'); else if (e.key === 'Escape' || (e.key === 'Tab' && kind === 'steps')) end(false); else return; e.preventDefault(); e.stopImmediatePropagation(); }; addEventListener('keydown', key, true);
    ov.audio?.play('page_turn', { vol: 0.34, rate: 1.05 });
    const frame = (dt) => {
      dt = Math.min(dt, 0.05); t += dt; k += (want - k) * (1 - Math.exp(-dt * (want ? 8.5 : 12)));
      const D = 0.118, th = Math.tan(cam.fov * Math.PI / 360), s = Math.min(2 * D * th * 0.93 / h, 2 * D * th * cam.aspect * 0.9 / w); rig.scale.setScalar(s);        // it fills the height of the view whatever the lens
      rx += (-P.y * 0.07 - rx) * Math.min(1, dt * 6); ry += (P.x * 0.09 - ry) * Math.min(1, dt * 6); const e = 1 - k;
      rig.position.set(e * 0.014, -e * h * s * 1.25 + Math.sin(t * 1.1) * 0.0002, -D); rig.rotation.set(rx - e * 0.75, ry + e * 0.25, e * -0.16 + Math.sin(t * 0.8) * 0.003);
      if (coc) { coc.focusDistance = THREE.MathUtils.lerp(was[0], D, k); coc.focusRange = THREE.MathUtils.lerp(was[1], 0.09, k); engine.dof.bokehScale = THREE.MathUtils.lerp(was[2], 2.2, k); }
      for (const [l, i] of lamps) l.intensity = i * (1 - k);
      let dirty = false; for (const m of marks) { const n = m.k + (m.to - m.k) * (1 - Math.exp(-dt * 9)); if (Math.abs(n - m.k) > 0.002) { m.k = n; dirty = true; } } if (dirty) draw();
      if (want === 0 && k < 0.02) { engine.late.delete(frame); removeEventListener('keydown', key, true); rig.removeFromParent(); for (const [l, i] of lamps) l.intensity = i; geo.dispose(); mat.dispose(); tex.dispose(); if (coc) [coc.focusDistance, coc.focusRange, engine.dof.bokehScale] = was; this.open = null; me.bye(); }
    };
    engine.late.add(frame); return got;
  }
  close() { this.open?.end?.(false); }
}

/** The pad on the table: the same recipe in small, a tick for every step behind you. */
export async function drawPad(ctx, w, h, data) { const c = Object.assign(document.createElement('canvas'), { width: W, height: H }); await document.fonts.load(FONT(40)).catch(() => {}); await drawRecipe(c.getContext('2d'), data); ctx.drawImage(c, 0, 0, w, h); }
