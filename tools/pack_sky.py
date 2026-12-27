"""The photograph of the hanging earth, ready for the game: a soft edge, and the thin bright skin of air a world has when you
see it from far away.   python3 tools/pack_sky.py [in.png]  ->  public/assets/market/earth.webp
"""
import sys, numpy as np; from PIL import Image; from scipy import ndimage as ndi
Image.MAX_IMAGE_PIXELS = None; im = np.asarray(Image.open(sys.argv[1] if len(sys.argv) > 1 else 'assets_src/sky/earth.png').convert('RGBA'), np.float32) / 255; P = len(im); k = P / 4096; f = np.float32
lin = np.where(im[..., :3] <= .04045, im[..., :3] / 12.92, ((im[..., :3] + .055) / 1.055) ** 2.4).astype(f); a = im[..., 3]; lin *= a[..., None]
y, x = np.mgrid[0:P, 0:P].astype(f); r = np.hypot(x - P / 2 + .5, y - P / 2 + .5) / (P / 2)                          # 0 overhead, 1 at the horizon
a = np.where(r < .97, a, 0).astype(f); lin *= (r < .97)[..., None]
# further out it dissolves: the rim is never a cut
sig = 2.2 * k; a2 = ndi.gaussian_filter(a, sig); soft = np.stack([ndi.gaussian_filter(lin[..., c], sig) for c in range(3)], -1); w = np.clip((r - .56) / .08, 0, 1)[..., None]; lin = lin * (1 - w) + soft * w; a = a * (1 - w[..., 0]) + a2 * w[..., 0]
s = 4; small = ndi.zoom(a, 1 / s, order=1); glow = 0.55 * ndi.gaussian_filter(small, 7 * k) + 0.45 * ndi.gaussian_filter(small, 26 * k); glow = ndi.zoom(glow, P / len(glow), order=1)[:P, :P]; out = np.clip(glow * (1 - a) * 1.9, 0, 1) ** 1.25 * np.clip((r - .48) / .10, 0, 1); rim = np.exp(-ndi.zoom(ndi.distance_transform_edt(small > .5), P / len(small), order=1)[:P, :P] * s / (34 * k)) * a * np.clip((r - .55) / .08, 0, 1)
air = np.array([.30, .52, 1.0], f); lin += air * (0.34 * out + 0.13 * rim)[..., None]; a = np.clip(a + 0.34 * out * (1 - a), 0, 1)                                     # light in front of the sky, hardly covering it
un = lin / np.maximum(a, 1e-3)[..., None]; un = np.clip(un, 0, 1); srgb = np.where(un <= .0031308, un * 12.92, 1.055 * un ** (1 / 2.4) - .055); o = (np.dstack([srgb, a]) * 255 + .5).astype(np.uint8)
Image.fromarray(o).save('public/assets/market/earth.webp', quality=86, alpha_quality=92, method=5); import os; print(o.shape, os.path.getsize('public/assets/market/earth.webp') // 1024, 'KB')
