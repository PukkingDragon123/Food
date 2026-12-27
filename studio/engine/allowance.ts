import fs from 'node:fs'; import { query, type Options } from '@anthropic-ai/claude-agent-sdk';
import { DB, day, now } from './db'; import type { Accounts } from './accounts'; import type { Budget } from './budget'; import type { Projects } from './projects'; import type { Ask, Settings } from '../shared/types'; import { SKIP } from './discovery';
import { due, purseLeft, spans, starters, stateOf, type Allowed, type Choice, type Purse, type Whole } from '../shared/allowance';

interface Deps { db: DB; accounts: Accounts; budget: Budget; projects: Projects; settings: () => Settings; env: (k: string) => NodeJS.ProcessEnv; cli: () => string; data: string; spawner: () => Options['spawnClaudeCodeProcess']; asks: () => Ask[]; rescue: () => any[]; emit: (ch: string, p: any) => void }
const REST = 3 * 60e3, SLOW = 15e3, note = (k: string) => `allow:${k}`;
/** What every account has left. A key is counted here, from the studio's own ledger. A plan is asked: Claude Code can tell how full its windows are without a word being sent to a model, so looking is free. */
export class Allowance {
  private asked = new Map<string, number>(); private going = new Map<string, Promise<void>>();
  constructor(private d: Deps) {}
  view(): Whole {
    const s = this.d.settings(), all = this.d.budget.sum("day=? and job=''", day()), since = day(now() - 29 * 864e5), credit = this.d.budget.credit(), limit = s.limits.daily;
    const rows = this.d.accounts.list().map((a): Allowed => {
      const mine = a.id === 'env' ? "(account=? or account='')" : 'account=?', c = credit && credit.account === a.id ? { amount: credit.amount, left: Math.max(0, credit.left), resets: credit.resets, label: credit.label } : null, k = this.d.db.kv<any>(note(a.id), {});
      const purse: Purse | null = a.kind === 'login' ? null : { today: this.d.budget.sum(`day=? and ${mine}`, day(), a.id), all, month: this.d.budget.sum(`day>=? and ${mine}`, since, a.id), limit, left: purseLeft(all, limit, c), credit: c }, l = a.kind === 'login' ? spans(a.used) : [];
      return { id: a.id, name: a.name, kind: a.kind, own: a.own, plan: a.plan, who: a.who, tail: a.tail, ready: a.ready, pays: s.account === a.id, state: stateOf(a, l, purse, s.limits), spans: l, extra: a.kind === 'login' ? k.extra || null : null, purse, until: a.limitAt, seen: Math.max(0, ...l.map((x) => x.at)), can: a.kind === 'login' && a.ready && !k.mute, asking: this.going.has(a.id), note: a.kind === 'login' ? k.note || '' : a.note };
    });
    return { rows, today: all, limit, left: rows.find((r) => r.pays)?.purse?.left ?? (limit > 0 ? Math.max(0, limit - all) : null) };
  }
  /** Asks the plans again. By itself only every few minutes; when you press for it, at once. */
  async ask(k?: string, press = false) {
    const l = this.d.accounts.list().filter((a) => a.kind === 'login' && a.ready && !a.signing && (!k || a.id === k) && (press || now() - (this.asked.get(a.id) || 0) > REST)); await Promise.all(l.map((a) => { let g = this.going.get(a.id); if (!g) { this.asked.set(a.id, now()); g = this.read(a.id).finally(() => { this.going.delete(a.id); this.d.emit('allowance', {}); }); this.going.set(a.id, g); this.d.emit('allowance', {}); } return g; })); return this.view();
  }
  private async read(k: string) {
    const was = this.d.db.kv<any>(note(k), {}), keep = (p: any) => this.d.db.setKv(note(k), { ...was, note: '', mute: false, ...p }); if (!this.d.cli()) return keep({ note: 'Claude Code itself is missing. Install the studio again.' }); const ac = new AbortController(); let end = () => {}, t: any;
    // a conversation nobody ever says anything in: it starts, answers this one question from the account's own page, and closes
    const silent = (async function* () { await new Promise<void>((r) => { end = r; }); })() as AsyncGenerator<never>, q = query({ prompt: silent, options: { env: this.d.env(k) as any, cwd: this.d.data, tools: [], mcpServers: {}, strictMcpConfig: true, settingSources: [], persistSession: false, systemPrompt: { type: 'custom', prompt: '.' }, permissionMode: 'dontAsk', pathToClaudeCodeExecutable: this.d.cli(), spawnClaudeCodeProcess: this.d.spawner(), abortController: ac } }), read = (async () => { for await (const _ of q) { /* nothing is said */ } })(); read.catch(() => {});
    try {
      const f = (q as any).usage_EXPERIMENTAL_MAY_CHANGE_DO_NOT_RELY_ON_THIS_API_YET; if (typeof f !== 'function') return keep({ mute: true, note: 'This version of Claude Code cannot be asked. It shows after a message.' });
      const u: any = await Promise.race([f.call(q, { skipBehaviors: true }), read.then(() => { throw new Error('closed'); }), new Promise((_, no) => { t = setTimeout(() => no(new Error('slow')), SLOW); })]);
      if (!u?.rate_limits_available) return keep({ note: Object.keys(this.d.accounts.get(k)?.used || {}).length ? 'It does not say how much is left just now. This is what was seen last.' : 'This sign-in does not say how much is left. It shows after a message.' }); if (!u.rate_limits) return keep({ note: 'Claude did not answer just now. This is what was seen last.' });
      const { windows, extra } = heard(u.rate_limits, now()); this.d.accounts.tell(k, windows); keep({ extra, at: now() });
    } catch { keep({ note: 'Claude could not be asked just now. This is what was seen last.' }); } finally { clearTimeout(t); end(); ac.abort(); }
  }
}
/** The answer to "how full is this plan", brought into the studio's own shape. Shares come as 0 to 100 here, unlike along the way, where they come as 0 to 1. */
export function heard(r: any, at: number) {
  const windows: Record<string, { pct: number; resets: number; at: number; label?: string }> = {}, put = (id: string, w: any, label?: string) => { if (w && Number.isFinite(w.utilization)) windows[id] = { pct: Math.max(0, Math.min(100, Math.round(w.utilization))), resets: w.resets_at ? Date.parse(w.resets_at) || 0 : 0, at, ...(label ? { label } : {}) }; };
  for (const [k, w] of Object.entries<any>(r || {})) if (/^(five_hour|seven_day)/.test(k)) put(k, w); for (const m of r?.model_scoped || []) if (m?.display_name && !windows[`seven_day_${String(m.display_name).toLowerCase()}`]) put(`week:${m.display_name}`, m, `This week, ${m.display_name}`);
  const e = r?.extra_usage, extra = e?.is_enabled && e.used_credits != null ? { on: true, used: e.used_credits / 100, limit: (e.monthly_limit || 0) / 100, money: e.currency || 'USD' } : null; return { windows, extra };
}

// ------------------------------------------------------------ opening your projects with the studio
/** Makes the projects you work on ready while you hang up your coat: their index is brought up to date and kept so. It reads files and asks nobody. */
export class Start {
  private eyes = new Map<string, { w: fs.FSWatcher; t: any; last: number }>();
  constructor(private d: Deps) {}
  private picks() { return this.d.db.kv<Record<string, Choice>>('start', {}); }
  list() { return starters(this.d.projects.list() as any, this.picks(), (f) => fs.existsSync(f)); }
  set(a: { id: string; on?: boolean | null; when?: 'start' | 'button'; drop?: string }) { const all = this.picks(), c = { ...all[a.id] }; if ('on' in a) c.on = a.on; if (a.when) c.when = a.when; if (a.drop) c.files = (c.files || []).filter((f) => f !== a.drop); this.d.db.setKv('start', { ...all, [a.id]: c }); this.d.emit('start', {}); return this.list(); }
  /** Only the shell calls this, with what was picked in Windows' own window, so nothing else can put a file on the list. */
  add(k: string, files: string[]) { const all = this.picks(), c = all[k] || {}; this.d.projects.get(k); this.d.db.setKv('start', { ...all, [k]: { ...c, files: [...new Set([...(c.files || []), ...files])].slice(0, 12) } }); this.d.emit('start', {}); return this.list(); }
  files(k: string) { return this.list().find((p) => p.id === k)?.files || []; }
  due(bootAt: number) { return this.d.settings().openProjects ? due(this.list(), this.d.db.kv('start:done', {}), bootAt) : []; }
  done(files: string[]) { const o = this.d.db.kv<Record<string, number>>('start:done', {}), old = now() - 90 * 864e5; for (const f in o) if (o[f] < old) delete o[f]; for (const f of files) o[f] = now(); this.d.db.setKv('start:done', o); }
  /** One project after the other, so the disk stays free for you. */
  async ready(ids: string[]) { for (const k of ids) { try { await this.d.projects.scan(k); this.watch(k); this.d.emit('readied', { id: k }); } catch { this.d.emit('readied', { id: k, bad: true }); } } this.d.emit('projects', {}); return ids.length; }
  /** Files saved in Roblox Studio, Blender or an editor find their way into the project's index by themselves. */
  watch(k: string) {
    if (this.eyes.has(k) || this.eyes.size >= 12) return; const p = this.d.projects.get(k); let w: fs.FSWatcher; try { w = fs.watch(p.path, { recursive: true, persistent: false }); } catch { return; } const e = { w, t: null as any, last: 0 }; this.eyes.set(k, e); w.on('error', () => this.blind(k));
    w.on('change', (_c, f) => { if (e.t || !f || String(f).split(/[\\/]/).some((x) => SKIP.test(x) || (x.startsWith('.') && x !== '.claude'))) return; e.t = setTimeout(async () => { e.t = null; e.last = now(); try { await this.d.projects.scan(k); this.d.emit('projects', {}); } catch { this.blind(k); } }, Math.max(4000, e.last + 30e3 - now())); e.t.unref?.(); });
  }
  private blind(k: string) { const e = this.eyes.get(k); if (!e) return; this.eyes.delete(k); clearTimeout(e.t); try { e.w.close(); } catch { /* already */ } }
  only(ids: string[]) { for (const k of [...this.eyes.keys()]) if (!ids.includes(k)) this.blind(k); }
  /** What waits for a person: questions, finished work to look at, and work that stopped somewhere else. */
  waiting() {
    const db = this.d.db, name = (k: string | null) => (k ? db.get('select name from projects where id=?', k)?.name || '' : ''), asks = this.d.asks(), look = db.all("select t.id, t.title, t.status, t.projectId, p.name from tasks t join projects p on p.id=t.projectId where t.status in ('review','failed') and p.archived=0 order by t.finished desc limit 40");
    const halted = this.d.rescue().filter((h) => h.halt && !h.taken).map((h) => ({ id: h.id, title: h.title, until: h.halt.until || 0, projectId: h.projectId, name: name(h.projectId) })), cut = db.all("select c.id, c.title, c.projectId, c.role, p.name from convs c join projects p on p.id=c.projectId where c.interrupted=1 and p.archived=0 order by c.updated desc limit 20");
    return { asks: asks.map((a) => ({ id: a.id, title: a.title, convId: a.convId, projectId: a.projectId, name: name(a.projectId) })), look, halted, cut };
  }
  close() { for (const k of [...this.eyes.keys()]) this.blind(k); }
}
