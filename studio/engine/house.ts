import type { DB } from './db'; import { id } from './db'; import type { Settings } from '../shared/types'; import { apply, mend, type Op, type Plan } from '../shared/house'; import type { Shop } from './shop';
/** Keeps the house and takes the mon for it. Every step can be taken back in full while the studio is open. */
export class House {
  private past: { plan: Plan; cost: number; what: string }[] = []; private next: { plan: Plan; cost: number; what: string }[] = []; private plan: Plan;
  constructor(private db: DB, private shop: Shop, private settings: () => Settings, private emit: (c: string, p: any) => void) { this.plan = mend(db.kv('house', null)); }
  state() { return { plan: this.plan, undo: this.past.at(-1)?.what ?? null, redo: this.next.at(-1)?.what ?? null }; }
  private keep(p: Plan) { this.plan = p; this.db.setKv('house', p); const s = this.state(); this.emit('house', {}); return s; }
  do(op: Op) { const r = apply(this.plan, op, { level: this.shop.rank(), made: this.settings().made }, id()); this.db.tx(() => { this.shop.spend(r.cost, `house:${id()}`, r.what); this.past.push({ plan: this.plan, cost: r.cost, what: r.what || 'Moved' }); if (this.past.length > 80) this.past.shift(); this.next = []; this.db.setKv('house', r.plan); }); return { ...this.keep(r.plan), cost: r.cost }; }
  undo() { const s = this.past.at(-1); if (!s) throw new Error('There is nothing to take back.'); this.db.tx(() => { this.shop.spend(-s.cost, `house:${id()}`, `${s.what}, taken back`); this.past.pop(); this.next.push({ plan: this.plan, cost: s.cost, what: s.what }); }); return this.keep(s.plan); }
  redo() { const s = this.next.at(-1); if (!s) throw new Error('There is nothing to do again.'); this.db.tx(() => { this.shop.spend(s.cost, `house:${id()}`, s.what); this.next.pop(); this.past.push({ plan: this.plan, cost: s.cost, what: s.what }); }); return this.keep(s.plan); }
  /** Something he made himself was taken apart: it goes from the house too. */
  gone(k: string) { if (!this.plan.items.some((i) => i.k === k)) return; this.past = []; this.next = []; this.keep({ ...this.plan, items: this.plan.items.filter((i) => i.k !== k) }); }
  api() { return { house: () => this.state(), 'house.do': (a: Op) => this.do(a), 'house.undo': () => this.undo(), 'house.redo': () => this.redo() }; }
}
