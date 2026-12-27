// Persistent browser for testing: the page stays loaded between commands, so nothing is paid for twice.
//   node tools/drive.cjs serve [w] [h] &            start it (port 5199)
//   node tools/drive.cjs goto "?play=roll&lite"      load a page, wait for window.__ready
//   node tools/drive.cjs save FILE "js giving base64"
//   node tools/drive.cjs eval "js expression"        runs in the page, prints JSON
//   node tools/drive.cjs shot out.png [settleFrames] hold the loop, step N frames of 1/60 s, take a picture (canvas + interface)
//   node tools/drive.cjs move x y | down | up | click x y | wheel d | key k | wait ms | size w h | logs
const http = require('http');
const PORT = +process.env.DRIVE_PORT || 5199;
const [cmd, ...args] = process.argv.slice(2);

if (cmd !== 'serve') {
  const body = JSON.stringify({ cmd, args });
  const r = http.request({ host: '127.0.0.1', port: PORT, method: 'POST', headers: { 'content-type': 'application/json', 'content-length': Buffer.byteLength(body) } }, (res) => {
    let s = ''; res.on('data', (d) => (s += d)); res.on('end', () => { console.log(s); process.exit(res.statusCode === 200 ? 0 : 1); });
  });
  r.on('error', (e) => { console.error('driver not running:', e.message); process.exit(1); });
  r.end(body);
} else (async () => {
  const { chromium } = require('playwright');
  const gl = process.env.DRIVE_GL === 'gl' ? ['--use-gl=angle', '--use-angle=gl-egl'] : ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'];
  const b = await chromium.launch({ args: [...gl, '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required', '--disable-frame-rate-limit'] });
  let logs = [];
  const p = await b.newPage({ viewport: { width: +args[0] || 1280, height: +args[1] || 720 }, deviceScaleFactor: 1 });
  p.setDefaultTimeout(280000);
  p.on('console', (m) => { if (['error', 'warning'].includes(m.type())) logs.push(m.type() + ': ' + m.text().slice(0, 400)); });
  p.on('pageerror', (e) => logs.push('PAGEERROR: ' + e.message + ' ' + (e.stack || '').split('\n').slice(1, 4).join(' | ')));
  p.on('requestfailed', (r) => logs.push('REQFAIL ' + r.url().slice(0, 160)));
  p.on('response', (r) => { if (r.status() >= 400) logs.push(r.status() + ' ' + r.url().slice(0, 160)); });
  const base = process.env.DRIVE_BASE || 'http://127.0.0.1:5173/';
  const C = {
    async goto(q = '') { logs = []; C.held = /\bhold\b/.test(q); const t = Date.now(); await p.goto(base + q, { waitUntil: 'load', timeout: 280000 }); await p.waitForFunction(() => window.__ready === true, null, { timeout: 280000 }).catch(() => logs.push('TIMEOUT __ready')); return `ready ${((Date.now() - t) / 1000).toFixed(1)}s\n` + [...new Set(logs)].slice(0, 20).join('\n'); },
    async save(file, js) { const r = await p.evaluate(js); require('fs').writeFileSync(file, Buffer.from(r, 'base64')); return file; },          // a page expression that gives base64, straight to a file
    async eval(js) { const r = await p.evaluate(js); return JSON.stringify(r)?.slice(0, 6000) ?? 'undefined'; },
    async shot(out, n = '4') {
      const ms = await p.evaluate(async (n) => {
        const e = window.game?.engine; if (!e?.step) return -1;
        const t = performance.now(); e.hold(true); for (let i = 0; i < n; i++) e.step(1 / 60, i === n - 1); return performance.now() - t;
      }, +n);
      await p.screenshot({ path: out, timeout: 120000 });
      if (!C.held) await p.evaluate(() => window.game?.engine?.hold?.(false));
      return `${out} ${ms.toFixed(0)}ms`;
    },
    // the picture without the interface, straight from the canvas: quick, whatever the page is animating
    async snap(out, n = '1') {
      const r = await p.evaluate((n) => { const e = window.game.engine, t = performance.now(); for (let i = 0; i < n; i++) e.step(1 / 60, i === n - 1); return [e.snapshot('image/jpeg', 0.93), performance.now() - t]; }, +n);
      require('fs').writeFileSync(out, Buffer.from(r[0].split(',')[1], 'base64')); return `${out} ${r[1].toFixed(0)}ms`;
    },
    async hold(v = '1') { C.held = v === '1'; await p.evaluate((v) => window.game.engine.hold(v), C.held); return 'held ' + C.held; },
    async step(n = '60', dt = '0.0166') { await p.evaluate(([n, dt]) => { const e = window.game.engine; for (let i = 0; i < n; i++) e.step(dt, false); }, [+n, +dt]); return 'ok'; },
    async move(x, y, steps = '1') { await p.mouse.move(+x, +y, { steps: +steps }); return 'ok'; },
    async down(b = 'left') { await p.mouse.down({ button: b }); return 'ok'; },
    async up(b = 'left') { await p.mouse.up({ button: b }); return 'ok'; },
    async click(x, y, b = 'left') { await p.mouse.move(+x, +y); await p.mouse.down({ button: b }); await p.mouse.up({ button: b }); return 'ok'; },
    async wheel(d) { await p.mouse.wheel(0, +d); return 'ok'; },
    async key(k, ms = '0') { await p.keyboard.down(k); if (+ms) await p.waitForTimeout(+ms); await p.keyboard.up(k); return 'ok'; },
    async keydown(k) { await p.keyboard.down(k); return 'ok'; },
    async keyup(k) { await p.keyboard.up(k); return 'ok'; },
    async wait(ms) { await p.waitForTimeout(+ms); return 'ok'; },
    async size(w, h) { await p.setViewportSize({ width: +w, height: +h }); return 'ok'; },
    async logs() { const l = [...new Set(logs)]; logs = []; return l.slice(0, 40).join('\n') || '(none)'; },
    async quit() { setTimeout(() => process.exit(0), 50); await b.close(); return 'bye'; },
  };
  http.createServer((req, res) => {
    let s = ''; req.on('data', (d) => (s += d)); req.on('end', async () => {
      try { const { cmd, args } = JSON.parse(s); const r = await C[cmd](...args); res.end(String(r)); } catch (e) { res.statusCode = 500; res.end('ERR ' + e.message); }
    });
  }).listen(PORT, '127.0.0.1', () => console.log('driver on', PORT));
})();
