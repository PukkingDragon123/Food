"""Second fitting: fewer triangles, coat recomputed on what is left, and his clothes cut to his own body.
    python3 tools/dress_raccoon.py  ->  assets_src/raccoon/fit.npz"""
import numpy as np, sys, os
sys.path.insert(0, os.path.dirname(__file__)); import make_raccoon as R
import fast_simplification as fs
from scipy import ndimage as ndi
sm = R.sm; f32 = np.float32; o = {}
F = np.load(R.OUT + 'field.npz'); FD, LO, FH = F['d'], F['lo'], float(F['h'])
def field(p): return ndi.map_coordinates(FD, ((p - LO) / FH).reshape(-1, 3).T, order=1, mode='nearest').reshape(p.shape[:-1])
def normals(v, f):
    n = np.zeros_like(v); a, b, c = v[f[:, 0]], v[f[:, 1]], v[f[:, 2]]; k = np.cross(b - a, c - a)
    for i in range(3): np.add.at(n, f[:, i], k)
    return n / np.maximum(np.linalg.norm(n, axis=-1, keepdims=True), 1e-9)
def cast(org, dr, far=0.7):                            # walk in from outside until the skin
    t = np.zeros(org.shape[:-1], f32)
    for _ in range(70): t = np.minimum(t + field(org + dr * t[..., None]) * 0.7, far)      # signed: it settles on the skin instead of creeping under it
    return org + dr * t[..., None]
def round_at(th, y): d = np.stack([np.sin(th), np.zeros_like(th), np.cos(th)], -1).astype(f32); c = np.stack([np.zeros_like(y), y, np.zeros_like(y)], -1).astype(f32); return cast(c + d * 0.60, -d, 0.6), d

# where the apron covers him: half-angle at each height
def half(y): return 0.60 + 0.78 * (1 - sm(y, 0.44, 0.585)) - 0.10 * sm(y, 0.62, 0.70)
TOP = 0.705
def covered(v): th = np.arctan2(v[:, 0], v[:, 2]); y = v[:, 1]; return sm(half(y) - np.abs(th), 0.0, 0.09) * (1 - sm(y, TOP - 0.02, TOP + 0.015)) * (v[:, 2] > 0) * sm(y, 0.10, 0.13)
KEEP = {'body': 26000, 'arm': 7000, 'tail': 7000, 'nose': 1800, 'cake': 9000, 'bean': 5000}
for k, n in KEEP.items():
    d = np.load(R.OUT + k + '.npz'); v, f = fs.simplify(d['v'], d['f'], target_reduction=max(0.0, 1 - n / len(d['f']))); f = f.astype(np.int64); from scipy.spatial import cKDTree
    _, i = cKDTree(d['v']).query(v); nn = normals(v, f); nn = np.where(np.sum(nn * d['n'][i], -1, keepdims=True) < 0, -nn, nn); f = f if np.mean(np.sum(normals(v, f) * d['n'][i], -1)) > 0 else f[:, ::-1]; o[k + '_v'], o[k + '_f'], o[k + '_n'] = v.astype(f32), f, d['n'][i]
    if 'c' in d: o[k + '_c'] = d['c'][i]
    if 'fur' in d: o[k + '_fur'] = d['fur'][i]; o[k + '_comb'] = d['comb'][i]
o['body_fur'] = o['body_fur'] * (1 - 0.93 * covered(o['body_v']))

# apron: a cloth sheet laid over the belly, with the folds cloth makes there
nu, nv = 120, 110; U, V = np.meshgrid(np.linspace(-1, 1, nu), np.linspace(0, 1, nv)); y = TOP - V * (TOP - 0.115); th = U * half(y); p, d = round_at(th, y.astype(f32))
fold = 0.010 * np.exp(-((np.abs(U) - 0.62) / 0.16) ** 2) * sm(V, 0.35, 0.8) * (0.6 + 0.4 * np.sin(U * 9 + V * 5)) + 0.007 * np.sin(U * 21 + 2 * np.sin(V * 4)) * sm(V, 0.55, 1.0) + 0.004 * np.sin(V * 34 + U * 6) * np.exp(-((V - 0.42) / 0.07) ** 2) + 0.003 * R.noise(p, 9)
p = p + d * (0.013 + np.abs(fold) + 0.018 * sm(V, 0.80, 1.0))[..., None]; p = np.stack([ndi.gaussian_filter(p[..., i], 1.1, mode='nearest') for i in range(3)], -1); s = np.cumsum(np.r_[0, np.linalg.norm(np.diff(p[:, nu // 2], axis=0), axis=-1)]); q = np.linalg.norm(np.diff(p, axis=1), axis=-1); w = np.c_[np.zeros(nv), np.cumsum(q, 1)]; w = w - w[:, nu // 2:nu // 2 + 1]
o['apron_v'], o['apron_uv'] = p.reshape(-1, 3).astype(f32), np.stack([w, np.repeat(-s[:, None], nu, 1)], -1).reshape(-1, 2).astype(f32); I = np.arange(nu * nv).reshape(nv, nu); o['apron_f'] = np.stack([I[:-1, :-1], I[1:, :-1], I[1:, 1:], I[:-1, 1:]], -1).reshape(-1, 4); o['apron_shape'] = np.array([nv, nu])
# pocket: a patch of the same sheet, standing a little proud and sagging at its mouth
pu, pv = 60, 34; a, b = np.meshgrid(np.linspace(-0.40, 0.40, pu), np.linspace(0.44, 0.70, pv)); gi = (b * (nv - 1), (a + 1) / 2 * (nu - 1)); pp = np.stack([ndi.map_coordinates(p[..., i], gi, order=1) for i in range(3)], -1); e = np.minimum(np.minimum(a + 0.40, 0.40 - a) / 0.05, (0.70 - b) / 0.04); lift = 0.006 + 0.012 * np.clip(e, 0, 1) ** 0.6 + 0.016 * np.exp(-((b - 0.44) / 0.05) ** 2) * np.cos(a / 0.40 * 1.57); nd = pp * np.array((1, 0, 1)); nd /= np.linalg.norm(nd, axis=-1, keepdims=True); pp = pp + nd * lift[..., None]; pp[..., 1] -= 0.012 * np.exp(-((b - 0.44) / 0.04) ** 2) * np.cos(a / 0.40 * 1.57)
o['pocket_v'] = pp.reshape(-1, 3).astype(f32); o['pocket_uv'] = np.stack([a * 0.5 + 3, -b * 0.6], -1).reshape(-1, 2).astype(f32); I = np.arange(pu * pv).reshape(pv, pu); o['pocket_f'] = np.stack([I[:-1, :-1], I[1:, :-1], I[1:, 1:], I[:-1, 1:]], -1).reshape(-1, 4)
# twisted headband: where it lies round the skull, two strands
t = np.linspace(0, 2 * np.pi, 220, endpoint=False); yb = 1.040 + 0.030 * np.cos(t) + 0.004 * np.sin(3 * t + 1); c, d = round_at(t, yb.astype(f32)); c = c + d * 0.021; c = np.stack([ndi.gaussian_filter1d(c[:, i], 3, mode='wrap') for i in range(3)], -1); o['band_c'], o['band_d'] = c.astype(f32), d
# mouth: one content line across the muzzle, and the little seam up to the nose
x = np.linspace(-0.098, 0.098, 61); ym = 0.8215 + 2.55 * x ** 2 - 60 * x ** 4 + 0.004 * np.exp(-(x / 0.016) ** 2); org = np.stack([x, ym, np.full_like(x, 0.62)], -1).astype(f32); m = cast(org, np.array((0, 0, -1), f32)); o['mouth_c'] = m
ys = np.linspace(0.824, 0.874, 14); m = cast(np.stack([np.zeros_like(ys), ys, np.full_like(ys, 0.62)], -1).astype(f32), np.array((0, 0, -1), f32)); o['seam_c'] = m
ex = np.array([[0.122, 0.934, 0.62], [-0.122, 0.934, 0.62]], f32); o['eyes'] = cast(ex, np.array((0, 0, -1), f32)); print('eyes', o['eyes'], 'mouth', o['mouth_c'][30], flush=True)
# the barber: hair is cut close wherever something has to be seen (eyes, smile) or worn (headband, bib), and grows back out of it softly
from scipy.spatial import cKDTree as KD
bv = o['body_v']; L = o['body_fur']; o['body_c'] = R.coat(bv, o['body_n']).astype(f32)
def cut(L, P, r0, r1, low): k = sm(KD(P).query(bv)[0], r0, r1); return np.minimum(L, low + (L - low).clip(0) * k)
L = np.where((bv[:, 1] > 0.78) & (bv[:, 2] > 0.12), np.maximum(L, 0.0165), L); L = cut(L, o['nose_v'][::9], 0.004, 0.030, 0.003); L = cut(L, o['eyes'], 0.020, 0.052, 0.0045); L = cut(L, o['mouth_c'], 0.0065, 0.030, 0.0045); L = cut(L, o['seam_c'], 0.004, 0.018, 0.0045);                         # (the headband presses its own groove, in the shader: he can take it off)
I2 = o['apron_v']; L = np.where(bv[:, 1] < 0.74, cut(L, I2[::3], 0.022, 0.060, 0.004), L); o['body_fur'] = L.astype(f32)
# whiskers: they spring from the pads, sag a little, and never quite match
W = []
for sgn in (1, -1):
    for i, (yy, up, ln) in enumerate(((0.862, 0.22, 0.150), (0.848, 0.05, 0.175), (0.834, -0.12, 0.165), (0.822, -0.30, 0.125))):
        b = cast(np.array([[sgn * (0.062 + 0.006 * (i % 2)), yy, 0.62]], f32), np.array((0, 0, -1), f32))[0]; t_ = np.linspace(0, 1, 14)[:, None]; d_ = np.array((sgn * 0.94, up + 0.03 * sgn, 0.30)); W.append(b + d_ / np.linalg.norm(d_) * ln * t_ + np.array((0, -0.030, -0.050)) * t_ ** 2 * (0.8 + 0.3 * (i % 3)))
o['whisk'] = np.array(W, f32)
# round the neck, where a scarf or a cord would lie: over the bib in front, under the ruff behind
t = np.linspace(0, 2 * np.pi, 200, endpoint=False); yn = 0.728 - 0.026 * np.cos(t); c, d = round_at(t, yn.astype(f32)); c = c + d * 0.016; c = np.stack([ndi.gaussian_filter1d(c[:, i], 5, mode='wrap') for i in range(3)], -1); o['neck_c'], o['neck_d'] = c.astype(f32), d; print('neck front', c[0], flush=True)
np.savez_compressed(R.OUT + 'fit.npz', **o); print({k: len(o[k + '_f']) for k in KEEP})
