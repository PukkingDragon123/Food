// node tools/wardrobe/shoot.cjs [thumb=1 | thumb=id,id | looks=[{...}]&w=900&h=1000&cols=1] [out.png]
// Photographs the wardrobe for the shop drawer (assets_src/ui/out/i_w_*.png), or a contact sheet of looks.
const { chromium } = require('playwright'), http = require('http'), fs = require('fs'), path = require('path');
const root = path.resolve(__dirname, '../..'), [,, q = 'thumb=1', shot = 'looks.png'] = process.argv;
(async () => {
const out = await (await import('vite')).build({ root, configFile: false, publicDir: false, logLevel: 'error', build: { write: false, minify: false, target: 'esnext', lib: { entry: path.join(__dirname, 'studio.js'), formats: ['es'], fileName: 's' } } }), js = [out].flat()[0].output[0].code;
const web = http.createServer((r, s) => { const u = decodeURI(r.url.split('?')[0]); if (u === '/') return s.setHeader('content-type', 'text/html').end('<!doctype html><body><script type="module" src="/s.js"></script>'); if (u === '/s.js') return s.setHeader('content-type', 'text/javascript').end(js); const f = path.join(root, 'public', path.normalize(u)); fs.readFile(f, (e, d) => { if (e) s.statusCode = 404; s.end(d); }); }).listen(0, '127.0.0.1', async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] }), p = await b.newPage({ viewport: { width: 1000, height: 700 } }); p.on('pageerror', (e) => console.log('ERR', String(e).slice(0, 500)));
  try {
    await p.goto(`http://127.0.0.1:${web.address().port}/?${q}`); await p.waitForFunction(() => window.done, null, { timeout: 85000 }); const o = await p.evaluate(() => window.out);
    if (o) { for (const k in o) fs.writeFileSync(path.join(root, 'assets_src/ui/out', `i_w_${k}.png`), Buffer.from(o[k].split(',')[1], 'base64')); console.log(Object.keys(o).length, 'pictures'); } else { await (await p.$('canvas')).screenshot({ path: shot, omitBackground: true }); console.log(shot); }
  } catch (e) { console.log('FAIL', String(e).slice(0, 300)); process.exitCode = 1; } finally { await b.close(); web.close(); }
});
})();
