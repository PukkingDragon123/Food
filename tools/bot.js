// A pair of test hands for the browser console: node tools/drive.cjs eval "$(cat tools/bot.js)"
window.bot = (() => {
  const g = () => window.game, V = (p) => (p.isObject3D ? new THREE.Box3().setFromObject(p).getCenter(new THREE.Vector3()) : Array.isArray(p) ? new THREE.Vector3(p[0], p[2], -p[1]) : p.clone());
  const step = async (s = 0.5, dt = 1 / 60) => { const e = g().engine; for (let i = 0, n = Math.ceil(s / dt); i < n; i++) { e.scene.updateMatrixWorld(); e.step(dt, false); if (i % 10 === 9) await new Promise((r) => setTimeout(r)); } e.scene.updateMatrixWorld(); await new Promise((r) => setTimeout(r)); };
  const px = (p) => { const e = g().engine; e.camera.updateMatrixWorld(); const v = V(p).project(e.camera); return { clientX: (v.x * 0.5 + 0.5) * innerWidth, clientY: (0.5 - v.y * 0.5) * innerHeight, button: 0, movementX: 0, movementY: 0 }; };
  const B = { step, px,
    async aim(p) { const w = g().walker, t = V(p), e = w.eye(), d = t.sub(e).normalize(); w.lookYaw = Math.atan2(-d.z, d.x); w.lookPitch = Math.asin(d.y); await step(0.35); },
    async walk(x, y, max = 6) { const w = g().walker, K = g().input.keys; let t = 0; for (; t < max; t += 0.1) { const dx = x - w.pos.x, dy = y - w.pos.y; if (Math.hypot(dx, dy) < 0.1) break; w.lookYaw = w.yaw = Math.atan2(dy, dx); K.add('KeyW'); await step(0.1); } K.delete('KeyW'); await step(0.3); return w.pos.toArray().map((a) => +a.toFixed(2)); },
    async click(p) { const i = g().input, w = g().walker; let e; if (w?.on && !w.still) { await B.aim(p); i.locked = false; e = { clientX: innerWidth / 2, clientY: innerHeight / 2, button: 0 }; } else e = px(p); i._setPx(e); await step(0.12); const h = i.hovered; i._down(e); await step(0.05); i._up(e); await step(0.1); return h ? (typeof h.label === 'function' ? h.label() : h.label) || 'thing' : null; },
    async drag(pts, secs = 0.6) { const i = g().input; let e = px(pts[0]); i._move(e); await step(0.1); i._down(e); const n = Math.max(1, Math.round(secs * 30)); for (let k = 1; k <= n; k++) { const u = (k / n) * (pts.length - 1), a = Math.min(pts.length - 2, Math.floor(u)), q = V(pts[a]).lerp(V(pts[a + 1]), u - a); e = px(q); i._move(e); await step(1 / 30); } i._up(e); await step(0.1); },
    press(sel) { const b = document.querySelector(sel); if (!b) return 'no ' + sel; b.click(); return 'ok'; },
  };
  return B;
})();
'bot ready';
