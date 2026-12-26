import * as THREE from 'three';
import { openBlueprint } from './blueprint.js';
import { layoutOf } from './layout.js';

const wait = (ms) => new Promise((r) => setTimeout(r, ms));

/** Decorate & Customize: the floor plan, the tool shelf and the raccoon's stall, walked between until you go back.
 *  cover: is something already covering the picture (the way in from the menu)? */
export async function decorate(game, { start = 'plan', kit = game.kit } = {}) {
  if (game.decorating) return; game.decorating = true; const { engine, input, rig, overlay: ov, profile, audio } = game, veil = document.getElementById('veil'), apt = game.apartment;
  const drift = async (on, s) => { veil.style.setProperty('--veil', s + 's'); veil.classList.toggle('on', on); await wait(s * 1000); };
  const back = { scene: engine.scene, camera: engine.camera, world: game.world, p: rig.pos.clone(), t: rig.target.clone(), f: rig.fov, title: document.getElementById('menu'), steps: ov.stepsEl.classList.contains('off'), purse: ov.purse.classList.contains('off') }, atHome = back.scene === apt.scene;
  input.enabled = false; let at = start, first = true; if (back.title) back.title.style.visibility = 'hidden';
  await layoutOf(game).catch((e) => console.error(e));
  while (at !== 'back') {
    if (at === 'plan') {
      if (!(first && atHome)) { if (!veil.classList.contains('on')) await drift(true, 0.6); const st = apt.stations.overview; rig.set(st.pos, st.target, st.fov); engine.setScene(apt.scene, back.camera); game.world = apt; rig.update(0); if (!apt._envDone) { engine.composer.render(0.016); apt.captureEnvironment(); apt._envDone = true; } setTimeout(() => drift(false, 0.9), 80); }
      const r = await openBlueprint(game); if (r.next !== 'back' || !atHome) await drift(true, 0.6); else await wait(1700); r.close(); at = r.next;
    } else {
      if (!veil.classList.contains('on')) await drift(true, 0.6); const { openShelf } = await import('./shelf.js'), { openStall } = await import('./stall.js');
      try { at = await (at === 'shelf' ? openShelf : openStall)(game, kit, drift); } catch (e) { console.error('decor set', e); at = 'back'; } finally { engine.behindVeil = false; } await drift(true, 0.6);
    }
    first = false;
  }
  if (engine.scene !== back.scene || !atHome) { engine.setScene(back.scene, back.camera); game.world = back.world; }
  if (!atHome || start !== 'plan' || !first) { if (!atHome) rig.set(back.p, back.t, back.f); }
  rig.update(0); engine.resize(); if (back.title) back.title.style.visibility = ''; if (!back.steps) ov.hideSteps(false); ov.purse.classList.toggle('off', back.purse); input.enabled = true; game.decorating = false; await drift(false, 0.7);
}
