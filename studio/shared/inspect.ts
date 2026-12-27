/** What a close look at a file gives back. The engine reads the file; the workbench draws it. Nothing here asks Claude. */
export type Look = 'model' | 'blend' | 'image' | 'audio' | 'video' | 'code' | 'roblox' | 'zip' | 'font' | 'text' | 'other';
export interface Check { tone: 'good' | 'warn' | 'bad' | 'note'; text: string; how?: string; rule?: RuleId }
export interface MeshRow { name: string; tris: number; verts: number; mats: number; uv: boolean; uvOut: boolean; open: number; flipped: number; thin: number; ngons: number; inside: boolean; seen: boolean; copies: number; skinned: boolean }
export interface Pic { name: string; w: number; h: number; type: string; bytes: number; role: string; missing?: boolean; gpu: number }
export interface Clip { name: string; secs: number; tracks: number }
export interface ModelFacts { tris: number; verts: number; meshes: MeshRow[]; mats: string[]; pics: Pic[]; clips: Clip[]; bones: number; size: [number, number, number]; units: string; real: boolean; draws: number; nodes: number; stretched: string[]; faults: boolean }
export interface PictureFacts { w: number; h: number; type: string; bits: number; mode: string; alpha: boolean; frames: number; gpu: number; pow2: boolean; clear?: number; soft?: number; palette?: string[]; grey?: boolean; show?: string }
export interface SoundFacts { secs: number; rate: number; channels: number; codec: string; kbps: number; lufs?: number; peak?: number; loop?: number; quiet?: [number, number] }
export interface FilmFacts { secs: number; w: number; h: number; fps: number; frames: number; codec: string; kbps: number; sound: SoundFacts | null; turn: number }
export interface Fn { name: string; line: number; lines: number; args: string; kind: 'function' | 'method' | 'class' | 'event' | 'type' }
export interface Flag { line: number; text: string; tone: 'bad' | 'warn' | 'note'; code: string }
export interface CodeFacts { lang: string; lines: number; real: number; comments: number; longest: number; outline: Fn[]; flags: Flag[]; needs: string[]; tokens: number; text: string }
export interface Twig { c: string; n: string; k?: Twig[]; m?: number; src?: number }
export interface PlaceFacts { total: number; classes: [string, number][]; parts: number; scripts: number; unions: number; meshes: number; loose: number; lights: number; sounds: number; tree: Twig[]; cut: boolean; sources: { path: string; cls: string; lines: number; text: string; flags: Flag[] }[]; assets: string[]; binary: boolean }
export interface BlendFacts { version: string; packed: string; things: [string, number][]; meshes: { name: string; verts: number; faces: number }[]; pics: { name: string; path: string; packed: boolean; missing: boolean }[]; names: string[]; thumb: string }
export interface Report {
  v: number; file: string; name: string; hash: string; ext: string; kind: Look; what: string; size: number; mtime: number; say: string; facts: [string, string][]; checks: Check[];
  model?: ModelFacts; picture?: PictureFacts; sound?: SoundFacts; film?: FilmFacts; code?: CodeFacts; place?: PlaceFacts; blend?: BlendFacts; inside?: { name: string; size: number }[]; head?: string; text?: string;
}

/** Roblox's own numbers, each with the page it was read on. */
export const READ_ON = '27 December 2026', DOCS = 'https://create.roblox.com/docs/';
export const RULES = {
  tris: { max: 20000, text: 'One mesh may have up to 20,000 triangles', url: 'art/modeling/specifications' },
  shut: { max: 0, text: 'Meshes must be watertight, without holes or backfaces', url: 'art/modeling/specifications' },
  ngon: { max: 0, text: 'No faces with more than four corners', url: 'art/modeling/specifications' },
  bones: { max: 4, text: 'A corner may follow up to 4 bones', url: 'art/modeling/specifications' },
  track: { max: 1, text: 'One animation for each exported file', url: 'art/modeling/specifications' },
  mats: { max: 1, text: 'One material for each mesh', url: 'art/modeling/texture-specifications' },
  uv: { max: 1, text: 'One set of UVs, inside the 0 to 1 square', url: 'art/modeling/texture-specifications' },
  pic: { max: 4096, text: 'Pictures up to 4096 by 4096', url: 'art/modeling/texture-specifications' },
  picfit: { max: 1024, text: '1024 pixels for something 20 studs across, 512 for 10, 256 for 5', url: 'art/modeling/texture-specifications' },
  pictype: { max: 0, text: 'Pictures as .png, .jpg, .tga or .bmp', url: 'art/modeling/texture-specifications' },
  stud: { max: .28, text: 'One stud is 28 cm', url: 'physics/units' },
  units: { max: 0, text: 'The importer takes one unit as one stud unless you change Scale Unit', url: 'studio/importer' },
  sound: { max: 20e6, text: 'Under 20 MB and 7 minutes, up to 48 kHz, as .mp3, .ogg, .wav or .flac', url: 'audio/assets' },
  film: { max: 300, text: 'Up to 5 minutes, 4096 by 2160 and 3.75 GB, as .mp4 or .mov', url: 'ui/video-frames' },
  anchor: { max: 0, text: 'Anchor everything that physics does not need to move', url: 'performance-optimization/improve' },
  server: { max: 0, text: 'The server checks everything a player sends', url: 'scripting/security/client-server-boundary' },
  leak: { max: 0, text: 'Every connection is ended when it is no longer needed', url: 'performance-optimization/improve' },
} as const;
export type RuleId = keyof typeof RULES;
export const STUD = .28;

// ------------------------------------------------------------ the shape of a mesh
export interface Shape { open: number; flipped: number; thin: number; many: number; volume: number; edges: Uint32Array; turned: Uint32Array }
/** Looks along every edge of a mesh. An edge with one face is a hole, one walked twice the same way means a face is turned round.
 *  Corners in the same place count as one, because a seam in the texture is not a hole. */
export function shapeOf(pos: ArrayLike<number>, idx: ArrayLike<number> | null, keep = false): Shape {
  const n = Math.floor(pos.length / 3), id = new Uint32Array(n), seen = new Map<number, number>(); let lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < n; i++) for (let a = 0; a < 3; a++) { const v = pos[i * 3 + a]; if (v < lo[a]) lo[a] = v; if (v > hi[a]) hi[a] = v; }
  const k = 131070 / (Math.max(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]) || 1), first: number[] = []; for (let i = 0; i < n; i++) { const key = Math.round((pos[i * 3] - lo[0]) * k) * 17179869184 + Math.round((pos[i * 3 + 1] - lo[1]) * k) * 131072 + Math.round((pos[i * 3 + 2] - lo[2]) * k); let v = seen.get(key); if (v === undefined) { v = seen.size; seen.set(key, v); first.push(i); } id[i] = v; }
  const m = seen.size, t = idx ? idx.length : n, side = new Map<number, number>(); let thin = 0, volume = 0; const at = (i: number) => (idx ? idx[i] : i);
  for (let i = 0; i + 2 < t; i += 3) {
    const A = at(i), B = at(i + 1), C = at(i + 2), a = id[A], b = id[B], c = id[C]; if (a === b || b === c || a === c) { thin++; continue; }
    const ax = pos[A * 3] - lo[0], ay = pos[A * 3 + 1] - lo[1], az = pos[A * 3 + 2] - lo[2], bx = pos[B * 3] - lo[0], by = pos[B * 3 + 1] - lo[1], bz = pos[B * 3 + 2] - lo[2], cx = pos[C * 3] - lo[0], cy = pos[C * 3 + 1] - lo[1], cz = pos[C * 3 + 2] - lo[2]; volume += (ax * (by * cz - bz * cy) - ay * (bx * cz - bz * cx) + az * (bx * cy - by * cx)) / 6;
    for (const [p, q] of [[a, b], [b, c], [c, a]]) { const e = p < q ? p * m + q : q * m + p; side.set(e, (side.get(e) || 0) + (p < q ? 1 : 65536)); }
  }
  let open = 0, flipped = 0, many = 0; const eo: number[] = [], ef: number[] = []; for (const [e, v] of side) { const f = v & 65535, b = v >>> 16; if (f + b === 1) { open++; if (keep) eo.push(first[Math.floor(e / m)], first[e % m]); } else if (f + b === 2 && f !== 1) { flipped++; if (keep) ef.push(first[Math.floor(e / m)], first[e % m]); } else if (f + b > 2) many++; }
  return { open, flipped, thin, many, volume, edges: Uint32Array.from(eo), turned: Uint32Array.from(ef) };
}

// ------------------------------------------------------------ how loud a sound is
/** Loudness the way broadcasters measure it (ITU-R BS.1770): two filters like an ear, then short blocks, and the quiet ones left out. */
export function loudness(ch: ArrayLike<number>[], rate: number): { lufs: number; peak: number } {
  const n = ch[0]?.length || 0; let peak = 0; if (!n) return { lufs: -Infinity, peak: -Infinity }; const step = Math.max(1, Math.round(rate * .1)), blocks = Math.floor(n / step), sums = new Float64Array(Math.max(1, blocks));
  const biq = (f: number, q: number, db: number, high: boolean) => { const w = Math.tan((Math.PI * f) / rate); if (high) { const a0 = 1 + w / q + w * w; return [1, -2, 1, (2 * (w * w - 1)) / a0, (1 - w / q + w * w) / a0]; } const V = 10 ** (db / 20), Vb = V ** .4996667741545416, a0 = 1 + w / q + w * w; return [(V + (Vb * w) / q + w * w) / a0, (2 * (w * w - V)) / a0, (V - (Vb * w) / q + w * w) / a0, (2 * (w * w - 1)) / a0, (1 - w / q + w * w) / a0]; };
  const A = biq(1681.974450955533, .7071752369554196, 3.999843853973347, false), B = biq(38.13547087602444, .5003270373238773, 0, true);
  ch.forEach((d, c) => { const g = ch.length > 3 && (c === 3) ? 0 : ch.length > 3 && c > 3 ? 1.41 : 1; if (!g) return; let x1 = 0, x2 = 0, y1 = 0, y2 = 0, u1 = 0, u2 = 0, v1 = 0, v2 = 0; for (let i = 0; i < n; i++) { const x = d[i], p = x < 0 ? -x : x; if (p > peak) peak = p; const y = A[0] * x + A[1] * x1 + A[2] * x2 - A[3] * y1 - A[4] * y2; x2 = x1; x1 = x; y2 = y1; y1 = y; const v = y - 2 * u1 + u2 - B[3] * v1 - B[4] * v2; u2 = u1; u1 = y; v2 = v1; v1 = v; const b = Math.floor(i / step); if (b < blocks) sums[b] += v * v * g; } });
  const win: number[] = [], len = Math.min(4, Math.max(1, blocks)); for (let i = 0; i + len <= Math.max(1, blocks); i++) { let s = 0; for (let j = 0; j < len; j++) s += sums[i + j]; win.push(s / (step * len)); }
  const db = (z: number) => -.691 + 10 * Math.log10(z), mean = (l: number[]) => l.reduce((a, b) => a + b, 0) / (l.length || 1), one = win.filter((z) => db(z) > -70), gate = db(mean(one)) - 10, two = one.filter((z) => db(z) > gate); return { lufs: two.length ? db(mean(two)) : -Infinity, peak: 20 * Math.log10(peak || 1e-9) };
}
/** How well the end runs into the beginning: 0 is a clean join, 1 is a click or a jump. Looks at the step between the last and the first moment, and at how loud both sides are. */
export function seam(ch: ArrayLike<number>[], rate: number): number {
  let worst = 0; for (const d of ch) { const n = d.length, w = Math.min(Math.round(rate * .05), n >> 2); if (w < 8) return 0; let a = 0, b = 0, s = 0; for (let i = 0; i < w; i++) { a += d[n - 1 - i] ** 2; b += d[i] ** 2; s = Math.max(s, Math.abs(d[i + 1] - d[i]), Math.abs(d[n - 1 - i] - d[n - 2 - i])); } a = Math.sqrt(a / w); b = Math.sqrt(b / w); const loud = Math.max(a, b, 1e-5), jump = Math.max(0, Math.abs(d[0] - d[n - 1]) - s * 1.5) / (loud * 4), lift = Math.abs(a - b) / loud; if (loud < 1e-3) continue; worst = Math.max(worst, Math.min(1, jump), Math.min(1, Math.max(0, lift - .25) * .9)); } return worst;
}

// ------------------------------------------------------------ colours
export interface Pix { w: number; h: number; d: Uint8Array | Uint8ClampedArray }
/** Colours, transparency and greyness, from a grid of up to 40,000 points. */
export function study(p: Pix) {
  const step = Math.max(1, Math.floor(Math.sqrt((p.w * p.h) / 40000))); let n = 0, clear = 0, soft = 0, grey = 0; const bins = new Map<number, [number, number, number, number]>();
  for (let y = 0; y < p.h; y += step) for (let x = 0; x < p.w; x += step) { const i = (y * p.w + x) * 4, r = p.d[i], g = p.d[i + 1], b = p.d[i + 2], a = p.d[i + 3]; n++; if (a < 8) { clear++; grey++; continue; } if (a < 248) soft++; if (Math.abs(r - g) < 5 && Math.abs(g - b) < 5) grey++; const k = ((r >> 5) << 6) | ((g >> 5) << 3) | (b >> 5), v = bins.get(k) || [0, 0, 0, 0]; v[0]++; v[1] += r; v[2] += g; v[3] += b; bins.set(k, v); }
  const cols = [...bins.values()].sort((a, b) => b[0] - a[0]).map(([k, r, g, b]) => [r / k, g / k, b / k]), out: number[][] = []; for (const c of cols) { if (out.length >= 8) break; if (out.every((o) => Math.hypot(o[0] - c[0], o[1] - c[1], o[2] - c[2]) > 34)) out.push(c); } return { clear: clear / n, soft: soft / n, grey: grey / n > .995, palette: out.map((c) => `#${c.map((v) => Math.round(v).toString(16).padStart(2, '0')).join('')}`) };
}

// ------------------------------------------------------------ words
export const thousands = (n: number) => Math.round(n).toLocaleString('en-US'), weigh = (n: number) => (n >= 1e9 ? `${(n / 1e9).toFixed(1)} GB` : n >= 1e6 ? `${(n / 1e6).toFixed(1)} MB` : n >= 1e3 ? `${Math.round(n / 1e3)} KB` : `${n} B`), clock = (s: number) => (s < 10 ? `${s.toFixed(2)} s` : s < 60 ? `${s.toFixed(1)} s` : `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`), len = (n: number) => (n >= 100 ? n.toFixed(0) : n >= 10 ? n.toFixed(1) : n >= .1 ? n.toFixed(2) : n.toFixed(3));
export const pow2 = (n: number) => n > 0 && (n & (n - 1)) === 0, gpuOf = (w: number, h: number) => Math.round(w * h * 4 * 4 / 3);
/** The whole report in as few words as will do, for Claude: about 100 to 300 tokens in place of the file. */
export function brief(r: Report): string {
  const o: string[] = [`${r.name}: ${r.what}, ${weigh(r.size)}`], m = r.model; if (r.say) o.push(r.say);
  if (m) { o.push(`${thousands(m.tris)} triangles, ${thousands(m.verts)} vertices, ${m.meshes.length} meshes, ${m.mats.length} materials, about ${m.draws} draw calls, ${m.bones} bones`, `Size ${m.size.map(len).join(' x ')} ${m.units}${m.real ? `, ${m.size.map((v) => len(v / STUD)).join(' x ')} studs at real size` : ''}`); if (m.meshes.length > 1) o.push(`Largest: ${[...m.meshes].sort((a, b) => b.tris - a.tris).slice(0, 5).map((x) => `${x.name} ${thousands(x.tris)}`).join(', ')}`); if (m.pics.length) o.push(`Textures: ${m.pics.slice(0, 8).map((p) => `${p.name} ${p.missing ? 'MISSING' : `${p.w}x${p.h}`}${p.role ? ` (${p.role})` : ''}`).join(', ')}`); if (m.clips.length) o.push(`Animations: ${m.clips.slice(0, 10).map((c) => `${c.name} ${clock(c.secs)}`).join(', ')}`); }
  const p = r.picture; if (p) o.push(`${p.w}x${p.h}, ${p.mode}, ${p.bits} bit${p.alpha ? `, has transparency${p.clear !== undefined ? ` (${Math.round(p.clear * 100)}% clear)` : ''}` : ''}${p.pow2 ? ', power of two' : ', not a power of two'}${p.palette?.length ? `, colours ${p.palette.slice(0, 6).join(' ')}` : ''}`);
  const s = r.sound; if (s) o.push(`${clock(s.secs)}, ${s.rate} Hz, ${s.channels} channel${s.channels === 1 ? '' : 's'}, ${s.codec}, ${Math.round(s.kbps)} kbps${s.lufs !== undefined && Number.isFinite(s.lufs) ? `, ${s.lufs.toFixed(1)} LUFS` : ''}${s.loop !== undefined ? `, ${s.loop < .25 ? 'loops cleanly' : 'does not loop cleanly'}` : ''}`);
  const f = r.film; if (f) o.push(`${clock(f.secs)}, ${f.w}x${f.h}, ${f.fps ? `${+f.fps.toFixed(2)} fps, ` : ''}${thousands(f.frames)} frames, ${f.codec}, ${Math.round(f.kbps)} kbps${f.sound ? `, sound ${f.sound.codec} ${f.sound.rate} Hz` : ', no sound'}`);
  const c = r.code; if (c) { o.push(`${c.lang}, ${thousands(c.lines)} lines, about ${thousands(c.tokens)} tokens to read whole`); if (c.outline.length) o.push(`Outline: ${c.outline.slice(0, 60).map((x) => `${x.name}:${x.line}${x.lines > 60 ? ` (${x.lines} lines)` : ''}`).join(', ')}`); if (c.needs.length) o.push(`Uses: ${c.needs.slice(0, 20).join(', ')}`); if (c.flags.length) o.push(`Look at: ${c.flags.slice(0, 14).map((x) => `line ${x.line} ${x.text}`).join('; ')}`); }
  const q = r.place; if (q) { o.push(`${thousands(q.total)} instances: ${q.classes.slice(0, 14).map(([k, n]) => `${n} ${k}`).join(', ')}`); if (q.sources.length) o.push(`Scripts: ${q.sources.slice(0, 24).map((x) => `${x.path} (${x.lines} lines)`).join(', ')}`); }
  const b = r.blend; if (b) { o.push(`Blender ${b.version}. ${b.things.map(([k, n]) => `${n} ${k}`).join(', ')}`); if (b.meshes.length) o.push(`Meshes: ${b.meshes.slice(0, 10).map((x) => `${x.name} ${thousands(x.faces)} faces`).join(', ')}`); }
  if (r.inside) o.push(`Holds ${r.inside.length} files: ${r.inside.slice(0, 12).map((x) => x.name).join(', ')}`); const no = r.checks.filter((x) => x.tone === 'bad' || x.tone === 'warn'); if (no.length) o.push(`Problems: ${no.slice(0, 10).map((x) => x.text).join(' ')}`); if (r.kind === 'text' && r.text) o.push(r.text.slice(0, 500)); return o.join('\n').slice(0, 4200);
}
