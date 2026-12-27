import './shading.js';
import * as THREE from 'three';
import {
  EffectComposer, RenderPass, EffectPass, BloomEffect,
  SMAAEffect, SMAAPreset, DepthOfFieldEffect,
} from 'postprocessing';
import { N8AOPostPass } from 'n8ao';
import { PainterlyEffect } from './painterly.js';
import { FilmCurve, SunShafts } from './grade.js';
import { isAwake } from './activity.js';

/** Renderer + post stack + main loop. Single shared engine for every scene. */
export class Engine {
  constructor(canvas) {
    const r = this.renderer = new THREE.WebGLRenderer({
      canvas, antialias: false, stencil: false, depth: true, powerPreference: 'high-performance', preserveDrawingBuffer: true,
    });
    // With multisampling, a pixel on a silhouette is shaded at its centre even when the surface only covers a corner of
    // it: normals and shadow positions run on past the edge, and folds and trims light up as dotted lines. Centroid
    // varyings are read inside the covered part. Set once here, for three's shaders and ours alike.
    const gl = r.getContext(), source = gl.shaderSource.bind(gl);
    gl.shaderSource = (sh, code) => source(sh, code.replace('#define varying in', '#define varying centroid in').replace('#define varying out', '#define varying centroid out'));
    const qp = new URLSearchParams(location.search);
    this.lite = qp.has('lite');     // ?lite: functional tests on a software rasteriser (no AO/brush/AA, lazy shadows)
    // resolution scale: starts at the screen's density (capped) and adapts to the GPU at runtime
    this.maxQuality = qp.has('q') ? +qp.get('q') : this.lite ? 0.3 : qp.has('fast') ? 0.5 : Math.min(window.devicePixelRatio || 1, 1.5);
    this.pinned = qp.has('q') || qp.has('fast') || qp.has('msaa');      // tests choose their own picture
    this.quality = this.maxQuality;
    this.maxDt = +qp.get('dt') || 1 / 20;    // ?dt=0.4: let tests on a slow renderer skip through animations
    this.adaptive = !this.lite && !qp.has('fast') && !qp.has('fixed');
    this._ft = { sum: 0, n: 0, best: 1, cool: 2, ceil: this.maxQuality };
    r.setPixelRatio(this.quality);
    r.shadowMap.enabled = true;
    r.shadowMap.type = THREE.PCFShadowMap;
    r.toneMapping = THREE.NoToneMapping;
    r.outputColorSpace = THREE.SRGBColorSpace;
    r.info.autoReset = true;

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(42, 1, 0.02, 80);
    this.timer = new THREE.Timer();
    this.updaters = new Set(); this.late = new Set();          // late: runs when everything else has moved (hands, for one)
    this.held = qp.has('hold');      // ?hold: the clock only moves when a test steps it
    this.time = 0;

    const comp = this.composer = new EffectComposer(r, { frameBufferType: THREE.HalfFloatType, multisampling: this.lite ? 0 : qp.has('msaa') ? +qp.get('msaa') : 4 });     // hairline edges (trims, wires, grout) need real samples, SMAA cannot rebuild what was never drawn
    this.renderPass = new RenderPass(this.scene, this.camera);
    comp.addPass(this.renderPass);

    const ao = this.ao = new N8AOPostPass(this.scene, this.camera, 2, 2);
    Object.assign(ao.configuration, {
      aoRadius: 0.22, distanceFalloff: 0.35, intensity: 2.2, color: new THREE.Color(0x3a1f1c),   // creases go plum-brown, never black
      halfRes: true, depthAwareUpsampling: true, aoSamples: 12, denoiseSamples: 8, denoiseRadius: 10, gammaCorrection: false,
    });
    if (!this.lite) comp.addPass(ao);

    this.dof = new DepthOfFieldEffect(this.camera, { focusDistance: 1.0, focusRange: 0.6, bokehScale: 0.0, resolutionScale: 0.75 });
    this.bloom = new BloomEffect({ intensity: 0.24, luminanceThreshold: 1.2, luminanceSmoothing: 0.5, mipmapBlur: true, radius: 0.62 });   // windows and sunlit edges breathe; nothing in shade ever blurs
    this.shafts = new SunShafts(this.camera);
    this.tone = new FilmCurve();
    comp.addPass(this.lite ? new EffectPass(this.camera, this.tone) : new EffectPass(this.camera, this.shafts, this.dof, this.bloom, this.tone));

    const paper = new THREE.TextureLoader().load('/assets/ui/paper_grain.png');
    this.painterly = new PainterlyEffect(paper);
    this.smaa = new SMAAEffect({ preset: SMAAPreset.HIGH });
    if (!this.lite) {
      // anti-alias first, then grade + sharpen: grain and the sharpening stay crisp instead of being smeared by SMAA
      comp.addPass(new EffectPass(this.camera, this.smaa));
      comp.addPass(new EffectPass(this.camera, this.painterly));
    }
    r.shadowMap.autoUpdate = false;     // see activity.js: shadows re-render while things move
    r.transmissionResolutionScale = 0.5;   // glass (bottles, fridge shelves, rainy windows) refracts a half-size copy of the scene: half the cost, same look
    this._frame = 0;

    this.resize();
    window.addEventListener('resize', () => this.resize());
    this._loop = this._loop.bind(this);
  }

  setScene(scene, camera = this.camera) {
    this.scene = scene;
    this.camera = camera;
    this.renderPass.mainScene = scene;
    this.renderPass.mainCamera = camera;
    this.ao.scene = scene;
    this.ao.camera = camera;
    this.shafts.camera = camera;
    this.shafts.set(...(scene.userData.shafts || [[], 0]));
    this.bloom.intensity = scene.userData.bloom ?? 0.24;
    if (this.ao.configuration) this.ao.configuration.screenSpaceRadius = false;
  }

  resize() {
    const w = window.innerWidth, h = window.innerHeight;
    this.renderer.setSize(w, h, false);
    this.composer.setSize(w, h);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    const pr = this.renderer.getPixelRatio();
    this.painterly.setSize(w * pr, h * pr);
    this.width = w; this.height = h;
  }

  add(fn) { this.updaters.add(fn); return () => this.updaters.delete(fn); }

  start() { this.started = true; if (!this.held) this.renderer.setAnimationLoop(this._loop); }

  /** Tests and photographs: stop the clock, then step it by hand. */
  hold(on) { this.held = on; this.renderer.setAnimationLoop(on || !this.started ? null : this._loop); }
  /** One thing that breaks must not stop the room: it is reported, and after a few tries it is let go. */
  _each(set, dt) {
    for (const fn of set) try { fn(dt, this.time); } catch (e) { const n = (this._bad ||= new WeakMap()).get(fn) || 0; this._bad.set(fn, n + 1); if (n < 1) console.error('frame', e); if (n >= 4) set.delete(fn); }
  }

  step(dt = 1 / 60, draw = true) {
    this.time += dt;
    this._each(this.updaters, dt); this._each(this.late, dt);
    if (!draw) return;
    this.renderer.shadowMap.needsUpdate = true;
    this.composer.render(dt);
  }

  _loop() {
    this.timer.update();
    const raw = this.timer.getDelta();
    const dt = Math.min(raw, this.maxDt);
    this.time += dt;
    this._each(this.updaters, dt); this._each(this.late, dt);
    if (this.camera.aspect !== this.width / this.height) { this.camera.aspect = this.width / this.height; this.camera.updateProjectionMatrix(); }
    if (isAwake() || this._frame % (this.adaptive ? 3 : 24) === 0) this.renderer.shadowMap.needsUpdate = true;
    this._frame++;
    if (this.behindVeil) return;                 // nobody can see it: let the next place load instead
    this.composer.render(dt);
    if (this.adaptive) this._adapt(this.timer.getDelta() || 0, raw);
  }

  /**
   * Adaptive resolution: hold ~60 fps (or the display's rate if slower is impossible) by scaling the
   * render resolution between 55% and the screen density. Steps are rare and small so they never pulse.
   */
  _adapt(_, raw) {
    const f = this._ft;
    if (!(raw > 0) || raw > 0.25) return;                      // tab switches and loading stalls
    f.best = Math.min(f.best * 1.0005 + 1e-5, raw);              // ~ the display's frame interval
    f.sum += raw; f.n++;
    f.cool -= raw;
    if (f.cool > 0 || f.n < 45) return;
    const avg = f.sum / f.n;
    f.sum = 0; f.n = 0;
    const target = Math.max(f.best, 1 / 60) * 1.12;
    let q = this.quality;
    // too slow: fewer edge samples first (4, 2, none), then fewer pixels; sharpness is the last thing to go
    if (avg > target * 1.08 && this.composer.multisampling > 0) { this.composer.multisampling = this.composer.multisampling > 2 ? 2 : 0; f.cool = 2.5; return; }
    if (avg > target * 1.08) { q = Math.max(Math.min(0.8, this.maxQuality), q * Math.max(0.85, Math.sqrt(target / avg))); f.ceil = Math.min(f.ceil, this.quality); }
    else if (avg < target * 0.92 && q < f.ceil) q = Math.min(f.ceil, q * 1.06);
    else if (avg < target * 0.92 && q < this.maxQuality) { f.ceil = Math.min(this.maxQuality, f.ceil + 0.05); return; }
    if (Math.abs(q - this.quality) < 0.02) return;
    this.quality = q;
    this.renderer.setPixelRatio(q);
    this.resize();
    f.cool = 2.5;
  }

  /** Focus (depth of field) in meters; bokeh 0 disables. */
  focus(dist, range = 0.5, bokeh = 2.0) {
    // kept subtle: a hint of depth on close-ups, never a smeared background
    this.dof.cocMaterial.focusDistance = dist;
    this.dof.cocMaterial.focusRange = range * 1.8;
    this.dof.bokehScale = Math.min(1.1, bokeh * 0.45);
    this.aoScale(dist);
  }

  /** Scale ambient occlusion to the framing: room-scale AO on close-ups smothers small food. */
  aoScale(dist) {
    const r = Math.min(0.22, Math.max(0.012, dist * 0.16));
    Object.assign(this.ao.configuration, { aoRadius: r, distanceFalloff: r * 1.6, intensity: dist < 0.5 ? 2.6 : 2.2 });
  }

  snapshot(type = 'image/jpeg', q = 0.92) { return this.renderer.domElement.toDataURL(type, q); }
}
