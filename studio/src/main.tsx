import { Component, useEffect, useMemo, type ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import './style.css';
import { S, heard, boot, call, drop, enter, flip, go, host, listen, newConv, openProject, project, set, setSettings, toast, use, type Room } from './store';
import { Shop, addFolder } from './rooms/shop';
import { Bench } from './rooms/bench';
import { BoardRoom } from './rooms/board';
import { RefRoom } from './rooms/refs';
import { MemoryRoom } from './rooms/memory';
import { BookRoom } from './rooms/book';
import { ToolsRoom } from './rooms/tools';
import { SpendRoom } from './rooms/spending';
import { SettingsRoom } from './rooms/settings';
import { Dialogs, Palette, ROOMS } from './ui/dialogs';
import { Ink, Menu, Quiet, Tag, cx, plural, ui, usd } from './ui/kit';
import { sound, soundInit } from './ui/sound';

const BUSY = ['starting', 'running', 'waiting', 'paused'];
const stopOne = () => { const all = Object.values(S.convs).flat(), c = all.find((x) => x.id === S.open[S.room === 'muse' ? 'creative' : 'dev'] && BUSY.includes(x.status)) || all.find((x) => BUSY.includes(x.status)); if (!c) return; sound('stop'); go(() => call('conv.stop', { id: c.id })); };
const acts = () => [
  { id: 'new', label: 'New work', sub: 'On the workbench', icon: 'plus', off: !S.pid, go: () => go(() => newConv('dev')) },
  { id: 'muse', label: 'New brainstorm', icon: 'bulb', off: !S.pid, go: () => go(() => newConv('creative')) },
  { id: 'idea', label: 'Jot down an idea', icon: 'edit', off: !S.pid, go: () => set({ dialog: { kind: 'idea' } }) },
  { id: 'task', label: 'New task', icon: 'flag', off: !S.pid, go: () => set({ dialog: { kind: 'task', task: null } }) },
  { id: 'template', label: 'Use a saved starting point', icon: 'copy', off: !S.pid, go: () => { if (S.room !== 'bench') enter('bench'); set({ dialog: { kind: 'template', role: S.open.dev ? 'dev' : undefined } }); } },
  { id: 'stop', label: 'Stop the work', icon: 'stop', off: !Object.values(S.convs).flat().some((c) => BUSY.includes(c.status)), go: stopOne },
  { id: 'cp', label: 'Make a checkpoint now', icon: 'flag', off: !S.pid, go: () => go(async () => { await call('checkpoint.make', { id: S.pid }); toast('good', 'Checkpoint made.'); }) },
  { id: 'page', label: 'Photograph a web page', sub: 'As a reference', icon: 'globe', go: () => set({ dialog: { kind: 'page' } }) },
  { id: 'rescue', label: 'Carry on work from another Claude window', sub: 'What ran out of usage or was left half-way', icon: 'play', go: () => set({ dialog: { kind: 'rescue' } }) },
  { id: 'account', label: 'Add an account or key', icon: 'plus', go: () => set({ dialog: { kind: 'account' } }) },
  { id: 'add', label: 'Add a project folder', icon: 'folder', go: addFolder },
  { id: 'found', label: 'Look for projects on this computer', icon: 'search', go: () => set({ dialog: { kind: 'found' } }) },
  { id: 'split', label: S.split ? 'One sheet at a time' : 'Workbench and brainstorm side by side', icon: 'split', off: !S.pid, go: () => { if (!['bench', 'muse'].includes(S.room)) enter('bench'); flip('split'); } },
  { id: 'dress', label: "Open Daifuku's wardrobe", icon: 'eye', go: () => { enter('settings'); set({ found: 'raccoon' }); } },
  { id: 'keys', label: 'Shortcuts', icon: 'why', go: () => set({ dialog: { kind: 'keys' } }) },
  ...ROOMS.map((r) => ({ id: `r:${r.id}`, label: r.label, sub: r.about, icon: r.icon, go: () => enter(r.id as Room) })),
];

function Bar() {
  const p = use((s) => project(s)), ps = use((s) => s.projects), today = use((s) => s.today), daily = use((s) => s.settings.limits.daily), warn = use((s) => s.settings.limits.warnAt), room = use((s) => s.room), mac = use((s) => s.platform) === 'darwin', near = daily > 0 && today / daily >= warn;
  return <header className={cx('bar', mac && 'mac')}><button type="button" className="logo" title="To the shop" onClick={() => { sound('page'); enter('shop'); }}><img src="/assets/logo.webp" alt="Home" /></button>
    {p && room !== 'shop' && <Menu className="where" width={280} value={p.id} title="Change project" options={ps.filter((x) => !x.archived).slice(0, 14).map((x) => ({ id: x.id, label: x.name, sub: x.running ? 'Working' : undefined }))} onPick={(k) => openProject(k, S.room)}>{p.name}<Ink n="down" s={11} /></Menu>}
    <button type="button" className="finder" onClick={() => { sound('tap'); set({ palette: true }); }}><Ink n="search" s={14} /><span>Find anything</span><kbd>Ctrl K</kbd></button>
    <button type="button" className={cx('coinbox', near && 'near')} title={`Spent today${daily ? ` of your ${usd(daily)} limit` : ''}`} onClick={() => { sound('pick'); enter('spending'); }}><img src={ui('coin')} alt="" /><b>{usd(today)}</b>{daily > 0 && <small>of {usd(daily)}</small>}</button></header>;
}
function Nav() {
  const room = use((s) => s.room), asks = use((s) => s.asks), pid = use((s) => s.pid), lives = use((s) => s.lives), ideas = use((s) => (s.ideas[s.pid] || []).filter((i) => i.status === 'inbox').length), rev = use((s) => (s.tasks[s.pid]?.tasks || []).filter((t) => t.status === 'review' || t.status === 'failed').length);
  const busy = (r: string) => Object.values(lives).some((l) => l.role === r && !['idle', 'finished', 'stopped', 'error'].includes(l.doing)), waits = (r: string) => asks.filter((a) => lives[a.convId]?.role === r).length, badge: Record<string, number> = { bench: waits('dev'), muse: waits('creative'), board: ideas + rev };
  return <nav className="plank" aria-label="Rooms"><i className="rod" />{ROOMS.map((r, i) => <button type="button" key={r.id} className={cx('station', room === r.id && 'on', (r.id === 'bench' && busy('dev') || r.id === 'muse' && busy('creative')) && 'busy')} aria-current={room === r.id} title={`${r.about}${i < 9 ? ` (Ctrl+${i + 1})` : ''}`} disabled={!pid && ['bench', 'muse', 'board', 'book'].includes(r.id)} onClick={() => { sound('page'); enter(r.id); }}><span className="chip"><img src={ui(r.icon)} alt="" />{badge[r.id] > 0 && <i className="sealmark">{badge[r.id]}</i>}</span><b>{r.label}</b></button>)}</nav>;
}
const Toasts = () => { const l = use((s) => s.toasts); return <div className="toasts" role="status">{l.map((t) => <div key={t.id} className={cx('toast', t.tone)}><Ink n={t.tone === 'bad' ? 'close' : t.tone === 'warn' ? 'flag' : 'check'} s={15} w={3} /><p>{t.text}</p>{t.act && <Quiet onClick={() => { t.act!.go(); drop(t.id); }}>{t.act.label}</Quiet>}<button type="button" className="x" title="Dismiss" onClick={() => drop(t.id)}><Ink n="close" s={10} /></button></div>)}</div>; };
/** A room that breaks says so and can be opened again; the rest of the studio goes on. */
class Safe extends Component<{ children: ReactNode; k: string }, { e: Error | null; k: string }> { state = { e: null as Error | null, k: this.props.k }; static getDerivedStateFromError(e: Error) { return { e }; } static getDerivedStateFromProps(p: any, s: any) { return p.k !== s.k ? { e: null, k: p.k } : null; } render() { return this.state.e ? <div className="room"><div className="blank"><img src={ui('i_d_bucket')} alt="" /><h2>Something fell over in this room</h2><p>{this.state.e.message}</p><Tag icon="refresh" onClick={() => this.setState({ e: null })}>Set it up again</Tag></div></div> : this.props.children; } }

function App() {
  const ready = use((s) => s.ready), room = use((s) => s.room), pal = use((s) => s.palette), eng = use((s) => s.engine), w = use((s) => s.words), setup = use((s) => s.settings?.setup), pid = use((s) => s.pid);
  useEffect(() => { const off = listen(); boot().then(() => { if (S.settings.setup) call('discover').catch(() => {}); }, (e) => { set({ engine: { up: false, detail: e.message } }); });
    let tight = false, folded = false; const fit = () => { const t = innerWidth < 1200; if (t === tight) return; tight = t; if (t && S.side) { folded = true; set({ side: false }); } else if (!t && folded) { folded = false; set({ side: true }); } }; fit(); addEventListener('resize', fit);   // a small window gives the room to the conversation
    const first = () => soundInit(); addEventListener('pointerdown', first, { once: true }); addEventListener('keydown', first, { once: true });
    const h = (ev: string, p: any) => { if (ev === 'ask') sound('ask'); if (ev === 'notify') { if (p.done) sound(p.title === 'Work stopped' ? 'bad' : 'done'); const seen = p.convId && (S.room === 'bench' || S.split ? S.open.dev === p.convId : S.room === 'muse' && S.open.creative === p.convId); if (!p.done && !p.ask && p.text && !seen) toast('info', `${p.title}. ${p.text}`); } if (ev === 'memories' && p?.heard?.length) toast('good', `Noted: ${p.heard[0].slice(0, 90)}`, { label: 'Memory', go: () => enter('memory') }); }; heard.add(h);
    const k = (e: KeyboardEvent) => { if (!S.ready) return; const c = e.ctrlKey || e.metaKey, typing = !!(e.target as HTMLElement).closest('input,textarea'), key = e.key.toLowerCase(), act = (f: () => void) => { e.preventDefault(); f(); }; if (c && key === 'k') return act(() => set((s) => ({ palette: !s.palette }))); if (!S.settings.setup) return; if (c && /^[1-9]$/.test(key)) { const r = ROOMS[+key - 1]; if (S.pid || !['bench', 'muse', 'board', 'book'].includes(r.id)) act(() => enter(r.id)); return; } if (c && e.shiftKey && key === 'i' && S.pid) return act(() => set({ dialog: { kind: 'idea' } })); if (c && key === 'n' && S.pid) return act(() => go(() => newConv(S.room === 'muse' ? 'creative' : 'dev'))); if (c && key === '.') return act(stopOne); if (c && key === 'b') return act(() => flip('side')); if (c && key === 'j') return act(() => flip('live')); if (c && key === '\\') return act(() => flip('split')); if (key === '?' && !typing) return act(() => set({ dialog: { kind: 'keys' } })); if (key === 'escape' && S.file && !S.dialog && !typing) act(() => set({ file: null })); }; addEventListener('keydown', k); addEventListener('dragover', (e) => e.preventDefault()); addEventListener('drop', (e) => e.preventDefault());
    return () => { off(); heard.delete(h); removeEventListener('keydown', k); }; }, []);
  const list = useMemo(() => (pal ? acts() : []), [pal]);
  if (!ready) return eng.up ? null : <div className="broken"><div className="blank"><img src={ui('i_d_bucket')} alt="" /><h2>The engine did not start</h2><p>{eng.detail || 'It stopped before it could answer.'}</p><Tag icon="refresh" onClick={() => location.reload()}>Try again</Tag></div></div>;
  return <div className={cx('app', !setup && 'first')}><Bar />{setup && <Nav />}<div className="stage" key={['bench', 'muse'].includes(room) ? 'bench' : room}><Safe k={room + pid}>{!setup || room === 'shop' ? <Shop /> : room === 'bench' ? <Bench key="dev" role="dev" /> : room === 'muse' ? <Bench key="creative" role="creative" /> : room === 'board' ? <BoardRoom key={pid} /> : room === 'refs' ? <RefRoom /> : room === 'memory' ? <MemoryRoom /> : room === 'book' ? <BookRoom key={pid} /> : room === 'tools' ? <ToolsRoom /> : room === 'spending' ? <SpendRoom /> : <SettingsRoom />}</Safe></div>
    {!eng.up && <div className="enginedown"><i className="ring" /><span>{eng.again ? 'The engine stopped and is starting again. Nothing is lost.' : 'The engine keeps stopping.'}</span>{!eng.again && <><Tag onClick={() => host('restart')}>Start it</Tag>{eng.detail && <details><summary>What it said</summary><pre>{eng.detail}</pre></details>}</>}</div>}
    <Toasts /><Dialogs />{pal && <Palette acts={list} />}{w && <img key={w.id} className="cheer" src={ui(`w_${w.key}`)} alt="" />}</div>;
}
createRoot(document.getElementById('root')!).render(<App />);
