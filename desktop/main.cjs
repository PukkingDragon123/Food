// Crumbcraft desktop shell (Windows x64 build target).
// Serves the built game from a privileged app:// origin so absolute /assets paths, module workers,
// fetch and IndexedDB saves all behave exactly as on the web build, with no local server.
const { app, BrowserWindow, protocol, net, shell, Menu } = require('electron');
const path = require('node:path');
const { pathToFileURL } = require('node:url');

const ROOT = path.join(__dirname, 'dist');
const ORIGIN = 'app://crumbcraft';
const MIME = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.wasm': 'application/wasm',
  '.glb': 'model/gltf-binary', '.gltf': 'model/gltf+json', '.bin': 'application/octet-stream',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.ktx2': 'image/ktx2',
  '.svg': 'image/svg+xml', '.hdr': 'application/octet-stream', '.exr': 'application/octet-stream',
  '.ogg': 'audio/ogg', '.mp3': 'audio/mpeg', '.wav': 'audio/wav', '.m4a': 'audio/mp4',
  '.woff2': 'font/woff2', '.woff': 'font/woff', '.ttf': 'font/ttf', '.tsv': 'text/tab-separated-values; charset=utf-8',
};

protocol.registerSchemesAsPrivileged([{
  scheme: 'app',
  privileges: { standard: true, secure: true, supportFetchAPI: true, corsEnabled: true, stream: true, codeCache: true },
}]);

// Laptops with two GPUs: render on the discrete one. Old-but-capable drivers: don't fall back to software GL.
app.commandLine.appendSwitch('force_high_performance_gpu');
app.commandLine.appendSwitch('ignore-gpu-blocklist');
app.commandLine.appendSwitch('autoplay-policy', 'no-user-gesture-required');

if (!app.requestSingleInstanceLock()) app.quit();

let win = null;

function serve() {
  protocol.handle('app', async (req) => {
    const url = new URL(req.url);
    let rel = decodeURIComponent(url.pathname);
    if (rel === '/' || rel === '') rel = '/index.html';
    const file = path.normalize(path.join(ROOT, rel));
    if (!file.startsWith(ROOT + path.sep)) return new Response('Forbidden', { status: 403 });
    try {
      const res = await net.fetch(pathToFileURL(file).toString());
      if (!res.ok) return new Response('Not found', { status: 404 });
      const type = MIME[path.extname(file).toLowerCase()] || 'application/octet-stream';
      return new Response(res.body, { status: 200, headers: { 'content-type': type, 'cache-control': 'no-cache' } });
    } catch {
      return new Response('Not found', { status: 404 });
    }
  });
}

function createWindow() {
  win = new BrowserWindow({
    width: 1600, height: 900, minWidth: 1024, minHeight: 600,
    show: false, backgroundColor: '#1b130e', title: 'Crumbcraft', autoHideMenuBar: true,
    ...(require('node:fs').existsSync(path.join(__dirname, 'icon.png')) ? { icon: path.join(__dirname, 'icon.png') } : {}),
    webPreferences: {
      contextIsolation: true, sandbox: true, nodeIntegration: false, spellcheck: false,
      backgroundThrottling: false, autoplayPolicy: 'no-user-gesture-required',
    },
  });
  Menu.setApplicationMenu(null);
  win.once('ready-to-show', () => {
    if (process.env.CRUMB_SHOT) { win.setContentSize(1280, 720); win.show(); } else { win.maximize(); win.show(); }
  });

  // keep the game on its own origin; real links (community pages, credits) open in the browser
  win.webContents.on('will-navigate', (e, url) => { if (!url.startsWith(ORIGIN)) { e.preventDefault(); if (url.startsWith('https://')) shell.openExternal(url); } });
  win.webContents.setWindowOpenHandler(({ url }) => { if (url.startsWith('https://')) shell.openExternal(url); return { action: 'deny' }; });

  win.webContents.on('before-input-event', (e, input) => {
    if (input.type !== 'keyDown') return;
    if (input.key === 'F11' || (input.alt && input.key === 'Enter')) { win.setFullScreen(!win.isFullScreen()); e.preventDefault(); }
    if (input.key === 'F12' && process.env.CRUMB_DEVTOOLS) win.webContents.toggleDevTools();
  });

  const query = process.env.CRUMB_QUERY || '';
  win.loadURL(`${ORIGIN}/index.html${query}`);

  // CI smoke test: CRUMB_SHOT=out.png captures the first ready frame, prints console output, exits
  if (process.env.CRUMB_SHOT) {
    win.webContents.on('console-message', (e) => console.log('[page]', e.level, e.message));
    win.webContents.on('render-process-gone', (_, d) => { console.log('[gone]', d.reason); app.exit(2); });
    const t0 = Date.now();
    let busy = false;
    const poll = setInterval(async () => {
      if (busy) return;
      busy = true;
      const ready = await win.webContents.executeJavaScript('!!window.__ready').catch(() => false);
      if (ready || Date.now() - t0 > 240000) {
        clearInterval(poll);
        await new Promise((r) => setTimeout(r, Number(process.env.CRUMB_WAIT || 4000)));
        const img = await win.webContents.capturePage();
        require('node:fs').writeFileSync(process.env.CRUMB_SHOT, img.toPNG());
        console.log('[shot]', ready ? 'ready' : 'timeout', `${((Date.now() - t0) / 1000).toFixed(1)}s`, img.getSize());
        app.exit(ready ? 0 : 1);
      }
      busy = false;
    }, 500);
  }
}

app.on('second-instance', () => { if (win) { if (win.isMinimized()) win.restore(); win.focus(); } });
app.whenReady().then(() => { serve(); createWindow(); });
app.on('window-all-closed', () => app.quit());
