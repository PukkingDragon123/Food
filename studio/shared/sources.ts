/** The free libraries the studio can take from: what each holds, and the few addresses their pictures and sounds come from. */
export type Lib = 'polyhaven' | 'ambientcg' | 'freesound' | 'openverse' | 'wikimedia'; export type Want = 'model' | 'texture' | 'sky' | 'picture' | 'sound' | 'music';
export const WANTS: Want[] = ['model', 'texture', 'sky', 'picture', 'sound', 'music'];
export const LIBS: Record<Lib, { name: string; site: string }> = { polyhaven: { name: 'Poly Haven', site: 'https://polyhaven.com' }, ambientcg: { name: 'ambientCG', site: 'https://ambientcg.com' }, freesound: { name: 'Freesound', site: 'https://freesound.org' }, openverse: { name: 'Openverse', site: 'https://openverse.org' }, wikimedia: { name: 'Wikimedia Commons', site: 'https://commons.wikimedia.org' } };
export interface Free { id: string; kind: Want; from: Lib; name: string; author: string; license: string; url: string; thumb: string; big: string; have: boolean; tags: string[]; tris?: number; secs?: number; w?: number; h?: number; size?: number; play?: string; ext?: string }
/** What can be chosen about one of them before it is taken. */
export interface Part { id: string; label: string; on: boolean; hint?: string }
export interface Pick1 extends Free { parts: Part[]; sizes: { id: string; size: number }[]; first: string }
export interface Found1 { rows: Free[]; next: number; notes: string[] }
export interface Look { kind: Want; q?: string; page?: number; cc0?: boolean; style?: '' | 'photo' | 'drawing'; min?: number; max?: number }
export interface Taken { file: string; files: string[]; path: string; name: string; credit: { title: string; author: string; license: string; url: string }; parts: string[]; again?: boolean }
export const MAPS: Record<string, string> = { color: 'Color', normal: 'Normal', roughness: 'Roughness', metalness: 'Metalness', height: 'Height', ao: 'Shade' };
/** The window shows small pictures and plays samples from these places and no others. Each line is one host, down to the folder where it can be. */
export const FAR = [
  /^https:\/\/media\.sketchfab\.com\//, /^https:\/\/i\.ytimg\.com\//, /^https:\/\/cdn\.polyhaven\.com\/asset_img\//, /^https:\/\/acg-media\.struffelproductions\.com\/file\/ambientCG-Web\/media\/(thumbnail|surface-preview)\//,
  /^https:\/\/api\.openverse\.org\/v1\/(images|audio)\/[\da-f-]{36}\/thumb\/$/, /^https:\/\/upload\.wikimedia\.org\/wikipedia\/commons\//,
  /^https:\/\/cdn\.freesound\.org\/(previews|displays)\//, /^https:\/\/[a-z\d-]+\.storage\.jamendo\.com\//, /^https:\/\/mp3d\.jamendo\.com\/download\/track\/\d+\//,
]; export const farOk = (u: string) => FAR.some((re) => re.test(u));
/** A license as each library writes it, in the words the rest of the studio knows. */
export function licenceName(s: string): string {
  const l = (s || '').trim(), v = /(\d\.\d)/.exec(l)?.[1] || '', w = (n: string) => `${n}${v ? ` ${v}` : ''}`; if (/publicdomain\/zero|cc0|creative commons 0|^zero/i.test(l)) return 'CC0'; if (/^pdm|public ?domain/i.test(l)) return 'Public domain';
  if (/sampling/i.test(l)) return 'Sampling+'; const nc = /\bnc\b|by-nc|noncommercial/i.test(l), nd = /\bnd\b|-nd|noderiv/i.test(l), sa = /\bsa\b|-sa|sharealike/i.test(l); return /\bby\b|attribution/i.test(l) ? w(`CC Attribution${nc ? '-NonCommercial' : ''}${nd ? '-NoDerivs' : sa ? '-ShareAlike' : ''}`) : l;
}
