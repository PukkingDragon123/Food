// usage: node tools/shot.cjs "<query>" out.png [waitMs] [w] [h] [evalJS]
const { chromium } = require('playwright');
(async () => {
  const [q = '', out = '/tmp/shot.png', wait = '4000', w = '1280', h = '720', js = ''] = process.argv.slice(2);
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] });
  const p = await b.newPage({ viewport: { width: +w, height: +h }, deviceScaleFactor: 1 });
  const logs = [];
  p.on('console', (m) => { if (['error', 'warning'].includes(m.type())) logs.push(m.type() + ': ' + m.text().slice(0, 300)); });
  p.on('pageerror', (e) => logs.push('PAGEERROR: ' + e.message));
  const t0 = Date.now();
  await p.goto('http://127.0.0.1:5173/' + q, { waitUntil: 'load', timeout: 120000 });
  await p.waitForFunction(() => window.__ready === true, null, { timeout: 240000 }).catch(() => logs.push('TIMEOUT waiting for __ready'));
  if (js) { try { const r = await p.evaluate(js); if (r !== undefined) console.log('eval:', JSON.stringify(r).slice(0, 500)); } catch (e) { logs.push('EVAL: ' + e.message); } }
  await p.waitForTimeout(+wait);
  await p.evaluate(() => { const c = document.getElementById('cursor'); if (c) c.style.display = 'none'; });
  await p.screenshot({ path: out });
  console.log('shot', out, ((Date.now() - t0) / 1000).toFixed(1) + 's');
  const uniq = [...new Set(logs)]; console.log(uniq.slice(0, 25).join('\n'));
  await b.close();
})();
