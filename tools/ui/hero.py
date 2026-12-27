"""You, after the contract: a dorayaki with a small body, a festival coat and cotton-candy hair. Sculpted as distance fields.
    python3 tools/ui/hero.py  ->  assets_src/dora/hero_*.npz   (head comes from dora.py: pose_roll)
Same frame as dora.py: the head is a cake of radius 1 looking down -y, z is up; the body hangs below it.
M (per point): which stuff it is. 0 dough, 1 coat, 2 collar and cuffs, 3 sash, 4 wood, 5 strap, 6 hair
"""
import os, sys, math
import numpy as np
from scipy import ndimage as ndi
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from dora import OUT, noise, smin, nub, f32
from skimage.measure import marching_cubes

def grid(lo, hi, h): return np.meshgrid(*[np.arange(a, b, h, dtype=f32) for a, b in zip(lo, hi)], indexing='ij', sparse=True)
def smax(a, b, k): return -smin(-a, -b, k)
def save(name, fields, lo, h, k=0.0, up=1.2):
    """fields: [(distance, stuff)]; the nearest one owns the point"""
    D = np.stack([np.broadcast_to(f, np.broadcast_shapes(*[g[0].shape for g in fields])).astype(f32) for f, _ in fields]); d = D[0]
    for e in D[1:]: d = smin(d, e, k) if k else np.minimum(d, e)
    V, F, _, _ = marching_cubes(d, 0, allow_degenerate=False); V = V.astype(f32); own = np.stack([ndi.map_coordinates(e, V.T, order=1) for e in D]).argmin(0); M = np.array([s for _, s in fields])[own]
    g = ndi.gaussian_filter(d, up); G = np.stack([ndi.map_coordinates(np.gradient(g, axis=i), V.T, order=1) for i in range(3)], -1); N = G / np.maximum(np.linalg.norm(G, axis=1, keepdims=True), 1e-6)
    # how tucked away a point is: the field a little way out along the normal, against what open air would give
    ao = np.zeros(len(V), f32)
    for s in (3, 7, 13): q = V + N * s; ao += np.clip(1 - ndi.map_coordinates(d, q.T, order=1, mode='nearest') / (s * h), 0, 1) / 3
    P = (V * h + np.array(lo, f32)).astype(f32); np.savez(os.path.join(OUT, f'hero_{name}.npz'), P=P, F=F[:, ::-1].astype(np.int32), N=N, M=M.astype(np.int32), A=(1 - 0.75 * ao).astype(f32)); print(name, len(P), flush=True)
def seg(X, Y, Z, a, b, r): return nub(X, Y, Z, a, b, r, r)
def rbox(X, Y, Z, c, s, r): qx, qy, qz = np.abs(X - c[0]) - s[0] + r, np.abs(Y - c[1]) - s[1] + r, np.abs(Z - c[2]) - s[2] + r; return np.sqrt(np.maximum(qx, 0) ** 2 + np.maximum(qy, 0) ** 2 + np.maximum(qz, 0) ** 2) + np.minimum(np.maximum(np.maximum(qx, qy), qz), 0) - r

BELT, HEM = -1.17, -1.56
def coat():
    h = 0.0085; lo, hi = (-0.80, -0.72, -1.72), (0.80, 0.76, -0.66); X, Y, Z = grid(lo, hi, h); th = np.arctan2(Y, X); zz = Z[0, 0]
    R = np.interp(zz, [-1.70, HEM, -1.36, BELT - 0.03, BELT, BELT + 0.04, -1.0, -0.88, -0.78, -0.70], [0.615, 0.585, 0.500, 0.415, 0.402, 0.418, 0.430, 0.392, 0.300, 0.255]).astype(f32); R = ndi.gaussian_filter1d(R, 4)[None, None, :]
    # folds: the cloth is gathered under the sash and falls open to the hem; above it, it blouses a little
    A = np.interp(zz, [HEM, -1.40, BELT - 0.05, BELT, BELT + 0.05, -1.0, -0.86], [0.030, 0.026, 0.013, 0.0, 0.012, 0.010, 0.0]).astype(f32)[None, None, :]
    ph = 0.7 * np.sin(Z * 5.0); w = lambda k, p, s=1.0: np.abs(np.sin(0.5 * k * th + p + s * ph)) ** 0.8 * 2 - 1.1
    fold = 0.55 * w(9, 0.4) + 0.35 * w(14, 1.9, -0.7) + 0.25 * np.sin(23 * th + 2.0 + 2 * ph); front = np.clip((-Y - 0.12) / 0.2, 0, 1); fold = fold * (1 - 0.45 * front)
    r = np.hypot(X, Y / 0.84); lap = 0.016 * np.clip((X + 0.055 - 0.10 * (Z - BELT)) / 0.012, 0, 1) * front * (Z < BELT)         # left front lies over the right
    out = (r - R - A * fold - lap) * 0.80; shell = np.maximum(out, -(r - R - A * fold + 0.050) * 0.80); solid = np.where(Z > -1.33, out, shell); d = smax(solid, HEM + 0.012 * np.sin(5 * th + 1) - Z, 0.022); d = smax(d, Z + 0.715, 0.03)
    # collar: a folded band that runs round the neck and crosses, left over right, down to the sash
    def band(sx, top): t = np.clip((Z - BELT) / (-0.765 - BELT), 0, 1); cx = sx * (0.300 * t ** 1.15 - 0.035); q = np.abs(X - cx) * 0.90; b = np.maximum(q - 0.060, out - top); b = np.maximum(b, -(out + 0.03)); return np.where((Y < 0.02) & (Z > BELT - 0.02), smax(b, Z + 0.700, 0.02), 9.0)
    neck = np.maximum(np.abs(Z + 0.755) - 0.055, out - 0.026); neck = np.where(Y > -0.06, np.maximum(neck, -(out + 0.03)), 9.0); collar = np.minimum(np.minimum(band(1, 0.030), band(-1, 0.018)), neck)
    sash = np.maximum(np.abs(Z - BELT - 0.004 * np.sin(3 * th)) - 0.068, out - 0.030 - 0.005 * np.sin((Z - BELT) * 95 + np.sin(th * 2))); sash = smax(sash, -(out + 0.03), 0.01)
    # a bow at the back and a short knot in front
    k = lambda a, b, r1, r2: nub(X, Y, Z, a, b, r1, r2); knot = k((0.13, -0.385, BELT), (0.17, -0.375, BELT + 0.01), 0.062, 0.055)
    tails = np.minimum(k((0.13, -0.40, BELT - 0.03), (0.075, -0.445, -1.42), 0.034, 0.052), k((0.17, -0.385, BELT - 0.03), (0.245, -0.415, -1.36), 0.032, 0.048)); sash = np.minimum(sash, smin(knot, np.maximum(tails, 0), 0.02) if False else smin(knot, tails, 0.02))
    save('coat', [(d, 1), (collar, 2), (sash, 3)], lo, h)
def arm():
    """the left one, +x; origin stays in the body's frame"""
    h = 0.0075; lo, hi = (0.18, -0.40, -1.62), (1.00, 0.40, -0.72); X, Y, Z = grid(lo, hi, h); a, b = np.array([0.300, 0.02, -0.905]), np.array([0.640, -0.035, -1.205]); u = b - a; L = np.linalg.norm(u); u /= L
    t = ((X - a[0]) * u[0] + (Y - a[1]) * u[1] + (Z - a[2]) * u[2]); px, py, pz = X - a[0] - t * u[0], Y - a[1] - t * u[1], Z - a[2] - t * u[2]; e1 = np.cross(u, [0, 1, 0]); e1 /= np.linalg.norm(e1); e2 = np.cross(u, e1); q1, q2 = px * e1[0] + py * e1[1] + pz * e1[2], px * e2[0] + py * e2[1] + pz * e2[2]
    th = np.arctan2(q2, q1); s = np.clip(t / L, 0, 1.05); Rs = 0.118 + 0.130 * s ** 1.3; r = np.hypot(q1 * 0.88, q2) - 0.012 * s * np.sin(4 * th + 3 * s) - 0.008 * np.sin(7 * th - 5 * s) * s - 0.010 * np.sin(s * 22 + th) * (1 - s)
    out = (r - Rs) * 0.86; shell = np.maximum(out, -(r - Rs + 0.045) * 0.86); d = np.where(t > L * 0.72, shell, out); d = smax(d, t - L * 1.0, 0.02); d = smax(d, -t - 0.05, 0.05); cuff = np.maximum(np.abs(t - L * 0.95) - 0.055, np.abs(out + 0.012) - 0.026)
    p = lambda k: tuple(a + u * L * k); hand = smin(nub(X, Y, Z, p(0.55), p(1.16), 0.085, 0.122), nub(X, Y, Z, p(1.10), tuple(np.array(p(1.17)) + [-0.075, -0.075, 0.055]), 0.055, 0.050), 0.05); save('arm', [(d, 1), (cuff, 2), (hand, 0)], lo, h)
def leg():
    h = 0.0075; lo, hi = (0.0, -0.44, -1.98), (0.46, 0.34, -1.36); X, Y, Z = grid(lo, hi, h); c = 0.215
    dough = smin(nub(X, Y, Z, (c, 0.02, -1.42), (c, 0.02, -1.72), 0.125, 0.112), nub(X, Y, Z, (c, 0.0, -1.755), (c, -0.12, -1.765), 0.112, 0.120), 0.06); sole = -1.868; dough = smax(dough, sole + 0.008 - Z, 0.02)
    board = rbox(X, Y, Z, (c, -0.055, sole - 0.018), (0.135, 0.235, 0.028), 0.022); teeth = np.minimum(rbox(X, Y, Z, (c, -0.155, sole - 0.066), (0.128, 0.030, 0.040), 0.008), rbox(X, Y, Z, (c, 0.065, sole - 0.066), (0.128, 0.030, 0.040), 0.008))
    s1 = np.minimum(seg(X, Y, Z, (c, -0.225, sole + 0.012), (c - 0.070, -0.150, -1.652), 0.020), seg(X, Y, Z, (c, -0.225, sole + 0.012), (c + 0.070, -0.150, -1.652), 0.020)); s2 = np.minimum(seg(X, Y, Z, (c - 0.070, -0.150, -1.652), (c - 0.125, 0.045, sole), 0.021), seg(X, Y, Z, (c + 0.070, -0.150, -1.652), (c + 0.125, 0.045, sole), 0.021))
    save('leg', [(dough, 0), (np.minimum(board, teeth), 4), (np.minimum(s1, s2), 5)], lo, h)

def hair(kind):
    """spun sugar: many small puffs on a few big ones, pulled a little sideways, with loose wisps standing off"""
    h = 0.0125; lo, hi = (-1.75, -0.95, -0.75), (1.75, 1.05, 1.75); X, Y, Z = grid(lo, hi, h); r = np.random.default_rng(5 if kind == 'blue' else 8); B = []
    at = lambda deg, rad, y: (rad * math.cos(math.radians(deg)), y, 0.885 * rad * math.sin(math.radians(deg)))
    for deg in range(18, 164, 13): B.append((at(deg + r.uniform(-4, 4), 0.98, 0.10 + r.uniform(-.05, .05)), r.uniform(0.27, 0.34)))         # the cap, from ear to ear
    for deg in range(28, 156, 16): B.append((at(deg + r.uniform(-4, 4), 0.90, 0.42 + r.uniform(-.05, .05)), r.uniform(0.27, 0.33)))
    fr = [(152, .90, .20), (134, .93, .25), (113, .90, .27), (92, .93, .26), (71, .92, .25), (50, .93, .23), (31, .90, .19)] if kind == 'blue' else [(156, .90, .20), (137, .86, .25), (115, .80, .27), (94, .84, .24), (70, .92, .24), (47, .93, .23), (28, .91, .19)]
    for deg, rad, s in fr: B.append((at(deg, rad, -0.30), s))                                                                                  # the fringe, over the brow
    if kind == 'blue': B += [((-0.10, 0.10, 1.13), .30), ((0.13, 0.06, 1.24), .24), ((0.30, 0.02, 1.40), .15), ((0.24, -0.02, 1.52), .085)]     # a swirl on top, like the end of the stick
    else:
        for s in (-1, 1): B += [((s * 1.12, 0.12, 0.60), .33), ((s * 1.30, 0.10, 0.38), .30), ((s * 1.36, 0.08, 0.10), .24), ((s * 1.31, 0.05, -0.12), .16), ((s * 1.22, 0.03, -0.25), .09), ((s * 1.28, 0.22, 0.62), .22)]
        B += [((0.0, 0.10, 1.05), .28)]
    d = None
    for c, s in B:
        # each puff is lumpy: seven small ones round it
        e = np.sqrt((X - c[0]) ** 2 + (Y - c[1]) ** 2 + (Z - c[2]) ** 2) - s * 0.90
        for i in range(9): v = r.normal(size=3); v /= np.linalg.norm(v); q = np.array(c) + v * s * 0.62; e = smin(e, np.sqrt((X - q[0]) ** 2 + (Y - q[1]) ** 2 + (Z - q[2]) ** 2) - s * r.uniform(0.40, 0.56), 0.05)
        d = e if d is None else smin(d, e, 0.045)
    d = np.broadcast_to(d, (X.shape[0], Y.shape[1], Z.shape[2])).astype(f32); cake = (np.hypot(X, Z / 0.885) ** 3 + np.abs((Y - 0.02) / 0.50) ** 3) ** (1 / 3) - 0.93; d = smax(d, -cake * 0.6, 0.03)
    P = np.stack(np.meshgrid(*[np.arange(n) for n in d.shape], indexing='ij')).reshape(3, -1).astype(f32) if False else None
    save('hair_' + kind, [(d, 6)], lo, h, up=1.6)

if __name__ == '__main__':
    for n in sys.argv[1:] or ['coat', 'arm', 'leg', 'blue', 'pink']: hair(n) if n in ('blue', 'pink') else globals()[n]()
