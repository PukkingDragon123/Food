"""Rig and dress the hands from tools/make_hands.py.   blender -b --factory-startup --python tools/blender/build_hands.py [-- shot out.png]"""
import bpy, bmesh, os, sys, math
import numpy as np
from mathutils import Vector, Matrix, Quaternion
HERE = os.path.dirname(os.path.abspath(__file__)); ROOT = os.path.dirname(os.path.dirname(HERE)); D = dict(np.load(ROOT + '/assets_src/hands/hands.npz')); sc = bpy.context.scene; ARGS = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
for o in list(bpy.data.objects): bpy.data.objects.remove(o)
Z = lambda v: np.stack([v[..., 0], -v[..., 2], v[..., 1]], -1)                # game axes -> Blender's
def mat(name, col, rough, vc=False, sheen=0.0):
    m = bpy.data.materials.new(name); m.use_nodes = True; N, L = m.node_tree.nodes, m.node_tree.links; p = N['Principled BSDF']; p.inputs['Base Color'].default_value = (*col, 1); p.inputs['Roughness'].default_value = rough; p.inputs['Sheen Weight'].default_value = sheen
    if vc: a = N.new('ShaderNodeVertexColor'); a.layer_name = 'Color'; L.new(a.outputs[0], p.inputs['Base Color'])
    return m
def mesh(name, v, f, m, col=None, uv=None):
    me = bpy.data.meshes.new(name); me.from_pydata(Z(v).tolist(), [], [tuple(int(i) for i in q) for q in f]); me.polygons.foreach_set('use_smooth', np.ones(len(me.polygons), bool)); me.materials.append(m)
    if col is not None: a = me.color_attributes.new('Color', 'FLOAT_COLOR', 'POINT'); a.data.foreach_set('color', np.c_[col, np.ones(len(col))].astype(np.float32).ravel())
    if uv is not None: u = me.uv_layers.new(name='UVMap'); li = np.zeros(len(me.loops), np.int32); me.loops.foreach_get('vertex_index', li); u.data.foreach_set('uv', uv[li].astype(np.float32).ravel())
    o = bpy.data.objects.new(name, me); sc.collection.objects.link(o); return o
def sheet(name, G, UV, m, thick):
    nv, nu = G.shape[:2]; f = [(i * nu + j, i * nu + j + 1, (i + 1) * nu + j + 1, (i + 1) * nu + j) for i in range(nv - 1) for j in range(nu - 1)]; o = mesh(name, G.reshape(-1, 3), f, m, None, UV.reshape(-1, 2)); w = bmesh.new(); w.from_mesh(o.data); bmesh.ops.remove_doubles(w, verts=w.verts, dist=1e-5); w.to_mesh(o.data); w.free()        # close the tube
    s = o.modifiers.new('s', 'SOLIDIFY'); s.thickness = thick; s.offset = -1; b = o.modifiers.new('b', 'BEVEL'); b.width = thick * 0.4; b.segments = 2; b.limit_method = 'ANGLE'; b.angle_limit = 1.0; return o
SKIN = mat('HD_Dorayaki', (0.6, 0.35, 0.15), 0.7, True); INDIGO = mat('HD_Indigo', (0.030, 0.052, 0.120), 0.9); LINING = mat('HD_Lining', (0.78, 0.70, 0.56), 0.9); THREAD = mat('HD_Thread', (0.80, 0.74, 0.62), 0.9)
hand = mesh('HD_Hand', D['v'], D['f'], SKIN, D['col']); S, C = D['sleeve'], D['cuff']
slv = sheet('HD_Sleeve', S, D['sleeve_uv'], INDIGO, 0.0016); cuf = sheet('HD_Cuff', C, D['cuff_uv'], LINING, 0.0018)
# sashiko: running stitches in thick cream thread, following the folds of the cloth
def tube(P, r, seg=6):
    n = len(P); T = np.gradient(P, axis=0); T /= np.linalg.norm(T, axis=-1, keepdims=True); V = []
    for i in range(n): a = np.cross(T[i], (0.13, 0.97, 0.21)); a /= np.linalg.norm(a); b = np.cross(a, T[i]); k = np.linspace(0, 2 * np.pi, seg, endpoint=False); rr = r * (0.55 if i in (0, n - 1) else 1); V.append(P[i] + rr * (np.cos(k)[:, None] * a + np.sin(k)[:, None] * b))
    F = [(i * seg + j, i * seg + (j + 1) % seg, (i + 1) * seg + (j + 1) % seg, (i + 1) * seg + j) for i in range(n - 1) for j in range(seg)] + [tuple(range(seg))[::-1], tuple((n - 1) * seg + j for j in range(seg))]; return np.concatenate(V), F
def surf(G, a, b, h):                                                     # a: around 0..1, b: along 0..1, h: proud of the cloth
    nv, nu = G.shape[:2]; x = (a % 1) * (nu - 1); y = b * (nv - 1); i, j = np.clip(int(y), 0, nv - 2), np.clip(int(x), 0, nu - 2); u, w = x - j, y - i; p = G[i, j] * (1 - u) * (1 - w) + G[i, j + 1] * u * (1 - w) + G[i + 1, j] * (1 - u) * w + G[i + 1, j + 1] * u * w
    n = np.cross(G[i + 1, j] - G[i, j], G[i, j + 1] - G[i, j]); n /= np.linalg.norm(n); c = p * np.array((1, 1, 0)); n = n if n @ c > 0 else -n; return p + n * h
V_, F_ = [], []; RNG = np.random.default_rng(4)
def stitch(G, A, B, r=0.00062, arch=0.0009):
    P = np.array([surf(G, A[0] + (B[0] - A[0]) * t, A[1] + (B[1] - A[1]) * t, 0.0002 + arch * math.sin(math.pi * t)) for t in np.linspace(0, 1, 5)]); v, f = tube(P, r); k = sum(len(q) for q in V_); V_.append(v); F_.extend([tuple(i + k for i in q) for q in f])
N = 26
for i in range(N): stitch(C, ((i + RNG.uniform(-.06, .06)) / N, 0.80), ((i + 0.60) / N, 0.80 + RNG.uniform(-.02, .02)))            # round the turned back band
# asanoha would be too much for a sleeve: overlapping waves (seigaiha) in single stitches, one band above the cuff
M = 9
for ring in range(2):
    for m in range(M):
        for q, rad in enumerate((0.050, 0.030)):
            n = (6, 4)[q]
            for s in range(n):
                t0, t1 = [math.pi * (s + e) / n for e in (0.14, 0.82)]; c = (m + 0.5 * ring) / M; b0 = 0.094 + ring * 0.046
                stitch(S, (c + math.cos(t0) * rad, b0 + math.sin(t0) * rad * 1.18), (c + math.cos(t1) * rad, b0 + math.sin(t1) * rad * 1.18), 0.00055, 0.0007)
thr = mesh('HD_Stitches', np.concatenate(V_), F_, THREAD)
# ---------------------------------------------------------------- the rig: a bone per joint, -z of the game along the finger
J = {str(n): Z(j) for n, j in zip(D['names'], D['joints'])}; arm = bpy.data.armatures.new('HD_Rig'); rig = bpy.data.objects.new('HD_Rig', arm); sc.collection.objects.link(rig); bpy.context.view_layer.objects.active = rig; bpy.ops.object.mode_set(mode='EDIT')
w = arm.edit_bones.new('wrist'); w.head = (0, 0, 0); w.tail = (0, 0.045, 0); w.roll = 0
fo = arm.edit_bones.new('fore'); fo.head = (0, 0, 0); fo.tail = (0, -0.05, 0); fo.roll = 0; fo.parent = w
for n, (a, b, c) in J.items():
    e1 = arm.edit_bones.new(n + '1'); e1.head, e1.tail = a, b; e1.parent = w; e2 = arm.edit_bones.new(n + '2'); e2.head, e2.tail = b, c; e2.parent = e1; e2.use_connect = True
    for e in (e1, e2): e.align_roll(Vector((0, 0, 1)) if n != 'thumb' else Vector((0.55, 0.25, 0.8)))                                 # so that turning about x curls it
bpy.ops.object.mode_set(mode='OBJECT')
for i, b in enumerate(D['bones']): g = hand.vertex_groups.new(name=str(b)); [g.add([int(k)], float(D['w'][k, i]), 'REPLACE') for k in np.nonzero(D['w'][:, i] > 0.004)[0]]
dc = hand.modifiers.new('d', 'DECIMATE'); dc.ratio = 0.42; bpy.context.view_layer.objects.active = hand; bpy.ops.object.modifier_apply(modifier='d')
hand.parent = rig; md = hand.modifiers.new('rig', 'ARMATURE'); md.object = rig
arms = [slv, cuf, thr]; root = bpy.data.objects.new('HD_Arm', None); sc.collection.objects.link(root)
for o in arms: o.parent = root
if 'shot' in ARGS:                                                       # a turntable of poses, to judge it like a character
    out = ARGS[ARGS.index('shot') + 1]; sc.render.engine = 'CYCLES'; sc.cycles.samples = 40; sc.cycles.use_denoising = True; sc.render.resolution_x, sc.render.resolution_y = 1500, 900; sc.view_settings.view_transform = 'AgX'
    wd = bpy.data.worlds.new('w'); sc.world = wd; wd.use_nodes = True; wd.node_tree.nodes['Background'].inputs[0].default_value = (0.55, 0.52, 0.48, 1); wd.node_tree.nodes['Background'].inputs[1].default_value = 0.55
    for n, col, rough in (('HD_Indigo', None, None),): pass
    def pose(cu, th=0.3, spread=0.0):
        for p in rig.pose.bones: p.rotation_mode = 'XYZ'; p.rotation_euler = (0, 0, 0)
        for i, n in enumerate(('index', 'middle', 'little')): c = cu[i] if hasattr(cu, '__len__') else cu; rig.pose.bones[n + '1'].rotation_euler = (-c * 1.15, 0, (i - 1) * -spread); rig.pose.bones[n + '2'].rotation_euler = (-c * 1.25, 0, 0)
        rig.pose.bones['thumb1'].rotation_euler = (-th * 0.8, 0, 0); rig.pose.bones['thumb2'].rotation_euler = (-th * 0.9, 0, 0); bpy.context.view_layer.update()
    shown = []
    def snap(x, z, R):
        dg = bpy.context.evaluated_depsgraph_get()
        for o in [hand] + arms: e = o.evaluated_get(dg); me = bpy.data.meshes.new_from_object(e, depsgraph=dg); q = bpy.data.objects.new('s', me); sc.collection.objects.link(q); q.matrix_world = Matrix.Translation((x, 0, z)) @ R @ (Matrix.Identity(4)); shown.append(q)
    e = lambda a, b, c: Matrix.Rotation(math.radians(c), 4, 'Z') @ Matrix.Rotation(math.radians(b), 4, 'Y') @ Matrix.Rotation(math.radians(a), 4, 'X')
    pose(0, 0, 0); snap(-0.235, 0.10, e(68, 0, 0)); pose(0, 0, 0); snap(-0.05, 0.10, e(68, 180, 0) ); pose(0.45, 0.35); snap(0.13, 0.10, e(55, 0, 28)); pose(1.0, 0.95); snap(0.30, 0.10, e(62, 0, -14))
    for o in [hand, rig, root] + arms: o.hide_render = True
    cam = bpy.data.objects.new('c', bpy.data.cameras.new('c')); sc.collection.objects.link(cam); cam.location = (0.03, -0.95, 0.22); cam.rotation_euler = (Vector((0.03, 0, 0.125)) - cam.location).to_track_quat('-Z', 'Y').to_euler(); cam.data.lens = 58; sc.camera = cam
    for loc, en, s, c in (((-0.7, -0.7, 0.9), 14, 0.35, (1, 0.90, 0.74)), ((0.9, -0.3, 0.5), 5, 0.6, (0.75, 0.85, 1)), ((0.1, 0.8, 0.8), 9, 0.4, (1, 0.8, 0.6))): l = bpy.data.lights.new('l', 'AREA'); l.energy = en; l.size = s; l.color = c; q = bpy.data.objects.new('l', l); q.location = loc; q.rotation_euler = (Vector((0, 0, 0.1)) - Vector(loc)).to_track_quat('-Z', 'Y').to_euler(); sc.collection.objects.link(q)
    sc.render.filepath = out; bpy.ops.render.render(write_still=True)
else:
    for o in arms:
        bpy.context.view_layer.objects.active = o
        for m in list(o.modifiers): bpy.ops.object.modifier_apply(modifier=m.name)
    bpy.ops.export_scene.gltf(filepath=ROOT + '/public/assets/models/hands.glb', export_format='GLB', export_apply=False, export_skins=True, export_animations=False, export_yup=True, export_vertex_color='MATERIAL', use_visible=False)
    print('hands.glb', os.path.getsize(ROOT + '/public/assets/models/hands.glb') >> 10, 'KB')
