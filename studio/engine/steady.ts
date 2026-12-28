import { now, type DB } from './db'; import type { Agents } from './agent'; import type { Accounts } from './accounts'; import type { Conv } from '../shared/types';
/** "Do it all": a conversation that goes on by itself until its own list is done. It never goes past a spending limit, and it stops when a round brings nothing. */
export const ROUNDS = 12, MORE = 'Go on with what is still open on your list. Do not repeat what is done. Check the result yourself, and stop only when everything is finished or when you truly need a decision from me.';
export interface EndOf { ok: boolean; why: string; files: number; scope?: string }
export class Steady {
  private at = new Map<string, { n: number; open: number; still: number }>();
  constructor(private d: { db: DB; agents: Agents; accounts: Accounts; room: (convId: string, projectId: string) => number | undefined }) {}
  /** The person said something themselves: the count begins again. */
  spoke(convId: string) { this.at.delete(convId); }
  /** What happens now that a turn has ended: another round, a wait for the account, or nothing. */
  next(c: Conv, e: EndOf): { do: 'go' | 'wait' | 'stop'; at?: number; say?: string } {
    if (!c.solo || c.role !== 'dev' || c.origin === 'routine' || (c as any).job) return { do: 'stop' };
    if (e.why === 'limit') { const t = this.d.accounts.get(c.lastAccount || '')?.limitAt || 0; return t > now() ? { do: 'wait', at: t + 60e3, say: 'The account ran out. This goes on by itself when it opens again.' } : { do: 'stop' }; }
    const open = this.d.agents.openTodos(c.id), part = e.why === 'budget' && e.scope === 'message'; if (!part && (!e.ok || !open)) { this.at.delete(c.id); return { do: 'stop' }; }
    const left = this.d.room(c.id, c.projectId); if (left !== undefined && left < .05) return { do: 'stop', say: 'It would go on, but a spending limit is reached.' };
    const s = this.at.get(c.id) || { n: 0, open: 1e9, still: 0 }; s.still = e.files === 0 && open >= s.open ? s.still + 1 : 0; s.open = open; s.n++; this.at.set(c.id, s);
    if (s.still >= 2) { this.at.delete(c.id); return { do: 'stop', say: 'Stopped going on by itself: two rounds brought nothing new. Tell it what to do differently.' }; } if (s.n > ROUNDS) { this.at.delete(c.id); return { do: 'stop', say: `Stopped going on by itself after ${ROUNDS} rounds. Say "go on" if it is on the right way.` }; }
    return { do: 'go' };
  }
}
