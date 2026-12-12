import * as THREE from 'three';
import { loadGLTF } from '../core/assets.js';

/**
 * Hand-modelled cookie props (tools/blender/build_props.py -> props.glb).
 * Every prop is an empty 'Prop_<Name>' with tagged children; make() returns a placeable wrapper whose
 * origin sits on the support surface, with named parts in .parts and Blender tags in .tags.
 */
export class PropKit {
  constructor(engine) { this.engine = engine; this.src = {}; }

  async load() {
    const g = await loadGLTF('/assets/models/props.glb');
    const aniso = this.engine.renderer.capabilities.getMaxAnisotropy();
    g.scene.traverse((o) => {
      if (o.name.startsWith('Prop_')) this.src[o.name.slice(5)] = o;
      if (!o.isMesh) return;
      o.castShadow = true; o.receiveShadow = true;
      const mats = Array.isArray(o.material) ? o.material : [o.material];
      for (const m of mats) {
        if (m.map) m.map.anisotropy = Math.min(8, aniso);
        if (m.name === 'P_PET') {           // thin clear plastic: reflections, no fog of stacked alpha
          m.transparent = true; m.depthWrite = false; m.opacity = 0.16; m.roughness = 0.06;
          m.envMapIntensity = 1.6; o.castShadow = false; o.renderOrder = 2;
        }
        if (/Steel|Chrome|TrayAlu|Tin/.test(m.name)) m.envMapIntensity = 1.35;
        if (m.name.startsWith('P_Print')) m.envMapIntensity = 0.9;
      }
    });
    await this._loadAlmonds(aniso);
    return this;
  }

  /** almonds.glb (tools/blender/build_almonds.py): slices cut from a scanned almond + the pantry bowl prop. */
  async _loadAlmonds(aniso) {
    this.almondSlices = [];
    const g = await loadGLTF('/assets/models/almonds.glb').catch(() => null);
    if (!g) return;
    g.scene.updateMatrixWorld(true);
    g.scene.traverse((o) => {
      if (o.name.startsWith('Prop_')) this.src[o.name.slice(5)] = o;
      if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; if (o.material.map) o.material.map.anisotropy = Math.min(8, aniso); }
      if (!/^Almond_Slice_\d+$/.test(o.name)) return;
      const part = {};
      const meshes = o.isMesh ? [o] : o.children.filter((c) => c.isMesh);
      for (const m of meshes) part[/Flesh/.test(m.material.name) ? 'flesh' : 'skin'] = m.geometry;
      part.mats = Object.fromEntries(meshes.map((m) => [/Flesh/.test(m.material.name) ? 'flesh' : 'skin', m.material]));
      part.geoBox = new THREE.Box3().setFromBufferAttribute(part.skin.attributes.position);
      if (part.flesh) part.geoBox.union(new THREE.Box3().setFromBufferAttribute(part.flesh.attributes.position));
      this.almondSlices.push(part);
    });
  }

  make(name) {
    const src = this.src[name];
    if (!src) throw new Error('missing prop ' + name);
    const body = src.clone(true);
    const wrap = new THREE.Group();
    wrap.name = name;
    body.position.set(0, src.position.y, 0);     // gallery slot removed; keep the authored lift above the surface
    wrap.add(body);
    wrap.body = body;
    wrap.tags = { ...src.userData };
    wrap.parts = {};
    body.traverse((o) => { if (o !== body && o.name) wrap.parts[o.name] = o; });
    return wrap;
  }
}

/** Swap a mesh's material for a canvas-backed print (recipe card, notepad page, scale display). */
export function canvasMaterial(mesh, w, h, { emissive = false, rough = 0.85, side = THREE.FrontSide } = {}) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  tex.flipY = false;                     // glTF UV convention
  const m = new THREE.MeshStandardMaterial({ map: tex, roughness: rough, metalness: 0, side });
  if (emissive) { m.emissiveMap = tex; m.emissive = new THREE.Color(1, 1, 1); m.emissiveIntensity = 0; }
  mesh.material = m;
  return { canvas: c, ctx: c.getContext('2d'), tex, mat: m };
}
