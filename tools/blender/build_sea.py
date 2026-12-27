"""What lies behind the front door when Nagi rings: the bottom of the sea, on a good day. A panorama taken from where the doormat
would be. The water itself is mixed in afterwards by tools/make_sea.py, from the distance to everything.

    blender -b --factory-startup --python tools/blender/build_sea.py -- 3072 40   &&  python3 tools/make_sea.py
"""
import bpy, sys, os, math, random, time, numpy as np
from mathutils import Vector, Matrix, noise
ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))); A = sys.argv[sys.argv.index('--') + 1:]; WID, SPP = int(A[0]), int(A[1]); SRC = f'{ROOT}/assets_src/market'; OUT = f'{ROOT}/assets_src/diver/sea'; T0 = time.time(); R = random.Random(5)
bpy.ops.wm.read_factory_settings(use_empty=True); S = bpy.context.scene; COL = S.collection
def mat(name, col=(.5, .5, .5), ro=.8, tex=None, scale=1, tint=(1, 1, 1), emit=0, thin=0):
    m = bpy.data.materials.new(name); m.use_nodes = True; t = m.node_tree; b = t.nodes['Principled BSDF']; b.inputs['Roughness'].default_value = ro; b.inputs['Base Color'].default_value = (*col, 1)
    if tex:
        d = f'{SRC}/textures/{tex}' if os.path.isdir(f'{SRC}/textures/{tex}') else f'{SRC}/tex1k/{tex}'; c = t.nodes.new('ShaderNodeTexCoord'); mp = t.nodes.new('ShaderNodeMapping'); mp.inputs[3].default_value = (scale,) * 3; t.links.new(c.outputs['Object'], mp.inputs[0])
        def im(f, data): i = t.nodes.new('ShaderNodeTexImage'); i.image = bpy.data.images.load(f'{d}/{f}.jpg', check_existing=True); i.image.colorspace_settings.name = 'Non-Color' if data else 'sRGB'; i.projection = 'BOX'; i.projection_blend = .3; t.links.new(mp.outputs[0], i.inputs[0]); return i.outputs[0]
        mx = t.nodes.new('ShaderNodeMixRGB'); mx.blend_type = 'MULTIPLY'; mx.inputs[0].default_value = 1; mx.inputs[2].default_value = (*tint, 1); t.links.new(im('diff', False), mx.inputs[1]); t.links.new(mx.outputs[0], b.inputs['Base Color']); bp = t.nodes.new('ShaderNodeBump'); bp.inputs['Strength'].default_value = .6; bp.inputs['Distance'].default_value = .02 / scale; g = t.nodes.new('ShaderNodeRGBToBW'); t.links.new(im('diff', True), g.inputs[0]); t.links.new(g.outputs[0], bp.inputs['Height']); t.links.new(bp.outputs[0], b.inputs['Normal'])
    if emit: b.inputs['Emission Color'].default_value = (*col, 1); b.inputs['Emission Strength'].default_value = emit
    if thin: b.inputs['Subsurface Weight'].default_value = 0; tr = t.nodes.new('ShaderNodeBsdfTranslucent'); tr.inputs[0].default_value = (*[min(1, c * 1.8) for c in col], 1); mi = t.nodes.new('ShaderNodeMixShader'); mi.inputs[0].default_value = thin; t.links.new(b.outputs[0], mi.inputs[1]); t.links.new(tr.outputs[0], mi.inputs[2]); t.links.new(mi.outputs[0], t.nodes['Material Output'].inputs[0])
    return m
def obj(name, v, f, m, smooth=True):
    me = bpy.data.meshes.new(name); me.from_pydata([tuple(p) for p in v], [], f); me.materials.append(m); o = bpy.data.objects.new(name, me); COL.objects.link(o)
    if smooth: me.polygons.foreach_set('use_smooth', [True] * len(me.polygons))
    return o
# ---------------------------------------------------------------- the bottom
def high(x, y): d = math.hypot(x, y); q = noise.noise((x * .16, y * .16, 3)) * .55 + noise.noise((x * .45, y * .45, 9)) * .16; far = min(1, max(0, (d - 3) / 9)); bank = max(0, d - 8) ** 1.35 * .06; w = x + .8 * noise.noise((x * .5, y * .5, 1)) + .5 * y * .25; return q * far + bank + .018 * abs(math.sin(w * 11 + 1.2 * noise.noise((x * 1.7, y * 1.7, 5)))) * (.35 + .65 * min(1, d / 2.5))
n = 420; rr = [(i / n) ** 2.1 * 44 for i in range(n + 1)]; m = 360; v = [(0, 0, high(0, 0))]; f = []
for i in range(1, n + 1):
    for j in range(m): a = j / m * 2 * math.pi; x, y = rr[i] * math.cos(a), rr[i] * math.sin(a); v.append((x, y, high(x, y)))
for j in range(m): f.append((0, 1 + j, 1 + (j + 1) % m))
for i in range(1, n):
    for j in range(m): a, b = 1 + (i - 1) * m + j, 1 + (i - 1) * m + (j + 1) % m; f.append((a, a + m, b + m, b))
obj('Sand', v, f, mat('sand', ro=.9, tex='coast_sand_01', scale=.55, tint=(1.15, 1.02, .82)))
# ---------------------------------------------------------------- stones
stones = []
for k in ('boulder_01', 'coast_rocks_05', 'rock_07'):
    was = set(bpy.data.objects); bpy.ops.import_scene.gltf(filepath=f'{SRC}/models/{k}/{k}.gltf'); new = [o for o in bpy.data.objects if o not in was and o.type == 'MESH']; o = max(new, key=lambda q: len(q.data.vertices)); o.data.transform(o.matrix_world); o.parent = None; o.matrix_world = Matrix(); c = np.array([p.co for p in o.data.vertices]); lo, hi = c.min(0), c.max(0); o.data.transform(Matrix.Scale(1 / max(hi - lo), 4) @ Matrix.Translation(-Vector(((lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2, lo[2])))); [bpy.data.objects.remove(q) for q in new if q is not o]; o.hide_render = True; stones.append(o)
def stone(x, y, s, k=None): o = bpy.data.objects.new('stone', stones[R.randrange(3) if k is None else k].data); o.scale = (s * R.uniform(.85, 1.2), s, s * R.uniform(.8, 1.15)); o.rotation_euler = (R.uniform(-.15, .15), R.uniform(-.15, .15), R.uniform(0, 6.3)); o.location = (x, y, high(x, y) - .16 * s); COL.objects.link(o)
for x, y, s in ((-3.4, 4.2, 1.9), (-4.9, 6.1, 3.0), (-2.6, 7.6, 1.2), (3.9, 5.0, 2.2), (5.6, 7.8, 3.6), (1.75, 2.9, .5), (-1.55, 2.7, .42), (4.4, 2.2, 1.3), (-5.2, 1.6, 1.9), (1.2, 10.5, 1.6), (-8, 11, 5), (9, 12, 5.5), (-1.4, 15, 3.2), (7, 2, 3)): stone(x, y, s)
for _ in range(90): a, d = R.uniform(-1.4, 1.4), R.uniform(2.0, 13); stone(math.sin(a) * d, math.cos(a) * d, R.uniform(.05, .22))
# ---------------------------------------------------------------- a gate that was on land once
W_ = mat('wood', ro=.85, tex='weathered_planks', scale=.8, tint=(1.05, .42, .30)); W2 = mat('wood2', ro=.9, tex='dark_wooden_planks', scale=.8, tint=(.75, .72, .66)); gate = bpy.data.objects.new('Gate', None); COL.objects.link(gate)
def pole(a, b, r0, r1, m, seg=24, rings=14):
    a, b = Vector(a), Vector(b); d = (b - a).normalized(); u = d.orthogonal().normalized(); w = d.cross(u); v = []; f = []
    for i in range(rings + 1):
        t = i / rings; r = r0 + (r1 - r0) * t
        for j in range(seg): q = j / seg * 2 * math.pi; k = 1 + .05 * noise.noise((math.cos(q) * 1.4, math.sin(q) * 1.4, t * 5 + r0 * 40)); v.append(a.lerp(b, t) + (u * math.cos(q) + w * math.sin(q)) * r * k)
    for i in range(rings):
        for j in range(seg): f.append((i * seg + j, i * seg + (j + 1) % seg, (i + 1) * seg + (j + 1) % seg, (i + 1) * seg + j))
    f.append(tuple(range(seg))[::-1]); f.append(tuple(range(rings * seg, rings * seg + seg))); o = obj('p', v, f, m); o.parent = gate; return o
def beam(x0, x1, z, h, d, curve, m, flare=0):
    v, f, k = [], [], 24
    for i in range(k + 1): t = i / k * 2 - 1; x = (x0 + x1) / 2 + (x1 - x0) / 2 * t; c = curve * abs(t) ** 2.6; hh = h * (1 + flare * abs(t) ** 3); v += [(x, -d, z + c), (x, d, z + c), (x, d, z + c + hh), (x, -d, z + c + hh)]
    for i in range(k):
        for j in range(4): f.append((i * 4 + j, (i + 1) * 4 + j, (i + 1) * 4 + (j + 1) % 4, i * 4 + (j + 1) % 4))
    f += [(0, 1, 2, 3), (k * 4 + 3, k * 4 + 2, k * 4 + 1, k * 4)]; o = obj('b', v, f, m, False); o.parent = gate; b = o.modifiers.new('b', 'BEVEL'); b.width = .02; b.segments = 2
for s in (-1, 1): pole((s * 1.55, 0, -.6), (s * 1.42, 0, 3.35), .165, .135, W_); pole((s * 1.55, 0, -.1), (s * 1.545, 0, .22), .24, .20, W2)
beam(-2.05, 2.05, 2.62, .24, .075, 0, W_); beam(-2.35, 2.35, 3.30, .20, .13, .10, W_); beam(-2.60, 2.60, 3.50, .14, .20, .16, W2, .3); beam(-.13, .13, 2.86, .46, .06, 0, W2)
gate.location = (-.35, 6.4, high(-.35, 6.4) - .15); gate.rotation_euler = (.03, -.055, .22)
# rope with paper on it: the paper is long gone, weed took its place
# ---------------------------------------------------------------- his street: old octopus pots, with somebody home
clay = mat('clay', ro=.75, tex='clay_plaster', scale=1.4, tint=(.62, .30, .19)); hot = mat('hot', (1., .55, .20), emit=7)
def pot(x, y, s, yaw, lie, lit):
    prof = [(.02, 0), (.16, .0), (.24, .10), (.285, .28), (.27, .46), (.20, .60), (.155, .66), (.165, .72), (.185, .74), (.175, .75), (.145, .72), (.135, .66), (.18, .58), (.245, .45), (.26, .28), (.215, .11), (.02, .03)]; k = 40; v = []; f = []
    for i, (r, z) in enumerate(prof):
        for j in range(k): q = j / k * 2 * math.pi; e = 1 + .025 * noise.noise((math.cos(q), math.sin(q), z * 3 + x)); v.append((r * math.cos(q) * e, r * math.sin(q) * e, z))
    for i in range(len(prof) - 1):
        for j in range(k): f.append((i * k + j, i * k + (j + 1) % k, (i + 1) * k + (j + 1) % k, (i + 1) * k + j))
    o = obj('pot', v, f, clay); M = Matrix.Translation((x, y, high(x, y) + (.22 * s if lie else -.03))) @ Matrix.Rotation(yaw, 4, 'Z') @ Matrix.Rotation(1.42 if lie else R.uniform(-.1, .1), 4, 'X') @ Matrix.Scale(s, 4); o.matrix_world = M
    if lit: l = bpy.data.lights.new('l', 'POINT'); l.energy = 26 * s; l.color = (1, .58, .26); l.shadow_soft_size = .05; q = bpy.data.objects.new('l', l); q.location = M @ Vector((0, 0, .34)); COL.objects.link(q); l2 = l.copy(); l2.energy = 5 * s; q = bpy.data.objects.new('l', l2); q.location = M @ Vector((0, 0, .95)); COL.objects.link(q)
for x, y, s, yaw, lie, lit in ((.62, 3.35, 1.0, .25, 1, 1), (1.22, 3.75, .85, -.35, 1, 1), (.95, 4.15, .95, .1, 1, 0), (-.95, 3.9, .95, .75, 1, 1), (.22, 4.6, .75, 0, 0, 0), (1.9, 4.9, 1.1, -.5, 1, 1), (-1.75, 4.7, .9, .3, 0, 0), (.55, 8.2, 1.1, .2, 1, 1), (-.75, 9.4, 1.1, .3, 1, 1), (2.5, 7.6, 1.1, -.3, 1, 1)): pot(x, y, s, yaw, lie, lit)
# ---------------------------------------------------------------- weed
weeds = [mat('weed%d' % i, c, .55, thin=.45) for i, c in enumerate(((.10, .115, .022), (.13, .085, .020), (.055, .10, .035)))]
def weed(x, y, h, w, k):
    for q in range(k):
        a = R.uniform(0, 6.3); bx, by = x + R.gauss(0, .16), y + R.gauss(0, .16); hh = h * R.uniform(.6, 1.1); n_ = 26; ph = R.uniform(0, 6); v = []; f = []; lean = R.uniform(.12, .3)
        for i in range(n_ + 1):
            t = i / n_; z = t * hh; px = bx + lean * t * t * hh * .8 + .10 * math.sin(t * 7 + ph) * t; py = by + .12 * math.cos(t * 5.5 + ph) * t; tw = a + t * 2.4 + .5 * math.sin(t * 9 + ph); ww = w * (.35 + 1.0 * math.sin(math.pi * min(1, t * .93 + .07)) ** .6) * (1 - .8 * t ** 6); c, s = math.cos(tw) * ww, math.sin(tw) * ww; ruf = .25 * math.sin(t * 60 + ph); v += [(px - c, py - s, z), (px + s * ruf * .4, py - c * ruf * .4, z), (px + c, py + s, z)]
        for i in range(n_): b = i * 3; f += [(b, b + 1, b + 4, b + 3), (b + 1, b + 2, b + 5, b + 4)]
        o = obj('weed', v, f, weeds[R.randrange(3)]); o.location.z = high(x, y) - .05
for x, y, h, k in ((-1.95, 4.3, 2.6, 10), (-2.6, 3.0, 2.0, 7), (2.35, 4.4, 2.9, 11), (-1.3, 7.4, 3.0, 8), (1.5, 6.9, 2.4, 7), (3.2, 5.6, 3.4, 10), (3.9, 3.8, 2.4, 8), (-2.2, 8.9, 3.8, 9), (4.8, 6.6, 4.6, 10), (-5.0, 4.8, 4.2, 10), (1.9, 9.6, 2.2, 6), (-4.4, 8.4, 5, 10), (6.4, 5.2, 4.4, 9), (-6.6, 7, 5, 9), (2.6, 12, 4.5, 8), (-3.4, 12, 5, 9)): weed(x, y, h, .034, k)
for _ in range(60): a, d = R.uniform(-1.3, 1.3), R.uniform(2.2, 9); weed(math.sin(a) * d, math.cos(a) * d, R.uniform(.12, .42), .011, 5)
# ---------------------------------------------------------------- neighbours
scale_ = mat('fish', (.42, .47, .50), .3); v, f = [], []
prof = [(0, .012), (.08, .055), (.22, .10), (.42, .115), (.62, .085), (.80, .035), (.86, .022)]; k = 10
for t, r in prof:
    for j in range(k): q = j / k * 2 * math.pi; v.append((t - .45, .42 * r * math.cos(q), r * math.sin(q)))
for i in range(len(prof) - 1):
    for j in range(k): f.append((i * k + j, i * k + (j + 1) % k, (i + 1) * k + (j + 1) % k, (i + 1) * k + j))
b = len(v); v += [(.38, 0, 0), (.58, .012, .12), (.52, 0, 0), (.58, .012, -.12), (-.02, 0, .10), (.10, 0, .17), (.22, 0, .085)]; f += [(b, b + 1, b + 2), (b, b + 2, b + 3), (b + 4, b + 5, b + 6)]
fish = obj('fish', v, f, scale_); fish.hide_render = True
for i in range(210):
    t = R.random(); a = -.75 + t * 1.2 + R.gauss(0, .05); d = 5.4 + 3.0 * t + R.gauss(0, .55); o = bpy.data.objects.new('fish', fish.data); s = R.uniform(.15, .25); o.scale = (s,) * 3; o.location = (math.sin(a) * d, math.cos(a) * d, 2.75 + 1.0 * math.sin(t * 5.0) + R.gauss(0, .34)); o.rotation_euler = (0, R.gauss(0, .12) - .3 * math.cos(t * 5), math.pi - a + R.gauss(0, .2)); COL.objects.link(o)
# ---------------------------------------------------------------- light from up there, cut into nets by the waves
L = bpy.data.lights.new('sun', 'SUN'); L.energy = 6.5; L.angle = .008; L.color = (.92, 1, .95); o = bpy.data.objects.new('sun', L); o.rotation_euler = (-.34, .30, 0); COL.objects.link(o)
g = mat('net'); t = g.node_tree; t.nodes.clear(); out = t.nodes.new('ShaderNodeOutputMaterial'); tr = t.nodes.new('ShaderNodeBsdfTransparent'); c = t.nodes.new('ShaderNodeTexCoord'); wob = t.nodes.new('ShaderNodeTexNoise'); wob.inputs['Scale'].default_value = .9; ad = t.nodes.new('ShaderNodeMixRGB'); ad.inputs[0].default_value = .16; t.links.new(c.outputs['Object'], wob.inputs[0]); t.links.new(c.outputs['Object'], ad.inputs[1]); t.links.new(wob.outputs[1], ad.inputs[2]); vals = []
for s in (1.7, 2.9): vo = t.nodes.new('ShaderNodeTexVoronoi'); vo.feature = 'DISTANCE_TO_EDGE'; vo.inputs['Scale'].default_value = s; t.links.new(ad.outputs[0], vo.inputs[0]); r_ = t.nodes.new('ShaderNodeMapRange'); r_.inputs[1].default_value = 0; r_.inputs[2].default_value = .17; r_.inputs[3].default_value = 1.; r_.inputs[4].default_value = .20; t.links.new(vo.outputs[0], r_.inputs[0]); vals.append(r_.outputs[0])
mu = t.nodes.new('ShaderNodeMath'); mu.operation = 'ADD'; t.links.new(vals[0], mu.inputs[0]); t.links.new(vals[1], mu.inputs[1]); hf = t.nodes.new('ShaderNodeMath'); hf.operation = 'MULTIPLY'; hf.inputs[1].default_value = .55; t.links.new(mu.outputs[0], hf.inputs[0]); t.links.new(hf.outputs[0], tr.inputs[0]); t.links.new(tr.outputs[0], out.inputs[0]); net = obj('net', [(-40, -40, 9), (40, -40, 9), (40, 40, 9), (-40, 40, 9)], [(0, 1, 2, 3)], g, False); net.visible_camera = False; net.visible_diffuse = False; net.visible_glossy = False
W = bpy.data.worlds.new('w'); S.world = W; W.use_nodes = True; W.node_tree.nodes['Background'].inputs[0].default_value = (.16, .52, .55, 1); W.node_tree.nodes['Background'].inputs[1].default_value = .75
# ---------------------------------------------------------------- the picture
C = bpy.data.cameras.new('c'); C.type = 'PANO'; C.panorama_type = 'EQUIRECTANGULAR'; o = bpy.data.objects.new('c', C); o.location = (0, 0, 1.72 + high(0, 0)); o.rotation_euler = (math.pi / 2, 0, 0); COL.objects.link(o); S.camera = o; C.clip_end = 200
S.render.engine = 'CYCLES'; S.cycles.samples = SPP; S.cycles.use_denoising = True; S.cycles.max_bounces = 4; S.cycles.transparent_max_bounces = 6; S.render.resolution_x = WID; S.render.resolution_y = WID // 2; S.render.use_border = True; S.render.border_min_x, S.render.border_max_x = .5 - 80 / 360, .5 + 80 / 360; S.render.border_min_y, S.render.border_max_y = .06, .97; S.view_settings.view_transform = 'Raw'
S.view_layers[0].use_pass_z = True; S.render.image_settings.media_type = 'MULTI_LAYER_IMAGE'; S.render.image_settings.file_format = 'OPEN_EXR_MULTILAYER'; S.render.image_settings.color_depth = '16'; S.render.filepath = OUT; print('BUILT', round(time.time() - T0), flush=True); bpy.ops.render.render(write_still=True); 
import OpenImageIO as oiio
i = oiio.ImageInput.open(OUT + '.exr'); C_ = {}; k = 0
while i.seek_subimage(k, 0):
    sp = i.spec(); q = i.read_image('float'); [C_.setdefault((sp.getattribute('name') or '') + '/' + e, q[..., j]) for j, e in enumerate(sp.channelnames)]; k += 1
i.close(); os.remove(OUT + '.exr'); ch = lambda *e: next(v for n, v in C_.items() if any(n.endswith(x) for x in e))
np.savez(OUT + '.npz', c=np.stack([ch('Combined.' + x, x) for x in 'RGB'], -1).astype(np.float32), z=ch('Depth.Z', 'Depth.V', 'Z', 'V').astype(np.float32)); print('SEA', round(time.time() - T0), list(C_), q.shape)
