"""The film sounds of the video editor. Every one is a real recording: the bakery's own CC0 sounds, and a few CC0 recordings listed by Openverse. They are only cut, slowed, turned round and laid over each other, the way it is done at a sound desk. Usage: fx.py <found.json> <folder for downloads>"""
import sys, os, json, glob, subprocess, urllib.request, time, numpy as np
FOUND, RAW = sys.argv[1], sys.argv[2]; HERE = os.path.dirname(os.path.abspath(__file__)); OUT = os.path.join(HERE, '../../art/fx'); BAKE = os.path.join(HERE, '../../../public/assets/sfx/'); R = 48000
found = json.load(open(FOUND)); used = {}
def load(f):
    b = subprocess.run(['ffmpeg', '-v', 'error', '-i', f, '-f', 'f32le', '-ac', '1', '-ar', str(R), '-'], capture_output=True, check=True).stdout; return np.frombuffer(b, np.float32).copy()
def b(n): f = sorted(glob.glob(BAKE + n + '.*'))[0]; return trim(load(f))
def w(group, start):
    x = next(x for x in found[group] if x[1].startswith(start)); f = os.path.join(RAW, x[0] + '.mp3')
    if not os.path.exists(f):
        time.sleep(.6); r = urllib.request.urlopen(urllib.request.Request(x[4], headers={'User-Agent': 'studio-sound-search'}), timeout=40).read(20 << 20); open(f, 'wb').write(r)
    used[x[0]] = (x[1], x[3], x[5]); return trim(load(f))
def trim(x, t=.012):
    p = np.abs(x).max() or 1; i = np.where(np.abs(x) > p * t)[0]; return x[max(0, i[0] - 240): i[-1] + 480] / p
def rate(x, k): n = int(len(x) / k); return np.interp(np.arange(n) * k, np.arange(len(x)), x).astype(np.float32)
def band(x, lo=0, hi=R):
    F = np.fft.rfft(x, len(x) * 2); f = np.fft.rfftfreq(len(x) * 2, 1 / R); g = 1 / (1 + (np.maximum(lo, 1e-9) / np.maximum(f, 1e-9)) ** 4) if lo else np.ones_like(f); g = g / (1 + (f / hi) ** 4); return np.fft.irfft(F * g)[:len(x)].astype(np.float32)
def fade(x, a=.004, z=.03):
    x = x.copy(); i, o = max(1, min(len(x) // 3, int(a * R))), max(1, min(len(x) // 2, int(z * R))); x[:i] *= np.linspace(0, 1, i) ** 1.5; x[-o:] *= np.linspace(1, 0, o) ** 1.5; return x
def lay(*parts):
    n = max(int(t * R) + len(x) for x, t, _ in parts); y = np.zeros(n, np.float32)
    for x, t, g in parts: i = int(t * R); y[i:i + len(x)] += x * g
    return y
def blow(x, z, before=.03): i = max(0, int(np.abs(x).argmax() - before * R)); return x[i:i + int(z * R)]
def part(x, a, z): return x[int(a * R): int(z * R)]
def swell(x, at=.62, p=2.2):
    e = np.sqrt(np.convolve(x ** 2, np.ones(3600) / 3600, 'same')); x = x / (e + e.max() * .06); n = len(x); t = np.arange(n) / n; return x * np.where(t < at, (t / at) ** p, ((1 - t) / (1 - at)) ** (p * .8)).astype(np.float32)
def small(x, wet=.16, secs=.5, seed=1):
    """A small room around it, so the layers sound as if they were recorded in one place."""
    g = np.random.default_rng(seed); n = int(secs * R); k = g.normal(size=n) * np.exp(-np.arange(n) / R * 9); k = band(k.astype(np.float32), 200, 5200); k /= np.sqrt((k ** 2).sum()); m = 2 ** int(np.ceil(np.log2(len(x) + n))); y = np.fft.irfft(np.fft.rfft(x, m) * np.fft.rfft(k, m))[:len(x) + n]; y[:len(x)] += x / wet * .9 if wet else 0; return (y * wet).astype(np.float32)
info = {}
def keep(role, x, loud=.5, z=.05):
    x = fade(trim(x, .006), .002, z); e = np.sqrt(np.convolve(x ** 2, np.ones(960) / 960, 'same')); x = np.tanh(x / (e.max() or 1) * loud * 1.05); x *= min(1, .93 / np.abs(x).max()); k = sum(1 for v in info.values() if v['role'] == role); n = f'{role}_{k}.mp3'
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ac', '1', '-ar', str(R), '-i', '-', '-codec:a', 'libmp3lame', '-b:a', '128k', '-write_xing', '0', os.path.join(OUT, n)], input=x.astype(np.float32).tobytes(), check=True); y = load(os.path.join(OUT, n)); info[n] = {'role': role, 'len': round(len(y) / R, 3), 'peak': round(float(np.sqrt(np.convolve(y ** 2, np.ones(480) / 480, 'same')).argmax() / R), 3)}
for f in glob.glob(OUT + '/*.mp3'): os.remove(f)
# cloth through the air: curtains and cloth from the bakery, played faster and swelling
for i, (c, k, l, h) in enumerate([('curtain_1', 2.1, 260, 6500), ('curtain_2', 2.5, 380, 7800), ('cloth_1', 1.5, 240, 5600), ('curtain_3', 1.7, 180, 4600)]):
    x = rate(b(c), k); n = int((.42 + .07 * i) * R); e = np.convolve(np.abs(x), np.ones(2400), 'same'); a = max(0, min(int(e.argmax()) - n // 2, len(x) - n)); x = x[a:a + n]; keep('whoosh', small(swell(band(x, l, h), .6, 2), .1, .3, i), .42, .12)
# a heavy thing set down: the bakery's fridge door, a drawer and wood, slowed so they weigh more
keep('hit', small(lay((blow(band(rate(b('fridge_close_0'), .62), 0, 2600), .8), 0, 1), (rate(b('wood_tap_2'), .7), .004, .7)), .2, .6, 2), .62, .25)
keep('hit', small(lay((blow(band(rate(b('drawer_1'), .55), 0, 2200), .34), 0, .8), (part(rate(b('wood_tap_5'), .55), 0, .42), 0, 1)), .2, .6, 3), .62, .25)
keep('hit', small(lay((rate(w('stamp', 'Thump'), .8), 0, 1), (rate(b('plate_set_3'), .6), .01, .25)), .16, .5, 4), .62, .25)
keep('hit', small(lay((rate(part(w('stamp', 'es-stamp'), 0, .8), .85), 0, 1), (rate(b('wood_tap_0'), .6), .006, .6)), .14, .4, 5), .58, .2)
for n in ('Cork pop 2', 'Champagne Cork', 'bottlepop44', 'cartoon pop or drip'): keep('pop', part(w('pop', n), 0, .5), .5, .08)
for n in ('Camera shutter analogue film SLR 1/4 01', 'C220 camera', 'Camera shutter in Sony'): keep('camera', part(w('camera', n), 0, .9), .42, .08)
for n in ('knob_1', 'lighter_click_1', 'knob_4'): keep('click', part(b(n), 0, .3), .4, .05)
keep('click', w('keys', 'keyboard5'), .4, .05)
for n in ('page_turn_1', 'page_turn_3', 'paper_bag_2', 'tape_1'): keep('paper', part(b(n), 0, 1.1), .36, .15)
for n in ('timer_bell_0', 'oven_ding_1', 'furin_2'): keep('bell', blow(b(n), 1.9, .01), .4, .5)
# the breath before the turn: a real piano and a real curtain, played backwards so they grow, over a ticking clock
tick = b('clock_tick_0')
for i, (p, k) in enumerate((('piano_0', .5), ('piano_2', .62), ('guitar_1', .5))):
    x = rate(b(p), k)[:int(2.6 * R)][::-1]; x = x * np.linspace(0, 1, len(x)) ** 1.6; c = rate(b('curtain_%d' % (i % 4)), .9)[::-1]; c = band(c[:len(x)], 300, 6000); c = np.pad(c, (len(x) - len(c), 0)) * np.linspace(0, 1, len(x)) ** 3; t = tick[:len(x)]; keep('rise', lay((x, 0, 1), (c, 0, .5), (t * np.linspace(.2, .9, len(t)), 0, .3)), .44, .02)
for n in ('Short Crowd Cheer 2', 'BerlinGameScene.com Crowd Cheer 2', 'Medium crowd cheering 02'): keep('cheer', part(w('cheer', n), 0, 4.2), .34, 1.1)
keep('keys', part(w('keys', 'Mechanical keyboard typing (slow'), 0, 5), .3, .3)
json.dump(info, open(os.path.join(OUT, 'fx.json'), 'w'), separators=(',', ':')); open(os.path.join(OUT, 'CREDITS.tsv'), 'w').write('sound\tmaker\tlicense\tpage\n' + ''.join(f'{a}\t{m}\tCC0\t{u}\n' for a, m, u in used.values()) + 'everything else\tthe bakery, see sfx/CREDITS_freesound.tsv\tCC0\t\n'); print(json.dumps(info)); print(sum(os.path.getsize(os.path.join(OUT, f)) for f in info) // 1024, 'KB')
