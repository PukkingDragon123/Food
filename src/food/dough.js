import { wake } from '../core/activity.js';
import * as THREE from 'three';
import { createDoughMaterial } from './doughMaterial.js';

/** Worker pool + DoughVolume handles. */
const WORKERS = Math.max(2, Math.min(4, (navigator.hardwareConcurrency || 4) - 1));
const pool = [];
let nextId = 1;
const handles = new Map();
const pending = new Map();
let reqId = 1;

function worker(i) {
  if (!pool[i]) {
    const w = new Worker(new URL('./volume.worker.js', import.meta.url), { type: 'module' });
    w.onmessage = (e) => onMsg(e.data);
    pool[i] = w;
  }
  return pool[i];
}

function onMsg(m) {
  if (m.type === 'error') console.error('[dough worker]', m.error);
  const h = handles.get(m.id);
  if (m.type === 'mesh' && h) {
    h._applyMesh(m.mesh);
    for (const cm of m.createdMeshes || []) { const ch = handles.get(cm.id); if (ch) ch._applyMesh(cm.mesh); }
  }
  const p = pending.get(m.req);
  if (p) { pending.delete(m.req); p(m); }
}

function send(h, msg, transfer) {
  const req = reqId++;
  return new Promise((res) => {
    pending.set(req, res);
    worker(h.wi).postMessage({ ...msg, id: h.id, req }, transfer || []);
  });
}

export class DoughVolume {
  /** dims: voxel counts, h: voxel size (m) */
  constructor(dims, h, { material, wi } = {}) {
    this.id = nextId++;
    this.dims = dims; this.h = h;
    this.wi = wi ?? (this.id % WORKERS);
    this.material = material || createDoughMaterial();
    this.group = new THREE.Group();
    this.mesh = new THREE.Mesh(new THREE.BufferGeometry(), this.material);
    this.mesh.castShadow = true; this.mesh.receiveShadow = true;
    this.mesh.userData.dough = this;
    this.group.add(this.mesh);
    this.size = new THREE.Vector3(dims[0] - 1, dims[1] - 1, dims[2] - 1).multiplyScalar(h);
    this.busy = false;
    this.queue = [];
    this.onMesh = null;
    this.version = 0;
    handles.set(this.id, this);
  }

  create(init = []) { return send(this, { type: 'create', dims: this.dims, h: this.h, init }); }

  /** Queue ops; coalesced so the worker is never flooded (latest-wins for repeated brush strokes). */
  ops(list, { nomesh = false } = {}) {
    this.queue.push(...list);
    if (!this.busy) return this._flush(nomesh);
    return new Promise((r) => { (this._waiters ||= []).push(r); });
  }

  async _flush(nomesh) {
    this.busy = true;
    const ops = this.queue.splice(0);
    const res = await send(this, { type: 'ops', ops, nomesh });
    this.busy = false;
    const w = this._waiters; this._waiters = null;
    if (this.queue.length) this._flush(nomesh).then((r) => w && w.forEach((f) => f(r)));
    else if (w) w.forEach((f) => f(res));
    return res;
  }

  _applyMesh(g) {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(g.pos, 3));
    geo.setAttribute('normal', new THREE.BufferAttribute(g.nor, 3));
    geo.setAttribute('aCol', new THREE.BufferAttribute(g.col, 4, true));
    geo.setAttribute('aPaint', new THREE.BufferAttribute(g.pnt, 4, true));
    geo.setAttribute('aExt', new THREE.BufferAttribute(g.ext, 4));
    geo.setIndex(new THREE.BufferAttribute(g.index, 1));
    geo.computeBoundingSphere();
    geo.computeBoundingBox();
    const old = this.mesh.geometry;
    this.mesh.geometry = geo;
    old.dispose();
    this.version++;
    wake();
    this.onMesh?.(this);
  }

  /** world -> local (volume grid meters) */
  toLocal(p) { return this.mesh.worldToLocal(p.clone()); }
  toWorld(p) { return this.mesh.localToWorld(p.clone()); }

  async exportData() { const m = await send(this, { type: 'export' }); return m.data; }
  async importData(data) { await send(this, { type: 'import', data, nomesh: true }); return this.ops([], {}); }
  async info() { return (await send(this, { type: 'info' })).info; }
  remesh() { return this.ops([]); }

  /** Spawn a handle for a volume created inside the worker (e.g. cookie cutter). */
  static adopt(id, dims, h, wi, material) {
    const d = Object.create(DoughVolume.prototype);
    Object.assign(d, { id, dims, h, wi, material: material || createDoughMaterial(), queue: [], busy: false, version: 0 });
    d.group = new THREE.Group();
    d.mesh = new THREE.Mesh(new THREE.BufferGeometry(), d.material);
    d.mesh.castShadow = true; d.mesh.receiveShadow = true; d.mesh.userData.dough = d;
    d.group.add(d.mesh);
    d.size = new THREE.Vector3(dims[0] - 1, dims[1] - 1, dims[2] - 1).multiplyScalar(h);
    handles.set(id, d);
    if (id >= nextId) nextId = id + 1;
    return d;
  }
  static reserveId() { return nextId++; }

  dispose() {
    worker(this.wi).postMessage({ type: 'dispose', id: this.id });
    handles.delete(this.id);
    this.mesh.geometry.dispose();
    this.group.removeFromParent();
  }
}

/** Food volumes made since a mark: a dish that is abandoned hands its voxels back. */
export const volumeMark = () => nextId;
export const volumesSince = (id) => [...handles.values()].filter((h) => h.id >= id);

export const DOUGH_COLORS = {
  butter: [226, 192, 138],
  cocoa: [118, 72, 46],
  matcha: [160, 178, 98],
  strawberry: [238, 170, 168],
  plain: [240, 222, 182],
};
