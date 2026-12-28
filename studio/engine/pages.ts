import fs from 'node:fs'; import path from 'node:path'; import { id, now, type DB } from './db';
/** Something Claude made to be looked at: a small working page, a written document, or a drawing. Every version is kept. */
export type PageKind = 'page' | 'document' | 'drawing';
export interface Page { id: string; convId: string; projectId: string; title: string; kind: PageKind; v: number; created: number; updated: number }
export const EXT: Record<PageKind, string> = { page: 'html', document: 'md', drawing: 'svg' }, MOST = 2e6;
export class Pages {
  constructor(private db: DB, private data: string) { db.sql.exec('create table if not exists pages(id text primary key, convId text, projectId text, title text, kind text, v integer, created integer, updated integer)'); }
  private file(p: Page, v = p.v) { if (!/^[\w-]+$/.test(p.id) || !Number.isInteger(v) || v < 1 || v > p.v) throw new Error('There is no such version.'); return path.join(this.data, 'pages', p.id, `${v}.${EXT[p.kind]}`); }
  get(k: string) { const p = this.db.get<Page>('select * from pages where id=?', k); if (!p) throw new Error('That page is gone.'); return p; }
  list(projectId?: string) { return this.db.all<Page>(`select * from pages ${projectId ? 'where projectId=?' : ''} order by updated desc limit 200`, ...(projectId ? [projectId] : [])); }
  read(k: string, v?: number) { const p = this.get(k), at = v || p.v; return { page: p, v: at, text: fs.readFileSync(this.file(p, at), 'utf8') }; }
  /** A new page, or the next version of one. Small changes are sent as replacements, so a long page is never written twice. */
  put(o: { convId: string; projectId: string; title?: string; kind?: PageKind; content?: string; page_id?: string; edits?: { old: string; new: string }[] }) {
    const t = now(); let p: Page, text = o.content; if (o.page_id) { p = this.get(o.page_id); if (p.convId !== o.convId) throw new Error('That page belongs to another conversation. Make a new one.'); if (text === undefined) { text = this.read(p.id).text; if (!o.edits?.length) throw new Error('Send the whole content, or the edits.'); for (const e of o.edits) { const n = e.old ? text.split(e.old).length - 1 : 0; if (n !== 1) throw new Error(`"${e.old.slice(0, 60)}" is there ${n} times. It must be there exactly once.`); text = text.split(e.old).join(e.new); } } p = { ...p, title: o.title?.trim() || p.title, v: p.v + 1, updated: t }; }
    else { if (!text?.trim()) throw new Error('There is nothing in it.'); p = { id: id(), convId: o.convId, projectId: o.projectId, title: o.title?.trim().slice(0, 90) || 'Untitled', kind: o.kind || 'page', v: 1, created: t, updated: t }; }
    if (text.length > MOST) throw new Error('It is over two megabytes. Make it smaller, or write it to a file in the project.'); const f = this.file(p); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, text); this.db.insert('pages', p as any); return p;
  }
  drop(convId: string) { for (const p of this.db.all<Page>('select * from pages where convId=?', convId)) { fs.rmSync(path.join(this.data, 'pages', p.id), { recursive: true, force: true }); this.db.run('delete from pages where id=?', p.id); } }
}
