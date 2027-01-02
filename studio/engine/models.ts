import { artful, mend } from './craft'; import type { Effort, Estimate, Role, Tier, Tokens } from '../shared/types';

/** List prices, US dollars per million tokens (platform.claude.com pricing, December 2026). Cache writes cost 1.25x input for five minutes, 2x for an hour. */
export interface Price { in: number; out: number; read: number; ctx: number; long?: { over: number; in: number; out: number } }
export const PRICES: Record<string, Price> = {
  'claude-fable-5-2': { in: 8, out: 40, read: 0.2, ctx: 1e6 }, 'claude-fable-5-1': { in: 10, out: 50, read: 1, ctx: 1e6 }, 'claude-fable-5': { in: 10, out: 50, read: 1, ctx: 1e6 },
  'claude-opus-5-6': { in: 4, out: 20, read: 0.2, ctx: 1e6 }, 'claude-opus-5-5': { in: 4, out: 20, read: 0.2, ctx: 1e6 }, 'claude-opus-5': { in: 5, out: 25, read: 0.5, ctx: 1e6 }, 'claude-opus-4': { in: 5, out: 25, read: 0.5, ctx: 1e6 },
  'claude-sonnet-5': { in: 2, out: 10, read: 0.1, ctx: 1e6 }, 'claude-sonnet-4': { in: 3, out: 15, read: 0.3, ctx: 1e6 },
  'claude-haiku-5-5': { in: 0.1, out: 0.5, read: 0.01, ctx: 1e6, long: { over: 1e5, in: 0.5, out: 2.5 } }, 'claude-haiku-4': { in: 1, out: 5, read: 0.1, ctx: 2e5 },
};
export function priceOf(model: string): Price & { known: boolean } {
  const k = Object.keys(PRICES).sort((a, b) => b.length - a.length).find((p) => model.startsWith(p)); if (k) return { ...PRICES[k], known: true };
  const f = /haiku/.test(model) ? 'claude-haiku-4' : /sonnet/.test(model) ? 'claude-sonnet-4' : /fable|mythos/.test(model) ? 'claude-fable-5-1' : 'claude-opus-4';      // an unknown name is priced by its family, on the dear side
  return { ...PRICES[f], known: false };
}
export function costOf(model: string, t: Tokens, writeMul = 1.25) {
  const p = priceOf(model), long = p.long && t.input + t.read + t.write > p.long.over, i = long ? p.long!.in : p.in, o = long ? p.long!.out : p.out, r = long ? p.read * (i / p.in) : p.read;
  return (t.input * i + t.write * i * writeMul + t.read * r + t.output * o) / 1e6;
}
export const NAMES: Record<string, string> = { 'claude-fable-5-2': 'Fable 5.2', 'claude-opus-5-6': 'Opus 5.6', 'claude-sonnet-5-6': 'Sonnet 5.6', 'claude-haiku-5-5': 'Haiku 5.5' };
export const TIER: Record<Tier, string> = { light: 'claude-haiku-5-5', standard: 'claude-sonnet-5-6', strong: 'claude-opus-5-6', finest: 'claude-fable-5-2' };
export const tierOf = (m: string): Tier => (/haiku/.test(m) ? 'light' : /sonnet/.test(m) ? 'standard' : /fable|mythos/.test(m) ? 'finest' : 'strong');

/** Rough token count without asking anyone: Latin text runs near 3.6 characters a token, Thai and Japanese near 1.6. */
export function tokensOf(s: string) { let wide = 0; for (let i = 0; i < s.length; i++) if (s.charCodeAt(i) > 0x0e00) wide++; return Math.ceil((s.length - wide) / 3.6 + wide / 1.6); }
export const imageTokens = (w: number, h: number) => Math.ceil(Math.min(w * h, 1568 * 1568) / 750);

const HARD: [RegExp, number, string][] = [
  [/\b(architect|architecture|redesign|re-?design the|rewrite|migrat|refactor (the )?(whole|entire|all)|system design|data model|netcode|replicat|matchmaking|anti-?cheat)/i, 3, 'architecture'],
  [/\b(race condition|deadlock|memory leak|desync|intermittent|heisenbug|root cause|still (broken|fails|not working)|crash(es|ing)?|corrupt|exploit)/i, 3, 'difficult debugging'],
  [/\b(debug|bug|glitch|broken|fix (the|this|my|it|that)|(won'?t|can'?t|doesn'?t|does not|will not) (open|work|load|save|move|show|start|run|spawn|play|click|close)|doesn'?t work|not working|error|stack trace|fails?|regression)\b/i, 1.5, 'debugging'],
  [/\b(art direction|creative direction|vision|visual identity|concept|worldbuilding|narrative|story arc|signature mechanic|final (review|quality|polish)|quality review)/i, 2.5, 'creative direction'],
  [/\b(shader|vfx|procedural|physics|rig(ging)?|inverse kinematics|pathfinding|optimi[sz]e|performance|profil(e|ing)|security|economy balance)/i, 1.6, 'specialist work'],
  [/\b(implement|build|create|develop|integrate|add (a|the|support)|complete|finish|continue)\b/i, 1, 'implementation'],
  [/\b(make|made|redo|rework|improve|upgrade|fix up|remake)\b.{0,60}\b(ui|hud|look|scene|map|lobby|model|mascot|character|animation|vfx|effect|style|design|menu|icon|impressive|premium|realistic|beautiful|cool|better|polish)/i, 1.7, 'work on looks'], [/\b(impressive|premium|polish(ed)?|beautiful|realistic|best quality|high quality|looks? (bad|cheap|generic|ugly)|is ass|trash|stupid)\b/i, 1.1, 'a high bar'],
  [/\b(across|every|whole|entire|all (the )?(files|scripts|systems))\b/i, 0.8, 'wide scope'],
  [/(สถาปัตยกรรม|ออกแบบระบบ|วิเคราะห์|แก้บั๊ก|บัค|ปรับปรุงทั้งหมด|ไม่ทำงาน)/, 2, 'design or debugging'], [/(สร้าง|พัฒนา|ทำต่อ|เพิ่มระบบ)/, 1, 'implementation'],
];
const EASY: [RegExp, number, string][] = [
  [/^\s*(what|which|where|who|when|is|are|does|do|can|how many|list|show)\b[^.\n]{0,140}\??\s*$/i, 2, 'short question'],
  [/\b(rename|typo|format|translate|summari[sz]e|tl;?dr|classify|label|sort|tag|comment out|bump version|changelog|one[- ]liner)\b/i, 2, 'routine work'],
  [/^\s*(yes|no|ok(ay)?|thanks?|go ahead|continue|do it|sounds good|next)\b.{0,40}$/i, 1.2, 'short reply'], [/(แปล|สรุป|เปลี่ยนชื่อ|คืออะไร)/, 1.6, 'routine work'],
];
export interface RouteIn { text: string; role: Role; images: number; ctx: number; current: string; pick: string; effort: Effort | 'auto'; policy: 'thrifty' | 'balanced' | 'finest' | 'full'; failures: number; tier?: Tier | 'auto'; models?: string[] }

/** Chooses the cook for the dish: no request is spent on choosing. Caches belong to one model, so a warm long conversation stays where it is unless the work truly outgrows it. */
export function route(r: RouteIn): Omit<Estimate, 'low' | 'high'> {
  const reasons: string[] = [], said = mend(r.text); let s = r.role === 'creative' ? 1.6 : 1.2;
  for (const [re, w, why] of HARD) if (re.test(said)) { s += w; reasons.push(why); }
  for (const [re, w, why] of EASY) if (re.test(r.text)) { s -= w; reasons.push(why); }
  const n = r.text.length; if (n > 1500) { s += 1.2; reasons.push('long brief'); } else if (n < 60 && !reasons.length) { s -= 0.6; reasons.push('short message'); }
  if (r.images) { s += 0.6; reasons.push('pictures to study'); } if (r.failures > 1) { s += 1.5 * Math.min(2, r.failures - 1); reasons.push('earlier attempts failed'); }
  if (r.policy === 'thrifty') s -= 0.8; if (r.policy === 'finest') s += 1.4;
  let tier: Tier = r.tier && r.tier !== 'auto' ? r.tier : s < 0.9 ? 'light' : s < (r.policy === 'thrifty' ? 3.6 : 2.1) ? 'standard' : 'strong'; if (r.tier && r.tier !== 'auto') reasons.unshift('set on the task');
  if (r.role === 'dev' && tier === 'light' && !r.tier && r.ctx > 0) tier = 'standard';                              // mid-build, a small answer still needs to know the building
  let effort: Effort = s < 0.9 ? 'low' : s < (r.policy === 'thrifty' ? 4.6 : 3.2) ? 'medium' : s < 7 ? 'high' : 'xhigh', model = TIER[tier], switching: string | undefined;
  // the way the Claude app works: the strong model answers everything, and only the thinking is measured
  const whole = r.policy === 'full' && !(r.tier && r.tier !== 'auto'); if (whole) { tier = 'strong'; model = TIER.strong; effort = r.role === 'dev' ? (s < .3 && !artful(r.text) ? 'medium' : s < 6 ? 'high' : 'xhigh') : s < -0.2 ? 'low' : s < 2.1 ? 'medium' : s < 7 ? 'high' : 'xhigh'; } // building is never done half awake: Claude Code itself does not go below medium
  if (r.pick && r.pick !== 'auto') { model = r.pick; tier = tierOf(model); reasons.unshift('your choice'); }
  else if (r.current && r.current !== model && r.ctx > 25000) {
    const rank = { light: 0, standard: 1, strong: 2, finest: 3 }, up = rank[tier] > rank[tierOf(r.current)], move = (r.ctx * priceOf(model).in * 1.25) / 1e6;
    if (up && (s >= 4.4 || r.failures > 1 || (whole && r.ctx < 150000))) switching = `Moving ${fmt(r.ctx)} tokens to ${label(model)} re-reads them once, about $${move.toFixed(2)}`;
    else { reasons.push(`staying on ${label(r.current)} keeps ${fmt(r.ctx)} tokens cached`); if (up) effort = 'high'; model = r.current; tier = tierOf(model); }
  }
  if (r.models?.length && !r.models.some((m) => m.startsWith(model))) { const alt = r.models.find((m) => tierOf(m) === tier) || r.models[0]; if (alt) { reasons.push(`${label(model)} is not offered to this key`); model = alt; tier = tierOf(alt); } }
  if (r.effort !== 'auto') effort = r.effort;
  return { model, tier, effort, ctx: r.ctx, reasons: [...new Set(reasons)].slice(0, 4), switching };
}
/** What a turn is likely to cost: context read from cache (or written once), the new words, and the usual amount of work for its size. */
export function estimate(r: RouteIn & { imageTokens?: number; warm: boolean; baseline: number }): Estimate {
  const a = route(r), p = priceOf(a.model), fresh = tokensOf(r.text) + (r.imageTokens ?? r.images * 1400) + 700, cold = !r.warm || a.model !== r.current;
  const ctx = Math.max(r.ctx, r.baseline), first = (cold ? ctx * p.in * 1.25 : ctx * p.read) / 1e6 + (fresh * p.in * 1.25) / 1e6;
  const steps = r.role === 'creative' ? [1, 3] : a.tier === 'light' ? [1, 5] : a.effort === 'low' ? [1, 6] : a.effort === 'medium' ? [2, 18] : [4, 40], out = a.effort === 'low' ? 350 : a.effort === 'medium' ? 700 : 1200;
  const step = (n: number) => { let c = 0, size = ctx + fresh; for (let i = 0; i < n; i++) { c += (out * p.out) / 1e6 + (i ? (size * p.read + 1800 * p.in * 1.25) / 1e6 : 0); size += 1800; } return c; };
  return { ...a, low: first + step(steps[0]), high: first + step(steps[1]) };
}
export const label = (m: string) => { const k = Object.keys(NAMES).find((x) => m.startsWith(x)); if (k) return NAMES[k]; const q = /claude-(\w+)-(\d+)(?:-(\d{1,2}))?(?!\d)/.exec(m); return q ? `${q[1][0].toUpperCase()}${q[1].slice(1)} ${q[2]}${q[3] ? '.' + q[3] : ''}` : m; };
export const fmt = (n: number) => (n >= 1e6 ? `${(n / 1e6).toFixed(1)}M` : n >= 1e4 ? `${Math.round(n / 1e3)}k` : n >= 1e3 ? `${(n / 1e3).toFixed(1)}k` : `${Math.round(n)}`);
