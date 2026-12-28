import type { Tier } from './types'; import type { Rhythm } from './when';
/** Repeated tasks: what they may do, what they may cost, and the ready-made ones. */
export interface May { files: boolean; web: boolean; /** Commands and other connected tools, each checked by Claude Code's automatic mode. */ run?: boolean }
export type Result = 'board' | 'report' | 'post';
/** One suggestion that waits for a click: nothing in the inbox is touched before that. */
export interface Move { act: 'merge' | 'later' | 'drop'; ids: string[]; title: string; body: string; why: string; was?: string[]; done?: boolean }
export interface Routine {
  id: string; name: string; recipe: string; text: string; projectId: string; rhythm: Rhythm; account: string; tier: Tier | 'auto'; capRun: number; capMonth: number; may: May; result: Result; channel: string; folder: string; /** When the posts it writes should go out, like 18:00. */ postAt?: string;
  on: boolean; from: number; nextAt: number; rest: string; missed: { n: number; since: number; why: string } | null; fails: number; empties: number; off: string; created: number; updated: number;
}
export type RunState = 'running' | 'done' | 'empty' | 'failed' | 'stopped' | 'skipped';
export interface Run { id: string; routineId: string; projectId: string; at: number; ended: number; state: RunState; by: 'clock' | 'you' | 'open' | 'accept' | 'film'; why: string; text: string; cost: number; convId: string; taskId: string; posts: string[]; moves: Move[]; files: string[]; seen: boolean }
export interface Quote { low: number; high: number; runs: number; month: number; monthLow: number; free: boolean; plan: boolean; model: string; text: string; stop: string }
/** free: the studio does it alone. ask: one request with facts gathered here. work: a conversation that can use tools. */
export interface Recipe { id: string; name: string; icon: string; how: 'free' | 'ask' | 'work'; about: string; gives: string; rhythm: Rhythm; tier: Tier; capRun: number; capMonth: number; result: Result; needs: boolean; channel?: string }
export const RECIPES: Recipe[] = [
  { id: 'daily', name: 'A post for every day', icon: 'calendar', how: 'ask', about: 'Once a week he writes the days ahead in one go: what you finished, a picture nobody has seen, a film, a question to your players. One request for the whole week. He never makes up news, so a quiet week has fewer posts.', gives: 'Up to seven posts in the calendar', rhythm: { kind: 'weekly', at: '17:20', days: [0] }, tier: 'standard', capRun: 0.15, capMonth: 0.75, result: 'post', needs: true, channel: 'all' },
  { id: 'filmpost', name: 'Tell people about every film', icon: 'film', how: 'ask', about: 'When you save a film in the video editor, he writes the words for it and puts it on your channels, film and all.', gives: 'One post for each film', rhythm: { kind: 'film' }, tier: 'light', capRun: 0.05, capMonth: 0.5, result: 'post', needs: true, channel: 'all' },
  { id: 'marks', name: 'Check the game for errors and unfinished marks', icon: 'search', how: 'free', about: 'Reads the project for new TODO marks, stand-in files and errors that keep coming back, and tells you only what is new since the last look.', gives: 'A short report', rhythm: { kind: 'daily', at: '09:10' }, tier: 'light', capRun: 0, capMonth: 0, result: 'report', needs: true },
  { id: 'listings', name: 'Check my listings', icon: 'sell', how: 'free', about: 'Goes over every listing on the money desk: missing pictures, files that moved, texts that are too long, and live pages that no longer open.', gives: 'A short report', rhythm: { kind: 'weekly', at: '10:20', days: [1] }, tier: 'light', capRun: 0, capMonth: 0, result: 'report', needs: false },
  { id: 'backup', name: 'Back up the studio', icon: 'chest', how: 'free', about: 'Puts a dated copy of everything the studio knows in a folder you choose and keeps the last seven. If you choose a project, that project gets a checkpoint too.', gives: 'A copy on disk', rhythm: { kind: 'daily', at: '21:30' }, tier: 'light', capRun: 0, capMonth: 0, result: 'report', needs: false },
  { id: 'tidy', name: 'Tidy the idea inbox', icon: 'board', how: 'ask', about: 'Finds ideas that say the same thing or are already built, and suggests what to join, keep for later or let go. You press the button for each one.', gives: 'Suggestions to accept', rhythm: { kind: 'weekly', at: '10:40', days: [0] }, tier: 'light', capRun: 0.05, capMonth: 0.25, result: 'report', needs: true },
  { id: 'notes', name: "Draft this week's update notes", icon: 'text', how: 'ask', about: 'Turns the tasks you accepted this week into a 60 letter update note for Roblox and a longer one for Discord. A week with nothing finished costs nothing.', gives: 'Two drafts on the money desk', rhythm: { kind: 'weekly', at: '16:20', days: [5] }, tier: 'standard', capRun: 0.15, capMonth: 0.75, result: 'post', needs: true, channel: 'discord' },
  { id: 'shorts', name: 'Three Shorts ideas from finished work', icon: 'film', how: 'ask', about: 'Looks at what was finished lately and drafts three short films: the odd result first, what to show, and the words.', gives: 'Three drafts on the money desk', rhythm: { kind: 'weekly', at: '11:10', days: [1] }, tier: 'standard', capRun: 0.15, capMonth: 0.75, result: 'post', needs: true, channel: 'shorts' },
];
export const recipe = (k: string) => RECIPES.find((r) => r.id === k);
export const howOf = (r: { recipe: string }) => recipe(r.recipe)?.how || 'work';
export const LIMITS = { fails: 2, empties: 2, grace: 10 * 60e3, capRun: 5, name: 80 };
