import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { tween, ease } from './motion.js';

/**
 * Caramel almond spines for the hedgehog cookies. Every slice is one of the real slices cut from the almond
 * scan (almonds.glb); each cookie keeps its own list of slice transforms (in the dough volume's local space)
 * and merges them into two meshes (scanned skin, almond flesh). Bites take out exactly the slices they reach.
 */
const UP = new THREE.Vector3(0, 1, 0);

function glaze(src, flesh) {
  const m = new THREE.MeshPhysicalMaterial({
    map: src?.map || null,
    color: new THREE.Color().setRGB(...(flesh ? [1.0, 0.9, 0.72] : [0.8, 0.67, 0.55]), THREE.SRGBColorSpace),
    roughness: flesh ? 0.4 : 0.46, clearcoat: 0.8, clearcoatRoughness: 0.16, envMapIntensity: 1.1,
  });
  const u = { uToast: { value: 0 } };
  m.userData.uniforms = u;
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uToast = u.uToast;
    sh.fragmentShader = sh.fragmentShader
      .replace('uniform vec3 diffuse;', 'uniform vec3 diffuse;\nuniform float uToast;')
      .replace('#include <map_fragment>', `#include <map_fragment>
        // caramel sets darker in the oven; the paler flesh takes the colour first
        diffuseColor.rgb *= mix(vec3(1.0), vec3(0.9, 0.74, 0.5), uToast);`);
  };
  return m;
}

export class AlmondSpines {
  constructor(kit) {
    this.parts = kit.almondSlices || [];
    this.mats = null;
  }

  get ok() { return this.parts.length > 0; }

  materials() {
    if (!this.mats) {
      const src = this.parts[0]?.mats || {};
      this.mats = { skin: glaze(src.skin, false), flesh: glaze(src.flesh, true) };
    }
    return this.mats;
  }

  /** Glaze a prop's almond meshes (the pantry bowl) with the same caramel. */
  coat(obj) {
    const M = this.materials();
    obj.traverse((o) => { if (o.isMesh && /Almond/.test(o.material.name)) o.material = /Flesh/.test(o.material.name) ? M.flesh : M.skin; });
  }

  setToast(t) { const M = this.materials(); M.skin.userData.uniforms.uToast.value = t; M.flesh.userData.uniforms.uToast.value = t; }

  /**
   * Press one slice in at surface point p with outward normal n (cookie-volume local). Slices lean back,
   * away from the face, overlapping like scales; a third of each slice sinks into the dough.
   */
  place(cookie, p, n, { rng = Math.random, spacing = 0.0019, scale, push = null } = {}) {
    if (!this.ok) return false;
    const list = cookie.almonds || (cookie.almonds = []);
    for (const a of list) if (a.p.distanceToSquared(p) < spacing * spacing) return false;
    const back = (cookie.back || new THREE.Vector3(0, 0, -1)).clone().setY(0).normalize();
    const nn = n.clone().normalize();
    // one lateral axis for the whole cookie: every slice is a blade in the side-to-side plane, so the
    // quills fan front-to-back like the real ones and read as spikes in profile
    const lat = new THREE.Vector3().crossVectors(UP, back).normalize();
    // pushed in point-out, raked back and up toward the crest
    const d = nn.clone().multiplyScalar(0.72).addScaledVector(back, 0.5 + rng() * 0.15).addScaledVector(UP, 0.3)
      .addScaledVector(lat, (rng() - 0.5) * 0.25).normalize();
    const z = new THREE.Vector3().crossVectors(d, lat).normalize();
    z.applyAxisAngle(d, (rng() - 0.5) * 0.7);
    if (z.dot(back) < 0) z.negate();
    const y = new THREE.Vector3().crossVectors(z, d).normalize();
    const t = Math.floor(rng() * this.parts.length);
    const part = this.parts[t];
    // ~8-11 mm slivers; thickness shrinks less so they stay real 0.6 mm slices instead of paper
    const sc = scale ?? 0.34 + rng() * 0.1;
    const L = (part.geoBox.max.x - part.geoBox.min.x) * sc;
    // a third of the sliver sits in the dough
    const pos = p.clone().addScaledVector(nn, -0.0003).addScaledVector(d, L * 0.1);
    const m = new THREE.Matrix4().makeBasis(d, y, z).scale(new THREE.Vector3(sc, sc * 0.85, Math.min(1, sc * 1.7))).setPosition(pos);
    const a = { t, m, p: p.clone(), c: pos }; list.push(a);
    if (push) this._push(cookie, a, d, L, push); else this.rebuild(cookie);
    return true;
  }

  /** Pushed in point first: it comes down along its own length and stops with a click. The rest are left alone until it is in. */
  _push(cookie, a, d, L, onIn) {
    const M = this.materials(), g = new THREE.Group(); a.fly = true; cookie.vol.group.add(g);
    for (const key of ['skin', 'flesh']) { const q = this.parts[a.t][key]; if (q) { const m = new THREE.Mesh(q, M[key]); m.matrixAutoUpdate = false; m.matrix.copy(a.m); m.castShadow = true; g.add(m); } }
    tween(0.15, (e) => g.position.copy(d).multiplyScalar(L * 0.95 * (1 - e)), ease.in).then(() => { a.fly = false; onIn(); g.removeFromParent(); this.rebuild(cookie); });
  }

  rebuild(cookie) {
    const list = cookie.almonds || [];
    const M = this.materials();
    for (const key of ['skin', 'flesh']) {
      const geos = [];
      for (const a of list) { if (a.fly) continue; const g = this.parts[a.t][key]; if (g) geos.push(g.clone().applyMatrix4(a.m)); }
      const name = 'almond_' + key;
      let mesh = cookie.vol.group.getObjectByName(name);
      if (!geos.length) { if (mesh) { mesh.geometry.dispose(); mesh.removeFromParent(); } continue; }
      const merged = mergeGeometries(geos, false);
      geos.forEach((g) => g.dispose());
      if (!mesh) {
        mesh = new THREE.Mesh(merged, M[key]);
        mesh.name = name; mesh.castShadow = true; mesh.receiveShadow = true;
        cookie.vol.group.add(mesh);
      } else { mesh.geometry.dispose(); mesh.geometry = merged; }
    }
  }

  /** Follow the oven's spread/sink (same warp as finishBake) so spines stay seated in the risen dough. */
  follow(cookie, spread, sink) {
    const list = cookie.almonds;
    if (!list?.length) return;
    const g = cookie.vol.mesh.geometry; g.computeBoundingBox();
    const b = g.boundingBox, cx = (b.min.x + b.max.x) / 2, cz = (b.min.z + b.max.z) / 2;
    const mv = (v) => { v.x = cx + (v.x - cx) * (1 + spread); v.z = cz + (v.z - cz) * (1 + spread); v.y *= 1 - sink * 0.5; return v; };
    for (const a of list) {
      mv(a.p); mv(a.c);
      const pos = mv(new THREE.Vector3().setFromMatrixPosition(a.m));
      a.m.setPosition(pos);
    }
    this.rebuild(cookie);
  }

  /** A bite at c (local) with radius r takes the slices whose bodies it reaches; returns how many. */
  bite(cookie, c, r) {
    const list = cookie.almonds;
    if (!list?.length) return 0;
    const keep = list.filter((a) => a.c.distanceTo(c) > r * 1.05 && a.p.distanceTo(c) > r * 0.95);
    const gone = list.length - keep.length;
    if (gone) { cookie.almonds = keep; this.rebuild(cookie); }
    return gone;
  }

  /** Dev/test: cover the back of a domed cookie the way a careful hand would. */
  autoPlace(cookie, surface, count = 34, rng = Math.random) {
    let tries = 0;
    const placed = [];
    while (placed.length < count && tries++ < count * 30) {
      const hit = surface(rng);
      if (hit && this.place(cookie, hit.p, hit.n, { rng })) placed.push(hit);
    }
    return placed;
  }
}
