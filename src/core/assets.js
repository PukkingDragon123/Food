import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { HDRLoader } from 'three/addons/loaders/HDRLoader.js';

export const manager = new THREE.LoadingManager();
const gltf = new GLTFLoader(manager);
const hdr = new HDRLoader(manager);
const tex = new THREE.TextureLoader(manager);
const cache = new Map();

export function onProgress(fn) {
  manager.onProgress = (url, loaded, total) => fn(loaded / Math.max(1, total), url);
}

export function loadGLTF(url) {
  if (!cache.has(url)) cache.set(url, gltf.loadAsync(url));
  return cache.get(url);
}

export async function loadHDR(url) {
  if (!cache.has(url)) cache.set(url, hdr.loadAsync(url).then((t) => { t.mapping = THREE.EquirectangularReflectionMapping; return t; }));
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
