"""Flat pictures for Rowan's recipe -> assets_src/dirt/: the painted lid (also public/assets/dirt/lid*.webp, it curls in the game), the stencil on the side, a biscuit from above."""
import numpy as np, os
from PIL import Image, ImageDraw, ImageFont, ImageFilter
from scipy.ndimage import gaussian_filter as G, zoom
R = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); A = f'{R}/assets_src/dirt/'; P = f'{R}/public/assets/dirt/'; os.makedirs(A, exist_ok=True); os.makedirs(P, exist_ok=True); rng = np.random.default_rng(4)
F = lambda n, s: ImageFont.truetype(f'{R}/assets_src/fonts/{n}', s)
def fbm(h, w, s, o=5):
    a = np.zeros((h, w)); k = 1.
    for i in range(o): n = rng.normal(size=(max(2, int(h / s) + 2), max(2, int(w / s) + 2))); a += k * zoom(n, (h / n.shape[0], w / n.shape[1]), order=3)[:h, :w]; k *= .55; s = max(1.5, s / 2.1)
    return (a - a.mean()) / a.std()
ss = lambda x, a, b: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))
def text(w, h, rows):                                                            # (words, size, x, y, letter gap) in stencil: straight cuts through a slab face
    im = Image.new('L', (w, h), 0); d = ImageDraw.Draw(im)
    for t, s, cx, cy, gap in rows:
        f = F('YoungSerif-Regular.ttf', s); L = [f.getlength(c) + gap for c in t]; x = cx - (sum(L) - gap) / 2
        for c, l in zip(t, L):
            d.text((x, cy), c, font=f, fill=255, anchor='ls')
            if c.isalpha() and s > 30: b = d.textbbox((x, cy), c, font=f, anchor='ls'); m = (b[0] + b[2]) / 2; d.rectangle((m - s * .022, b[1] - 2, m + s * .022, b[3] + 2), fill=0)
            x += l
    return np.asarray(im, float) / 255
def rr(h, w, m, r):                                                              # signed distance to a rounded rectangle, inside negative
    y, x = np.mgrid[0:h, 0:w]; qx = abs(x - w / 2 + .5) - (w / 2 - m - r); qy = abs(y - h / 2 + .5) - (h / 2 - m - r); return np.hypot(np.maximum(qx, 0), np.maximum(qy, 0)) + np.minimum(np.maximum(qx, qy), 0) - r
def lid():
    w, h = 1024, 732; n1, n2, n3 = fbm(h, w, 180), fbm(h, w, 26), fbm(h, w, 5, 3); base = np.array([.345, .358, .205]) * (1 + .055 * n1 + .035 * n2)[..., None]
    t = text(w, h, [('BISCUIT', 142, w / 2, 372, 12), ('DRY. VERY DRY.', 48, w / 2, 452, 7), ('12 PIECES', 40, w / 2, 172, 9), ('turn the key', 38, w / 2, 612, 3)]); ink = G(t, .8) * ss(n2 * .5 + n3 * .35, -1.75, -.55)
    base = base * (1 - ink[..., None] * .92) + np.array([.88, .82, .62]) * ink[..., None] * .92
    d = rr(h, w, 6, 104); H = ss(d, -46, -34) * (1 - ss(d, -34, -22)) * 1.4 - ss(d, -96, -88) * (1 - ss(d, -88, -80)) * .9; edge = ss(H + .16 * n2, .95, 1.35) + ss(d + 6 * n2, -13, -3)
    scr = np.zeros((h, w)); im = Image.new('L', (w, h), 0); q = ImageDraw.Draw(im)
    for _ in range(46): x, y, a, l = rng.random() * w, rng.random() * h, rng.normal(.25, .7), rng.gamma(2., 26); q.line((x, y, x + np.cos(a) * l, y + np.sin(a) * l), fill=int(rng.integers(70, 230)), width=int(rng.integers(1, 3)))
    scr = G(np.asarray(im, float) / 255, .5); chip = np.clip(edge * .85 + scr * .8 + ss(n2 + .5 * n1 + .35 * n3, 2.35, 2.75), 0, 1); rust = np.clip(ss(n1 * .7 + n2 * .5, 1.35, 2.1) * .55 + G(chip, 5) * .8 * ss(n2, -.2, 1.), 0, 1) * (1 - chip * .7)
    base = base * (1 - chip[..., None]) + (np.array([.46, .44, .39]) * (1 + .1 * n3[..., None])) * chip[..., None]; base = base * (1 - rust[..., None] * .75) + np.array([.24, .115, .05]) * rust[..., None] * .75; base *= (1 - .30 * ss(-abs(d + 50), -16, 0) * (H < .3))[..., None]
    ro = np.clip(.70 - .32 * chip + .22 * rust + .05 * n2, .25, 1); me = chip * .85; HH = G(H * 7 + ink * .5 - chip * .6 + n3 * .10, 1.2); gy, gx = np.gradient(HH); nn = np.dstack([-gx, gy, np.ones_like(gx)]); nn /= np.linalg.norm(nn, axis=2, keepdims=True); al = 1 - ss(d, -.8, .8)
    s = lambda a, f, m='RGB': Image.fromarray((np.clip(a, 0, 1) * 255).astype(np.uint8), m).save(P + f, quality=88, method=6)
    s(np.dstack([base ** (1 / 1.35), al]), 'lid.webp', 'RGBA'); s(nn * .5 + .5, 'lid_n.webp'); s(np.dstack([np.ones_like(ro), ro, me]), 'lid_orm.webp')
def side():
    w, h = 1024, 256; t = text(w, h, [('BISCUIT, ARMY', 104, w / 2, 128, 8), ('KEEP DRY', 58, w / 2, 212, 10)]); Image.fromarray((G(t, .7) * 255).astype(np.uint8)).save(A + 'side.png')
def pack():                                                                    # a sweet ration: sand-coloured laminate, crimped seals, creased by a pocket
    w, h = 704, 1024; n1, n2, n3 = fbm(h, w, 220), fbm(h, w, 30), fbm(h, w, 5, 3); y, x = np.mgrid[0:h, 0:w]; base = np.array([.600, .478, .300]) * (1 + .035 * n1 + .025 * n2)[..., None]
    t = text(w, h, [('RATION, SWEET', 50, w / 2, 330, 5), ('JELLY', 142, w / 2, 512, 12), ('WORMS', 116, w / 2, 640, 8), ('5 PIECES. SOUR.', 46, w / 2, 748, 5), ('eat last', 40, w / 2, 852, 3)]); im = Image.fromarray((t * 255).astype(np.uint8)); d = ImageDraw.Draw(im); d.rectangle((120, 372, w - 120, 378), fill=255); d.rectangle((120, 782, w - 120, 788), fill=255)
    for k in range(18): d.rectangle((44 + k * 35, 128, 44 + k * 35 + 18, 132), fill=235)
    d.text((w / 2, 178), 'TEAR HERE', font=F('YoungSerif-Regular.ttf', 34), fill=235, anchor='ms'); ink = G(np.asarray(im, float) / 255, .8) * ss(n2 * .5 + n3 * .4, -1.9, -.7); base = base * (1 - ink[..., None] * .93) + np.array([.120, .078, .042]) * ink[..., None] * .93
    seal = np.maximum(1 - ss(np.minimum(x, w - x), 26, 36), np.maximum(1 - ss(y, 96, 108), 1 - ss(h - y, 60, 72))); rib = np.where((y < 104) | (y > h - 68), np.sin(y * 2 * np.pi / 12), np.sin(x * 2 * np.pi / 12)) * seal
    c1, c2 = fbm(h, w, 150, 4), fbm(h, w, 60, 4); cr = np.exp(-(c1 / .085) ** 2) * .9 + np.exp(-(c2 / .10) ** 2) * .5; HH = G(cr * 5.2 * (1 - .6 * seal) + rib * 1.6 + n3 * .08, 1.3); gy, gx = np.gradient(HH); nn = np.dstack([-gx, gy, np.ones_like(gx)]); nn /= np.linalg.norm(nn, axis=2, keepdims=True)
    wear = G(cr, .8) * ss(n2, .1, 1.3) * .5; base = base * (1 - wear[..., None]) + np.array([.80, .70, .52]) * wear[..., None]; base *= (1 - .10 * seal * (rib < 0))[..., None]
    s = lambda a, f: Image.fromarray((np.clip(a, 0, 1) * 255).astype(np.uint8)).save(P + f, quality=88, method=6); s(base ** (1 / 1.25), 'pack.webp'); s(nn * .5 + .5, 'pack_n.webp')
lid(); side(); pack()
