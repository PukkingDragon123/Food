import * as THREE from 'three';
import { SkillDial } from '../ui/qte.js';
import { B } from '../core/assets.js';
import { TABLE_Y, yaw } from './kitchen.js';
import { tween, wait, arc, ease } from './motion.js';
import { puffRise, puffFinish } from './puff.js';
import { tartFinish } from './tart.js';
import { honeyRise, honeyFinish } from './honey.js';
import { fault, mood, verdict } from './fails.js';

/** Browning for a bake of `min` minutes at 170°C: 12 is golden, 8 pale, 16 dark. */
export const bakeAmount = (min) => Math.min(2.1, 0.82 * Math.pow(Math.max(0, min) / 12, 1.15));

/** Apply a bake to every cookie (dev skip path, or the end of the time-lapse). */
export async function bakeCookies(s, minutes, instant = false) {
  const amt = bakeAmount(minutes), cs = s.state.cookies;
  await Promise.all(cs.map((c) => c.vol.ops([{ op: 'prepBake' }], { nomesh: true })));
  if (instant) {
    for (const c of cs) { const u = c.vol.material.userData.uniforms; u.uBake.value = amt; u.uDone.value = Math.min(1, minutes / 11); }
    s.almonds?.setToast(Math.min(1, amt / 1.1));
    const spread = (s.recipe === 'hedgehog' ? 0.03 : 0.05) * Math.min(1, minutes / 10);
    await Promise.all(cs.map((c) => c.vol.ops([{ op: 'finishBake', amount: amt, spread, sink: 0.06 }])));
    for (const c of cs) s.almonds?.follow(c, spread, 0.06);
  }
  s.state.bake = { minutes, amount: amt };
}

/** While the oven works, the scraps get cleared for plating; bowl, scale and board stay where the work is. */
function tidyTable(s) {
  const k = s.k;
  const put = (name, x, y, z, deg) => { const o = k.p[name]; if (!o) return; k.scene.attach(o); o.position.copy(B(x, y, z)); o.quaternion.copy(yaw(deg)); };
  if (s.sheetPivot) { s.sheet.dispose(); s.sheetPivot.removeFromParent(); s.sheetPivot = null; s.sheet = null; }
  if (s.state.face) { s.state.face.vol.dispose(); s.state.face.pivot.removeFromParent(); s.state.face = null; }
  put('Skewer', 1.42, 3.10, 0.89, 10);
  put('ChocoChips', 1.12, 1.36, TABLE_Y, 3);
  put('Strawberry', 1.27, 1.40, TABLE_Y, 6);
}

function ovenBits(apt) {
  if (apt._ovenBits) return apt._ovenBits;
  const bits = { lamp: null, glass: apt.ovenGlass };
  apt.scene.traverse((o) => { if (o.isMesh && o.material?.name === 'OvenLamp') bits.lamp = o.material; });
  if (bits.lamp) bits.lamp.emissive = new THREE.Color(1, 0.3, 0.1);
  return (apt._ovenBits = bits);
}

/** Cookies set in whatever shape their dough deserves: greasy ones run, dry ones tear. */
/** butter cookies stay pale gold on top with a browned edge */
const goldOf = (s) => { if (s.base === 'bear') for (const c of s.state.cookies) c.vol.material.userData.uniforms.uToast.value = 0.7; };
function finishCookie(s, c, amt, eq) {
  goldOf(s);
  const m = mood(s), sp = ((s.recipe === 'hedgehog' ? 0.03 : 0.05) + Math.max(0, -m) * 0.2) * Math.min(1, eq / 10), crack = Math.max(Math.max(0, m), Math.max(0, amt - 1.45) * 0.8);
  const ops = [{ op: 'finishBake', amount: amt, spread: sp, sink: 0.06 + Math.max(0, -m) * 0.5 }];
  if (crack > 0.08) ops.push({ op: 'crackle', amt: Math.min(1, 0.35 + crack * 0.65), seed: (Math.random() * 90) | 0 });
  return c.vol.ops(ops).then(() => s.almonds?.follow(c, sp, 0.06));
}

export async function phaseBake(s) {
  const apt = s.game.apartment, k = s.k, tray = k.p.Tray, N = apt.nodes;
  const bits = ovenBits(apt);
  const puff = s.recipe === 'puff', tart = s.base === 'tart', honey = s.recipe === 'honey' || !!s.state.loaf, rise = s.state.loaf?.rise || honeyRise, risen = s.state.loaf?.risen || honeyFinish;
  if (puff) s.say('Toaster oven, one-ninety. And do NOT open the door.', 'トースターで190度。扉はあけないで');
  else if (tart) s.say('One-eighty. Golden all over, no pale corners.', '180度。すみまできつね色に');
  else if (honey) s.say('One-seventy. They will climb right over the rim.', '170度。ふちからもりあがるよ');
  else s.say('Into the toaster oven. One-seventy.', 'トースターへ。170度');
  await s.station('oven', { duration: 1.7 });
  // door
  const door = N.Oven_Door;
  const handle = () => door.localToWorld(new THREE.Vector3(0, 0.18, 0.03));
  let h = s.hint('open the door', '扉をあける', handle, { offset: [-150, -40] });
  const g = s.ov.gesture('drag-down', { anchor: handle, size: 34 });
  // the door comes down with your hand; let go past the middle and it falls open by itself (a click does it too)
  await new Promise((res) => {
    let y0 = 0; const H = apt.hinges.Oven_Door, by = () => (s.input.px.y - y0) / (innerHeight * 0.24);
    const off = k.clickable(door, { label: 'oven door', jp: 'トースターの扉', lift: 0, onDown: () => { y0 = s.input.px.y; }, onDrag: () => H.set(H.max * THREE.MathUtils.clamp(by(), 0, 1)), onUp: () => { if (by() > 0.3 || Math.abs(by()) < 0.04) { off(); res(); } else H.set(0); } });
  });
  h.remove(); g.remove();
  apt.hinges.Oven_Door.toggle(true);
  await wait(0.5);
  // tray: lift off the table, in front of the oven, slide onto the rack
  const slot = N.Oven_TraySlot.getWorldPosition(new THREE.Vector3());
  const front = slot.clone().add(new THREE.Vector3(0, 0.025, 0.3));
  await arc(tray, { pos: front, quat: yaw(0) }, { dur: 1.2, height: 0.16, squash: 0 });
  s.audio.play('tray', { vol: 0.35, rate: 1.1 });
  await tween(0.6, (e) => tray.position.lerpVectors(front, slot.clone().add(new THREE.Vector3(0, -0.0012, 0)), e), ease.inOut);
  s.audio.play('tray', { vol: 0.5, rate: 0.9 });
  k.scene.attach(tray);
  await wait(0.25);
  apt.hinges.Oven_Door.toggle(false);
  await wait(0.45);
  await s.station('ovenClose', { duration: 1.0 });
  // temperature: she sets it, the dial clicks round
  const temp = N.Oven_DialTemp, timer = N.Oven_DialTime;
  const tTarget = -(((puff ? 190 : tart ? 180 : 170) - 80) / (250 - 80)) * (Math.PI * 1.5);
  await tween(0.7, (e) => { temp.rotation.z = tTarget * e; }, ease.out);
  for (let i = 0; i < 4; i++) s.audio.play('knob', { vol: 0.25, rate: 1.2, delay: i * 0.1 });
  // timer: wind it by dragging around the knob; one minute per tick, 15 at most
  if (puff) s.say('Twenty-five minutes. Wind the timer all the way.', 'タイマーを25分に');
  else if (honey) s.say('Twenty minutes. Small cakes, quick oven.', 'タイマーを20分に');
  else s.say('Twelve minutes. Wind the timer.', 'タイマーを12分に');
  const tc = () => timer.getWorldPosition(new THREE.Vector3());
  h = s.hint('drag the timer round', 'タイマーを回す', tc, { offset: [26, -40] });
  const g2 = s.ov.gesture('circle', { anchor: tc, size: 26 });
  const MAXA = (300 * Math.PI) / 180, PER = MAXA / (puff || honey ? 42 : 26);
  let ang = 0, minutes = 0; const eq = (m) => (puff ? m * 12 / 25 : honey ? m * 12 / 20 : m), look = puff ? 'puff' : tart ? 'tart' : honey ? 'cake' : s.recipe === 'hedgehog' ? 'hog' : 'bear';
  const tone = (b) => { const X = [0, 0.78, 1.28, 1.95]; let i = 0; while (i < 2 && b > X[i + 1]) i++; return Math.min(1, (i + (b - X[i]) / (X[i + 1] - X[i])) / 3); };
  // the dial shows the colour the timer will give; then the colour they really have
  const dial = new SkillDial(s.ov, s.game.engine, { anchor: () => door.getWorldPosition(new THREE.Vector3()), side: -1, gap: 420, frames: [0, 1, 2, 3].map((i) => `bake_${look}_${i}`), max: 2.1, zones: [['good', 0.55, 1.30], ['best', 0.74, 1.04], ['bad', 1.45, 2.1]] });
  const screenAngle = () => {
    const c = s.ov.project(tc());
    return Math.atan2(s.input.px.y - c.y, s.input.px.x - c.x);
  };
  minutes = await new Promise((res) => {
    let a0 = null, ang0 = 0;
    const off = k.clickable(timer, {
      label: 'timer', jp: 'タイマー', lift: 0,
      onDown: () => { a0 = screenAngle(); ang0 = ang; g2.remove(); },
      onDrag: () => {
        if (a0 == null) return;
        let d = screenAngle() - a0;
        if (d > Math.PI) d -= Math.PI * 2; if (d < -Math.PI) d += Math.PI * 2;
        const na = THREE.MathUtils.clamp(ang0 + d, 0, MAXA);
        const m0 = Math.round(ang / PER), m1 = Math.round(na / PER);
        if (m1 !== m0) s.audio.play('knob', { vol: 0.3, rate: 1 + m1 * 0.015 });
        ang = na; timer.rotation.z = -ang;
        h.el.innerHTML = `${m1} min<small>${m1}分</small>`; const b = bakeAmount(eq(m1)); dial.set(b, tone(b), `${m1} min`);
      },
      onUp: () => {
        a0 = null;
        const m = Math.round(ang / PER);
        if (m >= (puff ? 18 : honey ? 14 : tart ? 8 : 4)) { off(); res(m); }
        else if (m > 0) s.say(puff ? 'Longer. Choux needs time to set, or it collapses.' : 'Longer. Cookies are not toast.', puff ? 'もっと長く。しぼんじゃう' : 'もっと長く。トーストじゃないんだから');
      },
    });
  });
  h.remove(); g2.remove();
  const eqMin = puff ? minutes * 12 / 25 : honey ? minutes * 12 / 20 : minutes;     // choux bakes hotter and longer: browning on the cookie scale
  if (eqMin < 10) s.say('Pale and soft it is.', '白っぽめ、やわらかめね');
  else if (eqMin > 13) s.say('Dark and toasty. Brave.', 'こんがり濃いめ。勇気あるね');
  // bake: elements glow, the timer winds back down, the cookies brown and spread (choux: rise, then go hollow)
  const amt = bakeAmount(eqMin);
  await Promise.all(s.state.cookies.map((c) => c.vol.ops([{ op: 'prepBake' }], { nomesh: true })));
  goldOf(s);
  const hum = s.audio.loop('oven_hum', { vol: 0.35, bus: 'sfx' });
  const tick = s.audio.loop('timer_tick', { vol: 0.22, bus: 'sfx' });
  if (bits.lamp) bits.lamp.emissiveIntensity = 2.5;
  tidyTable(s); s.loose.tidy();
  dial.set(0, 0);
  const dur = 4 + eqMin * 0.55 + (puff ? 3 : honey ? 2 : 0);
  let spread = false, sniffed = false, smoked = false, rises = 0, risePend = false, at = 0;
  // the door is yours the whole time. Whether you should is another matter
  const doorOff = s.k.clickable(door, { label: 'take them out now', jp: '今すぐ出す', lift: 0, onClick: () => { if (at > 0.12) baking.stop(); } });
  const vent = () => door.localToWorld(new THREE.Vector3((Math.random() - 0.5) * 0.24, 0.2, 0.02));
  const baking = tween(dur, (e, t) => {
    const heat = Math.min(1, t * 6) * (t > 0.97 ? (1 - t) / 0.03 : 1);
    if (apt.ovenElement) apt.ovenElement.emissiveIntensity = 2.2 * heat * (0.92 + Math.sin(t * 90) * 0.04);
    apt.ovenHeat = heat;
    timer.rotation.z = -ang * (1 - t);
    at = t;
    const b = amt * Math.pow(t, 1.2);
    dial.set(b, tone(b), `${Math.max(0, Math.ceil(minutes * (1 - t)))} min`);
    if (heat > 0.8 && Math.random() < 0.05) s.game.puffs.spawn('steam', vent(), 1, 0.02, { scale: 1.6, a: 0.6 });
    if (b > 1.3) {
      if (Math.random() < 0.12 + (b - 1.3) * 0.8) s.game.puffs.spawn('smoke', vent(), 1, 0.03, { a: Math.min(1, (b - 1.2) * 1.6) });
      if (!smoked) { smoked = true; s.say('Smoke. That is smoke. Door. DOOR.', 'けむり！ 扉！ 扉あけて！'); }
    }
    for (const c of s.state.cookies) { const u = c.vol.material.userData.uniforms; u.uBake.value = b; u.uDone.value = Math.min(1, (eqMin / 11) * t); }
    if (puff && !risePend && rises < 4 && t > 0.12 + rises * 0.13) { risePend = true; puffRise(s, rises++).then(() => { risePend = false; }); }
    s.almonds?.setToast(Math.min(1, b / 1.1));
    if (puff && !spread && t > 0.8 && rises >= 4 && !risePend) { spread = true; puffFinish(s, amt); }
    if (tart && !spread && t > 0.5) { spread = true; tartFinish(s, amt); }
    if (honey && !risePend && rises < 4 && t > 0.1 + rises * 0.15) { risePend = true; rise(s, rises++).then(() => { risePend = false; }); }
    if (honey && !spread && t > 0.82 && rises >= 4 && !risePend) { spread = true; risen(s, amt); }
    if (!puff && !tart && !honey && !spread && t > 0.5) {
      spread = true;
      for (const c of s.state.cookies) finishCookie(s, c, amt, eqMin);
    }
    if (!sniffed && t > 0.62) { sniffed = true; s.audio.play('sniff', { vol: 0.4 }); s.say(puff ? 'They are standing up. Look. LOOK.' : honey ? 'Honey and butter. I am not crying.' : 'Butter smell. Finally.', puff ? 'ふくらんできた。見て、見て' : honey ? 'はちみつとバター。泣いてない' : 'バターのにおい。やっと'); }
  }, ease.linear);
  await baking;
  doorOff();
  const early = at < 0.995, got = amt * Math.pow(at, 1.2);
  hum.stop(0.6); tick.stop(0.1);
  if (puff && !spread) { while (risePend) await wait(0.05); while (rises < 4) await puffRise(s, rises++); await puffFinish(s, amt); }
  if (honey && !spread) { while (risePend) await wait(0.05); while (rises < 4) await rise(s, rises++); await risen(s, amt); }
  if (tart && !spread) await tartFinish(s, got);
  if (!puff && !tart && !honey && !spread) await Promise.all(s.state.cookies.map((c) => finishCookie(s, c, got, eqMin * at)));
  if (puff && at < 0.86) {     // steam holds choux up until the walls have set
    fault(s, 'collapsed');
    await Promise.all(s.state.cookies.map((c, i) => c.vol.ops([{ op: 'collapse', amt: Math.min(0.68, 0.5 + (0.86 - at) * 0.4), seed: i + 2 }])));
  } else if (honey && at < 0.75) { fault(s, 'collapsed'); await s.state.cookies[0].vol.ops([{ op: 'smooth', c: [0.06, 0.03, 0.06], r: 0.2, s: 0.4 }]); }
  dial.set(got, tone(got), ''); dial.cheer(got < 0.34 ? 'soft' : got > 1.45 ? 'oops' : dial.read(got) || 'done', 92); dial.remove(1500);
  if (got < 0.34) fault(s, 'raw'); else if (got > 1.45) fault(s, 'burnt');
  if (!puff && !tart && !honey) { const m = mood(s); if (m > 0.3) fault(s, 'dry'); if (m < -0.35) fault(s, 'greasy'); }
  if (apt.ovenElement) apt.ovenElement.emissiveIntensity = 0;
  apt.ovenHeat = 0;
  if (bits.lamp) bits.lamp.emissiveIntensity = 0;
  if (!early) s.audio.play('oven_ding', { vol: 0.7 });
  s.state.bake = { minutes: Math.round(minutes * at), amount: got };
  await wait(early ? 0.1 : 0.8);
  s.station('oven', { duration: 1.1 });          // step back before the hot tray comes out
  apt.hinges.Oven_Door.toggle(true);
  s.game.puffs.spawn(got > 1.45 ? 'smoke' : 'steam', vent(), got > 1.45 ? 26 : 9, 0.2, { scale: 2.2, vel: new THREE.Vector3(0, 0.05, 0.16) });
  await wait(0.6);
  // out onto the table to cool, steam curling off
  await tween(0.55, (e) => tray.position.lerpVectors(slot, front, e), ease.inOut);
  s.audio.play('tray', { vol: 0.45 });
  const rest = B(1.98, 1.49, TABLE_Y);
  s.view(k.frame(rest.clone().add(new THREE.Vector3(0, 0.02, 0)), { back: 0.34, up: 0.34, fov: 36 }), { duration: 1.5 });
  await arc(tray, { pos: rest, quat: yaw(1) }, { dur: 1.2, height: 0.16, squash: 0.02 });
  k.scene.attach(tray);
  apt.hinges.Oven_Door.toggle(false);
  s.audio.play('tray', { vol: 0.5, rate: 0.85 });
  const steamEnd = performance.now() + 5000;
  const steam = s.game.engine.add(() => {
    if (performance.now() > steamEnd) { steam(); return; }
    if (Math.random() < 0.35) {
      const c = s.state.cookies[(Math.random() * s.state.cookies.length) | 0];
      if (c) s.game.puffs.spawn(got > 1.45 ? 'smoke' : 'steam', c.holder.getWorldPosition(new THREE.Vector3()).add(new THREE.Vector3(0, 0.012, 0)), 1, 0.03, { a: got > 1.45 ? 0.5 : 1 });
    }
  });
  const bad = verdict(s);
  await wait(0.7);
  if (bad && ['burnt', 'raw', 'collapsed', 'dry', 'greasy'].includes(bad.key)) s.say(...bad.line);
  await wait(bad ? 1.9 : 0.6);
  s.game.profile.stat('baked');
}
