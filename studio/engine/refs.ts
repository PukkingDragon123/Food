import fs from 'node:fs'; import fsp from 'node:fs/promises'; import path from 'node:path'; import zlib from 'node:zlib'; import { createHash } from 'node:crypto';
import { DB, id, now } from './db'; import { exists } from './discovery'; import type { Board, Ref } from '../shared/types'; import { run } from './projects';

const EXT: [RegExp, Ref['kind']][] = [[/\.(png|jpe?g|webp|gif|bmp|svg|avif)$/i, 'image'], [/\.(mp4|webm|mov|m4v)$/i, 'video'], [/\.(glb|gltf)$/i, 'model'], [/\.blend\d?$/i, 'blend'], [/\.(mp3|ogg|wav|m4a|flac)$/i, 'audio'], [/\.(pdf|md|txt|docx?|rtf|html?|csv|json|luau?|js|ts|py|cs)$/i, 'doc']];
export const LENSES: Record<string, string> = {
  composition: 'UI and picture composition: grid, hierarchy, spacing, focal points, density', palette: 'color palette and how each color is used', lighting: 'lighting: key, fill, rim, temperature, contrast, time of day', materials: 'materials and textures: roughness, wear, pattern scale, layering',
  type: 'lettering and typography', motion: 'animation and movement implied or shown: timing, weight, easing', vfx: 'visual effects', characters: 'character design: silhouette, proportion, costume, expression', environment: 'environment and level design', mechanics: 'game mechanics and feedback that can be inferred',
};
export class Refs {
  dir: string;
  constructor(private db: DB, data: string) { this.dir = path.join(data, 'references'); fs.mkdirSync(this.dir, { recursive: true }); }
  get(k: string) { const r = this.db.get<Ref>('select * from refs where id=?', k); if (!r) throw new Error('That reference is no longer in the studio.'); return r; }
  list(f: { projectId?: string | null; q?: string; kind?: string } = {}): Ref[] { const w = ['1=1'], a: any[] = []; if (f.projectId) { w.push('(projectId=? or projectId is null)'); a.push(f.projectId); } if (f.kind) { w.push('kind=?'); a.push(f.kind); } if (f.q) { w.push('(title like ? or tags like ? or notes like ? or studies like ? or collection like ?)'); a.push(...Array(5).fill(`%${f.q}%`)); } return this.db.all(`select * from refs where ${w.join(' and ')} order by created desc`, ...a); }
  /** The original stays where it is; the studio keeps its own copy, filed by content so the same picture is never kept or studied twice. */
  async add(file: string, o: Partial<Ref> = {}): Promise<{ ref: Ref; fresh: boolean }> {
    const st = await fsp.stat(file); if (!st.isFile()) throw new Error('Choose a file, not a folder.'); if (st.size > 2e9) throw new Error('That file is over 2 GB. Trim it first.');
    const kind = o.kind || EXT.find(([re]) => re.test(file))?.[1]; if (!kind) throw new Error(`${path.extname(file) || 'This kind of file'} can't be used as a reference yet. Pictures, videos, .glb, .blend, sound and documents work.`);
    const h = createHash('sha256'); for await (const c of fs.createReadStream(file)) h.update(c as Buffer); const hash = h.digest('hex'), same = this.db.get<Ref>('select * from refs where hash=? and coalesce(projectId,\'\')=?', hash, o.projectId || ''); if (same) return { ref: same, fresh: false };
    const known = this.db.get<Ref>("select * from refs where hash=? and studies!='{}'", hash), dst = path.join(this.dir, hash.slice(0, 2), hash + path.extname(file).toLowerCase()); if (!exists(dst)) { await fsp.mkdir(path.dirname(dst), { recursive: true }); await fsp.copyFile(file, dst); }
    let thumb = '', w = 0, hh = 0; if (kind === 'blend') { const t = blendThumb(dst); if (t) { thumb = dst.replace(/\.blend\d?$/i, '.thumb.png'); await fsp.writeFile(thumb, t.png); w = t.w; hh = t.h; } }
    const ref: Ref = { id: id(), projectId: o.projectId || null, kind, title: o.title || path.basename(file).replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' '), source: o.source || file, file: dst, thumb: o.thumb || thumb, hash, w: o.w || w, h: o.h || hh, palette: o.palette || known?.palette || [], tags: o.tags || [], license: o.license || (await nearLicense(file)), notes: o.notes || '', collection: o.collection || '', studies: known?.studies || {}, created: now() };
    this.db.insert('refs', ref); return { ref, fresh: true };
  }
  /** How a written reference begins. */
  async peek(k: string) { const f = await fsp.open(this.get(k).file, 'r'); try { const b = Buffer.alloc(1200), { bytesRead } = await f.read(b, 0, 1200, 0); return b.toString('utf8', 0, bytesRead).replace(/<[^>]+>/g, ' ').replace(/^#+\s*/gm, '').replace(/\n{2,}/g, '\n').trim().slice(0, 420); } finally { await f.close(); } }
  update(k: string, p: Partial<Ref>) { const c: any = {}; for (const f of ['title', 'tags', 'license', 'notes', 'collection', 'projectId', 'w', 'h', 'palette', 'thumb', 'studies'] as const) if (f in p) c[f] = p[f]; this.db.update('refs', k, c); return this.get(k); }
  /** Thumbnails, frames and colors are made in the window (it has a canvas) and handed back here. */
  async saveThumb(k: string, dataUrl: string, extra: Partial<Ref>) { const r = this.get(k), m = /^data:image\/(\w+);base64,(.+)$/.exec(dataUrl); if (!m) return r; const f = r.file.replace(/\.[^.]+$/, `.thumb.${m[1] === 'jpeg' ? 'jpg' : m[1]}`); await fsp.writeFile(f, Buffer.from(m[2], 'base64')); return this.update(k, { ...extra, thumb: f }); }
  async remove(k: string) { const r = this.get(k); this.db.run('delete from refs where id=?', k); if (!this.db.get('select id from refs where hash=?', r.hash)) { await fsp.rm(r.file, { force: true }); if (r.thumb.startsWith(this.dir)) await fsp.rm(r.thumb, { force: true }); } }
  boards(projectId?: string | null): Board[] { return projectId ? this.db.all('select * from boards where projectId=? or projectId is null order by updated desc', projectId) : this.db.all('select * from boards order by updated desc'); }
  saveBoard(b: Partial<Board>) { const old = b.id ? this.db.get<Board>('select * from boards where id=?', b.id) : null, row = { id: b.id || id(), projectId: b.projectId ?? old?.projectId ?? null, name: b.name ?? old?.name ?? 'New board', items: b.items ?? old?.items ?? [], updated: now() }; this.db.insert('boards', row); return row; }
  removeBoard(k: string) { this.db.run('delete from boards where id=?', k); }
  async text(r: Ref, max = 24000) { if (/\.(md|txt|html?|csv|json|luau?|js|ts|py|cs)$/i.test(r.file)) { const t = await fsp.readFile(r.file, 'utf8'); return (/\.html?$/i.test(r.file) ? t.replace(/<(script|style)[\s\S]*?<\/\1>/gi, ' ').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ') : t).slice(0, max); } return ''; }
}
/** A license lying beside an asset travels with it. */
async function nearLicense(file: string) { const d = path.dirname(file); for (const n of ['LICENSE', 'LICENSE.txt', 'LICENSE.md', 'license.txt', 'CREDITS.txt', 'CREDITS.tsv', 'CREDITS.md']) { const p = path.join(d, n); if (exists(p)) { const t = await fsp.readFile(p, 'utf8').catch(() => ''); const own = t.split('\n').find((l) => l.toLowerCase().includes(path.basename(file).replace(/\.[^.]+$/, '').toLowerCase())); return `${n}: ${(own || t).replace(/\s+/g, ' ').trim().slice(0, 300)}`; } } return ''; }

/** Every .blend carries a small picture of itself in a TEST block. */
export function blendThumb(file: string): { png: Buffer; w: number; h: number } | null {
  try {
    const fd = fs.openSync(file, 'r'), head = Buffer.alloc(6e5), n = fs.readSync(fd, head, 0, head.length, 0); fs.closeSync(fd); let b: Buffer = head.subarray(0, n);
    if (b[0] === 0x1f && b[1] === 0x8b) b = zlib.gunzipSync(b, { finishFlush: zlib.constants.Z_SYNC_FLUSH }); else if (b.readUInt32LE(0) === 0xfd2fb528) b = (zlib as any).zstdDecompressSync(b, { finishFlush: (zlib.constants as any).ZSTD_e_flush });
    if (b.toString('latin1', 0, 7) !== 'BLENDER') return null; const v5 = b.toString('latin1', 7, 9) === '17', p8 = v5 || b[7] === 0x2d; let o = v5 ? 17 : 12;
    while (o + 32 < b.length) { const code = b.toString('latin1', o, o + 4), len = v5 ? Number(b.readBigInt64LE(o + 16)) : b.readInt32LE(o + 4), hs = v5 ? 32 : p8 ? 24 : 20; if (code === 'TEST') { const s = o + hs, w = b.readInt32LE(s), h = b.readInt32LE(s + 4); if (w < 1 || h < 1 || w > 1024 || h > 1024 || s + 8 + w * h * 4 > b.length) return null; const px = b.subarray(s + 8, s + 8 + w * h * 4); return { png: png(px, w, h), w, h }; } if (code === 'ENDB' || len < 0) break; o += hs + len; } return null;
  } catch { return null; }
}
/** Bottom-up RGBA to PNG. */
export function png(px: Buffer, w: number, h: number) { const raw = Buffer.alloc((w * 4 + 1) * h); for (let y = 0; y < h; y++) px.copy(raw, y * (w * 4 + 1) + 1, (h - 1 - y) * w * 4, (h - y) * w * 4); const chunk = (t: string, d: Buffer) => { const c = Buffer.concat([Buffer.from(t, 'latin1'), d]), l = Buffer.alloc(4), r = Buffer.alloc(4); l.writeUInt32BE(d.length); r.writeUInt32BE(zlib.crc32(c)); return Buffer.concat([l, c, r]); }, ih = Buffer.alloc(13); ih.writeUInt32BE(w, 0); ih.writeUInt32BE(h, 4); ih[8] = 8; ih[9] = 6; return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ih), chunk('IDAT', zlib.deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]); }
export { run };
