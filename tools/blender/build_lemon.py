"""Lemon for the lemon-cup seal cheesecake: a whole lemon, and the half-lemon cup it becomes.

blender -b --factory-startup --python tools/blender/build_lemon.py
Source: Poly Haven "lemon" (CC0), 2k scan: assets_src/hires/models/lemon/lemon.gltf.
The scan is laid on its side and halved lengthwise a little above the middle (a deep cup, as in the photo). The
peel is given its real thickness by an inward shell: a thin yellow zest band at the cut edge, then white pith
(about 4 mm) that lines the hollow. The hollow is described by an ellipsoid fitted to that inner wall, passed on
as extras, so the game can fill the cup with flesh to scoop out and cheesecake to pour in.
Output: public/assets/models/lemon.glb (Prop_Lemon > Lemon_Whole, Prop_LemonCup > LemonCup_Peel).
"""
import bpy, bmesh, math, os, sys
from mathutils import Vector, Matrix

sys.path.insert(0, os.path.dirname(__file__))
from blib import ROOT, export_glb

bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=os.path.join(ROOT, 'assets_src/hires/models/lemon/lemon.gltf'))
sc = bpy.context.scene
src = next(o for o in bpy.data.objects if o.type == 'MESH')
bpy.context.view_layer.objects.active = src; src.select_set(True)
bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
bm = bmesh.new(); bm.from_mesh(src.data)
bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=0.00005)   # the scan is split along its UV seams; weld it whole
bm.to_mesh(src.data); bm.free()
# lay it down: long axis along x, then rest it on z=0, centred
src.data.transform(Matrix.Rotation(math.radians(90), 4, 'Y'))
P = [v.co for v in src.data.vertices]
mn = Vector((min(p.x for p in P), min(p.y for p in P), min(p.z for p in P)))
mx = Vector((max(p.x for p in P), max(p.y for p in P), max(p.z for p in P)))
src.data.transform(Matrix.Translation(-Vector(((mn.x + mx.x) / 2, (mn.y + mx.y) / 2, mn.z))))
H = mx.z - mn.z
print('LEMON', [round(mx[i] - mn[i], 4) for i in range(3)])
lemon_mat = src.data.materials[0]

# whole lemon: as scanned, smoothed once so its silhouette is round up close
whole = src.copy(); whole.data = src.data.copy(); sc.collection.objects.link(whole)
whole.name = whole.data.name = 'Lemon_Whole'
m = whole.modifiers.new('sub', 'SUBSURF'); m.levels = 1; m.render_levels = 1

# --- the cup
cup = src; cup.name = cup.data.name = 'LemonCup_Peel'
bpy.ops.object.select_all(action='DESELECT'); cup.select_set(True); bpy.context.view_layer.objects.active = cup
m = cup.modifiers.new('sub', 'SUBSURF'); m.levels = 1; m.render_levels = 1
bpy.ops.object.convert(target='MESH')
CUT = H * 0.58
bm = bmesh.new(); bm.from_mesh(cup.data)
bmesh.ops.bisect_plane(bm, geom=bm.verts[:] + bm.edges[:] + bm.faces[:], plane_co=(0, 0, CUT), plane_no=(0, 0, 1), clear_outer=True)
# a sliver off the bottom so it sits without rocking
bmesh.ops.bisect_plane(bm, geom=bm.verts[:] + bm.edges[:] + bm.faces[:], plane_co=(0, 0, 0.0022), plane_no=(0, 0, -1), clear_outer=True)
edges = [e for e in bm.edges if e.is_boundary and all(abs(v.co.z - 0.0022) < 1e-4 for v in e.verts)]
if edges:
    f = bmesh.ops.edgeloop_fill(bm, edges=edges)
bm.to_mesh(cup.data); bm.free()
for v in cup.data.vertices: v.co.z -= 0.0022
CUT -= 0.0022

pith = bpy.data.materials.new('LemonPith'); pith.use_nodes = True
cup.data.materials.append(pith)    # index 1: rim and inner wall
N0 = len(cup.data.vertices)        # solidify keeps the skin's vertices first, the inner wall's after
sol = cup.modifiers.new('peel', 'SOLIDIFY')
sol.thickness = 0.0042; sol.offset = -1; sol.use_rim = True; sol.use_even_offset = True; sol.use_quality_normals = True
sol.material_offset = 1; sol.material_offset_rim = 1
bv = cup.modifiers.new('rim', 'BEVEL'); bv.width = 0.0006; bv.segments = 2; bv.limit_method = 'ANGLE'; bv.angle_limit = math.radians(50)
bpy.ops.object.convert(target='MESH')
bpy.ops.object.shade_smooth()
me = cup.data
# how far through the peel each vertex is: 0 on the skin, 1 on the inner wall (the shader draws the zest band)
col = me.color_attributes.new('Col', 'BYTE_COLOR', 'POINT')
for v in me.vertices:
    t = 0.0 if v.index < N0 else 1.0
    col.data[v.index].color = (t, t, t, 1)
inner_ids = range(N0, len(me.vertices))

# --- the hollow: an ellipsoid fitted to the inner wall (below the cut)
iv = [me.vertices[i].co for i in inner_ids]
imn = Vector((min(p.x for p in iv), min(p.y for p in iv), min(p.z for p in iv)))
imx = Vector((max(p.x for p in iv), max(p.y for p in iv), max(p.z for p in iv)))
cx, cy = (imn.x + imx.x) / 2, (imn.y + imx.y) / 2
rx, ry = (imx.x - imn.x) / 2, (imx.y - imn.y) / 2
# the cut is above the middle, so the depth below the widest point is the vertical radius
cz = H * 0.5                       # the widest point is the lemon's middle
rz = cz - imn.z
print('CAVITY c', [round(x, 4) for x in (cx, cy, cz)], 'r', [round(x, 4) for x in (rx, ry, rz)], 'cut', round(CUT, 4), 'tris', sum(len(p.vertices) - 2 for p in me.polygons))

root = bpy.data.objects.new('Prop_LemonCup', None); sc.collection.objects.link(root)
root['kind'] = 'cup'
root['cav_c'] = [round(cx, 5), round(cy, 5), round(cz, 5)]
root['cav_r'] = [round(rx, 5), round(ry, 5), round(rz, 5)]
root['cut'] = round(CUT, 5)
cup.parent = root
wroot = bpy.data.objects.new('Prop_Lemon', None); sc.collection.objects.link(wroot)
wroot['kind'] = 'ingredient'; wroot['ingredient'] = 'lemon'
whole.parent = wroot
bpy.ops.object.select_all(action='DESELECT'); whole.select_set(True); bpy.context.view_layer.objects.active = whole
bpy.ops.object.convert(target='MESH')
wroot.location = (0.15, 0, 0)

out = os.path.join(ROOT, 'public/assets/models/lemon.glb')
export_glb(out, [root, cup, wroot, whole])
print('LEMON_GLB', os.path.getsize(out))
