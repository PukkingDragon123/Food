import { DB, day, now } from './db';
import type { Limits, Settings, Tokens } from '../shared/types';

export const DEFAULTS: Settings = {
  setup: false, account: 'env', limits: { message: 5, session: 10, project: 60, daily: 15, warnAt: 0.8, confirmOver: 1 }, credit: { amount: 0, resetDay: 1, setAt: 0, baseline: 0, label: '', account: 'env' },
  art: true, background: false, sounds: 0.5, reduced: false, roam: true, quality: 'auto', scale: 1, wear: {}, learn: 'local', idleMinutes: 10, router: 'full', bypassUnlocked: false, web: 'open', notify: true, utility: 'claude-haiku-5-5', roots: [], light: 'auto', room: [], proof: true, opening: 'stay', openProjects: false, atOnce: 3, handin: { auto: true, read: false, again: 0 }, tour: { asked: false, done: [], at: '' },
};
export class BudgetError extends Error { constructor(public scope: string, public spent: number, public limit: number) { super(scope === 'big job' ? `This big job has used up its $${limit.toFixed(2)} ($${spent.toFixed(2)} spent). Give it more on the Board to go on.` : `The ${scope} limit of $${limit.toFixed(2)} is reached ($${spent.toFixed(2)} used). Raise it in Spending to go on.`); this.name = 'BudgetError'; } }

export class Budget {
  /** The most one run of a repeated task may cost, by conversation. */
  caps = new Map<string, number>();
  /** The big job a conversation is working for, if any. It has a purse of its own, so the ordinary limits neither stop it nor are used up by it. */
  jobs: (convId: string | null) => { id: string; name: string; purse: number; spent: number; most: number; mine: number } | null = () => null;
  /** Told whenever something was written down, so what is left can be seen going down while work is still running. */
  heard: () => void = () => {};
  constructor(private db: DB, private settings: () => Settings) {}
  limits(projectId?: string | null): Limits { const p = projectId ? this.db.get('select limits from projects where id=?', projectId)?.limits : null; const o = { ...this.settings().limits }; for (const k in p || {}) if ((p as any)[k] != null) (o as any)[k] = (p as any)[k]; return o; }
  sum(where: string, ...a: any[]) { return (this.db.get(`select coalesce(sum(cost),0) c from usage where ${where}`, ...a) as any).c as number; }
  spent(convId: string | null, projectId: string | null) { return { session: convId ? this.sum("convId=? and job=''", convId) : 0, project: projectId ? this.sum("projectId=? and job=''", projectId) : 0, daily: this.sum("day=? and job=''", day()) }; }

  /** Nothing leaves for the API past this gate once a limit is met. A limit of 0 means no limit. */
  gate(convId: string | null, projectId: string | null, extra = 0, account = '') {
    const l = this.limits(projectId), s = this.spent(convId, projectId), j = this.jobs(convId); if (j && j.spent + extra >= j.purse) throw new BudgetError('big job', j.spent, j.purse);
    if (!j) for (const k of ['daily', 'project', 'session'] as const) if (l[k] > 0 && s[k] + extra >= l[k]) throw new BudgetError(k, s[k] + extra, l[k]);
    const c = this.credit(); if (c && c.left <= 0 && (!account || account === c.account)) throw new BudgetError('credit', c.used, c.amount);
  }
  /** While a turn runs: which line has been crossed, and which is close. `mine` is what this turn has cost so far and is already in the ledger. */
  crossed(convId: string, projectId: string, mine: number) {
    const j = this.jobs(convId); if (j) { const all = j.spent, here = j.mine; /* what this turn has cost so far is in the ledger already, so it is not added again */ return all >= j.purse ? { stop: 'big job', limit: j.purse, spent: all } : here >= j.most ? { stop: 'one step', limit: j.most, spent: here } : all >= j.purse * .9 ? { near: 'big job', limit: j.purse, spent: all } : null; }
    const l = this.limits(projectId), s = this.spent(convId, projectId); let near = '';
    const cap = this.caps.get(convId); if (cap && mine >= cap) return { stop: 'repeated task', limit: cap, spent: mine };
    if (l.message > 0 && mine >= l.message) return { stop: 'message', limit: l.message, spent: mine };
    for (const k of ['session', 'project', 'daily'] as const) { if (l[k] > 0 && s[k] >= l[k]) return { stop: k, limit: l[k], spent: s[k] }; if (l[k] > 0 && s[k] >= l[k] * l.warnAt) near = k; }
    if (l.message > 0 && mine >= l.message * l.warnAt) near = 'message'; return near ? { near, limit: (l as any)[near], spent: near === 'message' ? mine : (s as any)[near] } : null;
  }
  /** What is left for one process to spend; handed to the SDK as a second, independent brake. */
  room(convId: string, projectId: string) { const j = this.jobs(convId); if (j) return Math.max(.01, Math.min(j.purse - j.spent, j.most - j.mine)); const l = this.limits(projectId), s = this.spent(convId, projectId); const r = (['session', 'project', 'daily'] as const).filter((k) => l[k] > 0).map((k) => l[k] - s[k]), cap = this.caps.get(convId); if (cap) r.push(cap - s.session); return r.length ? Math.max(0.01, Math.min(...r)) : undefined; }

  /** One turn has one set of rows per model: estimates while it runs, replaced by what the SDK reports at the end. */
  record(o: { turn: string; convId: string | null; projectId: string | null; model: string; t: Tokens; cost: number; source: 'sdk' | 'estimate'; purpose: string; account?: string; job?: string }) {
    this.db.run('delete from usage where turn=? and model=? and source=?', o.turn, o.model, 'estimate');
    if (!o.cost && !o.t.output && !o.t.input && !o.t.read) return;
    this.db.insert('usage', { ts: now(), day: day(), convId: o.convId, projectId: o.projectId, turn: o.turn, model: o.model, input: o.t.input, output: o.t.output, read: o.t.read, write: o.t.write, cost: o.cost, source: o.source, purpose: o.purpose, account: o.account || '', job: o.job || '' }); this.heard();
  }
  settle(turn: string) { this.db.run("delete from usage where turn=? and source='estimate'", turn); }

  /** Promotional or bought credit, counted down by hand: the API has no balance endpoint for ordinary keys. Monthly credit starts over on its reset day. */
  credit() {
    const c = this.settings().credit; if (!c.amount) return null; const d = new Date(), last = (y: number, m: number) => new Date(y, m + 1, 0).getDate();
    let from = new Date(d.getFullYear(), d.getMonth(), Math.min(c.resetDay, last(d.getFullYear(), d.getMonth()))); if (from > d) from = new Date(d.getFullYear(), d.getMonth() - 1, Math.min(c.resetDay, last(d.getFullYear(), d.getMonth() - 1)));
    const next = new Date(from.getFullYear(), from.getMonth() + 1, Math.min(c.resetDay, last(from.getFullYear(), from.getMonth() + 1))), fresh = c.setAt >= from.getTime(), who = c.account || 'env', used = this.sum("ts>=? and (account=? or account='')", fresh ? c.setAt : from.getTime(), who) + (fresh ? c.baseline : 0);
    return { amount: c.amount, used, left: c.amount - used, resets: next.getTime(), label: c.label, account: who };
  }
  report(days = 30) {
    const since = day(now() - (days - 1) * 864e5), db = this.db, g = (k: string) => db.all(`select ${k} k, sum(cost) cost, sum(input) input, sum(output) output, sum(read) read, sum(write) write, count(distinct turn) turns from usage where day>=? group by ${k} order by cost desc`, since);
    const total = db.get('select coalesce(sum(cost),0) cost, coalesce(sum(input),0) input, coalesce(sum(output),0) output, coalesce(sum(read),0) read, coalesce(sum(write),0) write, count(distinct turn) turns, coalesce(sum(case when source=\'sdk\' then cost else 0 end),0) reported from usage where day>=?', since);
    return { since, days: db.all('select day, model, sum(cost) cost from usage where day>=? group by day, model order by day', since), models: g('model'), projects: g('projectId'), purposes: g('purpose'), accounts: g('account'), total, today: this.sum("day=? and job=''", day()), jobsToday: this.sum("day=? and job<>''", day()), limits: this.settings().limits, credit: this.credit(),
      turns: db.all("select turn, max(ts) ts, convId, projectId, group_concat(distinct model) model, sum(cost) cost, sum(input+read+write) seen, sum(output) output, sum(read) read, max(purpose) purpose from usage group by turn order by ts desc limit 60") };
  }
}
