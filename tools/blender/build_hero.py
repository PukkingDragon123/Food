"""You as a dorayaki -> public/assets/models/hero.glb   (sculpted by tools/ui/hero.py and tools/ui/dora.py)
  Hero_Head (origin at the chin), Hero_Coat, Hero_Arm (left; mirrored in the game, origin at the shoulder), Hero_Leg (origin at the hip), Hero_HairBlue, Hero_HairPink
  COLOR_0: head = its own colours, others = (shade, shade, shade). _STUFF: head = skin, bean, 0; others = collar or cuff, sash or strap, wood (alpha: dough); none of them = coat
run: blender -b --factory-startup --python tools/blender/build_hero.py
"""
import bpy, os, sys, numpy as np
sys.path.insert(0, os.path.dirname(__file__))
from blib import ROOT, reset
reset(); sc = bpy.context.scene; D = os.path.join(ROOT, 'assets_src/dora/')
def make(name, f, tris, pivot, head=False):
    d = np.load(D + f); P = d['P'] - np.array(pivot, np.float32); F = d['F'][:, ::-1]; me = bpy.data.meshes.new(name); me.vertices.add(len(P)); me.vertices.foreach_set('co', P.ravel()); me.loops.add(F.size); me.loops.foreach_set('vertex_index', F.ravel()); me.polygons.add(len(F)); me.polygons.foreach_set('loop_start', np.arange(0, F.size, 3)); me.update(calc_edges=True); me.validate()
    n = len(me.vertices); C = np.ones((n, 4), np.float32); S = np.ones((n, 4), np.float32)
    if head: C[:, :3] = d['C']; S[:, :3] = d['M']
    else:
        C[:, :3] = d['A'][:, None]; q = d['M']; S[:] = np.stack([q == 2, (q == 3) | (q == 5), q == 4, q == 0], -1)
    for k, v in (('Color', C), ('_STUFF', S)): a = me.color_attributes.new(k, 'FLOAT_COLOR', 'POINT'); a.data.foreach_set('color', v.ravel())
    o = bpy.data.objects.new(name, me); sc.collection.objects.link(o); o.location = pivot; bpy.context.view_layer.objects.active = o; o.select_set(True)
    m = o.modifiers.new('d', 'DECIMATE'); m.ratio = min(1, tris / len(F)); bpy.ops.object.modifier_apply(modifier='d'); bpy.ops.object.shade_smooth(); me.materials.append(bpy.data.materials.new(name)); print(name, len(F), '->', len(me.polygons)); return o
ob = [make('Hero_Head', 'pose_roll.npz', 26000, (0, 0.03, -0.80), True), make('Hero_Coat', 'hero_coat.npz', 30000, (0, 0, 0)), make('Hero_Arm', 'hero_arm.npz', 11000, (0.30, 0.02, -0.905)), make('Hero_Leg', 'hero_leg.npz', 7000, (0.215, 0.02, -1.42)), make('Hero_HairBlue', 'hero_hair_blue.npz', 17000, (0, 0.03, -0.80)), make('Hero_HairPink', 'hero_hair_pink.npz', 19000, (0, 0.03, -0.80))]
out = os.path.join(ROOT, 'public/assets/models/hero.glb')
bpy.ops.export_scene.gltf(filepath=out, export_format='GLB', export_attributes=True, export_vertex_color='ACTIVE', export_all_vertex_colors=False, export_normals=True, export_materials='EXPORT', export_animations=False); print('wrote', os.path.getsize(out) // 1024, 'KB')
