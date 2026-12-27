import * as THREE from 'three';
import { B } from '../core/assets.js';
import { Tanuki } from './tanuki.js';

/** Daifuku, who owns the building and most of the cake in it. He sits at the low table. */
export const SEAT = B(4.46, 1.62, 0.055);
export class Landlord {
  constructor(game) { this.game = game; this.gaze = null; }
  async load() {
    const { game } = this, him = this.him = await new Tanuki(game.engine).load(); him.root.scale.setScalar(0.70); him.root.position.copy(SEAT); him.root.rotation.y = Math.PI / 2;
    him.onChew = (k) => { const v = this.near(); if (v > 0.02) game.audio.play(k ? 'cookie_bite' : 'crumbs', { vol: v * (k ? 0.2 : 0.05), rate: k ? 0.86 : 0.8 + Math.random() * 0.2 }); };
    game.apartment.scene.add(him.root); this.off = game.engine.add((dt) => this.update(dt)); return this;
  }
  near() { const d = this.game.engine.camera.position.distanceTo(this.him.root.position); return THREE.MathUtils.clamp(1.5 - d / 2.6, 0, 1); }
  /** his nose, his mouth, the top of his head */
  at(x, y, z) { return this.him.root.localToWorld(new THREE.Vector3(x, y, z)); }
  say(text, o) { const { him, game } = this; him.speak(Math.min(3.4, 0.5 + text.length * 0.052)); game.audio.play('squeak', { vol: 0.07, rate: 0.5 + Math.random() * 0.08 }); return game.overlay.say(text, o); }
  update(dt) {
    const { him, game: { engine: { camera } } } = this, far = camera.position.distanceTo(him.root.position); if (far > 7) return; him.look.copy(this.gaze?.() || camera.position); him.update(dt);
  }
  laugh(s = 2) { this.him.laugh(s); for (let i = 0; i < s * 3; i++) setTimeout(() => this.game.audio.play('squeak', { vol: 0.09, rate: 0.40 + (i % 2) * 0.05 }), i * 330); }
  dispose() { this.off?.(); this.him.dispose(); this.him.root.removeFromParent(); }
}
