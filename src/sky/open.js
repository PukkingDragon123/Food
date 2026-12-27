import { CookieRow } from '../ui/row.js';
import * as THREE from 'three';
import { Heaven } from './heaven.js';
import { SKILLS, stateOf } from './skills.js';
import { url } from '../ui/icons.js';

const wait = (ms) => new Promise((r) => setTimeout(r, ms));

/** Float up to the skill sky and back. The kitchen keeps exactly where it was. */
export async function openSky(game, kit) {
  if (game.sky) return; const { engine, input, audio, overlay: ov, rig, profile } = game, ui = document.getElementById('ui'), veil = document.getElementById('veil'), cursor = document.getElementById('cursor');
  const drift = async (on, s) => { veil.style.setProperty('--veil', s + 's'); veil.classList.toggle('on', on); await wait(s * 1000); };
  veil.classList.add('sky'); audio.play('furin', { vol: 0.4 }); input.enabled = false; await drift(true, 0.7);
  const back = { scene: engine.scene, camera: engine.camera, world: game.world, title: document.getElementById('menu') };
  let sky; try { sky = game.sky = await new Heaven(game, kit).build(); } catch (e) { console.error(e); await drift(false, 0.5); veil.classList.remove('sky'); input.enabled = true; return; }
  document.getElementById('world-ui').style.visibility = document.getElementById('hud').style.visibility = 'hidden'; if (back.title) back.title.style.visibility = 'hidden';
  engine.setScene(sky.scene, sky.cam); engine.resize(); game.world = sky; engine.focus(17, 6, 0.5);
  const music = audio.loop('piano', { variant: 1, vol: 0.4, bus: 'music', fadeIn: 2 }), wind = audio.loop('birds', { vol: 0.07, lowpass: 3000 });
  const el = document.createElement('div'); el.className = 'sky'; el.style.pointerEvents = 'auto'; ui.appendChild(el);
  el.innerHTML = `<div class="head plate">Skill sky<small>Drag to float · pop the golden bubbles</small></div><button class="backbtn" aria-label="Back"></button><div class="info plate off"><div></div></div>` + SKILLS.map(() => '<div class="tag"></div>').join('');
  const tags = [...el.querySelectorAll('.tag')], info = el.querySelector('.info'), fx = document.createElement('div'); el.appendChild(fx);
  const label = () => sky.nodes.forEach((n, i) => { tags[i].innerHTML = (n.state === 'done' ? `<img src="${url('star')}" alt="">` : '') + (n.state === 'ready' ? `<img src="${url('heart')}" alt="">Pop me!` : n.k.name); tags[i].classList.toggle('dim', n.state === 'locked'); }); label();
  const show = (n) => {
    info.classList.toggle('off', !n); if (!n) return; const [a, b] = n.k.need(profile.data), par = SKILLS.find((s) => s.id === n.k.parent);
    info.firstElementChild.innerHTML = `<h3>${n.k.name}<small>${n.k.jp}</small></h3><p>${n.state === 'locked' ? `Pop “${par.name}” first.` : n.k.line}${n.k.perk ? `<br>${n.k.perk}.` : ''}</p><div class="row"><div class="bar"></div>${a} / ${b}<span style="color:var(--berry)">${n.state === 'done' ? 'Popped' : '+' + n.k.yen + ' yen'}</span></div>`; new CookieRow(info.querySelector('.bar'), 6).set(Math.min(1, a / b));
  };
  const tick = engine.add(() => { sky.nodes.forEach((n, i) => { const p = ov.project(new THREE.Vector3(n.root.position.x, n.root.position.y - 1.42 * n.root.scale.x, 0), sky.cam); tags[i].style.transform = `translate(${p.x}px, ${p.y}px) translate(-50%, 0)`; tags[i].style.opacity = Math.max(0, Math.min(1, (p.y - 118 * ov.k) / 40)) * (n.state === 'locked' ? 0.75 : 1); }); });
  let drag = null, moved = 0; const clampW = () => { sky.want.x = THREE.MathUtils.clamp(sky.want.x, -8, 8); sky.want.y = THREE.MathUtils.clamp(sky.want.y, 0.5, 11.6); };
  const hover = (n) => { if (sky.hot === n) return; sky.hot = n; cursor.classList.toggle('hover', !!n); show(n); if (n) audio.play('ceramic_clink', { vol: 0.08, rate: 1.7 }); };
  el.onpointermove = (e) => {
    cursor.style.transform = `translate(${e.clientX}px, ${e.clientY}px)`; sky.ptr = { x: e.clientX / innerWidth - 0.5, y: 0.5 - e.clientY / innerHeight };
    if (drag) { const k = sky.zoom * 0.65 / innerHeight; sky.want.x -= (e.clientX - drag.x) * k; sky.want.y += (e.clientY - drag.y) * k; moved += Math.abs(e.clientX - drag.x) + Math.abs(e.clientY - drag.y); drag = { x: e.clientX, y: e.clientY }; clampW(); } else hover(e.target.closest('button') ? null : sky.pick(e.clientX, e.clientY));
  };
  el.onpointerdown = (e) => { if (e.target.closest('button')) return; drag = { x: e.clientX, y: e.clientY }; moved = 0; cursor.classList.add('grab'); };
  el.onwheel = (e) => { sky.zoomT = THREE.MathUtils.clamp(sky.zoomT + Math.sign(e.deltaY) * 1.6, 9, 24); };
  const claim = async (n) => {
    const d = profile.data; d.unlocked['sky_' + n.k.id] = true; d.yen += n.k.yen; const p = ov.project(n.root.position, sky.cam); sky.pop(n); audio.play('furin', { vol: 0.35, rate: 1.4 }); audio.play('coin', { vol: 0.5 });
    ov.burst(p.x, p.y, 'star', 14, 190, fx); ov.word('unlock', p.x, p.y - 150, 84, fx); await profile.store(); sky.refresh(); label(); show(n); game.skyNews?.();
  };
  const up = (e) => { if (!drag) return; drag = null; cursor.classList.remove('grab'); if (moved > 8) return; const n = sky.pick(e.clientX, e.clientY); if (!n) return; if (n.state === 'ready') claim(n); else { n.mat.uniforms.uWob.value = 0.08; audio.play('wood_tap', { vol: 0.12, rate: 2 }); hover(n); } };
  addEventListener('pointerup', up);
  drift(false, 0.9);
  await new Promise((res) => { el.querySelector('.backbtn').onclick = res; const key = (e) => { if (e.key === 'Escape') { removeEventListener('keydown', key); res(); } }; addEventListener('keydown', key); });
  audio.play('page_turn', { vol: 0.2 }); await drift(true, 0.6); tick(); removeEventListener('pointerup', up); el.remove(); music.stop(1); wind.stop(1); cursor.classList.remove('hover', 'grab');
  engine.setScene(back.scene, back.camera); engine.resize(); game.world = back.world; sky.dispose(); game.sky = null; engine.focus(rig.pos.distanceTo(rig.target), 0.6, 1);
  document.getElementById('world-ui').style.visibility = document.getElementById('hud').style.visibility = ''; if (back.title) back.title.style.visibility = '';
  input.enabled = true; ov.showYen?.(profile.data.yen); if (back.title) ov.purse.classList.add('off'); await drift(false, 0.8); veil.classList.remove('sky');
}
export { stateOf };
