"""The daruma of the goals: Ramujiro's model from Sketchfab (CC Attribution, credited in art/CREDITS_sketchfab.tsv), upright, light enough to load at once.
python3 scripts/art/daruma.py <folder of fetch.py> <out folder>    needs bpy and Pillow"""
import bpy, sys, os, math, io, struct, json, mathutils as M
from PIL import Image, ImageDraw
SRC, OUT = os.path.join(sys.argv[-2], 'daruma.glb'), sys.argv[-1]; os.makedirs(OUT, exist_ok=True)
d = open(SRC, 'rb').read(); n = struct.unpack('<I', d[12:16])[0]; j = json.loads(d[20:20 + n]); b = d[28 + n:]
def tex(k): v = j['bufferViews'][j['images'][k]['bufferView']]; o = v.get('byteOffset', 0); return Image.open(io.BytesIO(b[o:o + v['byteLength']])).convert('RGB')
skin = tex(0)
# the eyes: the left one is painted already, as it is when a wish is made. Here both begin white; the page paints them.
blank = skin.copy(); p = ImageDraw.Draw(blank); E = {'one': (320, 88), 'two': (320, 40)}; p.ellipse([E['one'][0] * 2 - 19, E['one'][1] * 2 - 19, E['one'][0] * 2 + 19, E['one'][1] * 2 + 19], fill=(250, 248, 242))
both = skin.copy(); q = ImageDraw.Draw(both); q.ellipse([E['two'][0] * 2 - 16, E['two'][1] * 2 - 16, E['two'][0] * 2 + 16, E['two'][1] * 2 + 16], fill=(12, 10, 10))
blank.save(f'{OUT}/daruma_skin.webp', quality=90); tex(2).resize((512, 512)).save(f'{OUT}/daruma_bump.webp', quality=88)
bpy.ops.wm.read_factory_settings(use_empty=True); bpy.ops.import_scene.gltf(filepath=SRC); o = next(x for x in bpy.data.objects if x.type == 'MESH'); bpy.context.view_layer.objects.active = o; mw = o.matrix_world.copy(); o.parent = None; o.data.transform(mw); o.matrix_world = M.Matrix(); 
for x in list(bpy.data.objects):
    if x is not o: bpy.data.objects.remove(x)
# which way is up: the flat foot is the side with the most points on one plane
P = [v.co.copy() for v in o.data.vertices]; print('raw', [(round(min(q[i] for q in P), 3), round(max(q[i] for q in P), 3), sum(abs(q[i] - min(r[i] for r in P)) < .004 for q in P), sum(abs(q[i] - max(r[i] for r in P)) < .004 for q in P)) for i in range(3)])
lo = M.Vector([min(q[i] for q in P) for i in range(3)]); hi = M.Vector([max(q[i] for q in P) for i in range(3)]); k = 1 / (hi.z - lo.z); o.data.transform(M.Matrix.Diagonal((k, k, k, 1)) @ M.Matrix.Translation((-(lo.x + hi.x) / 2, -(lo.y + hi.y) / 2, -lo.z)))
m = bpy.data.materials.new('daruma'); keep = o.data.materials[0]; m.use_nodes = True; o.data.materials.clear(); o.data.materials.append(m)
bpy.ops.object.select_all(action='SELECT'); bpy.ops.export_scene.gltf(filepath=f'{OUT}/daruma.glb', export_format='GLB', export_materials='PLACEHOLDER', export_yup=True)
s = bpy.context.scene; s.render.engine = 'CYCLES'; s.cycles.samples = 40; s.cycles.use_denoising = True; s.render.film_transparent = True; s.render.resolution_x = s.render.resolution_y = 300; s.view_settings.view_transform = 'Standard'
w = bpy.data.worlds.new('w'); s.world = w; w.use_nodes = True; w.node_tree.nodes['Background'].inputs[0].default_value = (1, .95, .88, 1); w.node_tree.nodes['Background'].inputs[1].default_value = .42
for at, pw, z in (((-2, -3, 3.2), 105, 1.6), ((2.6, -1.6, 1.4), 22, 1.6)):
    L = bpy.data.objects.new('l', bpy.data.lights.new('l', 'AREA')); L.data.energy = pw; L.data.size = z; L.location = at; L.rotation_euler = (M.Vector((0, 0, .5)) - M.Vector(at)).to_track_quat('-Z', 'Y').to_euler(); s.collection.objects.link(L)
c = bpy.data.objects.new('c', bpy.data.cameras.new('c')); s.collection.objects.link(c); s.camera = c; c.data.lens = 85; c.location = (0, -4.6, 1.0); c.rotation_euler = (M.Vector((0, 0, .5)) - c.location).to_track_quat('-Z', 'Y').to_euler(); c.data.lens = 120
N, K = m.node_tree.nodes, m.node_tree.links; B = N['Principled BSDF']; B.inputs['Roughness'].default_value = .78; T = N.new('ShaderNodeTexImage'); K.new(T.outputs[0], B.inputs['Base Color'])
for name, im in (('none', blank), ('one', skin), ('two', both)):
    f = os.path.join(OUT, f'_{name}.png'); im.save(f); T.image = bpy.data.images.load(f); s.render.filepath = os.path.join(OUT, f'_r{name}.png'); bpy.ops.render.render(write_still=True); Image.open(s.render.filepath).save(f'{OUT}/daruma_{name}.webp', quality=88); os.remove(f); os.remove(s.render.filepath)
