"""Nagi. The head, the skin, the web and every sucker are from one real octopus (tools/blender/scan_octopus.py); here he gets eight arms that
are free of each other, a body that leans back the way they do when they sit, and a beak.

    python3 tools/make_octopus.py path     the middle line of the arm that is to be unrolled
    python3 tools/make_octopus.py          -> public/assets/models/octopus.glb (Head, Arm, Lip, BeakU, BeakL) + public/assets/octopus/*.webp
      Arm: one arm, laid out straight. position = (across, back, 0) in metres, _ALONG = 0..1; src/story/diver.js lays it along eight curves.
"""
import json, os, struct, sys, numpy as np, cv2
from scipy import ndimage as ni
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); D = f'{ROOT}/assets_src/creatures'; OUT = f'{ROOT}/public/assets/models/octopus.glb'; PIC = f'{ROOT}/public/assets/octopus'; K = .0285; X0 = 1.0      # metres per scan unit; where along the scan his middle is

def path():
    import scipy.sparse as sp; from scipy.sparse.csgraph import dijkstra, connected_components; from scipy.spatial import cKDTree
    z = np.load(f'{D}/octopus_low.npz'); V, F = z['v'].astype(float), z['f']; E = np.vstack([F[:, [0, 1]], F[:, [1, 2]], F[:, [2, 0]]]); l = connected_components(sp.coo_matrix((np.ones(len(E)), (E[:, 0], E[:, 1])), (len(V),) * 2))[1]; l = l == np.argmax(np.bincount(l)); h = .032; lo = V[l].min(0) - 4 * h; N = np.ceil((V[l].max(0) - lo) / h).astype(int) + 5; T = V[F[l[F[:, 0]]]]; r = np.random.default_rng(1)
    A = np.linalg.norm(np.cross(T[:, 1] - T[:, 0], T[:, 2] - T[:, 0]), axis=1) / 2; k = np.repeat(np.arange(len(T)), np.maximum(8, np.ceil(A / h ** 2 * 14)).astype(int)); a, b = r.random((2, len(k))); f = a + b > 1; a[f], b[f] = 1 - a[f], 1 - b[f]; P = T[k, 0] + (T[k, 1] - T[k, 0]) * a[:, None] + (T[k, 2] - T[k, 0]) * b[:, None]
    S = np.zeros(N, bool); S[tuple(((P - lo) / h).astype(int).T)] = True; lab, _ = ni.label(~ni.binary_closing(S, iterations=2)); I = lab != lab[0, 0, 0]; I = ni.binary_opening(I) | (S & I); e = ni.distance_transform_edt(I) * h; idx = -np.ones(N, int); X = np.argwhere(I); idx[I] = np.arange(len(X)); ee = e[I]; R, C, W = [], [], []
    for d in np.ndindex(3, 3, 3):
        d = np.array(d) - 1
        if tuple(d) <= (0, 0, 0): continue
        Y = X + d; ok = ((Y >= 0) & (Y < N)).all(1); j = np.where(ok, idx[tuple(np.where(ok[:, None], Y, 0).T)], -1); g = (j >= 0) & ok; R.append(np.nonzero(g)[0]); C.append(j[g]); W.append(h * np.linalg.norm(d) / np.minimum(ee[g], ee[j[g]]) ** 1.6)
    G = sp.coo_matrix((np.concatenate(W), (np.concatenate(R), np.concatenate(C))), (len(X),) * 2).tocsr(); PX = X * h + lo; t = cKDTree(PX); at = []
    for i, w in enumerate([(1.30, -.80, -.92), (1.00, -1.42, -.88), (.30, -1.88, -.74), (-.40, -1.97, -.86), (-1.06, -1.72, -1.02), (-1.62, -1.36, -.80), (-2.10, -1.12, -.52), (-3.03, -1.32, -.27), (-3.6, -1.25, -.10), (-4.05, -.92, .22), (-4.30, -.80, .55), (-4.42, -.92, .88)]): nb = t.query_ball_point(w, .42 if i < 8 else .3) or [t.query(w)[1]]; at.append(max(nb, key=lambda k: ee[k] - .25 * np.linalg.norm(PX[k] - w)))
    P = []
    for a, b in zip(at[:-1], at[1:]):
        pr = dijkstra(G, directed=False, indices=b, return_predecessors=True)[1]; p = [a]
        while p[-1] != b and pr[p[-1]] >= 0: p.append(pr[p[-1]])
        P += p[:-1]
    np.save(f'{D}/arm_path.npy', PX[P]); print('path', len(P))
if sys.argv[1:] == ['path']: path(); sys.exit()

# ---------------------------------------------------------------- pictures
S = lambda x, a, b: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))
def fill(im, ok): i = ni.distance_transform_edt(~ok, return_distances=False, return_indices=True); return im[tuple(i)]
def alive(im, red, dark=1.0):
    """on ice he was pale; alive they are the colour of a brick with the sun on it. red: how much of that, per pixel"""
    L = cv2.cvtColor((im[..., ::-1] / 255).astype('f4'), cv2.COLOR_RGB2LAB); l, a, b = L[..., 0], L[..., 1], L[..., 2]; m = 55.; l2 = m + (l - m) * 1.22 - red * 13; L = np.stack([np.clip(l2 * dark, 0, 97), a * (1.12 + .32 * red) + 4 + 8 * red, b * (1.12 + .42 * red) + 4 + 10 * red], -1).astype('f4'); return np.clip(cv2.cvtColor(L, cv2.COLOR_LAB2RGB)[..., ::-1] * 255, 0, 255).astype('u1')
def load(n): c, m = cv2.imread(f'{D}/{n}_c.png', -1), cv2.imread(f'{D}/{n}_n.png', -1); return c[..., :3], m[..., :3], c[..., 3] > 128
def save(n, im, q=88): os.makedirs(PIC, exist_ok=True); cv2.imwrite(f'{PIC}/{n}.webp', im, [cv2.IMWRITE_WEBP_QUALITY, q])
z = np.load(f'{D}/arm.npz'); r, med, L0 = z['r'], z['med'], float(z['len']); U0, U1 = .025, .695                       # the good part of the unrolled arm
c, nm, ok = load('arm'); nm = nm.copy(); nm[..., 0] = 255 - nm[..., 0]; w = c.shape[1]; a, b = int(U0 * w), int(U1 * w); ok &= c.max(-1) > 24; ok = ni.binary_erosion(ok, iterations=3); mir = ok[::-1]; use = ~ok & mir; c[use] = c[::-1][use]; q = nm[::-1].copy(); q[..., 1] = 255 - q[..., 1]; nm[use] = q[use]; ok |= mir; c, nm = cv2.inpaint(c, (~ok).astype('u1'), 7, cv2.INPAINT_TELEA)[:, a:b], fill(nm, ok)[:, a:b]
th = np.abs(np.linspace(-1, 1, c.shape[0]))[:, None]; low = cv2.GaussianBlur(c.astype('f4'), (0, 0), 40); c = np.clip(c + (low.mean((0, 1)) - low) * .55, 0, 255); back = S(th, .34, .66) * np.ones((1, c.shape[1])); save('arm_c', cv2.resize(alive(c, .12 + .88 * back), (2048, 512), interpolation=cv2.INTER_AREA)); save('arm_n', cv2.resize(nm, (1024, 256), interpolation=cv2.INTER_AREA), 90)
c, nm, ok = load('web'); ok &= c.max(-1) > 24; ok = ni.binary_erosion(ok, iterations=3); c = fill(c, ok); h, w = c.shape[:2]; c = c[int(.02 * h):int(.98 * h), int(.57 * w):int(.98 * w)]; save('web_c', cv2.resize(alive(c, .9 * np.ones(c.shape[:2])), (512, 1024)))
c, nm, ok = load('head'); ok &= c.max(-1) > 8; c, nm = fill(c, ok), fill(nm, ok); g = cv2.cvtColor((c / 255).astype('f4'), cv2.COLOR_BGR2LAB); cold = S(-g[..., 2], -6, 4)[..., None]; c = c * (1 - .75 * cold) + np.array([92, 118, 168]) * (c.mean(-1, keepdims=True) / 125) * .75 * cold; save('head_c', alive(c, .85 * np.ones(c.shape[:2]))); save('head_n', cv2.resize(nm, (1024, 1024), interpolation=cv2.INTER_AREA), 90)

# ---------------------------------------------------------------- shapes
def normals(V, F): f = np.cross(V[F[:, 1]] - V[F[:, 0]], V[F[:, 2]] - V[F[:, 0]]); N = np.zeros_like(V); [np.add.at(N, F[:, i], f) for i in range(3)]; return N / np.maximum(np.linalg.norm(N, axis=1, keepdims=True), 1e-12)
MESH = {}
# the head: without the roots of the arms that were folded back under it
z = np.load(f'{D}/head.npz'); V, F, UV = z['v'].astype(float), z['f'], z['uv']; bad = ((V[:, 2] < -.40) & (V[:, 0] < 1.80)) | ((np.abs(V[:, 1]) > .78) & (V[:, 0] < 1.42)) | ((V[:, 2] < -.62) & (V[:, 0] < 2.1)); keep = ~bad[F].any(1); F, UV = F[keep], UV[keep]
import scipy.sparse as sp; from scipy.sparse.csgraph import connected_components
E = np.vstack([F[:, [0, 1]], F[:, [1, 2]]]); l = connected_components(sp.coo_matrix((np.ones(len(E)), (E[:, 0], E[:, 1])), (len(V),) * 2))[1]; big = np.argmax(np.bincount(l[F[:, 0]])); m = l[F[:, 0]] == big; F, UV = F[m], UV[m]
P = np.c_[-V[:, 1], V[:, 0] - X0, V[:, 2]]                                                                   # x to his left, y up, z the way he looks
yb, bend = 1.55, 1.02; t = np.clip((P[:, 1] - yb) / 1.5, 0, 1); an = -bend * (t * t * (3 - 2 * t)) * .72; up = P[:, 1] - yb; zc = P[:, 2] + .05        # he leans his body back
cy = np.where(up > 0, yb + np.sin(np.abs(an) + 1e-9) / (np.abs(an) + 1e-9) * up, P[:, 1]); cz = np.where(up > 0, -(1 - np.cos(an)) / (np.abs(an) + 1e-9) * up, 0) - .05; P = np.c_[P[:, 0], cy + zc * np.sin(-an) * 1.0, cz + zc * np.cos(an)]
N = normals(P, F); hv = F.ravel(); Q = np.c_[P[hv], N[hv], UV.reshape(-1, 2)]; Q, inv = np.unique(np.round(Q, 6), axis=0, return_inverse=True); y = Q[:, 1]; MESH['Head'] = dict(P=Q[:, :3] * K, N=Q[:, 3:6], UV=np.c_[Q[:, 6], 1 - Q[:, 7]], F=inv.reshape(-1, 3), high=S(y, 1.1, 3.2))
eye = {}
for g in (1, -1): s = (y > .7) & (y < 1.4) & (Q[:, 0] * g > 0); d = np.array([.80 * g, .05, .60]); i = np.argmax(np.where(s, Q[:, :3] @ d, -9)); eye[g] = (Q[i, :3] * K, Q[i, 3:6]); print('eye', g, (Q[i, :3] * K).round(4), Q[i, 3:6].round(2))
s = (np.abs(Q[:, 0]) < .06) & (y > .0) & (y < .5) & (Q[:, 5] > .2); print('front of the face', [(round(float(q[1] * K), 4), round(float(q[2] * K), 4)) for q in Q[s][np.argsort(Q[s][:, 1])][::3]])
# one arm. Its suckers get smaller with it: how far along the picture one goes per step depends on how thick it is there
LEN = 7.6; rho = lambda t: .262 * (1 - t) ** .92 + .014; ts = np.linspace(0, 1, 4000); dens = 1 / rho(ts); turn = np.r_[0, np.cumsum((dens[1:] + dens[:-1]) / 2 * np.diff(ts))] * LEN; us = np.linspace(U0, U1, 2000); rs = np.interp(us, np.linspace(0, 1, len(med)), med); strip = np.r_[0, np.cumsum(2 / (rs[1:] + rs[:-1]) * np.diff(us))] * L0; print('strips along the arm', round(turn[-1] / strip[-1], 2))
rings = [0.]
while rings[-1] < 1: x = rings[-1]; rings.append(x + max(.36 * rho(x), .030) / LEN)
rings = np.array(rings[:-1] + [1.]); NT = 22; q = np.linspace(-1, 1, NT + 1); q = np.sign(q) * np.abs(q) ** 1.35; th = q * np.pi                                                  # closer together where the suckers are
fold = np.interp(rings, ts, turn) / strip[-1]; tri = 1 - np.abs((fold % 2) - 1); u = np.interp(tri * strip[-1], strip, us); Rn = np.clip(ni.gaussian_filter(r / med, (1.0, 1.0)), .62, 1.55); rn = ni.map_coordinates(Rn, [((th / np.pi + 1) / 2 * (r.shape[0] - 1))[:, None] * np.ones(len(u)), np.ones(NT + 1)[:, None] * u * (r.shape[1] - 1)], order=1, mode='nearest'); rn[-1] = rn[0] = (rn[0] + rn[-1]) / 2
rad = rho(rings) * (1 + (rn - 1) * 1.12); rad[:, -1] = .002; X, Y = np.sin(th)[:, None] * rad, -np.cos(th)[:, None] * rad * .94; Zs = np.ones(NT + 1)[:, None] * rings * LEN; G = np.stack([X, Y, Zs], -1); du, dv = np.gradient(G, axis=1), np.gradient(G, axis=0); dv[0] = dv[-1] = (G[1] - G[-2]) / 2; N = np.cross(dv, du); N /= np.linalg.norm(N, axis=-1, keepdims=True) + 1e-12; N *= np.sign((N[..., :2] * G[..., :2]).sum(-1).mean()); n = len(rings); f = []
for j in range(NT):
    for i in range(n - 1): a, b, c_, d = j * n + i, j * n + i + 1, (j + 1) * n + i + 1, (j + 1) * n + i; f += [(a, b, c_), (a, c_, d)]
f = np.array(f); A, B, C = (G.reshape(-1, 3)[f[:, i]] for i in range(3)); s = np.sign((np.cross(B - A, C - A) * N.reshape(-1, 3)[f[:, 0]]).sum(1).mean()); f = f if s > 0 else f[:, ::-1]
MESH['Arm'] = dict(P=np.c_[X.ravel(), Y.ravel(), 0 * X.ravel()] * K, N=N.reshape(-1, 3), UV=np.c_[(np.ones(NT + 1)[:, None] * tri).ravel(), 1 - ((th / np.pi + 1) / 2)[:, None].repeat(n, 1).ravel()], F=f, along=Zs.ravel() / LEN); print('arm', n, 'rings', len(f), 'triangles, length', round(LEN * K, 3))
# the beak: two halves of horn, the upper one a hook; it sits in a ring of folded skin
def horn(L, W, H, hook, lift, up):
    nt, na = 30, 28; t = np.linspace(0, 1, nt)[:, None]; a = np.linspace(0, 2 * np.pi, na, endpoint=False)[None]; k = (1 - t) ** .62 * (1 - .10 * t); w = W * k; hgt = H * k; cs, sn = np.cos(a), np.sin(a); x = w * np.sign(cs) * np.abs(cs) ** 1.05; ridge = np.exp(-(cs / .30) ** 2) * .16 * hgt; y = np.where(sn * up > 0, sn * hgt + up * ridge, sn * hgt * .34); y = y - up * hook * t ** 2.1 + lift * np.sin(t * np.pi * .8); z_ = L * (t - .22 * t ** 2.4) * np.ones_like(a); P = np.stack([x, y, z_], -1).reshape(-1, 3); f = [];
    for i in range(nt - 1):
        for j in range(na): p, q, r_, s_ = i * na + j, i * na + (j + 1) % na, (i + 1) * na + (j + 1) % na, (i + 1) * na + j; f += [(p, q, r_), (p, r_, s_)]
    f = np.array(f); N = normals(P, f); f, N = (f, N) if (N[:, :2] * P[:, :2]).sum() > 0 or (N[:, 1] * y.ravel()).sum() > 0 else (f[:, ::-1], -N); tt = (t * np.ones_like(a)).ravel(); g = .5 + .5 * np.sin(a * 9 + 3 * np.sin(t * 7)); C = np.array([.235, .115, .045])[None] * (1 - S(tt, .02, .42))[:, None] + np.array([.022, .012, .009])[None] * S(tt, .02, .42)[:, None]; C = C * (.82 + .36 * g.ravel()[:, None] * (1 - tt[:, None])); return dict(P=P, N=N, F=f, C=np.c_[C, np.ones(len(C))])
MESH['BeakU'] = horn(.0118, .0052, .0044, .0050, .0010, 1); MESH['BeakL'] = horn(.0086, .0044, .0032, .0022, .0, -1)
na, nr = 72, 18; a, b = np.meshgrid(np.linspace(0, 2 * np.pi, na, endpoint=False), np.linspace(0, 2 * np.pi, nr, endpoint=False), indexing='ij'); wr = .16 * np.sin(a * 17 + 2 * np.sin(a * 3)) * (np.cos(b) < .5) + .10 * np.sin(a * 9 + 1); R_, s_ = .0066, .0030 * (1 + wr); X, Y, Z_ = (R_ + s_ * np.cos(b)) * np.cos(a) * 1.06, (R_ + s_ * np.cos(b)) * np.sin(a) * .92, s_ * np.sin(b) * 1.25; P = np.stack([X, Y, Z_], -1).reshape(-1, 3); f = []
for i in range(na):
    for j in range(nr): p, q, r_, t_ = i * nr + j, ((i + 1) % na) * nr + j, ((i + 1) % na) * nr + (j + 1) % nr, i * nr + (j + 1) % nr; f += [(p, q, r_), (p, r_, t_)]
f = np.array(f); N = normals(P, f); ctr = np.stack([R_ * np.cos(a) * 1.06, R_ * np.sin(a) * .92, 0 * a], -1).reshape(-1, 3); f, N = (f, N) if ((P - ctr) * N).sum() > 0 else (f[:, ::-1], -N); k = (.5 + .5 * wr / .26).ravel(); C = np.array([.40, .130, .070])[None] * (1 - k[:, None]) + np.array([.66, .305, .190])[None] * k[:, None]; inn = S(-np.cos(b).ravel(), .1, .9); C = C * (1 - .72 * inn[:, None]); MESH['Lip'] = dict(P=P, N=N, F=f, C=np.c_[C, np.ones(len(C))])
# ---------------------------------------------------------------- out
B_, views, accs, nodes, meshes = b'', [], [], [], []
def push(a, t, target, ct=5126, norm=False):
    global B_; a = np.ascontiguousarray(a); B_ += b'\0' * (-len(B_) % 4); views.append(dict(buffer=0, byteOffset=len(B_), byteLength=a.nbytes, target=target)); acc = dict(bufferView=len(views) - 1, componentType=ct, count=len(a), type=t, **(dict(normalized=True) if norm else {}))
    if t == 'VEC3' and ct == 5126: acc.update(min=a.min(0).tolist(), max=a.max(0).tolist())
    B_ += a.tobytes(); accs.append(acc); return len(accs) - 1
for k, m in MESH.items():
    at = dict(POSITION=push(m['P'].astype('<f4'), 'VEC3', 34962), NORMAL=push(m['N'].astype('<f4'), 'VEC3', 34962))
    if 'UV' in m: at['TEXCOORD_0'] = push(m['UV'].astype('<f4'), 'VEC2', 34962)
    if 'C' in m: at['COLOR_0'] = push((np.clip(m['C'], 0, 1) * 255).round().astype('u1'), 'VEC4', 34962, 5121, True)
    for a in ('high', 'along'):
        if a in m: at['_' + a.upper()] = push(m[a].astype('<f4'), 'SCALAR', 34962)
    ix = push(m['F'].astype('<u4').ravel(), 'SCALAR', 34963, 5125); nodes.append(dict(name=k, mesh=len(meshes), **(dict(extras=dict(eyes=[[*map(float, p), *map(float, n)] for p, n in eye.values()])) if k == 'Head' else {}))); meshes.append(dict(name=k, primitives=[dict(attributes=at, indices=ix, material=0)]))
g = dict(asset=dict(version='2.0', generator='make_octopus.py'), scene=0, scenes=[dict(nodes=list(range(len(nodes))))], nodes=nodes, meshes=meshes, materials=[dict(name='octopus', pbrMetallicRoughness=dict(metallicFactor=0, roughnessFactor=.45))], buffers=[dict(byteLength=len(B_))], bufferViews=views, accessors=accs)
j = json.dumps(g, separators=(',', ':')).encode(); j += b' ' * (-len(j) % 4); B_ += b'\0' * (-len(B_) % 4); open(OUT, 'wb').write(struct.pack('<III', 0x46546C67, 2, 28 + len(j) + len(B_)) + struct.pack('<II', len(j), 0x4E4F534A) + j + struct.pack('<II', len(B_), 0x004E4942) + B_); print({k: len(m['F']) for k, m in MESH.items()}, round(len(B_) / 1024), 'KB')
