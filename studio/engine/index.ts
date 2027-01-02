/** The engine's own process. The window asks through the parent port; nothing here can draw, and nothing in the window can reach the key. */
import { Studio } from './studio';
const port = (process as any).parentPort, say = (m: any) => port.postMessage(m); const [data, cli] = process.argv.slice(2);
process.on('unhandledRejection', (e: any) => say({ ev: 'fault', p: { text: String(e?.stack || e).slice(0, 1500) } }));
const asks = new Map<number, { ok: (v: any) => void; no: (e: Error) => void }>(); let n = 0; const window = (what: string, args: any) => new Promise<any>((ok, no) => { asks.set(++n, { ok, no }); say({ ask: n, what, args }); });
const studio = new Studio({ browser: { page: (a) => window('page', a), shot: (a) => window('shot', a), paint: (a) => window('paint', a) }, pinterest: (a) => window('pinterest', a), frame: (a) => window('hands', a), shrink: (a) => window('shrink', a), data, cli: cli || undefined, emit: (ev, p) => say({ ev, p }) });
port.on('message', async ({ data: m }: any) => {
  if (m.answer) { const w = asks.get(m.answer); asks.delete(m.answer); if (m.err !== undefined) w?.no(new Error(m.err)); else w?.ok(m.ok); return; }
  if (m.close) { try { await Promise.race([studio.close(), new Promise((r) => setTimeout(r, 5000))]); } finally { say({ closed: true }); process.exit(0); } }
  try { const f = studio.api[m.method]; if (!f) throw new Error(`The engine does not know "${m.method}".`); say({ id: m.id, ok: await f(m.args ?? {}) }); } catch (e: any) { say({ id: m.id, err: e?.message || String(e) }); }
});
say({ ready: true });
