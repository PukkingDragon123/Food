"""Sliced almonds (アーモンドスライス) for the hedgehog florentine cookies, cut from a real almond scan.

blender -b --factory-startup --python tools/blender/build_almonds.py
Source: assets_src/sketchfab/almond_scan/almond_scan.glb ("Almond" by scansource3d, CC BY 4.0).
The scan is aligned by its principal axes (length X, width Y, thickness Z), scaled to a real 23 mm almond,
then sliced with an exact boolean through the thickness like a slicing machine does. The cut faces get the
pale almond-flesh material, the rim keeps the scanned brown skin. A few slices are snapped across for the
broken pieces every bag of sliced almonds has. Output: public/assets/models/almonds.glb (Almond_Slice_*).
"""
import bpy, bmesh, math, os, random, sys
import numpy as np
from mathutils import Vector, Matrix

sys.path.insert(0, os.path.dirname(__file__))
from blib import ROOT, export_glb

bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=os.path.join(ROOT, 'assets_src/sketchfab/almond_scan/almond_scan.glb'))
meshes = [o for o in bpy.data.objects if o.type == 'MESH']
bpy.context.view_layer.objects.active = meshes[0]
for o in meshes:
    o.select_set(True)
bpy.ops.object.join()
alm = bpy.context.view_layer.objects.active
alm.parent = None
bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
for o in [o for o in bpy.data.objects if o.type != 'MESH']:
    bpy.data.objects.remove(o, do_unlink=True)

# --- align by principal axes, scale to a real almond
P = np.array([v.co[:] for v in alm.data.vertices])
c = P.mean(0)
w, V = np.linalg.eigh(np.cov((P - c).T))
R = Matrix([Vector(V[:, 2]), Vector(V[:, 1]), Vector(V[:, 0])])          # rows: length, width, thickness
if R.determinant() < 0:
    R[2] = -R[2]
alm.data.transform(R.to_4x4() @ Matrix.Translation(-Vector(c)))
P = np.array([v.co[:] for v in alm.data.vertices])
if P[:, 0].max() < -P[:, 0].min():                                        # pointed tip toward +X
    alm.data.transform(Matrix.Rotation(math.pi, 4, 'Z'))
    P = np.array([v.co[:] for v in alm.data.vertices])
s = 0.023 / (P[:, 0].max() - P[:, 0].min())
alm.data.transform(Matrix.Scale(s, 4))
alm.data.update()
# the glTF export split the scan at UV seams and the 65k-vertex limit: weld it back into one closed surface
bm = bmesh.new(); bm.from_mesh(alm.data)
bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=0.00001)
holes = [e for e in bm.edges if e.is_boundary]
if holes:
    bmesh.ops.holes_fill(bm, edges=holes, sides=0)
print('WELD boundary', len(holes), '-> ', sum(1 for e in bm.edges if e.is_boundary), 'nonmanifold', sum(1 for e in bm.edges if not e.is_manifold))
bm.to_mesh(alm.data); bm.free()
dims = [round(float(x), 4) for x in (P.max(0) - P.min(0)) * s]
print('ALMOND dims', dims, 'tris', len(alm.data.polygons))

# lighter mesh before cutting: slices are ~2 cm, a few thousand triangles each is plenty
dec = alm.modifiers.new('dec', 'DECIMATE'); dec.ratio = min(1.0, 24000 / max(1, len(alm.data.polygons)))
bpy.context.view_layer.objects.active = alm
bpy.ops.object.modifier_apply(modifier='dec')

skin = alm.data.materials[0]
skin.name = 'AlmondSkin'
flesh = bpy.data.materials.new('AlmondFlesh')
flesh.use_nodes = True
bsdf = flesh.node_tree.nodes['Principled BSDF']
bsdf.inputs['Base Color'].default_value = (0.86, 0.76, 0.58, 1)
bsdf.inputs['Roughness'].default_value = 0.62
# almond flesh is not flat paint: fine fibres running tip-to-base, faint warm mottling (generated value noise)
rs = np.random.default_rng(3)
def vnoise(n, cells):
    g = rs.random((cells + 1, cells + 1)); x = np.linspace(0, cells, n, endpoint=False); i = x.astype(int); f = x - i
    f = f * f * (3 - 2 * f)
    a = g[i][:, i] * (1 - f)[None, :] + g[i][:, i + 1] * f[None, :]
    b = g[i + 1][:, i] * (1 - f)[None, :] + g[i + 1][:, i + 1] * f[None, :]
    return a * (1 - f)[:, None] + b * f[:, None]
N = 256
mott = vnoise(N, 6) * 0.5 + vnoise(N, 14) * 0.3 + vnoise(N, 40) * 0.2
fib = np.repeat(rs.random((N, 1)), N, axis=1)                        # streaks along u (tip to base)
fib = np.convolve(fib[:, 0], np.ones(3) / 3, 'same')[:, None].repeat(N, 1)
lum = 0.9 + (mott - 0.5) * 0.12 + (fib - 0.5) * 0.06 + (rs.random((N, N)) - 0.5) * 0.035
col = np.stack([0.86 * lum, 0.76 * lum, 0.58 * lum, np.ones_like(lum)], -1).astype(np.float32)
fimg = bpy.data.images.new('AlmondFleshTex', N, N, alpha=False)
fimg.pixels.foreach_set(col.ravel()); fimg.pack()
tn = flesh.node_tree.nodes.new('ShaderNodeTexImage'); tn.image = fimg
bsdf.inputs['Base Color'].default_value = (1, 1, 1, 1)
flesh.node_tree.links.new(tn.outputs['Color'], bsdf.inputs['Base Color'])

# shrink the scan texture: a 2 cm slice never needs more than 512 px of skin
for img in bpy.data.images:
    if img.size[0] > 512:
        img.scale(512, 512)


def slab(z0, z1, name):
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    for v in bm.verts:
        v.co = Vector((v.co.x * 0.06, v.co.y * 0.06, z0 + (v.co.z + 0.5) * (z1 - z0)))
    me = bpy.data.meshes.new(name); bm.to_mesh(me); bm.free()
    o = bpy.data.objects.new(name, me); bpy.context.scene.collection.objects.link(o)
    me.materials.append(flesh)
    return o


def cut_with(target, cutter, op='INTERSECT'):
    m = target.modifiers.new('b', 'BOOLEAN'); m.operation = op; m.solver = 'EXACT'; m.object = cutter
    m.material_mode = 'TRANSFER'
    bpy.context.view_layer.objects.active = target
    bpy.ops.object.modifier_apply(modifier='b')
    bpy.data.objects.remove(cutter, do_unlink=True)


rng = random.Random(7)
P = np.array([v.co[:] for v in alm.data.vertices])
zmin, zmax = P[:, 2].min(), P[:, 2].max()
T = 0.00095                                       # slicing-machine thickness
slices = []
z = zmin + T * 1.6                                # drop the outer caps: mostly skin, they go to the bakery's cat
k = 0
while z + T < zmax - T * 1.2:
    o = alm.copy(); o.data = alm.data.copy(); bpy.context.scene.collection.objects.link(o)
    o.name = f'Almond_Slice_{k}'
    cut_with(o, slab(z, z + T * (0.9 + rng.random() * 0.25), 'slab'))
    if len(o.data.polygons) < 40:
        bpy.data.objects.remove(o, do_unlink=True)
    else:
        o.data.transform(Matrix.Translation((0, 0, -(z + T / 2))))   # slice centred on its own plane
        slices.append(o); k += 1
    z += T * 1.05
bpy.data.objects.remove(alm, do_unlink=True)

# broken pieces: snap some slices across on a slanted line (half the slice survives)
for o in list(slices):
    if rng.random() < 0.55:
        b = o.copy(); b.data = o.data.copy(); bpy.context.scene.collection.objects.link(b)
        b.name = f'Almond_Slice_{k}'; k += 1
        x = (rng.random() - 0.35) * 0.008
        ang = (rng.random() - 0.5) * 0.9
        cutter = slab(-0.01, 0.01, 'snap')
        cutter.data.transform(Matrix.Translation((0.03 + x, 0, 0)))          # half-space x > x0
        cutter.data.transform(Matrix.Rotation(ang, 4, 'Z'))
        cut_with(b, cutter, 'DIFFERENCE')
        if len(b.data.polygons) < 40:
            bpy.data.objects.remove(b, do_unlink=True)
        else:
            slices.append(b)

def bbox(o):
    Q = [Vector(v) for v in o.bound_box]
    return [max(q[i] for q in Q) - min(q[i] for q in Q) for i in range(3)]


# an exact boolean through a scan's open seam can return the slab itself: keep only real slices
for o in list(slices):
    d = bbox(o)
    if d[0] > 0.0235 or d[1] > 0.014 or d[2] > 0.0014:
        slices.remove(o); bpy.data.objects.remove(o, do_unlink=True)
for i, o in enumerate(slices):
    o.name = o.data.name = f'Almond_Slice_{i}'
    m = o.modifiers.new('d', 'DECIMATE'); m.ratio = min(1.0, 900 / len(o.data.polygons))
    bpy.context.view_layer.objects.active = o
    bpy.ops.object.modifier_apply(modifier='d')

for o in slices:
    # flesh faces: planar UVs in the slice plane, each slice reading a different patch of the grain
    fi = list(o.data.materials).index(flesh) if flesh.name in o.data.materials else -1
    du, dv = rng.random(), rng.random()
    uvl = o.data.uv_layers.active or o.data.uv_layers.new()
    for p in o.data.polygons:
        if p.material_index == fi:
            for li in p.loop_indices:
                co = o.data.vertices[o.data.loops[li].vertex_index].co
                uvl.data[li].uv = (co.x / 0.03 + du, co.y / 0.03 + dv)
    bpy.context.view_layer.objects.active = o
    o.select_set(True)
    bpy.ops.object.shade_smooth_by_angle(angle=math.radians(40))
    o.select_set(False)
    Q = [Vector(v) for v in o.bound_box]
    print('SLICE', o.name, len(o.data.polygons), [round(max(q[i] for q in Q) - min(q[i] for q in Q), 4) for i in range(3)])

# ------------------------------------------------------------------ pantry bowl, heaped with slices
# A Poly Haven wooden bowl (CC0) filled the honest way: lighter copies of the slices are dropped into it with
# Blender's rigid-body solver (run 10x up: Bullet is unstable at millimetre scale), then frozen and joined.
from blib import import_ph
ph = import_ph('wooden_bowl_02', (0, 0, 0), 0.0, 1.0)
bowl_meshes = [o for o in ph.children_recursive if o.type == 'MESH']
bpy.context.view_layer.update()
Q = [o.matrix_world @ Vector(c) for o in bowl_meshes for c in o.bound_box]
bw = max(max(q.x for q in Q) - min(q.x for q in Q), max(q.y for q in Q) - min(q.y for q in Q))
ph.scale = (0.118 / bw,) * 3                      # a small 12 cm serving bowl
bpy.context.view_layer.update()
Q = [o.matrix_world @ Vector(c) for o in bowl_meshes for c in o.bound_box]
ph.location.z -= min(q.z for q in Q)
bpy.context.view_layer.update()
Q = [o.matrix_world @ Vector(c) for o in bowl_meshes for c in o.bound_box]
rim = max(q.z for q in Q)
print('BOWL rim', round(rim, 4), 'width', round(max(q.x for q in Q) - min(q.x for q in Q), 4))

SIM = 10.0
sc = bpy.context.scene
bpy.ops.rigidbody.world_add()
sc.rigidbody_world.substeps_per_frame = 20
sc.rigidbody_world.solver_iterations = 30
sc.frame_start, sc.frame_end = 1, 160
sc.rigidbody_world.point_cache.frame_end = 160


def sim_copy(src, name):
    me = src.data.copy(); me.transform(src.matrix_world); me.transform(Matrix.Scale(SIM, 4))
    o = bpy.data.objects.new(name, me); sc.collection.objects.link(o)
    return o


def rb(o, kind, shape, mass=1.0):
    bpy.ops.object.select_all(action='DESELECT')
    bpy.context.view_layer.objects.active = o; o.select_set(True)
    bpy.ops.rigidbody.object_add(type=kind)
    o.rigid_body.collision_shape = shape
    o.rigid_body.friction = 0.9; o.rigid_body.restitution = 0.0
    o.rigid_body.use_margin = True; o.rigid_body.collision_margin = 0.002
    o.rigid_body.mass = mass
    o.rigid_body.linear_damping = 0.35; o.rigid_body.angular_damping = 0.5


colliders = []
for i, bm_ in enumerate(bowl_meshes):
    c = sim_copy(bm_, f'bowl_sim{i}'); rb(c, 'PASSIVE', 'MESH'); colliders.append(c)
# hidden false bottom just under the rim (sim only): the slices heap up instead of vanishing into a deep bowl
bpy.ops.mesh.primitive_cylinder_add(vertices=48, radius=0.043 * SIM, depth=0.004 * SIM, location=(0, 0, (rim - 0.024) * SIM))
fb = bpy.context.view_layer.objects.active; rb(fb, 'PASSIVE', 'MESH'); colliders.append(fb)
lows = []
for o in slices:
    lo = o.copy(); lo.data = o.data.copy(); sc.collection.objects.link(lo)
    m = lo.modifiers.new('d', 'DECIMATE'); m.ratio = 0.28
    bpy.context.view_layer.objects.active = lo; bpy.ops.object.modifier_apply(modifier='d')
    lows.append(lo)
drops = []
R0 = 0.03 * SIM
for n in range(84):
    src = lows[n % len(lows)]
    d = sim_copy(src, f'drop{n}')
    a = rng.random() * math.tau; r = math.sqrt(rng.random()) * R0
    d.location = (math.cos(a) * r, math.sin(a) * r, (rim + 0.01 + n * 0.0016) * SIM)
    d.rotation_euler = (rng.random() * math.tau, rng.random() * math.tau, rng.random() * math.tau)
    rb(d, 'ACTIVE', 'CONVEX_HULL', 0.02)
    drops.append(d)
for f in range(1, 161):
    sc.frame_set(f)
pile_parts = []
for d in drops:
    mw = d.matrix_world.copy()
    loc, rot, _ = mw.decompose()
    lz, lr = loc.z / SIM, math.hypot(loc.x, loc.y) / SIM
    if not (0.0 < lz < rim + 0.03) or lr > 0.052:     # bounced out of the bowl or still airborne: left out
        continue
    me = d.data.copy(); me.transform(Matrix.Scale(1 / SIM, 4))
    me.transform(Matrix.LocRotScale(loc / SIM, rot, None))
    o = bpy.data.objects.new('pile', me); sc.collection.objects.link(o)
    pile_parts.append(o)
for o in drops + colliders + lows:
    bpy.data.objects.remove(o, do_unlink=True)
bpy.ops.rigidbody.world_remove()
bpy.ops.object.select_all(action='DESELECT')
for o in pile_parts:
    o.select_set(True)
bpy.context.view_layer.objects.active = pile_parts[0]
bpy.ops.object.join()
pile = bpy.context.view_layer.objects.active
pile.name = pile.data.name = 'Almonds_Pile'
bpy.ops.object.shade_smooth_by_angle(angle=math.radians(40))
Q = [Vector(c) for c in pile.bound_box]
print('PILE', len(pile_parts), 'slices', len(pile.data.polygons), 'tris top', round(max(q.z for q in Q), 4))

root = bpy.data.objects.new('Prop_Almonds', None); sc.collection.objects.link(root)
root['kind'] = 'ingredient'; root['ingredient'] = 'almonds'
for o in bowl_meshes + [pile]:
    mw = o.matrix_world.copy(); o.parent = root; o.matrix_world = mw
bpy.data.objects.remove(ph, do_unlink=True)

out = os.path.join(ROOT, 'public/assets/models/almonds.glb')
export_glb(out, slices + [root] + bowl_meshes + [pile])
print('ALMONDS', len(slices), os.path.getsize(out))
