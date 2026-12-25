"""Mango flesh for the cut blocks: relief and colour drift from an unlit render of a scanned mango half's cut face
(Sketchfab "Mango Slice Without Pit 3D Fruit Scan", arkify, CC BY), laid along soft fibres, tiled, with a normal map.
usage: python3 -I tools/make_mango_flesh.py unlit_render.png out_dir"""
import sys
import numpy as np
from PIL import Image
src, out = sys.argv[1:3]
im = Image.open(src).convert('RGB')
N = 1024
rng = np.random.default_rng(4)


def blur(a, r):                                           # gaussian through the FFT: wraps, so results tile
    fx = np.fft.fftfreq(a.shape[1])[None, :]; fy = np.fft.fftfreq(a.shape[0])[:, None]
    return np.real(np.fft.ifft2(np.fft.fft2(a) * np.exp(-2 * (np.pi * r) ** 2 * (fx * fx + fy * fy))))


def tile(p):                                              # hide the seam, one axis at a time: cross-fade with a half-shifted copy
    t = np.abs(np.linspace(-1, 1, N)); w = np.clip((t - 0.5) / 0.4, 0, 1); w = w * w * (3 - 2 * w)
    p = p * (1 - w[None, :, None]) + np.roll(p, N // 2, 1) * w[None, :, None]
    return p * (1 - w[:, None, None]) + np.roll(p, N // 2, 0) * w[:, None, None]


a = np.asarray(im.crop((1240, 1800, 1840, 2130)).resize((N, N), Image.LANCZOS), np.float32) / 255        # smooth cut flesh
b = np.asarray(im.crop((700, 900, 1500, 1500)).resize((N, N), Image.LANCZOS), np.float32) / 255          # torn flesh by the stone
hp = lambda x, r: np.stack([x[..., c] / np.maximum(blur(x[..., c], r), 0.02) for c in range(3)], -1)
flesh = tile(np.clip(hp(a, 60), 0.6, 1.5)); torn = tile(np.clip(hp(b, 60), 0.6, 1.5))
# fibres: noise stretched along v, two scales, slightly wandering
def fibre(rx, ry, bend):
    n = rng.random((N, N)); y = np.arange(N); sh = (np.sin(y / N * 2 * np.pi) * bend + np.sin(y / N * 4 * np.pi + 1) * bend * 0.4).astype(int)
    f = np.fft.fft2(n); fx = np.fft.fftfreq(N)[None, :] * N; fy = np.fft.fftfreq(N)[:, None] * N
    g = np.real(np.fft.ifft2(f * np.exp(-(fx / rx) ** 2 - (fy / ry) ** 2))); g = (g - g.mean()) / g.std()
    return np.stack([np.roll(g[i], sh[i]) for i in range(N)])
f = fibre(90, 5, 26) * 0.6 + fibre(220, 9, 26) * 0.4
lum = flesh.mean(-1) * 0.75 + torn.mean(-1) * 0.25
h = (lum - lum.mean()) / lum.std() * 0.6 + f * 0.55
h = (h - h.mean()) / h.std()
base = np.array([228, 150, 34], np.float32) / 255
drift = blur(rng.random((N, N)), 90); drift = (drift - drift.mean()) / drift.std()
col = base[None, None] * (1 + 0.035 * h[..., None]) * (flesh ** 0.7)
col += drift[..., None] * np.array([0.012, 0.022, 0.012]) + np.clip(f - 1.1, 0, 2)[..., None] * np.array([0.02, 0.035, 0.05])     # paler strands
Image.fromarray((np.clip(col, 0, 1) * 255).astype(np.uint8)).save(out + '/mango_flesh_diff.jpg', quality=93)
hs = blur(h, 1.2)
gx = np.roll(hs, -1, 1) - np.roll(hs, 1, 1); gy = np.roll(hs, -1, 0) - np.roll(hs, 1, 0)
n = np.stack([-gx * 1.6, gy * 1.6, np.ones_like(gx)], -1); n /= np.linalg.norm(n, axis=-1, keepdims=True)
Image.fromarray(((n * 0.5 + 0.5) * 255).astype(np.uint8)).save(out + '/mango_flesh_nor.jpg', quality=95)
