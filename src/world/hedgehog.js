import * as THREE from 'three';
import { loadGLTF } from '../core/assets.js';

/**
 * Hana, the roommate. The Blender model (tools/blender/build_hedgehog.py) brings a lofted body with
 * per-vertex head/rump weights, fur length and coat colour, plus 4.6k quill roots. Here she becomes:
 *  - a skinned body (root / neck / rump bones built from those weights) under 14 blended fur shells
 *  - instanced, banded keratin quills that follow the same bones and can bristle or lie flat
 *  - wet eyes and nose, lids that blink, ears and nose that twitch, a satin bow with lagging tails
 *  - a small procedural brain: breathe, blink, sniff, look at things, walk, curl up and sleep
 * Her local frame: +z forward (nose), +y up, origin on the floor between her paws.
 */

const SHELLS = 14;
const damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt));
const rand = (a, b) => a + Math.random() * (b - a);
const v3 = new THREE.Vector3(), v3b = new THREE.Vector3(), m4 = new THREE.Matrix4(), q4 = new THREE.Quaternion(), e3 = new THREE.Euler();

/** One quill: a slightly flattened keratin spike, y = 0 at the skin (a little below it) to y = 1 at the tip. */
function quillGeometry() {
  const SEG = 5, V = [-0.06, 0.34, 0.62, 0.82, 0.95];   // 45 triangles: thin enough that more sides never show
  const R0 = 0.00036;
  const rad = (v) => (v < 0.58 ? R0 * (1 - 0.1 * Math.max(0, v)) : R0 * 0.942 * Math.pow((1 - v) / 0.42, 0.9));
  const pos = [], nor = [], uv = [], idx = [];
  for (const v of V) {
    const r = rad(v);
    for (let k = 0; k < SEG; k++) {
      const a = (k / SEG) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a);
      pos.push(c * r, v, s * r * 0.82);               // a touch flat, like real quills
      nor.push(c, 0.04, s);
      uv.push(k / SEG, Math.max(0, v));
    }
  }
  const tip = pos.length / 3;
  pos.push(0, 1, 0); nor.push(0, 1, 0); uv.push(0.5, 1);
  for (let i = 0; i < V.length - 1; i++) {
    for (let k = 0; k < SEG; k++) {
      const a = i * SEG + k, b = i * SEG + ((k + 1) % SEG), c = a + SEG, d = b + SEG;
      idx.push(a, c, b, b, c, d);
    }
  }
  const last = (V.length - 1) * SEG;
  for (let k = 0; k < SEG; k++) idx.push(last + k, tip, last + ((k + 1) % SEG));
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  return g;
}

// ------------------------------------------------------------------ quill shader (shared by colour and shadow passes)
const QUILL_HEAD = /* glsl */`
attribute vec4 aQ;            // head weight, rump weight, seed, length
uniform mat4 uHead, uRump;    // bone deformation in her body space
uniform float uBristle, uTime;
varying float vQv, vSeed, vQh;
float quillLift() { return uBristle * (0.55 + 0.9 * fract(aQ.z * 7.31)) + 0.02 * sin(uTime * 1.7 + aQ.z * 41.0) * (0.3 + uBristle); }
// lift = rotate the quill's basis about its side axis. Done on the basis (length L on the y column,
// unit x/z columns) so a lift never mixes scaled and unscaled axes.
mat4 quillMatrix() {
  float a = quillLift(), c = cos(a), s = sin(a), L = aQ.w;
  vec3 X = instanceMatrix[0].xyz, Dl = instanceMatrix[1].xyz, Nn = instanceMatrix[2].xyz;
  return mat4(vec4(X, 0.0), vec4(Dl * c + Nn * (L * s), 0.0), vec4(Nn * c - Dl * (s / L), 0.0), instanceMatrix[3]);
}
vec4 boneBlend(vec4 p) { float w0 = max(0.0, 1.0 - aQ.x - aQ.y); return p * w0 + (uHead * p) * aQ.x + (uRump * p) * aQ.y; }
`;
function patchQuill(shader, U, colour) {
  Object.assign(shader.uniforms, U);
  let vs = shader.vertexShader.replace('#include <common>', '#include <common>\n' + QUILL_HEAD)
    .replace('#include <begin_vertex>', `vec3 transformed = position;
      vQv = max(position.y, 0.0); vSeed = aQ.z; vQh = aQ.x;`)
    .replace('#include <project_vertex>', `vec4 qp = boneBlend(quillMatrix() * vec4(transformed, 1.0));
      vec4 mvPosition = modelViewMatrix * qp;
      gl_Position = projectionMatrix * mvPosition;`);
  if (colour) {
    vs = vs.replace('#include <defaultnormal_vertex>', `
      mat3 qim = mat3(quillMatrix());
      vec3 qn = qim * (objectNormal / vec3(dot(qim[0], qim[0]), dot(qim[1], qim[1]), dot(qim[2], qim[2])));
      float qw0 = max(0.0, 1.0 - aQ.x - aQ.y);
      qn = qn * qw0 + mat3(uHead) * qn * aQ.x + mat3(uRump) * qn * aQ.y;
      vec3 transformedNormal = normalMatrix * qn;`)
      .replace('#include <worldpos_vertex>', `vec4 worldPosition = modelMatrix * qp;`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
        varying float vQv, vSeed, vQh;
        float qband(float a, float b, float v, float s) { return smoothstep(a - s, a + s, v) * (1.0 - smoothstep(b - s, b + s, v)); }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        {
          // agouti banding: cream root, dark band, pale band, dark tip, translucent point. Pinto quills stay pale.
          float sh = (fract(vSeed * 3.17) - 0.5) * 0.12;
          vec3 cream = vec3(0.86, 0.80, 0.70), pale = vec3(0.80, 0.72, 0.60), dark = vec3(0.105, 0.072, 0.055), tipc = vec3(0.62, 0.55, 0.46);
          vec3 c = cream;
          c = mix(c, dark, qband(0.40 + sh, 0.60 + sh, vQv, 0.035));
          c = mix(c, pale, qband(0.60 + sh, 0.76 + sh, vQv, 0.03));
          c = mix(c, dark * 1.25, qband(0.76 + sh, 0.95, vQv, 0.025));
          c = mix(c, tipc, smoothstep(0.94, 0.995, vQv));
          float pinto = step(0.82, fract(vSeed * 13.7));
          c = mix(c, cream * 1.02, pinto * 0.85);
          c = mix(c, c * vec3(1.04, 0.98, 0.92), vQh);       // shorter crown quills run warmer
          c *= 0.9 + 0.2 * fract(vSeed * 29.1);
          diffuseColor.rgb = c;
        }`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
        roughnessFactor = mix(0.34, 0.52, fract(vSeed * 5.3));`);
  }
  shader.vertexShader = vs;
}

// ------------------------------------------------------------------ fur shells
function patchFur(shader, U) {
  Object.assign(shader.uniforms, U);
  shader.vertexShader = shader.vertexShader
    .replace('#include <common>', `#include <common>
      attribute float _fur;
      uniform float uH, uFurScale;
      uniform vec3 uComb;
      varying vec3 vRest; varying float vH, vFur;`)
    .replace('#include <begin_vertex>', `#include <begin_vertex>
      vRest = position; vH = uH; vFur = _fur * uFurScale;
      transformed += normalize(objectNormal) * (vFur * uH) + uComb * (vFur * uH * uH);`);
  shader.fragmentShader = shader.fragmentShader
    .replace('#include <common>', `#include <common>
      uniform float uDensity;
      varying vec3 vRest; varying float vH, vFur;
      float fhash(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }`)
    .replace('#include <color_fragment>', `#include <color_fragment>
      {
        if (vFur < 0.00025) discard;
        // lattice turned off every body axis so no row of hairs ever lines up with her silhouette
        const mat3 ROT = mat3(0.6124, -0.3536, 0.7071, 0.7803, 0.4886, -0.3904, -0.1074, 0.7976, 0.5934);
        vec3 cp = ROT * vRest * uDensity;
        vec3 cell = floor(cp);
        float rnd = fhash(cell);
        vec3 f = fract(cp) - 0.5 - (vec3(fhash(cell + 3.1), fhash(cell + 7.7), fhash(cell + 1.3)) - 0.5) * 0.5;
        float len = 0.35 + 0.65 * rnd * rnd;               // a few long guard hairs over a short underfur
        float h = vH / len;
        if (h > 1.0) discard;
        float r = mix(0.3, 0.42, fhash(cell + 5.5)) * (1.0 - h * h);   // tapering strand
        float a = 1.0 - smoothstep(r * 0.6, r, length(f));
        if (a < 0.02) discard;
        diffuseColor.a = a * (1.0 - 0.3 * h);
        vec3 root = vec3(0.6, 0.53, 0.47);                 // warm brown undercoat showing between hairs
        diffuseColor.rgb *= mix(root, vec3(1.08), h) * (0.93 + 0.14 * fhash(cell + 9.2));
      }`);
}

export class Hedgehog {
  constructor(engine) {
    this.engine = engine;
    this.root = new THREE.Group();          // placement on the floor/table
    this.root.name = 'Hedgehog';
    this.inner = new THREE.Group();         // breathing, bob, hop
    this.root.add(this.inner);
    this.t = 0;
    this.state = 'idle';
    this.look = new THREE.Vector3();        // world point she wants to look at
    this.lookActive = false;
    this.yawV = 0; this.pitchV = 0;
    this.bristle = 0; this.bristleTarget = 0;
    this.blinkT = rand(1.5, 4); this.blink = 0; this.squint = 0;
    this.sniffT = rand(1, 3); this.sniff = 0;
    this.earT = rand(2, 6); this.ear = 0;
    this.curl = 0; this.curlTarget = 0;
    this.walk = null; this.gait = 0; this.speed = 0;
    this.hop = 0;
    this.bowLag = new THREE.Vector2();
  }

  async load() {
    const [g, qbuf] = await Promise.all([
      loadGLTF('/assets/models/hedgehog.glb'),
      fetch('/assets/models/hedgehog_quills.bin').then((r) => r.arrayBuffer()),
    ]);
    const src = g.scene;
    const N = (n) => src.getObjectByName(n);
    const neckPos = N('HH_Neck').position.clone(), rumpPos = N('HH_Rump').position.clone();

    // ---------------- skeleton from the Blender weights
    const bodySrc = N('HH_Body');
    const geo = bodySrc.geometry;
    const hw = geo.attributes._headw.array, rw = geo.attributes._rumpw.array, n = geo.attributes.position.count;
    const si = new Uint16Array(n * 4), sw = new Float32Array(n * 4);
    let furMax = 0;
    for (let i = 0; i < n; i++) {
      let h = hw[i], r = rw[i];
      const s = h + r; if (s > 1) { h /= s; r /= s; }
      si[i * 4 + 1] = 1; si[i * 4 + 2] = 2;
      sw[i * 4] = 1 - h - r; sw[i * 4 + 1] = h; sw[i * 4 + 2] = r;
      furMax = Math.max(furMax, geo.attributes._fur.array[i]);
    }
    geo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(si, 4));
    geo.setAttribute('skinWeight', new THREE.Float32BufferAttribute(sw, 4));
    // _FUR is metres of hair; guard against a unit change in the exporter
    const furScale = furMax > 0.05 ? 0.005 / furMax : 1;

    const skin = new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.78, sheen: 0.5, sheenRoughness: 0.5, sheenColor: new THREE.Color(1, 0.93, 0.85) });
    const body = this.body = new THREE.SkinnedMesh(geo, skin);
    body.name = 'HH_Body'; body.castShadow = true; body.receiveShadow = true;
    const bRoot = new THREE.Bone(), neck = this.neck = new THREE.Bone(), rump = this.rump = new THREE.Bone();
    neck.position.copy(neckPos); rump.position.copy(rumpPos);
    bRoot.add(neck, rump);
    body.add(bRoot);
    this.inner.add(body);
    body.updateMatrixWorld(true);
    const skel = this.skeleton = new THREE.Skeleton([bRoot, neck, rump]);
    body.bind(skel);
    body.frustumCulled = false;

    // ---------------- fur shells
    this.furU = { uDensity: { value: 2600 }, uComb: { value: new THREE.Vector3(0, -0.18, -0.42) }, uFurScale: { value: furScale * 0.62 } };
    this.shells = [];
    for (let i = 1; i <= SHELLS; i++) {
      const U = { ...this.furU, uH: { value: i / SHELLS } };
      const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.86, transparent: true, depthWrite: false });
      m.onBeforeCompile = (sh) => patchFur(sh, U);
      m.customProgramCacheKey = () => 'hhfur';
      const s = new THREE.SkinnedMesh(geo, m);
      s.bind(skel, body.bindMatrix);
      s.renderOrder = 10 + i; s.frustumCulled = false; s.receiveShadow = true;
      this.inner.add(s);
      this.shells.push(s);
    }

    // ---------------- rigid parts ride the neck bone
    const toNeck = (o) => { o.position.sub(neckPos); neck.add(o); return o; };
    const mats = {
      eye: new THREE.MeshPhysicalMaterial({ color: 0x050302, roughness: 0.05, clearcoat: 1, clearcoatRoughness: 0.02, specularIntensity: 1, ior: 1.38 }),
      nose: new THREE.MeshPhysicalMaterial({ color: 0x1b1210, roughness: 0.32, clearcoat: 0.9, clearcoatRoughness: 0.12 }),
      lid: new THREE.MeshPhysicalMaterial({ color: 0x6e5646, vertexColors: true, roughness: 0.62, sheen: 0.3, sheenColor: new THREE.Color(1, 0.9, 0.82) }),   // dark-rimmed, like a real hog's mask
      ear: new THREE.MeshPhysicalMaterial({ color: 0xc9b2aa, vertexColors: true, roughness: 0.6, sheen: 0.6, sheenRoughness: 0.4, sheenColor: new THREE.Color(0.95, 0.85, 0.8) }),
      paw: new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.58, sheen: 0.3, sheenColor: new THREE.Color(1, 0.88, 0.82) }),
      claw: new THREE.MeshStandardMaterial({ color: 0xd2c6b4, roughness: 0.35 }),
      whisker: new THREE.MeshStandardMaterial({ color: 0x2b211c, roughness: 0.35 }),
      bow: new THREE.MeshPhysicalMaterial({ color: 0x6a0710, roughness: 0.44, sheen: 0.28, sheenRoughness: 0.3, sheenColor: new THREE.Color(0.9, 0.2, 0.22), clearcoat: 0.08, clearcoatRoughness: 0.35 }),
    };
    const kids = [...src.children];
    this.lids = [];
    this.eyes = [];
    for (const o of kids) {
      const nm = o.name;
      if (nm.startsWith('HH_EyePivot')) {
        o.traverse((c) => { if (c.isMesh) { c.material = mats.lid; c.castShadow = false; this.lids.push(c); } });
        toNeck(o);
      } else if (nm.startsWith('HH_Eye')) { o.material = mats.eye; this.eyes.push(o); toNeck(o); }
    }
    // pivots so small parts can twitch in place
    const pivotFor = (objs, at, parent) => {
      const p = new THREE.Group();
      p.position.copy(at); parent.add(p);
      const off = at.clone();
      for (const o of objs) { o.position.sub(off); p.add(o); }
      return p;
    };
    const centre = (o) => new THREE.Box3().setFromObject(o).getCenter(new THREE.Vector3());
    const nose = N('HH_Nose'); nose.material = mats.nose;
    const whiskers = kids.filter((o) => o.name.startsWith('HH_Whisker'));
    for (const w of whiskers) { w.material = mats.whisker; w.castShadow = false; }
    const nc = centre(nose).sub(neckPos);
    for (const o of [nose, ...whiskers]) o.position.sub(neckPos);
    this.nosePivot = pivotFor([nose, ...whiskers], nc, neck);
    this.ears = ['HH_EarL', 'HH_EarR'].map((nm) => {
      const e = N(nm); e.material = mats.ear;
      const c = centre(e).sub(neckPos); e.position.sub(neckPos);
      return pivotFor([e], c, neck);
    });
    const bowParts = kids.filter((o) => o.name.startsWith('HH_Bow'));
    for (const b of bowParts) { b.material = mats.bow; b.castShadow = true; }
    const knot = N('HH_BowKnot');
    const kc = centre(knot).sub(neckPos);
    for (const b of bowParts) b.position.sub(neckPos);
    this.bow = pivotFor(bowParts, kc, neck);
    // tails hang from the knot: a pivot each so they can lag behind her movements
    this.bowTails = bowParts.filter((b) => b.name.includes('Tail')).map((b) => { const p = new THREE.Group(); this.bow.add(p); p.add(b); return p; });
    // legs stay on the root
    this.legs = {};
    for (const k of ['FL', 'FR', 'BL', 'BR']) {
      const p = N(`HH_Leg${k}_Pivot`);
      p.traverse((c) => { if (c.isMesh) { c.material = c.name.includes('Claw') ? mats.claw : mats.paw; c.castShadow = true; } });
      this.inner.add(p);
      this.legs[k] = p;
    }

    // ---------------- quills
    const dv = new DataView(qbuf);
    const count = dv.getUint32(0, true);
    const f = new Float32Array(qbuf, 4, count * 13);
    const qg = quillGeometry();
    const aQ = new Float32Array(count * 4);
    this.quillU = { uHead: { value: new THREE.Matrix4() }, uRump: { value: new THREE.Matrix4() }, uBristle: { value: 0 }, uTime: { value: 0 } };
    const qm = new THREE.MeshStandardMaterial({ roughness: 0.42 });
    qm.onBeforeCompile = (sh) => patchQuill(sh, this.quillU, true);
    qm.customProgramCacheKey = () => 'hhquill';
    const qd = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
    qd.onBeforeCompile = (sh) => patchQuill(sh, this.quillU, false);
    qd.customProgramCacheKey = () => 'hhquilldepth';
    const quills = this.quills = new THREE.InstancedMesh(qg, qm, count);
    quills.customDepthMaterial = qd;
    const P = new THREE.Vector3(), D = new THREE.Vector3(), Nn = new THREE.Vector3(), X = new THREE.Vector3();
    for (let i = 0; i < count; i++) {
      const o = i * 13;
      P.set(f[o], f[o + 1], f[o + 2]); D.set(f[o + 3], f[o + 4], f[o + 5]).normalize(); Nn.set(f[o + 6], f[o + 7], f[o + 8]);
      Nn.addScaledVector(D, -Nn.dot(D)).normalize();
      X.crossVectors(D, Nn).normalize();
      const L = f[o + 9];
      m4.makeBasis(X, D.clone().multiplyScalar(L), Nn).setPosition(P);
      quills.setMatrixAt(i, m4);
      aQ.set([f[o + 11], f[o + 12], f[o + 10], L], i * 4);
    }
    qg.setAttribute('aQ', new THREE.InstancedBufferAttribute(aQ, 4));
    quills.castShadow = true; quills.receiveShadow = true; quills.frustumCulled = false;
    this.inner.add(quills);
    this.quillCount = count;

    this.headLocal = new THREE.Vector3(0, 0.024, 0.02);    // just above the eyes, in neck-bone space

    // invisible pick volume for petting (the quills and shells are too fine to ray-test)
    const proxy = this.proxy = new THREE.Mesh(new THREE.SphereGeometry(1, 12, 8), new THREE.MeshBasicMaterial({ visible: false }));
    proxy.scale.set(0.045, 0.034, 0.085); proxy.position.set(0, 0.03, 0.002);
    proxy.userData.pickable = true;
    this.inner.add(proxy);
    return this;
  }

  // ------------------------------------------------------------------ public behaviour
  /** Put her somewhere instantly, facing yaw (radians, 0 = +z). */
  place(pos, yaw = 0) { this.root.position.copy(pos); this.root.rotation.set(0, yaw, 0); this.walk = null; }

  /** Turn to face a world point (whole body), smoothly. */
  face(p) { this.faceTarget = p.clone(); }

  /** Walk to a world point on the same surface; resolves on arrival. */
  walkTo(p, speed = 0.07) {
    return new Promise((res) => { this.walk = { to: p.clone(), speed, res }; this.curlTarget = 0; this.state = 'walk'; });
  }

  lookAt(p) { if (p) { this.look.copy(p); this.lookActive = true; } else this.lookActive = false; }

  sleep(on = true) { this.state = on ? 'sleep' : 'idle'; this.curlTarget = on ? 1 : 0; }

  /** 'talk' (nods for dur seconds) | 'startle' | 'happy' | 'pet' | 'hungry' */
  react(kind, dur = 1.5) {
    if (kind === 'talk') { this.talkT = dur; if (this.state === 'sleep') this.sleep(false); return; }
    if (kind === 'startle') { this.bristle = 0.55; this.hop = 0.004; this.blinkT = 0; }
    else if (kind === 'happy') { this.hop = 0.006; this.squintT = 1.2; }
    else if (kind === 'pet') { this.bristle = -0.12; this.squintT = 2.2; }
    else if (kind === 'hungry') { this.sniffT = 0; this.hop = 0.003; }
    if (this.state === 'sleep' && kind !== 'pet') this.sleep(false);
  }

  /** World position above her eyes (for speech, camera framing). */
  headWorld(out = new THREE.Vector3()) { return this.neck.localToWorld(out.copy(this.headLocal)); }

  /** Is her head inside the current camera view? */
  onScreen(cam) {
    const p = this.headWorld(v3b).project(cam);
    return p.z < 1 && Math.abs(p.x) < 0.92 && Math.abs(p.y) < 0.92;
  }

  /** Pointer ray hit test (cheap sphere around her body). */
  hit(ray) {
    v3.set(0, 0.03, 0); this.inner.localToWorld(v3);
    return ray.distanceSqToPoint(v3) < 0.05 * 0.05 ? ray.origin.distanceTo(v3) : -1;
  }

  // ------------------------------------------------------------------ the brain
  update(dt) {
    if (!this.body) return;
    dt = Math.min(dt, 0.05);
    const t = (this.t += dt);
    const sleeping = this.state === 'sleep';

    // walking: steer, step, arrive
    let moving = 0;
    if (this.walk) {
      const to = this.walk.to;
      v3.subVectors(to, this.root.position); v3.y = 0;
      const d = v3.length();
      const want = Math.atan2(v3.x, v3.z);
      let dy = want - this.root.rotation.y; dy = Math.atan2(Math.sin(dy), Math.cos(dy));
      this.root.rotation.y += THREE.MathUtils.clamp(dy, -3.2 * dt, 3.2 * dt);
      const facing = Math.cos(dy);
      this.speed = damp(this.speed, d > 0.004 ? this.walk.speed * Math.max(0, facing) * Math.min(1, d / 0.03) : 0, 8, dt);
      this.root.position.addScaledVector(v3.normalize(), this.speed * dt);
      if (d < 0.005) { const r = this.walk.res; this.walk = null; this.state = 'idle'; r?.(); }
      moving = Math.min(1, this.speed / 0.04);
    } else {
      this.speed = damp(this.speed, 0, 8, dt);
      if (this.faceTarget) {
        v3.subVectors(this.faceTarget, this.root.position);
        const want = Math.atan2(v3.x, v3.z);
        let dy = want - this.root.rotation.y; dy = Math.atan2(Math.sin(dy), Math.cos(dy));
        this.root.rotation.y += THREE.MathUtils.clamp(dy, -2 * dt, 2 * dt);
        moving = Math.min(1, Math.abs(dy) * 1.5) * 0.5;
        if (Math.abs(dy) < 0.02) this.faceTarget = null;
      }
    }
    this.gait += dt * (2.2 + 4.2 * moving) * (moving > 0.02 ? 1 : 0) * Math.PI * 2;
    const step = Math.sin(this.gait) * moving;
    for (const [k, sgn] of [['FL', 1], ['BR', 1], ['FR', -1], ['BL', -1]]) {
      const lg = this.legs[k];
      lg.rotation.x = 0.55 * step * sgn - this.curl * (k[0] === 'F' ? -0.5 : 0.6);
      lg.position.y = Math.max(0, Math.cos(this.gait + (sgn > 0 ? 0 : Math.PI))) * 0.0018 * moving;
    }

    // body: breathing, bob, hop, curl
    this.curl = damp(this.curl, this.curlTarget, 1.6, dt);
    const br = sleeping ? Math.sin(t * Math.PI * 2 * 0.32) : Math.sin(t * Math.PI * 2 * 0.62);
    const amp = sleeping ? 0.016 : 0.009;
    this.hop = damp(this.hop, 0, 6, dt);
    this.inner.scale.set(1 + br * amp * 0.6, 1 + br * amp, 1 + br * amp * 0.3);
    this.inner.position.y = Math.abs(Math.sin(this.gait)) * 0.0012 * moving + this.hop * Math.abs(Math.sin(t * 22)) - this.curl * 0.002;
    this.inner.rotation.z = Math.sin(this.gait) * 0.03 * moving;
    this.rump.rotation.x = -0.42 * this.curl;          // tail end tucks under

    // head: look target with idle drift, tucked when curled
    let yaw = Math.sin(t * 0.37) * 0.12 + Math.sin(t * 0.91) * 0.05, pitch = Math.sin(t * 0.53) * 0.05;
    if (this.lookActive && !sleeping) {
      v3.copy(this.look); this.inner.worldToLocal(v3); v3.sub(this.neck.position);
      yaw = THREE.MathUtils.clamp(Math.atan2(v3.x, v3.z), -0.75, 0.75) + yaw * 0.25;
      pitch = THREE.MathUtils.clamp(-Math.atan2(v3.y, Math.hypot(v3.x, v3.z)), -0.45, 0.3) + pitch * 0.3;
    }
    this.talkT = Math.max(0, (this.talkT || 0) - dt);
    if (this.talkT > 0) { pitch += Math.sin(t * 10.5) * 0.035 + Math.sin(t * 4.1) * 0.02; yaw += Math.sin(t * 3.3) * 0.03; }
    pitch += this.curl * 0.55;
    yaw *= 1 - this.curl;
    const ky = 1 - Math.exp(-dt * 7);
    this.yawV += (yaw - this.yawV) * ky; this.pitchV += (pitch - this.pitchV) * ky;
    this.neck.quaternion.setFromEuler(e3.set(this.pitchV, this.yawV, Math.sin(t * 0.41) * 0.04 * (1 - this.curl), 'YXZ'));

    // quills: bristle relaxes to rest; slightly raised when awake and curious, flat when asleep
    this.bristleTarget = sleeping ? -0.2 : -0.13;      // calm quills lie back along her body
    this.bristle = damp(this.bristle, this.bristleTarget, 2.2, dt);

    // blink (and squint when happy), sniff, ear flicks
    this.blinkT -= dt;
    if (this.blinkT <= 0) { this.blink = 1; this.blinkT = Math.random() < 0.18 ? 0.22 : rand(2.2, 6.0); }
    this.blink = Math.max(0, this.blink - dt * 7);
    this.squintT = Math.max(0, (this.squintT || 0) - dt);
    this.squint = damp(this.squint, this.squintT > 0 ? 1 : 0, 6, dt);
    const close = sleeping ? 1 : Math.max(this.blink > 0.5 ? (1 - this.blink) * 2 : this.blink * 2, this.squint * 0.62, this.curl);
    for (const lid of this.lids) {
      const up = lid.name.includes('Up');
      lid.rotation.x = up ? 0.95 * close : -0.8 * close;
    }
    this.sniffT -= dt;
    if (this.sniffT <= 0) { this.sniff = rand(0.5, 1.1); this.sniffT = sleeping ? rand(5, 9) : rand(1.6, 4.5); this.onSniff?.(this.sniff); }
    this.sniff = Math.max(0, this.sniff - dt);
    const sn = this.sniff > 0 ? Math.sin(t * 38) * Math.min(1, this.sniff * 3) : 0;
    this.nosePivot.rotation.set(sn * 0.05, Math.sin(t * 9.0) * 0.02 * Math.min(1, this.sniff * 3), 0);
    this.earT -= dt;
    if (this.earT <= 0) { this.ear = 1; this.earT = rand(2.5, 7); this.earSide = Math.random() < 0.5 ? 0 : 1; }
    this.ear = Math.max(0, this.ear - dt * 5);
    this.ears.forEach((e, i) => { const f = i === this.earSide ? Math.sin(this.ear * Math.PI) : 0; e.rotation.set(-0.25 * f - this.curl * 0.3, 0, (i ? 1 : -1) * 0.12 * f); });

    // bow: tails lag behind head turns and steps
    const lagX = -(yaw - this.yawV) * 2.0 + step * 0.06, lagY = (pitch - this.pitchV) * 1.5;
    this.bowLag.x = damp(this.bowLag.x, lagX, 5, dt); this.bowLag.y = damp(this.bowLag.y, lagY, 5, dt);
    this.bowTails.forEach((p, i) => p.rotation.set(this.bowLag.y * 0.4 + Math.sin(t * 1.3 + i) * 0.015, this.bowLag.x * 0.5, 0));

    // quill bones: deformation matrices in body space
    this.body.updateMatrixWorld(true);
    const inv = m4.copy(this.body.matrixWorld).invert();
    this.quillU.uHead.value.multiplyMatrices(inv, this.neck.matrixWorld).multiply(this.skeleton.boneInverses[1]);
    this.quillU.uRump.value.multiplyMatrices(inv, this.rump.matrixWorld).multiply(this.skeleton.boneInverses[2]);
    this.quillU.uBristle.value = this.bristle;
    this.quillU.uTime.value = t;

    // level of detail: fewer shells and quills when she is small on screen
    const cam = this.engine.camera;
    const dist = cam.position.distanceTo(this.root.position);
    const lod = this.engine.lite ? 2 : dist < 1.6 ? 0 : dist < 3.5 ? 1 : 2;   // 0 full, 1 half the shells, 2 none
    this.shells.forEach((s, i) => { s.visible = lod === 0 || (lod === 1 && i % 2 === 1); });
    this.quills.count = lod === 0 ? this.quillCount : Math.floor(this.quillCount * (lod === 1 ? 0.55 : 0.35));
  }
}
