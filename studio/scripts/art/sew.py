"""Small helpers for things that are sewn, knitted or carved: meshes from numbers, threads, turned shapes, and how much light reaches each fold. y is up, z looks forward."""
import bpy, numpy as np, math
from mathutils import Vector
from mathutils.bvhtree import BVHTree
T = 2 * math.pi
def mesh(name, v, f, uv=None):
    me = bpy.data.meshes.new(name); me.from_pydata(np.asarray(v, float).tolist(), [], [list(map(int, q)) for q in f]); me.update(); o = bpy.data.objects.new(name, me); bpy.context.collection.objects.link(o)
    if uv is not None: l = me.uv_layers.new(name='UVMap'); i = np.zeros(len(me.loops), int); me.loops.foreach_get('vertex_index', i); l.data.foreach_set('uv', np.asarray(uv, np.float32)[i].ravel())
    for p in me.polygons: p.use_smooth = True
    return o
def tube(p, r, n=5):
    """A thread along points."""
    p = np.asarray(p, float); d = np.gradient(p, axis=0); d /= np.linalg.norm(d, axis=1, keepdims=True) + 1e-9; a = np.cross(d, [.31, .52, .79]); a /= np.linalg.norm(a, axis=1, keepdims=True); b = np.cross(d, a); r = np.broadcast_to(r, len(p)); k = np.arange(n) * T / n
    v = (p[:, None] + r[:, None, None] * (np.cos(k)[None, :, None] * a[:, None] + np.sin(k)[None, :, None] * b[:, None])).reshape(-1, 3); f = [(i * n + j, i * n + (j + 1) % n, (i + 1) * n + (j + 1) % n, (i + 1) * n + j) for i in range(len(p) - 1) for j in range(n)]; f += [tuple(range(n))[::-1], tuple((len(p) - 1) * n + j for j in range(n))]; return v, f
def join(parts):
    V, F, n = [], [], 0
    for v, f in parts: V.append(v); F += [tuple(i + n for i in q) for q in f]; n += len(v)
    return np.concatenate(V), F
def shade(objs, others=(), rays=72, far=.22, name='_AO'):
    """How open each point is to the light, for the folds."""
    V, F, n = [], [], 0
    for o in [*objs, *others]:
        m = o.matrix_world; V += [m @ v.co for v in o.data.vertices]; F += [[i + n for i in p.vertices] for p in o.data.polygons]; n = len(V)
    t = BVHTree.FromPolygons(V, F); k = np.arange(rays) + .5; ph = k * math.pi * (3 - math.sqrt(5)); z = np.sqrt(1 - k / rays); r = np.sqrt(1 - z * z); D = np.stack([np.cos(ph) * r, np.sin(ph) * r, z], 1)
    for o in objs:
        me = o.data; q = np.zeros(len(me.vertices), np.float32)
        for i, v in enumerate(me.vertices):
            nn = np.array(v.normal); a = np.cross(nn, [.3, .5, .81]); a /= np.linalg.norm(a) + 1e-9; b = np.cross(nn, a); W = D[:, :1] * a + D[:, 1:2] * b + D[:, 2:] * nn; p = v.co + v.normal * .003; hit = 0.
            for w in W:
                h = t.ray_cast(p, Vector(w), far)[3]
                if h is not None: hit += 1 - h / far * .7
            q[i] = 1 - hit / rays
        at = me.attributes.new(name, 'FLOAT', 'POINT'); at.data.foreach_set('value', q)
def thin(o, tris):
    n = sum(len(p.vertices) - 2 for p in o.data.polygons)
    if n > tris: bpy.context.view_layer.objects.active = o; m = o.modifiers.new('d', 'DECIMATE'); m.ratio = tris / n; bpy.ops.object.modifier_apply(modifier='d')
    print(o.name, len(o.data.vertices), len(o.data.polygons)); return o
def lathe(prof, n=48, wob=None, uvs=.30, cap=False, turn=T):
    """A turned shape from (radius, height) pairs, bottom to top; `wob(angle, i, r, y)` may bend it."""
    p = np.asarray(prof, float); m = len(p); full = turn >= T - 1e-6; th = np.arange(n + 1) * turn / n; A, I = np.meshgrid(th, np.arange(m), indexing='ij'); r, y = p[I, 0], p[I, 1]
    if wob: r, y = wob(A, I, r, y)
    if full: r[-1], y[-1] = r[0], y[0]
    L = np.concatenate([[0], np.cumsum(np.hypot(np.diff(p[:, 0]), np.diff(p[:, 1])))]); R = max(p[:, 0].max(), 1e-3); v = np.stack([np.sin(A) * r, y, np.cos(A) * r], -1).reshape(-1, 3); uv = np.stack([A * R, L[I]], -1).reshape(-1, 2) / uvs; f = [(i * m + j, (i + 1) * m + j, (i + 1) * m + j + 1, i * m + j + 1) for i in range(n) for j in range(m - 1)]; return v, f, uv
def spine(path, rad, n=40, wob=None, uvs=.30):
    """A sleeve of cloth along a bent line, `rad` at each point."""
    p = np.asarray(path, float); d = np.gradient(p, axis=0); d /= np.linalg.norm(d, axis=1, keepdims=True); a = np.zeros_like(p); x = np.array([1., 0, 0])
    for i in range(len(p)): x = x - d[i] * (x @ d[i]); x /= np.linalg.norm(x); a[i] = x
    b = np.cross(d, a); th = np.arange(n + 1) * T / n; A, I = np.meshgrid(th, np.arange(len(p)), indexing='ij'); r = np.asarray(rad)[I]; r = wob(A, I, r) if wob else r; r[-1] = r[0]; v = p[I] + r[..., None] * (np.sin(A)[..., None] * a[I] - np.cos(A)[..., None] * b[I]); L = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(p, axis=0), axis=1))]); m = len(p); uv = np.stack([A * max(rad), L[I]], -1).reshape(-1, 2) / uvs; return v.reshape(-1, 3), [(i * m + j, i * m + j + 1, (i + 1) * m + j + 1, (i + 1) * m + j) for i in range(n) for j in range(m - 1)], uv
def block(cx, cy, cz, sx, sy, sz, b=.006, k=2):
    """A box with soft edges."""
    me = bpy.data.meshes.new('b'); import bmesh; q = bmesh.new(); bmesh.ops.create_cube(q, size=1); [setattr(v, 'co', Vector((v.co.x * sx + cx, v.co.y * sy + cy, v.co.z * sz + cz))) for v in q.verts]; bmesh.ops.bevel(q, geom=list(q.edges), offset=min(b, .48 * min(sx, sy, sz)), segments=k, profile=.5, affect='EDGES'); q.to_mesh(me); q.free(); v = np.array([x.co[:] for x in me.vertices]); f = [tuple(p.vertices) for p in me.polygons]; bpy.data.meshes.remove(me); return v, f
def ball(cx, cy, cz, r, n=16, s=(1, 1, 1)): v, f, _ = lathe([(max(1e-4, math.sin(a) * r), -math.cos(a) * r) for a in np.linspace(0, math.pi, n // 2 + 1)], n); return v * np.array(s) + np.array([cx, cy, cz]), f
def put(v, at=(0, 0, 0), r=(0, 0, 0), s=1):
    from mathutils import Euler; m = np.array(Euler(r, 'XYZ').to_matrix()); return (np.asarray(v) * s) @ m.T + np.array(at)
def made(name, parts, kind, color, ao=None, solid=0):
    """One object of one material; its name tells the window what it is of: felt#a5382a."""
    v, f = join([(p[0], p[1]) for p in parts]); uv = np.concatenate([p[2] for p in parts]) if all(len(p) > 2 for p in parts) else None; o = mesh(name, v, f, uv); m = bpy.data.materials.get(f'{kind}{color}') or bpy.data.materials.new(f'{kind}{color}'); o.data.materials.append(m)
    if solid: bpy.context.view_layer.objects.active = o; q = o.modifiers.new('s', 'SOLIDIFY'); q.thickness = solid; q.offset = -1; bpy.ops.object.modifier_apply(modifier='s')
    return o
def field(f, lo, hi, s, blur=.8):
    """The surface where a field of numbers is zero."""
    from skimage.measure import marching_cubes; from scipy.ndimage import gaussian_filter
    ax = [np.arange(a, b, s) for a, b in zip(lo, hi)]; g = f(*np.meshgrid(*ax, indexing='ij')).astype(np.float32); g = gaussian_filter(g, blur) if blur else g; v, t, _, _ = marching_cubes(g, 0, spacing=(s, s, s)); return v + np.array(lo), t
def smooth(o, n=2, k=.5): bpy.context.view_layer.objects.active = o; m = o.modifiers.new('s', 'SMOOTH'); m.factor = k; m.iterations = n; bpy.ops.object.modifier_apply(modifier='s'); return o
def export(path, objs):
    import os
    for o in bpy.data.objects: o.select_set(o in objs)
    bpy.ops.export_scene.gltf(filepath=path, export_format='GLB', use_selection=True, export_attributes=True, export_yup=False, export_materials='EXPORT', export_animations=False); print(os.path.basename(path), os.path.getsize(path) // 1024, 'KB', sum(len(o.data.polygons) for o in objs), 'faces')
