"""Puts the water into the picture tools/blender/build_sea.py took of the sea floor: what is further away is bluer and paler, light
comes down in shafts, and the surface shines far above. -> public/assets/doorstep/sea.webp"""
import os, sys, cv2, numpy as np
R = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); d = np.load(f'{R}/assets_src/diver/sea.npz'); c, z = d['c'].copy(), d['z'].copy(); H, W = z.shape; z = np.where(z > 1e4, 60, z)
u = (np.arange(W) + .5) / W; v = (np.arange(H) + .5) / H; lon = (u - .5) * 2 * np.pi; lat = (.5 - v) * np.pi; up = np.sin(lat)[:, None]; dx = np.cos(lat)[:, None] * np.sin(lon)[None]; dy = np.cos(lat)[:, None] * np.cos(lon)[None]
away = np.exp(-np.maximum(0, z - 1.0)[..., None] * np.array([.20, .080, .070], np.float32))
t = np.clip(up * .5 + .5, 0, 1) + np.zeros((H, W)); lo, mid, hi = (np.array(q, np.float32) for q in ((.006, .058, .082), (.020, .185, .215), (.26, .70, .66))); s1 = np.clip((t - .30) / .32, 0, 1)[..., None]; s2 = (np.clip((t - .60) / .36, 0, 1) ** 1.5)[..., None]; deep = lo + (mid - lo) * s1 + (hi - mid) * s2
# shafts: slices of a slow noise over the direction the light falls in, seen from below
rng = np.random.default_rng(4); a = np.arctan2(dx + .24 * (1 - up), dy + .10) * 1.0; k = sum(w * np.interp(a * f + p, np.arange(-60, 60), rng.random(120)) for f, w, p in ((9, .5, 2), (21, .3, 7), (43, .2, 1))); ray = np.clip((k - .50) / .30, 0, 1) ** 1.6 * np.clip((up + .16) / .55, 0, 1) * np.clip(1.15 - up, 0, 1); thick = 1 - np.exp(-np.maximum(0, z - 1.5) * .10); deep = deep + (ray * .26)[..., None] * np.array([.45, 1.0, .88], np.float32)
im = c * away + deep * (1 - np.exp(-np.maximum(0, z - .6) * .125))[..., None] + (ray * thick * .05)[..., None]
# the surface, a long way up: a bright moving ceiling with a window in it
q = np.clip((up - .55) / .4, 0, 1)
if q.max() > 0: px, py = dx / np.maximum(up, .2) * 5, dy / np.maximum(up, .2) * 5; w = np.sin(px * 2.1 + 1.6 * np.sin(py * 1.3)) + np.sin(py * 2.7 + 1.3 * np.sin(px * 1.9 + 2)); im = im + (q * (z > 50) * (.06 + .16 * np.clip(1 - np.abs(w) * .9, 0, 1) ** 3))[..., None] * np.array([.75, 1, .92], np.float32)
b = cv2.GaussianBlur(np.maximum(0, im - .55), (0, 0), W / 260); im = im + .55 * b; g = im.mean(-1, keepdims=True); im = g + (im - g) * 1.04; im = im * .80; im = im * (1 + im / 2.2) / (1 + im)
side = np.clip((78 - np.abs(np.degrees(lon))) / 6, 0, 1)[None, :, None]; im = im * side + np.array([.03, .20, .21], np.float32) * (1 - side); im = np.roll(im, int(round((.25 + 11 / 360) * W)), 1)
srgb = np.where(im <= .0031308, im * 12.92, 1.055 * np.clip(im, 1e-6, 1) ** (1 / 2.4) - .055); out = (np.clip(srgb, 0, 1) * 255 + .5).astype(np.uint8)[..., ::-1]; cv2.imwrite(f'{R}/public/assets/doorstep/sea.webp', out, [cv2.IMWRITE_WEBP_QUALITY, 86]); print(out.shape, os.path.getsize(f'{R}/public/assets/doorstep/sea.webp') >> 10, 'KB')
if len(sys.argv) > 1: m = np.roll(out, -int(round(.25 * W)), 1); cv2.imwrite(sys.argv[1], m[int(H * .12):int(H * .80), int(W * .28):int(W * .72)], [1, 90])
