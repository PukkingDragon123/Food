/** Goals, counted from what really happened, and what follows from them. Nothing in here asks anybody and nothing costs money. */
import { dateOf } from './when';
export type Count = 'likes' | 'views' | 'fans' | 'wishlists' | 'favourites' | 'visits' | 'thumbs' | 'own';
export interface CountInfo { name: string; one: string; about: string; from: 'films' | 'roblox' | 'steam' | 'you'; steps: number[] }
export const COUNTS: Record<Count, CountInfo> = {
  likes: { name: 'Likes', one: 'like', about: 'On all your films together', from: 'films', steps: [1000, 10000, 100000] }, views: { name: 'Views', one: 'view', about: 'On all your films together', from: 'films', steps: [10000, 100000, 1000000] },
  wishlists: { name: 'Steam wishlists', one: 'wishlist', about: 'Read from Steam once a day', from: 'steam', steps: [500, 2000, 7000] }, favourites: { name: 'Roblox favourites', one: 'favourite', about: 'Read from the page of your game', from: 'roblox', steps: [500, 5000, 50000] },
  visits: { name: 'Roblox visits', one: 'visit', about: 'Read from the page of your game', from: 'roblox', steps: [10000, 100000, 1000000] }, thumbs: { name: 'Roblox likes', one: 'like', about: 'The thumbs up on your game', from: 'roblox', steps: [500, 5000, 50000] },
  fans: { name: 'Followers', one: 'follower', about: 'You tell the number now and then', from: 'you', steps: [1000, 10000, 100000] }, own: { name: 'Something else', one: '', about: 'Your own words, your own count', from: 'you', steps: [10, 100, 1000] },
};
export interface Point { t: number; v: number }
export interface Goal { id: string; projectId: string; count: Count; label: string; target: number; /** The day it should be reached, or empty. */ by: string; start: number; made: number; done: number; /** Which game: the universe at Roblox or the app at Steam. */ ref: string; refName: string; points: Point[]; bad: string; read: number; /** The owner painted the second eye. */ eye?: boolean }
export interface Pilot { on: boolean; most: number; purse: number; folder: string; then: 'look' | 'line'; films: boolean; clips: boolean; may: ('have' | 'blender' | 'roblox' | 'game')[]; cast: 'clawd' | 'game' }
export const PILOT: Pilot = { on: false, most: 5, purse: 5, folder: '', then: 'look', films: true, clips: true, may: ['have'], cast: 'clawd' };
const DAY = 864e5, mid = (l: number[]) => { const s = [...l].sort((a, b) => a - b), n = s.length; return n ? (n % 2 ? s[(n - 1) / 2] : (s[n / 2 - 1] + s[n / 2]) / 2) : 0; }; export const noon = (d: string) => Date.parse(`${d}T12:00:00Z`);
export const nowOf = (g: Pick<Goal, 'points' | 'start'>) => g.points[g.points.length - 1]?.v ?? g.start;
/** One point a day is enough. A second look on the same day takes the place of the first. */
export function addPoint(l: Point[], p: Point, zone?: string): Point[] { const day = (t: number) => dateOf(t, zone || 'UTC'), last = l[l.length - 1]; const out = last && l.length > 1 && day(last.t) === day(p.t) ? [...l.slice(0, -1), p] : [...l, p]; return out.length > 800 ? [out[0], ...out.slice(-799)] : out; }
export interface Pace { per: number | null; need: number | null; eta: number | null; state: 'done' | 'early' | 'on' | 'late' | 'over'; share: number }
/** How fast it grows, measured over the last four weeks, and where that leads. With less than three days of numbers it says it does not know yet. */
export function paceOf(g: Goal, t: number): Pace {
  const v = nowOf(g), share = g.target > g.start ? Math.max(0, Math.min(1, (v - g.start) / (g.target - g.start))) : 1; if (g.done || v >= g.target) return { per: null, need: null, eta: null, state: 'done', share: 1 };
  const last = g.points[g.points.length - 1], from = g.points.find((p) => p.t >= (last?.t || t) - 28 * DAY), days = last && from ? (last.t - from.t) / DAY : 0, per = days >= 2.9 ? (last.v - from!.v) / days : null, left = g.by ? Math.max(0, (noon(g.by) - t) / DAY) : null;
  const eta = per && per > 0 ? t + ((g.target - v) / per) * DAY : null, need = left === null ? null : left < .5 ? null : (g.target - v) / left; const far = eta && eta > t + 3650 * DAY ? null : eta;
  return { per, need, eta: far, share, state: left !== null && left < .5 ? 'over' : per === null ? 'early' : need === null ? 'on' : per >= need * .92 ? 'on' : 'late' };
}
/** How many films a week the goal asks for, going by what a film has brought so far. It never says more than the owner allows. */
export function weekly(g: Goal | null, most: number, out: number, t: number): { n: number; asks: number | null; why: string } {
  const cap = Math.max(1, Math.min(7, Math.round(most) || 5)); if (!g || g.done) return { n: cap, asks: null, why: '' }; const p = paceOf(g, t); if (p.per === null || out < 4) return { n: cap, asks: null, why: 'There are too few numbers yet to know what a film brings, so he makes as many as you allow and learns from them.' };
  const each = (p.per * 28) / out; if (each <= 0) return { n: cap, asks: null, why: 'The number did not grow in the last four weeks, so he tries different kinds of films first.' }; if (p.need === null) return { n: cap, asks: null, why: `One film brought about ${round(each)} so far.` };
  const asks = Math.max(1, Math.ceil((p.need * 7) / each)); return { n: Math.max(Math.min(3, cap), Math.min(cap, asks)), asks, why: asks <= cap ? `One film brought about ${round(each)} so far. ${asks} a week would be enough.` : `One film brought about ${round(each)} so far. In time it would take ${asks > 50 ? 'far more than you can post' : `${asks} a week`}, so better films have to do it, or a later day.` };
}
const round = (n: number) => (n >= 1000 ? `${Math.round(n / 100) / 10}k` : n >= 10 ? String(Math.round(n)) : n >= 1 ? String(Math.round(n * 10) / 10) : 'less than one');
export interface Seen { way: string; views: number; at: number; kind: string; secs: number }
export interface Lesson { key: string; n: number; x: number }
/** What does better and what does worse than usual on the same channel. Three films of a kind are the least to say anything. */
export function lessons(l: Seen[], t: number): Lesson[] {
  const old = l.filter((r) => r.kind && t - r.at > 2 * DAY), by = new Map<string, Seen[]>(), rel = new Map<string, number[]>(); for (const r of old) by.set(r.way, [...(by.get(r.way) || []), r]);
  for (const g of by.values()) { const m = mid(g.map((r) => r.views)); if (g.length < 5 || m <= 0) continue; for (const r of g) for (const k of [r.kind, r.secs < 16 ? 'short' : r.secs > 32 ? 'long' : '']) if (k) rel.set(k, [...(rel.get(k) || []), r.views / m]); }
  return [...rel].filter(([, v]) => v.length > 2).map(([key, v]) => ({ key, n: v.length, x: Math.round(mid(v) * 100) / 100 })).filter((r) => r.x >= 1.2 || r.x <= .8).sort((a, b) => b.x - a.x);
}
/** How much of a week should be clips. Even at first; then whatever people watch more gets more, and neither ever goes to nothing. */
export const shareOfClips = (l: Lesson[]) => { const c = l.find((x) => x.key === 'clip')?.x; return !c ? .5 : Math.max(.25, Math.min(.75, .5 * c)); };
/** The address of a game, as it is copied out of a browser, or only its number. */
export function refOf(from: CountInfo['from'], s: string): string { const x = String(s || '').trim(); if (/^\d{1,18}$/.test(x)) return x; const m = from === 'roblox' ? /^(?:https?:\/\/)?(?:www\.|web\.)?roblox\.com\/(?:[a-z]{2}(?:-[a-z]{2})?\/)?games\/(\d{1,18})/i.exec(x) : from === 'steam' ? /^(?:https?:\/\/)?(?:store\.steampowered\.com|steamcommunity\.com)\/app\/(\d{1,10})/i.exec(x) : null; return m ? m[1] : ''; }
