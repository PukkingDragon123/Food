import * as THREE from 'three';
import { wake } from '../core/activity.js';

/** Batter flicked off a whisk: beads that stretch along their flight and stay where they land. */
export class Drops {
  constructor(scene, mess) {
    const g = new THREE.IcosahedronGeometry(1, 2);
    this.mesh = new THREE.InstancedMesh(g, new THREE.MeshPhysicalMaterial({ roughness: 0.3, clearcoat: 0.25 }), 160);
    this.mesh.count = 0; this.mesh.castShadow = true; this.mesh.frustumCulled = false; this.mesh.setColorAt(0, new THREE.Color(1, 1, 1));
    scene.add(this.mesh); this.list = []; this.mess = mess;
  }
  spawn(p, v, r, col) { if (this.list.length < 160) this.list.push({ p: p.clone(), v: v.clone(), r, col, c: new THREE.Color().setRGB(...col.map((x) => x / 255), THREE.SRGBColorSpace) }); }
  update(dt, tableY) {
    const L = this.list; if (!L.length && !this.mesh.count) return; wake();
    for (let i = L.length - 1; i >= 0; i--) {
      const d = L[i]; d.v.y -= 9.81 * dt; d.p.addScaledVector(d.v, dt);
      if (this.mess.on(d.p) ? d.p.y < tableY + d.r : d.p.y < 0) { if (d.p.y > 0.3) this.mess.splat('wet', d.p, d.r * (2.1 + Math.random()), d.col, 0.85, d.v); L.splice(i, 1); }
    }
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), s = new THREE.Vector3(), n = new THREE.Vector3();
    L.forEach((d, i) => { const e = 1 + Math.min(1.4, d.v.length() * 0.6); q.setFromUnitVectors(up, n.copy(d.v).normalize()); this.mesh.setMatrixAt(i, m.compose(d.p, q, s.set(d.r / Math.sqrt(e), d.r * e, d.r / Math.sqrt(e)))); this.mesh.setColorAt(i, d.c); });
    this.mesh.count = L.length; this.mesh.instanceMatrix.needsUpdate = true; this.mesh.instanceColor.needsUpdate = true;
  }
}
