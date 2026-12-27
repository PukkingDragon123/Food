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
    def cheeks(s, k=1.0, x=0.560, z=-0.135):
        yy, xx = np.mgrid[0:S, 0:S].astype(f32); X, Z = xx / S * 2 - 1, 1 - yy / S * 2; g = ndi.gaussian_filter(s.r.normal(size=(S, S)).astype(f32), 1.6); g /= g.std(); g2 = ndi.gaussian_filter(s.r.normal(size=(S, S)).astype(f32), 9); g2 /= g2.std()
        for sx in (-1, 1): d = np.hypot((X - sx * x) / 0.155, (Z - z + 0.10 * (X - sx * x) * sx) / 0.105); s.red = np.maximum(s.red, np.clip((1.12 - d) * 1.7 + g * 0.16 + g2 * 0.10, 0, 1) * 0.86 * k)          # strawberry powder through a small round stencil
    def save(s, name):
        def rough(L, seed):                                                                                                        # the edge follows the pores of the cake a little
            r = np.random.default_rng(seed); n = lambda q, a: (lambda v: v / v.std() * a)(ndi.gaussian_filter(r.normal(size=(S, S)).astype(f32), q)); yy, xx = np.mgrid[0:S, 0:S].astype(f32); return ndi.gaussian_filter(cv2.remap(L, xx + n(16, 1.3) + n(4, 0.8), yy + n(16, 1.3) + n(4, 0.8), cv2.INTER_LINEAR), 1.0)
        a = rough(s.ink, 1); cv2.imwrite(os.path.join(OUT, f'face_{name}.png'), (np.clip(np.stack([s.red, rough(s.tongue, 2), a], -1), 0, 1) * 255).astype(np.uint8))      # R ink, G pink line and tongue, B blush

# The eyes are real chocolate chips, set in by Blender (CHIPS in build_ui3d.py); only what is piped is drawn here: one thin, wide, simple line of a
# mouth, and eyes when they are shut. Nothing else. No brows, no sparkle: the less there is, the more it is him.
LINE = [(0, 0.80), (0.12, 1.05), (0.5, 0.92), (0.88, 1.05), (1, 0.75)]
def mouth(f, w=0.240, z=-0.098, sag=0.058, t=0.030, tilt=0.0): u = np.linspace(-1, 1, 9); f.stroke(np.c_[u * w, z - sag * (1 - np.abs(u) ** 2.3) + tilt * u], t, LINE)
def open_mouth(f, w=0.165, z=-0.085, h=0.165):
    u = np.linspace(-1, 1, 24); top = np.c_[u * w, z - 0.018 * (1 - u ** 2)]; v = np.linspace(0, np.pi, 30)[1:-1]; low = np.c_[w * np.cos(v) * 0.985, z - h * np.sin(v) ** 0.82]; Q = np.array([f.px(*q) for q in np.r_[top, low]])
    k = ndi.gaussian_filter1d(f.r.normal(size=len(Q)), 5, mode='wrap') * 5; c = Q.mean(0); Q = Q + (Q - c) / np.linalg.norm(Q - c, axis=1, keepdims=True) * k[:, None]; cv2.fillPoly(f.ink, [Q.round().astype(np.int32)], 1, cv2.LINE_AA); f.stroke([(-w - 0.012, z + 0.010), (-w * 0.5, z - 0.013), (0, z - 0.018), (w * 0.5, z - 0.013), (w + 0.012, z + 0.010)], 0.027, LINE)
    f.dot(0.0, z - h * 0.80, w * 1.05, h * 0.52, 0, f.tongue)
def shut(f, up, x=0.315, z=0.035, w=0.078, h=0.050, t=0.030):
    for sx in (-1, 1): u = np.linspace(-1, 1, 7); f.stroke(np.c_[sx * x + u * w, z + up * h * (0.5 - u ** 2) + 0.004 * sx], t, LINE)
def faces():
    F = {}
    def mk(name, seed, blush=0.55):
        def w(fn): f = Face(seed); fn(f); f.cheeks(blush); f.save(name); F[name] = 1; return fn
        return w
    @mk('happy', 3)
    def _(f): mouth(f)
    @mk('excited', 5, 0.75)
    def _(f): open_mouth(f)
    @mk('focused', 8)
    def _(f): mouth(f, 0.115, -0.120, 0.006); f.dot(0.075, -0.158, 0.066, 0.076, 8, f.tongue)
    @mk('confused', 11)
    def _(f): u = np.linspace(-1, 1, 49); f.stroke(np.c_[u * 0.215, -0.125 + 0.024 * np.sin(u * 2.0 * np.pi)], 0.029, LINE)
    @mk('sleepy', 14, 0.7)
    def _(f): shut(f, -1, h=0.036); mouth(f, 0.070, -0.110, 0.030)
    @mk('surprised', 17)
    def _(f): f.dot(0.0, -0.150, 0.110, 0.138); f.dot(0.0, -0.180, 0.062, 0.056, 0, f.tongue)
    @mk('eager', 20, 0.7)
    def _(f): open_mouth(f, 0.120, -0.090, 0.115)
    @mk('giggle', 23, 0.8)
    def _(f): shut(f, 1, h=0.062); open_mouth(f, 0.170, -0.080, 0.175)
    @mk('dizzy', 26)
    def _(f): u = np.linspace(-1, 1, 49); f.stroke(np.c_[u * 0.225, -0.135 + 0.028 * np.sin(u * 2.0 * np.pi + 0.7)], 0.029, LINE)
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
        rr = np.random.default_rng(seed); wob = 1 + sum(rr.uniform(0.006, 0.015) / math.sqrt(k) * np.sin(k * th + rr.uniform(0, 6.28)) for k in (2, 3, 4, 5, 7)); r = np.hypot(X / 1.0, Z / 0.885) / wob; y = (Y - y0) * flip - 0.10 * r ** 4         # rims lean toward each other
        T = np.where(y < 0, front, 0.17); k = (r ** 2.7 + (np.abs(y) / T) ** 2.25) ** (1 / 2.4); return (k - 1) * 0.42 * np.clip(0.55 + 0.45 * r, 0, 1), r
    f, rf = cake(-0.250, 0.400, 3, 1); b, _ = cake(0.300, 0.34, 9, -1); an = (((np.hypot(X, Z / 0.885) / 0.945) ** 4 + (np.abs(Y - 0.025) / 0.19) ** 4) ** 0.25 - 1) * 0.19
    r = np.random.default_rng(4)
    for i in range(64):
        a = i / 64 * 2 * np.pi + r.normal() * 0.04; c = np.array([0.915 * math.cos(a), 0.025 + r.uniform(-0.085, 0.085), 0.915 * 0.885 * math.sin(a)]); s = r.uniform(0.058, 0.082); lo = [int((c[j] - o) / H - 12) for j, o in enumerate((X0, Y0, Z0))]; sl = tuple(slice(max(0, q), q + 25) for q in lo)
        d = np.sqrt((X[sl[0], :, :] - c[0]) ** 2 + ((Y[:, sl[1], :] - c[1]) * 1.25) ** 2 + (Z[:, :, sl[2]] - c[2]) ** 2) - s; an[sl] = smin(an[sl], d.astype(f32), 0.018)
    _base = (X, Y, Z, f.astype(f32), b.astype(f32), an.astype(f32)); return _base

def nub(X, Y, Z, a, b, r1, r2):
    a, b = np.array(a, f32), np.array(b, f32); d = b - a; t = np.clip(((X - a[0]) * d[0] + (Y - a[1]) * d[1] + (Z - a[2]) * d[2]) / (d @ d), 0, 1); return np.sqrt((X - a[0] - t * d[0]) ** 2 + (Y - a[1] - t * d[1]) ** 2 + (Z - a[2] - t * d[2]) ** 2) - (r1 + (r2 - r1) * t)

ARM = lambda s, f=0.0, up=0.0: ((s * 0.86, 0.02, -0.14), (s * (1.07 - 0.05 * abs(f)), -0.06 - 0.26 * f, -0.27 + up), 0.160, 0.146)
LEG = lambda s, f=0.0, up=0.0: ((s * 0.34, 0.02, -0.72), (s * 0.36, -0.05 - 0.38 * f, -0.965 + up), 0.185, 0.178)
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
    copper = np.array([0.600, 0.178, 0.026]) * (1 + 0.085 * n1 + 0.030 * n2)[:, None]; r = np.hypot(P[:, 0], P[:, 2] / 0.885); copper = copper * (1 + 0.30 * np.clip((r - 0.45) / 0.5, 0, 1) ** 2)[:, None] * [1, 1.06, 1.10] ** np.clip((r - 0.4) * 2, 0, 1)[:, None]
    sponge = np.array([0.930, 0.580, 0.160]) * (1 + 0.045 * n2 + 0.040 * n3)[:, None]; toast = np.clip((np.linalg.norm(P * [1, 0.6, 1], axis=1) - 1.06 + 0.03 * n1) / 0.20, 0, 1)[:, None] * isl[:, None] * 0.80; sponge = sponge * (1 - toast) + np.array([0.620, 0.205, 0.036]) * toast
    C = sponge * (1 - sk[:, None]) + copper * sk[:, None]; C = C * (1 - 0.30 * rim[:, None]); C = C * (1 - bean[:, None]) + np.array([0.085, 0.020, 0.018]) * (1 + 0.25 * n2)[:, None] * bean[:, None]
    P = P + N * ((1 - sk) * (1 - bean) * (n3 * 0.0036 + n2 * 0.0022) + sk * n2 * 0.0016)[:, None]
    np.savez(os.path.join(OUT, f'pose_{name}.npz'), P=P.astype(f32), F=F[:, ::-1].astype(np.int32), C=np.clip(C, 0, 1).astype(f32), M=np.stack([sk, bean, isl], -1).astype(f32)); print(name, len(P), flush=True)

if __name__ == '__main__':
    os.makedirs(OUT, exist_ok=True); a = sys.argv[1:] or ['faces', 'body']
    if a[0] == 'faces': faces(); a = a[1:]
    if a and a[0] == 'body':
        for n in a[1:] or POSES: body(n)
