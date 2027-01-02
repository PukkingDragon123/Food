"""The feather he weighs things against, and a sheet of papyrus.   python3 tools/make_anubis_paper.py   -> public/assets/anubis/feather.webp, papyrus.webp"""
import numpy as np, cv2, os
R = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); O = f'{R}/public/assets/anubis'; os.makedirs(O, exist_ok=True); r = np.random.default_rng(4); K = 4
# an ostrich feather: one soft quill, and barbs that cannot hold themselves up
W, H = 384, 1024; im = np.zeros((H * 2, W * 2), np.float32); al = np.zeros_like(im); sp = lambda t: (W + 46 * np.sin(t * 2.3 + .2) * t, H * 2 - 30 - t * (H * 2 - 190)); N = 1500
order = r.permutation(N)
for n in order:
    t = .10 + .90 * (n / N) ** .92; s = 1 if r.random() < .5 else -1; x, y = sp(t); L = (70 + 250 * np.sin(np.pi * np.clip(.10 + .86 * t, 0, 1)) ** .75) * (.72 + .5 * r.random()); up = .95 - .62 * t + .22 * r.normal() * .5; a = -np.pi / 2 + s * (.95 - .55 * t ** 2 - .34 * t ** 8 + .18 * r.normal()); P = [(x, y)]; cx, cy = x, y; m = 22
    for k in range(m): q = k / m; a += s * (.055 + .07 * q) * (.7 + .6 * r.random() * .8) + .05 * r.normal(); cx += np.cos(a) * L / m; cy += np.sin(a) * L / m; P.append((cx, cy))
    P = np.array(P); v = .66 + .30 * r.random() + .06 * t
    for k in range(m): w = max(1, int(round(4.2 * (1 - k / m) + .6))); c = float(v * (.80 + .22 * k / m)); p0, p1 = [tuple(np.round(z * 8).astype(int)) for z in (P[k], P[k + 1])]; cv2.line(im, p0, p1, c, w, cv2.LINE_AA, 3); cv2.line(al, p0, p1, float(1 - .35 * (k / m) ** 2), w, cv2.LINE_AA, 3)
    if r.random() < .8:                                                          # down, on the barbs
        for k in range(4, m, 1): b = P[k]; d = r.normal(size=2) * 11; cv2.line(im, tuple(np.round(b * 8).astype(int)), tuple(np.round((b + d) * 8).astype(int)), float(v * .96), 1, cv2.LINE_AA, 3); cv2.line(al, tuple(np.round(b * 8).astype(int)), tuple(np.round((b + d) * 8).astype(int)), .62, 1, cv2.LINE_AA, 3)
T = np.linspace(0, .97, 80); Q = np.array([sp(t) for t in T])
for k in range(79): w = max(2, int(round(9 * (1 - T[k]) ** .8 + 1))); [cv2.line(A, tuple(np.round(Q[k] * 8).astype(int)), tuple(np.round(Q[k + 1] * 8).astype(int)), c, w_, cv2.LINE_AA, 3) for A, c, w_ in ((im, .62, w + 2), (al, 1., w + 2), (im, .90, max(1, w - 1)))]
im, al = [cv2.resize(x, (W, H), interpolation=cv2.INTER_AREA) for x in (im, al)]; f = cv2.GaussianBlur(im * al, (0, 0), 6) / np.maximum(1e-3, cv2.GaussianBlur(al, (0, 0), 6)); im = np.where(al > .02, im, f); c = np.clip(im, 0, 1)[..., None] * np.array([.93, .97, 1.0]); cv2.imwrite(f'{O}/feather.webp', (np.dstack([c, np.clip(al * 1.15, 0, 1)]) * 255).astype(np.uint8), [cv2.IMWRITE_WEBP_QUALITY, 86])
# papyrus: strips of pith, one layer across and one along, hammered together
W, H = 1080, 1480; n1 = lambda h, w, s: cv2.resize(r.random((max(2, int(h / s[0])), max(2, int(w / s[1])))).astype(np.float32), (w, h), interpolation=cv2.INTER_CUBIC)
fib = sum(n1(H, W, (a, b)) * k for a, b, k in ((2.2, 210, .36), (5, 420, .26), (1.3, 90, .22), (16, 700, .16))); fiv = sum(n1(H, W, (b, a)) * k for a, b, k in ((2.4, 240, .5), (7, 520, .5))); strip = np.zeros((H, W), np.float32); y = 0
while y < H: h = int(r.integers(54, 88)); strip[y:y + h] = r.normal() * .028; strip[y:y + 3] -= .060; y += h
x = 0
while x < W: w = int(r.integers(60, 96)); strip[:, x:x + 3] -= .022; x += w
cloud = n1(H, W, (260, 300)) * .6 + n1(H, W, (90, 120)) * .4; v = .5 + (fib - .5) * .62 + (fiv - .5) * .13 + strip + (cloud - .5) * .16; dark = n1(H, W, (3, 130)); v -= .20 * np.clip((dark - .80) / .1, 0, 1); c = np.array([.33, .55, .72]) + (v[..., None] - .5) * np.array([.44, .50, .50]); cv2.imwrite(f'{O}/papyrus.webp', (np.clip(c, 0, 1) * 255).astype(np.uint8), [cv2.IMWRITE_WEBP_QUALITY, 84]); print([(f, os.path.getsize(f'{O}/{f}') >> 10) for f in os.listdir(O)])
