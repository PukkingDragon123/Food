import * as THREE from 'three';

/** The prep table remembers: spilled flour, batter flicked off the whisk, a dropped egg. Two painted maps over the table top. */
const AREA = { x0: 1.0, x1: 2.2, z0: -1.67, z1: -0.92, y: 0.72 }, W = 2048, H = 1280;
const NOISE = /* glsl */`
  float h2(vec2 p) { vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
  float n2(vec2 x) { vec2 i = floor(x), f = fract(x); f = f * f * (3. - 2. * f); return mix(mix(h2(i), h2(i + vec2(1,0)), f.x), mix(h2(i + vec2(0,1)), h2(i + vec2(1,1)), f.x), f.y); }`;

export class Mess {
  constructor(renderer, scene) { this.r = renderer; this.scene = scene; this.queue = []; this.any = false; }

  _build() {
    const o = { type: THREE.HalfFloatType, depthBuffer: false, minFilter: THREE.LinearMipmapLinearFilter, generateMipmaps: true, anisotropy: 8 };
    this.wet = new THREE.WebGLRenderTarget(W, H, o); this.dry = new THREE.WebGLRenderTarget(W, H, o);
    this.cam = new THREE.OrthographicCamera(0, 1, 1, 0, -1, 1); this.qs = new THREE.Scene();
    const mk = (blend, frag) => new THREE.ShaderMaterial({ transparent: true, depthTest: false, depthWrite: false, ...blend,
      uniforms: { uC: { value: new THREE.Vector4() }, uCol: { value: new THREE.Vector4() }, uSeed: { value: 0 }, uDir: { value: new THREE.Vector3() } },
      vertexShader: `uniform vec4 uC; varying vec2 vQ; void main() { vQ = position.xy * 2.; vec2 p = uC.xy + position.xy * 2. * uC.zw; gl_Position = vec4(p * 2. - 1., 0., 1.); }`,
      fragmentShader: `uniform vec4 uCol; uniform float uSeed; uniform vec3 uDir; varying vec2 vQ; ${NOISE}\n${frag}` });
    // a drop: round where it lands, drawn out and beaded along the way it was flying; its height is kept in alpha
    this.mWet = mk({ blending: THREE.CustomBlending, blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor }, `
      void main() { vec2 p = vQ; float ca = uDir.x, sa = uDir.y; p = mat2(ca, -sa, sa, ca) * p; float e = uDir.z; p.y *= 1. + e * 1.8; p.x *= 1. + e * .15;
        float a = atan(p.y, p.x), r = length(p) * (1. + (n2(vec2(a * 2.2 + uSeed * 30., uSeed * 9.)) - .5) * .55 + (n2(vec2(a * 6. + 8., uSeed * 40.)) - .5) * .18);
        float hgt = sqrt(max(0., 1. - r * r * 1.25)); if (hgt <= 0.) discard;
        gl_FragColor = vec4(uCol.rgb, uCol.a * smoothstep(0., .5, hgt) * (.55 + .45 * hgt)); }`);
    this.mDry = mk({ blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor }, `
      void main() { float a = atan(vQ.y, vQ.x), r = length(vQ); float ray = n2(vec2(a * 3. + uSeed * 20., uSeed * 7.)) * .6 + n2(vec2(a * 9., r * 3. + uSeed * 11.)) * .4;
        float d = pow(max(0., 1. - r * (1.15 - ray * .5)), 1.7) * (.55 + .9 * n2(vQ * 5. + uSeed * 50.)); gl_FragColor = vec4(uCol.rgb * d * uCol.a, d * uCol.a); }`);
    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), this.mWet); this.quad.frustumCulled = false; this.qs.add(this.quad);
    const old = this.r.getRenderTarget(), c = this.r.getClearColor(new THREE.Color()), ca = this.r.getClearAlpha();
    this.r.setClearColor(0, 0); for (const t of [this.wet, this.dry]) { this.r.setRenderTarget(t); this.r.clear(true, false, false); } this.r.setRenderTarget(old); this.r.setClearColor(c, ca);

    const m = new THREE.MeshPhysicalMaterial({ transparent: true, depthWrite: false, roughness: 0.9, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
    m.onBeforeCompile = (sh) => {
      sh.uniforms.tWet = { value: this.wet.texture }; sh.uniforms.tDry = { value: this.dry.texture };
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vMU;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvMU = uv;');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
        uniform sampler2D tWet, tDry; varying vec2 vMU; float mWet, mDry; vec2 mG; ${NOISE}`)
        .replace('#include <color_fragment>', `
          vec4 w = texture2D(tWet, vMU), d = texture2D(tDry, vMU); vec2 m2 = vMU * vec2(1.2, .75);
          // powder lies as grains: thin places show single specks, thick ones close over and clump
          float g = n2(m2 * 1500.) * .5 + n2(m2 * 640. + 3.) * .3 + n2(m2 * 190. + 9.) * .2;
          mDry = smoothstep(1. - min(d.a, .97), 1.28 - min(d.a, .97) * .8, g + .12); mWet = smoothstep(.16, .42, w.a);
          vec3 dc = d.rgb / max(d.a, 1e-3) * (.86 + .2 * g); float al = max(mDry * .96, mWet * .97); if (al < .01) discard;
          diffuseColor.rgb = mix(w.rgb, dc, mDry * (1. - mWet * .6)); diffuseColor.a = al;
          vec2 e = vec2(1. / ${W}., 1. / ${H}.) * 1.5;
          mG = vec2(texture2D(tWet, vMU + vec2(e.x, 0.)).a - texture2D(tWet, vMU - vec2(e.x, 0.)).a, texture2D(tWet, vMU + vec2(0., e.y)).a - texture2D(tWet, vMU - vec2(0., e.y)).a) * 1.6
             + vec2(texture2D(tDry, vMU + vec2(e.x, 0.)).a - texture2D(tDry, vMU - vec2(e.x, 0.)).a, texture2D(tDry, vMU + vec2(0., e.y)).a - texture2D(tDry, vMU - vec2(0., e.y)).a) * 1.2;`)
        .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(.95, .26, mWet * (1. - mDry));')
        .replace('#include <normal_fragment_maps>', 'normal = normalize(normal + (viewMatrix * vec4(-mG.x, 0., mG.y, 0.)).xyz);');
    };
    const pg = new THREE.PlaneGeometry(AREA.x1 - AREA.x0, AREA.z1 - AREA.z0); pg.rotateX(-Math.PI / 2);
    this.mesh = new THREE.Mesh(pg, m); this.mesh.position.set((AREA.x0 + AREA.x1) / 2, AREA.y + 0.0003, (AREA.z0 + AREA.z1) / 2);
    this.mesh.receiveShadow = true; this.mesh.renderOrder = 1; this.mesh.userData.noPick = true; this.mesh.raycast = () => {};
    this.scene.add(this.mesh);
  }

  on(p, pad = 0) { return p.x > AREA.x0 + pad && p.x < AREA.x1 - pad && p.z > AREA.z0 + pad && p.z < AREA.z1 - pad; }

  /** kind 'dry' (powder, adds up) or 'wet' (drop). p world, r metres, col sRGB 0-255, amt 0..1, dir flight vector for a stretched drop. */
  splat(kind, p, r, col, amt = 1, dir) { if (this.on(p, -r)) this.queue.push([kind, p.x, p.z, r, col, amt, dir?.clone()]); }

  clear() { if (this.mesh) { this.mesh.removeFromParent(); this.mesh.geometry.dispose(); this.mesh.material.dispose(); this.wet.dispose(); this.dry.dispose(); this.mesh = null; } this.queue.length = 0; }

  update() {
    if (!this.queue.length) return;
    if (!this.mesh) this._build();
    const r = this.r, old = r.getRenderTarget(), ac = r.autoClear; r.autoClear = false;
    const q = this.queue.splice(0, 40).sort((a, b) => (a[0] < b[0] ? -1 : 1));
    for (let i = 0; i < q.length; i++) {
      const [kind, x, z, rad, col, amt, dir] = q[i], m = kind === 'wet' ? this.mWet : this.mDry, u = m.uniforms;
      const sp = dir ? Math.hypot(dir.x, dir.z) : 0, e = kind === 'wet' ? Math.min(1, sp * 0.9) : 0, rr = rad * (1 + e * 0.5);
      u.uC.value.set((x - AREA.x0) / (AREA.x1 - AREA.x0), 1 - (z - AREA.z0) / (AREA.z1 - AREA.z0), rr / (AREA.x1 - AREA.x0), rr / (AREA.z1 - AREA.z0));
      u.uCol.value.set(...col.map((c) => (c / 255) ** 2.2), amt); u.uSeed.value = Math.random();
      u.uDir.value.set(sp ? dir.x / sp : 1, sp ? -dir.z / sp : 0, e);
      this.quad.material = m; r.setRenderTarget(kind === 'wet' ? this.wet : this.dry); r.render(this.qs, this.cam);
    }
    r.setRenderTarget(old); r.autoClear = ac;
  }
}
