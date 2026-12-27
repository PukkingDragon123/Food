"""Two real animals, scanned whole by ffish.asia (CC0): the giant Pacific octopus Nagi is, and a carpenter bee for Kuma's bees.
This welds the scans, makes them light enough to draw, and photographs the full scan's colour and skin onto the light one.

    blender -b --factory-startup --python tools/blender/scan_creatures.py -- octopus 38000 2048 | bee 9000 1024
      -> assets_src/creatures/<name>_low.npz (v, f, uv) + <name>_c.png (colour) + <name>_n.png (tangent space normals)
"""
import bpy, sys, os, glob, numpy as np
ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))); D = f'{ROOT}/assets_src/creatures'; name, faces, size = sys.argv[-3], int(sys.argv[-2]), int(sys.argv[-1])
bpy.ops.wm.read_factory_settings(use_empty=True); bpy.ops.import_scene.gltf(filepath=f'{ROOT}/assets_src/sketchfab/{dict(octopus="octopus_giant", bee="bee_scan")[name]}.glb'); bpy.context.view_layer.update(); S = bpy.context.scene
for o in list(bpy.data.objects):                                                                        # the colour chart it was photographed with
    if o.type == 'MESH' and o.data.materials[0].name.startswith('Material'): bpy.data.objects.remove(o)
for m in bpy.data.materials:                                                                            # the big pictures instead of the small ones
    for x in (m.node_tree.nodes if m.node_tree else []):
        if x.type == 'TEX_IMAGE':
            t = 'tex1' if 'tex1' in m.name else 'tex0' if 'tex0' in m.name else ''; f = [p for p in glob.glob(f'{D}/{name}/*') if (t in p if t else 'Material' not in p)]
            if f: x.image = bpy.data.images.load(f[0]); print('PIC', m.name, f[0], x.image.size[:])
            e = m.node_tree.nodes.new('ShaderNodeEmission'); m.node_tree.links.new(x.outputs[0], e.inputs[0]); m.node_tree.links.new(e.outputs[0], [q for q in m.node_tree.nodes if q.type == 'OUTPUT_MATERIAL'][0].inputs[0])        # just the picture: no light, no metal
ms = [o for o in bpy.data.objects if o.type == 'MESH']; bpy.ops.object.select_all(action='DESELECT'); [o.select_set(True) for o in ms]; bpy.context.view_layer.objects.active = ms[0]; bpy.ops.object.parent_clear(type='CLEAR_KEEP_TRANSFORM'); bpy.ops.object.transform_apply(location=True, rotation=True, scale=True); bpy.ops.object.join(); hi = bpy.context.object; k = max(hi.dimensions)
bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.mesh.remove_doubles(threshold=k * 1e-6); bpy.ops.object.mode_set(mode='OBJECT'); print('WELD', len(hi.data.vertices), len(hi.data.polygons), hi.dimensions[:])
lo = hi.copy(); lo.data = hi.data.copy(); S.collection.objects.link(lo); bpy.ops.object.select_all(action='DESELECT'); lo.select_set(True); bpy.context.view_layer.objects.active = lo; d = lo.modifiers.new('d', 'DECIMATE'); d.ratio = faces / len(lo.data.polygons); bpy.ops.object.modifier_apply(modifier='d')
bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.mesh.quads_convert_to_tris(); bpy.ops.mesh.delete_loose(); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.uv.smart_project(angle_limit=1.15, island_margin=.0015, area_weight=.3); bpy.ops.object.mode_set(mode='OBJECT'); lo.data.shade_smooth(); lo.data.materials.clear(); m = bpy.data.materials.new('low'); m.use_nodes = True; lo.data.materials.append(m); [setattr(p, 'material_index', 0) for p in lo.data.polygons]
S.render.engine = 'CYCLES'; S.cycles.samples = 1; S.render.bake.use_selected_to_active = True; S.render.bake.cage_extrusion = k * .006; S.render.bake.max_ray_distance = k * .014; S.render.bake.margin = 6; hi.hide_render = False; bpy.ops.object.select_all(action='DESELECT'); hi.select_set(True); lo.select_set(True); bpy.context.view_layer.objects.active = lo; n = m.node_tree.nodes.new('ShaderNodeTexImage'); m.node_tree.nodes.active = n
for kind, out, cs in (('EMIT', 'c', 'sRGB'), ('NORMAL', 'n', 'Non-Color')):
    im = bpy.data.images.new(out, size, size, alpha=True); im.colorspace_settings.name = cs; im.generated_color = (.5, .5, 1, 0) if out == 'n' else (.4, .25, .2, 0); n.image = im
    bpy.ops.object.bake(type=kind); im.filepath_raw = f'{D}/{name}_{out}.png'; im.file_format = 'PNG'; im.save(); print('BAKED', out)
me = lo.data; v = np.empty(len(me.vertices) * 3, 'f4'); me.vertices.foreach_get('co', v); f = np.array([p.vertices[:] for p in me.polygons], 'i4'); uv = np.empty(len(me.loops) * 2, 'f4'); me.uv_layers.active.data.foreach_get('uv', uv); ln = np.empty(len(me.loops) * 3, 'f4'); me.corner_normals.foreach_get('vector', ln); np.savez(f'{D}/{name}_low.npz', v=v.reshape(-1, 3), f=f, uv=uv.reshape(-1, 3, 2), n=ln.reshape(-1, 3, 3)); print('LOW', len(me.vertices), len(f))
