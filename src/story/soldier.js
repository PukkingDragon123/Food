import * as THREE from 'three';
import { Knight, V3, Q4, clamp, lerp, S, damp, q, Y, X } from './knight.js';

/**
 * Private Rowan. He walks and kneels the way Sir Osric does (knight.js), with other joints and lighter boots.
 * What is new: eyes that blink, one in a face that needs a wash and one in a skull, and which half of him does the eating.
 * Made by tools/blender/build_soldier.py, build_soldier2.py, build_soldier3.py.
 */
export const MIST = { uMist: { value: 1 }, uFog: { value: new THREE.Color(0.50, 0.53, 0.53) }, uDay: { value: 1 }, uOut: { value: new THREE.Color(1.05, 1.12, 1.14) } };
/** whatever stands on the road fades into it; and there is a white sky on that side of the door, which the lamps in here know nothing about */
export function misty(m, key = '') {
  if (m.userData.misty) return m; m.userData.misty = true;
  const was = m.onBeforeCompile; m.onBeforeCompile = (sh, r) => { was?.call(m, sh, r); Object.assign(sh.uniforms, MIST); sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\n varying float vRoad;').replace('#include <project_vertex>', '#include <project_vertex>\n vRoad = (modelMatrix * vec4(transformed, 1.)).z;'); sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\n varying float vRoad; uniform float uMist, uDay; uniform vec3 uFog, uOut;').replace('#include <opaque_fragment>', '{ float up = dot(normal, (viewMatrix * vec4(0., 1., 0., 0.)).xyz) * .5 + .5, fr = clamp(normal.z * .65 + .35, 0., 1.), o = smoothstep(-.9, .5, vRoad); outgoingLight += diffuseColor.rgb * uDay * mix(vec3(.50, .42, .33) * (.25 + .75 * fr), uOut * (.35 + .95 * up) * (.45 + .55 * fr), o); float k = uMist * smoothstep(1.5, 5.4, vRoad); outgoingLight = mix(outgoingLight, uFog, k * .9); diffuseColor.a *= 1. - smoothstep(.50, .98, k); }\n#include <opaque_fragment>'); }; m.customProgramCacheKey = () => 'misty' + key + m.name; return m;
}
export class Soldier extends Knight {
  constructor(engine) { super(engine); this.root.name = 'Soldier'; this.file = 'soldier'; this.size = 0.90; this.wide = 0.118; this.sole = { heel: -0.150, toe: 0.120, ankle: -0.081 }; this.palm = [0.022, -0.088, 0.010]; this.rest = [[0, -1, 0.14], [-1, 0, 0]]; this.blink = 0; this.next = 2; this.squint = 0; this.gift = null; this.give = this.giveTo = 0; }
  _dress(body) {
    body.traverse((o) => {
      if (!o.isMesh) return; o.castShadow = o.receiveShadow = true; o.frustumCulled = false; o.userData.cloth = true; o.raycast = () => {}; const m = o.material, n = m.name; m.envMapIntensity = 0.95;
      if (n === 'EYE') { m.roughness = 0.82; m.envMapIntensity = 0.25; o.castShadow = false; } misty(m);
    });
  }
  /** the brim: he does not bow so deep that nobody can see him */
  _look(dt, pel) { const G = super._look(dt, pel); G.pitch = Math.min(G.pitch, 0.30); return G; }
  /** while he is out in the fog he can be seen through; the rest of the time not */
  faint(on) { this.body.traverse((o) => { if (o.isMesh && o.material.userData.misty) o.material.transparent = on; }); }
  _more(dt, P, R) { R.eyeL.copy(R.head); R.eyeR.copy(R.head); this.next -= dt; if (this.next < 0) { this.blink = 1; this.next = 2 + Math.random() * 4.5; } this.blink = Math.max(0, this.blink - dt / 0.19); const b = 1 - 0.93 * Math.sin(this.blink * Math.PI), s = 1 - 0.45 * this.pleased; this.B.eyeL.scale.set(1, b * s, 1); this.B.eyeR.scale.set(1, b * s, 1); this.give = damp(this.give, this.giveTo, 3.2, dt); }
  /** what he holds goes to the half that can taste it; or, when `gift` says where, down to somebody else */
  food() {
    const k = this.meal?.k ?? 0, r = this.meal?.r ?? 0.04, a = new V3(0, 0.150, 0.330).add(this.chestAt), c = this.headAt.clone().add(new V3(0.020 + r * 0.12, 0.004, 0.150 + r * 0.55 / this.size).applyQuaternion(this.R.head)), p = a.lerp(c, S(k, 0, 1)).multiplyScalar(this.size).applyAxisAngle(Y, this.heading).add(this.root.position), rot = q(Y, this.heading).multiply(q(X, -0.10 - 0.42 * k)), m = this.meal;
    if (this.gift && this.give > 0.001) { const g = this.gift(), e = S(this.give, 0, 1); p.lerp(g, e); p.y += 0.04 * Math.sin(e * Math.PI); } if (m && m.up < 1) { const e = S(m.up, 0, 1); p.lerpVectors(m.from, p, e); p.y += 0.05 * Math.sin(e * Math.PI); rot.slerpQuaternions(m.turned, rot.clone(), e); } return { pos: p, quat: rot };
  }
  mouth(out = 0) { const b = this.B.head; b.updateWorldMatrix(true, false); return b.localToWorld(new V3(0.022, 0.010, 0.150 + out / this.size)); }
  helmet() { const b = this.B.head; b.updateWorldMatrix(true, false); return b.localToWorld(new V3(0, 0.085, 0.05)); }
  snout() { const b = this.B.head; b.updateWorldMatrix(true, false); return b.localToWorld(new V3(-0.04, 0.02, 0.16)); }
}
