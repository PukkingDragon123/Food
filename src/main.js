import './style.css';
import * as THREE from 'three';
import { Engine } from './core/engine.js';
import { Input } from './core/input.js';
import { Audio } from './core/audio.js';
import { CameraRig } from './core/camera.js';
import { Profile } from './core/save.js';
import { onProgress } from './core/assets.js';
import { Overlay } from './ui/overlay.js';
import { Apartment } from './world/apartment.js';
import { runLab } from './dev/lab.js';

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

const bar = document.querySelector('.loader-bar span');
onProgress((p) => { bar.style.width = `${Math.round(p * 100)}%`; });

async function boot() {
  await Promise.all([audio.init(), profile.load(), document.fonts.ready]);
  const apt = game.apartment = new Apartment(engine, audio, input);
  await apt.load();
  engine.setScene(apt.scene, engine.camera);
  const st = apt.stations[params.get('station') || 'overview'];
  rig.set(st.pos, st.target, st.fov);
  engine.add((dt) => { input.update(dt); apt.update(dt); rig.update(dt); });
  // warm up and capture reflections from the real room
  rig.update(0);
  engine.composer.render(0.016);
  apt.captureEnvironment();
  engine.start();
  if (params.get('lab')) await runLab(game);
  document.getElementById('loader').classList.add('done');
  window.__ready = true;
}

boot().catch((e) => { console.error(e); document.querySelector('.loader-sub').textContent = 'Something burnt: ' + e.message; });
