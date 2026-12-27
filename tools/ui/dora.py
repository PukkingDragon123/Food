"""The little dorayaki, before Blender: his faces, drawn with a brush, and his body, one piece of dough.
    python3 tools/ui/dora.py faces | body [pose ...]     ->  assets_src/dora/face_*.png  pose_*.npz
Learnt from the café's own sweets: the face is tiny, low and close together, never glossy cartoon eyes; limbs are nubs of the same dough.
"""
import os, sys, math
import numpy as np, cv2
from scipy import ndimage as ndi
HERE = os.path.dirname(os.path.abspath(__file__)); OUT = os.path.join(HERE, '../../assets_src/dora'); f32 = np.float32; S = 1536

# ---- faces: x and z run -1..1 over the front of the cake -------------------------------------------------------------------------
class Face:
    def __init__(s, seed): s.r = np.random.default_rng(seed); s.ink = np.zeros((S, S), f32); s.red = np.zeros((S, S), f32); s.tongue = np.zeros((S, S), f32)
    def px(s, x, z): return ((x + 1) / 2 * S, (1 - z) / 2 * S)
    def stroke(s, pts, w, press=None, layer=None):
        """one pull of the brush through a few points: it lands, leans in and lifts off, and the hand is never quite steady"""
        P = np.asarray(pts, float); n = len(P); t = np.linspace(0, n - 1, 260); i = np.clip(t.astype(int), 0, n - 2); u = (t - i)[:, None]; g = lambda k: P[np.clip(k, 0, n - 1)]
        a, b, c, d = g(i - 1), g(i), g(i + 1), g(i + 2); Q = 0.5 * (2 * b + (c - a) * u + (2 * a - 5 * b + 4 * c - d) * u ** 2 + (3 * b - a - 3 * c + d) * u ** 3); k = t / (n - 1)
        wob = ndi.gaussian_filter1d(s.r.normal(size=(260, 2)), 24, axis=0) * 0.028; Q = Q + wob * np.sin(np.pi * k)[:, None]; pr = np.interp(k, *zip(*(press or [(0, 0.62), (0.18, 1.0), (0.7, 0.92), (1, 0.45)]))); pr = pr * (1 + ndi.gaussian_filter1d(s.r.normal(size=260), 18) * 0.5)
        L = s.ink if layer is None else layer
        for (x, z), q in zip(Q, pr): cx, cy = s.px(x, z); cv2.circle(L, (int(cx * 16), int(cy * 16)), int(max(1.0, w * q * S / 4) * 16), 1, -1, cv2.LINE_AA, 4)
    def dot(s, x, z, w, h, lean=0.0, layer=None):
        """a dot is two little dabs that do not quite land on each other"""
        L = s.ink if layer is None else layer
        for j in range(3):
            cx, cy = s.px(x + s.r.normal() * w * 0.07, z + s.r.normal() * h * 0.07); cv2.ellipse(L, ((cx, cy), (w * S / 2 * s.r.uniform(0.9, 1.0), h * S / 2 * s.r.uniform(0.9, 1.0)), lean + s.r.uniform(-9, 9)), 1, -1, cv2.LINE_AA)
    def cheeks(s, k=1.0, x=0.545, z=-0.225):
        yy, xx = np.mgrid[0:S, 0:S].astype(f32); X, Z = xx / S * 2 - 1, 1 - yy / S * 2; g = ndi.gaussian_filter(s.r.normal(size=(S, S)).astype(f32), 1.6); g /= g.std(); g2 = ndi.gaussian_filter(s.r.normal(size=(S, S)).astype(f32), 9); g2 /= g2.std()
        for sx in (-1, 1): d = np.hypot((X - sx * x) / 0.155, (Z - z + 0.10 * (X - sx * x) * sx) / 0.105); s.red = np.maximum(s.red, np.clip((1.12 - d) * 1.7 + g * 0.16 + g2 * 0.10, 0, 1) * 0.86 * k)          # strawberry powder through a small round stencil
        for sx in (-1, 1):
            for j in (-0.045, 0.030): s.stroke([(sx * x + j + 0.012, z + 0.036), (sx * x + j - 0.012, z - 0.030)], 0.015, [(0, 0.8), (0.5, 1), (1, 0.4)], s.tongue)
    def save(s, name):
        def rough(L, seed):                                                                                                        # the edge follows the pores of the cake a little
            r = np.random.default_rng(seed); n = lambda q, a: (lambda v: v / v.std() * a)(ndi.gaussian_filter(r.normal(size=(S, S)).astype(f32), q)); yy, xx = np.mgrid[0:S, 0:S].astype(f32); return ndi.gaussian_filter(cv2.remap(L, xx + n(16, 1.3) + n(4, 0.8), yy + n(16, 1.3) + n(4, 0.8), cv2.INTER_LINEAR), 1.0)
        a = rough(s.ink, 1); cv2.imwrite(os.path.join(OUT, f'face_{name}.png'), (np.clip(np.stack([s.red, rough(s.tongue, 2), a], -1), 0, 1) * 255).astype(np.uint8))      # R ink, G pink line and tongue, B blush

E_ = 0.30; EZ = -0.045
def eyes(f, w=0.128, h=0.158, x=E_, z=EZ): f.dot(-x, z, w, h, 4); f.dot(x, z + 0.006, w * 0.97, h * 1.02, -5)
def omega(f, z=-0.150, k=1.0):
    for sx in (-1, 1): t = np.linspace(0.10, 1.0, 9) * np.pi; f.stroke(np.c_[sx * (0.052 + 0.052 * np.cos(t[::-1])) * k, z - 0.044 * k * np.sin(t[::-1]) + 0.004 * sx], 0.031, [(0, 0.75), (0.45, 1), (1, 0.5)])
def smile_open(f, z=-0.135, w=0.115, h=0.135):
    P = [(-w, z), (0, z - 0.012), (w, z + 0.006), (w * 0.72, z - h * 0.72), (0, z - h), (-w * 0.74, z - h * 0.70)]; Q = [f.px(*p) for p in P]; c = np.array(Q + Q[:1]); t = np.linspace(0, len(P), 90, endpoint=False)
    per = ndi.map_coordinates(np.array(Q)[:, 0], [t], order=3, mode='grid-wrap'), ndi.map_coordinates(np.array(Q)[:, 1], [t], order=3, mode='grid-wrap'); cv2.fillPoly(f.ink, [np.stack(per, -1).round().astype(np.int32)], 1, cv2.LINE_AA); f.dot(0.012, z - h * 0.72, w * 0.98, h * 0.44, 0, f.tongue)
def arcs(f, up=1, x=E_, z=EZ, w=0.082, h=0.070):
    for sx in (-1, 1): t = np.linspace(0.04, 0.96, 9) * np.pi; f.stroke(np.c_[sx * x - w * np.cos(t), z + up * h * (np.sin(t) - 0.5) + 0.006 * sx], 0.038)
def brows(f, tilt, z=0.115, x=E_, w=0.062):
    for sx in (-1, 1): f.stroke([(sx * (x - w), z - tilt * 0.030), (sx * x, z + 0.004), (sx * (x + w), z + tilt * 0.030)], 0.027, [(0, 0.8), (0.4, 1), (1, 0.4)])

def faces():
    F = {}
    def mk(name, seed):
        def w(fn): f = Face(seed); fn(f); f.save(name); F[name] = 1; return fn
        return w
    @mk('happy', 3)
    def _(f): eyes(f); omega(f); f.cheeks()
    @mk('excited', 5)
    def _(f): arcs(f); smile_open(f); f.cheeks(1.1)
    @mk('focused', 8)
    def _(f): eyes(f, 0.118, 0.140); brows(f, 1.0); f.stroke([(-0.075, -0.180), (0.0, -0.168), (0.070, -0.184)], 0.032); f.dot(0.062, -0.214, 0.062, 0.070, 12, f.tongue); f.cheeks(0.8)
    @mk('confused', 11)
    def _(f): eyes(f, 0.118, 0.140); f.stroke([(-0.37, 0.108), (-0.30, 0.122), (-0.23, 0.106)], 0.027); f.stroke([(0.22, 0.150), (0.30, 0.196), (0.38, 0.176)], 0.027); f.stroke([(-0.095, -0.196), (-0.050, -0.166), (0.0, -0.198), (0.048, -0.168), (0.095, -0.194)], 0.031); f.cheeks(0.7)
    @mk('sleepy', 14)
    def _(f): arcs(f, -1, z=-0.055, h=0.046); f.dot(0.004, -0.190, 0.058, 0.050); f.cheeks(1.0)
    @mk('surprised', 17)
    def _(f): eyes(f, 0.102, 0.122, 0.315, -0.01); brows(f, -0.7, 0.175); f.dot(0.0, -0.195, 0.098, 0.124); f.dot(0.003, -0.218, 0.052, 0.050, 0, f.tongue); f.cheeks(0.8)
    @mk('eager', 20)
    def _(f): eyes(f, 0.122, 0.148); brows(f, 0.62, 0.125); smile_open(f, -0.150, 0.082, 0.098); f.cheeks(1.0)
    @mk('giggle', 23)
    def _(f):
        for sx in (-1, 1): f.stroke([(sx * 0.375, 0.030), (sx * 0.235, -0.045)], 0.040, [(0, 0.6), (0.5, 1), (1, 0.9)]); f.stroke([(sx * 0.235, -0.045), (sx * 0.370, -0.110)], 0.040, [(0, 0.9), (0.5, 1), (1, 0.5)])
        smile_open(f, -0.130, 0.120, 0.150); f.cheeks(1.15)
    @mk('dizzy', 26)
    def _(f):
        for sx in (-1, 1): t = np.linspace(0, 4.3 * np.pi, 16); r = 0.010 + 0.0068 * t; f.stroke(np.c_[sx * 0.30 + r * np.cos(t) * sx, -0.03 + r * np.sin(t)], 0.026, [(0, 0.7), (0.5, 1), (1, 0.6)])
        f.stroke([(-0.095, -0.196), (-0.050, -0.166), (0.0, -0.198), (0.048, -0.168), (0.095, -0.194)], 0.031); f.cheeks(0.9)
    print(len(F), 'faces')

# ---- body ------------------------------------------------------------------------------------------------------------------------
H = 0.0150; X0, Y0, Z0 = -1.62, -0.95, -1.56; NX, NY, NZ = int(3.24 / H), int(1.95 / H), int(3.2 / H)
ax = lambda o, n: (o + H * np.arange(n)).astype(f32)
smin = lambda a, b, k: (lambda h: b * (1 - h) + a * h - k * h * (1 - h))(np.clip(0.5 + 0.5 * (b - a) / k, 0, 1))
def lat(seed, n=14): return np.random.default_rng(seed).normal(size=(n, n, n)).astype(f32)
def noise(P, scale, seed):
    q = [np.mod(p * scale + 100, 14) for p in P]; return ndi.map_coordinates(ndi.spline_filter(lat(seed), mode='grid-wrap'), q, order=3, mode='grid-wrap', prefilter=False)
_base = None
def base():
    """the two cakes and the beans, without limbs: distances and which is which"""
    global _base
    if _base is not None: return _base
    X, Y, Z = np.meshgrid(ax(X0, NX), ax(Y0, NY), ax(Z0, NZ), indexing='ij', sparse=True); th = np.arctan2(Z, X)
    def cake(y0, front, seed, flip):
        rr = np.random.default_rng(seed); wob = 1 + sum(rr.uniform(0.006, 0.015) / math.sqrt(k) * np.sin(k * th + rr.uniform(0, 6.28)) for k in (2, 3, 4, 5, 7)); r = np.hypot(X / 1.0, Z / 0.925) / wob; y = (Y - y0) * flip - 0.10 * r ** 4         # rims lean toward each other
        T = np.where(y < 0, front, 0.17); k = (r ** 2.7 + (np.abs(y) / T) ** 2.25) ** (1 / 2.4); return (k - 1) * 0.42 * np.clip(0.55 + 0.45 * r, 0, 1), r
    f, rf = cake(-0.215, 0.375, 3, 1); b, _ = cake(0.275, 0.33, 9, -1); an = (((np.hypot(X, Z / 0.925) / 0.915) ** 4 + (np.abs(Y - 0.03) / 0.15) ** 4) ** 0.25 - 1) * 0.15
    r = np.random.default_rng(4)
    for i in range(46):
        a = i / 46 * 2 * np.pi + r.normal() * 0.04; c = np.array([0.885 * math.cos(a), 0.03 + r.uniform(-0.055, 0.055), 0.885 * 0.925 * math.sin(a)]); s = r.uniform(0.058, 0.082); lo = [int((c[j] - o) / H - 12) for j, o in enumerate((X0, Y0, Z0))]; sl = tuple(slice(max(0, q), q + 25) for q in lo)
        d = np.sqrt((X[sl[0], :, :] - c[0]) ** 2 + ((Y[:, sl[1], :] - c[1]) * 1.25) ** 2 + (Z[:, :, sl[2]] - c[2]) ** 2) - s; an[sl] = smin(an[sl], d.astype(f32), 0.018)
    _base = (X, Y, Z, f.astype(f32), b.astype(f32), an.astype(f32)); return _base

def nub(X, Y, Z, a, b, r1, r2):
    a, b = np.array(a, f32), np.array(b, f32); d = b - a; t = np.clip(((X - a[0]) * d[0] + (Y - a[1]) * d[1] + (Z - a[2]) * d[2]) / (d @ d), 0, 1); return np.sqrt((X - a[0] - t * d[0]) ** 2 + (Y - a[1] - t * d[1]) ** 2 + (Z - a[2] - t * d[2]) ** 2) - (r1 + (r2 - r1) * t)

ARM = lambda s, f=0.0, up=0.0: ((s * 0.86, 0.02, -0.14), (s * (1.09 - 0.05 * abs(f)), -0.06 - 0.26 * f, -0.30 + up), 0.165, 0.150)
LEG = lambda s, f=0.0, up=0.0: ((s * 0.33, 0.02, -0.76), (s * 0.35, -0.05 - 0.40 * f, -1.03 + up), 0.185, 0.180)
POSES = {'roll': [], 'point': [((-0.70, 0.0, 0.42), (-1.00, -0.08, 0.86), 0.205, 0.158), ARM(1), LEG(-1), LEG(1)], 'trip': [ARM(-1, 0.5, 0.52), ARM(1, 0.5, 0.52), LEG(-1, -0.7, 0.20), LEG(1, -0.85, 0.12)], 'sit': [ARM(-1, 0.1, -0.12), ARM(1, 0.1, -0.12), LEG(-1, 0.95, 0.26), LEG(1, 0.95, 0.26)]}
for i in range(10): a = 2 * math.pi * i / 10; L = lambda q: (math.cos(q), 0.24 * max(0, math.sin(q))); POSES[f'run{i}'] = [ARM(-1, -math.cos(a), 0.20 + 0.10 * math.sin(a)), ARM(1, math.cos(a), 0.20 - 0.10 * math.sin(a)), LEG(-1, *L(-a)), LEG(1, *L(math.pi - a))]

def body(name):
    from skimage.measure import marching_cubes
    X, Y, Z, f, b, an = base(); d = smin(f, b, 0.035); limb = np.full_like(d, 9)
    for q in POSES[name]: limb = np.minimum(limb, nub(X, Y, Z, *q))
    d = np.minimum(smin(d, limb, 0.075), an); V, F, _, _ = marching_cubes(d, 0, allow_degenerate=False); V = V.astype(f32); smp = lambda g: ndi.map_coordinates(g, V.T, order=1)
    G = np.stack([ndi.map_coordinates(np.gradient(ndi.gaussian_filter(d, 1.2), axis=i), V.T, order=1) for i in range(3)], -1); N = G / np.maximum(np.linalg.norm(G, axis=-1, keepdims=True), 1e-6)
    ff, bb, aa, ll = smp(f), smp(b), smp(an), smp(limb); P = V * H + [X0, Y0, Z0]; P = P.astype(f32); T = P.T; bean = np.clip((np.minimum(np.minimum(ff, bb), ll) - aa) / 0.012, 0, 1); isl = np.clip((np.minimum(ff, bb) - ll) / 0.10 + 0.25, 0, 1)
    n1, n2, n3 = noise(T, 2.3, 21), noise(T, 7.5, 22), noise(T, 19, 23); face = np.where(P[:, 1] < 0.03, -N[:, 1], N[:, 1]); edge = 0.36 + 0.030 * n1 + 0.028 * n2; sk = np.clip((face - edge) / 0.075, 0, 1); sk = sk * sk * (3 - 2 * sk) * (1 - isl); rim = np.exp(-((face - edge - 0.07) / 0.05) ** 2) * (1 - isl)
    # colours looked up on photographs of real ones: copper skin, darker toward the middle and right at its edge; warm yellow sponge
    copper = np.array([0.600, 0.178, 0.026]) * (1 + 0.085 * n1 + 0.030 * n2)[:, None]; r = np.hypot(P[:, 0], P[:, 2] / 0.925); copper = copper * (1 + 0.30 * np.clip((r - 0.45) / 0.5, 0, 1) ** 2)[:, None] * [1, 1.06, 1.10] ** np.clip((r - 0.4) * 2, 0, 1)[:, None]
    sponge = np.array([0.930, 0.580, 0.160]) * (1 + 0.045 * n2 + 0.040 * n3)[:, None]; toast = np.clip((np.linalg.norm(P * [1, 0.6, 1], axis=1) - 1.06 + 0.03 * n1) / 0.20, 0, 1)[:, None] * isl[:, None] * 0.80; sponge = sponge * (1 - toast) + np.array([0.620, 0.205, 0.036]) * toast
    C = sponge * (1 - sk[:, None]) + copper * sk[:, None]; C = C * (1 - 0.30 * rim[:, None]); C = C * (1 - bean[:, None]) + np.array([0.085, 0.020, 0.018]) * (1 + 0.25 * n2)[:, None] * bean[:, None]
    P = P + N * ((1 - sk) * (1 - bean) * (n3 * 0.0036 + n2 * 0.0022) + sk * n2 * 0.0016)[:, None]
    np.savez(os.path.join(OUT, f'pose_{name}.npz'), P=P.astype(f32), F=F[:, ::-1].astype(np.int32), C=np.clip(C, 0, 1).astype(f32), M=np.stack([sk, bean, isl], -1).astype(f32)); print(name, len(P), flush=True)

if __name__ == '__main__':
    os.makedirs(OUT, exist_ok=True); a = sys.argv[1:] or ['faces', 'body']
    if a[0] == 'faces': faces(); a = a[1:]
    if a and a[0] == 'body':
        for n in a[1:] or POSES: body(n)
