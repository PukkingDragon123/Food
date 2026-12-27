import fs from 'node:fs'; import fsp from 'node:fs/promises'; import os from 'node:os'; import path from 'node:path'; import { execFile } from 'node:child_process';
import { DB, id, now } from './db'; import { SKIP, dirents, exists, kindOf, readJson, tick } from './discovery';
import type { Checkpoint, Profile, Project } from '../shared/types';

export const run = (cmd: string, args: string[], cwd: string, env: any = {}, max = 32e6) => new Promise<{ code: number; out: string; err: string }>((res) => execFile(cmd, args, { cwd, maxBuffer: max, windowsHide: true, timeout: 60000, env: { ...process.env, ...env } }, (e: any, out, err) => res({ code: e ? (typeof e.code === 'number' ? e.code : -1) : 0, out: String(out), err: String(err) || (e ? e.message : '') })));
const IMG = /\.(png|jpe?g|webp|gif|bmp)$/i, KIND: [RegExp, string][] = [[/\.(png|jpe?g|webp|gif|bmp|tga|psd|svg|dds|exr|hdr|tiff?)$/i, 'image'], [/\.(glb|gltf|fbx|obj|stl|dae|rbxm|rbxmx|ply)$/i, 'model'], [/\.(blend)$/i, 'blend'], [/\.(mp3|ogg|wav|flac|m4a)$/i, 'audio'], [/\.(mp4|webm|mov|mkv|avi)$/i, 'video'], [/\.(ttf|otf|woff2?)$/i, 'font'], [/\.(luau?|jsx?|tsx?|mjs|cjs|py|cs|gd|cpp|cc|c|h|hpp|rs|go|java|kt|glsl|hlsl|wgsl|shader|vert|frag|css|scss|html|vue|svelte|sh|ps1|bat)$/i, 'code'], [/\.(md|txt|rst|docx?|pdf)$/i, 'doc'], [/\.(json|ya?ml|toml|xml|ini|cfg|csv|tsv|rbxlx?|project)$/i, 'data']];
export const kindOfFile = (f: string) => KIND.find(([re]) => re.test(f))?.[1] || 'other';
const LANG: Record<string, string> = { lua: 'Luau', luau: 'Luau', js: 'JavaScript', mjs: 'JavaScript', cjs: 'JavaScript', jsx: 'JavaScript', ts: 'TypeScript', tsx: 'TypeScript', py: 'Python', cs: 'C#', gd: 'GDScript', cpp: 'C++', h: 'C++', rs: 'Rust', css: 'CSS', glsl: 'GLSL', html: 'HTML' };
const SYM: Record<string, RegExp> = {
  Luau: /^\s*(?:local\s+)?function\s+([\w.:]+)|^\s*local\s+(\w+)\s*=\s*(?:\{\}|setmetatable|require)|^\s*export type (\w+)/gm, Python: /^\s*(?:async\s+)?def\s+(\w+)|^\s*class\s+(\w+)/gm, GDScript: /^\s*func\s+(\w+)|^\s*class_name\s+(\w+)|^\s*signal\s+(\w+)/gm, 'C#': /\b(?:class|struct|interface|enum)\s+(\w+)|\b(?:public|private|protected|internal|static)[\w<>\[\], ]*\s(\w+)\s*\(/g,
  JavaScript: /\bfunction\s*\*?\s+(\w+)|\bclass\s+(\w+)|^\s*export\s+(?:const|let|async function|function|class|default)\s+(\w+)|^\s{2}(?:async\s+)?(\w+)\s*\([^)]*\)\s*\{/gm, 'C++': /\b(?:class|struct)\s+(\w+)|^\w[\w:<>*& ]+\s(\w+)\s*\([^;]*$/gm, Rust: /\bfn\s+(\w+)|\b(?:struct|enum|trait)\s+(\w+)/g,
}; SYM.TypeScript = SYM.JavaScript;
const TODO = /\b(TODO|FIXME|HACK|XXX|PLACEHOLDER|STUB|WIP|NOT IMPLEMENTED|NotImplemented(?:Error|Exception)?|coming soon|lorem ipsum)\b[:\s-]*(.{0,140})/i, PLACE = /(placeholder|temp[-_ ]|_temp\b|\btmp\b|dummy|untitled|test[-_]?(texture|image|model)|default[-_](cube|texture)|missing[-_]texture|checker(board)?_?(map|tex))/i;

export class Projects {
  scanning = new Set<string>();
  constructor(private db: DB) {}
  get(k: string): Project { const p = this.db.get<Project>('select * from projects where id=?', k); if (!p) throw new Error('That project is no longer on the shelf.'); return p; }
  list(): Project[] {
    return this.db.all<Project>(`select p.*, (select coalesce(sum(cost),0) from usage where projectId=p.id) spent, (select count(*) from convs where projectId=p.id) convs, (select count(*) from convs where projectId=p.id and status in ('running','waiting','starting')) running,
      (select count(*) from tasks where projectId=p.id and status in ('queued','checkpoint','running')) queued, (select count(*) from ideas where projectId=p.id and status='inbox') ideas, (select max(updated) from history where projectId=p.id) lastChat from projects p order by max(opened, coalesce((select max(updated) from history where projectId=p.id),0)) desc`).map((p) => ({ ...p, missing: !exists(p.path) }));
  }
  add(dir: string, name?: string): Project {
    dir = path.resolve(dir); if (!exists(dir)) throw new Error(`There is no folder at ${dir}.`); const old = this.db.get<Project>('select * from projects where path=?', dir); if (old) { this.db.update('projects', old.id, { archived: false }); return this.get(old.id); }
    const k = id(); this.db.insert('projects', { id: k, name: name || path.basename(dir), path: dir, kind: kindOf(dir), created: now(), opened: now() }); return this.get(k);
  }
  update(k: string, p: Partial<Project>) { const c: any = {}; for (const f of ['name', 'art', 'vision', 'brief', 'briefAt', 'mode', 'model', 'limits', 'mcpOff', 'rules', 'checklist', 'archived', 'opened', 'path'] as const) if (f in p) c[f] = (p as any)[f]; this.db.update('projects', k, c); return this.get(k); }
  remove(k: string) { for (const t of ['ideas', 'tasks', 'checkpoints', 'files', 'activity']) this.db.run(`delete from ${t} where projectId=?`, k); this.db.run('delete from f_fts where projectId=?', k); this.db.run('delete from items where convId in (select id from convs where projectId=?)', k); this.db.run('delete from convs where projectId=?', k); this.db.run('delete from items where convId in (select id from bin where projectId=?)', k); this.db.run('delete from bin where projectId=?', k); this.db.run('delete from submits where projectId=?', k); this.db.run('update history set projectId=null where projectId=?', k); this.db.run('delete from projects where id=?', k); }

  /** One walk over the folder: only files whose size or date changed are opened again. */
  async scan(k: string): Promise<Profile> {
    if (this.scanning.has(k)) return this.get(k).profile!; this.scanning.add(k);
    try {
      const p = this.get(k), known = new Map(this.db.all('select path, size, mtime from files where projectId=?', k).map((f) => [f.path, f])), seen = new Set<string>(), kinds: any = {}, langs: any = {}, docs: string[] = [], todos: Profile['todos'] = [], placeholders: Profile['placeholders'] = []; let files = 0, bytes = 0, symbols = 0;
      const ignore = ignores(p.path), old = p.profile, keep = new Map<string, Profile['todos']>(); for (const t of old?.todos || []) keep.set(t.path, [...(keep.get(t.path) || []), t]);
      const stack = ['']; let n = 0; const fresh: any[] = [];
      while (stack.length && files < 40000) {
        const rel = stack.pop()!; for (const e of dirents(path.join(p.path, rel))) {
          const r = rel ? `${rel}/${e.name}` : e.name; if (e.isDirectory()) { if (!SKIP.test(e.name) && !(e.name.startsWith('.') && e.name !== '.claude') && !ignore(r, true)) stack.push(r); continue; } if (!e.isFile() || ignore(r, false)) continue;
          const st = await fsp.stat(path.join(p.path, r)).catch(() => null); if (!st) continue; files++; bytes += st.size; seen.add(r); const kind = kindOfFile(e.name), lang = LANG[path.extname(e.name).slice(1).toLowerCase()]; kinds[kind] = (kinds[kind] || 0) + 1; if (lang) langs[lang] = (langs[lang] || 0) + st.size;
          if (/^(CLAUDE|README|GDD|DESIGN|VISION|TODO|ROADMAP|CHANGELOG|SPEC|AGENTS)[^/]*\.(md|txt)$/i.test(e.name) && docs.length < 24) docs.push(r); if (/^(image|model|audio|video|blend)$/.test(kind) && PLACE.test(e.name) && placeholders.length < 200) placeholders.push({ path: r, why: 'The name says it is a stand-in' }); else if (kind === 'image' && st.size > 0 && st.size < 120) placeholders.push({ path: r, why: 'Almost empty picture' }); else if (kind === 'model' && !st.size) placeholders.push({ path: r, why: 'Empty model file' });
          const was = known.get(r); if (was && was.size === st.size && was.mtime === Math.floor(st.mtimeMs)) { for (const t of keep.get(r) || []) todos.push(t); continue; }
          let syms = ''; if (kind === 'code' && st.size < 9e5) { const body = await fsp.readFile(path.join(p.path, r), 'utf8').catch(() => ''); const re = lang && SYM[lang]; if (re) { re.lastIndex = 0; const s = new Set<string>(); let m; while ((m = re.exec(body)) && s.size < 220) { const x = m.slice(1).find(Boolean); if (x && !/^(if|for|while|switch|return|catch|constructor|function)$/.test(x)) s.add(`${x}:${lineAt(body, m.index + m[0].indexOf(x))}`); } syms = [...s].join(' '); }
            body.split('\n').forEach((l, i) => { if (l.length > 400 || todos.length > 1500) return; const m = TODO.exec(l); if (m && (/^[A-Z ]+$/.test(m[1]) || !/^(todo|hack|stub|wip|xxx|placeholder)$/i.test(m[1]))) todos.push({ path: r, line: i + 1, text: (m[2] || l).trim().slice(0, 140) || l.trim().slice(0, 140), tag: m[1].toUpperCase() }); }); }
          fresh.push([r, st.size, Math.floor(st.mtimeMs), kind, syms]); if (++n % 200 === 0) await tick();
        }
      }
      this.db.tx(() => {
        for (const [r, size, mtime, kind, syms] of fresh) { this.db.run('insert into files(projectId,path,size,mtime,kind,symbols) values(?,?,?,?,?,?) on conflict(projectId,path) do update set size=excluded.size, mtime=excluded.mtime, kind=excluded.kind, symbols=excluded.symbols', k, r, size, mtime, kind, syms); if (known.has(r)) this.db.run('delete from f_fts where projectId=? and path=?', k, r); this.db.run('insert into f_fts(projectId,path,body) values(?,?,?)', k, r, `${r} ${syms.replace(/:\d+/g, '')}`); }
        for (const r of known.keys()) if (!seen.has(r)) { this.db.run('delete from files where projectId=? and path=?', k, r); this.db.run('delete from f_fts where projectId=? and path=?', k, r); }
      });
      symbols = (this.db.get("select coalesce(sum(length(symbols)-length(replace(symbols,' ',''))+1),0) n from files where projectId=? and symbols!=''", k) as any).n;
      const pk = readJson(path.join(p.path, 'package.json')), deps = [...Object.keys({ ...pk?.dependencies }), ...(await wally(p.path)), ...pip(p.path)].slice(0, 60);
      const profile: Profile = { at: now(), files, bytes, kinds, langs, deps, docs, git: exists(path.join(p.path, '.git')), todos, placeholders, assets: ['image', 'model', 'audio', 'video', 'blend'].reduce((a, x) => a + (kinds[x] || 0), 0), symbols };
      this.db.update('projects', k, { profile, kind: kindOf(p.path) }); if (!p.art) { const art = this.artwork(k)[0]; if (art) this.db.update('projects', k, { art: art.path }); } return profile;
    } finally { this.scanning.delete(k); }
  }
  /** Pictures that look like the face of a project, best first. */
  artwork(k: string) {
    const s = (f: any) => { let n = 0; const b = f.path.toLowerCase(); if (/(key[-_ ]?art|cover|thumbnail|splash|hero|banner|title|logo|promo|poster)/.test(b)) n += 6; if (/(screenshot|shot|preview|render|concept)/.test(b)) n += 4; if (/(^|\/)icon[^/]*$/.test(b)) n += 3; if (/(normal|_nrm|_rough|_ao|_orm|_disp|height|mask|_n\.|_r\.|_d\.|lightmap|sprite|tile|noise|node_modules|placeholder)/.test(b)) n -= 6; if (f.size > 40e3) n += 1.5; if (f.size > 250e3) n += 1; if (f.size > 12e6) n -= 5; return n - b.split('/').length * 0.35; };
    return this.db.all("select path, size from files where projectId=? and kind='image' and size>4000", k).filter((f) => IMG.test(f.path)).map((f) => ({ path: f.path as string, score: s(f) })).sort((a, b) => b.score - a.score).slice(0, 24);
  }
  lookup(k: string, q: string, limit = 25) {
    const parts = (q.match(/[\p{L}\p{N}_]{3,}/gu) || []).slice(0, 8); if (!parts.length) return []; const words = parts.map((w) => w.toLowerCase());
    return this.db.all('select f.path, f.size, f.kind, f.symbols from f_fts x join files f on f.projectId=x.projectId and f.path=x.path where f_fts match ? and x.projectId=? order by bm25(f_fts) limit ?', parts.map((w) => `"${w}"`).join(' OR '), k, limit).map((f) => ({ path: f.path, size: f.size, kind: f.kind, hits: f.symbols.split(' ').filter((s: string) => words.some((w) => s.toLowerCase().includes(w))).slice(0, 8) }));
  }
  assets(k: string, o: { kind?: string; q?: string; limit?: number; offset?: number }) {
    const w = ["projectId=?", o.kind ? 'kind=?' : "kind in ('image','model','audio','video','blend','font')"], a: any[] = [k]; if (o.kind) a.push(o.kind); if (o.q) { w.push('(path like ? or tags like ?)'); a.push(`%${o.q}%`, `%${o.q}%`); }
    return { rows: this.db.all(`select path, size, mtime, kind, tags from files where ${w.join(' and ')} order by mtime desc limit ? offset ?`, ...a, o.limit || 120, o.offset || 0), total: (this.db.get(`select count(*) n from files where ${w.join(' and ')}`, ...a) as any).n };
  }
  tag(k: string, file: string, tags: string[]) { this.db.run('update files set tags=? where projectId=? and path=?', JSON.stringify(tags), k, file); }

  // ------------------------------------------------------------ files
  safe(k: string, rel: string) { const root = this.get(k).path, p = path.resolve(root, rel || '.'), r = path.relative(root, p); if (r.startsWith('..') || path.isAbsolute(r)) throw new Error('That file is outside the project folder.'); return p; }
  tree(k: string, rel = '') { const root = this.get(k).path, ig = ignores(root); return dirents(this.safe(k, rel)).filter((e) => e.name !== '.git').map((e) => ({ name: e.name, path: rel ? `${rel}/${e.name}` : e.name, dir: e.isDirectory(), kind: e.isDirectory() ? 'dir' : kindOfFile(e.name), dim: SKIP.test(e.name) || ig(rel ? `${rel}/${e.name}` : e.name, e.isDirectory()) })).sort((a, b) => +b.dir - +a.dir || a.name.localeCompare(b.name, undefined, { numeric: true })); }
  async read(k: string, rel: string) { const f = this.safe(k, rel), st = await fsp.stat(f), kind = kindOfFile(rel); if (/image|audio|video|model|font|blend/.test(kind) && !/\.svg$/i.test(rel)) return { path: rel, kind, size: st.size, mtime: st.mtimeMs, text: null }; if (st.size > 2.5e6) return { path: rel, kind, size: st.size, mtime: st.mtimeMs, text: null, big: true }; const b = await fsp.readFile(f); return { path: rel, kind, size: st.size, mtime: st.mtimeMs, text: b.subarray(0, 8000).includes(0) ? null : b.toString('utf8') }; }
  async write(k: string, rel: string, text: string, mtime: number) { const f = this.safe(k, rel), st = await fsp.stat(f); if (Math.abs(st.mtimeMs - mtime) > 2) throw new Error('This file changed on disk while you were editing. Open it again to see the new version first.'); await fsp.writeFile(f, text); return { mtime: (await fsp.stat(f)).mtimeMs }; }

  // ------------------------------------------------------------ git: history, and checkpoints that never touch your branch or staging area
  async git(k: string) {
    const c = this.get(k).path, top = await run('git', ['rev-parse', '--show-toplevel'], c); if (top.code) return { ok: false, missing: top.code === -1 && /ENOENT/.test(top.err), branch: '', log: [], changes: [] };
    const [b, l, s] = await Promise.all([run('git', ['branch', '--show-current'], c), run('git', ['log', '-60', '--date-order', '--pretty=%H%x1f%h%x1f%an%x1f%at%x1f%s%x1f%D', '--', '.'], c), run('git', ['status', '--porcelain=v1', '-z', '--untracked-files=normal', '--', '.'], c)]), prefix = (await run('git', ['rev-parse', '--show-prefix'], c)).out.trim();
    const parts = s.out.split('\0').filter(Boolean), changes: any[] = []; for (let i = 0; i < parts.length; i++) { const st = parts[i].slice(0, 2), f = parts[i].slice(3); if (/R|C/.test(st)) i++; changes.push({ state: st.trim() || '?', path: prefix && f.startsWith(prefix) ? f.slice(prefix.length) : f }); }
    return { ok: true, branch: b.out.trim() || 'detached', log: l.out.trim().split('\n').filter(Boolean).map((x) => { const [hash, short, who, at, subject, refs] = x.split('\x1f'); return { hash, short, who, at: +at * 1000, subject, refs }; }), changes: changes.slice(0, 400) };
  }
  async diff(k: string, rel: string, from = 'HEAD', to = '') { const p = this.get(k).path; const f = this.safe(k, rel), read = async (r: string) => (await run('git', ['show', `${r}:./${rel}`], p)); const a = await read(from), b = to ? await read(to) : { code: 0, out: exists(f) ? await fsp.readFile(f, 'utf8') : '' }; return { path: rel, before: a.code ? '' : a.out, after: b.code ? '' : b.out, fresh: !!a.code }; }
  async commitFiles(k: string, commit: string, base?: string) { const r = await run('git', ['-c', 'core.quotepath=off', 'diff-tree', '-r', '--no-commit-id', '--name-status', '--root', '--relative', ...(base ? [base, commit] : ['-m', '--first-parent', commit])], this.get(k).path); return r.out.trim().split('\n').filter(Boolean).slice(0, 500).map((l) => { const [s, ...f] = l.split('\t'); return { state: s[0], path: f[f.length - 1] }; }); }
  private async snapshot(c: string, label: string) {
    const idx = path.join(os.tmpdir(), `crumb-${id()}.idx`), env = { GIT_INDEX_FILE: idx, GIT_AUTHOR_NAME: 'Crumbcraft Studio', GIT_AUTHOR_EMAIL: 'studio@localhost', GIT_COMMITTER_NAME: 'Crumbcraft Studio', GIT_COMMITTER_EMAIL: 'studio@localhost' };
    try { const head = await run('git', ['rev-parse', '--verify', 'HEAD'], c); if (!head.code) await run('git', ['read-tree', 'HEAD'], c, env); const add = await run('git', ['add', '-A', '--', '.'], c, env); if (add.code) throw new Error(add.err.slice(0, 200)); const tree = (await run('git', ['write-tree'], c, env)).out.trim(); return { tree, commit: (await run('git', ['commit-tree', tree, ...(head.code ? [] : ['-p', head.out.trim()]), '-m', label], c, env)).out.trim() }; } finally { fs.rmSync(idx, { force: true }); }
  }
  /** The project as it is at this moment, kept in git beside its history. Empty when the project has no git. */
  async photo(k: string) { const p = this.get(k).path; return (await run('git', ['rev-parse', '--git-dir'], p)).code ? '' : (await this.snapshot(p, 'as it was checked')).commit; }
  async checkpoint(k: string, label: string, convId: string | null = null): Promise<Checkpoint | null> {
    const p = this.get(k); if ((await run('git', ['rev-parse', '--git-dir'], p.path)).code) return null; const s = await this.snapshot(p.path, label); if (!s.commit) return null;
    const last = this.db.get<any>('select * from checkpoints where projectId=? order by ts desc limit 1', k); if (last && (await run('git', ['rev-parse', `${last.commitId}^{tree}`], p.path)).out.trim() === s.tree) return { ...last, commit: last.commitId };
    const key = id(), files = last ? (await this.commitFiles(k, s.commit, last.commitId)).length : (await this.commitFiles(k, s.commit)).length; await run('git', ['update-ref', `refs/crumbcraft/${key}`, s.commit], p.path); this.db.insert('checkpoints', { id: key, projectId: k, convId, ts: now(), label, commitId: s.commit, files }); return { id: key, projectId: k, convId, ts: now(), label, commit: s.commit, files };
  }
  checkpoints(k: string) { return this.db.all('select *, commitId "commit" from checkpoints where projectId=? order by ts desc limit 80', k); }
  async rollbackPreview(k: string, cp: string) { const c = this.db.get('select * from checkpoints where id=?', cp); if (!c) throw new Error('That checkpoint is gone.'); const s = await this.snapshot(this.get(k).path, 'compare'); return this.commitFiles(k, s.commit, c.commitId); }
  /** Puts the folder back as it was. The present state is saved as its own checkpoint first, so going back is itself undoable. */
  async rollback(k: string, cp: string) {
    const p = this.get(k), c = this.db.get('select * from checkpoints where id=?', cp); if (!c) throw new Error('That checkpoint is gone.'); const busy = this.db.get("select title from convs where projectId=? and status in ('running','waiting','starting') and role='dev'", k); if (busy) throw new Error(`"${busy.title || 'The workbench'}" is still working in this folder. Stop it first, then roll back.`);
    const safety = await this.checkpoint(k, `Before going back to "${c.label}"`), changed = await this.rollbackPreview(k, cp), made = changed.filter((f) => f.state === 'A'), back = changed.filter((f) => f.state !== 'A'); if (!safety && changed.length) throw new Error('A safety checkpoint could not be made, so nothing was changed.');
    for (let i = 0; i < back.length; i += 100) { const r = await run('git', ['restore', `--source=${c.commitId}`, '--worktree', '--', ...back.slice(i, i + 100).map((f) => `:(literal)${f.path}`)], p.path); if (r.code) throw new Error(`Git could not restore every file: ${r.err.slice(0, 240)}`); }
    for (const f of made) await fsp.rm(this.safe(k, f.path), { force: true }); return { restored: back.length, removed: made.length, safety: safety?.id };
  }

  /** A plain report from the records, written without spending anything. */
  report(k: string, days = 7) {
    const p = this.get(k), t = now() - days * 864e5, db = this.db, money = (n: number) => `$${n.toFixed(2)}`, u = db.get('select coalesce(sum(cost),0) c, count(distinct turn) n from usage where projectId=? and ts>?', k, t) as any, acts = db.all('select * from activity where projectId=? and ts>? order by ts desc', k, t), done = db.all("select * from tasks where projectId=? and status='done' and finished>?", k, t), open = db.all("select * from tasks where projectId=? and status in ('queued','checkpoint','running','review') order by pos", k), files = new Map<string, number>();
    for (const a of acts) if (a.kind === 'file') files.set(a.title, (files.get(a.title) || 0) + 1); const li = (a: string[]) => (a.length ? a.map((x) => `- ${x}`).join('\n') : '- Nothing recorded');
    return `# ${p.name}: the last ${days} days\n\n${new Date(t).toLocaleDateString()} to ${new Date().toLocaleDateString()}. ${u.n} turns, ${money(u.c)} spent.\n\n## Finished\n${li(done.map((d) => `${d.title}${d.cost ? ` (${money(d.cost)})` : ''}`))}\n\n## Files changed most\n${li([...files].sort((a, b) => b[1] - a[1]).slice(0, 15).map(([f, n]) => `\`${f}\`, ${n} ${n === 1 ? 'edit' : 'edits'}`))}\n\n## Still open\n${li(open.map((d) => `${d.title} (${d.status})`))}\n\n## Marked unfinished in the code\n${li((p.profile?.todos || []).slice(0, 15).map((x) => `${x.tag} \`${x.path}:${x.line}\` ${x.text}`))}\n\n## Quality checklist\n${li((p.checklist || []).map((c) => `${c.done ? 'Done' : 'Open'}: ${c.text}`))}\n\n## Decisions\n${li(acts.filter((a) => a.kind === 'decision').map((a) => a.title))}\n`;
  }
}
function lineAt(s: string, i: number) { let n = 1; for (let k = 0; k < i; k++) if (s.charCodeAt(k) === 10) n++; return n; }
const igCache = new Map<string, { t: number; f: (r: string, d: boolean) => boolean }>();
/** Enough of .gitignore for browsing: names, folders and simple globs from the top file. */
function ignores(root: string) {
  const c = igCache.get(root); if (c && now() - c.t < 15000) return c.f; let rules: { re: RegExp; dir: boolean; no: boolean }[] = [];
  try { rules = fs.readFileSync(path.join(root, '.gitignore'), 'utf8').split(/\r?\n/).map((l) => l.trim()).filter((l) => l && !l.startsWith('#')).map((l) => { const no = l.startsWith('!'); if (no) l = l.slice(1); const dir = l.endsWith('/'), anchored = l.replace(/\/$/, '').includes('/'); const g = l.replace(/^\/|\/$/g, '').replace(/[.+^${}()|[\]\\]/g, '\\$&').replace(/\*\*\/?/g, '\u0001').replace(/\*/g, '[^/]*').replace(/\?/g, '[^/]').replace(/\u0001/g, '.*'); return { re: new RegExp(`${anchored ? '^' : '(^|/)'}${g}$`), dir, no }; }); } catch { /* none */ }
  const f = (r: string, d: boolean) => { let ig = false; for (const x of rules) if ((!x.dir || d) && x.re.test(r)) ig = !x.no; return ig; }; igCache.set(root, { t: now(), f }); return f;
}
async function wally(root: string) { try { const t = await fsp.readFile(path.join(root, 'wally.toml'), 'utf8'); return [...t.matchAll(/^\s*\w+\s*=\s*"([\w-]+\/[\w-]+)@/gm)].map((m) => m[1]); } catch { return []; } }
function pip(root: string) { try { return fs.readFileSync(path.join(root, 'requirements.txt'), 'utf8').split('\n').map((l) => l.trim().split(/[=<>~ ;[]/)[0]).filter((l) => l && !l.startsWith('#')); } catch { return []; } }
