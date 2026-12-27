/** When a repeated task runs. Everything is worked out on the clock on the wall, so nine o'clock stays nine o'clock through summer time, a time that is skipped once a year still gets its run, and one that happens twice gets only one. */
export type Beat = 'daily' | 'weekdays' | 'weekly' | 'hours' | 'start' | 'accept' | 'film';
export interface Rhythm { kind: Beat; at?: string; days?: number[]; every?: number }
export const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
export const BEATS: { id: Beat; label: string; about: string }[] = [
  { id: 'daily', label: 'Every day', about: 'At the same time each day' }, { id: 'weekdays', label: 'Weekdays', about: 'Monday to Friday' }, { id: 'weekly', label: 'Weekly', about: 'On the days you choose' }, { id: 'hours', label: 'Every few hours', about: 'Counted from when you switch it on' }, { id: 'start', label: 'When I open the studio', about: 'Once, shortly after it opens' }, { id: 'accept', label: 'After I accept a task', about: 'Several in a row count as one' }, { id: 'film', label: 'After I save a film', about: 'Each time a film is finished in the video editor' },
];
export const here = () => Intl.DateTimeFormat().resolvedOptions().timeZone;
const forms = new Map<string, Intl.DateTimeFormat>(), form = (z: string) => { let f = forms.get(z); if (!f) forms.set(z, f = new Intl.DateTimeFormat('en-US', { timeZone: z, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric', second: 'numeric' })); return f; };
export function wall(t: number, zone = here()) { const p: any = {}; for (const x of form(zone).formatToParts(new Date(t))) p[x.type] = +x.value; return { y: p.year as number, m: p.month as number, d: p.day as number, h: p.hour as number, i: p.minute as number, s: p.second as number, day: new Date(Date.UTC(p.year, p.month - 1, p.day)).getUTCDay() }; }
const shift = (t: number, zone: string) => { const w = wall(t, zone); return Date.UTC(w.y, w.m - 1, w.d, w.h, w.i, w.s) - Math.floor(t / 1000) * 1000; };
/** The moment a clock in that place shows this date and time. In the hour that is skipped: as much later as the clocks jump. In the hour that comes twice: the first one. */
export function moment(y: number, m: number, d: number, h: number, i: number, zone = here()) {
  const flat = Date.UTC(y, m - 1, d, h, i), tries = [flat - shift(flat - 864e5, zone), flat - shift(flat + 864e5, zone)], ok = tries.filter((t) => { const w = wall(t, zone); return w.h === h && w.i === i; }); return ok.length ? Math.min(...ok) : Math.max(...tries);
}
export const timeOf = (s = '09:00') => { const m = /^(\d{1,2}):(\d{2})$/.exec(s.trim()); if (!m || +m[1] > 23 || +m[2] > 59) throw new Error('Write the time like 09:30.'); return [+m[1], +m[2]] as [number, number]; };
/** The next run after a moment; 0 when it waits for something to happen instead of a time. `from` is when it was switched on. */
export function next(r: Rhythm, after: number, from = after, zone = here()): number {
  if (r.kind === 'start' || r.kind === 'accept' || r.kind === 'film') return 0;
  if (r.kind === 'hours') { const step = Math.max(1, Math.min(168, Math.round(r.every || 6))) * 36e5; return after < from ? from + step : from + (Math.floor((after - from) / step) + 1) * step; }
  const [h, i] = timeOf(r.at), on = r.kind === 'daily' ? [0, 1, 2, 3, 4, 5, 6] : r.kind === 'weekdays' ? [1, 2, 3, 4, 5] : (r.days || []).filter((d) => d >= 0 && d < 7); if (!on.length) throw new Error('Choose at least one day.');
  const w = wall(after, zone); for (let n = 0; n < 9; n++) { const q = new Date(Date.UTC(w.y, w.m - 1, w.d + n)); if (!on.includes(q.getUTCDay())) continue; const t = moment(q.getUTCFullYear(), q.getUTCMonth() + 1, q.getUTCDate(), h, i, zone); if (t > after) return t; } return 0;
}
/** How many runs fall after `a` and up to `b`. */
export function between(r: Rhythm, a: number, b: number, from = a, zone = here(), max = 999) { let n = 0, t = next(r, a, from, zone); while (t && t <= b && n < max) { n++; t = next(r, t, from, zone); } return n; }
export const perMonth = (r: Rhythm, now: number, zone = here()) => between(r, now, now + 30 * 864e5, now, zone);
export function say(r: Rhythm) { if (r.kind === 'daily') return `Every day at ${r.at}`; if (r.kind === 'weekdays') return `Monday to Friday at ${r.at}`; if (r.kind === 'hours') return r.every === 1 ? 'Every hour' : `Every ${r.every} hours`; if (r.kind === 'start') return 'When you open the studio'; if (r.kind === 'accept') return 'After you accept a task'; if (r.kind === 'film') return 'After you save a film'; const d = [...(r.days || [])].sort((a, b) => ((a + 6) % 7) - ((b + 6) % 7)); return d.length === 7 ? `Every day at ${r.at}` : `${d.length === 1 ? DAYS[d[0]] : d.map((x) => DAYS[x].slice(0, 3)).join(', ')} at ${r.at}`; }
/** The first moment of the next month, by the clock here. */
export const nextMonth = (t: number, zone = here()) => { const w = wall(t, zone), q = new Date(Date.UTC(w.y, w.m, 1)); return moment(q.getUTCFullYear(), q.getUTCMonth() + 1, 1, 0, 0, zone); };
export const monthOf = (t: number, zone = here()) => { const w = wall(t, zone); return `${w.y}-${String(w.m).padStart(2, '0')}`; }, monthStart = (t: number, zone = here()) => { const w = wall(t, zone); return moment(w.y, w.m, 1, 0, 0, zone); };
export const dateOf = (t: number, zone = here()) => { const w = wall(t, zone); return `${w.y}-${String(w.m).padStart(2, '0')}-${String(w.d).padStart(2, '0')}`; };
