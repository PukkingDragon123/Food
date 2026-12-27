// Plays a dish through with the mouse, the way the hints ask for it. Needs tools/bot.js on the page and ?play=1&hold.
//   autoplay('bear', 'unpack')  ->  poll window.auto for { log, phase, done, stuck }
window.autoplay = async (id, from = 'unpack', { limit = 150 } = {}) => {
  const g = window.game, L = g.life, B = window.bot, I = g.input, A = window.auto = { id, log: [], phase: null, done: null, stuck: null, errors: [] }, V3 = THREE.Vector3;
  const err = console.error; console.error = (...a) => { A.errors.push(a.map((x) => x?.stack || String(x)).join(' ').slice(0, 300)); err(...a); };
  let clock = 0; const run = async (s) => { for (let t = 0; t < s; t += 0.1) { await B.step(0.1); clock += 0.1; await new Promise((r) => setTimeout(r, 0)); } };
  const at = (p) => ({ clientX: p.x, clientY: p.y, button: 0 }), scr = (w) => { const e = B.px(w); return new THREE.Vector2(e.clientX, e.clientY); }, inside = (p) => p.x > 4 && p.y > 4 && p.x < innerWidth - 4 && p.y < innerHeight - 4;
  const click = async (p, hold = 0.05) => { I._move(at(p)); await run(0.2); I._down(at(p)); await run(hold); I._up(at(p)); await run(0.2); };
  const path = async (pts, secs) => { I._move(at(pts[0])); await run(0.15); I._down(at(pts[0])); await run(0.05); const n = Math.ceil(secs / 0.05); for (let i = 1; i <= n; i++) { const u = i / n * (pts.length - 1), k = Math.min(pts.length - 2, u | 0), q = pts[k].clone().lerp(pts[k + 1], u - k); I._move(at(q)); await B.step(0.05); clock += 0.05; if (i % 4 === 0) await new Promise((r) => setTimeout(r, 0)); } I._up(at(pts.at(-1))); await run(0.2); };
  const ring = (c, r, turns = 2) => Array.from({ length: 24 * turns + 1 }, (_, i) => new THREE.Vector2(c.x + Math.cos(i / 24 * 6.283) * r, c.y + Math.sin(i / 24 * 6.283) * r)), saw = (c, r, n = 6) => Array.from({ length: n * 2 + 1 }, (_, i) => new THREE.Vector2(c.x + (i % 2 ? r : -r), c.y)), line = (c, x, y) => [new THREE.Vector2(c.x - x, c.y - y), new THREE.Vector2(c.x + x, c.y + y)];
  const mid = (o) => new THREE.Box3().setFromObject(o).getCenter(new V3());
  await L.clear(); const dish = L.cook(id, from); dish.then((r) => { A.done = r; });
  let ph = null, since = 0, tries = 0; const seen = new Map(), t0 = performance.now(); A.wall = () => ((performance.now() - t0) / 1000) | 0;
  while (!A.done && !A.stop) {
    const s = g.session; if (s.phase !== ph) { if (ph) A.log.push(`${ph} ${(clock - since).toFixed(0)}s`); ph = A.phase = s.phase; since = clock; tries = 0; seen.clear(); } if (clock - since > limit) { A.stuck = ph; break; }
    A.t = clock | 0; await run(0.5); tries++;
    const items = [...g.overlay.items], ges = items.filter((i) => i.kind === 'gesture').at(-1), hint = items.filter((i) => i.kind === 'hint').at(-1), w = (i) => (typeof i.anchor === 'function' ? i.anchor() : i.anchor), H = innerHeight;
    const live = I.items.filter((i) => i.obj.visible && (!i.enabled || i.enabled()) && i.onClick).map((i) => ({ i, p: scr(mid(i.obj)) })).filter((x) => inside(x.p)), txt = (hint?.el?.textContent || '').toLowerCase(); A.last = `${ges?.type || '-'} | ${txt.slice(0, 40)} | ${live.map((x) => typeof x.i.label === 'function' ? x.i.label() : x.i.label).slice(0, 6).join(',')}`;
    const btn = document.querySelector('.viewfinder .shutter, .viewfinder button, .card .ice, .result button, .again button'); if (btn && btn.offsetParent) { btn.click(); await run(0.6); continue; }
    if (ges && tries % 5 !== 4) {
      const c = scr(w(ges)); if (!inside(c)) { await run(0.5); continue; } const k = ges.type, R = H * 0.16;
      if (k === 'tap') await (tries % 2 ? click(c, 0.05) : path([c, c.clone().add(new THREE.Vector2(6, 3)), c], 1.6)); else if (k === 'circle') await path(ring(c, H * (ges.size > 40 ? 0.10 : 0.05), 3), 3); else if (k === 'back-forth') await path(saw(c, R, 8), 2.6); else if (k === 'drag-up') await path(line(c.clone().add(new THREE.Vector2(0, -R * 0.4)), 0, -R), 0.7); else if (k === 'drag-down') await (tries % 2 ? click(c) : path([...line(c, 0, R), ...line(c, 0, -R)], 1.6)); else if (k === 'drag-right') await path(line(c, H * 0.55, 0), 3); else await path(line(c, k.includes('left') ? -R : R, 0), 0.8); continue;
    }
    const pick = (list) => list.sort((a, b) => (seen.get(a.i.obj) || 0) - (seen.get(b.i.obj) || 0))[0];
    if (hint && /hold|drag|saw|sweep|roll|pour|stir|spread|line|squeeze|scrape/.test(txt) && tries % 4 !== 3) { const c = scr(w(hint)).add(new THREE.Vector2(0, H * 0.05 * (tries % 3))); if (inside(c)) { if (/pour/.test(txt)) { await path([c, c.clone().add(new THREE.Vector2(2, 0))], 2.6); await run(1.4); continue; } await path(tries % 2 ? ring(c, H * 0.07, 3) : [...saw(c, H * 0.12, 4)], 2.8); continue; } }
    if (hint && live.length) { const c = scr(w(hint)), n = live.slice().sort((a, b) => a.p.distanceTo(c) + (seen.get(a.i.obj) || 0) * 90 - b.p.distanceTo(c) - (seen.get(b.i.obj) || 0) * 90)[0]; seen.set(n.i.obj, (seen.get(n.i.obj) || 0) + 1); await click(tries % 3 === 2 && inside(c) ? c : n.p); continue; }
    if (hint) { const c = scr(w(hint)); if (inside(c)) { await click(c.add(new THREE.Vector2((tries % 5 - 2) * H * 0.02, (tries % 3) * H * 0.045))); continue; } }
    if (live.length && tries % 3) { const n = pick(live); seen.set(n.i.obj, (seen.get(n.i.obj) || 0) + 1); await click(n.p); continue; }
    if (ph === 'knead' && s.sheetPivot) { const c = scr(s.sheetPivot.getWorldPosition(new V3())); await path(line(c, 0, -H * 0.10), 0.7); await run(0.8); continue; }
    const c = new THREE.Vector2(innerWidth / 2, H * (0.42 + 0.06 * (tries % 4))), f = s.state.cookies?.length ? scr(mid(s.state.cookies[tries % s.state.cookies.length].holder || s.state.cookies[0].holder)) : null, q = f && inside(f) && tries % 2 ? f : c; await (tries % 3 === 0 ? click(q) : path(tries % 2 ? ring(q, H * 0.09, 3) : saw(q, H * 0.15, 6), 2.4));
  }
  if (ph) A.log.push(`${ph} ${(clock - since).toFixed(0)}s`); console.error = err; A.end = true; return A;
};
'autoplay ready';
