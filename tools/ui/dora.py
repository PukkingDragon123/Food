"""The little dorayaki, before Blender: his face, two dots and a line, and his body, one piece of dough.
    python3 tools/ui/dora.py faces | body [pose ...]     ->  assets_src/dora/face.png  pose_*.npz
Learnt from the café's own sweets: the face is tiny and flat; limbs are nubs of the same dough.
"""
import os, sys, math
import numpy as np, cv2
from scipy import ndimage as ndi
HERE = os.path.dirname(os.path.abspath(__file__)); OUT = os.path.join(HERE, '../../assets_src/dora'); f32 = np.float32; S = 1536

# ---- the face: x and z run -1..1 over the front of the cake -------------------------------------------------------------------------
# One face, by the player's choice: two dots and a short straight line, piped in chocolate. R is the shape, G how thick it lies, B the shade around it.
def faces():
    k = 2; n = S * k; m = np.zeros((n, n), np.uint8); q = lambda x, z: (int((x + 1) / 2 * n * 16), int((1 - z) / 2 * n * 16)); r = lambda v: int(v / 2 * n * 16)
    for sx in (-1, 1): cv2.circle(m, q(sx * 0.300, 0.010), r(0.062), 255, -1, cv2.LINE_AA, 4)
    cv2.line(m, q(-0.078, -0.105), q(0.078, -0.105), 255, int(0.040 / 2 * n), cv2.LINE_AA, 4)
    for sx in (-1, 1): cv2.circle(m, q(sx * 0.078, -0.105), r(0.020), 255, -1, cv2.LINE_AA, 4)
    # a drop that was piped and set: domed all the way across, and a thin dark line where it meets the cake (blue)
    d = cv2.distanceTransform((m > 127).astype(np.uint8), cv2.DIST_L2, 5) / n * 2; t = np.clip(d / 0.055, 0, 1); h = cv2.GaussianBlur((np.sqrt(1 - (1 - t) ** 2) * 255).astype(np.uint8), (0, 0), 5.0)
    o = cv2.GaussianBlur(cv2.dilate(m, np.ones((9, 9), np.uint8)), (0, 0), 9.0)
    a = np.stack([o, h, m], -1); cv2.imwrite(os.path.join(OUT, 'face.png'), cv2.resize(a, (S, S), interpolation=cv2.INTER_AREA)); print('face')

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

# ---- the mouse pointer: the same two cakes and beans, cut to an arrow. No limbs: he is a pointer, not a somebody. -------------------------
TIP, WING, NOTCH, R_ = (-0.66, 0.66), (0.62, 0.13), (0.10, -0.10), 0.285
def mouse():
    from skimage.measure import marching_cubes
    X, Y, Z = np.meshgrid(ax(X0, NX), ax(Y0, NY), ax(Z0, NZ), indexing='ij', sparse=True); n = 1600; W = 1.7; q = lambda p: (int((p[0] / W + 1) / 2 * n * 16), int((p[1] / W + 1) / 2 * n * 16))
    m = np.zeros((n, n), np.uint8); cv2.fillPoly(m, [np.array([q(TIP), q(WING), q(NOTCH), q((-WING[1], -WING[0]))], np.int32)], 255, cv2.LINE_AA, 4); on = (m > 127).astype(np.uint8)
    sd = (cv2.distanceTransform(1 - on, cv2.DIST_L2, 5) - cv2.distanceTransform(on, cv2.DIST_L2, 5)) / n * 2 * W - R_; sd = cv2.GaussianBlur(sd.astype(f32), (0, 0), 16); deep = -sd.min(); uv = [((Z[0, 0] / W + 1) / 2 * n)[None, :].repeat(NX, 0), ((X[:, 0, 0] / W + 1) / 2 * n)[:, None].repeat(NZ, 1)]
    def cake(y0, front, seed, flip):
        rr = np.random.default_rng(seed); th = np.arctan2(Z, X)[:, 0]; wob = sum(rr.uniform(0.004, 0.010) / math.sqrt(k) * np.sin(k * th + rr.uniform(0, 6.28)) for k in (3, 4, 5, 7, 9)); r = np.maximum(0, 1 + (ndi.map_coordinates(sd, uv, order=1, mode='nearest') + wob) / deep)[:, None]
        y = (Y - y0) * flip - 0.085 * r ** 4; T = np.where(y < 0, front, 0.17); k = (r ** 3.0 + (np.abs(y) / T) ** 2.25) ** (1 / 2.5); return ((k - 1) * 0.36 * np.clip(0.55 + 0.45 * r, 0, 1)).astype(f32)
    f, b = cake(-0.225, 0.37, 3, 1), cake(0.265, 0.32, 9, -1); e = ndi.map_coordinates(sd, uv, order=1, mode='nearest')[:, None]; an = np.maximum(e + 0.10, np.abs(Y - 0.02) - 0.15).astype(f32)
    cs, _ = cv2.findContours((sd < -0.085).astype(np.uint8), cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_NONE); c = max(cs, key=len)[:, 0].astype(float) / n * 2 * W - W; L = np.r_[0, np.cumsum(np.linalg.norm(np.diff(c, axis=0), axis=1))]; r = np.random.default_rng(4); at = 0
    while at < L[-1]:
        i = np.searchsorted(L, at); g = r.uniform(0.058, 0.080); p = np.array([c[min(i, len(c) - 1)][0], 0.02 + r.uniform(-0.075, 0.075), c[min(i, len(c) - 1)][1]]); at += g * 1.15; lo = [int((p[j] - o) / H - 12) for j, o in enumerate((X0, Y0, Z0))]; sl = tuple(slice(max(0, v), v + 25) for v in lo)
        d = np.sqrt((X[sl[0], :, :] - p[0]) ** 2 + ((Y[:, sl[1], :] - p[1]) * 1.25) ** 2 + (Z[:, :, sl[2]] - p[2]) ** 2) - g; an[sl] = smin(an[sl], d.astype(f32), 0.018)
    d = np.minimum(smin(f, b, 0.03), an); V, F, _, _ = marching_cubes(d, 0, allow_degenerate=False); smp = lambda g: ndi.map_coordinates(g, V.T, order=1); g = ndi.gaussian_filter(d, 1.2); G = np.stack([smp(np.gradient(g, axis=i)) for i in range(3)], -1); N = G / np.maximum(np.linalg.norm(G, axis=-1, keepdims=True), 1e-6)
    P = (V * H + [X0, Y0, Z0]).astype(f32); T = P.T; bean = np.clip((np.minimum(smp(f), smp(b)) - smp(an)) / 0.012, 0, 1); n1, n2, n3 = noise(T, 2.3, 21), noise(T, 7.5, 22), noise(T, 19, 23); face = np.where(P[:, 1] < 0.03, -N[:, 1], N[:, 1]); edge = 0.50 + 0.030 * n1 + 0.024 * n2; sk = np.clip((face - edge) / 0.085, 0, 1); sk = sk * sk * (3 - 2 * sk)
    copper = np.array([0.600, 0.178, 0.026]) * (1 + 0.085 * n1 + 0.030 * n2)[:, None]; sponge = np.array([0.930, 0.580, 0.160]) * (1 + 0.045 * n2 + 0.040 * n3)[:, None]; C = sponge * (1 - sk[:, None]) + copper * sk[:, None]; C = C * (1 - bean[:, None]) + np.array([0.085, 0.020, 0.018]) * (1 + 0.25 * n2)[:, None] * bean[:, None]
    P = P + N * ((1 - sk) * (1 - bean) * (n3 * 0.0036 + n2 * 0.0022) + sk * n2 * 0.0016)[:, None]
    np.savez(os.path.join(OUT, 'pose_mouse.npz'), P=P.astype(f32), F=F[:, ::-1].astype(np.int32), C=np.clip(C, 0, 1).astype(f32), M=np.stack([sk, bean, 0 * sk], -1).astype(f32)); print('mouse', len(P), flush=True)

if __name__ == '__main__':
    os.makedirs(OUT, exist_ok=True); a = sys.argv[1:] or ['faces', 'body']
    if a[0] == 'faces': faces(); a = a[1:]
    if a and a[0] == 'mouse': mouse(); a = a[1:]
    if a and a[0] == 'body':
        for n in a[1:] or POSES: body(n)
