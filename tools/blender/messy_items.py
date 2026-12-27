"""Every piece of furniture once more, light enough to be in a heap of two hundred: fewer triangles, and its colour, relief and gloss on
one small square of a picture they all share.

    blender -b --factory-startup --python tools/blender/messy_items.py -- 0 2      (and 1 2 beside it)  -> assets_src/messy/low/<id>.npz + _c _n _r .png
"""
import bpy, sys, os, numpy as np
ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))); OUT = f'{ROOT}/assets_src/messy'; os.makedirs(f'{OUT}/low', exist_ok=True); A = sys.argv[sys.argv.index('--') + 1:]; k0, kn = int(A[0]), int(A[1]); only = A[2:]
ids = [f[:-4] for f in sorted(os.listdir(f'{OUT}/raw')) if f.endswith('.glb')]; ids = [i for i in ids if i in only] if only else sorted(ids, key=lambda i: -os.path.getsize(f'{OUT}/raw/{i}.glb'))[k0::kn]; BIG = ('bookcase', 'tansu', 'cabinet', 'shelves', 'sofa', 'drawers', 'suitcase')
if not only: ids = [i for i in ids if not os.path.exists(f'{OUT}/low/{i}.npz')]
FEW = dict(horse=9000, cat=4200, bust=4200, books=2600, duck=1200, frame=700, frame2=700, vase=1400, shell=1400, plate=900, diya=1200, urn=1500, brassvase=1500, blackvase=1300, bucket=1500, picture=500, landscape=500)
for i in ids:
    PX = 1024 if i in BIG else 512
    bpy.ops.wm.read_factory_settings(use_empty=True); S = bpy.context.scene; S.render.engine = 'CYCLES'; S.cycles.samples = 4; S.render.threads_mode = 'FIXED'; S.render.threads = 2; bpy.ops.import_scene.gltf(filepath=f'{OUT}/raw/{i}.glb'); bpy.context.view_layer.update(); ms = [o for o in bpy.data.objects if o.type == 'MESH']
    for o in ms: o.data = o.data.copy() if o.data.users > 1 else o.data; o.data.transform(o.matrix_world)
    for o in ms: o.parent = None; o.matrix_world.identity()
    bpy.ops.object.select_all(action='DESELECT'); [o.select_set(True) for o in ms]; bpy.context.view_layer.objects.active = ms[0]
    [q.shape_key_clear() for q in ms if q.data.shape_keys]
    if len(ms) > 1: bpy.ops.object.join()
    o = bpy.context.view_layer.objects.active; o.data.shape_keys and o.shape_key_clear(); me = o.data; me.calc_loop_triangles(); n0 = len(me.loop_triangles); want = FEW.get(i, 3400); bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.mesh.remove_doubles(threshold=.0002); bpy.ops.object.mode_set(mode='OBJECT')
    if n0 > want: m = o.modifiers.new('d', 'DECIMATE'); m.ratio = want / n0; bpy.ops.object.modifier_apply(modifier='d')
    old = me.uv_layers.active.name if me.uv_layers else None; a = me.uv_layers.new(name='A'); me.uv_layers.active = a; bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.uv.smart_project(angle_limit=1.15, island_margin=.008, area_weight=.3); bpy.ops.object.mode_set(mode='OBJECT')
    if old: me.uv_layers[old].active_render = True
    a = me.uv_layers['A']; me.uv_layers.active = a; img = {q: bpy.data.images.new(q, PX, PX, float_buffer=False, alpha=True) for q in 'cnr'}; img['n'].colorspace_settings.name = img['r'].colorspace_settings.name = 'Non-Color'; nodes = []
    for m in {s.material for s in o.material_slots if s.material}:
        if not m.use_nodes: m.use_nodes = True
        t = m.node_tree; q = t.nodes.new('ShaderNodeTexImage'); t.nodes.active = q; b = next((x for x in t.nodes if x.type == 'BSDF_PRINCIPLED'), None); e = t.nodes.new('ShaderNodeEmission'); nodes.append((t, q, b, e, next(x for x in t.nodes if x.type == 'OUTPUT_MATERIAL')))
    def src(t, sock, to):
        if sock.is_linked: t.links.new(sock.links[0].from_socket, to)
        else: v = sock.default_value; to.default_value = tuple(v) if hasattr(v, '__len__') else (v, v, v, 1)
    S.render.bake.margin = 6; S.render.bake.margin_type = 'EXTEND'
    for t, q, b, e, out in nodes: q.image = img['n']
    bpy.ops.object.bake(type='NORMAL')
    for w in 'cr':
        for t, q, b, e, out in nodes:
            q.image = img[w]; t.nodes.active = q
            if w == 'c': src(t, b.inputs['Base Color'], e.inputs[0])
            else:
                c = t.nodes.new('ShaderNodeCombineColor'); c.inputs[0].default_value = 1
                for name, k in (('Roughness', 1), ('Metallic', 2)):
                    s = b.inputs[name]
                    if s.is_linked: t.links.new(s.links[0].from_socket, c.inputs[k])
                    else: c.inputs[k].default_value = s.default_value
                t.links.new(c.outputs[0], e.inputs[0])
            t.links.new(e.outputs[0], out.inputs[0])
        bpy.ops.object.bake(type='EMIT')
    for q, im in img.items(): im.filepath_raw = f'{OUT}/low/{i}_{q}.png'; im.file_format = 'PNG'; im.save()
    me.calc_loop_triangles(); T = np.array([t.loops[:] for t in me.loop_triangles]); v = np.array([v.co[:] for v in me.vertices]); vi = np.array([l.vertex_index for l in me.loops]); nn = np.array([c.vector[:] for c in me.corner_normals]); uv = np.array([d.uv[:] for d in a.data]); np.savez_compressed(f'{OUT}/low/{i}.npz', p=v[vi][T].astype('f4'), n=nn[T].astype('f4'), uv=uv[T].astype('f4')); print('ITEM', i, n0, '->', len(T), flush=True)
