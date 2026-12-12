/** Wind in hanging cloth: the hem sways most, the gathered top stays put. Shared by every curtain. */
export function clothWave(mesh, uniforms) {
  const geo = mesh.geometry; geo.computeBoundingBox();
  const top = geo.boundingBox.max.y, len = geo.boundingBox.max.y - geo.boundingBox.min.y;
  mesh.material.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, uniforms, { uTop: { value: top }, uLen: { value: len } });
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nuniform float uTime, uWind, uTop, uLen;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        float hh = clamp((uTop - position.y) / uLen, 0., 1.);
        float w = sin(uTime * 0.7 + position.x * 2.6 + position.z * 1.9) * 0.6 + sin(uTime * 1.9 + position.x * 9.0 - position.z * 7.0) * 0.25 + sin(uTime * 0.31) * 0.4;
        transformed.x += w * hh * hh * uWind * 0.6;
        transformed.z += w * hh * hh * uWind;
        transformed.y += abs(w) * hh * hh * uWind * 0.15;`);
  };
}
