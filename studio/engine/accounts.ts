import fs from 'node:fs'; import path from 'node:path'; import { execFile, spawn, type ChildProcess } from 'node:child_process';
import { DB, id, now } from './db'; import { claudeDir, exists, readJson } from './discovery'; import type { Account } from '../shared/types';

interface Deps { db: DB; data: string; env: () => NodeJS.ProcessEnv; cli: () => string; envKey: () => { key: string; from: string }; emit: (ch: string, p: any) => void; fallback: () => void }
const SHARED = ['projects', 'skills', 'agents', 'commands', 'plugins'], tail = (k: string) => (k.length > 20 ? k.slice(-4) : '');
/** Everyone Claude can work for: the key in Windows, the sign-in Claude Code already has, and any number of further sign-ins and keys. Which one pays is always a person's choice; nothing here hops between them by itself.
 *  A further sign-in lives in a configuration folder of its own, which is how Claude Code keeps several people signed in at once. Claude Code writes and reads the sign-in; the studio never opens it. */
export class Accounts {
  private vault = new Map<string, string>(); private going = new Map<string, { child: ChildProcess; url: string; err: string }>();
  constructor(private d: Deps) { const at = now(); for (const [k, name] of [['env', 'My API key'], ['login', 'My Claude sign-in']]) if (!d.db.get('select id from accounts where id=?', k)) d.db.insert('accounts', { id: k, name, kind: k, created: k === 'env' ? at : at + 1 }); }
  private row(k: string) { return this.d.db.get('select * from accounts where id=?', k); }
  private dir(k: string) { return k === 'login' ? '' : path.join(this.d.data, 'accounts', k); }
  /** Keys kept by Windows itself arrive here when the engine starts and live in memory only. */
  unlock(keys: Record<string, string>) { for (const [k, v] of Object.entries(keys)) this.vault.set(k, v); this.d.emit('accounts', {}); }
  key(k: string): string { const a = this.row(k); if (!a) return ''; if (a.kind === 'env') return a.ref ? (this.d.env()[a.ref] || '').trim() : this.d.envKey().key; return this.vault.get(k) || ''; }
  has(k: string) { const a = this.row(k); if (!a) return false; return a.kind === 'login' ? k === 'login' ? !!a.ok || (exists(path.join(claudeDir(), '.credentials.json')) && a.ok !== 0) : !!a.ok : !!this.key(k); }
  list(): Account[] { return this.d.db.all('select * from accounts order by created').map((a) => { const k = a.kind === 'login' ? '' : this.key(a.id), g = this.going.get(a.id); return { id: a.id, name: a.name, kind: a.kind, ready: this.has(a.id), from: a.kind === 'env' ? a.ref || this.d.envKey().from : a.kind === 'key' ? 'kept by Windows' : '', variable: a.kind === 'env' ? a.ref || 'ANTHROPIC_API_KEY' : '', tail: tail(k), who: a.who, plan: a.plan, note: a.note, ok: a.ok == null ? null : !!a.ok, checked: a.checked, limitAt: a.limitAt > now() ? a.limitAt : a.limitAt === -1 ? -1 : 0, limitText: a.limitAt > now() || a.limitAt === -1 ? a.limitText : '', signing: g ? { url: g.url } : null, own: !['env', 'login'].includes(a.id), used: a.used || {} }; }); }
  get(k: string) { return this.list().find((a) => a.id === k); }
  isLogin(k: string) { return this.row(k)?.kind === 'login'; }
  name(k: string) { return this.row(k)?.name || 'that account'; }
  rename(k: string, name: string) { if (name.trim()) this.d.db.update('accounts', k, { name: name.trim().slice(0, 60) }); this.d.emit('accounts', {}); }

  /** The surroundings Claude Code starts in for one account. Only that account's own key or sign-in is in there. */
  dress(e: any, k: string) {
    const a = this.row(k); if (!a) throw new Error('That account was removed. Choose another one under the message box.'); delete e.ANTHROPIC_AUTH_TOKEN; if (k !== 'login') for (const x of Object.keys(e)) if (/^CLAUDE_CODE_OAUTH/.test(x)) delete e[x];
    if (a.kind !== 'login') { const key = this.key(k); if (key) e.ANTHROPIC_API_KEY = key; else delete e.ANTHROPIC_API_KEY; return e; } delete e.ANTHROPIC_API_KEY; if (k !== 'login') { this.furnish(this.dir(k)); e.CLAUDE_CONFIG_DIR = this.dir(k); } return e;
  }
  /** A new sign-in shares your conversations, skills and standing instructions with the first one, so any account can pick up any work. */
  private furnish(dir: string) {
    const home = claudeDir(); fs.mkdirSync(dir, { recursive: true }); for (const s of SHARED) { const from = path.join(home, s), to = path.join(dir, s); if (s === 'projects') fs.mkdirSync(from, { recursive: true }); if (!exists(from)) continue; let st: fs.Stats | null = null; try { st = fs.lstatSync(to); } catch { /* not there yet */ } if (!st) try { fs.symlinkSync(from, to, 'junction'); } catch { /* works without */ } }
    const md = path.join(home, 'CLAUDE.md'); if (exists(md)) fs.copyFileSync(md, path.join(dir, 'CLAUDE.md')); const s = readJson(path.join(home, 'settings.json')); if (s) { delete s.apiKeyHelper; if (s.env) for (const k of Object.keys(s.env)) if (/^(ANTHROPIC|CLAUDE_CODE_OAUTH)/.test(k)) delete s.env[k]; fs.writeFileSync(path.join(dir, 'settings.json'), JSON.stringify(s, null, 2)); }
  }

  // ------------------------------------------------------------ adding, signing in, taking away
  addVariable(name: string, variable: string) { const v = variable.trim(); if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(v)) throw new Error('A variable name has letters, digits and underscores only. Paste the name here, not the key.'); const k = id(); this.d.db.insert('accounts', { id: k, name: name.trim() || v, kind: 'env', ref: v, created: now() }); this.d.emit('accounts', {}); return this.get(k); }
  addKey(k: string, name: string, key: string) { this.vault.set(k, key); this.d.db.insert('accounts', { id: k, name: name.trim() || `Key ${tail(key)}`, kind: 'key', created: now() }); this.d.emit('accounts', {}); return this.get(k); }
  addLogin(name: string, console = false) { const k = id(); this.d.db.insert('accounts', { id: k, name: name.trim() || 'Another sign-in', kind: 'login', created: now(), ok: 0 }); this.signIn(k, console); return this.get(k); }
  /** Claude Code opens the browser and waits for the person to sign in there. */
  signIn(k: string, console = false) {
    const c = this.d.cli(); if (!c) throw new Error('Claude Code itself is missing. Install the studio again.'); this.cancel(k); const e: any = this.dress({ ...this.d.env() }, k), child = spawn(c, ['auth', 'login', console ? '--console' : '--claudeai'], { env: e, windowsHide: true, stdio: ['pipe', 'pipe', 'pipe'] }), g = { child, url: '', err: '' }; this.going.set(k, g); this.d.emit('accounts', {});
    const hear = (d: any) => { const t = String(d).replace(/\x1b\[[0-9;?]*[ -/]*[@-~]/g, ''); g.err = (g.err + t).slice(-1200); const u = /https:\/\/[^\s"']+(?=\s)/.exec(g.err); if (u && !g.url) { g.url = u[0]; this.d.emit('accounts', {}); } }; child.stdout!.on('data', hear); child.stderr!.on('data', hear); child.on('error', (x) => { g.err = x.message; });
    child.on('close', async (code) => { if (this.going.get(k) !== g) return; this.going.delete(k); if (!this.row(k)) return; const v = await this.look(k); this.d.emit('accounts', { signed: v.ok ? k : undefined, failed: v.ok ? undefined : k, text: v.ok ? v.text : code ? 'The sign-in was not finished.' : v.text }); }); return this.get(k);
  }
  code(k: string, code: string) { const g = this.going.get(k); if (!g) throw new Error('That sign-in is no longer waiting. Start it again.'); g.child.stdin!.write(code.trim() + '\n'); }
  cancel(k: string) { const g = this.going.get(k); if (!g) return; this.going.delete(k); g.child.kill(); this.d.emit('accounts', {}); }
  async remove(k: string) { const a = this.row(k); if (!a || ['env', 'login'].includes(k)) throw new Error('The first two belong to this computer and stay.'); this.cancel(k); if (a.kind === 'login' && a.ok) await this.cmd(k, ['auth', 'logout']); if (a.kind === 'login') { const d = this.dir(k); for (const s of SHARED) try { if (fs.lstatSync(path.join(d, s)).isSymbolicLink()) fs.unlinkSync(path.join(d, s)); } catch { /* not linked */ } if (!SHARED.some((s) => { try { return fs.lstatSync(path.join(d, s)).isSymbolicLink(); } catch { return false; } })) fs.rmSync(d, { recursive: true, force: true }); } this.vault.delete(k); if (this.d.db.kv<any>('settings', {}).account === k) this.d.fallback(); this.d.db.run('delete from accounts where id=?', k); this.d.db.run("update convs set account='' where account=?", k); this.d.db.run("update projects set account='' where account=?", k); this.d.emit('accounts', {}); return { kind: a.kind }; }

  // ------------------------------------------------------------ is it working, and does it have anything left
  private cmd(k: string, args: string[]) { const c = this.d.cli(), e = this.dress({ ...this.d.env() }, k); return new Promise<{ code: number; out: string }>((res) => execFile(c, args, { env: e, windowsHide: true, timeout: 20000 }, (x: any, out) => res({ code: x ? 1 : 0, out: String(out) }))); }
  private async look(k: string) { if (!this.d.cli()) return { ok: false, text: 'Claude Code itself is missing. Install the studio again.' }; const r = await this.cmd(k, ['auth', 'status']); let j: any = null; try { j = JSON.parse(r.out); } catch { /* words, not data */ } const ok = !!j?.loggedIn && j.authMethod !== 'api_key' && (k === 'login' || process.platform === 'darwin' || exists(path.join(this.dir(k), '.credentials.json'))), plan = j?.subscriptionType || ''; this.d.db.update('accounts', k, { ok: ok ? 1 : 0, who: j?.email || '', plan, checked: now(), note: '' }); return ok ? { ok, text: `Signed in${j.email ? ` as ${j.email}` : ''}${plan ? `, ${plan} plan` : ''}.` } : { ok, text: k === 'login' ? 'This computer is not signed in to Claude Code yet.' : 'Not signed in yet.', fix: 'login' }; }
  /** Asks the free model list, or Claude Code's own status. Neither costs anything. */
  async check(k: string): Promise<any> {
    const a = this.row(k); if (!a) throw new Error('That account was removed.'); const at = now(); if (a.kind === 'login') { const v = await this.look(k); this.d.emit('accounts', {}); return { ...v, at }; } const key = this.key(k); if (!key) return { ok: false, at, text: a.kind === 'env' ? `No ${a.ref || 'ANTHROPIC_API_KEY'} was found on this computer.` : 'Its key could not be read back from Windows. Add it again.', fix: 'key' };
    const base = (this.d.env().ANTHROPIC_BASE_URL || 'https://api.anthropic.com').replace(/\/$/, ''); let v: any;
    try { const r = await fetch(`${base}/v1/models?limit=100`, { headers: { 'x-api-key': key, 'anthropic-version': '2023-06-01' }, signal: AbortSignal.timeout(15000) }), j: any = await r.json().catch(() => ({})); if (r.ok) { const models = (j.data || []).map((m: any) => m.id); this.d.db.setKv('models', models); this.d.db.setKv('modelNames', Object.fromEntries((j.data || []).map((m: any) => [m.id, m.display_name]))); v = { ok: true, ms: now() - at, models: models.length, text: 'Claude answered. The key works.' }; } else v = { ok: false, status: r.status, text: r.status === 401 ? 'Claude did not accept this key. It may have been deleted or copied with a piece missing.' : r.status === 403 ? 'This key is not allowed to list models. It may still work for messages.' : `Claude answered with an error (${r.status}): ${j.error?.message || 'no details'}`, fix: r.status === 401 ? 'key' : undefined }; }
    catch (e: any) { v = { ok: false, text: `Claude could not be reached: ${e.cause?.code || e.message}. Check the internet connection.` }; } this.d.db.update('accounts', k, { ok: v.ok ? 1 : 0, note: v.ok ? '' : v.text, checked: at }); this.d.emit('accounts', {}); return { ...v, at };
  }
  /** until: a moment in time, or -1 when only a person can change it, as with a key that has no credit. */
  spent(k: string, until: number, text: string) { this.d.db.update('accounts', k, { limitAt: until || now() + 3600e3, limitText: text.slice(0, 200) }); this.d.emit('accounts', {}); }
  /** How full a plan's windows are, as Claude reports it along the way. */
  meter(k: string, what: string, share: number, resets: number) { const a = this.row(k); if (!a) return; const pct = Math.round(share <= 1 ? share * 100 : share); const was = a.used?.[what]; if (was?.pct === pct && was.resets === resets && now() - (was.at || 0) < 60e3) return; this.d.db.update('accounts', k, { used: { ...a.used, [what]: { pct, resets, at: now() } } }); this.d.emit('accounts', {}); }
  /** The whole answer of a plan that was asked; it takes the place of everything seen before. */
  tell(k: string, used: Account['used']) { if (!this.row(k)) return; this.d.db.update('accounts', k, { used }); this.d.emit('accounts', {}); }
  fine(k: string) { const a = this.row(k); if (a?.limitAt) { this.d.db.update('accounts', k, { limitAt: 0, limitText: '' }); this.d.emit('accounts', {}); } }
  close() { for (const g of this.going.values()) g.child.kill(); this.going.clear(); }
}
