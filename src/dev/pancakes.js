import * as THREE from 'three';
import { Pancake } from '../food/pancake.js';
/** Dev: a row of cakes at given stages on the griddle or the board: [[a, w, b, flipped], ...] */
export function row(game, list, at, gap = 0.08, cols = 4) {
  const g = new THREE.Group(); g.position.copy(at); game.engine.scene.add(g);
  list.forEach(([a, w, b, f], i) => { const c = new Pancake(i * 5.1 + 2); c.a = a; c.w = w; c.b = b; c.flipped = !!f; c.size(0.036, f ? 0.0108 : 0.0046 + (0.0088 - 0.0046) * Math.min(1, w)); if (f) c.turn.rotation.x = Math.PI; c.look(); c.holder.position.set((i % cols - (cols - 1) / 2) * gap, 0, Math.floor(i / cols) * gap); g.add(c.holder); });
  return g;
}
