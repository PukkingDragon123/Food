import * as THREE from 'three';
import { B, loadGLTF } from '../core/assets.js';
import { tween, ease, arc } from '../game/motion.js';
import { makeMagnet } from '../game/magnets.js';
import { url } from '../ui/icons.js';

const TOP = 0.7405, V3 = THREE.Vector3;
const lerp = THREE.MathUtils.lerp;

/** Every light in the flat between a wet blue evening (0) and the sunny kitchen it normally is (1). */
class Weather {
  constructor(apt) {
    this.apt = apt; const s = apt.scene, L = (o, i, c) => ({ o, i: o.intensity, c: o.color.clone(), wi: i, wc: new THREE.Color(c) });
    this.lights = [L(apt.sun, 0.10, 0x8fa6d8), L(apt.windowKey, 9, 0x9db8ea), L(apt.balconyLight, 2.6, 0x7f9fdc), L(apt.kitchenWinLight, 1.9, 0x7f9cd8), L(apt.hemi, 0.34, 0x7a90d4)];
    this.bg = s.backgroundIntensity; this.env = s.environmentIntensity; this.shafts = s.userData.shafts; this.out = rainyStreet(); s.add(this.out); this.set(0);
  }
  set(k) {
    const { apt } = this, s = apt.scene, e = k * k * (3 - 2 * k); this.k = k;
    if (!this.iced) { this.iced = []; s.traverse((o) => { const m = o.isMesh && o.material; if (m && m.emissiveMap && m.emissiveMap === m.map && m.emissiveIntensity === 0.16) this.iced.push(m); }); }
    for (const m of this.iced) m.emissiveIntensity = lerp(0.015, 0.16, e);      // the fridge magnets go dark with the room
    for (const l of this.lights) { l.o.intensity = lerp(l.wi, l.i, e); l.o.color.lerpColors(l.wc, l.c, e); }
    s.backgroundIntensity = lerp(0.34, this.bg, e); s.backgroundBlurriness = (1 - e) * 0.22; s.environmentIntensity = lerp(0.24, this.env, e);
    const [beams, power] = this.shafts || [[], 0]; apt.engine.shafts?.set(e > 0.02 ? beams : [], power * e); this.out.visible = k < 0.02; if (apt.motes) apt.motes.points.visible = k > 0.7; apt.rain = 1 - Math.min(1, k * 1.5);
  }
}

/** What the balcony looks out on that evening: wet blue haze, trees, a few lit windows, and rain coming down in strings. */
function rainyStreet() {
  const g = new THREE.Group(), c = document.createElement('canvas'); c.width = 1024; c.height = 512; const x = c.getContext('2d'), sky = x.createLinearGradient(0, 0, 0, 512); sky.addColorStop(0, '#5d7196'); sky.addColorStop(0.5, '#8d9fbd'); sky.addColorStop(1, '#4d5f80'); x.fillStyle = sky; x.fillRect(0, 0, 1024, 512);
  let n = 9; const r = () => ((n = (n * 16807) % 2147483647) - 1) / 2147483646;
  for (const [base, col, blur, k] of [[300, '#6f83a3', 9, 40], [345, '#4c607c', 7, 52], [400, '#33455c', 5, 66]]) {      // three banks of trees, the far ones already half gone in the haze
    x.filter = `blur(${blur}px)`; x.fillStyle = col; for (let i = 0; i < 46; i++) { x.beginPath(); x.ellipse(i * 23 + r() * 20, base + r() * 26, k * (0.5 + r() * 0.6), k * (0.6 + r() * 0.7), r(), 0, 7); x.fill(); } x.fillRect(0, base + 20, 1024, 400);
  }
  x.filter = 'blur(2.5px)'; for (let i = 0; i < 15; i++) { const px = 40 + r() * 940, py = 300 + r() * 70, w = 9 + r() * 9; x.fillStyle = `rgba(255, ${190 + r() * 40 | 0}, ${110 + r() * 60 | 0}, .95)`; x.fillRect(px, py, w, w * 1.25); if (r() < 0.6) x.fillRect(px + w * 1.35, py, w, w * 1.25); } x.filter = 'none';
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; const far = new THREE.Mesh(new THREE.PlaneGeometry(13, 6.5), new THREE.MeshBasicMaterial({ map: t, color: new THREE.Color(0.62, 0.66, 0.74), fog: false })); far.position.copy(B(10.6, 1.7, 1.75)); far.rotation.y = -Math.PI / 2; g.add(far);
  const N = 520, d = new Float32Array(N * 4), geo = new THREE.InstancedBufferGeometry().copy(new THREE.PlaneGeometry(0.0022, 0.17)); for (let i = 0; i < N; i++) d.set([7.45 + r() * 2.4, -0.4 + r() * 4.4, r(), 0.7 + r() * 0.6], i * 4); geo.setAttribute('aDrop', new THREE.InstancedBufferAttribute(d, 4)); geo.instanceCount = N;
  const rain = new THREE.Mesh(geo, new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: { uT: { value: 0 } }, vertexShader: 'uniform float uT; attribute vec4 aDrop; varying float a; void main() { float f = fract(aDrop.z + uT * 1.5 * aDrop.w); vec3 p = vec3(aDrop.x + position.y * .03, 3.0 - f * 3.6 + position.y * aDrop.w, -aDrop.y + position.x); a = uv.y; gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.); }', fragmentShader: 'varying float a; void main() { if (a < .04) discard; gl_FragColor = vec4(mix(vec3(.20, .26, .38), vec3(.52, .60, .74), a), 1.); }' }));
  rain.frustumCulled = false; rain.onBeforeRender = () => { rain.material.uniforms.uT.value = performance.now() / 1000; }; g.add(rain); g.userData.free = () => { t.dispose(); far.geometry.dispose(); far.material.dispose(); geo.dispose(); rain.material.dispose(); }; return g;
}

/** Kraft paper: long fibres in the sheet, and it buckles and rustles when something inside moves. */
function paper(m) {
  const u = { uShake: { value: 0 }, uT: { value: 0 }, uLean: { value: new THREE.Vector2() } };
  m.side = THREE.DoubleSide; m.roughness = 0.9; m.metalness = 0;
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, u);
    sh.vertexShader = 'uniform float uShake, uT; uniform vec2 uLean; varying vec3 vBag;\n' + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
      vBag = position; float hh = clamp(position.y / .30, 0., 1.);
      float bz = sin(position.x * 46. + uT * 31.) * sin(position.y * 37. - uT * 23.) + .6 * sin(position.z * 71. + uT * 41. + position.y * 20.);
      vec3 outw = objectNormal * (dot(objectNormal.xz, position.xz) < 0. ? -1. : 1.); transformed += outw * bz * uShake * .0055 * smoothstep(.03, .3, hh); transformed.xz += uLean * hh * hh; transformed.y -= dot(uLean, uLean) * hh * 2.;`);
    sh.fragmentShader = 'varying vec3 vBag;\nfloat bh(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5); } float bn(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(bh(i), bh(i + vec2(1, 0)), f.x), mix(bh(i + vec2(0, 1)), bh(i + 1.), f.x), f.y); }\n' + sh.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
      { vec2 q = vec2(vBag.x + vBag.z, vBag.y); float fib = bn(q * vec2(2600., 210.)) * .5 + bn(q * vec2(900., 90.) + 7.) * .5, fleck = smoothstep(.80, .92, bn(q * vec2(700., 420.))); diffuseColor.rgb *= .84 + fib * .30; diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.24, .13, .06), fleck * .28); }`);
  };
  return u;
}

/** Moving day: rain, a dark flat, a grocery bag that is not as empty as it should be. Resolves when the kitchen is yours. */
export async function opening(game, ses) {
  const { apartment: apt, audio, overlay: ov, rig, profile, input } = game, scene = apt.scene, k = ses.k; let skipped = false, skipNow; const skip = new Promise((r) => { skipNow = () => { if (!skipped) { skipped = true; r('skip'); } }; });
  const or = (p) => Promise.race([p, skip]), wait = (s) => or(new Promise((r) => setTimeout(r, s * 1000)));
  const w = new Weather(apt), root = new THREE.Group(); scene.add(root); apt.lampOn(false); ov.hideSteps(true); ov.purse.classList.add('off');
  // nothing is unpacked yet: the table is bare
  const away = Object.values(k.p).filter((o) => o.visible && o.parent === scene && o.position.y > 0.6 && o.position.y < 1.0 && o.position.x > 0.85 && o.position.x < 2.25 && o.position.z < -0.75 && o.position.z > -1.8); for (const o of away) o.visible = false;
  const bagG = await loadGLTF('/assets/models/bag.glb'), hh = await loadGLTF('/assets/models/hedgehog.glb').catch(() => null);
  const bag = new THREE.Group(); bag.position.copy(B(1.62, 1.14, TOP)); bag.rotation.y = 0.30; root.add(bag); let u = null; bagG.scene.traverse((o) => { if (o.isMesh) { o.castShadow = o.receiveShadow = true; u = paper(o.material); } }); bag.add(bagG.scene);
  // what you bought, sticking out of the top
  const put = (n, x, y, z, ry, rz, s = 1) => { if (!k.kit.src[n]) return null; const o = k.kit.make(n); o.position.set(x, y, z); o.rotation.set(0, ry, rz); o.scale.setScalar(s); bag.add(o); return o; };
  const flour = put('Flour', -0.052, 0.098, -0.014, 0.12, 0.05), choc = put('ChocoChips', 0.044, 0.125, -0.026, 0.0, -0.05);
  // the only part of her you get to see
  const bow = new THREE.Group(); const parts = []; hh?.scene.updateMatrixWorld(true); hh?.scene.traverse((o) => { if (o.isMesh && o.name.startsWith('HH_Bow')) parts.push(o); });
  if (parts.length) {
    const red = new THREE.MeshPhysicalMaterial({ color: 0x8e0f18, roughness: 0.5, sheen: 0.5, sheenRoughness: 0.35, sheenColor: new THREE.Color(1, 0.3, 0.28), side: THREE.DoubleSide }), g = new THREE.Group(); for (const p of parts) { const m = new THREE.Mesh(p.geometry, red); p.matrixWorld.decompose(m.position, m.quaternion, m.scale); m.castShadow = true; g.add(m); }
    const bx = new THREE.Box3().setFromObject(g), c = bx.getCenter(new V3()), sz = bx.getSize(new V3()); g.position.sub(c); const h = new THREE.Group(); h.add(g); if (sz.z > sz.x) h.rotation.y = Math.PI / 2; h.scale.setScalar(0.105 / Math.max(sz.x, sz.z)); bow.add(h);
  }
  const bowIn = 0.215, bowOut = 0.330; bow.position.set(0.004, bowIn, 0.028); bag.add(bow);
  let shake = 0, talk = 0, t = 0; const lean = new THREE.Vector2(), leanV = new THREE.Vector2(), poke = new THREE.Vector2(), rest = bow.rotation.clone();
  const off = game.engine.add((dt) => {
    t += dt; shake *= Math.exp(-dt * 2.6); talk *= Math.exp(-dt * 1.6); if (!u) return;
    const f = lean.clone().multiplyScalar(-210).addScaledVector(leanV, -11); leanV.addScaledVector(f, Math.min(dt, 0.03)); if (poke.lengthSq()) { leanV.add(poke); poke.set(0, 0); } lean.addScaledVector(leanV, Math.min(dt, 0.03)); u.uLean.value.copy(lean); u.uShake.value = shake; u.uT.value = t;
    for (const o of [flour, choc]) if (o) o.rotation.x = lean.y * 2 + Math.sin(t * 27) * shake * 0.03;
    bow.rotation.set(rest.x + Math.sin(t * 13) * talk * 0.10 - 0.12, Math.sin(t * 2.1) * 0.12 + Math.sin(t * 9) * talk * 0.10, Math.sin(t * 17) * talk * 0.09 + lean.x * 6);
  });
  // the kitchen light just switched on: softer than the evening lamp, with a little of it on the near side of things
  const glow = new THREE.PointLight(0xffc185, 0, 3.2, 1.6); glow.position.copy(B(1.94, 0.70, 1.28)); root.add(glow);
  const lamp = (on) => { apt.lampOn(!!on, true); if (on) { apt.pendantBase = apt.pendant.intensity = 8; apt.pendantFill.intensity = 1.2; } glow.intensity = on ? 0.62 : 0; };
  const rustle = (a, v = 0.5) => { shake = Math.max(shake, a); poke.set((Math.random() - 0.5) * 0.5 * a, (Math.random() - 0.5) * 0.3 * a); audio.play('paper_bag', { vol: v, rate: 0.95 + Math.random() * 0.25 }); };
  const mouth = () => bag.localToWorld(new V3(0.05, 0.39, 0.02)), say = (en, jp) => { talk = 1; shake = Math.max(shake, 0.25); audio.play('squeak', { vol: 0.16, rate: 1.1 }); return ov.say(en, { jp, anchor: mouth, voice: 'squeak' }); };
  const click = (obj, en, jp, o) => new Promise((res) => { let undo; const h = ov.hint(en, { jp, anchor: o.at, circle: o.circle, offset: o.offset }); undo = k.clickable(obj, { label: '', tag: en, lift: 0, onClick: () => { undo(); h.remove(); res(); } }); skip.then(() => { undo(); h.remove(); }); });

  const btn = document.createElement('button'); btn.className = 'ice small berry skip'; btn.textContent = 'Skip'; btn.onclick = skipNow; document.getElementById('hud').appendChild(btn); const esc = (e) => { if (e.key === 'Escape') skipNow(); }; addEventListener('keydown', esc);
  const rain = audio.loop('rain_ambience', { vol: 0.55, fadeIn: 0.6 }), veil = document.getElementById('veil'); const magnet = makeMagnet('bear'); magnet.visible = false; root.add(magnet); const bear = k.magnets.bear; bear.visible = false;
  let done = false;
  const play = async () => {
    // 1 the door, the dark, the boxes
    const S = apt.stations; rig.set(B(5.55, 1.05, 1.28), B(7.6, 1.95, 1.52), 38); rig.update(0); game.engine.focus(1.3, 0.7, 1);        // first, the rain running down the balcony door
    ov.fader.style.transitionDuration = '0s'; ov.fader.classList.add('on'); veil.style.setProperty('--veil', '0s'); veil.classList.remove('on'); await wait(0.1); ov.fade(false, 1800); rig.goTo(B(5.78, 1.28, 1.30), B(7.6, 1.80, 1.46), { duration: 5.2, fov: 38, lift: 0 });
    await wait(1.2); if (skipped) return; ov.caption('Moving day', '引っ越しの日', 2.8); await wait(3.6); if (skipped) return; await or(ov.fade(true, 600)); if (skipped) return;
    rig.set(B(6.05, 0.72, 1.42), B(3.6, 1.35, 0.62), 46); rig.update(0); game.engine.focus(3, 2.5, 0.6); audio.play('door_open', { vol: 0.5 }); ov.fade(false, 900);
    rig.goTo(B(4.05, 0.98, 1.46), B(1.9, 1.5, 0.86), { duration: 7.5, fov: 46, lift: 0 }); for (let i = 0; i < 6; i++) { audio.play('footsteps', { vol: 0.16, dur: 0.5, rate: 0.9 + Math.random() * 0.1 }); await wait(1.05); if (skipped) return; }
    // 2 find the light: the switch is by the doorway, where a hand would feel for it
    if (game.hands) game.hands.awake = true;
    await or(rig.goTo(B(3.98, 0.72, 1.32), B(3.46, 0.52, 1.2), { duration: 1.7, fov: 42 })); if (skipped) return;
    await or(click(apt.nodes.Switch_Main, 'find the light', '明かりをつける', { at: () => B(3.46, 0.5, 1.2), circle: 74, offset: [104, 14] })); if (skipped) return;
    audio.play('lighter_click', { vol: 0.5, rate: 0.8 }); for (const on of [1, 0, 1]) { lamp(on); await wait(on ? 0.09 : 0.12); } lamp(1); game.engine.focus(1.1, 0.8, 0.8); await wait(0.9); if (skipped) return;
    // 3 the bag
    rustle(0.7, 0.45); await or(rig.goTo(B(3.3, 1.02, 1.34), B(1.60, 1.18, 0.905), { duration: 1.8, fov: 44 })); if (skipped) return; await or(rig.goTo(B(2.14, 0.34, 1.16), B(1.60, 1.18, 0.905), { duration: 1.9, fov: 38 })); if (skipped) return; const N = [['something moved', '何か動いた'], ['poke the bag', 'つついてみる'], ['one more poke', 'もう一回']];
    for (let i = 0; i < 3; i++) {
      await wait(0.35); rustle(0.5 + i * 0.25, 0.4); await or(click(bag, N[i][0], N[i][1], { at: () => bag.localToWorld(new V3(0.02, 0.17, 0.08)), circle: 58, offset: [70, 10] })); if (skipped) return;
      rustle(1.1 + i * 0.3, 0.65); const p = ov.project(bag.localToWorld(new V3(0, 0.3, 0))); ov.burst(p.x, p.y, 'star', 4 + i * 2, 90); await wait(0.55); if (skipped) return;
    }
    // 4 she has been in there since the shop
    await wait(0.7); rustle(1.5, 0.6); await or(tween(0.55, (e) => { bow.position.y = lerp(bowIn, bowOut, e); }, ease.back)); if (skipped) return;
    await wait(0.4); await or(say("Oh. You're finally here.", 'あ。やっと来た')); if (skipped) return; await wait(0.9);
    rig.goTo(B(2.04, 0.46, 1.17), B(1.61, 1.16, 0.985), { duration: 1.6, fov: 34 }); await or(say('What? Never seen a hedgehog before?', 'なに？ハリネズミ、見たことないの？')); if (skipped) return;
    // 5 a recipe is pushed at you
    rustle(1.2, 0.55); magnet.visible = true; magnet.position.copy(bag.localToWorld(new V3(0.0, 0.29, 0.03))); magnet.quaternion.setFromEuler(new THREE.Euler(-0.2, 0.2, 0.3)); magnet.scale.setScalar(0.6);
    rig.goTo(B(2.02, 0.30, 1.14), B(1.70, 1.06, 0.84), { duration: 1.3, fov: 38 }); tween(0.6, (e) => magnet.scale.setScalar(0.6 + 0.4 * e)); await or(arc(magnet, { pos: B(1.86, 1.00, TOP + 0.004), quat: new THREE.Quaternion().setFromEuler(new THREE.Euler(-Math.PI / 2, 0, -0.10, 'YXZ')) }, { dur: 0.75, height: 0.12, squash: 0.1 })); if (skipped) return; audio.play('wood_tap', { vol: 0.5, rate: 1.2 });
    await or(say("Anyway, I'm hungry.", 'とにかく、おなかすいた')); if (skipped) return;
    await or(click(magnet, 'take the recipe', 'レシピを受けとる', { at: () => magnet.position.clone(), circle: 62, offset: [70, -30] })); if (skipped) return; audio.play('page_turn', { vol: 0.2 }); game.hands?.keep(magnet, 'Treat');
    // 6 the rain stops for it
    const cam = game.engine.camera; await or(arc(magnet, () => ({ pos: cam.localToWorld(new V3(0, -0.02, -0.30)), quat: cam.getWorldQuaternion(new THREE.Quaternion()) }), { dur: 0.7, height: 0.04, squash: 0.03 })); if (skipped) return;
    const keep = game.engine.add(() => { if (magnet.visible) { magnet.position.copy(cam.localToWorld(new V3(Math.sin(t) * 0.004, -0.02 + Math.sin(t * 1.4) * 0.003, -0.30))); magnet.quaternion.copy(cam.quaternion); magnet.rotateY(Math.sin(t * 0.9) * 0.10); } });
    rain.stop(3.5); const birds = audio.loop('birds', { vol: 0.16, fadeIn: 3, lowpass: 6000 }); setTimeout(() => birds.stop(4), 9000); rig.goTo(S.overview.pos, S.overview.target, { duration: 3.6, fov: S.overview.fov, lift: 0.06 });
    await or(tween(3.6, (e) => w.set(e))); apt.lampOn(true); await wait(0.3); keep(); if (skipped) return; await or(rig.goTo(S.fridgeDoor.pos, S.fridgeDoor.target, { duration: 1.6, fov: S.fridgeDoor.fov })); if (skipped) return;
    bear.updateWorldMatrix(true, false); await or(arc(magnet, { pos: bear.getWorldPosition(new V3()), quat: bear.getWorldQuaternion(new THREE.Quaternion()) }, { dur: 0.6, height: 0.02, squash: 0.06 })); audio.play('wood_tap', { vol: 0.45, rate: 1.5 }); done = true;
  };
  await play();
  if (!done) { veil.style.setProperty('--veil', '.45s'); veil.classList.add('on'); await new Promise((r) => setTimeout(r, 480)); rig.set(apt.stations.overview.pos, apt.stations.overview.target, apt.stations.overview.fov); }
  // hand the flat over exactly as the kitchen expects it
  skipped = true; if (game.hands) { game.hands.drop(magnet); game.hands.awake = false; } ov.fade(false, 300); w.set(1); scene.remove(w.out); w.out.userData.free(); apt.rain = 0; apt.lampOn(true); ov.clearHints?.(); for (const o of away) o.visible = true; bear.visible = true; off(); scene.remove(root); bagG.scene.traverse((o) => { if (o.isMesh) { o.geometry.dispose(); o.material.dispose(); } }); rain.stop(1); btn.remove(); removeEventListener('keydown', esc);
  profile.data.introDone = true; await profile.store(); if (!done) { veil.style.setProperty('--veil', '1s'); veil.classList.remove('on'); }
}
export { url };
