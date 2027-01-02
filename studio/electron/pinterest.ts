import { BrowserWindow, session, shell } from 'electron';
/** Pinterest, opened as the owner. They sign in themselves, in Pinterest's own page; the studio never sees the password and only reads what that page shows them. */
export interface Seen { img: string; link: string; title: string }
const PART = 'persist:pinterest', HOME = /^(?:[a-z]{2,3}\.|www\.)?pinterest\.(?:com|[a-z]{2,3}|co\.[a-z]{2}|com\.[a-z]{2})$/, SIGN = /^(accounts\.google\.com|(?:www|m)\.facebook\.com|appleid\.apple\.com|access\.line\.me|accounts\.youtube\.com)$/;
const hostOf = (u: string) => { try { const x = new URL(u); return x.protocol === 'https:' ? x.hostname : ''; } catch { return ''; } }, ours = (u: string) => HOME.test(hostOf(u)), may = (u: string) => ours(u) || SIGN.test(hostOf(u)) || u === 'about:blank';
/** What can be seen on the page now: each pin once, with where it leads. */
const LOOK = `(() => { const seen = new Map(); for (const i of document.querySelectorAll('img[src*="i.pinimg.com"]')) { const r = i.getBoundingClientRect(); if (r.width < 90 || r.height < 70 || /\\/(?:30|60|75)x(?:30|60|75)|_RS\\//.test(i.src)) continue; const a = i.closest('a[href*="/pin/"]') || i.closest('[data-test-id="pin"], [data-test-id="pinWrapper"], [data-grid-item]')?.querySelector('a[href*="/pin/"]'); if (!a) continue; const link = new URL(a.getAttribute('href'), location.href).href.split('?')[0]; if (!seen.has(link)) seen.set(link, { img: i.src, link, title: (i.alt || a.getAttribute('aria-label') || '').replace(/^(?:This contains(?: an image of)?:?|Image of)\\s*/i, '').replace(/\\s+pin page$/i, '').trim().slice(0, 140) }); } return [...seen.values()].slice(0, 120); })()`;
let shown: BrowserWindow | null = null, tell: () => void = () => {}; export const onPinterest = (f: () => void) => { tell = f; };
function dress(w: BrowserWindow) {
  const c = w.webContents; c.session.setPermissionRequestHandler((_c, _p, cb) => cb(false)); c.setUserAgent(c.getUserAgent().replace(/ (?:Electron|crumbcraft-studio|Crumbcraft Studio)\/\S+/gi, ''));
  c.setWindowOpenHandler(({ url }) => { if (may(url)) return { action: 'allow', overrideBrowserWindowOptions: { width: 560, height: 720, autoHideMenuBar: true, webPreferences: { partition: PART, sandbox: true, contextIsolation: true } } }; if (hostOf(url)) void shell.openExternal(url); return { action: 'deny' }; }); c.on('will-navigate', (e, url) => { if (!may(url)) { e.preventDefault(); if (hostOf(url)) void shell.openExternal(url); } });
}
const signed = async () => (await session.fromPartition(PART).cookies.get({ name: '_auth' })).some((c) => c.value === '1' && /pinterest\./.test(c.domain || ''));
const look = async (w: BrowserWindow): Promise<Seen[]> => (ours(w.webContents.getURL()) ? w.webContents.executeJavaScript(LOOK, true).catch(() => []) : []), wait = (n: number) => new Promise((r) => setTimeout(r, n));
/** One search or one board, read the way a person would: open it, scroll a little, look. */
async function read(url: string, most: number): Promise<Seen[]> {
  if (!ours(url)) throw new Error('That is not a Pinterest page.'); const w = new BrowserWindow({ width: 1360, height: 1000, show: false, webPreferences: { partition: PART, sandbox: true, contextIsolation: true } }); dress(w); w.webContents.setAudioMuted(true); w.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  try { await Promise.race([w.loadURL(url), wait(20000).then(() => { throw new Error('Pinterest did not answer in time.'); })]); const got = new Map<string, Seen>(); for (let i = 0; i < 14 && got.size < most; i++) { await wait(i < 2 ? 1200 : 800 + Math.random() * 500); for (const x of await look(w)) if (!got.has(x.link)) got.set(x.link, x); if (got.size) await w.webContents.executeJavaScript('scrollBy({ top: innerHeight * .8, behavior: "smooth" })', true).catch(() => {}); if (i > 9 && !got.size) break; } return [...got.values()].slice(0, most); } finally { if (!w.isDestroyed()) w.destroy(); }
}
export async function pinterest(a: { do: 'state' | 'open' | 'see' | 'read' | 'out'; url?: string; most?: number }): Promise<any> {
  const live = shown && !shown.isDestroyed() ? shown : null;
  if (a.do === 'state') return { on: await signed(), open: !!live, here: live ? (await look(live)).length : 0, page: live ? live.getTitle().replace(/^\(\d+\)\s*/, '') : '' };
  if (a.do === 'open') { const url = a.url && ours(a.url) ? a.url : 'https://www.pinterest.com/'; if (live) { if (a.url) await live.loadURL(url).catch(() => {}); live.show(); live.focus(); return true; } const w = shown = new BrowserWindow({ width: 1240, height: 860, title: 'Pinterest', autoHideMenuBar: true, backgroundColor: '#ffffff', webPreferences: { partition: PART, sandbox: true, contextIsolation: true } }); dress(w); w.on('closed', () => { if (shown === w) shown = null; tell(); }); w.webContents.on('did-stop-loading', () => tell()); void w.loadURL(url).catch(() => {}); tell(); return true; }
  if (a.do === 'see') { if (!live) throw new Error('The Pinterest window is not open.'); return { title: live.getTitle().replace(/^\(\d+\)\s*/, ''), url: live.webContents.getURL(), pins: await look(live) }; }
  if (a.do === 'read') { if (!(await signed())) throw new Error('SIGNED_OUT'); return { pins: await read(a.url!, Math.min(60, a.most || 30)) }; }
  if (live) live.destroy(); await session.fromPartition(PART).clearStorageData(); tell(); return true;
}
