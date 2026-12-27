"""The workshop you come home to: built from the game's own props and a few new ones, lit once by day and once by night, the light painted into it.
python3 scripts/art/room.py [--size 2048 --samples 96] -> art/room.glb, art/light_day.webp, art/light_night.webp"""
import sys, os; sys.path.insert(0, os.path.dirname(__file__)); from kit import *; import icons as I, numpy as np
from PIL import Image
arg = lambda k, d: type(d)(sys.argv[sys.argv.index(k) + 1]) if k in sys.argv else d
N, SPP, LOOK, OUT = arg('--size', 1024), arg('--samples', 24), arg('--look', ''), os.path.join(ROOT, 'art'); TMP = arg('--tmp', '/tmp'); fresh(); S = scene(1200, 750, 40, False, look='None', view='Standard'); STA = {}
# ---- cloth, straw and wood
def img(name, f, w=512, h=512): p = os.path.join(TMP, name + '.png'); y, x = np.mgrid[0:h, 0:w].astype(float); a = np.clip(f(x, y), 0, 255).astype(np.uint8); Image.fromarray(a).save(p); return p
rng = np.random.default_rng(4); fine = rng.normal(0, 1, (512, 512)); col = lambda h: np.array([int(h[i:i + 2], 16) for i in (0, 2, 4)], float)
tatami = img('tatami', lambda x, y: col('c9bd84')[None, None] * (.90 + .10 * np.sin(x * math.pi / 2)[..., None] + .05 * np.sin(y * math.pi / 8 + (x // 4) * .9)[..., None] + .035 * fine[..., None]))
linen = img('linen', lambda x, y: col('ffffff')[None, None] * (.90 + .06 * np.sin(x * math.pi / 2.0)[..., None] * np.sin(y * math.pi / 2.0)[..., None] + .02 * fine[..., None]))
def tex(path, tint='ffffff', rough=.6, coat=.0, glow=0, sat=1):
    k = (path, tint, rough, glow); 
    if k in mats: return mats[k]
    m = bpy.data.materials.new(os.path.basename(path) + tint); m.use_nodes = True; t = m.node_tree; p = t.nodes['Principled BSDF']; i = t.nodes.new('ShaderNodeTexImage'); i.image = bpy.data.images.load(path, check_existing=True); mx = t.nodes.new('ShaderNodeMix'); mx.data_type = 'RGBA'; mx.blend_type = 'MULTIPLY'; mx.inputs[0].default_value = 1; mx.inputs[7].default_value = (*lin(tint), 1); t.links.new(i.outputs[0], mx.inputs[6]); t.links.new(mx.outputs[2], p.inputs['Base Color']); p.inputs['Roughness'].default_value = rough
    if glow: t.links.new(mx.outputs[2], p.inputs['Emission Color']); p.inputs['Emission Strength'].default_value = glow
    mats[k] = m; m['uvs'] = .9; return m
MAPLE, WALNUT, PAPER = (os.path.join(GAME, 'ui/bed_maple.webp'), os.path.join(GAME, 'ui/bed_walnut.webp'), os.path.join(ROOT, 'art/paper.webp')); pine = lambda t='ffe2b8': tex(MAPLE, t, .5); dark = lambda t='c9a88c': tex(WALNUT, t, .45); straw = tex(tatami, 'ffffff', .9); washi = tex(PAPER, 'fff6e6', .9); cloth = lambda c: tex(linen, c, .95)
import contextlib
@contextlib.contextmanager
def station(n):
    was = set(bpy.context.scene.objects); yield; bpy.context.view_layer.update()
    for o in bpy.context.scene.objects:
        if o not in was: STA[o.name] = n
# ---- the building
for i in range(25): y = -4.9 + i * .285; box(0, y, -.03, 8.3, .279, .06, pine(('ffdcae', 'f7d0a0', 'ffe4bc', 'f2caa0')[(i * 7) % 4]), .006, seg=2)
box(0, 2.08, 1.75, 8.4, .12, 3.6, cloth('f3e6cd'), .0); box(0, 2.0, .45, 8.2, .06, .9, pine('f0c896'), .0); [box(-4 + i * .333, 1.965, .45, .012, .02, .88, dark(), .004) for i in range(25)]; box(0, 1.96, .92, 8.2, .1, .07, dark(), .015); box(0, 1.98, .05, 8.2, .06, .1, dark(), .01)
for s in (-1, 1):
    box(s * 3.90, .5, 1.75, .12, 3.3, 3.6, cloth('f3e6cd'), 0); box(s * 3.82, .5, .45, .06, 3.2, .9, pine('f0c896'), 0); box(s * 3.80, .5, .92, .1, 3.2, .07, dark(), .015); box(s * 3.81, -1.14, 1.75, .16, .16, 3.6, dark(), .02); box(s * 3.79, 1.94, 1.75, .16, .16, 3.6, dark(), .02)
for x in (-1.42, 1.42): box(x, 1.95, 1.75, .13, .14, 3.6, dark(), .02)
box(0, 1.93, 2.72, 8.2, .16, .16, dark(), .02); box(0, 1.93, 3.36, 8.2, .16, .14, dark(), .02)
# the window: paper on a lattice, a round of garden behind it
glow = mat('fff3d8', rough=.9, coat=0); glow.name = 'WINDOW'; W0, W1, H0, H1 = -1.12, 1.12, 1.12, 2.46
box(0, 1.985, (H0 + H1) / 2, W1 - W0, .02, H1 - H0, glow, 0); box(0, 1.95, H0 - .03, W1 - W0 + .16, .12, .07, dark(), .01); box(0, 1.95, H1 + .03, W1 - W0 + .16, .12, .07, dark(), .01); [box(x, 1.95, (H0 + H1) / 2, .055, .09, H1 - H0, dark(), .008) for x in (W0, 0, W1)]; [box(W0 + (W1 - W0) * i / 8, 1.955, (H0 + H1) / 2, .016, .035, H1 - H0, dark(), .003) for i in range(1, 8)]; [box(0, 1.955, H0 + (H1 - H0) * i / 5, W1 - W0, .035, .016, dark(), .003) for i in range(1, 5)]
# ---- brainstorm: a tatami platform with a low table under the window
with station('muse'):
    box(0, 1.12, .1, 2.7, 1.62, .2, dark('e0c0a0'), .012); [box(-.665 + i * 1.33, 1.12, .215, 1.30, 1.52, .05, straw, .012) for i in range(2)]; [box(x, 1.12, .222, .07, 1.525, .052, cloth('2a4a3e'), .01) for x in (-1.28, 0, 1.28)]
    tb = bounds(glb('decor/side_table.glb', (.28, 1.28, .24), 90, .95))[1].z; glb('decor/kettle.glb', (.40, 1.28, tb), 200, 1.1); [cyl(.16, 1.16 + .1 * i, tb + .032, .036, .06, mat('teal' if i else 'cream', rough=.3), .01) for i in range(2)]
    for x, y, c, r in ((-.42, .92, 'c8452c', 8), (.95, .86, '2c4b8c', -10)): box(x, y, .285, .52, .52, .1, cloth(c), .045, (0, 0, r), 6); ball(x, y, .335, .02, 'cream')
    glb('decor/lantern.glb', (1.05, 1.58, .24), 20, 1.0); group([o for o in (lambda w: (I.bulb(), [o for o in bpy.context.scene.objects if o not in w])[1])(set(bpy.context.scene.objects))], (-.62, 1.60, .46), (0, 0, 0), .16)
# ---- build: a desk, the old computer, a lamp
with station('build'):
    box(-2.62, 1.12, .70, 1.62, .74, .055, pine('ffd9a4'), .018); [box(-2.62 + s * .72, 1.12, .34, .09, .64, .68, pine('e8bb84'), .012) for s in (-1, 1)]; box(-2.18, 1.12, .52, .56, .62, .30, pine('f3c994'), .012); [box(-2.18, .80, .60 - i * .15, .50, .02, .125, pine('ffdfb0'), .01) for i in range(2)]; [ball(-2.18, .775, .60 - i * .15, .018, I.G()) for i in range(2)]
    was = set(bpy.context.scene.objects); I.computer(); pc = [o for o in bpy.context.scene.objects if o not in was]; group(pc, (-2.72, 1.10, 1.115), (0, 0, 10), .54)
    glb('decor/desklamp.glb', (-3.24, 1.22, .725), 235, .72); cyl(-2.08, .98, .775, .043, .095, mat('indigo', rough=.3), .012); ring(-2.03, .98, .775, .026, .008, mat('indigo', rough=.3), (90, 0, 0)); [box(-2.10, 1.28, .745 + i * .032, .26, .19, .028, mat(c, rough=.7), .006, (0, 0, 8 - i * 11)) for i, c in enumerate(('persimmon', 'cream', 'matcha'))]
    glb('decor/stool.glb', (-2.55, .28, 0), 0, 1.0, fit=.40)
# ---- board: cork above the desk
with station('board'):
    was = set(bpy.context.scene.objects); I.corkboard(); [box(0, 0, 0, .01, .01, .01, 'cork', 0) for _ in range(0)]; group([o for o in bpy.context.scene.objects if o not in was], (-2.72, 1.94, 2.02), (0, 0, 0), .78)
# ---- library: the game's bookcase
with station('library'):
    bc = bounds(glb('decor/bookcase.glb', (2.16, 1.72, 0), 0, 1.0, fit=2.05)); hi = bc[1].z; glb('decor/duck.glb', (1.72, 1.66, hi), -20, .9); glb('decor/bust.glb', (2.56, 1.68, hi), 15, .7); r = __import__('random').Random(5); C = ['persimmon', 'indigo', 'cream', 'matcha', 'honey', 'clay', 'navy', 'teal', 'paper', 'plum']; H = hi / 2.05; SH = [z * H for z in (.16, .44, .72, 1.00, 1.28, 1.64)]
    for k, z in enumerate(SH[:]):
        x, end = bc[0].x + .11, bc[1].x - .11
        while x < end - .05:
            if r.random() < .13: x += .10 + r.random() * .12; continue
            w = .028 + r.random() * .034; h = .15 + r.random() * .065; lean = r.random() < .08; box(x + w / 2 + (.02 if lean else 0), 1.63 + r.random() * .02, z + h / 2, w, .17, h, mat(r.choice(C), rough=.7, coat=.1), .005, (0, 14 if lean else 0, 0), 2); x += w + .003 + (.035 if lean else 0)
# ---- shop: a stall with its own little curtain
with station('shop'):
    x0, y0 = 3.20, .72; t = lambda *a: None
    o = [box(0, 0, .42, 1.0, .5, .84, pine('ffd9a4'), .02), box(0, -.02, .86, 1.12, .6, .06, dark('e0c0a0'), .015)] + [box(s * .52, .2, .95, .06, .06, 1.9, dark(), .01) for s in (-1, 1)] + [box(0, .2, 1.86, 1.24, .07, .07, dark(), .012), box(0, -.255, .44, .82, .02, .60, pine('f0c390'), .008)]
    o += [box(-.40 + i * .268, .185, 1.66, .252, .012, .34, cloth(c), .004, (0, 0, 0)) for i, c in enumerate(('c8452c', 'c8452c', 'c8452c', 'c8452c'))]; w = word('おみせ', 0, .172, 1.66, .15, .004, 'white', 'KaiseiDecol-Bold', .001); o.append(w)
    for f, at, s in ((I.bag, (-.30, -.02, 1.045), .20), (I.chest, (.26, .02, 1.0), .20)): was = set(bpy.context.scene.objects); f(); o += group([q for q in bpy.context.scene.objects if q not in was], at, (0, 0, -8), s)
    group(o, (x0, y0, 0), (0, 0, -38), 1)
# ---- create: a paper backdrop, a camera on legs, a soft light
with station('create'):
    box(0, 0, 0, .01, .01, .01, 'night', 0); o = [box(0, 0, .40, 1.02, .46, .045, pine('ffd9a4'), .014), box(0, .02, .14, .92, .40, .04, pine('f0c390'), .012)] + [box(a * .46, b * .18, .20, .055, .055, .40, dark(), .008) for a in (-1, 1) for b in (-1, 1)]
    was = set(bpy.context.scene.objects); I.rec(); o += group([q for q in bpy.context.scene.objects if q not in was], (-.10, .05, .422 + .365), (0, 0, 0), .45); was = set(bpy.context.scene.objects); I.clap(); o += group([q for q in bpy.context.scene.objects if q not in was], (.40, -.06, .545), (0, 0, -16), .15); was = set(bpy.context.scene.objects); I.film(); o += group([q for q in bpy.context.scene.objects if q not in was], (.12, .0, .21), (-78, 0, 12), .16); o.append(box(-.12, -.16, .432, .40, .11, .018, 'cream', .006)); group(o, (2.92, -.52, 0), (0, 0, -30), 1)
    was = set(bpy.context.scene.objects); I.cam(); k = [q for q in bpy.context.scene.objects if q not in was]; group(k, (0, 0, .98), (0, 0, 0), .17)
    for a in (90, 210, 330): k.append(tube([(0, 0, .86), (.27 * math.cos(math.radians(a)), .27 * math.sin(math.radians(a)), 0)], .013, 'night', smooth=False))
    k += [cyl(0, 0, .855, .032, .08, 'night', .01)]; group(k, (1.98, -.98, 0), (0, 0, 28), 1)
# ---- tools on the left wall
with station('tools'):
    o = [box(0, 0, 0, 1.12, .035, .82, pine('ffd9a4'), .01)] + [box(0, -.01, s * .42, 1.18, .05, .035, dark(), .008) for s in (-1, 1)] + [box(s * .575, -.01, 0, .035, .05, .86, dark(), .008) for s in (-1, 1)]; was = set(bpy.context.scene.objects); I.tools(); o += group([q for q in bpy.context.scene.objects if q not in was], (-.26, -.07, .02), (0, 0, 0), .26)
    was = set(bpy.context.scene.objects); I.scissors(); o += group([q for q in bpy.context.scene.objects if q not in was], (.30, -.05, .06), (0, 180, 0), .22); o += [box(.05 + i * .001, -.05, .05, .05, .02, .40, mat('honey'), .01)]; group(o, (-3.77, .30, 1.62), (0, 0, 90), 1)
# ---- living things and odds and ends
glb('decor/pachira.glb', (-3.30, -.55, .16), 30, .92); cyl(-3.30, -.55, .17, .16, .34, mat('persimmon', rough=.6), .03, top=.21); cyl(-3.30, -.55, .32, .228, .06, mat('clay', rough=.6), .02); glb('decor/basket.glb', (-1.72, .18, 0), 20, 1.1); [cyl(-1.77 + i * .07, .18 + .04 * (i % 2), .18, .022, .40, washi, .005, (8 * (i - 1.5), 10 * (i - 1.2), 0)) for i in range(4)]
for x, y, z, r in ((-1.62, .1, 2.55, .19), (1.38, .2, 2.46, .22)):                    # paper lanterns
    g = mat('ffcf8a', rough=.9, coat=0); g.name = 'LANTERN'; ball(x, y, z, r, g, (1, 1, .92)); [ring(x, y, z + r * .92 * t, r * math.sqrt(1 - t * t) + .001, .004, dark()) for t in (-.75, -.5, -.25, 0, .25, .5, .75)]; [cyl(x, y, z + s * r * .90, r * .42, .035, 'night', .006) for s in (-1, 1)]; tube([(x, y, z + r), (x, y, 5.2)], .006, 'night', smooth=False)
# ---- join everything, give it a second skin for the light
for o in list(bpy.context.scene.objects):
    if o.type not in ('MESH', 'CURVE', 'FONT'): continue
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
bpy.ops.object.select_all(action='DESELECT'); ms = [o for o in bpy.context.scene.objects if o.type == 'MESH']; [o.select_set(True) for o in ms]; bpy.context.view_layer.objects.active = ms[0]; bpy.ops.object.make_single_user(object=True, obdata=True); bpy.ops.object.parent_clear(type='CLEAR_KEEP_TRANSFORM'); bpy.ops.object.transform_apply(location=True, rotation=True, scale=True); bpy.ops.object.join(); room = bpy.context.object; room.name = 'room'
say('joined'); tr = sum(len(p.vertices) - 2 for p in room.data.polygons); print('triangles', tr, 'materials', len(room.data.materials))
if tr > 260000: d = room.modifiers.new('d', 'DECIMATE'); d.ratio = 260000 / tr; d.use_collapse_triangulate = True; bpy.ops.object.modifier_apply(modifier='d')
room.data.uv_layers.new(name='Light'); room.data.uv_layers.active = room.data.uv_layers['Light']; bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.uv.smart_project(angle_limit=1.15, island_margin=.0012, area_weight=.2, correct_aspect=True, scale_to_bounds=False); bpy.ops.object.mode_set(mode='OBJECT')
say('unwrapped'); im = bpy.data.images.new('light', N, N, float_buffer=True, alpha=False)
for m in room.data.materials:
    m.use_nodes = True; t = m.node_tree; n = t.nodes.new('ShaderNodeTexImage'); n.image = im; n.name = 'BAKE'; [setattr(x, 'select', False) for x in t.nodes]; n.select = True; t.nodes.active = n; p = next((x for x in t.nodes if x.type == 'BSDF_PRINCIPLED'), None)
    if p: p.inputs['Alpha'].default_value = 1 if not p.inputs['Alpha'].is_linked else p.inputs['Alpha'].default_value
def emis(name, c, e): 
    for m in room.data.materials:
        if m.name.startswith(name): p = next(x for x in m.node_tree.nodes if x.type == 'BSDF_PRINCIPLED'); p.inputs['Emission Color'].default_value = (*lin(hexof(c)), 1); p.inputs['Emission Strength'].default_value = e
def lights(night):
    [bpy.data.objects.remove(o) for o in list(bpy.context.scene.objects) if o.type == 'LIGHT']; b = S.world.node_tree.nodes['Background']
    if night: b.inputs[0].default_value = (.16, .20, .42, 1); b.inputs[1].default_value = .55; emis('WINDOW', '5a78b8', .8); emis('LANTERN', 'ffb45c', 9); [light('POINT', (x, y, z), (0, 0, 0), 58, c=(1, .68, .38)) for x, y, z in ((-1.62, .1, 2.22), (1.38, .2, 2.10))]; light('POINT', (-2.95, .98, 1.32), (0, 0, 0), 26, c=(1, .72, .42)); light('AREA', (0, -4.6, 3.2), (0, .6, .8), 78, 3.4, (1, .80, .62)); light('POINT', (.98, 1.42, .62), (0, 0, 0), 12, c=(1, .6, .28)); light('POINT', (2.6, -1.0, .95), (0, 0, 0), 3.5, c=(.62, .82, 1))
    else: b.inputs[0].default_value = (.86, .92, 1, 1); b.inputs[1].default_value = .62; emis('WINDOW', 'fff1d2', 5.2); emis('LANTERN', 'ffd9a0', 1.4); l = light('SUN', (-4, -6, 6), (0, .8, .4), 3.3, c=(1, .88, .70)); l.data.angle = .05; light('AREA', (.5, -4.8, 4.2), (0, .8, .8), 120, 3.6, (1, .95, .88)); light('AREA', (0, 1.72, 1.8), (0, -.6, .3), 26, 1.6, (1, .93, .80))
if LOOK: camera((0, -9.2, 2.75), (0, .2, 1.02), 43)
def denoise(a):
    """Bleeds the light past the seams, then takes the grain out with Open Image Denoise."""
    import cv2, oidn
    m = a.sum(2) > 0; k = np.ones((3, 3), np.uint8); f = a.astype(np.float32).copy()
    for _ in range(8): b = cv2.blur(np.where(m[..., None], f, 0), (3, 3)); w = cv2.blur(m.astype(np.float32), (3, 3)); f = np.where(m[..., None], f, b / np.maximum(w, 1e-4)[..., None]); m = cv2.dilate(m.astype(np.uint8), k) > 0
    f = np.ascontiguousarray(f, np.float32); out = np.zeros_like(f); d = oidn.NewDevice(); oidn.CommitDevice(d); t = oidn.NewFilter(d, 'RTLightmap'); oidn.SetSharedFilterImage(t, 'color', f, oidn.FORMAT_FLOAT3, f.shape[1], f.shape[0]); oidn.SetSharedFilterImage(t, 'output', out, oidn.FORMAT_FLOAT3, f.shape[1], f.shape[0]); oidn.CommitFilter(t); oidn.ExecuteFilter(t); e = oidn.GetDeviceError(d); print('oidn', e, out.mean(), f.mean()); oidn.ReleaseFilter(t); oidn.ReleaseDevice(d); return out if out.mean() > 0 else f
for name, night in (('day', False), ('night', True)):
    if arg('--only', name) != name: continue
    lights(night)
    if LOOK: S.cycles.samples = 24; shot(f'{LOOK}_{name}.png')
    if '--nobake' in sys.argv: continue
    S.cycles.samples = SPP; S.cycles.use_denoising = False; S.render.bake.use_pass_direct = S.render.bake.use_pass_indirect = True; S.render.bake.use_pass_color = False; S.render.bake.margin = 4; bpy.ops.object.select_all(action='DESELECT'); room.select_set(True); bpy.context.view_layer.objects.active = room; bpy.ops.object.bake(type='DIFFUSE', use_clear=True)
    a = np.empty(N * N * 4, np.float32); im.pixels.foreach_get(a); a = a.reshape(N, N, 4)[::-1, :, :3]; a = denoise(a); v = np.clip(a / 4, 0, 1); v = np.where(v <= .0031308, v * 12.92, 1.055 * np.maximum(v, 1e-9) ** (1 / 2.4) - .055); Image.fromarray((v * 255 + .5).astype(np.uint8)).save(os.path.join(OUT, f'light_{name}.webp'), quality=92, method=5); print('light', name, a.mean())
if '--noexport' not in sys.argv:
    [m.node_tree.nodes.remove(m.node_tree.nodes['BAKE']) for m in room.data.materials]; emis('WINDOW', 'fff1d2', 1); emis('LANTERN', 'ffb45c', 1); room.data.uv_layers.active = room.data.uv_layers['UVMap']; room.data.uv_layers['UVMap'].active_render = True
    for i in bpy.data.images:
        if i.size[0] > 1024 and i.name != 'light': i.scale(1024, max(1, 1024 * i.size[1] // i.size[0]))
    bpy.ops.object.select_all(action='DESELECT'); room.select_set(True); bpy.ops.export_scene.gltf(filepath=os.path.join(OUT, 'room.glb'), export_format='GLB', use_selection=True, export_attributes=True, export_image_format='WEBP', export_image_quality=86, export_animations=False, export_extras=False, export_yup=True); print('room.glb', os.path.getsize(os.path.join(OUT, 'room.glb')) >> 10, 'KB')
