"""The interface as real objects, like a sweet shop's best tansu chest: honey-coloured hinoki with fat soft edges, cream birch, gold corner
fittings with studs, turquoise lacquer, bright glazes, a plum blossom here and there. Every piece is a height field with its own colour, roughness and metal per point, taken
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
SCAN = {'ui_walnut.jpg': 'teak_veneer/diff.jpg', 'ui_maple.jpg': 'bamboo_veneer/diff.jpg', 'ui_glaze.jpg': 'clay_plaster/diff.jpg'}          # Poly Haven, CC0: tools/fetch_polyhaven.py assets_src tex:<name>:1k
def scan(name):
    """a scanned surface: linear colour and its brightness around 1"""
    if name not in _T:
        a = np.asarray(Image.open(os.path.join(ROOT, 'assets_src', 'textures', SCAN.get(name, name))).convert('RGB').resize((1024, 1024), Image.LANCZOS), f32) / 255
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
    def walnut(self, rot=False, off=0.0, size=620): return self.wood((0.430, 0.175, 0.042), (0.900, 0.500, 0.165), rot, size, off, 0.32, pit=0.24)
    def maple(self, off=0.31, size=900): return self.wood((0.800, 0.600, 0.330), (0.980, 0.860, 0.620), False, size, off, 0.10, 'ui_maple.jpg', 0.10, 0.08)
    def cocoa(self, rot=False, off=0.0, size=620): return self.wood((0.058, 0.024, 0.011), (0.215, 0.100, 0.042), rot, size, off)
    def brass(self, tone=1.0, rough=0.33):
        """what used to be brass: pale maple, planed smooth"""
        return self.wood((0.820 * tone, 0.600 * tone, 0.330 * tone), (0.960 * tone, 0.830 * tone, 0.600 * tone), False, 380, 0.17 + tone, 0.08, 'ui_maple.jpg', 0.12, 0.08)
    def whittle(self, m, a=1.5, cell=24, seed=0):
        """the flats a knife leaves: shallow facets that meet in soft ridges"""
        n = np.abs(noise(self.s, cell, self.seed + 81 + seed)) + 0.6 * np.abs(noise(self.s, cell * 0.55, self.seed + 82 + seed)); self.z = (self.z + (n * a - a * 0.4) * m).astype(f32); return self
    def leaf(self, x, y, L, ang, w=0.42, tone=1.0, up=5.0):
        """one small green leaf, a rib down the middle, lying on whatever is there"""
        u, v = (self.X - x) * np.cos(ang) + (self.Y - y) * np.sin(ang), -(self.X - x) * np.sin(ang) + (self.Y - y) * np.cos(ang); t = np.clip(u / L, 0, 1); hw = L * w * np.sin(np.pi * t ** 0.78) ** 0.9; m = np.where((u > 0) & (u < L), hw - np.abs(v), -9).astype(f32)
        rib = np.exp(-(v / 0.8) ** 2); vein = np.exp(-(((np.abs(v) * 0.9 - u + 500) % (L / 6) - L / 12) / 0.7) ** 2) * 0.5; n = noise(self.s, 9, self.seed + 91); c = mixc((0.085, 0.165, 0.035), (0.265, 0.360, 0.085), np.clip(0.45 + 0.45 * n + 0.5 * np.abs(v) / (hw + 1), 0, 1)) * tone * (1 + 0.55 * rib + 0.22 * vein)[..., None]
        g = ndi.gaussian_filter(np.where(self.d > 0, self.z, 0), 2 * self.g); self.d = np.maximum(self.d, m); return self.lay(m, (c, 0.55, 0.0, 0.0, 0.1), g + up + round_(m, L * 0.16, L * 0.10) - 1.2 * rib - 0.5 * vein + 2.5 * np.sin(np.pi * t))
    def pawprint(self, x, y, r):
        """a round of maple with a paw cut into it"""
        q = np.hypot(self.X - x, self.Y - y); g = ndi.gaussian_filter(self.z, 3)[int(y * self.g), int(x * self.g)]; self.z = np.where(q < r + 1.8, np.minimum(self.z, g - 2.0), self.z); self.col = np.where(((q >= r) & (q < r + 1.8))[..., None], self.col * 0.4, self.col); self.lay(r - q, self.brass(0.96), g + 0.6 + round_(r - q, r * 0.55, r * 0.26))
        paw = np.full(self.s, -9.0, f32); el = lambda cx, cy, a, b, t=0.0: (1 - np.hypot(((self.X - x - cx * r) * np.cos(t) + (self.Y - y - cy * r) * np.sin(t)) / (a * r), (-(self.X - x - cx * r) * np.sin(t) + (self.Y - y - cy * r) * np.cos(t)) / (b * r))) * min(a, b) * r
        for e in ((0, 0.24, 0.36, 0.29, 0), (-0.45, -0.10, 0.135, 0.19, -0.5), (-0.17, -0.40, 0.14, 0.20, -0.15), (0.17, -0.40, 0.14, 0.20, 0.15), (0.45, -0.10, 0.135, 0.19, 0.5)): paw = np.maximum(paw, el(*e))
        a = sm(paw, -0.5, 1.2); self.z -= 2.4 * a; self.col = self.col * (1 - a[..., None]) + np.array([0.190, 0.070, 0.024], f32) * a[..., None]; return self
    def gold(self, tone=1.0, rough=0.33):
        s = self.s; n = noise(s, 26, self.seed + 11) * 0.6 + noise(s, 7, self.seed + 12) * 0.4; f = np.random.default_rng(self.seed + 13).normal(size=s).astype(f32); f = ndi.gaussian_filter(f, (0.4, 9)); f /= f.std() + 1e-6
        t = sm(n, 0.05, 0.75); return mixc((1.00 * tone, 0.640 * tone, 0.200 * tone), (0.66 * tone, 0.330 * tone, 0.075 * tone), t * 0.60), rough + 0.12 * t + 0.03 * f, 1.0, f * 0.05 + noise(s, 18, self.seed + 14) * 0.25, 1.1
    def lacquer(self, rgb=(0.016, 0.205, 0.232), waves=0.0):
        """urushi in turquoise: deep, even, polished; waves drawn in it a shade lighter"""
        n = noise(self.s, 60, self.seed + 25); c = np.asarray(rgb, f32) * (1 + 0.10 * n)[..., None]
        if waves: q = self.seigaiha(15.0); c = mixc(c, np.asarray(rgb, f32) * 1.75 + 0.012, q * waves)
        return c, 0.24 + 0.05 * n, 0.0, n * 0.12, 0.35
    def seigaiha(self, R):
        """the old wave pattern: rows of nested arcs, each row half a step over"""
        X, Y = self.X, self.Y; o = np.zeros(self.s, f32); done = np.zeros(self.s, bool); h = R * 0.5; j0 = np.floor(Y / h).astype(int)
        for k in range(3, -1, -1):                                     # the lowest row lies on top
            j = j0 + k; cx = (np.floor(X / (2 * R) + 0.5 * (j % 2)) + 0.5 - 0.5 * (j % 2)) * 2 * R; q = np.hypot(X - cx, Y - (j * h + R * 0.02)); up = (q < R) & ~done & (Y <= j * h + R)
            v = np.zeros(self.s, f32)
            for f in (0.94, 0.64, 0.34): v = np.maximum(v, np.clip(1.25 - np.abs(q - f * R) / 0.62, 0, 1))
            o = np.where(up, v, o); done |= up
        return o
    def studs(self, pts, r=2.6, up=0.0):
        """domed gold nail heads"""
        for x, y in pts: q = np.hypot(self.X - x, self.Y - y); g = float(ndi.gaussian_filter(self.z, 2)[min(self.s[0] - 1, int(y * self.g)), min(self.s[1] - 1, int(x * self.g))]); self.col = np.where(((q < r + 1.2) & (q >= r))[..., None], self.col * 0.55, self.col); self.lay(r - q, self.gold(1.06, 0.24), g + up + round_(r - q, r, r * 0.95))
        return self
    def fitting(self, x0, y0, sx, sy, R, up=2.2):
        """a corner plate off a tansu chest: gold, cut like a cloud, nailed on"""
        u, v = (self.X - x0) * sx, (self.Y - y0) * sy; q = np.hypot(u, v); a = np.arctan2(v, u); lob = R * (0.90 + 0.13 * np.abs(np.cos(a * 3 + np.pi / 2 * 0)) ** 0.7); m = np.minimum(lob - q, self.d - 0.9); g = self.z.copy(); flat = ndi.gaussian_filter(np.where(self.d > 0, g, 0), 1.2 * self.g)
        ln = np.exp(-((m - R * 0.13) / 0.75) ** 2); c = self.gold(1.0, 0.27); self.lay(m, (c[0] * (1 - 0.30 * ln)[..., None], c[1], 1.0, c[3], 1.1), flat + up * 0.55 + round_(m, 2.2, up) - 0.7 * ln)
        return self.studs([(x0 + sx * R * f * np.cos(t), y0 + sy * R * f * np.sin(t)) for f, t in ((0.60, np.pi / 4),)], R * 0.13, 0.2)
    def blossom(self, x, y, r, a0=0.3, rgb=(0.92, 0.36, 0.40), up=4.0):
        """a plum blossom in glazed clay: five round petals, a gold heart"""
        X, Y = self.X - x, self.Y - y; q = np.hypot(X, Y); g = ndi.gaussian_filter(np.where(self.d > 0, self.z, 0), 2 * self.g); m = np.full(self.s, -9.0, f32); dome = np.zeros(self.s, f32)
        for k in range(5):
            t = a0 + k * 2 * np.pi / 5; e = r * 0.46 - np.hypot(X - np.cos(t) * r * 0.56, Y - np.sin(t) * r * 0.56); dome = np.maximum(dome, round_(e, r * 0.40, r * 0.30)); m = np.maximum(m, e)
        m = np.maximum(m, r * 0.42 - q); self.d = np.maximum(self.d, m); t = np.clip(q / r, 0, 1); c = mixc(np.asarray(rgb, f32) * np.array([0.92, 0.55, 0.60]), np.minimum(1, np.asarray(rgb, f32) * np.array([1.05, 1.55, 1.50])), sm(t, 0.12, 0.95)); self.lay(m, (c, 0.34, 0.0, 0.0, 0.1), g + up + dome + 0.12 * r)
        h = r * 0.25 - q; self.lay(h, self.gold(1.08, 0.26), g + up + 0.30 * r + round_(h, r * 0.2, r * 0.16))
        for k in range(5): t = a0 + (k + 0.5) * 2 * np.pi / 5; e = r * 0.075 - np.hypot(X - np.cos(t) * r * 0.40, Y - np.sin(t) * r * 0.40); self.lay(e, self.gold(1.1, 0.26), g + up + 0.30 * r + round_(e, 1.2, 1.0))
        return self
    def iron(self, tone=1.0):
        n = noise(self.s, 9, self.seed + 21); r = sm(noise(self.s, 22, self.seed + 22), 0.1, 0.6); return mixc((0.030 * tone, 0.027 * tone, 0.026 * tone), (0.085, 0.040, 0.020), r * 0.6), 0.62 + 0.1 * n, 0.25, n * 0.5 + noise(self.s, 3, self.seed + 23) * 0.35, 0.9
    def enamel(self, rgb, rough=0.30):
        """milk paint on wood: matt, a little uneven, the grain still there under it"""
        n = noise(self.s, 40, self.seed + 31); w = self.maple(0.2 + self.seed % 7 * 0.1, 520); g = w[0] @ np.array([0.3, 0.5, 0.2], f32); g = g / g.mean(); st = ndi.gaussian_filter(np.random.default_rng(self.seed + 34).normal(size=self.s).astype(f32), (0.7 * self.g, 9 * self.g)); st /= st.std() + 1e-6
        return np.asarray(rgb, f32) * (1 + 0.10 * n + 0.05 * st + 0.45 * (g - 1))[..., None], max(rough, 0.48) + 0.04 * st, 0.0, w[3] * 0.8 + st * 0.10 + n * 0.3, 0.25
    def glaze(self, rgb, d, rim=6.0, pool=0.45, specks=1.0):
        """stoneware: the glaze runs thin and rusty over the rim, pools deeper inside, and iron comes through as specks"""
        s = self.s; t = sample(scan('ui_glaze.jpg')[1], self.X / 420, self.Y / 420); n = noise(s, 30, self.seed + 41); c = np.asarray(rgb, f32) * (1 + 0.35 * (t - 1) + 0.06 * n)[..., None]
        c = c * (1 - pool * (1 - sm(d, rim, rim + 13)))[..., None]; r = np.random.default_rng(self.seed + 42); q = np.zeros(s, f32); k = int(self.w * self.h / 260 * specks)
        q[r.integers(0, s[0], k), r.integers(0, s[1], k)] = r.uniform(0.3, 1.0, k); q = np.clip(ndi.gaussian_filter(q, 0.5 * self.g) * 7 + ndi.gaussian_filter(q * (q > 0.86), 1.1 * self.g) * 26, 0, 0.8); c = c * (1 - q[..., None]) + np.array([0.13, 0.055, 0.02], f32) * q[..., None]
        e = 1 - sm(d + noise(s, 12, self.seed + 43) * 1.8, rim * 0.35, rim * 1.15); c = c * (1 - e[..., None]) + np.array([0.560, 0.270, 0.080], f32) * (0.9 + 0.3 * noise(s, 5, self.seed + 44))[..., None] * e[..., None]
        return c, 0.42 + 0.22 * e + 0.05 * n, 0.0, noise(s, 34, self.seed + 45) * 0.9 + noise(s, 6, self.seed + 46) * 0.14 - q * 0.2 + e * noise(s, 3, self.seed + 47) * 0.3, 0.05

    # ---- details
    def screw(self, x, y, r=5.4, a=0.5, tone=0.95):
        """a wooden peg, cut off and sanded: rings in its end"""
        r = r * 1.18; q = np.hypot(self.X - x, self.Y - y); o = np.hypot(self.X - x - r * 0.18, (self.Y - y - r * 0.1) * 1.08); g = ndi.gaussian_filter(self.z, 2)[min(self.s[0] - 1, int(y * self.g)), min(self.s[1] - 1, int(x * self.g))]
        self.z = np.where(q < r * 1.2, np.minimum(self.z, g - 1.2), self.z); self.col = np.where(((q < r * 1.2) & (q > r))[..., None], self.col * 0.4, self.col); m = self.brass(tone); ring = 0.5 + 0.5 * np.cos(o / r * 15)
        return self.lay(r - q, (m[0] * (0.74 + 0.24 * ring)[..., None] * np.array([0.92, 0.84, 0.74], f32), 0.6, 0.0, ring * 0.18, 0.5), g + 0.4 + round_(r - q, r * 0.6, r * 0.34))
    def print_(self, m, rgb, up=0.35, wear=0.5):
        """a second firing: a screened colour, a hair higher, not quite even"""
        n = noise(self.s, 3.2, self.seed + 51) * 0.7 + noise(self.s, 14, self.seed + 52) * 0.5; a = cov(m) * (1 - wear * sm(n, 0.42, 0.75)); self.col = self.col * (1 - a[..., None]) + np.asarray(rgb, f32) * a[..., None]; self.z += up * a; return self
    def chips(self, d, n, spots=(), near=11, seed=0, size=(1.2, 3.6)):
        """paint knocked off the edge, bare wood underneath"""
        r = np.random.default_rng(self.seed + 61 + seed); ys, xs = np.where((d > 0.5) & (d < near)); P = [(xs[i] / self.g, ys[i] / self.g) for i in r.integers(0, len(xs), n)] + list(spots); q = np.full(self.s, 99.0, f32); jag = noise(self.s, 2.0, self.seed + 62) * 2.0 + noise(self.s, 5, self.seed + 64) * 2.2
        for x, y in P: k = r.uniform(*size) * (1 if r.random() > 0.25 else 1.6); q = np.minimum(q, np.hypot((self.X - x) * r.uniform(0.75, 1.3), (self.Y - y) * r.uniform(0.75, 1.3)) - k)
        q = q + jag; hal = (1 - sm(q, 0, 3.6)) * (q > 0) * (d > 0); self.col = self.col * (1 - 0.55 * hal[..., None]) + np.array([0.30, 0.15, 0.06], f32) * 0.5 * hal[..., None]; i = self.maple(0.77, 400); keep = np.where(d > 0, -q, -9)
        return self.lay(keep, i, self.z - 0.7 * np.clip(-q / 1.2, 0, 1))
    def flour(self, m, a=0.5, seed=0):
        """a dusting left by floury hands"""
        n = sm(noise(self.s, 26, self.seed + 71 + seed) * 0.6 + noise(self.s, 5, self.seed + 72 + seed) * 0.35 + noise(self.s, 1.6, self.seed + 73 + seed) * 0.35, 0.12, 0.72) * m * a; self.col = self.col * (1 - n[..., None]) + np.array([0.83, 0.79, 0.71], f32) * n[..., None]; self.rough = self.rough * (1 - n) + 0.95 * n; self.z += n * 0.5; return self

    def save(self, bed=None):
        z = self.z; g = self.g; on = self.d > 0; f = lambda a, k: ndi.gaussian_filter(np.where(on, a, 0), k * g) / (ndi.gaussian_filter(on.astype(f32), k * g) + 1e-3)
        cav = z - f(z, 1.6); wide = z - f(z, 6); low = np.clip(-cav * 0.27 - wide * 0.035, 0, 0.58); high = np.clip(cav * 0.55 - 0.16, 0, 1) * self.wear           # grime in the corners, edges rubbed bright
        c = self.col * (1 - low[..., None] * np.array([0.88, 0.96, 1.0], f32)); c = c * (1 + high[..., None] * 0.85); self.rough = np.clip(self.rough + low * 0.25 - high * 0.08 * (self.metal > 0.5), 0.2, 1)
        np.savez_compressed(os.path.join(OUT, self.name + '.npz'), z=z, d=self.d, c=np.clip(c, 0, 1).astype(np.float16), r=self.rough.astype(np.float16), m=self.metal.astype(np.float16), w=self.w, h=self.h, G=g, **({} if bed is None else {'bed': (bed > 0)})); print('shape', self.name, z.shape, flush=True)


# ---------------------------------------------------------------- colours of milk paint and glaze (linear)
RED, AMBER, MOSS, INDIGO, CREAM, INK = (0.830, 0.110, 0.062), (0.980, 0.520, 0.055), (0.270, 0.500, 0.085), (0.024, 0.300, 0.380), (0.98, 0.91, 0.74), (0.150, 0.050, 0.016)
KOHIKI, CELADON, HONEYG, AQUA = (0.98, 0.91, 0.76), (0.270, 0.560, 0.150), (1.000, 0.610, 0.105), (0.050, 0.420, 0.450)

def text(s, size, font, w, h, cx=None, cy=None, track=0):
    def draw(dr, k, im):
        f = ImageFont.truetype(font, int(size * k)); adv = [f.getlength(c) + track * k for c in s]; x = (cx or w / 2) * k - (sum(adv) - track * k) / 2
        for c, a in zip(s, adv): dr.text((x, (cy or h / 2) * k), c, font=f, fill=255, anchor='lm'); x += a
    return raster(w, h, draw)

def tray(name, w, h, g, fw=33, flour=True, corners=True, bed=True):
    """a serving tray somebody whittled: fat caramel frame, maple bed, a paw in every corner"""
    p = Piece(name, w, h, g); X, Y = p.X, p.Y; d = rrect(w, h, 12, 40); p.d = d + noise(p.s, 60, 3) * 0.9
    side = np.minimum(X, w - X) < np.minimum(Y, h - Y); inn = d - fw                                     # which rail we are on, cut at 45 degrees
    prof = round_(d, 15, 25) - 4.2 * sm(d, fw - 9, fw - 1) - 1.5 * np.exp(-((d - 12.5) / 1.3) ** 2) - 0.9 * np.exp(-((d - 17) / 0.9) ** 2)
    a, b = p.walnut(False, 0.12), p.walnut(True, 0.57); mat = tuple(np.where(side[..., None] if i == 0 else side, b[i], a[i]) for i in range(5)); p.lay(d, mat, prof)
    m = np.abs(np.minimum(X, w - X) - np.minimum(Y, h - Y)); cut = (1 - sm(m, 0.4, 1.7)) * (d < fw) * (np.minimum(X, w - X) < fw + 20); p.z -= 1.1 * cut; p.col *= (1 - 0.6 * cut)[..., None]
    p.lay(inn + 3.4, p.brass(0.95), 12.8 + round_(np.minimum(inn + 3.4, 1.4 - inn), 2.4, 1.9))             # the fillet
    p.lay(inn, p.maple(), 8.6 + 0 * inn)
    n = sm(noise(p.s, 70, 91), 0.25, 0.8); p.col = np.where((inn > 0)[..., None], p.col * (1 - 0.10 * n - 0.20 * (1 - sm(inn, 0, 26)))[..., None], p.col)
    p.whittle((d > 0) * (1 - sm(d, fw - 12, fw - 5)), 2.2, 30)
    if corners:
        ln = np.minimum(d - 11.6, 16.6 - d); p.lay(ln, p.lacquer((0.030, 0.330, 0.360)), 21.5 + round_(ln, 1.6, 0.9)); p.studs([(x, y) for x in np.linspace(w * 0.12, w * 0.88, 9) for y in (24, h - 24)] + [(x, y) for y in np.linspace(h * 0.18, h * 0.82, 5) for x in (24, w - 24)], 2.7)
        for sx, sy in ((1, 1), (-1, 1), (1, -1), (-1, -1)): p.fitting(3 if sx > 0 else w - 3, 3 if sy > 0 else h - 3, sx, sy, 74, 2.8)
        p.leaf(66, 72, 26, 0.75, up=3); p.blossom(58, 60, 19, 0.2, up=5); p.blossom(84, 47, 11, 0.9, (0.97, 0.62, 0.62), up=5)
    if flour: p.flour(sm(inn, 4, 30) * (1 - sm(np.minimum(np.hypot(X, h - Y), np.hypot(w - X, Y)), 60, 300)), 0.55)
    return p

FLAT = lambda p: (np.asarray((0.55, 0.55, 0.55), f32), 0.9, 0.0, 0.0, 0.0)

def button(name, w, h, rgb, seed=0):
    """a plank of walnut, chamfered by hand, with an enamel plate let into it and two brass screws"""
    p = Piece(name, w, h); d = rrect(w, h, 9, 38) + noise(p.s, 50, seed + 3) * 1.3; p.d = d; a = noise(p.s, 24, seed + 9)
    p.lay(d, p.walnut(False, 0.13 + seed * 0.21, 560), round_(d, 10, 21) + np.abs(a) * 1.4 - 1.0 * np.exp(-((d - 11.5) / 0.9) ** 2)); p.whittle((d > 0) * 1.0, 2.0, 22); q = rrect(w, h, 26, 24); p.lay(q + 2.6, p.brass(0.95), 16.5 + round_(np.minimum(q + 2.6, 1.6 - q), 2.1, 2.2))
    k = np.clip(1 - ((p.Y - h / 2) / (h / 2 - 26)) ** 2, 0, 1); p.lay(q, p.enamel(rgb), 15.6 + round_(q, 4, 2.6) + 2.4 * k); p.print_(np.minimum(q - 5.2, 6.5 - q), CREAM, 0.2, 0.45); p.chips(q, 2, near=4, seed=seed, size=(0.7, 1.8))
    p.studs([(17.4, h / 2 + o) for o in (-15, 0, 15)] + [(w - 17.4, h / 2 + o) for o in (-15, 0, 15)], 2.9)
    p.save()

def note():
    """a leaf from the kitchen pad: soft paper, folded once each way, torn along the top, a little butter on it"""
    w, h = 430, 270; p = Piece('note', w, h); X, Y = p.X, p.Y; r = np.random.default_rng(5)
    tear = noise(p.s, 6, 11)[0][None, :] * 2.6 + noise(p.s, 1.6, 12)[0][None, :] * 1.3; d = np.minimum(np.minimum(X - 14, w - 14 - X) + noise(p.s, 40, 13) * 0.7, np.minimum(Y - 15 - tear, h - 15 - Y + noise(p.s, 44, 14) * 0.8)); p.d = d
    fib = r.normal(size=p.s).astype(f32); f1 = ndi.gaussian_filter(fib, (0.5, 5)); f2 = ndi.gaussian_filter(fib[::-1], (5, 0.5)); f1 /= f1.std(); f2 /= f2.std(); mott = noise(p.s, 34, 15); fx, fy = X - 219 - noise(p.s, 60, 16) * 1.2, Y - 141 - noise(p.s, 60, 17) * 1.2
    c = np.asarray((0.975, 0.925, 0.800), f32) * (1 + 0.022 * mott + 0.012 * f1 + 0.010 * f2)[..., None]; e = 1 - sm(d, 0, 9); c = c * (1 - e[..., None] * np.array([0.03, 0.07, 0.14], f32))
    fr = np.maximum(np.clip(1.5 - np.abs(np.minimum(np.minimum(X - 27, w - 27 - X), np.minimum(Y - 33, h - 28 - Y))), 0, 1) * 0.75, np.clip(1.0 - np.abs(np.minimum(np.minimum(X - 32, w - 32 - X), np.minimum(Y - 38, h - 33 - Y))), 0, 1) * 0.5) * (noise(p.s, 5, 31) * 0.25 + 0.80); c = mixc(c, (0.055, 0.400, 0.430), np.clip(fr, 0, 1))
    for bx, by, br, k in ((360, 218, 15, 0.10),): q = br - np.hypot(X - bx, (Y - by) * 1.12) + noise(p.s, 12, 18) * 4; c = c * (1 - k * cov(q)[..., None] * np.array([0.7, 0.9, 1.3], f32)) * (1 - 0.10 * np.exp(-(q / 1.1) ** 2))[..., None]
    fold = np.exp(-(fx / 0.8) ** 2) + np.exp(-(fy / 0.8) ** 2); c = c * (1 - 0.13 * fold)[..., None]; c = c * (1 + 0.05 * np.exp(-((fx - 2) / 1.4) ** 2) + 0.05 * np.exp(-((fy - 2) / 1.4) ** 2))[..., None]
    lift = 1.8 + 11 * np.exp(-(((w - X) ** 2 + (h - Y) ** 2) / 95 ** 2)) + 7 * np.exp(-((X ** 2 + (h - Y) ** 2) / 80 ** 2)) + 3.0 * np.exp(-np.abs(fx) / 46) + 2.6 * np.exp(-np.abs(fy) / 40) + noise(p.s, 80, 19) * 1.6
    p.lay(d, (c, 0.93, 0.0, f1 * 0.05 + f2 * 0.05 + noise(p.s, 9, 20) * 0.10, 0.0), lift)
    p.blossom(382, 224, 17, 0.35, up=1.0); p.blossom(357, 238, 10, 1.0, (0.98, 0.66, 0.64), up=1.0); p.leaf(366, 220, 24, 3.55, up=0.6); p.save()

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
    p.lay(d, p.lacquer((0.020, 0.250, 0.280)), z); p.lay(np.where(e < 38, d, -9), p.walnut(False, 0.3, 300), z); p.lay(np.where((e > 29.5) & (e < 36), d, -9), p.gold(1.04, 0.24), z + 0.6); p.save()

def frames():
    """frames without a bed: a big one for notices, a tag for the names of things, a walnut one for money"""
    w, h = 460, 230; p = Piece('plate', w, h); d = rrect(w, h, 12, 32) + noise(p.s, 60, 3) * 0.6; p.d = d; X, Y = p.X, p.Y; side = np.minimum(X, w - X) < np.minimum(Y, h - Y); inn = d - 19; prof = round_(d, 11, 19) - 3.0 * sm(d, 13, 18.5) - 1.1 * np.exp(-((d - 9) / 1.0) ** 2); a, b = p.walnut(False, 0.12), p.walnut(True, 0.57)
    p.lay(d, tuple(np.where(side[..., None] if i == 0 else side, b[i], a[i]) for i in range(5)), prof); m = np.abs(np.minimum(X, w - X) - np.minimum(Y, h - Y)); cut = (1 - sm(m, 0.4, 1.5)) * (d < 19) * (np.minimum(X, w - X) < 34); p.z -= 0.6 * cut; p.col *= (1 - 0.35 * cut)[..., None]; p.whittle((d > 0) * (d < 17), 1.5, 20)
    p.lay(inn + 2.6, p.gold(1.0, 0.26), 10.4 + round_(np.minimum(inn + 2.6, 1.2 - inn), 1.9, 1.9)); ln = np.minimum(d - 6.0, 9.6 - d); p.lay(ln, p.lacquer((0.030, 0.330, 0.360)), 17.0 + round_(ln, 1.2, 0.8)); p.lay(inn, FLAT(p), 7 + 0 * inn)
    b0 = inn - 0.8
    for sx, sy in ((1, 1), (-1, 1), (1, -1), (-1, -1)): p.fitting(12 if sx > 0 else w - 12, 12 if sy > 0 else h - 12, sx, sy, 40, 2.4)
    b0 = np.where(p.z > 12, -9, b0); 
    for x, y, L, a in ((22, 25, 34, 1.46), (20, 23, 46, 0.04)): p.leaf(x, y, L, a, 0.36, 0.82 if L < 40 else 1.05); b0 = np.where(p.d > d + 0.5, -9, b0)
    p.blossom(31, 31, 17, 0.25, up=3.0); p.blossom(52, 25, 10, 1.0, (0.98, 0.66, 0.64), up=2.0); p.save(np.where(p.z > 12, -9, b0))
    w, h = 300, 92; p = Piece('hint', w, h); d = rrect(w, h, 10, 24) + noise(p.s, 40, 6) * 0.7; p.d = d; n = p.maple(0.6); burn = 1 - sm(d + noise(p.s, 9, 7) * 1.2, 1.5, 7); a = p.walnut(False, 0.52, 420); p.lay(d, a, round_(d, 8, 14)); p.whittle((d > 0) * (d < 10), 1.1, 16); gl = np.minimum(d - 7.6, 10.6 - d); p.lay(gl, p.gold(1.0, 0.26), 11.2 + round_(gl, 1.4, 1.6)); p.lay(d - 10.2, FLAT(p), 9.5 + 0 * d); q0 = d - 10.6
    for sx, sy in ((-1, 1), (1, -1), (-1, -1)): p.fitting(9 if sx > 0 else w - 9, 9 if sy > 0 else h - 9, sx, sy, 24, 1.8)
    p.leaf(24, 24, 26, 0.10, 0.36, 1.25, 2.6); p.leaf(22, 26, 22, 1.45, 0.38, 1.05, 2.2); p.blossom(22, 22, 13, 0.25, up=2.6)
    p.save(np.where(p.z > 11, -9, q0))
    p = Piece('hint_cocoa', w, h); d = rrect(w, h, 10, 24) + noise(p.s, 40, 6) * 0.7; p.d = d; p.lay(d, p.walnut(False, 0.33, 420), round_(d, 7, 13)); p.whittle((d > 0) * (d < 9), 1.0, 16); gl = np.minimum(d - 6.4, 9.6 - d); p.lay(gl, p.gold(1.02, 0.24), 11.4 + round_(gl, 1.5, 1.8)); p.lay(d - 9.2, FLAT(p), 9.0 + 0 * d); q0 = d - 9.8
    for sx, sy in ((1, 1), (-1, 1), (1, -1), (-1, -1)): p.fitting(9 if sx > 0 else w - 9, 9 if sy > 0 else h - 9, sx, sy, 25, 1.9)
    p.save(np.where(p.z > 11, -9, q0))

def beds():
    """the grain that lies inside the frames"""
    for nm, m in (('bed_maple', lambda p: p.maple(0.31, 820)), ('bed_walnut', lambda p: p.lacquer(waves=0.55))):
        p = Piece(nm, 760, 300, 1.4); c = m(p)[0] * (1.0 if nm == 'bed_maple' else 1.18); c = np.where(c <= 0.0031308, c * 12.92, 1.055 * np.clip(c, 0, 1) ** (1 / 2.4) - 0.055); Image.fromarray((np.clip(c, 0, 1) * 255).astype(np.uint8)).save(os.path.join(OUT, 'out', nm + '.png'))

def medal(name, rgb):
    """a step: a glazed dish let into a turned walnut ring, brass between them"""
    w = h = 132; p = Piece(name, w, h); d, a, x, y = circle(w, h, 58); p.d = d; p.lay(d, p.walnut(False, 0.2 + len(name) * 0.07, 300), round_(d, 8, 17) - 2.2 * sm(d, 10, 13.5)); p.whittle((d > 0) * (d < 12), 1.0, 15); q = d - 14; p.lay(q + 3.0, p.gold(1.02, 0.24), 13.0 + round_(np.minimum(q + 3.0, 1.6 - q), 2.2, 2.6)); g = p.glaze(rgb, q, 1.0, 0.22, 0.25)
    if name in ('chip_ink', 'chip_done'): w_ = p.seigaiha(13.0) * sm(q, 2, 6); g = (mixc(g[0], np.minimum(1, g[0] * 1.55 + 0.03), w_ * 0.5), *g[1:])
    p.lay(q, g, 10 + round_(q, 4, 2.2) - 4.2 * sm(q, 3, 28)); k = 12 if name != 'chip_now' else 20; p.studs([(w / 2 + 51.2 * np.cos(t), h / 2 + 51.2 * np.sin(t)) for t in np.arange(k) * 2 * np.pi / k], 2.5); p.save()

def tick():
    """a finished step: a gold blossom with a white check fired into it"""
    w = h = 90; p = Piece('tick', w, h, 3.0); m = np.full(p.s, -9.0, f32)
    for k in range(5): t = -np.pi / 2 + k * 2 * np.pi / 5; m = np.maximum(m, 19 - np.hypot(p.X - 45 - np.cos(t) * 20, p.Y - 46 - np.sin(t) * 20))
    m = np.maximum(m, 24 - np.hypot(p.X - 45, p.Y - 46)); p.d = m; p.lay(m, p.gold(1.04, 0.25), round_(m, 5, 10)); q = m - 4.6; p.lay(q, p.enamel((0.230, 0.520, 0.110), 0.25), 9.6 + round_(q, 3, 2.0))
    d = raster(w, h, lambda dr, s, im: (dr.line([(29 * s, 46 * s), (41 * s, 58 * s), (62 * s, 33 * s)], fill=255, width=int(9 * s), joint='curve'), [dr.ellipse([(x - 4.5) * s, (y - 4.5) * s, (x + 4.5) * s, (y + 4.5) * s], fill=255) for x, y in ((29, 46), (41, 58), (62, 33))])); p.lay(d, (np.asarray((0.98, 0.94, 0.84), f32), 0.35, 0.0, 0.0, 0.1), 12 + round_(d, 4, 4.5)); p.save()

def star(name, iron=False):
    """a cast star with ten facets"""
    w = h = 120; p = Piece(name, w, h); a = -np.pi / 2 + np.arange(10) * np.pi / 5; r = np.where(np.arange(10) % 2, 23.5, 53); P = [(60 + r_ * np.cos(t), 63 + r_ * np.sin(t)) for r_, t in zip(r, a)]
    d = raster(w, h, lambda dr, s, im: dr.polygon([(x * s, y * s) for x, y in P], fill=255)) + 2.2; ang = np.arctan2(p.Y - 63, p.X - 60) + np.pi / 2; k = np.abs(((ang / (2 * np.pi) * 5) % 1) - 0.5) * 2            # 1 along a point, 0 in the notch
    rad = np.hypot(p.X - 60, p.Y - 63); edge = 23.5 * 53 * np.sin(np.pi / 5) / (53 * np.sin(np.pi / 5 * k) + 23.5 * np.sin(np.pi / 5 * (1 - k)) + 1e-6); z = 5 + 21 * np.clip(1 - rad / (edge + 2), 0, 1)
    p.d = d; z = np.minimum(z, round_(d, 2.6, 7) + 22 * np.clip(1 - rad / (edge + 2), 0, 1)); p.lay(d, p.iron(1.3) if iron else p.gold(1.06, 0.30), ndi.gaussian_filter(z, 0.45 * p.g)); p.save()

def rounds():
    medal('chip', KOHIKI); medal('chip_now', RED); medal('chip_done', CELADON); medal('chip_honey', HONEYG); medal('chip_ink', AQUA); tick()
    w = h = 90; p = Piece('check', w, h)
    d = raster(w, h, lambda dr, s, im: (dr.line([(21 * s, 48 * s), (38 * s, 65 * s), (71 * s, 25 * s)], fill=255, width=int(11 * s), joint='curve'), [dr.ellipse([(x - 5.5) * s, (y - 5.5) * s, (x + 5.5) * s, (y + 5.5) * s], fill=255) for x, y in ((21, 48), (38, 65), (71, 25))])); p.d = d; p.lay(d, p.brass(1.1, 0.28), round_(d, 5, 7)); p.save()
    # the marker: a cherry
    w = h = 120; p = Piece('heart', w, h); d, a, x, y = circle(w, h, 43); d = d + 1.2 * np.cos(a * 2 + 0.6) - 5.0 * np.exp(-(((p.X - 60) / 9) ** 2 + ((p.Y - 17) / 7) ** 2)); p.d = d; n = noise(p.s, 16, 7); t = np.clip(np.hypot(p.X - 48, p.Y - 46) / 62, 0, 1)
    c = mixc((0.560, 0.022, 0.026), (0.175, 0.004, 0.012), t) * (1 + 0.12 * n)[..., None]; dip = np.exp(-(((p.X - 62) / 12) ** 2 + ((p.Y - 31) / 7) ** 2)); p.lay(d, (c * (1 - 0.45 * dip[..., None]), 0.20, 0.0, 0.0, 0.0), round_(d, 43, 34) - 9 * dip)
    q = np.minimum(3.0 - np.abs(p.X - 62 - 0.010 * (34 - p.Y) ** 2), np.minimum(p.Y - 5, 34 - p.Y)); p.d = np.maximum(p.d, q); p.lay(q, (np.asarray((0.215, 0.235, 0.045), f32) * (1 + 0.2 * noise(p.s, 5, 9))[..., None], 0.5, 0.0, 0.0, 0.2), 30 + round_(q, 3, 4)); p.save()
    # the coin: struck brass, milled edge, two ears of rice
    w = h = 150; p = Piece('coin', w, h); d, a, x, y = circle(w, h, 66); p.d = d; z = round_(d, 4, 12) + 1.0 * np.cos(a * 96) * np.exp(-((d - 1.6) / 1.6) ** 2) - 3.4 * sm(d, 7.5, 9.5); yen = text('円', 62, KAISEI, w, h, cy=76); z = z + round_(yen, 3, 3.6)
    ear = np.full(p.s, -9.0, f32)
    for sg in (-1, 1):
        for i in range(8):
            t = np.pi / 2 + sg * (0.42 + i * 0.235); cx, cy = 75 + 46 * np.cos(t), 75 + 46 * np.sin(t); b = t + sg * (np.pi / 2 - 0.42)
            for o in (-1, 1): u = (x - cx - o * 3.0 * np.cos(t)) * np.cos(b + o * 0.35) + (y - cy - o * 3.0 * np.sin(t)) * np.sin(b + o * 0.35); v = -(x - cx - o * 3.0 * np.cos(t)) * np.sin(b + o * 0.35) + (y - cy - o * 3.0 * np.sin(t)) * np.cos(b + o * 0.35); ear = np.maximum(ear, 2.6 * (1 - np.sqrt((u / 5.8) ** 2 + (v / 2.6) ** 2)))
    z = z + round_(ear, 2.2, 3.0) + 1.2 * np.exp(-((d - 9.6) / 0.8) ** 2) * (np.cos(a * 72) > -0.2); p.lay(d, p.gold(1.05, 0.32), z); p.save()

def dial():
    """a kitchen timer whittled out of one round: a pie-crust edge, a maple track with burnt minutes, a beaded lip"""
    w = h = 520; p = Piece('dial', w, h); d, a, x, y = circle(w, h, 246); crimp = 2.6 * np.cos(a * 40) * (1 - sm(d, 3, 15)); ring = np.minimum(d + crimp - 2, 62 - d); p.d = ring
    p.lay(ring, p.walnut(False, 0.4, 520), round_(np.minimum(d + crimp - 2, 99), 14, 25) - 5.5 * sm(d, 13, 18) + crimp * 0.8); p.whittle((d > 0) * (d < 17), 1.6, 20)
    lip = np.minimum(d - 46, 62 - d); p.lay(lip, p.walnut(False, 0.15, 420), 15 + round_(lip, 8, 9) + 1.2 * np.cos(a * 64) * np.exp(-((lip - 7) / 4.0) ** 2)); t = np.minimum(d - 17, 46 - d); p.lay(t, p.maple(0.4, 520), 14.5 + round_(t, 3, 1.6))
    gl = np.minimum(d - 15.2, 18.6 - d); p.lay(gl, p.gold(1.02, 0.24), 17.5 + round_(gl, 1.6, 2.2)); gl = np.minimum(d - 44.6, 48.0 - d); p.lay(gl, p.gold(1.02, 0.24), 17.5 + round_(gl, 1.6, 2.2)); deg = np.degrees(a); rad = 246 - d
    def ticks(step, half, lo, hi): e = np.abs((deg + step / 2) % step - step / 2) * np.pi / 180 * rad; return np.minimum(half - e, np.minimum(d - lo, hi - d))
    p.print_(ticks(3, 0.85, 20.5, 27), INK, -0.5, 0.0); p.print_(ticks(15, 1.9, 20.5, 35), INK, -0.8, 0.0); p.save()
    for nm, rgb in (('dial_good', (0.300, 0.590, 0.110)), ('dial_best', (1.000, 0.560, 0.030)), ('dial_bad', (0.860, 0.105, 0.060))):
        p = Piece(nm, w, h); q = np.minimum(d - 17, 46 - d); p.d = q; p.lay(q, p.enamel(rgb, 0.5), round_(q, 5, 5)); p.print_(ticks(3, 0.85, 20.5, 27), INK, -0.3, 0.0); p.print_(ticks(15, 1.9, 20.5, 35), INK, -0.4, 0.0); p.save()

def pot():
    """the bowl the cream lives in, seen from above: hinoki rim, turquoise band, 24 little sockets; pot_on: the sockets with a pearl of honey in each"""
    w = h = 520; T = np.arange(24) * 2 * np.pi / 24 - np.pi / 2; at = [(260 + 219 * np.cos(t), 260 + 219 * np.sin(t)) for t in T]
    p = Piece('pot', w, h); d, a, x, y = circle(w, h, 246); ring = np.minimum(d, 52 - d); p.d = ring; p.lay(ring, p.walnut(False, 0.3, 520), round_(np.minimum(d, 99), 12, 22) - 4.0 * sm(d, 11, 15)); p.whittle((d > 0) * (d < 14), 1.4, 20)
    b = np.minimum(d - 14, 40 - d); p.lay(b, p.lacquer((0.020, 0.400, 0.420)), 17.0 + round_(b, 6, 4.5)); lip = np.minimum(d - 38, 52 - d); p.lay(lip, p.glaze((0.930, 0.860, 0.700), lip, 1.0, 0.1, 0.0), 13 + round_(lip, 7, 9))
    for lo in (12.6, 37.0): gl = np.minimum(d - lo, lo + 3.6 - d); p.lay(gl, p.gold(1.04, 0.24), 19.0 + round_(gl, 1.8, 2.4))
    q = np.full(p.s, -99.0, f32)
    for x0, y0 in at: q = np.maximum(q, 9.6 - np.hypot(p.X - x0, p.Y - y0))
    p.lay(q, p.gold(1.02, 0.26), 21.0 + round_(np.minimum(q, 99), 2.6, 2.6)); e = q - 2.7; p.lay(e, (np.broadcast_to(np.asarray((0.006, 0.100, 0.115), f32), (*p.s, 3)), 0.35, 0.0, 0.0, 0.1), 20.5 - 2.6 * sm(e, 0, 3)); p.save()
    p = Piece('pot_on', w, h); p.d = q; p.lay(q, p.gold(1.06, 0.24), 21.0 + round_(np.minimum(q, 99), 2.6, 2.6)); e = q - 2.3; c = mixc((1.0, 0.470, 0.030), (1.0, 0.760, 0.180), sm(e, 1, 6)); p.lay(e, (c, 0.16, 0.0, 0.0, 0.0), 21.5 + round_(e, 7.3, 8.5)); p.save()

def bark(p, off=0.0, size=260):
    """thick ridged bark that runs along the log, moss in the cracks"""
    X, Y = p.X, p.Y; k_ = size / 260; rd = np.random.default_rng(p.seed + 33); st = lambda a, b: (lambda n: n / n.std())(ndi.gaussian_filter(rd.normal(size=p.s).astype(f32), (a * k_ * p.g, b * k_ * p.g)))
    big, mid, fine = st(4.6, 34), st(2.1, 15), st(0.7, 5); ridge = 1 - np.abs(np.sin(big * 1.5 + mid * 0.45)) ** 0.8; k = np.clip(1 - ridge * 1.25 + 0.10 * mid + 0.05 * fine, 0, 1); m = sm(noise(p.s, 38, p.seed + 34) + 0.25 * noise(p.s, 6, p.seed + 35), 0.36, 0.80)
    c = mixc((0.075, 0.032, 0.015), (0.330, 0.175, 0.085), sm(k, 0.02, 0.85)) * (1 + 0.10 * fine + 0.10 * noise(p.s, 60, p.seed + 36))[..., None]; c = mixc(c, np.asarray((0.185, 0.215, 0.055), f32) * (0.7 + 0.5 * k)[..., None], m * 0.55); return c, 0.86, 0.0, (k - 0.5) * 5.0 + fine * 0.25 + m * 0.8, 0.30

def paper(p, q, dip, seed=3):
    """baking paper pressed into a hollow: folded once, crumpled a little, a few buttery spots"""
    X, Y = p.X, p.Y; r = np.random.default_rng(seed); z = np.zeros(p.s, f32); wx, wy = noise(p.s, 30, seed + 1) * 9, noise(p.s, 30, seed + 2) * 9
    for k in range(9):
        a = r.uniform(0, np.pi); L = r.uniform(26, 74); u = ((X + wx) * np.cos(a) + (Y + wy) * np.sin(a)) / L + r.uniform(); m = sm(noise(p.s, 46, seed + 20 + k), -0.15, 0.55); z += (np.abs(u % 1 - 0.5) * 2 - 0.5) * m * (L / 46)
    but = sm(noise(p.s, 15, seed + 50) + 0.4 * noise(p.s, 4, seed + 51), 0.72, 1.05); c = np.asarray((0.900, 0.700, 0.420), f32) * (1 + 0.08 * z + 0.05 * noise(p.s, 70, seed + 52) + 0.03 * noise(p.s, 1.2, seed + 53))[..., None]; c = mixc(c, np.asarray((0.760, 0.500, 0.220), f32), but * 0.45)
    p.lay(q, (c * (0.60 + 0.40 * sm(q, 0, 7))[..., None], 0.62 - 0.20 * but, 0.0, z * 1.5, 0.15), dip - round_(q, 10, 7))

def bar():
    """a hollowed branch, bark left on, pale sapwood round the cut, lined with baking paper: the cookies lie in it (ui/row.js)"""
    w, h = 480, 96; p = Piece('bar', w, h); d0 = rrect(w, h, 8, 38); d = d0 + noise(p.s, 34, 3) * 1.6 + noise(p.s, 9, 4) * 0.7 + 1.2; p.d = d
    p.lay(d, bark(p), round_(d, 9, 17)); q = d0 - 6.5 + noise(p.s, 26, 8) * 0.5; p.lay(q, p.brass(1.02), 15.5 + round_(q, 3, 3) - 4 * sm(q, 3, 6)); paper(p, d0 - 11.5, 11)
    p.leaf(450, 25, 25, -0.62, up=3); p.leaf(449, 24, 20, -1.75, up=3.6); p.save()

def log():
    """the loading log: a fallen branch hollowed like a trough, sapwood round the cut, sawn ends, mushrooms and a sprig"""
    w, h = 1180, 230; p = Piece('log', w, h, 1.7); X, Y = p.X, p.Y; cy = 126; hw = 69 + noise(p.s, 190, 3)[int(120 * p.g)][None, :] * 7 + noise(p.s, 44, 4)[int(120 * p.g)][None, :] * 2.6; cc = cy + noise(p.s, 240, 5)[int(60 * p.g)][None, :] * 4
    v = (Y - cc) / hw; bul = 15 * np.sqrt(np.clip(1 - v ** 2, 0, 1)); d = np.minimum((1 - np.abs(v)) * hw + noise(p.s, 9, 6) * 1.6, np.minimum(X - 56, w - 44 + bul - X)); p.d = d
    p.lay(d, bark(p, size=300), 44 * np.sqrt(np.clip(1 - v ** 2 * 0.98, 0, 1)) - 14)
    # the near end was sawn: its face, rings and a crack, inside a collar of bark
    u, t = (X - 56) / 21, (Y - cc) / (hw - 0.5); rr = np.hypot(u, t); col = (1 - rr) * 21; b = bark(p, size=200); p.d = np.maximum(p.d, col); p.lay(col, b, 26 + round_(col, 3, 4)); n = noise(p.s, 14, 9) * 0.05 + noise(p.s, 30, 10) * 0.06; ring = 0.5 + 0.5 * np.cos((rr + n) * 40); m = p.brass(0.95); q = col - 2.6
    ck = np.exp(-((t - 0.25 * u - 0.05) / 0.018) ** 2) * (u > 0.05) * (rr < 0.8); p.lay(q, (m[0] * (0.66 + 0.30 * ring - 0.5 * ck)[..., None] * np.array([1.0, 0.86, 0.70], f32) * (1 - 0.35 * sm(rr, 0.78, 0.92))[..., None], 0.72, 0.0, ring * 0.35 - ck * 1.5, 0.4), 28 + 0 * q)
    e = noise(p.s, 40, 11) * 2.2 + noise(p.s, 12, 12) * 0.8; g0 = np.minimum(w / 2 - 118 - np.abs(X - w / 2), 0); r_ = 46 - np.hypot(np.maximum(np.abs(X - w / 2) - (w / 2 - 158), 0), Y - cy); q = r_ + e; p.lay(q, p.brass(1.03), 33 + round_(q, 4, 4) - 5 * sm(q, 5, 10)); p.whittle((q > 0) * (q < 11), 1.2, 16, 5)
    paper(p, r_ - 8.5, 26, 7)
    # moss along the top, mushrooms on the left shoulder, a sprig on the right
    mo = 8.5 - np.abs(Y - (cc - hw + 6 + noise(p.s, 30, 13) * 3)) + noise(p.s, 24, 14) * 6 + noise(p.s, 4, 15) * 2.4 - 6 * (1 - sm(noise(p.s, 130, 16), -0.05, 0.5)); mo = np.minimum(mo, d + 3); p.d = np.maximum(p.d, mo); t = np.clip(0.5 + 0.5 * noise(p.s, 3.2, 17), 0, 1); p.lay(mo, (mixc((0.090, 0.135, 0.022), (0.315, 0.370, 0.075), t), 0.95, 0.0, t * 2.4, 0.1), 24 + round_(mo, 6, 8))
    for x, y, s_ in ((118, 58, 1.0), (146, 66, 0.68), (92, 70, 0.6)):
        st = np.minimum(5.2 * s_ + 0.05 * (Y - y) - np.abs(X - x), np.minimum(Y - y, y + 26 * s_ - Y)); p.d = np.maximum(p.d, st); p.lay(st, (np.asarray((0.80, 0.68, 0.48), f32), 0.7, 0.0, 0.0, 0.0), 34 + round_(st, 5, 7)); u, t_ = (X - x) / (20 * s_), (Y - y - 2) / (16 * s_); cap = np.where(Y < y + 5 * s_ + 1.5 * np.sin(X * 0.4), (1 - np.hypot(u, t_)) * 16 * s_, -9)
        dots = np.zeros(p.s, f32)
        for dx, dy, dr in ((-8, -5, 2.6), (3, -8, 3.0), (10, -2, 2.2), (-1, 0, 1.9), (-14, 1, 1.7)): dots = np.maximum(dots, cov(dr * s_ - np.hypot(X - x - dx * s_, (Y - y - dy * s_) * 1.15)))
        p.d = np.maximum(p.d, cap); c = mixc((0.620, 0.130, 0.045), (0.330, 0.040, 0.020), sm(np.hypot(u, t_), 0.2, 1.0)); p.lay(cap, (mixc(c, (0.93, 0.83, 0.66), dots), 0.42, 0.0, dots * 1.0, 0.0), 40 + round_(cap, 14 * s_, 15 * s_))
    tw = np.minimum(3.4 - np.abs(X - (w - 128) - (58 - Y) * 0.34), np.minimum(Y - 26, 66 - Y)); p.d = np.maximum(p.d, tw); p.lay(tw, bark(p, size=120), 34 + round_(tw, 3, 5))
    for x, y, L, a in ((w - 117, 30, 40, -0.55), (w - 119, 32, 33, -2.35), (w - 122, 46, 30, 0.05)): p.leaf(x, y, L, a, up=8, w=0.36)
    p.save()

def guides():
    w = h = 200; p = Piece('spot', w, h); d, a, x, y = circle(w, h, 84); r = 84 - d; q = 5.4 - np.abs(r - 82); p.d = q; p.lay(q, (np.asarray((0.62, 0.42, 0.21), f32) * (0.66 + 0.44 * np.abs(np.cos(a * 27 + (r - 82) * 0.31)))[..., None], 0.85, 0.0, noise(p.s, 1.5, 6) * 0.3, 0.2), round_(q, 5.4, 8) * (0.8 + 0.3 * np.abs(np.cos(a * 27 + (r - 82) * 0.31)))); p.save()
    w = h = 44; p = Piece('dot', w, h); d, *_ = circle(w, h, 15); p.d = d; p.lay(d, p.brass(1.12, 0.26), round_(d, 14, 14)); p.save()

def pick():
    """the pointer: a kuromoji sweet pick, bark left on, bound with red thread"""
    w = h = 128; p = Piece('paw', w, h, 3.0); X, Y = p.X, p.Y; t = np.clip((Y - 13) / 104, 0, 1); hw = 10.8 * np.clip(t / 0.50, 0, 1) ** 0.72 * (1 + 0.05 * np.sin(Y * 0.21)) + 0.9; u = X - 64 - 1.6 * np.sin(Y * 0.028); d = np.minimum(np.minimum(hw - np.abs(u), Y - 11.5), 118 - Y); p.d = d
    bev = np.clip(1 - np.abs(u) / hw, 0, 1); cut = Y < 69 + noise(p.s, 9, 4) * 3; z = np.where(cut, 15 * np.minimum(bev * 1.7, 0.72 + 0.28 * bev), 17 * np.sqrt(np.clip(1 - (u / hw) ** 2, 0, 1))) * (0.55 + 0.45 * t)
    p.lay(d, p.wood((0.42, 0.235, 0.105), (0.74, 0.52, 0.29), True, 260, 0.2, 0.25, 'ui_maple.jpg'), z); b = p.wood((0.030, 0.020, 0.013), (0.13, 0.085, 0.052), True, 150, 0.7, 0.9); n = noise(p.s, 7, 71); g = sm(noise(p.s, 11, 72), 0.15, 0.5)
    p.lay(np.where(cut, -9, d), (b[0] * (1 - 0.35 * g[..., None]) + np.array([0.19, 0.18, 0.13]) * 0.35 * g[..., None], 0.78, 0.0, b[3] + n * 1.1, 0.5), z + 1.1)
    q = np.minimum(np.minimum(d + 1.6, Y - 70), 86 - Y); ph = (Y + u * 0.10) * 1.9; p.d = np.maximum(p.d, q); c = np.asarray((0.45, 0.025, 0.022), f32) * (1 + 0.25 * np.sin(ph * 1.0 + u * 2.4))[..., None]; p.lay(q, (c, 0.72, 0.0, 0.0, 0.2), z + 2.2 + 1.7 * np.abs(np.sin(ph / 2)) + 0.25 * np.sin(u * 2.6 + ph)); p.save()

def back():
    w = h = 120; p = Piece('back', w, h); d, a, x, y = circle(w, h, 53); p.d = d; p.lay(d, p.walnut(False, 0.9, 320), round_(d, 7, 17) - 1.3 * np.exp(-((d - 8.6) / 0.8) ** 2)); q = d - 12; p.lay(q + 2.6, p.gold(1.02, 0.25), 14 + round_(np.minimum(q + 2.6, 1.6 - q), 2, 2)); p.lay(q, p.lacquer(), 13 - 2.0 * sm(q, 0, 5))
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
    d = np.minimum(np.minimum(Y - 58 - e, 322 + e2 - Y), np.minimum(X - 24, w - 24 - X) + noise(p.s, 26, 7) * 1.6); d = ndi.gaussian_filter(d, 1.5); p.d = d; b = p.wood((0.330, 0.130, 0.036), (0.860, 0.460, 0.160), False, 1150, 0.21, 0.7, knots=0.30, pit=0.3)
    adze = np.abs(noise(p.s, 30, 41)) * 2.4 + noise(p.s, 110, 42) * 2; p.lay(d, b, round_(d, 15, 24) + adze); bark = (1 - sm(d + noise(p.s, 16, 43) * 4, 3, 9)) * (np.minimum(X, w - X) > 34); p.col = p.col * (1 - 0.72 * bark[..., None]); p.z += bark * noise(p.s, 5, 44) * 2.2
    ck = np.abs(Y - 214 - noise(p.s, 40, 45) * 9 - 6 * np.sin(X * 0.02)); ck2 = np.abs(Y - 128 - noise(p.s, 40, 46) * 8); crack = np.maximum((1 - sm(ck, 0.3, 2.4)) * (1 - sm(X, 90, 150)), (1 - sm(ck2, 0.3, 2.0)) * sm(X, w - 130, w - 80)); p.z -= crack * 9; p.col *= (1 - 0.85 * crack)[..., None]
    t = text('Crumbcraft', 206, SERIF, w, h, cx=700, cy=184, track=4); groove = np.exp(-((t + 5) / 4.5) ** 2) * (t < 0); p.z -= 5.5 * groove; p.col *= (1 - 0.45 * groove)[..., None]
    n = noise(p.s, 3.0, 47) * 0.6 + noise(p.s, 18, 48) * 0.6; worn = sm(n, 0.50, 0.72) * 0.75; g = p.enamel((0.98, 0.93, 0.80), 0.50); face = g[0] * (1 - worn[..., None]) + b[0] * 1.5 * worn[..., None]; p.lay(t, (face, 0.62, 0.0, g[3] * 0.5 + b[3] * 0.8 - worn * 0.8, 0.12), 27 + round_(t, 6, 13))
    for x in (78, w - 78):                                                                    # iron eyes and the rope it hangs from
        q = np.hypot(X - x, Y - 84); p.lay(15 - q, p.iron(1.5), 26 + round_(np.minimum(15 - q, q - 5), 5, 6)); u = X - x - 1.2 * np.sin(Y * 0.09); r = np.minimum(6.6 - np.abs(u), 92 - Y); ph = Y * 0.62 + u * 0.72; p.d = np.maximum(p.d, r)
        tw = np.random.default_rng(8).normal(size=p.s).astype(f32); tw = ndi.gaussian_filter(tw, 0.7); p.lay(r, (np.asarray((0.42, 0.29, 0.155), f32) * (0.72 + 0.4 * np.abs(np.sin(ph / 2)) + tw * 0.35)[..., None], 0.9, 0.0, tw * 1.6, 0.2), 33 + 7 * np.sqrt(np.clip(1 - (u / 6.6) ** 2, 0, 1)) + 2.6 * np.abs(np.sin(ph / 2)))
    p.flour(sm(d, 6, 40) * (t < -3) * (1 - sm(np.hypot(X - 1240, Y - 330), 40, 330)), 0.55); p.save()

def word(name, s, size, rgb):
    w = int(ImageFont.truetype(SERIF, size).getlength(s) + 84); h = int(size * 1.6); p = Piece(name, w, h); t = text(s, size, SERIF, w, h, cy=h * 0.5, track=1.5); p.d = t + 9.5; p.lay(p.d, p.walnut(False, 0.3), round_(p.d, 6, 12)); p.lay(t + 2.4, p.brass(1.08, 0.28), 11 + round_(t + 2.4, 3.6, 6)); p.lay(t - 1.2, p.enamel(rgb, 0.28), 15.5 + round_(t - 1.2, 5, 4)); p.save()

def card():
    """the fridge tile: white porcelain with a cobalt line painted by brush, framed in walnut"""
    w, h = 340, 230; p = Piece('card', w, h); d = rrect(w, h, 9, 14) + noise(p.s, 60, 4) * 0.5; p.d = d; side = np.minimum(p.X, w - p.X) < np.minimum(p.Y, h - p.Y); a, b = p.walnut(False, 0.12), p.walnut(True, 0.57); p.lay(d, tuple(np.where(side[..., None] if i == 0 else side, b[i], a[i]) for i in range(5)), round_(d, 6, 17) - 1.0 * np.exp(-((d - 7) / 0.8) ** 2))
    q = d - 13; p.lay(q, p.enamel((0.97, 0.93, 0.83), 0.30), 13.5 + round_(q, 4, 2.5)); n = noise(p.s, 24, 5) * 0.8; dens = 0.62 + 0.38 * noise(p.s, 16, 6); ink = np.asarray((0.020, 0.300, 0.340), f32); m = cov(1.7 + n - np.abs(q - 7)) * np.clip(dens + 0.25, 0.35, 1); p.col = p.col * (1 - m[..., None]) + ink * (1.25 - 0.4 * dens)[..., None] * m[..., None]; p.save()

SET = {'title': title, 'glyphs2': glyphs2, 'btn_berry': lambda: button('btn_berry', 520, 128, RED), 'btn_honey': lambda: button('btn_honey', 520, 128, AMBER, 1), 'btn_matcha': lambda: button('btn_matcha', 520, 128, MOSS, 2), 'btn_blue': lambda: button('btn_blue', 520, 128, INDIGO, 3), 'btn_small': lambda: button('btn_small', 280, 104, RED, 4),
       'board': lambda: tray('board', 1000, 610, 1.6).save(), 'board_r': lambda: tray('board_r', 640, 600, 1.6).save(), 'card': card, 'note': note, 'peg': peg, 'line': line, 'rail': rail, 'frames': frames, 'beds': beds, 'rounds': rounds, 'dial': dial, 'pot': pot, 'bar': bar, 'log': log, 'guides': guides, 'pick': pick, 'back': back, 'glyphs': glyphs,
       'words': lambda: [word(*a) for a in (('w_perfect', 'Perfect!', 104, AMBER), ('w_nice', 'Nice!', 100, MOSS), ('w_oops', 'Oops!', 100, RED), ('w_ready', 'Ready?', 96, CREAM), ('w_done', 'Done!', 100, AMBER), ('w_soft', 'Too soft', 88, INDIGO), ('w_unlock', 'New skill!', 96, AMBER))]}
if __name__ == '__main__':
    for k in (sys.argv[1:] or SET): SET[k]()
