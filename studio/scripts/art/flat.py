"""The flat you come home to: the Bakery game's own apartment, opened at the front like a doll's house, with the studio's things put out in it. It is lit once by day and once by night, and the light is painted into it.
python3 scripts/art/flat.py <folder with the models of fetch.py> [--size 2048 --samples 96] -> art/room.glb, art/light_day.webp, art/light_night.webp. The game's files are only read."""
import sys, os, re; sys.path.insert(0, os.path.dirname(__file__)); from kit import *; import numpy as np
from PIL import Image
arg = lambda k, d: type(d)(sys.argv[sys.argv.index(k) + 1]) if k in sys.argv else d
SK = sys.argv[1]; N, SPP, LOOK, OUT = arg('--size', 1024), arg('--samples', 24), arg('--look', ''), os.path.join(ROOT, 'art'); TMP = arg('--tmp', '/tmp'); fresh(); S = scene(1240, 550, 40, False, look='None', view='Standard'); STA = {}
C = bpy.context; scn = C.scene; objs = lambda: [o for o in scn.objects if o.type == 'MESH']
def bb(o): P = [o.matrix_world @ Vector(c) for c in o.bound_box]; return [min(p[i] for p in P) for i in range(3)], [max(p[i] for p in P) for i in range(3)]
def load(f): was = set(scn.objects); bpy.ops.import_scene.gltf(filepath=f); C.view_layer.update(); return [o for o in scn.objects if o not in was]
for f in ('apartment', 'dressing'): load(os.path.join(GAME, f'models/{f}.glb'))
def free(os_): 
    for o in os_: M = o.matrix_world.copy(); o.parent = None; o.matrix_world = M
free(objs()); [bpy.data.objects.remove(o) for o in list(scn.objects) if o.type != 'MESH']; C.view_layer.update()
# ---- open the front, clear what hung on it and what would stand in the way
GONE = r'^(Ceiling|Cornice|Beam_|Wall_S|Wall_P_[12]|Partition|Balcony_(WallS|WallN|Ceiling|Pole|Hanger)|Shokki|Door_|Getabako|KeyTray|Umbrella|wooden_broom|Bed_|Breaker|Intercom|Switch_|Pendant_Bulb|CeilingLight|RainGlass|BWin_Screen|cardboard|Genkan_Mat|Sneaker|Bulb|AC_Out|hanging_picture_frame_01|Tatami_Edge|Chair[01]|AC_)'
for o in objs():
    lo, hi = bb(o)
    if re.match(GONE, o.name) or 2.25 < lo[0] and hi[0] < 3.36 and hi[1] < .5 and hi[2] > .05 or hi[1] < .14 and lo[2] > .02 or lo[0] > 7.3 and lo[2] > 1.4: bpy.data.objects.remove(o)
def cut(name, f):
    import bmesh
    for o in [o for o in objs() if re.match(name, o.name)]: b = bmesh.new(); b.from_mesh(o.data); bmesh.ops.delete(b, geom=[p for p in b.faces if f(o.matrix_world @ p.calc_center_median())], context='FACES'); b.to_mesh(o.data); b.free()
cut('^Skirting', lambda c: c.y < .3)
def look_(m, base=None, rough=None):
    for x in bpy.data.materials:
        if re.match(m, x.name) and x.use_nodes:
            p = next((n for n in x.node_tree.nodes if n.type == 'BSDF_PRINCIPLED'), None)
            if not p: continue
            if base: [x.node_tree.links.remove(l) for l in list(p.inputs['Base Color'].links)]; p.inputs['Base Color'].default_value = (*lin(base), 1)
            if rough is not None: [x.node_tree.links.remove(l) for l in list(p.inputs['Roughness'].links)]; p.inputs['Roughness'].default_value = rough
# the finishes the game paints on when it runs: sage joinery, warm plaster
def pic_(name, a): p = os.path.join(TMP, name + '.png'); Image.fromarray(np.clip(a, 0, 255).astype(np.uint8)).save(p); return p
srf = Image.open(os.path.join(GAME, 'surf/srf_a.webp')).convert('RGB'); plast = np.asarray(srf.crop((0, 0, 1024, 1024)), float); paint = np.asarray(srf.crop((0, 1024, 1024, 2048)), float); tone = lambda a, c, k: np.array(lin8(c))[None, None] * (1 + (a / a.mean((0, 1)) - 1) * k)
def tex(path, rough=.8, glow=0):
    m = bpy.data.materials.new(os.path.basename(path)); m.use_nodes = True; t = m.node_tree; p = t.nodes['Principled BSDF']; i = t.nodes.new('ShaderNodeTexImage'); i.image = bpy.data.images.load(path, check_existing=True); t.links.new(i.outputs[0], p.inputs['Base Color']); p.inputs['Roughness'].default_value = rough
    if glow: t.links.new(i.outputs[0], p.inputs['Emission Color']); p.inputs['Emission Strength'].default_value = glow
    m['uvs'] = 1; return m
WALL, SAGE = tex(pic_('plaster', tone(plast, 'f0dfbd', .9)), .94), tex(pic_('sage', tone(paint, '8fa283', .7)), .6)
for o in objs():
    for s_ in o.material_slots:
        n = s_.material.name if s_.material else ''
        if re.match(r'^Wall$', n): s_.material = WALL
        elif re.match(r'^CabinetCream$', n): s_.material = SAGE
look_('^(SkirtingWhite|CabinetCreamShadow)', 'cfc3a4'); look_('^(BWin|CabinetGlass)', None)
OAK = next(m for m in bpy.data.materials if m.name.startswith('OakWarm')); TIM = mat('5a3822', rough=.55, coat=.1)
# the walls go on up past the picture, with a beam where the ceiling was, and the floor shows its edge
box(3.5, 3.26, 3.85, 7.24, .12, 2.92, WALL, 0); [box(x, 1.6, 3.85, .12, 3.44, 2.92, WALL, 0) for x in (-.06, 7.06)]; box(3.5, 3.15, 2.42, 7.0, .11, .12, TIM, .008); [box(x, 1.55, 2.42, .11, 3.3, .12, TIM, .008) for x in (.055, 6.945)]; box(3.40, 1.55, 2.42, .12, 3.3, .13, TIM, .01); box(3.40, 2.80, 1.2, .11, .80, 2.4, WALL, .004); box(3.40, 2.39, 1.2, .13, .05, 2.4, TIM, .006)
box(3.5, -.03, -.30, 7.3, .06, .62, TIM, .008); box(.65, .47, -.065, 1.30, .95, .13, OAK, 0); box(3.40, 1.5, .002, .10, 3.0, .02, TIM, .004)
[box(x, .0, 2.4, .13, .13, 5.8, TIM, .012) for x in (-.05, 7.05)]
# outside: the garden the game keeps behind its windows
import cv2; os.environ['OPENCV_IO_ENABLE_OPENEXR'] = '1'; hd = cv2.imread(os.path.join(GAME, 'hdri/residential_garden_2k.hdr'), cv2.IMREAD_UNCHANGED)[:, :, ::-1]; H_, W_ = hd.shape[:2]; k = np.clip(hd / 1.6, 0, 1) ** (1 / 2.2) * 255; GAR = tex(pic_('garden', np.roll(k, W_ // 3, 1)[int(H_ * .28):int(H_ * .62), int(W_ * .1):int(W_ * .62)]), 1, 1); GAR.name = 'WINDOW'
WOOD = tex(os.path.join(GAME, 'ui/bed_walnut.webp'), .5)
def pane(at, w, h, rz): bpy.ops.mesh.primitive_plane_add(size=1, location=at); o = C.object; o.scale = (w, h, 1); o.rotation_euler = (math.pi / 2, 0, math.radians(rz)); o.data.materials.append(GAR); o['uv'] = 1; return o
pane((8.6, 1.6, 1.25), 5.2, 2.9, -90); pane((.7, 3.75, 1.7), 2.4, 1.3, 0); pane((7.9, 3.9, 1.25), 3.4, 2.9, 0)
# ---- the studio's things
def put(f, at, rz=0, h=None, w=None, keep=None, sk=True, rx=0):
    p = os.path.join(SK, f + '.glb') if sk else os.path.join(GAME, f'decor/{f}.glb')
    if not os.path.exists(p): print('not here yet:', f); return []
    new = load(p); ms = [o for o in new if o.type == 'MESH']; free(ms); [bpy.data.objects.remove(o) for o in new if o.type != 'MESH']; C.view_layer.update()
    if keep: bad = [o for o in ms if not re.match(keep, o.name)]; ms = [o for o in ms if o not in bad]; [bpy.data.objects.remove(o) for o in bad]
    if rx: group(ms, (0, 0, 0), (rx, 0, 0), 1)
    group(ms, (0, 0, 0), (0, 0, rz), 1); lo, hi = bounds(ms); s = h / (hi.z - lo.z) if h else w / (hi.x - lo.x) if w else 1; group(ms, (at[0] - s * (lo.x + hi.x) / 2, at[1] - s * (lo.y + hi.y) / 2, at[2] - s * lo.z), (0, 0, 0), s); return ms
import contextlib
@contextlib.contextmanager
def station(n):
    was = set(scn.objects); yield; C.view_layer.update()
    for o in scn.objects:
        if o not in was: STA[o.name] = n
def mark(n, rx):
    for o in objs():
        if re.match(rx, o.name): STA[o.name] = n
def shift(rx, d):
    for o in objs():
        if re.match(rx, o.name): o.matrix_world = Matrix.Translation(d) @ o.matrix_world
C.view_layer.update(); at = lambda o: [round((a + b) / 2, 2) for a, b in zip(*bb(o))]
if '--list' in sys.argv: [print(o.name, *[[round(v, 2) for v in q] for q in bb(o)]) for o in objs()]
# ---- everyone in their place
def away(rx): [bpy.data.objects.remove(o) for o in objs() if re.match(rx, o.name)]
away('^(Gallery|boombox|watering|potted_plant_04|wicker_basket_01.002$)'); away('^(defaultMaterial|Kama|Momo|Komo|Uchi|BodyPlastic|BottomPlastic|ControlPanel|FutaMetal|BodyMetal|DisplayPanel)') if '--keepcooker' not in sys.argv else None
shift('^Pendant', (0, 0, .42)); shift('^(LowTable|tea_set|Zabuton)', (.12, -.30, 0)); shift('^(potted_plant_02)', (1.06, -.52, 0)); shift('^Zabuton1', (-1.55, .18, 0)); shift('^HHome', (-.30, .02, 0))
for o in objs():
    for q in o.material_slots:
        if q.material and q.material.name == 'Washi': q.material.name = 'LANTERN'
lamp = [o for o in objs() if o.name.startswith('Pendant')]
for o in lamp: c = o.copy(); scn.collection.objects.link(c); c.matrix_world = Matrix.Translation((3.75, .15, .02)) @ o.matrix_world
print('lamp', [[round(v, 2) for v in q] for o in lamp if 'Shade' in o.name for q in bb(o)])
mark('board', '^Gallery'); mark('library', '^(LowShelf|mantel|wooden_crate_01.*001|ceramic_vase_02.002|periwinkle_plant_02)'); mark('build', '^(Table_|Chair0)'); mark('tools', '^(Rack_|vintage_micro|Oven_)'); mark('muse', '^(LowTable|tea_set|Zabuton)')
with station('build'): pc = put('computer', (1.66, 1.33, .72), -90, w=1.04, keep=r'Object_(?!12\b)'); put('desklamp', (1.12, 1.50, .72), 205, h=.44, sk=False)
with station('board'): put('corkboard', (4.55, 3.17, .98), 0, w=1.66)
with station('shop'): t = put('cabinet', (.74, .56, 0), 0, w=.98, sk=False); z = bounds(t)[1].z; print('cabinet', bounds(t)); put('register', (.55, .58, z), 180, w=.44); put('cat', (1.02, .56, z), 0, h=.27); put('coins', (.90, .38, z), 0, w=.15)
with station('library'): c = put('catalog', (5.62, 2.96, 0), 0, h=.98); [setattr(q, 'material', WOOD) for o in c for q in o.material_slots if not re.search('metal|brass|handle|chrome|paper|label', q.material.name, re.I)]; print('catalog', [q.material.name for o in c for q in o.material_slots]); put('books', (4.42, 2.98, .42), 12, h=.20); put('daruma', (5.82, 2.94, .98), 0, h=.26); put('trophy', (5.42, 2.94, .98), 0, h=.27)
with station('tools'): put('toolbox', (3.14, 2.96, .47), 0, w=.40); put('mixer', (3.14, 2.98, 1.62), 0, w=.36)
with station('muse'): put('bulb', (5.32, 1.42, .34), 0, h=.27); put('notebook', (5.02, 1.12, .34), 25, w=.22, rx=0)
with station('create'): put('tripod', (6.18, 1.50, 0), 0, h=1.32); put('crate', (6.52, .84, 0), 8, h=.42); put('projector', (6.52, .84, .42), 0, h=.36); put('clapper', (6.10, .52, 0), -14, h=.30); put('megaphone', (5.62, .52, 0), 0, h=.24)
if pc: [print('screen', o.name, [[round(v, 3) for v in q] for q in bb(o)]) for o in pc if 'Object_7' in o.name]
T = Matrix.Translation((-3.55, -1.9, 0))
for o in list(scn.objects):
    if o.parent is None: o.matrix_world = T @ o.matrix_world
[setattr(o, 'data', o.data.copy()) for o in objs() if o.data.users > 1]
# colour that was painted on the points becomes plain colour, so nothing goes black when it is all joined
for o in objs():
    if not o.data.color_attributes: continue
    ca = o.data.color_attributes[0]; v = np.empty(len(ca.data) * 4, np.float32); ca.data.foreach_get('color', v); v = v.reshape(-1, 4)
    for q in o.material_slots:
        m = q.material; t = m and m.use_nodes and m.node_tree
        for n in [n for n in t.nodes if n.type in ('VERTEX_COLOR', 'ATTRIBUTE')] if t else []:
            c = v.mean(0); r = t.nodes.new('ShaderNodeRGB'); r.outputs[0].default_value = (*c[:3], 1)
            for l in list(t.links):
                if l.from_node == n and l.from_socket.name == 'Color': t.links.new(r.outputs[0], l.to_socket)
                elif l.from_node == n: t.links.remove(l)
            t.nodes.remove(n)
    while o.data.color_attributes: o.data.color_attributes.remove(o.data.color_attributes[0])
# the finely modelled small things lose what nobody sees from across a room
for o in objs():
    n = len(o.data.polygons)
    if n > 1700 and 'CorkBoard' not in o.name: d = o.modifiers.new('d', 'DECIMATE'); d.ratio = 1700 * (n / 1700) ** .32 / n; d.use_collapse_triangulate = True
# glass lets the light through, so it stays out of the baking and out of the joined room
def glassy(m): p = m and m.use_nodes and next((n for n in m.node_tree.nodes if n.type == 'BSDF_PRINCIPLED'), None); return bool(p) and (p.inputs['Transmission Weight'].default_value > .3 or (not p.inputs['Alpha'].is_linked and p.inputs['Alpha'].default_value < .9) or bool(re.search('glass$', m.name, re.I)))
GL = [o for o in objs() if o.material_slots and all(glassy(q.material) for q in o.material_slots)]; pan = mat('d9ecec', rough=.06, coat=0, alpha=.16); pan.name = 'PANE'; print('glass', [o.name for o in GL][:40])
for o in GL: o.data = o.data.copy(); o.data.materials.clear(); o.data.materials.append(pan); o['glass'] = 1
# ---- join everything, give it a second skin for the light
for o in list(bpy.context.scene.objects):
    if o.type != 'MESH' or not o.modifiers: continue
    bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.context.view_layer.objects.active = o; bpy.ops.object.convert(target='MESH')
import random, time; T0 = time.time(); say = lambda t: print(f'[{time.time() - T0:.0f}s]', t, flush=True); say('built')
for o in [o for o in bpy.context.scene.objects if o.type == 'MESH']:
    me = o.data; M = o.matrix_world; hand = any(m and 'uvs' in m for m in me.materials) or not me.uv_layers
    if hand:                                                                                 # boards: laid on from the side they face, each a little further along
        while me.uv_layers: me.uv_layers.remove(me.uv_layers[0])
        uv = me.uv_layers.new(name='UVMap'); du, dv = random.random(), random.random(); s = o.dimensions; long_ = max(range(3), key=lambda i: s[i])
        for p in me.polygons:
            n = p.normal; a = max(range(3), key=lambda i: abs(n[i]))
            for li in p.loop_indices: c = me.vertices[me.loops[li].vertex_index].co; q = [c[i] for i in range(3) if i != a]; u, v = (q[0], q[1]); rest = [i for i in range(3) if i != a]; u, v = (c[long_], [c[i] for i in rest if i != long_][0]) if long_ in rest else (u, v); uv.data[li].uv = (u * .62 + du, v * .62 + dv)
    else: me.uv_layers[0].name = 'UVMap'; [me.uv_layers.remove(l) for l in list(me.uv_layers)[1:]]
    for a in list(me.attributes):
        if a.name.startswith('_') or a.domain == 'CORNER' and a.data_type in ('FLOAT_COLOR', 'BYTE_COLOR'): 
            try: me.attributes.remove(a)
            except Exception: pass
    names = ['build', 'muse', 'board', 'library', 'create', 'shop', 'tools']; k = STA.get(o.name); at = me.attributes.new('_STA', 'FLOAT', 'POINT'); at.data.foreach_set('value', np.full(len(me.vertices), (names.index(k) + 1) if k else 0, np.float32))
bpy.ops.object.select_all(action='DESELECT'); [setattr(o, 'data', o.data.copy()) for o in objs() if o.data.users > 1]
def merge(ms, name): bpy.ops.object.select_all(action='DESELECT'); [o.select_set(True) for o in ms]; bpy.context.view_layer.objects.active = ms[0]; bpy.ops.object.parent_clear(type='CLEAR_KEEP_TRANSFORM'); bpy.ops.object.transform_apply(location=True, rotation=True, scale=True); bpy.ops.object.join(); bpy.context.object.name = name; return bpy.context.object
glass = merge([o for o in objs() if o.get('glass')], 'glass'); glass.hide_render = '--nobake' not in sys.argv; ms = [o for o in objs() if o != glass]; bpy.ops.object.select_all(action='DESELECT'); [o.select_set(True) for o in ms]; bpy.context.view_layer.objects.active = ms[0]; bpy.ops.object.parent_clear(type='CLEAR_KEEP_TRANSFORM'); bpy.ops.object.transform_apply(location=True, rotation=True, scale=True); bpy.ops.object.join(); room = bpy.context.object; room.name = 'room'
say('joined'); tr = sum(len(p.vertices) - 2 for p in room.data.polygons); print('triangles', tr, 'materials', len(room.data.materials))
if tr > 900000: d = room.modifiers.new('d', 'DECIMATE'); d.ratio = 260000 / tr; d.use_collapse_triangulate = True; bpy.ops.object.modifier_apply(modifier='d')
if '--nobake' not in sys.argv or '--noexport' not in sys.argv: room.data.uv_layers.new(name='Light'); room.data.uv_layers.active = room.data.uv_layers['Light']; bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.uv.smart_project(angle_limit=1.15, island_margin=.0012, area_weight=.2, correct_aspect=True, scale_to_bounds=False); bpy.ops.object.mode_set(mode='OBJECT')
say('unwrapped'); im = bpy.data.images.new('light', N, N, float_buffer=True, alpha=False)
for m in room.data.materials:
    m.use_nodes = True; t = m.node_tree; n = t.nodes.new('ShaderNodeTexImage'); n.image = im; n.name = 'BAKE'; [setattr(x, 'select', False) for x in t.nodes]; n.select = True; t.nodes.active = n; p = next((x for x in t.nodes if x.type == 'BSDF_PRINCIPLED'), None)
    if p: p.inputs['Alpha'].default_value = 1 if not p.inputs['Alpha'].is_linked else p.inputs['Alpha'].default_value
def emis(name, c, e): 
    for m in room.data.materials:
        if m.name.startswith(name): p = next(x for x in m.node_tree.nodes if x.type == 'BSDF_PRINCIPLED'); p.inputs['Emission Color'].default_value = (*lin(hexof(c)), 1); p.inputs['Emission Strength'].default_value = e
def lights(night):
    [bpy.data.objects.remove(o) for o in list(bpy.context.scene.objects) if o.type == 'LIGHT']; b = S.world.node_tree.nodes['Background']
    if night: b.inputs[0].default_value = (.14, .19, .42, 1); b.inputs[1].default_value = .5; glow_('WINDOW', .10); glow_('LANTERN', 7); [light('POINT', (x, y, z), (0, 0, 0), 46, c=(1, .66, .36)) for x, y, z in LAMPS]; light('POINT', (-2.2, -.5, 1.0), (0, 0, 0), 9, c=(1, .72, .42)); light('AREA', (0, -5.2, 3.6), (0, .4, .8), 88, 3.6, (1, .78, .60)); light('AREA', (3.36, -.3, 1.2), (0, -.3, .4), 24, 1.6, (.45, .62, 1))
    else: b.inputs[0].default_value = (.80, .89, 1, 1); b.inputs[1].default_value = .55; glow_('WINDOW', 3.0); glow_('LANTERN', .5); l = light('SUN', (5.2, -4.0, 4.4), (0, 0, 0), 4.4, c=(1, .85, .64)); l.data.angle = .02; light('AREA', (0, -5.4, 4.2), (0, .8, .8), 150, 4, (1, .95, .88)); light('AREA', (3.36, -.3, 1.2), (0, -.3, .4), 60, 2.0, (1, .94, .82))
LAMPS = [(-1.95, -.60, 1.72), (1.80, -.45, 1.74)]
def glow_(n, e):
    for m in room.data.materials:
        if m.name.startswith(n): p = next(x for x in m.node_tree.nodes if x.type == 'BSDF_PRINCIPLED'); p.inputs['Emission Strength'].default_value = e; (p.inputs['Emission Color'].__setattr__('default_value', (*lin('ffbf78'), 1)) if n == 'LANTERN' else None)
def standhere():
    """The window's own camera (src/three/home.ts, frame and slide), so a photograph can stand in for the room."""
    c = bpy.data.cameras.new('still'); o = bpy.data.objects.new('still', c); S.collection.objects.link(o); k = math.tan(math.radians(12.5)); d = max(7.15 / 2 / (k * 1.6), 4.15 / 2 / k); o.location = (-.05, -(1 + d), 1.55); o.rotation_euler = (math.pi / 2, 0, 0); c.sensor_fit = 'VERTICAL'; c.angle = math.radians(25); c.shift_y = (.97 - 1.55 / (k * (d - .9))) / 2; S.camera = o; S.render.resolution_x, S.render.resolution_y = 1600, 1000
def nook(at, to, lens, w, h, f): c = bpy.data.cameras.new('nook'); o = bpy.data.objects.new('nook', c); S.collection.objects.link(o); o.location = at; o.rotation_euler = (Vector(to) - Vector(at)).to_track_quat('-Z', 'Y').to_euler(); c.lens = lens; c.dof.use_dof = True; c.dof.focus_distance = f; c.dof.aperture_fstop = .9; S.camera = o; S.render.resolution_x, S.render.resolution_y = w, h
STILL = arg('--still', '')
if LOOK: camera((0, -9.4, 2.35), (0, .2, 1.16), 45)
def denoise(a):
    """Bleeds the light past the seams, then takes the grain out with Open Image Denoise."""
    import cv2, oidn
    m = a.sum(2) > 0; k = np.ones((3, 3), np.uint8); f = a.astype(np.float32).copy()
    for _ in range(8): b = cv2.blur(np.where(m[..., None], f, 0), (3, 3)); w = cv2.blur(m.astype(np.float32), (3, 3)); f = np.where(m[..., None], f, b / np.maximum(w, 1e-4)[..., None]); m = cv2.dilate(m.astype(np.uint8), k) > 0
    f = np.ascontiguousarray(f, np.float32); out = np.zeros_like(f); d = oidn.NewDevice(); oidn.CommitDevice(d); t = oidn.NewFilter(d, 'RTLightmap'); oidn.SetSharedFilterImage(t, 'color', f, oidn.FORMAT_FLOAT3, f.shape[1], f.shape[0]); oidn.SetSharedFilterImage(t, 'output', out, oidn.FORMAT_FLOAT3, f.shape[1], f.shape[0]); oidn.CommitFilter(t); oidn.ExecuteFilter(t); e = oidn.GetDeviceError(d); print('oidn', e, out.mean(), f.mean()); oidn.ReleaseFilter(t); oidn.ReleaseDevice(d); return out if out.mean() > 0 else f
for name, night in (('day', False), ('night', True)):
    if arg('--only', name) != name: continue
    lights(night)
    if LOOK: S.cycles.samples = 14; shot(f'{LOOK}_{name}.png')
    if STILL:
        S.cycles.samples = 40; standhere(); shot(f'{STILL}/home_{name}.png')
        if not night: nook((.75, -3.6, .95), (1.35, 1.2, .86), 34, 900, 1080, 2.0); shot(f'{STILL}/nook.png')
    if '--nobake' in sys.argv: continue
    KEEP = []
    for m in room.data.materials:
        t = m.node_tree
        for p in [n for n in t.nodes if n.type == 'BSDF_PRINCIPLED']:
            for k in ('Metallic', 'Transmission Weight', 'Coat Weight', 'Sheen Weight', 'Subsurface Weight'): q = p.inputs[k]; KEEP.append((t, q, q.default_value, q.links[0].from_socket if q.is_linked else None)); [t.links.remove(l) for l in list(q.links)]; q.default_value = 0
    S.cycles.samples = SPP; S.cycles.use_denoising = False; S.render.bake.use_pass_direct = S.render.bake.use_pass_indirect = True; S.render.bake.use_pass_color = False; S.render.bake.margin = 4; bpy.ops.object.select_all(action='DESELECT'); room.select_set(True); bpy.context.view_layer.objects.active = room; bpy.ops.object.bake(type='DIFFUSE', use_clear=True); say('baked ' + name)
    for t, q, v, f in KEEP: q.default_value = v; f and t.links.new(f, q)
    a = np.empty(N * N * 4, np.float32); im.pixels.foreach_get(a); a = a.reshape(N, N, 4)[::-1, :, :3]; a = denoise(a); v = np.clip(a / 4, 0, 1); v = np.where(v <= .0031308, v * 12.92, 1.055 * np.maximum(v, 1e-9) ** (1 / 2.4) - .055); Image.fromarray((v * 255 + .5).astype(np.uint8)).save(os.path.join(OUT, f'light_{name}.webp'), quality=92, method=5); print('light', name, a.mean())
if '--noexport' not in sys.argv:
    [m.node_tree.nodes.remove(m.node_tree.nodes['BAKE']) for m in room.data.materials]; glow_('WINDOW', 1); glow_('LANTERN', 1); room.data.uv_layers.active = room.data.uv_layers['UVMap']; room.data.uv_layers['UVMap'].active_render = True
    want = {}                                                                                # big things keep sharp pictures, small things get small ones
    for m in room.data.materials:
        big = bool(re.search('plaster|sage|Floor|Oak|Tatami|cork|Surface43|Surface55|cabinet|walnut|garden|Box_M|planter|fridge', m.name, re.I)) or m.name == 'WINDOW'; p = next((n for n in m.node_tree.nodes if n.type == 'BSDF_PRINCIPLED'), None); near = {l.from_node for l in p.inputs['Base Color'].links} if p else set(); near |= {l.from_node for n in list(near) for i_ in n.inputs for l in i_.links}
        for n in m.node_tree.nodes:
            if n.type == 'TEX_IMAGE' and n.image: z = (1024 if big else 512) if n in near else (512 if big else 256); want[n.image] = max(want.get(n.image, 0), z)
    for i, z in want.items():
        if max(i.size) > z: r_ = z / max(i.size); i.scale(max(1, int(i.size[0] * r_)), max(1, int(i.size[1] * r_)))
    print('pictures', len(want), round(sum(i.size[0] * i.size[1] for i in want) / 1e6, 1), 'MP'); glass.hide_render = False
    for m in room.data.materials: 
        for p in [n for n in m.node_tree.nodes if n.type == 'BSDF_PRINCIPLED']: p.inputs['Transmission Weight'].default_value = 0; p.inputs['Subsurface Weight'].default_value = 0; p.inputs['Sheen Weight'].default_value = 0; p.inputs['Coat Weight'].default_value = 0; p.inputs['Specular IOR Level'].default_value = min(.5, p.inputs['Specular IOR Level'].default_value); p.inputs['IOR'].default_value = 1.5
    bpy.ops.object.select_all(action='DESELECT'); room.select_set(True); glass.select_set(True); bpy.ops.export_scene.gltf(filepath=os.path.join(OUT, 'room.glb'), export_format='GLB', use_selection=True, export_attributes=True, export_image_format='WEBP', export_image_quality=86, export_animations=False, export_extras=False, export_yup=True); print('room.glb', os.path.getsize(os.path.join(OUT, 'room.glb')) >> 10, 'KB')
