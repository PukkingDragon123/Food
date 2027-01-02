import * as THREE from 'three';
import { write, pen, RED, PENCIL } from '../ui/sheet.js';
import { img } from '../ui/pages.js';
import { NAMES, RECIPES } from '../game/paper.js';

/**
 * A recipe somebody brought from home: written on whatever they had there. A little stiff, a little bent, with a drawing of how it should look.
 * back: the colour of the card · print: what was printed on it before · by: who wrote it
 */
const PX = 720, PY = 1016; export const CW = 0.094, CH = CW * PY / PX;
/** what the dish needs and this kitchen never had: they bring that too. gift('Stamp') -> thing(s) */
export const gift = (name, rot = 0, scale = 1) => async (s) => { const { moreKit } = await import('../game/more/play.js'); await moreKit(s.k.kit); const o = s.k.kit.make(name), g = new THREE.Group(); o.visible = true; o.position.set(0, 0, 0); o.rotation.set(0, rot, 0); o.scale.setScalar(scale); g.add(o); return g; };

export async function recipeCard(id, { back = '#cbb78c', print = '', by = '', note = '' } = {}) {
  const cv = Object.assign(document.createElement('canvas'), { width: PX, height: PY }), x = cv.getContext('2d'), R = RECIPES[id], d = await img(`/assets/ui/dish_${id}.webp`); await document.fonts.load('600 40px Hand').catch(() => {});
  x.fillStyle = back; x.fillRect(0, 0, PX, PY); let q = 7; const rnd = () => (q = (q * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < 5200; i++) { const a = rnd() * 7, u = rnd() * PX, v = rnd() * PY, l = 3 + rnd() * 13; x.strokeStyle = rnd() < 0.55 ? `rgba(66,44,18,${0.03 + rnd() * 0.10})` : `rgba(255,240,205,${0.04 + rnd() * 0.12})`; x.lineWidth = 0.8 + rnd(); x.beginPath(); x.moveTo(u, v); x.quadraticCurveTo(u + Math.cos(a) * l, v + Math.sin(a) * l, u + Math.cos(a + 0.7) * l * 1.7, v + Math.sin(a + 0.7) * l * 1.7); x.stroke(); }
  if (print) { x.save(); x.translate(PX * 0.5, PY * 0.52); x.rotate(-0.10); x.fillStyle = 'rgba(48,38,20,.13)'; x.textAlign = 'center'; x.font = '400 150px "Young Serif", serif'; print.split('|').forEach((s, i, a) => x.fillText(s, 0, (i - (a.length - 1) / 2) * 190 + 50)); x.restore(); }
  { const g = x.createRadialGradient(PX / 2, PY / 2, PX * 0.42, PX / 2, PY / 2, PX * 0.86); g.addColorStop(0, 'rgba(60,38,14,0)'); g.addColorStop(1, 'rgba(60,38,14,.30)'); x.fillStyle = g; x.fillRect(0, 0, PX, PY); }
  write(x, NAMES[id], PX / 2, 112, { size: 66, align: 'center', seed: 5, fit: PX - 110 }); pen(x, [[130, 142], [300, 134], [PX - 140, 146]], { color: RED, width: 5 });
  if (d) { const k = Math.min(330 / d.width, 330 / d.height); x.drawImage(d, PX / 2 - d.width * k / 2, 330 - d.height * k / 2, d.width * k, d.height * k); }
  R.items.slice(0, 5).forEach(([, en, n], i) => { const y = 580 + i * 58; write(x, en, 92, y, { size: 42, seed: 40 + i, fit: 380 }); write(x, n, PX - 92, y, { size: 38, align: 'right', seed: 60 + i, color: PENCIL, fit: 190 }); });
  if (note) write(x, note, 92, 912, { size: 36, seed: 81, color: PENCIL, fit: PX - 180 }); if (by) write(x, by, PX - 92, 968, { size: 46, align: 'right', seed: 83, color: RED });
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  // torn out by hand, and it has been in a pocket
  const g = new THREE.PlaneGeometry(CW, CH, 28, 38).rotateX(-Math.PI / 2), p = g.attributes.position, u = g.attributes.uv; for (let i = 0; i < p.count; i++) { let a = p.getX(i), b = p.getZ(i); const ex = Math.abs(a) > CW / 2 - 1e-5, ez = Math.abs(b) > CH / 2 - 1e-5; if (ex) a -= Math.sign(a) * (0.0005 + 0.0006 * Math.sin(b * 620) * Math.sin(b * 233 + 1)); if (ez) b -= Math.sign(b) * (0.0005 + 0.0007 * Math.sin(a * 540 + 2) * Math.sin(a * 197)); p.setXYZ(i, a, 0.0006 + 0.0022 * (2 * a / CW) ** 2 + 0.0016 * Math.exp(-(((b - 0.004) / 0.004) ** 2)) * 0.6 + 0.0004 * Math.sin(a * 90 + b * 60), b); u.setXY(i, a / CW + 0.5, 0.5 - b / CH); } g.computeVertexNormals();
  const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ map: t, roughness: 0.94, side: THREE.DoubleSide, envMapIntensity: 0.7 })); m.castShadow = m.receiveShadow = true; m.name = 'Prop_Recipe'; m.userData.keep = true; m.userData.cloth = true; return m;
}
