import * as THREE from 'three';

/** A kitchen tap running: a glassy cord that necks as it falls, wobbles, and breaks into a ring of drops at the sink. */
export class TapWater {
  constructor(scene, from, floorY, audio) {
    this.audio = audio; this.k = 0; this.fall = 0; const H = this.H = from.y - floorY, g = new THREE.CylinderGeometry(1, 1, 1, 20, 40, true); g.translate(0, -0.5, 0);
    this.U = { uT: { value: 0 }, uK: { value: 0 }, uH: { value: H }, uFall: { value: 0 } };
    const m = new THREE.MeshPhysicalMaterial({ color: 0xf4fbff, roughness: 0.04, metalness: 0, transparent: true, opacity: 0.34, envMapIntensity: 1.7, ior: 1.33, side: THREE.DoubleSide, depthWrite: false });
    m.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, this.U);
      s.vertexShader = 'uniform float uT, uK, uH, uFall; varying float vD;\n' + s.vertexShader.replace('#include <beginnormal_vertex>', `
        float d = -position.y * uH * uFall, v = sqrt(1. + d * 19.6 / .36), r = .0052 * mix(.25, 1., uK) / sqrt(v), ang = atan(position.z, position.x);
        float w = sin(d * 95. - uT * 46. + ang * 2.) * .10 * smoothstep(.01, .10, d) + sin(d * 41. - uT * 31. - ang * 3.) * .13 * smoothstep(.03, .2, d);
        float flare = exp(-max(0., uH - d) * 260.) * uFall; r *= 1. + w + flare * 2.2; vD = d;
        vec3 objectNormal = normalize(vec3(normal.x, w * 1.4, normal.z));
        #ifdef USE_TANGENT
        vec3 objectTangent = vec3(tangent.xyz);
        #endif`)
        .replace('#include <begin_vertex>', 'vec3 transformed = vec3(position.x * r + sin(uT * 7. - d * 30.) * d * .006, -d, position.z * r + cos(uT * 6. - d * 26.) * d * .005);');
      s.fragmentShader = 'varying float vD;\n' + s.fragmentShader.replace('#include <opaque_fragment>', 'float rim = pow(1. - abs(dot(normalize(normal), normalize(vViewPosition))), 1.6); diffuseColor.a = clamp(.16 + rim * .7, 0., .85);\n#include <opaque_fragment>');
    };
    this.cord = new THREE.Mesh(g, m); this.cord.position.copy(from); this.cord.frustumCulled = false; this.cord.visible = false; scene.add(this.cord);
    const N = this.N = 46, dg = new THREE.SphereGeometry(1, 7, 5); this.drops = new THREE.InstancedMesh(dg, new THREE.MeshPhysicalMaterial({ color: 0xffffff, roughness: 0.03, transparent: true, opacity: 0.55, envMapIntensity: 1.8, depthWrite: false }), N);
    this.p = Array.from({ length: N }, () => ({ t: 9, p: new THREE.Vector3(), v: new THREE.Vector3(), r: 0 })); this.drops.frustumCulled = false; this.drops.visible = false; scene.add(this.drops); this.hit = new THREE.Vector3(from.x, floorY, from.z); this.M = new THREE.Matrix4();
  }

  update(dt, k) {
    this.k = k; const on = k > 0.12; if (!on && this.fall <= 0) { if (this.cord.visible) { this.cord.visible = this.drops.visible = false; this.loop?.stop(0.3); this.loop = null; } return; }
    if (on && !this.loop) this.loop = this.audio.loop('tap_water', { vol: 0.32, fadeIn: 0.12 }); this.loop?.set(on ? 0.32 * Math.min(1, k) : 0);
    this.fall = on ? Math.min(1, this.fall + dt * 7) : Math.max(0, this.fall - dt * 9); this.U.uFall.value = this.fall; this.U.uK.value = Math.max(0.05, Math.min(1, k)); this.U.uT.value += dt; this.cord.visible = this.fall > 0.01; this.drops.visible = true;
    let born = on && this.fall >= 1 ? dt * 95 * k : 0;
    this.p.forEach((d, i) => {
      if (d.t > 0.3 && born > Math.random()) { born--; d.t = 0; const a = Math.random() * 6.283, s = 0.12 + Math.random() * 0.34; d.p.copy(this.hit); d.v.set(Math.cos(a) * s, 0.35 + Math.random() * 0.75, Math.sin(a) * s); d.r = 0.0007 + Math.random() * 0.0012; }
      d.t += dt; d.v.y -= 9.8 * dt; d.p.addScaledVector(d.v, dt); const s = d.t < 0.3 && d.p.y > this.hit.y - 0.004 ? d.r : 0; this.M.makeScale(s, s, s).setPosition(d.p); this.drops.setMatrixAt(i, this.M);
    });
    this.drops.instanceMatrix.needsUpdate = true;
  }
}
