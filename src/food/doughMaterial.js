import * as THREE from 'three';

/**
 * One physically-based material for all sculptable food.
 * Per-vertex data from the volume worker:
 *   aCol  : raw albedo (sRGB) + flour dust (a)
 *   aPaint: decoration paint rgba (icing, chocolate, blush)
 *   aExt  : bake exposure, crumb(interior) factor, cavity, material id
 * Uniforms drive live baking (browning + spread) so the oven needs no re-meshing.
 */
const noiseGLSL = /* glsl */`
float h31(vec3 p) { p = fract(p * vec3(.1031, .1030, .0973)); p += dot(p, p.yxz + 33.33); return fract((p.x + p.y) * p.z); }
float vn3(vec3 x) {
  vec3 i = floor(x), f = fract(x); vec3 u = f * f * (3. - 2. * f);
  return mix(mix(mix(h31(i), h31(i + vec3(1,0,0)), u.x), mix(h31(i + vec3(0,1,0)), h31(i + vec3(1,1,0)), u.x), u.y),
             mix(mix(h31(i + vec3(0,0,1)), h31(i + vec3(1,0,1)), u.x), mix(h31(i + vec3(0,1,1)), h31(i + vec3(1,1,1)), u.x), u.y), u.z);
}
float fbm3(vec3 p) { return vn3(p) * .5 + vn3(p * 2.07 + 1.7) * .25 + vn3(p * 4.13 + 3.1) * .125 + vn3(p * 8.3 + 7.7) * .0625; }
// cellular: returns (F1, F2-F1)
vec2 cell3(vec3 p) {
  vec3 i = floor(p), f = fract(p); float f1 = 9., f2 = 9.;
  for (int z = -1; z <= 1; z++) for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
    vec3 g = vec3(x, y, z); vec3 o = vec3(h31(i + g), h31(i + g + 17.1), h31(i + g + 31.7));
    float d = length(g + o - f);
    if (d < f1) { f2 = f1; f1 = d; } else if (d < f2) f2 = d;
  }
  return vec2(f1, f2 - f1);
}
vec3 srgb2lin(vec3 c) { return pow(c, vec3(2.2)); }
// Maillard browning ramp (sRGB authored)
vec3 maillard(float b) {
  vec3 c0 = vec3(.93, .82, .60), c1 = vec3(.94, .76, .46), c2 = vec3(.86, .58, .29), c3 = vec3(.66, .38, .16), c4 = vec3(.36, .19, .08), c5 = vec3(.10, .06, .035);
  vec3 c = b < .3 ? mix(c0, c1, b / .3) : b < .65 ? mix(c1, c2, (b - .3) / .35) : b < 1. ? mix(c2, c3, (b - .65) / .35) : b < 1.4 ? mix(c3, c4, (b - 1.) / .4) : mix(c4, c5, clamp((b - 1.4) / .6, 0., 1.));
  return c;
}
vec3 bumpN(vec3 pos, vec3 n, float hgt) {
  vec3 sx = dFdx(pos), sy = dFdy(pos);
  vec3 r1 = cross(sy, n), r2 = cross(n, sx);
  float det = dot(sx, r1);
  vec3 grad = sign(det) * (dFdx(hgt) * r1 + dFdy(hgt) * r2);
  return normalize(abs(det) * n - grad);
}
`;

export function createDoughMaterial(opts = {}) {
  const m = new THREE.MeshPhysicalMaterial({
    color: 0xffffff, roughness: 0.6, metalness: 0, sheen: 0.35, sheenRoughness: 0.6, sheenColor: new THREE.Color(1, 0.92, 0.8),
    clearcoat: 1, clearcoatRoughness: 0.18, specularIntensity: 0.6,
  });
  const u = m.userData.uniforms = {
    uBake: { value: 0 },        // live browning amount
    uCrack: { value: 1 },       // crackle strength (soft domes barely crack)
    uGrain: { value: 1 },       // surface relief: cookie dough is lumpy, bean paste nearly smooth
    uSpread: { value: 0 },      // live spread
    uSink: { value: 0 },
    uCenter: { value: new THREE.Vector3() },
    uDone: { value: 0 },        // interior doneness (crumb color)
    uSpecks: { value: opts.specks ?? 0.3 },
    uWet: { value: opts.wet ?? 0.5 },
    uGloss: { value: 0 },       // egg wash
    uSelect: { value: 0 },
    uCrumbStyle: { value: opts.crumbStyle ?? 0 }, // 0 cookie, 1 bread
    uPores: { value: 1 },
    uLemon: { value: 0 },       // 1: lemon flesh drawn per pixel (segments, membranes, juice vesicles)
    uLemonAx: { value: new THREE.Vector4(0, 0, 0, 0.04) },  // axis y, axis z, centre x, half length (volume-local)
    uLemonR: { value: 0.026 },
    uSubK: { value: 1 },        // light carried through the body: pale paste and cheesecake glow in their shadows       // 0: a dense set filling (cheesecake, pudding) shows a smooth, creamy cut
  };
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, u);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>
        attribute vec4 aCol; attribute vec4 aPaint; attribute vec4 aExt;
        varying vec4 vCol; varying vec4 vPaint; varying vec4 vExt; varying vec3 vObj;
        uniform float uSpread, uSink; uniform vec3 uCenter;`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vCol = aCol; vPaint = aPaint; vExt = aExt; vObj = position;
        transformed.xz = uCenter.xz + (transformed.xz - uCenter.xz) * (1. + uSpread);
        transformed.y = transformed.y * (1. - uSink * 0.5);`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
        varying vec4 vCol; varying vec4 vPaint; varying vec4 vExt; varying vec3 vObj;
        uniform float uBake, uDone, uSpecks, uWet, uGloss, uSelect, uCrumbStyle, uCrack, uGrain, uPores, uSubK, uLemon, uLemonR; uniform vec4 uLemonAx;
        float gRough; float gCoat; float gSub; float gHeight; float gChoc;
        ${noiseGLSL}`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        {
          vec3 p = vObj;
          float expo = vExt.x, crumb = vExt.y, cav = vExt.z, matId = vExt.w;
          vec3 raw = srgb2lin(vCol.rgb);
          float flour = vCol.a;
          // anti-aliasing: fade noise octaves whose wavelength drops under ~3 pixels
          float fw = length(fwidth(p)) + 1e-7;
          #define AAF(f) (1. - smoothstep(0.22, 0.55, fw * (f)))
          float n1 = fbm3(p * 700.);
          float n2 = mix(0.5, vn3(p * 2600.), AAF(2600.));
          // ---- raw dough: soft mottling, tiny vanilla specks, flour dust
          vec3 alb = raw * (0.94 + 0.12 * (n1 - 0.5));
          float speck = smoothstep(0.91, 0.97, vn3(p * 1500. + 3.1)) * uSpecks * AAF(1500.);
          alb *= 1. - 0.55 * speck;
          float rough = mix(0.56 - 0.06 * uGrain, 0.56 + 0.06 * uGrain, n2) - uWet * 0.12;
          float hgt = ((n1 - 0.5) * 0.00018 + (n2 - 0.5) * 0.00004) * uGrain;
          // ---- baking: exposure-weighted browning + crackle
          float b = clamp(uBake * (0.35 + expo * 1.25) + (n1 - 0.5) * 0.08 * uBake, 0., 2.2);
          vec3 mult = srgb2lin(maillard(b)) / srgb2lin(vec3(.93, .82, .60));
          vec3 baked = alb * mult;
          // crackle: few, broad fissures; lines thinner than a pixel fade out instead of aliasing into a grid
          vec2 cr = cell3(p * 260.);
          float cw = 0.05 + fw * 260. * 1.5;
          float crack = (1. - smoothstep(0.0, cw, cr.y)) * (0.05 / cw) * smoothstep(0.15, 0.6, uBake) * uCrack;
          float bakeMix = smoothstep(0.0, 0.25, uBake);
          alb = mix(alb, baked * (1. - crack * 0.18), bakeMix);
          rough = mix(rough, 0.84 + n2 * 0.08, bakeMix);
          hgt += bakeMix * (crack * -0.00012 + (cr.x - 0.5) * 0.00006);
          // sugar glints on baked surface
          float glint = smoothstep(0.975, 0.995, vn3(p * 2200.)) * bakeMix * AAF(2200.) * 0.6;
          rough = mix(rough, 0.35, glint);
          // ---- crumb interior revealed by bites
          if (crumb > 0.01) {
            float pf = uCrumbStyle > 0.5 ? 480. : 1100.;
            vec2 pc = cell3(p * pf);
            float pore = smoothstep(0.45, 0.2, pc.x) * AAF(pf) * uPores;
            vec3 inner = mix(raw * 0.985, raw * srgb2lin(maillard(0.12 + uDone * 0.18)) / srgb2lin(vec3(.93, .82, .60)) * 1.04, uPores);
            inner *= 1. - pore * 0.28;
            inner *= 0.92 + 0.16 * mix(0.5, vn3(p * 2400.), AAF(2400.));
            alb = mix(alb, inner, crumb);
            rough = mix(rough, mix(0.42, 0.96, uPores), crumb);
            hgt = mix(hgt, -pore * 0.0003 + (vn3(p * 2200.) - 0.5) * 0.00022 * AAF(2200.) * mix(0.25, 1., uPores), crumb);
          }
          // ---- flour dust (raw dough only)
          float fl = flour * smoothstep(0.35, 0.75, mix(0.5, vn3(p * 1800.), AAF(1800.)) * 0.6 + n1 * 0.6) * (1. - bakeMix * 0.85);
          alb = mix(alb, vec3(0.93, 0.91, 0.86), fl * 0.85);
          rough = mix(rough, 0.97, fl);
          // ---- lemon flesh: too fine for the voxel colours, so it is drawn here from the fruit's own geometry
          float gLemon = 0.;
          if (uLemon > 0.5 && matId < 0.5) {
            float ly = uLemonAx.x - p.y, lz = p.z - uLemonAx.y;
            float rho = length(vec2(ly, lz)), th = atan(lz, ly);
            float lx = (p.x - uLemonAx.z) / uLemonAx.w, ex = clamp(1. - lx * lx, 0.02, 1.);
            float uu = rho / max(sqrt(ex) * uLemonR, 1e-4) + (vn3(p * vec3(160., 60., 60.)) - .5) * 0.08;
            // segment walls: radial sheets where the spoon digs in; on the long cut, pale lines running tip to tip
            float seg = th / 6.2831853 * 10.;
            float memA = 1. - smoothstep(0.0, 0.022 + 0.0004 / max(rho, 0.002), abs(seg - floor(seg + .5)));
            float mw = 0.7 + 0.6 * vn3(p * vec3(90., 40., 40.));
            float memB = max(1. - smoothstep(0.0, 0.022 * mw, abs(uu - 0.40)), 1. - smoothstep(0.0, 0.018 * mw, abs(uu - 0.74))) * 0.8;
            float core = 1. - smoothstep(0.0008 + 0.0006 * ex, 0.0014 + 0.0007 * ex, rho + (vn3(p * 300.) - .5) * 0.0005);
            float mem = max(max(memA, memB), core);
            // juice vesicles: slim cells pointing at the core, each a bead that catches its own glint
            vec3 q = vec3(p.x * 1500., p.y * 1500., p.z * 620.);
            vec2 ve = cell3(q);
            float vAA = AAF(1500.);
            float vwall = (1. - smoothstep(0.0, 0.16, ve.y)) * vAA;
            vec3 juice = mix(vec3(0.60, 0.33, 0.012), vec3(0.86, 0.60, 0.05), clamp(vn3(q * 0.21) * 0.7 + (1. - ve.x) * 0.35, 0., 1.));
            vec3 memC = vec3(0.90, 0.86, 0.68);
            alb = mix(mix(juice, mix(juice, memC, 0.5), vwall * 0.6), memC, mem);
            rough = mix(0.3 + vwall * 0.25, 0.6, mem);
            hgt = ((0.5 - ve.x) * 0.00011 * vAA - vwall * 0.00004) * (1. - mem) + (n1 - .5) * 0.00004;
            gLemon = 1. - mem;
          }
          // ---- decorations: paint + material ids
          vec3 pc = srgb2lin(vPaint.rgb);
          float isChoc = smoothstep(0.45, 0.62, matId) * (1. - smoothstep(1.45, 1.62, matId));
          float isIcing = smoothstep(1.45, 1.62, matId) * (1. - smoothstep(2.45, 2.62, matId));
          float isPowder = smoothstep(2.45, 2.62, matId) * (1. - smoothstep(3.45, 3.62, matId));
          float isHoney = smoothstep(5.45, 5.62, matId);
          float isCraq = smoothstep(4.45, 4.62, matId) * (1. - isHoney);
          float isCaramel = smoothstep(3.45, 3.62, matId) * (1. - isCraq);
          // interpolated alpha thresholded like an SDF font: crisp sub-vertex edges for chocolate/icing,
          // powder (blush, cocoa dust) keeps its soft airbrushed falloff
          float pa = mix(smoothstep(0.32, 0.62, vPaint.a + (n2 - 0.5) * 0.06), vPaint.a, isPowder);
          alb = mix(alb, pc, pa);
          rough = mix(rough, 0.13 + n2 * 0.05, isChoc * pa);   // tempered chocolate pearls: glassy, a sharp window highlight, black in between
          rough = mix(rough, 0.48, isIcing * pa);
          rough = mix(rough, 0.92, isPowder * pa);
          hgt = mix(hgt, (n2 - 0.5) * 0.00002, (isChoc + isIcing) * pa);
          gCoat = isChoc * pa * 0.12 + uGloss * (1. - isChoc * pa);
          gChoc = isChoc * pa;
          // caramel: syrupy amber before the oven, sets darker and glassy after
          alb = mix(alb, pc * mix(vec3(1.0), vec3(0.74, 0.55, 0.36), bakeMix), isCaramel * pa);
          rough = mix(rough, 0.14 + n2 * 0.08, isCaramel * pa);
          hgt = mix(hgt, (n2 - 0.5) * 0.00001, isCaramel * pa);
          // honey glaze: a clear amber film, the cake's own colour glowing through where it is thin, glassy wet
          vec3 honeyC = mix(pc, alb * srgb2lin(vec3(1.0, 0.72, 0.28)) * 1.15, 0.4);
          alb = mix(alb, honeyC, isHoney * pa);
          rough = mix(rough, 0.05 + n2 * 0.03, isHoney * pa);
          hgt = mix(hgt, 0.0, isHoney * pa);
          gCoat = max(gCoat, isHoney * pa);
          gCoat += isCaramel * pa * 0.85;
          // craquelin: a brown-sugar crumble laid on choux. Raw it is sandy beige; in the oven the puff grows under
          // it and it breaks into crisp plates, the pale shell showing in the fissures between them
          if (isCraq > 0.01) {
            // the crumble: sugared butter-flour granules in clumps, two sizes, each a little dome with shade between
            vec2 g1 = cell3(p * 1150. + 7.1), g2 = cell3(p * 2300. + 1.3);
            float gr = mix(0.5, 1. - g1.x, AAF(1150.)) * 0.62 + mix(0.5, 1. - g2.x, AAF(2300.)) * 0.38;
            float clump = fbm3(p * 480.);
            // it breaks as the puff grows: small wandering cracks, mostly closed, dark with shade; a few gape onto
            // the paler shell
            vec3 wq = p * 430. + vec3(fbm3(p * 120.), fbm3(p * 120. + 5.2), fbm3(p * 120. + 9.4)) * 1.9;
            vec2 pl = cell3(wq);
            float opn = smoothstep(0.5, 0.86, vn3(p * 170. + 2.3));
            float fis = (1. - smoothstep(0.0, 0.03 + 0.06 * opn + fw * 430. * 1.5, pl.y)) * smoothstep(0.1, 0.5, uBake) * (0.12 + 0.88 * opn) * AAF(430.);
            vec3 rawC = raw * (0.86 + 0.26 * gr);
            // baked: butter-gold granules, sandier on their crowns, toasted in the gaps (a palette, not a ramp on the
            // dough colour, which compounds into orange)
            vec3 cDeep = srgb2lin(vec3(0.54, 0.32, 0.13)), cMid = srgb2lin(vec3(0.86, 0.60, 0.30)), cHi = srgb2lin(vec3(0.94, 0.77, 0.47));
            vec3 crust = mix(cDeep, cMid, smoothstep(0.18, 0.62, gr + (clump - .5) * 0.3));
            crust = mix(crust, cHi, smoothstep(0.72, 0.95, gr) * 0.65);
            crust *= mix(1.08, 0.72, clamp((uBake - 0.7) / 0.9, 0., 1.)) * (0.94 + 0.12 * vn3(p * 90.));
            vec3 cq = mix(rawC, crust, bakeMix);
            vec3 under = srgb2lin(maillard(clamp(uBake * 0.55, 0., 2.2)));
            cq = mix(cq, mix(cq * 0.5, under, smoothstep(0.75, 1., opn)), fis * 0.75);
            alb = mix(alb, cq, isCraq);
            float glit = smoothstep(0.86, 0.96, gr) * smoothstep(0.6, 0.9, vn3(p * 1700.)) * AAF(1700.) * bakeMix;   // sugar crystals
            rough = mix(rough, mix(0.9, 0.84 - glit * 0.35, bakeMix), isCraq);
            hgt = mix(hgt, (gr - 0.5) * 0.00032 + (clump - 0.5) * 0.00018 - fis * 0.0003, isCraq);
          }
          // cavity darkening (soft, dough scatters light so never pitch black)
          alb *= 1. - cav * 0.45;
          diffuseColor.rgb = alb;
          gRough = rough; gHeight = hgt;
          gSub = (1. - bakeMix * 0.6) * (1. - crumb) * (1. + gLemon * 1.6) + isHoney * pa * 3.;
        }`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
        roughnessFactor = gRough;`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        normal = bumpN(-vViewPosition, normal, gHeight);`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        totalEmissiveRadiance += diffuseColor.rgb * 0.035 * gSub * uSubK + vec3(1.0, 0.75, 0.35) * uSelect * 0.06;`)
      .replace('#include <lights_physical_fragment>', `#include <lights_physical_fragment>
        #ifdef USE_CLEARCOAT
        material.clearcoat = clamp(gCoat, 0., 1.);
        #endif
        // chocolate pearls: a black body with one crisp highlight, not a bronze mirror of the warm room
        material.specularF90 = mix(material.specularF90, 0.35, gChoc);
        material.specularColor *= 1. - 0.7 * gChoc;
        material.specularColorBlended *= 1. - 0.7 * gChoc;
        #ifdef USE_CLEARCOAT
        material.clearcoatRoughness = 0.18;
        #endif`);
  };
  m.customProgramCacheKey = () => 'dough-v4';
  return m;
}
