import { useSyncExternalStore } from 'react'; import { call } from '../store';
/** What lies on the cutting table right now. Small, so that every page can ask without loading the film tools. */
const ears = new Set<() => void>(); let snap = { story: '', step: '', part: 0, held: false };
export const pressed = { get story() { return snap.story; }, get step() { return snap.step; }, get part() { return snap.part; }, get held() { return snap.held; }, set held(v: boolean) { snap = { ...snap, held: v }; for (const f of ears) f(); }, say(story: string, step: string, part: number) { snap = { ...snap, story, step, part }; for (const f of ears) f(); } };
export const usePressed = () => useSyncExternalStore((f) => { ears.add(f); return () => ears.delete(f); }, () => snap);
/** The film tools are only loaded when a film really waits. */
export const press = async () => { if (snap.story) return import('./press').then((m) => m.check()); if (!snap.held && (await call('stack.next').catch(() => null) || await call('clip.next').catch(() => null))) await import('./press').then((m) => m.press()); }, hold = (on: boolean) => import('./press').then((m) => m.hold(on));
