import type { DB } from './db'; import { id } from './db'; import type { Settings } from '../shared/types'; import { WAS, mend, settle, type Op, type Plan } from '../shared/house'; import { applyAll, type Auto } from '../shared/auto'; import { DECOR } from '../shared/shop'; import type { Shop } from './shop';
/** Keeps what stands in the flat and takes the mon for it. Every step can be taken back in full while the studio is open. */
export class House {
  private past: { plan: Plan; cost: number; what: string }[] = []; private next: { plan: Plan; cost: number; what: string }[] = []; private plan: Plan;
  constructor(private db: DB, private shop: Shop, private settings: () => Settings, private emit: (c: string, p: any) => void) { const had = db.kv<any>('house', null); this.plan = mend(had); if (had?.v !== 2) this.moveIn(); }
  /** Things bought before he could place them himself: what was out stays out, the rest is paid back. */
  private moveIn() { const own = this.shop.own().filter((k) => k.startsWith('room:')).map((k) => k.slice(5)), out = this.settings().room || []; let back = 0; for (const k of own) { const d = DECOR[k], n = WAS[k], at = out.includes(k) && d && settle(this.plan, n, d.at[0], d.at[2], d.turn || 0, [], '', d.hang ? d.at[1] : undefined); if (at) this.plan.items.push({ id: id(), k: n, ...at, dye: '' }); else back += d?.price || 0; } this.db.tx(() => { if (back) this.shop.spend(-back, 'house:movein', 'Workshop things, paid back'); this.db.setKv('house', this.plan); }); }
  state() { return { plan: this.plan, undo: this.past.at(-1)?.what ?? null, redo: this.next.at(-1)?.what ?? null }; }
  private keep(p: Plan) { this.plan = p; this.db.setKv('house', p); const s = this.state(); this.emit('house', {}); return s; }
  do(op: Op | Auto) { const r = applyAll(this.plan, op, { level: this.shop.rank(), made: this.settings().made }, id()); this.db.tx(() => { this.shop.spend(r.cost, `house:${id()}`, r.what); this.past.push({ plan: this.plan, cost: r.cost, what: r.what || 'Moved' }); if (this.past.length > 80) this.past.shift(); this.next = []; this.db.setKv('house', r.plan); }); return { ...this.keep(r.plan), cost: r.cost }; }
  undo() { const s = this.past.at(-1); if (!s) throw new Error('There is nothing to take back.'); this.db.tx(() => { this.shop.spend(-s.cost, `house:${id()}`, `${s.what}, taken back`); this.past.pop(); this.next.push({ plan: this.plan, cost: s.cost, what: s.what }); }); return this.keep(s.plan); }
  redo() { const s = this.next.at(-1); if (!s) throw new Error('There is nothing to do again.'); this.db.tx(() => { this.shop.spend(s.cost, `house:${id()}`, s.what); this.next.pop(); this.past.push({ plan: this.plan, cost: s.cost, what: s.what }); }); return this.keep(s.plan); }
  /** Something he made himself was taken apart: it goes from the flat too. */
  gone(k: string) { if (!this.plan.items.some((i) => i.k === k)) return; this.past = []; this.next = []; this.keep({ ...this.plan, items: this.plan.items.filter((i) => i.k !== k) }); }
  api() { return { house: () => this.state(), 'house.do': (a: Op | Auto) => this.do(a), 'house.undo': () => this.undo(), 'house.redo': () => this.redo() }; }
}
