import type { Shift } from './crew';
/** Shapes that cross between the engine (Node) and the workshop windows (React). */
export type Role = 'dev' | 'creative';
export type Mode = 'default' | 'acceptEdits' | 'plan' | 'auto' | 'dontAsk' | 'bypassPermissions';
export type Effort = 'low' | 'medium' | 'high' | 'xhigh' | 'max';
export type Tier = 'light' | 'standard' | 'strong' | 'finest';
export type When = 'next' | 'later' | 'now';

export interface Limits { message: number; session: number; project: number; daily: number; warnAt: number; confirmOver: number }
export interface Project {
  id: string; name: string; path: string; kind: string; art: string | null; vision: string; brief: string; briefAt: number;
  mode: Mode; model: string; limits: Partial<Limits>; mcpOff: string[]; rules: { allow: string[]; deny: string[] }; checklist: { id: string; text: string; done: boolean }[];
  created: number; opened: number; archived: boolean; missing?: boolean; account: string;
  profile: Profile | null; spent?: number; convs?: number; running?: number; queued?: number; ideas?: number;
}
export interface Profile {
  at: number; files: number; bytes: number; kinds: Record<string, number>; langs: Record<string, number>; deps: string[]; docs: string[]; git: boolean;
  todos: { path: string; line: number; text: string; tag: string }[]; placeholders: { path: string; why: string }[]; assets: number; symbols: number;
}
export interface Conv {
  id: string; projectId: string; role: Role; title: string; sdk: string | null; model: string; effort: Effort | 'auto'; mode: Mode | ''; status: ConvStatus; draft: string;
  created: number; updated: number; cost: number; tokens: Tokens; ctx: number; ctxMax: number; pinned: boolean; origin: string; lastModel: string; interrupted: boolean; account: string; lastAccount: string; wakeAt: number; handover: string; /** Goes on by itself until its list is done. */ solo: boolean; /** The next request is divided among several builders. */ swarm: boolean;
}
export type ConvStatus = 'idle' | 'starting' | 'running' | 'waiting' | 'paused' | 'error';
export interface Tokens { input: number; output: number; read: number; write: number }

export type ItemKind = 'user' | 'text' | 'thinking' | 'tool' | 'notice' | 'result' | 'choice';
export interface Item { id: string; convId: string; seq: number; kind: ItemKind; ts: number; data: any }
export interface ToolData {
  name: string; input: any; useId: string; state: 'running' | 'done' | 'error' | 'denied'; output?: string; ms?: number; path?: string; patch?: Hunk[]; added?: number; removed?: number; images?: string[]; parent?: string | null; elapsed?: number; server?: string;
}
export interface Hunk { oldStart: number; newStart: number; lines: string[] }

/** What the agent is truly doing, from events alone; Daifuku and the diagnostics read this and nothing else. */
export type Doing = 'idle' | 'thinking' | 'writing' | 'researching' | 'coding' | 'testing' | 'tool' | 'waiting' | 'retrying' | 'compacting' | 'finished' | 'stopped' | 'error' | 'starting';
export interface Live {
  convId: string; projectId: string; role: Role; doing: Doing; label: string; since: number; lastEvent: number; turnStart: number; turnCost: number; turnTokens: Tokens; tool?: string; model: string; effort: string;
  why: string; stalled: boolean; mcp: { name: string; status: string }[]; todos: { text: string; status: string }[]; retry?: { attempt: number; max: number; at: number; error: string }; loops: string[]; queuedInput: number; changed: number; crew: Shift[]; /** The last lines of what he is writing right now, before the file is saved. */ typing?: string[];
}
export interface Ask {
  id: string; convId: string; projectId: string; kind: 'permission' | 'question' | 'visual' | 'swarm'; tool: string; input: any; title: string; detail: string; suggestions?: any[]; ts: number; reason?: string; autoUnchecked?: boolean; by?: string;
}
export interface Memory {
  id: string; projectId: string | null; category: MemCat; text: string; detail: string; status: 'confirmed' | 'inferred' | 'disabled'; confidence: number; sourceKind: string; sourceRef: string; sourceLabel: string; created: number; updated: number; uses: number; usedAt: number; quote: string;
}
export type MemCat = 'personal' | 'project' | 'technical' | 'artistic' | 'reference' | 'solution' | 'objective' | 'rejected' | 'lesson';
export interface Idea { id: string; projectId: string; title: string; body: string; status: 'inbox' | 'saved' | 'queued' | 'applied' | 'dropped'; convId: string | null; taskId: string | null; refs: string[]; by: 'you' | 'claude'; created: number; updated: number }
export interface Task { id: string; projectId: string; ideaId: string | null; title: string; body: string; status: 'queued' | 'checkpoint' | 'running' | 'review' | 'done' | 'failed' | 'cancelled'; pos: number; convId: string | null; result: string; cost: number; created: number; started: number; finished: number; tier: Tier | 'auto'; job?: string }
/** A long list of steps under one budget of its own. */
export interface Job { id: string; projectId: string; name: string; purse: number; most: number; status: 'running' | 'waiting' | 'paused' | 'done' | 'stopped'; why: string; account: string; mode: Mode; best: boolean; wait: boolean; wakeAt: number; tries: number; created: number; started: number; finished: number; swarm?: import('./swarm').SwarmDoc }
export interface JobView extends Job { spent: number; steps: { id: string; title: string; status: Task['status']; cost: number; convId: string | null; result: string; started: number; finished: number }[] }
export interface Ref { id: string; projectId: string | null; kind: 'image' | 'video' | 'web' | 'doc' | 'model' | 'blend' | 'audio'; title: string; source: string; file: string; thumb: string; hash: string; w: number; h: number; palette: string[]; tags: string[]; license: string; notes: string; collection: string; studies: Record<string, any>; created: number }
export interface BoardItem { id: string; type: 'ref' | 'note' | 'swatch'; ref?: string; text?: string; color?: string; x: number; y: number; w: number; h: number; r: number; z: number }
export interface Board { id: string; projectId: string | null; name: string; items: BoardItem[]; updated: number }
export interface McpServer {
  id: string; name: string; config: any; origin: string; originPath: string; enabled: boolean; projectPath: string | null; editable: boolean; secrets: string[];
  status: 'unknown' | 'checking' | 'connected' | 'failed' | 'needs-auth' | 'off'; error?: string; tools: { name: string; description: string; tokens: number }[]; ms?: number; checked?: number; version?: string;
}
export interface HistoryRow { id: string; source: string; ext: string; projectId: string | null; title: string; path: string; cwd: string; created: number; updated: number; msgs: number; unfinished: string; halt: { at: number; until: number; text: string } | null; plan: { text: string; status: string }[]; touched: string[]; ctx: number; cloud: string }
export interface CloudProject { id: string; name: string; about: string; docs: { name: string; file: string }[]; projectId: string | null; source: string; at: number; chats: number }
export interface Account { id: string; name: string; kind: 'env' | 'login' | 'key'; ready: boolean; from: string; variable: string; tail: string; who: string; plan: string; note: string; ok: boolean | null; checked: number; limitAt: number; limitText: string; signing: { url: string } | null; own: boolean; used: Record<string, { pct: number; resets: number; at?: number; label?: string }> }
export interface Checkpoint { id: string; projectId: string; convId: string | null; ts: number; label: string; commit: string; files: number }
export interface Estimate { model: string; tier: Tier; effort: Effort; low: number; high: number; ctx: number; reasons: string[]; blocked?: string; warn?: string; plan?: boolean; switching?: string }
export interface Settings {
  hands?: Partial<import('./hands').HandsPrefs>;
  setup: boolean; account: string; limits: Limits; credit: { amount: number; resetDay: number; setAt: number; baseline: number; label: string; account: string };
  /** Someone who did not make it judges what will be seen, beside the reference. */ art: boolean; background: boolean; sounds: number; reduced: boolean; /** Helpers with nothing to do run about the flat. Costs nothing: Claude is not asked. */ roam: boolean; quality: 'auto' | 'low' | 'high' | 'off'; scale: number; wear: Record<string, string>; learn: 'local' | 'off'; idleMinutes: number; router: 'thrifty' | 'balanced' | 'finest' | 'full'; bypassUnlocked: boolean; web: 'open' | 'ask' | 'off'; notify: boolean; utility: string; roots: string[]; light: 'auto' | 'day' | 'night'; proof: boolean; room: string[]; opening: 'stay' | 'brief' | 'off';  made?: import('./made').Made[]; icon?: import('./appicon').IconLook; openProjects: boolean; /** How many games the queues may work on side by side. */ atOnce: number; handin: import('./submit').HandIn; tour: import('./tour').TourState;
}
