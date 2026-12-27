"""Who lives in the helmet: a flapjack octopus (mendako), about as big as a rice ball. Sculpted as a distance field, coloured by
hand, and with what moves written into every point, so src/story/diver.js can flap, breathe and hug without any bones.

    python3 tools/make_octopus.py  &&  node tools/pack_glb.mjs public/assets/models/octopus.glb
  COLOR_0 rgb + alpha = how much light passes through;  _MOVE = (fin, arm length 0..1, which arm / 8, mantle height)
"""
import json, os, struct, numpy as np
from scipy.ndimage import gaussian_filter, map_coordinates
from scipy.spatial import cKDTree
from skimage.measure import marching_cubes
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); OUT = f'{ROOT}/public/assets/models/octopus.glb'; H = .0019                          # metres per cell
S = lambda x, a, b: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1)); smin = lambda a, b, k: (lambda h: b + (a - b) * h - k * h * (1 - h))(np.clip(.5 + .5 * (b - a) / k, 0, 1)); smax = lambda a, b, k: -smin(-a, -b, k)
lo, hi = np.array([-.088, -.062, -.074]), np.array([.088, .066, .076]); n = np.ceil((hi - lo) / H).astype(int); X, Y, Z = np.meshgrid(*[lo[i] + np.arange(n[i]) * H for i in range(3)], indexing='ij')
def ell(x, y, z, a, b, c): k = np.sqrt((x / a) ** 2 + (y / b) ** 2 + (z / c) ** 2); g = np.sqrt((x / a ** 2) ** 2 + (y / b ** 2) ** 2 + (z / c ** 2) ** 2); return k * (k - 1) / np.maximum(g, 1e-9)
# the head: a dome that is a little too heavy for itself
d = ell(X, Y - .012, Z, .0480, .0440 + 0 * X, .0450); d = smin(d, ell(X, Y - .030, Z + .006, .036, .032, .034), .018); d = smin(d, ell(X, Y + .004, Z - .010, .043, .024, .036), .014)         # cheeks
# the skirt: a web between eight short arms, spread like a pancake that was dropped
r = np.hypot(X, Z); a = np.arctan2(X, Z); arm = np.cos(8 * a); lobe = .5 + .5 * arm; rim = .0610 + .0065 * lobe; drop = -.0100 - .0230 * S(r, .020, .064) - .0040 * lobe * S(r, .03, .06) + .0085 * S(r, .056, .072); thick = .0054 + .0030 * lobe * S(r, .018, .05) - .0022 * S(r, .040, .068)
web = smax(np.abs(Y - drop) - thick, r - rim, .006) * .78; d = smin(d, web, .013)
for i in range(8):                                                             # tips, curled up like slippers
    t = np.arange(8) * np.pi / 4; c, s = np.cos(t[i]), np.sin(t[i]); u, v = X * s + Z * c, X * c - Z * s
    for k in range(6): q = k / 5; ru, ry, rr = .056 + .0125 * np.sin(q * 2.2), -.0352 + .0100 * (1 - np.cos(q * 2.2)), .0064 - .0030 * q; d = smin(d, np.sqrt((u - ru) ** 2 + (Y - ry) ** 2 + v ** 2) - rr, .006)
# the ears are fins
for g in (1, -1):
    x, y, z = X * g - .037, Y - .037, Z + .008; c, s = np.cos(-.62), np.sin(-.62); u, v = x * c - y * s, x * s + y * c; L = .040; t = np.clip(u / L, 0, 1); w = .0160 * np.sin(np.clip(t * .86 + .12, 0, 1) * np.pi) ** .7; bend = .006 * t * t; d = smin(d, (np.sqrt((np.maximum(np.abs(v) - w, 0)) ** 2 + np.maximum(np.abs(z + bend) - .0014 - .0018 * (1 - t), 0) ** 2 + np.maximum(np.abs(u - L / 2) - L / 2, 0) ** 2) - .0024) * .85, .008)
d = smin(d, ell(X, Y - .006, Z - .0455, .0068, .0046, .0050), .006) if False else d
d = gaussian_filter(d, .6); V, F, _, _ = marching_cubes(d, 0); V = V * H + lo; F = F[:, ::-1]
def normals(V):
    f = np.cross(V[F[:, 1]] - V[F[:, 0]], V[F[:, 2]] - V[F[:, 0]]); N = np.zeros_like(V); [np.add.at(N, F[:, i], f) for i in range(3)]; return N / np.maximum(np.linalg.norm(N, axis=1, keepdims=True), 1e-12)
N = normals(V); c0 = V.mean(0)
if ((V - [0, .01, 0]) * N).sum(1).mean() < 0: F = F[:, ::-1]; N = normals(V)
x, y, z = V.T; r = np.hypot(x, z); a = np.arctan2(x, z) % (2 * np.pi); rng = np.random.default_rng(8)
# colours: apricot on top, coral in the folds, cream underneath, freckles
rgb = lambda h: np.array([int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)]) ** 2.2
mix = lambda A, B, k: A + (B - A) * np.asarray(k)[:, None]
C = np.tile(rgb('ee8a63'), (len(V), 1)); C = mix(C, rgb('f6ab7d'), S(y, .010, .058)); C = mix(C, rgb('d8583f'), .75 * S(-y, .006, .034) * S(N[:, 1], -.3, .4)); under = S(-N[:, 1], .15, .65) * S(-y, .010, .026); C = mix(C, rgb('fbdcc0'), .9 * under)
ao = np.clip(map_coordinates(gaussian_filter(d, 5), ((V + N * .009 - lo) / H).T, order=1, mode='nearest') / .008, 0, 1); C = mix(C, C * [.62, .40, .36], .75 * (1 - ao))
sp = np.stack([rng.normal(size=900) for _ in range(3)], 1); sp /= np.linalg.norm(sp, axis=1, keepdims=True); on = cKDTree(V).query(sp * [.05, .045, .047] + [0, .014, 0])[1]; on = on[(V[on, 1] > -.004)]; t = cKDTree(V[on]).query(V)[0]; size = .0011 + .0012 * rng.random(len(on)); w = 1 - S(t / size[cKDTree(V[on]).query(V)[1]], .7, 1.25); face = np.exp(-((x / .030) ** 2 + ((y - .010) / .020) ** 2)) * (z > .02); C = mix(C, rgb('fde3c8'), .55 * w * (1 - face) * S(y, -.004, .012)); 
blush = sum(np.exp(-(((x - g * .0300) / .0085) ** 2 + ((y - .0005) / .0062) ** 2)) for g in (1, -1)) * (z > .012); C = mix(C, rgb('e4573f'), .55 * blush)
fin = S(np.abs(x), .040, .072) * S(y, .024, .036); thin = np.clip(fin * 1.2 + S(r, .045, .066) * .8, 0, 1); C = mix(C, rgb('f7a184'), .6 * fin); arm_ = S(r, .026, .068) * S(-y, -.002, .012); near = np.round(a / (np.pi / 4)) % 8
COL = np.c_[np.clip(C, 0, 1), .15 + .85 * thin]; MOVE = np.c_[fin, arm_, near / 8, S(y, -.012, .058)]; print(len(V), 'points', len(F), 'faces', V.min(0).round(3), V.max(0).round(3))
B_, views, accs = b'', [], []
def push(a, t, target=None, ct=5126):
    global B_; a = np.ascontiguousarray(a); B_ += b'\0' * (-len(B_) % 4); views.append(dict(buffer=0, byteOffset=len(B_), byteLength=a.nbytes, **(dict(target=target) if target else {}))); acc = dict(bufferView=len(views) - 1, componentType=ct, count=len(a), type=t)
    if t == 'VEC3' and ct == 5126: acc.update(min=a.min(0).tolist(), max=a.max(0).tolist())
    B_ += a.tobytes(); accs.append(acc); return len(accs) - 1
at = dict(POSITION=push(V.astype('<f4'), 'VEC3', 34962), NORMAL=push(N.astype('<f4'), 'VEC3', 34962), COLOR_0=push((COL * 255).round().astype('u1'), 'VEC4', 34962, 5121), _MOVE=push(MOVE.astype('<f4'), 'VEC4', 34962)); accs[at['COLOR_0']]['normalized'] = True; ix = push(F.astype('<u4').ravel(), 'SCALAR', 34963, 5125)
g = dict(asset=dict(version='2.0', generator='make_octopus.py'), scene=0, scenes=[dict(nodes=[0])], nodes=[dict(name='Octopus', mesh=0)], meshes=[dict(name='Octopus', primitives=[dict(attributes=at, indices=ix, material=0)])], materials=[dict(name='octopus', pbrMetallicRoughness=dict(metallicFactor=0, roughnessFactor=.45))], buffers=[dict(byteLength=len(B_))], bufferViews=views, accessors=accs)
j = json.dumps(g, separators=(',', ':')).encode(); j += b' ' * (-len(j) % 4); B_ += b'\0' * (-len(B_) % 4); open(OUT, 'wb').write(struct.pack('<III', 0x46546C67, 2, 28 + len(j) + len(B_)) + struct.pack('<II', len(j), 0x4E4F534A) + j + struct.pack('<II', len(B_), 0x004E4942) + B_)
