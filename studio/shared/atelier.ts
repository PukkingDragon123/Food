/** The art table and the shelf every game shares: what an order is, how it is told to Claude, and how things on the shelf are found again. */
import type { Item } from './library';
export type Make = 'ui' | 'icons' | 'picture' | 'model' | 'texture';
/** What a thing knows about the shelf: whether it lies there, which games have it, and what belongs to it. */
export interface Shelved extends Item { shelf?: string; onShelf?: boolean; games?: { id: string; name: string }[]; inside?: string[]; fresh?: boolean }
export interface Version { n: number; main: string; view: string; files: string[]; scores: Record<string, number> | null; stands: boolean; first: string; missing: string; out: boolean; chosen: boolean; shelf: string; given: string[]; note: string }
export type RunState = 'waiting' | 'held' | 'making' | 'done' | 'failed' | 'stopped';
export interface Run { id: string; projectId: string; dir: string; note: string; from: string; purse: number; state: RunState; why: string; job: string; task: string; conv: string; cost: number; versions: Version[]; created: number; finished: number }
export interface Order { id: string; name: string; text: string; kind: Make; games: string[]; way: 'same' | 'each'; n: number; best: boolean; refs: string[]; purse: number; created: number; runs: Run[] }
export const MAKES: { id: Make; label: string; sub: string; say: string }[] = [
  { id: 'ui', label: 'Interface', sub: 'Frames, buttons, boards', say: 'A shop menu like a wet wooden fish stall, tin price tags, one big buy button' },
  { id: 'icons', label: 'Icons', sub: 'A set that belongs together', say: 'Eight icons for tools: chisel, lantern, rope, key, map, glove, whistle, boot' },
  { id: 'picture', label: 'Picture', sub: 'Thumbnail, poster, game icon', say: 'A thumbnail: a stone giant asleep in the rain, one small lantern in front of it' },
  { id: 'model', label: '3D model', sub: 'Built and textured in Blender', say: 'An old ticket machine, painted iron, worn at the coin slot' },
  { id: 'texture', label: 'Texture', sub: 'Tiles without a seam', say: 'Cobbles worn smooth in the middle of the road, moss in the joints' },
];
export const MOST_VERSIONS = 4, LEAST_EACH = 1;
const clean = (s: string) => s.replace(/\s+/g, ' ').trim();
/** A name short enough for a label, cut between words. */
export const nameOf = (t: string, n = 46) => { const s = clean(t).replace(/^((please|make|build|paint|create|draw|i want|i need|give) )*(me )?(an? |the |some )?/i, '').split(/[.;:\n]|, /)[0] || clean(t); const c = s.length > n ? s.slice(0, n).replace(/\s\S*$/, '') : s; return c ? c[0].toUpperCase() + c.slice(1) : 'Something new'; };
export const slugOf = (t: string) => clean(nameOf(t, 40)).toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40) || 'made';
/** The games an order is really made in. One look for all is made once; the others get it. */
export const madeIn = (o: { way: 'same' | 'each'; games: string[] }) => (o.way === 'each' ? o.games : o.games.slice(0, 1));
export const share = (purse: number, n: number) => Math.floor((purse / Math.max(1, n)) * 100) / 100;

const CRAFT: Record<Make, string> = {
  ui: `Paint it with mcp__studio__paint: the whole screen once at its real size, twice as sharp, from real photographed textures (mcp__studio__find_asset, or what the shared shelf has), so that everything belongs together. Then save every piece on its own as a PNG with a clear background: frames, boards, buttons in rest, pressed and locked, tabs, tags, bars. Text that the engine writes stays out of the pieces. A piece that has to stretch keeps calm edges for nine-slice; write the margins into notes.md. Save the whole screen as preview.png.`,
  icons: `Paint them with mcp__studio__paint as one set: the same light, the same angle, the same material and weight of edge, each with a silhouette that reads at 32 pixels. Every icon is its own PNG with a clear background, at least 512 by 512. No letters, no emoji, no thin outlines. Save all of them side by side as preview.png, once large and once at 32 pixels.`,
  picture: `Compose it, then paint it with mcp__studio__paint at its real size: 1920 by 1080 for a thumbnail or poster, 1024 by 1024 for a game icon, unless other sizes were asked for. One subject, one light, near, middle and far, readable when it is as small as a stamp. Use real renders or pictures of this game where there are any, and real textures. The finished picture is one PNG with a name that says what it shows.`,
  model: `Build it in Blender, through its tools in this session, or with blender --background if only that is there. True proportions and real size in metres, bevelled edges that catch the light, no stretched or flipped faces, clean UVs, real materials with their own colour, roughness and normal maps, wear where hands and weather go. As few triangles as it can have without looking cheap; say how many. Origin on the floor in the middle, textures packed, saved as one .glb. Keep the .blend in src. Render it from a three-quarter view in good light, look at the render closely and repair what is wrong. That render is preview.png.`,
  texture: `Make it tile without a seam in both directions: start from real photographed material (mcp__studio__find_asset), or build it in Blender and bake it. Colour, normal (OpenGL) and roughness as separate PNG files of the same size, 2048 by 2048, named with _color, _normal and _roughness at the end. Lay it four by four next to itself, look for repeats and seams, and repair them. Save a picture of it on a ball and on a floor in good light as preview.png.`,
};
export interface Told { order: Order; run: Run; here: { name: string; vision: string }; others: string[]; style: string[]; refs: { id: string; title: string; notes: string }[] }
/** What he is told. The craft is named, because "make it look good" has never helped anybody. */
export function makeText(t: Told) {
  const { order: o, run: r } = t, many = o.n > 1 && !r.note, dir = r.dir, where = many ? Array.from({ length: o.n }, (_, i) => `${dir}/version-${i + 1}`) : [dir], m = MAKES.find((x) => x.id === o.kind)!;
  return [`Art for ${t.here.name}. ${m.label}. In the owner's words:\n"${o.text}"`,
    r.note && `It was made before; that try lies in ${r.from}. Look at it first. The owner says about it: "${r.note}"\nChange that and keep what was good. Leave the earlier folder as it is.`,
    o.way === 'same' && t.others.length ? `The same pieces also go to ${t.others.join(', ')}. Find one look that can live in all of these games, without names or signs that belong to one of them.` : t.others.length ? `Other games get a version of their own, so this one may belong to ${t.here.name} completely.` : '',
    t.here.vision && `What the game is: ${clean(t.here.vision).slice(0, 700)}`,
    t.style.length ? `Its art style on record. Match it:\n${t.style.map((s) => `- ${clean(s).slice(0, 240)}`).join('\n')}` : 'Nothing is on record about its art style. Look at the pictures and models the game already has, and match those.',
    `In this order
1. ${t.refs.length ? `The owner chose these from the wall. Open each one with mcp__studio__references: ${t.refs.map((x) => `"${x.title}" (look: ${x.id})${x.notes ? `, because: ${clean(x.notes).slice(0, 140)}` : ''}`).join('; ')}. Take how they are made, not what they show. Then see` : 'See'} how the best released games do this with mcp__studio__study_looks.
2. Search mcp__studio__shared_library for materials and pieces that fit. Build on them; do not hand over an old piece as a new one.
3. ${CRAFT[o.kind]}
4. Have it judged with mcp__studio__art_review from ${o.kind === 'picture' ? 'the finished picture' : 'preview.png'}${t.refs.length ? ', beside the chosen references' : ', beside the best picture you studied'}. Rework it until every score is 7 or more. It can be judged four times in all${many ? `, so judge each of the ${o.n} versions once and give the rest to the one that needs it` : ''}.`,
    many ? `Make ${o.n} versions. Each is a different idea, not a different colour, and each is complete in a folder of its own: ${where.join(', ')}.` : `Everything goes into ${dir}.`,
    `Only finished files lie there, and their names say what they are: ${o.kind === 'model' ? 'ticket-machine.glb, not model1.glb' : 'buy-button-pressed.png, not final2.png'}. Sources (.html, .blend, drafts, other people's textures) go into ${dir}/src. Anything by somebody else needs a license that allows use in games and a line in ${dir}/CREDITS.md. Do not change the game itself and do not build it in; the owner decides where it goes.`,
    `If something cannot be made as it should be, because a tool is missing or it does not get good enough, leave it out and write the plain reason into missing.txt in that folder. No poor substitute, no placeholder.`,
  ].filter(Boolean).join('\n\n');
}
/** Which version a judgement was about: the folder of its pictures says so. */
export const aboutVersion = (pictures: string[], dirs: string[]) => { const f = pictures.map((p) => p.replace(/\\/g, '/')); return dirs.findIndex((d) => f.some((p) => p.startsWith(`${d.replace(/\\/g, '/')}/`))); };
/** Things that hold every word come first, then those that hold some, and the shelf before the games. */
export function rank<T extends Shelved>(l: T[], q: string, n = 24): T[] { const w = q.toLowerCase().split(/[^\p{L}\p{N}]+/u).filter((x) => x.length > 1).map((x) => x.replace(/(ies|es|s)$/, '')); if (!w.length) return l.slice(0, n); const sc = (i: T) => { const t = `${i.name} ${i.tags.join(' ')} ${i.path}`.toLowerCase(), name = i.name.toLowerCase(); return w.reduce((a, x) => a + (name.includes(x) ? 3 : t.includes(x) ? 2 : 0), 0) / w.length + (w.every((x) => t.includes(x)) ? 2 : 0) + (i.onShelf ? .6 : 0); }; return l.map((i) => ({ i, s: sc(i) })).filter((x) => x.s >= 1).sort((a, b) => b.s - a.s || b.i.mtime - a.i.mtime).slice(0, n).map((x) => x.i); }
/** One colour map, one normal map, one roughness map: three files, one material. */
export const MAPS = /[_\- .](diff(use)?|albedo|(base)?col(ou?r)?|nor(mal)?([_-]?(gl|dx|ogl))?|rough(ness)?|metal(lic|ness)?|ao|ambient[_-]?occlusion|disp(lacement)?|height|arm|emissi(ve|on)|opacity)([_-]?\d+k)?$/i, COLOUR = /[_\- .](diff(use)?|albedo|(base)?col(ou?r)?)([_-]?\d+k)?$/i;
