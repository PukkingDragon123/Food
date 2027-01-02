"""New sound banks beside the ones that are there already (the raw recordings of those are not kept).
    python3 tools/add_sfx.py        reads assets_src/sfx_raw/<key>/*.mp3 and the credits lines in assets_src/sfx_raw/credits.tsv
What the knight needed: his armour, his boots, a fist on the door, a gold coin, a rusted hinge and a voice from inside a bucket."""
import json, os, subprocess, sys, numpy as np, scipy.signal as ss
from process_sfx import OUT, RAW, SR, events, fade, load, norm_peak
BANK = {  # key: longest, gap that still belongs together, how many, loudest first, recordings (None: all of them)
  'armor': (1.5, 0.22, 6, None), 'armor_step': (0.60, 0.08, 8, ['384901', '384890', '887408']), 'door_knock': (0.42, 0.05, 5, ['119833', '592999', '442878']), 'coin': (1.7, 0.30, 4, None), 'visor': (0.75, 0.10, 5, ['351407', '335752', '577797']), 'mumble': (1.15, 0.12, 7, None), 'clang': (0.9, 0.12, 4, None),
  # what the diver needed: wet boots, a voice made of air, water that is touched, a pearl on a table
  'squelch': (0.55, 0.07, 7, None), 'blub': (0.95, 0.10, 8, None), 'splash': (1.5, 0.22, 5, None), 'pearl': (2.2, 0.5, 3, None),
  # and the head at the door: old rope under load, one stone turning on another, something very heavy being polite
  'rope': (1.5, 0.20, 6, None), 'stone': (2.6, 0.40, 5, ['844329', '545562', '578491']), 'boom': (1.4, 0.30, 5, None),
  # and a dog who is all there, in two hundred and six parts
  'bones': (1.1, 0.16, 6, None),
  # and what comes out of an old terminal: a line being printed, a tone, a key; and somebody round coming loose from a door
  'printer': (1.5, 0.30, 4, None), 'blip': (0.6, 0.08, 5, None), 'pop': (0.6, 0.10, 3, None),
  # and six wings, and the noise that comes with the light
  'wing': (0.42, 0.05, 6, None), 'choir': (3.6, 0.9, 2, None),
  # and eleven opinions, and a sneeze that cost a fig its life
  'hiss': (1.3, 0.20, 5, ['553374', '678971']), 'sneeze': (1.2, 0.30, 2, ['221518', '873790'])}
TAKE = {'armor': ['523745', '514851', '887408'], 'armor_step': ['384901', '384890', '384890'], 'clang': ['337874','371353','653750','696507','505669','581596','616492','733887'], 'mumble': ['389644', '711358', '361071', '361070', '361073']}
def bucket(x):                                                                # what a helmet does to a voice: no top, and one note of its own
    y = ss.sosfilt(ss.butter(3, 950, 'lp', fs=SR, output='sos'), x); b, a = ss.iirpeak(410, 5, fs=SR); r = ss.lfilter(b, a, x); d = int(.0042 * SR); e = np.zeros(len(x) + d * 6); z = y + 1.3 * r
    for k in range(6): e[k * d:k * d + len(z)] += z * (-.52) ** k
    return e
def loop(key, sid, start, long, over=1.6, peak=-9):                            # a place, for as long as you stand in it
    x = load(f'{RAW}/{key}/{sid}.mp3')[int(start * SR):int((start + long + over) * SR)]; n = int(over * SR); k = np.sin(np.linspace(0, np.pi / 2, n)); y = x[:len(x) - n].copy(); y[:n] = y[:n] * k + x[len(x) - n:] * k[::-1]; name = f'{key}_0.mp3'
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ar', str(SR), '-ac', '1', '-i', '-', '-b:a', '96k', f'{OUT}/{name}'], input=norm_peak(y, peak).astype(np.float32).tobytes(), check=True); man[key] = [name]
man = json.load(open(f'{OUT}/manifest.json')); cred = open(f'{RAW}/credits.tsv').read().splitlines(); old = open(f'{OUT}/CREDITS_freesound.tsv').read()
for key, (longest, gap, most, only) in BANK.items():
    if len(sys.argv) > 1 and key not in sys.argv[1:]: continue
    only = TAKE.get(key, only); src = {'armor_step': 'armor'}.get(key, key); D = f'{RAW}/{src}'; got = []
    for f in sorted(os.listdir(D)):
        sid = f.split('.')[0]
        if only and sid not in only: continue
        ev = sorted(events(load(f'{D}/{f}'), longest, gap), key=lambda e: -e[0])[:3 if key != 'armor_step' else 6]; got += [(sid, y[:int(longest * SR)]) for _, y in ev]
    turn = []; ids = list(dict.fromkeys(g[0] for g in got)); groups = {i: [y for s, y in got if s == i] for i in ids}
    while any(groups.values()) and len(turn) < most:
        for i in ids:
            if groups[i] and len(turn) < most: turn.append((i, groups[i].pop(0)))
    names = []
    for n, (sid, y) in enumerate(turn):
        if key == 'mumble': y = bucket(y)
        y = fade(norm_peak(y, -3), .003, min(.12, len(y) / SR * .3)); name = f'{key}_{n}.mp3'; names.append(name); subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ar', str(SR), '-ac', '1', '-i', '-', '-b:a', '112k', f'{OUT}/{name}'], input=y.astype(np.float32).tobytes(), check=True)
    man[key] = names; print(key, len(names), [f'{s}:{len(y) / SR:.2f}s' for s, y in turn]); used = {s for s, _ in turn}
    for l in cred:
        if l.split('\t')[1] in used and l not in old: l = '\t'.join([key] + l.split('\t')[1:]); old += '' if l in old else l + '\n'
if len(sys.argv) < 2 or 'sea' in sys.argv: loop('sea', '658472', .2, 5.4)
json.dump(man, open(f'{OUT}/manifest.json', 'w'), indent=1); open(f'{OUT}/CREDITS_freesound.tsv', 'w').write(old)
