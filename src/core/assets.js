import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { HDRLoader } from 'three/addons/loaders/HDRLoader.js';

export const manager = new THREE.LoadingManager();
const gltf = new GLTFLoader(manager);
gltf.setMeshoptDecoder(MeshoptDecoder);
const hdr = new HDRLoader(manager);
const tex = new THREE.TextureLoader(manager);
const cache = new Map();

export function onProgress(fn) {
  manager.onProgress = (url, loaded, total) => fn(loaded / Math.max(1, total), url, loaded, total);
}

export function loadGLTF(url) {
  if (!cache.has(url)) cache.set(url, gltf.loadAsync(url).then((g) => {
    // closed solids are one-sided (tools/solid_sides.mjs); three would then cast shadows from their far side only,
    // which lifts them off the table. Both sides cast, as before.
    g.scene.traverse((o) => { if (o.isMesh && !o.isSkinnedMesh) o.geometry.userData.still = true; });       // pointing at it may use an index (core/pointing.js)
    g.scene.traverse((o) => { if (o.isMesh) for (const m of [o.material].flat()) if (m.side === THREE.FrontSide) m.shadowSide = THREE.DoubleSide; });
    g.parser = null;      // it holds on to the whole file and every decoded buffer, and nobody asks it anything again
    return g;
  }));
  return cache.get(url);
}

export async function loadHDR(url) {
  if (!cache.has(url)) cache.set(url, hdr.loadAsync(url).then((t) => {
    t.mapping = THREE.EquirectangularReflectionMapping;
    // a photographed sun is ~80,000: past half-float range it becomes Infinity, and any blur of it (PMREM,
    // reflection capture, bloom) turns into NaN that blacks out the frame. The sun itself is a light anyway.
    const d = t.image.data;
    if (d instanceof Uint16Array) { const lim = THREE.DataUtils.toHalfFloat(4000); for (let i = 0; i < d.length; i++) if (d[i] > lim) d[i] = lim; }
    else if (d) for (let i = 0; i < d.length; i++) if (!(d[i] <= 4000)) d[i] = 4000;
    t.needsUpdate = true;
    return t;
  }));
  return cache.get(url);
}

export function loadTex(url, { srgb = true, repeat = false, aniso = 8 } = {}) {
  const key = url + srgb + repeat;
  if (!cache.has(key)) {
    const t = tex.load(url);
    if (srgb) t.colorSpace = THREE.SRGBColorSpace;
    if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.anisotropy = aniso;
    cache.set(key, t);
  }
  return cache.get(key);
}

/** Blender Z-up coordinate -> three Y-up */
export const B = (x, y, z) => new THREE.Vector3(x, z, -y);
