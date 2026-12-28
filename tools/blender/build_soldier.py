"""The soldier who never came home, part one: his body.   blender -b --factory-startup --python tools/blender/build_soldier.py
tnnv's field uniform (Sketchfab, CC BY, credited) is stood at ease with its arms down; the marks of any army come off it.
Everything he wears besides is made here, on his own body: helmet, half a gas mask, bandages, scarf, cape, satchel.   -> assets_src/soldier/soldier.blend"""
import bpy, sys, os, math, time, numpy as np
from mathutils import Vector, Matrix, Quaternion
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); from bakekit import *
ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))); WORK = f'{ROOT}/assets_src/soldier'; T0 = time.time(); say = lambda *a: print('SOLDIER', round(time.time() - T0), *a, flush=True); rng = np.random.default_rng(7)
bpy.ops.wm.read_factory_settings(use_empty=True); S = bpy.context.scene; bpy.ops.import_scene.gltf(filepath=f'{ROOT}/assets_src/sketchfab/field_uniform.glb')
bpy.context.view_layer.update(); KY = np.array([[1., 0, 0], [0, 0, -1], [0, 1, 0]]); A = next(o for o in S.objects if o.type == 'ARMATURE'); H0 = {b.name: KY @ np.array(A.matrix_world @ b.head_local) for b in A.data.bones}; PAR = {b.name: b.parent.name if b.parent else None for b in A.data.bones}; key = lambda s: next(k for k in H0 if k.rsplit('_', 1)[0] == s)
# ---------------------------------------------------------------- at ease: every joint its turn
def to(a, b): return np.array(Vector(a).rotation_difference(Vector(b)).to_matrix())
def about(ax, t): return np.array(Matrix.Rotation(t, 3, Vector(ax)))
R = {k: np.eye(3) for k in H0}; sub = lambda k: [b for b in H0 if b == k or any(b == c for c in kids(k))]
def kids(k): o = [b for b in PAR if PAR[b] == k]; return o + [c for b in o for c in kids(b)]
for g, s in ((1, 'l'), (-1, 'r')):
    up, lo, ha = key(f'upperarm_{s}'), key(f'lowerarm_{s}'), key(f'hand_{s}'); mid, idx, pin = key(f'middle_01_{s}'), key(f'index_01_{s}'), key(f'pinky_01_{s}')
    Ru = to(H0[lo] - H0[up], (.165 * g, .02, -1)); Rl = to(Ru @ (H0[ha] - H0[lo]), (.045 * g, -.13, -1)) @ Ru; Rh = to(Rl @ (H0[mid] - H0[ha]), (.0 * g, -.10, -1)) @ Rl
    n = np.cross(Rh @ (H0[idx] - H0[pin]), Rh @ (H0[mid] - H0[ha])) * g; w = Rh @ (H0[idx] - H0[pin]); tw = math.atan2(w[0], -w[1]); T_ = about((0, 0, 1), -tw + .30 * g); Rh = T_ @ Rh; Rl2 = about((0, 0, 1), (-tw + .30 * g) * .55) @ Rl; say(s, 'the wrist turns', round(math.degrees(-tw), 1))
    for k in kids(up) + [up]: R[k] = Ru
    for k in kids(lo) + [lo]: R[k] = Rl
    R[key(f'lowerarm_twist_01_{s}')] = Rl2
    for k in kids(ha) + [ha]: R[k] = Rh
    cl = key(f'clavicle_{s}'); R[cl] = about((0, 1, 0), .10 * g)
    for j, f_ in enumerate(('index', 'middle', 'ring', 'pinky')):                                   # straight fingers: the game closes them
        a, b, c = (key(f'{f_}_0{i}_{s}') for i in (1, 2, 3)); d0 = np.array((0, -.10 - .12 * (1 - j), -1.)); R[a] = to(Rh @ (H0[b] - H0[a]), d0) @ Rh; R[b] = to(R[a] @ (H0[c] - H0[b]), d0) @ R[a]; R[c] = R[b]
N1 = {}
def place(k):
    if k in N1: return N1[k]
    p = PAR[k]; N1[k] = H0[k] if p is None else place(p) + R[p] @ (H0[k] - H0[p]); return N1[k]
for k in H0: place(k)
KN = {'pelvis': 'pelvis', 'spine_01': 'waist', 'spine_02': 'chest', 'spine_03': 'chest', 'neck_01': 'neck', 'head': 'head', '_rootJoint': 'pelvis', 'root': 'pelvis'}
def mine(k):
    b = k.rsplit('_', 1)[0] if k.rsplit('_', 1)[-1].isdigit() else k; s = 'L' if '_l' in b[-3:] or b.endswith('_l') else 'R'
    if b in KN: return KN[b]
    for q, m in (('clavicle', 'chest'), ('upperarm', 'arm'), ('lowerarm', 'fore'), ('hand', 'hand'), ('thigh', 'thigh'), ('calf', 'calf'), ('foot', 'foot'), ('ball', 'foot')):
        if b.startswith(q): return m if m == 'chest' else m + s
    for i, q in enumerate(('index', 'middle', 'ring', 'pinky', 'thumb')):
        if b.startswith(q): return f'f{i}{int(b.split("_")[1]) - 1}{s}'
    return 'head'
J = {}
for k in H0:
    m = mine(k); b = k.rsplit('_', 1)[0]
    if 'twist' in k or b in ('spine_02', 'spine_03', 'root', 'clavicle_l', 'clavicle_r', 'ball_l', 'ball_r', '_rootJoint') or m == 'head' and b != 'head': continue
    J[m] = N1[k]
J['chest'] = J.pop('waist') + [0, 0, .04]; say({k: v.round(3).tolist() for k, v in J.items() if not (k[0] == 'f' and k[1].isdigit()) and k[-1] != 'R'})
BN = sorted(J); W = {}
def dress(o, name):
    v = co(o); M = np.array(o.matrix_world); v = (v @ M[:3, :3].T + M[:3, 3]) @ KY.T; gs = [g.name for g in o.vertex_groups]; w = np.zeros((len(v), len(gs)))
    for x in o.data.vertices:
        for g in x.groups: w[x.index, g.group] = g.weight
    w /= np.maximum(w.sum(1, keepdims=True), 1e-6); out = np.zeros_like(v); mine_ = np.zeros((len(v), len(BN)))
    for j, k in enumerate(gs):
        if k not in H0: continue
        out += w[:, j:j + 1] * ((v - H0[k]) @ R[k].T + N1[k]); m = mine(k)
        if m == 'waist': h = S_(out[:, 2] / np.maximum(1, 1), 0, 1) * 0 + .5; mine_[:, BN.index('pelvis')] += w[:, j] * h; mine_[:, BN.index('chest')] += w[:, j] * (1 - h)
        else: mine_[:, BN.index(m)] += w[:, j]
    o.parent = None; o.modifiers.clear(); o.matrix_world = Matrix.Identity(4); o.data.vertices.foreach_set('co', out.astype(f32).ravel()); o.data.update(); o.vertex_groups.clear(); o.name = name
    if o.data.shape_keys: o.shape_key_clear()
    W[name] = mine_; return o
obs = {o.data.materials[0].name if o.data.materials else '': o for o in S.objects if o.type == 'MESH'}; C = dress(obs['Clothes'], 'CLOTHES'); B = dress(obs['Body'], 'BODY')
for o in list(S.objects):
    if o not in (C, B): bpy.data.objects.remove(o)
v = co(C); par = np.arange(len(v))
E_ = np.array([e.vertices[:] for e in C.data.edges]); 
for _ in range(400):
    q = np.minimum(par[E_[:, 0]], par[E_[:, 1]]); n_ = par.copy(); np.minimum.at(n_, E_[:, 0], q); np.minimum.at(n_, E_[:, 1], q); n_ = n_[n_]
    if (n_ == par).all(): break
    par = n_
gone = np.zeros(len(v), bool)                                                     # shoulder boards, whoever's they were
for r_ in np.unique(par):
    I = par == r_; q = v[I]
    if I.sum() < 80 and q[:, 2].min() > 1.44 and abs(q[:, 0]).min() > .045: gone |= I
say('boards off', int(gone.sum())); C.vertex_groups.clear(); keep = ~gone; import bmesh; bm = bmesh.new(); bm.from_mesh(C.data); bm.verts.ensure_lookup_table(); bmesh.ops.delete(bm, geom=[bm.verts[i] for i in np.where(gone)[0]], context='VERTS'); bm.to_mesh(C.data); bm.free(); W['CLOTHES'] = W['CLOTHES'][keep]; par = par[keep]
np.savez(f'{WORK}/w.npz', names=np.array(BN), J=np.array([J[k] for k in BN]), cl=W['CLOTHES'], bo=W['BODY'], isl=par); bpy.ops.wm.save_as_mainfile(filepath=f'{WORK}/body.blend')
im = [n for n in C.data.materials[0].node_tree.nodes if n.type == 'TEX_IMAGE']
for n in im: say('picture', n.image.name, n.image.size[:], n.outputs[0].links[0].to_socket.name if n.outputs[0].links else '-'); n.image.filepath_raw = f'{WORK}/{n.image.name.split(".")[0]}.png'; n.image.file_format = 'PNG'; n.image.save()
