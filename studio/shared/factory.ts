import type { Cast, How } from './stack'; import { dateOf, moment, timeOf, wall } from './when';
/** The factory: many accounts, each run like a channel of its own. What keeps them from being the same film fifty times is decided here, and it costs nothing. */
export interface Channel { id: string; name: string; projectId: string; /** The accounts it posts on, at most one for each place. */ ways: string[]; /** What it shows. */ about: string; /** How it talks. */ voice: string; lang: string; cast: Cast; may: How[]; /** Cut pieces of long recordings count too. They cost nothing. */ clips: boolean; /** Films a week. */ n: number; time: string; /** Dollars a week for thinking up and filming. */ purse: number; then: 'look' | 'line'; on: boolean; created: number }
export interface Hall { on: boolean; /** Dollars a week for all channels together. */ purse: number }
export const HALL: Hall = { on: true, purse: 25 }, MANY = 21, LANGS = ['', 'English', 'Thai', 'Spanish', 'Portuguese', 'Japanese', 'Korean', 'Indonesian', 'Vietnamese', 'German', 'French', 'Chinese', 'Hindi', 'Arabic', 'Russian'];
export const CHANNEL: Omit<Channel, 'id' | 'name' | 'projectId' | 'created'> = { ways: [], about: '', voice: '', lang: '', cast: 'clawd', may: ['have'], clips: true, n: 4, time: '18:00', purse: 3, then: 'look', on: false };
export const VOICES: { id: string; label: string; text: string }[] = [
  { id: 'maker', label: 'The maker', text: 'The person who builds the game, calm and honest. Says what went wrong as easily as what went well.' }, { id: 'dry', label: 'Dry', text: 'Very few words, deadpan. The picture is the joke, the words never explain it.' },
  { id: 'player', label: 'A player', text: 'Somebody who plays it and wants to show a friend one thing. Never claims to be a stranger to the game.' }, { id: 'close', label: 'Close-ups', text: 'Quiet and slow, in love with small details and real sounds.' }, { id: 'how', label: 'How it is made', text: 'Shows one step of the work at a time, in plain words a beginner understands.' },
];
const seed = (s: string) => { let h = 2166136261; for (const c of s) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return h >>> 0; };
/** The day after so many days, by the calendar on the wall, so a week stays seven days when the clocks change. */
export const dayAt = (now: number, i: number, zone: string) => { const w = wall(now, zone); return dateOf(Date.UTC(w.y, w.m - 1, w.d + i, 12), 'UTC'); };
/** Monday, as this place counts it. */
export const mondayOf = (now: number, zone: string) => { const w = wall(now, zone), q = new Date(Date.UTC(w.y, w.m - 1, w.d - ((w.day + 6) % 7))); return moment(q.getUTCFullYear(), q.getUTCMonth() + 1, q.getUTCDate(), 0, 0, zone); };
/** When the next films go out. Every channel keeps its own minutes, and its films are spread over the week instead of falling on one day. `taken` has one entry for each film, not for each post. */
export function spots(c: Pick<Channel, 'id' | 'n' | 'time'>, taken: string[], n: number, now: number, zone: string): { day: string; time: string }[] {
  const week = Math.max(1, Math.min(MANY, Math.round(c.n))), per = Math.ceil(week / 7), [h, i] = timeOf(c.time), s = seed(c.id), off = s % 7, late = s % 19, gap = per > 2 ? 240 : 360, w = wall(now, zone), used = new Map<string, number>(), out: { day: string; time: string }[] = []; for (const t of taken) used.set(t.slice(0, 10), (used.get(t.slice(0, 10)) || 0) + 1); const had = new Set(taken);
  for (let d = 0; out.length < n && d < 400; d++) {
    const noon = Date.UTC(w.y, w.m - 1, w.d + d, 12), day = dateOf(noon, 'UTC'), k = (((Math.floor(noon / 864e5) + off) % 7) + 7) % 7, many = Math.floor(((k + 1) * week) / 7) - Math.floor((k * week) / 7), first = Math.min(h * 60 + i, 1439 - late - gap * (per - 1)); let free = many - (used.get(day) || 0);
    for (let j = 0; j < many && free > 0 && out.length < n; j++) { const m = Math.max(0, first) + late + j * gap, time = `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`, [y, mo, da] = day.split('-').map(Number); if (had.has(`${day} ${time}`) || moment(y, mo, da, Math.floor(m / 60), m % 60, zone) < now + 15 * 6e4) continue; out.push({ day, time }); free--; }
  } return out;
}
/** What Claude is told about the channel its films are for. */
export const brief = (c: Pick<Channel, 'name' | 'about' | 'voice' | 'lang'>, k: { others: { name: string; about: string }[]; best: string[]; weak: string[] }) => [
  `The films are for one channel, "${c.name}".`, c.about.trim() && `What this channel shows: ${c.about.trim().slice(0, 600)}`, c.voice.trim() && `How it talks: ${c.voice.trim().slice(0, 400)}`, c.lang && `Write every title, post and spoken line in ${c.lang}.`,
  k.others.length && `The same maker has other channels. Somebody may follow several, so nothing here may look like theirs:\n${k.others.slice(0, 12).map((o) => `- ${o.name}${o.about ? `: ${o.about.slice(0, 120)}` : ''}`).join('\n')}`, k.best.length && `Watched most on this channel:\n${k.best.map((x) => `- ${x}`).join('\n')}`, k.weak.length && `Watched least:\n${k.weak.map((x) => `- ${x}`).join('\n')}`,
].filter(Boolean).join('\n');
const plain = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '').replace(/(official|tiktok|insta(gram)?|youtube|yt|shorts)/g, '');
/** Accounts put together so that each channel has at most one on every place. Those that are called alike find each other first. */
export function bundle<T extends { id: string; site: string; name: string }>(l: T[], together: boolean): T[][] {
  if (!together) return l.map((x) => [x]); const out: T[][] = [], left = [...l], fits = (g: T[], x: T) => !g.some((y) => y.site === x.site);
  for (const x of l) { const g = out.find((y) => fits(y, x) && !!plain(x.name) && y.some((z) => plain(z.name) === plain(x.name))); if (g) { g.push(x); left.splice(left.indexOf(x), 1); } else if (l.some((y) => y.id !== x.id && y.site !== x.site && !!plain(x.name) && plain(y.name) === plain(x.name))) { out.push([x]); left.splice(left.indexOf(x), 1); } }
  for (const x of left) { const g = out.find((y) => fits(y, x)); if (g) g.push(x); else out.push([x]); } return out;
}
/** What a channel still needs before it can run. Empty when it can. */
export const needs = (c: Channel, site: (k: string) => string | null): string => { if (!c.projectId) return 'Choose the game it is about.'; if (!c.ways.length) return 'Choose at least one account.'; const s = c.ways.map(site); if (s.some((x) => x === null)) return 'One of its accounts is no longer linked.'; if (new Set(s).size < s.length) return 'Two of its accounts are on the same place. Give each a channel of its own.'; return ''; };
