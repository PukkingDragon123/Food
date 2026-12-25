"""Sakiori rag rug for the kitchen: old cloth torn into strips and woven again, one strip per weft.
Fibre comes from a scanned terry cloth (Poly Haven terry_cloth, CC0); the plain weave, the strips' own dye lots and the
hand-beaten unevenness are laid over it. Writes assets_src/textures/rag_rug/{diff,nor,rough}.jpg for a 0.9 x 0.5 m mat."""
import os
import numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter, gaussian_filter1d, map_coordinates
R = os.path.join(os.path.dirname(__file__), '..', 'assets_src', 'textures')
W, H = 2048, 1138; LX, LY = 0.9, 0.5
rng = np.random.default_rng(41)
load = lambda f, m: np.asarray(Image.open(os.path.join(R, 'terry_cloth', f)).convert(m), np.float32) / 255
flat = lambda q: np.clip(.5 + (q - gaussian_filter(q, 40, mode='wrap')) * (.16 / (q.std() + 1e-6)), 0, 1)      # keep the threads, drop the light
d, h0 = flat(load('diff.jpg', 'L')), flat(load('disp.jpg', 'L'))
X, Y = np.meshgrid((np.arange(W) + .5) / W * LX, (np.arange(H) + .5) / H * LY)
noise = lambda s, a: (lambda n: n / (np.abs(n).max() + 1e-6) * a)(gaussian_filter(rng.standard_normal((H, W)), s))
# each weft is beaten in by hand: never quite straight, never quite the same width
wob = noise((90, 30), 0.0016) + noise((26, 60), 0.0007)
N = 98; wd = rng.uniform(.8, 1.22, N); ed = np.concatenate([[0], np.cumsum(wd)]) / wd.sum() * LX
u = np.clip(X + wob, 0, LX - 1e-6); k = np.clip(np.searchsorted(ed, u, side='right') - 1, 0, N - 1)
a = (u - ed[k]) / (ed[k + 1] - ed[k])                       # 0..1 across the strip
# plain weave: warps every 11 mm, the strip dives under every other one
ph = rng.uniform(-.0011, .0011, N)[k]; v = (Y + noise((40, 40), 0.0012) + ph) / 0.0112
over = .5 + .5 * np.cos(np.pi * (v + (k % 2)))
rib = np.sin(np.pi * np.clip(a, 0, 1)) ** .62
fold = np.sin((a * 3.1 + rng.uniform(0, 6, N)[k] + noise((30, 5), 1.1)) * 2.6) * .5 + .5      # torn cloth folds along its length
samp = lambda im, m: map_coordinates(im, [(Y / m * im.shape[0]) % im.shape[0], ((X + k * .037) / m * im.shape[1]) % im.shape[1]], order=1, mode='wrap')
fib, fh = samp(d, .16), samp(h0, .16)
height = rib * (.34 + .66 * over) + .13 * fold * rib + .20 * (fh - .5)
# the strips: washed linen, oatmeal, brick, ochre, faded indigo, moss; laid in bands with stray strips between
P = {'linen': (214, 202, 178), 'oat': (190, 171, 140), 'brick': (156, 92, 74), 'ochre': (194, 154, 94), 'indigo': (92, 102, 116), 'moss': (128, 132, 104)}
bands = [('indigo', 5), ('linen', 3), ('indigo', 2), ('linen', 8), ('brick', 2), ('linen', 5), ('oat', 7), ('moss', 4), ('oat', 3), ('linen', 9)]
seq = [c for c, n in bands for _ in range(n)]; seq = (seq + ['linen', 'oat'] + seq[::-1])[:N]; seq += ['linen'] * (N - len(seq))
for i in range(N):
    if rng.random() < .10: seq[i] = rng.choice(['linen', 'oat', 'oat', 'ochre', 'moss'])
col = np.array([P[c] for c in seq], np.float32) * rng.uniform(.88, 1.08, (N, 1)) + rng.uniform(-5, 5, (N, 3))
lin = lambda c: (np.clip(c, 0, 255) / 255) ** 2.2
c = lin(col)[k]
fade = 1 + gaussian_filter1d(rng.standard_normal((N, H)), 60, axis=1) * 1.6                      # each rag faded in its own places
c = c * np.clip(fade[k, np.arange(H)[:, None]], .72, 1.22)[..., None]
f = fib / fib.mean(); c = c * (f ** .55)[..., None]
occ = np.clip((height - gaussian_filter(height, 7)) * 1.1 + .80, .30, 1.08) * (.42 + .58 * np.clip(rib * 1.5, 0, 1))
c = c * occ[..., None]
warp = np.clip(1 - rib * 2.6, 0, 1) * (1 - over) ** 2                                             # cotton warp showing in the gaps
c = c * (1 - warp[..., None] * .55) + lin(np.array([206, 190, 160.]))[None, None] * warp[..., None] * .30
worn = np.clip(1 - np.hypot((X - .45) / .36, (Y - .20) / .17), 0, 1) ** .8                         # where somebody stands to wash up
g = c.mean(-1, keepdims=True); c = c + (g * 1.05 - c) * (worn[..., None] * .22)
out = os.path.join(R, 'rag_rug'); os.makedirs(out, exist_ok=True)
Image.fromarray((np.clip(c, 0, 1) ** (1 / 2.2) * 255).astype(np.uint8)).save(os.path.join(out, 'diff.jpg'), quality=93)
hs = gaussian_filter(height, .8) * 0.0034; px = LX / W
gx, gy = np.gradient(hs, px, axis=1), np.gradient(hs, px, axis=0)
n = np.stack([-gx, gy, np.ones_like(gx)], -1); n /= np.linalg.norm(n, axis=-1, keepdims=True)
Image.fromarray(((n * .5 + .5) * 255).astype(np.uint8)).save(os.path.join(out, 'nor.jpg'), quality=94)
Image.fromarray((np.clip(.93 - .08 * fib, 0, 1) * 255).astype(np.uint8)).save(os.path.join(out, 'rough.jpg'), quality=90)
