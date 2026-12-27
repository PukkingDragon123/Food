import { test } from 'node:test'; import assert from 'node:assert/strict'; import * as THREE from 'three'; import { Floor, Play, mind } from '../src/three/play';
/** The helpers' games without a picture: some minutes for all eight, looked at in every step. */
test('eight helpers play for four minutes: nobody walks through furniture, jumps about or freezes', () => {
  const f = new Floor(), fx: any = { burst: (k: string, at: THREE.Vector3) => assert.ok([at.x, at.y, at.z].every(Number.isFinite), `an effect at no place: ${k}`) }, g = new Play(() => fx, ['#fff']), s = .29, him = new THREE.Vector3(-.28, 0, 1.3), L: any[] = Array.from({ length: 8 }, () => ({ pos: f.random(him, .5, 3.4), vy: 0, y: 0, fall: 0, cheer: 0, walking: false, fast: 1, act: 'stand', mind: mind(), held: false }));
  const seen = new Set<string>(), still = L.map(() => 0); let n = 0, jumps = 0, off = 0, longest = 0;
  for (let t = 0; t < 240; t += 1 / 30) {
    if (++n % 2700 === 0) g.toss(f.random(him, .5, 2), him, s); if (n % 1000 === 0) L[(n / 1000) % 8].fall = 2.2; const was = L.map((b) => b.pos.clone()); g.step(L, 1 / 30, s, him, t > 180);
    L.forEach((b, i) => { b.vy -= .3; b.y = Math.max(0, b.y + b.vy / 30); if (!b.y) b.vy = 0; if (b.fall > 0) b.fall -= 1 / 30; const d = b.pos.distanceTo(was[i]); assert.ok([b.pos.x, b.pos.y, b.pos.z].every(Number.isFinite), `${b.mind.k}: nowhere`); if (d > .16) jumps++; if (!b.mind.leap && b.pos.y < .1 && !f.free(b.pos.x, b.pos.z)) off++; seen.add(b.mind.k); still[i] = d < 1e-4 ? still[i] + 1 / 30 : 0; longest = Math.max(longest, still[i]); });
  }
  console.log('games seen', [...seen].join(), 'longest rest', longest.toFixed(0)); assert.ok(seen.size >= 7, [...seen].join()); assert.equal(jumps, 0, 'jumps'); assert.ok(off < n * 8 * .01, `${off} steps inside furniture`); assert.ok(longest < 90, `still for ${longest.toFixed(0)} s`);
});
