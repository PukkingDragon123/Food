"""Daifuku, the landlord: a very old, stout tanuki (raccoon dog: no rings on the tail, a wide ruff, small round ears) with a
long white beard, sculpted as one soft volume, dressed in a robe, a sash and a wide-sleeved jacket. Hat and glasses are bamboo.
Units: sitting he is about 1.2 tall; +y up, +z towards you.
    python3 tools/make_tanuki.py [parts..]  ->  assets_src/tanuki/*.npz   (then tools/blender/build_tanuki.py)
"""
import numpy as np, os, sys
from scipy import ndimage as ndi
from skimage import measure
OUT = 'assets_src/tanuki/'; os.makedirs(OUT, exist_ok=True); f32 = np.float32
def V(*a): return np.array(a, f32)
def ell(P, c, r): q = P - V(*c); r = V(*r); k0 = np.linalg.norm(q / r, axis=-1); k1 = np.linalg.norm(q / (r * r), axis=-1); return k0 * (k0 - 1) / np.maximum(k1, 1e-6)
def rot(a, ax): c, s = np.cos(a), np.sin(a); return np.array({'x': [[1, 0, 0], [0, c, -s], [0, s, c]], 'y': [[c, 0, s], [0, 1, 0], [-s, 0, c]], 'z': [[c, -s, 0], [s, c, 0], [0, 0, 1]]}[ax], f32)
def rell(P, c, r, R): return ell((P - V(*c)) @ R, (0, 0, 0), r)
def cone(P, a, b, ra, rb): a, b = V(*a), V(*b); d = b - a; t = np.clip(((P - a) @ d) / (d @ d), 0, 1); return np.linalg.norm(P - a - t[..., None] * d, axis=-1) - (ra + (rb - ra) * t)
def su(a, b, k): h = np.clip(0.5 + 0.5 * (b - a) / k, 0, 1); return b + (a - b) * h - k * h * (1 - h)
def ss(a, b, k): return -su(-a, b, k)
def both(a, b, k): return -su(-a, -b, k)
def sm(x, a, b): t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)
def mir(P): X = P.copy(); X[..., 0] = np.abs(X[..., 0]); return X
RNG = np.random.default_rng(11); N3 = [RNG.standard_normal((24, 24, 24)).astype(f32) for _ in range(3)]
def noise(P, f, k=0):
    q = P * f + 100; o = np.zeros(q.shape[:-1], f32)
    for i in range(3): o += ndi.map_coordinates(N3[k], (q * 2 ** i).reshape(-1, 3).T % 24, order=1, mode='grid-wrap').reshape(o.shape) * 0.5 ** i
    return o
def grid(lo, hi, h): return np.stack(np.meshgrid(*[np.arange(l, u + h, h, f32) for l, u in zip(lo, hi)], indexing='ij'), -1)
def march(fn, lo, hi, h, blur=0.7, ao=False):
    P = grid(lo, hi, h); d = fn(P).astype(f32); d = ndi.gaussian_filter(d, blur) if blur else d; v, f, _, _ = measure.marching_cubes(d, 0.0); v = v * h + np.array(lo); at = lambda a, q: ndi.map_coordinates(a, ((q - lo) / h).T, order=1, mode='nearest')
    g = np.stack([at(x, v) for x in np.gradient(d, h)], -1); n = g / np.maximum(np.linalg.norm(g, axis=-1, keepdims=True), 1e-6); r = (v.astype(f32), f.astype(np.int32), n.astype(f32))
    if ao: o = sum(np.clip(1 - at(d, v + n * s) / s, 0, 1) for s in (0.02, 0.045, 0.09)) / 3; r += (np.clip(1 - 0.85 * o, 0, 1).astype(f32),)
    return r
def save(name, v, f, n, **k): np.savez_compressed(OUT + name, v=v, f=f, n=n, **k); print(f'{name}: {len(v)} points, {len(f)} triangles', flush=True)

# ---------------------------------------------------------------- the mouth: a sly, wide smile under a short snout; the jaw is one with the chin
HINGE = (0.852, 0.060); 
def lipline(x): a = np.abs(x); return 0.8420 - 0.0125 * np.exp(-((a - 0.036) / 0.022) ** 2) + 0.0420 * sm(a, 0.040, 0.128)
def corner(x): return 1 - sm(np.abs(x), 0.050, 0.126)
def lowline(x): return lipline(x) - 0.0195 * corner(x) ** 0.6
def gap(x, z): return np.maximum(lipline(x) - lowline(x), 0.002) * np.clip((z - HINGE[1]) / 0.24, 0, 1.1)
def jaw(v): x, y, z = v.T; return ((y < lipline(x) - 0.002) * corner(x) * sm(z, 0.090, 0.180) * sm(y, 0.735, 0.800)).astype(f32)

def torso(P):
    X = mir(P); d = ell(P, (0, 0.325, 0.00), (0.395, 0.335, 0.355)); d = su(d, ell(P, (0, 0.315, 0.120), (0.350, 0.270, 0.335)), 0.12)
    d = su(d, ell(P, (0, 0.600, -0.01), (0.275, 0.21, 0.245)), 0.16); return su(d, ell(X, (0.225, 0.625, -0.01), (0.135, 0.120, 0.145)), 0.10)
def lap(P):                                             # he sits with his legs crossed: two knees and what is between them
    X = mir(P); d = ell(X, (0.300, 0.105, 0.200), (0.215, 0.125, 0.215)); d = su(d, ell(P, (0, 0.085, 0.250), (0.330, 0.105, 0.225)), 0.10); return su(d, ell(P, (0, 0.115, -0.08), (0.420, 0.150, 0.330)), 0.10)
def head(P):
    X = mir(P); q = X[..., 0]; y, z = P[..., 1], P[..., 2]
    d = ell(P, (0, 0.945, 0.000), (0.322, 0.252, 0.272)); d = su(d, ell(X, (0.190, 0.872, 0.060), (0.182, 0.142, 0.178)), 0.09)
    # the ruff: two thick locks on each side that make his face wider than his hat
    for a, b, ra, rb in (((0.235, 0.875, 0.035), (0.462, 0.795, -0.030), 0.115, 0.012), ((0.225, 0.935, 0.010), (0.440, 0.908, -0.055), 0.100, 0.012), ((0.200, 0.820, 0.050), (0.385, 0.700, 0.000), 0.095, 0.014)):
        t = np.linspace(0, 1, 7)
        for i in range(6): p0, p1 = [tuple(np.array(a) * (1 - s) + np.array(b) * s + np.array((0, 0.030 * np.sin(s * np.pi), 0))) for s in (t[i], t[i + 1])]; r0, r1 = [ra * (1 - s) ** 0.85 + rb for s in (t[i], t[i + 1])]; d = su(d, cone(X, p0, p1, r0, r1), 0.035)
    # snout, short and blunt; the two upper lips hang a little
    d = su(d, ell(P, (0, 0.880, 0.205), (0.110, 0.074, 0.120)), 0.075); pad = su(ell(X, (0.044, 0.858, 0.268), (0.062, 0.046, 0.058)), ell(X, (0.082, 0.868, 0.210), (0.066, 0.046, 0.074)), 0.035); pad = both(pad, lipline(q) - y, 0.012); d = su(d, pad, 0.024)
    chin = su(ell(P, (0, 0.806, 0.212), (0.082, 0.034, 0.080)), ell(P, (0, 0.792, 0.150), (0.120, 0.045, 0.100)), 0.045); d = su(d, both(chin, y - lowline(q), 0.010), 0.030)
    d = ss(d, cone(P, (0, 0.898, 0.342), (0, 0.836, 0.330), 0.0036, 0.0050), 0.010)
    # brow ridges over deep-set eyes, and lids that already half know
    d = su(d, ell(X, (0.118, 1.040, 0.190), (0.088, 0.034, 0.060)), 0.05); d = ss(d, ell(X, (0.124, 0.962, 0.300), (0.066, 0.054, 0.060)), 0.05)
    slot = np.maximum(np.maximum(np.abs(y - lipline(q) + gap(q, z) * 0.5) - gap(q, z) * 0.5, 0.085 - z), q - 0.122); d = ss(d, slot, 0.006); d = ss(d, ell(P, (0, 0.8340, 0.170), (0.080, 0.024, 0.085)), 0.010)
    R = rot(-0.50, 'z') @ rot(0.20, 'y'); er = rell(X, (0.232, 1.142, -0.010), (0.086, 0.092, 0.040), R); er = ss(er, rell(X, (0.234, 1.150, 0.038), (0.055, 0.062, 0.036), R), 0.018); return su(d, er, 0.040)
def feet(P):
    X = mir(P); d = rell(X, (0.165, 0.062, 0.440), (0.080, 0.052, 0.105), rot(0.55, 'y'))
    for i in range(4): a = 0.55 + (i - 1.5) * 0.36; c = (0.165 + np.sin(-a + 0.0) * -0.0 + (i - 1.5) * 0.034, 0.052, 0.528 - abs(i - 1.3) * 0.012); d = su(d, ell(X, c, (0.022, 0.026, 0.032)), 0.012)
    return d
def body(P):
    d = su(torso(P), head(P), 0.085); d = su(d, lap(P), 0.08); d = su(d, feet(P), 0.03); return d + 0.0045 * noise(mir(P), 5.5) + 0.002 * noise(mir(P), 14, 1)

# ---------------------------------------------------------------- markings and coat
PAL = dict(BASE=0, UNDER=1, MASK=2, CREAM=3, DARK=4, PINK=5)
def tint(W, name, k): o = np.zeros(6, f32); o[PAL[name]] = 1; return W * (1 - k[..., None]) + o * k[..., None]
def start(n, name): W = np.zeros((n, 6), f32); W[:, PAL[name]] = 1; return W
def pack(W, sh): return np.c_[W[:, 1:6], np.clip(sh, 0.4, 1.7)].astype(f32)
def blob(x, y, c, r, a=0.0): u, w = x - c[0], y - c[1]; return np.hypot((u * np.cos(a) + w * np.sin(a)) / r[0], (-u * np.sin(a) + w * np.cos(a)) / r[1])
def coat(v, n):
    x, y, z = np.abs(v[:, 0]), v[:, 1], v[:, 2]; m = mir(v); wob = noise(m, 9) * 0.05 + noise(m, 26, 1) * 0.03; W = start(len(v), 'BASE'); sh = 1 + 0.09 * noise(v, 6, 2) + 0.05 * noise(v, 30, 1); front = sm(z, -0.02, 0.10)
    W = tint(W, 'UNDER', (1 - sm(y, 0.68, 0.80)) * sm(n[:, 2], -0.1, 0.5) * 0.9); W = tint(W, 'DARK', 0.50 * sm(n[:, 1], 0.35, 0.95) * sm(y, 1.05, 1.16) * (1 - sm(x, 0.08, 0.20))); W = tint(W, 'DARK', 0.35 * sm(-z, 0.05, 0.25))
    # cheeks and brows are pale; the mask runs down from each eye to the back of the cheek, the way a tanuki's does
    W = tint(W, 'UNDER', (1 - sm(blob(x, y, (0.12, 0.90), (0.36, 0.21)) + wob, 0.80, 1.05)) * front * 0.75); W = tint(W, 'CREAM', (1 - sm(blob(x, y, (0.235, 0.800), (0.165, 0.080), -0.25) + wob, 0.72, 1.10)) * front * 0.92)
    W = tint(W, 'CREAM', (1 - sm(blob(x, y, (0.112, 1.048), (0.080, 0.036), -0.16) + wob, 0.75, 1.12)) * front)                                                      # brow
    W = tint(W, 'MASK', (1 - sm(blob(x, y, (0.172, 0.920), (0.142, 0.064), -0.62) + wob, 0.82, 1.04)) * front); W = tint(W, 'MASK', (1 - sm(blob(x, y, (0.124, 0.965), (0.076, 0.066)) + wob, 0.86, 1.05)) * front)
    W = tint(W, 'CREAM', (1 - sm(blob(x, y, (0, 0.868), (0.132, 0.072)) + wob * 0.7, 0.84, 1.06)) * sm(z, 0.13, 0.20)); W = tint(W, 'CREAM', (1 - sm(blob(x, y, (0, 0.780), (0.21, 0.065)) + wob, 0.7, 1.12)) * sm(z, 0.03, 0.14)); W = tint(W, 'BASE', 0.75 * (1 - sm(np.maximum(x / 0.040, np.abs(y - 0.985) / 0.09) + wob, 0.6, 1.1)) * front)
    W = tint(W, 'PINK', 0.34 * np.exp(-((x - 0.225) / 0.045) ** 2 - ((y - 0.846) / 0.030) ** 2) * front)
    ear = sm(y, 1.095, 1.135) * sm(x, 0.130, 0.160); inner = ear * sm(n[:, 2], 0.30, 0.70) * (1 - sm(blob(x, y, (0.236, 1.150), (0.054, 0.062)), 0.72, 1.0)); W = tint(W, 'MASK', ear * 0.95); W = tint(W, 'UNDER', inner * 0.95); W = tint(W, 'PINK', inner * 0.35)
    W = tint(W, 'CREAM', 0.30 * sm(noise(v, 60, 1), 0.1, 0.9) * (y > 0.70)); W = tint(W, 'CREAM', 0.10 * front * (y > 0.72)); W = tint(W, 'DARK', (y < 0.14) * sm(z, 0.30, 0.38))
    W = tint(W, 'DARK', 0.7 * np.exp(-(x / 0.0065) ** 2) * sm(y, 0.840, 0.850) * (1 - sm(y, 0.884, 0.896)) * sm(z, 0.27, 0.30))
    lo = lipline(x) - gap(x, z); t = np.minimum(np.abs(y - lipline(x)), np.abs(y - lo)); mouth = (x < 0.128) * sm(z, 0.07, 0.11); W = tint(W, 'DARK', (1 - sm(t, 0.0022, 0.0060)) * mouth * 0.95)
    wet = mouth * sm(y, lo - 0.036, lo - 0.030) * (y < lipline(x) + 0.016) * sm(skin(x, y) - z, 0.010, 0.020); W = tint(W, 'PINK', wet); return pack(W, sh * (1 - 0.45 * wet)), wet
_S = []
def skin(x, y):
    """how far forward the face is at (x, y), had he no mouth"""
    if not _S: gx, gy = np.linspace(0, 0.16, 33), np.linspace(0.76, 0.92, 41); Q = np.stack(np.meshgrid(gx, gy, indexing='ij'), -1); z = np.full(Q.shape[:-1], 0.5, f32); 
    if not _S:
        for _ in range(80): P = np.concatenate([Q, z[..., None]], -1).astype(f32); d = np.minimum(head(P), ell(P, (0, 0.846, 0.215), (0.098, 0.050, 0.092))); z = z - np.clip(d, -0.01, 0.2) * 0.6
        _S.append(z)
    return ndi.map_coordinates(_S[0], np.stack([np.clip(x, 0, 0.16) / 0.005, (np.clip(y, 0.76, 0.92) - 0.76) / 0.004]), order=1, mode='nearest')
def fur(v, n, wet):
    x, y, z = np.abs(v[:, 0]), v[:, 1], v[:, 2]; m = mir(v); L = np.where(y > 0.70, 0.034 + 0.062 * sm(x, 0.20, 0.40) * (1 - sm(y, 0.98, 1.08)) + 0.022 * np.exp(-(x / 0.06) ** 2) * sm(y, 1.12, 1.18), 0.046); L = L + 0.020 * sm(-z, 0.0, 0.2) * (y > 0.75)
    L = L * (1 - 0.74 * (1 - sm(blob(x, y, (0, 0.870), (0.155, 0.095)), 0.75, 1.25)) * sm(z, 0.10, 0.20)); L = L * sm(np.linalg.norm(m - V(0, 0.902, 0.322), axis=-1), 0.030, 0.066); L = L * (0.30 + 0.70 * sm(np.linalg.norm(m - V(0.122, 0.962, 0.262), axis=-1), 0.050, 0.110))
    ear = sm(y, 1.095, 1.135) * sm(x, 0.130, 0.160); L = L * (1 - ear) + 0.022 * ear; L = np.where((y < 0.14) & (z > 0.30), 0.007, L); lo = lipline(x) - gap(x, z); t = np.where((y < lipline(x)) & (y > lo), 0, np.minimum(np.abs(y - lipline(x)), np.abs(y - lo))); L = L * np.where((x < 0.128) & (z > 0.07), sm(t, 0.0015, 0.016), 1)
    L = L * (0.86 + 0.26 * np.clip(noise(m, 11, 2), -1, 1)); hid = under(v); L = L * (1 - hid); return np.where(wet > 0.05, -wet, L).astype(f32)
def comb(v, n):
    d = np.tile(V(0, -1, 0), (len(v), 1)); f = v - V(0, 0.92, 0.33); f = f / np.linalg.norm(f, axis=-1, keepdims=True); k = sm(v[:, 1], 0.68, 0.80)[:, None]; d = d * (1 - k) + (f + V(0, -0.10, -0.15)) * k; d[:, 0] += np.sign(v[:, 0]) * 0.8 * sm(np.abs(v[:, 0]), 0.2, 0.36) * k[:, 0]
    d += 0.24 * np.stack([noise(v, 5, i) for i in range(3)], -1); d -= n * np.sum(d * n, -1, keepdims=True); return (d / np.maximum(np.linalg.norm(d, axis=-1, keepdims=True), 1e-5)).astype(f32)

# ---------------------------------------------------------------- clothes: every layer lies on the one beneath it
def ridge(p): return np.abs(np.sin(p)) ** 0.75 * 2 - 1.15
def base(P): return su(torso(P), lap(P), 0.10)
def slit(P, half): return np.maximum(np.abs(P[..., 0]) - half(P[..., 1]), -P[..., 2] - 0.02)
def neck(P, a, b): x, y, z = P[..., 0], P[..., 1], P[..., 2]; return np.maximum((np.hypot(x / a, (z + 0.005) / b) - 1) * b, 0.60 - y)
def vee(y): return 0.012 + 0.090 * np.clip((y - 0.490) / 0.20, 0, 1.2) ** 1.15          # half the width of the opening at his chest
def opening(y): return 0.112 + 0.118 * sm(y, 0.62, 0.24)
def hole(P, which): return su(both(slit(P, vee), 0.490 - P[..., 1], 0.01), neck(P, 0.196, 0.172), 0.045) if which == 'robe' else su(slit(P, opening), neck(P, 0.226, 0.200), 0.05)
def under(v):
    """fur that is under cloth"""
    y, z = v[:, 1], v[:, 2]; foot = (y < 0.14) & (z > 0.36); return np.where(foot | (base(v) > 0.045), 0, sm(hole(v, 'robe'), -0.004, 0.004) * sm(y, 0.800, 0.755))
def robe(P):
    x, y, z = P[..., 0], P[..., 1], P[..., 2]; th = np.arctan2(x, z); w = 0.6 * noise(P, 3.0); b = base(P)
    A = 0.0065 * sm(y, 0.40, 0.30) + 0.0045 * sm(y, 0.50, 0.56) * sm(y, 0.72, 0.64); f = ridge(7.0 * th + 1.2 * w + 5 * (0.34 - y) * np.sign(x)) * 0.6 + 0.4 * ridge(13 * th + w * 2)
    sag = np.exp(-(x / 0.20) ** 2) * sm(z, 0.20, 0.30) * sm(y, 0.24, 0.14); f = f * (1 - sag) + sag * 1.3 * ridge(38 * (y + 1.1 * x * x) + w)       # the cloth hangs between his knees
    o = b - 0.017 - A * f; lapel = 0.010 * sm(x + 0.03 + 0.10 * (y - 0.45), -0.006, 0.006) * (z > 0.05) * (y < 0.5); o = o - lapel; d = np.maximum(o, -(o + 0.026)); d = both(d, -hole(P, 'robe'), 0.008); return both(d, 0.012 - y, 0.01), o
def band(P):
    """the robe's collar: a folded band all the way round the opening, left over right"""
    _, o = robe_(P); e = np.abs(hole(P, 'robe') - 0.020) - 0.027; over = 0.006 * (P[..., 0] > 0); return both(both(e, np.maximum(o - 0.013 - over, -(o + 0.012)), 0.008), 0.44 - P[..., 1], 0.01)
_R = {}
def robe_(P):
    k = id(P)
    if k not in _R: _R.clear(); _R[k] = robe(P)
    return _R[k]
def obi(P):
    x, y, z = P[..., 0], P[..., 1], P[..., 2]; b = base(P) - 0.034; yc = 0.415 - 0.035 * sm(z, 0.0, 0.35) + 0.010 * np.sin(np.arctan2(x, z) * 2); wr = 0.0028 * np.sin((y - yc) * 210 + 2.0 * noise(P, 4)) + 0.004 * noise(P, 9, 1); return np.maximum(np.maximum(np.abs(y - yc) - 0.062, b - wr), -(b + 0.03)) 
def jacket(P):
    x, y, z = P[..., 0], P[..., 1], P[..., 2]; th = np.arctan2(x, z); w = 0.8 * noise(P, 2.6, 1); b = su(base(P), ell(P, (0, 0.40, -0.03), (0.44, 0.42, 0.36)), 0.10); flare = 0.030 * sm(y, 0.42, 0.14)
    f = 0.6 * ridge(6.0 * th + w + 1.5 * y) + 0.4 * ridge(11.5 * th - w * 1.4); A = 0.0085 * sm(y, 0.56, 0.28) + 0.003 * sm(y, 0.74, 0.66) + 0.007 * np.exp(-((y - 0.60) / 0.09) ** 2) * sm(np.abs(x), 0.16, 0.26); o = b - 0.052 - flare - A * f
    d = np.maximum(o, -(o + 0.022)); d = both(d, 0.150 + 0.012 * np.sin(5 * th) - y, 0.010); return both(d, -hole(P, 'jacket'), 0.010), o
def facing(P, o): e = np.abs(hole(P, 'jacket') - 0.018) - 0.032; return both(both(e, np.maximum(o - 0.012, -(o + 0.030)), 0.008), 0.152 - P[..., 1], 0.01)
def dressed(P):
    j, jo = jacket(P); r, _ = robe_(P); return np.stack([j, facing(P, jo), r, band(P), obi(P)], -1)            # 0 jacket 1 its facing 2 robe 3 its collar 4 sash

FOOD = V(0, 0.560, 0.505); SH, EL, WR = (0.250, 0.640, 0.020), (0.405, 0.500, 0.210), (0.215, 0.530, 0.440)
def paw(P):
    d = cone(P, EL, WR, 0.070, 0.056); d = su(d, ell(P, (0.152, 0.540, 0.485), (0.062, 0.052, 0.050)), 0.04)
    for yy, zz, l in ((0.042, 0.032, 0.9), (0.014, 0.052, 1.0), (-0.016, 0.054, 1.0), (-0.044, 0.040, 0.85)): kn = (0.116, 0.546 + yy, 0.540 + zz * 0.45); d = su(d, cone(P, (0.152, 0.540 + yy * 0.6, 0.505 + zz * 0.3), kn, 0.0240, 0.0215), 0.013); d = su(d, cone(P, kn, (0.080 - 0.008 * l, 0.552 + yy * 1.15, 0.560 + zz * 0.36), 0.0215, 0.0170), 0.008)
    return su(d, cone(P, (0.156, 0.562, 0.470), (0.098, 0.604, 0.456), 0.023, 0.017), 0.014) + 0.003 * noise(P, 7)
def sleeve(P):
    """a wide square sleeve: snug at the shoulder, and a bag of cloth hanging from the forearm"""
    y = P[..., 1]; o = cone(P, SH, EL, 0.128, 0.118); fore = cone(P, EL, (0.292, 0.520, 0.352), 0.116, 0.108); o = su(o, fore, 0.07); bag = rell(P, (0.352, 0.405, 0.290), (0.055, 0.150, 0.112), rot(-0.75, 'y')); o = su(o, bag, 0.085)
    u = V(*WR) - V(*EL); u = u / np.linalg.norm(u); t = (P - V(*EL)) @ u; s = (P - V(*SH)) @ ((V(*EL) - V(*SH)) / np.linalg.norm(V(*EL) - V(*SH))); w = noise(P, 3.2, 1); f = ridge(19 * t + 5 * y + w * 1.3) * sm(t, -0.12, 0.02) * 0.7 + 0.5 * ridge(26 * s + 3 * P[..., 0] + w) * (1 - sm(t, -0.03, 0.05)); o = o - 0.0075 * f * sm(s, 0.02, 0.10)
    d = np.where(t > 0.03, np.maximum(o, -(o + 0.018)), o); d = both(d, t - 0.158 - 0.012 * np.sin(y * 24), 0.008); return d, o, t
def inner(P):                                           # the robe's own sleeve shows at the wrist
    o = cone(P, EL, (0.262, 0.524, 0.388), 0.092, 0.080); u = V(*WR) - V(*EL); u = u / np.linalg.norm(u); t = (P - V(*EL)) @ u; o = o - 0.004 * ridge(24 * t + 6 * P[..., 1]); d = np.where(t > 0.06, np.maximum(o, -(o + 0.014)), o); return both(d, t - 0.196, 0.006)

# ---------------------------------------------------------------- the beard: some ninety locks, each its own way, grown into one
def locks():
    g = np.random.default_rng(21); L = []; j3 = lambda k: V(*(g.uniform(-1, 1, 3) * k))
    def lock(P, r, w=0.012, jaw=0.0):                    # points, root radius, how much it wanders
        t = np.linspace(0, 1, 13); Q = np.array(P, float); n = len(Q); c = np.stack([np.interp(t, np.linspace(0, 1, n), Q[:, i]) for i in range(3)], -1); c = ndi.gaussian_filter1d(c, 1.3, axis=0, mode='nearest'); ph = g.uniform(0, 6.3, 2); f = g.uniform(1.4, 2.6); c[:, 0] += w * np.sin(t * f * 6.28 + ph[0]) * t; c[:, 2] += 0.5 * w * np.sin(t * f * 6.28 + ph[1]) * t; R = r * np.clip(1.0 - t ** 1.7, 0.10, 1) * (0.75 + 0.5 * np.sin(np.pi * np.clip(t * 1.3, 0, 1))); L.append((c, R, jaw))
    for row, (y0, z0, n, wide, down) in enumerate(((0.806, 0.250, 9, 0.092, 0.43), (0.790, 0.215, 11, 0.165, 0.38), (0.785, 0.170, 13, 0.235, 0.29), (0.800, 0.115, 13, 0.290, 0.18))):
        for i in range(n):
            a = (i / (n - 1) * 2 - 1); x = a * wide; l = down * (1 - 0.42 * abs(a) ** 1.6) * g.uniform(0.86, 1.10); y = y0 + 0.045 * abs(a) ** 2 * (row > 0); z = z0 - 0.055 * a * a * (row > 0); out = 0.085 * (l / 0.36)
            lock([(x, y, z), (x * 1.03, y - l * 0.30, z + out * 0.75), (x * (0.92 - 0.10 * row * 0), y - l * 0.66, z + out * 1.05 + 0.006), (x * 0.72 + g.uniform(-.02, .02), y - l, z + out * 0.95)], 0.031 - 0.002 * row, 0.014, 0.85 if row < 2 else 0.5)
    for s_ in (-1, 1):
        for k in range(7): u = k / 6; o = j3(0.006); lock([V(s_ * (0.010 + 0.010 * u), 0.878 - 0.010 * u, 0.312 - 0.010 * u) + o, V(s_ * (0.082 + 0.012 * u), 0.872 - 0.018 * u, 0.300 - 0.018 * u) + o, V(s_ * (0.158 + 0.02 * u), 0.812 - 0.02 * u, 0.262 - 0.02 * u), V(s_ * (0.210 + 0.03 * u), 0.700 - 0.03 * u, 0.262 - 0.02 * u), V(s_ * (0.190 + 0.06 * u), 0.560 + 0.09 * u - 0.03 * (k % 2), 0.300 - 0.03 * u)], 0.0235, 0.012)
        for k in range(8): u = k / 7; lock([V(s_ * (0.046 + 0.078 * u), 1.046 + 0.018 * np.sin(u * 3.1), 0.262 - 0.012 * u), V(s_ * (0.100 + 0.085 * u), 1.066 + 0.010 * u, 0.278 - 0.022 * u), V(s_ * (0.185 + 0.070 * u), 1.040 - 0.010 * u, 0.270 - 0.050 * u), V(s_ * (0.240 + 0.055 * u), 0.915 + 0.030 * (k % 3) - 0.045 * u, 0.240 - 0.060 * u)], 0.0175, 0.012)
    return L
def beard():
    from scipy.spatial import cKDTree
    L = locks(); C = np.concatenate([np.stack([np.interp(np.linspace(0, 12, 60), np.arange(13), c[:, i]) for i in range(3)], -1) for c, _, _ in L]).astype(f32); R = np.concatenate([np.interp(np.linspace(0, 12, 60), np.arange(13), r_) for _, r_, _ in L]).astype(f32); T = np.concatenate([np.gradient(np.stack([np.interp(np.linspace(0, 12, 60), np.arange(13), c[:, i]) for i in range(3)], -1), axis=0) for c, _, _ in L]); J = np.repeat([j_ for _, _, j_ in L], 60); I = np.repeat(np.arange(len(L)), 60); S = np.tile(np.linspace(0, 1, 60), len(L)); K = cKDTree(C); T /= np.linalg.norm(T, axis=-1, keepdims=True)
    def f_(P): d, i = K.query(P.reshape(-1, 3), k=14); e = d - R[i]; k = 0.0055; m = e.min(1); return (m - k * np.log(np.exp(-(e - m[:, None]) / k).sum(1)) + k * 0.9).reshape(P.shape[:-1]).astype(f32)
    v, f, n = march(f_, (-0.40, 0.36, 0.0), (0.40, 1.13, 0.42), 0.0050, 0.45); d, i = K.query(v, k=60); e = d - R[i]; b = i[np.arange(len(v)), e.argmin(1)]; other = np.where(I[i] == I[b][:, None], 9, e).min(1); crease = 1 - sm(other - e.min(1), 0.0, 0.007); tone = np.random.default_rng(2).uniform(0.88, 1.12, len(L))[I[b]]
    c = start(len(v), 'CREAM'); c = tint(c, 'BASE', 0.38 * (1 - sm(S[b], 0.0, 0.30)) + 0.10 * (tone < 0.92)); t = T[b]; m = t + n * 0.18; save('beard', v, f, n, c=pack(c, tone * (1 - 0.50 * crease)), fur=(0.030 * (0.5 + 0.5 * sm(S[b], 0, 0.2)) * (1 - 0.35 * sm(S[b], 0.7, 1))).astype(f32), comb=(m / np.linalg.norm(m, axis=-1, keepdims=True)).astype(f32), jaw=(J[b] * sm(v[:, 1], 0.60, 0.80)).astype(f32))

def main(which):
    if not which or 'beard' in which: beard()
    on = lambda n: not which or n in which
    if on('body'):
        v, f, n = march(body, (-0.58, -0.02, -0.44), (0.58, 1.28, 0.58), 0.0058); c, wet = coat(v, n); L = fur(v, n, wet)
        deep = (under(v) > 0.999) & (v[:, 1] < 0.75); g = ~deep[f].all(1); used = np.unique(f[g]); ix = np.full(len(v), -1); ix[used] = np.arange(len(used)); v, f, n, c, L = v[used], ix[f[g]], n[used], c[used], L[used]                   # what the clothes hide is left out
        save('body', v, f, n, c=c, fur=L, comb=comb(v, n), jaw=jaw(v))
    if on('clothes'):
        lo, hi = (-0.60, 0.0, -0.52), (0.60, 0.82, 0.62); v, f, n, a = march(lambda P: dressed(P).min(-1), lo, hi, 0.0052, 0.55, True); Q = v[None].astype(f32); own = dressed(Q)[0].argmin(-1); save('clothes', v, f, n, m=own, ao=a)
    if on('arm'):
        v, f, n = march(paw, (0.02, 0.38, 0.14), (0.52, 0.70, 0.62), 0.0056); t = (v - V(*EL)) @ ((V(*WR) - V(*EL)) / np.linalg.norm(V(*WR) - V(*EL))); c = pack(tint(start(len(v), 'BASE'), 'DARK', sm(t, 0.10, 0.20)), 1 + 0.08 * noise(v, 6, 2)); L = 0.034 * (1 - 0.86 * sm(t, 0.17, 0.27)) * sm(t, 0.06, 0.12); d = np.tile(V(-0.5, -0.4, 0.6), (len(v), 1)); d -= n * np.sum(d * n, -1, keepdims=True); save('arm', v, f, n, c=c, fur=L.astype(f32), comb=d.astype(f32))
        fn = lambda P: np.minimum(sleeve(P)[0], inner(P)); v, f, n, a = march(fn, (0.08, 0.20, -0.18), (0.62, 0.84, 0.50), 0.0052, 0.55, True); Q = v[None].astype(f32); s, o, t = sleeve(Q); own = np.where(inner(Q)[0] < s[0], 2, np.where(t[0] > 0.128, 1, 0)); save('sleeve', v, f, n, m=own, ao=a)
    if on('tail'):
        from scipy.spatial import cKDTree
        T = np.array([(0.16, 0.14, -0.30), (0.40, 0.13, -0.44), (0.62, 0.22, -0.40), (0.72, 0.42, -0.32), (0.69, 0.62, -0.27), (0.60, 0.76, -0.24)], f32); u = np.linspace(0, 1, 60); C = np.stack([np.interp(u, np.linspace(0, 1, 6), T[:, i]) for i in range(3)], -1); C = ndi.gaussian_filter1d(C, 5, axis=0, mode='nearest'); R = np.interp(u, [0, 0.15, 0.45, 0.75, 0.92, 1], [0.060, 0.095, 0.150, 0.140, 0.075, 0.012]); R = ndi.gaussian_filter1d(R, 2, mode='nearest'); U = np.linspace(0, 1, 900); CC = np.stack([np.interp(U, u, C[:, i]) for i in range(3)], -1); RR = np.interp(U, u, R); K = cKDTree(CC)
        def tail(P): d, i = K.query(P.reshape(-1, 3)); return ((d - RR[i]).reshape(P.shape[:-1]) + 0.012 * noise(P, 6) + 0.006 * noise(P, 15, 1)).astype(f32)
        v, f, n = march(tail, (0.0, -0.06, -0.70), (0.98, 1.0, -0.02), 0.0095); _, i = K.query(v); s = U[i] + noise(v, 9) * 0.02; c = tint(start(len(v), 'BASE'), 'UNDER', 0.55 * sm(n[:, 2], 0.0, 0.8)); c = tint(c, 'DARK', sm(s, 0.66, 0.84)); c = tint(c, 'DARK', 0.45 * sm(-n[:, 2], 0.2, 0.9)); tg = np.gradient(CC, axis=0)[i]; tg /= np.linalg.norm(tg, axis=-1, keepdims=True); d = tg + n * 0.25
        save('tail', v, f, n, c=pack(c, 1 + 0.10 * noise(v, 8, 2)), fur=(0.092 * (0.85 + 0.25 * np.clip(noise(v, 10), -1, 1)) * (0.6 + 0.4 * sm(s, 0, 0.2))).astype(f32), comb=(d / np.linalg.norm(d, axis=-1, keepdims=True)).astype(f32))
    if on('face'):
        def nose(P):
            X = mir(P); d = ell(X, (0.0, 0.908, 0.318), (0.044, 0.027, 0.030)); d = su(d, ell(P, (0, 0.888, 0.320), (0.019, 0.020, 0.022)), 0.020); d = su(d, ell(X, (0.030, 0.899, 0.320), (0.015, 0.0145, 0.019)), 0.012); d = ss(d, ell(X, (0.0205, 0.8985, 0.3475), (0.0085, 0.0066, 0.0130)), 0.004); d = ss(d, cone(X, (0.0225, 0.8965, 0.3460), (0.0420, 0.8890, 0.3250), 0.0042, 0.0018), 0.004); return ss(d, cone(P, (0, 0.9120, 0.3520), (0, 0.8700, 0.3400), 0.0014, 0.0022), 0.005) + 0.0004 * noise(P, 60)
        v, f, n = march(nose, (-0.07, 0.85, 0.26), (0.07, 0.96, 0.38), 0.0019); save('nose', v, f, n)
        def tongue(P): x, z = P[..., 0], P[..., 2]; t = np.clip((z - 0.140) / 0.130, 0, 1); d = ell(P - np.stack([0 * x, 0.012 * (t - 0.4) ** 2 * 4 - 0.004, 0 * x], -1), (0, 0.8160, 0.200), (0.052, 0.0110, 0.076)); return ss(d, cone(P, (0, 0.8310, 0.140), (0, 0.8280, 0.255), 0.0036, 0.0014), 0.008) + 0.0010 * noise(P, 40)
        v, f, n = march(tongue, (-0.07, 0.785, 0.10), (0.07, 0.855, 0.30), 0.0028); save('tongue', v, f, n)
        def fang(P): X = mir(P); return su(cone(X, (0.0440, 0.8400, 0.2440), (0.0435, 0.8160, 0.2480), 0.0070, 0.0018), cone(X, (0.0440, 0.8460, 0.2420), (0.0440, 0.8380, 0.2440), 0.0074, 0.0070), 0.002)
        v, f, n = march(fang, (-0.06, 0.80, 0.22), (0.06, 0.86, 0.27), 0.0014, 0.4); save('fang', v, f, n)
    if on('food'):
        def dora(P, part):
            q = (P - FOOD) @ rot(-1.18, 'x'); a = np.arctan2(q[..., 2], q[..., 0]); r = np.hypot(q[..., 0], q[..., 2]) - 0.002 * noise(P, 20); y = q[..., 1]; R0 = 0.122 + 0.0025 * np.sin(a * 5 + 1) + 0.002 * np.sin(a * 11)
            def cake(s): h = 0.032 * np.sqrt(np.clip(1 - (r / R0) ** 2 * 0.86, 0.02, 1)); return np.maximum(np.maximum(s * y - 0.017 - h, 0.0145 - s * y - 0.006 * np.exp(-((r - R0 * 0.93) / 0.02) ** 2)), r - R0) * 0.8
            d = np.minimum(cake(1), cake(-1)) if part == 'cake' else np.maximum(np.abs(y) - 0.0165, r - R0 * (0.93 + 0.02 * np.sin(a * 7)) - 0.004 * noise(P, 34)) * 0.8
            for bx, bz, br in ((-0.045, -0.116, 0.042), (0.012, -0.132, 0.046), (0.062, -0.110, 0.038)): d = np.maximum(d, -(np.hypot(q[..., 0] - bx, q[..., 2] - bz) - br - 0.0022 * np.abs(np.sin(np.arctan2(q[..., 2] - bz, q[..., 0] - bx) * 9)) + 0.003 * noise(P, 30, 1)))
            return d
        for part in ('cake', 'bean'):
            v, f, n = march(lambda P: dora(P, part), tuple(FOOD - 0.155), tuple(FOOD + 0.155), 0.0033, 0.6); q = (v - FOOD) @ rot(-1.18, 'x'); r = np.hypot(q[:, 0], q[:, 2])
            if part == 'cake': flat = np.abs(q[:, 1]) > 0.0215; k = np.where(flat, sm(r + noise(v, 40) * 0.004, 0.122, 0.108), 0) * sm(np.abs((n @ rot(-1.18, 'x'))[:, 1]), 0.45, 0.8); c = V(0.80, 0.555, 0.265) * (1 - k[:, None]) + V(0.330, 0.128, 0.036) * k[:, None]; c = c * (1 + 0.10 * noise(v, 30) + 0.10 * noise(v, 90, 1))[:, None]
            else: c = V(0.115, 0.032, 0.022) * (1 + 0.45 * noise(v, 55) + 0.25 * noise(v, 120, 1))[:, None]
            save(part, v, f, n, c=np.clip(c, 0.01, 1))
if __name__ == '__main__': main(sys.argv[1:])
