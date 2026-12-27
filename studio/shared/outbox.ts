import { outlet, tubeOf, unfit, type Media, type Post } from './desk'; import { roadTo, siteOf, wayFor, type Way } from './ways';
/** Films on their way out: one film, all the places it goes to, at one time. */
export type Rhythm_ = 'day' | 'two' | 'week';
export const GAPS: { id: Rhythm_; label: string; days: number }[] = [{ id: 'day', label: 'One a day', days: 1 }, { id: 'two', label: 'Every second day', days: 2 }, { id: 'week', label: 'One a week', days: 7 }];
/** A place as people name it. YouTube is one place, though a film lands on one of two shelves there. */
export interface Site { id: string; name: string; icon: string; way: { id: string; name: string; bad: string; kind: string } | null; /** It can be connected, so the studio can do it alone. */ road: boolean }
const PLACES_ = ['tiktok', 'reels', 'youtube', 'discord', 'x', 'threads', 'facebook', 'pinterest', 'linkedin', 'bluesky', 'telegram', 'mastodon'];
export const ICON: Record<string, string> = { tiktok: 'music', reels: 'film', youtube: 'create', discord: 'bell', x: 'promote', threads: 'text', facebook: 'team', bluesky: 'spark', telegram: 'parcel', mastodon: 'chat', linkedin: 'chart', pinterest: 'refs' };
export const channelFor = (site: string, m?: Media | null) => (site === 'youtube' ? tubeOf(m) : site);
export const siteFor = (channel: string) => (channel === 'shorts' ? 'youtube' : channel);
export const sites = (ways: Way[], projectId: string): Site[] => PLACES_.map((k) => { const w = wayFor(ways, k, projectId); return { id: k, name: outlet(k).name, icon: ICON[k], way: w && { id: w.id, name: w.name, bad: w.bad, kind: w.kind }, road: !!roadTo(k) }; }).sort((a, b) => Number(!!b.way) - Number(!!a.way));
export const no = (site: string, m: Media) => unfit(channelFor(site, m), m);
/** The words for one place: its own, else the short ones where little fits, else the ones for all. */
export const wordsFor = (site: string, f: { text: string; short?: string; own?: Record<string, string> }) => { const own = f.own?.[site]; if (own !== undefined) return own; const most = outlet(site === 'youtube' ? 'youtube' : site).text || 0; return most && most < 600 && f.short?.trim() && [...f.text].length > most * .9 ? f.short : f.text; };
export interface Auto { on: boolean; to: string[]; /** next: the next free day at `time`. now: a quarter of an hour after it was saved, time enough to stop it. */ when: 'next' | 'now'; time: string; words: 'claude' | 'name' }
export const AUTO: Auto = { on: false, to: [], when: 'next', time: '18:00', words: 'claude' };
export interface Batch { id: string; title: string; file: string; day: string; time: string; projectId: string; posts: Pick<Post, 'id' | 'channel' | 'state' | 'going' | 'link'>[]; state: 'waits' | 'draft' | 'going' | 'out' | 'stuck' }
export { siteOf };
/** A file name as a person would write it. */
export const nameOfFilm = (f: string) => { let s = f.split(/[\\/]/).pop()!.replace(/\.[^.]+$/, '').replace(/_+/g, ' '); for (let was = ''; was !== s;) { was = s; s = s.replace(/[\s-]*(\d{3,4}p|final|export(ed)?|v\d+|copy|\(\d+\))\s*$/i, ''); } s = s.replace(/\s+/g, ' ').trim(); return s ? s[0].toUpperCase() + s.slice(1) : 'New film'; };
