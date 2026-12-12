import './style.css';
import * as THREE from 'three';
import { Engine } from './core/engine.js';
import { Input } from './core/input.js';
import { Audio } from './core/audio.js';
import { CameraRig } from './core/camera.js';
import { Profile } from './core/save.js';
import { onProgress, B } from './core/assets.js';
import { Overlay } from './ui/overlay.js';
import { Apartment } from './world/apartment.js';
import { runLab } from './dev/lab.js';
import { Hedgehog } from './world/hedgehog.js';

const params = new URLSearchParams(location.search);
const canvas = document.getElementById('gl');
const engine = new Engine(canvas);
const input = new Input(canvas, engine.camera);
const audio = new Audio();
const overlay = new Overlay(engine, audio);
const rig = new CameraRig(engine.camera, input);
const profile = new Profile();
const game = { engine, input, audio, overlay, rig, profile, params };
window.game = game;
if (import.meta.env.DEV) window.THREE = THREE;

const bar = document.querySelector('.loader-bar span');
onProgress((p) => { bar.style.width = `${Math.round(p * 100)}%`; });

async function boot() {
  await Promise.all([audio.init(), profile.load(), document.fonts.ready]);
  const apt = game.apartment = new Apartment(engine, audio, input);
  await apt.load();
  engine.setScene(apt.scene, engine.camera);
  if (engine.lite) apt.scene.traverse((o) => { if (o.isLight && !o.isDirectionalLight && !o.isHemisphereLight) o.visible = false; });
  // Hana: on the dining table's back corner, watching whoever is cooking
  const hh = game.hedgehog = await new Hedgehog(engine).load();
  apt.scene.add(hh.root);
  const perch = B(2.08, 1.27, 0.72);
  hh.place(perch, Math.atan2(1.6 - 2.08, -(1.0 - 1.27)));
  // petting: stroke or tap her. Quills lie flat, eyes squint, and she pretends not to enjoy it.
  const PET_LINES = [['Hm. Acceptable.', 'まあ、悪くない'], ['Left a bit. No, your left.', 'もうちょい左'], ["Don't get used to this.", '慣れないでよね'],
    ['Careful. These are load-bearing quills.', 'トゲは大事なの'], ['...Fine. One more.', '……あと一回だけ'], ['Your hands smell like butter. Good.', 'バターのにおい。よし']];
  let petLine = 0, lastLine = -99;
  const hearVol = (v) => v * THREE.MathUtils.clamp(1.3 - engine.camera.position.distanceTo(hh.root.position) / 2.2, 0, 1);
  hh.onSniff = (k) => audio.play('sniff', { vol: hearVol(0.22 * k), rate: 0.95 + Math.random() * 0.25 });
  input.register(hh.proxy, {
    label: 'Hana', jp: 'ハナ',
    onDown: () => { hh.react('pet'); audio.play('squeak', { vol: hearVol(0.3), rate: 1.05 + Math.random() * 0.2 }); },
    onDrag: () => hh.react('pet'),
    onUp: () => {
      if (hh.t - lastLine > 9 && ![...overlay.items].some((i) => i.kind === 'speech')) {   // never talk over the recipe
        lastLine = hh.t;
        const [en, jp] = PET_LINES[petLine++ % PET_LINES.length];
        overlay.say(en, { jp, anchor: () => hh.headWorld(new THREE.Vector3()).add(new THREE.Vector3(0, 0.025, 0)) });
      }
    },
  });

  // she watches your hands while you work (pointer held over the table), otherwise she watches you
  const tablePlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -0.74), handAt = new THREE.Vector3();
  engine.add((dt) => {
    if (!hh.lookOverride) {
      input.ray.setFromCamera(input.ndc, engine.camera);
      const onTable = input.down && input.ray.ray.intersectPlane(tablePlane, handAt) && handAt.distanceTo(hh.root.position) < 1.2;
      hh.lookAt(onTable ? handAt : engine.camera.position);
    }
    hh.update(dt);
  });
  const st = apt.stations[params.get('station') || 'overview'];
  rig.set(st.pos, st.target, st.fov);
  engine.add((dt) => { input.update(dt); apt.update(dt); rig.update(dt); });
  // warm up and capture reflections from the real room
  rig.update(0);
  engine.composer.render(0.016);
  apt.captureEnvironment();
  engine.start();
  if (params.get('lab')) await runLab(game);
  if (params.get('play')) {
    const { CookieSession } = await import('./game/session.js');
    const ses = game.session = await new CookieSession(game).init();
    document.getElementById('loader').classList.add('done');
    window.__ready = true;
    await ses.run(params.get('play') === '1' ? 'recipe' : params.get('play'));
    return;
  }
  document.getElementById('loader').classList.add('done');
  window.__ready = true;
}

boot().catch((e) => { console.error(e); document.querySelector('.loader-sub').textContent = 'Something burnt: ' + e.message; });
