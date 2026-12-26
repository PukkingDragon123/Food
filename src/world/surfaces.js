import * as THREE from 'three';

/**
 * Surface library for the rooms and the kitchenware (tools/make_surface_textures.py). Each material gets a real
 * scanned finish laid on triplanar in the object's own space, a slow warm/cool drift of pigment, and wear that finds
 * the edges by itself: curvature is read from the shading normals, so bevels rub lighter and creases hold grime.
 */
const LAY = { plaster: 0, paint: 1, enamel: 2, metal: 3, cloth: 4, wash: 5, smudge: 6, grain: 7 };
const N = 1024, L = 8;
const blank = (px) => { const d = new Uint8Array(4 * L); for (let i = 0; i < L; i++) d.set(px, i * 4); const t = new THREE.DataArrayTexture(d, 1, 1, L); t.needsUpdate = true; return t; };
const tex = { tSrfA: { value: blank([168, 168, 168, 128]) }, tSrfN: { value: blank([128, 128, 128, 255]) } };
const pixels = async (url) => {
  const bmp = await createImageBitmap(await (await fetch(url)).blob(), { colorSpaceConversion: 'none', premultiplyAlpha: 'none' });
  const c = new OffscreenCanvas(bmp.width, bmp.height), x = c.getContext('2d', { willReadFrequently: true });
  x.drawImage(bmp, 0, 0); bmp.close?.(); return x.getImageData(0, 0, c.width, c.height).data;
};
let once = null;
export const loadSurfaces = (renderer) => (once ||= (async () => {
  const [a, n, h] = await Promise.all(['a', 'n', 'h'].map((k) => pixels(`/assets/surf/srf_${k}.webp`)));
  for (let i = 0; i < a.length; i += 4) a[i + 3] = h[i];
  const make = (d) => { const t = new THREE.DataArrayTexture(new Uint8Array(d.buffer), N, N, L);
    Object.assign(t, { wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: true, anisotropy: Math.min(8, renderer.capabilities.getMaxAnisotropy()) });
    t.needsUpdate = true; return t; };
  tex.tSrfA.value = make(a); tex.tSrfN.value = make(n);
})().catch((e) => console.error('surfaces', e)));

/**
 * finish: layer, s tiles per metre, k colour strength, bump, rough [base, spread] (absent: the material's own map),
 * wash pigment drift, edge [light, dark] wear, chip colour under worn edges, uv: lay the grain along the model's UVs.
 */
const F = {
  wall:    { layer: 'plaster', s: 0.95, k: 1, bump: 0.62, rough: [0.94, 0.08], wash: 0.75, edge: [0.15, 0.3], tint: [1.0, 0.965, 0.90] },
  ceiling: { layer: 'plaster', s: 0.7, k: 1, bump: 0.4, rough: [0.95, 0.05], wash: 0.6, edge: [0, 0.2], tint: [0.98, 0.96, 0.92] },
  paint:   { layer: 'paint', s: 1.7, k: 0.62, bump: 0.55, rough: [0.66, 0.3], wash: 0.85, edge: [0.75, 0.7], chip: [0.62, 0.44, 0.27] },
  enamel:  { layer: 'wash', s: 1.5, k: 0.4, bump: 0.12, rough: [0.44, 0.26], wash: 0.7, edge: [0.55, 0.6], chip: [0.55, 0.50, 0.45] },
  plastic: { layer: 'smudge', s: 3.2, k: 0.5, bump: 0.16, rough: [0.58, 0.24], wash: 0.5, edge: [0.35, 0.55] },
  dark:    { layer: 'paint', s: 3, k: 0.75, bump: 0.3, rough: [0.6, 0.3], wash: 0.7, edge: [1.0, 0.3], chip: [0.36, 0.33, 0.31] },
  metal:   { layer: 'metal', s: 3.4, k: 0.8, bump: 0.28, rough: [0.38, 0.3], wash: 0.35, edge: [0, 0.6] },
  // things held close to the eye: a fine satin brushing a few hairs wide, never the sheet-metal scan blown up
  steel:   { layer: 'metal', s: 15, k: 0.16, bump: 0.07, rough: [0.36, 0.14], wash: 0.3, edge: [0, 0.6] },
  foil:    { layer: 'smudge', s: 9, k: 0.12, bump: 0.05, rough: [0.34, 0.16], wash: 0.2, edge: [0, 0.5] },
  chrome:  { layer: 'smudge', s: 6, k: 0.4, bump: 0.06, rough: [0.2, 0.22], wash: 0.15, edge: [0, 0.4] },
  brass:   { layer: 'smudge', s: 5, k: 1, bump: 0.2, rough: [0.42, 0.3], wash: 0.9, edge: [0, 0.8] },
  cloth:   { layer: 'cloth', s: 5.5, k: 0.85, bump: 0.7, rough: [0.94, 0.05], wash: 0.6, edge: [0.4, 0.4] },
  glaze:   { layer: 'wash', s: 5, k: 0.35, bump: 0.16, rough: [0.27, 0.22], wash: 1.0, edge: [0.35, 0.8], chip: [0.74, 0.60, 0.46] },
  wood:    { layer: 'grain', s: 2.2, k: 0.34, bump: 0.4, rough: null, wash: 0.8, edge: [0.55, 0.65], uv: 1.9, chip: [0.86, 0.68, 0.46], floor: 0.56 },
  bamboo:  { layer: 'paint', s: 7, k: 0.8, bump: 0.4, rough: [0.7, 0.2], wash: 0.8, edge: [0.6, 0.6] },
  stone:   { layer: 'wash', s: 2, k: 0.5, bump: 0.2, rough: null, wash: 0.6, edge: [0.3, 0.4], floor: 0.6 },
  rough:   { layer: 'plaster', s: 6, k: 1, bump: 0.5, rough: [0.93, 0.06], wash: 0.7, edge: [0.3, 0.4] },
  scan:    { layer: 'wash', s: 3, k: 0.12, bump: 0, rough: null, wash: 0.4, edge: [0.2, 0.3], floor: 0.42 },     // photoscans already carry their own detail
};
const RULES = [
  [/^Wall$/, 'wall'], [/^Ceiling$|PlasterCeil/, 'ceiling'],
  [/^Cabinet|Skirting|^Sill$|PantryShadow|HHomeTrim|RoofTeal|Wainscot|CafeTrim/, 'paint'],
  [/Fridge(Champagne|Liner)|OvenWhite|Enamel(?!Black|Graph)|MailboxLid|DoorSteel|GasValve|CapRed|PrintFridge|PrintToaster|OvenPanel|ShadeEnamel/, 'enamel'],
  [/TileGlaze|Ceramic|BowlBlue|Porcelain|Glaze/, 'glaze'],
  [/^Chrome$/, 'chrome'], [/Brass/, 'brass'],
  [/Stainless|SinkSatin|Aluminium|StandSteel|BurnerAlloy|AeratorMesh|OvenCavity|KamaMetal|UchibutaMetal|metal/i, 'metal'],
  [/WireBlack|BlackMatte|Enamel(Black|Graphite)|OvenDoorBlack|OvenKnob|Plinth|DrainDark|BodyPlastic|PrintHood|PrintStove(?!GlassTop)/, 'dark'],
  [/Plastic|ACWhite|Acrylic|Rubber|PipeTape|GasHose|PilotLamp|OvenPointer|LCD/, 'plastic'],
  [/BookCloth|Canvas|Fabric|Cord$|Mat$|MatPink|HHomeBed|Pillow|Cushion|Curtain|Duvet|Towel|Linen|Zabuton/, 'cloth'],
  [/^Oak|Wood|wooden|Umbrella_?Handle|^Tray|Veneer|table/i, 'wood'], [/Bamboo/, 'bamboo'],
  [/Concrete|Paver|GenkanTile|Grout/, 'stone'], [/Cork|Sponge|Cardboard|^Paper$|DoorMat|Soil/, 'rough'],
];
const SKIP = /Glass|Washi|Bulb|OvenElement|OvenLamp|Quartz|LED|Led|Lens|RainGlass|Crisper|Pocket|ScreenMesh|Tatami$/;

const GLSL = /* glsl */`
precision highp sampler2DArray;
uniform sampler2DArray tSrfA, tSrfN; uniform vec4 uSf; uniform vec4 uSf2; uniform vec3 uSfChip, uSfTint; uniform vec3 uSfR;
varying vec3 vSfP; varying vec3 vSfN;
vec3 sfDn; float sfRough; float sfDry;
void sfTap(vec2 q, vec2 gx, vec2 gy, float w, float l, inout vec4 a, inout vec4 n) { a += w * textureGrad(tSrfA, vec3(q, l), gx, gy); n += w * textureGrad(tSrfN, vec3(q, l), gx, gy); }
`;
function inject(sh, f, uv) {
  sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vSfP; varying vec3 vSfN;')
    .replace('#include <begin_vertex>', `#include <begin_vertex>
      vSfP = position; vSfN = normal;
      #ifdef USE_INSTANCING
        vSfP = (instanceMatrix * vec4(position, 1.)).xyz;
      #endif`);
  sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\n' + (sh.fragmentShader.includes('uniform mat3 normalMatrix') ? '' : 'uniform mat3 normalMatrix;\n') + GLSL)
    .replace('#include <alphamap_fragment>', `#include <alphamap_fragment>
      {
        vec3 n = normalize(vSfN + vec3(1e-5)), w = pow(abs(n), vec3(6.)); w /= w.x + w.y + w.z; vec4 a = vec4(0.), m = vec4(0.);
        ${uv ? `vec2 q = ${uv} * uSf.y, gx = dFdx(q), gy = dFdy(q); sfTap(q, gx, gy, .62, uSf.x, a, m); sfTap(q * 5.7 + .37, gx * 5.7, gy * 5.7, .38, uSf.x, a, m); vec2 t = m.rg * 2. - 1.; sfDn = w.x * vec3(0., t.x, t.y) + w.y * vec3(t.x, 0., t.y) + w.z * vec3(t.x, t.y, 0.);`
    : `vec3 q = vSfP * uSf.y, gx = dFdx(q), gy = dFdy(q); vec4 ax = vec4(0.), mx = vec4(0.), ay = ax, my = ax, az = ax, mz = ax;
        if (w.x > .02) sfTap(q.zy, gx.zy, gy.zy, 1., uSf.x, ax, mx); if (w.y > .02) sfTap(q.xz, gx.xz, gy.xz, 1., uSf.x, ay, my); if (w.z > .02) sfTap(q.xy, gx.xy, gy.xy, 1., uSf.x, az, mz);
        a = ax * w.x + ay * w.y + az * w.z; m = mx * w.x + my * w.y + mz * w.z;
        sfDn = w.x * vec3(0., mx.g * 2. - 1., mx.r * 2. - 1.) + w.y * vec3(my.r * 2. - 1., 0., my.g * 2. - 1.) + w.z * vec3(mz.rg * 2. - 1., 0.);`}
        // pigment: broad warm/cool drift, two scales, sampled from the wash scan so it is never a gradient
        vec2 wp = vSfP.xy * w.z + vSfP.zy * w.x + vSfP.xz * w.y;
        float d1 = texture(tSrfN, vec3(wp * .37 + .31, 5.)).b, d2 = texture(tSrfA, vec3(wp * .83, 5.)).a;
        float drift = clamp((d1 * .6 + d2 * .5 - .52) * 1.8, -1., 1.) * uSf2.x;
        diffuseColor.rgb *= uSfTint * mix(vec3(1.), pow(a.rgb, vec3(2.2)) / .4, uSf.z);
        diffuseColor.rgb *= mix(vec3(1.), drift > 0. ? vec3(1.07, 1.015, .93) : vec3(.87, .905, .985), abs(drift));
        // wear: curvature of the shading normal over the surface. + on ridges, - in creases; faded out below a pixel
        vec3 px = dFdx(vSfP), py = dFdy(vSfP), nx = dFdx(n), ny = dFdy(n); float pp = max(dot(px, px), dot(py, py));
        float cv = (dot(nx, px) / max(dot(px, px), 1e-12) + dot(ny, py) / max(dot(py, py), 1e-12)) * .5, fade = 1. - smoothstep(.0008, .0026, sqrt(pp));
        float ridge = smoothstep(45., 230., cv) * fade, crease = smoothstep(30., 160., -cv) * fade;
        float rub = smoothstep(.30, .72, a.a * .55 + d2 * .5 + ridge * .32) * ridge * uSf2.y;
        diffuseColor.rgb = mix(diffuseColor.rgb, mix(diffuseColor.rgb * 1.22 + .02, uSfChip, uSf2.w), rub);
        diffuseColor.rgb *= 1. - crease * uSf2.z * .45;
        sfRough = clamp(uSfR.x + (m.b - .5) * 2. * uSfR.y + rub * .16 + crease * .2, .04, 1.);
        sfDry = rub; sfDn *= uSf.w;
      }`)
    .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
      ${f.rough ? 'roughnessFactor = sfRough;' : 'roughnessFactor = max(roughnessFactor + sfDry * .1, uSfR.z);'}`)
    .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
      normal = normalize(normal + normalMatrix * sfDn * (gl_FrontFacing ? 1. : -1.));`);
}

const seen = new WeakSet();
/** Give one material a finish by name (or pick by its own name). Safe to call twice. */
export function finish(m, kind) {
  if (!m || seen.has(m) || !(m.isMeshStandardMaterial) || m.transmission > 0 || (m.transparent && m.opacity < 1) || SKIP.test(m.name || '')) return m;
  kind ||= RULES.find(([r]) => r.test(m.name || ''))?.[1] || (m.map ? 'scan' : 'plastic');
  const f = F[kind]; seen.add(m);
  if (m.map && f.rough) kind += 'T';
  const g = m.map && f.rough ? { ...f, rough: null, floor: 0.6, k: f.k * 0.35 } : f;           // it has its own colour map: the library only adds depth
  const uv = g.uv && m.map ? 'vMapUv' : null, c = g.chip, metal = m.metalness > 0.5 && !m.metalnessMap;
  const U = { ...tex, uSf: { value: new THREE.Vector4(LAY[g.layer], uv ? g.uv : g.s, g.k, g.bump) }, uSf2: { value: new THREE.Vector4(g.wash, g.edge[0], g.edge[1], c && !metal ? 0.6 : 0) },
    uSfChip: { value: c ? new THREE.Color().setRGB(...c, THREE.SRGBColorSpace) : new THREE.Color(1, 1, 1) }, uSfTint: { value: new THREE.Color().setRGB(...(g.tint || [1, 1, 1])) },
    uSfR: { value: new THREE.Vector3(g.rough?.[0] ?? 0.7, g.rough?.[1] ?? 0.1, g.floor ?? 0) } };
  m.userData.surface = U;
  const prev = m.onBeforeCompile, key = m.customProgramCacheKey?.bind(m);
  m.onBeforeCompile = (sh, r) => { prev?.call(m, sh, r); Object.assign(sh.uniforms, U); inject(sh, g, uv); };
  const base = prev && prev !== THREE.Material.prototype.onBeforeCompile ? key() : '';
  m.customProgramCacheKey = () => `${base}|sf2|${!!g.rough}|${uv}`;
  if (!metal) m.envMapIntensity = Math.min(m.envMapIntensity ?? 1, kind === 'glaze' ? 1 : 0.75);
  m.needsUpdate = true;
  return m;
}
export function finishAll(root, only) {
  root.traverse((o) => { if (o.isMesh && !o.userData.dough && (!only || only(o))) for (const m of [o.material].flat()) finish(m); });
}
