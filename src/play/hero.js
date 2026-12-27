import * as THREE from 'three';
import { loadGLTF, loadTex } from '../core/assets.js';
import { POSE, mix } from './grasp.js';
import { bareHand, curl, doughSkin } from './skin.js';

/**
 * You, after the contract: a dorayaki in a festival coat with cotton-candy hair (tools/ui/hero.py, tools/blender/build_hero.py).
 * First person never sees it; mirrors and other people's eyes do, so it lives on its own layer.
 * Frame: the cake is a disc of radius 1 facing +z, y up, soles at FEET; scale the root to taste.
 */
export const HERO_LAYER = 3, FEET = -1.965;
export const HAIR = { blue: { name: 'blue', deep: 0x6fa9dc, tip: 0xd9efff }, pink: { name: 'pink', deep: 0xee86ae, tip: 0xffe2ec } };
const damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt));

const NOISE = /* glsl */`
float hh(vec3 p) { p = fract(p * .3183099 + .1); p *= 17.; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float hn(vec3 x) { vec3 i = floor(x), f = fract(x); f = f * f * (3. - 2. * f); return mix(mix(mix(hh(i), hh(i + vec3(1, 0, 0)), f.x), mix(hh(i + vec3(0, 1, 0)), hh(i + vec3(1, 1, 0)), f.x), f.y), mix(mix(hh(i + vec3(0, 0, 1)), hh(i + vec3(1, 0, 1)), f.x), mix(hh(i + vec3(0, 1, 1)), hh(i + vec3(1, 1, 1)), f.x), f.y), f.z); }
/** tilt a normal by a height that is only known pixel by pixel */
vec3 rough_(vec3 n, vec3 view, float h) { vec3 sx = dFdx(view), sy = dFdy(view), a = cross(sy, n), b = cross(n, sx); float d = dot(sx, a); vec3 g = sign(d) * (dFdx(h) * a + dFdy(h) * b); return normalize(abs(d) * n - g); }
`;
const VARY = 'varying vec3 vO; varying vec4 vS;\n';
const vert = (sh, body = '') => { sh.vertexShader = VARY + 'attribute vec4 _stuff;\n' + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>\n vO = position; vS = _stuff; ${body}`); };

/** griddled skin, sponge, beans; and on the front the one face: two dots and a line in piped chocolate */
function dough(U, off) {
  const m = new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.62, sheen: 0.25, sheenRoughness: 0.6, sheenColor: new THREE.Color(1, 0.72, 0.4) });
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, U, { uOff: { value: off } }); vert(sh);
    sh.fragmentShader = VARY + 'uniform sampler2D uSkin, uFace; uniform vec3 uOff; uniform float uBlink, uGasp;\nfloat H_ = 0., K_ = 0.;\n' + NOISE + sh.fragmentShader
      .replace('#include <color_fragment>', `#include <color_fragment>
        { vec3 p = vO + uOff; vec2 uv = p.xy * .5 + .5; float sk = vS.x, front = step(.10, p.z); vec3 skin = texture2D(uSkin, uv).rgb; diffuseColor.rgb = mix(diffuseColor.rgb, pow(diffuseColor.rgb, vec3(.86)) * (skin * 1.5 + .38), sk);
          float n = hn(p * 26.) * .6 + hn(p * 61.) * .4; diffuseColor.rgb *= mix(.90 + .2 * n, 1., sk * .7);
          vec2 q = p.xy; q.y = (q.y - .010) / max(.08, 1. - uBlink) + .010; vec2 fu = (p.y > -.05 ? q : p.xy) * .5 + .5; vec3 f = texture2D(uFace, fu).rgb * front;
          if (uGasp > .01 && p.y < -.05) { float d = length((p.xy - vec2(0., -.125)) / vec2(1., 1.25)) - .058 * uGasp; f = mix(f, vec3(smoothstep(.05, .0, d) * front, 0., smoothstep(.008, -.004, d) * front), smoothstep(.0, .3, uGasp)); }
          diffuseColor.rgb *= 1. - .30 * f.r * (1. - f.b); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.040, .0125, .0055), f.b); K_ = f.b; H_ = (dot(skin, vec3(.33)) * sk * .030 + n * .016 * (1. - sk * .6)) * (1. - f.b) + f.g * .060; }`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n roughnessFactor = mix(mix(.78, .58, vS.x), .34, vS.y); roughnessFactor = mix(roughnessFactor, .52, K_);')
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n normal = rough_(normal, -vViewPosition, H_ * .15);');
  };
  m.customProgramCacheKey = () => 'herodough'; return m;
}

/** indigo cotton with a white mountain hem, cream collar, red sash; paulownia clogs; hands and feet of plain dough */
export function cloth(U, arm = false) {
  const m = new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.92, sheen: 0.5, sheenRoughness: 0.55, sheenColor: new THREE.Color(0.55, 0.65, 0.9) });
  m.onBeforeCompile = (sh) => {
    // without the coat there are only limbs of dough: the sleeve shrinks onto the arm inside it
    Object.assign(sh.uniforms, U); vert(sh, arm ? 'if (uBare > .001) { vec3 ax = normalize(vec3(.62, -.60, .06)); float al = dot(position, ax); vec3 rad = position - ax * al; float rl = length(rad) + 1e-5, lim = .085 + .03 * smoothstep(.45, .75, al); transformed = mix(transformed, ax * al + rad * (min(rl, lim) / rl), uBare * (1. - smoothstep(.3, .7, _stuff.w))); }' : ''); sh.vertexShader = 'uniform float uBare;\n' + sh.vertexShader;
    sh.fragmentShader = VARY + 'uniform float uBare; uniform vec3 uCoat, uTrim, uSash; float H_ = 0., R_ = .9;\n' + NOISE + sh.fragmentShader
      .replace('#include <color_fragment>', `#include <color_fragment>
        { float ao = vColor.r, trim = smoothstep(.45, .55, vS.x), sash = smoothstep(.45, .55, vS.y), wood = smoothstep(.45, .55, vS.z), skin = max(smoothstep(.45, .55, vS.w), ${arm ? 'uBare' : '0.'}); ${arm ? 'ao = mix(ao, 1., uBare * .7);' : ''} vec3 p = vO; float a = atan(p.x, p.z), r = length(p.xz);${arm ? '' : ' { float belt = step(abs(p.y + 1.172), .058) * step(-.05, p.z) * step(wood + skin, .5); trim *= 1. - belt; sash = max(sash, belt); }'}
          vec2 t = vec2(a * r * 78., p.y * 78.); float over = step(.5, fract((floor(t.x) + floor(t.y)) * .5)), weave = mix(mix(abs(sin(t.x * 3.1416)), abs(sin(t.y * 3.1416)), over), .637, smoothstep(.22, .7, max(length(vec2(dFdx(p.y), dFdy(p.y))), .5 * length(fwidth(p))) * 78.)), slub = hn(vec3(a * 9., p.y * 46., 1.)) * .5 + hn(vec3(a * 60., p.y * 7., 5.)) * .5;
          vec3 c = uCoat * (.72 + .5 * slub) * (.80 + .3 * weave);
          // the hem: a row of white mountains, as on a festival coat, with a thin line above
          float hem = p.y + 1.545, tri = abs(fract(a * 14. / 6.2832) - .5) * 2.; float w = smoothstep(.012, -.012, hem - .010 - tri * .115) + smoothstep(.010, .004, abs(hem - .165)); c = mix(c, uTrim * (.86 + .2 * weave), clamp(w, 0., 1.) * step(r, 2.) * step(p.y, -1.30));
          // and the house crest on the back
          vec2 b = vec2(p.x, p.y + .945) / .150; float l = length(b), ring = smoothstep(.05, .02, abs(l - .88) - .07) + smoothstep(.03, 0., length(vec2(abs(b.x) - .34, b.y - .06)) - .115) + smoothstep(.03, 0., max(abs(b.x) - .16, abs(b.y + .22) - .045)); c = mix(c, uTrim * (.86 + .2 * weave), clamp(ring, 0., 1.) * step(p.z, -.05));
          c = mix(c, uTrim * (.80 + .26 * weave) * (.9 + .15 * slub), trim); c = mix(c, uSash * (.70 + .45 * weave), sash);
          float gr = hn(vec3(p.x * 34., p.y * 60., p.z * 5.)); vec3 wd = mix(vec3(.50, .29, .13), vec3(.68, .44, .22), gr); c = mix(c, wd, wood); float n = hn(p * 30.) * .6 + hn(p * 70.) * .4; c = mix(c, vec3(.93, .58, .17) * (.84 + .26 * n), skin);
          ${arm ? 'if (vS.w > .5) discard;' : ''} diffuseColor.rgb = c * mix(.42, 1., ao); H_ = mix(weave * .004 + slub * .004, n * .012, skin) * (1. - wood * .7); R_ = mix(mix(.94, .55, wood), .76, skin); }`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n roughnessFactor = R_;')
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n normal = rough_(normal, -vViewPosition, H_ * .5);');
  };
  m.customProgramCacheKey = () => 'herocloth' + (arm ? 1 : 0); return m;
}

/** spun sugar: a soft body and a dozen shells of fine threads round it */
function sugar(U, h) {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, transparent: h > 0, depthWrite: h < 0.35, envMapIntensity: 0.9 });
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, U, { uH: { value: h } });
    vert(sh, 'float lift = uH * .080; transformed += normal * lift + vec3(.35, -.25, .1) * lift * uH; float top = smoothstep(.3, 1.6, position.y); transformed.xz += uSway * top * top * .5; transformed.y -= dot(uSway, uSway) * top * .4;'); sh.vertexShader = 'uniform float uH; uniform vec2 uSway;\n' + sh.vertexShader;
    sh.fragmentShader = VARY + 'uniform float uH; uniform vec3 uDeep, uTip;\n' + NOISE + sh.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
      { vec3 p = vO, w = p + .11 * vec3(hn(p * 5.), hn(p * 5. + 7.), hn(p * 5. + 13.)); float f1 = abs(hn(w * vec3(17., 42., 17.)) - .5), f2 = abs(hn(w * vec3(44., 19., 40.) + 9.) - .5), strand = 1. - smoothstep(.0, .21, min(f1, f2)), clump = hn(p * 6.5);
        if (uH > 0.) { float k = strand * (.62 + .72 * clump) - uH * .90; if (k < .02) discard; diffuseColor.a = smoothstep(.02, .22, k) * (1. - .55 * uH); }
        float ao = vColor.r; diffuseColor.rgb = mix(uDeep, uTip, clamp(.16 + .55 * uH + .30 * strand + .25 * (clump - .5), 0., 1.)) * mix(.66, 1.04, ao * ao); }`)
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n totalEmissiveRadiance += diffuseColor.rgb * .30;');
  };
  m.customProgramCacheKey = () => 'herosugar' + (h > 0 ? 1 : 0); return m;
}

/** A ball of the same stuff, for a stick: `geo` in the hair's own units. */
export function floss(kind, geo, n = 14) {
  const U = { uDeep: { value: new THREE.Color(HAIR[kind].deep) }, uTip: { value: new THREE.Color(HAIR[kind].tip) }, uSway: { value: new THREE.Vector2() } }, g = new THREE.Group(); g.userData.U = U; for (let i = 0; i <= n; i++) { const q = new THREE.Mesh(geo, sugar(U, i / n)); q.renderOrder = 3 + i; q.castShadow = i === 0; g.add(q); } return g;
}

// the arm in its own frame: where it points, and where the wrist comes out of the cuff
const ARM = new THREE.Vector3(0.7444, -0.6569, 0.1204), WRIST = ARM.clone().multiplyScalar(0.500), HAND = 2.55, _v = new THREE.Vector3(), _x = new THREE.Vector3(), _y = new THREE.Vector3(), _z = new THREE.Vector3(), _m = new THREE.Matrix4(), _q = new THREE.Quaternion();
/** fingers for each mood, and which way the palm looks (for your left hand; the right one mirrors it) */
const FIST = mix(POSE.relaxed, POSE.closed, 0.62), GRIP = { still: [POSE.relaxed, [-1, 0, 0.15]], panic: [POSE.open, [0, 0.1, 1]], touch: [POSE.flat, [-0.62, 0.05, -0.78]], proud: [FIST, [-0.7, 0, -0.7]], run: [FIST, [-1, 0, 0]] };

export class Hero {
  constructor() { this.root = new THREE.Group(); this.root.name = 'You'; this.t = 0; this.blinkT = 2; this.blink = 0; this.gasp = 0; this.gaspTo = 0; this.look = new THREE.Vector2(); this.head = new THREE.Vector2(); this.v = new THREE.Vector2(); this.mood = 'still'; this.w = {}; }

  async load({ lite = false } = {}) {
    const [g, skin, face] = await Promise.all([loadGLTF('/assets/models/hero.glb'), loadTex('/assets/dora/skin.webp'), loadTex('/assets/dora/face.webp')]), P = {}; g.scene.traverse((o) => { if (o.isMesh) P[o.name] = o.geometry; });
    for (const t of [skin, face]) { t.colorSpace = THREE.NoColorSpace; t.anisotropy = 8; t.flipY = true; t.needsUpdate = true; }
    const v = (x) => ({ value: x }), U = this.U = { uSkin: v(skin), uFace: v(face), uBlink: v(0), uGasp: v(0), uCoat: v(new THREE.Color(0x27406e)), uTrim: v(new THREE.Color(0xefe5cf)), uSash: v(new THREE.Color(0xb23a2a)), uBare: v(0), uDeep: v(new THREE.Color(HAIR.blue.deep)), uTip: v(new THREE.Color(HAIR.blue.tip)), uSway: v(new THREE.Vector2()) };
    const B = this.body = new THREE.Group(), neck = this.neck = new THREE.Group(); this.root.add(B); neck.position.set(0, -0.80, -0.03); B.add(neck);
    const put = (geo, m, parent, x = 0, y = 0, z = 0) => { const q = new THREE.Mesh(geo, m); q.position.set(x, y, z); q.castShadow = q.receiveShadow = true; parent.add(q); return q; }, cm = cloth(U), sm = cloth(U, true);
    put(P.Hero_Head, dough(U, new THREE.Vector3(0, -0.80, -0.03)), neck); this.coat = put(P.Hero_Coat, cm, B); this.arms = []; this.legs = [];
    // arms and legs are drawn in the body's own frame by the shader (weave, hem), so they only need their pivots
    for (const s of [1, -1]) {
      const arm = new THREE.Group(), leg = new THREE.Group(); arm.position.set(s * 0.30, -0.905, -0.02); leg.position.set(s * 0.215, -1.42, -0.02); B.add(arm, leg); const a = put(P.Hero_Arm, sm, arm), l = put(P.Hero_Leg, cm, leg); a.scale.x = l.scale.x = s; this.arms.push(arm); this.legs.push(leg);
    }
    // five fingers on each: the very hands you cook with
    const dskin = doughSkin({ plump: 0.0042 }); this.hands = await Promise.all([-1, 1].map((side) => bareHand(side, dskin))); this.hands.forEach((h, i) => { const s = i ? -1 : 1; h.root.scale.setScalar(HAND); h.root.position.copy(WRIST).multiply(_v.set(s, 1, 1)); this.arms[i].add(h.root); h.pose = POSE.relaxed.slice(); h.palm = new THREE.Vector3(-s, 0, 0); });
    this.hairs = {}; const N = lite ? 9 : 18; for (const k of ['blue', 'pink']) { const h = this.hairs[k] = new THREE.Group(), geo = P[k === 'blue' ? 'Hero_HairBlue' : 'Hero_HairPink']; for (let i = 0; i <= N; i++) { const q = put(geo, sugar(U, i / N), h); q.castShadow = i === 0; q.renderOrder = 3 + i; } h.visible = false; neck.add(h); }
    this.root.traverse((o) => o.layers.set(HERO_LAYER)); return this;
  }

  /** 'blue' | 'pink' | null (bald as a bean cake) */
  hair(kind) { for (const [k, h] of Object.entries(this.hairs)) h.visible = k === kind; if (kind) { this.U.uDeep.value.set(HAIR[kind].deep); this.U.uTip.value.set(HAIR[kind].tip); } this.kind = kind; }
  dressed(on) { this.coat.visible = on; this.bare = on ? 0 : 1; if (this.bareK == null) this.bareK = this.bare; }

  /** mood: 'still' | 'panic' | 'touch' | 'proud' | 'run' */
  update(dt) {
    this.t += dt; const t = this.t, m = this.mood, U = this.U; this.blinkT -= dt; if (this.blinkT < 0) { this.blink = 1; this.blinkT = m === 'panic' ? 0.5 + Math.random() : 1.6 + Math.random() * 3.4; } this.blink = Math.max(0, this.blink - dt * 7); U.uBlink.value = Math.sin(Math.min(1, this.blink) * Math.PI) * 0.96;
    this.gasp = damp(this.gasp, this.gaspTo, 12, dt); U.uGasp.value = this.gasp; const S = m === 'panic' ? 1 : 0;
    const old = this.head.clone(); this.head.x = damp(this.head.x, this.look.x, 7, dt); this.head.y = damp(this.head.y, this.look.y, 7, dt); this.neck.rotation.set(-this.head.y + Math.sin(t * 1.7) * 0.012, this.head.x + S * Math.sin(t * 17) * 0.05, -this.head.x * 0.12 + Math.sin(t * 1.1) * 0.012 + S * Math.sin(t * 13) * 0.03);
    // the hair follows a moment later, and overshoots
    const sw = U.uSway.value, f = new THREE.Vector2(-(this.head.x - old.x) * 9, (this.head.y - old.y) * 9); this.v.addScaledVector(sw, -90 * dt).multiplyScalar(Math.exp(-6 * dt)).add(f); sw.addScaledVector(this.v, dt); sw.clampLength(0, 0.4);
    const hop = m === 'panic' ? Math.abs(Math.sin(t * 11)) * 0.05 : m === 'run' ? Math.abs(Math.sin(t * 13)) * 0.07 : 0; const bk = this.bareK = damp(this.bareK ?? 0, this.bare || 0, 6, dt); U.uBare.value = Math.min(1, bk * 1.2); this.body.position.y = hop + Math.sin(t * 1.7) * 0.006 - bk * 0.47; this.body.scale.y = 1 + Math.sin(t * 1.7) * 0.006;
    // arms: [out to the side, forward, twist]
    const A = { still: [0.05 + Math.sin(t * 1.7) * 0.03, 0.05, 0], panic: [1.18 + Math.sin(t * 19) * 0.30, 0.2, 0], touch: [2.22 + Math.sin(t * 3) * 0.03, 0.10, 0], proud: [0.42, 0.10, 0], run: [0.35, 0, 0] }[m], w = this.w; for (let i = 0; i < 3; i++) w[i] = damp(w[i] ?? A[i], A[i], 11, dt);
    // the shoulders are where the mood needs them: out in a fright, in front to hold your own cheeks
    const Sh = { panic: [0.50, -0.80, 0.06], touch: [0.96, -0.52, 0.30] }[m] || (this.bare ? [0.50, -0.70, 0.02] : [0.30, -0.905, -0.02]), sh = this.shoulder ||= new THREE.Vector3(...Sh); sh.set(damp(sh.x, Sh[0], 9, dt), damp(sh.y, Sh[1], 9, dt), damp(sh.z, Sh[2], 9, dt));
    const tk = this.touchK = damp(this.touchK || 0, m === 'touch' ? 1 : 0, 10, dt), qa = new THREE.Quaternion(), d0 = new THREE.Vector3(), d1 = new THREE.Vector3();
    this.arms.forEach((a, i) => { const s = i ? -1 : 1; a.position.set(s * sh.x, sh.y, sh.z); const swing = m === 'run' ? Math.sin(t * 13 + i * Math.PI) * 0.9 : m === 'panic' ? Math.sin(t * 19 + i * 2) * 0.25 : 0; a.rotation.set(-w[1] + swing, 0, s * w[0], 'ZXY');
      // both hands on your cheeks, from the sides
      if (tk > 0.01) { qa.setFromUnitVectors(d0.set(s * 0.717, -0.694, 0.069), d1.set(s * (0.70 + 0.012 * Math.sin(t * 5)) - s * sh.x, -0.10 - sh.y, 0.80 - sh.z).normalize()); a.quaternion.slerp(qa, tk); } });
    const G = GRIP[m]; this.hands.forEach((h, i) => {
      const s = i ? -1 : 1, k = 1 - Math.exp(-dt * 12), arm = this.arms[i]; for (let n = 0; n < 21; n++) h.pose[n] += (G[0][n] + (m === 'panic' ? Math.sin(t * 23 + n * 1.7 + i) * 0.10 : Math.sin(t * 1.3 + (n >> 2) * 0.8 + i) * 0.03) - h.pose[n]) * k; curl(h.bones, h.pose);
      h.palm.lerp(_v.set(G[1][0] * s, G[1][1], G[1][2]), k).normalize(); _z.copy(ARM).multiply(_v.set(s, 1, 1)).applyQuaternion(arm.quaternion).negate(); _y.copy(h.palm).negate().addScaledVector(_z, h.palm.dot(_z)).normalize(); _x.crossVectors(_y, _z);
      h.root.quaternion.setFromRotationMatrix(_m.makeBasis(_x, _y, _z)).premultiply(_q.copy(arm.quaternion).invert());
    });
    this.legs.forEach((l, i) => { l.position.y = -1.42 + bk * 0.47; l.rotation.x = m === 'run' ? Math.sin(t * 13 + (i ? 0 : Math.PI)) * 0.8 : m === 'panic' ? Math.sin(t * 22 + i * Math.PI) * 0.22 : 0; });
  }
  dispose() { this.root.traverse((o) => { if (o.isMesh) o.material.dispose(); }); this.root.removeFromParent(); }
}
