import type { Account, Limits } from './types';
/** What each account has left, in plain sums: no guesses, and every number knows how old it is. Used by the engine, the opening page and the Spending room alike. */
export interface Span { id: string; label: string; used: number; left: number; resets: number; at: number; over: boolean }
export interface Extra { on: boolean; used: number; limit: number; money: string }
export interface Purse { today: number; all: number; month: number; limit: number; left: number | null; credit: { amount: number; left: number; resets: number; label: string } | null }
export interface Allowed { id: string; name: string; kind: Account['kind']; own: boolean; plan: string; who: string; tail: string; ready: boolean; pays: boolean; state: 'good' | 'near' | 'out' | 'unset' | 'bad'; spans: Span[]; extra: Extra | null; purse: Purse | null; until: number; seen: number; can: boolean; asking: boolean; note: string }
export interface Whole { rows: Allowed[]; today: number; limit: number; left: number | null }

const NAMES: Record<string, string> = { five_hour: '5 hours', seven_day: 'This week', seven_day_opus: 'This week, Opus', seven_day_sonnet: 'This week, Sonnet', seven_day_oauth_apps: 'This week, other apps', seven_day_overage_included: 'This week, with extra', overage: 'Extra usage' }, ORDER = Object.keys(NAMES), pct = (n: number) => Math.max(0, Math.min(100, Math.round(n)));
export const spanName = (id: string, label = '') => label || NAMES[id] || (id.startsWith('week:') ? `This week, ${id.slice(5)}` : id.replace(/_/g, ' '));
/** Windows as they were last seen. One whose end has passed has started over, and nobody has looked since: how full it is now is not known, so it says that. */
export function spans(used: Account['used'], now = Date.now()): Span[] {
  const at = (k: string) => { const i = ORDER.indexOf(k); return i < 0 ? 3.5 : i; };
  return Object.entries(used || {}).filter(([k, u]) => k !== 'overage' && Number.isFinite(u?.pct)).map(([id, u]) => { const over = !!u.resets && u.resets <= now; return { id, label: spanName(id, u.label), used: over ? 0 : pct(u.pct), left: over ? 100 : 100 - pct(u.pct), resets: u.resets || 0, at: u.at || 0, over }; }).sort((a, b) => at(a.id) - at(b.id));
}
/** The window that ends the work first. The ones for a single model only count when they are all there is. */
export const tight = (l: Span[]) => { const known = l.filter((s) => !s.over), all = known.filter((s) => ['five_hour', 'seven_day', 'seven_day_overage_included'].includes(s.id)), from = all.length ? all : known; return from.length ? from.reduce((a, b) => (b.left < a.left ? b : a)) : null; };
/** Money one key may still spend today: whatever is smaller of your daily limit and its credit. null when neither was ever set. */
export const purseLeft = (all: number, limit: number, credit: { left: number } | null) => { const a = [limit > 0 ? limit - all : null, credit ? credit.left : null].filter((x): x is number => x != null); return a.length ? Math.max(0, Math.min(...a)) : null; };
/** Ten biscuits: how much of each is still there. Something that is left always shows, and something that is gone always shows too. */
export function biscuits(left: number, n = 10): number[] { const v = Math.max(0, Math.min(1, left)) * n; return Array.from({ length: n }, (_, i) => { const f = Math.max(0, Math.min(1, v - i)); return f > 0 && f < .18 ? .18 : f > .88 && f < 1 ? .88 : Math.round(f * 100) / 100; }); }
export function stateOf(a: Pick<Account, 'ready' | 'ok' | 'limitAt' | 'kind'>, s: Span[], p: Purse | null, l: Limits, now = Date.now()): Allowed['state'] {
  if (!a.ready) return 'unset'; if (a.limitAt === -1 || a.limitAt > now) return 'out'; if (a.ok === false) return 'bad'; const t = tight(s); if (t) return t.left <= 0 ? 'out' : t.left <= 15 ? 'near' : 'good';
  if (p) { if (p.left != null && p.left <= 0) return 'out'; if ((l.daily > 0 && p.all >= l.daily * l.warnAt) || (p.credit && p.credit.left < p.credit.amount * .1)) return 'near'; } return 'good';
}

// ------------------------------------------------------------ which projects are made ready when the studio opens
export interface Starter { id: string; name: string; used: number; missing: boolean; choice: 'auto' | 'yes' | 'no'; on: boolean; files: { path: string; name: string; there: boolean }[]; when: 'start' | 'button' }
export interface Choice { on?: boolean | null; files?: string[]; when?: 'start' | 'button' }
export const FRESH = 14, MOST = 8, NEVER = /\.(exe|bat|cmd|ps1|psm1|vbs|vbe|js|jse|wsf|wsh|msi|msc|lnk|scr|com|pif|reg|jar|hta|cpl|url|sh|appref-ms|application)$/i;
/** Your own choice always counts. Without one, what you used in the last two weeks comes along, newest first and never more than a row holds. */
export function starters(ps: { id: string; name: string; opened: number; lastChat?: number | null; archived: boolean; missing?: boolean }[], picks: Record<string, Choice>, there: (f: string) => boolean, now = Date.now()): Starter[] {
  let n = 0; return ps.filter((p) => !p.archived).map((p) => ({ p, used: Math.max(p.opened || 0, p.lastChat || 0) })).sort((a, b) => b.used - a.used).map(({ p, used }) => { const c = picks[p.id] || {}, auto = !p.missing && now - used < FRESH * 864e5 && n < MOST; if (c.on == null && auto) n++; return { id: p.id, name: p.name, used, missing: !!p.missing, choice: c.on == null ? 'auto' as const : c.on ? 'yes' as const : 'no' as const, on: !p.missing && (c.on ?? auto), files: (c.files || []).map((path) => ({ path, name: path.split(/[\\/]/).pop()!, there: there(path) })), when: c.when || 'start' as const }; });
}
/** Files to open on this start: once for each time the computer was switched on, so closing and opening the studio does not open Blender again and again. */
export const due = (l: Starter[], done: Record<string, number>, bootAt: number) => l.filter((p) => p.on && p.when === 'start').flatMap((p) => p.files.filter((f) => f.there && !(done[f.path] > bootAt)).map((f) => ({ ...f, id: p.id })));
