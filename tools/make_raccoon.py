"""Daifuku, who runs the stall: a very well fed raccoon, sculpted as one soft volume (no stuck-together shapes), then
painted, combed and dressed. Units: his height is about 1.15; +y up, +z towards the customer.
    python3 tools/make_raccoon.py   ->  assets_src/raccoon/*.npz   (then tools/blender/build_raccoon.py)
"""
import numpy as np, os
from scipy import ndimage as ndi
from skimage import measure
OUT = 'assets_src/raccoon/'; os.makedirs(OUT, exist_ok=True); f32 = np.float32; H = 0.0085
def ell(P, c, r):                                      # ellipsoid distance, good near the surface
    q = P - np.array(c, f32); r = np.array(r, f32); k0 = np.linalg.norm(q / r, axis=-1); k1 = np.linalg.norm(q / (r * r), axis=-1); return k0 * (k0 - 1) / np.maximum(k1, 1e-6)
def rot(a, ax):
    c, s = np.cos(a), np.sin(a); return np.array({'x': [[1, 0, 0], [0, c, -s], [0, s, c]], 'y': [[c, 0, s], [0, 1, 0], [-s, 0, c]], 'z': [[c, -s, 0], [s, c, 0], [0, 0, 1]]}[ax], f32)
def rell(P, c, r, R): return ell((P - np.array(c, f32)) @ R, (0, 0, 0), r)
def cone(P, a, b, ra, rb):                             # tapered limb
    a, b = np.array(a, f32), np.array(b, f32); d = b - a; t = np.clip(((P - a) @ d) / (d @ d), 0, 1); return np.linalg.norm(P - a - t[..., None] * d, axis=-1) - (ra + (rb - ra) * t)
def su(a, b, k): h = np.clip(0.5 + 0.5 * (b - a) / k, 0, 1); return b + (a - b) * h - k * h * (1 - h)
def ss(a, b, k): return -su(-a, b, k)                  # carve b out of a
def sm(x, a, b): t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)
RNG = np.random.default_rng(5); N3 = [ndi.zoom(RNG.standard_normal((24, 24, 24)), 1, order=1).astype(f32) for _ in range(3)]
def noise(P, f, k=0):                                  # smooth periodic value noise
    q = P * f + 100; o = np.zeros(q.shape[:-1], f32)
    for i in range(3): o += ndi.map_coordinates(N3[k], (q * 2 ** i).reshape(-1, 3).T % 24, order=1, mode='grid-wrap').reshape(o.shape) * 0.5 ** i
    return o
def grid(lo, hi, h=H): ax = [np.arange(l, u + h, h, f32) for l, u in zip(lo, hi)]; return np.stack(np.meshgrid(*ax, indexing='ij'), -1)
def march(fn, lo, hi, h=H, blur=0.8):
    P = grid(lo, hi, h); d = fn(P).astype(f32); d = ndi.gaussian_filter(d, blur) if blur else d; v, f, _, _ = measure.marching_cubes(d, 0.0); v = v * h + np.array(lo); g = np.stack([ndi.map_coordinates(x, ((v - lo) / h).T, order=1) for x in np.gradient(d, h)], -1); n = g / np.maximum(np.linalg.norm(g, axis=-1, keepdims=True), 1e-6); return v.astype(f32), f[:, ::-1].copy(), n.astype(f32)
def save(name, v, f, n, **k): np.savez_compressed(OUT + name, v=v, f=f, n=n, **k); print(f'{name}: {len(v)} points, {len(f)} triangles', flush=True)

# ---------------------------------------------------------------- the mouth: two soft upper lips that meet under the nose, and a jaw that opens
GAP = 0.018; HINGE = (0.836, 0.070)                    # he is sculpted with his lips just parted; the game closes them (y, z of the hinge)
def lipline(x): a = np.abs(x); return 0.8265 - 0.0150 * np.exp(-((a - 0.043) / 0.022) ** 2) + 0.0230 * sm(a, 0.056, 0.110)
def corner(x): return 1 - sm(np.abs(x), 0.040, 0.109)  # how far the lips part here: nothing at the corners
def lowline(x): return np.minimum(0.8088 + 0.0405 * sm(np.abs(x), 0.034, 0.112) + 0.0012 * np.exp(-(x / 0.012) ** 2), lipline(x) - 0.0125 * corner(x) ** 0.5)      # the lower lip is one plain curve that tucks in behind the upper two
def gap(x, z): return np.maximum(lipline(x) - lowline(x), 0.003) * corner(x) ** 0.5 * np.clip((z - HINGE[1]) / 0.270, 0, 1.15)
def jaw(v):
    """how much of a point goes with the lower jaw"""
    x, y, z = v[:, 0], v[:, 1], v[:, 2]; return ((y < lipline(x)) * corner(x) * sm(z, 0.100, 0.185) * sm(y, 0.725, 0.785)).astype(f32)
def inside(v, n):
    """0..1: skin that belongs to the mouth. A point is inside when there is hardly any room in front of it (the slot between the lips) or when it lies well behind the face"""
    x, y, z = np.abs(v[:, 0]), v[:, 1], v[:, 2]; o = np.zeros(len(v), f32); k = (x < 0.112) & (y > 0.765) & (y < 0.880) & (z > 0.105) & (z < 0.345); w = np.c_[x, y, z][k].astype(f32); m = n[k].copy(); m[:, 0] *= np.where(v[k, 0] < 0, -1, 1); x, y, z = w.T
    room = lumpy((w + m * 0.013)[:, None].astype(f32))[:, 0]; tight = 1 - sm(room, 0.0085, 0.0120); lo = np.minimum(lipline(x) - gap(x, z), lowline(x)); tight = tight * (y < lipline(x) + 0.0035) * (y > lo - 0.0045) * (x < 0.104)
    deep = sm(skin_at(x, y) - z, 0.012, 0.020) * (y < lipline(x) + 0.020) * (y > lo - 0.034); o[k] = np.maximum(tight, deep); return o
_LZ = []
def skin_at(x, y, z0=0.62):
    """walk in from the front to the skin"""
    x, y = np.asarray(x, f32), np.asarray(y, f32); z = np.full_like(x, z0)
    for _ in range(90): z = z - np.clip(body(np.stack([x, y, z], -1)), -0.01, 0.2) * 0.6
    return z
def LIPZ(x):
    if not _LZ: g = np.linspace(0, 0.115, 47); _LZ.extend([g, skin_at(g, lipline(g) + 0.006)])
    return np.interp(np.abs(x), *_LZ)
# ---------------------------------------------------------------- one body, soft all over
def body(P):
    """the whole of him; the lumps that make him look hand-made are the same left and right around the mouth, or one corner would hang open"""
    d = lumpy(P); w = np.exp(-(np.linalg.norm((P - np.array((0, 0.83, 0.26), f32)) / np.array((0.17, 0.10, 0.17), f32), axis=-1)) ** 4); k = (w > 0.004) & (P[..., 0] < 0)
    if k.any(): Q = P[k][:, None].copy(); Q[..., 0] *= -1; d[k] = d[k] * (1 - w[k]) + lumpy(Q)[:, 0] * w[k]
    return d
def lumpy(P):
    X = P.copy(); X[..., 0] = np.abs(X[..., 0]); q = X[..., 0]
    d = ell(P, (0, 0.335, 0.015), (0.425, 0.345, 0.385)); d = su(d, ell(P, (0, 0.27, 0.10), (0.36, 0.25, 0.345)), 0.12)      # the belly sits on his knees
    d = su(d, ell(P, (0, 0.60, 0.0), (0.305, 0.21, 0.27)), 0.16); d = su(d, ell(X, (0.25, 0.60, 0.0), (0.13, 0.13, 0.15)), 0.10)
    d = su(d, ell(X, (0.19, 0.065, 0.31), (0.115, 0.07, 0.16)), 0.05)                                                             # feet
    hd = ell(P, (0, 0.925, 0.03), (0.335, 0.250, 0.285)); hd = su(hd, ell(X, (0.192, 0.842, 0.085), (0.176, 0.136, 0.180)), 0.09)  # cheeks full of something
    ym = lipline(q); y_ = P[..., 1]; z_ = P[..., 2]
    hd = su(hd, ell(P, (0, 0.868, 0.248), (0.104, 0.070, 0.110)), 0.070)
    pad = su(ell(X, (0.047, 0.843, 0.292), (0.062, 0.050, 0.062)), ell(X, (0.074, 0.846, 0.250), (0.058, 0.046, 0.070)), 0.03); pad = -su(-pad, -(ym - 0.001 - y_), 0.014); hd = su(hd, pad, 0.022)         # each lip hangs a little, and ends at the line of the mouth
    chin = su(ell(P, (0, 0.794, 0.254), (0.064, 0.036, 0.072)), ell(P, (0, 0.775, 0.200), (0.090, 0.040, 0.090)), 0.04); hd = su(hd, -su(-chin, -(y_ - lowline(q)), 0.012), 0.028)
    hd = ss(hd, cone(P, (0, 0.876, 0.376), (0, 0.824, 0.362), 0.0040, 0.0056), 0.012)                                               # the groove from nose to lip
    hd = ss(hd, ell(X, (0.120, 0.945, 0.335), (0.060, 0.048, 0.055)), 0.06)                                                      # eye hollows
    for t in np.linspace(0, 1, 6): hd = su(hd, ell(X, (0.312 + 0.066 * t, 0.838 - 0.036 * t, 0.03 - 0.03 * t), (0.05, 0.052 * (1 - 0.66 * t), 0.075 * (1 - 0.5 * t))), 0.05)        # ruff at the jaw
    d = su(d, hd, 0.075)
    slot = np.maximum(np.maximum(np.abs(y_ - ym + gap(q, z_) * 0.5) - gap(q, z_) * 0.5, 0.135 - z_), q - 0.112); d = ss(d, slot, 0.007); d = ss(d, ell(P, (0, 0.8175, 0.216), (0.068, 0.024, 0.074)), 0.010)      # lips apart, and the hollow behind them
    E = rot(-0.42, 'z') @ rot(0.12, 'y'); e = rell(X, (0.232, 1.135, 0.0), (0.098, 0.112, 0.042), E); e = ss(e, rell(X, (0.236, 1.142, 0.055), (0.066, 0.082, 0.040), E), 0.02); d = su(d, e, 0.045)
    d += 0.006 * noise(P, 5.5) + 0.003 * noise(P, 14, 1)                                                                          # nothing alive is this even
    y = P[..., 1]; return d + 0.0045 * np.exp(-((np.linalg.norm(P - np.array((0, 0.33, 0.36), f32), axis=-1)) / 0.02) ** 2) * 0 + 0 * y

PAL = dict(GREY=0, UNDER=1, MASK=2, CREAM=3, DARK=4, PINK=5)
def tint(W, name, k): o = np.zeros(6, f32); o[PAL[name]] = 1; return W * (1 - k[..., None]) + o * k[..., None]
def start(n, name): W = np.zeros((n, 6), f32); W[:, PAL[name]] = 1; return W
def pack(W, sh): return np.c_[W[:, 1:6], np.clip(sh, 0.4, 1.7)].astype(f32)          # under, mask, cream | dark, pink, shade
def coat(v, n):
    x, y, z = np.abs(v[:, 0]), v[:, 1], v[:, 2]; wob = noise(v, 9) * 0.010 + noise(v, 26, 1) * 0.005; W = start(len(v), 'GREY'); sh = 1 + 0.10 * noise(v, 6, 2) + 0.05 * noise(v, 30, 1)
    W = tint(W, 'UNDER', sm(n[:, 2] * 0.75 - x * 1.1 + 0.05, -0.05, 0.42) * (1 - sm(y, 0.66, 0.78))); W = tint(W, 'DARK', 0.45 * sm(-n[:, 2] + 0.3 * n[:, 1], 0.35, 0.95) * (y < 0.80)); W = tint(W, 'DARK', 0.34 * sm(n[:, 1], 0.45, 0.95) * sm(y, 1.0, 1.10) * (1 - sm(x, 0.10, 0.18)))
    face = sm(z, 0.02, 0.12) * sm(y, 0.70, 0.76)
    # white brow and cheek, then the bandit's mask over the eyes, then the muzzle
    u, w = x - 0.128, y - 0.936; a = 0.50; p, q = u * np.cos(a) - w * np.sin(a), u * np.sin(a) + w * np.cos(a); m = np.hypot((p - 0.034) / 0.150, q / (0.060 + 0.010 * np.sign(-p))) + wob * 5
    pale = np.hypot((p - 0.030) / 0.232, q / 0.118) + wob * 4; W = tint(W, 'CREAM', (1 - sm(pale, 0.86, 1.03)) * face); W = tint(W, 'MASK', (1 - sm(m, 0.88, 1.01)) * face)
    lid = np.hypot(x - 0.122, (y - 0.934) * 1.05); W = tint(W, 'UNDER', 0.42 * (1 - sm(lid, 0.034, 0.056)) * face)                                               # lids a shade lighter, so two very small eyes are easy to find
    mz = np.hypot(x / 0.156, (y - 0.838) / 0.086) + wob * 4; W = tint(W, 'CREAM', (1 - sm(mz, 0.88, 1.06)) * sm(z, 0.17, 0.24)); chin = np.hypot(x / 0.24, (y - 0.765) / 0.075) + wob * 4; W = tint(W, 'CREAM', (1 - sm(chin, 0.7, 1.15)) * sm(z, 0.05, 0.16) * 0.9)
    br = np.maximum(x / (0.019 + 0.022 * sm(y, 0.98, 1.10)), np.abs(y - 1.00) / 0.125) + wob * 8; W = tint(W, 'MASK', (1 - sm(br, 0.78, 1.03)) * face * 0.94)                          # stripe down the nose
    W = tint(W, 'PINK', 0.40 * np.exp(-((x - 0.212) / 0.042) ** 2 - ((y - 0.838) / 0.030) ** 2) * sm(z, 0.10, 0.20))                                             # forty years of dorayaki show in the cheeks
    ear = sm(y, 1.085, 1.12) * sm(x, 0.136, 0.158); inner = ear * sm(n[:, 2], 0.35, 0.75) * (1 - sm(np.hypot((x - 0.236) / 0.060, (y - 1.140) / 0.076), 0.70, 1.0)); rim = ear * sm(np.hypot((x - 0.232) / 0.098, (y - 1.135) / 0.112), 0.80, 0.95); W = tint(W, 'MASK', ear * (1 - rim) * 0.55); W = tint(W, 'CREAM', rim * 0.95); W = tint(W, 'PINK', inner * 0.86)
    W = tint(W, 'DARK', (1 - sm(y, 0.075, 0.13)) * sm(z, 0.16, 0.26) * 0.95)
    W = tint(W, 'DARK', 0.85 * (1 - sm(np.hypot(x - 0.122, y - 0.934), 0.024, 0.033)) * face); W = tint(W, 'MASK', 0.55 * np.exp(-(x / 0.007) ** 2) * sm(y, 0.826, 0.836) * (1 - sm(y, 0.874, 0.886)) * sm(z, 0.30, 0.33))      # dark lids, and the groove under the nose in shade
    wet = inside(v, n); W = tint(W, 'PINK', wet); return pack(W, sh * (1 - 0.45 * wet * sm(LIPZ(x) - z, 0.02, 0.10)))
def fur(v, n):
    x, y, z = np.abs(v[:, 0]), v[:, 1], v[:, 2]; L = np.full(len(v), 0.050); L = L + 0.018 * sm(y, 0.60, 0.72) * (1 - sm(y, 0.78, 0.86)); L = np.where(y > 0.72, 0.036 + 0.046 * sm(x, 0.19, 0.33) * (1 - sm(y, 0.92, 1.05)) + 0.016 * np.exp(-(x / 0.07) ** 2) * sm(y, 1.09, 1.15), L)
    L = L * (1 - 0.72 * (1 - sm(np.hypot(x / 0.21, (y - 0.865) / 0.14), 0.75, 1.25)) * sm(z, 0.10, 0.22)); nose = np.linalg.norm(v - np.array((0, 0.893, 0.352), f32), axis=-1); L = L * sm(nose, 0.022, 0.060); eye = np.linalg.norm(np.stack([x - 0.122, y - 0.932, z - 0.268], -1), axis=-1); L = L * (0.22 + 0.78 * sm(eye, 0.018, 0.075))
    L = np.where((y > 1.09) & (x > 0.12), 0.020, L); L = np.where((y < 0.12) & (z > 0.2), 0.008, L); return L * (0.86 + 0.24 * np.clip(noise(v, 11, 2), -1, 1))
def comb(v, n):
    """which way the coat lies: down the body, and away from the nose on the face"""
    d = np.tile(np.array((0, -1, 0.0), f32), (len(v), 1)); f = v - np.array((0, 0.90, 0.36), f32); f = f / np.linalg.norm(f, axis=-1, keepdims=True); k = sm(v[:, 1], 0.70, 0.82)[:, None]; d = d * (1 - k) + (f + np.array((0, -0.15, -0.2), f32)) * k
    d += 0.26 * np.stack([noise(v, 5, i) for i in range(3)], -1); d -= n * np.sum(d * n, -1, keepdims=True); return (d / np.maximum(np.linalg.norm(d, axis=-1, keepdims=True), 1e-5)).astype(f32)

if __name__ == '__main__':
    v, f, n = march(body, (-0.56, -0.03, -0.46), (0.56, 1.30, 0.56), 0.0062, 0.7); c = coat(v, n); save('body', v, f, n, c=c, fur=fur(v, n), comb=comb(v, n))
    # arms: forearms resting on the belly, both paws round a dorayaki
    FOOD = np.array((0, 0.600, 0.485), f32)
    def arm(P):
        d = cone(P, (0.265, 0.625, 0.03), (0.395, 0.485, 0.205), 0.100, 0.092); d = su(d, cone(P, (0.395, 0.485, 0.205), (0.205, 0.560, 0.430), 0.090, 0.060), 0.07); d = su(d, ell(P, (0.150, 0.575, 0.470), (0.062, 0.050, 0.050)), 0.04)
        for i, (yy, zz, l) in enumerate(((0.045, 0.034, 0.9), (0.020, 0.056, 1.0), (-0.012, 0.060, 1.0), (-0.042, 0.048, 0.85))): kn = (0.112, 0.586 + yy * 0.95, 0.530 + zz * 0.45); d = su(d, cone(P, (0.150, 0.578 + yy * 0.6, 0.490 + zz * 0.3), kn, 0.0215, 0.0185), 0.012); d = su(d, cone(P, kn, (0.074 - 0.008 * l, 0.592 + yy * 1.12, 0.548 + zz * 0.34), 0.0185, 0.0140), 0.007)
        d = su(d, cone(P, (0.155, 0.600, 0.455), (0.095, 0.640, 0.440), 0.021, 0.015), 0.014); return d + 0.004 * noise(P, 7)
    v, f, n = march(arm, (0.05, 0.33, -0.12), (0.52, 0.76, 0.62), 0.0062, 0.7); t = sm(v[:, 2] - v[:, 0] * 0.55, 0.20, 0.34); c = pack(tint(start(len(v), 'GREY'), 'DARK', t), 1 + 0.10 * noise(v, 6, 2) + 0.05 * noise(v, 30, 1)); L = 0.048 * (1 - 0.90 * sm(v[:, 2] - v[:, 0] * 0.55, 0.27, 0.43)); d = np.tile(np.array((0.1, -0.55, 0.5), f32), (len(v), 1)); d -= n * np.sum(d * n, -1, keepdims=True); save('arm', v, f, n, c=c, fur=L, comb=d.astype(f32))
    # the tail curls up behind his shoulder where everyone can see it
    T = np.array([(0.18, 0.16, -0.30), (0.40, 0.20, -0.42), (0.60, 0.38, -0.40), (0.655, 0.62, -0.33), (0.60, 0.83, -0.28), (0.515, 0.95, -0.25)], f32); u = np.linspace(0, 1, 60); C = np.stack([np.interp(u, np.linspace(0, 1, 6), T[:, i]) for i in range(3)], -1); C = ndi.gaussian_filter1d(C, 5, axis=0, mode='nearest'); R = 0.062 + 0.075 * np.sin(np.pi * np.clip(u * 0.92 + 0.10, 0, 1)) ** 0.8; R[-7:] *= np.sqrt(np.linspace(1, 0.12, 7))
    from scipy.spatial import cKDTree
    U = np.linspace(0, 1, 900); CC = np.stack([np.interp(U, u, C[:, i]) for i in range(3)], -1); RR = np.interp(U, u, R); K = cKDTree(CC)
    def tail(P): d, i = K.query(P.reshape(-1, 3)); return (d - RR[i]).reshape(P.shape[:-1]) + 0.006 * noise(P, 8)
    v, f, n = march(tail, (0.0, 0.0, -0.62), (0.88, 1.12, -0.06), 0.0095); _, i = K.query(v); s = U[i] + noise(v, 9) * 0.012; ring = sm(np.sin(s * np.pi * 2 * 5.4 - 1.1), -0.12, 0.28); c = tint(tint(start(len(v), 'UNDER'), 'GREY', np.full(len(v), 0.35, f32)), 'MASK', ring); c = pack(tint(c, 'DARK', sm(s, 0.93, 0.97)), 1 + 0.10 * noise(v, 8, 2)); tg = np.gradient(CC, axis=0)[i]; tg /= np.linalg.norm(tg, axis=-1, keepdims=True); d = tg + n * 0.15; save('tail', v, f, n, c=c, fur=0.078 * (0.85 + 0.2 * np.clip(noise(v, 10), -1, 1)) * (0.6 + 0.4 * sm(s, 0, 0.2)), comb=d.astype(f32))
    # nose: a small wet bean
    def nose(P):
        X = P.copy(); X[..., 0] = np.abs(X[..., 0]); d = ell(X, (0.0, 0.900, 0.352), (0.036, 0.022, 0.026)); d = su(d, ell(P, (0, 0.883, 0.354), (0.016, 0.018, 0.020)), 0.018); d = su(d, ell(X, (0.024, 0.891, 0.356), (0.0125, 0.0125, 0.017)), 0.010)      # wings
        d = ss(d, ell(X, (0.0165, 0.8915, 0.3790), (0.0072, 0.0056, 0.0120)), 0.004); d = ss(d, cone(X, (0.0185, 0.8895, 0.3780), (0.0345, 0.8830, 0.3600), 0.0036, 0.0016), 0.004)                                                     # nostrils like two commas
        d = ss(d, cone(P, (0, 0.9040, 0.3800), (0, 0.8660, 0.3700), 0.0014, 0.0022), 0.005); return d + 0.0004 * noise(P, 60)
    v, f, n = march(nose, (-0.06, 0.85, 0.30), (0.06, 0.94, 0.40), 0.0016); save('nose', v, f, n)
    # tongue: a soft leaf with a furrow, lying in the jaw
    def tongue(P): x, z = P[..., 0], P[..., 2]; t = np.clip((z - 0.190) / 0.130, 0, 1); w = 0.040 * (1 - 0.35 * t ** 3); d = ell(P - np.stack([0 * x, 0.010 * (t - 0.4) ** 2 * 4 - 0.004, 0 * x], -1), (0, 0.8045, 0.256), (0.040, 0.0100, 0.070)); return ss(d, cone(P, (0, 0.8180, 0.200), (0, 0.8155, 0.305), 0.0030, 0.0012), 0.007) + 0.0010 * noise(P, 40) + 0 * w
    v, f, n = march(tongue, (-0.06, 0.78, 0.16), (0.06, 0.84, 0.35), 0.0024); save('tongue', v, f, n)
    # teeth: a raccoon's, but small: six little cutters and two points above, the same below and behind them
    def teeth(P, up):
        X = P.copy(); X[..., 0] = np.abs(X[..., 0]); d = np.full(P.shape[:-1], 9, f32); s_ = -1 if up else 1; y0 = 0.8225 if up else 0.8030; zf = 0.328 if up else 0.311
        for i, (x0, l, r) in enumerate(((0.0040, 0.0085, 0.0032), (0.0115, 0.0088, 0.0032), (0.0188, 0.0092, 0.0033), (0.0290, 0.0185, 0.0044), (0.0400, 0.0080, 0.0042), (0.0490, 0.0085, 0.0048))): zz = zf - 5.0 * x0 * x0 - 0.002 * i; r_ = r * (1.0 if up else 0.85); d = su(d, cone(X, (x0, y0 - s_ * 0.006, zz - 0.004), (x0 * 0.985, y0 + s_ * l * (1 if up else 0.8), zz + (0.001 if up else 0.002)), r_, r_ * (0.30 if i == 3 else 0.62)), 0.0008)
        gum = cone(X, (0, y0 - s_ * 0.0065, zf - 0.007), (0.030, y0 - s_ * 0.0060, zf - 0.012), 0.0058, 0.0058); gum = su(gum, cone(X, (0.030, y0 - s_ * 0.0060, zf - 0.012), (0.052, y0 - s_ * 0.0050, zf - 0.024), 0.0058, 0.0050), 0.004); return d, gum
    for nm, up in (('teethU', True), ('teethL', False)):
        lo, hi = (-0.064, 0.782, 0.272), (0.064, 0.850, 0.345); v, f, n = march(lambda P: np.minimum(*teeth(P, up)), lo, hi, 0.0013, 0.5); d, g = teeth(v, up); save(nm, v, f, n, c=np.where((g < d + 0.0004)[:, None], np.array((0.50, 0.17, 0.15), f32), np.array((0.80, 0.72, 0.56), f32)))
    # dorayaki: two griddle cakes, a fat layer of beans, and three bites gone
    def dora(P, part):
        q = (P - FOOD) @ rot(-1.18, 'x'); a = np.arctan2(q[..., 2], q[..., 0]); r = np.hypot(q[..., 0], q[..., 2]) - 0.002 * noise(P, 20); y = q[..., 1]; R0 = 0.118 + 0.0025 * np.sin(a * 5 + 1) + 0.002 * np.sin(a * 11)
        def cake(s): h = 0.030 * np.sqrt(np.clip(1 - (r / R0) ** 2 * 0.86, 0.02, 1)); return np.maximum(np.maximum(s * y - 0.017 - h, 0.0145 - s * y - 0.006 * np.exp(-((r - R0 * 0.93) / 0.02) ** 2)), r - R0) * 0.8
        d = np.minimum(cake(1), cake(-1)) if part == 'cake' else np.maximum(np.abs(y) - 0.0165, r - R0 * (0.93 + 0.02 * np.sin(a * 7)) - 0.004 * noise(P, 34)) * 0.8
        for bx, bz, br in ((-0.045, -0.112, 0.042), (0.012, -0.128, 0.046), (0.062, -0.106, 0.038)):
            bd = np.hypot(q[..., 0] - bx, q[..., 2] - bz) - br - 0.0022 * np.abs(np.sin(np.arctan2(q[..., 2] - bz, q[..., 0] - bx) * 9)) + 0.003 * noise(P, 30, 1); d = np.maximum(d, -bd)
        return d
    for part, h in (('cake', 0.0032), ('bean', 0.0032)):
        v, f, n = march(lambda P: dora(P, part), tuple(FOOD - 0.15), tuple(FOOD + 0.15), h, 0.6); q = (v - FOOD) @ rot(-1.18, 'x'); r = np.hypot(q[:, 0], q[:, 2])
        if part == 'cake':
            flat = np.abs(q[:, 1]) > 0.0215; b = np.array((0.80, 0.555, 0.265), f32); top = np.array((0.330, 0.128, 0.036), f32); k = np.where(flat, sm(r + noise(v, 40) * 0.004, 0.118, 0.104), 0) * sm(np.abs((n @ rot(-1.18, 'x'))[:, 1]), 0.45, 0.8); c = b * (1 - k[:, None]) + top * k[:, None]; c = c * (1 + 0.10 * noise(v, 30) + 0.10 * noise(v, 90, 1))[:, None]
        else: c = np.array((0.115, 0.032, 0.022), f32) * (1 + 0.45 * noise(v, 55) + 0.25 * noise(v, 120, 1))[:, None]
        save(part, v, f, n, c=np.clip(c, 0.01, 1))
    # helpers for the tailor: where the surface is, seen from outside
    P = grid((-0.62, -0.03, -0.52), (0.62, 1.30, 0.62), 0.02); np.savez_compressed(OUT + 'field', d=body(P).astype(f32), lo=np.array((-0.62, -0.03, -0.52)), h=0.02)
