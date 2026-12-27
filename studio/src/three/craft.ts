import * as THREE from 'three';
/** What everything soft or carved around the mascot is made of: a dye, and the relief of a real scan (scripts/art/weave.py) laid over it from three sides. Nothing here shines. */
export type Kind = 'cotton' | 'felt' | 'fleece' | 'knit' | 'straw' | 'reed' | 'teddy' | 'boucle' | 'paper' | 'wood' | 'thread';
/** One repeat of the scan in his own units (he is 0.93 tall), how far it changes the dye, and how high it stands. */
const K: Record<Kind, [number, number, number]> = { cotton: [.40, .42, .0016], felt: [.34, .46, .0022], fleece: [.30, .50, .0030], knit: [.62, .62, .0036], straw: [.46, .85, .0034], reed: [.36, .80, .0030], teddy: [.26, .60, .0120], boucle: [.22, .55, .0050], paper: [.50, .22, .0006], wood: [.42, .62, .0007], thread: [.10, .30, .0010] };
const maps = new Map<string, THREE.Texture>(), load = new THREE.TextureLoader();
export const weave = (k: Kind) => { const f = k === 'thread' ? 'cotton' : k; let t = maps.get(f); if (!t) { t = load.load(`/assets/cloth/${f}.webp`); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; maps.set(f, t); } return t; };
/** Waits until the scans are there, so a photograph is never taken of bare cloth. */
export const weaves = () => Promise.all((Object.keys(K) as Kind[]).map((k) => new Promise<void>((ok) => { const t = weave(k), n = () => ((t.image as any)?.width ? ok() : setTimeout(n, 30)); n(); })));
export const RELIEF = /* glsl */`
  uniform sampler2D uWeave; uniform vec3 uCraft;
  vec3 sides(vec3 n) { vec3 b = pow(abs(n), vec3(6.)); return b / (b.x + b.y + b.z); }
  float weave(vec3 p, vec3 b) { vec3 q = p / uCraft.x; return texture2D(uWeave, q.zy + .37).r * b.x + texture2D(uWeave, q.xz + .71).r * b.y + texture2D(uWeave, q.xy).r * b.z; }
  vec3 raise(vec3 N, vec3 P, vec3 h, float face) { vec3 X = dFdx(P), Y = dFdy(P), a = cross(Y, N), b = cross(N, X); float d = dot(X, a) * face; vec3 g = sign(d) * ((h.y - h.x) * a + (h.z - h.x) * b); return normalize(abs(d) * N - g); }
  // a row of hand stitches: x is across the seam, y along it; answers how much thread lies here, and how high
  vec2 sewn(float x, float y, float pitch) { float f = abs(fract(y / pitch) - .5) * 2., u = f / .68, w = .0034 * sqrt(max(0., 1. - u * u * u * u)), k = 1. - abs(x) / max(w, 1e-5), on = u < 1. ? smoothstep(0., .5, k) : 0., dent = exp(-x * x / .00006) * (.55 + .45 * smoothstep(.7, 1., f)); return vec2(on, on * .0030 * sqrt(clamp(k, 0., 1.)) - dent * .0022); }`;
export const craftOf = (k: Kind, size = 1) => new THREE.Vector3(K[k][0] * size, K[k][1], K[k][2] * size);
export interface Craft { ao?: boolean; uv?: boolean; map?: THREE.Texture | null; size?: number; double?: boolean }
/** A plain piece of one material. `size` is how many of its own units make one of his, for models that came at another scale. */
export function craft(kind: Kind, color: THREE.ColorRepresentation, o: Craft = {}) {
  const m = new THREE.MeshPhysicalMaterial({ color, roughness: 1, metalness: 0, specularIntensity: kind === 'wood' ? .35 : .15, map: o.map || null, side: o.double ? THREE.DoubleSide : THREE.FrontSide }); if (kind !== 'wood' && kind !== 'paper') { m.sheen = .35; m.sheenRoughness = .9; m.sheenColor.set(color).lerp(new THREE.Color(1, 1, 1), .35); }
  const u = { uWeave: { value: weave(kind) }, uCraft: { value: craftOf(kind, o.size || 1) } }; m.userData = { kind, dye: `#${m.color.getHexString()}` };
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, u); sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>\n${o.ao ? 'attribute float _ao;' : ''} varying vec3 vRest, vRestN; varying float vAo;`).replace('#include <begin_vertex>', `#include <begin_vertex>\nvRest = ${o.uv ? 'vec3(uv * .30, 0.)' : 'position'}; vRestN = ${o.uv ? 'vec3(0., 0., 1.)' : 'normal'}; vAo = ${o.ao ? '_ao' : '1.'};`); if (o.uv) sh.vertexShader = sh.vertexShader.replace('#include <uv_pars_vertex>', '#include <uv_pars_vertex>\n#define USES_UV');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vRest, vRestN; varying float vAo;\n${RELIEF}`)
      .replace('#include <map_fragment>', '#include <map_fragment>\n vec3 bw = sides(normalize(vRestN)); float hh = weave(vRest, bw); diffuseColor.rgb *= max(0., 1. + (hh - .5) * 2. * uCraft.y) * mix(vec3(.40, .34, .32), vec3(1.), vAo); if (!gl_FrontFacing) diffuseColor.rgb *= .5;')
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n normal = raise(normal, -vViewPosition, vec3(hh, weave(vRest + dFdx(vRest), bw), weave(vRest + dFdy(vRest), bw)) * uCraft.z, faceDirection);');
  }; m.customProgramCacheKey = () => `craft-${!!o.ao}-${!!o.uv}`; return m;
}
/** Takes the gloss off a model from elsewhere and, if asked, makes it of cloth or wood. */
export function matte(o: THREE.Object3D, kind?: Kind, size = 1, tint?: string) {
  o.traverse((m: any) => { if (!m.isMesh) return; const was = m.material; if (kind) { m.material = craft(kind, tint || was.color, { map: tint ? null : was.map, size, double: was.side === THREE.DoubleSide }); return; }
    const n = (m.material = new THREE.MeshPhysicalMaterial({ color: tint || was.color, map: was.map, normalMap: was.normalMap, aoMap: was.aoMap, alphaTest: was.alphaTest, transparent: was.transparent, opacity: was.opacity, side: was.side, vertexColors: was.vertexColors, roughness: 1, metalness: 0, specularIntensity: .25 })); if (was.normalScale) n.normalScale.copy(was.normalScale); if (was.metalness > .5 && !was.map) n.color.multiplyScalar(.8); }); return o;
}
