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
/** Surfaces seen from up close all day get a scan of their own (tools/make_hero_textures.py): colour, and normal xy + roughness in one. */
const HERO = {}; let aniso = 8;
const heroTex = (name) => HERO[name];
/** Must be in memory before the room is finished: the room photographs itself for its reflections as soon as it stands. */
const loadHeroes = () => Promise.all(['boards', 'table', 'floor', 'plaster'].map(async (name) => {
  HERO[name] = await Promise.all(['c', 'n'].map(async (k) => { const t = await new THREE.TextureLoader().loadAsync(`/assets/surf/hero_${name}_${k}.webp`); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = aniso; if (k === 'c' && name !== 'plaster') t.colorSpace = THREE.SRGBColorSpace; return t; }));
}));
/** Re-lay a mapped material with one of them; w, h: metres one copy covers, per metre of the model's own UV. */
export function relay(m, name, ru, rv, { bump = 1, color = 0xffffff, rough = 1, turn = 0 } = {}) {
  const [c, n] = heroTex(name).map((t) => { const q = t.clone(); q.needsUpdate = true; q.repeat.set(ru, rv); q.rotation = turn; return q; });
  m.map = c; m.normalMap = n; m.roughnessMap = null; m.metalnessMap = m.aoMap = null; m.color.set(color); m.roughness = 1; m.metalness = 0; m.normalScale.set(bump, bump); m.userData.hero = name;
  const prev = m.onBeforeCompile, key = m.customProgramCacheKey?.bind(m); m.onBeforeCompile = (sh, r) => { prev?.call(m, sh, r);
    sh.fragmentShader = sh.fragmentShader.replace('#include <normal_fragment_begin>', `#include <normal_fragment_begin>
      vec2 hN = (texture2D(normalMap, vNormalMapUv).xy * 2. - 1.) * normalScale;       // z is rebuilt: blue carries the roughness
      normal = normalize(tbn * vec3(hN, sqrt(max(.06, 1. - dot(hN, hN)))));
      #undef USE_NORMALMAP_TANGENTSPACE`).replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
      roughnessFactor = clamp(texture2D(normalMap, vNormalMapUv).b * ${rough.toFixed(2)}, .05, 1.);`); };
  m.customProgramCacheKey = () => `${key ? key() : ''}|hero${rough}`; m.needsUpdate = true; return m;
}
let once = null;
export const loadSurfaces = (renderer) => (once ||= (async () => {
  aniso = Math.min(12, renderer.capabilities.getMaxAnisotropy()); const heroes = loadHeroes();
  const [a, n, h] = await Promise.all(['a', 'n', 'h'].map((k) => pixels(`/assets/surf/srf_${k}.webp`)));
  for (let i = 0; i < a.length; i += 4) a[i + 3] = h[i];
  const make = (d) => { const t = new THREE.DataArrayTexture(new Uint8Array(d.buffer), N, N, L);
    Object.assign(t, { wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: true, anisotropy: Math.min(8, renderer.capabilities.getMaxAnisotropy()) });
    t.needsUpdate = true; return t; };
  await heroes; tex.tSrfA.value = make(a); tex.tSrfN.value = make(n);
})().catch((e) => console.error('surfaces', e)));

/**
 * finish: layer, s tiles per metre, k colour strength, bump, rough [base, spread] (absent: the material's own map),
 * wash pigment drift, edge [light, dark] wear, chip colour under worn edges, uv: lay the grain along the model's UVs.
 */
const F = {
  wall:    { layer: 'plaster', hero: 'plaster', s: 0.62, k: 1, bump: 0.95, rough: [0.9, 0.1], wash: 1.0, edge: [0.15, 0.3], tint: [1.0, 0.965, 0.90], foot: 0.55 },
  ceiling: { layer: 'plaster', s: 0.7, k: 1, bump: 0.4, rough: [0.95, 0.05], wash: 0.6, edge: [0, 0.2], tint: [0.98, 0.96, 0.92] },
  paint:   { layer: 'paint', s: 1.7, k: 0.95, bump: 0.95, rough: [0.62, 0.34], wash: 1.0, edge: [1.0, 0.95], chip: [0.50, 0.33, 0.19], foot: 0.6, chips: [1.35, 0.8] },
  enamel:  { layer: 'smudge', s: 0.9, k: 0, bump: 0.05, rough: [0.24, 0.24], wash: 0.2, edge: [0.9, 1.0], chip: [0.36, 0.20, 0.11], foot: 0.55, chips: [0.62, 1.0] },
  plastic: { layer: 'smudge', s: 3.2, k: 0.5, bump: 0.16, rough: [0.58, 0.24], wash: 0.5, edge: [0.35, 0.55] },
  dark:    { layer: 'paint', s: 3, k: 0.75, bump: 0.3, rough: [0.6, 0.3], wash: 0.7, edge: [1.0, 0.3], chip: [0.36, 0.33, 0.31] },
  metal:   { layer: 'metal', s: 3.4, k: 0.8, bump: 0.28, rough: [0.38, 0.3], wash: 0.35, edge: [0, 0.6] },
  // things held close to the eye: a fine satin brushing a few hairs wide, never the sheet-metal scan blown up
  steel:   { layer: 'metal', s: 15, k: 0.16, bump: 0.07, rough: [0.36, 0.14], wash: 0.3, edge: [0, 0.6] },
  foil:    { layer: 'smudge', s: 9, k: 0.12, bump: 0.05, rough: [0.34, 0.16], wash: 0.2, edge: [0, 0.5] },
  chrome:  { layer: 'smudge', s: 6, k: 0.4, bump: 0.06, rough: [0.2, 0.22], wash: 0.15, edge: [0, 0.4] },
  brass:   { layer: 'smudge', s: 5, k: 1, bump: 0.2, rough: [0.42, 0.3], wash: 0.9, edge: [0, 0.8] },
  // a pancake that is somebody's hand: fine lace on top, pores where it is pale
  sponge:  { layer: 'plaster', s: 11, k: 0.35, bump: 0.42, rough: [0.60, 0.16], wash: 0.35, edge: [0, 0.35], tint: [1.0, 0.985, 0.95] },
  skin:    { layer: 'plaster', s: 15, k: 0.14, bump: 0.16, rough: [0.72, 0.10], wash: 0.18, edge: [0, 0.25], tint: [1.0, 0.99, 0.97] },
  indigo:  { layer: 'cloth', s: 8.5, k: 1.0, bump: 0.95, rough: [0.94, 0.05], wash: 0.75, edge: [0.9, 0.5], chip: [0.42, 0.50, 0.66], tint: [1.25, 1.22, 1.15] },
  cloth:   { layer: 'cloth', s: 5.5, k: 0.85, bump: 0.7, rough: [0.94, 0.05], wash: 0.6, edge: [0.4, 0.4] },
  // handmade tiles: each one its own batch of glaze, not quite flat, not quite square to its neighbour
  tile:    { layer: 'wash', s: 3, k: 0.45, bump: 0.2, rough: [0.22, 0.2], wash: 0.5, edge: [0.35, 0.9], chip: [0.66, 0.48, 0.33], cell: true },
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
  [/TileGlaze/, 'tile'], [/Ceramic|BowlBlue|Porcelain|Glaze/, 'glaze'],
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
uniform sampler2DArray tSrfA, tSrfN; uniform vec4 uSf; uniform vec4 uSf2; uniform vec3 uSfChip, uSfTint; uniform vec3 uSfR; uniform vec3 uSfX;
varying vec3 vSfP; varying vec3 vSfN; varying vec3 vSfW;
vec3 sfDn; float sfRough; float sfDry;
float sfH(vec2 p) { return fract(sin(dot(p, vec2(41.7, 289.3))) * 43758.5453); }
#ifdef SF_HERO
uniform sampler2D tHa, tHn;
void sfTap(vec2 q, vec2 gx, vec2 gy, float w, float l, inout vec4 a, inout vec4 n) { vec4 c = textureGrad(tHa, q, gx, gy); a += w * vec4(c.rgb, c.g * .75); n += w * vec4(textureGrad(tHn, q, gx, gy).rgb, 1.); }
#else
void sfTap(vec2 q, vec2 gx, vec2 gy, float w, float l, inout vec4 a, inout vec4 n) { a += w * textureGrad(tSrfA, vec3(q, l), gx, gy); n += w * textureGrad(tSrfN, vec3(q, l), gx, gy); }
#endif
`;
function inject(sh, f, uv) {
  sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vSfP; varying vec3 vSfN; varying vec3 vSfW;')
    .replace('#include <begin_vertex>', `#include <begin_vertex>
      vSfP = position; vSfN = normal;
      #ifdef USE_INSTANCING
        vSfP = (instanceMatrix * vec4(position, 1.)).xyz;
      #endif
      vSfW = (modelMatrix * vec4(vSfP, 1.)).xyz;`);
  sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\n' + (sh.fragmentShader.includes('uniform mat3 normalMatrix') ? '' : 'uniform mat3 normalMatrix;\n') + (f.hero ? '#define SF_HERO\n' : '') + GLSL)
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
        float cv = (dot(nx, px) / max(dot(px, px), 1e-12) + dot(ny, py) / max(dot(py, py), 1e-12)) * .5, fade = 1. - smoothstep(.0012, .0048, sqrt(pp));
        float ridge = smoothstep(45., 230., cv) * fade, crease = smoothstep(30., 160., -cv) * fade;
        float rub = smoothstep(.30, .72, a.a * .55 + d2 * .5 + ridge * .32) * ridge * uSf2.y;
        diffuseColor.rgb = mix(diffuseColor.rgb, mix(diffuseColor.rgb * 1.22 + .02, uSfChip, uSf2.w), rub);
        diffuseColor.rgb *= 1. - crease * uSf2.z * .45;
        ${f.chips ? `{ // knocks and scratches from the painted-metal scan: bare edge round a dark heart
          vec4 k2 = texture(tSrfA, vec3(wp * uSfX.y + .17, 2.)); float dv = dot(k2.rgb, vec3(.333)) - .655, lo = smoothstep(.06, .17, -dv) * uSfX.z, hi = smoothstep(.07, .2, dv) * uSfX.z;
          diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * 1.16 + .03, hi * .7); diffuseColor.rgb = mix(diffuseColor.rgb, uSfChip * .55, lo); rub = max(rub, lo); vec2 k3 = texture(tSrfN, vec3(wp * uSfX.y + .17, 2.)).rg * 2. - 1.; m.rg += k3 * .35; }` : ''}
        ${f.cell ? `{ float row = floor((vSfP.y - .852) / .075); vec2 id = vec2(floor((vSfP.x - .2 + mod(row, 2.) * .075) / .15), row); float h1 = sfH(id), h2 = sfH(id + 7.3), h3 = sfH(id + 19.1);
          diffuseColor.rgb *= mix(vec3(.80, .78, .70), vec3(1.10, 1.09, 1.05), h1) * mix(vec3(1.04, .99, .90), vec3(.95, 1.0, .97), h2); if (h3 > .9) diffuseColor.rgb *= vec3(.80, .88, .80);
          float pool = texture(tSrfN, vec3(vSfP.xy * 2.1 + id * .37, 5.)).b; diffuseColor.rgb *= .90 + pool * .2; vec2 wv = texture(tSrfN, vec3(vSfP.xy * 1.1 + id * .61, 0.)).rg * 2. - 1.; sfDn += vec3((h2 - .5) * .10 + wv.x * .5, (h3 - .5) * .10 + wv.y * .5, 0.) / max(uSf.w, .01); m.b = clamp(m.b + (h1 - .5) * .5, 0., 1.); }` : ''}
        ${f.foot ? `{ // where feet, mops and dust have been: down by the floor
          float dn = d2 * .5 + d1 * .5, low = smoothstep(.34, .02, vSfW.y - dn * .30 + .10) * uSfX.x; diffuseColor.rgb *= mix(vec3(1.), vec3(.66, .58, .50), low * .8); }` : ''}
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
    uSfR: { value: new THREE.Vector3(g.rough?.[0] ?? 0.7, g.rough?.[1] ?? 0.1, g.floor ?? 0) }, uSfX: { value: new THREE.Vector3(g.foot ?? 0, g.chips?.[0] ?? 1, g.chips?.[1] ?? 0) } };
  if (g.hero) { const [a, n] = heroTex(g.hero); U.tHa = { value: a }; U.tHn = { value: n }; }
  m.userData.surface = U;
  const prev = m.onBeforeCompile, key = m.customProgramCacheKey?.bind(m);
  m.onBeforeCompile = (sh, r) => { prev?.call(m, sh, r); Object.assign(sh.uniforms, U); inject(sh, g, uv); };
  const base = prev && prev !== THREE.Material.prototype.onBeforeCompile ? key() : '';
  m.customProgramCacheKey = () => `${base}|sf3|${!!g.rough}|${uv}|${g.hero || ''}|${!!g.chips}${!!g.cell}${!!g.foot}`;
  if (!metal) m.envMapIntensity = Math.min(m.envMapIntensity ?? 1, kind === 'glaze' ? 1 : 0.75);
  m.needsUpdate = true;
  return m;
}
export function finishAll(root, only) {
  root.traverse((o) => { if (o.isMesh && !o.userData.dough && (!only || only(o))) for (const m of [o.material].flat()) finish(m); });
}
