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

# ---------------------------------------------------------------- one body, soft all over
def body(P):
    X = P.copy(); X[..., 0] = np.abs(X[..., 0]); q = X[..., 0]
    d = ell(P, (0, 0.335, 0.015), (0.425, 0.345, 0.385)); d = su(d, ell(P, (0, 0.27, 0.10), (0.36, 0.25, 0.345)), 0.12)      # the belly sits on his knees
    d = su(d, ell(P, (0, 0.60, 0.0), (0.305, 0.21, 0.27)), 0.16); d = su(d, ell(X, (0.25, 0.60, 0.0), (0.13, 0.13, 0.15)), 0.10)
    d = su(d, ell(X, (0.19, 0.065, 0.31), (0.115, 0.07, 0.16)), 0.05)                                                             # feet
    hd = ell(P, (0, 0.925, 0.03), (0.335, 0.250, 0.285)); hd = su(hd, ell(X, (0.192, 0.842, 0.085), (0.176, 0.136, 0.180)), 0.09)  # cheeks full of something
    hd = su(hd, ell(P, (0, 0.862, 0.250), (0.112, 0.078, 0.108)), 0.075); hd = su(hd, ell(X, (0.050, 0.838, 0.288), (0.066, 0.053, 0.064)), 0.032); hd = su(hd, ell(P, (0, 0.792, 0.225), (0.075, 0.045, 0.085)), 0.05)
    hd = ss(hd, ell(X, (0.120, 0.945, 0.335), (0.060, 0.048, 0.055)), 0.06)                                                      # eye hollows
    for t in np.linspace(0, 1, 6): hd = su(hd, ell(X, (0.312 + 0.066 * t, 0.838 - 0.036 * t, 0.03 - 0.03 * t), (0.05, 0.052 * (1 - 0.66 * t), 0.075 * (1 - 0.5 * t))), 0.05)        # ruff at the jaw
    d = su(d, hd, 0.075)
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
    W = tint(W, 'DARK', (1 - sm(y, 0.075, 0.13)) * sm(z, 0.16, 0.26) * 0.95); return pack(W, sh)
def fur(v, n):
    x, y, z = np.abs(v[:, 0]), v[:, 1], v[:, 2]; L = np.full(len(v), 0.050); L = L + 0.018 * sm(y, 0.60, 0.72) * (1 - sm(y, 0.78, 0.86)); L = np.where(y > 0.72, 0.036 + 0.046 * sm(x, 0.19, 0.33) * (1 - sm(y, 0.92, 1.05)) + 0.016 * np.exp(-(x / 0.07) ** 2) * sm(y, 1.09, 1.15), L)
    L = L * (1 - 0.72 * (1 - sm(np.hypot(x / 0.21, (y - 0.865) / 0.14), 0.75, 1.25)) * sm(z, 0.10, 0.22)); nose = np.linalg.norm(v - np.array((0, 0.893, 0.352), f32), axis=-1); L = L * sm(nose, 0.022, 0.060); eye = np.linalg.norm(np.stack([x - 0.122, y - 0.932, z - 0.268], -1), axis=-1); L = L * (0.22 + 0.78 * sm(eye, 0.018, 0.075))
    mouth = np.where(z > 0.25, np.abs(y - (0.822 + 1.9 * np.minimum(x, 0.09) ** 2 * 1.4)), 9); L = L * np.where(x < 0.10, sm(mouth, 0.004, 0.03), 1); L = np.where((y > 1.09) & (x > 0.12), 0.020, L); L = np.where((y < 0.12) & (z > 0.2), 0.008, L); return L * (0.86 + 0.24 * np.clip(noise(v, 11, 2), -1, 1))
def comb(v, n):
    """which way the coat lies: down the body, and away from the nose on the face"""
    d = np.tile(np.array((0, -1, 0.0), f32), (len(v), 1)); f = v - np.array((0, 0.90, 0.36), f32); f = f / np.linalg.norm(f, axis=-1, keepdims=True); k = sm(v[:, 1], 0.70, 0.82)[:, None]; d = d * (1 - k) + (f + np.array((0, -0.15, -0.2), f32)) * k
    d += 0.26 * np.stack([noise(v, 5, i) for i in range(3)], -1); d -= n * np.sum(d * n, -1, keepdims=True); return (d / np.maximum(np.linalg.norm(d, axis=-1, keepdims=True), 1e-5)).astype(f32)

if __name__ == '__main__':
    v, f, n = march(body, (-0.56, -0.03, -0.46), (0.56, 1.30, 0.56)); c = coat(v, n); save('body', v, f, n, c=c, fur=fur(v, n), comb=comb(v, n))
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
    def nose(P): X = P.copy(); X[..., 0] = np.abs(X[..., 0]); d = ell(X, (0.0, 0.900, 0.352), (0.036, 0.023, 0.026)); d = su(d, ell(P, (0, 0.884, 0.354), (0.017, 0.018, 0.020)), 0.018); d = ss(d, ell(X, (0.020, 0.893, 0.379), (0.0075, 0.005, 0.010)), 0.006); return d + 0.0006 * noise(P, 60)
    v, f, n = march(nose, (-0.06, 0.85, 0.30), (0.06, 0.94, 0.40), 0.0022); save('nose', v, f, n)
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
