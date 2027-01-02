import { DatabaseSync, type StatementSync } from 'node:sqlite';
import fs from 'node:fs'; import path from 'node:path'; import { randomUUID } from 'node:crypto';

const SCHEMA = [/* 1 */ `
create table kv(key text primary key, value text);
create table projects(id text primary key, name text, path text unique, kind text default '', art text, vision text default '', brief text default '', briefAt integer default 0, mode text default 'default', model text default 'auto', limits text default '{}', mcpOff text default '[]', rules text default '{"allow":[],"deny":[]}', checklist text default '[]', profile text, created integer, opened integer default 0, archived integer default 0);
create table convs(id text primary key, projectId text, role text, title text default '', sdk text, model text default 'auto', effort text default 'auto', mode text default '', status text default 'idle', draft text default '', created integer, updated integer, cost real default 0, tokens text default '{"input":0,"output":0,"read":0,"write":0}', ctx integer default 0, ctxMax integer default 0, pinned integer default 0, origin text default 'studio', lastModel text default '', interrupted integer default 0, injected text default '[]', progressHash text default '');
create index convs_p on convs(projectId, updated);
create table items(id text primary key, convId text, seq integer, kind text, ts integer, data text);
create index items_c on items(convId, seq);
create table usage(id integer primary key, ts integer, day text, convId text, projectId text, turn text, model text, input integer, output integer, read integer, write integer, cost real, source text, purpose text);
create index usage_d on usage(day); create index usage_c on usage(convId); create index usage_p on usage(projectId); create index usage_t on usage(turn);
create table memories(id text primary key, projectId text, category text, text text, detail text default '', status text, confidence real default 0.5, sourceKind text default '', sourceRef text default '', sourceLabel text default '', quote text default '', created integer, updated integer, uses integer default 0, usedAt integer default 0, norm text);
create index mem_norm on memories(norm);
create virtual table mem_fts using fts5(id unindexed, body, tokenize='porter unicode61');
create virtual table mem_tri using fts5(id unindexed, body, tokenize='trigram');
create table history(id text primary key, source text, ext text, projectId text, title text, path text, cwd text default '', created integer, updated integer, msgs integer default 0, size integer default 0, mtime integer default 0, offset integer default 0, unfinished text default '', studied integer default 0);
create unique index hist_e on history(source, ext); create index hist_c on history(cwd);
create table hmsgs(rowid integer primary key, histId text, role text, ts integer, text text);
create index hmsgs_h on hmsgs(histId);
create virtual table h_fts using fts5(text, content='hmsgs', content_rowid='rowid', tokenize='trigram');
create trigger hm_ai after insert on hmsgs begin insert into h_fts(rowid, text) values (new.rowid, new.text); end;
create trigger hm_ad after delete on hmsgs begin insert into h_fts(h_fts, rowid, text) values ('delete', old.rowid, old.text); end;
create table ideas(id text primary key, projectId text, title text, body text default '', status text default 'inbox', convId text, taskId text, refs text default '[]', by text default 'you', created integer, updated integer);
create table tasks(id text primary key, projectId text, ideaId text, title text, body text default '', status text default 'queued', pos real, convId text, result text default '', cost real default 0, created integer, started integer default 0, finished integer default 0, tier text default 'auto');
create table refs(id text primary key, projectId text, kind text, title text, source text, file text, thumb text default '', hash text, w integer default 0, h integer default 0, palette text default '[]', tags text default '[]', license text default '', notes text default '', collection text default '', studies text default '{}', created integer);
create index refs_h on refs(hash);
create table boards(id text primary key, projectId text, name text, items text default '[]', updated integer);
create table mcp(id text primary key, name text, config text, enabled integer default 1, origin text default 'studio', projectPath text, last text default '{}');
create table mcplog(id integer primary key, ts integer, server text, level text, text text);
create table activity(id integer primary key, ts integer, projectId text, convId text, kind text, title text, data text default '{}');
create index act_p on activity(projectId, ts);
create table checkpoints(id text primary key, projectId text, convId text, ts integer, label text, commitId text, files integer default 0);
create table files(projectId text, path text, size integer, mtime integer, kind text, symbols text default '', tags text default '', primary key(projectId, path));
create virtual table f_fts using fts5(projectId unindexed, path unindexed, body, tokenize='trigram');
create table templates(id text primary key, name text, category text, body text, builtin integer default 0, uses integer default 0, updated integer);
create table errors(sig text primary key, projectId text, sample text, seen integer, lastAt integer, fix text default '');
create table procs(pid integer primary key, started integer, what text);
create table locks(path text primary key, convId text, ts integer);
`, /* 2: several accounts, and work rescued from elsewhere */ `
create table accounts(id text primary key, name text, kind text, ref text default '', plan text default '', who text default '', ok integer, note text default '', limitAt integer default 0, limitText text default '', created integer, checked integer default 0, used text default '{}');
alter table convs add column account text default ''; alter table convs add column lastAccount text default ''; alter table projects add column account text default ''; alter table usage add column account text default '';
alter table history add column halt text default 'null'; alter table history add column plan text default '[]'; alter table history add column touched text default '[]'; alter table history add column cloud text default ''; alter table history add column ctx integer default 0;
alter table convs add column handover text default ''; alter table convs add column wakeAt integer default 0;
create table cloud(id text primary key, name text, about text default '', docs text default '[]', projectId text, source text default '', at integer);
`, /* 3: every session the studio ever held, so that its own work is never offered as work from elsewhere */ `
create table own(ext text primary key);
insert or ignore into own select sdk from convs where sdk is not null and sdk!='';
`, /* 4: the shop's play money, the asset library, packs for sale, and videos */ `
create table mon(id integer primary key, ts integer, key text unique, kind text, amount integer, projectId text default '', note text default '');
create index mon_k on mon(kind, ts);
create table assets(id text primary key, projectId text, kind text, title text, file text, thumb text default '', origin text default 'own', credit text default '{}', tags text default '[]', info text default '{}', created integer, updated integer);
create index assets_f on assets(file);
create table packs(id text primary key, projectId text, assets text default '[]', title text, body text default '', shop text default '', price text default '', dir text default '', sold text default '{}', created integer, updated integer);
create table videos(id text primary key, projectId text, title text, doc text default '{}', thumb text default '', len real default 0, exported text default '', created integer, updated integer);
`, /* 5: the crew */ `
create table crew(id text primary key, slug text unique, name text, color integer, job text, about text, prompt text, brain text, effort text, hands text, projectId text default '', awake integer default 1, rank integer default 1, xp integer default 0, works integer default 0, good integer default 0, bad integer default 0, cost real default 0, tokens integer default 0, ms integer default 0, lessons text default '[]', knows text default '', source text default '', created integer, updated integer);
create table crewruns(id text primary key, baby text, name text, color integer, rank integer, job text, convId text, projectId text, state text, since integer, end integer, steps integer, tokens integer, cost real, model text, out text default '', files text default '[]', verdict text default '');
create index crewruns_b on crewruns(baby, since);
`, /* big jobs */ `
create table jobs(id text primary key, projectId text, doc text, created integer);
alter table tasks add column job text default ''; alter table convs add column job text default ''; alter table usage add column job text default ''; create index usage_job on usage(job);
`, /* deleted conversations wait here before they go for good; work that was handed in and checked */ `
create table bin(id text primary key, projectId text, at integer, title text, conv text);
create index bin_p on bin(projectId, at);
alter table history add column hidden integer default 0;
create table submits(id text primary key, projectId text, convId text, taskId text default '', round integer default 1, at integer, state text, doc text default '{}', cost real default 0);
create index submits_c on submits(convId, at); create index submits_t on submits(taskId, at);
`, /* stacks of films; what a film is made of, so that no two are the same */ `
create table stacks(id text primary key, projectId text, doc text, created integer); create index stacks_p on stacks(projectId, created);
alter table videos add column print text;
`, /* going back to an earlier message; work that goes on by itself */ `
alter table convs add column tip text default ''; alter table convs add column solo integer default 0;
`, /* several builders at once */ `
alter table convs add column swarm integer default 0;
`];

const JSONS = new Set(['limits', 'mcpOff', 'rules', 'checklist', 'profile', 'tokens', 'data', 'refs', 'palette', 'tags', 'studies', 'items', 'config', 'last', 'injected', 'halt', 'plan', 'touched', 'docs', 'used', 'credit', 'info', 'assets', 'doc', 'sold', 'lessons', 'files']);
const BOOLS = new Set(['archived', 'pinned', 'interrupted', 'builtin', 'enabled', 'awake', 'solo', 'swarm']);
export const id = () => randomUUID();
export const now = () => Date.now();
export const day = (t = Date.now()) => { const d = new Date(t); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };

export class DB {
  sql: DatabaseSync; private cache = new Map<string, StatementSync>();
  constructor(public file: string) {
    if (file !== ':memory:') fs.mkdirSync(path.dirname(file), { recursive: true });
    this.sql = this.open(file);
    this.sql.exec('pragma journal_mode=wal; pragma synchronous=normal; pragma busy_timeout=4000;');
    const v = (this.sql.prepare('pragma user_version').get() as any).user_version as number;
    if (v > 0 && v < SCHEMA.length && file !== ':memory:') fs.copyFileSync(file, `${file}.v${v}.bak`);
    for (let i = v; i < SCHEMA.length; i++) this.tx(() => { this.sql.exec(SCHEMA[i]); this.sql.exec(`pragma user_version=${i + 1}`); });
  }
  /** A damaged file is set aside, never deleted, and the newest good backup takes its place. */
  private open(file: string) {
    try { const d = new DatabaseSync(file); const ok = (d.prepare('pragma quick_check(1)').get() as any)?.quick_check; if (ok !== 'ok') { d.close(); throw new Error('damaged'); } return d; }
    catch (e) {
      if (file === ':memory:' || !fs.existsSync(file)) throw e;
      const aside = `${file}.damaged-${Date.now()}`; fs.renameSync(file, aside); for (const s of ['-wal', '-shm']) if (fs.existsSync(file + s)) fs.renameSync(file + s, aside + s);
      if (fs.existsSync(`${file}.backup`)) fs.copyFileSync(`${file}.backup`, file);
      return new DatabaseSync(file);
    }
  }
  backup() { if (this.file === ':memory:') return; const t = `${this.file}.backup.tmp`; fs.rmSync(t, { force: true }); this.sql.prepare('vacuum into ?').run(t); fs.renameSync(t, `${this.file}.backup`); }
  /** Something still on its way when the studio closes finds an empty house, not an error. */
  private st(q: string) { if (!this.sql.isOpen) return { all: () => [], get: () => undefined, run: () => ({ changes: 0, lastInsertRowid: 0 }) } as any; let s = this.cache.get(q); if (!s) this.cache.set(q, s = this.sql.prepare(q)); return s; }
  all<T = any>(q: string, ...a: any[]): T[] { return this.st(q).all(...a).map(unpack) as T[]; }
  get<T = any>(q: string, ...a: any[]): T | undefined { const r = this.st(q).get(...a); return r ? unpack(r) as T : undefined; }
  run(q: string, ...a: any[]) { return this.st(q).run(...a); }
  tx<T>(f: () => T): T { this.sql.exec('begin immediate'); try { const r = f(); this.sql.exec('commit'); return r; } catch (e) { this.sql.exec('rollback'); throw e; } }
  insert(table: string, row: Record<string, any>) { const k = Object.keys(row); this.run(`insert or replace into ${table}(${k.join(',')}) values(${k.map(() => '?').join(',')})`, ...k.map((x) => pack(row[x]))); return row; }
  update(table: string, key: string, patch: Record<string, any>) { const k = Object.keys(patch).filter((x) => patch[x] !== undefined); if (k.length) this.run(`update ${table} set ${k.map((x) => `${x}=?`).join(',')} where id=?`, ...k.map((x) => pack(patch[x])), key); }
  kv<T>(key: string, d: T): T { const r = this.st('select value from kv where key=?').get(key) as any; return r ? JSON.parse(r.value) : d; }
  setKv(key: string, v: any) { this.run('insert or replace into kv(key,value) values(?,?)', key, JSON.stringify(v)); }
  close() { this.cache.clear(); try { this.sql.exec('pragma wal_checkpoint(truncate)'); } catch { /* another reader has it */ } this.sql.close(); }
}
const pack = (v: any) => (v === undefined || v === null ? null : typeof v === 'boolean' ? (v ? 1 : 0) : typeof v === 'object' ? JSON.stringify(v) : v);
function unpack(r: any) {
  const o: any = {};
  for (const k in r) { const v = r[k]; if (BOOLS.has(k) && typeof v === 'number') o[k] = !!v; else if (JSONS.has(k) && typeof v === 'string') { try { o[k] = JSON.parse(v); } catch { o[k] = v; } } else o[k] = v; }
  return o;
}
/** Words from anywhere, quoted for FTS5; Thai and Japanese have no spaces, so those go through the trigram table whole. */
export function ftsWords(q: string, max = 14) { return [...new Set((q.toLowerCase().match(/[\p{L}\p{N}_]+/gu) || []).filter((w) => w.length > 1 && !STOP.has(w)))].slice(0, max); }
export const isLatin = (w: string) => /^[\u0000-\u024f]+$/.test(w);
const STOP = new Set('the a an and or of to in on for with is are was were be been it its this that these those i you we they he she my your our me at by from as do does did not no can could would should will just so if then than there here what when where which who how why have has had but about into out up down over please make like want need get let also some any all more very'.split(' '));
