"""Your own hands: a dorayaki that grew fingers. Sculpted as one soft volume, browned like a pancake (toasted on the back, pale sponge at the
sides), with weights for a small rig, and a sleeve from the same indigo cloth as Daifuku's apron. Metres; right hand, palm down:
-z along the fingers, +y the back of the hand, the thumb towards -x. The left one is its mirror.
    python3 tools/make_hands.py   ->  assets_src/hands/hands.npz   (then tools/blender/build_hands.py)"""
import numpy as np, os, sys
from scipy import ndimage as ndi
from skimage import measure
sys.path.insert(0, os.path.dirname(__file__)); f32 = np.float32; OUT = os.path.join(os.path.dirname(__file__), '../assets_src/hands/'); os.makedirs(OUT, exist_ok=True)
H = 0.0019
def ell(P, c, r): q = P - np.array(c, f32); r = np.array(r, f32); k0 = np.linalg.norm(q / r, axis=-1); k1 = np.linalg.norm(q / (r * r), axis=-1); return k0 * (k0 - 1) / np.maximum(k1, 1e-6)
def cone(P, a, b, ra, rb): a, b = np.array(a, f32), np.array(b, f32); d = b - a; t = np.clip(((P - a) @ d) / (d @ d), 0, 1); return np.linalg.norm(P - a - t[..., None] * d, axis=-1) - (ra + (rb - ra) * t)
def su(a, b, k): h = np.clip(0.5 + 0.5 * (b - a) / k, 0, 1); return b + (a - b) * h - k * h * (1 - h)
def ss(a, b, k): return -su(-a, b, k)
def sm(x, a, b): t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)
RNG = np.random.default_rng(11); N3 = [RNG.standard_normal((24, 24, 24)).astype(f32) for _ in range(3)]
def noise(P, f, k=0, oct=3):
    q = P * f + 100; o = np.zeros(q.shape[:-1], f32)
    for i in range(oct): o += ndi.map_coordinates(N3[k], (q * 2 ** i).reshape(-1, 3).T % 24, order=1, mode='grid-wrap').reshape(o.shape) * 0.5 ** i
    return o
# ---------------------------------------------------------------- the skeleton: knuckle, middle joint, tip
def chain(k, yaw, p1, p2, l1, l2):                         # yaw: fan of the fingers; p: how far each part already droops at rest
    k = np.array(k); d = lambda a: np.array([np.sin(yaw) * np.cos(a), -np.sin(a), -np.cos(yaw) * np.cos(a)]); j = k + d(p1) * l1; return [k, j, j + d(p2) * l2]
R_ = np.radians
FING = {'index': (chain((-0.0262, 0.0015, -0.0700), R_(-9), R_(10), R_(26), 0.0300, 0.0245), (0.0142, 0.0130, 0.0127)),
        'middle': (chain((0.0000, 0.0030, -0.0735), R_(0), R_(9), R_(25), 0.0330, 0.0265), (0.0144, 0.0132, 0.0129)),
        'little': (chain((0.0258, 0.0002, -0.0690), R_(10), R_(12), R_(28), 0.0270, 0.0210), (0.0134, 0.0123, 0.0120))}
THUMB = ([np.array((-0.0290, -0.0075, -0.0270)), np.array((-0.0510, -0.0125, -0.0510)), np.array((-0.0600, -0.0165, -0.0750))], (0.0170, 0.0147, 0.0136))
ALL = {**FING, 'thumb': THUMB}
def finger(P, k):
    (a, b, c), (r0, r1, r2) = ALL[k]; d = su(cone(P, a, b, r0, r1), cone(P, b, c, r1, r2), 0.004)
    tip = c + (c - b) / np.linalg.norm(c - b) * 0.0005; d = su(d, ell(P, tip - np.array((0, 0.0012, 0)), (r2 * 1.03, r2 * 0.98, r2 * 1.06)), 0.004); return d      # a round, slightly heavy fingertip
def body(P):
    palm = ell(P, (0.0015, -0.0005, -0.0440), (0.0425, 0.0205, 0.0455)); heel = su(ell(P, (0.0200, -0.0065, -0.0235), (0.0215, 0.0165, 0.0290)), ell(P, (-0.0190, -0.0080, -0.0290), (0.0225, 0.0165, 0.0270)), 0.010)
    d = su(palm, heel, 0.014); d = su(d, cone(P, (0, -0.0010, 0.082), (0, -0.0010, -0.012), 0.0225, 0.0265), 0.020)
    fs = [finger(P, k) for k in FING]; f = su(su(fs[0], fs[1], 0.0045), fs[2], 0.0045); d = su(d, f, 0.0110); d = su(d, finger(P, 'thumb'), 0.0125)
    # baby fat: a dimple where each knuckle should be, a fold across the wrist, soft creases inside the joints, a hollow in the palm
    for k in FING: a = ALL[k][0][0]; d = ss(d, np.linalg.norm(P - (a + np.array((0, 0.0200, 0.0035))), axis=-1) - 0.0046, 0.0055)
    w = np.linalg.norm((P - np.array((0, 0, 0.0040), f32)) * np.array((1, 1, 0), f32), axis=-1); d = d + 0.0016 * np.exp(-((P[..., 2] - 0.0050 + P[..., 1] * 0.25) / 0.0032) ** 2)
    for k in ALL:
        (a, b, c), r = ALL[k]; u = (c - a) / np.linalg.norm(c - a); q = P - b; s = q @ u.astype(f32); under = sm(-q[..., 1], -0.002, 0.010); near = np.exp(-(np.linalg.norm(q, axis=-1) / 0.022) ** 4); d = d + 0.0010 * np.exp(-(s / 0.0019) ** 2) * under * near
    d = ss(d, ell(P, (0.0015, -0.0300, -0.0500), (0.0190, 0.0125, 0.0200)), 0.010)
    return d + noise(P, 46, 0, 2) * 0.00042                       # patted by hand, never machined
lo, hi = np.array((-0.094, -0.066, -0.164)), np.array((0.068, 0.040, 0.070)); ax = [np.arange(l, u + H, H, f32) for l, u in zip(lo, hi)]; P = np.stack(np.meshgrid(*ax, indexing='ij'), -1)
D = ndi.gaussian_filter(body(P).astype(f32), 0.55); v, f, _, _ = measure.marching_cubes(D, 0.0); v = (v * H + lo).astype(f32)
g = np.stack(np.gradient(D, H), -1); n = np.stack([ndi.map_coordinates(g[..., i], ((v - lo) / H).T, order=1, mode='nearest') for i in range(3)], -1); n /= np.linalg.norm(n, axis=-1, keepdims=True); fn = np.cross(v[f[:, 1]] - v[f[:, 0]], v[f[:, 2]] - v[f[:, 0]]); 
if (fn * n[f[:, 0]]).sum() < 0: f = f[:, ::-1]
# ---------------------------------------------------------------- weights: which finger, then how far along it
BONES = ['wrist', 'index1', 'index2', 'middle1', 'middle2', 'little1', 'little2', 'thumb1', 'thumb2', 'fore']; W = np.zeros((len(v), len(BONES)), f32); names = list(ALL); dist = np.stack([finger(v, k) for k in names], -1)
pick = np.exp(-np.maximum(dist - dist.min(-1, keepdims=True), 0) / 0.0022); pick /= pick.sum(-1, keepdims=True)
for i, k in enumerate(names):
    (a, b, c), r = ALL[k]; d1 = (b - a) / np.linalg.norm(b - a); d2 = (c - b) / np.linalg.norm(c - b); mid = d1 + d2; mid /= np.linalg.norm(mid); s0 = (v - a) @ d1.astype(f32); s1 = (v - b) @ mid.astype(f32)
    m0 = sm(s0, -0.010, 0.0085) if k != 'thumb' else sm(s0, -0.012, 0.013) * sm(dist[:, i], 0.012, 0.0015); m1 = sm(s1, -0.0065, 0.0065); j = BONES.index(k + '1'); W[:, j] += pick[:, i] * m0 * (1 - m1); W[:, j + 1] += pick[:, i] * m0 * m1
fore = sm(v[:, 2], -0.004, 0.019); W[:, 1:-1] *= (1 - fore)[:, None]; W[:, -1] = fore                        # behind the wrist the skin follows the arm
W[:, 0] = 1 - W[:, 1:].sum(-1)
# let the skin slide a little instead of creasing like paper
import scipy.sparse as sp
E = np.concatenate([f[:, [0, 1]], f[:, [1, 2]], f[:, [2, 0]]]); A = sp.coo_matrix((np.ones(len(E)), (E[:, 0], E[:, 1])), shape=(len(v),) * 2).tocsr(); A = ((A + A.T) > 0).astype(f32); A = sp.diags(1 / np.asarray(A.sum(1)).ravel()) @ A
for _ in range(4): v = v + 0.45 * (A @ v - v) * (np.asarray(A.astype(bool).sum(1)).ravel() > 4)[:, None]             # marching cubes leaves slivers: relax them
v = v.astype(f32)
for _ in range(10): W = 0.4 * W + 0.6 * (A @ W)
W = np.clip(W, 0, 1); W /= W.sum(-1, keepdims=True)
# ---------------------------------------------------------------- colour: the brown face of the pancake on the back, a pale edge, a warm palm
lin = lambda h: (np.array([int(h[i:i + 2], 16) for i in (0, 2, 4)]) / 255) ** 2.2
up = n[:, 1] + noise(v, 60, 1) * 0.10 + noise(v, 190, 2, 2) * 0.05; face = sm(up, 0.34, 0.62); ring = np.exp(-((up - 0.42) / 0.10) ** 2); pale, gold, brown, deep = lin('f3d49c'), lin('dc9c50'), lin('b2682c'), lin('8a481c')
col = pale * (1 - face[:, None]) + (brown * (0.62 + 0 * face)[:, None] + gold * 0.38) * face[:, None]; col = col * (1 - ring[:, None] * 0.28) + gold * ring[:, None] * 0.28
heart = np.exp(-(np.linalg.norm((v - np.array((0.002, 0, -0.046), f32)) * np.array((1, 0, .85), f32), axis=-1) / 0.030) ** 4) * sm(-n[:, 1], 0.35, 0.8); col = col * (1 - heart[:, None] * 0.55) + gold * heart[:, None] * 0.55
mott = sm(noise(v, 105, 1) + noise(v, 34, 0) * 0.7, 0.10, 1.5) * face; col = col * (1 - mott[:, None] * 0.55) + deep * mott[:, None] * 0.55                 # the lace a hot plate leaves
spots = sm(noise(v, 260, 2, 2), 0.95, 1.7) * face; col = col * (1 - spots[:, None] * 0.35) + gold * 1.25 * spots[:, None] * 0.35
tips = np.zeros(len(v), f32)
for k in ALL: tips = np.maximum(tips, np.exp(-(np.linalg.norm(v - ALL[k][0][2], axis=-1) / 0.0150) ** 2))
col = col * (1 - tips[:, None] * 0.24) + lin('d9824a') * tips[:, None] * 0.24                                                                              # warm fingertips
occ = np.zeros(len(v), f32)
for s in (0.003, 0.007, 0.013): q = ((v + n * s - lo) / H).T; occ += np.clip(1 - ndi.map_coordinates(D, q, order=1, mode='nearest') / s, 0, 1) / 3
for _ in range(6): occ = A @ occ
col = col * (1 - np.clip(occ, 0, 1)[:, None] * np.array((0.42, 0.58, 0.72))); occ = 0; rough = 0.62 + 0.20 * (1 - face) - 0.10 * mott
# ---------------------------------------------------------------- the sleeve: loose indigo linen, turned back once at the cuff to show its lining
def sleeve(nu=88, nv=96, L=0.44):
    V, U = np.meshgrid(np.linspace(0, 1, nv), np.linspace(0, 1, nu + 1), indexing='ij'); a = U * 2 * np.pi; z = 0.027 + V ** 1.15 * L; r = 0.0325 + 0.0115 * sm(V, 0, 0.5) + 0.004 * V
    f3 = np.stack([np.cos(a) * 1.3, np.sin(a) * 1.3, V * 5.2], -1); fold = noise(f3, 1.0, 0, 2) * 0.0036 * sm(V, 0.08, 0.30); q = np.sin(V * 46 + np.sin(a + 0.6) * 1.9 + noise(f3, .6, 1, 2) * 1.6); fold += (np.abs(q) ** .7 * np.sign(q)) * 0.0021 * sm(V, 0.17, 0.30) * (0.55 + 0.45 * np.sin(a - 1.1)); slump = np.exp(-((V - 0.24) / 0.05) ** 2) * 0.0042 + np.exp(-((V - 0.40) / 0.06) ** 2) * 0.0040
    r = r + fold + slump * (0.6 + 0.4 * np.sin(a * 2 + 1)); y = np.sin(a) * r * 0.90 - 0.0035 * sm(V, 0, 0.4); return np.stack([np.cos(a) * r, y, z], -1), np.stack([U * 1.0, V * 1.5], -1)
S, SU = sleeve(); nv, nu = S.shape[:2]
def cuff(nu=96, nv=15, w=0.034):                            # the turned back band sits proud of the sleeve
    V, U = np.meshgrid(np.linspace(0, 1, nv), np.linspace(0, 1, nu + 1), indexing='ij'); a = U * 2 * np.pi; z = 0.0235 + V * w; lift = 0.0026 + 0.0016 * np.sin(np.pi * V) + 0.0010 * np.sin(a * 3 + 0.7) * V + 0.0008 * np.sin(a * 7 + 2) * V; r = 0.0328 + 0.003 * V + lift
    q = np.stack([np.cos(a) * r, np.sin(a) * r * 0.92, z + 0.0012 * np.sin(a * 2 + 0.4)], -1); return q, np.stack([U, V * 0.15], -1)
C, CU = cuff()
np.savez_compressed(OUT + 'hands.npz', v=v, f=f, n=n, w=W, col=col.astype(f32), rough=rough.astype(f32), sleeve=S.astype(f32), sleeve_uv=SU.astype(f32), cuff=C.astype(f32), cuff_uv=CU.astype(f32), bones=np.array(BONES), joints=np.array([np.stack(ALL[k][0]) for k in names]), names=np.array(names))
print(len(v), 'points', len(f), 'triangles; heaviest weight sum', W.sum(-1).min())
