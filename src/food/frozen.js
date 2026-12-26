import * as THREE from 'three';
import { createDoughMaterial } from './doughMaterial.js';
import { pack, unpack } from '../core/save.js';

/**
 * A finished dish as one file: every mesh on the plate exactly as it was sculpted, baked and decorated, without the
 * voxels behind it. Dough keeps its per-vertex colour, paint and bake; fruit and plates point back at the kit's own
 * materials. Used for the title table.
 */
const PARAMS = ['roughness', 'metalness', 'clearcoat', 'clearcoatRoughness', 'sheen', 'sheenRoughness', 'specularIntensity', 'ior', 'transmission', 'thickness', 'opacity', 'transparent', 'depthWrite', 'side', 'envMapIntensity', 'emissiveIntensity', 'iridescence'];
const COLORS = ['color', 'sheenColor', 'emissive', 'attenuationColor', 'specularColor'];

/** Kit materials and geometries by a stable name: prop, then order of appearance. */
function kitMaterials(kit) {
  const byKey = new Map(), byMat = new Map(), geos = new Map(), byGeo = new Map();
  for (const name of Object.keys(kit.src).sort()) {
    let n = 0, gi = 0;
    kit.src[name].traverse((o) => { if (o.isMesh) { const k = `${name}#${gi++}`; geos.set(k, o.geometry); if (!byGeo.has(o.geometry)) byGeo.set(o.geometry, k); } });
    kit.src[name].traverse((o) => { if (o.isMesh) for (const m of [o.material].flat()) { const k = `${name}#${n++}`; byKey.set(k, m); if (!byMat.has(m)) byMat.set(m, k); } });
  }
  return { byKey, byMat, geos, byGeo };
}

export async function freeze(root, kit) {
  const { byMat, byGeo } = kitMaterials(kit), chunks = [], items = [], notes = [];
  let at = 0;
  const put = (arr) => { const u = new Uint8Array(arr.buffer, arr.byteOffset, arr.byteLength).slice(), a = at; chunks.push([a, u]); at += Math.ceil(u.length / 4) * 4; return a; };
  // 16 bits a component over its own range: a hundredth of a millimetre on a cake
  const quant = (attr) => {
    const n = attr.count, s = attr.itemSize, lo = Array(s).fill(Infinity), hi = Array(s).fill(-Infinity), out = new Uint16Array(n * s);
    for (let i = 0; i < n; i++) for (let k = 0; k < s; k++) { const v = attr.getComponent(i, k); if (v < lo[k]) lo[k] = v; if (v > hi[k]) hi[k] = v; }
    for (let i = 0; i < n; i++) for (let k = 0; k < s; k++) out[i * s + k] = hi[k] > lo[k] ? Math.round((attr.getComponent(i, k) - lo[k]) / (hi[k] - lo[k]) * 65535) : 0;
    return { at: put(out), n, s, lo, hi };
  };
  root.updateWorldMatrix(true, true);
  const inv = new THREE.Matrix4().makeTranslation(new THREE.Vector3().setFromMatrixPosition(root.matrixWorld)).invert();
  const meshes = [];
  root.traverseVisible((o) => { if (o.isMesh && o.geometry.attributes.position?.count) meshes.push(o); });
  for (const o of meshes) {
    const g = o.geometry, m = [o.material].flat()[0], it = { name: o.name, matrix: inv.clone().multiply(o.matrixWorld).toArray(), attrs: {}, cast: o.castShadow, receive: o.receiveShadow, order: o.renderOrder };
    if (byGeo.has(g)) it.geo = byGeo.get(g);                 // a strawberry is the kit's strawberry, only its place is kept
    else for (const [k, a] of Object.entries(g.attributes)) {
      if (k === 'aCol' || k === 'aPaint') it.attrs[k] = { raw: put(a.array), n: a.count, s: a.itemSize };
      else if (/^(position|normal|uv|color|tangent|aExt)$/.test(k)) it.attrs[k] = quant(a);
      else notes.push(`${o.name}: attribute ${k} dropped`);
    }
    if (g.index && !it.geo) it.index = { at: put(Uint32Array.from(g.index.array)), n: g.index.count };
    if (o.isInstancedMesh) { it.inst = { at: put(Float32Array.from(o.instanceMatrix.array.subarray(0, o.count * 16))), n: o.count }; if (o.instanceColor) it.instCol = put(Float32Array.from(o.instanceColor.array.subarray(0, o.count * 3))); }
    const par = {}; for (const k of PARAMS) if (m[k] !== undefined) par[k] = m[k]; for (const k of COLORS) if (m[k]) par[k] = m[k].toArray();
    if (m.userData.uniforms?.uSkin) {
      const u = {}; for (const [k, v] of Object.entries(m.userData.uniforms)) { const x = v.value; if (typeof x === 'number') u[k] = x; else if (x?.toArray && !x.isTexture) u[k] = x.toArray(); }
      it.dough = u; it.par = par;
    } else if (byMat.has(m)) it.kit = byMat.get(m);
    else { it.par = par; if (m.map || Object.hasOwn(m, 'onBeforeCompile')) notes.push(`${o.name}/${m.name || m.type}: texture or shader not kept`); }
    items.push(it);
  }
  const head = new TextEncoder().encode(JSON.stringify(items)), base = 8 + Math.ceil(head.length / 4) * 4, all = new Uint8Array(base + at);
  new DataView(all.buffer).setUint32(0, head.length, true); all.set(head, 8);
  for (const [a, u] of chunks) all.set(u, base + a);
  return { data: await pack(all), notes, meshes: items.length };
}

export async function thaw(data, kit) {
  const u8 = await unpack(new Uint8Array(data)), buf = u8.byteOffset || u8.buffer.byteLength !== u8.length ? u8.slice().buffer : u8.buffer;
  const len = new DataView(buf).getUint32(0, true), items = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 8, len))), base = 8 + Math.ceil(len / 4) * 4;
  const { byKey, geos } = kitMaterials(kit), root = new THREE.Group();
  for (const it of items) {
    const g = it.geo ? geos.get(it.geo) : new THREE.BufferGeometry();
    if (!g) continue;
    for (const [k, a] of Object.entries(it.attrs)) {
      if (a.raw !== undefined) { g.setAttribute(k, new THREE.BufferAttribute(new Uint8Array(buf, base + a.raw, a.n * a.s), a.s, true)); continue; }
      const q = new Uint16Array(buf, base + a.at, a.n * a.s), f = new Float32Array(q.length);
      for (let i = 0; i < q.length; i++) { const c = i % a.s; f[i] = a.lo[c] + q[i] / 65535 * (a.hi[c] - a.lo[c]); }
      g.setAttribute(k, new THREE.BufferAttribute(f, a.s));
    }
    if (it.index) g.setIndex(new THREE.BufferAttribute(new Uint32Array(buf, base + it.index.at, it.index.n), 1));
    let m;
    if (it.kit) m = byKey.get(it.kit);
    else {
      m = it.dough ? createDoughMaterial() : new THREE.MeshPhysicalMaterial();
      for (const k of PARAMS) if (it.par[k] !== undefined) m[k] = it.par[k];
      for (const k of COLORS) if (it.par[k] && m[k]) m[k].fromArray(it.par[k]);
      if (it.dough) for (const [k, v] of Object.entries(it.dough)) { const u = m.userData.uniforms[k]; if (!u) continue; if (typeof v === 'number') u.value = v; else u.value.fromArray(v); }
    }
    if (!m) continue;
    let o;
    if (it.inst) {
      o = new THREE.InstancedMesh(g, m, it.inst.n); o.instanceMatrix.array.set(new Float32Array(buf, base + it.inst.at, it.inst.n * 16));
      if (it.instCol !== undefined) o.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(buf, base + it.instCol, it.inst.n * 3).slice(), 3);
    } else o = new THREE.Mesh(g, m);
    o.userData.kit = !!it.geo;
    o.name = it.name; o.castShadow = it.cast; o.receiveShadow = it.receive; o.renderOrder = it.order;
    o.applyMatrix4(new THREE.Matrix4().fromArray(it.matrix));
    root.add(o);
  }
  return root;
}

/** Only the food: the plate and what is scattered on it are put away. */
export function bareDish(d) { d.traverse((o) => { if (o.isMesh && /Plate|Kohaku/i.test(o.name)) o.visible = false; }); return d; }
