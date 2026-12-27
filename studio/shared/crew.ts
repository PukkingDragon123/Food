import type { Tier } from './types';
/** Baby Clawds: small copies of Claude, each with one job. Every one of them is a real sub-agent of a real session. */
export type Busy = 'read' | 'search' | 'write' | 'run' | 'think' | 'wait' | 'done' | 'stopped' | 'sleep';
export type Hands = 'look' | 'find' | 'test' | 'make'; export type Brain = 'same' | Tier;
export interface Baby { id: string; slug: string; name: string; color: number; job: string; about: string; prompt: string; brain: Brain; effort: 'auto' | 'low' | 'medium' | 'high' | 'xhigh'; hands: Hands; projectId: string; awake: boolean; rank: number; xp: number; works: number; good: number; bad: number; cost: number; tokens: number; ms: number; lessons: string[]; knows: string; source: string; created: number; updated: number }
/** One piece of work, from being sent off to reporting back. */
export interface Shift { id: string; task?: string; baby: string; name: string; color: number; rank: number; job: string; doing: Busy; label: string; state: 'working' | 'done' | 'stopped' | 'error'; since: number; end?: number; steps: number; tokens: number; cost: number; model: string; convId: string; projectId: string; out?: string; files: string[]; away?: boolean; verdict?: '' | 'good' | 'bad' }
/** An old sub-agent found on this computer, or a written one in a project's .claude folder. Only ever read. */
export interface Guest { key: string; name: string; about: string; prompt: string; report?: string; model?: string; steps?: number; tools: string[]; at: number; from: string; kind: 'file' | 'session'; taken?: boolean }
export const RANK = ['', 'New', 'Helper', 'Trusted', 'Expert', 'Master'], NEED = [0, 6, 18, 40, 80], TURNS: Record<Hands, number> = { look: 24, find: 30, test: 40, make: 60 };
export const HANDS: Record<Hands, { label: string; about: string }> = { look: { label: 'Only looks', about: 'Reads files, changes nothing. The cheapest.' }, find: { label: 'Finds things', about: 'Reads, searches the web and the free libraries, brings assets in.' }, test: { label: 'Tests', about: 'Runs commands, tools and the game. Does not edit files.' }, make: { label: 'Builds', about: 'Everything Claude may do in this project.' } };
export const promotable = (b: Baby) => b.rank < 5 && b.xp >= NEED[b.rank];
