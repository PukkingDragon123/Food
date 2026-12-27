/** The free libraries the studio can take from: what each holds, and the few addresses their pictures and sounds come from. */
export type Lib = 'polyhaven' | 'ambientcg' | 'freesound' | 'openverse' | 'wikimedia' | 'usc' | 'archive'; export type Want = 'model' | 'texture' | 'sky' | 'picture' | 'sound' | 'music';
export const WANTS: Want[] = ['model', 'texture', 'sky', 'picture', 'sound', 'music'];
export const LIBS: Record<Lib, { name: string; site: string }> = { polyhaven: { name: 'Poly Haven', site: 'https://polyhaven.com' }, ambientcg: { name: 'ambientCG', site: 'https://ambientcg.com' }, freesound: { name: 'Freesound', site: 'https://freesound.org' }, openverse: { name: 'Openverse', site: 'https://openverse.org' }, wikimedia: { name: 'Wikimedia Commons', site: 'https://commons.wikimedia.org' }, usc: { name: 'USC film sounds', site: 'https://archive.org/details/usc-sound-effect-archive' }, archive: { name: 'Internet Archive', site: 'https://archive.org/details/netlabels' } };
export interface Free { id: string; kind: Want; from: Lib; name: string; author: string; license: string; url: string; thumb: string; big: string; have: boolean; tags: string[]; tris?: number; secs?: number; w?: number; h?: number; size?: number; play?: string; ext?: string; }
/** What can be chosen about one of them before it is taken. */
export interface Part { id: string; label: string; on: boolean; hint?: string }
export interface Pick1 extends Free { parts: Part[]; sizes: { id: string; size: number }[]; first: string }
export interface Found1 { rows: Free[]; next: number; notes: string[] }
export interface Look { kind: Want; q?: string; page?: number; cc0?: boolean; style?: '' | 'photo' | 'drawing'; min?: number; max?: number; /** For a video: nothing whose license would reach over to the whole film. */ film?: boolean; /** Asks the library that counts its questions too. */ wide?: boolean }
export interface Taken { file: string; files: string[]; path: string; name: string; credit: { title: string; author: string; license: string; url: string }; parts: string[]; again?: boolean }
export const MAPS: Record<string, string> = { color: 'Color', normal: 'Normal', roughness: 'Roughness', metalness: 'Metalness', height: 'Height', ao: 'Shade' };
/** The window shows small pictures and plays samples from these places and no others. Each line is one host, down to the folder where it can be. */
export const FAR = [
  /^https:\/\/media\.sketchfab\.com\//, /^https:\/\/i\.ytimg\.com\//, /^https:\/\/cdn\.polyhaven\.com\/asset_img\//, /^https:\/\/acg-media\.struffelproductions\.com\/file\/ambientCG-Web\/media\/(thumbnail|surface-preview)\//,
  /^https:\/\/api\.openverse\.org\/v1\/(images|audio)\/[\da-f-]{36}\/thumb\/$/, /^https:\/\/upload\.wikimedia\.org\/wikipedia\/commons\//,
  /^https:\/\/cdn\.freesound\.org\/(previews|displays)\//, /^https:\/\/[a-z\d-]+\.storage\.jamendo\.com\//, /^https:\/\/mp3d\.jamendo\.com\/download\/track\/\d+\//,
  /^https:\/\/archive\.org\/download\//, /^https:\/\/[a-z\d-]+\.(us|ca|eu)\.archive\.org\//,
]; export const farOk = (u: string) => FAR.some((re) => re.test(u));
/** A license as each library writes it, in the words the rest of the studio knows. */
export function licenceName(s: string): string {
  const l = (s || '').trim(), v = /(\d\.\d)/.exec(l)?.[1] || '', w = (n: string) => `${n}${v ? ` ${v}` : ''}`; if (/publicdomain\/zero|cc0|creative commons 0|^zero/i.test(l)) return 'CC0'; if (/^pdm|public ?domain/i.test(l)) return 'Public domain';
  if (/sampling/i.test(l)) return 'Sampling+'; const nc = /\bnc\b|by-nc|noncommercial/i.test(l), nd = /\bnd\b|-nd|noderiv/i.test(l), sa = /\bsa\b|-sa|sharealike/i.test(l); return /\bby\b|attribution/i.test(l) ? w(`CC Attribution${nc ? '-NonCommercial' : ''}${nd ? '-NoDerivs' : sa ? '-ShareAlike' : ''}`) : l;
}
/** What to look for when nobody says which music. One after the other, so two films do not sound alike. */
export const STYLES: Record<'calm' | 'lively' | 'fast', { words: string[] }> = { calm: { words: ['piano', 'ambient', 'lofi', 'acoustic guitar', 'chill'] }, lively: { words: ['funk', 'guitar', 'jazz', 'chiptune', 'happy', 'pop'] }, fast: { words: ['electronic', 'drum and bass', 'rock', 'breakbeat', 'synth', 'house'] } };
/** The line under a video that thanks the makers. CC0 and public domain ask for nothing. */
export const thanks = (l: { title: string; author: string; license: string; url?: string }[]) => { const need = l.filter((c) => /Attribution/.test(c.license)); return need.length ? `Music and sound: ${[...new Set(need.map((c) => `"${c.title}" by ${c.author} (${c.license.replace('CC Attribution', 'CC BY').replace('-ShareAlike', '-SA')}${c.url ? `, ${c.url.replace(/^https?:\/\/(www\.)?/, '')}` : ''})`))].join(', ')}` : ''; };
