"""Things Daifuku can wear and eat, from other people's models (credits: public/assets/CREDITS_sketchfab.tsv): one clean mesh each,
facing the customer, one unit wide, standing on its own brim (hats) or centred (the rest).
    blender -b --factory-startup --python tools/blender/build_wear.py -- SRC [id ...]     ->  public/assets/wear/<id>.glb"""
import bpy, os, sys, math, re
from mathutils import Matrix, Vector
HERE = os.path.dirname(os.path.abspath(__file__)); ROOT = os.path.dirname(os.path.dirname(HERE)); sys.path.insert(0, HERE); import blib as B; A = sys.argv[sys.argv.index('--') + 1:]; SRC, ONLY = A[0], A[1:]
OUT = os.path.join(ROOT, 'public/assets/wear'); os.makedirs(OUT, exist_ok=True)
#      id: triangles, texture size, turn about z / x (degrees), only these objects, keep the origin at its foot
T = dict(beanie=(9000, 1024, 0, 0, None, 1), beret=(7000, 1024, 0, 0, None, 1), bowtie=(6000, 512, 0, 0, None, 0), chef=(9000, 512, 0, 0, None, 1), cone=(9000, 1024, 0, 0, None, 0), crown=(8400, 1024, 0, 0, None, 1), donut=(15000, 1024, 0, 0, None, 0),
         frog=(4300, 1024, 0, 0, None, 1), kasa=(2700, 1024, 0, 0, None, 1), onigiri=(5000, 1024, 0, 0, 'oni01', 0), party=(12000, 1024, 0, 0, None, 1), round=(9000, 512, 0, 0, None, 0), santa=(7300, 1024, 0, 0, None, 1), shortcake=(2100, 1024, 0, 0, None, 0), sundae=(12000, 1024, 0, 0, None, 0),
         sunhat=(9000, 1024, 0, 0, None, 1), taiyaki=(11000, 1024, 0, 0, None, 0), tophat=(9000, 1024, 0, 0, None, 1), witch=(5900, 1024, 0, 0, None, 1))
for k, (tri, px, rz, rx, only, foot) in T.items():
    if ONLY and k not in ONLY: continue
    for o in list(bpy.data.objects): bpy.data.objects.remove(o)
    for m in list(bpy.data.materials): bpy.data.materials.remove(m)
    for i in list(bpy.data.images): bpy.data.images.remove(i)
    p = [os.path.join(d, f) for d, _, fs in os.walk(os.path.join(SRC, k)) for f in fs if f.endswith(('.gltf', '.glb'))][0]
    bpy.ops.import_scene.gltf(filepath=p); bpy.context.view_layer.update(); ms = [o for o in bpy.data.objects if o.type == 'MESH' and (not only or re.search(only, o.name) or re.search(only, o.data.name))]
    for o in ms: M = o.matrix_world.copy(); o.parent = None; o.matrix_world = M
    for o in list(bpy.data.objects):
        if o not in ms: bpy.data.objects.remove(o)
    bpy.ops.object.select_all(action='DESELECT')
    for o in ms: o.select_set(True); o.data = o.data.copy()
    bpy.context.view_layer.objects.active = ms[0]
    if len(ms) > 1: bpy.ops.object.join()
    o = bpy.context.view_layer.objects.active; o.animation_data_clear(); o.data.transform(Matrix.Rotation(math.radians(rx), 4, 'X') @ Matrix.Rotation(math.radians(rz), 4, 'Z') @ o.matrix_world); o.matrix_world = Matrix.Identity(4); n = sum(len(q.vertices) - 2 for q in o.data.polygons)
    if k in ('santa', 'witch'): d = o.modifiers.new('w', 'WELD'); d.merge_threshold = 1e-5 * max(o.dimensions); bpy.ops.object.modifier_apply(modifier='w'); d = o.modifiers.new('s', 'SUBSURF'); d.levels = 1; bpy.ops.object.modifier_apply(modifier='s'); n = 0
    if n > tri * 1.1: d = o.modifiers.new('d', 'DECIMATE'); d.ratio = tri / n; bpy.ops.object.modifier_apply(modifier='d')
    V = [v.co for v in o.data.vertices]; lo, hi = Vector([min(v[i] for v in V) for i in range(3)]), Vector([max(v[i] for v in V) for i in range(3)]); c = (lo + hi) / 2; z = hi - lo
    if foot: c.z = lo.z
    o.data.transform(Matrix.Scale(1 / z.x, 4) @ Matrix.Translation(-c)); o.name = 'Wear_' + k; o.data.name = o.name
    B._rgb_images(list(bpy.data.images))
    for i in bpy.data.images:
        if i.size[0] > px: i.scale(px, max(1, int(px * i.size[1] / i.size[0]))); i.pack()
    for m in o.data.materials:
        if m: m.use_backface_culling = False
    bpy.ops.export_scene.gltf(filepath=os.path.join(OUT, k + '.glb'), export_format='GLB', export_image_format='WEBP', export_image_quality=88, export_yup=True, use_selection=True, export_animations=False, export_vertex_color='NONE')
    print('WEAR', k, 'size', [round(a / z.x, 2) for a in z], 'raw', [round(a, 3) for a in z], 'tris', sum(len(q.vertices) - 2 for q in o.data.polygons), [m.name for m in o.data.materials if m], os.path.getsize(os.path.join(OUT, k + '.glb')) // 1024, 'KB', flush=True)
