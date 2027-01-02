import { openNight, useMorning } from './ui/night'; import { finish, say } from './ui/ink'; import { laid } from './ui/curtain'; import { press } from './film/pressed'; import { Component, useEffect, useMemo, type ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import './style.css';
import './look.css';
import './place.css';
import './skin.css'; import './crew.css';
import { quickChat, S, heard, boot, call, drop, enter, flip, go, host, listen, newConv, openProject, project, set, setSettings, toast, use, type Room } from './store';
import { Setup } from './rooms/shop';
import { Home, addFolder } from './rooms/home';
import { Market, RankUp } from './rooms/market';
import { AssetRoom } from './rooms/assets'; import { LibraryRoom } from './rooms/library'; import { FilesRoom } from './rooms/inspect'; import { SkillsRoom } from './rooms/skills';
import { CreateRoom } from './rooms/create'; import { StageRoom } from './rooms/stage'; import { chooseFilms } from './desk/postit';
import { PlaybookRoom } from './rooms/playbook';
import { SellRoom } from './rooms/sell'; import { DeskRoom } from './rooms/desk';
import { Bench } from './rooms/bench';
import { BoardRoom } from './rooms/board'; import { FloorRoom } from './rooms/floor'; import { handIn } from './ui/submit';
import { MakerRoom } from './rooms/maker';
import { RefRoom } from './rooms/refs';
import { MemoryRoom } from './rooms/memory';
import { BookRoom } from './rooms/book';
import { ToolsRoom } from './rooms/tools'; import { DuetRoom } from './rooms/duet'; import { CrewRoom } from './rooms/crew';
import { SpendRoom } from './rooms/spending';
import { SettingsRoom } from './rooms/settings';
import { Dialogs, Palette } from './ui/dialogs';
import { Bar, Rail, ROOMS, Strip, needsProject } from './ui/nav';
import { Pose } from './ui/him'; import { Opening } from './ui/opening';
import { Place, placeOf } from './ui/place';
import { Ink, Quiet, Tag, cx, ui } from './ui/kit';
import { sound, soundInit } from './ui/sound'; import { Tour, openBook } from './ui/tour';

const BUSY = ['starting', 'running', 'waiting', 'paused'];
const stopOne = () => { const all = Object.values(S.convs).flat(), c = all.find((x) => x.id === S.open[S.room === 'muse' ? 'creative' : 'dev'] && BUSY.includes(x.status)) || all.find((x) => BUSY.includes(x.status)); if (!c) return; sound('stop'); go(() => call('conv.stop', { id: c.id })); };
const acts = () => [ { id: 'night', label: 'Good night', sub: 'He works while you sleep', icon: 'clock', go: () => openNight() }, { id: 'tour', label: 'Tutorial', sub: 'The first day, with your stamp book', icon: 'flag', go: () => openBook() }, { id: 'door', label: 'Magic door', sub: 'Choose where home is', icon: 'right', go: () => { enter('shop'); set({ dialog: { kind: 'door' } }); } },
  { id: 'job', label: 'Big job', sub: 'One budget for a whole game', icon: 'flag', off: !S.pid, go: () => set({ dialog: { kind: 'job', tasks: true } }) },
  { id: 'new', label: 'New work', sub: 'On the workbench', icon: 'plus', off: !S.pid, go: () => go(() => newConv('dev')) },
  { id: 'quick', label: 'Quick chat', sub: 'Ask anything, without a project', icon: 'bulb', go: () => void quickChat() },
  { id: 'muse', label: 'New brainstorm', icon: 'bulb', off: !S.pid, go: () => go(() => newConv('creative')) },
  { id: 'idea', label: 'Jot down an idea', icon: 'edit', off: !S.pid, go: () => set({ dialog: { kind: 'idea' } }) },
  { id: 'task', label: 'New task', icon: 'flag', off: !S.pid, go: () => set({ dialog: { kind: 'task', task: null } }) },
  { id: 'template', label: 'Use a saved starting point', icon: 'copy', off: !S.pid, go: () => { if (S.room !== 'bench') enter('bench'); set({ dialog: { kind: 'template', role: S.open.dev ? 'dev' : undefined } }); } },
  { id: 'floor', label: 'All games', sub: 'Several at work at the same time', icon: 'grid', go: () => enter('floor') }, { id: 'several', label: 'Start several games', icon: 'play', go: () => set({ dialog: { kind: 'several' } }) }, { id: 'handin', label: 'Hand in this work', sub: 'See what it changed and check it, free', icon: 'check', off: !S.open.dev, go: () => handIn({ convId: S.open.dev }) }, { id: 'bin', label: 'The bin', sub: 'Conversations you deleted', icon: 'trash', go: () => set({ dialog: { kind: 'bin' } }) },
  { id: 'stop', label: 'Stop the work', icon: 'stop', off: !Object.values(S.convs).flat().some((c) => BUSY.includes(c.status)), go: stopOne },
  { id: 'cp', label: 'Make a checkpoint now', icon: 'flag', off: !S.pid, go: () => go(async () => { await call('checkpoint.make', { id: S.pid }); toast('good', 'Checkpoint made.'); }) },
  { id: 'page', label: 'Photograph a web page', sub: 'As a reference', icon: 'globe', go: () => set({ dialog: { kind: 'page' } }) },
  { id: 'rescue', label: 'Carry on work from another Claude window', sub: 'What ran out of usage or was left half-way', icon: 'play', go: () => set({ dialog: { kind: 'rescue' } }) },
  { id: 'account', label: 'Add an account or key', icon: 'plus', go: () => set({ dialog: { kind: 'account' } }) },
  { id: 'add', label: 'Add a project folder', icon: 'folder', go: addFolder },
  { id: 'accounts', label: 'Link social accounts', sub: 'TikTok, Instagram, YouTube and nine more', icon: 'key', go: () => { set({ found: { accounts: true } as any }); enter('stage'); } },
  { id: 'found', label: 'Look for projects on this computer', icon: 'search', go: () => set({ dialog: { kind: 'found' } }) },
  { id: 'split', label: S.split ? 'One sheet at a time' : 'Workbench and brainstorm side by side', icon: 'split', off: !S.pid, go: () => { if (!['bench', 'muse'].includes(S.room)) enter('bench'); flip('split'); } },
  { id: 'post', label: 'Post a film', sub: 'To every place at once', icon: 'send', go: async () => { const f = await chooseFilms(); if (f.length) { set({ found: { post: f } as any }); enter('stage'); } } },
  { id: 'dress', label: "Open Clawd's wardrobe", icon: 'eye', go: () => { enter('market'); set({ found: 'goods' }); } },
  { id: 'goals', label: 'Goals and rank', sub: 'What earns mon', icon: 'flag', go: () => { enter('market'); set({ found: 'goals' }); } },
  { id: 'keys', label: 'Shortcuts', icon: 'why', go: () => set({ dialog: { kind: 'keys' } }) },
  ...ROOMS.map((r) => ({ id: `r:${r.id}`, label: r.label, sub: r.about, icon: `@${r.icon}`, off: r.needs && !S.pid, go: () => enter(r.id as Room) })),
];

/** A new rank is good news, not an interruption: it waits in the corner and work goes on. */
const ranked = (p: { level: number; name: string; mon: number }) => { toast('good', `New rank: ${p.name}. ${p.mon} mon for you.`, { label: 'Look', go: () => set({ dialog: { kind: 'rank', p } }) }); };
const Toasts = () => { const l = use((s) => s.toasts); return <div className="toasts" role="status">{l.map((t) => <div key={t.id} className={cx('toast', t.tone)}><Ink n={t.tone === 'bad' ? 'close' : t.tone === 'warn' ? 'flag' : 'check'} s={15} w={3} /><p>{t.text}</p>{t.act && <Quiet onClick={() => { t.act!.go(); drop(t.id); }}>{t.act.label}</Quiet>}<button type="button" className="x" title="Dismiss" onClick={() => drop(t.id)}><Ink n="close" s={10} /></button></div>)}</div>; };
/** A room that breaks says so and can be opened again; the rest of the studio goes on. */
class Safe extends Component<{ children: ReactNode; k: string }, { e: Error | null; k: string }> { state = { e: null as Error | null, k: this.props.k }; static getDerivedStateFromError(e: Error) { return { e }; } static getDerivedStateFromProps(p: any, s: any) { return p.k !== s.k ? { e: null, k: p.k } : null; } render() { return this.state.e ? <div className="room"><div className="blank"><Pose n="oops" /><h2>Something fell over in this room</h2><p>{this.state.e.message}</p><Tag icon="refresh" onClick={() => this.setState({ e: null })}>Set it up again</Tag></div></div> : this.props.children; } }

/** A picture from the web that does not come (no connection, taken down) is never an empty hole. */
addEventListener('error', (e) => { const i = e.target as HTMLImageElement; if (!(i instanceof HTMLImageElement) || !/\/far\?/.test(i.src) || i.dataset.gone) return; i.dataset.gone = '1'; i.src = `/assets/icons/${/ytimg/.test(decodeURIComponent(i.src)) ? 'film' : 'refs'}.webp`; }, true);
/** Keeps the ink on the screen until there is something behind it. */
async function reveal(ok: boolean) { const p = S.projects.filter((x) => !x.archived).length; if (ok) say(!S.settings.setup ? 'Nice to meet you' : p ? `Laying out ${p === 1 ? 'your game' : `your ${p} games`}` : 'Laying out the flat', .7); await finish(ok && S.settings.setup && S.room === 'shop' ? laid : Promise.resolve(), ok ? 2400 : 0); }
function App() {
  const ready = use((s) => s.ready), room = use((s) => s.room), pal = use((s) => s.palette), eng = use((s) => s.engine), w = use((s) => s.words), setup = use((s) => s.settings?.setup), pid = use((s) => s.pid), dlg = use((s) => s.dialog);
  useEffect(() => { const off = listen(); say('Waking up the engine', .3); boot().then(() => { reveal(true); setTimeout(() => void press(), 9000); if (S.settings.setup) call('discover').catch(() => {}); }, (e) => { set({ engine: { up: false, detail: e.message } }); reveal(false); });
    let tight = false, folded = false; const fit = () => { const t = innerWidth < 1200; if (t === tight) return; tight = t; if (t && S.side) { folded = true; set({ side: false }); } else if (!t && folded) { folded = false; set({ side: true }); } }; fit(); addEventListener('resize', fit);   // a small window gives the room to the conversation
    const first = () => soundInit(); addEventListener('pointerdown', first, { once: true }); addEventListener('keydown', first, { once: true });
    const h = (ev: string, p: any) => { if (ev === 'ask') sound('ask'); if (ev === 'notify') { if (p.done) sound(p.title === 'Work stopped' ? 'bad' : 'done'); const seen = p.convId && (S.room === 'bench' || S.split ? S.open.dev === p.convId : S.room === 'muse' && S.open.creative === p.convId); if (!p.done && !p.ask && p.text && !seen) toast('info', `${p.title}. ${p.text}`); } if (ev === 'stacks' || ev === 'clips') void press(); if (ev === 'rank') { sound('rank'); ranked(p); } if (ev === 'memories' && p?.heard?.length) toast('good', `Noted: ${String(p.heard[0]?.text || p.heard[0]).slice(0, 90)}`, { label: 'Memory', go: () => enter('memory') }); }; heard.add(h);
    const k = (e: KeyboardEvent) => { if (!S.ready) return; const c = e.ctrlKey || e.metaKey, typing = !!(e.target as HTMLElement).closest('input,textarea'), key = e.key.toLowerCase(), act = (f: () => void) => { e.preventDefault(); f(); }; if (c && key === 'k') return act(() => set((s) => ({ palette: !s.palette }))); if (!S.settings.setup) return; if (c && /^[1-9]$/.test(key)) { const r = ROOMS[+key - 1]; if (S.pid || !needsProject(r.id)) act(() => enter(r.id)); return; } if (c && e.shiftKey && key === 'i' && S.pid) return act(() => set({ dialog: { kind: 'idea' } })); if (c && key === 'n' && S.pid) return act(() => go(() => newConv(S.room === 'muse' ? 'creative' : 'dev'))); if (c && key === '.') return act(stopOne); if (c && key === 'b') return act(() => flip('side')); if (c && key === 'j') return act(() => flip('live')); if (c && key === '\\') return act(() => flip('split')); if (key === '?' && !typing) return act(() => set({ dialog: { kind: 'keys' } })); if (key === 'escape' && (S.file || S.page) && !S.dialog && !typing) act(() => set(S.file ? { file: null } : { page: null })); }; addEventListener('keydown', k); addEventListener('dragover', (e) => e.preventDefault()); addEventListener('drop', (e) => e.preventDefault());
    return () => { off(); heard.delete(h); removeEventListener('keydown', k); }; }, []);
  const badge = use((s) => s.settings?.icon), worn = use((s) => s.settings?.wear); useEffect(() => { if (setup && badge) void import('./ui/icon').then((m) => m.wearIcon()); }, [setup, badge, worn]); useEffect(() => { host('icon.now').then((u) => u && set({ logo: u })).catch(() => {}); }, []);
  useMorning(); const list = useMemo(() => (pal ? acts() : []), [pal]), asked = use((s) => !!s.settings?.tour?.asked); useEffect(() => { if (!setup || asked) return; const t = setInterval(() => { if (document.querySelector('.noren, #ink, .homeroom.deco') || S.dialog || S.palette || S.room !== 'shop' || !S.settings.setup) return; clearInterval(t); openBook(); }, 900); return () => clearInterval(t); }, [setup, asked]);
  if (!ready) return eng.up ? null : <div className="broken"><div className="blank"><Pose n="sad" /><h2>The engine did not start</h2><p>{eng.detail || 'It stopped before it could answer.'}</p><Tag icon="refresh" onClick={() => location.reload()}>Try again</Tag></div></div>;
  const bench = ['bench', 'muse'].includes(room), view = !setup ? <Setup /> : room === 'shop' ? <Home /> : room === 'bench' ? <Bench key="dev" role="dev" /> : room === 'muse' ? <Bench key="creative" role="creative" /> : room === 'board' ? <BoardRoom key={pid} /> : room === 'floor' ? <FloorRoom /> : room === 'maker' ? <MakerRoom key={pid} /> : room === 'library' ? <LibraryRoom /> : room === 'files' ? <FilesRoom /> : room === 'skills' ? <SkillsRoom /> : room === 'assets' ? <AssetRoom /> : room === 'create' ? <CreateRoom /> : room === 'stage' ? <StageRoom /> : room === 'playbook' ? <PlaybookRoom /> : room === 'sell' ? <SellRoom /> : room === 'desk' ? <DeskRoom /> : room === 'market' ? <Market /> : room === 'refs' ? <RefRoom /> : room === 'memory' ? <MemoryRoom /> : room === 'book' ? <BookRoom key={pid} /> : room === 'crew' ? <CrewRoom /> : room === 'tools' ? <ToolsRoom /> : room === 'duet' ? <DuetRoom /> : room === 'spending' ? <SpendRoom /> : <SettingsRoom />;
  return <div className={cx('app', !setup && 'first', `in-${room}`, setup && placeOf(room) && 'placed')}><Place setup={!!setup} /><Bar />{setup && <Rail />}<Strip /><div className="stage" key={bench ? 'bench' : room}><Safe k={room + pid}>{view}</Safe></div>{dlg?.kind === 'rank' && <RankUp p={dlg.p} close={() => set({ dialog: null })} />}
    {!eng.up && <div className="enginedown"><i className="ring" /><span>{eng.again ? 'The engine stopped and is starting again. Nothing is lost.' : 'The engine keeps stopping.'}</span>{!eng.again && <><Tag onClick={() => host('restart')}>Start it</Tag>{eng.detail && <details><summary>What it said</summary><pre>{eng.detail}</pre></details>}</>}</div>}
    <Opening /><Toasts /><Dialogs />{setup && <Tour />}{pal && <Palette acts={list} />}{w && <img key={w.id} className="cheer" src={ui(`w_${w.key}`)} alt="" />}</div>;
}
createRoot(document.getElementById('root')!).render(<App />);
