import * as THREE from 'three';
import { loadGLTF } from '../core/assets.js';
import { NAMES } from './paper.js';
import { url } from '../ui/icons.js';

/** Recipe magnets: a porcelain tile in a walnut frame, painted with the finished dish and its name. */
let geo = null, flat = null;
const image = (src) => new Promise((res) => { const i = new Image(); i.onload = () => res(i); i.onerror = () => res(null); i.src = src; });

export async function loadMagnets() {
  if (geo) return;
  const [g, f] = await Promise.all([loadGLTF('/assets/models/magnet.glb'), image(url('card_flat'))]); flat = f;
  g.scene.updateMatrixWorld(true); g.scene.traverse((o) => { if (o.isMesh && !geo) { geo = o.geometry.clone().applyMatrix4(o.matrixWorld); geo.rotateX(Math.PI / 2); } });
}

export function makeMagnet(id) {
  const W = 680, H = 460, c = document.createElement('canvas'); c.width = W; c.height = H; const x = c.getContext('2d'), tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8; tex.flipY = false;
  const paint = async () => {
    if (flat) x.drawImage(flat, 0, 0, W, H); const d = await image(url('dish_' + id));
    if (d) { const k = Math.min(440 / d.width, 292 / d.height); x.save(); x.shadowColor = 'rgba(80,40,18,.45)'; x.shadowBlur = 16; x.shadowOffsetY = 9; x.drawImage(d, W / 2 - d.width * k / 2, 182 - d.height * k / 2, d.width * k, d.height * k); x.restore(); }
    await document.fonts.load('50px Sign'); let s = 58; do { x.font = `${--s}px Sign`; } while (x.measureText(NAMES[id]).width > 540); x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillStyle = '#20397c'; x.fillText(NAMES[id], W / 2, 376); tex.needsUpdate = true;
  };
  paint();
  const m = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ map: tex, roughness: 0.62, emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: 0.16 })), root = new THREE.Group(); m.scale.setScalar(0.43); m.castShadow = m.receiveShadow = true; root.add(m); root.name = 'Magnet_' + id; root.userData.recipe = id; return root;
}
