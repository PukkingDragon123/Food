/** What the shop sells for the room. Everything stands on a place of its own, so nothing has to be arranged. */
export interface Decor { name: string; price: number; level: number; src: string; at: [number, number, number]; size?: number; turn?: number; hang?: boolean; line: string }
export const DECOR: Record<string, Decor> = {
  cat: { name: 'Stone cat', price: 260, level: 2, src: '/assets/decor/cat.glb', at: [.42, 0, 1.52], size: .27, turn: -.5, line: 'Has not moved since opening day.' },
  gnome: { name: 'Garden gnome', price: 180, level: 1, src: '/assets/decor/gnome.glb', at: [.10, 0, 1.0], size: .36, turn: .3, line: 'Guards the plant.' },
  elephant: { name: 'Carved elephant', price: 160, level: 1, src: '/assets/decor/elephant.glb', at: [.72, .425, -1.02], size: .17, turn: -.3, line: 'Remembers everything, like the library.' },
  horse: { name: 'Porcelain horse', price: 200, level: 2, src: '/assets/decor/horse.glb', at: [1.17, .425, -1.04], size: .19, turn: .3, line: 'Runs in place. Good listener.' },
  tv: { name: 'Old television', price: 420, level: 3, src: '/assets/decor/tv.glb', at: [.62, 0, -.30], size: .42, turn: .25, line: 'For studying the competition.' },
  stove: { name: 'Fire barrel', price: 640, level: 4, src: '/assets/decor/stove.glb', at: [-1.18, 0, -.42], size: .62, turn: .2, line: 'Warm hands type faster.' },
  clock: { name: 'Grandfather clock', price: 900, level: 5, src: '/assets/decor/grandclock.glb', at: [-.02, 0, -1.02], size: 1.78, turn: 0, line: 'It has never once been right.' },
  chess: { name: 'Chess board', price: 360, level: 3, src: '/assets/decor/chess.glb', at: [1.98, .345, .78], size: .09, line: 'He always lets you start.' },
  painting: { name: 'Gold frame', price: 520, level: 4, src: '/assets/decor/goldframe.glb', at: [-.88, 2.04, -1.27], size: .42, hang: true, line: 'Somebody important. Probably.' },
  darts: { name: 'Dart board', price: 300, level: 3, src: '/assets/decor/darts.glb', at: [2.44, 1.74, -1.25], size: .46, hang: true, line: 'For very hard decisions.' },
  chair: { name: 'Reading chair', price: 780, level: 6, src: '/assets/decor/greenchair.glb', at: [.55, 0, .42], size: .74, turn: .5, line: 'Where the good ideas sit.' },
  barrel: { name: 'Plum barrel', price: 340, level: 4, src: '/assets/decor/barrel.glb', at: [-3.18, 0, -.02], size: .6, turn: .3, line: 'Do not open before the release.' },
  phone: { name: 'Telephone clock', price: 460, level: 6, src: '/assets/decor/phoneclock.glb', at: [1.66, .985, -1.0], size: .24, turn: .2, line: 'It rings when it wants to.' },
  suitcase: { name: 'Travel suitcase', price: 280, level: 2, src: '/assets/decor/suitcase.glb', at: [2.38, 0, -.42], size: .26, turn: -.3, line: 'Packed for the launch party.' },
};
export interface Goal { id: string; name: string; icon: string; n: number; have: number; mon: number; daily: boolean; claimed: boolean }
export interface ShopState { mon: number; level: number; into: number; need: number; rank: string; next: string; streak: number; own: string[]; goals: Goal[]; recent: { ts: number; kind: string; amount: number; note: string; what: string }[]; pay: { kind: string; what: string; mon: number; cap: number }[] }
