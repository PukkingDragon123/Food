"""Cuts the scanned door into its frame and its leaf, so the leaf can swing. python3 scripts/art/door.py in.glb out.glb"""
import sys, bpy, bmesh
from mathutils import Vector
bpy.ops.wm.read_factory_settings(use_empty=True); bpy.ops.import_scene.gltf(filepath=sys.argv[1]); C = bpy.context; C.view_layer.update(); ms = [o for o in C.scene.objects if o.type == 'MESH']; bpy.ops.object.select_all(action='DESELECT')
for o in ms: W = o.matrix_world.copy(); o.parent = None; o.matrix_world = W; o.select_set(True)
C.view_layer.objects.active = ms[0]; len(ms) > 1 and bpy.ops.object.join(); o = C.view_layer.objects.active; bpy.ops.object.transform_apply(location=True, rotation=True, scale=True); P = [v.co for v in o.data.vertices]; lo = Vector([min(p[i] for p in P) for i in range(3)]); hi = Vector([max(p[i] for p in P) for i in range(3)]); s = hi - lo; o.data.transform(__import__('mathutils').Matrix.Translation(-Vector(((lo.x + hi.x) / 2, (lo.y + hi.y) / 2, lo.z)))); print('door', s)
E_ = float(sys.argv[3]) if len(sys.argv) > 3 else .1; T_ = float(sys.argv[4]) if len(sys.argv) > 4 else .1; inside = lambda c: abs(c.x) < s.x / 2 - E_ and c.z < s.z - T_; leaf = o.copy(); leaf.data = o.data.copy(); C.scene.collection.objects.link(leaf); o.name = 'frame'; leaf.name = 'leaf'
for q, keep in ((o, False), (leaf, True)): b = bmesh.new(); b.from_mesh(q.data); bmesh.ops.delete(b, geom=[f for f in b.faces if inside(f.calc_center_median()) != keep], context='FACES'); b.to_mesh(q.data); b.free(); print(q.name, len(q.data.polygons))
bpy.ops.object.select_all(action='SELECT'); bpy.ops.export_scene.gltf(filepath=sys.argv[2], export_format='GLB', use_selection=True, export_animations=False)
