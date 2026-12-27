/** The things he puts in the flat: where they may stand, what they cost, and what the build tree opens up. The engine and the window use the same rules, so the price you see is the price you pay. */
import RAW from './house.json'; import MAP from './flat.json'; import type { Made } from './made';
export interface Thing { id: string; name: string; kind: string; price: number; line: string; s: number; w: number; h: number; d: number; low: number; cx: number; cz: number }
export interface Skin { id: string; name: string; color: string; price: number; paper?: { w: number; r: number; k: number }; tex?: string; m?: number; tint?: number[] }
/** The game's furniture stands a little larger here, to go with the flat's own. */
const BIG = 1.24, big = (n: number) => Math.round(n * BIG * 1000) / 1000;
export const THINGS: Record<string, Thing> = Object.fromEntries((RAW.things as Thing[]).map((t) => [t.id, { ...t, s: t.s * BIG, w: big(t.w), h: big(t.h), d: big(t.d), low: big(t.low), cx: big(t.cx), cz: big(t.cz) }])), PAPERS: Skin[] = [{ id: '', name: 'As it was', color: '#f0e8d8', price: 0 }, ...(RAW.papers as Skin[]).filter((p) => p.id !== 'plaster')], FLOORS: Skin[] = [{ id: '', name: 'As it was', color: '#d9bb8c', price: 0 }, { id: 'tatami', name: 'Tatami', color: '#c9bf88', price: 30, tex: 'tatami', m: .9, tint: [1.1, 1.08, .95] }, ...(RAW.floors as Skin[])];
/** The two halves of the flat: the workshop with the kitchen, and the tatami room. */
export type Side = 'work' | 'mats'; export const SIDES: { id: Side; name: string }[] = [{ id: 'work', name: 'Workshop' }, { id: 'mats', name: 'Tatami room' }], SPLIT = -.12;
export interface Put { id: string; k: string; x: number; z: number; r: number; y: number; dye: string } export interface Plan { v: 2; walls: Record<Side, string>; floors: Record<Side, string>; items: Put[]; tree: string[] }
export interface Node { id: string; name: string; line: string; price: number; level: number; needs: string[]; x: number; y: number; icon: string }
/** What can be learned, and in what order. */
export const TREE: Node[] = [
  { id: 'start', name: 'Your flat', line: 'Simple furniture and plain colours.', price: 0, level: 1, needs: [], x: 0, y: 2, icon: 'home' },
  { id: 'hooks', name: 'Things on the wall', line: 'Mirrors, plates, a dartboard.', price: 140, level: 1, needs: ['start'], x: 1, y: 0, icon: 'camera' }, { id: 'treasure', name: 'Treasures', line: 'Small finds for the shelves.', price: 180, level: 2, needs: ['hooks'], x: 2, y: 0, icon: 'chest' },
  { id: 'joiner', name: 'The joiner', line: 'Beds, cabinets, good chairs.', price: 380, level: 3, needs: ['start'], x: 1, y: 1, icon: 'tools' }, { id: 'antique', name: 'Antiques', line: 'The finest pieces in the catalogue.', price: 900, level: 5, needs: ['joiner'], x: 2, y: 1, icon: 'trophy' },
  { id: 'paper', name: 'Printed paper', line: 'Seven old wallpapers.', price: 240, level: 2, needs: ['start'], x: 1, y: 2, icon: 'refs' }, { id: 'floors', name: 'Laid floors', line: 'Parquet, café tiles, terrazzo.', price: 260, level: 2, needs: ['paper'], x: 2, y: 2, icon: 'cube' }, { id: 'dye', name: 'Dye house', line: 'Everything in the colour you like.', price: 260, level: 3, needs: ['floors'], x: 3, y: 2, icon: 'sticker' },
  { id: 'lamps', name: 'Lamps', line: 'Lanterns, oil lamps, a stove.', price: 120, level: 1, needs: ['start'], x: 1, y: 3, icon: 'fx' }, { id: 'glow', name: 'Evening glow', line: 'Your lamps light up after dark.', price: 280, level: 3, needs: ['lamps'], x: 2, y: 3, icon: 'streak' },
  { id: 'green', name: 'Green corner', line: 'Big plants and garden things.', price: 160, level: 1, needs: ['start'], x: 1, y: 4, icon: 'plant' },
];
export const DYES: [string, string, string][] = [['', 'As it came', ''], ['ivory', 'Ivory', '#e6dac2'], ['mustard', 'Mustard', '#c99a3c'], ['rust', 'Rust', '#a8502f'], ['rose', 'Dusty rose', '#c48a80'], ['sage', 'Sage', '#8b9b74'], ['forest', 'Forest', '#3f5a44'], ['indigo', 'Indigo', '#34506e'], ['plum', 'Plum', '#6a4560'], ['ink', 'Ink', '#37302e']];
export const LAMPS = new Set(['desklamp', 'oil_lamp', 'lantern', 'sconce', 'diya', 'stove', 'tv']), GREEN = new Set(['pachira', 'fig', 'planter', 'garden', 'gnome']), FINDS = new Set(['bust', 'urn', 'brassvase', 'camera', 'horse', 'elephant', 'cat', 'shell', 'cassette']);
export const needOf = (t: Thing) => (t.price >= 330 ? 'antique' : t.price >= 220 ? 'joiner' : LAMPS.has(t.id) ? 'lamps' : GREEN.has(t.id) ? 'green' : t.kind === 'wall' ? 'hooks' : FINDS.has(t.id) ? 'treasure' : '');
export const TOPS = new Set(['round_table', 'side_table', 'cabinet', 'tansu', 'console', 'coffee', 'nightstand', 'barrel', 'stool', 'bench', 'bookcase', 'suitcase', 'shelves', 'display', 'drawers']);
/** What laying it costs for one half of the flat. */
export const layCost = (s: Skin) => (s.price ? (s.price >= 50 ? 120 : 50) : 0);

// ------------------------------------------------------------ the flat itself, measured from its own furniture (scripts/art/floor.py)
const { x: X0, z: Z0, c: C } = MAP, NX = MAP.rows[0].length, NZ = MAP.rows.length, HIGH = MAP.high.map((r) => r.split(' ').map((v) => (v ? +v / 100 : 0)));
const ci = (x: number) => Math.floor((x - X0) / C), cj = (z: number) => Math.floor((z - Z0) / C); export const BACK = MAP.back.at, LEFT = MAP.left.at;
/** Bare floor, and how high whatever the flat itself has standing there is. */
export const bare = (x: number, z: number) => { if (Math.hypot(x - .76, z + .5) < .2) return false; /* the basket of yarn */ const c = MAP.rows[cj(z)]?.[ci(x)]; return c === '.' || c === ':'; }, high = (x: number, z: number) => HIGH[cj(z)]?.[ci(x)] || 0, rug = (x: number, z: number) => (MAP.rows[cj(z)]?.[ci(x)] === ':' ? .045 : 0);
/** The middle of every third free square, for showing where something can go. */
export const FREE: [number, number][] = MAP.rows.flatMap((r, j) => [...r].flatMap((c, i) => (c !== '#' && i % 3 === 1 && j % 3 === 1 ? [[X0 + (i + .5) * C, Z0 + (j + .5) * C] as [number, number]] : [])));
export const fresh = (): Plan => ({ v: 2, walls: { work: '', mats: '' }, floors: { work: '', mats: '' }, items: [], tree: ['start'] });
/** Whatever was saved is made whole again. */
export function mend(p: any): Plan { const f = fresh(); if (!p || p.v !== 2) return f; return { v: 2, walls: { ...f.walls, ...p.walls }, floors: { ...f.floors, ...p.floors }, items: (p.items || []).filter((i: any) => i && typeof i.k === 'string'), tree: [...new Set(['start', ...(p.tree || [])])] as string[] }; }
export type Op = { do: 'buy'; k: string; x: number; z: number; r: number; y?: number } | { do: 'move'; id: string; x: number; z: number; r: number; y?: number } | { do: 'dye'; id: string; dye: string } | { do: 'sell'; id: string } | { do: 'learn'; id: string } | { do: 'wall' | 'floor'; side: Side; id: string };
export interface Ctx { level: number; made?: Made[] }
const no = (t: string): never => { throw new Error(t); };
export const sizeOf = (k: string, made: Made[] = []) => { const t = THINGS[k]; if (t) return { w: t.w, h: t.h, d: t.d, kind: t.kind, name: t.name }; const m = made.find((x) => x.id === k && x.kind === 'thing'); if (!m) return null; let a = m.n, b = 0, c = m.n, e = 0, deep = 1; for (let i = 0; i < m.px.length; i++) if (m.px[i] !== '0') { const x = i % m.n, y = Math.floor(i / m.n); a = Math.min(a, x); b = Math.max(b, x); c = Math.min(c, y); e = Math.max(e, y); deep = Math.max(deep, m.deep[parseInt(m.px[i], 17) - 1] || 1); } const u = m.tall / (e - c + 1), w = (b - a + 1) * u; return { w, h: m.tall, d: m.how === 'pull' ? deep * u : w, kind: m.tall < .5 ? 'small' : 'floor', name: m.name }; };
type Size = { w: number; h: number; d: number; kind: string };
/** Every measured square under a thing that stands turned. */
const under = (s: Size, x: number, z: number, r: number, f: (x: number, z: number) => boolean) => { const c = Math.cos(r), n = Math.sin(r), hw = Math.max(.02, s.w / 2 - .02), hd = Math.max(.02, s.d / 2 - .02), nx = Math.max(1, Math.ceil((hw * 2) / C)), nz = Math.max(1, Math.ceil((hd * 2) / C)); for (let i = 0; i <= nx; i++) for (let j = 0; j <= nz; j++) { const u = -hw + (2 * hw * i) / nx, v = -hd + (2 * hd * j) / nz; if (!f(x + u * c + v * n, z - u * n + v * c)) return false; } return true; };
/** Whether a floor piece can stand exactly here. */
export const fits = (p: Plan, k: string, x: number, z: number, r: number, made: Made[] = [], skip = '') => { const s = sizeOf(k, made); return !!s && under(s, x, z, r, bare) && !p.items.some((i) => { if (i.id === skip || i.y >= .1 || (i.k === 'pillows') !== (k === 'pillows')) return false; const t = sizeOf(i.k, made); return !!t && t.kind !== 'wall' && touch(s, x, z, r, t, i.x, i.z, i.r); }); };
/** Whether two turned rectangles touch, with a finger's width to spare. */
const touch = (a: Size, ax: number, az: number, ar: number, b: Size, bx: number, bz: number, br: number) => { const axes = [ar, ar + Math.PI / 2, br, br + Math.PI / 2]; for (const t of axes) { const ux = Math.cos(t), uz = -Math.sin(t), reach = (s: Size, r: number) => (Math.abs(Math.cos(r) * ux - Math.sin(r) * uz) * s.w + Math.abs(Math.sin(r) * ux + Math.cos(r) * uz) * s.d) / 2; if (Math.abs((bx - ax) * ux + (bz - az) * uz) > reach(a, ar) + reach(b, br) - .025) return false; } return true; };
const RING = (() => { const l: [number, number][] = []; for (let a = -7; a <= 7; a++) for (let b = -7; b <= 7; b++) if (a * a + b * b <= 50) l.push([a * .055, b * .055]); return l.sort((p, q) => Math.hypot(...p) - Math.hypot(...q)); })(), r2 = (n: number) => Math.round(n * 1000) / 1000;
/** Where a thing would really stand if it were let go here: beside what is in the way, up on a table, or hung on the nearest wall. Null when there is no place for it close by. */
export function settle(p: Plan, k: string, x: number, z: number, r: number, made: Made[] = [], skip = '', y?: number): { x: number; z: number; r: number; y: number } | null {
  const s = sizeOf(k, made); if (!s) return null; const rest = p.items.filter((i) => i.id !== skip).map((i) => ({ i, t: sizeOf(i.k, made)! })).filter((o) => o.t);
  if (s.kind === 'wall') {
    const left = Math.abs(x - LEFT) < Math.abs(z - BACK), W = left ? MAP.left.rows : MAP.back.rows, u0 = left ? Z0 : X0, mid = y ?? 1.55; if ((left ? Math.abs(x - LEFT) : Math.abs(z - BACK)) > 1.1) return null;
    const ok = (u: number, v: number) => { for (let a = Math.floor((u - s.w / 2 - u0) / C); a <= Math.floor((u + s.w / 2 - u0) / C); a++) for (let b = Math.floor((v - s.h / 2) / C); b <= Math.floor((v + s.h / 2) / C); b++) if (W[b]?.[a] !== '.') return false; return !rest.some((o) => o.t.kind === 'wall' && (Math.abs(Math.sin(o.i.r)) > .5) === left && Math.abs((left ? o.i.z : o.i.x) - u) < (o.t.w + s.w) / 2 + .02 && Math.abs(o.i.y + o.t.h / 2 - v) < (o.t.h + s.h) / 2 + .02); };
    for (const [a, b] of RING.map(([a, b]) => [a * 1.5, b * 1.5])) { const u = (left ? z : x) + a, v = mid + b; if (ok(u, v)) return left ? { x: r2(LEFT + s.d / 2 + .004), z: r2(u), r: Math.PI / 2, y: r2(v - s.h / 2) } : { x: r2(u), z: r2(BACK + s.d / 2 + .004), r: 0, y: r2(v - s.h / 2) }; } return null;
  }
  const floor = rest.filter((o) => o.t.kind !== 'wall' && o.i.y < .1), free = (a: number, b: number, l = floor) => !l.some((o) => o.i.k !== 'pillows' && k !== 'pillows' && touch(s, a, b, r, o.t, o.i.x, o.i.z, o.i.r)), inside = (o: (typeof rest)[0], a: number, b: number, m: number) => { const c = Math.cos(o.i.r), n = Math.sin(o.i.r), dx = a - o.i.x, dz = b - o.i.z; return Math.abs(dx * c - dz * n) < (o.t.w / 2) * m && Math.abs(dx * n + dz * c) < (o.t.d / 2) * m; };
  for (const [a, b] of RING) {
    const X = x + a, Z = z + b; if (s.kind === 'small') {
      const on = rest.filter((o) => TOPS.has(o.i.k) && inside(o, X, Z, .92)).sort((q, w) => w.i.y + w.t.h - q.i.y - q.t.h)[0]; if (on) { const h = on.i.y + on.t.h; if (rest.some((o) => o !== on && o.t.kind === 'small' && Math.abs(o.i.y - h) < .12 && touch(s, X, Z, r, o.t, o.i.x, o.i.z, o.i.r))) continue; return { x: r2(X), z: r2(Z), r, y: r2(h) }; }
      const h = high(X, Z); if (h) { if (!under(s, X, Z, r, (q, w) => Math.abs(high(q, w) - h) < .022) || rest.some((o) => o.t.kind === 'small' && Math.abs(o.i.y - h) < .1 && touch(s, X, Z, r, o.t, o.i.x, o.i.z, o.i.r))) continue; return { x: r2(X), z: r2(Z), r, y: r2(h) }; }
    }
    if (under(s, X, Z, r, bare) && free(X, Z)) return { x: r2(X), z: r2(Z), r, y: rug(X, Z) };
  }
  return null;
}
/** What stands on top of a piece, and goes where it goes. */
export const upon = (p: Plan, i: Put, made: Made[] = []) => { const t = sizeOf(i.k, made); if (!t || !TOPS.has(i.k)) return []; const c = Math.cos(i.r), n = Math.sin(i.r); return p.items.filter((o) => { const dx = o.x - i.x, dz = o.z - i.z; return o.id !== i.id && Math.abs(o.y - i.y - t.h) < .03 && Math.abs(dx * c - dz * n) < t.w / 2 && Math.abs(dx * n + dz * c) < t.d / 2; }); };
/** Does one thing to the flat and says what it costs. Throws, in plain words, when it can't be done. A negative price is money back. */
export function apply(was: Plan, op: Op, ctx: Ctx, id = 'new'): { plan: Plan; cost: number; what: string } {
  const p: Plan = { ...was, walls: { ...was.walls }, floors: { ...was.floors }, items: was.items.map((i) => ({ ...i })), tree: [...was.tree] }, has = (k: string, t: string) => { if (!p.tree.includes(k)) no(`${t} comes with "${TREE.find((n) => n.id === k)!.name}" in the build tree.`); }, item = (k: string) => p.items.find((x) => x.id === k) || no('It is gone.');
  switch (op.do) {
    case 'wall': case 'floor': { const l = op.do === 'wall' ? p.walls : p.floors, s = (op.do === 'wall' ? PAPERS : FLOORS).find((x) => x.id === op.id) || no('The shop does not have that.'), side = SIDES.find((x) => x.id === op.side) || no('There is no such room.'); if (l[side.id] === s.id) no('It is like that already.'); if (s.paper) has('paper', s.name); if (op.do === 'floor' && s.price >= 50) has('floors', s.name); l[side.id] = s.id; return { plan: p, cost: layCost(s), what: `${s.id ? s.name : op.do === 'wall' ? 'The old walls' : 'The old floor'}, ${side.name.toLowerCase()}` }; }
    case 'buy': { const s = sizeOf(op.k, ctx.made) || no('That is not in the catalogue.'), t = THINGS[op.k], need = t ? needOf(t) : ''; if (need) has(need, s.name); if (p.items.length >= 120) no('The flat is full.'); const n = settle(p, op.k, +op.x, +op.z, +op.r || 0, ctx.made, '', op.y) || no('It does not fit there.'); p.items.push({ id, k: op.k, ...n, dye: '' }); return { plan: p, cost: t ? t.price : 0, what: s.name }; }
    case 'move': { const i = item(op.id), up = upon(p, i, ctx.made), n = settle({ ...p, items: p.items.filter((o) => !up.includes(o)) }, i.k, +op.x, +op.z, +op.r || 0, ctx.made, i.id, op.y) || no('It does not fit there.'), a = n.r - i.r, c = Math.cos(a), s = Math.sin(a); for (const o of up) { const dx = o.x - i.x, dz = o.z - i.z; o.x = r2(n.x + dx * c + dz * s); o.z = r2(n.z - dx * s + dz * c); o.y = r2(o.y + n.y - i.y); o.r += a; } Object.assign(i, n); return { plan: p, cost: 0, what: '' }; }
    case 'dye': { has('dye', 'Dyeing'); const i = item(op.id); if (!DYES.some((d) => d[0] === op.dye)) no('There is no such colour.'); if (i.dye === op.dye) no('It is that colour already.'); i.dye = op.dye; return { plan: p, cost: op.dye ? 20 : 0, what: `${sizeOf(i.k, ctx.made)?.name || 'It'}, dyed` }; }
    case 'sell': { const i = item(op.id), t = THINGS[i.k]; if (upon(p, i, ctx.made).length) no('Something still stands on it.'); p.items = p.items.filter((x) => x !== i); return { plan: p, cost: t ? -Math.round(t.price / 2) : 0, what: `${sizeOf(i.k, ctx.made)?.name || 'It'} ${t ? 'sold' : 'put away'}` }; }
    case 'learn': { const n = TREE.find((x) => x.id === op.id) || no('That is not in the build tree.'); if (p.tree.includes(n.id)) no('You have that already.'); const miss = n.needs.find((k) => !p.tree.includes(k)); if (miss) no(`First: ${TREE.find((x) => x.id === miss)!.name}.`); if (ctx.level < n.level) no(`${n.name} comes at rank ${n.level}.`); p.tree.push(n.id); return { plan: p, cost: n.price, what: n.name }; }
  }
  return no('That cannot be done.');
}
/** What the shop used to sell for fixed places, and what it is called here. */
export const WAS: Record<string, string> = { cat: 'cat', gnome: 'gnome', elephant: 'elephant', horse: 'horse', tv: 'tv', stove: 'stove', clock: 'grandclock', chess: 'chess', painting: 'goldframe', darts: 'darts', chair: 'greenchair', barrel: 'barrel', phone: 'phoneclock', suitcase: 'suitcase' };
