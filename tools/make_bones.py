"""The skeleton dog: which bone is which, and where they turn.  tools/thin_bones.mjs (ahnaftauseef's wolf, CC BY) -> assets_src/soldier/dog.npz for tools/blender/build_dog.py"""
import os, numpy as np
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import connected_components
from scipy.spatial import cKDTree
R = os.path.dirname(os.path.dirname(os.path.abspath(__file__))) + '/assets_src/soldier/'; b = open(R + 'bones.bin', 'rb').read(); nv, nf = np.frombuffer(b, '<i4', 2); v = np.frombuffer(b, '<f4', nv * 3, 8).reshape(-1, 3).astype(float); f = np.frombuffer(b, '<u4', nf * 3, 8 + nv * 12).reshape(-1, 3).astype(int)
e = np.r_[f[:, :2], f[:, 1:]]; n, isl = connected_components(coo_matrix((np.ones(len(e)), (e[:, 0], e[:, 1])), (nv, nv)), False); cnt = np.bincount(isl); C = np.array([v[isl == i].mean(0) for i in range(n)]); lo = np.array([v[isl == i].min(0) for i in range(n)]); hi = np.array([v[isl == i].max(0) for i in range(n)]); inner = np.where(C[:, 0] > 0, lo[:, 0], -hi[:, 0])
D_ = nv / 60488; name = [None] * n; big = np.argsort(-cnt); skull = [i for i in big if C[i, 2] > .6 and C[i, 1] > .85 and cnt[i] > 2000 * D_]; skull.sort(key=lambda i: -C[i, 1]); name[skull[0]] = 'head'; name[skull[1]] = 'jaw'
for i in range(n):
    if name[i]: continue
    x, y, z = C[i]; s = 'L' if x > 0 else 'R'
    if y > .84 and z > .62: name[i] = 'head' if y > .93 else 'jaw'; continue                         # teeth
    if inner[i] > .05 and z > .2: name[i] = ('scap' if y > .66 else 'hum' if y > .46 else 'rad' if y > .17 else 'toe' if y < .045 and z > .355 else 'can') + s
    elif inner[i] > .05 and z < -.2: name[i] = ('fem' if y > .45 else 'tib' if y > .235 else 'toeb' if y < .045 and z > -.535 else 'met') + s
line = [i for i in range(n) if name[i] is None and cnt[i] >= 40 * D_]; spine = lambda i: abs(C[i, 0]) < .02 and cnt[i] > 330 * D_ and C[i, 1] > .7
nk = sorted([i for i in line if spine(i) and C[i, 2] > .415], key=lambda i: C[i, 2]); lu = sorted([i for i in line if spine(i) and -.30 < C[i, 2] < -.105], key=lambda i: -C[i, 2]); tl = sorted([i for i in line if abs(C[i, 0]) < .03 and C[i, 2] < -.42 and hi[i, 1] < .86], key=lambda i: -C[i, 2])
for k, i in enumerate(nk): name[i] = f'n{k}'
for k, i in enumerate(lu): name[i] = f'l{k}'
for k, i in enumerate(tl): name[i] = f't{min(k // 2, 7)}'
for i in line:
    if name[i] is None: name[i] = 'chest' if C[i, 2] > -.105 else 'root'
big_ = [i for i in range(n) if name[i]]; T = cKDTree(np.concatenate([v[isl == i] for i in big_])); own = np.concatenate([[i] * cnt[i] for i in big_])
for i in range(n):                                                               # crumbs go with whatever they lie on
    if name[i] is None: d, j = T.query(v[isl == i]); name[i] = name[np.bincount(own[j]).argmax()]
names = sorted(set(name)); of = {k: np.isin(isl, [i for i in range(n) if name[i] == k]) for k in names}; print({k: int(m.sum()) for k, m in of.items()})
def joint(a, b, k=60): A, B = v[of[a]], v[of[b]]; d, j = cKDTree(B).query(A); o = np.argsort(d)[:k]; return (A[o].mean(0) + B[j[o]].mean(0)) / 2
NK, LU, TL = [f'n{k}' for k in range(len(nk))], [f'l{k}' for k in range(len(lu))], [f't{k}' for k in range(8) if f't{k}' in of]; J, P = {}, {}
root = v[of['root']]; J['root'] = np.array([0, .80, -.36]); P['root'] = ''
chain = ['root'] + LU[::-1] + ['chest'] + NK + ['head']
for a, b_ in zip(chain, chain[1:]): J[b_] = joint(a, b_) * [0, 1, 1]; P[b_] = a
j = v[of['jaw']]; J['jaw'] = j[np.argsort(j[:, 2])[:80]].mean(0) * [0, 1, 1]; P['jaw'] = 'head'
for a, b_ in zip(['root'] + TL, TL): J[b_] = joint(a, b_) * [0, 1, 1]; P[b_] = a
for s in 'LR':
    sc = v[of['scap' + s]]; J['scap' + s] = sc[np.argsort(-sc[:, 1])[:60]].mean(0); P['scap' + s] = 'chest'
    for a, b_ in (('scap', 'hum'), ('hum', 'rad'), ('rad', 'can'), ('can', 'toe'), ('fem', 'tib'), ('tib', 'met'), ('met', 'toeb')): J[b_ + s] = joint(a + s, b_ + s); P[b_ + s] = a + s
    fe = v[of['fem' + s]]; g = 1 if s == 'L' else -1; h = fe[np.argsort(g * fe[:, 0] - .8 * fe[:, 1])[:60]].mean(0); J['fem' + s] = h; P['fem' + s] = 'root'
# ---- a smaller, rounder dog than the wolf he was: big head, short legs, wider in the chest
at = J['head'].copy(); m = of['head'] | of['jaw']; v[m] = at + (v[m] - at) * [1.34, 1.30, 1.10]; J['jaw'] = at + (J['jaw'] - at) * [1.34, 1.30, 1.10]
def squat(p): y = p[..., 1]; o = p.copy(); o[..., 1] = np.where(y < .5, y * .80, y - .10); o[..., 0] = p[..., 0] * 1.10; return o
v = squat(v); J = {k: squat(np.array(p)[None])[0] for k, p in J.items()}; s = .60; v *= s; J = {k: p * s for k, p in J.items()}
order = []; [order.append(k) for r in range(40) for k in P if k not in order and (P[k] == '' or P[k] in order)]; idx = np.zeros(nv, int)
for i, k in enumerate(order): idx[of[k]] = i
np.savez(R + 'dog.npz', v=v, f=f, bone=idx, names=np.array(order), parent=np.array([P[k] for k in order]), joint=np.array([J[k] for k in order])); print('DOG', len(order), 'bones, tall', v[:, 1].max().round(2), 'long', np.ptp(v[:, 2]).round(2)); print({k: J[k].round(3).tolist() for k in order if k[-1] != 'R'})
