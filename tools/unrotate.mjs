// Blender lays a skeleton down on its back. This stands it up: every bone without a turn, in the space of the model.   node tools/unrotate.mjs file.glb [root name]
import { NodeIO } from '@gltf-transform/core'; import { ALL_EXTENSIONS } from '@gltf-transform/extensions'; import * as THREE from 'three';
const [f] = process.argv.slice(2), io = new NodeIO().registerExtensions(ALL_EXTENSIONS), doc = await io.read(f), M = (n) => new THREE.Matrix4().fromArray(n.getWorldMatrix()), inv = (m) => m.clone().invert();
for (const skin of doc.getRoot().listSkins()) {
  const J = skin.listJoints(), W = J.map(M), P = W.map((m) => new THREE.Vector3().setFromMatrixPosition(m)), ib = skin.getInverseBindMatrices(), up = J.map((j) => J.indexOf(j.getParentNode())), base = J.map((j) => (J.includes(j.getParentNode()) ? null : M(j.getParentNode() || { getWorldMatrix: () => new THREE.Matrix4().elements })));
  const a = [], out = new Float32Array(J.length * 16);
  J.forEach((j, i) => { const B = W[i].clone().multiply(new THREE.Matrix4().fromArray(ib.getElement(i, a))); inv(new THREE.Matrix4().setPosition(P[i])).multiply(B).toArray(out, i * 16); });
  J.forEach((j, i) => { const p = P[i].clone(); if (up[i] >= 0) p.sub(P[up[i]]); else p.applyMatrix4(inv(base[i])); j.setRotation([0, 0, 0, 1]).setScale([1, 1, 1]).setTranslation(p.toArray()); }); ib.setArray(out);
}
await io.write(f, doc); console.log('stood up', f);
