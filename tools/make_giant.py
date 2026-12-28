"""Somebody far too big for the door: a head that floats, two loose hands, and the strings that keep them together. His head is a scan (Michelangelo's Moses, see CREDITS_sketchfab.tsv), his hand is a scan of a hand; time has
turned both to stone and the wood has grown over them. This closes his eyes' sockets, gives him a kinder brow, opens his mouth along the lips,
says where moss grows and what moves with what.   Units: metres; +y up, +z the way he looks.
    blender ... scan_giant.py -- moses_head 210000;  ... -- open_hand 90000;  python3 tools/make_giant.py  ->  assets_src/giant/{head,mouth,antlers,moss}.npz  (then tools/blender/build_giant.py)"""
import numpy as np, os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from make_tanuki import sm, noise, su, f32
from make_keepers import limb, march, spline
from scipy import sparse
R = os.path.dirname(os.path.dirname(os.path.abspath(__file__))) + '/assets_src/giant/'; RNG = np.random.default_rng(5)
EYES = [(-0.352, -0.118), (0.300, -0.112)]; LIPS = [(-0.62, -0.785), (-0.185, -0.760), (-0.105, -0.722), (0.020, -0.703), (0.140, -0.713), (0.245, -0.752), (0.62, -0.785)]; HINGE = (-0.42, -0.10)
warp = lambda x: 0.050 * (np.exp(-((x + 0.23) / 0.12) ** 2) + np.exp(-((x - 0.27) / 0.12) ** 2)) - 0.018 * np.exp(-((x - 0.02) / 0.12) ** 2); cut = lambda x: np.interp(x, *zip(*LIPS)) + warp(x)      # the line between his lips, after the smile
def inside(q, P): a, b = P, np.roll(P, -1, 0); x, y = q[:, :1], q[:, 1:]; return (((a[:, 1] > y) != (b[:, 1] > y)) & (x < (b[:, 0] - a[:, 0]) * (y - a[:, 1]) / (b[:, 1] - a[:, 1] + 1e-12) + a[:, 0])).sum(1) % 2 == 1
g2 = lambda x, y, cx, cy, sx, sy: np.exp(-((x - cx) / sx) ** 2 - ((y - cy) / sy) ** 2)
def normals(v, f): n = np.cross(v[f[:, 1]] - v[f[:, 0]], v[f[:, 2]] - v[f[:, 0]]); o = np.zeros_like(v); [np.add.at(o, f[:, i], n) for i in range(3)]; return o / np.maximum(np.linalg.norm(o, axis=1, keepdims=True), 1e-9)
def lap(v, f): e = np.concatenate([f[:, [0, 1]], f[:, [1, 2]], f[:, [2, 0]]]); e = np.concatenate([e, e[:, ::-1]]); A = sparse.coo_matrix((np.ones(len(e)), (e[:, 0], e[:, 1])), (len(v),) * 2).tocsr(); A.data[:] = 1; return sparse.diags(1 / np.maximum(np.asarray(A.sum(1)).ravel(), 1)) @ A
def take(f, ok, *a): f = f[ok]; u, i = np.unique(f, return_inverse=True); return (i.reshape(-1, 3), *[x[u] for x in a])

def head():
    d = np.load(R + 'moses_head.npz'); v, f = d['v'].astype('f8'), d['f']; c = (v.min(0) + v.max(0)) / 2; v = (v - c) * (2.3 / np.ptp(v[:, 1])); t = -np.radians(42); v = v @ np.array([[np.cos(t), 0, np.sin(t)], [0, 1, 0], [-np.sin(t), 0, np.cos(t)]]).T; v[:, 0] += 0.035
    m = v[f].mean(1); f, v = take(f, ~(((m[:, 0] > 0.80) & (m[:, 1] < -0.84)) | (m[:, 2] < -0.42) | (m[:, 1] < -1.142)), v); A = lap(v, f); x, y, z = v.T
    # no eyeballs: the lids are shut, smooth as a pebble, and the eye is drawn on
    w = sum(np.clip(1.5 * g2(x, y, ex, ey, 0.150, 0.066), 0, 1) for ex, ey in EYES) * (z > 0.1); s = v.copy()
    for _ in range(260): s += w[:, None] * (A @ s - s)
    s[:, 2] += 0.030 * sum(g2(x, y, ex, ey, 0.105, 0.052) for ex, ey in EYES) * (z > 0.1); v = s; x, y, z = v.T
    # he has never been angry with anybody: the inner ends of the brows go up, the outer ends and the corners of the mouth come round
    front = sm(z, 0.0, 0.25); v[:, 1] += front * (0.060 * g2(x, y, -0.03, 0.02, 0.19, 0.10) - 0.040 * (g2(x, y, -0.52, 0.03, 0.14, 0.11) + g2(x, y, 0.47, 0.04, 0.14, 0.11)) + 0.050 * (g2(x, y, -0.23, -0.75, 0.12, 0.09) + g2(x, y, 0.27, -0.75, 0.12, 0.09)) - 0.018 * g2(x, y, 0.02, -0.70, 0.12, 0.06))
    n = normals(v, f); x, y, z = v.T; cl = cut(x)
    # where the stone is bare: the face. Everything that was hair is moss
    skin = np.array([(-.60, .28), (-.50, .40), (-.25, .43), (.05, .46), (.36, .42), (.47, .15), (.53, -.15), (.50, -.40), (.32, -.50), (.12, -.545), (-.08, -.545), (-.30, -.52), (-.55, -.45), (-.64, -.20)]); P = v[:, :2] + 0.05 * np.stack([noise(v.astype(f32), 5, 0), noise(v.astype(f32), 5, 1)], -1); seg = np.roll(skin, -1, 0) - skin; q = P[:, None] - skin; k = np.clip((q * seg).sum(-1) / (seg ** 2).sum(-1), 0, 1); D = np.linalg.norm(q - k[..., None] * seg, axis=-1).min(1); D = np.where(inside(P, skin), -D, D); bare = 1 - sm(D, -0.035, 0.045); bare = np.maximum(bare, np.clip(1.6 * g2(x, y, 0.02, -0.745, 0.21, 0.055), 0, 1)) * sm(z, -0.05, 0.15)
    brow = sum(np.clip(1.7 * np.exp(-((x - bx) / 0.215) ** 4 - ((y - (by + sl * (x - bx))) / 0.042) ** 2), 0, 1) for bx, by, sl in ((-0.350, 0.010, 0.16), (0.295, 0.020, -0.16))) * front
    H = np.einsum('ij,ij->i', A @ v - v, n); H = A @ (A @ (A @ H)); H = np.clip(-H / np.percentile(np.abs(H), 92), -1, 1)                  # +1 on a ridge, -1 in a crease
    N = noise(v.astype(f32), 3.2, 2); moss = np.clip(1 - bare, 0, 1) * np.clip(0.80 + 0.30 * H + 0.25 * N + 0.20 * n[:, 1], 0, 1); moss = np.maximum(moss, brow); moss = np.maximum(moss, bare * sm(0.60 * n[:, 1] + 0.42 * N + 0.12 * H, 0.52, 0.85) * 0.9); eye = sum(np.clip(1.8 * g2(x, y, ex, ey, 0.15, 0.075), 0, 1) for ex, ey in EYES) * front; moss *= 1 - eye
    # what goes with the jaw, the brows, a smile
    mouth = (np.abs(x - 0.02) < 0.235) & (z > 0.15); below = cl - y; jaw = sm(below, 0.0, 0.05) * sm(z, -0.05, 0.22) * (1 - sm(np.abs(x - 0.02), 0.26, 0.62)); jaw = np.where(mouth, (below > 0) * 1.0, jaw * sm(np.abs(x - 0.02), 0.20, 0.26) + (below > 0) * (1 - sm(np.abs(x - 0.02), 0.20, 0.26)) * sm(z, -0.05, 0.22)); W = np.stack([jaw, np.clip(brow * 0.9 + 0.75 * g2(x, y, -0.03, 0.09, 0.42, 0.13) * front, 0, 1), np.clip(g2(x, y, -0.33, -0.66, 0.17, 0.17) + g2(x, y, 0.36, -0.66, 0.17, 0.17), 0, 1) * front], -1)
    # cut along the lips: each side keeps its own rim, and the rims turn inward
    fc = v[f].mean(1); near = (np.abs(fc[:, 0] - 0.02) < 0.225) & (fc[:, 2] > 0.2) & (np.abs(fc[:, 1] - cut(fc[:, 0])) < 0.12); low = near & (fc[:, 1] < cut(fc[:, 0])); up = near & ~low; both = np.intersect1d(np.unique(f[low]), np.unique(f[up])); ix = np.arange(len(v)); ix[both] = np.arange(len(both)) + len(v); f = f.copy(); f[low] = ix[f[low]]
    a = lambda q: np.concatenate([q, q[both]]); v, n, W, moss, H, bare = a(v), a(n), a(W), a(moss), a(H), a(bare); k = len(v) - len(both); W[both, 0] = 0; W[k:, 0] = 1
    for side in (both, np.arange(k, len(v))): v[side, 1] = cut(v[side, 0]); W[side, 0] *= 1 - sm(np.abs(v[side, 0] - 0.02), 0.17, 0.225); moss[side] = 0
    W[:k, 0] = np.where((np.abs(v[:k, 0] - 0.02) < 0.26) & (v[:k, 2] > .2) & (W[:k, 0] > 0), W[:k, 0] * (1 - 0.9 * sm(np.abs(v[:k, 0] - 0.02), 0.16, 0.25) * np.exp(-((cut(v[:k, 0]) - v[:k, 1]) / 0.07) ** 2)), W[:k, 0])
    # inside: two curtains behind the lips and the dark
    o = both[np.argsort(v[both, 0])]; o = o[np.r_[True, np.diff(v[o, 0]) > 0.004]]; cols = 9; mv, mf, mw = [], [], []
    for s_, wj in ((1, 0.0), (-1, 1.0)):
        b = len(mv) and sum(len(q) for q in mv) or 0; e = sm(0.235 - np.abs(v[o, 0] - 0.02), 0, 0.10)
        for j in range(cols): t = j / (cols - 1); mv.append(np.stack([v[o, 0] * (1 - 0.15 * t) + 0.003 * t, v[o, 1] + s_ * e * 0.115 * np.sin(t * 2.2) ** 1.0 * (1 if s_ > 0 else 0.55) - 0.02 * t, v[o, 2] - 0.02 * (t > 0) - 0.34 * t * (0.35 + 0.65 * e)], -1)); mw.append(np.full(len(o), wj) * (1 - sm(np.abs(v[o, 0] - 0.02), 0.17, 0.225)) * (1 - 0.25 * t))
        n0 = len(o); q = np.array([(b + j * n0 + i, b + j * n0 + i + 1, b + (j + 1) * n0 + i, b + (j + 1) * n0 + i + 1) for j in range(cols - 1) for i in range(n0 - 1)]); t1, t2 = q[:, [0, 1, 2]], q[:, [1, 3, 2]]; mf.append(np.concatenate([t1, t2]) if s_ > 0 else np.concatenate([t1, t2])[:, ::-1])
    mv, mf, mw = np.concatenate(mv), np.concatenate(mf), np.concatenate(mw); np.savez(R + 'mouth.npz', v=mv.astype(f32), f=mf.astype('i4'), w=np.stack([mw, 0 * mw, 0 * mw], -1).astype(f32))
    print('head', len(v), len(f), 'rim', len(both), 'moss', moss.mean()); np.savez(R + 'head.npz', v=v.astype(f32), f=f.astype('i4'), w=W.astype(f32), moss=moss.astype(f32), cav=H.astype(f32), bare=bare.astype(f32)); return v, f, n, W, moss, H, bare

def antlers():
    """what the horns became: old wood, forked, with stumps where a winter was too much"""
    L = []
    def grow(p, d, r, n, seed):
        rg = np.random.default_rng(seed); pts, rs = [p], [r]; p = np.array(p, float); d = np.array(d, float)
        for i in range(n): d = d + rg.normal(0, 0.15, 3) + np.array([0, 0.05, 0.0]); d /= np.linalg.norm(d); p = p + d * (0.125 + 0.03 * rg.random()); pts.append(tuple(p)); rs.append(r * (1 - (i + 1) / n * 0.80))
        C = spline(np.c_[np.array(pts), rs], 14, 0.05); L.append(C); return C
    for s, p, d, r, sd in ((-1, (-.285, .86, .06), (-.62, .75, .10), .128, 3), (1, (.300, .84, .05), (.74, .62, .10), .124, 8)):
        A = grow(p, d, r, 9, sd)
        for i, dd, rr, n in ((3, (s * -.45, .8, .45), .046, 5), (6, (s * .65, .45, .55), .042, 5), (9, (s * -.30, .95, -.1), .036, 4)): grow(tuple(A[i, :3]), dd, rr, n, sd * 10 + i)
    def fn(P):
        d = None
        for C in L: q = limb(P, [tuple(c[:3]) for c in C], [float(c[3]) for c in C], 0.03); d = q if d is None else su(d, q, 0.045)
        return d + 0.012 * noise(P, 14, 0) * 1.0 + 0.005 * noise(P * np.array([1, .35, 1], f32), 46, 1)
    A = np.concatenate([c for c in L]); lo, hi = A[:, :3].min(0) - .16, A[:, :3].max(0) + .16; v, f, n, ao = march(fn, lo, hi, 0.0125); print('antlers', len(v), len(f), lo, hi); np.savez(R + 'antlers.npz', v=v, f=f, c0=L[0], c1=L[4]); return v, f, n

def tufts(v, f, n, W, moss, cav, extra, count):
    """sprigs of moss, one by one: where, how big, leaning which way"""
    a = np.linalg.norm(np.cross(v[f[:, 1]] - v[f[:, 0]], v[f[:, 2]] - v[f[:, 0]]), axis=1) / 2; m = moss[f].mean(1); vis = np.clip((n[f].mean(1) @ np.array([0, .25, 1]) + .35), 0, 1); c_ = v[f].mean(1); crest = np.clip(cav[f].mean(1) * .9 + .25, .03, 1); p = a * np.clip(m - .32, 0, 1) * vis * crest * np.where(c_[:, 1] < -.40, .40, 1) * np.clip(1 - 1.5 * g2(c_[:, 0], c_[:, 1], .02, -.74, .34, .13), 0, 1); T = RNG.choice(len(f), count, p=p / p.sum()); b = RNG.dirichlet((1, 1, 1), count); at = lambda q: np.einsum('ij,ij...->i...', b, q[f[T]]); P, N = at(v), at(n); w = at(W); k = at(moss)
    N = N + RNG.normal(0, .22, N.shape) + np.array([0, .12, .10]); N /= np.linalg.norm(N, axis=1, keepdims=True); s = (.60 + .75 * RNG.random(count) ** 1.5) * (.65 + .5 * k) * np.where(P[:, 1] < -.40, .72, 1); return np.c_[P, N, s, RNG.random(count), w, np.clip(.5 + .5 * at(cav), 0, 1)].astype(f32)

if __name__ == '__main__':
    v, f, n, W, moss, H, bare = head(); av, af, an = antlers()
    t = tufts(v, f, n, W, moss, H, None, 3600); am = np.clip(.25 + .75 * an[:, 1] + .5 * noise(av, 4, 1), 0, 1); t2 = tufts(av, af, an, np.zeros((len(av), 3)), am, np.zeros(len(av)), None, 700)
    # where the beard goes on in threads, and where ferns took root
    x, y, z = v.T; m = v[f].mean(1); lowb = (m[:, 1] < -0.62) & (m[:, 2] > 0.02) & (np.minimum(moss[f].min(1), 1) > .25); L = tufts(v, f[lowb], n, W, moss * np.clip((-.62 - y) * 2.2, 0, 1) + .32, np.ones(len(v)), None, 1100)
    top = (m[:, 1] > 0.42) & (n[f].mean(1)[:, 1] > .45) & (m[:, 2] > -.32); F = tufts(v, f[top], n, W, np.ones(len(v)), H, None, 40); keep = []
    for i in np.argsort(-F[:, 2]):
        if all(np.linalg.norm(F[i, :3] - F[j, :3]) > .17 for j in keep): keep.append(i)
    np.savez(R + 'moss.npz', tuft=np.concatenate([t, t2]), beard=L, fern=F[keep[:13]]); print('tufts', len(t) + len(t2), 'threads', len(L), 'ferns', len(keep[:13]))
