"""Daifuku, assembled: sculpt and clothes from tools/make_raccoon.py + dress_raccoon.py become raccoon.glb.
    blender -b --factory-startup --python tools/blender/build_raccoon.py [-- shot]"""
import bpy, os, sys, math
import numpy as np
from mathutils import Vector
HERE = os.path.dirname(os.path.abspath(__file__)); ROOT = os.path.dirname(os.path.dirname(HERE)); sys.path.insert(0, HERE)
D = dict(np.load(os.path.join(ROOT, 'assets_src/raccoon/fit.npz'))); sc = bpy.context.scene
for o in list(bpy.data.objects): bpy.data.objects.remove(o)
Z = lambda v: np.stack([v[:, 0], -v[:, 2], v[:, 1]], -1)            # his axes -> Blender's
def mesh(name, v, f, mat, col=None, uv=None, attrs=(), conv=True):
    me = bpy.data.meshes.new(name); me.from_pydata((Z(v) if conv else v).tolist(), [], [tuple(int(i) for i in q) for q in f]); me.polygons.foreach_set('use_smooth', np.ones(len(me.polygons), bool))
    if col is not None: a = me.color_attributes.new('Color', 'FLOAT_COLOR', 'POINT'); a.data.foreach_set('color', np.c_[col, np.ones(len(col))].astype(np.float32).ravel())
    if uv is not None: u = me.uv_layers.new(name='UVMap'); li = np.zeros(len(me.loops), np.int32); me.loops.foreach_get('vertex_index', li); u.data.foreach_set('uv', uv[li].astype(np.float32).ravel())
    for n, x in attrs:
        if x.ndim == 1: a = me.attributes.new(n, 'FLOAT', 'POINT'); a.data.foreach_set('value', x.astype(np.float32))
        else: a = me.attributes.new(n, 'FLOAT_VECTOR', 'POINT'); a.data.foreach_set('vector', x.astype(np.float32).ravel())
    me.materials.append(mat); o = bpy.data.objects.new(name, me); sc.collection.objects.link(o); return o
def mat(name, col, rough, tex=None, vc=False, coat=0.0, tint=None):
    m = bpy.data.materials.new(name); m.use_nodes = True; N, L = m.node_tree.nodes, m.node_tree.links; p = N['Principled BSDF']; p.inputs['Base Color'].default_value = (*col, 1); p.inputs['Roughness'].default_value = rough; p.inputs['Coat Weight'].default_value = coat
    if vc: a = N.new('ShaderNodeVertexColor'); a.layer_name = 'Color'; L.new(a.outputs[0], p.inputs['Base Color'])
    if tex: i = N.new('ShaderNodeTexImage'); i.image = bpy.data.images.load(tex); L.new(i.outputs[0], p.inputs['Base Color'])
    return m
FUR = mat('RC_Fur', (0.5, 0.4, 0.3), 0.85, vc=True); INDIGO = mat('RC_Indigo', (0.030, 0.052, 0.120), 0.9); COT = mat('RC_Cotton', (0.80, 0.74, 0.62), 0.9); RED = mat('RC_BandRed', (0.42, 0.055, 0.035), 0.9); INK = mat('RC_Mouth', (0.050, 0.018, 0.012), 0.55); EYE = mat('RC_Eye', (0.004, 0.003, 0.003), 0.05, coat=1); NOSE = mat('RC_Nose', (0.012, 0.009, 0.008), 0.34, coat=0.5); CAKE = mat('RC_Dorayaki', (0.6, 0.4, 0.2), 0.75, vc=True); BEAN = mat('RC_Bean', (0.1, 0.03, 0.02), 0.32, vc=True)
def part(k, m): return mesh('RC_' + k.capitalize(), D[k + '_v'], D[k + '_f'], m, D.get(k + '_c') if k + '_fur' not in D else None, None, [('_FUR', D[k + '_fur']), ('_COMB', D[k + '_comb']), ('_PAL', D[k + '_c'][:, :3]), ('_PAM', D[k + '_c'][:, 3:])] + ([('_JAW', D[k + '_jaw'])] if k + '_jaw' in D else []) if k + '_fur' in D else ())
def tube(name, C, r, m, close=False, seg=8, squash=1.0):
    n = len(C); P = Z(np.asarray(C)); T = np.roll(P, -1, 0) - np.roll(P, 1, 0)
    if not close: T[0], T[-1] = P[1] - P[0], P[-1] - P[-2]
    T /= np.linalg.norm(T, axis=-1, keepdims=True); up = np.array((0.02, -1, 0.05)) if not close else None; V = []; r = np.broadcast_to(r, (n,))
    for i in range(n):
        ref = up if up is not None else np.array((0.03, 0.06, 1.0)); a = np.cross(T[i], ref); a /= np.linalg.norm(a); b = np.cross(a, T[i]); k = np.linspace(0, 2 * np.pi, seg, endpoint=False); V.append(P[i] + r[i] * (np.cos(k)[:, None] * a + np.sin(k)[:, None] * b * squash))
    V = np.concatenate(V); F = [(i * seg + j, ((i + 1) % n) * seg + j, ((i + 1) % n) * seg + (j + 1) % seg, i * seg + (j + 1) % seg) for i in range(n if close else n - 1) for j in range(seg)]; return mesh(name, V, F, m, conv=False)
one = lambda k, w: [('_JAW', np.full(len(D[k + '_v']), w, np.float32))]
for k, w, m_ in (('tongue', 1.0, INK), ('teethU', 0.0, CAKE), ('teethL', 1.0, CAKE)): mesh('RC_' + k[0].upper() + k[1:], D[k + '_v'], D[k + '_f'], m_, D.get(k + '_c'), None, one(k, w))
body = part('body', FUR); arm = part('arm', FUR); tail = part('tail', FUR); part('nose', NOSE); part('cake', CAKE); part('bean', BEAN)
def cloth(name, k, m, t):
    o = mesh(name, D[k + '_v'], D[k + '_f'], m, None, D[k + '_uv']); s = o.modifiers.new('s', 'SOLIDIFY'); s.thickness = t; s.offset = 1; s.use_even_offset = True; b = o.modifiers.new('b', 'BEVEL'); b.width = t * 0.35; b.segments = 2; b.limit_method = 'ANGLE'; b.angle_limit = 1.0; return o
cloth('RC_Apron', 'apron', INDIGO, 0.007); cloth('RC_Pocket', 'pocket', INDIGO, 0.007)
# running stitches in thick cream thread: hem, bib, pocket
nv, nu = D['apron_shape']; G = D['apron_v'].reshape(nv, nu, 3); uvw = []
def stitches(name, path, n):
    P = np.asarray(path); s = np.r_[0, np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=-1))]; at = lambda q: np.stack([np.interp(q, s, P[:, i]) for i in range(3)], -1); obs = []
    for i in range(n):
        a, b = s[-1] * (i + 0.16) / n, s[-1] * (i + 0.78) / n; c = at(np.linspace(a, b, 5)); d = c * np.array((1, 0, 1)); d /= np.linalg.norm(d, axis=-1, keepdims=True); h = np.sin(np.linspace(0, np.pi, 5)); obs.append(tube(name, c + d * (0.0068 + 0.0032 * h)[:, None], 0.0026 * (0.6 + 0.4 * h), COT, seg=6))
    return obs
e = 3; edge = np.concatenate([G[e:-e, e], G[-e - 1, e:-e], G[e:-e, -e - 1][::-1]]); st = stitches('RC_Stitch', edge, 74) + stitches('RC_Stitch', G[e, e:-e], 14)
pv, pu = 34, 60; Q = D['pocket_v'].reshape(pv, pu, 3); st += stitches('RC_Stitch', np.concatenate([Q[3:-3, 3], Q[-4, 3:-3], Q[3:-3, -4][::-1]]), 26)
bpy.ops.object.select_all(action='DESELECT')
for o in st: o.select_set(True)
bpy.context.view_layer.objects.active = st[0]; bpy.ops.object.join(); st[0].name = 'RC_Stitches'
# headband: two twisted lengths of cotton, knotted over his left eye
C, DR = D['band_c'], D['band_d']; n = len(C); ph = np.linspace(0, 2 * np.pi * 17, n, endpoint=False); up = np.array((0, 1, 0)); K = 2 * np.pi * 0.085
for s, m, nm in ((0, COT, 'RC_BandA'), (np.pi, RED, 'RC_BandB')): tube(nm, C + DR * (0.0135 * np.cos(ph + s))[:, None] + up * (0.0150 * np.sin(ph + s))[:, None], 0.0172 * (1 + 0.07 * np.sin(np.arange(n) * 1.9)), m, True, 12)
i0 = int(n * 0.085); k0 = C[i0] + DR[i0] * 0.022; tg = C[(i0 + 3) % n] - C[i0]; tg /= np.linalg.norm(tg)
a = np.linspace(0, 2 * np.pi, 34); kn = k0 + tg[None] * (0.026 * np.sin(a))[:, None] * 0.85 + up * (0.030 * np.cos(a))[:, None] + DR[i0] * (0.015 * np.sin(2 * a) + 0.008)[:, None]; tube('RC_Knot', kn[:-1], 0.0165, COT, True, 12)
for s, m, dx in ((1, COT, 0.030), (-1, RED, -0.008)):
    q = np.linspace(0, 1, 16)[:, None]; end = k0 + DR[i0] * 0.018 + tg * (s * 0.012 + dx * q) + up * (0.012 + 0.080 * q - 0.045 * q * q * (1.5 - s * 0.5)) + DR[i0] * (0.034 * q); tube('RC_KnotEnd' + ('A' if s > 0 else 'B'), end, (0.0125 + 0.007 * q[:, 0]) * np.where(q[:, 0] > 0.97, 0.75, 1), m, False, 12, 0.42)
for nm in ('U', 'L'):
    c_ = D['lip' + nm + '_c']; o_ = tube('RC_Lip' + nm, c_, D['lip_r'], INK, seg=10, squash=0.86)
    if nm == 'L': a_ = np.abs(c_[:, 0]); t_ = np.clip((a_ - 0.040) / 0.069, 0, 1); w_ = 1 - t_ * t_ * (3 - 2 * t_)
    else: w_ = np.zeros(len(c_))
    at_ = o_.data.attributes.new('_JAW', 'FLOAT', 'POINT'); at_.data.foreach_set('value', np.repeat(w_, 10).astype(np.float32))
for i, w in enumerate(D['whisk']): tube(f'RC_Whisk{i}', w, 0.00155 * (1 - np.linspace(0, 1, len(w)) ** 1.5 * 0.85), COT, seg=5)
bpy.ops.object.select_all(action='DESELECT'); wk = [o for o in sc.objects if o.name.startswith('RC_Whisk')]
for o in wk: o.select_set(True)
bpy.context.view_layer.objects.active = wk[0]; bpy.ops.object.join(); wk[0].name = 'RC_Whiskers'
# things for his neck: a cord with a bell, and a scarf wound once with one end hanging
NC, ND = D['neck_c'], D['neck_d']; nn = len(NC); pn = np.linspace(0, 2 * np.pi * 26, nn, endpoint=False)
for s_, nm in ((0, 'RC_CordA'), (np.pi, 'RC_CordB')): tube(nm, NC + ND * (0.006 + 0.0065 * np.cos(pn + s_))[:, None] + up * (0.0065 * np.sin(pn + s_))[:, None], 0.0082, RED, True, 8)
import bmesh
def revolve(name, prof, m, at, seg=40, cut=None):
    P = np.array([(r * np.cos(a), y, r * np.sin(a)) for r, y in prof for a in np.linspace(0, 2 * np.pi, seg, endpoint=False)]); k = len(prof); F = [(i * seg + j, i * seg + (j + 1) % seg, (i + 1) * seg + (j + 1) % seg, (i + 1) * seg + j) for i in range(k - 1) for j in range(seg)]; return mesh(name, P + np.asarray(at), F, m)
ib = 13; f0 = NC[ib] + ND[ib] * 0.034 + up * -0.026; R0 = 0.030; q_ = np.linspace(0.02, 1, 30) * np.pi; bell = [(R0 * np.sin(a) * (1 + 0.05 * np.exp(-((a - 1.62) / 0.07) ** 2)), R0 * np.cos(a) * 0.96) for a in q_]; revolve('RC_Bell', bell[:-1], EYE, f0)
sl = np.linspace(-1, 1, 22); tube('RC_BellSlit', f0 + np.stack([sl * 0.024, -R0 * 0.60 - 0.004 * (1 - sl ** 2), np.sqrt(np.maximum(0, (R0 * 0.985) ** 2 - (sl * 0.024) ** 2 - (R0 * 0.62) ** 2))], -1), 0.0026 * (1 + 0.6 * (np.abs(sl) > 0.9)), INK, seg=6); tube('RC_BellRing', f0 + np.array([(0.008 * np.cos(a), R0 + 0.004 + 0.008 * np.sin(a), 0) for a in np.linspace(0, 2 * np.pi, 20, endpoint=False)]), 0.0022, EYE, True, 6)
wob = 1 + 0.10 * np.sin(np.linspace(0, 2 * np.pi * 5, nn, endpoint=False)) + 0.06 * np.sin(np.linspace(0, 2 * np.pi * 11, nn, endpoint=False) + 1)
tube('RC_ScarfRing', NC - ND * 0.006 + up * (0.004 * np.sin(np.linspace(0, 2 * np.pi * 3, nn, endpoint=False)))[:, None], 0.049 * wob, RED, True, 20)
k_ = 21; tq = np.linspace(0, 1, 40); S0 = NC[k_] + ND[k_] * 0.052 - up * 0.004; path = S0 + np.stack([0.034 * tq, -0.190 * tq, 0.060 * np.sin(tq * 1.9)], -1); wd = 0.050 + 0.012 * tq; NU = 15; G2 = []
for i, t_ in enumerate(tq):
    for j in range(NU): a = (j / (NU - 1) * 2 - 1); G2.append(path[i] + np.array((a * wd[i], 0, 0.011 * np.cos(a * 7 + 1.2 + t_) * (1 - 0.5 * t_) - 0.018 * a * a)))
G2 = np.array(G2); o_ = mesh('RC_ScarfEnd', G2, [(i * NU + j, (i + 1) * NU + j, (i + 1) * NU + j + 1, i * NU + j + 1) for i in range(39) for j in range(NU - 1)], RED); m_ = o_.modifiers.new('s', 'SOLIDIFY'); m_.thickness = 0.016; m_ = o_.modifiers.new('b', 'SUBSURF'); m_.levels = 1
rg = np.random.default_rng(3)
for j in range(17): a = j / 16 * 2 - 1; b0 = path[-1] + np.array((a * wd[-1] * 0.97, 0.004, -0.018 * a * a + 0.004)); L_ = 0.036 + 0.010 * rg.random(); tt = np.linspace(0, 1, 7)[:, None]; tube(f'RC_Fringe{j}', b0 + np.array((0.012 * (rg.random() - 0.5), -L_, 0.006 * (rg.random() - 0.5))) * tt, 0.0042 * (1 - 0.35 * tt[:, 0]), RED, seg=6)
for nm, pat in (('RC_ScarfEnd', 'RC_Fringe'), ('RC_CordA', 'RC_CordB')):
    bpy.ops.object.select_all(action='DESELECT'); g_ = [o for o in sc.objects if o.name.startswith(pat)] + [bpy.data.objects[nm]]
    for o in g_: bpy.context.view_layer.objects.active = o; [bpy.ops.object.modifier_apply(modifier=m.name) for m in list(o.modifiers)]
    for o in g_: o.select_set(True)
    bpy.context.view_layer.objects.active = bpy.data.objects[nm]; bpy.ops.object.join()
for i, p in enumerate(D['eyes']):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=28, ring_count=18, radius=0.0215); o = bpy.context.object; o.name = 'RC_Eye' + 'LR'[i]; o.scale = (1, 0.62, 1.10); bpy.ops.object.transform_apply(scale=True); bpy.ops.object.shade_smooth(); o.data.materials.append(EYE); o.location = Z((p + np.array((0, 0, 0.004)))[None])[0].tolist()
for o in bpy.data.objects: o.select_set(True)
for o in list(sc.objects):
    if o.type == 'MESH' and o.modifiers: bpy.context.view_layer.objects.active = o; [bpy.ops.object.modifier_apply(modifier=m.name) for m in list(o.modifiers)]
bpy.ops.export_scene.gltf(filepath=os.path.join(ROOT, 'public/assets/models/raccoon.glb'), export_format='GLB', export_attributes=True, export_normals=True, export_yup=True, export_vertex_color='ACTIVE'); print('RACCOON', sum(len(o.data.polygons) for o in sc.objects if o.type == 'MESH'), flush=True)
