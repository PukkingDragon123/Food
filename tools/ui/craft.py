"""The interface as real objects: a walnut tray with brass corners, fired enamel shop signs, kohiki stoneware, cast
brass, a kitchen timer's bezel. Every piece is a height field with its own colour, roughness and metal per point, taken
from scanned woods and glazes; Blender (tools/blender/build_ui.py) meshes it, lights it with a real room and photographs it.
    python3 tools/ui/craft.py [name ...]   ->  assets_src/ui/<name>.npz
"""
import os, sys
import numpy as np
from PIL import Image, ImageDraw, ImageFont
from scipy import ndimage as ndi
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import cookies as C
from cookies import noise, raster, rrect, circle, rrect_path, OUT, ROOT, FONT

SERIF, KAISEI = FONT('YoungSerif-Regular'), FONT('KaiseiDecol-Bold')
f32 = np.float32
_T = {}
def scan(name):
    """a scanned surface: linear colour and its brightness around 1"""
    if name not in _T:
        a = np.asarray(Image.open(os.path.join(ROOT, 'assets_src', 'textures', name)).convert('RGB').resize((1024, 1024), Image.LANCZOS), f32) / 255
        a = np.where(a <= 0.04045, a / 12.92, ((a + 0.055) / 1.055) ** 2.4); l = a @ np.array([0.21, 0.72, 0.07], f32); _T[name] = (a.astype(f32), (l / ndi.gaussian_filter(l, 90, mode='wrap')).astype(f32))
    return _T[name]

def sample(t, u, v):
    c = [(v % 1) * 1024 - 0.5, (u % 1) * 1024 - 0.5]
    return ndi.map_coordinates(t, c, order=1, mode='grid-wrap') if t.ndim == 2 else np.stack([ndi.map_coordinates(t[..., i], c, order=1, mode='grid-wrap') for i in range(3)], -1)

mixc = lambda a, b, t: np.asarray(a, f32) * (1 - t[..., None]) + np.asarray(b, f32) * t[..., None]
sm = lambda x, a, b: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))
def cov(d): return np.clip(d * C.G + 0.5, 0, 1).astype(f32)                 # a region's edge, one grid point soft
def round_(d, r, h): t = np.clip(d / r, 0, 1); return h * np.sqrt(np.clip(1 - (1 - t) ** 2, 0, 1))


class Piece:
    def __init__(self, name, w, h, g=2.0):
        C.G = g; self.name, self.w, self.h, self.g = name, w, h, g; s = (int(h * g), int(w * g)); self.s = s
        self.Y, self.X = (a.astype(f32) / g + 0.5 / g for a in np.mgrid[0:s[0], 0:s[1]])
        self.z = np.zeros(s, f32); self.col = np.full((*s, 3), 0.2, f32); self.rough = np.full(s, 0.5, f32); self.metal = np.zeros(s, f32); self.d = np.full(s, -9, f32); self.wear = np.zeros(s, f32)
        self.seed = sum(map(ord, name)) % 997

    def lay(self, m, mat, z=None):
        """put a material where m > 0; z: its new height there (else it follows what is under it)"""
        a = cov(m); col, rough, metal, bump, wear = mat
        self.col = self.col * (1 - a[..., None]) + col * a[..., None]
        for k, v in (('rough', rough), ('metal', metal), ('wear', wear)): setattr(self, k, getattr(self, k) * (1 - a) + v * a)
        base = self.z if z is None else z; self.z = np.where(m > 0, base + bump, self.z).astype(f32); return self

    # ---- materials: (colour, roughness, metal, bump, how much bright wear its edges get)
    def wood(self, dark, light, rot=False, size=620, off=0.0, pores=0.55, src='ui_walnut.jpg', knots=0.16, pit=0.5):
        X, Y = (self.Y, self.X) if rot else (self.X, self.Y); _, l = scan(src); wob = noise(self.s, 90, self.seed + 3) * 5
        t = sample(l, X / size + off, (Y + wob) / size + off * 0.73); t = np.clip((t - 0.80) / 0.40, 0, 1)
        fine = np.random.default_rng(self.seed + int(off * 100)).normal(size=self.s).astype(f32); sg = (0.45 * self.g, 11 * self.g); fine = ndi.gaussian_filter(fine, sg[::-1] if rot else sg); fine /= fine.std() + 1e-6
        p = np.clip((-fine - 1.1) * 0.9, 0, 1); t = np.clip(t * 0.75 + 0.125 + fine * 0.055 + noise(self.s, 120, self.seed + 5) * knots, 0, 1)
        return mixc(dark, light, t) * (1 - pit * p[..., None]), 0.50 + 0.10 * (1 - t) + 0.12 * p, 0.0, (t - 0.5) * 0.45 - p * pores, 0.75
    def walnut(self, rot=False, off=0.0, size=620): return self.wood((0.040, 0.017, 0.009), (0.205, 0.098, 0.046), rot, size, off)
    def maple(self, off=0.31, size=900): return self.wood((0.47, 0.280, 0.125), (0.82, 0.590, 0.335), False, size, off, 0.10, 'ui_maple.jpg', 0.10, 0.10)
    def brass(self, tone=1.0, rough=0.33):
        s = self.s; n = noise(s, 26, self.seed + 11) * 0.6 + noise(s, 7, self.seed + 12) * 0.4; f = np.random.default_rng(self.seed + 13).normal(size=s).astype(f32); f = ndi.gaussian_filter(f, (0.4, 9)); f /= f.std() + 1e-6
        t = sm(n, 0.05, 0.75); return mixc((0.74 * tone, 0.465 * tone, 0.165 * tone), (0.25 * tone, 0.140 * tone, 0.058 * tone), t * 0.85), rough + 0.18 * t + 0.03 * f, 1.0, f * 0.05 + noise(s, 18, self.seed + 14) * 0.25, 1.1
    def iron(self, tone=1.0):
        n = noise(self.s, 9, self.seed + 21); r = sm(noise(self.s, 22, self.seed + 22), 0.1, 0.6); return mixc((0.030 * tone, 0.027 * tone, 0.026 * tone), (0.085, 0.040, 0.020), r * 0.6), 0.62 + 0.1 * n, 0.25, n * 0.5 + noise(self.s, 3, self.seed + 23) * 0.35, 0.9
    def enamel(self, rgb, rough=0.30):
        n = noise(self.s, 40, self.seed + 31); g = noise(self.s, 5, self.seed + 32); sp = np.clip(noise(self.s, 3, self.seed + 33) - 0.62, 0, 1) * 1.6
        return np.asarray(rgb, f32) * (1 + 0.09 * n + 0.04 * g)[..., None] * (1 - sp[..., None]), rough + 0.05 * g, 0.0, n * 0.55 + g * 0.10, 0.12
    def glaze(self, rgb, d, rim=6.0, pool=0.45, specks=1.0):
        """stoneware: the glaze runs thin and rusty over the rim, pools deeper inside, and iron comes through as specks"""
        s = self.s; t = sample(scan('ui_glaze.jpg')[1], self.X / 420, self.Y / 420); n = noise(s, 30, self.seed + 41); c = np.asarray(rgb, f32) * (1 + 0.35 * (t - 1) + 0.06 * n)[..., None]
        c = c * (1 - pool * (1 - sm(d, rim, rim + 13)))[..., None]; r = np.random.default_rng(self.seed + 42); q = np.zeros(s, f32); k = int(self.w * self.h / 260 * specks)
        q[r.integers(0, s[0], k), r.integers(0, s[1], k)] = r.uniform(0.3, 1.0, k); q = np.clip(ndi.gaussian_filter(q, 0.5 * self.g) * 7 + ndi.gaussian_filter(q * (q > 0.86), 1.1 * self.g) * 26, 0, 0.8); c = c * (1 - q[..., None]) + np.array([0.13, 0.055, 0.02], f32) * q[..., None]
        e = 1 - sm(d + noise(s, 12, self.seed + 43) * 1.8, rim * 0.35, rim * 1.15); c = c * (1 - e[..., None]) + np.array([0.215, 0.090, 0.034], f32) * (0.8 + 0.5 * noise(s, 5, self.seed + 44))[..., None] * e[..., None]
        return c, 0.42 + 0.22 * e + 0.05 * n, 0.0, noise(s, 34, self.seed + 45) * 0.9 + noise(s, 6, self.seed + 46) * 0.14 - q * 0.2 + e * noise(s, 3, self.seed + 47) * 0.3, 0.05

    # ---- details
    def screw(self, x, y, r=5.4, a=0.5, tone=0.95):
        q = np.hypot(self.X - x, self.Y - y); u = (self.X - x) * np.sin(a) - (self.Y - y) * np.cos(a); g = ndi.gaussian_filter(self.z, 2)[min(self.s[0] - 1, int(y * self.g)), min(self.s[1] - 1, int(x * self.g))]
        self.z = np.where((q < r * 1.36), np.minimum(self.z, g - 1.1), self.z); top = g - 0.4 + round_(r - q, r * 0.95, r * 0.42); top = np.where(np.abs(u) < r * 0.17, top - r * 0.46, top)
        self.col = np.where(((q < r * 1.36) & (q > r))[..., None], self.col * 0.35, self.col); m = self.brass(tone, 0.3); return self.lay(r - q, (m[0] * np.where(np.abs(u) < r * 0.2, 0.32, 1)[..., None], *m[1:3], m[3] * 0.3, m[4]), top)
    def print_(self, m, rgb, up=0.35, wear=0.5):
        """a second firing: a screened colour, a hair higher, not quite even"""
        n = noise(self.s, 3.2, self.seed + 51) * 0.7 + noise(self.s, 14, self.seed + 52) * 0.5; a = cov(m) * (1 - wear * sm(n, 0.42, 0.75)); self.col = self.col * (1 - a[..., None]) + np.asarray(rgb, f32) * a[..., None]; self.z += up * a; return self
    def chips(self, d, n, spots=(), near=11, seed=0, size=(1.2, 3.6)):
        """enamel knocked off the edge: iron underneath, a little rust round it"""
        r = np.random.default_rng(self.seed + 61 + seed); ys, xs = np.where((d > 0.5) & (d < near)); P = [(xs[i] / self.g, ys[i] / self.g) for i in r.integers(0, len(xs), n)] + list(spots); q = np.full(self.s, 99.0, f32); jag = noise(self.s, 2.0, self.seed + 62) * 2.0 + noise(self.s, 5, self.seed + 64) * 2.2
        for x, y in P: k = r.uniform(*size) * (1 if r.random() > 0.25 else 1.6); q = np.minimum(q, np.hypot((self.X - x) * r.uniform(0.75, 1.3), (self.Y - y) * r.uniform(0.75, 1.3)) - k)
        q = q + jag; hal = (1 - sm(q, 0, 3.6)) * (q > 0) * (d > 0); self.col = self.col * (1 - 0.55 * hal[..., None]) + np.array([0.22, 0.075, 0.02], f32) * 0.5 * hal[..., None]; i = self.iron(1.2); keep = np.where(d > 0, -q, -9)
        return self.lay(keep, i, self.z - 1.15 * np.clip(-q / 1.2, 0, 1))
    def flour(self, m, a=0.5, seed=0):
        """a dusting left by floury hands"""
        n = sm(noise(self.s, 26, self.seed + 71 + seed) * 0.6 + noise(self.s, 5, self.seed + 72 + seed) * 0.35 + noise(self.s, 1.6, self.seed + 73 + seed) * 0.35, 0.12, 0.72) * m * a; self.col = self.col * (1 - n[..., None]) + np.array([0.83, 0.79, 0.71], f32) * n[..., None]; self.rough = self.rough * (1 - n) + 0.95 * n; self.z += n * 0.5; return self

    def save(self, bed=None):
        z = self.z; g = self.g; on = self.d > 0; f = lambda a, k: ndi.gaussian_filter(np.where(on, a, 0), k * g) / (ndi.gaussian_filter(on.astype(f32), k * g) + 1e-3)
        cav = z - f(z, 1.6); wide = z - f(z, 6); low = np.clip(-cav * 0.34 - wide * 0.05, 0, 0.72); high = np.clip(cav * 0.55 - 0.16, 0, 1) * self.wear           # grime in the corners, edges rubbed bright
        c = self.col * (1 - low[..., None] * np.array([0.88, 0.96, 1.0], f32)); c = c * (1 + high[..., None] * 0.85); self.rough = np.clip(self.rough + low * 0.25 - high * 0.08 * (self.metal > 0.5), 0.2, 1)
        np.savez_compressed(os.path.join(OUT, self.name + '.npz'), z=z, d=self.d, c=np.clip(c, 0, 1).astype(np.float16), r=self.rough.astype(np.float16), m=self.metal.astype(np.float16), w=self.w, h=self.h, G=g, **({} if bed is None else {'bed': (bed > 0)})); print('shape', self.name, z.shape, flush=True)


# ---------------------------------------------------------------- colours of fired enamel and glaze (linear)
RED, AMBER, MOSS, INDIGO, CREAM, INK = (0.335, 0.030, 0.022), (0.640, 0.270, 0.022), (0.075, 0.150, 0.050), (0.026, 0.066, 0.165), (0.80, 0.70, 0.52), (0.020, 0.018, 0.017)
KOHIKI, CELADON, HONEYG = (0.77, 0.685, 0.545), (0.300, 0.430, 0.285), (0.600, 0.270, 0.040)

def text(s, size, font, w, h, cx=None, cy=None, track=0):
    def draw(dr, k, im):
        f = ImageFont.truetype(font, int(size * k)); adv = [f.getlength(c) + track * k for c in s]; x = (cx or w / 2) * k - (sum(adv) - track * k) / 2
        for c, a in zip(s, adv): dr.text((x, (cy or h / 2) * k), c, font=f, fill=255, anchor='lm'); x += a
    return raster(w, h, draw)

def tray(name, w, h, g, fw=33, flour=True, corners=True, bed=True):
    """a walnut serving tray: mitred frame, brass fillet, pale maple bed, brass corners"""
    p = Piece(name, w, h, g); X, Y = p.X, p.Y; d = rrect(w, h, 12, 24); p.d = d + noise(p.s, 60, 3) * 0.35
    side = np.minimum(X, w - X) < np.minimum(Y, h - Y); inn = d - fw                                     # which rail we are on, cut at 45 degrees
    prof = round_(d, 9, 22) - 4.2 * sm(d, fw - 9, fw - 1) - 1.5 * np.exp(-((d - 12.5) / 1.3) ** 2) - 0.9 * np.exp(-((d - 17) / 0.9) ** 2)
    a, b = p.walnut(False, 0.12), p.walnut(True, 0.57); mat = tuple(np.where(side[..., None] if i == 0 else side, b[i], a[i]) for i in range(5)); p.lay(d, mat, prof)
    m = np.abs(np.minimum(X, w - X) - np.minimum(Y, h - Y)); cut = (1 - sm(m, 0.4, 1.7)) * (d < fw) * (np.minimum(X, w - X) < fw + 20); p.z -= 1.1 * cut; p.col *= (1 - 0.6 * cut)[..., None]
    p.lay(inn + 3.4, p.brass(0.95), 12.8 + round_(np.minimum(inn + 3.4, 1.4 - inn), 2.4, 1.9))             # the fillet
    p.lay(inn, p.maple(), 8.6 + 0 * inn)
    n = sm(noise(p.s, 70, 91), 0.25, 0.8); p.col = np.where((inn > 0)[..., None], p.col * (1 - 0.10 * n - 0.20 * (1 - sm(inn, 0, 26)))[..., None], p.col)
    L = 74
    for cx, cy, sx, sy in ((12, 12, 1, 1), (w - 12, 12, -1, 1), (12, h - 12, 1, -1), (w - 12, h - 12, -1, -1)):
        u, v = (X - cx) * sx, (Y - cy) * sy; lo = np.minimum(u, v); hi = np.maximum(u, v); arm = np.minimum(np.minimum(fw - 4.6 - lo, d - 0.8), L - hi - 9 * np.abs(np.sin((lo - 14) * 0.112)) ** 1.0 * 1.0)
        p.lay(arm, p.brass(1.0), prof + round_(arm, 2.2, 2.6) - 1.0 * np.exp(-((arm - 5.0) / 0.8) ** 2)); q = [(17, 17, 5.4), (56, 15.5, 4.2), (15.5, 56, 4.2)]
        for i, (a_, b_, r_) in enumerate(q): p.screw(cx + a_ * sx, cy + b_ * sy, r_, 0.4 + i * 1.3 + sx * 0.3 + sy)
    if flour: p.flour(sm(inn, 4, 30) * (1 - sm(np.minimum(np.hypot(X, h - Y), np.hypot(w - X, Y)), 60, 300)), 0.55)
    return p

FLAT = lambda p: (np.asarray((0.55, 0.55, 0.55), f32), 0.9, 0.0, 0.0, 0.0)

def button(name, w, h, rgb, seed=0):
    """a plank of walnut, chamfered by hand, with an enamel plate let into it and two brass screws"""
    p = Piece(name, w, h); d = rrect(w, h, 9, 22) + noise(p.s, 50, seed + 3) * 1.0; p.d = d; a = noise(p.s, 24, seed + 9)
    p.lay(d, p.walnut(False, 0.13 + seed * 0.21, 560), round_(d, 10, 21) + np.abs(a) * 1.4 - 1.0 * np.exp(-((d - 11.5) / 0.9) ** 2)); q = rrect(w, h, 26, 12); p.lay(q + 2.6, p.brass(0.95), 16.5 + round_(np.minimum(q + 2.6, 1.6 - q), 2.1, 2.2))
    k = np.clip(1 - ((p.Y - h / 2) / (h / 2 - 26)) ** 2, 0, 1); p.lay(q, p.enamel(rgb), 15.6 + round_(q, 4, 2.6) + 2.4 * k); p.print_(np.minimum(q - 5.2, 6.5 - q), CREAM, 0.2, 0.45); p.chips(q, 4, near=4, seed=seed, size=(0.8, 2.6))
    for x, t in ((17.4, 0.6), (w - 17.4, 2.0)): p.screw(x, h / 2, 4.6, t + seed)
    p.save()

def note():
    """a leaf from the kitchen pad: soft paper, folded once each way, torn along the top, a little butter on it"""
    w, h = 430, 270; p = Piece('note', w, h); X, Y = p.X, p.Y; r = np.random.default_rng(5)
    tear = noise(p.s, 6, 11)[0][None, :] * 2.6 + noise(p.s, 1.6, 12)[0][None, :] * 1.3; d = np.minimum(np.minimum(X - 14, w - 14 - X) + noise(p.s, 40, 13) * 0.7, np.minimum(Y - 15 - tear, h - 15 - Y + noise(p.s, 44, 14) * 0.8)); p.d = d
    fib = r.normal(size=p.s).astype(f32); f1 = ndi.gaussian_filter(fib, (0.5, 5)); f2 = ndi.gaussian_filter(fib[::-1], (5, 0.5)); f1 /= f1.std(); f2 /= f2.std(); mott = noise(p.s, 34, 15); fx, fy = X - 219 - noise(p.s, 60, 16) * 1.2, Y - 141 - noise(p.s, 60, 17) * 1.2
    c = np.asarray((0.860, 0.755, 0.565), f32) * (1 + 0.035 * mott + 0.012 * f1 + 0.010 * f2)[..., None]; e = 1 - sm(d, 0, 9); c = c * (1 - e[..., None] * np.array([0.10, 0.17, 0.28], f32))
    for bx, by, br, k in ((352, 214, 21, 0.17), (377, 196, 9, 0.14), (66, 226, 6, 0.2)): q = br - np.hypot(X - bx, (Y - by) * 1.12) + noise(p.s, 12, 18) * 4; c = c * (1 - k * cov(q)[..., None] * np.array([0.7, 0.9, 1.3], f32)) * (1 - 0.10 * np.exp(-(q / 1.1) ** 2))[..., None]
    fold = np.exp(-(fx / 0.8) ** 2) + np.exp(-(fy / 0.8) ** 2); c = c * (1 - 0.13 * fold)[..., None]; c = c * (1 + 0.05 * np.exp(-((fx - 2) / 1.4) ** 2) + 0.05 * np.exp(-((fy - 2) / 1.4) ** 2))[..., None]
    lift = 1.8 + 11 * np.exp(-(((w - X) ** 2 + (h - Y) ** 2) / 95 ** 2)) + 7 * np.exp(-((X ** 2 + (h - Y) ** 2) / 80 ** 2)) + 3.0 * np.exp(-np.abs(fx) / 46) + 2.6 * np.exp(-np.abs(fy) / 40) + noise(p.s, 80, 19) * 1.6
    p.lay(d, (c, 0.93, 0.0, f1 * 0.05 + f2 * 0.05 + noise(p.s, 9, 20) * 0.10, 0.0), lift); p.save()

def peg():
    """a wooden clothes peg with a steel spring"""
    w, h = 72, 150; p = Piece('peg', w, h, 2.6); X, Y = p.X, p.Y; hw = 14.5 - 3.6 * (1 - sm(Y, 10, 34)) - 2.2 * sm(Y, 108, 140); u = X - 36; d = np.minimum(np.minimum(hw - np.abs(u), Y - 9), 141 - Y); d = np.minimum(d, 5 + d * 0.6); p.d = d
    z = round_(d, 3.2, 15) + 2.6 * sm(Y, 60, 8) - 5.0 * np.exp(-((Y - 58) / 5.2) ** 2) + 1.4 * sm(Y, 100, 138); p.lay(d, p.wood((0.36, 0.20, 0.085), (0.70, 0.475, 0.245), True, 300, 0.44, 0.4, 'ui_maple.jpg'), z)
    q = np.minimum(24.5 - np.abs(u), 7.4 - np.abs(Y - 58)); coil = 5.4 + 7.4 * np.sqrt(np.clip(1 - ((Y - 58) / 7.4) ** 2, 0, 1)) + 1.7 * np.abs(np.cos(u * 0.86)); p.d = np.maximum(p.d, q); st = p.brass(1.0, 0.28); p.lay(q, (np.asarray((0.42, 0.41, 0.40), f32) * (0.62 + 0.38 * np.abs(np.cos(u * 0.86)))[..., None], st[1], 1.0, st[3] * 0.4, 0.8), 9 + coil)
    q = np.minimum(1.9 - np.abs(Y - 33 - 0.02 * u * u), 17 - np.abs(u)); p.lay(q, (np.asarray((0.42, 0.41, 0.40), f32), 0.3, 1.0, 0, 0.8), 17 + round_(q, 1.9, 3)); p.d = np.maximum(p.d, q); p.save()

def line():
    """kitchen twine from a brass hook"""
    w, h = 520, 60; p = Piece('line', w, h); X, Y = p.X, p.Y; y0 = 24 + 20 * (1 - ((X - 286) / 270) ** 2); sl = -40 * (X - 286) / 270 ** 2; v = (Y - y0) / np.sqrt(1 + sl ** 2); q = np.minimum(2.9 - np.abs(v), X - 24); p.d = q; ph = X * 0.95 + v * 0.9; tw = ndi.gaussian_filter(np.random.default_rng(8).normal(size=p.s).astype(f32), 0.6)
    p.lay(q, (np.asarray((0.50, 0.35, 0.19), f32) * (0.70 + 0.42 * np.abs(np.sin(ph / 2)) + tw * 0.3)[..., None], 0.92, 0.0, tw * 0.8, 0.2), 9 + round_(q, 2.9, 4) + 1.3 * np.abs(np.sin(ph / 2)))
    k = np.hypot(X - 24, Y - 24); p.d = np.maximum(p.d, 9.5 - k); p.lay(9.5 - k, p.brass(1.0), 6 + round_(9.5 - k, 9, 9)); p.lay(4.4 - k, p.brass(1.1), 14 + round_(4.4 - k, 4.4, 3.6)); p.save()

def rail():
    """the rod the steps are threaded on: turned walnut ends, brass bar"""
    w, h = 300, 60; p = Piece('rail', w, h); X, Y = p.X, p.Y; e = np.minimum(X, w - X); r = np.where(e < 40, 5.0 + 13 * np.sqrt(np.clip(1 - ((e - 17) / 11.5) ** 2, 0, 1)) + 5.5 * np.exp(-((e - 33) / 2.6) ** 2), 4.4); r = ndi.gaussian_filter(r, 1.2); d = np.minimum(r - np.abs(Y - 30), e - 6); p.d = d; z = r * np.sqrt(np.clip(1 - ((Y - 30) / np.maximum(r, 1)) ** 2, 0, 1)) + 5
    p.lay(d, p.brass(), z); p.lay(np.where(e < 38, d, -9), p.walnut(False, 0.3, 300), z); p.lay(np.where((e > 29.5) & (e < 36), d, -9), p.brass(), z + 0.6); p.save()

def frames():
    """frames without a bed: a big one for notices, a tag for the names of things, a walnut one for money"""
    w, h = 460, 230; p = Piece('plate', w, h); d = rrect(w, h, 12, 20) + noise(p.s, 60, 3) * 0.3; p.d = d; X, Y = p.X, p.Y; side = np.minimum(X, w - X) < np.minimum(Y, h - Y); inn = d - 19; prof = round_(d, 7, 17) - 3.0 * sm(d, 13, 18.5) - 1.1 * np.exp(-((d - 9) / 1.0) ** 2); a, b = p.walnut(False, 0.12), p.walnut(True, 0.57)
    p.lay(d, tuple(np.where(side[..., None] if i == 0 else side, b[i], a[i]) for i in range(5)), prof); m = np.abs(np.minimum(X, w - X) - np.minimum(Y, h - Y)); cut = (1 - sm(m, 0.4, 1.5)) * (d < 19) * (np.minimum(X, w - X) < 34); p.z -= 1.0 * cut; p.col *= (1 - 0.6 * cut)[..., None]
    p.lay(inn + 2.6, p.brass(0.95), 10.4 + round_(np.minimum(inn + 2.6, 1.2 - inn), 1.9, 1.7)); p.lay(inn, FLAT(p), 7 + 0 * inn)
    for x in (21.5, w - 21.5):
        for y in (21.5, h - 21.5): p.screw(x, y, 3.6, x * 0.7 + y)
    p.save(inn - 0.8)
    w, h = 300, 92; p = Piece('hint', w, h); d = rrect(w, h, 10, 13) + noise(p.s, 40, 6) * 0.5; p.d = d; n = p.maple(0.6); burn = 1 - sm(d + noise(p.s, 9, 7) * 1.2, 1.5, 7); p.lay(d, (n[0] * (1 - 0.62 * burn[..., None] * np.array([0.8, 1.0, 1.15], f32)), *n[1:]), round_(d, 6, 11)); p.lay(d - 8.5, FLAT(p), 11 + 0 * d); q0 = d - 9.3
    for x in (19, w - 19):
        for y in (19, h - 19): p.screw(x, y, 2.7, x + y); q0 = np.minimum(q0, np.hypot(p.X - x, p.Y - y) - 6)
    p.save(q0)
    p = Piece('hint_cocoa', w, h); d = rrect(w, h, 10, 17); p.d = d; p.lay(d, p.brass(1.0), round_(d, 5, 12) - 1.0 * np.exp(-((d - 5.2) / 0.8) ** 2)); p.lay(d - 7, FLAT(p), 10.4 + 0 * d); p.save(d - 7.8)

def beds():
    """the grain that lies inside the frames"""
    for nm, m in (('bed_maple', lambda p: p.maple(0.31, 820)), ('bed_walnut', lambda p: p.walnut(False, 0.4, 560))):
        p = Piece(nm, 760, 300, 1.4); c = m(p)[0] * (1.02 if nm == 'bed_maple' else 1.25); c = np.where(c <= 0.0031308, c * 12.92, 1.055 * np.clip(c, 0, 1) ** (1 / 2.4) - 0.055); Image.fromarray((np.clip(c, 0, 1) * 255).astype(np.uint8)).save(os.path.join(OUT, 'out', nm + '.png'))

def medal(name, rgb):
    """a step: a glazed dish let into a turned walnut ring, brass between them"""
    w = h = 132; p = Piece(name, w, h); d, a, x, y = circle(w, h, 58); p.d = d; p.lay(d, p.walnut(False, 0.2 + len(name) * 0.07, 300), round_(d, 6, 15) - 1.5 * np.exp(-((d - 7.4) / 0.9) ** 2) - 2.2 * sm(d, 9, 13)); q = d - 15; p.lay(q + 2.4, p.brass(), 12.2 + round_(np.minimum(q + 2.4, 1.4 - q), 1.9, 2.0))
    p.lay(q, p.glaze(rgb, q, 1.4, 0.40, 1.0), 10 + round_(q, 4, 2.2) - 4.2 * sm(q, 3, 28)); p.save()

def star(name, iron=False):
    """a cast star with ten facets"""
    w = h = 120; p = Piece(name, w, h); a = -np.pi / 2 + np.arange(10) * np.pi / 5; r = np.where(np.arange(10) % 2, 23.5, 53); P = [(60 + r_ * np.cos(t), 63 + r_ * np.sin(t)) for r_, t in zip(r, a)]
    d = raster(w, h, lambda dr, s, im: dr.polygon([(x * s, y * s) for x, y in P], fill=255)) + 2.2; ang = np.arctan2(p.Y - 63, p.X - 60) + np.pi / 2; k = np.abs(((ang / (2 * np.pi) * 5) % 1) - 0.5) * 2            # 1 along a point, 0 in the notch
    rad = np.hypot(p.X - 60, p.Y - 63); edge = 23.5 * 53 * np.sin(np.pi / 5) / (53 * np.sin(np.pi / 5 * k) + 23.5 * np.sin(np.pi / 5 * (1 - k)) + 1e-6); z = 5 + 21 * np.clip(1 - rad / (edge + 2), 0, 1)
    p.d = d; z = np.minimum(z, round_(d, 2.6, 7) + 22 * np.clip(1 - rad / (edge + 2), 0, 1)); p.lay(d, p.iron(1.3) if iron else p.brass(1.06, 0.30), ndi.gaussian_filter(z, 0.45 * p.g)); p.save()

def rounds():
    medal('chip', KOHIKI); medal('chip_now', RED); medal('chip_done', CELADON); medal('chip_honey', HONEYG); medal('chip_ink', (0.030, 0.052, 0.100))
    w = h = 90; p = Piece('check', w, h)
    d = raster(w, h, lambda dr, s, im: (dr.line([(21 * s, 48 * s), (38 * s, 65 * s), (71 * s, 25 * s)], fill=255, width=int(11 * s), joint='curve'), [dr.ellipse([(x - 5.5) * s, (y - 5.5) * s, (x + 5.5) * s, (y + 5.5) * s], fill=255) for x, y in ((21, 48), (38, 65), (71, 25))])); p.d = d; p.lay(d, p.brass(1.1, 0.28), round_(d, 5, 7)); p.save()
    # the marker: a turned brass knob with a drop of red enamel
    w = h = 120; p = Piece('heart', w, h); d, a, x, y = circle(w, h, 46); p.d = d; p.lay(d, p.brass(1.05, 0.3), round_(d, 9, 20) - 2.2 * np.exp(-((d - 12) / 1.1) ** 2) + 0.8 * np.cos(a * 60) * np.exp(-((d - 4.5) / 3.2) ** 2)); q = d - 16; p.lay(q, p.enamel((0.42, 0.030, 0.022), 0.22), 17.5 + round_(q, 26, 9)); p.save()
    # the coin: struck brass, milled edge, two ears of rice
    w = h = 150; p = Piece('coin', w, h); d, a, x, y = circle(w, h, 66); p.d = d; z = round_(d, 4, 12) + 1.0 * np.cos(a * 96) * np.exp(-((d - 1.6) / 1.6) ** 2) - 3.4 * sm(d, 7.5, 9.5); yen = text('円', 62, KAISEI, w, h, cy=76); z = z + round_(yen, 3, 3.6)
    ear = np.full(p.s, -9.0, f32)
    for sg in (-1, 1):
        for i in range(8):
            t = np.pi / 2 + sg * (0.42 + i * 0.235); cx, cy = 75 + 46 * np.cos(t), 75 + 46 * np.sin(t); b = t + sg * (np.pi / 2 - 0.42)
            for o in (-1, 1): u = (x - cx - o * 3.0 * np.cos(t)) * np.cos(b + o * 0.35) + (y - cy - o * 3.0 * np.sin(t)) * np.sin(b + o * 0.35); v = -(x - cx - o * 3.0 * np.cos(t)) * np.sin(b + o * 0.35) + (y - cy - o * 3.0 * np.sin(t)) * np.cos(b + o * 0.35); ear = np.maximum(ear, 2.6 * (1 - np.sqrt((u / 5.8) ** 2 + (v / 2.6) ** 2)))
    z = z + round_(ear, 2.2, 3.0) + 1.2 * np.exp(-((d - 9.6) / 0.8) ** 2) * (np.cos(a * 72) > -0.2); p.lay(d, p.brass(1.05, 0.32), z); p.save()

def dial():
    """a kitchen timer's bezel: turned walnut, a black enamel track with printed minutes, a knurled brass lip inside"""
    w = h = 520; p = Piece('dial', w, h); d, a, x, y = circle(w, h, 246); ring = np.minimum(d, 62 - d); p.d = ring; kn = np.exp(-((d - 55.5) / 3.0) ** 2)
    p.lay(ring, p.walnut(False, 0.4, 520), round_(ring, 7, 20) - 1.4 * np.exp(-((d - 8) / 0.9) ** 2)); p.lay(np.minimum(d - 12, 63 - d), p.brass(1.0, 0.30), np.where(d > 47, round_(62 - d, 6, 18), 17.5) + 1.5 * np.cos(a * 120) * kn); t = np.minimum(d - 14.5, 48 - d); p.lay(t, p.enamel(INK, 0.36), 12.5 + round_(-np.abs(t) + 99, 1, 0) + 1.6 * (1 - sm(t, 0, 4)))
    deg = np.degrees(a); rad = 246 - d
    def ticks(step, half, lo, hi): e = np.abs((deg + step / 2) % step - step / 2) * np.pi / 180 * rad; return np.minimum(half - e, np.minimum(d - lo, hi - d))
    p.print_(ticks(3, 0.75, 19, 26), CREAM, 0.2, 0.2); p.print_(ticks(15, 1.6, 19, 34), CREAM, 0.2, 0.2); p.save()
    for nm, rgb in (('dial_good', (0.200, 0.330, 0.135)), ('dial_best', (0.780, 0.375, 0.040)), ('dial_bad', RED)):
        p = Piece(nm, w, h); p.d = ring - 15; q = ring - 15; p.lay(q, p.enamel(rgb, 0.30), round_(q, 4, 6)); p.print_(ticks(3, 0.75, 19, 26), INK, 0.1, 0.2); p.print_(ticks(15, 1.6, 19, 34), INK, 0.1, 0.2); p.save()

def bar():
    """honey in a glass-fronted brass gauge"""
    w, h = 460, 74; d = None; p = Piece('bar', w, h); d = rrect(w, h, 8, 28); p.d = d; e = np.minimum(p.X, w - p.X); p.lay(d, p.walnut(False, 0.7, 480), round_(d, 7, 17) - 1.0 * np.exp(-((d - 7.4) / 0.8) ** 2)); q = d - 12.5; p.lay(q + 2.6, p.brass(), 13 + round_(q + 2.6, 2, 2.2))
    p.lay(q, p.enamel((0.055, 0.030, 0.018), 0.3), 6 + round_(q, 7, -3.5) + 3.5); p.print_(np.minimum(np.minimum(0.8 - np.abs((p.X + 23) % 46 - 23), q - 1), 9 - np.abs(p.Y - (h - 21))), CREAM, 0.2, 0.2); p.save()
    p = Piece('bar_fill', w, h); q = d - 13; p.d = q; n = noise(p.s, 40, 5); c = mixc((0.80, 0.36, 0.030), (0.52, 0.175, 0.010), sm(p.Y + n * 6, 20, 56)); r = np.random.default_rng(4); z = round_(q, 13, 11)
    for _ in range(46):
        bx, by, br = r.uniform(20, w - 20), r.uniform(20, h - 20), r.uniform(0.7, 2.6); k = np.hypot(p.X - bx, p.Y - by); on = k < br; c = np.where(on[..., None], c * 1.25 + 0.04, c); c = np.where(((k >= br) & (k < br + 0.9))[..., None], c * 0.72, c); z = z + round_(br - k, br, br * 0.45)
    p.lay(q, (c, 0.24, 0.0, n * 0.5, 0), z); p.save()

def guides():
    w = h = 200; p = Piece('spot', w, h); d, a, x, y = circle(w, h, 84); r = 84 - d; q = 5.4 - np.abs(r - 82); p.d = q; p.lay(q, p.brass(1.12, 0.27), round_(q, 5.4, 8) * (1 + 0.16 * np.cos(a * 38 + (r - 82) * 0.62))); p.save()
    w = h = 44; p = Piece('dot', w, h); d, *_ = circle(w, h, 15); p.d = d; p.lay(d, p.brass(1.12, 0.26), round_(d, 14, 14)); p.save()

def pick():
    """the pointer: a kuromoji sweet pick, bark left on, bound with red thread"""
    w = h = 128; p = Piece('paw', w, h, 3.0); X, Y = p.X, p.Y; t = np.clip((Y - 13) / 104, 0, 1); hw = 10.8 * np.clip(t / 0.50, 0, 1) ** 0.72 * (1 + 0.05 * np.sin(Y * 0.21)) + 0.9; u = X - 64 - 1.6 * np.sin(Y * 0.028); d = np.minimum(np.minimum(hw - np.abs(u), Y - 11.5), 118 - Y); p.d = d
    bev = np.clip(1 - np.abs(u) / hw, 0, 1); cut = Y < 69 + noise(p.s, 9, 4) * 3; z = np.where(cut, 15 * np.minimum(bev * 1.7, 0.72 + 0.28 * bev), 17 * np.sqrt(np.clip(1 - (u / hw) ** 2, 0, 1))) * (0.55 + 0.45 * t)
    p.lay(d, p.wood((0.42, 0.235, 0.105), (0.74, 0.52, 0.29), True, 260, 0.2, 0.25, 'ui_maple.jpg'), z); b = p.wood((0.030, 0.020, 0.013), (0.13, 0.085, 0.052), True, 150, 0.7, 0.9); n = noise(p.s, 7, 71); g = sm(noise(p.s, 11, 72), 0.15, 0.5)
    p.lay(np.where(cut, -9, d), (b[0] * (1 - 0.35 * g[..., None]) + np.array([0.19, 0.18, 0.13]) * 0.35 * g[..., None], 0.78, 0.0, b[3] + n * 1.1, 0.5), z + 1.1)
    q = np.minimum(np.minimum(d + 1.6, Y - 70), 86 - Y); ph = (Y + u * 0.10) * 1.9; p.d = np.maximum(p.d, q); c = np.asarray((0.45, 0.025, 0.022), f32) * (1 + 0.25 * np.sin(ph * 1.0 + u * 2.4))[..., None]; p.lay(q, (c, 0.72, 0.0, 0.0, 0.2), z + 2.2 + 1.7 * np.abs(np.sin(ph / 2)) + 0.25 * np.sin(u * 2.6 + ph)); p.save()

def back():
    w = h = 120; p = Piece('back', w, h); d, a, x, y = circle(w, h, 53); p.d = d; p.lay(d, p.walnut(False, 0.9, 320), round_(d, 7, 17) - 1.3 * np.exp(-((d - 8.6) / 0.8) ** 2)); q = d - 12; p.lay(q, p.walnut(False, 0.35, 420), 15 - 3.0 * sm(q, 0, 5))
    k = raster(w, h, lambda dr, s, im: (dr.line([(40 * s, 60 * s), (84 * s, 60 * s)], fill=255, width=int(9 * s)), dr.line([(58 * s, 39 * s), (37 * s, 60 * s), (58 * s, 81 * s)], fill=255, width=int(9 * s), joint='curve'), [dr.ellipse([(x_ - 4.5) * s, (y_ - 4.5) * s, (x_ + 4.5) * s, (y_ + 4.5) * s], fill=255) for x_, y_ in ((84, 60), (58, 39), (58, 81), (37, 60))])); p.lay(k, p.brass(1.12, 0.28), 13 + round_(k, 3.4, 4.6)); p.save()

def glyphs():
    """small brass parts for the plan's buttons: a bent-back arrow and a reading glass"""
    w = h = 96; p = Piece('g_undo', w, h, 3.0); import math as M
    pts = [(50 + 25 * M.cos(a), 54 - 25 * M.sin(a)) for a in np.linspace(M.radians(-62), M.radians(168), 40)]
    k = raster(w, h, lambda dr, s, im: (dr.line([(x * s, y * s) for x, y in pts], fill=255, width=int(11 * s), joint='curve'), dr.ellipse([(pts[0][0] - 5.5) * s, (pts[0][1] - 5.5) * s, (pts[0][0] + 5.5) * s, (pts[0][1] + 5.5) * s], fill=255), dr.polygon([(8 * s, 43 * s), (42 * s, 40 * s), (28 * s, 70 * s)], fill=255)))
    p.d = k; p.lay(k, p.brass(1.12, 0.3), 3 + round_(k, 3.6, 5.2)); p.save()
    w = h = 128; p = Piece('g_lens', w, h, 3.0); X, Y = p.X, p.Y; d = np.hypot(X - 52, Y - 50); ring = np.minimum(40 - d, d - 31); a, b = (X - 52) * 0.7071 + (Y - 50) * 0.7071, (Y - 50) * 0.7071 - (X - 52) * 0.7071; hw = 6.2 + 2.6 * np.sin(np.clip((a - 46) / 44, 0, 1) * 3.1416) ** 0.8; handle = np.minimum(hw - np.abs(b), np.minimum(a - 48, 92 - a)); col = np.minimum(6.0 - np.abs(b), np.minimum(a - 38, 53 - a))
    p.d = np.maximum(np.maximum(ring, handle), col); p.lay(handle, p.wood((0.30, 0.09, 0.035), (0.52, 0.20, 0.085), False, 200, 0.4, 0.5), round_(handle, 7, 9)); p.lay(col, p.brass(1.1, 0.25), 2 + round_(col, 4, 6)); p.lay(ring, p.brass(1.12, 0.2), 4 + round_(ring, 4.5, 6.5)); p.save()

def glyphs2():
    """more brass for the plan: turn, one more, put away, grid, flat plan, standing model; a dyer's brush; and the turntable the flat stands on"""
    import math as M
    def cut(name, fn, w=96): p = Piece(name, w, w, 3.0); k = raster(w, w, fn); p.d = k; p.lay(k, p.brass(1.12, 0.3), 3 + round_(k, 3.4, 5.0)); p.save()
    def bar(dr, s, pts, wd):
        dr.line([(x * s, y * s) for x, y in pts], fill=255, width=int(wd * s), joint='curve')
        for x, y in (pts[0], pts[-1]): dr.ellipse([(x - wd / 2) * s, (y - wd / 2) * s, (x + wd / 2) * s, (y + wd / 2) * s], fill=255)
    def turn(dr, s, im):
        bar(dr, s, [(48 + 28 * M.cos(a), 50 - 28 * M.sin(a)) for a in np.linspace(M.radians(-30), M.radians(238), 50)], 10); a = M.radians(-34); x, y = 48 + 28 * M.cos(a), 50 - 28 * M.sin(a); dr.polygon([((x + dx) * s, (y + dy) * s) for dx, dy in ((-20, -5), (15, -8), (-1, 20))], fill=255)
    cut('g_turn', turn)
    def copy(dr, s, im):
        dr.rounded_rectangle([14 * s, 14 * s, 62 * s, 62 * s], 9 * s, fill=255); dr.rounded_rectangle([30 * s, 30 * s, 85 * s, 85 * s], 11 * s, fill=0); dr.rounded_rectangle([35 * s, 35 * s, 84 * s, 84 * s], 9 * s, fill=255)
        for a, b, c, d in ((55.5, 45, 63.5, 74), (45, 55.5, 74, 63.5)): dr.rounded_rectangle([a * s, b * s, c * s, d * s], 3 * s, fill=0)
    cut('g_copy', copy)
    def away(dr, s, im):
        bar(dr, s, [(48, 14), (48, 40)], 11); dr.polygon([(28 * s, 34 * s), (68 * s, 34 * s), (48 * s, 57 * s)], fill=255); bar(dr, s, [(15, 52), (15, 80), (81, 80), (81, 52)], 10)
    cut('g_away', away)
    def grid(dr, s, im):
        for i in range(3):
            for j in range(3): x, y = 24 + i * 24, 24 + j * 24; dr.rounded_rectangle([(x - 8.6) * s, (y - 8.6) * s, (x + 8.6) * s, (y + 8.6) * s], 3 * s, fill=255)
    cut('g_grid', grid)
    def plan(dr, s, im):
        for pts in ([(14, 40), (14, 18), (82, 18), (82, 78), (52, 78)], [(14, 58), (14, 78), (34, 78)], [(48, 18), (48, 44)], [(66, 50), (82, 50)]): bar(dr, s, pts, 8)
    cut('g_plan', plan)
    def iso(dr, s, im):
        o, l, r, u, m, bl, br, b = (48, 12), (14, 31), (82, 31), (48, 50), (48, 50), (14, 67), (82, 67), (48, 86)
        for f in ((o, r, m, l), (l, m, b, bl), (r, m, b, br)):
            cx, cy = sum(q[0] for q in f) / 4, sum(q[1] for q in f) / 4; dr.polygon([((cx + (x - cx) * 0.87) * s, (cy + (y - cy) * 0.87) * s) for x, y in f], fill=255)
    cut('g_iso', iso)
    w = h = 128; p = Piece('g_brush', w, h, 3.0); X, Y = p.X, p.Y; a, b = ((X - 64) + (Y - 64)) * 0.7071, ((Y - 64) - (X - 64)) * 0.7071      # a runs from the tip of the handle to the bristles
    hd = np.minimum(5.4 + 2.4 * np.sin(np.clip((a + 60) / 74, 0, 1) * 3.1416) - np.abs(b), np.minimum(a + 60, 16 - a)); fe = np.minimum(8.6 + 0.09 * (a - 4) - np.abs(b), np.minimum(a - 4, 27 - a)); t = np.clip((a - 25) / 35, 0, 1); hw = 10.8 * np.sqrt(np.clip(1 - t ** 2.6, 0, 1)) + 1.6 * np.sin(t * 3.1416); br = np.minimum(hw - np.abs(b), np.minimum(a - 25, 60 - a)); p.d = np.maximum(np.maximum(hd, fe), br)
    hair = np.sin(b * 3.1 + noise(p.s, 9, 3) * 2.2); p.lay(br, (mixc((0.30, 0.16, 0.075), (0.035, 0.095, 0.30), sm(a + noise(p.s, 6, 5) * 2.2, 36, 41)) * (0.82 + 0.26 * hair)[..., None], 0.6, 0.0, hair * 0.8, 0.0), round_(br, 9, 11)); p.lay(hd, p.wood((0.30, 0.09, 0.035), (0.52, 0.20, 0.085), False, 200, 0.4, 0.5), round_(hd, 7, 9)); p.lay(fe, p.brass(1.12, 0.22), 3 + round_(fe, 7, 10) + 1.1 * np.sin(np.clip((a - 6) / 5, 0, 3.99) * 6.283)); p.save()
    # the turntable: a walnut rim with a knurled brass ring, and a dish of blueprint enamel the plan is drawn into
    w = h = 208; p = Piece('compass', w, h, 2.6); d, an, x, y = circle(w, h, 96); p.d = d; p.lay(d, p.walnut(False, 0.34, 420), round_(d, 8, 17) - 1.6 * np.exp(-((d - 10) / 1.0) ** 2) - 2.5 * sm(d, 13, 17)); q = d - 18.5; ring = np.minimum(q + 2.6, 7.4 - q); p.lay(ring, p.brass(1.06, 0.24), 14 + round_(ring, 3.4, 5.0) + 0.75 * np.sin(an * 120) * sm(ring, 1.2, 2.6))
    p.lay(q - 7, p.enamel((0.030, 0.105, 0.265), 0.26), 12 + round_(q - 7, 5, 2) - 5.0 * sm(q - 7, 2, 46)); p.save()

def title():
    """the signboard over the door: one thick live-edged plank, letters carved proud and painted with shell white"""
    w, h = 1400, 340; p = Piece('title', w, h, 1.7); X, Y = p.X, p.Y; e = noise(p.s, 150, 3)[int(20 * p.g)][None, :] * 9 + noise(p.s, 34, 4)[int(20 * p.g)][None, :] * 3.5; e2 = noise(p.s, 170, 5)[int(200 * p.g)][None, :] * 9 + noise(p.s, 30, 6)[int(200 * p.g)][None, :] * 3.5
    d = np.minimum(np.minimum(Y - 58 - e, 322 + e2 - Y), np.minimum(X - 24, w - 24 - X) + noise(p.s, 26, 7) * 1.6); d = ndi.gaussian_filter(d, 1.5); p.d = d; b = p.wood((0.070, 0.027, 0.011), (0.315, 0.155, 0.066), False, 1150, 0.21, 0.8, knots=0.34)
    adze = np.abs(noise(p.s, 30, 41)) * 2.4 + noise(p.s, 110, 42) * 2; p.lay(d, b, round_(d, 15, 24) + adze); bark = (1 - sm(d + noise(p.s, 16, 43) * 4, 3, 9)) * (np.minimum(X, w - X) > 34); p.col = p.col * (1 - 0.72 * bark[..., None]); p.z += bark * noise(p.s, 5, 44) * 2.2
    ck = np.abs(Y - 214 - noise(p.s, 40, 45) * 9 - 6 * np.sin(X * 0.02)); ck2 = np.abs(Y - 128 - noise(p.s, 40, 46) * 8); crack = np.maximum((1 - sm(ck, 0.3, 2.4)) * (1 - sm(X, 90, 150)), (1 - sm(ck2, 0.3, 2.0)) * sm(X, w - 130, w - 80)); p.z -= crack * 9; p.col *= (1 - 0.85 * crack)[..., None]
    t = text('Crumbcraft', 206, SERIF, w, h, cx=700, cy=184, track=4); groove = np.exp(-((t + 5) / 4.5) ** 2) * (t < 0); p.z -= 5.5 * groove; p.col *= (1 - 0.45 * groove)[..., None]
    n = noise(p.s, 3.0, 47) * 0.6 + noise(p.s, 18, 48) * 0.6; worn = sm(n, 0.50, 0.72) * 0.75; g = p.enamel((0.86, 0.78, 0.62), 0.58); face = g[0] * (1 - worn[..., None]) + b[0] * 1.5 * worn[..., None]; p.lay(t, (face, 0.62, 0.0, g[3] * 0.5 + b[3] * 0.8 - worn * 0.8, 0.12), 27 + round_(t, 6, 13))
    for x in (78, w - 78):                                                                    # iron eyes and the rope it hangs from
        q = np.hypot(X - x, Y - 84); p.lay(15 - q, p.iron(1.5), 26 + round_(np.minimum(15 - q, q - 5), 5, 6)); u = X - x - 1.2 * np.sin(Y * 0.09); r = np.minimum(6.6 - np.abs(u), 92 - Y); ph = Y * 0.62 + u * 0.72; p.d = np.maximum(p.d, r)
        tw = np.random.default_rng(8).normal(size=p.s).astype(f32); tw = ndi.gaussian_filter(tw, 0.7); p.lay(r, (np.asarray((0.42, 0.29, 0.155), f32) * (0.72 + 0.4 * np.abs(np.sin(ph / 2)) + tw * 0.35)[..., None], 0.9, 0.0, tw * 1.6, 0.2), 33 + 7 * np.sqrt(np.clip(1 - (u / 6.6) ** 2, 0, 1)) + 2.6 * np.abs(np.sin(ph / 2)))
    p.flour(sm(d, 6, 40) * (t < -3) * (1 - sm(np.hypot(X - 1240, Y - 330), 40, 330)), 0.55); p.save()

def word(name, s, size, rgb):
    w = int(ImageFont.truetype(SERIF, size).getlength(s) + 84); h = int(size * 1.6); p = Piece(name, w, h); t = text(s, size, SERIF, w, h, cy=h * 0.5, track=1.5); p.d = t + 9.5; p.lay(p.d, p.walnut(False, 0.3), round_(p.d, 6, 12)); p.lay(t + 2.4, p.brass(1.08, 0.28), 11 + round_(t + 2.4, 3.6, 6)); p.lay(t - 1.2, p.enamel(rgb, 0.28), 15.5 + round_(t - 1.2, 5, 4)); p.save()

def card():
    """the fridge tile: white porcelain with a cobalt line painted by brush, framed in walnut"""
    w, h = 340, 230; p = Piece('card', w, h); d = rrect(w, h, 9, 14) + noise(p.s, 60, 4) * 0.5; p.d = d; side = np.minimum(p.X, w - p.X) < np.minimum(p.Y, h - p.Y); a, b = p.walnut(False, 0.12), p.walnut(True, 0.57); p.lay(d, tuple(np.where(side[..., None] if i == 0 else side, b[i], a[i]) for i in range(5)), round_(d, 6, 17) - 1.0 * np.exp(-((d - 7) / 0.8) ** 2))
    q = d - 13; p.lay(q, p.enamel((0.80, 0.775, 0.70), 0.30), 13.5 + round_(q, 4, 2.5)); n = noise(p.s, 24, 5) * 0.8; dens = 0.62 + 0.38 * noise(p.s, 16, 6); ink = np.asarray((0.030, 0.075, 0.24), f32); m = cov(1.7 + n - np.abs(q - 7)) * np.clip(dens + 0.25, 0.35, 1); p.col = p.col * (1 - m[..., None]) + ink * (1.25 - 0.4 * dens)[..., None] * m[..., None]; p.save()

SET = {'title': title, 'glyphs2': glyphs2, 'btn_berry': lambda: button('btn_berry', 520, 128, RED), 'btn_honey': lambda: button('btn_honey', 520, 128, AMBER, 1), 'btn_matcha': lambda: button('btn_matcha', 520, 128, MOSS, 2), 'btn_blue': lambda: button('btn_blue', 520, 128, INDIGO, 3), 'btn_small': lambda: button('btn_small', 280, 104, RED, 4),
       'board': lambda: tray('board', 1000, 610, 1.6).save(), 'board_r': lambda: tray('board_r', 640, 600, 1.6).save(), 'card': card, 'note': note, 'peg': peg, 'line': line, 'rail': rail, 'frames': frames, 'beds': beds, 'rounds': rounds, 'dial': dial, 'bar': bar, 'guides': guides, 'pick': pick, 'back': back, 'glyphs': glyphs,
       'words': lambda: [word(*a) for a in (('w_perfect', 'Perfect!', 104, AMBER), ('w_nice', 'Nice!', 100, MOSS), ('w_oops', 'Oops!', 100, RED), ('w_ready', 'Ready?', 96, CREAM), ('w_done', 'Done!', 100, AMBER), ('w_soft', 'Too soft', 88, INDIGO), ('w_unlock', 'New skill!', 96, AMBER))]}
if __name__ == '__main__':
    for k in (sys.argv[1:] or SET): SET[k]()
