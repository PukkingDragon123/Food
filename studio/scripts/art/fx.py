"""The film sounds of the video editor. Every one is a real recording and stays as it was recorded: it is only cut to length and set to one loudness.
Most come from the film sound archive of USC (Sunset Editorial and others, CC0, archive.org/details/usc-sound-effect-archive), some from the bakery's own CC0 sounds.
Run: python3 scripts/art/fx.py <folder for downloads>   Needs ffmpeg. The sounds kept from before (pop, camera, cheer, keys) are listed in KEEP and stay untouched."""
import sys, os, json, glob, re, subprocess, urllib.request as U, urllib.parse as P, numpy as np
RAW = sys.argv[1]; HERE = os.path.dirname(os.path.abspath(__file__)); OUT = os.path.join(HERE, '../../art/fx'); BAKE = os.path.join(HERE, '../../../public/assets/sfx/'); R = 48000
KEEP = ['pop_0', 'pop_1', 'pop_2', 'pop_3', 'camera_0', 'camera_1', 'camera_2', 'cheer_0', 'cheer_1', 'cheer_2', 'keys_0']
ALL = json.load(open(os.path.join(HERE, '../../art/filmsounds.json')))
# role: (the start of its name, where it begins, how long, loudness)
TAKE = {
 'whoosh': [('Sword Whooshes', 8.84, .34, .36, 'R26-28'), ('Large Sword Whooshes', 21.14, .56, .4), ('Sword Whooshes', 7.02, .48, .36, 'R26-29'), ('Tent or Tarp Whoosh', 4.37, 1.1, .4), ('Tent or Tarp Whoosh', 8.25, .96, .4), ('Golf swings', 9.59, .3, .34), ('Golf swings', 36.85, .32, .34), ('Large Sword Whooshes', 5.87, .5, .38)],
 'hit': [('Battering ram bangs against heavy door', 5.31, .7, .6), ('Battering ram bangs against heavy door', 3.74, .66, .6), ('Battering ram hits castle door', 14.3, 1.1, .6), ('Battering ram hits castle door', 16.59, 1.25, .6), ('Muffled Body Fall', 2.52, .56, .6), ('Wooden object falls', 0, .68, .55), ('Two Slaps', 6.73, .45, .5)],
 'rise': [('Fireworks launching swooshes', 0, .95, .42), ('Fireworks launching swooshes', 3.25, 1.05, .42), ('Whooshing in Distance', .4, 1.9, .36)],
 'click': [('Footsteps; turning off several light switches', 4.4, .26, .4), ('Footsteps; turning off several light switches', 1.5, .27, .4), ('Footsteps; turning off several light switches', 2.25, .24, .4)],
 'bell': [('Door bell; door chime', .23, 1.6, .4), ('Glass bell; medium size', 17.27, 2.4, .36), ('Hand Bell', .95, 2.1, .36)],
 'pop': [('Comedy cartoon cork pop', .09, .4, .5), ('Cork out of a champagne', 0, .38, .5)],
 'boing': [('Large spring snaps', 2.78, .8, .4), ('Large spring snaps', 5.44, .8, .4), ('Cartoon Boings', 13.92, 1.5, .4)],
 'glass': [('Glass Windows Break', 4.44, 1.9, .5, 'R28-11'), ('Glass Windows Break', 3.9, 1.75, .5, 'R28-12')],
 'coin': [('Coin return', 15.09, 1.2, .4), ('Coin return', .09, 1, .4)],
 'whip': [('Whip Cracks', 13.95, .85, .5, 'R24-10'), ('Whip Cracks', 13.5, .64, .5, 'R21-43')],
 'splash': [('Water Splashes', 2.08, 1.6, .45), ('Water Splashes', .38, 1.6, .45)],
 'applause': [('Introduction and Applause', 3.95, 4.2, .34), ('Steady Applause Medium Crowd', .4, 5, .34)],
}
BAKERY = {'click': [('knob_1', 0, .3, .4), ('lighter_click_1', 0, .3, .4)], 'paper': [('page_turn_1', 0, 1.1, .36), ('page_turn_3', 0, 1.1, .36), ('paper_bag_2', 0, 1.1, .36), ('tape_1', 0, 1.1, .36)], 'bell': [('timer_bell_0', 0, 1.9, .4), ('oven_ding_1', 0, 1.9, .4)]}
def load(f): return np.frombuffer(subprocess.run(['ffmpeg', '-v', 'error', '-i', f, '-f', 'f32le', '-ac', '1', '-ar', str(R), '-'], capture_output=True, check=True).stdout, np.float32).copy()
def fetch(name, tape=''):
    l = [(d, n) for d, t in ALL['tapes'].items() for n, *_ in t['s'] if name in n and n.split('/')[-1].startswith(tape)]
    if not l: raise SystemExit(f'not in the list: {name}')
    d, n = l[0]; f = os.path.join(RAW, re.sub(r'[^A-Za-z0-9]+', '_', n)[:90] + '.wav')
    if not os.path.exists(f):
        open(f + '.part', 'wb').write(U.urlopen(U.Request('https://archive.org/download/' + P.quote(f'{d}/{n}.wav'), headers={'User-Agent': 'CrumbcraftStudio/1.1'}), timeout=170).read()); os.replace(f + '.part', f)
    return load(f), d, n
old = json.load(open(OUT + '/fx.json')); info = {k + '.mp3': old[k + '.mp3'] for k in KEEP}; credit = [l for l in open(OUT + '/CREDITS.tsv').read().split('\n')[1:] if re.search('freesound.org', l) and not re.search('^(Thump|es-stamp)', l)]
def keep(role, x, a, z, loud):
    x = x[int(a * R):int((a + z) * R)].copy(); i, o = min(len(x) // 4, int(.004 * R)), min(len(x) // 3, int(max(.04, z * .16) * R)); x[:i] *= np.linspace(0, 1, i); x[-o:] *= np.linspace(1, 0, o) ** 1.4
    e = np.sqrt(np.convolve(x ** 2, np.ones(960) / 960, 'same')); x *= min(loud / (e.max() or 1), .93 / (np.abs(x).max() or 1)); n = f"{role}_{sum(1 for v in info.values() if v['role'] == role)}.mp3"
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ac', '1', '-ar', str(R), '-i', '-', '-codec:a', 'libmp3lame', '-b:a', '160k', '-write_xing', '0', os.path.join(OUT, n)], input=x.astype(np.float32).tobytes(), check=True); info[n] = {'role': role, 'len': round(len(x) / R, 3), 'peak': round(float(e.argmax()) / R, 3)}
for f in glob.glob(OUT + '/*.mp3'):
    if os.path.basename(f)[:-4] not in KEEP: os.remove(f)
for role, l in TAKE.items():
    for name, a, z, loud, *tape in l:
        x, d, n = fetch(name, *tape); keep(role, x, a, z, loud); c = f"{n.split('/')[-1]}\tUSC film sound archive\tCC0\thttps://archive.org/details/{d}"; credit += [c] if c not in credit else []
for role, l in BAKERY.items():
    for n, a, z, loud in l: keep(role, load(sorted(glob.glob(BAKE + n + '.*'))[0]), a, z, loud)
json.dump(info, open(OUT + '/fx.json', 'w'), separators=(',', ':')); open(OUT + '/CREDITS.tsv', 'w').write('sound\tmaker\tlicense\tpage\n' + '\n'.join(credit) + '\npaper, some clicks and bells\tthe bakery, see sfx/CREDITS_freesound.tsv\tCC0\t\n'); print(len(info), 'sounds')
