"""The menu: a walnut shelf with a cubby for every place, the real thing standing in it under its own little lamp.
python3 scripts/art/rail.py <models> <out> [--only home --samples 48 --h 168] -> <id>.webp, twenty pictures side by side: the lamp off, then the lamp on while the thing turns from left to right."""
import sys, os; sys.path.insert(0, os.path.dirname(__file__)); 
from kit import *; from PIL import Image
arg = lambda k, d: type(d)(sys.argv[sys.argv.index(k) + 1]) if k in sys.argv else d
SKM = sys.argv[1]; OUT, only, PX = sys.argv[2] if len(sys.argv) > 2 else sys.argv[1], [x for x in arg('--only', '').split(',') if x], arg('--h', 168); os.makedirs(OUT, exist_ok=True)
THINGS = dict(home=('house', -28, .50, None), build=('computer', -90, .54, r'Object_(?!12\b)'), muse=('bulb', 0, .56, None), board=('corkboard', 0, .54, None), library=('books', 25, .46, None), create=('clapper', 0, .52, None), shop=('register', 180, .50, None), tools=('toolbox', 0, .36, None), settings=('mixer', 0, .40, None))
W, H = 1.0, 168 / 172; BOARD = .235                                                          # the front edge of the shelf carries the name
def pic(m, f, k=1.0, turn=0, dark=1.0):
    t = m.node_tree; p = next(n for n in t.nodes if n.type == 'BSDF_PRINCIPLED'); i = t.nodes.new('ShaderNodeTexImage'); i.image = bpy.data.images.load(f, check_existing=True); u = t.nodes.new('ShaderNodeTexCoord'); mp = t.nodes.new('ShaderNodeMapping'); mp.inputs['Scale'].default_value = (k, k, k); mp.inputs['Rotation'].default_value = (math.radians(90), 0, math.radians(turn)); g = t.nodes.new('ShaderNodeHueSaturation'); g.inputs['Value'].default_value = dark; g.inputs['Saturation'].default_value = 1.05; b = t.nodes.new('ShaderNodeBump'); b.inputs['Strength'].default_value = .25; b.inputs['Distance'].default_value = .01
    i.projection = 'BOX'; i.projection_blend = .1; t.links.new(u.outputs['Object'], mp.inputs[0]); t.links.new(mp.outputs[0], i.inputs[0]); t.links.new(i.outputs[0], g.inputs['Color']); t.links.new(g.outputs[0], p.inputs['Base Color']); t.links.new(i.outputs[0], b.inputs['Height']); t.links.new(b.outputs[0], p.inputs['Normal']); p.inputs['Coat Weight'].default_value = .18; return m
def cubby():
    wal = os.path.join(ROOT, 'art/bed_walnut.webp'); wal = wal if os.path.exists(wal) else os.path.join(ROOT, '../public/assets/ui/bed_walnut.webp'); w1 = pic(mat('#101010', .42), wal, .55, 0, 1.25); w2 = pic(mat('#111111', .6), wal, .7, 90, .72); w3 = pic(mat('#121212', .36), wal, .42, 90, 1.05); w4 = pic(mat('#131313', .42), wal, .55, 90, 1.25); br = mat('#d9a441', .22, 1); T = .055
    box(0, .52, H / 2, W + .4, .05, H + .4, w2, .002); [box(x, .26, H / 2, T, .56, H + .4, w1, .008) for x in (-W / 2 + T / 2 - .004, W / 2 - T / 2 + .004)]                     # back and sides
    for z in (0, H): box(0, .25, z + BOARD - .035, W + .02, .58, .07, w4, .008); box(0, -.04, z + BOARD / 2, W + .02, .05, BOARD, w3, .012)        # the board and its front edge
    [box(x, -.075, H / 2, .012, .012, H + .4, br, .003) for x in (-W / 2 + .012, W / 2 - .012)]                                                   # a line of brass down the posts
    box(0, .10, H - .012, .34, .10, .018, br, .004); return (0, .10, H - .03)
def one(k):
    f, rz, tall, keep = THINGS[k]; fresh(); s = scene(round(PX * W / H), PX, arg('--samples', 40), False, (.86, .88, 1), .34, 0, look='AgX - Punchy'); lamp = cubby(); was = set(bpy.context.scene.objects); bpy.ops.import_scene.gltf(filepath=os.path.join(SKM, f + '.glb')); import re; new = [o for o in bpy.context.scene.objects if o not in was]; ms = [o for o in new if o.type == 'MESH' and (not keep or re.match(keep, o.name))]; bpy.context.view_layer.update()
    for o in ms: m = o.matrix_world.copy(); o.parent = None; o.matrix_world = m
    [bpy.data.objects.remove(o) for o in new if o not in ms]; (group(ms, (0, 0, 0), (38, 0, 0), 1) if k == 'settings' else None); group(ms, (0, 0, 0), (0, 0, rz), 1); lo, hi = bounds(ms); q = min(tall / (hi.z - lo.z), .80 / max(hi.x - lo.x, .8 * (hi.y - lo.y))); group(ms, (-q * (lo.x + hi.x) / 2, .22 - q * (lo.y + hi.y) / 2, BOARD - q * lo.z), (0, 0, 0), q); bpy.context.view_layer.update(); at0 = [o.matrix_world.copy() for o in ms]
    glow = None
    if k == 'muse':
        glow = mat('ffcf6a', glow=.01, rough=.2)
        for x in ms:
            if x.name.startswith('Sphere_0'): x.data.materials.clear(); x.data.materials.append(glow)
    c = bpy.data.cameras.new('c'); o = bpy.data.objects.new('c', c); bpy.context.collection.objects.link(o); s.camera = o; c.type = 'ORTHO'; c.sensor_fit = 'VERTICAL'; a = math.radians(9); c.ortho_scale = H * math.cos(a) + 0; o.location = (0, -4 * math.cos(a), H / 2 + 4 * math.sin(a)); o.rotation_euler = (math.pi / 2 - a, 0, 0); s.render.pixel_aspect_x = 1; s.render.resolution_x = round(PX * W / H)
    sheet = Image.new('RGB', (round(PX * W / H) * 20, PX))
    for i in range(20):
        [bpy.data.objects.remove(x) for x in list(bpy.context.scene.objects) if x.type == 'LIGHT']; on = i > 0; light('AREA', (-1.6, -3.2, 2.6), (0, 0, .5), 92 if on else 74, 1.6, (1, .88, .72)); light('AREA', (1.9, -2.4, 1.4), (0, .2, .5), 26, 1.2, (.62, .76, 1))
        if on: l = light('AREA', lamp, (0, .10, 0), 15, .16, (1, .70, .38)); p = light('POINT', (0, .30, H - .12), (0, 0, 0), 3.4, c=(1, .66, .34)); p.data.shadow_soft_size = .05
        if glow: glow.node_tree.nodes['Principled BSDF'].inputs['Emission Strength'].default_value = 5 if on else .15
        ang = 0 if not on else -34 + (i - 1) * 68 / 18; R = Matrix.Translation((0, .22, 0)) @ Matrix.Rotation(math.radians(ang), 4, 'Z') @ Matrix.Translation((0, -.22, 0))
        for x, m in zip(ms, at0): x.matrix_world = R @ m
        p = os.path.join(OUT, f'_{k}{i}.png'); shot(p); sheet.paste(Image.open(p).convert('RGB'), (i * round(PX * W / H), 0)); os.remove(p)
    sheet.save(os.path.join(OUT, k + '.webp'), quality=88, method=6); print('rail', k, flush=True)
if __name__ == '__main__': [one(k) for k in only or THINGS]
