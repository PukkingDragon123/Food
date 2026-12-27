"""The diving suit that walks by itself: CyberMysticVR's diver (CC BY, credited), dressed again.

The canvas is really hung on him (a cloth simulation, so it folds where cloth folds), copper, brass, lead and leather are
worn where hands and water wear them, the helmet is bigger and hollow, its front window is a part of its own, and he has a
skeleton with the names src/story/knight.js expects, every bone unrotated.

    python3 tools/fetch_sketchfab.py get 19a83e61364f4bcc964eb749529a70e6 diver
    blender -b --factory-startup --python tools/blender/build_diver.py  &&  node tools/pack_glb.mjs public/assets/models/diver.glb
"""
import bpy, bmesh, sys, os, math, time, numpy as np
from mathutils import Vector, Matrix
ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))); SRC = f'{ROOT}/assets_src/sketchfab/diver.glb'; WORK = f'{ROOT}/assets_src/diver'; TEX = f'{ROOT}/assets_src/market/tex1k'; OUT = f'{ROOT}/public/assets/models/diver.glb'; ARG = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []; T0 = time.time(); say = lambda *a: print('DIVER', round(time.time() - T0), *a, flush=True)
bpy.ops.wm.read_factory_settings(use_empty=True); bpy.ops.import_scene.gltf(filepath=SRC); S = bpy.context.scene; SCALE, HELM, RING = 1.2, 1.28, 1.207
M = Matrix.Scale(SCALE, 4) @ Matrix.Rotation(math.pi / 2, 4, 'Z'); P = {}
for o in [o for o in S.objects if o.type == 'MESH']:
    n = o.data.materials[0].name[:-4]
    if n in ('GROUND', 'BUBBLES'): continue
    o.data.transform(M @ o.matrix_world); o.data.transform(Matrix.Translation((.0205, 0, .68 * SCALE))); P[n] = o; o.name = n
    o.parent = None; o.matrix_world = Matrix(); bm = bmesh.new(); bm.from_mesh(o.data); bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5); bm.to_mesh(o.data); bm.free()
for o in list(S.objects):
    if o not in P.values(): bpy.data.objects.remove(o)
cy = np.mean([v.co.y for v in P['HELMET'].data.vertices]); say('helmet sits at y', round(cy, 3))
def islands(o):
    par = list(range(len(o.data.vertices)))
    def f(a):
        while par[a] != a: par[a] = par[par[a]]; a = par[a]
        return a
    for e in o.data.edges:
        a, b = f(e.vertices[0]), f(e.vertices[1])
        if a != b: par[a] = b
    G = {}
    for i in range(len(par)): G.setdefault(f(i), []).append(i)
    return list(G.values())
def co(o): a = np.empty(len(o.data.vertices) * 3, np.float32); o.data.vertices.foreach_get('co', a); return a.reshape(-1, 3)
def put(o, a): o.data.vertices.foreach_set('co', np.asarray(a, np.float32).ravel()); o.data.update()
def split(o, ids, name):                                                      # these vertices become an object of their own
    c = o.copy(); c.data = o.data.copy(); c.name = name; S.collection.objects.link(c); ids = set(ids)
    for q, keep in ((o, False), (c, True)):
        bm = bmesh.new(); bm.from_mesh(q.data); bmesh.ops.delete(bm, geom=[v for v in bm.verts if (v.index in ids) != keep], context='VERTS'); bm.to_mesh(q.data); bm.free()
    return c
S_ = lambda x, a, b: (lambda t: t * t * (3 - 2 * t))(np.clip((np.asarray(x) - a) / (b - a), 0, 1))
# ---------------------------------------------------------------- a bigger head: somebody lives in it
for n in ('HELMET', 'GLASS', 'METAL', 'HOSE'):
    a = co(P[n]); k = S_(a[:, 2], .90, 1.20) if n == 'HOSE' else 1.0; g = 1 + (HELM - 1) * k; a[:, 0] *= g; a[:, 1] = cy + (a[:, 1] - cy) * g; a[:, 2] = RING + (a[:, 2] - RING) * g; put(P[n], a)
C = Vector((0, cy, RING + (1.3465 - RING) * HELM)); R = .0535 * HELM; say('window', [round(x, 3) for x in C], 'r', round(R, 3))
# the front window opens: guards, ring and glass of it are one part, and so are the holes behind every window
F = []; a = co(P['METAL'])
for I in islands(P['METAL']):
    q = a[I]; lo, hi = q.min(0), q.max(0); c = (lo + hi) / 2
    if lo[1] < cy - .135 * HELM and hi[1] < cy - .10 * HELM and np.hypot(c[0], c[2] - C.z) < R * .5: F += I
face = split(P['METAL'], F, 'FACE'); a = co(P['GLASS']); G = [i for I in islands(P['GLASS']) for i in I if a[I][:, 1].max() < cy - .1 * HELM]; pane = split(P['GLASS'], G, 'PANE'); say('faceplate', len(F), 'pane', len(G), [x.round(3).tolist() for x in (co(face).min(0), co(face).max(0))])
h = P['HELMET']; bm = bmesh.new(); bm.from_mesh(h.data); [bmesh.ops.subdivide_edges(bm, edges=bm.edges, cuts=1) for _ in range(2)]
def inside(v):
    x, y, z = v.co.x, v.co.y - cy, v.co.z; W = 1.3465
    return (y < -.06 and math.hypot(x, z - C.z) < R * .93) or (abs(x) > .06 and math.hypot(y + .022 * HELM, z - C.z) < .0435 * HELM * .95)
bmesh.ops.delete(bm, geom=[f for f in bm.faces if all(inside(v) for v in f.verts)], context='FACES'); bm.to_mesh(h.data); bm.free(); say('helmet', len(h.data.vertices))
# ---------------------------------------------------------------- the canvas
b = P['BODY']; hands = [I for I in islands(b) if len(I) < 2000]; a = co(b); left = [I for I in hands if a[I][:, 0].mean() > 0]; hand = split(b, sum(hands, []), 'HANDS')
src = b.copy(); src.data = b.data.copy(); src.name = 'inner'; S.collection.objects.link(src); a = co(src); nrm = np.array([v.normal for v in src.data.vertices]); put(src, a - nrm * .010)
bm = bmesh.new(); bm.from_mesh(b.data); bmesh.ops.subdivide_edges(bm, edges=bm.edges, cuts=1, use_grid_fill=True); bm.to_mesh(b.data); bm.free(); a = co(b); say('canvas', len(a), 'points')
rng = np.random.default_rng(3); put(b, a + rng.normal(0, .0009, a.shape))
from mathutils.kdtree import KDTree
rim = np.concatenate([co(P['METAL_Neck']), co(P['RUBBER'])[co(P['RUBBER'])[:, 2] > 1.0]]); kd = KDTree(len(rim)); [kd.insert(q, i) for i, q in enumerate(rim)]; kd.balance(); near = np.array([kd.find(q)[2] for q in a])
x, y, z = np.abs(a[:, 0]), a[:, 1], a[:, 2]; pin = np.zeros(len(a)); arm = x > .185
pin = np.maximum.reduce([1 - S_(z, .145, .19), 1 - S_(near, .022, .06), S_(z, 1.10, 1.15) * (1 - S_(x, .15, .2)), np.where(arm, 1 - S_(z, .80, .845), 0), np.where(arm, 0, .85 * S_(z, .745, .775) * (1 - S_(z, .87, .90)))])
g = b.vertex_groups.new(name='pin')
for i, w in enumerate(pin):
    if w > .001: g.add([i], float(w), 'REPLACE')
src.modifiers.new('c', 'COLLISION'); src.collision.thickness_outer = .002; src.collision.cloth_friction = 12
m = b.modifiers.new('cloth', 'CLOTH'); q = m.settings; q.quality = 7; q.mass = .35; q.tension_stiffness = q.compression_stiffness = 22; q.shear_stiffness = 9; q.bending_stiffness = 1.6; q.tension_damping = q.compression_damping = 8; q.bending_damping = 1.5; q.air_damping = 2; q.vertex_group_mass = 'pin'; q.pin_stiffness = 1; q.shrink_min = q.shrink_max = -.085; q.use_pressure = True; q.uniform_pressure_force = .35; m.collision_settings.distance_min = .003; m.collision_settings.use_self_collision = True; m.collision_settings.self_distance_min = .003; m.point_cache.frame_start = 1; m.point_cache.frame_end = 60
for f in range(1, int(os.environ.get('FRAMES', 42)) + 1): S.frame_set(f)
dg = bpy.context.evaluated_depsgraph_get(); done = bpy.data.meshes.new_from_object(b.evaluated_get(dg)); b.modifiers.clear(); b.data = done; e = np.linalg.norm(co(b) - a, axis=1); say('folded: moved', round(float(e.mean()) * 1000, 1), 'mm, at most', round(float(e.max()) * 1000)); bpy.data.objects.remove(src)
a = co(b); 
if True:                                                                      # one breath of smoothing, so the folds are soft
    bm = bmesh.new(); bm.from_mesh(b.data); bmesh.ops.smooth_vert(bm, verts=bm.verts, factor=.35, use_axis_x=True, use_axis_y=True, use_axis_z=True); bm.to_mesh(b.data); bm.free()
for o in S.objects:
    if o.type == 'MESH': o.data.polygons.foreach_set('use_smooth', np.ones(len(o.data.polygons), bool)); o.data.update()
bpy.ops.wm.save_as_mainfile(filepath=f'{WORK}/dressed.blend'); say('saved', [(o.name, len(o.data.vertices)) for o in S.objects if o.type == 'MESH'])
