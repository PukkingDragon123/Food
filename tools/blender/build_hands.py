"""Your own hands. A properly modelled hand (Jeremy E. Grayson, CC BY, see CREDITS) made young and round: shorter fingers, soft tips, small nails,
browned like a pancake. Three joints to a finger, a forearm that turns with the wrist, and a rolled linen sleeve whose folds are simulated cloth.
    python3 tools/fetch_sketchfab.py get 027173f5759f473b9dfeee724ea0f7f6 hands_quads
    blender -b --factory-startup --python tools/blender/build_hands.py [-- shot out.png]   ->  public/assets/models/hands.glb
Game axes in here (metres; right hand, the left one is its mirror): -z along the fingers, +y the back of the hand, thumb towards -x, the wrist at 0."""
import bpy, bmesh, os, sys, math, time
import numpy as np
from mathutils import Vector, Matrix
HERE = os.path.dirname(os.path.abspath(__file__)); ROOT = os.path.dirname(os.path.dirname(HERE)); ARGS = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
bpy.ops.wm.read_factory_settings(use_empty=True); sc = bpy.context.scene; T0 = time.time()
Z = lambda v: np.stack([v[..., 0], -v[..., 2], v[..., 1]], -1)                # game axes -> Blender's
sm = lambda x, a, b: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1)); un = lambda v: v / np.linalg.norm(v, axis=-1, keepdims=True); lin = lambda h: (np.array([int(h[i:i + 2], 16) for i in (0, 2, 4)]) / 255) ** 2.2
RNG = np.random.default_rng(5); G3 = RNG.standard_normal((3, 24, 24, 24))
def noise(P, f, k=0, oct=3):
    o = np.zeros(len(P))
    for i in range(oct):
        q = (P * f * 2 ** i + 90) % 24; a = np.floor(q).astype(int); t = q - a; t = t * t * (3 - 2 * t)
        for c in range(8): d = np.array([c & 1, c >> 1 & 1, c >> 2 & 1]); w = np.prod(np.where(d, t, 1 - t), -1); b = (a + d) % 24; o += w * G3[k, b[:, 0], b[:, 1], b[:, 2]] * 0.5 ** i
    return o

# ---------------------------------------------------------------- the hand, welded and turned into game axes
bpy.ops.import_scene.gltf(filepath=ROOT + '/assets_src/sketchfab/hands_quads.glb'); src = bpy.data.objects['Object_4']; bm = bmesh.new(); bm.from_mesh(src.data); bm.transform(src.matrix_world)
bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-4); bmesh.ops.join_triangles(bm, faces=bm.faces, angle_face_threshold=3.2, angle_shape_threshold=3.2); bm.verts.index_update(); bm.verts.ensure_lookup_table()
S = 0.056; O = np.array((-0.0010, -0.0295, 0.0460)); X0 = np.median([p.co.x for p in bm.verts]) * -S
def game(c): return np.array((-c[0] * S - X0, -c[1] * S, -c[2] * S)) - O                                                                                     # mirrored: theirs is a left hand
v = np.array([game(p.co) for p in bm.verts]); F = [tuple(p.index for p in f.verts)[::-1] for f in bm.faces]; rim = [e for e in bm.edges if e.is_boundary]
v[:, 1] -= 0.225 * 0.010 * np.log1p(np.exp((v[:, 2] - 0.004) / 0.010))                                                                                         # their arm climbs away; ours goes straight on
# walk round the open end of the wrist, then draw it out into a forearm
nx = {}; [nx.setdefault(a.index, []).append(b.index) or nx.setdefault(b.index, []).append(a.index) for a, b in (e.verts for e in rim)]; loop = [rim[0].verts[0].index]
while True:
    n = [i for i in nx[loop[-1]] if i not in loop[-2:]]; n = [i for i in n if i != loop[0]] if len(loop) > 2 else n[:1]
    if not n: break
    loop.append(n[0])
R0 = v[loop]; c0 = R0.mean(0); ang = np.arctan2(R0[:, 1] - c0[1], R0[:, 0] - c0[0]); V = [v]; prev = loop; base = len(v)
for i in range(1, 15):
    t = i / 14; z = 0.0445 + t * 0.130; k = sm(t * 0.605, 0, 0.75);                      # it ends well before the elbow, where the sleeve bends
    r = np.stack([(0.0262 + 0.0125 * k - 0.004 * sm(t, .8, 1)) * np.cos(ang), (0.0158 + 0.0195 * k - 0.004 * sm(t, .8, 1)) * np.sin(ang)], -1); own = R0[:, :2] - c0[:2]; m = sm(t, 0, 0.25); xy = own * (1 - m) + r * m
    ring = np.c_[xy + c0[:2] * (1 - m), R0[:, 2] * (1 - m) * (1 - t) + z * (m + (1 - m) * t)]; ring[:, 2] = np.maximum(ring[:, 2], V[-1][-len(loop):, 2] + 0.004 if i > 1 else R0[:, 2] + 0.004); V.append(ring); cur = list(range(base, base + len(loop))); base += len(loop)
    F += [(prev[j], prev[(j + 1) % len(loop)], cur[(j + 1) % len(loop)], cur[j]) for j in range(len(loop))]; prev = cur
v = np.concatenate(V); bm.free()

# ---------------------------------------------------------------- the skeleton, measured off its creases and knuckles
mm = lambda *a: np.array(a) / 1000 - O
J = {'index': [mm(-23.5, -24.0, -34), mm(-29.2, -25.2, -70), mm(-32.6, -26.2, -93.5), mm(-34.8, -26.8, -115)], 'middle': [mm(-1.5, -24.0, -39), mm(-2.2, -26.2, -77), mm(-2.2, -27.0, -103), mm(-2.2, -28, -126)],
     'ring': [mm(18.5, -26.6, -35), mm(24.6, -29.4, -73.5), mm(27.7, -30.4, -95.5), mm(29.6, -31.2, -115)], 'little': [mm(38.0, -31.6, -27), mm(48.6, -34.6, -59.5), mm(53.2, -35.2, -75), mm(57.6, -35.9, -91)],
     'thumb': [mm(-24.0, -39.0, 31), mm(-46.5, -45.5, 6.5), mm(-63.0, -51.2, -16.5), mm(-79.0, -56.6, -39.5)]}
J['wrist'] = [np.zeros(3), np.array((0, 0, -0.05))]; J['twist'] = [np.array((0, 0, 0.001)), np.array((0, 0, 0.055))]; J['fore'] = [np.array((0, 0, 0.055)), np.array((0, 0, 0.26))]
BONES = ['wrist', 'twist', 'fore'] + [f'{n}{i}' for n in ('index', 'middle', 'ring', 'little', 'thumb') for i in (1, 2, 3)]; SEG = {'wrist': J['wrist'], 'twist': J['twist'], 'fore': J['fore'], **{f'{n}{i + 1}': J[n][i:i + 2] for n in ('index', 'middle', 'ring', 'little', 'thumb') for i in range(3)}}

# weights: nearest finger first, then smoothly from joint to joint along it
def seg(P, a, b): d = b - a; t = np.clip(((P - a) @ d) / (d @ d), 0, 1); return np.linalg.norm(P - a - t[:, None] * d, axis=-1)
FN = ['index', 'middle', 'ring', 'little', 'thumb']; D = np.stack([np.minimum(np.minimum(seg(v, *J[n][0:2]), seg(v, *J[n][1:3])), seg(v, *J[n][2:4])) for n in FN], -1); W = np.zeros((len(v), len(BONES)))
pick = np.exp(-(D - D.min(-1, keepdims=True)) / 0.0016); pick /= pick.sum(-1, keepdims=True)
for i, n in enumerate(FN):
    a, b, c, e = J[n]; d = [un(b - a), un(c - b), un(e - c)]; s1 = (v - b) @ un(d[0] + d[1]); s2 = (v - c) @ un(d[1] + d[2])
    if n == 'thumb': s0 = (v - a) @ d[0]; on = sm(s0, -0.004, 0.030) * sm(D[:, i], 0.034, 0.012)                                                              # the ball of the thumb goes with it
    else: s0 = (v - a) @ d[0] - np.maximum(0, -(v - a)[:, 1]) * 0.55; on = sm(s0, -0.013, 0.014) * sm(D[:, i], 0.022, 0.0125)                                    # underneath, the fold sits further out than the knuckle
    m1, m2 = sm(s1, -0.0068, 0.0068), sm(s2, -0.0055, 0.0055); j = BONES.index(n + '1'); W[:, j] += pick[:, i] * on * (1 - m1); W[:, j + 1] += pick[:, i] * on * m1 * (1 - m2); W[:, j + 2] += pick[:, i] * on * m1 * m2
z = v[:, 2]; back = sm(z, -0.010, 0.024); f2 = sm(z, 0.030, 0.082); W[:, 3:] *= (1 - back)[:, None]; W[:, 1] = back * (1 - f2); W[:, 2] = back * f2; W[:, 0] = np.clip(1 - W[:, 1:].sum(-1), 0, 1)
E = np.array([(f[i], f[(i + 1) % len(f)]) for f in F for i in range(len(f))]); E = np.concatenate([E, E[:, ::-1]]); deg = np.bincount(E[:, 0], minlength=len(v)).astype(float)
def avg(q): o = np.zeros_like(q); np.add.at(o, E[:, 0], q[E[:, 1]]); return o / deg.reshape(-1, *[1] * (q.ndim - 1))
for _ in range(7): W = 0.5 * W + 0.5 * avg(W)
W /= W.sum(-1, keepdims=True)

# ---------------------------------------------------------------- young and round: every bone gets a shorter, thicker self and the skin follows
LEN = {'index': (0.84, 0.80, 0.86), 'middle': (0.80, 0.77, 0.84), 'ring': (0.82, 0.78, 0.86), 'little': (0.90, 0.88, 0.94), 'thumb': (0.94, 0.88, 0.90)}; FAT = {'index': (1.17, 1.24, 1.27), 'middle': (1.16, 1.23, 1.26), 'ring': (1.17, 1.24, 1.28), 'little': (1.20, 1.27, 1.32), 'thumb': (1.07, 1.14, 1.18)}
PALM = np.diag((0.985, 1.13, 0.90)); NEW = {k: [p.copy() for p in q] for k, q in J.items()}; A = {'wrist': (PALM, np.zeros(3)), 'twist': (np.diag((0.97, 1.08, 1.0)), np.zeros(3)), 'fore': (np.eye(3), np.zeros(3))}
for n in FN:
    p = PALM @ J[n][0]; NEW[n][0] = p
    for i in range(3):
        a, b = J[n][i], J[n][i + 1]; d = un(b - a); P = np.outer(d, d); M = P * LEN[n][i] + (np.eye(3) - P) * FAT[n][i]; A[f'{n}{i + 1}'] = (M, p - M @ a); p = M @ b + A[f'{n}{i + 1}'][1]; NEW[n][i + 1] = p
u = np.zeros_like(v)
for i, b in enumerate(BONES): M, t = A[b]; u += W[:, i:i + 1] * (v @ M.T + t)
tipw = np.zeros(len(v))
for n in FN: tipw = np.maximum(tipw, W[:, BONES.index(n + '3')] * sm((v - J[n][3]) @ un(J[n][3] - J[n][2]), -0.016, -0.001))
def normals(p):
    tri = np.array([(f[0], f[i], f[i + 1]) for f in F for i in range(1, len(f) - 1)]); fn = np.cross(p[tri[:, 1]] - p[tri[:, 0]], p[tri[:, 2]] - p[tri[:, 0]]); o = np.zeros_like(p); [np.add.at(o, tri[:, i], fn) for i in range(3)]; return un(o)
for _ in range(9): u = u + (avg(u) - u) * (0.10 + 0.55 * tipw)[:, None]                                                                                   # nails trimmed short, everything a little softer
wr = np.exp(-((u[:, 2] - 0.004) / 0.020) ** 2)
for _ in range(26): u = u + (avg(u) - u) * (0.62 * wr)[:, None]                                                                                           # no step where the palm meets the arm
n_ = normals(u)
for n in FN:                                                                                                                                              # full pads under the finger tips, and a round end
    a, b = NEW[n][2], NEW[n][3]; d = un(b - a); q = u - (a + (b - a) * 0.62); k = np.exp(-(np.linalg.norm(q, axis=-1) / 0.0105) ** 2) * W[:, BONES.index(n + '3')]; u = u + n_ * (k * 0.0011)[:, None]
u = u * 0.985
for k in NEW: NEW[k] = [p * 0.985 for p in NEW[k]]
v = u; N = normals(v)

# ---------------------------------------------------------------- colour: toasted on the back, pale sponge at the sides, a warm palm
up = N[:, 1] * 0.86 + noise(v, 55, 1, 2) * 0.05; face = sm(up, -0.02, 0.72); pale, gold, brown, rose, nailc = lin('fbe6c6'), lin('ecc493'), lin('cf9560'), lin('eaa27e'), lin('fbdcc8')
arm = sm(v[:, 2], 0.0, 0.10); col = pale * (1 - face[:, None]) + (gold * 0.45 + brown * 0.55) * face[:, None]
mott = sm(noise(v, 62, 0) + noise(v, 150, 2, 2) * 0.5, 0.2, 1.7) * face; col = col * (1 - 0.30 * mott[:, None]) + lin('b57a48') * 0.30 * mott[:, None]                    # the faint lace a hot plate leaves
blush = np.zeros(len(v)); nail = np.zeros(len(v))
for n in FN:
    for i, (r, k) in enumerate(((0.0125, 0.30), (0.0095, 0.34), (0.0080, 0.18), (0.0125, 0.42))): blush = np.maximum(blush, k * np.exp(-(np.linalg.norm(v - NEW[n][i] - (np.array((0, 0.008, 0)) if i < 3 else 0), axis=-1) / r) ** 2))
heel = np.exp(-(np.linalg.norm((v - np.array((0.022, -0.016, -0.026))) / np.array((0.020, 0.016, 0.026)), axis=-1)) ** 2) * 0.28 + np.exp(-(np.linalg.norm((v - np.array((-0.026, -0.018, -0.026))) / np.array((0.020, 0.018, 0.024)), axis=-1)) ** 2) * 0.28
blush = np.maximum(blush, heel); col = col * (1 - blush[:, None]) + rose * blush[:, None]; NAILS = {}
def frame(n, i):
    d = un(NEW[n][i + 1] - NEW[n][i]); up = np.array((0, 1, 0)) if n != 'thumb' else THUMBUP; x = un(np.cross(up, -d)); return d, un(np.cross(-d, x)) * 1.0, x
# which way does the thumb nail look: the flat side of its last joint
q = v[(W[:, BONES.index('thumb3')] > 0.9)]; q = q - q.mean(0); d = un(NEW['thumb'][3] - NEW['thumb'][2]); q = q - np.outer(q @ d, d); _, _, vt = np.linalg.svd(q, full_matrices=False); THUMBUP = vt[1] * np.sign(vt[1] @ np.array((-0.5, 1, 0.2))); print('thumb nail faces', THUMBUP.round(2))
for n in FN:
    a, b = NEW[n][2], NEW[n][3]; d = un(b - a); upn = np.array((0, 1.0, 0)) if n != 'thumb' else THUMBUP; upn = un(upn - d * (upn @ d)); x = np.cross(d, upn); L = np.linalg.norm(b - a); q = v - a; s = (q @ d) / L; w = (q @ x) / (0.0052 if n != 'thumb' else 0.0064); h = N @ upn
    k = sm(np.hypot(np.maximum(0, 0.62 - s) / 0.24, w), 1.06, 0.86) * sm(h, 0.10, 0.45) * (W[:, BONES.index(n + '3')] > 0.5); nail = np.maximum(nail, k)
lunula = nail * 0.62; col = col * (1 - lunula[:, None]) + nailc * lunula[:, None]
# where it folds and where fingers meet it keeps a warm shadow
occ = np.zeros(len(v)); from mathutils.bvhtree import BVHTree; T = BVHTree.FromPolygons(v.tolist(), F)
dirs = un(RNG.standard_normal((20, 3)))
for i in range(len(v)):
    if v[i, 2] > 0.09: continue
    o = Vector(v[i] + N[i] * 0.0016); h = 0
    for d in dirs: e = un(d + N[i] * 1.12); r = T.ray_cast(o, Vector(e), 0.030); h += 0 if r[0] is None else 1 - r[3] / 0.030
    occ[i] = h / len(dirs)
occ = np.maximum(0, occ - 0.05) * sm(v[:, 2], 0.085, 0.03)
for _ in range(3): occ = 0.5 * occ + 0.5 * avg(occ)
col = col * (1 - np.clip(occ * 1.7, 0, 0.8)[:, None] * np.array((0.45, 0.62, 0.74))); col = np.clip(col, 0, 1)

# ---------------------------------------------------------------- objects
SC = 0.84; v = v * SC; NEW = {k: [p * SC for p in q] for k, q in NEW.items()}                                                                                 # you are not very big
def mat(name, c, rough, vc=False):
    m = bpy.data.materials.new(name); m.use_nodes = True; N_, L = m.node_tree.nodes, m.node_tree.links; p = N_['Principled BSDF']; p.inputs['Base Color'].default_value = (*c, 1); p.inputs['Roughness'].default_value = rough
    if vc: a = N_.new('ShaderNodeVertexColor'); a.layer_name = 'Color'; L.new(a.outputs[0], p.inputs['Base Color'])
    return m
def mesh(name, v, f, m, col=None, uv=None):
    me = bpy.data.meshes.new(name); me.from_pydata(Z(v).tolist(), [], [tuple(int(i) for i in q) for q in f]); me.polygons.foreach_set('use_smooth', np.ones(len(me.polygons), bool)); me.materials.append(m)
    if col is not None: a = me.color_attributes.new('Color', 'FLOAT_COLOR', 'POINT'); a.data.foreach_set('color', (np.c_[col, np.ones(len(col))] if col.shape[1] == 3 else col).astype(np.float32).ravel())
    if uv is not None: u = me.uv_layers.new(name='UVMap'); li = np.zeros(len(me.loops), np.int32); me.loops.foreach_get('vertex_index', li); u.data.foreach_set('uv', uv[li].astype(np.float32).ravel())
    o = bpy.data.objects.new(name, me); sc.collection.objects.link(o); return o
for o in list(bpy.data.objects): bpy.data.objects.remove(o)
SKIN = mat('HD_Dorayaki', (0.6, 0.35, 0.15), 0.6, True); INDIGO = mat('HD_Indigo', (0.034, 0.056, 0.118), 0.9); LINING = mat('HD_Lining', (0.74, 0.66, 0.52), 0.9); THREAD = mat('HD_Thread', (0.052, 0.080, 0.155), 0.9)
hand = mesh('HD_Hand', v, F, SKIN, np.c_[col, 1 - nail * 0.75])                                            # alpha: how matte (nails shine a little)

# ---------------------------------------------------------------- the sleeve: linen pushed up the arm. Real cloth, let go and gathered
def limb(z): t = np.clip((z - 0.0445) / 0.215, 0, 1); k = sm(t, 0, 0.75); u = sm(z, 0.26, 0.60); return 0.0262 + 0.0125 * k + 0.008 * u, 0.0158 + 0.0195 * k + 0.010 * u
nu, nv = 84, 116; z0, z1 = 0.092, 0.66; ELB = 0.268; U, Vv = np.meshgrid(np.arange(nu) / nu * 2 * np.pi, np.linspace(0, 1, nv)); zz = z0 + Vv * (z1 - z0) * 1.0; rx, ry = limb(zz); ease = 0.0030 + 0.0175 * sm(Vv, 0.05, 0.42); jit = noise(np.stack([np.cos(U) * 1.2, np.sin(U) * 1.2, Vv * 9], -1).reshape(-1, 3), 1.0, 0, 2).reshape(U.shape) * 0.0012
G = np.stack([np.cos(U) * (rx + ease + jit), np.sin(U) * (ry + ease + jit) - 0.002, zz], -1); fq = [(i * nu + j, i * nu + (j + 1) % nu, (i + 1) * nu + (j + 1) % nu, (i + 1) * nu + j) for i in range(nv - 1) for j in range(nu)]
cloth = mesh('cloth', G.reshape(-1, 3), fq, INDIGO); inner = np.stack([np.cos(U) * (rx - 0.001), np.sin(U) * (ry - 0.001), zz + (Vv - .5) * 0.1], -1); body = mesh('body', inner.reshape(-1, 3), fq, INDIGO); body.modifiers.new('c', 'COLLISION'); body.collision.thickness_outer = 0.002; body.collision.cloth_friction = 12
pin = cloth.vertex_groups.new(name='pin'); [pin.add([i * nu + j for j in range(nu)], 1.0, 'REPLACE') for i in (0, 1, nv - 2, nv - 1)]
cloth.shape_key_add(name='Basis'); sk = cloth.shape_key_add(name='push'); H = G.copy(); H[..., 2] = np.where(Vv > 0.5, G[..., 2] - 0.130 * (Vv > 0.9), G[..., 2]); tw = 0.16 * (Vv > 0.9); x, y = H[..., 0].copy(), H[..., 1].copy(); H[..., 0] = x * np.cos(tw) - y * np.sin(tw); H[..., 1] = x * np.sin(tw) + y * np.cos(tw); sk.data.foreach_set('co', Z(H).astype(np.float32).ravel())
sk.value = 0; sk.keyframe_insert('value', frame=1); sk.value = 1; sk.keyframe_insert('value', frame=34); c = cloth.modifiers.new('cl', 'CLOTH').settings; c.quality = 7; c.mass = 0.12; c.tension_stiffness = c.compression_stiffness = 22; c.shear_stiffness = 7; c.bending_stiffness = 0.10; c.vertex_group_mass = 'pin'; c.air_damping = 3
cs = cloth.modifiers['cl'].collision_settings; cs.distance_min = 0.0018; cs.use_self_collision = True; cs.self_distance_min = 0.0016; sc.gravity = (0, 0, -2.0); sc.frame_start, sc.frame_end = 1, 42; cloth.modifiers['cl'].point_cache.frame_end = 42
for fr in range(1, 43): sc.frame_set(fr); bpy.context.view_layer.update()
ev = cloth.evaluated_get(bpy.context.evaluated_depsgraph_get()); q = np.zeros(len(ev.data.vertices) * 3, np.float32); ev.data.vertices.foreach_get('co', q); q = q.reshape(-1, 3); P = np.stack([q[:, 0], q[:, 2], -q[:, 1]], -1).reshape(nv, nu, 3); print('cloth %.0fs' % (time.time() - T0), 'worst stretch', np.abs(P - G).max().round(3))
bpy.data.objects.remove(cloth); bpy.data.objects.remove(body); P = P[:-3]; nv = len(P)
ex, ey = limb(P[..., 2]); q = np.hypot(P[..., 0] / (ex + 0.0045), (P[..., 1] + 0.002) / (ey + 0.0045)); lid = 1 + 1.4 * sm(P[..., 2], z0 + 0.034, z0 + 0.10); k = np.minimum(1, lid / np.maximum(q, 1e-6)); P[..., 0] *= k; P[..., 1] = (P[..., 1] + 0.002) * k - 0.002             # it stays inside its cuff
# the cloth gathers as it falls: carry it on, folds easing out, all the way to the shoulder and a clean round end
ring = P[-1]; zm = ring[:, 2].mean(); Z1 = 0.86; EX = []
for i in range(1, 25):
    t = i / 24; k = sm(np.array(t), 0, 0.85); z = zm + (Z1 - zm) * t; rx_, ry_ = limb(np.full(nu, min(z, z1))); w = noise(np.stack([np.cos(U[0]) * 1.5, np.sin(U[0]) * 1.5, np.full(nu, z * 11)], -1), 1.0, 2, 2) * 0.0110 * (1 - 0.6 * t)
    EX.append(np.stack([ring[:, 0] * (1 - k) + np.cos(U[0]) * (rx_ + 0.019 + w) * k, ring[:, 1] * (1 - k) + (np.sin(U[0]) * (ry_ + 0.019 + w) - 0.002) * k, z + (ring[:, 2] - zm) * (1 - k)], -1))
P = np.concatenate([P, np.stack(EX)]); nv = len(P)
def sheet(name, P, m, thick, uvs, sub=1):                                          # a tube of cloth with a thickness; closed round, seam in the uv
    nv, nu = P.shape[:2]; Q = np.concatenate([P, P[:, :1]], 1); f = [(i * (nu + 1) + j, i * (nu + 1) + j + 1, (i + 1) * (nu + 1) + j + 1, (i + 1) * (nu + 1) + j) for i in range(nv - 1) for j in range(nu)]; uv = np.stack(np.meshgrid(np.linspace(0, uvs[0], nu + 1), np.linspace(0, uvs[1], nv)), -1)
    o = mesh(name, Q.reshape(-1, 3), f, m, None, uv.reshape(-1, 2)); w = bmesh.new(); w.from_mesh(o.data); bmesh.ops.remove_doubles(w, verts=w.verts, dist=1e-6); w.to_mesh(o.data); w.free()
    if sub: u = o.modifiers.new('u', 'SUBSURF'); u.levels = u.render_levels = sub
    return o
slv = sheet('HD_Sleeve', P * SC, INDIGO, 0.0014, (1, 3.0), 0)
# rolled twice: a soft band with a lip, lying over the end of the sleeve
nc = 13; edge = P[2]; ec = edge.mean(0); CU = []
for i in range(nc):
    t = i / (nc - 1); a = -0.25 * np.pi + t * 1.5 * np.pi if False else 0; prof_z = 0.0375 * t; bulge = 0.0042 + 0.0030 * math.sin(math.pi * min(1, t * 1.15)) ** 0.7; r = edge - ec; l = np.linalg.norm(r[:, :2], axis=-1, keepdims=True); n = np.c_[r[:, :2] / l, np.zeros(nu)]; wob = noise(np.stack([np.cos(U[0]) * 1.6, np.sin(U[0]) * 1.6, np.full(nu, t * 1.5)], -1), 1.0, 1, 2)[:, None]
    crease = (0.0012 * np.maximum(0, np.sin(U[0] * 7 + t * 2.6 + np.sin(U[0] * 2) * 1.4)) ** 2 + 0.0008 * np.sin(U[0] * 13 - t * 3.0 + 1))[:, None]; rx_, ry_ = limb(np.array(z0 + prof_z)); fit = np.c_[np.cos(U[0]) * (rx_ + 0.0056), np.sin(U[0]) * (ry_ + 0.0056) - 0.002, np.full(nu, z0 - 0.0035 + prof_z)]; CU.append(fit + n * (bulge + wob * 0.0011 + crease * math.sin(math.pi * t)) + np.c_[np.zeros((nu, 2)), 0.0016 * np.sin(U[0] * 2 + .6) + wob[:, 0] * 0.0012])
C = np.stack(CU); lip0 = C[0] * np.array((0.90, 0.88, 1)) + np.array((0, 0, 0.006)); lip1 = C[-1] * np.array((0.945, 0.94, 1)) - np.array((0, 0, 0.0045)); mid0 = C[0] * np.array((0.95, 0.94, 1)) - np.array((0, 0, 0.0012)); C = np.concatenate([lip0[None], mid0[None], C, lip1[None]]); row = C[nc - 1] * SC; cuf = sheet('HD_Cuff', C * SC, LINING, 0.0012, (1, 0.22))
def tube(P, r, seg=6):
    n = len(P); T = un(np.gradient(P, axis=0)); V = []
    for i in range(n): a = un(np.cross(T[i], (0.13, 0.97, 0.21))); b = np.cross(a, T[i]); k = np.linspace(0, 2 * np.pi, seg, endpoint=False); V.append(P[i] + r * (0.6 if i in (0, n - 1) else 1) * (np.cos(k)[:, None] * a + np.sin(k)[:, None] * b))
    return np.concatenate(V), [(i * seg + j, i * seg + (j + 1) % seg, (i + 1) * seg + (j + 1) % seg, (i + 1) * seg + j) for i in range(n - 1) for j in range(seg)] + [tuple(range(seg))[::-1], tuple((n - 1) * seg + j for j in range(seg))]
VV, FF = [], []; ns = 40; cen = row.mean(0)
def on(a): x = (a % 1) * nu; j = int(x); t = x - j; return row[j % nu] * (1 - t) + row[(j + 1) % nu] * t
for i in range(ns):                                                          # one even row of running stitch, sewn by somebody patient
    a0 = (i + RNG.uniform(-.05, .05)) / ns; pts = np.array([on(a0 + 0.60 / ns * t) + SC * un((on(a0 + .6 / ns * t) - cen) * np.array((1, 1, 0))) * (0.0001 + 0.0005 * math.sin(math.pi * t)) for t in np.linspace(0, 1, 5)]); a, b = tube(pts, 0.00042); k = sum(map(len, VV)); VV.append(a); FF += [tuple(i + k for i in q) for q in b]
thr = mesh('HD_Stitches', np.concatenate(VV), FF, THREAD)

# ---------------------------------------------------------------- the rig: a bone per joint; turning one about x closes it
arm = bpy.data.armatures.new('HD_Rig'); rig = bpy.data.objects.new('HD_Rig', arm); sc.collection.objects.link(rig); bpy.context.view_layer.objects.active = rig; bpy.ops.object.mode_set(mode='EDIT'); EB = arm.edit_bones
def bone(n, a, b, parent=None, up=(0, 1, 0), join=False): e = EB.new(n); e.head, e.tail = Z(np.array(a)), Z(np.array(b)); e.parent = parent; e.use_connect = join; e.align_roll(Vector(Z(np.array(up, float)))); return e
w = bone('wrist', (0, 0, 0), (0, 0, -0.045)); t = bone('twist', (0, 0, 0), (0, 0, 0.05), w); fo = bone('fore', (0, 0, 0), (0, 0, 0.05), w); bone('upper', (0, 0, ELB * SC), (0, 0, ELB * SC + 0.05), fo)
for n in FN:
    p = w
    for i in range(3): p = bone(f'{n}{i + 1}', NEW[n][i], NEW[n][i + 1], p, (0, 1, 0) if n != 'thumb' else THUMBUP, i > 0)
bpy.ops.object.mode_set(mode='OBJECT')
for i, b in enumerate(BONES): g = hand.vertex_groups.new(name=b); [g.add([int(k)], float(W[k, i]), 'REPLACE') for k in np.nonzero(W[:, i] > 0.004)[0]]
hand.parent = rig; md = hand.modifiers.new('rig', 'ARMATURE'); md.object = rig; arms = [slv, cuf, thr]
for o in arms:
    zz = np.array([-q.co.y for q in o.data.vertices]); k = sm(zz, (ELB - 0.085) * SC, (ELB + 0.095) * SC) if o is slv else np.zeros(len(zz)); g, h = o.vertex_groups.new(name='fore'), o.vertex_groups.new(name='upper')
    for i, x in enumerate(k): (x < 0.999 and g.add([i], 1 - float(x), 'REPLACE')); (x > 0.001 and h.add([i], float(x), 'REPLACE'))
# how thick each finger is, for the game to know when it touches: radius at both ends of every bone
rad = {}
for n in FN:
    for i in range(3):
        a, b = NEW[n][i], NEW[n][i + 1]; d = un(b - a); k = W[:, BONES.index(f'{n}{i + 1}')] > 0.6; q = v[k] - a; s = q @ d; r = np.linalg.norm(q - np.outer(s, d), axis=-1); rad[f'{n}{i + 1}'] = round(float(np.percentile(r, 45)), 5)
rig['radii'] = [rad[f'{n}{i}'] for n in FN for i in (1, 2, 3)]; rig['tips'] = [round(float(np.max((v[W[:, BONES.index(n + '3')] > 0.6] - NEW[n][2]) @ un(NEW[n][3] - NEW[n][2]))) - 0.0005, 5) for n in FN]; print('radii', rad)

if 'shot' in ARGS:                                                       # a sheet of poses, to judge it like a character
    out = ARGS[ARGS.index('shot') + 1]; sc.render.engine = 'CYCLES'; sc.cycles.samples = 36; sc.cycles.use_denoising = True; sc.render.resolution_x, sc.render.resolution_y = 1700, 850; sc.view_settings.view_transform = 'AgX'; SKIN.node_tree.nodes['Principled BSDF'].inputs['Subsurface Weight'].default_value = 0.12; SKIN.node_tree.nodes['Principled BSDF'].inputs['Subsurface Radius'].default_value = (0.004, 0.002, 0.001)
    wd = bpy.data.worlds.new('w'); sc.world = wd; wd.use_nodes = True; wd.node_tree.nodes['Background'].inputs[0].default_value = (0.55, 0.52, 0.48, 1); wd.node_tree.nodes['Background'].inputs[1].default_value = 0.6
    def pose(c, th=(0, 0, 0, 0), sp=0.0):
        for p in rig.pose.bones: p.rotation_mode = 'XYZ'; p.rotation_euler = (0, 0, 0)
        for i, n in enumerate(FN[:4]): k = c[i]; [setattr(rig.pose.bones[f'{n}{j + 1}'], 'rotation_euler', (-k * r, 0, (i - 1.4) * sp if j == 0 else 0)) for j, r in enumerate((1.35, 1.62, 1.0))]
        rig.pose.bones['thumb1'].rotation_euler = (-th[0], th[3], th[1]); rig.pose.bones['thumb2'].rotation_euler = (-th[2], 0, 0); rig.pose.bones['thumb3'].rotation_euler = (-th[2] * 1.2, 0, 0); bpy.context.view_layer.update()
    e = lambda a, b, c: Matrix.Rotation(math.radians(c), 4, 'Z') @ Matrix.Rotation(math.radians(b), 4, 'Y') @ Matrix.Rotation(math.radians(a), 4, 'X')
    def snap(x, z, R):
        dg = bpy.context.evaluated_depsgraph_get()
        for o in [hand] + arms: me = bpy.data.meshes.new_from_object(o.evaluated_get(dg), depsgraph=dg); q = bpy.data.objects.new('s', me); sc.collection.objects.link(q); q.matrix_world = Matrix.Translation((x, 0, z)) @ R
    pose((0, 0, 0, 0)); snap(-0.33, 0.15, e(80, 0, 0)); snap(-0.12, 0.15, e(80, 180, 0)); pose((0.35, 0.40, 0.46, 0.5), (0.2, 0.0, 0.2, 0)); snap(0.08, 0.15, e(55, 0, 30)); pose((0.95, 0.95, 0.95, 0.95), (0.35, -0.3, 0.5, 0.2)); snap(0.29, 0.15, e(62, 0, -16))
    for o in [hand, rig] + arms: o.hide_render = True
    cam = bpy.data.objects.new('c', bpy.data.cameras.new('c')); sc.collection.objects.link(cam); cam.location = (-0.01, -1.05, 0.26); cam.rotation_euler = (Vector((-0.01, 0, 0.13)) - cam.location).to_track_quat('-Z', 'Y').to_euler(); cam.data.lens = 47; sc.camera = cam
    for loc, en, s, c in (((-0.7, -0.8, 0.9), 15, 0.35, (1, 0.90, 0.76)), ((0.9, -0.4, 0.5), 5, 0.6, (0.75, 0.85, 1)), ((0.1, 0.8, 0.8), 9, 0.4, (1, 0.8, 0.6))): l = bpy.data.lights.new('l', 'AREA'); l.energy = en; l.size = s; l.color = c; q = bpy.data.objects.new('l', l); sc.collection.objects.link(q); q.location = loc; q.rotation_euler = (Vector((0, 0, 0.1)) - q.location).to_track_quat('-Z', 'Y').to_euler()
    sc.render.filepath = out; bpy.ops.render.render(write_still=True)
else:
    for o in arms:
        bpy.context.view_layer.objects.active = o
        for m in list(o.modifiers): bpy.ops.object.modifier_apply(modifier=m.name)
        o.parent = rig; o.modifiers.new('rig', 'ARMATURE').object = rig
    bpy.ops.export_scene.gltf(filepath=ROOT + '/public/assets/models/hands.glb', export_format='GLB', export_apply=False, export_skins=True, export_animations=False, export_yup=True, export_vertex_color='MATERIAL', use_visible=False, export_extras=True)
    print('hands.glb', os.path.getsize(ROOT + '/public/assets/models/hands.glb') >> 10, 'KB')
print('done %.0fs' % (time.time() - T0))
