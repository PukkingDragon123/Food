import * as THREE from 'three';
import { DoughVolume, DOUGH_COLORS } from '../food/dough.js';
import { B } from '../core/assets.js';

/** Dev lab: builds a bear cookie through the real op pipeline for visual QA. ?lab=cookie&stage=raw|baked|bitten */
export async function runLab(game) {
  const { apartment: apt, rig, engine } = game;
  const stage = game.params.get('stage') || 'baked';
  const table = B(1.6, 1.25, 0.72);
  const sheet = new DoughVolume([110, 26, 110], 0.0016);
  sheet.group.position.set(table.x - 0.0875, table.y + 0.0002, table.z - 0.0875);
  apt.scene.add(sheet.group);
  const c = [0.0872, 0, 0.0872];
  await sheet.create([{ op: 'ball', c: [c[0], 0.03, c[2]], r: [0.042, 0.032, 0.04], color: DOUGH_COLORS.butter, lump: 0.0025, k: 0, flatBottom: 0.0008 }]);
  for (let i = 0; i < 9; i++) await sheet.ops([{ op: 'press', c, r: 0.05, amt: 0.17, floor: 0 }], { nomesh: true });
  await sheet.ops([{ op: 'flour', c: [c[0], 0.006, c[2]], r: 0.09, amt: 0.6 }]);
  if (stage === 'sheet') { rig.set(B(1.6, 1.0, 0.98), table, 34); return; }
  const id = DoughVolume.reserveId();
  const res = await sheet.ops([{ op: 'cut', shape: 'bear', c: [c[0], c[2]], rot: 0, scale: 1.1, newId: id, dims: [96, 30, 96], h: 0.0009 }]);
  const ck = DoughVolume.adopt(id, [96, 30, 96], 0.0009, sheet.wi);
  const o = res.results[0].origin;
  ck.group.position.copy(sheet.group.position).add(new THREE.Vector3(o[0] + 0.07, o[1], o[2] - 0.01));
  apt.scene.add(ck.group);
  await ck.remesh();
  sheet.group.position.x -= 0.03; sheet.group.position.z -= 0.06;
  // local cookie coords: center
  const m = (96 - 1) * 0.0009 / 2;
  const top = 0.0085;
  const ops = [
    { op: 'ball', c: [m - 0.024, top - 0.0006, m - 0.024], r: [0.0085, 0.0026, 0.0078], color: DOUGH_COLORS.cocoa, k: 0.0012, lump: 0.0004 },
    { op: 'ball', c: [m + 0.024, top - 0.0006, m - 0.024], r: [0.0085, 0.0026, 0.0078], color: DOUGH_COLORS.cocoa, k: 0.0012, lump: 0.0004 },
    { op: 'ball', c: [m, top - 0.0015, m + 0.008], r: [0.011, 0.0035, 0.008], color: [246, 232, 205], k: 0.002, lump: 0.0003 },
    { op: 'ball', c: [m - 0.011, top, m - 0.002], r: [0.0024, 0.0016, 0.0024], color: [40, 22, 14], paint: [38, 20, 12, 255], mat: 1, k: 0.0006, lump: 0 },
    { op: 'ball', c: [m + 0.011, top, m - 0.002], r: [0.0024, 0.0016, 0.0024], color: [40, 22, 14], paint: [38, 20, 12, 255], mat: 1, k: 0.0006, lump: 0 },
    { op: 'ball', c: [m, top + 0.0014, m + 0.005], r: [0.0026, 0.0018, 0.002], color: [40, 22, 14], paint: [38, 20, 12, 255], mat: 1, k: 0.0006, lump: 0 },
    { op: 'paintBrush', c: [m - 0.019, top, m + 0.006], r: 0.006, paint: [235, 140, 135, 200], strength: 0.6, mat: 3 },
    { op: 'paintBrush', c: [m + 0.019, top, m + 0.006], r: 0.006, paint: [235, 140, 135, 200], strength: 0.6, mat: 3 },
  ];
  await ck.ops(ops);
  const u = ck.material.userData.uniforms;
  if (stage !== 'raw') {
    await ck.ops([{ op: 'prepBake' }]);
    u.uBake.value = 0.82; u.uDone.value = 1;
    await ck.ops([{ op: 'finishBake', amount: 0.82, spread: 0.05, sink: 0.06 }]);
  }
  if (stage === 'bitten') {
    await ck.ops([{ op: 'bite', c: [m + 0.03, 0.006, m + 0.02], dir: [0, 0, 1], r: 0.016 }]);
  }
  const wc = ck.toWorld(new THREE.Vector3(m, 0.004, m));
  const camPos = wc.clone().add(new THREE.Vector3(0.0, 0.11, 0.13));
  rig.set(camPos, wc, 30);
  rig.parallax = 0;
  engine.focus(camPos.distanceTo(wc), 0.08, 1.2);
  game.lab = { sheet, ck };
}
