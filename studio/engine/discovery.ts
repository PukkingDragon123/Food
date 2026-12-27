import fs from 'node:fs'; import fsp from 'node:fs/promises'; import os from 'node:os'; import path from 'node:path';
import yauzl from 'yauzl';
import { DB, id, now } from './db';
import type { MemoryStore } from './memory'; import { LIMIT, resetTime } from './limits';

const HOME = os.homedir(), WIN = process.platform === 'win32', APPDATA = process.env.APPDATA || path.join(HOME, 'AppData', 'Roaming'), LOCAL = process.env.LOCALAPPDATA || path.join(HOME, 'AppData', 'Local');
export const claudeDir = () => process.env.CLAUDE_CONFIG_DIR || path.join(HOME, '.claude');
const exists = (p: string) => { try { fs.accessSync(p); return true; } catch { return false; } };
const readJson = (p: string) => { try { return JSON.parse(fs.readFileSync(p, 'utf8').replace(/^\uFEFF/, '')); } catch { return null; } };
export const samePath = (a: string, b: string) => { const n = (p: string) => { const q = path.resolve(p).replace(/[\\/]+$/, ''); return WIN ? q.toLowerCase() : q; }; return n(a) === n(b); };

/** Every place Claude Desktop keeps its settings: the ordinary install, and the Store package with its own private AppData. */
export function desktopDirs() {
  const out = [WIN ? path.join(APPDATA, 'Claude') : process.platform === 'darwin' ? path.join(HOME, 'Library/Application Support/Claude') : path.join(HOME, '.config', 'Claude')];
  if (WIN) try { for (const d of fs.readdirSync(path.join(LOCAL, 'Packages'))) if (/^Claude_/i.test(d) || /AnthropicPBC/i.test(d)) out.push(path.join(LOCAL, 'Packages', d, 'LocalCache', 'Roaming', 'Claude')); } catch { /* no Store apps */ }
  return out.filter(exists);
}

// ------------------------------------------------------------ transcripts (read only, always)
const textOf = (c: any): string => typeof c === 'string' ? c : Array.isArray(c) ? c.filter((b) => b?.type === 'text' && typeof b.text === 'string').map((b) => b.text).join('\n') : '';
const HARNESS = /^\s*<(command-|local-command|system-reminder|task-notification|user-prompt-submit|bash-)|^Caveat: The messages below|^\[Request interrupted|^This session is being continued/;
/** Shortened between words, never inside one. */
export const cut = (s: string, n: number) => { const t = s.replace(/\s+/g, ' ').trim(); if (t.length <= n) return t; const c = t.slice(0, n), i = c.lastIndexOf(' '); return `${(i > n * 0.6 ? c.slice(0, i) : c).replace(/[\s,.;:]+$/, '')}…`; };
const strip = (s: string) => s.replace(/<(system-reminder|studio_context)>[\s\S]*?<\/\1>/g, '').trim();

export interface Halt { at: number; until: number; text: string }
export class History {
  busy = false; progress = { done: 0, total: 0, label: '' };
  constructor(private db: DB, private mem: MemoryStore, private tell: (p: any) => void, private data = os.tmpdir()) {}

  private transcripts() {
    const roots = [path.join(claudeDir(), 'projects')], out: { file: string; source: string }[] = [];
    for (const r of roots) for (const d of list(r)) for (const f of list(path.join(r, d))) if (f.endsWith('.jsonl')) out.push({ file: path.join(r, d, f), source: 'claude-code' });
    // the desktop app runs some of its work in private folders of its own; anything there in the same readable format counts too
    for (const d of desktopDirs()) for (const sub of ['local-agent-mode-sessions', 'claude-code-sessions']) walk(path.join(d, sub), 7, (f) => { if (f.endsWith('.jsonl') && /[\\/]projects[\\/]/.test(f)) out.push({ file: f, source: 'claude-desktop' }); });
    return out;
  }
  /** The desktop app keeps a small card beside each of its Claude Code sessions: the name you see in its list, and the folder. */
  private cards() { const out = new Map<string, { title?: string; cwd?: string }>(); for (const d of desktopDirs()) for (const sub of ['claude-code-sessions', 'local-agent-mode-sessions']) walk(path.join(d, sub), 4, (f) => { if (!/[\\/]local_[^\\/]+\.json$/.test(f)) return; const j = readJson(f), k = j?.cliSessionId; if (typeof k !== 'string') return; const cwd = [j.userSelectedFolders?.[0], j.originCwd, j.cwd].find((x) => typeof x === 'string' && exists(x)); out.set(k, { title: typeof j.title === 'string' ? j.title : undefined, cwd }); }); return out; }
  halted: string[] = [];
  /** Reads what is new since last time. Old conversations are opened for reading and nothing else. */
  async scan(learn = true) {
    if (this.busy) return { added: 0, memories: 0 }; this.busy = true; let added = 0, memories = 0;
    try {
      const files = this.transcripts(); this.halted = []; let cards: Map<string, any> | null = null; this.progress = { done: 0, total: files.length, label: 'Reading your Claude Code conversations' };
      for (const f of files) {
        const st = await fsp.stat(f.file).catch(() => null); this.progress.done++; if (!st) continue; const ext = path.basename(f.file, '.jsonl');
        const row = this.db.get('select * from history where source=? and ext=?', f.source, ext); if (row && row.size === st.size && row.mtime === Math.floor(st.mtimeMs)) continue;
        if (this.progress.done % 5 === 0) { this.tell(this.progress); await tick(); }
        cards ||= this.cards(); const r = await this.readTranscript(f.file, f.source, ext, row, st, learn, cards.get(ext)); added += r.msgs; memories += r.memories;
      }
      this.linkProjects(); this.tell({ ...this.progress, label: '' }); return { added, memories };
    } finally { this.busy = false; }
  }
  private async readTranscript(file: string, source: string, ext: string, row: any, st: fs.Stats, learn: boolean, card?: { title?: string; cwd?: string }) {
    const from = row && st.size > row.size ? row.offset : 0, hid = row?.id || id(); if (row && !from) this.db.run('delete from hmsgs where histId=?', hid);
    let title = row?.title || '', cwd = row?.cwd || '', first = row?.created || 0, last = row?.updated || 0, msgs = from ? row.msgs : 0, memories = 0, offset = from, rest = Buffer.alloc(0), lastRole = '', named = false, plan: { text: string; status: string }[] = from ? [...row.plan] : [], halt: Halt | null = from ? row.halt : null, ctx = from ? row.ctx : 0; const touched = new Set<string>(from ? row.touched : []); if (card?.cwd) cwd = card.cwd;
    const mine = !!this.db.get('select ext from own where ext=?', ext), batch: [string, number, string][] = [];
    const flush = () => { this.db.tx(() => { for (const [r, t, x] of batch) this.db.run('insert into hmsgs(histId,role,ts,text) values(?,?,?,?)', hid, r, t, x); }); batch.length = 0; };
    const line = (s: string) => {
      let e: any; try { e = JSON.parse(s); } catch { return; } if (e.cwd && !cwd) cwd = e.cwd; const ts = e.timestamp ? Date.parse(e.timestamp) : 0; if (ts) { first ||= ts; last = Math.max(last, ts); }
      if (e.type === 'custom-title' && e.customTitle) { title = e.customTitle; named = true; } else if (e.type === 'ai-title' && e.aiTitle && !named) title = e.aiTitle; else if (e.type === 'summary' && e.summary && !title) title = e.summary;
      if (e.isSidechain || e.isMeta || (e.type !== 'user' && e.type !== 'assistant')) return;
      if (e.isApiErrorMessage) { const t = textOf(e.message?.content); halt = LIMIT.test(t) ? { at: ts || now(), until: resetTime(t, ts || now()), text: t.replace(/\|\d{10}\b/, '').replace(/\s+/g, ' ').trim().slice(0, 200) } : null; return; }
      if (e.type === 'assistant') { const u = e.message?.usage; if (u) ctx = (u.input_tokens || 0) + (u.cache_read_input_tokens || 0) + (u.cache_creation_input_tokens || 0) || ctx; for (const b of e.message?.content || []) if (b?.type === 'tool_use') { const i = b.input || {}; if (b.name === 'TodoWrite' && Array.isArray(i.todos)) plan = i.todos.map((t: any) => ({ text: String(t.content || ''), status: String(t.status || 'pending') })); else if (b.name === 'TaskCreate' && i.subject) plan.push({ text: String(i.subject), status: 'pending' }); else if (b.name === 'TaskUpdate' && i.status && plan[Number(i.taskId) - 1]) plan[Number(i.taskId) - 1].status = i.status; else if (/^(Edit|Write|MultiEdit|NotebookEdit)$/.test(b.name)) { const p = i.file_path || i.notebook_path; if (typeof p === 'string') touched.add(p); } } halt = null; }
      const t = strip(textOf(e.message?.content)); if (!t || HARNESS.test(t)) return; if (e.type === 'user') halt = null; lastRole = e.type; if (!title && e.type === 'user') title = cut(t, 90);
      batch.push([e.type, ts, t.slice(0, 12000)]); msgs++; if (batch.length > 300) flush();
      if (learn && e.type === 'user' && !mine) memories += this.mem.hear(t, { projectId: this.projectFor(cwd), kind: source, ref: hid, label: title.slice(0, 80), ts }).fresh;
    };
    for await (const c of fs.createReadStream(file, { start: from, highWaterMark: 1 << 20 })) { rest = (rest.length ? Buffer.concat([rest, c as Buffer]) : c as Buffer) as any; let i; let s = 0; while ((i = rest.indexOf(10, s)) >= 0) { if (i > s) line(rest.toString('utf8', s, i)); offset += i + 1 - s; s = i + 1; } rest = rest.subarray(s); await tick(); }
    flush(); if (card?.title && !named) title = card.title; const open = plan.filter((t) => t.status !== 'completed' && t.status !== 'deleted').map((t) => t.text).slice(0, 12); if (halt && !mine && msgs && halt.at !== row?.halt?.at) this.halted.push(hid);
    const unfinished = open.length ? open.join('\n') : lastRole === 'user' ? 'The last message never got an answer.' : '';
    if (msgs) this.db.insert('history', { id: hid, source: mine ? 'studio' : source, ext, projectId: row?.projectId || this.projectFor(cwd), title: title || 'Untitled', path: file, cwd, created: first || st.birthtimeMs, updated: last || st.mtimeMs, msgs, size: st.size, mtime: Math.floor(st.mtimeMs), offset, unfinished: mine ? '' : unfinished, studied: row?.studied || 0, halt: mine ? null : halt, plan: plan.slice(0, 60), touched: [...touched].slice(-80), ctx });
    return { msgs: msgs - (from ? row.msgs : 0), memories };
  }
  projectFor(cwd: string) { if (!cwd) return null; const ps = this.db.all('select id, path from projects'); let best: any = null; for (const p of ps) { const r = path.relative(p.path, cwd); if ((!r || (!r.startsWith('..') && !path.isAbsolute(r))) && (!best || p.path.length > best.path.length)) best = p; } return best?.id || null; }
  linkProjects() { for (const h of this.db.all("select id, cwd from history where projectId is null and cwd!=''")) { const p = this.projectFor(h.cwd); if (p) { this.db.run('update history set projectId=? where id=?', p, h.id); this.db.run("update memories set projectId=? where sourceRef=? and category!='personal' and projectId is null", p, h.id); } } }

  // ------------------------------------------------------------ exports you downloaded yourself
  async importFile(file: string, projectId: string | null, learn = true) {
    const st = await fsp.stat(file); let chats = 0, memories = 0, docs = 0; const names: string[] = [];
    const eat = async (name: string, body: Buffer) => {
      const base = name.split(/[\\/]/).pop()!; let j: any; try { j = JSON.parse(body.toString('utf8').replace(/^\uFEFF/, '')); } catch { return; } names.push(base);
      if (/^memor(y|ies)/i.test(base)) { for (const m of [j].flat()) for (const s of [m?.conversations_memory, m?.memory, m?.content, ...Object.values(m?.project_memories || {})].filter((x) => typeof x === 'string') as string[]) for (const p of s.split(/\n+/)) { const t = p.replace(/^[#*\s\-]+/, '').replace(/\*\*/g, '').trim(); if (t.length > 24 && t.length < 600) memories += +this.mem.add({ text: t, category: 'personal', status: 'inferred', confidence: 0.75, sourceKind: 'claude-export', sourceRef: base, sourceLabel: 'Memory in your Claude export', quote: t }).fresh; } return; }
      if (/^projects?/i.test(base) || (j?.prompt_template !== undefined)) { for (const p of [j].flat()) { if (p?.name && p.uuid) this.keepCloud(p); if (p?.prompt_template) memories += +this.mem.add({ text: `Instructions of Claude project "${p.name}": ${String(p.prompt_template).slice(0, 1200)}`, category: 'project', projectId, status: 'confirmed', confidence: 0.95, sourceKind: 'claude-export', sourceRef: p.uuid || base, sourceLabel: `Claude project ${p.name}`, quote: String(p.prompt_template).slice(0, 600) }).fresh; docs += p?.docs?.length || 0; } return; }
      const all = Array.isArray(j) ? j : j?.conversations; if (!Array.isArray(all)) return;
      for (const c of all) {
        const gpt = !!c?.mapping, source = gpt ? 'chatgpt' : 'claude-export', ext = c.uuid || c.conversation_id || c.id; if (!ext || (!gpt && !c.chat_messages)) continue;
        const list: { role: string; ts: number; text: string }[] = gpt ? gptThread(c) : c.chat_messages.map((m: any) => ({ role: m.sender === 'human' ? 'user' : 'assistant', ts: Date.parse(m.created_at) || 0, text: m.text || textOf(m.content) }));
        const ms = list.filter((m) => m.text?.trim()); if (!ms.length) continue; const old = this.db.get('select id, msgs from history where source=? and ext=?', source, ext); if (old && old.msgs >= ms.length) continue;
        const hid = old?.id || id(), title = c.name || c.title || cut(ms[0].text, 80); if (old) this.db.run('delete from hmsgs where histId=?', hid);
        this.db.tx(() => { for (const m of ms) this.db.run('insert into hmsgs(histId,role,ts,text) values(?,?,?,?)', hid, m.role, m.ts, m.text.slice(0, 12000)); });
        this.db.insert('history', { id: hid, source, ext, cloud: c.project_uuid || c.project?.uuid || '', projectId: projectId || this.db.get('select projectId from cloud where id=?', c.project_uuid || c.project?.uuid || '')?.projectId || null, title, path: file, cwd: '', created: ms[0].ts || st.mtimeMs, updated: ms[ms.length - 1].ts || st.mtimeMs, msgs: ms.length, size: 0, mtime: 0, offset: 0, unfinished: ms[ms.length - 1].role === 'user' ? 'The last message never got an answer.' : '', studied: 0 }); chats++;
        if (learn) for (const m of ms) if (m.role === 'user') memories += this.mem.hear(m.text, { projectId, kind: source, ref: hid, label: String(title).slice(0, 80), ts: m.ts }).fresh;
        if (chats % 20 === 0) { this.tell({ done: chats, total: all.length, label: `Reading ${gpt ? 'ChatGPT' : 'Claude'} conversations` }); await tick(); }
      }
    };
    if (/\.zip$/i.test(file)) await unzip(file, (n) => /(^|\/)(conversations(-\d+)?|projects?(\/[^/]+)?|memor(y|ies))\.json$/i.test(n) || /(^|\/)projects\/[^/]+\.json$/i.test(n), eat); else await eat(path.basename(file), await fsp.readFile(file));
    this.tell({ done: 0, total: 0, label: '' }); if (names.length) this.db.setKv('imported', [...new Set([...this.db.kv<string[]>('imported', []), `${path.basename(file)}|${st.size}`])].slice(-60));
    if (!names.length) throw new Error('No conversations were found in that file. Choose the .zip that Claude or ChatGPT sent you, or its conversations.json.');
    return { chats, memories, docs, files: names };
  }
  /** A project from claude.ai: its instructions and the documents in it, kept as plain files until you give it a folder. */
  private keepCloud(p: any) {
    const dir = path.join(this.data, 'claude-projects', String(p.uuid).replace(/[^\w-]/g, '')), docs: { name: string; file: string }[] = []; for (const [i, d] of (p.docs || []).entries()) if (typeof d?.content === 'string' && d.content.trim()) { const name = String(d.filename || `Document ${i + 1}`), base = name.replace(/[<>:"/\\|?*\x00-\x1f]/g, ' ').trim().slice(0, 80) || `document-${i + 1}`, file = path.join(dir, `${i + 1} ${/\.(md|txt|csv|json|html|lua|luau)$/i.test(base) ? base : `${base}.md`}`); fs.mkdirSync(dir, { recursive: true }); fs.writeFileSync(file, d.content); docs.push({ name, file }); }
    const old = this.db.get('select projectId from cloud where id=?', p.uuid); this.db.insert('cloud', { id: p.uuid, name: String(p.name).slice(0, 120), about: [p.description, p.prompt_template].filter((x) => typeof x === 'string' && x.trim()).join('\n\n').slice(0, 8000), docs, projectId: old?.projectId || null, source: 'Claude export', at: now() });
  }
  /** Exports waiting in the download folder. Only their list of contents is looked at. */
  async exports() {
    const out: { path: string; name: string; size: number; at: number; kind: 'claude' | 'chatgpt'; done: boolean }[] = []; for (const d of ['Downloads', 'Desktop', 'OneDrive/Downloads', 'OneDrive/Desktop'].map((x) => path.join(HOME, x))) {
      const zips = dirents(d).filter((e) => e.isFile() && /\.zip$/i.test(e.name)).map((e) => { const f = path.join(d, e.name); try { const s = fs.statSync(f); return { f, name: e.name, size: s.size, at: s.mtimeMs }; } catch { return null; } }).filter((x): x is NonNullable<typeof x> => !!x).sort((a, b) => b.at - a.at).slice(0, 25);
      for (const z of zips) { const names = await inZip(z.f).catch(() => [] as string[]), b = names.map((n) => n.split('/').pop()!.toLowerCase()); if (!b.some((n) => /^conversations(-\d+)?\.json$/.test(n))) continue; out.push({ path: z.f, name: z.name, size: z.size, at: z.at, kind: b.some((n) => /^(chat\.html|message_feedback\.json|shared_conversations\.json|user\.json)$/.test(n)) ? 'chatgpt' : 'claude', done: this.db.kv<string[]>('imported', []).includes(`${z.name}|${z.size}`) }); }
    } return out;
  }
  list(f: { projectId?: string | null; source?: string; limit?: number; hidden?: boolean } = {}) { const w = [`hidden=${f.hidden ? 1 : 0}`], a: any[] = []; if (f.projectId) { w.push('projectId=?'); a.push(f.projectId); } if (f.source) { w.push('source=?'); a.push(f.source); } return this.db.all(`select * from history where ${w.join(' and ')} order by updated desc limit ?`, ...a, f.limit || 300); }
  messages(hid: string, before = 1e15, limit = 80) { return this.db.all('select rowid, role, ts, text from hmsgs where histId=? and rowid<? order by rowid desc limit ?', hid, before, limit).reverse(); }
  search(q: string, limit = 40, projectId?: string) {
    const parts = q.trim().split(/\s+/).filter((w) => w.length > 2).slice(0, 8).map((w) => `"${w.replace(/"/g, '')}"`); if (!parts.length) return [];
    return this.db.all(`select h.id, h.title, h.source, h.projectId, h.updated, m.role, m.rowid row, snippet(h_fts, 0, '', '', '…', 24) snip from h_fts join hmsgs m on m.rowid=h_fts.rowid join history h on h.id=m.histId where h_fts match ? ${projectId ? 'and h.projectId=?' : ''} order by rank limit ?`, ...[parts.join(' '), ...(projectId ? [projectId] : []), limit]);
  }
}
function gptThread(c: any) { const out: any[] = []; let k = c.current_node, guard = 0; while (k && c.mapping[k] && guard++ < 20000) { const n = c.mapping[k], m = n.message; if (m && ['user', 'assistant'].includes(m.author?.role) && !m.metadata?.is_visually_hidden_from_conversation) { const t = (m.content?.parts || []).filter((p: any) => typeof p === 'string').join('\n').trim(); if (t) out.push({ role: m.author.role, ts: (m.create_time || c.create_time || 0) * 1000, text: t }); } k = n.parent; } return out.reverse(); }
function inZip(file: string) { return new Promise<string[]>((res, rej) => yauzl.open(file, { lazyEntries: true }, (e, z) => { if (e || !z) return rej(e); const n: string[] = []; z.on('error', rej); z.on('end', () => res(n)); z.on('entry', (en) => { n.push(en.fileName); if (n.length > 4000) { z.close(); res(n); } else z.readEntry(); }); z.readEntry(); })); }
function unzip(file: string, want: (n: string) => boolean, eat: (n: string, b: Buffer) => Promise<void>) {
  return new Promise<void>((res, rej) => yauzl.open(file, { lazyEntries: true }, (e, z) => {
    if (e || !z) return rej(new Error('That .zip could not be opened. It may not have finished downloading.')); z.on('error', rej); z.on('end', () => res());
    z.on('entry', (en) => { if (!want(en.fileName) || en.uncompressedSize > 1.8e9) return z.readEntry(); z.openReadStream(en, (e2, s) => { if (e2 || !s) return z.readEntry(); const b: Buffer[] = []; s.on('data', (d) => b.push(d)); s.on('error', rej); s.on('end', () => eat(en.fileName, Buffer.concat(b)).then(() => z.readEntry(), rej)); }); }); z.readEntry();
  }));
}

// ------------------------------------------------------------ project folders
const MARKS: [RegExp, string][] = [[/^default\.project\.json$|\.rbxlx?$|^wally\.toml$/i, 'Roblox'], [/^project\.godot$/i, 'Godot'], [/\.uproject$/i, 'Unreal'], [/^ProjectSettings$/i, 'Unity'], [/\.blend$/i, 'Blender'], [/^package\.json$/i, 'Web'], [/\.(sln|csproj)$/i, '.NET'], [/^(pyproject\.toml|requirements\.txt)$/i, 'Python'], [/^\.git$/i, 'Code']];
export function kindOf(dir: string) { const l = list(dir); for (const [re, k] of MARKS) if (l.some((f) => re.test(f))) { if (k === 'Web') { const p = readJson(path.join(dir, 'package.json')), d = { ...p?.dependencies, ...p?.devDependencies }; if (d.three || d.phaser || d['@babylonjs/core'] || d['pixi.js']) return 'Web game'; } return k; } return ''; }
const SKIP = /^(node_modules|\.git|\.svn|dist|build|out|release|Library|Temp|obj|bin|\.next|\.venv|venv|__pycache__|\.cache|AppData|Windows|Program Files.*|\$.*)$/i;
export function candidates(db: DB, roots: string[]) {
  const seen = new Map<string, any>(), add = (p: string, why: string, t = 0, n = 0) => { const k = WIN ? p.toLowerCase() : p; const o = seen.get(k); if (o) { o.chats += n; o.last = Math.max(o.last, t); return; } if (samePath(p, HOME) || !exists(p)) return; seen.set(k, { path: p, name: path.basename(p), kind: kindOf(p), why, last: t, chats: n, added: !!db.get('select id from projects where path=?', p) }); };
  for (const h of db.all("select cwd, count(*) n, max(updated) t from history where cwd!='' and source!='studio' group by cwd")) add(h.cwd, 'Claude Code', h.t, h.n);
  for (const p of Object.keys(readJson(path.join(process.env.CLAUDE_CONFIG_DIR || HOME, '.claude.json'))?.projects || {})) add(path.normalize(p), 'Claude Code');
  const from = [...roots, ...['Documents', 'Desktop', 'Documents/Roblox', 'Documents/GitHub', 'Projects', 'source/repos', 'Games', 'dev', 'OneDrive/Documents', 'OneDrive/Desktop'].map((p) => path.join(HOME, p))];
  let budget = 4000; const look = (d: string, depth: number) => { if (budget-- < 0) return; const k = kindOf(d); if (k) { let t = 0; try { t = fs.statSync(d).mtimeMs; } catch { /* gone */ } add(d, 'Found on this computer', t); if (k !== 'Roblox' && k !== 'Blender') return; } if (depth > 0) for (const e of dirents(d)) if (e.isDirectory() && !SKIP.test(e.name) && !e.name.startsWith('.')) look(path.join(d, e.name), depth - 1); };
  for (const r of from) if (exists(r)) for (const e of dirents(r)) if (e.isDirectory() && !SKIP.test(e.name) && !e.name.startsWith('.')) look(path.join(r, e.name), 1);
  for (const r of roots) if (exists(r) && kindOf(r)) look(r, 0);
  return [...seen.values()].sort((a, b) => b.chats - a.chats || b.last - a.last).slice(0, 200);
}

// ------------------------------------------------------------ MCP servers already set up elsewhere
export function mcpConfigs(projects: { path: string }[]) {
  const out: { name: string; config: any; origin: string; originPath: string; projectPath: string | null }[] = [], put = (o: any, origin: string, originPath: string, projectPath: string | null = null) => { for (const [name, config] of Object.entries(o || {})) if (config && typeof config === 'object') out.push({ name, config, origin, originPath, projectPath }); };
  const uj = path.join(process.env.CLAUDE_CONFIG_DIR || HOME, '.claude.json'), j = readJson(uj); put(j?.mcpServers, 'Claude Code', uj); for (const [p, v] of Object.entries<any>(j?.projects || {})) put(v?.mcpServers, 'Claude Code, one project', uj, path.normalize(p));
  for (const f of ['settings.json', 'settings.local.json']) put(readJson(path.join(claudeDir(), f))?.mcpServers, 'Claude Code', path.join(claudeDir(), f));
  for (const d of desktopDirs()) { const f = path.join(d, 'claude_desktop_config.json'); put(readJson(f)?.mcpServers, 'Claude Desktop', f); }
  for (const p of projects) { const f = path.join(p.path, '.mcp.json'); put(readJson(f)?.mcpServers, 'Project .mcp.json', f, p.path); }
  return out;
}

export function list(d: string) { try { return fs.readdirSync(d); } catch { return []; } }
export function dirents(d: string) { try { return fs.readdirSync(d, { withFileTypes: true }); } catch { return []; } }
export function walk(d: string, depth: number, f: (p: string) => void) { for (const e of dirents(d)) { const p = path.join(d, e.name); if (e.isDirectory()) { if (depth > 0) walk(p, depth - 1, f); } else f(p); } }
export const tick = () => new Promise<void>((r) => setImmediate(r));
export { exists, readJson, SKIP };
