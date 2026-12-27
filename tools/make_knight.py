"""The knight who cannot take his helmet off: soidev's armour (CC BY, credited), brought to life.

Sketchfab only has him as three statues in three poses. Every plate is the same piece of steel in all three, so the way it
moved from one pose to the next gives its bone, and where two of them agree is the joint. From that: a clean skeleton
(rest = standing straight, every bone unrotated, so in the game a bone's quaternion IS its turn), weights for the leather
and cloth, and steel the colour of steel.

    python3 tools/fetch_sketchfab.py get 7e8485a272784e6cb3b5bda68ff319fa knight      (+ the 4K textures from its gltf zip into assets_src/sketchfab/knight_tex)
    python3 tools/make_knight.py  &&  node tools/pack_glb.mjs public/assets/models/knight.glb
"""
import io, json, os, struct, sys, numpy as np, cv2
from scipy.optimize import least_squares, nnls
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import connected_components
from scipy.spatial import cKDTree
from scipy.spatial.transform import Rotation as Rot
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); SRC = f'{ROOT}/assets_src/sketchfab'; OUT = f'{ROOT}/public/assets/models/knight.glb'
nz = lambda v: np.asarray(v, float) / np.linalg.norm(v)

# ---------------------------------------------------------------- the three statues
b = open(f'{SRC}/knight.glb', 'rb').read(); n_ = struct.unpack('<I', b[12:16])[0]; J = json.loads(b[20:20 + n_]); BIN = b[20 + n_ + 8:]
def acc(i):
    a = J['accessors'][i]; v = J['bufferViews'][a['bufferView']]; c = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4}[a['type']]; t = np.dtype({5126: '<f4', 5125: '<u4', 5123: '<u2', 5121: 'u1'}[a['componentType']]); o = v.get('byteOffset', 0) + a.get('byteOffset', 0); s = v.get('byteStride') or t.itemsize * c
    return np.stack([np.frombuffer(BIN, t, a['count'], o + k * t.itemsize) for k in range(c)], 1) if s == t.itemsize * c and c == 1 else np.ndarray((a['count'], c), t, BIN, o, (s, t.itemsize)).copy()
par = {c: i for i, x in enumerate(J['nodes']) for c in x.get('children', [])}
def world(i):
    M = np.eye(4)
    while i is not None:
        x = J['nodes'][i]; m = np.array(x['matrix'], float).reshape(4, 4).T if 'matrix' in x else np.eye(4)
        if 'matrix' not in x: m[:3, :3] = Rot.from_quat(x.get('rotation', [0, 0, 0, 1])).as_matrix() * np.array(x.get('scale', [1, 1, 1])); m[:3, 3] = x.get('translation', [0, 0, 0])
        M = m @ M; i = par.get(i)
    return M
P, UV, F, KIND, NRM = [], None, None, None, None
for pose in ((10, 11), (4, 5), (7, 8)):                                      # node pairs (cloth, metal); the first one is the pose we work from
    ps, us, fs, ks, ns, off = [], [], [], [], [], 0
    for k, i in enumerate(pose):
        p = J['meshes'][J['nodes'][i]['mesh']]['primitives'][0]; W_ = world(i); v = acc(p['attributes']['POSITION']) @ W_[:3, :3].T + W_[:3, 3]; q = acc(p['attributes']['NORMAL']) @ W_[:3, :3].T; ps.append(v / 100); ns.append(q / np.linalg.norm(q, axis=1, keepdims=True)); us.append(acc(p['attributes']['TEXCOORD_0'])); fs.append(acc(p['indices']).reshape(-1, 3).astype(int) + off); ks.append(np.full(len(v), k)); off += len(v)
    P.append(np.concatenate(ps))
    if F is None: UV, F, KIND, NRM = np.concatenate(us), np.concatenate(fs), np.concatenate(ks), np.concatenate(ns)
# ---------------------------------------------------------------- pieces that are one piece
_, first, key = np.unique(np.round(P[0] * 100, 4), axis=0, return_index=True, return_inverse=True); key = key.ravel(); n = len(first); X = [p[first] for p in P]
f = key[F]; e = np.concatenate([f[:, :2], f[:, 1:]]); _, part = connected_components(coo_matrix((np.ones(len(e)), (e[:, 0], e[:, 1])), (n, n)), False)
def fit(A, B):
    a, b = A.mean(0), B.mean(0); U, _, Vt = np.linalg.svd((A - a).T @ (B - b)); R = Vt.T @ np.diag([1, 1, np.sign(np.linalg.det(Vt.T @ U.T))]) @ U.T; return R, b - R @ a
def miss(T, I): return np.max([np.linalg.norm(X[0][I] @ R.T + t - X[k + 1][I], axis=1) for k, (R, t) in enumerate(T)], 0)
plates = []
for c in np.argsort(-np.bincount(part)):
    I = np.where(part == c)[0]
    if len(I) < 6 or np.linalg.svd(X[0][I] - X[0][I].mean(0), compute_uv=False)[1] < 1e-3: continue
    T = [fit(X[0][I], X[k][I]) for k in (1, 2)]
    if miss(T, I).max() > 2e-4: continue
    same = next((q for q in plates if miss(q['T'], I).max() < 6e-4), None)
    if same: same['I'] = np.r_[same['I'], I]
    else: plates.append(dict(T=T, I=I))
for q in plates: q['c'] = X[0][q['I']].mean(0); q['n'] = len(q['I'])
def plate(at, size=None):                                                     # the plate group nearest to a place on the statue (cm)
    d = [np.linalg.norm(q['c'] * 100 - at) + (0 if size is None or abs(q['n'] - size) < size * .25 else 50) for q in plates]; return plates[int(np.argmin(d))]
def soft(at, r):                                                              # a bone under cloth: of many small patches near a place, the one most others move along with
    near = np.where(np.linalg.norm(X[0] - np.array(at) / 100, axis=1) < r)[0]; free = near[~np.isin(near, np.concatenate([q['I'] for q in plates]))]; tr = cKDTree(X[0][free]); best = None
    for s_ in np.random.default_rng(1).choice(free, min(140, len(free)), replace=False):
        I = free[tr.query(X[0][s_], min(24, len(free)))[1]]; T = [fit(X[0][I], X[k][I]) for k in (1, 2)]
        for _ in range(5):
            J_ = free[miss(T, free) < .0025]
            if len(J_) < 12: break
            T = [fit(X[0][J_], X[k][J_]) for k in (1, 2)]
        else:
            if best is None or len(J_) > len(best['I']): best = dict(T=T, I=J_, c=X[0][J_].mean(0), n=len(J_), soft=True)
    print('  under the cloth at', at, len(best['I']), 'points of', len(free)); return best
FING = lambda *a: [[plate(x, None) for x in f_] for f_ in a]
B = dict(chest=plate((.3, 127.5, -2.7), 3419), head=plate((0, 169.8, 3.2), 1910), belt=plate((0, 112.7, 13.6), 120),
  armL=plate((23, 143.2, -7.9), 1412), armR=plate((-24.5, 146.3, -12.4), 1342), foreL=plate((23.6, 121.6, 9.3), 147), foreR=plate((-33, 121.6, -14.5), 147), handL=plate((15.2, 122.4, 22.5), 364), handR=plate((-26.1, 111.1, -5.8), 364),
  copL=plate((35.7, 120.7, -7.1), 97), copR=plate((-42, 134, -28), 97), copinL=plate((27.8, 122.2, -3.2), 196), copinR=plate((-34.9, 130.1, -24.2), 196), cuffL=plate((20, 123.3, 16.7), 58), cuffR=plate((-30.3, 117.5, -7.6), 58), cuffinL=plate((19.1, 121.5, 14.5), 32), cuffinR=plate((-29.5, 117.6, -10.5), 32),
  calfL=plate((8.5, 36.7, -9.8), 1059), calfR=plate((-11.6, 36.7, -9.8), 1060), footL=plate((8.6, -1.3, .5), 310), footR=plate((-16.1, -1.3, -.5), 310),
  tassetF=plate((0, 91, 14.2), 162), tassetL=plate((20.1, 91.9, 5.2), 146), tassetR=plate((-20, 89.7, 5.2), 294), sideL=plate((17.2, 109.3, 1.9), 351), sideR=plate((-17.1, 111.9, 1.2), 120),
  thighL=soft((11, 74, -5), .30), thighR=soft((-12, 74, -5), .30), kneeL=soft((10, 60, 3), .12), kneeR=soft((-12, 60, 3), .12), neck=soft((4, 158, -1), .09), lameL=soft((14, 131, -19), .12), lameR=soft((-15, 139, -27), .12))
fl = FING([(9.1, 125.4, 25.6), (7, 124.1, 21.9), (9.6, 124.7, 19.1)], [(9.9, 122.2, 26.8), (7.4, 120.6, 23), (9.9, 121, 19.5)], [(10.5, 119.2, 26.3), (8.1, 118, 22.6), (10.4, 119, 19.4)], [(11.1, 116.6, 24.8), (9.9, 116, 21.6), (11.4, 117.2, 19.3)], [(14.3, 127.4, 18), (12, 130, 18.8), (10.1, 131.8, 20.1)])
fr_ = FING([(-19.9, 109, -2.3), (-17.9, 111.3, -5.4), (-20.2, 114.3, -5.8)], [(-21.3, 106.5, -4.2), (-19, 108.7, -7.7), (-21.2, 112.1, -8.6)], [(-22.3, 105.5, -6.9), (-20.1, 107.7, -10), (-22.1, 111.2, -10.3)], [(-23.3, 105.4, -9.8), (-22.2, 107.8, -12), (-23.3, 110.6, -11.9)], [(-23.7, 116.7, -3.6), (-20.4, 114.9, -1.7), (-17.6, 112.5, -1.9)])
for s, H in (('L', fl), ('R', fr_)):
    for i, ch in enumerate(H):
        for k, q in enumerate(ch): B[f'f{i}{k}{s}'] = q
# ---------------------------------------------------------------- joints: where two bones agree in every pose
def joint(a, b, x0, mu=.03):
    A_ = [Ra - Rb for (Ra, _), (Rb, _) in zip(a['T'], b['T'])] + [mu * np.eye(3)]; y = [tb - ta for (_, ta), (_, tb) in zip(a['T'], b['T'])] + [mu * np.array(x0)]; return np.linalg.lstsq(np.concatenate(A_), np.concatenate(y), rcond=None)[0]
def cost(z):                                                                 # the pelvis has no plate of its own: it is what both hips and the waist agree on
    hl, hr, w = z[:3], z[3:6], z[6:9]; o = []
    for k in range(2):
        R, t = Rot.from_rotvec(z[9 + 6 * k:12 + 6 * k]).as_matrix(), z[12 + 6 * k:15 + 6 * k]
        for p, q in ((hl, 'thighL'), (hr, 'thighR'), (w, 'chest')): Rb, tb = B[q]['T'][k]; o.append(R @ p + t - Rb @ p - tb)
    return np.concatenate(o + [.1 * (hl - [.092, .945, -.012]), .1 * (hr - [-.104, .945, -.012]), .05 * (w - [0, 1.06, -.02]), [.3 * (hl[1] - hr[1])]])
z = np.r_[.092, .945, -.012, -.104, .945, -.012, 0, 1.06, -.02]
for R, t in B['belt']['T']: z = np.r_[z, Rot.from_matrix(R).as_rotvec(), t]
z = least_squares(cost, z).x; HIP = dict(L=z[:3], R=z[3:6]); print('hips and waist agree to', round(np.sqrt((cost(z)[:18] ** 2).mean()) * 1000, 2), 'mm')
B['pelvis'] = dict(T=[(Rot.from_rotvec(z[9 + 6 * k:12 + 6 * k]).as_matrix(), z[12 + 6 * k:15 + 6 * k]) for k in range(2)], I=B['belt']['I'], c=(z[:3] + z[3:6]) / 2, soft=True)
bone = [('pelvis', None, B['pelvis']['c']), ('chest', 'pelvis', z[6:9]), ('neck', 'chest', joint(B['chest'], B['neck'], (0, 1.555, -.055))), ('head', 'neck', joint(B['neck'], B['head'], (0, 1.609, -.035)))]
for g, s in ((1, 'L'), (-1, 'R')):
    j = lambda a, b, x: joint(B[a + s] if a != 'chest' else B[a], B[b + s], x); sh = j('chest', 'arm', (.177 * g, 1.495, -.097)); el = j('arm', 'fore', (.31, 1.209, -.052) if g > 0 else (-.385, 1.32, -.261)); wr = j('fore', 'hand', (.194, 1.226, .159) if g > 0 else (-.297, 1.175, -.087)); kn = j('calf', 'thigh', (.091 * g, .565, -.04)); an = j('calf', 'foot', (.077 if g > 0 else -.115, .14, -.075))
    bone += [(a + s, p + (s if p not in ('chest', 'pelvis') else ''), x) for a, p, x in (('arm', 'chest', sh), ('fore', 'arm', el), ('hand', 'fore', wr), ('thigh', 'pelvis', HIP[s]), ('calf', 'thigh', kn), ('foot', 'calf', an), ('cop', 'arm', el), ('copin', 'arm', el), ('cuff', 'fore', wr), ('cuffin', 'fore', wr), ('knee', 'thigh', kn), ('lame', 'chest', sh))]
    for i in range(5):
        p = 'hand' + s
        for k in range(3): a = f'f{i}{k}{s}'; bone.append((a, p, joint(B[p], B[a], B[a]['c'] + [0, 0, -.012]))); p = a
for a in ('tassetF', 'tassetL', 'tassetR', 'sideL', 'sideR'): bone.append((a, 'pelvis', joint(B['belt'] if a == 'tassetF' else B['chest'], B[a], B[a]['c'] + [0, .05, 0])))
face = np.argmax(np.bincount(part[B['head']['I']])); face = np.where(part == face)[0]; B['visor'] = dict(T=B['head']['T'], I=face, c=X[0][face].mean(0)); B['head']['I'] = np.setdiff1d(B['head']['I'], face)      # the faceplate: its hinge has rusted, but not quite shut
q = X[0][face]; bone.append(('visor', 'head', np.array([0, q[:, 1].max() - .035, q[:, 2].min() + .02])))
if '-ratios' in sys.argv:
    rel = lambda a, b_, k: Rot.from_matrix(B[a]['T'][k][0].T @ B[b_]['T'][k][0]).as_rotvec()
    for a, p_, c_ in [(x + s, y + s if y not in ('chest', 'pelvis') else y, w + s) for s in 'LR' for x, y, w in (('cop', 'arm', 'fore'), ('copin', 'arm', 'fore'), ('cuff', 'fore', 'hand'), ('cuffin', 'fore', 'hand'), ('knee', 'thigh', 'calf'), ('lame', 'chest', 'arm'), ('tasset', 'pelvis', 'thigh'), ('side', 'pelvis', 'thigh'), ('side', 'chest', 'thigh'))] + [('tassetF', 'pelvis', 'thighL'), ('tassetF', 'pelvis', 'thighR')]: print('  ', a, 'between', p_, c_, [(round(float(np.dot(rel(p_, a, k), rel(p_, c_, k)) / (np.linalg.norm(rel(p_, c_, k)) ** 2 + 1e-9)), 2), round(float(np.degrees(np.linalg.norm(rel(p_, c_, k)))))) for k in (0, 1)])
name = [q[0] for q in bone]; ix = {a: i for i, a in enumerate(name)}; up = [ix.get(q[1], -1) for q in bone]; J0 = np.array([q[2] for q in bone]); N = len(bone); print(N, 'bones')
# ---------------------------------------------------------------- weights: steel belongs whole to one bone; leather, mail and cloth are solved
W = np.zeros((n, N), np.float32); done = np.zeros(n, bool)
for i, a in enumerate(name):
    if not B[a].get('soft'): W[B[a]['I'], i] = 1; done[B[a]['I']] = True
todo = np.where(~done)[0]; D = np.stack([cKDTree(X[0][B[a]['I']]).query(X[0][todo])[0] for a in name], 1); Y = np.stack([np.concatenate([X[0][todo] @ R.T + t for R, t in B[a]['T']], 1) for a in name], 1); goal = np.concatenate([X[1][todo], X[2][todo]], 1); fing = np.array([a[0] == 'f' and a[1].isdigit() for a in name]); hands = np.minimum(D[:, ix['handL']], D[:, ix['handR']]); err = []
# his left and his right were cut from one pattern: a stitch and its twin have the same place in the picture and the same weights, so both are asked together
twin = np.full(len(todo), -1); size_ = np.bincount(part); uv0 = UV[first][todo] % 1; tr = cKDTree(uv0)
for q in range(len(todo)):
    c = [k for k in tr.query_ball_point(uv0[q], 3e-4) if part[todo[k]] != part[todo[q]] and size_[part[todo[k]]] == size_[part[todo[q]]]]
    if c: twin[q] = min(c, key=lambda k: np.linalg.norm(uv0[k] - uv0[q]))
other = np.array([ix.get(a[:-1] + dict(L='R', R='L').get(a[-1], a[-1]), i) for i, a in enumerate(name)]); print(int((twin >= 0).sum()), 'of', len(todo), 'have a twin')
for q in range(len(todo)):
    k = twin[q]; d = D[q] if k < 0 else np.maximum(D[q], D[k][other]); far = hands[q] if k < 0 else max(hands[q], hands[k]); d = d + np.where(fing & (far > .12), 9, 0); c = np.argsort(d)[:9]; c = c[d[c] < .30 + d[c[0]]]; E_ = [(Y[q, c] - goal[q]).T] + ([(Y[k, other[c]] - goal[k]).T] if k >= 0 else [])
    w, _ = nnls(np.concatenate(E_ + [np.full((1, len(c)), 10), .004 * np.diag(.15 + 3 * d[c])]), np.r_[np.zeros(6 * len(E_)), 10, np.zeros(len(c))]); w /= max(w.sum(), 1e-9); w[np.argsort(-w)[4:]] = 0; w[w < .012] = 0; w /= w.sum(); W[todo[q], c] = w; err.append(np.linalg.norm((w @ Y[q, c] - goal[q]).reshape(2, 3), axis=1).max())
err = np.array(err)
if '-worst' in sys.argv:
    for c in sorted(np.unique(part[todo]), key=lambda c: -err[part[todo] == c].sum())[:14]: I = part[todo] == c; print('  piece at', (X[0][todo[I]].mean(0) * 100).round(0), 'points', int(I.sum()), 'median mm', round(np.median(err[I]) * 1000, 1), 'max', round(err[I].max() * 1000, 1), 'bones', [name[k] for k in np.argsort(-W[todo[I]].sum(0))[:4]])
print('leather and cloth within', round(np.median(err) * 1000, 2), 'mm (95%:', round(np.quantile(err, .95) * 1000, 1), 'mm)')
for c in np.unique(part[todo]):                                               # one plate at his left hip hangs by itself in the statues; here it goes with the one above it
    I = part[todo] == c
    if np.median(err[I]) > .010: k = todo[I]; W[k] = 0; W[k, int(np.argmin([cKDTree(X[0][B[a]['I']]).query(X[0][k])[0].min() if not B[a].get('soft') else 9 for a in name]))] = 1; print('  whole:', (X[0][k].mean(0) * 100).round(0), 'to', name[int(np.argmax(W[k[0]]))])
for c in np.unique(part[todo]):                                               # a rivet does not stretch
    I = np.where(part == c)[0]
    if len(I) < 70: m = W[I].mean(0); m[np.argsort(-m)[4:]] = 0; W[I] = m / m.sum()
# ---------------------------------------------------------------- at rest: straight, arms hanging, palms in, fingers a little curled
def frame(y, x): y = nz(y); x = np.asarray(x, float); x = nz(x - y * np.dot(x, y)); return np.stack([x, y, np.cross(x, y)], 1)
def half(A, C, t): return A @ Rot.from_rotvec(Rot.from_matrix(A.T @ C).as_rotvec() * t).as_matrix()
G = {a: np.eye(3) for a in name}
for g, s in ((1, 'L'), (-1, 'R')):
    j = lambda a: J0[ix[a + s]]; sh, el, wr = j('arm'), j('fore'), j('hand'); hinge = np.cross(wr - el, el - sh); side = np.array([1, 0, 0.])
    G['arm' + s] = frame((.155 * g, -1, .02), side) @ frame(el - sh, hinge).T; G['fore' + s] = frame((.03 * g, -1, .24), side) @ frame(wr - el, hinge).T
    kn = [J0[ix[f'f{i}0{s}']] for i in range(4)]; line = nz(kn[0] - kn[3]); H = frame((0, -1, .20), (0, 0, 1)); G['hand' + s] = H @ frame(np.mean(kn, 0) - wr, line).T
    for i in range(5):
        a = [f'f{i}{k}{s}' for k in range(3)]; p = [J0[ix[x]] for x in a]; p.append(p[2] + (B[a[2]]['c'] - p[2]) * 1.9)
        for k in range(3):
            if i == 4: G[a[k]] = G['hand' + s]; continue
            t = np.radians([10, 27, 41][k]); G[a[k]] = frame(H @ [0, np.cos(t), 0] - g * side * np.sin(t), (0, 0, 1)) @ frame(p[k + 1] - p[k], line).T
    hp, kj, an = j('thigh'), j('calf'), j('foot'); G['thigh' + s] = Rot.align_vectors([[.015 * g, -1, -.04]], [nz(kj - hp)])[0].as_matrix(); G['calf' + s] = Rot.align_vectors([[0, -1, -.075]], [nz(an - kj)])[0].as_matrix()
    so = X[0][B['foot' + s]['I']]; vt = np.linalg.svd(so - so.mean(0), full_matrices=False)[2]; toe, uu = vt[0] * np.sign(vt[0][2]), vt[2] * np.sign(vt[2][1]); fw = nz((.11 * g, 0, 1)); G['foot' + s] = np.stack([np.cross([0, 1, 0], fw), [0, 1, 0], fw], 1) @ np.stack([np.cross(uu, toe), uu, toe], 1).T
    G['knee' + s] = half(G['thigh' + s], G['calf' + s], .6); G['cuff' + s] = half(G['fore' + s], G['hand' + s], .26); G['cuffin' + s] = half(G['fore' + s], G['hand' + s], .5); G['cop' + s] = half(G['arm' + s], G['fore' + s], .5); G['copin' + s] = half(G['arm' + s], G['fore' + s], .4); G['lame' + s] = half(np.eye(3), G['arm' + s], .9)
M = np.stack([G[a] for a in name]); JR = np.zeros((N, 3))
for i in range(N): JR[i] = J0[i] if up[i] < 0 else JR[up[i]] + M[up[i]] @ (J0[i] - J0[up[i]])
V = np.einsum('vn,nij,vj->vi', W, M, X[0]) + W @ (JR - np.einsum('nij,nj->ni', M, J0)); NR = np.einsum('vn,nij,vj->vi', W[key], M, NRM); NR /= np.linalg.norm(NR, axis=1, keepdims=True)
sole = min(V[W[:, ix['footL']] > .9][:, 1].min(), V[W[:, ix['footR']] > .9][:, 1].min()); V[:, 1] -= sole; JR[:, 1] -= sole; print('he is', round(V[:, 1].max(), 3), 'm tall')
# ---------------------------------------------------------------- steel the colour of steel, cloth dyed with madder
T_ = f'{SRC}/knight_tex'; SIZE = 2048
lin = lambda c: np.where(c <= .04045, c / 12.92, ((c + .055) / 1.055) ** 2.4); srgb = lambda c: np.where(c <= .0031308, c * 12.92, 1.055 * np.clip(c, 0, 1) ** (1 / 2.4) - .055)
def load(f_): im = cv2.imread(f'{T_}/{f_}', cv2.IMREAD_UNCHANGED); return cv2.resize(im, (SIZE, SIZE), interpolation=cv2.INTER_AREA).astype(np.float32) / 255
def webp(im, q): ok, b_ = cv2.imencode('.webp', np.clip(im * 255 + .5, 0, 255).astype(np.uint8), [cv2.IMWRITE_WEBP_QUALITY, q]); return b_.tobytes()
m = load('Armour_Metal_Battered_baseColor.png'); a = m[..., 3:]; c = lin(m[..., 2::-1]); g_ = c.mean(-1, keepdims=True); rust = np.clip((c[..., :1] - c[..., 2:]) / (g_ + 1e-4) * 1.6 - .12, 0, 1); steel = np.clip(g_ / .075, 0, 2.2) ** .62 * np.array([.500, .495, .490]); c = steel * (1 - rust) + np.clip(c * 3.6, 0, .6) * rust; metal = np.concatenate([srgb(np.clip(c, 0, .82))[..., ::-1], a], -1)
mr = load('Armour_Metal_Battered_metallicRoughness.png')[..., :3]; ao = load('Armour_Metal_Clean_metallicRoughness.png')[..., 2:3]; mr[..., 0] = np.clip(mr[..., 0] * 1.12, 0, 1); mr[..., 1] = np.clip(mr[..., 1] * .82 + rust[..., 0] * .18, .16, 1); mr[..., 2] = np.clip(ao[..., 0] / np.quantile(ao, .9), 0, 1)
k = load('Armour_Cloth_Battered_baseColor.jpeg'); c = lin(k[..., ::-1]); g_ = c.mean(-1, keepdims=True); warm = c[..., 2:] / (c[..., :1] + 1e-4)
hide = np.zeros((SIZE, SIZE), np.uint8); lim = [ix[a + s] for s in 'LR' for a in ('foot', 'calf', 'knee', 'hand', 'cuff', 'cuffin')] + [i for i, a in enumerate(name) if a[0] == 'f' and a[1].isdigit()]; big = {q for q in np.unique(part) if (part == q).sum() > 150 and W[part == q][:, lim].sum(1).mean() > .6}      # boots and gloves are leather, whatever their colour says
cv2.fillPoly(hide, [np.round((UV[t] - np.floor(UV[t].mean(0))) * SIZE).astype(np.int32) for t in F if KIND[t[0]] == 0 and part[key[t[0]]] in big], 255); print('leather:', [(int((part == q).sum()), round(float(W[part == q][:, lim].sum(1).mean()), 2)) for q in np.unique(part) if (part == q).sum() > 600], round(float(hide.mean() / 255), 3)); hide = cv2.dilate(hide, np.ones((9, 9), np.uint8)); hide = cv2.GaussianBlur(hide, (0, 0), 1.5)[..., None] / 255.
dark = np.clip((.034 - g_) / .012, 0, 1) * np.clip((.42 - warm) / .15, 0, 1) * np.clip((c[..., 1:2] / (c[..., :1] + 1e-4) - .40) / .06, 0, 1) * (1 - hide); dark = cv2.GaussianBlur(dark[..., 0], (0, 0), 1.2)[..., None]          # wool, not leather: browner, darker, greener
dye = np.clip(g_ / .016, .25, 3.2) ** .75 * np.array([.118, .0165, .0135]); hose = np.clip((c[..., 1:2] / (c[..., :1] + 1e-4) - .53) / .05, 0, 1); hose = cv2.GaussianBlur(cv2.medianBlur((hose[..., 0] * 255).astype(np.uint8), 81), (0, 0), 3)[..., None] / 255.; dye = dye * (1 - hose) + np.clip(g_ / .010, .3, 2.5) ** .8 * np.array([.030, .027, .026]) * hose; cl = np.clip(c * (1 - dark) * (1.25 + .75 * hide) + dye * dark, 0, 1); cloth = srgb(cl)[..., ::-1]
cm = load('Armour_Cloth_Battered_metallicRoughness.png')[..., :3]
img = dict(cloth=webp(cloth, 88), clothN=webp(load('Armour_Cloth_Battered_normal.png')[..., :3], 90), clothM=webp(cm, 86), metal=webp(metal, 88), metalN=webp(load('Armour_Metal_Battered_normal.png')[..., :3], 90), metalM=webp(mr, 86)); print({q: len(v) // 1024 for q, v in img.items()}, 'KB')
if '-look' in sys.argv: cv2.imwrite(sys.argv[-1], np.hstack([cv2.resize((x * 255).astype(np.uint8)[..., :3], (900, 900)) for x in (metal, cloth)]))
# ---------------------------------------------------------------- one file
out = io.BytesIO(); views, accs = [], []
def view(b_, target=None): out.write(b'\0' * (-out.tell() % 4)); views.append(dict(buffer=0, byteOffset=out.tell(), byteLength=len(b_), **(dict(target=target) if target else {}))); out.write(b_); return len(views) - 1
def put(a, t, target=None, box=False):
    a = np.ascontiguousarray(a); accs.append(dict(bufferView=view(a.tobytes(), target), componentType={'f': 5126, 'u1': 5121, 'u4': 5125}[{'<f4': 'f', '|u1': 'u1', '<u4': 'u4'}[a.dtype.str]], count=len(a), type=t, **(dict(min=a.min(0).tolist(), max=a.max(0).tolist()) if box else {}))); return len(accs) - 1
order = np.argsort(-W, 1)[:, :4]; wt = np.take_along_axis(W, order, 1); wt /= wt.sum(1, keepdims=True); order = np.where(wt > 0, order, 0); prims = []
for k_ in (0, 1):
    I = np.where(KIND == k_)[0]; m_ = np.full(len(KIND), -1); m_[I] = np.arange(len(I)); q = F[KIND[F[:, 0]] == k_]; prims.append(dict(attributes=dict(POSITION=put(V[key[I]].astype('<f4'), 'VEC3', 34962, True), NORMAL=put(NR[I].astype('<f4'), 'VEC3', 34962), TEXCOORD_0=put(UV[I].astype('<f4'), 'VEC2', 34962), JOINTS_0=put(order[key[I]].astype('u1'), 'VEC4', 34962), WEIGHTS_0=put(wt[key[I]].astype('<f4'), 'VEC4', 34962)), indices=put(m_[q].astype('<u4').reshape(-1, 1), 'SCALAR', 34963), material=k_))
ibm = np.tile(np.eye(4), (N, 1, 1)); ibm[:, :3, 3] = -JR; ib = put(ibm.transpose(0, 2, 1).reshape(N, 16).astype('<f4'), 'MAT4'); im = list(img)
nodes = [dict(name=a, translation=(JR[i] - (JR[up[i]] if up[i] >= 0 else 0)).round(6).tolist(), **(dict(children=[k_ for k_ in range(N) if up[k_] == i]) if i in up else {})) for i, a in enumerate(name)]; nodes += [dict(name=q, mesh=k_, skin=0) for k_, q in enumerate(('Cloth', 'Metal'))]; nodes.append(dict(name='Knight', children=[0, N, N + 1]))
tex = lambda q: dict(index=im.index(q)); mat = [dict(name=q, doubleSided=True, pbrMetallicRoughness=dict(baseColorTexture=tex(q), metallicRoughnessTexture=tex(q + 'M')), normalTexture=tex(q + 'N'), occlusionTexture=tex(q + 'M'), **(dict(alphaMode='MASK', alphaCutoff=.5) if q == 'metal' else {})) for q in ('cloth', 'metal')]
G_ = dict(asset=dict(version='2.0', generator='tools/make_knight.py', copyright='armour by soidev, CC BY 4.0'), extensionsUsed=['EXT_texture_webp'], extensionsRequired=['EXT_texture_webp'], scene=0, scenes=[dict(nodes=[N + 2])], nodes=nodes, meshes=[dict(name=q, primitives=[prims[i]]) for i, q in enumerate(('Cloth', 'Metal'))], skins=[dict(joints=list(range(N)), inverseBindMatrices=ib, skeleton=0)], materials=mat, samplers=[dict(magFilter=9729, minFilter=9987)],
  images=[dict(name=q, mimeType='image/webp', bufferView=view(img[q])) for q in im], textures=[dict(sampler=0, extensions=dict(EXT_texture_webp=dict(source=i))) for i in range(len(im))], accessors=accs)
out.write(b'\0' * (-out.tell() % 4)); G_['bufferViews'] = views; G_['buffers'] = [dict(byteLength=out.tell())]; js = json.dumps(G_, separators=(',', ':')).encode(); js += b' ' * (-len(js) % 4); data = out.getvalue()
open(OUT, 'wb').write(struct.pack('<4sII', b'glTF', 2, 28 + len(js) + len(data)) + struct.pack('<I4s', len(js), b'JSON') + js + struct.pack('<I4s', len(data), b'BIN\0') + data); print('wrote', OUT, os.path.getsize(OUT) // 1024, 'KB')
