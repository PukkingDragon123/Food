import * as THREE from 'three';
import { loadGLTF } from '../core/assets.js';

/**
 * What you are made of. The same pair of hands, five fingers each, hangs from your sleeves whether you look down at them or see
 * yourself in a window: the backs griddled brown, the palms and the sides of the fingers pale sponge, as a dorayaki is.
 */
const NOISE = /* glsl */`
float sh_(vec3 p) { p = fract(p * .3183099 + .1); p *= 17.; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float sn(vec3 x) { vec3 i = floor(x), f = fract(x); f = f * f * (3. - 2. * f); return mix(mix(mix(sh_(i), sh_(i + vec3(1, 0, 0)), f.x), mix(sh_(i + vec3(0, 1, 0)), sh_(i + vec3(1, 1, 0)), f.x), f.y), mix(mix(sh_(i + vec3(0, 0, 1)), sh_(i + vec3(1, 0, 1)), f.x), mix(sh_(i + vec3(0, 1, 1)), sh_(i + vec3(1, 1, 1)), f.x), f.y), f.z); }
vec3 dent(vec3 n, vec3 view, float h) { vec3 sx = dFdx(view), sy = dFdy(view), a = cross(sy, n), b = cross(n, sx); float d = dot(sx, a); vec3 g = sign(d) * (dFdx(h) * a + dFdy(h) * b); return normalize(abs(d) * n - g); }
`;
/** plump: metres of extra dough all round, for the rounder hands you have when seen from outside */
export function doughSkin({ plump = 0 } = {}) {
  const m = new THREE.MeshPhysicalMaterial({ name: 'HD_Dorayaki', vertexColors: true, roughness: 0.68, sheen: 0.35, sheenRoughness: 0.6, sheenColor: new THREE.Color(1, 0.74, 0.42), specularIntensity: 0.55 });
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uPlump = { value: plump };
    sh.vertexShader = 'uniform float uPlump; varying vec3 vRaw, vRawN;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vRaw = position; vRawN = normal; transformed += normal * uPlump * smoothstep(.05, -.01, position.z);');
    sh.fragmentShader = 'varying vec3 vRaw, vRawN; float dH = 0., dR = 0.;\n' + NOISE + sh.fragmentShader
      .replace('#include <color_fragment>', `{
        vec3 p = vRaw; float up = normalize(vRawN).y, lace = sn(p * 62.) * .6 + sn(p * 170.) * .4, fine = sn(p * 520.);
        float t = smoothstep(.02, .50, up + (lace - .5) * .75), shade = clamp(dot(vColor.rgb, vec3(.3, .5, .2)) / .60, .52, 1.12);
        // pale sponge, and where it lay on the griddle a brown skin with a darker, uneven rim
        vec3 crumb = mix(vec3(.80, .46, .155), vec3(.94, .63, .27), lace), brown = mix(vec3(.40, .150, .038), vec3(.60, .265, .080), lace * .7 + .3 * fine); float rim = smoothstep(.0, .5, t) * smoothstep(1., .5, t);
        diffuseColor.rgb = mix(crumb, brown, t * .90) * (1. - .16 * rim) * mix(.55, 1.06, shade * shade);
        float near = smoothstep(.9, .35, length(fwidth(p)) * 900.), crumb2 = sn(p * 760.) * .6 + sn(p * 1500.) * .4, pore = smoothstep(.52, .80, crumb2) * (1. - t) * near; diffuseColor.rgb *= 1. - .11 * pore + .05 * (fine - .5) * (1. - t); dH = -.000085 * pore + .00011 * lace * t; dR = -.16 * t; }`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n roughnessFactor += dR;')
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n normal = dent(normal, -vViewPosition, dH);');
  };
  m.customProgramCacheKey = () => 'doughskin'; return m;
}

const _q = new THREE.Quaternion(), _e = new THREE.Euler();
/** the bones of a hand by name, each with the way it was at rest */
export const bonesOf = (rig) => { const B = {}; rig.traverse((o) => { if (o.isBone) B[o.name] = { o, q: o.quaternion.clone() }; }); return B; };
/** 21 angles (grasp.js) onto the bones */
export function curl(B, f) {
  const turn = (n, x, y, z) => { const b = B[n]; b.o.quaternion.copy(b.q).multiply(_q.setFromEuler(_e.set(x, y, z))); };
  for (let i = 0; i < 4; i++) { const n = ['index', 'middle', 'ring', 'little'][i], a = i * 4; turn(n + 1, -f[a], 0, f[a + 3]); turn(n + 2, -f[a + 1], 0, 0); turn(n + 3, -f[a + 2], 0, 0); }
  turn('thumb1', -f[16], f[18], f[17]); turn('thumb2', -f[19], 0, 0); turn('thumb3', -f[20], 0, 0);
}
/** One hand without its sleeve, to put on somebody. side: 1 right, -1 left */
export async function bareHand(side, material) {
  const [g, { clone }] = await Promise.all([loadGLTF('/assets/models/hands.glb'), import('three/addons/utils/SkeletonUtils.js')]), rig = clone(g.scene).getObjectByName('HD_Rig'), root = new THREE.Group(), extra = []; root.add(rig); rig.scale.x = side;
  rig.traverse((o) => { if (!o.isMesh) return; if (o.name !== 'HD_Hand') { extra.push(o); return; } o.material = material; o.frustumCulled = false; o.castShadow = o.receiveShadow = true; }); for (const o of extra) o.removeFromParent(); return { root, bones: bonesOf(rig) };
}
