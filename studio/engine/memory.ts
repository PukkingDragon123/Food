import { mend } from './craft'; import { DB, id, now, ftsWords, isLatin } from './db';
import type { MemCat, Memory } from '../shared/types';
import { tokensOf } from './models';

export const CATS: MemCat[] = ['personal', 'project', 'technical', 'artistic', 'reference', 'solution', 'objective', 'rejected', 'lesson'];
const norm = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{N}\p{M}]+/gu, ' ').trim();
const grams = (s: string) => new Set(norm(s).split(' ').filter((w) => w.length > 2));
export function alike(a: string, b: string) { const x = grams(a), y = grams(b); if (!x.size || !y.size) return norm(a) === norm(b) ? 1 : 0; let n = 0; for (const w of x) if (y.has(w)) n++; return n / Math.min(x.size, y.size) * (Math.min(x.size, y.size) / Math.max(x.size, y.size)) ** 0.35; }

/** Sentences in which someone tells you how they want things, kept word for word. Costs nothing: no model reads them. */
const TELLS: [RegExp, MemCat, 'confirmed' | 'inferred', number][] = [
  [/\b(from now on|remember (that|this|to)|always|never(?! mind)|every time|don'?t ever|must (always|never)|do not ever)\b/i, 'personal', 'confirmed', 0.9],
  [/\b(i (really |strongly )?(prefer|like|love|want|hate|dislike)|i don'?t (like|want)|my (favou?rite|style|taste))\b/i, 'personal', 'inferred', 0.7],
  [/\b(old(er)? (one|ui|look|version|style|stuff|model|scene)s?\b.{0,30}\b(better|good|back)|bring back|go back to|use (the|my|our)? ?old|(new|this) (one|look|ui|style|version)s?\b.{0,24}\bworse)\b/i, 'artistic', 'inferred', 0.74],
  [/\b((is|are|was|look(s|ed)?|so|straight|such|kinda|pretty|really)\s+(ass|trash|garbage|shit|mid|awful|terrible|horrible|disgusting|ugly|lazy|stupid|generic)|sucks?|never (this|that|again)|worst)\b/i, 'rejected', 'inferred', 0.72],
  [/\b(reject(ed)?|scrap(ped)?|we (decided|are) not|i (decided|chose) (not|against)|drop the idea|instead of|not (good|right|what i)|too (generic|plain|boring|bright|dark|slow|cartoony)|looks? (cheap|generic|lazy|ugly|bad))\b/i, 'rejected', 'inferred', 0.65],
  [/\b(art style|colou?r palette|palette|lighting|texture|material|silhouette|typography|composition|mood|aesthetic|visual (style|identity)|look and feel)\b/i, 'artistic', 'inferred', 0.55],
  [/\b(the (game|core|main) (loop|idea|concept|mechanic)|players? (can|will|should|must)|the (story|world|lore|setting)|game ?play)\b/i, 'project', 'inferred', 0.55],
  [/\b(todo|still need(s)? to|next (step|we)|unfinished|not (done|finished) yet|left to do|remaining work)\b/i, 'objective', 'inferred', 0.5],
  [/\b(fixed (it )?by|the (fix|cause|problem|issue) was|turned out|solved by|root cause)\b/i, 'solution', 'inferred', 0.6],
  [/(จำไว้|ต่อไปนี้|ห้าม|ทุกครั้ง|เสมอ|อย่าลืม)/, 'personal', 'confirmed', 0.88], [/(ฉันชอบ|ผมชอบ|ไม่ชอบ|อยากให้|อยากได้)/, 'personal', 'inferred', 0.7],
];
const JUNK = /(```|https?:\/\/\S{40}|<\/?[a-z-]+>|^\s*[\[{(<]|\\n|=>|;\s*$|^\s*(at |import |const |local |function |#include))/i;
export function listen(text: string): { text: string; category: MemCat; status: 'confirmed' | 'inferred'; confidence: number }[] {
  const out: ReturnType<typeof listen> = []; if (text.length > 24000) text = text.slice(0, 24000); text = text.replace(/```[\s\S]*?```/g, ' ');
  for (const raw of text.split(/(?<=[.!?。])\s+|\n+/)) {
    const s = raw.replace(/^[\s*•\-–\d.)]+/, '').trim(); if (s.length < 14 || s.length > 420 || JUNK.test(s) || /\?$/.test(s)) continue;
    const read = mend(s); for (const [re, category, status, confidence] of TELLS) if (re.test(read)) { out.push({ text: s, category, status, confidence }); break; }
  }
  return out;
}

export interface Found extends Memory { score: number }
export class MemoryStore {
  constructor(private db: DB) {}
  list(f: { projectId?: string | null; category?: string; status?: string; q?: string; limit?: number } = {}): Memory[] {
    if (f.q?.trim()) return this.search(f.q, { projectId: f.projectId, limit: f.limit || 200, all: true }).filter((m) => (!f.category || m.category === f.category) && (!f.status || m.status === f.status));
    const w = ['1=1'], a: any[] = []; if (f.projectId === null) w.push('projectId is null'); else if (f.projectId) { w.push('projectId=?'); a.push(f.projectId); } if (f.category) { w.push('category=?'); a.push(f.category); } if (f.status) { w.push('status=?'); a.push(f.status); }
    return this.db.all(`select * from memories where ${w.join(' and ')} order by status='inferred' desc, updated desc limit ?`, ...a, f.limit || 600);
  }
  get(k: string) { return this.db.get<Memory>('select * from memories where id=?', k); }
  counts() { return this.db.all('select category, status, projectId, count(*) n from memories group by category, status, projectId'); }

  /** Adds a memory, or strengthens the one that already says the same thing. */
  add(m: Partial<Memory> & { text: string; category: MemCat }): { memory: Memory; fresh: boolean } {
    const text = m.text.trim().replace(/\s+/g, ' '), n = norm(text), same = this.db.get<Memory>('select * from memories where norm=? and coalesce(projectId,\'\')=?', n, m.projectId || '') || this.search(text, { projectId: m.projectId ?? undefined, limit: 5, all: true }).find((x) => (x.projectId || '') === (m.projectId || '') && alike(x.text, text) > 0.86);
    if (same) {
      const up: any = { confidence: Math.min(1, Math.max(same.confidence, m.confidence ?? 0) + 0.05), updated: now() }; if (m.status === 'confirmed' && same.status === 'inferred') up.status = 'confirmed';
      this.db.update('memories', same.id, up); return { memory: { ...same, ...up }, fresh: false };
    }
    const row = { id: id(), projectId: m.projectId || null, category: m.category, text, detail: m.detail || '', status: m.status || 'inferred', confidence: m.confidence ?? 0.6, sourceKind: m.sourceKind || 'you', sourceRef: m.sourceRef || '', sourceLabel: m.sourceLabel || '', quote: m.quote || '', created: m.created || now(), updated: now(), uses: 0, usedAt: 0 } as Memory;
    this.db.insert('memories', { ...row, norm: n }); this.index(row); return { memory: row, fresh: true };
  }
  private index(m: Memory) { const b = `${m.text}\n${m.detail}`; for (const t of ['mem_fts', 'mem_tri']) { this.db.run(`delete from ${t} where id=?`, m.id); this.db.run(`insert into ${t}(id, body) values(?,?)`, m.id, b); } }
  update(k: string, p: Partial<Memory>) { const c: any = {}; for (const f of ['projectId', 'category', 'text', 'detail', 'status', 'confidence'] as const) if (f in p) c[f] = p[f]; if (c.text) c.norm = norm(c.text); this.db.update('memories', k, { ...c, updated: now() }); if (c.projectId === null) this.db.run('update memories set projectId=null where id=?', k); const m = this.get(k)!; this.index(m); return m; }
  remove(keys: string[]) { for (const k of keys) { this.db.run('delete from memories where id=?', k); this.db.run('delete from mem_fts where id=?', k); this.db.run('delete from mem_tri where id=?', k); } }
  merge(keys: string[], text?: string) {
    const all = keys.map((k) => this.get(k)).filter(Boolean) as Memory[]; if (all.length < 2) throw new Error('Choose two memories or more to merge.');
    const best = [...all].sort((a, b) => +(b.status === 'confirmed') - +(a.status === 'confirmed') || b.confidence - a.confidence)[0], rest = all.filter((m) => m !== best);
    const m = this.update(best.id, { text: text || best.text, detail: [best.detail, ...rest.map((r) => (alike(r.text, text || best.text) > 0.9 ? r.detail : `${r.text}${r.detail ? ` (${r.detail})` : ''}`))].filter(Boolean).join('\n').slice(0, 4000), status: all.some((x) => x.status === 'confirmed') ? 'confirmed' : best.status, confidence: Math.max(...all.map((x) => x.confidence)) });
    this.remove(rest.map((r) => r.id)); return m;
  }
  /** Pairs that say nearly the same thing, for the library's "tidy up". */
  twins(projectId?: string | null) {
    const all = this.list({ projectId, limit: 1500 }), out: { a: Memory; b: Memory; score: number }[] = [], seen = new Set<string>();
    for (const a of all) for (const b of this.search(a.text, { projectId, limit: 4, all: true })) { if (a.id === b.id || (a.projectId || '') !== (b.projectId || '')) continue; const k = [a.id, b.id].sort().join(); if (seen.has(k)) continue; seen.add(k); const s = alike(a.text, b.text); if (s > 0.6) out.push({ a, b, score: s }); if (out.length > 80) return out; }
    return out.sort((x, y) => y.score - x.score);
  }
  search(q: string, o: { projectId?: string | null; limit?: number; all?: boolean } = {}): Found[] {
    const words = ftsWords(q), hits = new Map<string, number>(), latin = words.filter(isLatin), wide = words.filter((w) => !isLatin(w));
    const add = (rows: any[], k: number) => rows.forEach((r) => hits.set(r.id, (hits.get(r.id) || 0) - r.s * k));                             // bm25 is negative; smaller is better
    if (latin.length) add(this.db.all('select id, bm25(mem_fts) s from mem_fts where mem_fts match ? order by s limit 80', latin.map((w) => `"${w}"*`).join(' OR ')), 1);
    const parts = wide.flatMap((w) => (w.length <= 6 ? [w] : Array.from({ length: Math.ceil((w.length - 3) / 3) }, (_, i) => w.slice(i * 3, i * 3 + 5)))).filter((w) => w.length > 2).slice(0, 24);
    if (parts.length) add(this.db.all('select id, bm25(mem_tri) s from mem_tri where mem_tri match ? order by s limit 60', parts.map((w) => `"${w}"`).join(' OR ')), 1);
    if (!hits.size && q.trim().length > 2) add(this.db.all('select id, bm25(mem_tri) s from mem_tri where mem_tri match ? limit 30', `"${q.trim().replace(/"/g, '')}"`), 1);
    if (!hits.size) return [];
    const rows = this.db.all<Memory>(`select * from memories where id in (${[...hits.keys()].map(() => '?').join(',')})`, ...hits.keys()), top = Math.max(...hits.values()) || 1e-6, t = now();
    return rows.filter((m) => o.all ? (o.projectId === undefined || o.projectId === null && !m.projectId || m.projectId === o.projectId || !m.projectId) : m.status !== 'disabled' && (!m.projectId || m.projectId === o.projectId))
      .map((m) => ({ ...m, score: (hits.get(m.id)! / top) * (m.status === 'confirmed' ? 1.25 : 0.55 + m.confidence * 0.4) * (m.projectId && m.projectId === o.projectId ? 1.3 : 1) * (0.85 + 0.15 * Math.exp(-(t - m.updated) / 1.5e10)) }))
      .sort((a, b) => b.score - a.score).slice(0, o.limit || 8);
  }
  /** The few memories that matter to one message, inside a token allowance, leaving out what this conversation has already been told. */
  recall(q: string, projectId: string, skip: string[], budget = 520) {
    const out: Found[] = []; let n = 0; const no = new Set(skip);
    for (const m of this.search(q, { projectId, limit: 16 })) { if (no.has(m.id) || m.score < 0.32) continue; const c = tokensOf(m.text) + 8; if (n + c > budget) continue; n += c; out.push(m); if (out.length >= 9) break; }
    for (const m of out) this.db.run('update memories set uses=uses+1, usedAt=? where id=?', now(), m.id); return { found: out, tokens: n };
  }
  /** Standing instructions: what holds for every conversation. Goes into the opening brief once, then stays cached. */
  standing(projectId: string, budget = 700) {
    const rows = this.db.all<Memory>("select * from memories where status!='disabled' and (projectId is null or projectId=?) and (status='confirmed' or confidence>=0.72) and category in ('personal','artistic','project','rejected','objective') order by status='confirmed' desc, projectId is not null desc, confidence desc, uses desc, updated desc limit 120", projectId), out: Memory[] = []; let n = 0;
    for (const m of rows) { const c = tokensOf(m.text) + 6; if (n + c > budget) continue; n += c; out.push(m); } return out;
  }
  hear(text: string, src: { projectId: string | null; kind: string; ref: string; label: string; ts?: number }, about = '') {
    let fresh = 0; const got: Memory[] = [];
    for (const l of listen(text)) { const r = this.add({ ...l, ...(about && (l.category === 'rejected' || l.category === 'artistic') ? { detail: `Said about: ${about}` } : {}), projectId: l.category === 'personal' ? null : src.projectId, sourceKind: src.kind, sourceRef: src.ref, sourceLabel: src.label, quote: l.text, created: src.ts }); if (r.fresh) { fresh++; got.push(r.memory); } }
    return { fresh, got };
  }
}
