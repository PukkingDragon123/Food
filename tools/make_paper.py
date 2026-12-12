"""Procedural tileable paper textures (UI paper + post-process grain)."""
import numpy as np
from PIL import Image, ImageFilter
rng = np.random.default_rng(3)
def tile_noise(n, scale, octaves=5):
    out = np.zeros((n, n), np.float32)
    amp = 1.0
    for o in range(octaves):
        k = int(scale * 2 ** o)
        g = rng.standard_normal((k, k)).astype(np.float32)
        # periodic upsample via FFT-free bicubic on tiled grid
        big = np.tile(g, (3, 3))
        im = Image.fromarray(big).resize((n * 3, n * 3), Image.BICUBIC)
        a = np.asarray(im)[n:2 * n, n:2 * n]
        out += a * amp; amp *= 0.5
    return (out - out.min()) / (np.ptp(out) + 1e-6)
def fibers(n, count, length, width):
    img = Image.new('F', (n, n), 0.0)
    from PIL import ImageDraw
    d = ImageDraw.Draw(img)
    for _ in range(count):
        x, y = rng.uniform(0, n, 2); a = rng.uniform(0, np.pi); L = rng.uniform(.3, 1) * length
        pts = []
        for t in np.linspace(0, 1, 8):
            pts.append((x + np.cos(a) * L * t + rng.normal(0, 1.2), y + np.sin(a) * L * t + rng.normal(0, 1.2)))
        for ox in (-n, 0, n):
            for oy in (-n, 0, n):
                d.line([(p[0] + ox, p[1] + oy) for p in pts], fill=float(rng.uniform(.4, 1)), width=width)
    a = np.asarray(img, dtype=np.float32)
    from scipy.ndimage import gaussian_filter
    return gaussian_filter(a, 0.6, mode='wrap')
n = 512
mott = tile_noise(n, 3)
grain = tile_noise(n, 64, 2)
fib = fibers(n, 900, 40, 1)
v = 0.93 + (mott - .5) * 0.05 + (grain - .5) * 0.035 - fib * 0.035
base = np.array([0.965, 0.94, 0.885])
rgb = np.clip(v[..., None] * base[None, None, :] / 0.93, 0, 1)
Image.fromarray((rgb * 255).astype(np.uint8)).save('public/assets/ui/paper.jpg', quality=90)
n = 1024
g2 = tile_noise(n, 6) * 0.45 + tile_noise(n, 96, 2) * 0.35 + fibers(n, 2600, 60, 1) * 0.35
g2 = (g2 - g2.min()) / np.ptp(g2)
Image.fromarray((g2 * 255).astype(np.uint8), 'L').save('public/assets/ui/paper_grain.png')
print('ok')
