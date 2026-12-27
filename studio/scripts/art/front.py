"""The fourth wall of the flat and its ceiling, from the game's own apartment: seen only when you stand inside. The light is painted into it like in the room.
python3 scripts/art/front.py <room with _THG.glb from things.py> [--size 1024 --samples 96 --look out.png] -> <out>/front.glb, art/front_day.webp, art/front_night.webp"""
import sys, os, re; sys.path.insert(0, os.path.dirname(__file__)); from kit import *; import numpy as np, lamps, time
from PIL import Image
arg = lambda k, d: type(d)(sys.argv[sys.argv.index(k) + 1]) if k in sys.argv else d
N, SPP, OUT, LOOK = arg('--size', 1024), arg('--samples', 96), arg('--out', '/tmp'), arg('--look', ''); fresh(); S = scene(1100, 620, 40, False, look='None', view='Standard'); C = bpy.context; objs = lambda: [o for o in S.objects if o.type == 'MESH']; T0 = time.time()
bpy.ops.import_scene.gltf(filepath=os.path.join(GAME, 'models/apartment.glb')); C.view_layer.update()
KEEP = r'^(Ceiling|Cornice|Wall_S|Wall_E_1|Door_|Umbrella|Intercom|Switch_Genkan|Breaker|Outlet_Bed|Shokki_|jug_01|alarm_clock|houd_hand|minute_hand|second_hand|SmokeDetector)'
for o in objs():
    M = o.matrix_world.copy(); o.parent = None; o.matrix_world = M
for o in list(S.objects):
    if o.type != 'MESH' or not re.match(KEEP, o.name): bpy.data.objects.remove(o)
def bb(o): P = [o.matrix_world @ Vector(c) for c in o.bound_box]; return [min(p[i] for p in P) for i in range(3)], [max(p[i] for p in P) for i in range(3)]
C.view_layer.update(); T = Matrix.Translation((-3.55, -1.9, 0))
for o in objs(): o.matrix_world = T @ o.matrix_world
def hang(f, at, w, rz=180):
    was = set(S.objects); bpy.ops.import_scene.gltf(filepath=os.path.join(GAME, f'decor/{f}.glb')); C.view_layer.update(); new = [o for o in S.objects if o not in was]; m = [o for o in new if o.type == 'MESH']
    for o in m: q = o.matrix_world.copy(); o.parent = None; o.matrix_world = q
    [bpy.data.objects.remove(o) for o in new if o.type != 'MESH']; group(m, (0, 0, 0), (0, 0, rz), 1); lo, hi = bounds(m); s = w / (hi.x - lo.x); group(m, (at[0] - s * (lo.x + hi.x) / 2, at[1] - s * lo.y, at[2] - s * (lo.z + hi.z) / 2), (0, 0, 0), s)
for a in (('goldframe', (1.25, -1.9, 1.52), .80), ('landscape', (2.55, -1.9, 1.50), .62)):
    if os.path.exists(os.path.join(GAME, f'decor/{a[0]}.glb')): hang(*a)
    else: print('not here:', a[0])
# the same finishes flat.py gives the rest: warm plaster, quiet skirtings
plast = np.asarray(Image.open(os.path.join(GAME, 'surf/srf_a.webp')).convert('RGB').crop((0, 0, 1024, 1024)), float); p_ = os.path.join(OUT, 'plaster.png'); Image.fromarray(np.clip(np.array(lin8('f0dfbd'))[None, None] * (1 + (plast / plast.mean((0, 1)) - 1) * .9), 0, 255).astype(np.uint8)).save(p_)
WALL = bpy.data.materials.new('plaster.png'); WALL.use_nodes = True; t = WALL.node_tree; b = t.nodes['Principled BSDF']; i = t.nodes.new('ShaderNodeTexImage'); i.image = bpy.data.images.load(p_); t.links.new(i.outputs[0], b.inputs['Base Color']); b.inputs['Roughness'].default_value = .94
def plain(m, c, r=.9): p = next(n for n in m.node_tree.nodes if n.type == 'BSDF_PRINCIPLED'); [m.node_tree.links.remove(l) for k in ('Base Color', 'Roughness') for l in list(p.inputs[k].links)]; p.inputs['Base Color'].default_value = (*lin(c), 1); p.inputs['Roughness'].default_value = r
for m in bpy.data.materials:
    if m.name == 'Ceiling': plain(m, 'e9dcc0')
    if m.name.startswith('SkirtingWhite'): plain(m, 'cfc3a4', .7)
    if m.name in ('CabinetGlass', 'ShelfGlass'): plain(m, 'a9b0a6', .35)
for o in objs():
    if any(s_.material and s_.material.name == 'Wall' for s_ in o.material_slots):
        for s_ in o.material_slots: s_.material = WALL
        me = o.data; [me.uv_layers.remove(u) for u in list(me.uv_layers)]; uv = me.uv_layers.new(name='UVMap'); M = o.matrix_world
        for p in me.polygons:
            for li in p.loop_indices: c = M @ me.vertices[me.loops[li].vertex_index].co; uv.data[li].uv = ((c.x if abs(p.normal.y) > .5 else c.y) * .62, c.z * .62)
[setattr(o, 'data', o.data.copy()) for o in objs() if o.data.users > 1]
for o in objs():
    if not o.data.uv_layers: o.data.uv_layers.new(name='UVMap')
    o.data.uv_layers[0].name = 'UVMap'; [o.data.uv_layers.remove(l) for l in list(o.data.uv_layers)[1:]]
    while o.data.color_attributes: o.data.color_attributes.remove(o.data.color_attributes[0])
    n = len(o.data.polygons)
    if n > 1700: d = o.modifiers.new('d', 'DECIMATE'); d.ratio = 1700 / n
    bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); C.view_layer.objects.active = o; bpy.ops.object.convert(target='MESH')
ms = objs(); bpy.ops.object.select_all(action='DESELECT'); [o.select_set(True) for o in ms]; C.view_layer.objects.active = ms[0]; bpy.ops.object.transform_apply(location=True, rotation=True, scale=True); bpy.ops.object.join(); front = C.object; front.name = 'front'
front.data.uv_layers.new(name='Light'); front.data.uv_layers.active = front.data.uv_layers['Light']; bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.uv.smart_project(angle_limit=1.15, island_margin=.004, area_weight=.2, correct_aspect=True, scale_to_bounds=False); bpy.ops.object.mode_set(mode='OBJECT')
# the room itself stands around it while the light is painted
was = set(S.objects); bpy.ops.import_scene.gltf(filepath=sys.argv[1]); [setattr(o, 'hide_render', o.name.startswith('glass')) for o in S.objects if o not in was]
im = bpy.data.images.new('light', N, N, float_buffer=True, alpha=False); KEEP = []
for m in {q for q in front.data.materials if q}:
    t = m.node_tree; n = t.nodes.new('ShaderNodeTexImage'); n.image = im; n.name = 'BAKE'; [setattr(x, 'select', False) for x in t.nodes]; n.select = True; t.nodes.active = n
def denoise(a):
    import cv2, oidn
    m = a.sum(2) > 0; k = np.ones((3, 3), np.uint8); f = a.astype(np.float32).copy()
    for _ in range(8): b = cv2.blur(np.where(m[..., None], f, 0), (3, 3)); w = cv2.blur(m.astype(np.float32), (3, 3)); f = np.where(m[..., None], f, b / np.maximum(w, 1e-4)[..., None]); m = cv2.dilate(m.astype(np.uint8), k) > 0
    f = np.ascontiguousarray(f, np.float32); out = np.zeros_like(f); d = oidn.NewDevice(); oidn.CommitDevice(d); t = oidn.NewFilter(d, 'RTLightmap'); oidn.SetSharedFilterImage(t, 'color', f, oidn.FORMAT_FLOAT3, f.shape[1], f.shape[0]); oidn.SetSharedFilterImage(t, 'output', out, oidn.FORMAT_FLOAT3, f.shape[1], f.shape[0]); oidn.CommitFilter(t); oidn.ExecuteFilter(t); oidn.ReleaseFilter(t); oidn.ReleaseDevice(d); return out if out.mean() > 0 else f
for when in ('day', 'night'):
    lamps.lights(S, when == 'night'); light('AREA', (0, .3, 1.5), (0, -1.9, 1.5), 34 if when == 'day' else 9, 3.0, (1, .94, .84) if when == 'day' else (1, .74, .46)); light('AREA', (0, 0, 1.2), (0, 0, 2.4), 26 if when == 'day' else 7, 3.2, (1, .95, .87) if when == 'day' else (1, .74, .46))
    if LOOK and when == 'day': S.cycles.samples = 24; camera((.75, .75, 1.35), (.15, -1.9, 1.2), 15); shot(LOOK)
    if '--nobake' in sys.argv: break
    BACK = []
    for m in {q for q in front.data.materials if q}:
        for p in [n for n in m.node_tree.nodes if n.type == 'BSDF_PRINCIPLED']:
            for k in ('Metallic', 'Transmission Weight', 'Coat Weight'): q = p.inputs[k]; BACK.append((m.node_tree, q, q.default_value, q.links[0].from_socket if q.is_linked else None)); [m.node_tree.links.remove(l) for l in list(q.links)]; q.default_value = 0
    S.cycles.samples = SPP; S.cycles.use_denoising = False; S.render.bake.use_pass_direct = S.render.bake.use_pass_indirect = True; S.render.bake.use_pass_color = False; S.render.bake.margin = 2; bpy.ops.object.select_all(action='DESELECT'); front.select_set(True); C.view_layer.objects.active = front; bpy.ops.object.bake(type='DIFFUSE', use_clear=True); print('baked', when, round(time.time() - T0), flush=True)
    for t, q, v, f in BACK: q.default_value = v; f and t.links.new(f, q)
    a = np.empty(N * N * 4, np.float32); im.pixels.foreach_get(a); a = denoise(a.reshape(N, N, 4)[::-1, :, :3]); v = np.clip(a / 4, 0, 1); v = np.where(v <= .0031308, v * 12.92, 1.055 * np.maximum(v, 1e-9) ** (1 / 2.4) - .055); Image.fromarray((v * 255 + .5).astype(np.uint8)).save(os.path.join(ROOT, 'art', f'front_{when}.webp'), quality=90, method=5); print(when, a.mean())
[m.node_tree.nodes.remove(m.node_tree.nodes['BAKE']) for m in {q for q in front.data.materials if q}]
for m in {q for q in front.data.materials if q}:
    for p in [n for n in m.node_tree.nodes if n.type == 'BSDF_PRINCIPLED']: p.inputs['Transmission Weight'].default_value = 0; p.inputs['Coat Weight'].default_value = 0; p.inputs['Specular IOR Level'].default_value = min(.5, p.inputs['Specular IOR Level'].default_value)
bpy.ops.object.select_all(action='DESELECT'); front.select_set(True); bpy.ops.export_scene.gltf(filepath=os.path.join(OUT, 'front.glb'), export_format='GLB', use_selection=True, export_attributes=False, export_image_format='WEBP', export_image_quality=86, export_animations=False, export_extras=False, export_yup=True); print('front.glb', os.path.getsize(os.path.join(OUT, 'front.glb')) >> 10, 'KB', len(front.data.materials), 'materials')
