"""Paints the flat materials of the interface: hinoki planks, dark beam, indigo cloth, washi paper, tape. Every one tiles. python3 scripts/art/skins.py"""
import numpy as np, os; from PIL import Image; from scipy.ndimage import gaussian_filter as G, map_coordinates as M
OUT = os.path.join(os.path.dirname(__file__), '../../art'); R = np.random.default_rng(7)
def n(h, w, sy, sx, seed=None):
    a = G((np.random.default_rng(seed) if seed is not None else R).standard_normal((h, w)), (sy, sx), mode='wrap'); return (a - a.mean()) / a.std()
def save(a, name, q=84): Image.fromarray((np.clip(a, 0, 1) * 255 + .5).astype('uint8')).save(f'{OUT}/{name}.webp', quality=q, method=6); print(name, os.path.getsize(f'{OUT}/{name}.webp') // 1024, 'KB')
hexc = lambda h: np.array([int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)])
def planks(H, W, rows, base, dark, light, gap, name, grain=1., joints=True):
    ph = H // rows; out = np.zeros((H, W, 3)); yy, xx = np.mgrid[0:ph, 0:W]
    for r in range(rows):
        warp = n(ph, W, 14, 130) * 5 + n(ph, W, 5, 60) * 1.4; v = np.sin((yy + warp) * (.42 + R.random() * .3) + n(ph, W, 3, 200) * .5) * .5 + .5; fine = n(ph, W, .7, 26); t = np.clip(.40 + (v - .5) * .34 * grain + fine * .085 * grain + n(ph, W, 20, 160) * .10 + (R.random() - .5) * .30, 0, 1)[..., None]
        c = np.where(t < .5, dark + (base - dark) * t * 2, base + (light - base) * (t - .5) * 2); y = yy[..., None]; e = np.exp(-y / 1.1) + np.exp(-(ph - 1 - y) / .9); c = c * (1 - .55 * gap * np.clip(e, 0, 1)) + .10 * gap * np.exp(-((y - 2.4) ** 2) / 1.2)
        if joints: x0 = R.integers(0, W); d = np.minimum(np.abs(xx - x0), W - np.abs(xx - x0))[..., None]; c = c * (1 - .5 * gap * np.exp(-d / .9))
        out[r * ph:(r + 1) * ph] = c
    save(out, name)
planks(640, 1024, 8, hexc('e2bb84'), hexc('c4935a'), hexc('f0d3a4'), .5, 'hinoki', .8); planks(256, 1024, 2, hexc('5b3a26'), hexc('38210f'), hexc('7d5538'), .9, 'beam', 1.2, False)
H = W = 256; y, x = np.mgrid[0:H, 0:W]; k = 2 * np.pi / 4; weave = np.sin(x * k + n(H, W, 9, 1.2) * .55) * .5 + np.sin(y * k + n(H, W, 1.2, 9) * .55) * .5; slub = n(H, W, 12, .7) * .45 + n(H, W, .7, 12) * .45; a = .5 + weave * .085 + slub * .045 + n(H, W, 1, 1) * .02; save(np.repeat(a[..., None], 3, 2), 'cloth', 80)
H, W = 384, 512; fib = np.zeros((H, W))
for _ in range(150):
    px, py, th = R.random() * W, R.random() * H, R.random() * 6.3; bend = R.normal() * .03
    for s in range(int(16 + R.random() * 46)): fib[int(py) % H, int(px) % W] += .6; px += np.cos(th); py += np.sin(th); th += bend
fib = G(fib, .65, mode='wrap'); a = hexc('faf4e6') * (1 + n(H, W, 26, 26)[..., None] * .008 + n(H, W, 1.1, 1.1)[..., None] * .006) + fib[..., None] * np.array([-.05, -.06, -.085]); save(a, 'washi', 86)
