"""Nagi, from life: a giant Pacific octopus scanned whole by ffish.asia (CC0). Its arms lie across each other, so they cannot be moved as they
are. Instead: the head and body are kept, ONE arm is unrolled (walk down its middle, look outwards all round: how far away is the skin?),
and the web is taken from its back. The full scan's colour and skin are then photographed onto the three light pieces.
tools/make_octopus.py puts an animal with eight free arms together from them.

    python3 tools/make_octopus.py path && blender -b --factory-startup --python tools/blender/scan_octopus.py
      -> assets_src/creatures/{head,arm,web}.npz + _c.png + _n.png
"""
import bpy, os, glob, numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree
ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))); D = f'{ROOT}/assets_src/creatures'; NS, NT = 768, 144; CUT = .42
bpy.ops.wm.read_factory_settings(use_empty=True); bpy.ops.import_scene.gltf(filepath=f'{ROOT}/assets_src/sketchfab/octopus_giant.glb'); bpy.context.view_layer.update(); S = bpy.context.scene
for o in list(bpy.data.objects):
    if o.type == 'MESH' and o.data.materials[0].name.startswith('Material'): bpy.data.objects.remove(o)
for m in bpy.data.materials:
    for x in list(m.node_tree.nodes if m.node_tree else []):
        if x.type == 'TEX_IMAGE' and 'tex' in m.name: x.image = bpy.data.images.load(glob.glob(f"{D}/octopus/*{'tex1' if 'tex1' in m.name else 'tex0'}*")[0]); e = m.node_tree.nodes.new('ShaderNodeEmission'); m.node_tree.links.new(x.outputs[0], e.inputs[0]); m.node_tree.links.new(e.outputs[0], [q for q in m.node_tree.nodes if q.type == 'OUTPUT_MATERIAL'][0].inputs[0])
ms = [o for o in bpy.data.objects if o.type == 'MESH']; bpy.ops.object.select_all(action='DESELECT'); [o.select_set(True) for o in ms]; bpy.context.view_layer.objects.active = ms[0]; bpy.ops.object.parent_clear(type='CLEAR_KEEP_TRANSFORM'); bpy.ops.object.transform_apply(location=True, rotation=True, scale=True); bpy.ops.object.join(); hi = bpy.context.object; bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.mesh.remove_doubles(threshold=1.2e-5); bpy.ops.object.mode_set(mode='OBJECT')
me = hi.data; V = np.empty(len(me.vertices) * 3, 'f4'); me.vertices.foreach_get('co', V); V = V.reshape(-1, 3); F = np.empty(len(me.loops), 'i4'); me.loops.foreach_get('vertex_index', F); F = F.reshape(-1, 3); T = BVHTree.FromPolygons(V.tolist(), F.tolist(), all_triangles=True); print('SCAN', len(V), len(F))
def bake(o, out, w, h, ext, far):
    m = bpy.data.materials.new(out); m.use_nodes = True; o.data.materials.clear(); o.data.materials.append(m); n = m.node_tree.nodes.new('ShaderNodeTexImage'); m.node_tree.nodes.active = n; S.render.engine = 'CYCLES'; S.cycles.samples = 1; b = S.render.bake; b.use_selected_to_active = True; b.cage_extrusion = ext; b.max_ray_distance = far; b.margin = 4; bpy.ops.object.select_all(action='DESELECT'); hi.select_set(True); o.select_set(True); bpy.context.view_layer.objects.active = o
    for kind, k, cs in (('EMIT', 'c', 'sRGB'), ('NORMAL', 'n', 'Non-Color')): im = bpy.data.images.new(out + k, w, h, alpha=True); im.colorspace_settings.name = cs; im.generated_color = (.5, .5, 1, 0) if k == 'n' else (.4, .25, .2, 0); n.image = im; bpy.ops.object.bake(type=kind); im.filepath_raw = f'{D}/{out}_{k}.png'; im.file_format = 'PNG'; im.save()
    print('BAKED', out)
def grid(name, P, wrap=False):
    h, w = P.shape[:2]; me = bpy.data.meshes.new(name); f = []; uv = []
    for j in range(h - 1):
        for i in range(w - 1): f.append((j * w + i, j * w + i + 1, (j + 1) * w + i + 1, (j + 1) * w + i)); uv += [(i / (w - 1), j / (h - 1)), ((i + 1) / (w - 1), j / (h - 1)), ((i + 1) / (w - 1), (j + 1) / (h - 1)), (i / (w - 1), (j + 1) / (h - 1))]
    me.from_pydata(P.reshape(-1, 3).tolist(), [], f); u = me.uv_layers.new(name='UVMap'); u.data.foreach_set('uv', np.array(uv, 'f4').ravel()); me.shade_smooth(); o = bpy.data.objects.new(name, me); S.collection.objects.link(o); return o
# the way down it (tools/make_octopus.py path: the shortest way through the middle of the scan)
W = np.load(f'{D}/arm_path.npy')
def spline(P, m, sm=.05):
    s = np.r_[0, np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=1))]; Q = np.linspace(0, s[-1], m); from_ = np.stack([np.interp(Q, s, P[:, i]) for i in range(3)], 1); k = max(3, int(m * sm)) | 1; w = np.hanning(k + 2)[1:-1]; w /= w.sum(); e = np.pad(from_, ((k // 2, k // 2), (0, 0)), 'reflect', reflect_type='odd'); return np.stack([np.convolve(e[:, i], w, 'valid') for i in range(3)], 1)
def frames(P, up):
    t = np.gradient(P, axis=0); t /= np.linalg.norm(t, axis=1, keepdims=True); d = np.array(up, float); out = []
    for i in range(len(P)): d = d - t[i] * (d @ t[i]); d /= np.linalg.norm(d); out.append(d.copy())
    return t, np.array(out)
C = spline(W, 160)
for it in range(5):
    t, d = frames(C, (0, 0, -1)); e = np.cross(t, d); lim = np.interp(np.linspace(0, 1, len(C)), [0, .3, .7, 1], [.55, .42, .24, .12]); new = C.copy()
    for i, p in enumerate(C):
        a = np.linspace(0, 2 * np.pi, 48, endpoint=False); D_ = np.cos(a)[:, None] * d[i] + np.sin(a)[:, None] * e[i]; r = []
        for q in D_: h = T.ray_cast(Vector(p), Vector(q), float(lim[i])); r.append(h[3] if h[0] is not None else np.nan)
        r = np.array(r); ok = np.isfinite(r)
        if ok.sum() > 14: m_ = np.nanmedian(r); ok &= r < 1.7 * m_; opp = np.roll(r, 24); both = ok & np.roll(ok, 24); mv = (D_[both] * ((r - opp)[both] / 2)[:, None]).mean(0) if both.sum() > 14 else 0; q_ = np.linalg.norm(mv); mv = mv * min(1, .03 / (q_ + 1e-9)); new[i] = p + .8 * mv
    C = spline(new, 160, .03)
L = np.linalg.norm(np.diff(C, axis=0), axis=1).sum(); C = spline(C, NS); t, d = frames(C, (0, 0, -1)); x_ = np.linspace(0, 1, NS); tw = (np.interp(x_, [0, .2, .3, .45, .6, .7, 1], [.47, .42, .39, .365, .365, .37, .38]) - .5) * 2 * np.pi; e = np.cross(t, d); d, e = np.cos(tw)[:, None] * d + np.sin(tw)[:, None] * e, -np.sin(tw)[:, None] * d + np.cos(tw)[:, None] * e          # the suckers in the middle of the picture
lim = np.interp(x_, [0, .3, .7, 1], [.62, .48, .30, .16]); R = np.full((NT, NS), np.nan); A = (np.arange(NT) / (NT - 1) - .5) * 2 * np.pi
for i in range(NS):
    for j in range(NT):
        q = np.cos(A[j]) * d[i] + np.sin(A[j]) * e[i]; loc, nor, k, r = T.ray_cast(Vector(C[i]), Vector(q), float(lim[i]))
        if loc is not None and np.array(nor) @ q > -.2: R[j, i] = r
m = np.nanmedian(R, 0); ok = np.isfinite(R) & (R < 1.62 * m) & (R > .45 * m)
def soft(a, k): w = np.hanning(k + 2)[1:-1]; w /= w.sum(); return np.convolve(np.pad(a, k // 2, 'edge'), w, 'valid')
Q = np.where(ok, R, np.nan); flip = Q[::-1]; Q = np.where(np.isfinite(Q), Q, flip)
for j in range(NT): g = np.isfinite(Q[j]); Q[j] = np.interp(np.arange(NS), np.nonzero(g)[0], Q[j][g]) if g.any() else m
Q[-1] = Q[0] = (Q[0] + Q[-1]) / 2; P = C[None] + Q[..., None] * (np.cos(A)[:, None, None] * d[None] + np.sin(A)[:, None, None] * e[None]); o = grid('arm', P); bake(o, 'arm', 2048, 512, .03, .05); np.savez(f'{D}/arm.npz', r=Q, ok=ok, med=soft(np.nan_to_num(m, nan=.1), 61), len=L); print('ARM', round(L, 2), 'guessed', round(1 - ok.mean(), 3))
# the web: what lies on its back between the arms, seen from above
X_, Y_ = np.meshgrid(np.linspace(-1.35, .62, 128), np.linspace(-.80, .78, 96)); Z = np.full(X_.shape, np.nan)
for i in np.ndindex(X_.shape):
    h = T.ray_cast(Vector((X_[i], Y_[i], 3)), Vector((0, 0, -1)), 4.)
    if h[0] is not None: Z[i] = h[0].z
Z = np.where(np.isfinite(Z), Z, np.nanmedian(Z)); o = grid('web', np.stack([X_, Y_, Z], -1)); bake(o, 'web', 1024, 832, .05, .12)
# the head and the body
lo = hi.copy(); lo.data = hi.data.copy(); S.collection.objects.link(lo); bpy.ops.object.select_all(action='DESELECT'); lo.select_set(True); bpy.context.view_layer.objects.active = lo; bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.mesh.bisect(plane_co=(CUT, 0, 0), plane_no=(1, 0, 0), clear_inner=True, clear_outer=False); bpy.ops.object.mode_set(mode='OBJECT')
q = lo.modifiers.new('d', 'DECIMATE'); q.ratio = 17000 / len(lo.data.polygons); bpy.ops.object.modifier_apply(modifier='d'); bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.mesh.quads_convert_to_tris(); bpy.ops.mesh.delete_loose(); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.uv.smart_project(angle_limit=1.3, island_margin=.002, area_weight=.4); bpy.ops.object.mode_set(mode='OBJECT'); lo.data.shade_smooth(); [setattr(p, 'material_index', 0) for p in lo.data.polygons]; bake(lo, 'head', 2048, 2048, .03, .07)
me = lo.data; v = np.empty(len(me.vertices) * 3, 'f4'); me.vertices.foreach_get('co', v); f = np.array([p.vertices[:] for p in me.polygons], 'i4'); uv = np.empty(len(me.loops) * 2, 'f4'); me.uv_layers.active.data.foreach_get('uv', uv); np.savez(f'{D}/head.npz', v=v.reshape(-1, 3), f=f, uv=uv.reshape(-1, 3, 2)); print('HEAD', len(me.vertices), len(f))
