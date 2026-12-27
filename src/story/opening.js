import * as THREE from 'three';
import { B } from '../core/assets.js';
import { tween, ease, arc, wait as pause } from '../game/motion.js';
import { Weather } from './evening.js';
import { Papers, LINE, SMALL } from './contract.js';
import { Landlord } from './landlord.js';
import { WindowMirror } from './mirror.js';
import { makeFlame, makeSparks } from './magic.js';
import { Hero, floss } from '../play/hero.js';
import { Puffs } from '../fx/puffs.js';

const V3 = THREE.Vector3, Q4 = THREE.Quaternion, lerp = THREE.MathUtils.lerp, clamp = THREE.MathUtils.clamp, UP = new V3(0, 1, 0);
const TOP = 0.3425, YOURS = Math.PI / 2;                                          // the low table's top; things turned to face you
const SHEET = B(5.335, 1.64, TOP), SIT = B(5.96, 1.65, 0.95), ACROSS = B(4.62, 1.63, 0.62), PANE = 1.06, GLASS = B(6.16, PANE, 1.0), LOW_ = B(6.16, PANE, 0.86);
const small = 0.5;                                                                // how tall a dorayaki is, against the model

/**
 * The first evening. It rains, the flat is dark, and somebody is already in it, eating.
 * He asks for money; there is a moth in the wallet. So he slides a contract over, and you sign, and he laughs.
 */
export async function opening(game, ses) {
  const { apartment: apt, audio, overlay: ov, rig, profile, input, engine } = game, scene = apt.scene, k = ses.k, veil = document.getElementById('veil');
  let skipped = false, skipNow; const skip = new Promise((r) => { skipNow = () => { if (!skipped) { skipped = true; r('skip'); } }; }), or = (p) => Promise.race([p, skip]).then((v) => { if (skipped) throw skip; return v; }), wait = (s) => or(pause(s));
  const root = new THREE.Group(); scene.add(root); const w = new Weather(apt); apt.lampOn(false); ov.hideSteps(true); ov.purse.classList.add('off'); const cam = engine.camera;
  const [papers, lord, you] = await Promise.all([new Papers().load(), game.landlord ? game.landlord : new Landlord(game).load(), new Hero().load()]); game.landlord = lord; const him = lord.him;
  const { sheet, pen, wallet, moth, candle } = papers, item = (id) => game.layout?.items.get(id)?.root, teaO = item('tea'); if (teaO) teaO.visible = false;
  // the table: a candle, and whatever is brought to it
  const lay = (o, x, y, z = TOP, ry = YOURS) => { o.position.copy(B(x, y, z)); o.rotation.set(0, ry, 0); root.add(o); return o; };
  lay(candle, 5.02, 1.30, TOP, 0.4); for (const o of [sheet, pen, wallet, moth]) { lay(o, 5.35, 1.65); o.visible = false; }
  const flame = makeFlame(), sparks = makeSparks(), wick = candle.userData.flame ?? 0.209; flame.position.set(0, wick - 0.004, 0); candle.add(flame); cam.add(sparks); sparks.position.set(0, -0.12, -0.62); if (cam.parent !== scene) scene.add(cam);
  const L = (c, i, d, p) => { const l = new THREE.PointLight(c, i, d, 1.7); l.position.copy(p); root.add(l); return l; }, glow = L(0xffb06a, 0, 5, B(5.02, 1.30, TOP + 0.27)), rim = L(0xffe3bd, 0, 2.6, B(6.86, PANE + 0.42, 1.50)), gold = L(0xffb04a, 0, 3, B(5.75, 1.65, 0.9));
  const key = new THREE.SpotLight(0xffc48a, 0, 2.6, 0.95, 0.9, 1.6); key.position.copy(B(5.04, 1.27, TOP + 0.62)); key.target.position.copy(B(5.36, 1.72, TOP)); key.castShadow = true; key.shadow.mapSize.set(1024, 1024); key.shadow.camera.near = 0.08; key.shadow.bias = -0.0006; key.shadow.normalBias = 0.002; key.shadow.radius = 5; root.add(key, key.target);
  const mirror = new WindowMirror({ at: B(7.022, 1.60, 1.02), normal: B(-1, 0, 0), w: 2.36, h: 1.98 }); root.add(mirror.mesh); mirror.hide = [sparks]; you.root.scale.setScalar(small); you.root.visible = false; you.dressed(false); you.hair(null); root.add(you.root);

  const smoke = new Puffs(scene, apt.sunDir); let t = 0, burn = 0, fl = 0, lit = 0, drawn = 0; const S = { warm: 0, run: 0, fly: null, held: null }, off = engine.add((dt) => {
    t += dt; lit = lerp(lit, burn, 1 - Math.exp(-dt * 5)); fl = 0.90 + 0.07 * Math.sin(t * 9) * Math.sin(t * 5.3) + 0.05 * Math.sin(t * 23); flame.userData.u.uT.value = t; flame.userData.u.uK.value = lit; glow.intensity = lit * fl * 1.15; key.intensity = lit * fl * 1.75; sparks.userData.u.uT.value = t;
    if (you.root.visible) { you.root.position.set(rig.pos.x, small * 1.965 + 0.0, rig.pos.z); you.root.rotation.y = Math.PI / 2; you.look.set(clamp(-input.ndc.x * 0.55, -0.5, 0.5), clamp(input.ndc.y * 0.35, -0.3, 0.3)); you.update(dt); } mirror.update(dt);
    smoke.update(dt); if (S.fly) S.fly(dt); if (S.held) S.held(dt);
  });
  const say = (text, o) => or(lord.say(text, o)), snd = (n, vol = 0.4, rate = 1, o) => audio.play(n, { vol, rate, ...o });
  /** One thing to click, with a few words floating beside it. */
  const click = (obj, text, at) => or(new Promise((res) => {
    const b = new THREE.Box3().setFromObject(obj).expandByScalar(0.022), pad = new THREE.Mesh(new THREE.BoxGeometry(...b.getSize(new V3()).toArray()), new THREE.MeshBasicMaterial({ visible: false })); pad.userData.pickable = true; b.getCenter(pad.position); root.add(pad);       // a pen is thin, a finger is not
    const h = ov.hint(text, { anchor: at, circle: 1 }), undo = input.register(pad, { cursor: 'hover', onEnter: () => snd('cloth', 0.05, 1.6), onClick: () => end() }), end = () => { undo(); h.remove(); pad.removeFromParent(); pad.geometry.dispose(); res(); }; skip.then(end);
  }));
  /** A choice of words hanging in the air. */
  const pick = (list) => or(new Promise((res) => { const H = list.map(({ text, at, no }) => { const h = ov.hint(text, { anchor: at, choice: () => { if (no) return no(h); H.forEach((x) => x.remove()); res(text); }, onEnter: () => no?.(h) }); return h; }); skip.then(() => H.forEach((x) => x.remove())); }));
  const go = (p, q, duration, fov, o) => rig.goTo(p, q, { duration, fov, lift: 0, ...o }), focus = (p, r, b) => engine.focus(cam.position.distanceTo(p), r, b);
  const face = () => lord.at(0, 1.02, 0.25), over = (o, h) => () => o.getWorldPosition(new V3()).add(new V3(0, h, 0));

  const btn = document.createElement('button'); btn.className = 'skip'; btn.textContent = 'skip'; btn.onclick = skipNow; document.getElementById('hud').appendChild(btn); const esc = (e) => { if (e.key === 'Escape') skipNow(); }; addEventListener('keydown', esc);
  const rain = audio.loop('rain_ambience', { vol: 0.5, fadeIn: 0.6 }); let done = false;

  const play = async () => {
    // ---- rain on the window, then the door
    rig.set(B(5.55, 1.05, 1.28), B(7.6, 1.95, 1.52), 38); rig.update(0); engine.focus(1.3, 0.7, 1); ov.fader.style.transitionDuration = '0s'; ov.fader.classList.add('on'); veil.style.setProperty('--veil', '0s'); veil.classList.remove('on'); await wait(0.1);
    ov.fade(false, 1500); go(B(5.80, 1.28, 1.30), B(7.6, 1.80, 1.46), 4.6, 38); await wait(0.9); ov.caption('Flat to let. Cheap. Knock.', '', 2.4); await wait(3.0); await or(ov.fade(true, 500));
    him.eatT = 1.2; lord.gaze = () => B(6.6, 1.5, 1.4); rig.set(B(0.95, 0.62, 1.42), B(3.6, 1.55, 1.15), 48); rig.update(0); engine.focus(3.4, 2.6, 0.6); snd('door_open', 0.5); ov.fade(false, 900);
    const steps = (n, gap = 0.62) => { let i = 0; const s = () => { if (skipped || i++ >= n) return; snd('footsteps', 0.15, 0.9 + Math.random() * 0.1, { dur: 0.5 }); pause(gap).then(s); }; s(); };
    steps(6); await or(go(B(3.02, 1.42, 1.38), B(4.6, 1.62, 0.82), 4.4, 44)); him.munch(); focus(face(), 1.2, 0.8); await wait(1.7);                                   // a round back against the window, chewing
    him.chewing = 0; await wait(0.5); await say('You left the door open.'); steps(3);
    await or(go(B(5.30, 0.86, 1.06), B(4.96, 1.36, 0.52), 2.6, 42, { lift: 0.05 })); focus(candle.position, 0.6, 0.7);
    await click(candle, 'light the candle', over(candle, wick + 0.05)); snd('lighter_click', 0.5, 0.9); await wait(0.28); snd('lighter_click', 0.5, 1); burn = 1; lord.gaze = null; await wait(0.7);
    // ---- the landlord
    await or(go(B(5.74, 1.42, 1.02), lord.at(0.02, 0.92, 0.1), 2.0, 34)); focus(face(), 0.5, 1); await wait(0.5); him.curious = 1; await say('A tenant. Good. The last one was mostly a coat.'); him.curious = 0;
    const seat = item('cushion_b'); if (seat) { go(B(5.98, 1.30, 1.12), B(5.80, 1.76, 0.2), 1.3, 46); await click(seat, 'sit down', () => B(5.84, 1.77, 0.16)); snd('cloth', 0.35, 0.8); }
    await or(go(SIT, ACROSS, 1.5, 40)); focus(face(), 0.6, 0.9); await wait(0.3); await say('The big window, the kitchen, the quiet. All yours.'); await say('Do you have money?');
    // ---- the wallet
    const W0 = B(5.38, 1.65, TOP); wallet.visible = true; wallet.position.copy(W0).add(new V3(0.32, 0.06, 0)); papers.flap(0); snd('cloth', 0.3, 1.1); await or(arc(wallet, { pos: W0, quat: wallet.quaternion.clone() }, { dur: 0.6, height: 0.07, squash: 0.06 })); snd('wood_tap', 0.25, 0.8);
    go(B(5.66, 1.65, 0.62), B(5.35, 1.655, TOP), 1.2, 33); engine.focus(0.42, 0.2, 0.8); await wait(0.4);
    await or(new Promise((res) => {                                                                                                          // pull it open: as far as you pull
      let o = 0, x0 = 0, o0 = 0; const h = ov.hint('pull it open', { anchor: () => wallet.localToWorld(new V3(0.05, 0.03, 0)), circle: 1 }), undo = input.register(wallet, { cursor: 'hover', onDown: () => { x0 = input.px.x; o0 = o; snd('cloth', 0.2, 1.3); }, onDrag: () => { o = clamp(o0 + (x0 - input.px.x) / (innerWidth * 0.16), 0, 1); papers.flap(o); if (o > 0.97) fin(); }, onUp: () => { if (Math.abs(o - o0) < 0.02 && o < 0.5) tween(0.5, (e) => papers.flap(lerp(o, 1, e)), ease.out).then(fin); } });
      let over_ = false; const fin = () => { if (over_) return; over_ = true; undo(); input.release(); h.remove(); papers.flap(1); snd('cloth', 0.35, 0.9); res(); }; skip.then(() => { undo(); h.remove(); });
    }));
    // ---- the moth
    moth.visible = true; const M = papers.P, home = wallet.localToWorld(new V3(0.022, 0.013, 0.004)), nose = () => lord.at(0.125, 1.052, 0.318); moth.position.copy(home); moth.scale.setScalar(1.25); let flap = 0.5, wing = 0; const path = new THREE.CatmullRomCurve3([home, home.clone().add(new V3(-0.02, 0.10, 0.05)), B(5.22, 1.52, 0.66), B(5.06, 1.78, 0.74), B(5.10, 1.40, 0.70), B(4.90, 1.50, 0.86), nose()]);
    S.fly = (dt) => { wing += dt * lerp(5, 62, flap); const a = flap > 0.1 ? Math.sin(wing) * lerp(0.35, 1.0, flap) + 0.35 : 0.10 + 0.10 * Math.sin(t * 2.4); M.Moth_WingL.rotation.z = -a; M.Moth_WingR.rotation.z = a; }; await wait(1.0); flap = 1; snd('page_turn', 0.10, 2.2); lord.gaze = () => moth.position;
    go(SIT, ACROSS, 2.0, 38); const face0 = new V3(), q = new Q4(); await or(tween(3.4, (e) => { path.points[6].copy(nose()); path.updateArcLengths?.(); path.getPoint(e, moth.position); moth.position.y += Math.sin(t * 11) * 0.006 * (1 - e); path.getTangent(Math.min(0.99, e), face0); if (e < 0.97) { q.setFromUnitVectors(new V3(0, 0, -1), face0.normalize()); moth.quaternion.slerp(q, 0.12); } }, ease.inOut));
    him.inner.attach(moth); flap = 0; { const q0 = moth.quaternion.clone(), q1 = new Q4().setFromEuler(new THREE.Euler(1.25, 0, 0.5, 'YXZ')); tween(0.5, (e) => moth.quaternion.slerpQuaternions(q0, q1, e), ease.out); } focus(face(), 0.5, 0.9); lord.gaze = () => SIT; await wait(0.9); await say('That is a moth.'); await wait(0.5); him.nod = 1.2; await say('He can stay.');
    // ---- the offer
    him.munch(); await wait(1.4); await say('I like sweets. You have hands. Make me sweets, and the flat is free.');
    arc(wallet, { pos: B(5.30, 1.30, TOP), quat: new Q4().setFromAxisAngle(UP, YOURS + 0.35) }, { dur: 0.6, height: 0.03, squash: 0.02 }); tween(0.5, (e) => papers.flap(1 - e)); snd('cloth', 0.2, 1);
    sheet.visible = true; sheet.position.copy(B(4.92, 1.62, TOP + 0.002)); snd('page_turn', 0.35, 0.8); tween(0.9, (e) => { sheet.position.lerpVectors(B(4.92, 1.62, TOP), SHEET, e); sheet.rotation.set(0, YOURS + 0.12 * (1 - e), 0); }, ease.out); await wait(0.35); go(B(5.63, 1.64, 0.80), B(5.34, 1.64, TOP), 1.6, 34); engine.focus(0.52, 0.3, 0.5); await wait(1.6);
    // you may say no; it makes no difference
    let nos = 0; await pick([{ text: 'sign it', at: () => sheet.localToWorld(new V3(0.050, 0.01, 0.182)) }, { text: 'no, thank you', at: () => sheet.localToWorld(new V3([-0.055, -0.150, -0.165, -0.165][Math.min(nos, 3)], 0.01, [0.182, 0.10, -0.02, -0.02][Math.min(nos, 3)])), no: (h) => { if (h.busy) return; h.busy = true; nos++; snd('cloth', 0.12, 1.8); if (nos === 1) lord.say('It does not come in no.'); else if (nos === 2) lord.say('You are holding it upside down.'); if (nos > 2) h.el.classList.add('faint'); setTimeout(() => { h.busy = false; }, 420); } }]);
    // ---- the pen
    pen.visible = true; papers.click(false); const lie = new Q4().setFromUnitVectors(UP, B(-0.93, 0.36, 0.02).normalize()), P0 = B(5.44, 1.815, TOP + 0.0058); pen.quaternion.copy(lie); pen.position.copy(P0).add(new V3(-0.3, 0, 0.1)); snd('pen_roll', 0.2) || snd('wood_tap', 0.2, 1.6);
    tween(0.8, (e) => { pen.position.lerpVectors(P0.clone().add(new V3(-0.30, 0, 0.08)), P0, e); pen.quaternion.copy(lie).multiply(new Q4().setFromAxisAngle(UP, (1 - e) * 22)); }, ease.out); await wait(0.8); await click(pen, 'pick up the pen', over(pen, 0.03)); snd('cloth', 0.15, 1.6);
    go(B(5.60, 1.612, 0.61), B(5.415, 1.612, TOP), 1.1, 32); engine.focus(0.30, 0.16, 0.7); await sign();
    // ---- he signs, too: once, hard
    await or(go(B(5.60, 1.70, 0.68), B(5.36, 1.72, TOP), 0.8, 34)); lord.gaze = () => sheet.position; await wait(0.3); him.hop = 1; await wait(0.42); papers.paw(); snd('wood_tap', 0.9, 0.5); snd('dough_slap', 0.6, 0.7) || snd('knead', 0.5, 0.7); rig.shake(0.018); smoke.spawn('flour', sheet.localToWorld(new V3(0.073, 0.004, 0.095)), 6, 0.03, { a: 0.22, scale: 0.6 });
    tween(0.45, (e) => { sheet.position.y = SHEET.y + Math.sin(e * Math.PI) * 0.016; }, ease.out); tween(0.4, (e) => { candle.rotation.z = Math.sin(e * 14) * 0.05 * (1 - e); }); await wait(1.4); await or(go(SIT, ACROSS, 1.2, 36)); lord.gaze = null; focus(face(), 0.6, 0.9);
    // ---- the laugh
    lord.laugh(2.2); him.hop = 0.6; await wait(2.7); him.gleam(); him.scheme = 1; await say('You did not read the small part.');
    const s1 = sheet.localToWorld(new V3((SMALL.x + 48 - 105) / 1000, 0.002, (SMALL.y + 5 - 148.5) / 1000)); go(s1.clone().add(new V3(0.045, 0.125, 0)), s1, 2.4, 34, { lift: 0.04 }); engine.focus(0.5, 0.1, 1.4); await wait(1.3); tween(1.1, (e) => engine.focus(lerp(0.5, 0.133, e), 0.05, 0.6)); await wait(5.4); him.scheme = 0;
    // ---- all the way through
    tween(1.2, (e) => { sparks.userData.u.uK.value = e; flame.userData.u.uGold.value = e; }); snd('furin', 0.4, 0.8); await wait(0.5); await or(go(SIT, ACROSS, 0.9, 44)); focus(face(), 0.6, 0.6); boilOver = snd('boil', 0.35, 1.5); lord.say('Do hold still.'); him.look.copy(SIT);
    await or(tween(2.7, (e) => { gold.intensity = e * 6; rig.shake(0.002 + e * 0.012); rig.roll = Math.sin(t * 7) * 0.05 * e; if (Math.random() < 0.5) smoke.spawn('steam', cam.localToWorld(new V3((Math.random() - 0.5) * 0.7, -0.35, -0.6)), 1, 0.2, { scale: 2.6, a: 0.8 }); }, ease.in));
    veil.style.setProperty('--veil', '.22s'); veil.classList.add('on'); snd('oven_ding', 0.6, 0.9); await wait(0.45); rig.roll = 0; gold.intensity = 0.7; tween(2.5, (e) => { sparks.userData.u.uK.value = 1 - e; gold.intensity = 0.7 * (1 - e); }); you.root.visible = true; you.mood = 'panic';
    const low = SIT.clone().setY(0.70); rig.set(low, ACROSS.clone().setY(0.66), 44); rig.update(0); engine.focus(low.distanceTo(face()), 0.6, 0.8); for (let i = 0; i < 16; i++) smoke.spawn('steam', low.clone().add(new V3((Math.random() - 0.5) * 0.5, -0.35, (Math.random() - 0.5) * 0.6)), 1, 0.2, { scale: 2.8 }); veil.style.setProperty('--veil', '1.1s'); veil.classList.remove('on'); await wait(1.3);
    him.nod = 1.4; await say('Oh, lovely. Golden on both sides.'); him.curious = 1; await say('There is a window behind you. I would not run.'); him.curious = 0;
    // ---- the window
    const pane = mirror.mesh; await or(go(low, B(7.0, PANE, 0.9), 0.9, 46)); await click(pane, 'look at yourself', () => B(7.0, PANE, 1.12)); tween(0.7, (e) => { mirror.strength = e; rim.intensity = e * 1.5; }); steps(5, 0.2); S.held = () => { rig.pos.y += Math.abs(Math.sin(t * 15)) * 0.0; };
    await or(go(LOW_, B(7.6, PANE, 0.80), 1.15, 47)); S.held = null; snd('squeak', 0.3, 1.5); you.gaspTo = 1; engine.focus(1.7, 0.9, 0.5); await wait(2.6);
    you.gaspTo = 0.25; await or(new Promise((res) => { let n = 0; const h = ov.hint('poke your cheeks', { anchor: () => B(7.0, PANE, 0.50) }), undo = input.register(pane, { cursor: 'hover', onDown: () => { n++; you.mood = 'touch'; you.squish?.(); snd('squeak', 0.22, 1.3 + n * 0.12); snd('squeeze', 0.2, 1.4); if (n >= 3) end(); } }); const end = () => { undo(); h.remove(); res(); }; skip.then(end); pause(14).then(end); })); await wait(0.5); you.mood = 'still'; you.gaspTo = 0;
    lord.gaze = () => cam.position; await say('It suits you. You smell wonderful.'); await say('But my bakers have hair. Pick one.');
    // ---- hair, off a stick
    const puffs = ['blue', 'pink'].map((kind, i) => { const g = new THREE.Group(), f = floss(kind, papers.floss.getObjectByName('Floss_Sugar').geometry), st = papers.floss.getObjectByName('Floss_Stick').clone(); g.add(f, st); g.scale.setScalar(0.001); g.userData = { kind, home: B(6.66, PANE + (i ? 0.27 : -0.27), 0.70) }; g.position.copy(g.userData.home); root.add(g); return g; });
    S.fly = (dt) => puffs.forEach((g, i) => { if (g.userData.gone) return; g.position.y = g.userData.home.y + Math.sin(t * 1.6 + i * 2) * 0.012; g.rotation.y += dt * 0.5; g.rotation.z = Math.sin(t * 1.1 + i) * 0.06; }); puffs.forEach((g, i) => pause(i * 0.18).then(() => { snd('furin', 0.25, 1.2 + i * 0.2); return tween(0.7, (e) => g.scale.setScalar(0.10 * e + 0.0001), ease.back); }));
    await wait(0.8); const kind = await or(new Promise((res) => {
      const undo = puffs.map((g) => k.clickable(g, { label: '', lift: 0, onClick: () => end(g.userData.kind) })), H = puffs.map((g) => ov.hint(g.userData.kind, { anchor: () => g.position.clone().add(new V3(0, -0.10, 0)), choice: () => end(g.userData.kind) })), end = (v) => { undo.forEach((u) => u()); H.forEach((h) => h.remove()); res(v); }; skip.then(() => end(null));
    }));
    const [mine, other] = puffs[0].userData.kind === kind ? puffs : [puffs[1], puffs[0]]; mine.userData.gone = other.userData.gone = true; tween(0.5, (e) => other.scale.setScalar(0.10 * (1 - e) + 0.0001)); snd('cloth', 0.3, 1.4); const from = mine.position.clone(), to = rig.pos.clone().add(new V3(0.10, 0.36, 0)); await or(tween(0.7, (e) => { mine.position.lerpVectors(from, to, e); mine.scale.setScalar(0.10 * (1 - 0.6 * e)); }, ease.in)); mine.visible = other.visible = false;
    smoke.spawn('steam', to, 10, 0.2, { scale: 2 }); snd('dough_slap', 0.4, 1.4); you.hair(kind); profile.data.hair = kind; const H = you.hairs[kind]; you.gaspTo = 0.6; await or(tween(0.6, (e) => H.scale.set(1.25 - 0.25 * e, Math.max(0.01, e), 1.25 - 0.25 * e), ease.back)); await wait(0.9); you.gaspTo = 0;
    await say('And a coat. We are not animals.'); sparks.userData.u.uK.value = 0.6; tween(1.4, (e) => { sparks.userData.u.uK.value = 0.6 * (1 - e); }); snd('cloth', 0.5, 0.8); you.dressed(true); go(GLASS, B(7.6, PANE, 0.90), 0.9, 47); await or(tween(0.5, (e) => you.coat.scale.set(lerp(1.3, 1, e), lerp(0.6, 1, e), lerp(1.3, 1, e)), ease.back)); snd('curtain', 0.3, 1.5); you.mood = 'proud'; await wait(1.6);
    await say('There. Now you look like someone who owns a whisk.'); await say('One of the cupboards here goes to a market. I forget which.');
    // ---- morning
    await or(ov.fade(true, 1300)); rain.stop(1.2); mirror.strength = 0; rim.intensity = 0; you.root.visible = false; tidy(); w.set(1); w.out.visible = false; apt.lampOn(true); const birds = audio.loop('birds', { vol: 0.16, fadeIn: 1.5, lowpass: 6000 }); setTimeout(() => birds.stop(4), 11000);
    rig.set(B(5.96, 1.35, 1.10), ACROSS, 42); rig.update(0); focus(face(), 1, 0.7); lord.gaze = null; await wait(0.5); ov.fade(false, 1300); await wait(1.0); await say('Good morning. I would like a dorayaki.'); him.nod = 1; await say('The recipe is on the freezer. Take your time, I live here.'); done = true;
  };
  let boilOver = null;

  /** Your name, in ballpoint. Click the pen first, or it only scratches. */
  function sign() {
    return or(new Promise((res) => {
      const TIP = new V3(), at = sheet.localToWorld(new V3((LINE.x1 - 6 - 105) / 1000, 0.002, (LINE.y - 8 - 148.5) / 1000)), n = UP, lean = new Q4().setFromUnitVectors(UP, B(0.52, 0.40, 1).normalize()), box = papers.box; let nib = false, last = null, lift = 0.012, press = 0, dry = 0, menu = null, idle = 0, undo = null, ended = false; pen.position.copy(at);
      let h = ov.hint('click the pen', { anchor: () => pen.localToWorld(new V3(0, 0.155, 0)) }); const toggle = () => { nib = !nib; snd('lighter_click', 0.35, nib ? 1.9 : 1.7); press = 1; papers.click(nib, 1); h?.remove(); h = nib && papers.drawn < 0.02 ? ov.hint('sign on the line', { anchor: () => sheet.localToWorld(new V3((LINE.x1 + 14 - 105) / 1000, 0, (LINE.y - 148.5) / 1000)) }) : nib ? null : ov.hint('click the pen', { anchor: () => pen.localToWorld(new V3(0, 0.155, 0)) }); };
      const close = () => { menu?.forEach((x) => x.remove()); menu = null; }, end = () => { if (ended) return; ended = true; S.held = null; undo?.(); offIn(); close(); h?.remove(); input.hideCursor?.(false); snd('lighter_click', 0.3, 1.7); papers.click(false); const q = new Q4().setFromUnitVectors(UP, B(-0.93, 0.36, 0.02).normalize()); arc(pen, { pos: B(5.40, 1.83, TOP + 0.0058), quat: q }, { dur: 0.5, height: 0.05, squash: 0 }); res(); };
      const offIn = input.on((type) => { if (type === 'down') { if (!nib) toggle(); else idle = 0; } }); input.hideCursor?.(true);
      S.held = (dt) => {
        const r = input.rayFromPointer(), hit = r.intersectPlane(new THREE.Plane().setFromNormalAndCoplanarPoint(n, sheet.localToWorld(new V3(0, 0.0024, 0))), TIP); press = Math.max(0, press - dt * 8); papers.click(nib, press); if (!hit) return; const p = sheet.worldToLocal(TIP.clone()); p.x = clamp(p.x, -0.13, 0.13); p.z = clamp(p.z, -0.02, 0.165); const down = input.down && nib && !menu; lift += ((down ? 0 : 0.011) - lift) * (1 - Math.exp(-dt * 26));
        const want = sheet.localToWorld(p.clone()).add(new V3(0, lift, 0)); pen.position.lerp(want, 1 - Math.exp(-dt * (down ? 60 : 18))); const v = want.clone().sub(pen.position); pen.quaternion.copy(new Q4().setFromEuler(new THREE.Euler(clamp(v.z * 4, -0.3, 0.3), 0, clamp(-v.x * 4, -0.3, 0.3)))).multiply(lean); idle += dt;
        const u = { x: p.x - box.x, z: p.z - box.z }, inside = u.x > 0.002 && u.z > 0.002 && u.x < box.w - 0.002 && u.z < box.h - 0.002;
        if (down && lift < 0.004 && inside) { if (last) { const d = Math.hypot(u.x - last.x, u.z - last.z); if (d > 0.0003) { papers.ink(last, u, dt); last = u; dry += d; idle = 0; if (dry > 0.022) { dry = 0; snd('page_turn', 0.045, 2.6 + Math.random() * 0.5, { dur: 0.12 }); } } } else { last = u; papers.dot(u); } if (h && papers.drawn > 0.03) { h.remove(); h = null; } } else last = null;
        if (!menu && !input.down && papers.drawn > 0.05 && idle > 0.9) { const m = (text, dx, fn) => { return ov.hint(text, { anchor: () => sheet.localToWorld(new V3(dx, 0, 0.160)), choice: fn }); }; input.hideCursor?.(false); menu = [m('that is my name', 0.035, end), m('again', -0.06, () => { papers.wipe(); close(); idle = 0; input.hideCursor?.(true); snd('page_turn', 0.2, 1.4); })]; }
      };
      skip.then(end);
    }));
  }
  const tidy = () => { root.visible = false; for (const o of [sparks]) o.removeFromParent(); if (teaO) teaO.visible = true; moth.removeFromParent(); };
  try { await play(); } catch (e) { if (e !== skip) console.error('opening', e); }
  if (!done) { ov.fader.classList.remove('on'); veil.style.setProperty('--veil', '.45s'); veil.classList.add('on'); await new Promise((r) => setTimeout(r, 480)); }
  // hand the flat over exactly as the kitchen expects it
  skipped = true; S.fly = S.held = null; boilOver?.stop?.(); rig.roll = 0; tidy(); off(); lord.gaze = null; him.curious = 0; w.set(1); scene.remove(w.out); w.out.userData.free(); apt.rain = 0; apt.lampOn(true); ov.clearHints?.(); ov.hideSteps(false); btn.remove(); removeEventListener('keydown', esc); rain.stop(0.4); input.hideCursor?.(false); input.release();
  if (papers.drawn > 0.05) profile.data.signature = papers.picture(); profile.data.hair ||= 'blue'; scene.remove(root); mirror.dispose(); papers.dispose(); you.dispose(); key.dispose(); smoke.dispose?.(); profile.data.introDone = true; await profile.store();
  const view = { at: [5.35, 0.95], look: [4.5, 1.62, 0.7] }; await game.walker.enter({ ...view, cut: !done, duration: 1.4 }); if (!done) { veil.style.setProperty('--veil', '1s'); veil.classList.remove('on'); }
}
