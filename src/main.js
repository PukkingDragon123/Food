import { Loader } from './ui/loader.js';
const loader = new Loader();
import * as THREE from 'three';
import { PropKit } from './game/props.js';
import { Engine } from './core/engine.js';
import { Input } from './core/input.js';
import { Audio } from './core/audio.js';
import { CameraRig } from './core/camera.js';
import { Profile } from './core/save.js';
import { onProgress, B } from './core/assets.js';
import { Overlay } from './ui/overlay.js';
import { Pointer } from './ui/pointer.js';
import { Apartment } from './world/apartment.js';
import { runLab } from './dev/lab.js';
import { Hedgehog } from './world/hedgehog.js';
import { Cafe } from './world/cafe.js';
import { ChalkMenu } from './ui/chalk.js';
import { Settings } from './core/settings.js';
import { loadFoodTextures } from './food/foodTextures.js';
import { openSky } from './sky/open.js';
import { opening } from './story/opening.js';
import { ready } from './sky/skills.js';
import { decorate } from './decor/decorate.js';
import { Life } from './play/life.js';

const params = new URLSearchParams(location.search);
const canvas = document.getElementById('gl');
const engine = new Engine(canvas);
const input = new Input(canvas, engine.camera);
const audio = new Audio();
const overlay = new Overlay(engine, audio); const pointer = new Pointer(input, engine); overlay.pointer = pointer; overlay.input = input;
const rig = new CameraRig(engine.camera, input);
const profile = new Profile();
const game = { engine, input, audio, overlay, rig, profile, params };
window.game = game;
if (import.meta.env.DEV) {
  window.THREE = THREE;
  // dev: keep the plate in front of the camera as a file (public/assets/dishes), for the title table
  game.freezePlate = async () => { const { freeze } = await import('./food/frozen.js'); const s = game.session; return freeze(s.state.plateObj, s.k.kit); };
  game.portrait = async (id, o) => (await import('./dev/portrait.js')).portrait(game, typeof id === 'string' ? await fetch(`/assets/dishes/${id}.dish`).then((r) => r.arrayBuffer()) : id, o);
}

onProgress((p, url, loaded, total) => loader.files(loaded, total)); game.loader = loader;

// QA and dev entry points go straight into the apartment; everyone else starts at the café menu
const DIRECT = ['play', 'station', 'cam', 'lab', 'nomenu'].some((k) => params.has(k));
const PERCH = B(2.08, 1.27, 0.72), PERCH_YAW = Math.atan2(1.6 - 2.08, -(1.0 - 1.27));
const liteLights = (scene) => { if (engine.lite) scene.traverse((o) => { if (o.isLight && !o.isDirectionalLight && !o.isHemisphereLight) o.visible = false; }); };
const loaderDone = () => { loader.done(); window.__ready = true; };
const veil = document.createElement('div'); veil.id = 'veil'; document.getElementById('ui').appendChild(veil);
const fadeVeil = (on, secs) => new Promise((res) => { veil.style.setProperty('--veil', `${secs}s`); veil.classList.toggle('on', on); setTimeout(res, secs * 1000); });

// how many golden bubbles are waiting in the skill sky, shown on the way up to it
game.skyNews = () => game.menu?.news(ready(profile.data));

async function boot() {
  await Promise.all([audio.init(), profile.load(), document.fonts.ready, loadFoodTextures(engine.renderer)]);
  game.settings = new Settings(game);
  const apt = game.apartment = new Apartment(engine, audio, input);
  // Hana stays off set until she is good enough to be seen (dev: ?hana)
  const hh = game.hedgehog = params.has('hana') ? await new Hedgehog(engine).load() : null;
  game.world = null;
  if (!DIRECT) return bootMenu(apt, hh);
  await apt.load();
  enterApartment(apt, hh);
  setupHana(hh);
  const st = apt.stations[params.get('station') || 'overview'];
  rig.set(st.pos, st.target, st.fov);
  // QA: ?cam=x,y,z,tx,ty,tz[,fov] in Blender coordinates
  if (params.get('cam')) { const c = params.get('cam').split(',').map(Number); rig.set(B(c[0], c[1], c[2]), B(c[3], c[4], c[5]), c[6] || 40); }
  rig.update(0);
  engine.composer.render(0.016);
  apt.captureEnvironment();
  engine.start();
  if (params.get('lab')) await runLab(game);
  if (params.get('play')) {
    const life = new Life(game, { veil: fadeVeil }), ses = await life.ready(); game.kit ||= ses.k.kit;
    loaderDone(); game.skyNews();
    if (params.get('play') === 'opening') { document.getElementById('veil').classList.add('on'); await opening(game, ses); return life.live(); }
    if (params.get('play') === 'sky') return openSky(game, game.kit);
    if (/^(plan|shelf)$/.test(params.get('play'))) return decorate(game, { start: params.get('play') });
    if (params.get('play') in game.visits.by) game.visits.by[params.get('play')].soon = true;                                  // somebody at the door, right away
    if (params.get('play') === '1' || params.get('play') in game.visits.by) return life.live({ first: { cut: true, look: [1.9, 2.9, 1.0] } });
    if (params.get('play') === 'messy') { life.live({ first: { cut: true, look: [4.4, 0.0, 0.3] } }); return game.messy.enter(); }
    await ses.run(params.get('play')).catch((e) => console.error('step', e)); await life.clear(); return life.live();   // one step, then back on your feet
  }
  loaderDone();
}

/** Move the world (and Hana) into the apartment. */
function enterApartment(apt, hh) {
  liteLights(apt.scene);
  engine.setScene(apt.scene, engine.camera);
  game.world = apt;
  if (!hh) return;
  apt.scene.add(hh.root);
  hh.place(PERCH, PERCH_YAW);
  hh.sleep(false);
}

/** One updater for whichever world is on screen. */
engine.add((dt) => { input.update(dt); game.world?.update(dt); if (game.world === game.cafe && !game.leaving) game.cafe.drift(rig, input.ndc); rig.update(dt); scaleAO(); });
// ambient occlusion sized to what the camera is looking at: room-scale contact shadow across the apartment, a few
// centimetres on a tart in close-up (a 22 cm radius there greys a whole 5 cm bear's face)
function scaleAO() {
  const c = engine.ao?.configuration;
  if (!c) return;
  const r = THREE.MathUtils.clamp(rig.pos.distanceTo(rig.target) * 0.3, 0.018, 0.22);
  if (Math.abs(c.aoRadius - r) > r * 0.04) { c.aoRadius = r; c.distanceFalloff = r * 1.6; }
}

function setupHana(hh) {
  if (!hh) return;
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
      if (hh.t - lastLine > 9 && ![...overlay.items].some((i) => i.kind === 'note')) {   // never talk over the recipe
        lastLine = hh.t;
        const [en, jp] = PET_LINES[petLine++ % PET_LINES.length];
        overlay.say(en, { jp, anchor: () => hh.headWorld(new THREE.Vector3()).add(new THREE.Vector3(0, 0.025, 0)) });
      }
    },
  });

  // she watches your hands while you work (pointer held over the table), otherwise she watches you; asleep, she watches nothing
  const tablePlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -0.74), handAt = new THREE.Vector3();
  engine.add((dt) => {
    if (hh.state === 'sleep') hh.lookAt(null);
    else if (!hh.lookOverride) {
      input.ray.setFromCamera(input.ndc, engine.camera);
      const onTable = input.down && input.ray.ray.intersectPlane(tablePlane, handAt) && handAt.distanceTo(hh.root.position) < 1.2;
      hh.lookAt(onTable ? handAt : engine.camera.position);
    }
    hh.update(dt);
  });
}

// ------------------------------------------------------------------ title: the café
async function bootMenu(apt, hh) {
  const kit = game.kit = new PropKit(engine);
  const [cafe] = await Promise.all([new Cafe(engine).load(), kit.load()]);
  game.cafe = cafe; const menu = game.menu = new ChalkMenu(game, cafe);
  await Promise.all([cafe.setTable(kit), menu.load()]);
  liteLights(cafe.scene);
  engine.setScene(cafe.scene, engine.camera);
  game.world = cafe;
  if (hh) {
    cafe.scene.add(hh.root);
    const d = cafe.hanaLook.clone().sub(cafe.hanaSpot);
    hh.place(cafe.hanaSpot, Math.atan2(d.x, d.z));
    hh.sleep(true);
    setupHana(hh);
  }
  cafe.drift(rig, input.ndc);
  rig.update(0);
  engine.composer.render(0.016);
  cafe.captureEnvironment();
  engine.focus(cafe.cam.pos.distanceTo(B(-0.12, 0.49, 0.8)), 0.9, 1.3);   // the table and the wall behind it stay sharp, the garden only just soft
  engine.start();
  loaderDone();
  // the room: garden birds through the open window, the street far off, a clock, a record on low
  const amb = [audio.loop('birds', { vol: 0.2, lowpass: 6000 }), audio.loop('city_jp', { vol: 0.05, lowpass: 1600 }),
    audio.loop('clock_tick', { vol: 0.045 }), audio.loop('piano', { variant: 2, vol: 0.55, bus: 'music', fadeIn: 4 })];
  const aptReady = apt.load();               // the apartment streams in while you sit here
  game.skyNews();
  menu.show({
    start: async (b) => {
      menu.busy(b, true);
      const slow = setTimeout(() => loader.show('Airing out the apartment…'), 450); await aptReady; clearTimeout(slow); await loader.done();
      audio.play('furin', { vol: 0.35 });
      game.leaving = true;
      menu.hide();
      // lean in toward the table, then the light swallows the frame
      rig.goTo(cafe.cam.push, cafe.cam.pushTarget, { duration: 2.6, fov: 30, lift: 0.02 });
      for (const h of amb) h.stop(2.2);
      await new Promise((r) => setTimeout(r, 1300));
      await fadeVeil(true, 1.3);
      enterApartment(apt, hh);
      const st = apt.stations.overview;
      rig.set(st.pos, st.target, st.fov);
      rig.update(0);
      engine.composer.render(0.016);
      apt.captureEnvironment();
      const life = new Life(game, { veil: fadeVeil }), ses = await life.ready();
      game.menu = null; cafe.dispose();                       // the menu set is done with; let the GPU have its memory back
      game.cafe = null; game.leaving = false;
      if (!profile.data.introDone) await opening(game, ses); else { await game.walker.enter({ at: [2.3, 0.5], look: [1.5, 2.9, 0.95], cut: true }); fadeVeil(false, 1.6); }
      await life.live();
    },
    sky: () => openSky(game, kit),
    decorate: async (b) => { menu.busy(b, true); await aptReady; menu.busy(b, false); const v = amb.map((h) => h.vol); amb.forEach((h, i) => h.set(v[i] * 0.3, 0.8)); await decorate(game, { kit }); amb.forEach((h, i) => h.set(v[i], 0.8)); },
  });
}

boot().catch((e) => { console.error(e); loader.fail(e.message); });
