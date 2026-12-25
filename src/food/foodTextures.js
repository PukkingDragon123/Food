import * as THREE from 'three';

/**
 * Scanned food surfaces (tools/make_food_textures.py): real cookie, biscuit, roll crust, muffin top, bread crumb,
 * sponge, whipped cream and loose powder, one tile per array layer. Every sculptable food samples these triplanar.
 */
export const LAYER = { cookie: 0, biscuit: 1, crust: 2, cake: 3, crumb: 4, sponge: 5, cream: 6, powder: 7 };
const N = 1024, L = 8;
const blank = (rgba) => {                                       // until the scans arrive (and in headless tools)
  const d = new Uint8Array(4 * L); for (let i = 0; i < L; i++) d.set(rgba, i * 4);
  const t = new THREE.DataArrayTexture(d, 1, 1, L); t.needsUpdate = true; return t;
};
export const foodTex = { tFoodA: { value: blank([188, 188, 188, 128]) }, tFoodN: { value: blank([128, 128, 0, 255]) }, uFoodMean: { value: Array.from({ length: L }, () => new THREE.Vector3(0.5, 0.5, 0.5)) } };

const pixels = async (url) => {
  const bmp = await createImageBitmap(await (await fetch(url)).blob(), { colorSpaceConversion: 'none', premultiplyAlpha: 'none' });
  const c = new OffscreenCanvas(bmp.width, bmp.height), x = c.getContext('2d', { willReadFrequently: true });
  x.drawImage(bmp, 0, 0); bmp.close?.();
  return x.getImageData(0, 0, c.width, c.height).data;
};
let once = null;
export function loadFoodTextures(renderer) {
  return (once ||= (async () => {
    const [a, n, meta] = await Promise.all([pixels('/assets/food/alb.webp'), pixels('/assets/food/nrm.webp'), fetch('/assets/food/layers.json').then((r) => r.json())]);
    const nn = new Uint8Array(N * N * L * 2);
    for (let i = 0, j = 0; i < n.length; i += 4, j += 2) { nn[j] = n[i]; nn[j + 1] = n[i + 1]; a[i + 3] = n[i + 2]; }   // relief height rides in the colour's alpha
    const make = (data, format) => {
      const t = new THREE.DataArrayTexture(new Uint8Array(data.buffer), N, N, L);
      Object.assign(t, { format, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: true, anisotropy: Math.min(8, renderer.capabilities.getMaxAnisotropy()) });
      t.needsUpdate = true; return t;
    };
    foodTex.tFoodA.value = make(a, THREE.RGBAFormat);
    foodTex.tFoodN.value = make(nn, THREE.RGFormat);
    meta.mean.forEach((m, i) => foodTex.uFoodMean.value[i].fromArray(m));
  })().catch((e) => console.error('food textures', e)));
}

/** GLSL: skin(layer, p, n, tilesPerMetre) -> colour ratio around the layer's mean, height 0..1, object-space normal offset. */
export const foodGLSL = /* glsl */`
precision highp sampler2DArray;
uniform sampler2DArray tFoodA, tFoodN; uniform vec3 uFoodMean[${L}];
struct Skin { vec3 col; float h; vec3 dn; };
Skin skinAt(float layer, vec3 p, vec3 n, float s) {
  vec3 w = pow(abs(n), vec3(5.)); w /= w.x + w.y + w.z;
  vec3 q = p * s; Skin k; k.col = vec3(0.); k.h = 0.; k.dn = vec3(0.);
  // gradients are taken outside the branches; a face usually needs one projection, a curve two
  vec3 qx = dFdx(q), qy = dFdy(q); vec4 a; vec2 t;
  if (w.x > .03) { a = textureGrad(tFoodA, vec3(q.zy, layer), qx.zy, qy.zy); t = textureGrad(tFoodN, vec3(q.zy, layer), qx.zy, qy.zy).rg * 2. - 1.; k.col += w.x * pow(a.rgb, vec3(2.2)); k.h += w.x * a.a; k.dn += w.x * vec3(0., -t.y, t.x); }
  if (w.y > .03) { a = textureGrad(tFoodA, vec3(q.xz, layer), qx.xz, qy.xz); t = textureGrad(tFoodN, vec3(q.xz, layer), qx.xz, qy.xz).rg * 2. - 1.; k.col += w.y * pow(a.rgb, vec3(2.2)); k.h += w.y * a.a; k.dn += w.y * vec3(t.x, 0., -t.y); }
  if (w.z > .03) { a = textureGrad(tFoodA, vec3(q.xy, layer), qx.xy, qy.xy); t = textureGrad(tFoodN, vec3(q.xy, layer), qx.xy, qy.xy).rg * 2. - 1.; k.col += w.z * pow(a.rgb, vec3(2.2)); k.h += w.z * a.a; k.dn += w.z * vec3(t.x, -t.y, 0.); }
  k.col /= uFoodMean[int(layer + .5)];
  return k;
}
`;
export const foodVertGLSL = /* glsl */`
precision highp sampler2DArray;
uniform sampler2DArray tFoodA;
float skinH(float layer, vec3 p, vec3 n, float s) {
  vec3 w = pow(abs(n), vec3(5.)); w /= w.x + w.y + w.z; vec3 q = p * s;
  return w.x * textureLod(tFoodA, vec3(q.zy, layer), 3.).a + w.y * textureLod(tFoodA, vec3(q.xz, layer), 3.).a + w.z * textureLod(tFoodA, vec3(q.xy, layer), 3.).a;
}
`;
