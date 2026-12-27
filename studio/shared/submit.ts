/** Handing work in. What was changed, what was checked, and what came out. Everything here is counted from the files; only `read` asks Claude. */
export interface Point { tone: 'good' | 'warn' | 'bad' | 'note'; text: string; how?: string; file?: string; line?: number }
export interface Touched { path: string; state: 'A' | 'M' | 'D'; added: number; removed: number; own: boolean }
export interface Ran { id: string; cmd: string; state: 'ok' | 'bad' | 'missing' | 'slow'; ms: number; tail: string }
export interface Reading { at: number; model: string; cost: number; ready: boolean; say: string; asks: { ask: string; met: 'yes' | 'partly' | 'no' | 'cannot tell'; why: string; file: string }[]; bugs: { text: string; file: string; line: number }[]; cut: boolean }
export interface Doc { title: string; since: number; base: string; now: string; request: string; report: string; files: Touched[]; more: number; points: Point[]; ran: Ran[]; read?: Reading; step?: string; note?: string; auto?: boolean; places?: string[] }
/** checking: at it now. passed, short: what came out. cut: broken off. accepted, back: what you decided. */
export interface Submit { id: string; projectId: string; convId: string; taskId: string; round: number; at: number; state: 'checking' | 'passed' | 'short' | 'cut' | 'accepted' | 'back'; doc: Doc; cost: number }
export interface TestCmd { id: string; cmd: string; what: string; on: boolean; own?: boolean }
export interface HandIn { auto: boolean; read: boolean; again: number }

/** The lines a change put into each file, with their numbers, from git's own diff without context. */
export function linesOf(diff: string): Map<string, { n: number; text: string }[]> {
  const out = new Map<string, { n: number; text: string }[]>(); let f = '', n = 0, left = 0;
  for (const l of diff.split('\n')) {
    if (left > 0 && (l[0] === '+' || l[0] === '-' || l[0] === '\\')) { if (l[0] === '+') { out.get(f)?.push({ n: n++, text: l.slice(1).replace(/\r$/, '') }); left--; } else if (l[0] === '-') left--; continue; }
    if (l.startsWith('+++ ')) { const p = l.slice(4).replace(/\t$/, '').replace(/^"(.*)"$/, '$1'); f = p === '/dev/null' ? '' : p.replace(/^b\//, ''); if (f && !out.has(f)) out.set(f, []); continue; }
    const h = /^@@ -\d+(?:,(\d+))? \+(\d+)(?:,(\d+))? @@/.exec(l); if (h) { n = +h[2]; left = (h[1] === undefined ? 1 : +h[1]) + (h[3] === undefined ? 1 : +h[3]); }
  } return out;
}
const LEFT: [RegExp, string][] = [
  [/\b(TODO|FIXME|XXX|HACK|WIP)\b/, 'was left in it'], [/\bnot (?:yet )?implemented\b|\bNotImplemented(?:Error|Exception)?\b/i, 'is not built yet'], [/\bcoming soon\b/i, 'stands where something should work'], [/\blorem ipsum\b/i, 'is filler text'],
  [/\bplaceholder (?:art|text|image|texture|model|sound|value|icon|mesh|data)\b|\btemporary (?:art|text|image|texture|model|sound|value)\b/i, 'is still in it'], [/\b(?:your|add|put|insert) (?:\w+ ){0,3}(?:here|goes here)\b/i, 'was left to be filled in'],
];
const SECRET = /\bsk-ant-[\w-]{12,}|\bgh[pousr]_[A-Za-z0-9]{30,}|\bAKIA[0-9A-Z]{16}\b|-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----|\bxox[abp]-[\w-]{20,}|_\|WARNING:-DO-NOT-SHARE-THIS/;
/** What should not be in finished work: notes to itself, filler, unresolved merges and secrets. Only in the lines this work wrote. */
export function leftovers(file: string, added: { n: number; text: string }[]): Point[] {
  const out: Point[] = [], name = file.split('/').pop()!, plain = /\.(md|mdx|txt|rst|lock|csv|svg)$|(^|\/)(package-lock\.json|pnpm-lock\.yaml|tests?|docs?|__tests__|fixtures)(\/|$)/i.test(file); let k = 0;
  for (const l of added) {
    if (SECRET.test(l.text)) { out.push({ tone: 'bad', text: `A secret key is written into ${name}.`, how: 'Take it out of the file and make a new key, because this one may have been seen.', file, line: l.n }); continue; }
    if (/^(<{7} |={7}$|>{7} )/.test(l.text) && !/\.(md|mdx|rst|txt)$/i.test(file)) { if (!out.some((p) => /merge/.test(p.text))) out.push({ tone: 'bad', text: `An unfinished merge is still in ${name}.`, file, line: l.n }); continue; }
    if (plain || l.text.length > 2000) continue; for (const [re, say] of LEFT) { const m = l.text.match(re); if (!m) continue; if (++k <= 4) out.push({ tone: 'bad', text: `"${l.text.trim().replace(/\s+/g, ' ').slice(0, 90)}" ${say}.`, file, line: l.n }); break; }
  } if (k > 4) out.push({ tone: 'bad', text: `${k - 4} more notes like that are in ${name}.`, file }); return out;
}
export const faults = (d: Pick<Doc, 'points' | 'ran' | 'read'>) => d.points.filter((p) => p.tone === 'bad').length + d.ran.filter((r) => r.state === 'bad' || r.state === 'slow').length + (d.read ? d.read.asks.filter((a) => a.met === 'no' || a.met === 'partly').length + d.read.bugs.length : 0);
export const passes = (d: Pick<Doc, 'points' | 'ran' | 'read'>) => !faults(d) && (!d.read || d.read.ready);
const at = (f?: string, l?: number) => (f ? ` (${f}${l ? `:${l}` : ''})` : '');
/** The message that sends work back: only what was found, each with its place, so nothing has to be searched for again. */
export function backText(d: Doc, note = ''): string {
  const l: string[] = []; for (const p of d.points) if (p.tone === 'bad') l.push(`${p.text}${at(p.file, p.line)}${p.how ? ` ${p.how}` : ''}`);
  for (const r of d.ran) if (r.state === 'bad' || r.state === 'slow') l.push(`\`${r.cmd}\` ${r.state === 'slow' ? 'did not come to an end' : 'failed'}:\n\`\`\`\n${r.tail.trim().split('\n').slice(-28).join('\n').slice(-2600)}\n\`\`\``);
  for (const a of d.read?.asks || []) if (a.met === 'no' || a.met === 'partly') l.push(`${a.met === 'no' ? 'Missing' : 'Only partly there'}: ${a.ask}. ${a.why}${at(a.file)}`); for (const b of d.read?.bugs || []) l.push(`${b.text}${at(b.file, b.line)}`);
  return `${note.trim() ? `${note.trim()}\n\n` : ''}${l.length ? `The check found ${l.length === 1 ? 'one thing' : `${l.length} things`} before this can count as done:\n\n${l.map((x) => `- ${x}`).join('\n')}\n\nPut these right and leave the rest as it is. Look at each place first: if one of them is on purpose, say so instead of changing it.` : ''}`.trim();
}
