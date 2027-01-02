// Plays a dish through with the mouse, the way the hints ask for it. Needs tools/bot.js on the page and ?play=1&hold.
//   autoplay('bear', 'unpack')  ->  poll window.auto for { log, phase, done, stuck }
window.autoplay = async (id, from = 'unpack', { limit = 400, shots = {} } = {}) => {
  const g = window.game, L = g.life, B = window.bot, I = g.input, A = window.auto = { id, log: [], phase: null, done: null, stuck: null, errors: [] }, V3 = THREE.Vector3;
  const err = console.error; console.error = (...a) => { A.errors.push(a.map((x) => x?.stack || String(x)).join(' ').slice(0, 300)); err(...a); };
  // stops for a photograph: shots { phase: [seconds in] }; the camera clears auto.paused
  let clock = 0; const taken = new Set(), pose = async () => { const n = g.session.phase; for (const t of shots[n] || []) if (n === ph && clock - since >= t && !taken.has(n + t)) { taken.add(n + t); A.paused = `${id}_${n}_${t}`; while (A.paused && !A.stop) await new Promise((r) => setTimeout(r, 60)); } }; const run = async (s) => { for (let t = 0; t < s; t += 0.1) { await B.step(0.1); clock += 0.1; await pose(); await new Promise((r) => setTimeout(r, 0)); } };
  const at = (p) => ({ clientX: p.x, clientY: p.y, button: 0 }), scr = (w) => { const e = B.px(w); return new THREE.Vector2(e.clientX, e.clientY); }, inside = (p) => p.x > 4 && p.y > 4 && p.x < innerWidth - 4 && p.y < innerHeight - 4;
  const click = async (p, hold = 0.05) => { I._move(at(p)); await run(0.2); I._down(at(p)); await run(hold); I._up(at(p)); await run(0.2); };
  // lets go on the amber, like somebody who watches the dial
  const ready = () => { const d = g.overlay.dial, b = d && !d.gone && ph !== 'bake' && d.z?.find((z) => z[0] === 'best'); return !!b && d.v >= b[1] * 1.005; };
  const path = async (pts, secs) => { I._move(at(pts[0])); await run(0.15); I._down(at(pts[0])); await run(0.05); const n = Math.ceil(secs / 0.05); for (let i = 1; i <= n; i++) { const u = i / n * (pts.length - 1), k = Math.min(pts.length - 2, u | 0), q = pts[k].clone().lerp(pts[k + 1], u - k); I._move(at(q)); await B.step(0.05); clock += 0.05; if (ready()) break; if (i % 3 === 0) await pose(); if (i % 4 === 0) await new Promise((r) => setTimeout(r, 0)); } I._up(at(pts.at(-1))); await pose(); await run(0.2); };
  const ring = (c, r, turns = 2) => Array.from({ length: 24 * turns + 1 }, (_, i) => new THREE.Vector2(c.x + Math.cos(i / 24 * 6.283) * r, c.y + Math.sin(i / 24 * 6.283) * r)), saw = (c, r, n = 6) => Array.from({ length: n * 2 + 1 }, (_, i) => new THREE.Vector2(c.x + (i % 2 ? r : -r), c.y)), line = (c, x, y) => [new THREE.Vector2(c.x - x, c.y - y), new THREE.Vector2(c.x + x, c.y + y)];
  // the middle of one of its pieces: a prop in several parts can have nothing in its own middle
  const some = (o) => { const m = []; o.traverse((q) => { if (q.isMesh && q.visible) m.push(q); }); return mid(m[(tries >> 1) % m.length] || o); };
  const at2 = (p) => at(p), line2 = (c, x, y) => [c.clone(), c.clone().add(new THREE.Vector2(x / 2, y / 2)), c.clone().add(new THREE.Vector2(x, y))], rndI = (i) => ((i * 7919) % 13) / 6.5 - 1;
  const mid = (o) => new THREE.Box3().setFromObject(o).getCenter(new V3());
  if (from) await L.clear(); const dish = from ? L.cook(id, from) : L.dish; dish.then((r) => { A.done = r; });
  let ph = null, since = 0, tries = 0; const seen = new Map(), t0 = performance.now(); A.wall = () => ((performance.now() - t0) / 1000) | 0;
  while (!A.done && !A.stop) {
    const s = g.session; if (s.phase !== ph) { if (ph) A.log.push(`${ph} ${(clock - since).toFixed(0)}s`); ph = A.phase = s.phase; since = clock; tries = 0; seen.clear(); } if (clock - since > limit) { A.stuck = ph; break; }
    A.t = clock | 0; await run(0.5); tries++;
    const items = [...g.overlay.items], ges = items.filter((i) => i.kind === 'gesture').at(-1), hint = items.filter((i) => i.kind === 'hint' && i.anchor).at(-1), w = (i) => (typeof i.anchor === 'function' ? i.anchor() : i.anchor), H = innerHeight;
    const live = I.items.filter((i) => i.obj.visible && (!i.enabled || i.enabled()) && i.onClick).map((i) => ({ i, p: scr(tries % 2 ? mid(i.obj) : some(i.obj)) })).filter((x) => inside(x.p)), txt = (hint?.el?.textContent || '').toLowerCase(); A.last = `${ges?.type || '-'} | ${txt.slice(0, 40)} | ${live.map((x) => typeof x.i.label === 'function' ? x.i.label() : x.i.label).slice(0, 6).join(',')}`; if (A.last !== A.was) (A.trail ||= []).push(`${clock | 0} ${A.last}`); A.was = A.last;
    const peel = async () => { const b = new THREE.Box3().setFromObject(s.sheet.mesh), hp = [...g.overlay.items].find((i) => i.kind === 'hint' && /peel/i.test(i.el?.textContent || '')), e = hp ? w(hp).clone() : new V3((b.min.x + b.max.x) / 2, b.min.y + 0.006, b.max.z - 0.006); const at0 = (d) => at(scr(e.clone().add(new V3(0, 0, -d)))); I._move(at0(0)); await run(0.2); I._down(at0(0)); for (let i = 1; i <= 26; i++) { I._move(at0(0.0085 * i)); await run(0.1); if (shots.peel?.includes(i)) { A.paused = `${id}_peel_${i}`; while (A.paused && !A.stop) await new Promise((r) => setTimeout(r, 60)); } if (!s.sheet?.mesh.visible && i > 24) await run(0.1); } I._up(at0(0.22)); await run(0.8); };
    if (ph === 'cut' && s.state.cookies.some((c) => c.cut) && !live.length && s.sheetPivot) { await peel(); continue; }
    if (ph === 'cut' && s.state.cookies.length && !s.state.cookies.some((c) => c.cut) && /scraps again|or done/.test([...g.overlay.items].map((i) => i.el?.textContent || '').join())) { const x = live.find((q) => /finished/.test(q.i.label)); if (x) { await click(x.p); await run(1); continue; } }
    if (ph === 'cut' && s.sheetPivot && live.some((x) => /Cutter/.test(x.i.obj.name) || /cut/.test(x.i.label))) {
      const n = s.state.cookies.length, by = (r) => live.find((x) => r.test(typeof x.i.label === 'function' ? x.i.label() : x.i.label)); if (n >= 5 || (n && tries > 22)) { if (by(/finished/) && !/cut/.test(s.state.cookies.map((c) => c.cut && 'cut').join())) await click(by(/finished/).p); else await peel(); await run(1); continue; }
      if (!/Cutter/.test(g.hands.lead?.name || '')) { { const cs = live.filter((x) => !/finished/.test(x.i.label)); await click(cs[n % cs.length].p); } await run(0.6); }
      const c = s.sheet.middle(), [ox, oz] = [[-0.027, 0.03], [0.027, 0.03], [-0.027, -0.028], [0.027, -0.028], [0, 0.062], [0, -0.062], [-0.012, 0.045], [0.03, 0], [-0.03, 0], [0, 0]][tries % 10]; await click(scr(c.add(new V3(ox, 0.028, oz)))); await run(0.9); continue;
    }
    if (ph === 'hollow' && s.state.cups) { const c = scr(mid(s.state.cups[tries % 2].vol.mesh)), k = (tries >> 1) % 4; await path(k % 2 ? ring(c, H * (0.03 + 0.02 * k), 2) : saw(c.add(new THREE.Vector2(0, (k - 1) * H * 0.02)), H * 0.09, 3), 1.8); await run(1.2); if (tries > 30 && live.length) await click(live[0].p); continue; }
    const lump = (o, x = 0, y = 0.02, z = 0) => o.getWorldPosition(new V3()).add(new V3(x, y, z)), rub = async (o, r, turns, secs, y = 0.015) => path(ring(scr(lump(o, 0, y)), r, turns), secs);
    if (ph === 'scoop' && /press into/.test(txt)) { const a = scr(w(hint)), b = scr(s.sheetPivot.position.clone().setY(1).copy(lump(s.k.p.Board, 0, 0.06, 0))); I._move(at(a)); await run(0.3); I._down(at(a)); await run(1.35); await pose(); for (let i = 1; i <= 24; i++) { I._move(at(a.clone().lerp(b, i / 24))); await run(0.05); } await run(0.9); await pose(); I._up(at(b)); await run(2); continue; }
    if (/hold and rub/.test(txt)) { const c = scr(w(hint)); await path(ring(c, H * 0.05, 7), 5); await run(0.4); continue; }
    if (s.sheetPivot?.visible && (ph === 'divide' && !live.length || /pinch and pull/.test(txt))) { const g0 = ph === 'divide' ? 1 : -1, bx = new THREE.Box3().setFromObject(s.sheet.mesh), m0 = bx.getCenter(new V3()), hw = (bx.max.x - bx.min.x) / 2, a = scr(m0.clone().add(new V3(hw * 0.6 * g0, (bx.max.y - bx.min.y) * 0.18, 0.004))), b = scr(m0.clone().add(new V3((hw + 0.066) * g0, 0.006, 0))); await path([a, a.clone().lerp(b, 0.5), b, b], 1.4); await run(0.8); continue; }
    if (ph === 'shape' && s.state.cookies?.some((c) => !c.domed && !c.busy)) { const c = s.state.cookies.find((q) => !q.domed && !q.busy); await rub(c.holder, H * 0.035, 4, 1.7, 0.010); await run(0.3); continue; }
    if (ph === 'shape' && id === 'seal') { const c = s.state.cookies.find((q) => !q.muzzled && !q.busy); if (c) { const a = scr(lump(c.holder, 0, 0.016, 0.013)); await path([a, a.clone().add(new THREE.Vector2(0, H * 0.05))], 0.8); await run(0.5); } else await run(0.5); continue; }
    if (hint && /to the line/.test(txt)) { const c = scr(w(ges || hint)); await path([c.clone().add(new THREE.Vector2(9, 0)), c], 0.94); await run(0.35); continue; }                       // honey: a cell at a time
    if (hint && /honey|tart/.test(id) && /ease it up|turn it over|peel it up/.test(txt)) { const c = scr(w(hint)); await path(line(c, 0, -H * 0.14), 0.8); continue; }
    if (hint && /set a pearl/.test(txt)) { const c = scr(w(hint)); await click(c.add(new THREE.Vector2((tries % 3 - 1) * 3, (tries % 2) * 2))); continue; }
    if (g.overlay.sheet.open) { await run(1.2); await pose(); g.overlay.sheet.open?.end?.(true); await run(0.8); continue; }                                    // a sheet of paper in your hand: read it, put it down
    const btn = document.querySelector('.viewfinder .shutter, .viewfinder button, .card .ice, .result button, .again button'); if (btn && btn.offsetParent) { btn.click(); await run(0.6); continue; }
    { const ch = items.filter((i) => i.choice), own = ch.find((i) => /myself/.test(i.el.textContent)) || ch[0]; if (own) { await run(0.6); own.el.onpointerdown({ stopPropagation() {} }); await run(0.8); continue; } }      // floating words to choose from: eats it itself
    if (s.want && s.want.ph === ph && (!txt || !s.want.t || txt.startsWith(s.want.t.toLowerCase().slice(0, 12)) || ges) && !live.length && !['plate', 'photo', 'eat', 'bake'].includes(ph)) {      // the recipes from elsewhere say what they are waiting for (game/more/play.js)
      const W = s.want, t = W.t || '', a = W.at().clone().add(new V3(0, ['circle', 'drag-up'].includes(W.g) && !/stir|fast|once|clear|shines|amber/.test(W.t || '') ? -0.014 : 0, 0)), c = scr(a), all = (s.state.pools || s.state.cookies || []).map((q) => scr(mid(q.vol.mesh))).filter(inside), one = all[tries % Math.max(1, all.length)], up = new THREE.Vector2(0, -1); if (!inside(c)) { await run(0.5); continue; }
      if (/rhythm|bring it down/.test(t)) { for (let i = 0; i < 3; i++) { await click(c); await run(0.45); } }
      else if (/snow|and shake|and let/.test(t)) { const P = all.length > 1 ? [...all, ...all.slice().reverse()] : ring(one || c, H * 0.05, 1); await path(P, 3.2); }
      else if (/lands where|drop it in/.test(t)) { const o = all[(A.n = (A.n || 0) + 1) % all.length]; I._move(at2(o)); await run(0.9); await click(o); await run(0.5); }
      else if (/pour|slide out|the other one/.test(t) && W.g !== 'drag-down') { const q = scr(a.clone().add(new V3(-0.03, -0.05, 0))); await path([q, q.clone().add(new THREE.Vector2(2, 1))], 3); await run(0.6); }
      else if (W.g === 'circle' || /swirl|round/.test(t)) await path([c.clone(), ...ring(c, H * (/stir|fast|once|clear|shines|amber/.test(t) ? 0.06 : 0.04), 5)], 3.2);
      else if (W.g === 'drag-up') await path(line2(c, 0, -H * 0.24), 1.0);
      else if (W.g === 'drag-down') await path(line2(c, 0, H * 0.36), 1.3);
      else if (W.g === 'drag-right') { const q = scr(a.clone().add(new V3(-0.03, -0.006, 0))), e = scr(a.clone().add(new V3(0.07, -0.006, 0))); await path([q, e], 0.9); }
      else if (/hold/.test(t)) { await path([c, c.clone().add(new THREE.Vector2(2, 1))], 2.3); if (/saw/.test(t)) await path(line2(c, 0, H * 0.3), 1.5); }
      else { await click(c.clone().add(new THREE.Vector2(rndI(tries) * H * 0.025, rndI(tries + 3) * H * 0.02))); }
      await run(0.25); continue;
    }
    if (ph === 'knead' && !/pinch|rub|cocoa/.test(txt) && s.sheetPivot && !s.state.face && !live.length) { const c = scr(s.sheetPivot.getWorldPosition(new V3()).add(new V3(0, 0.02, 0))); await path([c.clone().add(new THREE.Vector2(0, H * 0.02)), c.clone().add(new THREE.Vector2(0, -H * 0.13))], 0.7); await run(0.8); continue; }
    if (/timer|\d min/.test(txt)) { const c = scr(w(hint)), turn = ['puff', 'honey'].includes(id) ? 2.6 : 2.4; await path(Array.from({ length: 16 }, (_, i) => new THREE.Vector2(c.x + Math.cos(-1.57 + i / 15 * turn) * 14, c.y + Math.sin(-1.57 + i / 15 * turn) * 14)), 1.4); await run(0.6); continue; }
    if (ges && tries % 5 !== 4) {
      const c = scr(w(ges)); if (!inside(c)) { await run(0.5); continue; } const k = ges.type, R = H * 0.16;
      if (k === 'tap') await (tries % 2 ? click(c, 0.05) : path([c, c.clone().add(new THREE.Vector2(6, 3)), c], 1.6)); else if (k === 'circle') await path(ring(c, H * (ges.size > 40 ? 0.10 : 0.05), 3), 3); else if (k === 'back-forth') await path(saw(c, R, 8), 2.6); else if (k === 'drag-up') await path(line(c.clone().add(new THREE.Vector2(0, -R * 0.4)), 0, -R), 0.7); else if (k === 'drag-down') await (tries % 2 ? click(c) : path([...line(c, 0, R), ...line(c, 0, -R)], 1.6)); else if (k === 'drag-right') await path(line(c, H * 0.55, 0), 3); else await path(line(c, k.includes('left') ? -R : R, 0), 0.8); continue;
    }
    const lab = (r) => live.find((x) => r.test(typeof x.i.label === 'function' ? x.i.label() : x.i.label));
    if (ph === 'decorate' && /bear|hedgehog/.test(id) && lab(/oven/)) {          // a real face each: eyes, a bigger nose, a smile. Hedgehogs: two ears, then chocolate eyes
      const cs = s.state.cookies, i = A.deco = (A.deco ?? -1) + 1, hog = /hedge/.test(id), c = cs[i % cs.length], rc = new THREE.Raycaster(), top = (x, z) => { const q = hog ? c.holder.getWorldPosition(new V3()).add(new V3(x, 0, z)) : c.holder.localToWorld(new V3(x, 0, z)); rc.set(q.clone().setY(q.y + 0.1), new V3(0, -1, 0)); return scr(rc.intersectObject(c.vol.mesh, false)[0]?.point || q); };
      if (i >= cs.length * (hog ? 2 : 1)) { await click(lab(/oven/).p); await run(1); continue; } if (hog && i === cs.length && lab(/choc/)) await click(lab(/choc/).p);
      for (const [x, z, h] of hog ? (i < cs.length ? [[-0.009, 0.004, 0.12], [0.009, 0.004, 0.12]] : [[-0.006, 0.013, 0.05], [0.006, 0.013, 0.05]]) : [[-0.0085, -0.002, 0.08], [0.0085, -0.002, 0.08], [0, 0.005, 0.32]]) { await click(top(x, z), h); await run(0.25); }
      if (!hog) await path([-0.005, -0.0025, 0, 0.0025, 0.005].map((x) => top(x, 0.0115 - (x * x) * 90)), 0.7); await run(0.3); continue;
    }
    if (ph === 'bake' && lab(/^timer/)) { const c = lab(/^timer/).p, r = H * 0.05; await path(Array.from({ length: 24 }, (_, i) => new THREE.Vector2(c.x + Math.cos(i * 0.105) * r, c.y + Math.sin(i * 0.105) * r)), 1.8); await run(0.6); continue; }
    if (ph === 'bake' && lab(/take them out/) && !lab(/door/)) { await run(1); continue; }
    if (ph === 'decorate' && live.length && live.every((x) => /done/.test(typeof x.i.label === 'function' ? x.i.label() : x.i.label)) && tries % 6) { const c = s.state.cookies[tries % s.state.cookies.length]; const b = new THREE.Box3().setFromObject(c.vol.mesh), q = scr(b.getCenter(new V3()).setY(b.min.y + (b.max.y - b.min.y) * 0.62)); await click(q.add(new THREE.Vector2((tries % 3 - 1) * H * 0.02, 0)), 0.12); continue; }
    if (ph === 'shape' && s.state.cookies?.some((c) => c.nosed === undefined || !c.nosed) && /hedgehog/.test(id)) {           // roll each into a ball, then pull a nose out of its near edge
      const c = s.state.cookies.find((q) => !q.busy && !q.nosed), b = c && new THREE.Box3().setFromObject(c.vol.mesh); if (c) { const m = b.getCenter(new V3());
        if (!c.domed) { await click(scr(m)); await run(1.4); } else { const e = m.clone().setZ(b.max.z - 0.0045).setY(b.min.y + (b.max.y - b.min.y) * 0.5); await path([scr(e), scr(e.clone().add(new V3(0, 0, 0.007))), scr(e.clone().add(new V3(0, 0, 0.014)))], 1.4); await run(0.5); } continue; }
    }
    if (ph === 'griddle' && s.iron) {                                                                // a full ladle each, a flick when it is brown, lift off
      const ir = s.iron.cakes, p = (c) => scr(c.holder.getWorldPosition(new V3()).add(new V3(0, 0.006, 0)));
      if (ir.length < 5 && ir.at(-1)?.pouring) { await click(p(ir.at(-1)), 1.62); await run(1.2); continue; }
      const up = ir.find((c) => !c.flipped && c.a > 0.87), off = ir.find((c) => c.flipped && !c.off && c.b > 0.45); if (up) { const q = p(up); await path([q, q.clone(), q.clone().add(new THREE.Vector2(0, -H * (tries % 2 ? 0.10 : 0.34)))], 0.55); await run(1.3); continue; } if (off) { await click(p(off)); await run(1.4); continue; }
      await run(0.6); continue;
    }
    if (ph === 'anko' && /slide off/.test(txt)) { await click(new THREE.Vector2(innerWidth / 2, H / 2), 1.95); await run(1.2); continue; }
    if (ph === 'anko' && /hold to press/.test(txt)) { await click(new THREE.Vector2(innerWidth / 2, H / 2), 0.86); await run(1.6); continue; }
    if (ph === 'face' && s.state.marks) { const m = s.state.marks.find((x) => !x.done); if (m) { if (m.kind === 'eye') await click(scr(m.at.clone())); else await path([scr(m.a.clone()), scr(m.b.clone())], 0.9); await run(0.5); continue; } await run(0.6); continue; }
    if (ph === 'almonds' && s.state.cookies) {                                                       // stroke the back of the balder ones
      const c = [...s.state.cookies].sort((p, q) => (p.almonds?.length || 0) - (q.almonds?.length || 0))[0], b = new THREE.Box3().setFromObject(c.vol.mesh), m = b.getCenter(new V3()), bk = c.back.clone().applyQuaternion(c.vol.mesh.getWorldQuaternion(new THREE.Quaternion())).setY(0).normalize(), sd = new V3(-bk.z, 0, bk.x), R = (b.max.x - b.min.x) * 0.5;
      const at = (u, v) => scr(m.clone().setY(b.max.y - 0.002 - Math.abs(v) * 0.004).addScaledVector(bk, R * u).addScaledVector(sd, R * v)); await path(Array.from({ length: 26 }, (_, i) => at(0.12 + 0.62 * i / 25, 0.55 * Math.sin(i * 1.25))), 3); await run(0.4); continue;
    }
    if (/click round/.test(txt)) {                                                                    // pencil rings on the food: the one that faces you best
      let best = null, bd = 0.2; const cam = game.engine.camera; s.k.scene.traverse((o) => { if (o.geometry?.type !== 'RingGeometry' || !o.visible || !o.parent.visible || o.userData.hit) return; const q = o.getWorldPosition(new V3()), n = new V3(0, 0, 1).transformDirection(o.matrixWorld), f = n.dot(cam.position.clone().sub(q).normalize()); if (f > bd) { bd = f; best = [o, q]; } });
      if (best && tries % 5 !== 4) { best[0].userData.hit = tries % 3 === 0; await click(scr(best[1])); await run(1.6); continue; }
    }
    const pick = (list) => list.sort((a, b) => (seen.get(a.i.obj) || 0) - (seen.get(b.i.obj) || 0))[0];
    if (hint && /hold|drag|saw|sweep|roll|pour|stir|spread|line|squeeze|scrape/.test(txt) && tries % 4 !== 3) { const c = scr(w(hint)).add(new THREE.Vector2(0, H * 0.05 * (tries % 3))); if (inside(c)) { if (/pour/.test(txt)) { await path([c, c.clone().add(new THREE.Vector2(2, 0))], 2.6); await run(1.4); continue; } await path(tries % 2 ? ring(c, H * 0.07, 3) : [...saw(c, H * 0.12, 4)], 2.8); continue; } }
    if (/squish/.test(txt)) { const f = s.k.scene.children.filter((o) => o.children[0]?.children[0]?.userData.dough && o !== s.sheetPivot).at(-1); if (f) { await click(scr(mid(f))); await run(0.6); continue; } }
    if (/pinch off/.test(txt)) { await click(scr(s.sheetPivot.getWorldPosition(new V3()).add(new V3(0.02, 0.012, 0)))); await run(1); continue; }
    if (hint && live.length) { const c = scr(w(hint)), n = live.slice().sort((a, b) => a.p.distanceTo(c) + (seen.get(a.i.obj) || 0) * 90 - b.p.distanceTo(c) - (seen.get(b.i.obj) || 0) * 90)[0]; seen.set(n.i.obj, (seen.get(n.i.obj) || 0) + 1); await click(tries % 3 === 2 && inside(c) ? c : n.p); continue; }
    if (hint) { const c = scr(w(hint)); if (inside(c)) { await click(c.add(new THREE.Vector2((tries % 5 - 2) * H * 0.02, (tries % 3) * H * 0.045))); continue; } }
    if (live.length && tries % 3) { const n = pick(live); seen.set(n.i.obj, (seen.get(n.i.obj) || 0) + 1); await click(n.p); continue; }
    const c = new THREE.Vector2(innerWidth / 2, H * (0.42 + 0.06 * (tries % 4))), f = s.state.cookies?.length ? scr(mid(s.state.cookies[tries % s.state.cookies.length].holder || s.state.cookies[0].holder)) : null, q = f && inside(f) && tries % 2 ? f : c; await (tries % 3 === 0 ? click(q) : path(tries % 2 ? ring(q, H * 0.09, 3) : saw(q, H * 0.15, 6), 2.4));
  }
  if (ph) A.log.push(`${ph} ${(clock - since).toFixed(0)}s`); console.error = err; A.end = true; return A;
};
'autoplay ready';
