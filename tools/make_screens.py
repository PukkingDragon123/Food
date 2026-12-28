"""Sets the old terminals from tools/blender/build_screens.py into the photograph of the hill, with the light and the shadow they
throw on it, and lets it get late. -> public/assets/doorstep/screens.webp      python3 tools/make_screens.py [preview.jpg]"""
import os, sys, cv2, numpy as np
R = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); D = np.load(f'{R}/assets_src/claude/work/screens.npz'); a, b, m, z = (D[k].astype(np.float32) for k in 'abmz'); H, W = m.shape; big = D['sky'].astype(np.float32); hill = cv2.resize(big, (W, H), interpolation=cv2.INTER_AREA if W < big.shape[1] else cv2.INTER_CUBIC)
u = (np.arange(W) + .5) / W; v = (np.arange(H) + .5) / H; lon = np.abs(u - .5) * 360; inside = (b.sum(-1) > 1e-4) & (np.arange(H)[:, None] > H * .5)
hill = hill * np.where(v > .5, .74, .80)[:, None, None]; ratio = np.where(inside[..., None], a / np.maximum(b, 1e-3), 1); warm = np.clip(ratio, 0, 5); ratio = cv2.GaussianBlur(warm, (0, 0), W / 2400); k = m[..., None]; far = np.where(k > .02, z[..., None], 0); far = np.minimum(far, 200)
t = a * .92; air = 1 - np.exp(-np.maximum(far - 10, 0) / 95); haze = np.array([.62, .46, .52], np.float32) * .62; t = t * (1 - air) + haze * air
fade = np.clip((76 - lon) / 8, 0, 1)[None, :, None]; ratio = 1 + (ratio - 1) * fade; im = hill * ratio * (1 - k) + t * k; im = np.maximum(im, 0)
lit = np.maximum(0, t.max(-1, keepdims=True) - .75) * k * t / np.maximum(t.max(-1, keepdims=True), 1e-3); im = im + cv2.GaussianBlur(lit, (0, 0), W / 260) * 1.5 + cv2.GaussianBlur(lit, (0, 0), W / 60) * .9        # what a lit screen does to the evening round it
g = im.mean(-1, keepdims=True); im = g + (im - g) * 1.16; im = im * .92; im = im * (1 + im / 3.2) / (1 + im)
out = np.roll(im, int(round((.25 + 4 / 360) * W)), 1); s = np.where(out <= .0031308, out * 12.92, 1.055 * np.clip(out, 1e-6, 1) ** (1 / 2.4) - .055); s = (np.clip(s, 0, 1) * 255 + .5).astype(np.uint8)[..., ::-1]; f = f'{R}/public/assets/doorstep/screens.webp'; cv2.imwrite(f, s, [cv2.IMWRITE_WEBP_QUALITY, 84]); print(s.shape, os.path.getsize(f) >> 10, 'KB')
if len(sys.argv) > 1: q = np.roll(s, -int(round((.25 + 4 / 360) * W)), 1); cv2.imwrite(sys.argv[1], q[int(H * .20):int(H * .80), int(W * .30):int(W * .70)], [1, 92])
