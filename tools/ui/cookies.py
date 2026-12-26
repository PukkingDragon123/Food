"""Iced biscuits for the interface, as sculpted relief: every plaque, dial and letter is a baked cookie with flooded
royal icing and piped borders. This step only shapes them (height + which part is dough, icing or piping); Blender
(tools/blender/build_ui.py) turns the relief into a mesh, dresses it and photographs it.
    python3 tools/ui/cookies.py [name ...]   ->  assets_src/ui/<name>.npz
"""
import os, sys
import numpy as np
from PIL import Image, ImageDraw, ImageFont
from scipy import ndimage as ndi

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
OUT = os.path.join(ROOT, 'assets_src', 'ui'); os.makedirs(OUT, exist_ok=True)
FONT = lambda n: os.path.join(ROOT, 'assets_src', 'fonts', n + '.ttf')
BOMB, POP = FONT('CherryBombOne-Regular'), FONT('MochiyPopPOne-Regular')
G = 2.0                      # grid points per interface pixel (photographed at 2x)


def noise(shape, scale, seed):
    r = np.random.default_rng(seed); h, w = shape; k = max(2, int(scale * G))
    a = r.normal(size=(h // k + 4, w // k + 4)).astype(np.float32)
    z = ndi.zoom(a, k, order=3)[k:k + h, k:k + w]
    return z / (np.abs(z).max() + 1e-6)


def sdf(mask):
    """signed distance in interface px, + inside, from an antialiased 0..1 mask drawn at 4x"""
    m = mask > 0.5
    return (ndi.distance_transform_edt(m) - ndi.distance_transform_edt(~m)).astype(np.float32)


def raster(w, h, draw, ss=3):
    """draw(ImageDraw, s) at 4x; the distance field is taken there and brought down, so edges stay smooth"""
    im = Image.new('L', (int(w * ss * G), int(h * ss * G)), 0); draw(ImageDraw.Draw(im), ss * G, im)
    d = sdf(np.asarray(im, np.float32) / 255) / (ss * G)
    H, W = int(h * G), int(w * G)
    return ndi.gaussian_filter(d, ss * 0.6)[ss // 2::ss, ss // 2::ss][:H, :W]


def dome(d, r, h):                                                  # a rounded shoulder: 0 at the edge, h from r inwards
    t = np.clip(d / r, 0, 1); return h * np.sqrt(np.clip(1 - (1 - t) ** 2, 0, 1))


def rrect(w, h, pad, r):
    y, x = np.mgrid[0:int(h * G), 0:int(w * G)].astype(np.float32) / G + 0.5 / G
    qx, qy = np.abs(x - w / 2) - (w / 2 - pad - r), np.abs(y - h / 2) - (h / 2 - pad - r)
    return r - np.hypot(np.maximum(qx, 0), np.maximum(qy, 0)) - np.minimum(np.maximum(qx, qy), 0)


def rrect_path(w, h, inset, r, step):
    """points and headings along a rounded rectangle, evenly spaced, for piping"""
    x0, y0, x1, y1 = inset, inset, w - inset, h - inset; P = []
    def line(a, b):
        n = max(2, int(np.hypot(b[0] - a[0], b[1] - a[1]) * 3)); [P.append((a[0] + (b[0] - a[0]) * i / n, a[1] + (b[1] - a[1]) * i / n)) for i in range(n)]
    def arc(cx, cy, a0):
        n = max(3, int(r * 5)); [P.append((cx + r * np.cos(a0 + np.pi / 2 * i / n), cy + r * np.sin(a0 + np.pi / 2 * i / n))) for i in range(n)]
    line((x0 + r, y0), (x1 - r, y0)); arc(x1 - r, y0 + r, -np.pi / 2); line((x1, y0 + r), (x1, y1 - r)); arc(x1 - r, y1 - r, 0)
    line((x1 - r, y1), (x0 + r, y1)); arc(x0 + r, y1 - r, np.pi / 2); line((x0, y1 - r), (x0, y0 + r)); arc(x0 + r, y0 + r, np.pi)
    return even(np.array(P + P[:1]), step)


def even(P, step):
    s = np.r_[0, np.cumsum(np.hypot(*np.diff(P, axis=0).T))]; n = max(3, int(round(s[-1] / step))); t = np.arange(n) / n * s[-1]
    x, y = np.interp(t, s, P[:, 0]), np.interp(t, s, P[:, 1])
    return np.c_[x, y, np.arctan2(np.roll(y, -1) - np.roll(y, 1), np.roll(x, -1) - np.roll(x, 1))]


class Relief:
    def __init__(self, name, w, h):
        self.name, self.w, self.h = name, w, h; s = (int(h * G), int(w * G))
        self.z = np.zeros(s, np.float32); self.ice = np.zeros(s, np.float32); self.pipe = np.zeros(s, np.float32); self.tint = np.zeros(s, np.float32); self.d = None

    def dough(self, d, thick=17, r=13, seed=1, scallop=0, wob=1.5):
        """the biscuit: an uneven baked edge, a slightly risen middle, pits and blisters"""
        s = d.shape; d = d + noise(s, 46, seed) * wob + noise(s, 15, seed + 1) * wob * 0.42
        self.d = d
        self.z = dome(d, r, thick) + (noise(s, 60, seed + 2) * 1.6 + noise(s, 11, seed + 3) * 0.7) * np.clip(d / 16, 0, 1)
        inn = np.clip(d / 6, 0, 1); pits = noise(s, 7, seed + 4); self.z -= np.clip(pits - 0.36, 0, 1) * 6.5 * inn
        self.z += noise(s, 4, seed + 6) * 0.55 * inn + noise(s, 2.2, seed + 7) * 0.3 * inn                        # crumb
        c = np.abs(noise(s, 30, seed + 8)) + np.abs(noise(s, 9, seed + 9)) * 0.25; self.z -= np.clip(0.035 - c, 0, 1) * 70 * inn    # hairline cracks from the oven
        return self

    def icing(self, d, h=9.5, r=11, seed=5, wob=1.1, tint=0, dish=1.2):
        """flooded royal icing: a rounded lip where it stopped running, a faint dip where it settled"""
        s = d.shape; d = d + noise(s, 34, seed) * wob
        t = dome(d, r, h) - dish * np.clip((d - r) / 26, 0, 1) + noise(s, 70, seed + 1) * 0.5 * np.clip(d / 12, 0, 1)
        base = ndi.gaussian_filter(self.z, 5 * G); on = np.clip(d * 1.1 + 0.4, 0, 1)
        self.z = np.where(d > 0, np.maximum(self.z * (1 - on) + base * on + t, self.z * (d < 1.2)), self.z); self.ice = np.maximum(self.ice, on)
        self.tint = np.where(d > -2, tint, self.tint); return self

    def bead(self, x, y, a, L, W, H, ridges=0, tail=0.62, tint=None):
        """one squeeze of the bag: fat where it started, drawn out to a tail; ridges come from a star tip"""
        R = int((L + W) * G) + 3; xi, yi = int(x * G), int(y * G); H0, W0 = self.z.shape
        y0, y1, x0, x1 = max(0, yi - R), min(H0, yi + R), max(0, xi - R), min(W0, xi + R)
        if y1 <= y0 or x1 <= x0: return
        gy, gx = np.mgrid[y0:y1, x0:x1].astype(np.float32); gx, gy = gx / G - x, gy / G - y
        u, v = gx * np.cos(a) + gy * np.sin(a), -gx * np.sin(a) + gy * np.cos(a)
        t = np.clip((u + L * 0.5) / L, 0, 1); w = W * (1 - tail * t ** 1.3); q = 1 - (v / w) ** 2 - np.where(u < 0, (u / (L * 0.5)) ** 2, (u / (L * 0.62)) ** 2)
        m = q > 0; hh = H * np.sqrt(np.clip(q, 0, 1)) * (1 - 0.35 * t)
        if ridges: hh *= 1 + 0.13 * np.cos(np.arcsin(np.clip(v / w, -1, 1)) * ridges + u * 0.18)
        sl = np.s_[y0:y1, x0:x1]; top = self.base[sl] + hh
        self.z[sl] = np.where(m, np.maximum(self.z[sl], top), self.z[sl]); self.pipe[sl] = np.where(m, np.maximum(self.pipe[sl], np.clip(q * 6, 0, 1)), self.pipe[sl])
        if tint is not None: self.tint[sl] = np.where(m, tint, self.tint[sl])

    def shells(self, path, L=17, W=8, H=8.5, ridges=7, seed=9, tint=None):
        r = np.random.default_rng(seed); self.base = ndi.gaussian_filter(self.z, 3 * G)
        for x, y, a in path: self.bead(x, y, a, L * r.uniform(0.94, 1.08), W * r.uniform(0.93, 1.07), H * r.uniform(0.92, 1.08), ridges, tint=tint)
        return self

    def dots(self, path, R=4.2, H=4.6, seed=9, tint=None):
        r = np.random.default_rng(seed); self.base = ndi.gaussian_filter(self.z, 3 * G)
        for x, y, a in path: k = r.uniform(0.9, 1.12); self.bead(x, y, a, R * 2 * k, R * k, H * k, 0, tail=0.0, tint=tint)
        return self

    def line(self, d, r=2.6, h=3.4, tint=None):
        """a piped line along the zero of |d|"""
        q = np.clip(1 - (d / r) ** 2, 0, 1); b = ndi.gaussian_filter(self.z, 2 * G)
        self.z = np.where(q > 0, np.maximum(self.z, b + h * np.sqrt(q)), self.z); self.pipe = np.maximum(self.pipe, np.clip(q * 4, 0, 1))
        if tint is not None: self.tint = np.where(q > 0, tint, self.tint)
        return self

    def sprinkles(self, n, inside, seed=4, tints=(1, 2, 3, 7, 5), L=9.5, W=1.75, gap=11):
        """sugar strands, thrown by hand: never touching, thinning toward where words go (inside: 0..1 chance map)"""
        r = np.random.default_rng(seed); self.base = ndi.gaussian_filter(self.z, 1.2 * G); H, W_ = self.z.shape; put = []
        for _ in range(n * 60):
            if len(put) >= n: break
            x, y = r.uniform(0, self.w), r.uniform(0, self.h); yi, xi = min(H - 1, int(y * G)), min(W_ - 1, int(x * G))
            if r.random() > inside[yi, xi] or any((x - a) ** 2 + (y - b) ** 2 < gap * gap for a, b in put): continue
            put.append((x, y)); self.bead(x, y, r.uniform(0, 6.28), L * r.uniform(0.8, 1.15), W, 2.5, 0, tail=0.0, tint=int(r.choice(tints)))
        return self

    def save(self):
        z = ndi.gaussian_filter(self.z, 0.55 * G / 2); self.z = np.where(self.d > 3, z, self.z)
        np.savez_compressed(os.path.join(OUT, self.name + '.npz'), z=self.z, d=self.d, ice=self.ice, pipe=self.pipe, tint=self.tint, w=self.w, h=self.h, G=G); print('shape', self.name, self.z.shape)


def scallop(d, path_len, amp, w, h, pad, r, n):
    """push the edge in and out in n even petals round a rounded rectangle"""
    y, x = np.mgrid[0:d.shape[0], 0:d.shape[1]].astype(np.float32) / G
    P = rrect_path(w, h, pad, r, 0.35); from scipy.spatial import cKDTree
    _, i = cKDTree(P[:, :2]).query(np.c_[x.ravel(), y.ravel()]); s = (i / len(P)).reshape(d.shape)
    return d - amp * (1 - np.abs(np.sin(np.pi * n * s)) ** 0.7)


def letters(text, size, font, w, h, jit=0, rot=0, seed=3, track=0, cy=None):
    """each letter set on its own, a little up, a little down, a little turned"""
    r = np.random.default_rng(seed)
    def draw(dr, s, im):
        f = ImageFont.truetype(font, int(size * s)); adv = [f.getlength(c) + track * s for c in text]; x = (w * s - sum(adv)) / 2; base = (cy or h / 2) * s
        for i, c in enumerate(text):
            if c != ' ':
                g = Image.new('L', (int(size * 2 * s), int(size * 2 * s)), 0); ImageDraw.Draw(g).text((g.width / 2, g.height / 2), c, font=f, fill=255, anchor='mm' if font != BOMB else 'ms')
                g = g.rotate(r.uniform(-rot, rot), resample=Image.BICUBIC); oy = (0 if font != BOMB else size * 0.3 * s)
                im.paste(255, (int(x + adv[i] / 2 - g.width / 2), int(base - g.height / 2 + oy + r.uniform(-jit, jit) * s)), g)
            x += adv[i]
    return raster(w, h, draw)


# ------------------------------------------------------------------ the set
def title():
    w, h = 1400, 340; d = letters('Crumbcraft', 214, BOMB, w, h, jit=9, rot=5, seed=12, track=7)
    a = Relief('title', w, h).dough(d + 20, thick=25, r=17, seed=2, wob=2.4); a.icing(d + 2, h=17, r=18, seed=6, tint=0, dish=0)
    a.sprinkles(120, np.clip((d - 7) / 5, 0, 1), seed=3, L=10, W=2.0, gap=15)
    return a.save()

def word(name, text, size=96, tint=1):
    w = int(ImageFont.truetype(BOMB, size).getlength(text) + len(text) * 5 + 90); h = int(size * 1.75)
    d = letters(text, size, BOMB, w, h, jit=5, rot=7, seed=len(text) + 4, track=5)
    Relief(name, w, h).dough(d + 12, thick=15, r=11, seed=4, wob=1.5).icing(d + 1, h=9, r=10, seed=8, tint=tint, dish=0).save()

def button(name, w, h, tint):
    r = h * 0.36; d = rrect(w, h, 12, r); n = int(round((2 * (w + h) - 8 * 12 - 1.7 * r) / 25))
    a = Relief(name, w, h).dough(scallop(d, 0, 7.5, w, h, 12, r, n), seed=len(name), thick=18)
    a.icing(d - 17, seed=len(name) + 3, tint=tint); a.dots(rrect_path(w, h, 12 + 25, r - 25 + 4, 11.5), R=3.3, H=4.2, tint=4)
    y, x = np.mgrid[0:d.shape[0], 0:d.shape[1]] / G; side = np.clip(np.abs(x - w / 2) / (w / 2) * 2.2 - 1.15, 0, 1)
    a.sprinkles(int(w / 15), side * (d > 36), seed=len(name) + 1, tints=[t for t in (4, 2, 3, 7, 5, 1) if t != tint]); a.save()

def panel(name, w, h, pad=12, r=54, tint=0, shell=True):
    d = rrect(w, h, pad, r); a = Relief(name, w, h).dough(d, seed=len(name) + 7, thick=20, wob=1.8); a.icing(d - 15, seed=3, tint=tint, h=8)
    if shell: a.shells(rrect_path(w, h, pad + 17, r - 17, 14.5), L=21, W=8.8, H=10.5, ridges=8, tint=4)
    a.save()

def speech():
    w, h = 460, 230; d = rrect(w, h, 14, 62); Relief('speech', w, h).dough(d, seed=21, thick=16, wob=2.2).icing(d - 9, seed=5, tint=0, h=8, wob=1.8).save()
    w, h = 92, 84
    def drop(dr, s, im): dr.polygon([(16 * s, 8 * s), (74 * s, 8 * s), (22 * s, 72 * s)], fill=255); dr.ellipse([14 * s, 60 * s, 30 * s, 76 * s], fill=255)
    d = raster(w, h, drop); Relief('speech_tail', w, h).dough(d + 4, seed=22, thick=16, wob=1.0, r=11).icing(d - 4, seed=5, tint=0, h=8, wob=0.8).save()

def hint():
    w, h = 300, 92; d = rrect(w, h, 10, 34); Relief('hint', w, h).dough(d, seed=31, thick=14, r=10, wob=1.4).icing(d - 6, seed=7, tint=0, h=6, wob=1.2).save()
    Relief('hint_cocoa', w, h).dough(d, seed=33, thick=14, r=10, wob=1.4).icing(d - 6, seed=9, tint=5, h=6, wob=1.2).save()

def circle(w, h, R):
    y, x = np.mgrid[0:int(h * G), 0:int(w * G)].astype(np.float32) / G + 0.5 / G; dx, dy = x - w / 2, y - h / 2
    return R - np.hypot(dx, dy), np.arctan2(dy, dx), x, y

def cpath(cx, cy, R, step): n = int(round(2 * np.pi * R / step)); a = np.arange(n) / n * 2 * np.pi; return np.c_[cx + R * np.cos(a), cy + R * np.sin(a), a + np.pi / 2]

def rounds():
    for nm, tint in (('chip', 0), ('chip_now', 1), ('chip_done', 3), ('chip_honey', 2)):
        w = h = 132; d, a, _, _ = circle(w, h, 58); s = d - 6 * (1 - np.abs(np.sin(a * 7)) ** 0.7)
        Relief(nm, w, h).dough(s, seed=41 + tint, thick=16).icing(d - 15, seed=9 + tint, tint=tint, h=7).save()
    # a check mark in one squeeze
    w = h = 90
    def chk(dr, s, im): dr.line([(20 * s, 48 * s), (38 * s, 66 * s), (72 * s, 24 * s)], fill=255, width=int(13 * s), joint='curve'); [dr.ellipse([(x - 6.5) * s, (y - 6.5) * s, (x + 6.5) * s, (y + 6.5) * s], fill=255) for x, y in ((20, 48), (38, 66), (72, 24))]
    d = raster(w, h, chk); r = Relief('check', w, h); r.d = d; r.icing(d, h=11, r=8, seed=2, wob=0.8, tint=4, dish=0); r.save()
    for nm, tint in (('star', 2), ('star_off', 5)):
        w = h = 120; _, a, x, y = circle(w, h, 50); rad = np.hypot(x - 60, y - 60); a = a + np.pi / 2; k = np.abs(((a / (2 * np.pi) * 5) % 1) - 0.5) * 2
        d = (24 + 28 * k ** 1.15 - rad) * 0.72; d = ndi.gaussian_filter(d, 2.4)
        Relief(nm, w, h).dough(d + 4, seed=51, thick=15, r=11, wob=1.1).icing(d - 4, seed=6, tint=tint, h=8, r=8, wob=0.8, dish=0).save()
    def heart(dr, s, im): dr.ellipse([18 * s, 22 * s, 62 * s, 66 * s], fill=255); dr.ellipse([58 * s, 22 * s, 102 * s, 66 * s], fill=255); dr.polygon([(22 * s, 56 * s), (98 * s, 56 * s), (60 * s, 100 * s)], fill=255); dr.ellipse([36 * s, 34 * s, 84 * s, 80 * s], fill=255)
    d = raster(120, 120, heart); d = ndi.gaussian_filter(d, 1.5); Relief('heart', 120, 120).dough(d + 5, seed=52, thick=15, r=11, wob=1.1).icing(d - 3, seed=6, tint=1, h=9, r=9, wob=0.8, dish=0).save()
    # the coin: a foil-pressed chocolate, milled edge, a yen sign
    w = h = 150; d, a, _, _ = circle(w, h, 66); y_ = letters('¥', 92, POP, w, h); r = Relief('coin', w, h); r.d = d; r.z = dome(d + 0.35 * np.cos(a * 64) * 2, 6, 13); r.z += 4 * np.exp(-((d - 8) / 3.0) ** 2) + dome(y_, 5, 5.5); r.z += noise(r.z.shape, 24, 8) * 0.8 + noise(r.z.shape, 8, 5) * 0.35
    r.tint[:] = 6; r.ice[:] = 1; r.save()

def dial():
    """the timing dial: a biscuit ring with a groove; the sweet zone is the same ring flooded in another colour"""
    w = h = 520; d, a, x, y = circle(w, h, 246); ring = np.minimum(d, 62 - d); s = np.minimum(d - 5 * (1 - np.abs(np.sin(a * 21)) ** 0.7), 62 - d)
    b = Relief('dial', w, h).dough(s, seed=61, thick=20, r=12); b.icing(ring - 14, seed=6, tint=5, h=4, r=5, dish=1.4); b.save()
    for nm, tint in (('dial_good', 3), ('dial_best', 2), ('dial_bad', 1)):
        g = Relief(nm, w, h); g.d = ring - 15; g.icing(ring - 15, seed=7 + tint, tint=tint, h=11, r=8, wob=0.9, dish=0.6); g.save()

def bar():
    w, h = 460, 74; d = rrect(w, h, 8, 28); a = Relief('bar', w, h).dough(d, seed=71, thick=16, r=11); a.icing(d - 11, seed=3, tint=5, h=3.5, r=5, dish=1.5); a.save()
    f = Relief('bar_fill', w, h); f.d = d - 13; f.icing(d - 13, seed=8, tint=1, h=10, r=8, wob=0.8); f.save()

def guides():
    """what points at things: a ring of piped rosettes, and one bead of icing for trails"""
    w = h = 200; d, a, x, y = circle(w, h, 84); r = Relief('spot', w, h); r.d = np.full(d.shape, -9.0, np.float32); q = cpath(100, 100, 82, 17.4); r.base = np.zeros_like(d)
    for i, (px, py, t) in enumerate(q): r.bead(px, py, t, 19, 8.2, 11, 8, tint=[4, 1][i % 2])
    r.d = ndi.gaussian_filter((r.pipe > 0).astype(np.float32), 0.6) * 4 - 2; r.save()
    w = h = 44; r = Relief('dot', w, h); r.base = np.zeros((int(h * G), int(w * G)), np.float32); r.bead(22, 22, 0.4, 26, 13, 13, 8, tail=0.1, tint=4); r.d = ndi.gaussian_filter((r.pipe > 0).astype(np.float32), 0.6) * 4 - 2; r.save()

def paw():
    """the pointer: a cat's paw biscuit, white icing, raspberry pads"""
    w = h = 128
    def body(dr, s, im): dr.ellipse([30 * s, 50 * s, 98 * s, 112 * s], fill=255); [dr.ellipse([(x - r) * s, (y - r * 1.18) * s, (x + r) * s, (y + r * 1.18) * s], fill=255) for x, y, r in ((31, 52, 14), (52, 32, 15), (77, 32, 15), (98, 52, 14))]
    def pads(dr, s, im): dr.polygon([(64 * s, 64 * s), (84 * s, 88 * s), (44 * s, 88 * s)], fill=255); [dr.ellipse([(x - r) * s, (y - r) * s, (x + r) * s, (y + r) * s], fill=255) for x, y, r in ((50, 88, 9), (78, 88, 9), (64, 72, 10), (64, 88, 9))]; [dr.ellipse([(x - r) * s, (y - r * 1.2) * s, (x + r) * s, (y + r * 1.2) * s], fill=255) for x, y, r in ((32, 53, 5.6), (52, 33, 6.2), (77, 33, 6.2), (97, 53, 5.6))]
    d = ndi.gaussian_filter(raster(w, h, body), 2.2); q = ndi.gaussian_filter(raster(w, h, pads), 1.6)
    a = Relief('paw', w, h).dough(d + 5, seed=91, thick=14, r=10, wob=0.8).icing(d - 1, seed=6, tint=0, h=9, r=11, wob=0.5, dish=0); a.icing(q, seed=7, tint=1, h=5, r=5, wob=0.2, dish=0); a.save()

def arrow():
    w = h = 120
    def dr_(dr, s, im): dr.line([(34 * s, 60 * s), (88 * s, 60 * s)], fill=255, width=int(17 * s)); dr.line([(60 * s, 32 * s), (32 * s, 60 * s), (60 * s, 88 * s)], fill=255, width=int(17 * s), joint='curve'); [dr.ellipse([(x - 8.5) * s, (y - 8.5) * s, (x + 8.5) * s, (y + 8.5) * s], fill=255) for x, y in ((88, 60), (60, 32), (32, 60), (60, 88))]
    d = raster(w, h, dr_); Relief('back', w, h).dough(d + 9, seed=81, thick=14, r=10, wob=1.0).icing(d + 0.5, seed=6, tint=1, h=8, r=8, wob=0.6, dish=0).save()

SET = {
    'title': title, 'btn_berry': lambda: button('btn_berry', 520, 128, 1), 'btn_honey': lambda: button('btn_honey', 520, 128, 2), 'btn_matcha': lambda: button('btn_matcha', 520, 128, 3), 'btn_blue': lambda: button('btn_blue', 520, 128, 7),
    'btn_small': lambda: button('btn_small', 280, 104, 1), 'board': lambda: panel('board', 1000, 610), 'board_r': lambda: panel('board_r', 640, 600), 'card': lambda: panel('card', 340, 230, r=44, shell=False), 'speech': speech, 'hint': hint, 'rounds': rounds, 'dial': dial, 'bar': bar, 'arrow': arrow, 'paw': paw, 'guides': guides,
    'words': lambda: [word(*a) for a in (('w_perfect', 'Perfect!', 104, 2), ('w_nice', 'Nice!', 100, 3), ('w_oops', 'Oops!', 100, 1), ('w_ready', 'Ready?', 96, 0), ('w_done', 'Done!', 100, 2), ('w_soft', 'Too soft', 88, 7), ('w_unlock', 'New skill!', 92, 2))],
}
if __name__ == '__main__':
    for k in (sys.argv[1:] or SET): SET[k]()
