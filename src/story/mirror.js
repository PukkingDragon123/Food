import * as THREE from 'three';

/**
 * Glass at night: whatever stands in the room, faintly, over whatever is outside. A true planar reflection, drawn from the mirrored eye.
 * plane: centre, the way it faces, and its size. `layer` is what only mirrors can see (you).
 */
export class WindowMirror {
  constructor({ at, normal, w, h, layer = 3, scale = 0.6 }) {
    this.rt = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 2 }); this.cam = new THREE.PerspectiveCamera(); this.cam.layers.enable(layer); this.scale = scale; this.n = normal.clone().normalize(); this.at = at.clone(); this.hide = [];
    const m = this.mat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, uniforms: { tR: { value: this.rt.texture }, uM: { value: new THREE.Matrix4() }, uK: { value: 0 }, uT: { value: 0 } },
      vertexShader: 'uniform mat4 uM; varying vec4 vR; varying vec2 vP; void main() { vR = uM * vec4(position, 1.); vP = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
      // old glass is not quite flat, and tonight there is water on it
      fragmentShader: `uniform sampler2D tR; uniform float uK, uT; varying vec4 vR; varying vec2 vP;
        float h(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5); } float n(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + 1.), f.x), f.y); }
        void main() { vec2 uv = vR.xy / vR.w, w = vec2(n(vP * 5.) - .5, n(vP * 5. + 9.) - .5) * .004; float run = n(vec2(vP.x * 46., vP.y * 3. + uT * .22)); w = w * .6 + (smoothstep(.80, .95, run)) * vec2(.003, .006); vec3 c = texture2D(tR, uv + w).rgb; float e = max(c.r, max(c.g, c.b)); gl_FragColor = vec4(c * uK, clamp(.84 * uK + e * .3 * uK, 0., .97)); }` });
    this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), m); this.mesh.position.copy(at); this.mesh.lookAt(at.clone().add(this.n)); this.mesh.renderOrder = 30; this.mesh.frustumCulled = false; this.mesh.onBeforeRender = (r, s, c) => this._draw(r, s, c); this.mesh.name = 'WindowMirror';
  }
  _draw(renderer, scene, camera) {
    if (this.busy || !camera.isPerspectiveCamera || camera === this.cam || this.mat.uniforms.uK.value < 0.01) return; const { n, at, cam } = this, eye = camera.getWorldPosition(new THREE.Vector3()), d = eye.clone().sub(at).dot(n); if (d < 0) return; this.busy = true;
    const size = renderer.getDrawingBufferSize(new THREE.Vector2()), W = Math.max(64, Math.round(size.x * this.scale)), H = Math.max(64, Math.round(size.y * this.scale)); if (this.rt.width !== W || this.rt.height !== H) this.rt.setSize(W, H);
    const mir = (p) => p.addScaledVector(n, -2 * p.clone().sub(at).dot(n)), look = mir(new THREE.Vector3(0, 0, -1).applyQuaternion(camera.getWorldQuaternion(new THREE.Quaternion())).add(eye)), up = new THREE.Vector3(0, 1, 0).applyQuaternion(camera.getWorldQuaternion(new THREE.Quaternion())).reflect(n);
    cam.position.copy(mir(eye.clone())); cam.up.copy(up); cam.lookAt(look); cam.near = camera.near; cam.far = camera.far; cam.updateMatrixWorld(); cam.projectionMatrix.copy(camera.projectionMatrix);
    this.mat.uniforms.uM.value.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1).multiply(cam.projectionMatrix).multiply(cam.matrixWorldInverse).multiply(this.mesh.matrixWorld);
    // nothing behind the glass belongs in it: the near plane is laid along the pane
    const pl = new THREE.Plane().setFromNormalAndCoplanarPoint(n, at).applyMatrix4(cam.matrixWorldInverse), c = new THREE.Vector4(pl.normal.x, pl.normal.y, pl.normal.z, pl.constant), P = cam.projectionMatrix, e = P.elements, q = new THREE.Vector4((Math.sign(c.x) + e[8]) / e[0], (Math.sign(c.y) + e[9]) / e[5], -1, (1 + e[10]) / e[14]); c.multiplyScalar(2 / c.dot(q)); e[2] = c.x; e[6] = c.y; e[10] = c.z + 1 - 0.003; e[14] = c.w; cam.projectionMatrixInverse.copy(P).invert();
    const was = { rt: renderer.getRenderTarget(), sh: renderer.shadowMap.autoUpdate, tone: renderer.toneMapping, cs: renderer.outputColorSpace, ac: renderer.autoClear }, off = this.hide.filter((o) => o.visible); for (const o of off) o.visible = false; this.mesh.visible = false;
    renderer.shadowMap.autoUpdate = false; renderer.toneMapping = THREE.NoToneMapping; renderer.outputColorSpace = THREE.LinearSRGBColorSpace; renderer.autoClear = true; renderer.setRenderTarget(this.rt); renderer.clear(); renderer.render(scene, cam);
    renderer.setRenderTarget(was.rt); renderer.shadowMap.autoUpdate = was.sh; renderer.toneMapping = was.tone; renderer.outputColorSpace = was.cs; renderer.autoClear = was.ac; this.mesh.visible = true; for (const o of off) o.visible = true; this.busy = false;
  }
  set strength(k) { this.mat.uniforms.uK.value = k; } get strength() { return this.mat.uniforms.uK.value; }
  update(dt) { this.mat.uniforms.uT.value += dt; }
  dispose() { this.mesh.removeFromParent(); this.mesh.geometry.dispose(); this.mat.dispose(); this.rt.dispose(); }
}
