import { hand } from './duet'; import { Checked, handIn } from '../ui/submit'; import type { Stamp as Mark } from '../../shared/floor'; import { offerQuest } from './maker'; import { useMemo, useState, type DragEvent } from 'react';
import { S, call, go, openConv, project, set, toast, use, useLoad } from '../store';
import { Repeated } from '../desk/repeated'; import { JobStrip, bigJob, useJobs } from './job';
import type { Conv, Idea, Task, Tier } from '../../shared/types';
import { Slip, NoProject } from './bench';
import { Md } from '../ui/md';
import { Field, Find, Ink, Menu, Plate, Quiet, Round, Seg, Tag, Toggle, Tray, Word, ago, cx, plural, span, ui, usd, useTick } from '../ui/kit';
import { sound } from '../ui/sound';

const none: any[] = [];
export const TIERS: { id: Tier | 'auto'; label: string; sub: string }[] = [
  { id: 'auto', label: 'Best fit', sub: 'Chosen from what the task asks for' },
  { id: 'light', label: 'Light', sub: 'Small, routine changes' },
  { id: 'standard', label: 'Standard', sub: 'Most building' },
  { id: 'strong', label: 'Strong', sub: 'Architecture and hard bugs' },
  { id: 'finest', label: 'Finest', sub: 'When nothing else will do' },
];
const COLS: { id: string; title: string; of: Task['status'][]; empty: string }[] = [
  { id: 'queue', title: 'To build', of: ['queued'], empty: 'Nothing waits here. Send an idea over, or write a task.' },
  { id: 'work', title: 'On the bench', of: ['running', 'checkpoint'], empty: 'Nothing is being built right now.' },
  { id: 'review', title: 'For you to look at', of: ['review', 'failed'], empty: 'Finished work comes here first, never straight to done.' },
  { id: 'done', title: 'Done', of: ['done'], empty: 'Accepted work is kept here.' },
];

/** One task, on a card from the bakery's order rail. */
function Card({ t, first, mark }: { t: Task; first: boolean; mark?: Mark }) {
  const live = use((s) => (t.convId ? s.lives[t.convId] : undefined)), on = t.status === 'running' || t.status === 'checkpoint';
  useTick(on);
  const open = () => { const c = Object.values(S.convs).flat().find((x) => x.id === t.convId); if (c) openConv(c); };
  const act = (k: string) => {
    if (k === 'edit') set({ dialog: { kind: 'task', task: t } });
    if (k === 'top') go(() => call('task.set', { id: t.id, pos: Math.min(...(S.tasks[t.projectId]?.tasks || []).map((x) => x.pos)) - 1 }));
    if (k === 'hand') handIn({ taskId: t.id }); if (k === 'back') set({ dialog: { kind: 'back', task: t } });
    if (k === 'open') open(); if (k === 'duet') hand(t.projectId, `${t.title}${t.body ? `. ${t.body}` : ''}`);
    if (k === 'accept') { sound('done'); go(() => call('task.accept', { id: t.id })); }
    if (k === 'remove') go(() => call('task.remove', { id: t.id }));
  };
  return <li className={cx('order', t.status)} draggable={t.status === 'queued'} onDragStart={(e) => { e.dataTransfer.setData('text/task', t.id); e.dataTransfer.effectAllowed = 'move'; }}>
    <button type="button" className="ordermain" onClick={() => set({ dialog: { kind: 'task', task: t } })}>
      <b>{t.title}</b>
      {t.status === 'review' || t.status === 'failed' ? <p>{t.result.replace(/[#*`>_]/g, '').slice(0, 220) || 'It ended without a word.'}</p> : t.body && <p>{t.body}</p>}
      <small>
        {t.status === 'checkpoint' ? 'Taken in at the next step' : t.status === 'running' ? <><i className="ring" />{live?.label || 'Working'}{live && `, ${span(Date.now() - t.started)}`}</> : t.status === 'failed' ? <em>Did not finish</em> : t.finished ? ago(t.finished) : ago(t.created)}
        {t.job && t.status === 'queued' && ', part of the big job'}{t.tier !== 'auto' && t.status === 'queued' && `, ${TIERS.find((x) => x.id === t.tier)?.label.toLowerCase()} model`}{t.cost > 0.004 && <b>{usd(t.cost)}</b>}
      </small>
    </button>
    <div className="row">
      {t.status === 'queued' && <Tag icon="play" onClick={() => go(() => call('task.start', { id: t.id }))}>{first ? 'Start' : 'Start now'}</Tag>}
      {(t.status === 'review' || t.status === 'failed') && <>{mark ? <Checked m={mark} onClick={() => handIn({ taskId: t.id })} /> : null}{mark?.state === 'passed' ? <Tag icon="check" onClick={() => act('accept')}>Accept</Tag> : (!mark || mark.state === 'back' || mark.state === 'cut') && <Tag icon="check" onClick={() => handIn({ taskId: t.id })}>Hand it in</Tag>}{t.status === 'review' && <Quiet icon="play" title="Steps to try it yourself. Free, and it earns mon" onClick={() => offerQuest(t.id)}>Playtest</Quiet>}</>}
      {(on || t.status === 'done') && t.convId && <Quiet icon="right" onClick={open}>{on ? 'Watch' : 'Look back'}</Quiet>}
      <Menu className="round" title="More" width={220} onPick={act} options={[{ id: 'edit', label: 'Open', icon: 'eye' }, ...(t.status === 'queued' ? [{ id: 'top', label: 'Move to the front', icon: 'up' }] : []), ...(['review', 'failed'].includes(t.status) ? [{ id: 'hand', label: 'Look it over', sub: 'What it changed, and what the check found', icon: 'search' }, { id: 'back', label: 'Not yet', sub: 'Say what is missing and send it back', icon: 'undo' }, ...(mark?.state === 'passed' ? [] : [{ id: 'accept', label: 'Accept it as it is', icon: 'check' }])] : []), ...(t.convId && !on ? [{ id: 'open', label: 'Its conversation', icon: 'right' }] : []), ...(t.status === 'queued' ? [{ id: 'duet', label: 'Give it to Duet', sub: 'Copies it and opens Claude Duet', icon: 'send' }] : []), { id: 'remove', label: 'Remove', icon: 'trash', bad: true, line: true, off: on ? 'Stop the work first' : undefined }]}><Ink n="more" s={14} /></Menu>
    </div>
  </li>;
}

export function BoardRoom() {
  const [side, setSide] = useState<'tasks' | 'repeated'>('tasks'), sides = <Seg value={side} onChange={setSide} options={[{ id: 'tasks', label: 'Tasks' }, { id: 'repeated', label: 'Repeated' }]} />;
  const p = use((s) => project(s)), box = use((s) => s.tasks[s.pid]), ideas = (use((s) => s.ideas[s.pid]) || none) as Idea[], [see, setSee] = useState<'open' | 'later' | 'gone'>('open'), [t, setT] = useState(''), [over, setOver] = useState(''), [marks] = useLoad<Record<string, Mark>>(() => call('submit.latest', { projectId: S.pid }), [p?.id], ['submits', 'jobs']);
  const [jobs] = useJobs(S.pid), held = useMemo(() => new Set((jobs || []).filter((j) => j.swarm && ['running', 'waiting', 'paused'].includes(j.status)).map((j) => j.id)), [jobs]), tasks = (box?.tasks || none).filter((x: Task) => !x.job || !held.has(x.job)), /* the parts of a swarm are shown where it works */ on = !!box?.on, count = (st: string[]) => tasks.filter((x: Task) => !x.job && st.includes(x.status)).length;
  const shown = ideas.filter((i) => (see === 'open' ? i.status === 'inbox' : see === 'later' ? i.status === 'saved' : ['queued', 'applied', 'dropped'].includes(i.status)));
  if (!p) return <NoProject />;
  const jot = async () => { if (!t.trim()) return; const [title, ...b] = t.trim().split('\n'); if (await go(() => call('idea.add', { projectId: p.id, title, body: b.join('\n').trim() }))) { setT(''); setSee('open'); sound('tape'); } };
  const drop = (e: DragEvent, col: string, before?: Task) => {
    e.preventDefault(); setOver(''); const k = e.dataTransfer.getData('text/task'); if (!k) return;
    if (col === 'work') return void go(() => call('task.start', { id: k }));
    if (col !== 'queue') return; const q = tasks.filter((x: Task) => x.status === 'queued' && x.id !== k) as Task[], i = before ? q.findIndex((x) => x.id === before.id) : q.length, a = q[i - 1]?.pos, b = q[i]?.pos;
    sound('set'); go(() => call('task.set', { id: k, pos: a == null && b == null ? 0 : a == null ? b! - 1 : b == null ? a + 1 : (a + b) / 2 }));
  };
  if (side === 'repeated') return <div className="room boardroom"><header className="roomhead"><h1>Repeated tasks</h1>{sides}<span className="gap" /></header><Repeated /></div>;
  return <div className="room boardroom">
    <header className="roomhead"><h1>{p.name}: the board</h1>{sides}<span className="gap" />
      <span className="queueword">{on ? `Working through ${plural(count(['queued', 'running', 'checkpoint']), 'task')}, one after another` : count(['queued']) ? `${plural(count(['queued']), 'task')} waiting` : ''}</span>
      {on ? <Tag icon="pause" onClick={() => go(() => call('queue.set', { projectId: p.id, on: false }))} title="The task in hand is finished; the next one is not started">Stop after this one</Tag>
        : <Plate small tone="matcha" disabled={!count(['queued'])} why="Nothing is waiting" onClick={() => go(async () => { await call('queue.set', { projectId: p.id, on: true }); toast('good', 'Working through the queue. Your limits still hold.'); })}>Work through it</Plate>}
      <Tag icon="flag" title="One budget for a whole game. It works through every step by itself." onClick={() => bigJob({ tasks: count(['queued']) > 1 })}>Big job</Tag><Tag icon="plus" onClick={() => set({ dialog: { kind: 'task', task: null } })}>New task</Tag>
    </header><JobStrip pid={p.id} />
    <div className="boardcols">
      <section className="ideacol maple"><header><h2>Idea inbox</h2><Seg value={see} onChange={setSee} options={[{ id: 'open', label: 'New', n: ideas.filter((i) => i.status === 'inbox').length }, { id: 'later', label: 'Later' }, { id: 'gone', label: 'Settled' }]} /></header>
        <div className="jot"><Field area rows={2} value={t} onChange={setT} onEnter={jot} placeholder="Jot an idea. First line is its name, Ctrl+Enter keeps it." /><Round icon="plus" title="Keep it" disabled={!t.trim()} onClick={jot} /></div>
        <ul className="slips">{shown.map((i) => (see === 'gone' ? <li key={i.id} className="slip settled"><div className="slipmain"><b>{i.title}</b><small>{i.status === 'dropped' ? 'Let go' : i.status === 'applied' ? 'Built' : 'On the board'}, {ago(i.updated)}</small></div>{i.status === 'dropped' && <Quiet icon="undo" onClick={() => go(() => call('idea.decide', { id: i.id, act: 'inbox' }))}>Bring back</Quiet>}</li> : <Slip key={i.id} i={i} big />))}</ul>
        {!shown.length && <Word>{see === 'open' ? 'Ideas from you and from Claude wait here until you decide.' : see === 'later' ? 'Ideas you save for later rest here.' : 'Decided ideas are listed here.'}</Word>}
      </section>
      {COLS.map((c) => { const list = (tasks as Task[]).filter((x) => c.of.includes(x.status)).sort((a, b) => (c.id === 'queue' ? a.pos - b.pos : (b.finished || b.started || b.created) - (a.finished || a.started || a.created))); return <section key={c.id} className={cx('col', c.id, over === c.id && 'over')} onDragOver={(e) => { if (['queue', 'work'].includes(c.id) && e.dataTransfer.types.includes('text/task')) { e.preventDefault(); setOver(c.id); } }} onDragLeave={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node)) setOver(''); }} onDrop={(e) => drop(e, c.id)}>
        <h2>{c.title}{list.length > 0 && <b>{list.length}</b>}</h2>
        <ul>{list.slice(0, 60).map((x, i) => <div key={x.id} onDrop={(e) => { if (c.id === 'queue') { e.stopPropagation(); drop(e, 'queue', x); } }}><Card t={x} first={!i} mark={marks?.[x.id]} /></div>)}</ul>{!list.length && <Word>{c.empty}</Word>}
      </section>; })}
    </div>
  </div>;
}

export function TaskTray({ task, close }: { task: Task | null; close: () => void }) {
  const pid = use((s) => s.pid), [title, setTitle] = useState(task?.title || ''), [body, setBody] = useState(task?.body || ''), [tier, setTier] = useState<Tier | 'auto'>(task?.tier || 'auto'), still = !task || task.status === 'queued';
  const save = async (start?: boolean) => { const r = await go(() => (task ? call('task.set', { id: task.id, title, body, tier }) : call('task.add', { projectId: pid, title, body, tier }))); if (!r) return; if (start) await go(() => call('task.start', { id: r.id })); close(); };
  return <Tray title={task ? (still ? 'Task' : task.title) : 'New task'} onClose={close} wide={!still} foot={still ? <><Plate disabled={!title.trim()} why="Give it a name first" onClick={() => save()}>{task ? 'Save' : 'Add to the queue'}</Plate><Tag icon="play" disabled={!title.trim()} onClick={() => save(true)}>{task ? 'Save and start' : 'Start it now'}</Tag></> : task!.status === 'review' || task!.status === 'failed' ? <><Plate tone="matcha" onClick={() => { sound('done'); go(() => call('task.accept', { id: task!.id })); close(); }}>Accept it</Plate><Tag icon="undo" onClick={() => set({ dialog: { kind: 'back', task } })}>Not yet</Tag></> : undefined}>
    {still ? <><Field auto label="What should be done" value={title} onChange={setTitle} onEnter={() => save()} max={160} /><Field area rows={7} label="Everything it needs to know" value={body} onChange={setBody} onEnter={() => save()} placeholder="How it should feel, the rules, what finished looks like" /><div className="field"><span>Model</span><Seg value={tier} onChange={setTier} options={TIERS.map((x) => ({ id: x.id, label: x.label, title: x.sub }))} /><small>{TIERS.find((x) => x.id === tier)!.sub}</small></div></> : <div className="taskview">{task!.body && <blockquote>{task!.body}</blockquote>}{task!.result ? <Md text={task!.result} /> : <Word>{task!.status === 'running' ? 'Still being built.' : 'Nothing was written down.'}</Word>}<p className="fine">{task!.finished ? `Finished ${ago(task!.finished)}` : `Started ${ago(task!.started)}`}{task!.cost > 0 && `, ${usd(task!.cost)}`}</p></div>}
  </Tray>;
}
export function BackTray({ task, close }: { task: Task; close: () => void }) { const [n, setN] = useState(''), send = async (start: boolean) => { if (await go(() => call('task.back', { id: task.id, note: n.trim() }))) { if (start) await go(() => call('task.start', { id: task.id })); close(); } }; return <Tray title="What is missing?" sub={task.title} onClose={close} foot={<><Plate disabled={!n.trim()} why="A few words help it get this right" onClick={() => send(true)}>Send it back now</Plate><Tag onClick={() => send(false)}>Put it back in the queue</Tag></>}><Field area auto rows={5} value={n} onChange={setN} onEnter={() => send(true)} placeholder="Say what you see and what you expected" hint="It carries on in the same conversation, so nothing is read twice." /></Tray>; }
export function IdeaTray({ idea, close }: { idea: Idea | null; close: () => void }) {
  const pid = use((s) => s.pid), ps = use((s) => s.projects), [to, setTo] = useState(idea?.projectId || pid), [title, setTitle] = useState(idea?.title || ''), [body, setBody] = useState(idea?.body || ''), [pick, setPick] = useState<string[]>(idea?.refs || []), [refs] = useLoad<any[]>(() => call('refs', { projectId: to }), [to], ['refs']);
  const first = body.trim().split('\n')[0], name = title.trim() || (first.length > 80 ? first.slice(0, 80).replace(/\s+\S*$/, '') : first), rest = !title.trim() && body.trim() === name ? '' : body;
  const save = async () => { if (!name) return; const r = await go(() => (idea ? call('idea.set', { id: idea.id, title: name, body: rest, refs: pick }) : call('idea.add', { projectId: to, title: name, body: rest, refs: pick }))); if (r) { sound('tape'); if (!idea) toast('good', 'In the idea inbox.'); close(); } };
  return <Tray title={idea ? 'Idea' : 'A quick idea'} onClose={close} foot={<><Plate disabled={!name} why="Give it a few words first" onClick={save}>{idea ? 'Save' : 'Keep it'}</Plate>{!idea && ps.length > 1 && <Menu className="tag" value={to} width={260} options={ps.map((p) => ({ id: p.id, label: p.name }))} onPick={setTo}><span>For {ps.find((p) => p.id === to)?.name}</span><Ink n="down" s={11} /></Menu>}</>}>
    <Field auto label="The idea" value={title} onChange={setTitle} onEnter={save} max={160} /><Field area rows={5} label="More about it" value={body} onChange={setBody} onEnter={save} />
    {refs && refs.some((r) => r.kind === 'image') && <div className="field"><span>Pictures that go with it</span><div className="pickrow">{refs.filter((r) => r.kind === 'image').slice(0, 24).map((r) => <button type="button" key={r.id} title={r.title} aria-pressed={pick.includes(r.id)} className={cx(pick.includes(r.id) && 'on')} onClick={() => { sound('tap'); setPick((l) => (l.includes(r.id) ? l.filter((x) => x !== r.id) : [...l, r.id])); }}><img src={`/file?p=${encodeURIComponent(r.thumb || r.file)}`} alt={r.title} /></button>)}</div></div>}
  </Tray>;
}
