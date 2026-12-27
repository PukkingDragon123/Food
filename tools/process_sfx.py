"""Turn the raw Freesound CC0 recordings (assets_src/sfx_raw/<key>/*.mp3) into game sounds.

    python3 tools/process_sfx.py   ->  public/assets/sfx/*.mp3|ogg + manifest.json + CREDITS_freesound.tsv

One-shot banks: every recording is split into its separate events (energy onsets with a merged
release tail), trimmed, faded and peak-matched, so a take of five egg cracks becomes five variations.
Loops: the steadiest section of the take, equal-power crossfaded into a seamless loop (ogg, so no
mp3 encoder padding breaks the seam). Music beds are trimmed and levelled.
"""
import json, os, shutil, subprocess
import numpy as np

SR = 44100
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
RAW = os.path.join(ROOT, 'assets_src', 'sfx_raw')
OUT = os.path.join(ROOT, 'public', 'assets', 'sfx')

# key: loop length in seconds
LOOPS = {'rain_ambience': 26, 'fridge_hum': 12, 'oven_hum': 10, 'city_jp': 26, 'birds': 22, 'clock_tick': 8,
         'timer_tick': 6, 'whisk': 5, 'spoon_stir': 5, 'rolling_pin': 4, 'pour_sugar': 4,
         'boil': 10, 'tap_water': 5, 'gas_burner': 6, 'bees': 20}   # bees: highpassed at 130 Hz, four copies of the take over each other; bee: six fly-bys cut from the same take
ALSO_LOOP = {'knead': 5}            # kept as one-shots too (squelch accents) plus a '<key>_loop' bank
MUSIC = {'piano': 150, 'guitar': 150}
# one-shot max length (s), merge gap (s) inside one event, max variations
SHOT = {'egg_crack': (1.0, 0.14, 8), 'cookie_bite': (0.9, 0.12, 8), 'crunch_eat': (1.1, 0.12, 8), 'crumbs': (1.2, 0.2, 6),
        'chocolate_snap': (0.8, 0.08, 6), 'oven_ding': (3.2, 0.3, 4), 'timer_bell': (3.6, 0.4, 4), 'furin': (4.5, 0.6, 5),
        'door_open': (2.6, 0.3, 4), 'fridge_open': (1.8, 0.25, 5), 'fridge_close': (1.4, 0.2, 5), 'footsteps': (0.55, 0.05, 10),
        'squeak': (0.7, 0.06, 10), 'sniff': (1.1, 0.12, 8), 'page_turn': (1.4, 0.25, 6), 'paper_bag': (1.4, 0.2, 8),
        'shutter': (0.9, 0.1, 5), 'knead': (0.9, 0.1, 8), 'butter_knife': (1.0, 0.12, 6), 'plate_set': (1.4, 0.12, 8),
        'ceramic_clink': (1.4, 0.1, 8), 'tray': (1.6, 0.15, 6), 'wood_tap': (0.8, 0.08, 8), 'cabinet': (1.6, 0.2, 6),
        'drawer': (1.6, 0.2, 6), 'knob': (0.7, 0.08, 8), 'lighter_click': (0.6, 0.05, 6), 'cardboard': (1.4, 0.2, 6),
        'cloth': (1.5, 0.25, 6), 'curtain': (2.0, 0.3, 4), 'keys': (1.4, 0.2, 5), 'tape': (1.6, 0.25, 5), 'squeeze': (1.4, 0.2, 5)}
ALIAS = {'oven_close': 'drawer', 'oven_open': 'cabinet', 'pour': 'pour_sugar', 'stir': 'spoon_stir'}


def hp_fast(x):
    """Vectorised high-pass (IIR via scipy if present; falls back to a DC-block)."""
    try:
        from scipy.signal import butter, sosfilt
        return sosfilt(butter(2, 45, 'hp', fs=SR, output='sos'), x)
    except Exception:
        return x - np.convolve(x, np.ones(2048) / 2048, 'same')


def load(path):
    raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', path, '-ac', '1', '-ar', str(SR), '-f', 'f32le', '-'],
                         capture_output=True, check=True).stdout
    return hp_fast(np.frombuffer(raw, np.float32).astype(np.float64))


def env(x, win=0.01, hop=0.005):
    w, h = int(win * SR), int(hop * SR)
    n = max(1, (len(x) - w) // h)
    idx = np.arange(n)[:, None] * h + np.arange(w)[None, :]
    return np.sqrt((x[idx] ** 2).mean(1) + 1e-12), h


def fade(y, fin=0.003, fout=0.03):
    a, b = int(fin * SR), int(fout * SR)
    if len(y) > a + b:
        y[:a] *= np.linspace(0, 1, a) ** 2
        y[-b:] *= np.linspace(1, 0, b) ** 2
    return y


def events(x, maxd, gap):
    e, h = env(x)
    if len(e) < 4:
        return []
    floor = np.percentile(e, 12)
    peak = e.max()
    thr = max(floor * 4.0, peak * 0.06)
    on = e > thr
    segs, i, n = [], 0, len(e)
    while i < n:
        if not on[i]:
            i += 1; continue
        j = i
        last = i
        while j < n and (on[j] or (j - last) * h / SR < gap):
            if on[j]:
                last = j
            j += 1
        segs.append((i, last))
        i = j
    out = []
    for s, t in segs:
        # release tail: extend until the envelope sinks toward the floor (or max length)
        k = t
        lim = s + int(maxd * SR / h)
        while k < min(n - 1, lim) and e[k] > max(floor * 1.6, thr * 0.25):
            k += 1
        a = max(0, s * h - int(0.012 * SR))
        b = min(len(x), k * h + int(0.02 * SR))
        if (b - a) / SR < 0.04:
            continue
        seg = x[a:b].copy()
        pk = np.abs(seg).max()
        if pk < 0.2 * np.abs(x).max():
            continue
        snr = e[s:t + 1].max() / (floor + 1e-9)
        out.append((snr, seg))
    return out


def norm_peak(y, db=-3.0):
    pk = np.abs(y).max()
    return y * (10 ** (db / 20) / pk) if pk > 1e-6 else y


def norm_rms(y, db=-20.0):
    r = np.sqrt((y ** 2).mean())
    y = y * (10 ** (db / 20) / max(r, 1e-6))
    pk = np.abs(y).max()
    return y * (0.95 / pk) if pk > 0.95 else y


def make_loop(x, L):
    n, X = int(L * SR), int(min(1.5, L * 0.2) * SR)
    if len(x) < n + X + SR // 2:
        n = max(SR, len(x) - X - SR // 4)
    e, h = env(x, 0.05, 0.025)
    w = int((n + X) / (h))
    best, bi = 1e9, 0
    for i in range(0, max(1, len(e) - w), 4):     # steadiest window: low variance, no dropouts
        seg = e[i:i + w]
        if len(seg) < w:
            break
        score = seg.std() / (seg.mean() + 1e-9) + (seg.min() < seg.mean() * 0.2) * 2
        if score < best:
            best, bi = score, i
    a = bi * h
    seg = x[a:a + n + X].copy()
    if len(seg) < n + X:
        seg = np.pad(seg, (0, n + X - len(seg)))
    t = np.linspace(0, np.pi / 2, X)
    head = seg[:X] * np.sin(t) + seg[n:n + X] * np.cos(t)  # equal power: tail fades into head
    return np.concatenate([head, seg[X:n]])


def encode(y, path, ogg=False):
    y = np.clip(y, -1, 1).astype(np.float32)
    args = ['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ar', str(SR), '-ac', '1', '-i', '-']
    args += (['-c:a', 'libvorbis', '-q:a', '4'] if ogg else ['-c:a', 'libmp3lame', '-q:a', '3']) + [path]
    subprocess.run(args, input=y.tobytes(), check=True)


def main():
    if os.path.isdir(OUT):
        shutil.rmtree(OUT)
    os.makedirs(OUT)
    man = {}
    for key in sorted(os.listdir(RAW)):
        d = os.path.join(RAW, key)
        if not os.path.isdir(d):
            continue
        files = sorted(f for f in os.listdir(d) if f.endswith('.mp3'))
        takes = [(f, load(os.path.join(d, f))) for f in files]
        if key in MUSIC:
            for k, (f, x) in enumerate(takes):
                e, h = env(x)
                on = np.nonzero(e > e.max() * 0.02)[0]
                y = x[on[0] * h:min(len(x), on[-1] * h + SR)][:MUSIC[key] * SR]
                y = fade(norm_rms(y, -23), 0.05, 2.5)
                name = f'{key}_{k}.mp3'; encode(y, os.path.join(OUT, name)); man.setdefault(key, []).append(name)
            continue
        if key in LOOPS or key in ALSO_LOOP:
            L = LOOPS.get(key, ALSO_LOOP.get(key))
            lk = key if key in LOOPS else key + '_loop'
            for k, (f, x) in enumerate(takes[:3]):
                if len(x) < SR * 1.5:
                    continue
                y = norm_rms(make_loop(x, L), -21 if key in ('rain_ambience', 'city_jp', 'birds', 'fridge_hum', 'oven_hum') else -18)
                name = f'{lk}_{k}.ogg'; encode(y, os.path.join(OUT, name), ogg=True); man.setdefault(lk, []).append(name)
            if key in LOOPS:
                continue
        maxd, gap, cap = SHOT.get(key, (2.0, 0.2, 6))
        ev = []
        for f, x in takes:
            got = sorted(events(x, maxd, gap), key=lambda t: -t[0])[:max(2, cap // max(1, len(takes)) + 1)]
            ev += got
        ev = sorted(ev, key=lambda t: -t[0])[:cap]
        for k, (_, y) in enumerate(ev):
            y = fade(norm_peak(y, -3.0), 0.002, min(0.08, len(y) / SR * 0.3))
            name = f'{key}_{k}.mp3'; encode(y, os.path.join(OUT, name)); man.setdefault(key, []).append(name)
        print(f'{key:16s} {len(ev)} variations from {len(takes)} takes')
    for a, b in ALIAS.items():
        if b in man and a not in man:
            man[a] = man[b]
    json.dump(man, open(os.path.join(OUT, 'manifest.json'), 'w'), indent=1, sort_keys=True)
    shutil.copy(os.path.join(RAW, 'CREDITS_freesound.tsv'), os.path.join(OUT, 'CREDITS_freesound.tsv'))
    tot = sum(os.path.getsize(os.path.join(OUT, f)) for f in os.listdir(OUT))
    print('keys', len(man), 'files', sum(len(v) for v in man.values()), 'size %.1f MB' % (tot / 1e6))


if __name__ == '__main__':
    main()
