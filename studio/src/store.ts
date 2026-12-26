import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react'; import type { Ask, Conv, Idea, Item, Live, Project, Settings, Task } from '../shared/types';
declare global { interface Window { studio: { call(m: string, a?: any): Promise<any>; host(m: string, a?: any): Promise<any>; on(f: (ev: string, p: any) => void): () => void; pathOf(f: File): string; platform: string } } }
export type Room = 'shop' | 'bench' | 'muse' | 'board' | 'refs' | 'memory' | 'book' | 'tools' | 'spending' | 'settings';
export interface Toast { id: number; tone: 'info' | 'good' | 'warn' | 'bad'; text: string; act?: { label: string; go: () => void } }
export interface State {
  ready: boolean; engine: { up: boolean; again?: boolean; detail?: string }; settings: Settings; key: any; auth: any; models: any[]; lenses: Record<string, string>; platform: string; projects: Project[]; pid: string; room: Room; convs: Record<string, Conv[]>; open: { dev: string; creative: string }; items: Record<string, Item[]>; more: Record<string, boolean>; lives: Record<string, Live>; asks: Ask[]; ideas: Record<string, Idea[]>; tasks: Record<string, { tasks: Task[]; on: boolean }>;
  today: number; credit: any; toasts: Toast[]; scan: { done: number; total: number; label: string } | null; dialog: any; palette: boolean; file: { path: string; line?: number; view?: 'code' | 'diff'; from?: string; to?: string } | null; side: boolean; live: boolean; split: boolean; tab: string; tick: Record<string, number>; seen: boolean; words: { id: number; key: string } | null; focusMem?: string; focusHist?: string; focusRef?: string; found: any;
}
const saved = (() => { try { return JSON.parse(localStorage.getItem('desk') || '{}'); } catch { return {}; } })();
export let S: State = { ready: false, engine: { up: true }, settings: null as any, key: {}, auth: null, models: [], lenses: {}, platform: '', projects: [], pid: saved.pid || '', room: 'shop', convs: {}, open: { dev: '', creative: '' }, items: {}, more: {}, lives: {}, asks: [], ideas: {}, tasks: {}, today: 0, credit: null, toasts: [], scan: null, dialog: null, palette: false, file: null, side: saved.side ?? true, live: saved.live ?? true, split: saved.split ?? false, tab: 'live', tick: {}, seen: true, words: null, found: null };
const subs = new Set<() => void>(); let queued = false;
export function set(p: Partial<State> | ((s: State) => Partial<State>)) { S = { ...S, ...(typeof p === 'function' ? p(S) : p) }; if (!queued) { queued = true; queueMicrotask(() => { queued = false; for (const f of subs) f(); }); } }
export function use<T>(f: (s: State) => T): T { const r = useRef(f); r.current = f; return useSyncExternalStore((c) => { subs.add(c); return () => subs.delete(c); }, () => r.current(S)); }
const keep = () => localStorage.setItem('desk', JSON.stringify({ pid: S.pid, side: S.side, live: S.live, split: S.split }));

export const call = (m: string, a?: any) => window.studio.call(m, a), host = (m: string, a?: any) => window.studio.host(m, a);
/** Runs something the user asked for and says plainly when it could not be done. */
export async function go<T>(f: () => Promise<T>): Promise<T | undefined> { try { return await f(); } catch (e: any) { toast('bad', e.message || String(e)); return undefined; } }
let tid = 0; export function toast(tone: Toast['tone'], text: string, act?: Toast['act']) { const t = { id: ++tid, tone, text, act }; if (S.toasts.some((x) => x.text === text)) return; set((s) => ({ toasts: [...s.toasts.slice(-3), t] })); setTimeout(() => drop(t.id), tone === 'bad' || act ? 9000 : 4600); } export const drop = (id: number) => set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) }));
export const project = (s: State = S) => s.projects.find((p) => p.id === s.pid), bump = (k: string) => set((s) => ({ tick: { ...s.tick, [k]: (s.tick[k] || 0) + 1 } }));
/** Loads something and loads it again whenever one of its reasons changes. */
export function useLoad<T>(f: () => Promise<T>, deps: any[], ticks: string[] = []): [T | undefined, () => void, string] { const [v, setV] = useState<T>(), [err, setErr] = useState(''), key = use((s) => ticks.map((t) => s.tick[t] || 0).join()), n = useRef(0); const run = useCallback(() => { const k = ++n.current; f().then((r) => { if (k === n.current) { setV(r); setErr(''); } }, (e) => { if (k === n.current) setErr(e.message); }); }, deps); useEffect(run, [run, key]); return [v, run, err]; }

export function enter(room: Room) { if (S.room !== room) set({ room, file: null }); }
export async function openProject(pid: string, room: Room = 'bench') { set((s) => ({ pid, room, file: null, open: s.pid === pid ? s.open : { dev: '', creative: '' } })); keep(); call('project.open', { id: pid }).catch(() => {}); await loadProject(pid); }
export async function loadProject(pid: string) { const [cs, ideas, tasks] = await Promise.all([call('convs', { projectId: pid }), call('ideas', { projectId: pid }), call('tasks', { projectId: pid })]); set((s) => ({ convs: { ...s.convs, [pid]: cs }, ideas: { ...s.ideas, [pid]: ideas }, tasks: { ...s.tasks, [pid]: tasks } })); if (S.pid !== pid) return; const pick = (r: string) => cs.find((c: Conv) => c.role === r && c.origin !== '')?.id || ''; const o = { dev: S.open.dev || pick('dev'), creative: S.open.creative || pick('creative') }; set({ open: o }); for (const k of [o.dev, o.creative]) if (k) loadItems(k); }
export async function loadItems(id: string) { if (S.items[id]) return; const l: Item[] = await call('conv.items', { id }); set((s) => ({ items: { ...s.items, [id]: l }, more: { ...s.more, [id]: l.length >= 160 } })); }
export async function older(id: string) { const l = S.items[id]; if (!l?.length || !S.more[id]) return; const o: Item[] = await call('conv.items', { id, before: l[0].seq }); set((s) => ({ items: { ...s.items, [id]: [...o, ...s.items[id]] }, more: { ...s.more, [id]: o.length >= 160 } })); }
export function openConv(c: { id: string; role: string; projectId: string }) { if (c.projectId !== S.pid) { set({ pid: c.projectId, open: { dev: '', creative: '' } }); keep(); loadProject(c.projectId); } set((s) => ({ open: { ...s.open, [c.role]: c.id }, room: c.role === 'dev' ? 'bench' : 'muse', file: null })); loadItems(c.id); }
export async function newConv(role: 'dev' | 'creative', o: any = {}) { const c: Conv = await call('conv.new', { projectId: S.pid, role, ...o }); set((s) => ({ items: { ...s.items, [c.id]: [] } })); openConv(c); return c; }
export function flip(k: 'side' | 'live' | 'split') { set((s) => ({ [k]: !s[k] }) as any); keep(); }
export async function setSettings(p: any) { const s = await go(() => call('settings.set', p)); if (s) { set({ settings: s }); prefs(); } } export const prefs = () => { const s = S.settings; document.documentElement.classList.toggle('still', s.reduced || matchMedia('(prefers-reduced-motion: reduce)').matches); host('prefs', { notify: s.notify, background: s.background, scale: s.scale }).catch(() => {}); };
let wid = 0; export const cheer = (key: string) => { const w = { id: ++wid, key }; set({ words: w }); setTimeout(() => { if (S.words === w) set({ words: null }); }, 1200); };

export async function boot() {
  const b = await call('boot'); set({ ready: true, settings: b.settings, key: b.key, auth: b.auth, models: b.models, lenses: b.lenses, platform: b.platform, projects: b.projects, lives: Object.fromEntries(b.lives.map((l: Live) => [l.convId, l])), asks: b.asks, today: b.today, credit: b.credit, items: {} }); prefs(); if (!b.projects.some((p: Project) => p.id === S.pid)) set({ pid: b.projects[0]?.id || '' }); if (S.pid) loadProject(S.pid).catch(() => {});
  for (const n of b.notes) toast('warn', n); if (b.settings.setup && (!b.auth || Date.now() - b.auth.at > 864e5)) call('auth').then((a) => set({ auth: a, key: a.key }), () => {});
}
const deltas = new Map<string, string>(); let frame = 0; const flush = () => { frame = 0; const by = new Map<string, [string, string][]>(); for (const [k, t] of deltas) { const [c, i] = k.split('|'); by.set(c, [...(by.get(c) || []), [i, t]]); } deltas.clear(); set((s) => { const items = { ...s.items }; for (const [c, l] of by) if (items[c]) items[c] = items[c].map((x) => { const d = l.find(([i]) => i === x.id); return d ? { ...x, data: { ...x.data, text: x.data.text + d[1] } } : x; }); return { items }; }); };
const money = () => Promise.all([call('spending', { days: 1 })]).then(([r]) => set({ today: r.today, credit: r.credit }), () => {});
export const heard = new Set<(ev: string, p: any) => void>();
export function listen() {
  let mt: any; return window.studio.on((ev, p) => {
    switch (ev) {
      case 'delta': { const k = `${p.convId}|${p.id}`; deltas.set(k, (deltas.get(k) || '') + p.text); frame ||= requestAnimationFrame(flush); if (!S.seen) { clearTimeout(mt); mt = setTimeout(flush, 500); } break; }
      case 'item': { if (deltas.size) flush(); const l = S.items[p.convId]; if (!l) break; const i = l.findIndex((x) => x.id === p.id); set((s) => ({ items: { ...s.items, [p.convId]: i < 0 ? [...l, p] : l.map((x, n) => (n === i ? { ...p } : x)) } })); break; }
      case 'item:gone': set((s) => ({ items: { ...s.items, [p.convId]: (s.items[p.convId] || []).filter((x) => x.id !== p.id) } })); break;
      case 'live': set((s) => ({ lives: { ...s.lives, [p.convId]: p } })); break; case 'ask': set((s) => ({ asks: [...s.asks.filter((a) => a.id !== p.id), p] })); break; case 'ask:done': set((s) => ({ asks: s.asks.filter((a) => a.id !== p.id) })); break;
      case 'conv': set((s) => { const l = s.convs[p.projectId] || []; return { convs: { ...s.convs, [p.projectId]: [p, ...l.filter((c) => c.id !== p.id)].sort((a, b) => +b.pinned - +a.pinned || b.updated - a.updated) } }; }); break;
      case 'conv:gone': set((s) => ({ convs: Object.fromEntries(Object.entries(s.convs).map(([k, l]) => [k, l.filter((c) => c.id !== p.id)])), open: { dev: s.open.dev === p.id ? '' : s.open.dev, creative: s.open.creative === p.id ? '' : s.open.creative } })); break;
      case 'projects': call('projects').then((projects) => set({ projects })); bump('projects'); break; case 'ideas': call('ideas', p).then((l) => set((s) => ({ ideas: { ...s.ideas, [p.projectId]: l } }))); break; case 'tasks': case 'queue': call('tasks', p).then((l) => set((s) => ({ tasks: { ...s.tasks, [p.projectId]: l } }))); break;
      case 'settings': set({ settings: p }); break; case 'scan': set({ scan: p.label ? p : null }); break; case 'turn': money(); bump('turn'); bump('projects'); break; case 'spent': money(); break; case 'fault': toast('bad', `Something broke in the engine: ${p.text.split('\n')[0]}`); break;
      case 'engine': set({ engine: p }); if (p.up && S.ready) boot().catch(() => {}); break; case 'closing': set({ dialog: { kind: 'closing', n: p.n } }); break; case 'seen': set({ seen: p.on }); break; case 'goto': { const c = Object.values(S.convs).flat().find((x) => x.id === p.convId); if (c) openConv(c); else if (p.projectId) openProject(p.projectId, 'board'); break; } default: bump(ev);
    } for (const f of heard) f(ev, p);
  });
}
