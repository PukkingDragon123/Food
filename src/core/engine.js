import * as THREE from 'three';
import {
  EffectComposer, RenderPass, EffectPass, BloomEffect, ToneMappingEffect, ToneMappingMode,
  SMAAEffect, SMAAPreset, DepthOfFieldEffect,
} from 'postprocessing';
import { N8AOPostPass } from 'n8ao';
import { PainterlyEffect } from './painterly.js';

/** Renderer + post stack + main loop. Single shared engine for every scene. */
export class Engine {
  constructor(canvas) {
    const r = this.renderer = new THREE.WebGLRenderer({
      canvas, antialias: false, stencil: false, depth: true, powerPreference: 'high-performance', preserveDrawingBuffer: true,
    });
    this.quality = Math.min(window.devicePixelRatio || 1, 1.75);
    r.setPixelRatio(this.quality);
    r.shadowMap.enabled = true;
    r.shadowMap.type = THREE.PCFShadowMap;
    r.toneMapping = THREE.NoToneMapping;
    r.outputColorSpace = THREE.SRGBColorSpace;
    r.info.autoReset = true;

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(42, 1, 0.02, 80);
    this.timer = new THREE.Timer();
    this.updaters = new Set();
    this.time = 0;

    const comp = this.composer = new EffectComposer(r, { frameBufferType: THREE.HalfFloatType, multisampling: 0 });
    this.renderPass = new RenderPass(this.scene, this.camera);
    comp.addPass(this.renderPass);

    const ao = this.ao = new N8AOPostPass(this.scene, this.camera, 2, 2);
    Object.assign(ao.configuration, {
      aoRadius: 0.22, distanceFalloff: 0.35, intensity: 2.2, color: new THREE.Color(0x1a0f08),
      halfRes: true, depthAwareUpsampling: true, aoSamples: 12, denoiseSamples: 8, denoiseRadius: 10, gammaCorrection: false,
    });
    comp.addPass(ao);

    this.dof = new DepthOfFieldEffect(this.camera, { focusDistance: 1.0, focusRange: 0.6, bokehScale: 0.0, resolutionScale: 0.5 });
    this.bloom = new BloomEffect({ intensity: 0.22, luminanceThreshold: 0.86, luminanceSmoothing: 0.2, mipmapBlur: true, radius: 0.72 });
    this.tone = new ToneMappingEffect({ mode: ToneMappingMode.AGX });
    comp.addPass(new EffectPass(this.camera, this.dof, this.bloom, this.tone));

    const paper = new THREE.TextureLoader().load('/assets/ui/paper_grain.png');
    this.painterly = new PainterlyEffect(paper);
    comp.addPass(new EffectPass(this.camera, this.painterly));
    this.smaa = new SMAAEffect({ preset: SMAAPreset.HIGH });
    comp.addPass(new EffectPass(this.camera, this.smaa));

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

  start() { this.renderer.setAnimationLoop(this._loop); }

  _loop() {
    this.timer.update();
    const dt = Math.min(this.timer.getDelta(), 1 / 20);
    this.time += dt;
    for (const fn of this.updaters) fn(dt, this.time);
    if (this.camera.aspect !== this.width / this.height) { this.camera.aspect = this.width / this.height; this.camera.updateProjectionMatrix(); }
    this.composer.render(dt);
  }

  /** Focus (depth of field) in meters; bokeh 0 disables. */
  focus(dist, range = 0.5, bokeh = 2.0) {
    this.dof.cocMaterial.focusDistance = dist;
    this.dof.cocMaterial.focusRange = range;
    this.dof.bokehScale = bokeh;
    this.aoScale(dist);
  }

  /** Scale ambient occlusion to the framing: room-scale AO on close-ups smothers small food. */
  aoScale(dist) {
    const r = Math.min(0.22, Math.max(0.012, dist * 0.16));
    Object.assign(this.ao.configuration, { aoRadius: r, distanceFalloff: r * 1.6, intensity: dist < 0.5 ? 1.6 : 2.2 });
    // the brush softens room-scale shots; on close food it would smear crumbs and sugar
    if (this.painterly) this.painterly.uniforms.get('uPaint').value = dist < 0.5 ? 0.16 : dist < 1.2 ? 0.3 : 0.42;
  }

  snapshot(type = 'image/jpeg', q = 0.92) { return this.renderer.domElement.toDataURL(type, q); }
}
