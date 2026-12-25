"""Glass plate and kohakutou (琥珀糖, crystal sugar jelly) for the seal nerikiri, as in the reference photo.

blender -b --factory-startup --python tools/blender/build_sealplate.py
Source: assets_src/sketchfab/glass_plate/glass_plate.glb ("Typical Brazilian Glass Plate (Free)" by RafaelRiva, CC BY 4.0).
Only the pressed-glass plate is kept (the pudding on it is dropped), scaled to a 20 cm plate and pressed a little
flatter. Kohakutou are cut, not modelled from primitives: each shard is the hull of a scatter of points (a broken
slab of sugar jelly), its edges eased by a fine bevel, with a frosted sugar skin tint that varies shard to shard.
Output: public/assets/models/sealplate.glb (Prop_GlassPlate > GlassPlate_Body, Prop_Kohaku > Kohaku_00..).
"""
import bpy, bmesh, math, os, random, sys
from mathutils import Vector, Matrix
from mathutils.bvhtree import BVHTree

sys.path.insert(0, os.path.dirname(__file__))
from blib import ROOT, export_glb

random.seed(11)
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=os.path.join(ROOT, 'assets_src/sketchfab/glass_plate/glass_plate.glb'))
sc = bpy.context.scene
plate = next(o for o in bpy.data.objects if o.type == 'MESH' and o.name.startswith('Prato_Vidro'))
mw = plate.matrix_world.copy(); plate.parent = None; plate.matrix_world = mw
for o in list(bpy.data.objects):
    if o is not plate:
        bpy.data.objects.remove(o, do_unlink=True)
bpy.context.view_layer.objects.active = plate; plate.select_set(True)
bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)

# --- centre, bottom on z=0, 20 cm across, a little flatter than the serving dish it came from
P = [v.co for v in plate.data.vertices]
mn = Vector((min(p.x for p in P), min(p.y for p in P), min(p.z for p in P)))
mx = Vector((max(p.x for p in P), max(p.y for p in P), max(p.z for p in P)))
S = 0.2 / max(mx.x - mn.x, mx.y - mn.y)
T = Matrix.Diagonal((S, S, S * 0.7, 1)) @ Matrix.Translation(-Vector(((mn.x + mx.x) / 2, (mn.y + mx.y) / 2, mn.z)))
plate.data.transform(T); plate.data.update()
plate.name = plate.data.name = 'GlassPlate_Body'
for m in list(plate.data.materials): plate.data.materials.pop()
gm = bpy.data.materials.new('GlassPlate'); gm.use_nodes = True
plate.data.materials.append(gm)
wn = plate.modifiers.new('wn', 'WEIGHTED_NORMAL'); wn.keep_sharp = True
bpy.ops.object.convert(target='MESH')

# where food sits: cast down onto the plate's top face at a few radii
bm = bmesh.new(); bm.from_mesh(plate.data); bvh = BVHTree.FromBMesh(bm)
def top_at(x, y):
    h = bvh.ray_cast(Vector((x, y, 0.2)), Vector((0, 0, -1)))
    return h[0].z if h[0] else None
surf = top_at(0, 0)
flat = 0
for r in [i * 0.004 for i in range(1, 25)]:
    z = top_at(r, 0)
    if z is None or abs(z - surf) > 0.0015: break
    flat = r
bm.free()
height = max(v.co.z for v in plate.data.vertices)
print('PLATE scale', round(S, 4), 'surface', round(surf, 4), 'flat r', round(flat, 3), 'height', round(height, 4), 'tris', sum(len(p.vertices) - 2 for p in plate.data.polygons))

root = bpy.data.objects.new('Prop_GlassPlate', None); sc.collection.objects.link(root)
root['kind'] = 'plate'; root['food_surface'] = round(surf, 5); root['radius'] = round(max(flat, 0.06), 4)
plate.parent = root

# --- kohakutou shards
km = bpy.data.materials.new('Kohaku'); km.use_nodes = True
kroot = bpy.data.objects.new('Prop_Kohaku', None); sc.collection.objects.link(kroot)
kroot['kind'] = 'garnish'
TINTS = [(0.80, 0.93, 0.95), (0.90, 0.96, 0.97), (0.70, 0.88, 0.94), (0.95, 0.97, 0.97), (0.76, 0.90, 0.96)]
shards = []
for i in range(16):
    # a sheet of set jelly snapped by hand: an uneven polygon with straight breaks, both faces flat, the edges leaning.
    # nine good pieces, then the small ones that always break off
    big = i < 9
    n = random.choice([4, 5, 5, 6]) if big else random.choice([3, 4, 4])
    L, W = (random.uniform(9.0, 12.5), random.uniform(6.2, 8.8)) if big else (random.uniform(3.6, 5.4), random.uniform(2.6, 3.8))
    H = random.uniform(3.0, 4.2) if big else random.uniform(2.2, 3.2)
    a0 = random.uniform(0, 6.28); pts = []
    for q in range(n):
        a = a0 + (q + random.uniform(-0.28, 0.28)) / n * 2 * math.pi
        f = random.uniform(0.82, 1.08)
        x, y = math.cos(a) * L * f, math.sin(a) * W * f
        lean = random.uniform(0.80, 1.0)
        pts.append(Vector((x, y, random.uniform(-0.12, 0.12))) * 0.001)
        pts.append(Vector((x * lean + random.uniform(-0.4, 0.4), y * lean + random.uniform(-0.4, 0.4), H + random.uniform(-0.45, 0.45))) * 0.001)
    bm = bmesh.new()
    for p in pts: bm.verts.new(p)
    bmesh.ops.convex_hull(bm, input=bm.verts)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=0.0004)
    me = bpy.data.meshes.new(f'Kohaku_{i:02d}'); bm.to_mesh(me); bm.free()
    o = bpy.data.objects.new(me.name, me); sc.collection.objects.link(o)
    bv = o.modifiers.new('bevel', 'BEVEL'); bv.width = 0.00028; bv.segments = 2; bv.limit_method = 'ANGLE'; bv.angle_limit = math.radians(20)
    wn = o.modifiers.new('wn', 'WEIGHTED_NORMAL'); wn.keep_sharp = True
    bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.context.view_layer.objects.active = o
    bpy.ops.object.convert(target='MESH')
    # rest it on its lowest face: drop so min z = 0
    z0 = min(v.co.z for v in me.vertices)
    me.transform(Matrix.Translation((0, 0, -z0)))
    t = TINTS[i % len(TINTS)]
    col = me.color_attributes.new('Col', 'BYTE_COLOR', 'POINT')
    for v in me.vertices:
        k = 1 + (random.random() - 0.5) * 0.03
        col.data[v.index].color = (min(1, t[0] * k), min(1, t[1] * k), min(1, t[2] * k), 1)
    me.materials.append(km)
    # loose pile around the root
    ang = i * 2.39996; rr = 0.0105 * math.sqrt(i % 8)
    o.location = (math.cos(ang) * rr, math.sin(ang) * rr, 0.0052 * (i // 8))
    o.rotation_euler = (0, 0, random.uniform(0, 6.28))
    o.parent = kroot
    shards.append(o)
print('KOHAKU', len(shards), 'tris', sum(sum(len(p.vertices) - 2 for p in o.data.polygons) for o in shards))
kroot.location = (0.3, 0, 0)

out = os.path.join(ROOT, 'public/assets/models/sealplate.glb')
export_glb(out, [root, plate, kroot] + shards)
print('SEALPLATE_GLB', os.path.getsize(out))
