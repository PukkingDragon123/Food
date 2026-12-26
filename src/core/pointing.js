import * as THREE from 'three';
import { MeshBVH, acceleratedRaycast } from 'three-mesh-bvh';

/**
 * What the pointer is over, asked every frame of scans with a hundred thousand triangles. Models that came out of a
 * file get a search tree the first time a ray passes through their box; food that is still being shaped is asked directly.
 */
const plain = THREE.Mesh.prototype.raycast, MIN = 300;
THREE.Mesh.prototype.raycast = function (ray, hits) {
  const g = this.geometry, p = g?.attributes?.position;
  if (!g?.userData.still || this.isSkinnedMesh || this.isInstancedMesh || p.isInterleavedBufferAttribute || p.count < MIN) return plain.call(this, ray, hits);
  if (!g.boundsTree || g.userData.treeOf !== p.version) {
    g.userData.treeOf = p.version; const index = g.index;
    g.boundsTree = new MeshBVH(g, { indirect: true, maxLeafSize: 12 }); if (g.index !== index) g.setIndex(index);
  }
  return acceleratedRaycast.call(this, ray, hits);
};
