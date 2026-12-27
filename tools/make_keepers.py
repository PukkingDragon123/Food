"""Three shopkeepers of the old market, sculpted from the hips up: Usu the rabbit, Kuma-san the bear, Saru the macaque.
Same clay as the landlord (tools/make_tanuki.py): soft volumes -> marching cubes, with fur, markings and a rig on every point.
Units: metres; +y up, floor at 0, +z towards you.
    python3 tools/make_keepers.py [rabbit bear monkey] [parts..]  ->  assets_src/keepers/*.npz   (then tools/blender/build_keepers.py)
"""
import numpy as np, os, sys, time
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from scipy import ndimage as ndi
from scipy.spatial import cKDTree
from skimage import measure
from make_tanuki import V, ell, rot, rell, cone, su, ss, both, sm, mir, noise, start, tint, blob, f32
OUT = 'assets_src/keepers/'

# ---------------------------------------------------------------- clay tools
def limb(P, pts, rs, k=0.02):
    """a chain of rounded cones, grown together"""
    d = cone(P, pts[0], pts[1], rs[0], rs[1])
    for i in range(1, len(pts) - 1): d = su(d, cone(P, pts[i], pts[i + 1], rs[i], rs[i + 1]), k)
    return d
def rbox(P, c, h, r): q = np.abs(P - V(*c)) - V(*h) + r; return np.linalg.norm(np.maximum(q, 0), axis=-1) + np.minimum(q.max(-1), 0) - r
def spline(pts, n=200, s=0.06):
    """a smooth line through (nearly) all of the points, evenly spaced"""
    P = np.array(pts, float); u = np.r_[0, np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=1))]; u /= u[-1]; t = np.linspace(0, 1, 600); C = np.stack([np.interp(t, u, P[:, i]) for i in range(P.shape[1])], -1); C = ndi.gaussian_filter1d(C, 600 * s, axis=0, mode='nearest')
    q = np.r_[0, np.cumsum(np.linalg.norm(np.diff(C[:, :3], axis=0), axis=1))]; return np.stack([np.interp(np.linspace(0, q[-1], n), q, C[:, i]) for i in range(P.shape[1])], -1).astype(f32)
class Strip:
    """something long and flat along a line (an ear, a towel): across is its width, w and t its half width and thickness"""
    def __init__(s, C, across, w, t, cup=0.0):
        s.C = np.asarray(C, f32); n = len(C); s.T = np.gradient(s.C, axis=0); s.T /= np.linalg.norm(s.T, axis=-1, keepdims=True); B = np.broadcast_to(V(*across) if np.ndim(across[0]) == 0 else np.asarray(across, f32), (n, 3)); B = B - s.T * np.sum(B * s.T, -1, keepdims=True); s.B = B / np.linalg.norm(B, axis=-1, keepdims=True); s.N = np.cross(s.T, s.B)
        x = np.linspace(0, 1, n); f = lambda q: np.broadcast_to(np.interp(x, np.linspace(0, 1, len(q)), q) if np.ndim(q) else q, (n,)).astype(f32); s.w, s.t, s.cup = f(w), f(t), f(cup); s.x = x.astype(f32); s.K = cKDTree(s.C)
    def at(s, P):
        """place on the line, across, above and past its end; blended over its neighbours, so that a bend has no steps"""
        p = P.reshape(-1, 3); d, i = s.K.query(p, k=10, workers=2); w = np.exp(-(d - d[:, :1]) / 0.004) * (np.abs(i - i[:, :1]) < 40); w = (w / w.sum(1, keepdims=True)).astype(f32); q = p[:, None] - s.C[i]; g = lambda A: np.sum(np.einsum('nki,nki->nk', q, A[i]) * w, 1); n = len(s.C) - 1; e = i[:, 0]; past = np.where((e == 0) | (e == n), np.sum(q[:, 0] * s.T[e], -1), 0); return np.sum(s.x[i] * w, 1), g(s.B), g(s.N), past
    def __call__(s, P, bump=None):
        x, u, h, l = s.at(P); f = lambda a: np.interp(x, s.x, a).astype(f32); w, t = f(s.w), f(s.t); h = h - f(s.cup) * (u / w) ** 2 * w
        if bump is not None: h = h - bump(x, u / w)
        k0 = np.sqrt((u / w) ** 2 + (h / t) ** 2 + (l / t) ** 2) + 1e-6; k1 = np.sqrt((u / w ** 2) ** 2 + (h / t ** 2) ** 2 + (l / t ** 2) ** 2) + 1e-6; return (k0 * (k0 - 1) / k1 / np.sqrt(1 + (2 * f(s.cup) * np.clip(u / w, -1.2, 1.2)) ** 2)).reshape(P.shape[:-1]).astype(f32)
class Rope:
    """a rope or a twisted towel: lobes strands, turned round each other"""
    def __init__(s, C, r, lobes=2, turns=8.0, deep=0.20, close=False): s.C = np.asarray(C, f32); n = len(C); s.T = np.gradient(s.C, axis=0) if not close else np.roll(s.C, -1, 0) - np.roll(s.C, 1, 0); s.T /= np.linalg.norm(s.T, axis=-1, keepdims=True); s.r = np.broadcast_to(np.interp(np.linspace(0, 1, n), np.linspace(0, 1, len(r)), r) if np.ndim(r) else r, (n,)).astype(f32); s.x = np.linspace(0, 1, n, endpoint=not close).astype(f32); s.K = cKDTree(s.C); s.o = (lobes, turns, deep); up = V(0.05, 1, 0.1); s.A = np.cross(s.T, up); s.A /= np.maximum(np.linalg.norm(s.A, axis=-1, keepdims=True), 1e-5); s.B = np.cross(s.T, s.A)
    def ang(s, P): d, i = s.K.query(P.reshape(-1, 3), workers=2); q = P.reshape(-1, 3) - s.C[i]; return d, i, np.arctan2(np.sum(q * s.B[i], -1), np.sum(q * s.A[i], -1))
    def __call__(s, P): d, i, a = s.ang(P); l, t, k = s.o; g = np.abs(np.cos(l * 0.5 * (a + s.x[i] * t * 2 * np.pi))) ** 0.7; return (d - s.r[i] * (1 - k + k * 1.25 * g)).reshape(P.shape[:-1]).astype(f32)
def near(P, d, band, fn, far=0.0):
    """fold and seam work, only where there is a surface to put it on"""
    m = np.abs(d) < band; o = np.full(d.shape, far, f32)
    if m.any(): o[m] = fn(P[m][None])[0]
    return o
def ridge(p): return np.abs(np.sin(p)) ** 0.75 * 2 - 1.15
def march(fn, lo, hi, h, blur=0.6, c=4):
    """marching cubes that only looks closely where the surface is; gives points, faces, normals and how open each point lies"""
    lo, hi = np.array(lo, f32), np.array(hi, f32); n = np.ceil((hi - lo) / h / c).astype(int) * c + 1; G = np.stack(np.meshgrid(*[np.arange(0, k, c) for k in n], indexing='ij'), -1).astype(f32) * h + lo; D = fn(G).astype(f32); d = ndi.zoom(D, [k / s for k, s in zip(n, D.shape)], order=1, mode='nearest')
    ix = np.argwhere(np.abs(d) < h * c * 1.4)
    for a in range(0, len(ix), 700000): q = ix[a:a + 700000]; d[q[:, 0], q[:, 1], q[:, 2]] = fn((q.astype(f32) * h + lo)[None])[0]
    if blur: d = ndi.gaussian_filter(d, blur)
    v, f, _, _ = measure.marching_cubes(d, 0.0); at = lambda a, q: ndi.map_coordinates(a, ((q - lo) / h).T, order=1, mode='nearest'); v = v * h + lo; g = np.stack([at(x, v) for x in np.gradient(d, h)], -1); nn = g / np.maximum(np.linalg.norm(g, axis=-1, keepdims=True), 1e-6); o = sum(np.clip(1 - at(d, v + nn * s) / s, 0, 1) for s in (0.008, 0.020, 0.045, 0.09)) / 4; return v.astype(f32), f.astype(np.int32), nn.astype(f32), np.clip(1 - 0.9 * o, 0, 1).astype(f32)

# ---------------------------------------------------------------- what every one of them needs
def occluded(v, n, solids):
    """how much sky a point sees past everything he wears"""
    o = 0
    for s in (0.007, 0.018, 0.045, 0.10): q = (v + n * s)[None]; o = o + np.clip(1 - np.min([f(q)[0] for f in solids], 0) / s, 0, 1)
    return np.clip(1 - 0.92 * o / 4, 0, 1).astype(f32)
def keep(d, g):
    """the part of a mesh whose points are wanted"""
    ok = g[d['f']].any(1); used = np.unique(d['f'][ok]); ix = np.full(len(g), -1); ix[used] = np.arange(len(used)); return {k: (ix[a[ok]].astype(np.int32) if k == 'f' else a[used]) for k, a in d.items()}
def merge(L): n = np.cumsum([0] + [len(d['v']) for d in L]); return {k: np.concatenate([d[k] + (n[i] if k == 'f' else 0) for i, d in enumerate(L)]) for k in L[0]}
class Arm:
    """shoulder, elbow, wrist; how much of a point goes with each of them"""
    def __init__(s, sh, el, wr, side, hand=None): s.sh, s.el, s.wr = V(*sh), V(*el), V(*wr); u = lambda a: a / np.linalg.norm(a); s.u1, s.u2 = u(s.el - s.sh), u(s.wr - s.el); s.nb = u(s.u1 + s.u2); s.nw = s.u2 if hand is None else u(s.u2 + u(V(*hand))); s.side = side; s.l1, s.l2 = np.linalg.norm(s.el - s.sh), np.linalg.norm(s.wr - s.el)
    def t(s, P): return (P - s.sh) @ s.u1, np.minimum((P - s.el) @ s.u2, 3 * ((P - s.el) @ s.nb))
    def rig(s, v, a=0.05, b=0.05, c=0.04): w3 = sm((v - s.wr) @ s.nw, -c, c * 0.5); w2 = np.maximum(sm((v - s.el) @ s.nb, -b, b), w3); w1 = np.maximum(sm((v - s.sh) @ s.u1, -a * 0.4, a), w2); return np.stack([w1, w2, w3, np.full(len(v), 1.0 if s.side > 0 else 0.0)], -1).astype(f32)
def lids(E, R, D, up, lo, shut, th, root=1.75):
    """two lids over one eye: each a slice of a shell that slides on the ball. up, lo, shut: the angle of the rim, corner to corner (x from -1 to 1)"""
    E, D = V(*E), V(*D); D = D / np.linalg.norm(D); X = np.cross(V(0, 1, 0), D); X /= np.linalg.norm(X); U = np.cross(D, X); nx, L = 41, []; ph = np.linspace(-1.42, 1.42, nx); x = ph / 1.42
    at = lambda th_, r: (np.cos(ph)[:, None] * (np.cos(th_)[:, None] * D + np.sin(th_)[:, None] * U) + np.sin(ph)[:, None] * X) * np.reshape(r, (-1, 1))
    for sg, open_ in ((1, up(x)), (-1, lo(x))):
        rows = [(0.02, R + 0.0006, 1.0), (0.0, R + th * 0.45, 1.0), (0.03, R + th * 0.86, 1.0), (0.09, R + th, 0.98)] + [(a, R + th * (1 + 0.10 * a), 1 - a / root) for a in np.linspace(0.22, root, 9)]; V0 = [], []
        for a, r, k in rows:
            for j, rim in enumerate((open_, shut(x) - 0.03 * (sg > 0))): V0[j].append(E + at(rim + sg * a if j == 0 else (rim + sg * a) * k + (open_ + sg * a) * (1 - k), np.full(nx, r)))
        v, w = np.concatenate(V0[0]), np.concatenate(V0[1]); m = len(rows); q = np.array([(i * nx + j, i * nx + j + 1, (i + 1) * nx + j + 1, (i + 1) * nx + j) for i in range(m - 1) for j in range(nx - 1)]); q = q if sg < 0 else q[:, ::-1]; n = v - E; n /= np.linalg.norm(n, axis=-1, keepdims=True); rr = np.repeat([r_[0] for r_ in rows], nx)
        L.append(dict(v=v.astype(f32), f=np.concatenate([q[:, [0, 1, 2]], q[:, [0, 2, 3]]]).astype(np.int32), n=n.astype(f32), shut=w.astype(f32), lid=np.stack([np.full(len(v), 1.0 if sg > 0 else 0.0), np.exp(-(rr / 0.10) ** 2), np.tile(np.abs(x), m), np.full(len(v), 1.0 if E[0] > 0 else 0.0)], -1).astype(f32)))
    return merge(L)
def both_eyes(E, R, D, *a, **k): l = lids(E, R, D, *a, **k); r = {q: w.copy() for q, w in l.items()}; [r[q].__setitem__((slice(None), 0), -r[q][:, 0]) for q in ('v', 'n', 'shut')]; r['f'] = r['f'][:, ::-1]; r['lid'][:, 3] = 0; return merge([l, r])
def away(v, n, frm, down, wild=0.22):
    """hair is combed away from the nose, then down"""
    f = v - V(*frm); f = f / np.linalg.norm(f, axis=-1, keepdims=True); d = f + V(0, -1, 0) * down[:, None] + wild * np.stack([noise(v, 7, i) for i in range(3)], -1); d = d - n * np.sum(d * n, -1, keepdims=True); return (d / np.maximum(np.linalg.norm(d, axis=-1, keepdims=True), 1e-5)).astype(f32)
def hairs(v, n, W, sh, L, d, rig, ao): return dict(c=np.c_[W[:, 1:6], np.clip(sh, 0.3, 1.7)].astype(f32), fur=L.astype(f32), comb=d, rig=np.clip(rig, 0, 1).astype(f32), ao=ao)
def dress(K, layers, h, lo, hi, limbs, body, rig=None):
    """every layer of cloth on its own, so that an edge is an edge; what lies under another one is thrown away, except behind sleeves: those move"""
    out, isl = [], []; fs = [l[1] for l in layers]; loose = sum(K.SLEEVE, ()); still = [f for i, f in enumerate(fs) if i not in loose]
    for i, (idn, f, edge, *box) in enumerate(layers):
        v, fc, n, _ = march(f, *(box[0] if box else (lo, hi, h)), 0.55); D = np.min([g(v[None])[0] for j, g in enumerate(fs) if j != i and i not in loose and j not in loose] + [np.full(len(v), 9.0)], 0); d = dict(v=v, f=fc, n=n, d=D, k=np.full(len(v), idn, f32)); d = keep(d, D > -0.004); d.pop('d'); v, n = d['v'], d['n']; isl.append(np.full(len(v), i))
        d['ao'] = sky(v, n, [f] + ([g for g in fs if g is not f] if i in loose else still) + ([] if i in loose else body), limbs + [fs[j] for j in loose]); d['edge'] = np.clip(edge(v) if edge else np.full(len(v), 1.0), 0, 1).astype(f32); d['rig'] = (rig(v, i) if rig else np.zeros((len(v), 4))).astype(f32); out.append(d); print('  layer', idn, len(d['f']), flush=True)
    K.isl = np.concatenate(isl); return merge(out)
def sky(v, n, still, moving): a = occluded(v, n, still); return (0.62 * a + 0.38 * occluded(v, n, still + moving)).astype(f32)       # what moves away takes most of its shade with it
def save(who, name, d): os.makedirs(OUT, exist_ok=True); np.savez(f'{OUT}{who}_{name}.npz', **d); print(f"{who} {name}: {len(d['v'])} points, {len(d['f'])} triangles", flush=True)

class Folk:
    """how any of them is cast; the classes below only say what they look like"""
    def whole(s, v): f = s.OPEN; s.OPEN = 1e-4; d = s.head(v[None])[0]; s.OPEN = f; return d                                                     # the head, had it kept its mouth shut
    def corner(s, x): return 1 - sm(np.abs(x), s.MW * 0.55, s.MW)
    def gap(s, x, z): return s.OPEN * s.corner(x) ** 0.7 * np.clip(z - s.HINGE[1], 0, 0.22)
    def edges(s, v): x, y, z = np.abs(v[:, 0]), v[:, 1], v[:, 2]; hi, lo = s.lip(v[:, 0]), s.lip(v[:, 0]) - s.gap(x, z); return x, y, z, np.minimum(np.abs(y - hi), np.abs(y - lo)), hi, lo
    def jaw(s, v, y0, y1): x, y, z, _, hi, _ = s.edges(v); q = x / (1 + 12 * np.clip(hi - y, 0, 1)); return (y < hi - 0.001) * s.corner(q) ** 0.7 * sm(z, s.HINGE[1] + 0.015, s.HINGE[1] + 0.080) * sm(y, y0, y1)
    def mouth(s, W, v, lipc=0.8):
        """the dark line of the lips, and what is wet behind them"""
        x, y, z, t, hi, lo = s.edges(v); m = (x < s.MW + 0.002) * sm(z, s.HINGE[1] + 0.02, s.HINGE[1] + 0.05); W = tint(W, 'DARK', (1 - sm(t, 0.0015, 0.0050)) * m * lipc); wet = m * (y < hi + 0.010) * (y > lo - 0.030) * sm(s.whole(v), -0.006, -0.012); return tint(W, 'PINK', wet), wet
    def bald(s, v, L): x, y, z, t, hi, lo = s.edges(v); t = np.where((y < hi) & (y > lo), 0, t); return L * np.where((x < s.MW) & (z > s.HINGE[1] + 0.02), sm(t, 0.001, 0.014), 1)
    def clothrig(s, v, i):
        """sleeves go with the arms, the shoulder a little, the rest not at all"""
        o = np.zeros((len(v), 4), f32); o[:, 2] = sm(v[:, 1], *s.HEADY)
        for A, own in ((s.AR, s.SLEEVE[0]), (s.AL, s.SLEEVE[1])):
            r = A.rig(v, 0.10, 0.09); near_ = np.exp(-(np.linalg.norm(v - A.sh, axis=-1) / (0.45 * A.l1)) ** 2)
            if i in own: o[:, 0], o[:, 1], o[:, 3] = r[:, 0], r[:, 1], r[:, 3]
            elif i == 0: m = v[:, 0] * A.side > 0; o[m, 0], o[m, 3] = (0.5 * near_ * r[:, 0])[m], r[m, 3]
        return o
    def woven(s, v, R, r):
        """thread directions: round and down the body, round and along a sleeve"""
        w = np.stack([np.arctan2(v[:, 0], v[:, 2]) * R, v[:, 1]], -1)
        for i, A in ((1, s.AR), (2, s.AL)):                      # the same threads before and after the elbow: the frame is carried round the bend; its seam lies underneath
            m = s.isl == i; p = v[m]; on = (p - A.el) @ A.nb > 0; e1 = np.cross(A.u1, V(0, 0, 1)) * A.side; e1 = e1 - A.u1 * (e1 @ A.u1); e1 /= np.linalg.norm(e1); k = np.cross(A.u1, A.u2); c = A.u1 @ A.u2; f1 = e1 * c + np.cross(k, e1) + k * (k @ e1) / (1 + c); u = np.where(on[:, None], A.u2, A.u1); x = np.where(on[:, None], f1, e1); y = np.cross(u, x); q = p - A.el; l = np.sum(q * u, -1); w[m] = np.stack([np.arctan2(np.sum(q * y, -1), np.sum(q * x, -1)) * r, A.l1 + l], -1)
        return w
    claws, sleeve, SLEEVE = None, None, ((), ())
    def make(s, on):
        arms = s.arms(); fns = [f for _, f in arms]
        if on('head'):
            v, f, n, _ = march(s.head, *s.BOX); c = s.wear(v[None])[0]; d = keep(dict(v=v, f=f, n=n, c=c), c > -0.012); v, n, c = d['v'], d['n'], d.pop('c'); W, sh, wet = s.coat(v, n); L = s.fur(v, n, wet, c); d.update(hairs(v, n, W, sh, L, s.combed(v, n), s.rig(v), occluded(v, n, [s.head, s.wear] + s.on_head())), wet=wet.astype(f32)); save(s.NAME, 'head', d)
        if on('arms'):
            o = []
            for A, fn in arms:
                m = s.REACH; v, f, n, _ = march(fn, np.minimum.reduce([A.sh, A.el, A.wr]) - m, np.maximum.reduce([A.sh, A.el, A.wr]) + m, s.AH, 0.5); a, b = A.t(v); c = s.sleeve(v[None], A)[0] if s.sleeve else np.where((a < 0.10) & (b < 0), s.wear(v[None])[0], 9.0); d = keep(dict(v=v, f=f, n=n, c=c), c > -0.018); v, n, c = d['v'], d['n'], d.pop('c'); a, b = A.t(v); W, sh, L = s.armcoat(v, n, A, b); L = L * sm(c, -0.006, 0.010); u = np.where((b > -0.02)[:, None], A.u2, A.u1); q = u + V(0, -0.5, 0) + 0.25 * np.stack([noise(v, 7, i) for i in range(3)], -1); q -= n * np.sum(q * n, -1, keepdims=True); q /= np.maximum(np.linalg.norm(q, axis=-1, keepdims=True), 1e-5)
                d.update(hairs(v, n, W, sh, L, q.astype(f32), A.rig(v), sky(v, n, [fn], fns + [s.wear])), wet=np.zeros(len(v), f32)); o.append(d)
                if s.claws: v, f, n, _ = march(lambda P: s.claws(P, A), A.wr - 0.17, A.wr + 0.17, 0.0024, 0.5); d = dict(v=v, f=f, n=n); d.update(hairs(v, n, tint(start(len(v), 'DARK'), 'MASK', 0.4 * sm(noise(v, 40), 0, 1)), 1 + 0 * v[:, 0], 0 * v[:, 0], n, A.rig(v), occluded(v, n, fns + [s.wear])), wet=np.zeros(len(v), f32)); o.append(d)
            save(s.NAME, 'arms', merge(o))
        if on('cloth'): lo, hi, h = s.CBOX; d = dress(s, s.layers(), h, lo, hi, fns, [s.head], s.clothrig); w, dust = s.threads(d['v'], d['k']); d['wev'] = w.astype(f32); d['dust'] = np.clip(dust, 0, 1).astype(f32); save(s.NAME, 'cloth', d)
        if on('face'):
            save(s.NAME, 'lids', s.lid()); o = []
            for k, fn, lo, hi, h, j in s.bits(): v, f, n, _ = march(fn, lo, hi, h, 0.6); o.append(dict(v=v, f=f, n=n, k=np.full(len(v), k, f32), rig=np.tile(np.array([1, j, 0, 0], f32), (len(v), 1))))
            save(s.NAME, 'bits', merge(o))
        J, (r, l) = s.joints(), arms; pair = [l[0], r[0]]; return dict(dict(hand=[(1, 0, 0), (0, 0, -1)]), **J, hinge=(0, *s.HINGE), open=s.OPEN, eye=s.EYE, er=s.ER, sh=[A.sh.tolist() for A in pair], el=[A.el.tolist() for A in pair], wr=[A.wr.tolist() for A in pair])

# ================================================================ Usu, the rabbit: one square of old muscle, two ears and a temper
class Rabbit(Folk):
    NAME, REACH, AH = 'rabbit', 0.17, 0.0040; EYE, ER = (0.0960, 0.8700, 0.1220), 0.0410; HINGE = (0.792, 0.030); OPEN = 0.13; MW = 0.056
    # ---- the mouth: clamped shut, corners down, the lower lip pushed out
    def lip(s, x): a = np.abs(x); return 0.7760 - 0.0060 * np.exp(-((a - 0.020) / 0.012) ** 2) - 0.0190 * sm(a, 0.020, 0.056)
    def __init__(s):
        s.t1 = Strip(spline([(0.070, 0.322, 0.240), (0.052, 0.285, 0.262), (0.045, 0.235, 0.262), (0.040, 0.195, 0.258)], 80), (1, 0.15, 0.1), [0.012, 0.022, 0.026, 0.028], 0.0065, 0.15); s.t2 = Strip(spline([(0.070, 0.322, 0.240), (0.100, 0.290, 0.258), (0.118, 0.250, 0.250), (0.126, 0.215, 0.244)], 80), (1, 0.4, -0.2), [0.012, 0.022, 0.026, 0.028], 0.0065, -0.15)
        s.R_ = Rope(s.band(), 0.0225, 2, 6, 0.30, True); s.k1 = Strip(spline([(0.066, 0.962, 0.158), (0.090, 1.000, 0.172), (0.112, 1.040, 0.166)], 60), (1, -0.4, 0.2), [0.012, 0.020, 0.026, 0.024], 0.0070, 0.3); s.k2 = Strip(spline([(0.054, 0.962, 0.160), (0.040, 1.004, 0.178), (0.012, 1.040, 0.180)], 60), (1, 0.5, 0.1), [0.012, 0.020, 0.025, 0.022], 0.0070, -0.3)
        s.earL = s.ear([(0.075, 0.930, -0.020), (0.092, 1.030, -0.045), (0.122, 1.130, -0.085), (0.152, 1.230, -0.125), (0.172, 1.320, -0.150)], [(-0.80, -0.10, -0.50)] * 200)
        s.earR = s.ear([(-0.075, 0.930, -0.020), (-0.100, 1.030, -0.040), (-0.135, 1.105, -0.050), (-0.190, 1.145, -0.040), (-0.245, 1.120, -0.010), (-0.275, 1.050, 0.015), (-0.290, 0.960, 0.025), (-0.296, 0.880, 0.025)], np.stack([np.interp(np.linspace(0, 1, 200), [0, 0.32, 0.50, 0.72, 1], q) for q in ((-0.82, -0.62, -0.05, 0.92, 0.95), (-0.17, -0.45, -1.0, -0.2, 0), (0.50, 0.40, 0.25, 0.25, 0.30))], -1))
    def ear(s, pts, across): return Strip(spline(pts, 200, 0.075), across, [0.034, 0.040, 0.050, 0.058, 0.060, 0.055, 0.042, 0.018], [0.030, 0.022, 0.0140, 0.011, 0.010, 0.0095, 0.009, 0.006], [0.50, 0.50, 0.42, 0.34, 0.28, 0.22, 0.2, 0.1])
    def skull(s, P): return su(ell(P, (0, 0.868, 0.000), (0.172, 0.118, 0.142)), ell(P, (0, 0.800, 0.020), (0.195, 0.095, 0.138)), 0.06)
    def head(s, P):
        X = mir(P); q = X[..., 0]; y, z = P[..., 1], P[..., 2]; d = s.skull(P)
        d = su(d, rell(X, (0.128, 0.768, 0.070), (0.082, 0.078, 0.088), rot(-0.25, 'z')), 0.030)                                                 # jowls, like two rice cakes
        d = su(d, ell(P, (0, 0.830, 0.142), (0.066, 0.050, 0.066)), 0.045); d = su(d, cone(P, (0, 0.900, 0.110), (0, 0.845, 0.188), 0.048, 0.026), 0.035)         # bridge of the nose
        pad = su(ell(X, (0.028, 0.796, 0.186), (0.036, 0.031, 0.034)), ell(X, (0.056, 0.788, 0.156), (0.038, 0.034, 0.044)), 0.022); pad = both(pad, s.lip(q) - y, 0.010); d = su(d, pad, 0.016)
        chin = su(ell(P, (0, 0.744, 0.168), (0.045, 0.025, 0.042)), ell(P, (0, 0.730, 0.115), (0.090, 0.036, 0.080)), 0.03); d = su(d, both(chin, y - s.lip(q) + s.gap(q, z), 0.008), 0.022)
        d = ss(d, cone(P, (0, 0.826, 0.240), (0, 0.776, 0.226), 0.0022, 0.0034), 0.008)
        d = su(d, limb(X, [(0.034, 0.918, 0.146), (0.092, 0.938, 0.132), (0.158, 0.915, 0.070)], [0.018, 0.025, 0.016]), 0.026)                                       # brow: a shelf with thatch on it
        e = V(*s.EYE); d = ss(d, np.linalg.norm(X - e, axis=-1) - s.ER - 0.0035, 0.007); d = su(d, limb(X, [(0.052, 0.836, 0.160), (0.098, 0.814, 0.150), (0.146, 0.828, 0.100)], [0.008, 0.014, 0.010]), 0.016)     # a bag under each eye
        slot = np.maximum(np.maximum(np.abs(y - s.lip(q) + s.gap(q, z) * 0.5) - s.gap(q, z) * 0.5, 0.060 - z), q - s.MW); d = ss(d, slot, 0.004); d = ss(d, ell(P, (0, 0.764, 0.115), (0.040, 0.016, 0.065)), 0.008)
        d = su(d, ell(P, (0, 0.660, 0.020), (0.150, 0.110, 0.120)), 0.05)                                                                       # no neck to speak of
        for r in (s.earL, s.earR): d = su(d, r(P), 0.022)
        return d

    # ---- the block under his chin, and what he wears
    AR, AL = Arm((-0.250, 0.560, 0.005), (-0.318, 0.420, 0.125), (0.055, 0.488, 0.262), -1), Arm((0.250, 0.560, 0.005), (0.318, 0.402, 0.125), (-0.050, 0.420, 0.228), 1)
    def torso(s, P):
        d = rbox(P, (0, 0.400, -0.005), (0.228, 0.225, 0.140), 0.10); d = su(d, ell(P, (0, 0.350, 0.030), (0.212, 0.160, 0.160)), 0.06); return su(d, ell(mir(P), (0.205, 0.570, -0.005), (0.092, 0.072, 0.092)), 0.05)
    def vee(s, P): x, y, z = P[..., 0], P[..., 1], P[..., 2]; v = np.maximum(np.abs(x) - 0.010 - 0.62 * np.clip(y - 0.470, 0, 1), -z); r = (np.hypot(x / 0.150, (z - 0.005) / 0.125) - 1) * 0.125; return su(v, np.maximum(r, 0.60 - y), 0.03)
    def coat_(s, P):
        x, y, z = np.abs(P[..., 0]), P[..., 1], P[..., 2]; b = s.torso(P)
        def folds(q): a = np.arctan2(q[..., 0], q[..., 2]); w = noise(q, 4); return 0.0035 * ridge(9 * a + w * 1.2 + 6 * q[..., 1]) * sm(q[..., 1], 0.54, 0.40) + 0.0042 * ridge(46 * (q[..., 1] + 0.7 * np.abs(q[..., 0])) + w * 1.5) * sm(np.abs(q[..., 0]), 0.13, 0.20) * sm(q[..., 1], 0.38, 0.48) + 0.0012 * noise(q, 16, 1)
        return b - 0.016 - near(P, b, 0.05, folds)
    def jacket(s, P): X = mir(P); o = s.coat_(P); d = np.maximum(o, -np.maximum(s.vee(P), -(o + 0.030))); d = both(d, (X - V(0.262, 0.560, 0)) @ V(0.96, 0.28, 0), 0.006); return both(d, 0.215 - P[..., 1], 0.02)
    def collar(s, P): o = s.coat_(P); e = np.abs(s.vee(P) - 0.012) - 0.0185; return both(both(e, np.maximum(o - 0.010, -(o + 0.02)), 0.007), 0.545 - P[..., 1], 0.006)
    def piping(s, P): X = mir(P); o = s.coat_(P); c = (X - V(0.260, 0.560, 0)) @ V(0.96, 0.28, 0); return su(np.hypot(o + 0.001, c) - 0.0072, 9 + 0 * o, 0.001)
    def bibw(s, y): return 0.118 + 0.05 * sm(y, 0.53, 0.36) + 0.4 * sm(y, 0.375, 0.330)
    def apron(s, P):
        x, y, z = P[..., 0], P[..., 1], P[..., 2]; o = np.minimum(s.coat_(P), s.collar(P) + 0.004) - 0.0065; o = o - near(P, o, 0.04, lambda q: 0.0045 * ridge(11 * np.arctan2(q[..., 0], q[..., 2]) + noise(q, 5) * 1.3) * sm(q[..., 1], 0.37, 0.27) + 0.0030 * ridge(40 * (q[..., 1] - 1.4 * q[..., 0] ** 2) + noise(q, 4)) * sm(np.abs(q[..., 1] - 0.45), 0.10, 0.05) + 0.001 * noise(q, 18, 1))
        d = np.maximum(o, -(o + 0.012)); d = both(d, np.abs(x) - s.bibw(y), 0.006); d = both(d, np.maximum(y - 0.575 - 0.10 * x * x, -0.02 - z), 0.006); return both(d, 0.222 - y, 0.006)
    def strap(s, P): X = mir(P); x, y, z = X[..., 0], X[..., 1], X[..., 2]; o = np.minimum(s.coat_(P), s.collar(P) + 0.003) - 0.006; c = np.abs(x - 0.108 - 0.05 * sm(y, 0.60, 0.66) * sm(z, 0.09, 0)) - 0.0165; return both(both(np.maximum(o - 0.004, -(o + 0.010)), c, 0.005), 0.545 - y, 0.004)
    def belt(s, P):
        x, y, z = P[..., 0], P[..., 1], P[..., 2]; o = s.coat_(P) - 0.012; yc = 0.322 + 0.010 * np.sin(3 * np.arctan2(x, z)); d = np.maximum(np.abs(y - yc) - 0.027, o - 0.010 * np.sqrt(np.clip(1 - ((y - yc) / 0.030) ** 2, 0, 1)) - near(P, o, 0.04, lambda q: 0.0026 * ridge((q[..., 1] - 0.322) * 130 + noise(q, 7) * 0.9 + 2 * np.arctan2(q[..., 0], q[..., 2])))); d = np.maximum(d, -(o + 0.02))
        c = (0.070, 0.322, 0.236); k = rell(P, c, (0.034, 0.026, 0.022), rot(0.35, 'z')); return su(su(d, k, 0.008), np.minimum(s.t1(P), s.t2(P)), 0.006)
    def arm(s, P, A, f):
        m = A.el + A.u2 * 0.10; d = limb(P, [A.sh, A.el, m, A.wr], [0.080, 0.070, 0.074, 0.050], 0.03); side = -A.side; w = A.wr + A.u2 * 0.045
        d = su(d, ell(P, w + V(0, 0, 0), (0.060, 0.047, 0.036)), 0.03); back = V(0, 0, -1)
        for i, dy in enumerate((0.034, 0.012, -0.011, -0.033)): l = (0.92, 1.0, 1.0, 0.88)[i]; a = w + V(side * 0.030, dy * 0.8, 0.006); b = a + V(side * 0.042 * l, dy * 0.25, -0.004); c = b + V(side * 0.024 * l, 0.0, -0.030 * l * f); d = su(d, limb(P, [a, b, c], [0.0185, 0.0180, 0.0150], 0.008), 0.0065)
        return su(d, limb(P, [w + V(-side * 0.012, 0.030, 0.012), w + V(side * 0.014, 0.052, 0.014), w + V(side * 0.036, 0.060, 0.004)], [0.019, 0.0175, 0.014], 0.008), 0.010) + 0.0015 * noise(P, 9)
    def band(s):
        """where the headband runs: round the skull, over the brows, under the ears"""
        a = np.linspace(0, 2 * np.pi, 160, endpoint=False); y = 0.953 + 0.006 * np.cos(a); D = np.stack([np.sin(a), 0 * a, np.cos(a)], -1).astype(f32); c = np.stack([0 * a, y, 0 * a - 0.01], -1).astype(f32); r = np.full(len(a), 0.28, f32)
        for _ in range(60): p = c + D * r[:, None]; r = r - np.minimum(s.skull(p[None])[0], 0.05) * 0.8
        return c + D * (ndi.gaussian_filter1d(r, 4, mode='wrap') + 0.015)[:, None]
    def knot(s, P): k = rell(P, (0.060, 0.964, 0.166), (0.026, 0.022, 0.019), rot(0.5, 'z')); return su(k, np.minimum(s.k1(P), s.k2(P)), 0.008) - near(P, k, 0.03, lambda q: 0.0022 * ridge(q[..., 0] * 190 + q[..., 1] * 90))
    # ---- markings, coat, rig
    def coat(s, v, n):
        x, y, z = np.abs(v[:, 0]), v[:, 1], v[:, 2]; m = mir(v); wob = noise(m, 11) * 0.05 + noise(m, 30, 1) * 0.03; W = start(len(v), 'BASE'); sh = 1 + 0.06 * noise(v, 7, 2) + 0.04 * noise(v, 34, 1); front = sm(z, 0.0, 0.08); te = s.on_ear(v)
        W = tint(W, 'UNDER', 0.22 * sm(-n[:, 1], 0.1, 0.8)); W = tint(W, 'UNDER', 0.5 * sm(-z, 0.0, 0.15) * (te < 0)); W = tint(W, 'CREAM', (1 - sm(blob(x, y, (0, 0.795), (0.085, 0.060)) + wob, 0.7, 1.15)) * front); W = tint(W, 'CREAM', 0.8 * (1 - sm(blob(x, y, (0.140, 0.765), (0.075, 0.060)) + wob, 0.6, 1.15)) * front)
        W = tint(W, 'MASK', 0.50 * (1 - sm(blob(x, y, (0.100, 0.868), (0.066, 0.058)) + wob, 0.72, 1.12)) * front); W = tint(W, 'MASK', 0.95 * sm(s.browk(v), 0.45, 0.75)); W = tint(W, 'MASK', 0.28 * (1 - sm(np.maximum(x / 0.026, np.abs(y - 0.885) / 0.045) + wob, 0.6, 1.1)) * front)
        W = tint(W, 'PINK', 0.30 * np.exp(-((x - 0.150) / 0.040) ** 2 - ((y - 0.808) / 0.026) ** 2) * front)
        for r, side in ((s.earL, 1), (s.earR, -1)): t, u, h, _ = r.at(v); on = (te > 0) * (v[:, 0] * side > 0); w = np.interp(t, r.x, r.w); face = sm(np.sum(n * r.N[np.clip((t * 199).astype(int), 0, 199)], -1) * s.hollow[side], 0.0, 0.4); inn = on * face * (1 - sm(np.abs(u) / w + wob, 0.45, 0.85)) * sm(t, 0.10, 0.25); W = tint(W, 'PINK', 0.80 * inn); W = tint(W, 'MASK', on * sm(t + 0.8 * wob, 0.80, 0.96) * 0.85); sh = sh * (1 - 0.25 * inn)
        _, _, _, t, _, _ = s.edges(v); W = tint(W, 'PINK', 0.75 * (1 - sm(t, 0.004, 0.011)) * (x < s.MW) * sm(z, 0.05, 0.08)); W, wet = s.mouth(W, v); W = tint(W, 'DARK', 0.55 * np.exp(-(x / 0.0040) ** 2) * sm(y, 0.774, 0.782) * (1 - sm(y, 0.824, 0.832)) * sm(z, 0.17, 0.19)); rim = 1 - sm(np.linalg.norm(m - V(*s.EYE), axis=-1), s.ER + 0.003, s.ER + 0.008); W = tint(W, 'PINK', 0.75 * rim * (1 - wet)); return W, sh, wet
    hollow = {1: 1, -1: 1}
    def on_ear(s, v): t = np.where(v[:, 0] > 0, s.earL.at(v)[0], s.earR.at(v)[0]); return np.where(np.minimum(s.earL(v[None])[0], s.earR(v[None])[0]) < 0.004, sm(t, 0.07, 0.22), -1) * 1.0
    def browk(s, v): d = limb(mir(v)[None], [(0.034, 0.922, 0.150), (0.092, 0.942, 0.134), (0.158, 0.918, 0.070)], [0.001] * 3)[0]; return np.exp(-(d / 0.034) ** 2)
    def fur(s, v, n, wet, cloth):
        x, y, z = np.abs(v[:, 0]), v[:, 1], v[:, 2]; m = mir(v); te = s.on_ear(v); L = 0.021 + 0.012 * np.exp(-((x - 0.17) / 0.07) ** 2 - ((y - 0.765) / 0.07) ** 2) + 0.024 * sm(y, 0.735, 0.690) + 0.016 * s.browk(v); L = L * (1 - 0.68 * (1 - sm(blob(x, y, (0, 0.805), (0.085, 0.070)), 0.7, 1.25)) * sm(z, 0.08, 0.16))
        L = L * sm(np.linalg.norm(m - V(0, 0.838, 0.212), axis=-1), 0.018, 0.045); L = L * (0.22 + 0.78 * sm(np.linalg.norm(m - V(*s.EYE), axis=-1), s.ER + 0.006, s.ER + 0.040)); L = np.where(te > 0, L * (1 - te) + te * 0.0105, L); L = L * sm(np.linalg.norm(m - V(*s.EYE), axis=-1), s.ER + 0.003, s.ER + 0.009)
        d, _ = s.R_.K.query(v); L = s.bald(v, L * (0.08 + 0.92 * sm(d, 0.024, 0.050)))
        return (L * (0.86 + 0.26 * np.clip(noise(m, 13, 2), -1, 1)) * sm(cloth, -0.004, 0.006) * (1 - sm(wet, 0.02, 0.2))).astype(f32)
    def combed(s, v, n):
        te = np.clip(s.on_ear(v), 0, 1)[:, None]; d = away(v, n, (0, 0.850, 0.260), 0.9 * sm(v[:, 1], 0.80, 0.70)); b = s.browk(v)[:, None]; d = d * (1 - b) + b * np.stack([np.sign(v[:, 0]) * 0.75, 0.50 + 0 * v[:, 0], 0.35 + 0 * v[:, 0]], -1)
        for r, side in ((s.earL, 1), (s.earR, -1)): _, i = r.K.query(v); on = te * (v[:, :1] * side > 0); d = d * (1 - on) + r.T[i] * on
        d -= n * np.sum(d * n, -1, keepdims=True); return (d / np.maximum(np.linalg.norm(d, axis=-1, keepdims=True), 1e-5)).astype(f32)
    def rig(s, v):
        y = v[:, 1]; te = np.clip(s.on_ear(v), 0, 1); t = np.where(v[:, 0] > 0, s.earL.at(v)[0], s.earR.at(v)[0]); return np.stack([sm(y, 0.665, 0.755), s.jaw(v, 0.700, 0.742), te * sm(t, 0.08, 0.60), s.browk(v)], -1)
    def layers(s):
        e = lambda d, w=0.022: np.clip(d / w, 0, 1); q = lambda f: (lambda v: f(v[None])[0])
        return [(0, s.jacket, lambda v: e(0.262 - np.abs(v[:, 0]))), (1, s.collar, lambda v: e(0.0185 - np.abs(s.vee(v[None])[0] - 0.012))), (1, s.piping, None), (2, s.apron, lambda v: e(np.minimum(s.bibw(v[:, 1]) - np.abs(v[:, 0]), 0.575 - v[:, 1]))), (2, s.strap, lambda v: e(0.0165 - np.abs(np.abs(v[:, 0]) - 0.108 - 0.05 * sm(v[:, 1], 0.60, 0.66) * sm(v[:, 2], 0.09, 0)))), (3, s.belt, None), (4, s.R_, None), (4, s.knot, None)]
    def arms(s): return [(s.AR, lambda P: s.arm(P, s.AR, 1)), (s.AL, lambda P: s.arm(P, s.AL, 1))]
    def armcoat(s, v, n, A, b):
        W = tint(start(len(v), 'BASE'), 'UNDER', 0.35 * sm(-n[:, 1], 0.0, 0.8)); W = tint(W, 'CREAM', sm(b + 0.03 * noise(v, 14), A.l2 * 0.35, A.l2 * 0.7)); W = tint(W, 'UNDER', 0.30 * sm(b, A.l2 + 0.05, A.l2 + 0.11)); return W, 1 + 0.06 * noise(v, 7, 2), 0.030 * (1 - 0.70 * sm(b, A.l2 - 0.02, A.l2 + 0.05))
    def wear(s, P): return np.minimum.reduce([s.jacket(P), s.apron(P), s.collar(P)])
    def on_head(s): return [s.R_]
    BOX = (-0.36, 0.56, -0.24), (0.27, 1.40, 0.27), 0.0034; CBOX = (-0.34, 0.12, -0.24), (0.34, 1.06, 0.36), 0.0040
    def clothrig(s, v, i): return np.stack([0 * v[:, 0], 0 * v[:, 0], sm(v[:, 1], 0.86, 0.90), 0 * v[:, 0]], -1)
    def threads(s, v, k): return np.stack([np.arctan2(v[:, 0], v[:, 2]) * 0.22, v[:, 1]], -1), 0.9 * sm(noise(v, 9), 0.0, 0.9) * sm(v[:, 2], 0.05, 0.16)
    def lid(s): return both_eyes(s.EYE, s.ER, (0.42, 0.02, 1.0), lambda x: 0.22 - 0.16 * x - 0.26 * x * x, lambda x: -0.60 + 0.30 * x * x, lambda x: -0.40 - 0.06 * x + 0.16 * x * x, 0.0062)
    def bits(s):
        def nose(P): X = mir(P); d = su(ell(P, (0, 0.8420, 0.2110), (0.0215, 0.0125, 0.0150)), ell(P, (0, 0.8300, 0.2150), (0.0100, 0.0130, 0.0130)), 0.012); d = ss(d, limb(X, [(0.0070, 0.8330, 0.2300), (0.0165, 0.8400, 0.2220)], [0.0018, 0.0012]), 0.004); return ss(d, cone(P, (0, 0.8300, 0.2300), (0, 0.8150, 0.2280), 0.0008, 0.0014), 0.003)
        return [(0, nose, (-0.03, 0.80, 0.18), (0.03, 0.87, 0.24), 0.0012, 0), (1, lambda P: rbox(mir(P), (0.0088, 0.7640, 0.1960), (0.0082, 0.0190, 0.0045), 0.0042), (-0.03, 0.73, 0.17), (0.03, 0.80, 0.22), 0.0012, 0), (2, lambda P: ss(ell(P, (0, 0.7500, 0.135), (0.030, 0.0085, 0.055)), cone(P, (0, 0.760, 0.10), (0, 0.758, 0.18), 0.003, 0.001), 0.006), (-0.04, 0.73, 0.06), (0.04, 0.78, 0.21), 0.0020, 1)]
    def joints(s): return dict(neck=(0, 0.735, -0.020), ears=[(0.080, 0.965, -0.025), (-0.080, 0.965, -0.025)], eyeD=(0.42, 0.02, 1.0), hip=(0, 0.24, 0), chest=(0, 0.46, 0.05), wide=(0.30, 0.18, 0.24), cheek=(0.135, 0.775, 0.090))

# ================================================================ Kuma-san, the bear: a hill with a very small, very polite face on it
class Bear(Folk):
    NAME, REACH, AH = 'bear', 0.24, 0.0055; EYE, ER = (0.0660, 1.7120, 0.1700), 0.0185; HINGE = (1.648, 0.110); OPEN = 0.11; MW = 0.050; FACE = (0.30, 0.0, 1.0)
    AR, AL = Arm((-0.370, 1.255, 0.010), (-0.590, 1.000, 0.140), (-0.150, 1.050, 0.500), -1), Arm((0.370, 1.255, 0.010), (0.590, 1.005, 0.140), (0.150, 1.080, 0.510), 1)
    BOX = (-0.28, 1.14, -0.22), (0.28, 1.95, 0.40), 0.0040; CBOX = (-0.86, 0.50, -0.56), (0.86, 2.00, 0.68), 0.0070
    def lip(s, x): a = np.abs(x); return 1.6170 - 0.0095 * np.exp(-((a - 0.020) / 0.013) ** 2) + 0.0130 * sm(a, 0.022, 0.050)
    def skull(s, P): d = ell(P, (0, 1.695, 0.045), (0.158, 0.143, 0.150)); return su(d, ell(mir(P), (0.088, 1.650, 0.075), (0.098, 0.086, 0.095)), 0.05)
    def head(s, P):
        X = mir(P); q = X[..., 0]; y, z = P[..., 1], P[..., 2]; d = s.skull(P)
        d = su(d, ell(P, (0, 1.652, 0.195), (0.080, 0.060, 0.080)), 0.045); d = su(d, cone(P, (0, 1.735, 0.150), (0, 1.690, 0.245), 0.052, 0.034), 0.04)
        pad = su(ell(X, (0.026, 1.638, 0.246), (0.038, 0.030, 0.036)), ell(X, (0.052, 1.640, 0.205), (0.036, 0.032, 0.046)), 0.022); pad = both(pad, s.lip(q) - y, 0.010); d = su(d, pad, 0.018)
        chin = su(ell(P, (0, 1.592, 0.212), (0.042, 0.022, 0.044)), ell(P, (0, 1.585, 0.160), (0.075, 0.034, 0.070)), 0.03); d = su(d, both(chin, y - s.lip(q) + s.gap(q, z), 0.008), 0.022); d = ss(d, cone(P, (0, 1.664, 0.293), (0, 1.612, 0.280), 0.0022, 0.0034), 0.008)
        d = su(d, limb(X, [(0.030, 1.752, 0.178), (0.066, 1.750, 0.168), (0.108, 1.728, 0.130)], [0.013, 0.017, 0.012]), 0.03)
        e = V(*s.EYE); d = ss(d, ell(X, (0.068, 1.712, 0.200), (0.034, 0.030, 0.026)), 0.022); d = ss(d, np.linalg.norm(X - e, axis=-1) - s.ER - 0.0022, 0.005)
        slot = np.maximum(np.maximum(np.abs(y - s.lip(q) + s.gap(q, z) * 0.5) - s.gap(q, z) * 0.5, 0.125 - z), q - s.MW); d = ss(d, slot, 0.004); d = ss(d, ell(P, (0, 1.608, 0.185), (0.034, 0.014, 0.055)), 0.008)
        R = rot(-0.45, 'z') @ rot(0.25, 'y'); er = rell(X, (0.140, 1.822, 0.020), (0.052, 0.054, 0.026), R); er = ss(er, rell(X, (0.143, 1.824, 0.046), (0.034, 0.036, 0.020), R), 0.012); d = su(d, er, 0.028)
        d = su(d, cone(P, (0, 1.640, 0.020), (0, 1.420, -0.010), 0.145, 0.215), 0.07); return su(d, np.maximum(s.torso(P) + 0.004, 1.170 - y), 0.05)
    # ---- the hill
    def torso(s, P):
        X = mir(P); d = ell(P, (0, 0.960, 0.010), (0.500, 0.520, 0.410)); d = su(d, ell(P, (0, 1.250, -0.020), (0.350, 0.300, 0.290)), 0.18); return su(d, cone(X, (0.080, 1.470, -0.015), (0.370, 1.210, 0.0), 0.140, 0.150), 0.12)
    def __init__(s):
        s.H = V(0.004, 1.850, 0.020); s.HR = rot(0.10, 'x') @ rot(-0.07, 'z'); C = V(0, 1.640, 0.045)
        def onto(p, lift):
            D = V(*p) - C; D = D / np.linalg.norm(D); r = 0.30
            for _ in range(60): r -= min(s.head((C + D * r)[None, None])[0, 0], 0.05) * 0.8
            return C + D * (r + lift)
        s.cords = [Rope(spline([s.H + s.HR @ V(sg * 0.108, -0.016, 0.030)] + [onto((sg * x, y, z), 0.007) for x, y, z in ((0.150, 1.770, 0.075), (0.175, 1.700, 0.085), (0.165, 1.640, 0.100), (0.130, 1.590, 0.130), (0.075, 1.556, 0.170), (0.0, 1.543, 0.200))], 200, 0.035), 0.0062, 2, 26, 0.25) for sg in (1, -1)]; s.chin = onto((0, 1.543, 0.200), 0.020)
        c = s.chin; s.bow = [Rope(spline([c, c + V(sg * 0.030, 0.012, 0.018), c + V(sg * 0.050, -0.006, 0.020), c + V(sg * 0.030, -0.018, 0.018), c], 60, 0.04), 0.0050, 2, 9, 0.25) for sg in (1, -1)] + [Rope(spline([c, c + V(sg * 0.012, -0.030, 0.020), c + V(sg * 0.022, -0.075, 0.018)], 40), [0.0050, 0.0050, 0.0075], 2, 6, 0.25) for sg in (1, -1)]
    def cord(s, P): return np.minimum.reduce([r(P) for r in s.cords + s.bow] + [np.linalg.norm(P - s.chin - V(0, 0, 0.008), axis=-1) - 0.0105])
    def hat(s, P):
        """a small cone of rice straw, sewn round and round"""
        q = (P - s.H) @ s.HR; r = np.hypot(q[..., 0], q[..., 2]); y = q[..., 1]; R0 = 0.142; t = np.clip(r / R0, 0, 1); p = 0.086 * (1 - t) ** 0.88 - 0.010 * t ** 6; d = (y - p) * 0.80; d = d - near(P, d, 0.02, lambda w: 0.0016 * np.abs(np.sin(np.linalg.norm(((w - s.H) @ s.HR)[..., [0, 2]], axis=-1) * np.pi / 0.0125)) ** 0.6 + 0.0006 * noise(w, 60))
        d = np.maximum(np.maximum(d, -(d + 0.0065)), (r - R0 - 0.003 * noise(q, 30)) * 0.9); return su(su(d, np.hypot(r - R0, y + 0.010) - 0.0060, 0.003), ell(q, (0, 0.088, 0), (0.011, 0.012, 0.011)), 0.006)
    # ---- a man's jacket, folded left over right, and a sash that has given up holding him in
    def vee(s, P): x, y, z = P[..., 0], P[..., 1], P[..., 2]; v = np.maximum(np.abs(x) - 0.008 - 0.47 * np.clip(y - 1.200, 0, 1), -z); r = (np.hypot(x / 0.215, (z - 0.0) / 0.185) - 1) * 0.185; return su(v, np.maximum(r, 1.43 - y), 0.05)
    def body(s, P):
        b = s.torso(P)
        def folds(q): a = np.arctan2(q[..., 0], q[..., 2]); w = noise(q, 2.2); y = q[..., 1]; x = np.abs(q[..., 0]); return 0.0075 * ridge(10 * a + w * 1.3 + 2.2 * y) * (sm(y, 0.98, 1.05) * sm(y, 1.24, 1.10) + sm(y, 0.88, 0.80)) + 0.0080 * ridge(25 * (y + 0.9 * x) + w * 1.6) * sm(x, 0.16, 0.30) * sm(y, 1.10, 1.22) + 0.002 * noise(q, 9, 1)
        return b - 0.022 - near(P, b, 0.07, folds)
    def jacket(s, P): o = s.body(P); lap = 0.007 * sm(P[..., 0] + 0.02 + 0.10 * (P[..., 1] - 1.15), -0.005, 0.005) * (P[..., 2] > 0) * (P[..., 1] < 1.20); o = o - lap; d = np.maximum(o, -np.maximum(s.vee(P), -(o + 0.045))); return both(d, 0.600 - P[..., 1], 0.03)
    def collar(s, P): o = s.body(P); over = 0.006 * (P[..., 0] > 0); e = np.abs(s.vee(P) - 0.016) - 0.0300; return both(both(e, np.maximum(o - 0.014 - over, -(o + 0.02)), 0.010), 0.94 - P[..., 1], 0.01)
    def under(s, P): o = s.body(P); e = np.abs(s.vee(P) + 0.030) - 0.0200; return both(both(e, np.maximum(o - 0.002, -(o + 0.03)), 0.008), 1.10 - P[..., 1], 0.01)
    def sash(s, P):
        x, y, z = P[..., 0], P[..., 1], P[..., 2]; o = s.torso(P) - 0.034; yc = 0.905 - 0.020 * sm(z, 0.0, 0.40); h = y - yc
        return np.maximum(np.maximum(np.abs(h) - 0.070 - 0.005 * noise(P, 5), o - 0.012 * np.sqrt(np.clip(1 - (h / 0.074) ** 2, 0, 1)) - near(P, o, 0.06, lambda q: 0.0046 * ridge((q[..., 1] - 0.9) * 62 + 1.4 * noise(q, 3.5) + 1.3 * np.arctan2(q[..., 0], q[..., 2])))), -(o + 0.03))
    def sleeve(s, P, A):
        t1, t2 = A.t(P); m = A.el + A.u2 * (A.l2 * 0.66); o = cone(P, A.sh, A.el, 0.165, 0.150); o = su(o, cone(P, A.el, m, 0.150, 0.128), 0.09); bag = rell(P, A.el + A.u2 * 0.16 + V(0, -0.125, 0), (0.055, 0.125, 0.145), rot(-A.side * 0.88, 'y')); o = su(o, bag, 0.10); ph = P[..., 1] - (A.el[1] + t2 * A.u2[1])
        def folds(q):                                       # long ones from the shoulder to the elbow, short ones crushed in its crook
            a, b = A.t(q); w = noise(q, 2.6, 1); r = q - A.sh - a[..., None] * A.u1; ph = np.arctan2(r[..., 2], r[..., 0] * A.side); crook = sm(b, -0.02, 0.06) * (1 - sm(b, A.l2 * 0.30, A.l2 * 0.55)); return 0.0060 * ridge(3.6 * ph + 7 * a + w * 1.2) * sm(a, 0.04, 0.14) * (1 - 0.7 * sm(b, 0.0, 0.10)) + 0.0085 * ridge(30 * b + 8 * q[..., 1] + w * 1.5) * crook * sm(q[..., 2], 0.05, 0.25) + 0.0055 * ridge(26 * q[..., 0] + 12 * q[..., 2] + w * 1.4) * sm(A.el[1] + b * A.u2[1] - q[..., 1], 0.02, 0.12) * sm(b, 0.02, 0.10) + 0.0015 * noise(q, 12)
        o = o - near(P, o, 0.06, folds); d = np.where(t2 > 0.08, np.maximum(o, -(o + 0.017)), o); return both(d, t2 - A.l2 * 0.60 - 0.010 * np.sin(ph * 16), 0.008)
    def cuff(s, P, A): t1, t2 = A.t(P); o = cone(P, A.el, A.wr, 0.116, 0.088) - 0.004 * noise(P, 11); d = np.maximum(o, -(o + 0.013)); return both(both(d, t2 - A.l2 * 0.70, 0.006), 0.10 - t2, 0.006)
    def arms(s): return [(s.AR, lambda P: s.paw(P, s.AR)), (s.AL, lambda P: s.paw(P, s.AL))]
    def paw(s, P, A):
        sd = -A.side; top = A.side > 0; d = limb(P, [A.el + A.u2 * 0.08, A.wr], [0.088, 0.070], 0.02); c = A.wr + V(sd * 0.075, -0.010 if top else -0.022, 0.012); d = su(d, ell(P, c, (0.082, 0.064, 0.052)), 0.045)
        for i, dy in enumerate((0.042, 0.015, -0.013, -0.040)): l = (0.90, 1.0, 1.0, 0.86)[i]; a = c + V(sd * 0.050, dy * 0.92, 0.010); b = a + V(sd * 0.036 * l, dy * 0.20 - (0.006 if top else 0), 0.004); e = b + V(sd * 0.018 * l, -0.004, -0.020); d = su(d, limb(P, [a, b, e], [0.0245, 0.0240, 0.0190], 0.010), 0.0075)
        return su(d, limb(P, [c + V(-sd * 0.010, 0.046, 0.012), c + V(sd * 0.022, 0.070, 0.010), c + V(sd * 0.044, 0.072, -0.002)], [0.0240, 0.0220, 0.0175], 0.010), 0.014) + 0.002 * noise(P, 8)
    def claws(s, P, A):
        o = 9.0 + 0 * P[..., 0]; sd = -A.side; top = A.side > 0; c = A.wr + V(sd * 0.075, -0.010 if top else -0.022, 0.012)
        for i, dy in enumerate((0.042, 0.015, -0.013, -0.040)): l = (0.90, 1.0, 1.0, 0.86)[i]; b = c + V(sd * (0.050 + 0.036 * l + 0.012 * l), dy * 1.12 - (0.008 if top else 0), 0.020); o = np.minimum(o, limb(P, [b, b + V(sd * 0.012, -0.001, 0.004), b + V(sd * 0.026, -0.006, -0.004)], [0.0090, 0.0084, 0.0030], 0.004))
        return o
    def armcoat(s, v, n, A, b): W = tint(start(len(v), 'BASE'), 'MASK', 0.85 * sm(b + 0.02 * noise(v, 14), A.l2 * 0.72, A.l2 * 1.0)); W = tint(W, 'UNDER', 0.30 * sm(b, A.l2 + 0.07, A.l2 + 0.14)); return W, 1 + 0.08 * noise(v, 6, 2), 0.040 * (1 - 0.68 * sm(b, A.l2 - 0.05, A.l2 + 0.05)) * (0.10 + 0.90 * sm(b, A.l2 * 0.70 - 0.004, A.l2 * 0.70 + 0.045))   # pressed flat under the cuff
    def wear(s, P): return np.minimum(s.jacket(P), s.under(P))
    def on_head(s): return [s.hat, s.cord]
    # ---- markings, coat, rig
    def coat(s, v, n):
        x, y, z = np.abs(v[:, 0]), v[:, 1], v[:, 2]; m = mir(v); wob = noise(m, 11) * 0.05 + noise(m, 30, 1) * 0.03; W = start(len(v), 'BASE'); sh = 1 + 0.09 * noise(v, 6, 2) + 0.05 * noise(v, 30, 1); front = sm(z, 0.02, 0.10)
        W = tint(W, 'DARK', 0.45 * sm(-z, -0.02, 0.10)); W = tint(W, 'UNDER', 0.65 * (1 - sm(blob(x, y, (0.090, 1.640), (0.115, 0.085)) + wob, 0.6, 1.1)) * front); W = tint(W, 'UNDER', 0.55 * (1 - sm(blob(x, y, (0.062, 1.756), (0.050, 0.020), -0.1) + wob, 0.5, 1.2)) * front)
        W = tint(W, 'MASK', 0.36 * (1 - sm(blob(x, y, (0.070, 1.708), (0.042, 0.036)) + wob, 0.65, 1.15)) * front); W = tint(W, 'CREAM', 0.95 * (1 - sm(blob(x, y, (0, 1.640), (0.088, 0.068)) + wob, 0.78, 1.10)) * sm(z, 0.15, 0.20)); W = tint(W, 'BASE', 0.55 * (1 - sm(np.maximum(x / 0.024, np.abs(y - 1.715) / 0.05) + wob, 0.5, 1.1)) * front)
        W = tint(W, 'PINK', 0.22 * np.exp(-((x - 0.108) / 0.036) ** 2 - ((y - 1.655) / 0.024) ** 2) * front); ear = sm(y, 1.795, 1.815) * sm(x, 0.095, 0.112); inn = ear * sm(n[:, 2], 0.2, 0.6) * (1 - sm(blob(x, y, (0.143, 1.826), (0.036, 0.038)), 0.65, 1.0)); W = tint(W, 'MASK', ear * 0.5); W = tint(W, 'UNDER', inn * 0.9)
        W = tint(W, 'CREAM', 0.30 * np.exp(-((y - 1.500) / 0.05) ** 2) * front)
        W, wet = s.mouth(W, v); W = tint(W, 'DARK', 0.7 * np.exp(-(x / 0.0042) ** 2) * sm(y, 1.612, 1.620) * (1 - sm(y, 1.660, 1.668)) * sm(z, 0.22, 0.24)); rim = 1 - sm(np.linalg.norm(m - V(*s.EYE), axis=-1), s.ER + 0.002, s.ER + 0.006); return tint(W, 'DARK', 0.8 * rim * (1 - wet)), sh, wet
    def fur(s, v, n, wet, cloth):
        x, y, z = np.abs(v[:, 0]), v[:, 1], v[:, 2]; m = mir(v); L = 0.030 + 0.026 * np.exp(-((x - 0.17) / 0.06) ** 2 - ((y - 1.640) / 0.08) ** 2) + 0.030 * sm(y, 1.590, 1.530); L = L * (1 - 0.66 * (1 - sm(blob(x, y, (0, 1.650), (0.085, 0.075)), 0.7, 1.25)) * sm(z, 0.13, 0.20)); ear = sm(y, 1.795, 1.815) * sm(x, 0.095, 0.112); L = L * (1 - ear) + 0.020 * ear
        L = L * sm(np.linalg.norm(m - V(0, 1.678, 0.282), axis=-1), 0.028, 0.055); L = L * (0.25 + 0.75 * sm(np.linalg.norm(m - V(*s.EYE), axis=-1), s.ER + 0.004, s.ER + 0.040)) * sm(np.linalg.norm(m - V(*s.EYE), axis=-1), s.ER + 0.002, s.ER + 0.007); d = np.minimum.reduce([r.K.query(v)[0] for r in s.cords + s.bow]); L = L * (0.25 + 0.75 * sm(d, 0.004, 0.026)); h = s.hat(v[None])[0]; L = L * (0.1 + 0.9 * sm(h, 0.004, 0.035))
        return (s.bald(v, L) * (0.86 + 0.26 * np.clip(noise(m, 13, 2), -1, 1)) * sm(cloth, -0.004, 0.006) * (1 - sm(wet, 0.02, 0.2))).astype(f32)
    def combed(s, v, n): return away(v, n, (0, 1.690, 0.300), 1.0 * sm(v[:, 1], 1.70, 1.58))
    def rig(s, v): x, y, z = np.abs(v[:, 0]), v[:, 1], v[:, 2]; ear = sm(y, 1.780, 1.830) * sm(x, 0.085, 0.115); b = limb(mir(v)[None], [(0.030, 1.752, 0.178), (0.066, 1.750, 0.168), (0.108, 1.728, 0.130)], [0.001] * 3)[0]; return np.stack([sm(y, 1.500, 1.610), s.jaw(v, 1.545, 1.580), ear, np.exp(-(b / 0.026) ** 2)], -1)
    HEADY = 1.50, 1.56; SLEEVE = (1, 5), (2, 6)
    def threads(s, v, k): w = s.woven(v, 0.46, 0.13); q = (v - s.H) @ s.HR; m = k == 4; w[m] = np.stack([np.arctan2(q[:, 0], q[:, 2]) * 0.142, np.hypot(q[:, 0], q[:, 2])], -1)[m]; return w, 0 * k
    def layers(s):
        e = lambda d, w=0.03: np.clip(d / w, 0, 1); A, B = s.AR, s.AL; at = lambda A: (lambda v: e(A.l2 * 0.60 - A.t(v)[1])); return [(0, s.jacket, None), (0, lambda P: s.sleeve(P, A), at(A)), (0, lambda P: s.sleeve(P, B), at(B)), (1, s.collar, lambda v: e(0.030 - np.abs(s.vee(v[None])[0] - 0.016))), (2, s.under, None), (1, lambda P: s.cuff(P, A), None), (1, lambda P: s.cuff(P, B), None), (3, s.sash, None), (4, s.hat, None, ((-0.17, 1.80, -0.16), (0.17, 1.98, 0.19), 0.0024)), (5, s.cord, None, ((-0.24, 1.42, -0.08), (0.24, 1.90, 0.34), 0.0024))]
    def lid(s): return both_eyes(s.EYE, s.ER, s.FACE, lambda x: 0.80 - 0.62 * x * x - 0.06 * x, lambda x: -0.74 + 0.55 * x * x, lambda x: -0.06 - 0.34 * x * x, 0.0030)
    def bits(s):
        def nose(P): X = mir(P); d = su(ell(P, (0, 1.6880, 0.2720), (0.0360, 0.0215, 0.0250)), ell(P, (0, 1.6710, 0.2780), (0.0165, 0.0180, 0.0190)), 0.018); d = su(d, ell(X, (0.0240, 1.6810, 0.2740), (0.0125, 0.0125, 0.0165)), 0.010); d = ss(d, ell(X, (0.0165, 1.6790, 0.2960), (0.0070, 0.0056, 0.0100)), 0.004); return ss(d, cone(P, (0, 1.692, 0.300), (0, 1.655, 0.296), 0.0010, 0.0018), 0.004) + 0.0003 * noise(P, 70)
        return [(0, nose, (-0.05, 1.63, 0.23), (0.05, 1.73, 0.32), 0.0016, 0), (2, lambda P: ss(ell(P, (0, 1.5960, 0.185), (0.028, 0.0085, 0.050)), cone(P, (0, 1.606, 0.15), (0, 1.604, 0.23), 0.003, 0.001), 0.006), (-0.04, 1.57, 0.11), (0.04, 1.63, 0.25), 0.0020, 1)]
    def joints(s): return dict(neck=(0, 1.560, 0.0), ears=[(0.120, 1.795, 0.020), (-0.120, 1.795, 0.020)], eyeD=s.FACE, hip=(0, 0.66, 0), chest=(0, 1.02, 0.10), wide=(0.62, 0.36, 0.48), cheek=(0.112, 1.640, 0.110))

# ================================================================ Saru, the macaque: all elbows, wrinkles and good news
def line2(x, y, pts):
    """distance to a drawn line, seen from the front"""
    d = 9.0
    for (ax, ay), (bx, by) in zip(pts, pts[1:]): ux, uy = bx - ax, by - ay; t = np.clip(((x - ax) * ux + (y - ay) * uy) / (ux * ux + uy * uy), 0, 1); d = np.minimum(d, np.hypot(x - ax - t * ux, y - ay - t * uy))
    return d
class Monkey(Folk):
    NAME, REACH, AH = 'monkey', 0.14, 0.0034; EYE, ER = (0.0420, 1.3180, 0.1400), 0.0225; HINGE = (1.258, 0.070); OPEN = 0.10; MW = 0.056; FACE = (0.16, -0.02, 1.0); HEADY = 9, 10; SLEEVE = (1, 4), (2, 5)
    AR, AL = Arm((-0.160, 1.045, -0.005), (-0.340, 0.850, 0.040), (-0.0215, 0.936, 0.222), -1, (0, 0.64, 0.77)), Arm((0.160, 1.045, -0.005), (0.340, 0.850, 0.040), (0.0215, 0.918, 0.212), 1, (0, 0.64, 0.77)); F = V(0, 0.64, 0.77); F = F / np.linalg.norm(F); W = V(0, -0.77, 0.64) / np.linalg.norm(V(0, -0.77, 0.64))
    BOX = (-0.24, 0.84, -0.17), (0.24, 1.49, 0.24), 0.0024; CBOX = (-0.46, 0.46, -0.24), (0.46, 1.24, 0.34), 0.0040
    def lip(s, x): a = np.abs(x); return 1.2190 + 0.0200 * sm(a, 0.020, 0.058) + 0.0035 * np.clip(x / 0.05, -1, 1) - 0.0025 * np.exp(-(x / 0.011) ** 2)
    def lines(s, x, y):
        """what sixty years of laughing at customers do to a face: (how deep, how dark)"""
        g = lambda d, w: np.exp(-(d / w) ** 2); o = 0.0
        for a, l in ((0.75, 0.024), (0.25, 0.031), (-0.22, 0.032), (-0.68, 0.026)): p = (0.0705, 1.3165 + 0.010 * a); o = np.maximum(o, 0.9 * g(line2(x, y, [p, (p[0] + l * 0.5 * np.cos(a), p[1] + l * 0.5 * np.sin(a) - 0.001), (p[0] + l * np.cos(a * 1.15), p[1] + l * np.sin(a * 1.15) - 0.004)]), 0.0021))
        for i in range(3): u = 0.0062 * i; o = np.maximum(o, (0.95 - 0.15 * i) * g(line2(x, y, [(0.021 + 0.004 * i, 1.3000 - 0.7 * u), (0.040, 1.2905 - u), (0.058, 1.2945 - 1.05 * u), (0.074, 1.3040 - 1.3 * u)]), 0.0021))
        for i in range(2): u = 0.0085 * i; o = np.maximum(o, (0.8 - 0.12 * i) * g(line2(x, y, [(0.0, 1.3700 + 0.7 * u), (0.026, 1.3800 + 0.7 * u), (0.052, 1.3780 + 0.6 * u)]), 0.0023))
        o = np.maximum(o, 0.9 * g(line2(x, y, [(0.0065, 1.3600), (0.0080, 1.3400)]), 0.0020)); o = np.maximum(o, 0.7 * g(line2(x, y, [(0.0, 1.3225), (0.013, 1.3195)]), 0.0018)); o = np.maximum(o, 0.6 * g(line2(x, y, [(0.0, 1.3130), (0.014, 1.3095)]), 0.0018))
        fold = g(line2(x, y, [(0.026, 1.2820), (0.050, 1.2690), (0.0665, 1.2480), (0.0730, 1.2260)]), 0.0032); fold2 = 0.8 * g(line2(x, y, [(0.068, 1.2760), (0.0835, 1.2560), (0.0880, 1.2320)]), 0.0026); o = np.maximum(o, np.maximum(fold, fold2))
        for i in range(5): u = i / 4; o = np.maximum(o, 0.22 * g(line2(x, y, [(0.010 + 0.040 * u, 1.2310 + 0.008 * u), (0.009 + 0.036 * u, 1.2440 + 0.007 * u)]), 0.0018))
        return o
    MANE = [((0.055, 1.385, 0.030), (0.118, 1.432, 0.000), 0.042), ((0.095, 1.345, 0.020), (0.168, 1.392, -0.020), 0.040), ((0.100, 1.310, 0.020), (0.190, 1.318, -0.012), 0.046), ((0.098, 1.272, 0.045), (0.206, 1.250, 0.004), 0.048), ((0.092, 1.236, 0.050), (0.196, 1.178, 0.014), 0.050), ((0.074, 1.202, 0.050), (0.146, 1.112, 0.030), 0.046), ((0.034, 1.180, 0.050), (0.066, 1.070, 0.056), 0.042), ((0.012, 1.405, 0.030), (0.022, 1.452, 0.012), 0.044)]
    def skull(s, P): X = mir(P); d = ell(P, (0, 1.318, 0.020), (0.110, 0.108, 0.108)); return su(d, ell(X, (0.070, 1.268, 0.005), (0.074, 0.092, 0.080)), 0.05)
    def head(s, P):
        X = mir(P); q = X[..., 0]; x, y, z = P[..., 0], P[..., 1], P[..., 2]; d = s.skull(P); lp = s.lip(x)
        for a, b, r in s.MANE: d = su(d, limb(P * V(1, 1, 1) * np.where(P[..., :1] > 0, 1, V(-1.05, 0.996, 1)), [a, tuple(np.array(a) * 0.45 + np.array(b) * 0.55 + (0, 0.006, 0.006)), b], [r, r * 0.70, 0.008], 0.02), 0.030)                                # the mane, in locks
        d = su(d, ell(P, (0, 1.304, 0.080), (0.084, 0.080, 0.062)), 0.03); d = su(d, ell(X, (0.046, 1.246, 0.108), (0.046, 0.046, 0.058)), 0.03); d = su(d, ell(P, (0, 1.258, 0.138), (0.056, 0.046, 0.066)), 0.035)
        lipm = su(ell(P, (0, 1.243, 0.180), (0.043, 0.030, 0.038)), ell(X, (0.030, 1.243, 0.156), (0.036, 0.027, 0.038)), 0.02); d = su(d, both(lipm, lp - y, 0.007), 0.018); chin = su(ell(P, (0, 1.197, 0.156), (0.036, 0.023, 0.038)), ell(P, (0, 1.192, 0.105), (0.056, 0.034, 0.056)), 0.03); d = su(d, both(chin, y - lp + s.gap(q, z), 0.006), 0.022)
        d = su(d, limb(X, [(0.008, 1.350, 0.142), (0.044, 1.359, 0.138), (0.084, 1.342, 0.104)], [0.013, 0.016, 0.011]), 0.024)                                       # a brow like a roof
        d = su(d, limb(X, [(0.048, 1.286, 0.136), (0.080, 1.292, 0.108)], [0.021, 0.017]), 0.024); d = su(d, limb(P, [(0, 1.345, 0.138), (0, 1.304, 0.160), (0, 1.282, 0.186)], [0.011, 0.011, 0.0125]), 0.018)
        d = su(d, ell(X, (0.0095, 1.2760, 0.188), (0.0105, 0.0080, 0.0115)), 0.010); d = ss(d, limb(X, [(0.0055, 1.2705, 0.2030), (0.0100, 1.2725, 0.1995), (0.0140, 1.2775, 0.1920)], [0.0026, 0.0024, 0.0010]), 0.003)
        e = V(*s.EYE); d = ss(d, ell(X, (0.043, 1.318, 0.168), (0.031, 0.025, 0.026)), 0.016); d = ss(d, np.linalg.norm(X - e, axis=-1) - s.ER - 0.0024, 0.005)
        d = d + near(P, d, 0.02, lambda p: 0.0036 * s.lines(np.abs(p[..., 0]), p[..., 1]) * sm(p[..., 2], 0.070, 0.105) - 0.0006 * noise(p, 40) * (p[..., 2] > 0.08))
        slot = np.maximum(np.maximum(np.abs(y - lp + s.gap(q, z) * 0.5) - s.gap(q, z) * 0.5, 0.085 - z), q - s.MW); d = ss(d, slot, 0.003); d = ss(d, ell(P, (0, 1.208, 0.120), (0.040, 0.013, 0.056)), 0.007)
        R = rot(0.50, 'y') @ rot(-0.10, 'z'); er = rell(X, (0.146, 1.338, 0.052), (0.027, 0.034, 0.012), R); er = ss(er, rell(X, (0.149, 1.338, 0.065), (0.018, 0.024, 0.010), R), 0.005); d = su(d, er, 0.010)
        d = su(d, limb(P, [(0, 1.230, 0.010), (0, 1.080, -0.030)], [0.068, 0.076]), 0.045); return su(d, np.maximum(s.torso(P) + 0.002, 0.865 - y), 0.04)
    # ---- a narrow back, a wide happi, sleeves rolled up for business
    def torso(s, P):
        X = mir(P); d = ell(P, (0, 0.905, -0.010), (0.142, 0.230, 0.106)); d = su(d, ell(P, (0, 0.660, 0.0), (0.158, 0.200, 0.118)), 0.10); return su(d, cone(X, (0.030, 1.080, -0.020), (0.148, 1.042, -0.008), 0.056, 0.058), 0.06)
    def __init__(s):
        C = spline([(0.082, 0.865, 0.168), (0.084, 0.960, 0.160), (0.090, 1.050, 0.128), (0.098, 1.110, 0.060), (0.075, 1.142, -0.040), (0.0, 1.152, -0.092), (-0.075, 1.142, -0.040), (-0.098, 1.110, 0.060), (-0.090, 1.050, 0.128), (-0.080, 0.970, 0.158), (-0.076, 0.905, 0.166)], 260, 0.035); u = np.linspace(0, 1, 260); k = lambda *q: np.interp(u, [0, 0.20, 0.34, 0.5, 0.66, 0.80, 1], q)
        s.towel_ = Strip(C, np.stack([k(1, 1, 0.75, 0.0, 0.75, 1, 1), k(0, 0, 0.55, 1.0, -0.55, 0, 0) * 1.0, k(0.25, 0.25, 0.1, 0.25, -0.1, -0.25, -0.25)], -1) * np.where(u < 0.5, 1, 1)[:, None], [0.031, 0.032, 0.030, 0.026, 0.024, 0.026, 0.030, 0.032, 0.031], 0.0068, 0.12)
    def towel(s, P): return s.towel_(P, lambda t, u: 0.0024 * np.sin(u * 3.4 + 6 * np.sin(t * 9)) + 0.0012 * np.sin(u * 8 + t * 30))
    def vee(s, P): x, y, z = P[..., 0], P[..., 1], P[..., 2]; v = np.maximum(np.abs(x) - 0.012 - 0.24 * np.clip(y - 0.815, 0, 1), -z); r = (np.hypot(x / 0.092, (z + 0.02) / 0.090) - 1) * 0.090; return su(v, np.maximum(r, 1.06 - y), 0.03)
    def body(s, P):
        b = s.torso(P) - 0.030 * sm(P[..., 1], 0.76, 0.55)
        def folds(q): a = np.arctan2(q[..., 0], q[..., 2]); w = noise(q, 4); y = q[..., 1]; x = np.abs(q[..., 0]); return 0.0050 * ridge(8 * a + w * 1.4 + 3 * y) * (sm(y, 0.80, 0.86) * sm(y, 1.00, 0.92) + 1.3 * sm(y, 0.765, 0.70)) + 0.0042 * ridge(48 * (y + 1.0 * x) + w * 1.6) * sm(x, 0.07, 0.12) * sm(y, 0.93, 0.99) + 0.0012 * noise(q, 14, 1)
        return b - 0.014 - near(P, b, 0.05, folds)
    def jacket(s, P): o = s.body(P); d = np.maximum(o, -np.maximum(s.vee(P), -(o + 0.022))); return both(d, 0.545 - P[..., 1], 0.02)
    def collar(s, P): o = s.body(P); over = 0.004 * (P[..., 0] > 0); e = np.abs(s.vee(P) - 0.013) - 0.0225; return both(both(e, np.maximum(o - 0.0085 - over, -(o + 0.012)), 0.006), 0.545 - P[..., 1], 0.01)
    def sash(s, P):
        x, y, z = P[..., 0], P[..., 1], P[..., 2]; o = s.torso(P) - 0.022; yc = 0.782 - 0.006 * sm(z, 0, 0.1); h = y - yc; d = np.maximum(np.maximum(np.abs(h) - 0.026, o - 0.007 * np.sqrt(np.clip(1 - (h / 0.028) ** 2, 0, 1)) - near(P, o, 0.04, lambda q: 0.0020 * ridge((q[..., 1] - 0.78) * 120 + noise(q, 7) + 2 * np.arctan2(q[..., 0], q[..., 2])))), -(o + 0.02)); return su(d, rell(P, (-0.055, 0.780, 0.148), (0.030, 0.021, 0.016), rot(-0.3, 'z')), 0.008)
    def sleeve(s, P, A):
        t1, t2 = A.t(P); m = A.el + A.u2 * 0.075; o = cone(P, A.sh, A.el, 0.078, 0.070); o = su(o, cone(P, A.el, m, 0.070, 0.066), 0.04)
        def folds(q): a, b = A.t(q); w = noise(q, 5, 1); h = q[..., 1]; return 0.0042 * (ridge(44 * b + 16 * h + w * 1.5) * 0.6 + ridge(36 * b - 20 * h + w * 1.7) * 0.5) * sm(b, -0.06, 0.01) + 0.0045 * ridge(38 * a + 9 * q[..., 2] + w * 1.4) * (1 - sm(b, -0.03, 0.03)) * sm(a, 0.0, 0.06)
        o = o - near(P, o, 0.04, folds); d = np.where(t2 > 0.03, np.maximum(o, -(o + 0.012)), o); return both(d, t2 - 0.080, 0.006)
    def roll(s, P, A):
        """the sleeve turned back on itself, twice"""
        t1, t2 = A.t(P); q = P - A.el - A.u2 * t2[..., None]; r = np.linalg.norm(q, axis=-1); w = 0.0035 * noise(P, 12) + 0.0022 * np.sin(np.arctan2(q[..., 1], q[..., 0]) * 3 + 1); f = lambda c, R, h, th: np.hypot(np.maximum(np.abs(t2 - c - w) - h, 0), np.maximum(np.abs(r - R - w) - 0.002, 0)) - th; return su(f(0.066, 0.0720, 0.016, 0.0070), f(0.088, 0.0675, 0.010, 0.0062), 0.0025)
    def arms(s): return [(s.AR, lambda P: s.hand(P, s.AR)), (s.AL, lambda P: s.hand(P, s.AL))]
    def hand(s, P, A):
        sd = -A.side; F, W = s.F, s.W; F = F / np.linalg.norm(F + V(sd * 0.05, 0, 0)); X = V(sd, 0, 0); d = limb(P, [A.sh, A.el, A.el + A.u2 * (A.l2 * 0.45), A.wr], [0.044, 0.040, 0.037, 0.0225], 0.03); c = A.wr + F * 0.044 + X * 0.006; M = np.stack([X, F, W], -1)
        d = su(d, rbox((P - c) @ M, (0, 0, 0), (0.0125, 0.040, 0.0335), 0.0120), 0.022)
        for i in range(4): l = (0.92, 1.0, 0.95, 0.76)[i]; a = c + F * 0.034 + W * ((i - 1.5) * 0.0172); b = a + F * (0.034 * l) + W * ((i - 1.5) * 0.0022) - X * 0.0015; e = b + F * (0.026 * l) + X * 0.0035; g = e + F * (0.016 * l) + X * 0.0080; d = su(d, limb(P, [a, b, e, g], [0.0098, 0.0096, 0.0084, 0.0070], 0.004), 0.0045)
        t = c - F * 0.020 - W * 0.028; return su(d, limb(P, [t, t + F * 0.026 - W * 0.018 - X * 0.004, t + F * 0.052 - W * 0.021 - X * 0.002], [0.0125, 0.0108, 0.0082], 0.005), 0.010) + 0.0006 * noise(P, 30)
    def armcoat(s, v, n, A, b):
        k = sm(b + 0.012 * noise(v, 16), A.l2 * 0.86, A.l2 * 1.0); W = tint(start(len(v), 'BASE'), 'UNDER', 0.6 * sm(-n[:, 1], -0.1, 0.7)); W = tint(W, 'PINK', k); f = (v - A.wr) @ s.F; kn = sum(np.exp(-((f - q) / 0.006) ** 2) for q in (0.082, 0.113)) * sm(v[:, 0] * A.side, 0.0, 0.010); W = tint(W, 'DARK', 0.25 * np.clip(kn, 0, 1) * k); return W, 1 + 0.07 * noise(v, 8, 2) - 0.10 * k, 0.026 * (1 - k)
    def wear(s, P): return np.minimum.reduce([s.jacket(P), s.sleeve(P, s.AR), s.sleeve(P, s.AL)])
    def on_head(s): return [s.towel]
    # ---- markings, coat, rig
    def mask(s, x, y, z, wob): return (1 - sm(np.minimum(blob(x, y, (0.036, 1.328), (0.070, 0.062), 0.10), blob(x, y, (0, 1.240), (0.084, 0.070))) + wob * 0.8, 0.88, 1.04)) * sm(z, 0.056, 0.082)
    def coat(s, v, n):
        x, y, z = np.abs(v[:, 0]), v[:, 1], v[:, 2]; m = mir(v); wob = noise(m, 14) * 0.05 + noise(m, 40, 1) * 0.03; W = start(len(v), 'BASE'); sh = 1 + 0.08 * noise(v, 7, 2) + 0.05 * noise(v, 34, 1); f = s.mask(x, y, z, wob)
        W = tint(W, 'MASK', 0.55 * sm(y, 1.385, 1.425)); W = tint(W, 'MASK', 0.4 * sm(-z, 0.0, 0.10)); r = blob(x, y, (0, 1.290), (0.105, 0.105)); W = tint(W, 'CREAM', 0.80 * (1 - sm(np.abs(r - 1.05) + wob, 0.12, 0.40)) * sm(z, 0.0, 0.06) * sm(y, 1.40, 1.36)); W = tint(W, 'UNDER', 0.7 * sm(y, 1.20, 1.12) * sm(z, -0.02, 0.05))
        W = tint(W, 'PINK', f); ear = sm(-s.earD(v), -0.003, 0.001); W = tint(W, 'PINK', ear * 0.9); ln = s.lines(x, y) * f; W = tint(W, 'DARK', 0.66 * ln); s.f, s.ear = f, ear
        # redder on the nose, the cheekbones and round the eyes; paler on the lip
        red = 0.9 * np.exp(-(x / 0.020) ** 2 - ((y - 1.285) / 0.026) ** 2) + 0.8 * np.exp(-((x - 0.066) / 0.024) ** 2 - ((y - 1.288) / 0.017) ** 2) + 0.55 * np.exp(-((x - 0.042) / 0.034) ** 2 - ((y - 1.332) / 0.026) ** 2); W = tint(W, 'DARK', (0.26 * np.clip(red, 0, 1) + 0.10 * sm(noise(v, 60, 1), 0.2, 1.0)) * f); W = tint(W, 'CREAM', 0.16 * np.exp(-(x / 0.045) ** 2 - ((y - 1.240) / 0.018) ** 2) * f); sh = np.where(f > 0.3, 1 + 0.10 * np.exp(-(x / 0.05) ** 2 - ((y - 1.243) / 0.018) ** 2) - 0.10 * np.clip(red, 0, 1) + 0.05 * noise(v, 22), sh)
        W = tint(W, 'MASK', 0.9 * sm(s.browk(v), 0.40, 0.70) * (z > 0.05)); W, wet = s.mouth(W, v, 0.75); return tint(W, 'DARK', 0.7 * (1 - sm(np.linalg.norm(m - V(0.0098, 1.2725, 0.2000), axis=-1), 0.003, 0.006)) * (1 - wet)), sh, wet
    def earD(s, v): return rell(mir(v)[None], (0.146, 1.338, 0.052), (0.027, 0.034, 0.012), rot(0.50, 'y') @ rot(-0.10, 'z'))[0]
    def browk(s, v): return np.exp(-(limb(mir(v)[None], [(0.013, 1.3570, 0.156), (0.046, 1.3690, 0.150), (0.090, 1.3490, 0.106)], [0.001] * 3)[0] / 0.0155) ** 2)
    def fur(s, v, n, wet, cloth):
        x, y, z = np.abs(v[:, 0]), v[:, 1], v[:, 2]; L = 0.022 + 0.011 * sm(x, 0.045, 0.110) + 0.006 * sm(y, 1.24, 1.18); L = L * (1 - s.f) * (1 - 0.85 * s.ear); edge = s.mask(x * 0.90, 1.29 + (y - 1.29) * 0.90, z, 0 * x); L = L * (0.35 + 0.65 * (1 - edge)); b = s.browk(v) * (z > 0.05); L = np.where(b > 0.42, np.maximum(L, 0.019 * sm(b, 0.42, 0.8)), L)
        return (s.bald(v, L) * (0.84 + 0.30 * np.clip(noise(mir(v), 15, 2), -1, 1)) * sm(cloth, -0.004, 0.006) * sm(s.towel(v[None])[0], -0.002, 0.010) * (1 - sm(wet, 0.02, 0.2))).astype(f32)
    def combed(s, v, n):
        d = away(v, n, (0, 1.290, 0.190), 0.55 * sm(v[:, 1], 1.28, 1.16), 0.26); b = (s.browk(v) * (v[:, 2] > 0.05))[:, None]; d = d * (1 - b) + b * np.stack([np.sign(v[:, 0]) * 0.7, 0.55 + 0 * v[:, 0], 0.45 + 0 * v[:, 0]], -1); d -= n * np.sum(d * n, -1, keepdims=True); return (d / np.maximum(np.linalg.norm(d, axis=-1, keepdims=True), 1e-5)).astype(f32)
    def rig(s, v): x, y, z = np.abs(v[:, 0]), v[:, 1], v[:, 2]; ear = sm(-s.earD(v), -0.012, 0.0) * sm(x, 0.120, 0.142); b = limb(mir(v)[None], [(0.012, 1.3520, 0.154), (0.046, 1.3640, 0.150), (0.088, 1.3450, 0.106)], [0.001] * 3)[0]; return np.stack([sm(y, 1.090, 1.200), s.jaw(v, 1.150, 1.182), ear, np.exp(-(b / 0.026) ** 2) * sm(z, 0.03, 0.08)], -1)
    def threads(s, v, k):
        w = s.woven(v, 0.15, 0.07); t, u, _, _ = s.towel_.at(v); m = k == 3; w[m] = np.stack([u, t * 0.80], -1)[m]
        for A in (s.AR, s.AL): a, b = A.t(v); m = (k == 2) & (v[:, 0] * A.side > 0); w[m] = np.stack([np.arctan2(v[:, 1] - A.el[1], v[:, 0] - A.el[0]) * 0.07, b], -1)[m]
        return w, 0 * k
    def layers(s):
        e = lambda d, w=0.022: np.clip(d / w, 0, 1); A, B = s.AR, s.AL; return [(0, s.jacket, None), (0, lambda P: s.sleeve(P, A), None), (0, lambda P: s.sleeve(P, B), None), (1, s.collar, lambda v: e(0.0225 - np.abs(s.vee(v[None])[0] - 0.013))), (2, lambda P: s.roll(P, A), None), (2, lambda P: s.roll(P, B), None), (3, s.towel, lambda v: e((s.towel_.w[0] - np.abs(s.towel_.at(v)[1])))), (4, s.sash, None)]
    def lid(s): return both_eyes(s.EYE, s.ER, s.FACE, lambda x: 0.60 - 0.10 * x - 0.58 * x * x, lambda x: -0.52 - 0.04 * x + 0.40 * x * x, lambda x: -0.30 - 0.08 * x + 0.16 * x * x, 0.0036)
    def bits(s):
        def teeth(P, gold):
            x = P[..., 0]; Q = P + np.stack([0 * x, -0.05 * x, 7.0 * x * x], -1); d = ss(rbox(Q, (0, 1.2270, 0.1935), (0.0320, 0.0080, 0.0030), 0.0028), np.hypot(np.abs((np.abs(x) + 0.0045) % 0.009 - 0.0045) - 0.0045, Q[..., 2] - 0.1980) - 0.0012, 0.0015); g = np.abs(x - 0.0180) - 0.0043; return np.maximum(d - 0.0004, g) if gold else np.maximum(d, -g)
        bx = (-0.045, 1.20, 0.16), (0.045, 1.24, 0.21), 0.0014, 0
        return [(1, lambda P: teeth(P, False), *bx), (3, lambda P: teeth(P, True), *bx), (2, lambda P: ss(ell(P, (0, 1.1980, 0.132), (0.030, 0.0085, 0.046)), cone(P, (0, 1.208, 0.09), (0, 1.206, 0.17), 0.003, 0.001), 0.006), (-0.05, 1.18, 0.08), (0.05, 1.23, 0.22), 0.0020, 1)]
    def joints(s): return dict(hand=[s.F.tolist(), (1, 0, 0)], neck=(0, 1.150, -0.020), ears=[(0.125, 1.335, 0.045), (-0.125, 1.335, 0.045)], eyeD=s.FACE, hip=(0, 0.60, 0), chest=(0, 0.93, 0.03), wide=(0.22, 0.20, 0.18), cheek=(0.075, 1.262, 0.140))

WHO = dict(rabbit=Rabbit, bear=Bear, monkey=Monkey)
if __name__ == '__main__':
    A = sys.argv[1:]; parts = [a for a in A if a not in WHO]
    for who in [a for a in A if a in WHO] or WHO:
        t = time.time(); r = WHO[who]().make(lambda n: not parts or n in parts); os.makedirs(OUT, exist_ok=True); open(f'{OUT}{who}.json', 'w').write(__import__('json').dumps(r, default=float)); print(who, f'{time.time() - t:.0f} s', flush=True)
