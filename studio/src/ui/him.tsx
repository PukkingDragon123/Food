import { useEffect, useRef } from 'react'; import { S, use } from '../store'; import type { Doing } from '../../shared/types'; import { doing as act, dressUp, portrait, stage } from '../three/stage'; import { cx } from './kit';
/** The filmed desk, for computers that cannot draw him live. */
const FILM: Partial<Record<Doing, string>> = { coding: 'coding', writing: 'coding', researching: 'researching', testing: 'testing', tool: 'testing', retrying: 'retrying', waiting: 'waiting', error: 'error', finished: 'finished', idle: 'idle', stopped: 'idle' };
/** Clawd, the mascot, wherever he is wanted. There is one of him: he moves from room to room. What he does follows the agent's own events and nothing else. */
export function Him({ doing, aim = .66, zoom = 1, className, whole, desk, lines }: { doing: Doing; aim?: number; zoom?: number; className?: string; whole?: boolean; /** At his desk, with the computer that shows `lines`. */ desk?: boolean; lines?: string[] }) {
  const r = useRef<HTMLDivElement>(null), off = use((s) => s.settings.quality === 'off'), wear = use((s) => s.settings.wear), seen = use((s) => s.seen);
  useEffect(() => { if (off || !r.current) return; const el = r.current, p = portrait(), s = stage(); p.aim = aim; p.zoom = zoom; p.desk = !!desk; if (!s.mount(el, p)) return; const un = p.bind(el); return () => { un(); s.leave(el); }; }, [off, aim, zoom, desk]); const said = lines?.join('\n') || '';
  useEffect(() => { if (desk && !off && said) portrait().tell(said.split('\n')); }, [said, desk, off]);
  useEffect(() => { if (!off && !stage().dead) act(doing); }, [doing, off]); useEffect(() => { if (!off) dressUp(wear); }, [wear, off]); useEffect(() => { if (seen && !off) stage().wake(); }, [seen, off]);
  return <div ref={r} className={cx('him', desk && 'atdesk', className)}><img src={desk ? `/assets/desk/${FILM[doing] || 'thinking'}.webp` : whole ? '/assets/pose_hello.webp' : '/assets/clawd.webp'} alt="" draggable={false} /></div>;
}
/** A picture of him for the moments when a room has nothing in it yet. */
export const Pose = ({ n, h = 148 }: { n: 'hello' | 'work' | 'think' | 'search' | 'sleep' | 'happy' | 'sad' | 'oops' | 'film' | 'carry' | 'read' | 'rich'; h?: number }) => <img className="pose" src={`/assets/pose_${n}.webp`} alt="" style={{ height: h }} draggable={false} />;
void S;
