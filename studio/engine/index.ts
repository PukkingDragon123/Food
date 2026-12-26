/** The engine's own process. The window asks through the parent port; nothing here can draw, and nothing in the window can reach the key. */
import { Studio } from './studio';
const port = (process as any).parentPort, say = (m: any) => port.postMessage(m); const [data, cli] = process.argv.slice(2);
process.on('unhandledRejection', (e: any) => say({ ev: 'fault', p: { text: String(e?.stack || e).slice(0, 1500) } }));
const studio = new Studio({ data, cli: cli || undefined, emit: (ev, p) => say({ ev, p }) });
port.on('message', async ({ data: m }: any) => {
  if (m.close) { try { await Promise.race([studio.close(), new Promise((r) => setTimeout(r, 5000))]); } finally { say({ closed: true }); process.exit(0); } }
  try { const f = studio.api[m.method]; if (!f) throw new Error(`The engine does not know "${m.method}".`); say({ id: m.id, ok: await f(m.args ?? {}) }); } catch (e: any) { say({ id: m.id, err: e?.message || String(e) }); }
});
say({ ready: true });
