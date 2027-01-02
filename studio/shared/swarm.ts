/** A swarm: several copies of Claude build at the same time, each on files of its own, and someone who did not build it tries every check before a part counts as done. */
export type Met = 'yes' | 'no' | 'unsure';
export interface Check { text: string; met?: Met; seen?: string; pic?: string; by?: 'you' }
export type PartState = 'wait' | 'build' | 'check' | 'fix' | 'passed' | 'short';
export interface Part { needs: string[]; owns: string[]; apps: string[]; refs: string[]; checks: Check[]; faults: string[]; state: PartState; round: number; rounds: number; checker: string; told: boolean; nudged: boolean; tries: number; since: number; join?: boolean }
export interface SwarmDoc { lanes: number; goal: string; know: string; lead: string; check: boolean; parts: Record<string, Part> }
export interface PlanPart { title: string; instructions: string; owns: string[]; needs?: number[]; apps?: string[]; references?: string[]; checks: string[]; simple?: boolean }
export interface SwarmPlan { name: string; goal: string; know: string; parts: PlanPart[]; final_checks: string[]; at_once?: number }
export const LANES = 6, ROUNDS = 2, BUSY: PartState[] = ['build', 'check', 'fix'], OVER: PartState[] = ['passed', 'short'];

const flat = (p: string) => p.replace(/\\/g, '/').replace(/^\.\//, '').replace(/^\/+/, '').toLowerCase();
/** Does a file belong to one of these places? A place is a file, a folder or a pattern with stars. */
export function owns(places: string[], file: string) {
  const f = flat(file); return places.some((x) => { const p = flat(x.trim()); if (!p || p === '.' || p === '**' || p === '*') return true; if (/[*?]/.test(p)) return new RegExp(`^${p.replace(/[.+^${}()|[\]]/g, '\\$&').replace(/\*\*\/?/g, '\u0001').replace(/\*/g, '[^/]*').replace(/\?/g, '[^/]').replace(/\u0001/g, '.*')}$`).test(f); const d = p.replace(/\/+$/, ''); return f === d || f.startsWith(`${d}/`); });
}
/** Could two parts get in each other's way? Judged by the fixed beginning of each place. */
export function clash(a: string[], b: string[]) { const head = (x: string) => flat(x.trim()).split(/[*?]/)[0].replace(/\/+$/, ''), in_ = (x: string, y: string) => x === y || x.startsWith(`${y}/`); return a.some((x) => b.some((y) => { const p = head(x), q = head(y); if (/[*?]/.test(x) !== /[*?]/.test(y)) return /[*?]/.test(x) ? owns([x], y) || (!p ? false : in_(q, p) && !/\.[a-z0-9]+$/i.test(y)) : owns([y], x) || (!q ? false : in_(p, q) && !/\.[a-z0-9]+$/i.test(x)); if (/[*?]/.test(x)) { const tail = (s: string) => /\*(\.[a-z0-9]+)$/i.exec(s)?.[1]?.toLowerCase(); if (tail(x) && tail(y) && tail(x) !== tail(y)) return false; } return in_(p, q) || in_(q, p); })); }
/** What is wrong with a plan, in words the one who made it can act on. */
export function flaws(p: SwarmPlan): string[] {
  const out: string[] = [], n = p.parts.length; if (n < 2) out.push('A swarm needs at least two parts.');
  p.parts.forEach((x, i) => { const at = `Part ${i + 1} ("${x.title}")`; if (!x.checks?.length) out.push(`${at} has no check. Say what someone else can try to see that it works.`); if (!x.owns?.length) out.push(`${at} owns no files.`); for (const k of x.needs || []) if (k < 1 || k > n || k === i + 1) out.push(`${at} needs part ${k}, which cannot be.`); });
  const open = new Set(p.parts.map((_, i) => i + 1)); for (let moved = true; moved && open.size;) { moved = false; for (const i of [...open]) if (!(p.parts[i - 1].needs || []).some((k) => open.has(k))) { open.delete(i); moved = true; } } if (open.size) out.push(`Parts ${[...open].join(', ')} wait for each other in a circle.`);
  if (!out.length) { const before = (i: number, seen = new Set<number>()): Set<number> => { for (const k of p.parts[i - 1].needs || []) if (!seen.has(k)) { seen.add(k); before(k, seen); } return seen; }; for (let a = 1; a <= n; a++) for (let b = a + 1; b <= n; b++) if (clash(p.parts[a - 1].owns, p.parts[b - 1].owns) && !before(a).has(b) && !before(b).has(a)) out.push(`Parts ${a} and ${b} share files (${p.parts[a - 1].owns.filter((x) => clash([x], p.parts[b - 1].owns)).slice(0, 3).join(', ')}). Divide the files, or let one need the other.`); }
  return out.slice(0, 8);
}
export const failed = (p: Part) => p.checks.filter((c) => c.met === 'no');
/** How a swarm stands, counted from what was really tried. */
export function score(s: SwarmDoc) { const all = Object.values(s.parts).flatMap((p) => p.checks), n = (m?: Met) => all.filter((c) => c.met === m).length; return { all: all.length, yes: n('yes'), no: n('no'), unsure: n('unsure'), open: n(undefined), faults: Object.values(s.parts).filter((p) => p.state === 'short').reduce((k, p) => k + p.faults.length, 0) }; }
