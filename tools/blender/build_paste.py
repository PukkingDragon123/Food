"""Shiro-an (白あん, sweet white bean paste) kept in a glass canister with a wooden lid, for the seal nerikiri.

blender -b --factory-startup --python tools/blender/build_paste.py
Source: assets_src/sketchfab/glass_container/glass_container.glb ("Glass Storage Container" by liabooo, CC BY 4.0).
The short canister is kept and scaled to a real 9 cm jar. The lid's hard edges get a proper bevel. The paste is
sculpted to the jar: its sides are pressed against the glass (found by casting at the real inner wall), the top is
a spatula-smoothed surface with a spoon scoop taken out of it, soft swirl ridges and a little mottling.
Output: public/assets/models/paste.glb (Prop_ShiroAn > ShiroAn_Glass, ShiroAn_Lid, ShiroAn_Paste).
"""
import bpy, bmesh, math, os, random, sys
from mathutils import Vector, Matrix, noise
from mathutils.bvhtree import BVHTree

sys.path.insert(0, os.path.dirname(__file__))
from blib import ROOT, export_glb

random.seed(4)
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=os.path.join(ROOT, 'assets_src/sketchfab/glass_container/glass_container.glb'))
sc = bpy.context.scene
KEEP = {'2_Material.001_0': 'glass', '2_Material.006_0': 'gasket', '2_wood_0': 'lid'}
parts = {}
for o in list(bpy.data.objects):
    if o.type == 'MESH' and o.name in KEEP:
        mw = o.matrix_world.copy(); o.parent = None; o.matrix_world = mw
        parts[KEEP[o.name]] = o
for o in list(bpy.data.objects):
    if o not in parts.values():
        bpy.data.objects.remove(o, do_unlink=True)
for o in parts.values():
    bpy.context.view_layer.objects.active = o
    o.select_set(True)
bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)

# --- centre on the jar's axis, bottom on z=0, scale to a 92 mm wide canister
P = [v.co for o in parts.values() for v in o.data.vertices]
mn = Vector((min(p.x for p in P), min(p.y for p in P), min(p.z for p in P)))
mx = Vector((max(p.x for p in P), max(p.y for p in P), max(p.z for p in P)))
S = 0.092 / (mx.x - mn.x)
T = Matrix.Scale(S, 4) @ Matrix.Translation(-Vector(((mn.x + mx.x) / 2, (mn.y + mx.y) / 2, mn.z)))
for o in parts.values():
    o.data.transform(T)
    o.data.update()
lid_z0 = min(v.co.z for v in parts['lid'].data.vertices)
top = max(v.co.z for o in parts.values() for v in o.data.vertices)
print('JAR', round(S, 5), 'height', round(top, 4), 'lid from', round(lid_z0, 4))

# --- lid: soften the low-poly disc's edges like turned wood, join the silicone gasket under it
lid = parts['lid']
bpy.context.view_layer.objects.active = lid
bv = lid.modifiers.new('bevel', 'BEVEL'); bv.width = 0.0016; bv.segments = 3; bv.limit_method = 'ANGLE'; bv.angle_limit = math.radians(35)
wn = lid.modifiers.new('wn', 'WEIGHTED_NORMAL'); wn.keep_sharp = True
bpy.ops.object.select_all(action='DESELECT')
lid.select_set(True)
bpy.ops.object.convert(target='MESH')
bpy.ops.object.select_all(action='DESELECT')
parts['gasket'].select_set(True); lid.select_set(True)
bpy.context.view_layer.objects.active = lid
bpy.ops.object.join()
lid.name = lid.data.name = 'ShiroAn_Lid'
# pivot at the back edge of the lid so it can hinge open like a real one is lifted off
zlo = min(v.co.z for v in lid.data.vertices)
ymax = max(v.co.y for v in lid.data.vertices)
lid.data.transform(Matrix.Translation((0, -ymax, -zlo)))
lid.location = (0, ymax, zlo)

glass = parts['glass']
glass.name = glass.data.name = 'ShiroAn_Glass'
bpy.ops.object.select_all(action='DESELECT')
glass.select_set(True); bpy.context.view_layer.objects.active = glass
bpy.ops.object.shade_smooth_by_angle(angle=math.radians(50))

# --- the paste, fitted to the real inner wall
bm0 = bmesh.new(); bm0.from_mesh(glass.data)
bvh = BVHTree.FromBMesh(bm0)
gz = [v.co.z for v in glass.data.vertices]
floor_z = None
for z in [i * 0.0005 for i in range(1, 60)]:      # inner floor: first upward hit from below the centre
    hit = bvh.ray_cast(Vector((0, 0, -0.01)), Vector((0, 0, 1)))
    floor_z = hit[0].z if hit[0] else 0.004
    break
hit2 = bvh.ray_cast(Vector((0, 0, floor_z + 0.0005)), Vector((0, 0, 1)))
if hit2[0] and hit2[0].z < 0.03:
    floor_z = hit2[0].z                              # the glass bottom is thick: ride on its upper face
floor_z += 0.0004


def wall(a, z):
    d = Vector((math.cos(a), math.sin(a), 0))
    h = bvh.ray_cast(Vector((0, 0, z)), d)
    return (h[3] if h[0] else 0.04) - 0.00035


inner_top = lid_z0 - 0.004
FILL = floor_z + (inner_top - floor_z) * 0.6
R0 = wall(0, FILL)
print('PASTE floor', round(floor_z, 4), 'fill', round(FILL, 4), 'inner r', round(R0, 4))
NA, NR, NZ = 72, 22, 14
scoop_c = Vector((R0 * 0.28, -R0 * 0.18))


def top_z(x, y, r, a, rw):
    t = r / rw
    z = FILL
    z += 0.0035 * t ** 4                                                 # paste climbs the glass where it was pressed in
    z += 0.0008 * math.sin(a * 5 + t * 9.0 + noise.noise(Vector((x * 80, y * 80, 0.3))) * 2) * t   # spatula swirl
    z += 0.0011 * noise.noise(Vector((x * 55, y * 55, 1.7)))             # soft lumps
    z += 0.00025 * noise.noise(Vector((x * 400, y * 400, 4.2)))         # fine grain
    dx, dy = x - scoop_c.x, y - scoop_c.y                                # one spoonful already taken
    u, w = dx * math.cos(0.6) + dy * math.sin(0.6), -dx * math.sin(0.6) + dy * math.cos(0.6)
    dent = math.exp(-((u / 0.019) ** 2 + (w / 0.013) ** 2))
    z -= 0.011 * dent
    lip = math.exp(-(((math.hypot(u / 0.019, w / 0.013) - 1.15) / 0.18) ** 2))   # the curl of paste pushed up at its rim
    z += 0.0014 * lip
    return z


bm = bmesh.new()
rows = []
for j in range(NR + 1):                                                  # top surface, centre to wall
    t = j / NR
    ring = []
    for i in range(NA if j else 1):
        a = i / NA * 2 * math.pi
        rw = wall(a, FILL)
        r = rw * t
        x, y = r * math.cos(a), r * math.sin(a)
        ring.append(bm.verts.new((x, y, top_z(x, y, r, a, rw))))
    rows.append(ring)
for k in range(1, NZ + 1):                                               # down the glass to the floor
    z = FILL - (FILL - floor_z) * (k / NZ)
    ring = []
    for i in range(NA):
        a = i / NA * 2 * math.pi
        rw = wall(a, z) - 0.0012 * max(0.0, 1 - (z - floor_z) / 0.004)     # rounded where it meets the floor
        ring.append(bm.verts.new((rw * math.cos(a), rw * math.sin(a), z + 0.00025 * noise.noise(Vector((a * 3, z * 300, 2))))))
    rows.append(ring)
c0 = rows[0][0]
for i in range(NA):
    bm.faces.new((c0, rows[1][i], rows[1][(i + 1) % NA]))
for j in range(1, len(rows) - 1):
    A, Bv = rows[j], rows[j + 1]
    for i in range(NA):
        bm.faces.new((A[i], Bv[i], Bv[(i + 1) % NA], A[(i + 1) % NA]))
bot = bm.verts.new((0, 0, floor_z))
for i in range(NA):
    bm.faces.new((rows[-1][(i + 1) % NA], rows[-1][i], bot))
bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
me = bpy.data.meshes.new('ShiroAn_Paste')
bm.to_mesh(me); bm.free()
paste = bpy.data.objects.new('ShiroAn_Paste', me); sc.collection.objects.link(paste)
sub = paste.modifiers.new('sub', 'SUBSURF'); sub.levels = 1; sub.render_levels = 1
bpy.ops.object.select_all(action='DESELECT')
paste.select_set(True); bpy.context.view_layer.objects.active = paste
bpy.ops.object.convert(target='MESH')
bpy.ops.object.shade_smooth()
# mottled cream colour: beans are never perfectly white
col = me.color_attributes.new('Col', 'BYTE_COLOR', 'POINT')
for v in me.vertices:
    n = noise.noise(v.co * 260) * 0.5 + noise.noise(v.co * 900 + Vector((3, 1, 2))) * 0.25
    f = 1 + n * 0.035
    col.data[v.index].color = (min(1, 0.92 * f), min(1, 0.87 * f), min(1, 0.77 * f), 1)
pm = bpy.data.materials.new('ShiroAnPaste'); pm.use_nodes = True
b = pm.node_tree.nodes['Principled BSDF']
b.inputs['Roughness'].default_value = 0.58
vc = pm.node_tree.nodes.new('ShaderNodeVertexColor'); vc.layer_name = 'Col'
pm.node_tree.links.new(vc.outputs['Color'], b.inputs['Base Color'])
me.materials.append(pm)
print('PASTE tris', sum(len(p.vertices) - 2 for p in me.polygons))

root = bpy.data.objects.new('Prop_ShiroAn', None); sc.collection.objects.link(root)
root['kind'] = 'ingredient'; root['ingredient'] = 'shiroan'
for o in (glass, lid, paste):
    mw = o.matrix_world.copy(); o.parent = root; o.matrix_world = mw
root['fill'] = round(FILL, 5)

out = os.path.join(ROOT, 'public/assets/models/paste.glb')
export_glb(out, [root, glass, lid, paste])
print('PASTE_GLB', os.path.getsize(out))
