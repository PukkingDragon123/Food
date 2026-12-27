"""Daifuku the tanuki, assembled -> public/assets/models/tanuki.glb   (sculpt: tools/make_tanuki.py; his own axes: +y up, +z forward)
  TK_Body, TK_Tail, TK_Arm (left, mirrored in the game): _FUR length, _COMB direction, _PAL + _PAM markings, _JAW
  TK_Clothes, TK_Sleeve: COLOR_0 = shade, _STUFF = facing or cuff, robe, robe collar, sash (none: jacket)
  TK_Beard (moustache and brows too), TK_Hat, TK_Frames, TK_Lenses (COLOR_0 = place on the lens), TK_Cord, TK_Keys, TK_Nose, TK_Tongue, TK_Fang, TK_Whiskers, TK_Cake, TK_Bean
run: blender -b --factory-startup --python tools/blender/build_tanuki.py [-- shot out.png [yaw]]
"""
import bpy, os, sys, math
import numpy as np
HERE = os.path.dirname(os.path.abspath(__file__)); ROOT = os.path.dirname(os.path.dirname(HERE)); S = os.path.join(ROOT, 'assets_src/tanuki/'); sc = bpy.context.scene; rg = np.random.default_rng(4)
for o in list(bpy.data.objects): bpy.data.objects.remove(o)
Z = lambda v: np.stack([v[:, 0], -v[:, 2], v[:, 1]], -1); f32 = np.float32
def mesh(name, v, f, col=None, attrs=(), uv=None, tris=None):
    v = np.asarray(v, f32); f = np.asarray(f); me = bpy.data.meshes.new(name); k = f.shape[1]; me.vertices.add(len(v)); me.vertices.foreach_set('co', Z(v).astype(f32).ravel()); me.loops.add(f.size); me.loops.foreach_set('vertex_index', f.astype(np.int32).ravel()); me.polygons.add(len(f)); me.polygons.foreach_set('loop_start', np.arange(0, f.size, k, dtype=np.int32)); me.polygons.foreach_set('use_smooth', np.ones(len(f), bool)); me.update(calc_edges=True); me.validate()
    if col is not None: col = np.asarray(col, f32); col = np.c_[col, np.ones(len(col))] if col.shape[1] == 3 else col; a = me.color_attributes.new('Color', 'FLOAT_COLOR', 'POINT'); a.data.foreach_set('color', col.astype(f32).ravel())
    for n, x in attrs:
        x = np.asarray(x, f32)
        if x.ndim == 1: a = me.attributes.new(n, 'FLOAT', 'POINT'); a.data.foreach_set('value', x)
        elif x.shape[1] == 3: a = me.attributes.new(n, 'FLOAT_VECTOR', 'POINT'); a.data.foreach_set('vector', x.ravel())
        else: a = me.color_attributes.new(n, 'FLOAT_COLOR', 'POINT'); a.data.foreach_set('color', x.ravel())
    m = bpy.data.materials.new(name); m.use_nodes = True; me.materials.append(m); o = bpy.data.objects.new(name, me); sc.collection.objects.link(o)
    if tris and tris < len(f): bpy.context.view_layer.objects.active = o; q = o.modifiers.new('d', 'DECIMATE'); q.ratio = tris / len(f); bpy.ops.object.modifier_apply(modifier='d')
    return o
L = lambda n: dict(np.load(S + n + '.npz'))
def furry(name, d, tris): return mesh(name, d['v'], d['f'], None, [('_FUR', d['fur']), ('_COMB', d['comb']), ('_PAL', d['c'][:, :3]), ('_PAM', d['c'][:, 3:])] + ([('_JAW', d['jaw'])] if 'jaw' in d else []), tris=tris)
def dressed(name, d, tris, ids): m = d['m']; return mesh(name, d['v'], d['f'], np.repeat(d['ao'][:, None], 3, 1), [('_STUFF', np.stack([m == i for i in ids], -1).astype(f32))], tris=tris)
furry('TK_Body', L('body'), 50000); furry('TK_Arm', L('arm'), 9000); furry('TK_Tail', L('tail'), 16000); furry('TK_Beard', L('beard'), 32000)
dressed('TK_Clothes', L('clothes'), 64000, (1, 2, 3, 4)); dressed('TK_Sleeve', L('sleeve'), 18000, (1, 2, 9, 9))
one = lambda n, w: [('_JAW', np.full(n, w, f32))]
for n, t, w in (('nose', 7000, 0), ('tongue', 3000, 1), ('fang', 1500, 0)): d = L(n); mesh('TK_' + n.capitalize(), d['v'], d['f'], None, one(len(d['v']), w), tris=t)
for n in ('cake', 'bean'): d = L(n); mesh('TK_' + n.capitalize(), d['v'], d['f'], d['c'], tris=26000)

def tube(C, r, close=False, seg=8, flat=1.0, up=(0, 0, 1)):
    C = np.asarray(C, float); n = len(C); T = np.roll(C, -1, 0) - np.roll(C, 1, 0)
    if not close: T[0], T[-1] = C[1] - C[0], C[-1] - C[-2]
    T /= np.linalg.norm(T, axis=-1, keepdims=True); r = np.broadcast_to(r, (n,)); k = np.linspace(0, 2 * np.pi, seg, endpoint=False); out = []; a = np.cross(T[0], up); a /= np.linalg.norm(a)
    for i in range(n): a = a - T[i] * (a @ T[i]); a /= np.linalg.norm(a); b = np.cross(T[i], a); out.append(C[i] + r[i] * (np.cos(k)[:, None] * a + np.sin(k)[:, None] * b * flat))
    F = [(i * seg + j, i * seg + (j + 1) % seg, ((i + 1) % n) * seg + (j + 1) % seg, ((i + 1) % n) * seg + j) for i in range(n if close else n - 1) for j in range(seg)]; return np.concatenate(out), np.array(F)
def join(parts): V, F, n = [], [], 0; [(V.append(v), F.append(f + sum(len(q) for q in V[:-1]))) for v, f in parts]; return np.concatenate(V), np.concatenate(F)
rot = lambda a, ax: {'x': np.array([[1, 0, 0], [0, math.cos(a), -math.sin(a)], [0, math.sin(a), math.cos(a)]]), 'z': np.array([[math.cos(a), -math.sin(a), 0], [math.sin(a), math.cos(a), 0], [0, 0, 1]])}[ax]

bez = lambda p, n=60: (lambda t: sum(w[:, None] * np.array(q) for w, q in zip(((1 - t) ** 3, 3 * t * (1 - t) ** 2, 3 * t * t * (1 - t), t ** 3), p)))(np.linspace(0, 1, n))

# ---- the hat: strips of split bamboo, woven over and under, bound at the rim, tipped back behind his ears
def hat():
    R, RIB, sub, RING, sr = 0.455, 72, 6, 27, 6; NA, rows = RIB * sub, RING * sr; G, C = np.zeros(((rows + 1) * NA, 3)), np.zeros(((rows + 1) * NA, 3)); q = lambda t: 0.225 * (1 - t) ** 0.92 + 0.012 * np.exp(-((t - 1) / 0.05) ** 2); tr, tc = rg.uniform(0.74, 1.14, RIB), rg.uniform(0.70, 1.16, RING + 1); age = lambda a, t: 0.92 + 0.10 * np.sin(a * 2 + 1) * t + 0.06 * np.sin(a * 5 + t * 9)
    a = np.arange(NA) / NA * 2 * np.pi; ja = np.arange(NA) // sub; wa = (np.arange(NA) % sub + 0.5) / sub
    for i in range(rows + 1):
        t = i / rows; ri = min(i // sr, RING - 1); u = (i % sr + 0.5) / sr; r = 0.010 + (R - 0.010) * t; r = r + 0.004 * np.sin(a * 3 + 1) * t + 0.0025 * np.sin(a * 7) * t; amp = 0.0042 * min(1, t * 2.2 + 0.25); par = np.where((ja + ri) % 2 == 0, 1.0, -1.0) * np.sin(np.pi * wa) ** 0.5 * math.sin(math.pi * u) ** 0.5
        hr, hc = amp * par - 0.0016 * (1 - min(1, 3.2 * math.sin(math.pi * u))), -amp * par - 0.0016 * (1 - np.minimum(1, 3.2 * np.sin(np.pi * wa))); top = np.maximum(hr, hc); ring = hr > hc
        G[i * NA:(i + 1) * NA] = np.stack([r * np.cos(a), q(t) + top + 0.010 * np.sin(a * 2 + 0.6) * t * t, r * np.sin(a)], -1); grain = 1 + 0.10 * np.where(ring, math.sin(u * 19 + ri * 2.2), np.sin(wa * 19 + ja * 1.7)); edge = np.where(ring, min(1, 0.55 + 0.9 * math.sin(math.pi * u)), np.minimum(1, 0.55 + 0.9 * np.sin(np.pi * wa))); k = np.where(ring, tc[ri], tr[ja]) * grain * edge * age(a, t) * (0.80 + 0.30 * np.clip(np.abs(hr - hc) / (2 * amp), 0, 1)); C[i * NA:(i + 1) * NA] = np.where(ring[:, None], (0.60, 0.42, 0.185), (0.55, 0.375, 0.165)) * k[:, None]
    j = np.arange(NA); F = np.concatenate([np.stack([i * NA + j, i * NA + (j + 1) % NA, (i + 1) * NA + (j + 1) % NA, (i + 1) * NA + j], -1) for i in range(rows)]); n = len(G); F = np.r_[F, F[:, ::-1] + n, np.stack([rows * NA + j, rows * NA + (j + 1) % NA, n + rows * NA + (j + 1) % NA, n + rows * NA + j], -1)]; V = np.r_[G, G - (0, 0.010, 0)]; C = np.r_[C, C * 0.70]
    R1 = lambda x: R + 0.003 + 0.004 * np.sin(x * 3 + 1); b = np.linspace(0, 2 * np.pi, 160, endpoint=False); rim = np.stack([R1(b) * np.cos(b), 0.008 + 0.010 * np.sin(b * 2 + 0.6), R1(b) * np.sin(b)], -1); rv, rf = tube(rim, 0.0090, True, 10); w = np.linspace(0, 2 * np.pi * 56, 1500, endpoint=False); aa = np.linspace(0, 2 * np.pi, 1500, endpoint=False); W = np.stack([(R1(aa) + 0.0112 * np.cos(w)) * np.cos(aa), 0.008 + 0.010 * np.sin(aa * 2 + 0.6) + 0.0112 * np.sin(w), (R1(aa) + 0.0112 * np.cos(w)) * np.sin(aa)], -1); wv, wf = tube(W, 0.0026, True, 5); kv, kf = tube(np.array([(0, 0.200 + 0.010 * i, 0) for i in range(7)]), (0.022, 0.026, 0.026, 0.023, 0.018, 0.011, 0.001), seg=14)
    Vall = np.r_[V, rv, wv, kv]; Fall = np.r_[F, rf + len(V), wf + len(V) + len(rv), kf + len(V) + len(rv) + len(wv)]; Call = np.r_[C, np.tile((0.36, 0.235, 0.095), (len(rv), 1)), np.tile((0.085, 0.055, 0.032), (len(wv), 1)), np.tile((0.33, 0.21, 0.09), (len(kv), 1))]; M = rot(-0.66, 'x') @ rot(0.05, 'z'); return Vall @ M.T + np.array((0.012, 1.085, -0.085)), Fall, Call
v, f, c = hat(); mesh('TK_Hat', v, f, c, tris=46000)

# ---- the glasses: two hoops of thin bamboo, bent over a flame, and lenses nobody has ever seen through
GL = [np.array((s_ * 0.122, 0.955, 0.318)) for s_ in (1, -1)]; RL = 0.084; fr, ln, cf, cl = [], [], [], []
def bamboo(C, r, knots, close=False, seg=12):          # a thin cane: it swells at every joint, with a dark line round it
    n = len(C); s_ = np.linspace(0, 1, n, endpoint=not close); k = np.zeros(n)
    for q in knots: d = np.abs(s_ - q); d = np.minimum(d, 1 - d) if close else d; k = np.maximum(k, np.exp(-(d / 0.010) ** 2))
    v, f = tube(C, r * (1 + 0.24 * k), close, seg); fr.append((v, f)); line = np.zeros(n); line[k > 0.9] = 1; tone = np.repeat(1 - 0.72 * line, seg)[:, None] * (1 + 0.08 * np.sin(np.arange(n * seg) % seg * 2.1))[:, None]; cf.append(np.array((0.47, 0.30, 0.105)) * tone)
def tilt(s_): c, d = math.cos(s_ * 0.20), math.sin(s_ * 0.20); return np.array([[c, 0, d], [0, 1, 0], [-d, 0, c]]) @ rot(0.10, 'x')
for c0_, s_ in zip(GL, (1, -1)):
    M = tilt(s_); a = np.linspace(0, 2 * np.pi, 120, endpoint=False); bamboo(c0_ + np.stack([RL * np.cos(a), RL * 0.97 * np.sin(a), 0 * a], -1) @ M.T, 0.0082, (0.07, 0.30, 0.55, 0.80), True)
    rr = np.linspace(0, 1, 9); V_ = [(0, 0, 0.012)] + [(RL * q * math.cos(b), RL * 0.97 * q * math.sin(b), 0.012 * (1 - q * q)) for q in rr[1:] for b in np.linspace(0, 2 * np.pi, 48, endpoint=False)]; V_ = np.array(V_); F_ = [(0, 1 + j, 1 + (j + 1) % 48, 0) for j in range(48)] + [(1 + i * 48 + j, 1 + (i + 1) * 48 + j, 1 + (i + 1) * 48 + (j + 1) % 48, 1 + i * 48 + (j + 1) % 48) for i in range(7) for j in range(48)]; cl.append(np.c_[V_[:, 0] / RL * 0.5 + 0.5, V_[:, 1] / RL * 0.5 + 0.5, np.full(len(V_), 0.5 + 0.5 * s_)]); ln.append((c0_ + V_ @ M.T, np.array([t_ for q in F_ for t_ in ((q[0], q[1], q[2]), (q[0], q[2], q[3])) if len(set(t_)) == 3])))
    e = c0_ + np.array((RL * s_, 0.018, 0)) @ M.T; bamboo(bez([e, e + (s_ * 0.030, 0.004, -0.01), np.array((s_ * 0.315, 1.000, 0.180)), np.array((s_ * 0.330, 1.020, -0.02))], 60), 0.0066, (0.35, 0.75))
i0, i1 = GL[0] + np.array((-RL * 0.97, 0.022, 0)) @ tilt(1).T, GL[1] + np.array((RL * 0.97, 0.022, 0)) @ tilt(-1).T; bamboo(bez([i0, i0 + (-0.010, 0.022, 0.012), i1 + (0.010, 0.022, 0.012), i1], 30), 0.0070, (0.5,))
v, f = join(fr); mesh('TK_Frames', v, f, np.clip(np.concatenate(cf), 0, 1)); v, f = join(ln); mesh('TK_Lenses', v, f, np.concatenate(cl))

# ---- small things
def twist(path, r, turns, k=3, seg=6):
    P = np.asarray(path, float); T = np.gradient(P, axis=0); T /= np.linalg.norm(T, axis=-1, keepdims=True); a = np.cross(T, (0.3, 0.2, 1)); a /= np.linalg.norm(a, axis=-1, keepdims=True); b = np.cross(T, a); ph = np.linspace(0, 2 * np.pi * turns, len(P)); return [tube(P + a * (r * 0.62 * np.cos(ph + 2 * np.pi * i / k))[:, None] + b * (r * 0.62 * np.sin(ph + 2 * np.pi * i / k))[:, None], r * 0.62, seg=seg) for i in range(k)]
d = L('clothes'); front = d['v'][(d['v'][:, 2] > 0) & (d['m'] < 5)]
def surf(x, y): k = np.hypot(front[:, 0] - x, front[:, 1] - y) < 0.013; return front[k, 2].max() if k.any() else 0.30
# the jacket's tie: two cords from the facings to a knot, and two tassels
kn = np.array((0.0, 0.515, max(surf(0, 0.515), surf(0.05, 0.515)) + 0.022)); cord = []
for s in (-1, 1): a = np.array((s * 0.108, 0.548, surf(s * 0.108, 0.548) + 0.006)); cord += twist(bez([a, a + (0, -0.02, 0.022), kn + (s * 0.05, -0.012, 0.004), kn]), 0.0078, 7); e = kn + np.array((s * 0.024, -0.098, 0.006)); cord += twist(bez([kn, kn + (s * 0.012, -0.03, 0.012), e + (0, 0.03, 0.006), e], 40), 0.0070, 5)
for s in (-1, 1): e = kn + np.array((s * 0.024, -0.098, 0.006)); cord += [tube(np.array([e + (0, 0.004, 0), e - (0, 0.012, 0)]), (0.0115, 0.0125), seg=12)] + [tube(bez([e - (0, 0.008, 0), e + (0.7 * r_ * math.cos(a), -0.022, 0.7 * r_ * math.sin(a)), e + (r_ * math.cos(a), -0.04, r_ * math.sin(a)), e + (1.05 * r_ * math.cos(a), -0.052 - 0.006 * rg.random(), 1.05 * r_ * math.sin(a))], 7), 0.0026, seg=5) for r_, n_ in ((0.012, 11), (0.006, 6)) for a in np.linspace(0, 2 * np.pi, n_, endpoint=False)]
t = np.linspace(0, 2 * np.pi, 30, endpoint=False); cord += [tube(kn + np.stack([0.020 * np.cos(t + p), 0.017 * np.sin(t + p), 0.010 * np.sin(2 * t)], -1), 0.0088, True, 8) for p in (0, 1.1)]; v, f = join(cord); mesh('TK_Cord', v, f)
# his keys: every door in the building, and some that are not
c0 = np.array((0.128, 0.366, surf(0.128, 0.366) + 0.014)); ring = tube(c0 + np.stack([0.030 * np.cos(t), 0.034 * np.sin(t) - 0.020, 0.004 * np.sin(t)], -1), 0.0034, True, 8); keys = [ring]
for i, (a, l, big) in enumerate(((-0.42, 0.098, 1.15), (0.02, 0.118, 1.0), (0.40, 0.088, 0.9))):
    h = c0 + np.array((0.024 * math.sin(a), -0.052, 0.006 + 0.007 * i)); D = np.array((math.sin(a), -math.cos(a), 0)); N = np.array((D[1], -D[0], 0)); bow = h + D * 0.012; T = np.linspace(0, 2 * np.pi, 26, endpoint=False); keys.append(tube(bow + np.stack([np.cos(T)] * 3, -1) * D * 0.016 * big + np.stack([np.sin(T)] * 3, -1) * N * 0.0145 * big, 0.0034, True, 8)); s0, s1 = bow + D * 0.016 * big, bow + D * l; keys.append(tube(np.array([s0, s0 + D * 0.006, s0 + D * 0.007, s1]), (0.0052, 0.0052, 0.0034, 0.0034), seg=10))
    for q, w in ((0.0, 0.016), (0.011, 0.012 if i != 1 else 0.017)): b = s1 - D * (0.003 + q); keys.append(tube(np.array([b, b + N * w * big]), 0.0036, seg=6, flat=0.7))
v, f = join(keys); mesh('TK_Keys', v, f)
wk = []
for s in (-1, 1):
    for i in range(6): y0 = 0.860 + 0.013 * (i % 3); b = np.array((s * (0.066 + 0.012 * (i // 3)), y0, 0.290 - 0.020 * (i // 3))); L_ = 0.17 + 0.05 * rg.random(); a = 0.30 * (i % 3 - 1) - 0.05; e = b + np.array((s * L_ * math.cos(a), L_ * math.sin(a) - 0.02, -0.05)); wk.append(tube(bez([b, b + (e - b) * 0.35 + (0, 0.014, 0.018), b + (e - b) * 0.7 + (0, 0.012, 0.010), e], 12), 0.0017 * (1 - np.linspace(0, 1, 12) ** 1.6 * 0.85), seg=5))
v, f = join(wk); mesh('TK_Whiskers', v, f)

A = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
if A[:1] != ['shot']:
    for o in sc.objects: o.select_set(True)
    out = os.path.join(ROOT, 'public/assets/models/tanuki.glb'); bpy.ops.export_scene.gltf(filepath=out, export_format='GLB', export_attributes=True, export_normals=True, export_yup=True, export_vertex_color='ACTIVE', export_all_vertex_colors=False); print('TANUKI', sum(len(o.data.polygons) for o in sc.objects if o.type == 'MESH'), os.path.getsize(out) // 1024, 'KB', flush=True)
else:                                                   # a quick look, without his coat
    PALS = np.array([(0.24, 0.18, 0.125), (0.44, 0.34, 0.23), (0.05, 0.030, 0.022), (0.80, 0.70, 0.54), (0.030, 0.020, 0.016), (0.62, 0.30, 0.24)]); CL = np.array([(0.155, 0.066, 0.034), (0.050, 0.044, 0.042), (0.115, 0.125, 0.110), (0.56, 0.50, 0.40), (0.33, 0.205, 0.055)])
    def paint(o, col): a = o.data.color_attributes.new('Show', 'FLOAT_COLOR', 'POINT'); a.data.foreach_set('color', np.c_[col, np.ones(len(col))].astype(f32).ravel()); nt = o.data.materials[0].node_tree; q = nt.nodes.new('ShaderNodeVertexColor'); q.layer_name = 'Show'; nt.links.new(q.outputs[0], nt.nodes['Principled BSDF'].inputs[0]); nt.nodes['Principled BSDF'].inputs['Roughness'].default_value = 0.8
    def get(o, n, k): a = o.data.attributes[n]; x = np.zeros(len(a.data) * k, f32); a.data.foreach_get('vector' if k == 3 else 'color', x); return x.reshape(-1, k)
    for o in list(sc.objects):
        n = o.name; N = len(o.data.vertices)
        if '_PAL' in o.data.attributes: W = np.c_[get(o, '_PAL', 3), get(o, '_PAM', 3)]; w0 = np.clip(1 - W[:, :5].sum(1), 0, 1); paint(o, (np.c_[w0, W[:, :5]] @ PALS) * W[:, 5:])
        elif '_STUFF' in o.data.attributes: W = get(o, '_STUFF', 4); w0 = np.clip(1 - W.sum(1), 0, 1); paint(o, (np.c_[w0, W] @ CL) * get(o, 'Color', 4)[:, :1])
        elif n in ('TK_Hat', 'TK_Cake', 'TK_Bean', 'TK_Frames'): paint(o, get(o, 'Color', 4)[:, :3])
        else: paint(o, np.tile({'TK_Nose': (0.02, 0.014, 0.012), 'TK_Tongue': (0.6, 0.2, 0.2), 'TK_Keys': (0.7, 0.45, 0.12), 'TK_Cord': (0.70, 0.62, 0.46)}.get(n, (0.9, 0.85, 0.75)), (N, 1)))
    for n in ('TK_Arm', 'TK_Sleeve'): o = bpy.data.objects[n]; q = o.modifiers.new('m', 'MIRROR')
    sc.render.engine = 'CYCLES'; sc.cycles.samples = 24; sc.cycles.use_denoising = True; sc.render.resolution_x = sc.render.resolution_y = 760; wd = bpy.data.worlds.new('w'); sc.world = wd; wd.use_nodes = True; wd.node_tree.nodes['Background'].inputs[0].default_value = (0.55, 0.60, 0.70, 1); wd.node_tree.nodes['Background'].inputs[1].default_value = 0.55
    l = bpy.data.lights.new('k', 'AREA'); l.energy = 90; l.size = 1.2; l.color = (1, 0.86, 0.7); lo = bpy.data.objects.new('k', l); lo.location = (-1.6, -2.2, 2.3); sc.collection.objects.link(lo); from mathutils import Vector
    lo.rotation_euler = (Vector((0, 0, 0.7)) - lo.location).to_track_quat('-Z', 'Y').to_euler(); cam = bpy.data.objects.new('c', bpy.data.cameras.new('c')); sc.collection.objects.link(cam); sc.camera = cam; cam.data.lens = 60; views = [float(a) for a in A[2:]] or [0.35]
    for i, yaw in enumerate(views): cam.location = (3.1 * math.sin(yaw), -3.1 * math.cos(yaw), 1.05); cam.rotation_euler = (Vector((0, 0, 0.64)) - cam.location).to_track_quat('-Z', 'Y').to_euler(); sc.render.filepath = A[1] % i if '%' in A[1] else A[1]; bpy.ops.render.render(write_still=True)
