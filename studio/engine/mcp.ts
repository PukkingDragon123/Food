import { Client } from '@modelcontextprotocol/sdk/client/index.js'; import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js'; import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js'; import { SSEClientTransport } from '@modelcontextprotocol/sdk/client/sse.js';
import { createHash } from 'node:crypto'; import type { McpServerConfig } from '@anthropic-ai/claude-agent-sdk';
import { DB, id, now } from './db'; import { mcpConfigs, samePath } from './discovery'; import { tokensOf } from './models'; import type { McpServer, Project } from '../shared/types';

const WIN = process.platform === 'win32', SECRET = /(key|token|secret|password|passwd|auth|credential|cookie|bearer)/i;
export const PRESETS = [
  { name: 'Blender', about: 'Model, texture, light and render in an open Blender. Needs the BlenderMCP add-on switched on, and uv installed.', config: { command: 'uvx', args: ['blender-mcp'] }, icon: 'i_d_elephant' },
  { name: 'Roblox_Studio', about: "Studio's own server. In Studio: Assistant settings, MCP Servers, Enable Studio as MCP server.", config: { command: 'cmd.exe', args: ['/c', '%LOCALAPPDATA%\\Roblox\\mcp.bat'] }, icon: 'i_d_home' },
  { name: 'Browser', about: 'A real browser for testing web games and reading pages. Needs Node.js.', config: { command: 'npx', args: ['-y', '@playwright/mcp@latest'] }, icon: 'i_d_tv' },
  { name: 'Files', about: 'Reaches one folder outside the project. Change the last line to the folder you want.', config: { command: 'npx', args: ['-y', '@modelcontextprotocol/server-filesystem', 'C:\\'] }, icon: 'i_d_drawers' },
];
/** npx and uvx are .cmd files on Windows, which only cmd can start; %NAMES% are filled in the way a shortcut would. */
export function launchable(c: any): McpServerConfig {
  if (!c.command) return { type: c.type === 'sse' ? 'sse' : 'http', url: fill(c.url), ...(c.headers ? { headers: map(c.headers) } : {}) } as any; let command = fill(c.command), args = (c.args || []).map(fill);
  if (WIN && /^(npx|npm|pnpm|yarn|bunx)(\.cmd)?$/i.test(command)) { args = ['/c', command, ...args]; command = 'cmd.exe'; } return { type: 'stdio', command, args, ...(c.env ? { env: map(c.env) } : {}) };
}
const fill = (s: string) => String(s).replace(/%([A-Za-z_][\w()]*)%/g, (m, k) => process.env[k] ?? m).replace(/\$\{([A-Za-z_]\w*)(?::-([^}]*))?\}/g, (m, k, d) => process.env[k] ?? d ?? m), map = (o: any) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, fill(String(v))]));
const safeName = (n: string) => n.replace(/[^\w-]/g, '_').slice(0, 60);
/** What the windows may see of a config: names of secrets, never their values. */
function veil(c: any) { const o = structuredClone(c), secrets: string[] = []; for (const f of ['env', 'headers']) for (const k in o[f] || {}) if (SECRET.test(k) || SECRET.test(f) || f === 'headers') { secrets.push(k); o[f][k] = '••••••'; } if (Array.isArray(o.args)) o.args = o.args.map((a: string, i: number) => { const v = /^(--?[\w-]*(?:key|token|secret|password)[\w-]*=)(.+)/i.exec(a); if (v) { secrets.push(v[1]); return v[1] + '••••••'; } if (i && /^--?[\w-]*(key|token|secret|password)[\w-]*$/i.test(o.args[i - 1])) { secrets.push(o.args[i - 1]); return '••••••'; } return a; }); if (o.url) o.url = o.url.replace(/([?&][\w-]*(?:key|token|secret)[\w-]*=)[^&]+/gi, '$1••••••').replace(/\/\/[^/@]+@/, '//••••••@'); return { config: o, secrets }; }

export class Mcp {
  private state = new Map<string, Partial<McpServer>>(); private live = new Map<string, Client>();
  constructor(private db: DB, private projects: () => Project[], private changed: () => void) {}
  log(server: string, level: string, text: string) { this.db.insert('mcplog', { ts: now(), server, level, text: text.slice(0, 2000) }); this.db.run('delete from mcplog where id < (select max(id)-4000 from mcplog)'); }
  logs(server?: string) { return server ? this.db.all('select * from mcplog where server=? order by id desc limit 200', server) : this.db.all('select * from mcplog order by id desc limit 200'); }

  private raw() {
    const own = this.db.all('select * from mcp'), out: (McpServer & { real: any })[] = [], seen = new Set<string>();
    const push = (o: any) => { const v = veil(o.config), last = this.state.get(o.id) || o.last || {}; out.push({ tools: [], status: 'unknown', ...last, id: o.id, name: o.name, config: v.config, secrets: v.secrets, real: o.config, origin: o.origin, originPath: o.originPath || '', enabled: o.enabled, projectPath: o.projectPath, editable: o.editable, ...(o.enabled ? {} : { status: 'off' }) } as any); };
    for (const s of own.filter((x) => x.origin === 'studio')) push({ ...s, editable: true });
    for (const f of mcpConfigs(this.projects())) { const k = createHash('md5').update(`${f.name}|${JSON.stringify(f.config)}|${f.projectPath || ''}`).digest('hex'); if (seen.has(k)) continue; seen.add(k); const over = own.find((x) => x.id === k); push({ ...f, id: k, enabled: over ? over.enabled : !f.config.disabled, last: over?.last, editable: false }); }
    return out;
  }
  list(): McpServer[] { return this.raw().map(({ real, ...s }) => s as McpServer); }
  /** The servers one project's agent is given: switched on, meant for this folder, one per name. */
  forProject(p: Project): Record<string, McpServerConfig> { const out: Record<string, McpServerConfig> = {}; for (const s of this.raw()) if (s.enabled && (!s.projectPath || samePath(s.projectPath, p.path)) && !p.mcpOff.includes(s.name)) out[safeName(s.name)] ??= launchable(s.real); return out; }
  save(o: { id?: string; name: string; config: any; projectPath?: string | null }) {
    const name = o.name.trim(); if (!name) throw new Error('Give the server a name.'); if (!o.config?.command && !o.config?.url) throw new Error('A server needs a command to run, or a web address.'); if (o.config.url && !/^https?:\/\//i.test(o.config.url)) throw new Error('The address must begin with http:// or https://.');
    const old = o.id ? this.raw().find((s) => s.id === o.id) : null, config = structuredClone(o.config);
    if (old) for (const f of ['env', 'headers']) for (const k in config[f] || {}) if (/^•+$/.test(config[f][k]) && old.real[f]?.[k] !== undefined) config[f][k] = old.real[f][k];                                              // an untouched secret keeps its value
    if (old && Array.isArray(config.args)) config.args = config.args.map((a: string, i: number) => (a.includes('••••••') ? old.real.args?.[i] ?? a : a)); if (old && config.url?.includes('••••••')) config.url = old.real.url;
    const row = { id: old?.editable ? old.id : id(), name, config, enabled: true, origin: 'studio', projectPath: o.projectPath ?? null, last: {} }; if (old && !old.editable) this.toggle(old.id, false); this.db.insert('mcp', row); this.state.delete(row.id); this.changed(); return row.id;
  }
  toggle(k: string, on: boolean) { const s = this.raw().find((x) => x.id === k); if (!s) return; if (s.editable) this.db.run('update mcp set enabled=? where id=?', on ? 1 : 0, k); else this.db.insert('mcp', { id: k, name: s.name, config: {}, enabled: on, origin: 'elsewhere', projectPath: s.projectPath, last: this.state.get(k) || {} }); this.log(s.name, 'info', on ? 'Switched on' : 'Switched off'); this.changed(); }
  remove(k: string) { this.db.run("delete from mcp where id=? and origin='studio'", k); this.state.delete(k); this.changed(); }

  /** Starts the server for a moment, asks what it can do, and closes it again. No model is involved, so it is free. */
  async check(k: string): Promise<McpServer> {
    const s = this.raw().find((x) => x.id === k); if (!s) throw new Error('That server is no longer listed.'); const set = (p: Partial<McpServer>) => { this.state.set(k, { ...this.state.get(k), ...p }); this.changed(); }; set({ status: 'checking', error: undefined });
    const c: any = launchable(s.real), t0 = now(); let err = ''; const client = new Client({ name: 'crumbcraft-studio', version: '1.0.0' }); let tr: any;
    try {
      tr = c.type === 'stdio' ? new StdioClientTransport({ command: c.command, args: c.args, env: { ...(process.env as any), ANTHROPIC_API_KEY: '', ...c.env }, stderr: 'pipe' }) : c.type === 'sse' ? new SSEClientTransport(new URL(c.url), { requestInit: { headers: c.headers } }) : new StreamableHTTPClientTransport(new URL(c.url), { requestInit: { headers: c.headers } });
      tr.stderr?.on('data', (d: Buffer) => { err = (err + d).slice(-1500); }); this.live.set(k, client); await limit(client.connect(tr), 45000, 'It did not answer within 45 seconds.');
      const l = client.getServerCapabilities()?.tools ? await limit(client.listTools(), 15000, 'It connected but would not list its tools.') : { tools: [] }, tools = l.tools.map((x: any) => ({ name: x.name, description: x.description || '', tokens: tokensOf(JSON.stringify({ n: x.name, d: x.description, i: x.inputSchema })) }));
      set({ status: 'connected', tools, ms: now() - t0, checked: now(), version: client.getServerVersion()?.version, error: undefined }); this.log(s.name, 'info', `Healthy: ${tools.length} ${tools.length === 1 ? 'tool' : 'tools'} in ${now() - t0} ms`);
    } catch (e: any) { const msg = explain(e, c, err); set({ status: /401|unauthor/i.test(String(e?.message)) ? 'needs-auth' : 'failed', error: msg, checked: now(), ms: now() - t0 }); this.log(s.name, 'error', `${msg}${err ? `\n${err.trim().slice(-600)}` : ''}`); }
    finally { this.live.delete(k); await client.close().catch(() => {}); }
    const st = this.state.get(k); this.db.run('update mcp set last=? where id=?', JSON.stringify(st), k); return this.list().find((x) => x.id === k)!;
  }
  /** News from a running agent about the servers it holds. */
  seen(names: { name: string; status: string; error?: string }[]) { for (const n of names) { const s = this.raw().find((x) => safeName(x.name) === n.name && x.enabled); if (!s) continue; const was = this.state.get(s.id)?.status, st = n.status === 'pending' ? 'checking' : n.status; if (was !== st) { this.state.set(s.id, { ...this.state.get(s.id), status: st as any, error: n.error }); if (st !== 'checking') this.log(s.name, st === 'connected' ? 'info' : 'error', st === 'connected' ? 'Connected to an agent' : n.error || st); this.changed(); } } }
  async stop() { for (const c of this.live.values()) await c.close().catch(() => {}); }
}
const limit = <T,>(p: Promise<T>, ms: number, why: string) => { let t: any; return Promise.race([p, new Promise<never>((_, r) => { t = setTimeout(() => r(new Error(why)), ms); })]).finally(() => clearTimeout(t)); };
function explain(e: any, c: any, err: string) { const m = String(e?.message || e); if (/ENOENT|not recognized|not found/i.test(m + err)) { const what = c.args?.[0] === '/c' ? c.args[1] : c.command; return `${what} is not on this computer${/uvx?/.test(what) ? '. Install uv from docs.astral.sh/uv' : /npx/.test(what) ? '. Install Node.js from nodejs.org' : ', or the path is wrong'}.`; } if (/ECONNREFUSED|fetch failed/i.test(m)) return `Nothing is answering at ${c.url}. Start the program it belongs to first.`; if (/Connection closed/i.test(m)) return 'It started and then stopped by itself. Its own last words are in the log.'; return m.slice(0, 300); }
