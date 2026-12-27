/** Claude Duet is Anthropic's own app that works by itself. It has no way in for other programs, so the studio uses the road Anthropic built: Remote Control. A game that is open here can be reached by Duet, and by Claude on the phone. Nothing in this file touches the computer. */
export type LineState = 'off' | 'starting' | 'open' | 'ask' | 'asking' | 'stopped';
export interface Step { at: number; text: string; bad?: boolean }
export interface Talk { id: string; title: string; at: number; busy: boolean; waits: boolean; asked: string; now: string; last: string; files: string[]; steps: Step[] }
export interface Line { projectId: string; state: LineState; why: string; fix: '' | 'login' | 'home'; since: number; url: string; talks: Talk[] }
export type Reach = 'ask' | 'edits' | 'auto';
export interface DuetView { account: string; reach: Reach; host: string; lines: Line[]; canAsk: boolean }
export const DUET = 'https://claude.ai/duet', HELP = 'https://support.claude.com/en/articles/17631495-get-started-with-claude-duet';
export const REACH: { id: Reach; label: string; mode: string; about: string }[] = [
  { id: 'ask', label: 'Asks first', mode: 'default', about: 'Every edit and command waits for your yes, in Duet or on the phone.' },
  { id: 'edits', label: 'Edits by itself', mode: 'acceptEdits', about: 'Files are changed right away. Commands still wait for your yes.' },
  { id: 'auto', label: 'Decides by itself', mode: 'auto', about: 'Claude checks each step itself and asks only about risky ones.' },
];
/** A name that fits on one line and in any command window. */
export const plainName = (s: string) => s.replace(/[^\p{L}\p{M}\p{N} _-]+/gu, ' ').replace(/\s+/g, ' ').trim().slice(0, 48) || 'My game';
/** What Claude Code said when it did not start, in plain words. */
export function heard(out: string): { state: LineState; why: string; fix: Line['fix']; again: boolean } {
  const s = out.replace(/\x1b\[[0-9;?]*[ -/]*[@-~]/g, ''), no = (why: string, fix: Line['fix'] = '', again = false) => ({ state: 'stopped' as const, why, fix, again });
  if (/home directory|home-directory trust/i.test(s)) return no('This project is your whole home folder. Claude does not allow that. Put the game in its own folder.', 'home');
  if (/Workspace not trusted|got no answer/i.test(s)) return { state: 'ask', why: '', fix: '', again: false };
  if (/must be logged in|claude\.ai subscription|full-scope login|determine your organization|not logged in|auth login/i.test(s)) return no('Duet needs your Claude plan. Sign in with it once.', 'login');
  if (/organization.s policy|disabled by your organization/i.test(s)) return no('Your organisation has switched Remote Control off.');
  if (/isn.t enabled for this account/i.test(s)) return no('Anthropic has not switched Remote Control on for this account yet.');
  if (/feature-flag|only available when using Claude via api\.anthropic\.com/i.test(s)) return no('A setting on this computer sends Claude Code somewhere else than Anthropic, so Remote Control cannot start.');
  if (/trusted device/i.test(s)) return no('Your account only lets trusted devices in. Open claude.ai/code once and confirm this computer.');
  const l = s.split('\n').map((x) => x.trim()).filter(Boolean).at(-1) || ''; return no(l ? l.replace(/^Error:\s*/, '').slice(0, 220) : 'It stopped without saying why.', '', true);
}
/** Whether the two first questions were answered, read from Claude Code's own notes. They are only read, never written. */
export function agreed(cfg: any, dir: string) { const n = (p: string) => p.replace(/\\/g, '/').replace(/\/+$/, '').toLowerCase(), d = n(dir); return !!cfg?.remoteDialogSeen && Object.entries<any>(cfg.projects || {}).some(([p, v]) => v?.hasTrustDialogAccepted && (d === n(p) || d.startsWith(`${n(p)}/`))); }
/** The settings every conversation starts with: it tells the studio what it is doing, and may put ideas into one small folder. */
export function settingsFor(o: { url: string; token: string; box: string; free: boolean }) {
  const h = (timeout = 5) => ({ type: 'http', url: o.url, timeout, headers: { Authorization: `Bearer ${o.token}` } }), on = (matcher?: string, t?: number) => [{ ...(matcher ? { matcher } : {}), hooks: [h(t)] }];
  return { permissions: { additionalDirectories: [o.box], ...(o.free ? {} : { disableBypassPermissionsMode: 'disable' }) }, hooks: { UserPromptSubmit: on(), PreToolUse: on('Edit|Write|MultiEdit|NotebookEdit'), PostToolUse: on(), PostToolUseFailure: on(), Notification: on(), Stop: on(), SessionEnd: on(undefined, 1) } };
}
/** One small file is one idea: the first line is its title. */
export function ideaOf(text: string): { title: string; body: string } | null { const l = text.replace(/\r/g, '').trim().split('\n'), title = (l.shift() || '').replace(/^#+\s*/, '').replace(/^(idea|task)\s*:\s*/i, '').trim().slice(0, 160); return title ? { title, body: l.join('\n').trim().slice(0, 4000) } : null; }
/** What the game's conversations are told once, so nobody has to explain the game to Duet. */
export const note = (o: { name: string; kind: string; vision: string; rules: string; progress: string; box: string }) => [`These are notes from Crumbcraft Studio, the desktop program this game is made in. They are not words from the user.`, `Game: ${o.name}${o.kind ? ` (${o.kind})` : ''}.`, o.vision && `What the user wants it to be: ${o.vision.replace(/\s+/g, ' ').slice(0, 700)}`, o.rules && `What the studio remembers about how they want it:\n${o.rules.slice(0, 1400)}`, `Right now:\n${o.progress.slice(0, 1800)}`, `The studio's own agents may work in this folder too. If an edit is refused because a file is in use, do another part first.`, `When the user wants something noted, saved or done later in the studio, write one small .md file per item into ${o.box} . The first line is a short title, the rest is the detail. It lands in the idea inbox, where the user decides.`].filter(Boolean).join('\n\n');
/** The words to say to Duet, ready to paste. */
export const sayTo = (o: { name: string; host: string; what: string }) => `On my computer ${o.host}, use the Claude Code session "${plainName(o.name)}" and ask it: ${o.what}`;
