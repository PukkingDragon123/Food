"""What lies behind the front door when Anubis knocks: his street, at night. Three pyramids, a good deal of sand, and a light he left on.
Only the ground is rendered here (with holes where the sky is); tools/make_desert.py hangs the real stars behind it.

    blender -b --factory-startup --python tools/blender/build_desert.py -- 4096 24   &&  python3 tools/make_desert.py
"""
import bpy, sys, os, math, random, time, numpy as np
from mathutils import Vector, Matrix, noise
ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))); A = sys.argv[sys.argv.index('--') + 1:]; WID, SPP = int(A[0]), int(A[1]); DL = f'{ROOT}/assets_src/anubis/dl'; OUT = f'{ROOT}/assets_src/anubis/desert'; T0 = time.time(); R = random.Random(11)
bpy.ops.wm.read_factory_settings(use_empty=True); S = bpy.context.scene; COL = S.collection; f32 = np.float32
def mesh(name, v, f, m, smooth=True):
    me = bpy.data.meshes.new(name); v = np.asarray(v, f32); f = np.asarray(f, np.int32); me.vertices.add(len(v)); me.vertices.foreach_set('co', v.ravel()); me.loops.add(f.size); me.loops.foreach_set('vertex_index', f.ravel()); me.polygons.add(len(f)); me.polygons.foreach_set('loop_start', np.arange(len(f)) * f.shape[1]); me.polygons.foreach_set('use_smooth', np.full(len(f), smooth)); me.update(); me.validate(); me.materials.append(m); o = bpy.data.objects.new(name, me); COL.objects.link(o); return o
def mat(name, tex, scale, tint, ro=.95, bump=.6, dist=.01, extra=None):
    m = bpy.data.materials.new(name); m.use_nodes = True; t = m.node_tree; b = t.nodes['Principled BSDF']; b.inputs['Roughness'].default_value = ro; b.inputs['Specular IOR Level'].default_value = .15; c = t.nodes.new('ShaderNodeTexCoord'); mp = t.nodes.new('ShaderNodeMapping'); mp.inputs[3].default_value = (scale,) * 3; t.links.new(c.outputs['Object'], mp.inputs[0])
    def im(f, data): i = t.nodes.new('ShaderNodeTexImage'); i.image = bpy.data.images.load(f'{DL}/textures/{tex}/{f}.jpg', check_existing=True); i.image.colorspace_settings.name = 'Non-Color' if data else 'sRGB'; i.projection = 'BOX'; i.projection_blend = .3; t.links.new(mp.outputs[0], i.inputs[0]); return i.outputs[0]
    bw = t.nodes.new('ShaderNodeRGBToBW'); t.links.new(im('diff', False), bw.inputs[0]); rg = t.nodes.new('ShaderNodeMapRange'); rg.inputs[1].default_value, rg.inputs[2].default_value, rg.inputs[3].default_value, rg.inputs[4].default_value = .1, .6, .55, 1.25; t.links.new(bw.outputs[0], rg.inputs[0]); mx = t.nodes.new('ShaderNodeVectorMath'); mx.operation = 'SCALE'; mx.inputs[0].default_value = tint; t.links.new(rg.outputs[0], mx.inputs['Scale']); t.links.new(mx.outputs[0], b.inputs['Base Color'])
    bp = t.nodes.new('ShaderNodeBump'); bp.inputs['Strength'].default_value = bump; bp.inputs['Distance'].default_value = dist; t.links.new(bw.outputs[0], bp.inputs['Height']); t.links.new(bp.outputs[0], b.inputs['Normal']); return m, t, b, bp, c
# ---------------------------------------------------------------- sand: dunes, and the wind's handwriting on them
def wav(x, y, s, n=6, seed=0):
    g = np.random.default_rng(seed); o = 0.
    for k in range(n): d = g.normal(size=2); d *= 1.8 ** k / np.linalg.norm(d); o = o + np.sin((x * d[0] + y * d[1]) * s + g.random() * 6.28 + 1.4 * np.sin((x * d[1] - y * d[0]) * s * .6 + g.random() * 6.28)) / 1.9 ** k
    return o / 1.9
def crest(t): t = t % 1.; return np.where(t < .68, t / .68, (1 - t) / .32)        # slow up, quick down
STEPS = [(.10 * ((-1) ** i) + .30 * math.sin(.16 * i) * min(1, i / 9), 1.0 + .62 * i, .22 * math.cos(.16 * i) * .5) for i in range(40)]                                                          # he came this way
def high(x, y):
    x, y = np.asarray(x, float), np.asarray(y, float); d = np.hypot(x, y); far = np.clip((d - 3.5) / 16, 0, 1) ** 1.5; big = 2.4 * crest((x * .55 + y * .83 + 9 * wav(x, y, .02, 4, 2)) / 46 + .30) ** 1.7 + 1.1 * crest((x * .9 - y * .30 + 5 * wav(x, y, .04, 4, 5)) / 27 + .1) ** 1.6; side = np.clip((np.abs(x + .05 * y) - 2.5) / 9, 0, 1) ** 1.3 * np.exp(-((y - 20) / 26) ** 2); z = far * (big - 1.25) + side * (1.5 * crest((y * .80 + x * .35 + 3.5 * wav(x, y, .10, 4, 12)) / 13 + .1) ** 1.5 + .25) + .05 * wav(x, y, .55, 4, 8) * np.clip(d / 3, .3, 1)
    flow = x * .42 + y * .91 + .30 * wav(x, y, .8, 4, 1) + .10 * wav(x, y, 2.6, 3, 4); rip = crest(flow / .135) ** 1.3 * .0165 * (.45 + .55 * np.clip(wav(x, y, .5, 3, 6) + .6, 0, 1)) * np.exp(-d / 26); foot = 0.
    for fx, fy, a in STEPS:
        k = (np.abs(x - fx) < .5) & (np.abs(y - fy) < .6)
        if not np.any(k): continue
        u, w = (x - fx), (y - fy) * 1.0; u, w = u * math.cos(a) - w * math.sin(a), u * math.sin(a) + w * math.cos(a); e = np.sqrt((u / (.050 - .012 * np.clip(w / .12, -1, 1))) ** 2 + (w / .135) ** 2); foot = foot - .021 * np.clip(1.15 - e, 0, 1) ** .6 * (e < 1.15) + .013 * np.exp(-((e - 1.35) / .28) ** 2); rip = rip * np.clip((e - 1.0) / .8, .12, 1)
    return z + rip + foot
n, m = 900, 1300; rr = np.r_[0.02, np.cumsum(np.geomspace(.0055, 1.9, n))]; rr = rr * 210 / rr[-1]; th = np.linspace(-1.62, 1.62, m); X, Y = np.outer(rr, np.sin(th)), np.outer(rr, np.cos(th)); Z = high(X, Y); i, j = np.meshgrid(np.arange(len(rr) - 1), np.arange(m - 1), indexing='ij'); a = (i * m + j).ravel(); sand, t, b, bp, c = mat('sand', 'sand_01', .9, (.52, .345, .195), bump=.5, dist=.004)
mesh('Sand', np.stack([X, Y, Z], 2).reshape(-1, 3), np.stack([a, a + 1, a + m + 1, a + m], 1), sand); print('SAND', round(time.time() - T0), flush=True)
# ---------------------------------------------------------------- three of them, like the belt
rock, t, b, bp, c = mat('rock', 'sandstone_cracks', .22, (.47, .345, .215), bump=.9, dist=.08); g = np.random.default_rng(5)
def pyramid(x, y, h, yaw, rows, cap=0., wear=1.):
    half = h / math.tan(math.radians(52)); V, F = [], []; step = h / rows; seg = 150; jag = [g.normal(size=seg * 4) for _ in range(6)]
    for r in range(rows):
        k = r / rows; z0, z1 = r * step, (r + 1) * step; w0 = half * (1 - k); smooth = k > 1 - cap; rng = g.random(seg * 4); miss = (g.random(seg * 4) < .10 * wear * (not smooth)) * g.random(seg * 4) * step * .9
        for z in (z0, z1):
            w = w0 - (half * step / h * (1 if z == z1 and smooth else 0)); e = np.linspace(-1, 1, seg, endpoint=False); P = np.concatenate([np.stack([e * w, -w + 0 * e], 1), np.stack([w + 0 * e, e * w], 1), np.stack([-e * w, w + 0 * e], 1), np.stack([-w + 0 * e, -e * w], 1)]); nrm = np.repeat(np.array([(0, -1), (1, 0), (0, 1), (-1, 0)], float), seg, 0); corner = np.clip(1 - np.abs(np.tile(e, 4)), 0, 1); off = step * (.16 * (rng - .5) * (0 if smooth else 1) - miss / step - .35 * wear * (corner < .03) * g.random(seg * 4)) + .012 * h * wear * np.sin(np.tile(e, 4) * 5 + k * 9 + np.repeat(np.arange(4), seg)) * .25; P = P + nrm * off[:, None]; V.append(np.column_stack([P, np.full(len(P), z)]))
    V = np.concatenate(V); N = seg * 4
    for r in range(rows * 2 - 1): a = r * N + np.arange(N); b_ = r * N + (np.arange(N) + 1) % N; F.append(np.stack([a, b_, b_ + N, a + N], 1))
    top = len(V); o = mesh('Pyramid', np.concatenate([V, [(0, 0, h)]]), np.concatenate(F), rock, False); o.location = (x, y, float(high(x, y)) - h * .03); o.rotation_euler = (0, 0, yaw); return o
pyramid(-15.5, 78, 17.0, .42, 84, .0, 1.2); pyramid(13.5, 104, 17.5, .42, 88, .24, 1.0); pyramid(37, 122, 10.0, .42, 48, .0, 1.3); [pyramid(x, y, h, .42, 14, 0, 2.5) for x, y, h in ((30, 92, 2.6), (35.5, 90, 2.4))]
# stones that fell off, here and there
def stone(x, y, s): v = np.array([(a_, b_, c_) for a_ in (-1, 1) for b_ in (-1, 1) for c_ in (-1, 1)], float) * s * np.array([.62, .5, .4]) * g.uniform(.8, 1.2, 3); o = mesh('Stone', v, [(0, 1, 3, 2), (4, 6, 7, 5), (0, 4, 5, 1), (2, 3, 7, 6), (0, 2, 6, 4), (1, 5, 7, 3)], rock, False); q = o.modifiers.new('b', 'BEVEL'); q.width = .09 * s; q.segments = 3; q = o.modifiers.new('s', 'SUBSURF'); q.levels = q.render_levels = 3; q.subdivision_type = 'SIMPLE'; tx = bpy.data.textures.new('n', 'CLOUDS'); tx.noise_scale = .35 * s; d = o.modifiers.new('d', 'DISPLACE'); d.texture = tx; d.strength = .10 * s; d.texture_coords = 'GLOBAL'; o.location = (x, y, float(high(x, y)) + .16 * s); o.rotation_euler = (g.normal() * .16, g.normal() * .16, g.random() * 6.3)
for x, y, s in ((-2.9, 6.2, .75), (-3.6, 7.0, .50), (3.3, 9.0, .85), (4.3, 9.6, .42), (-6.5, 15, 1.1), (7.5, 19, 1.2), (-11, 30, 1.6), (12, 38, 1.5), (-1.9, 24, .7)): stone(x, y, s)
# ---------------------------------------------------------------- two lamps by the way in, and one that he forgot
clay, t, b, bp, c = mat('clay', 'sandstone_cracks', 3., (.42, .20, .10), bump=.4, dist=.004)
def glow(name, col, e): q = bpy.data.materials.new(name); q.use_nodes = True; b = q.node_tree.nodes['Principled BSDF']; b.inputs['Base Color'].default_value = (0, 0, 0, 1); b.inputs['Emission Color'].default_value = (*col, 1); b.inputs['Emission Strength'].default_value = e; return q
hot = glow('hot', (1., .50, .15), 20); win = glow('win', (1., .52, .17), 9.)
def lamp(x, y, s=1.):
    z = float(high(x, y)); prof = [(.005, .0), (.055, .0), (.060, .012), (.045, .03), (.085, .065), (.100, .095), (.096, .118), (.088, .112), (.080, .085), (.03, .05), (.004, .045)]; a = np.arange(48) / 48 * 2 * math.pi; V = np.concatenate([np.stack([r * np.cos(a), r * np.sin(a) - .035 * (q_ > .06) * np.maximum(0, -np.sin(a)) ** 8, np.full(48, q_)], 1) for r, q_ in prof]) * s; F = [(i * 48 + j, i * 48 + (j + 1) % 48, (i + 1) * 48 + (j + 1) % 48, (i + 1) * 48 + j) for i in range(len(prof) - 1) for j in range(48)]; o = mesh('Lamp', V, F, clay); o.location = (x, y, z - .012)
    fl = [(.001, 0), (.010, .012), (.0125, .026), (.009, .046), (.0035, .066), (.0005, .080)]; V = np.concatenate([np.stack([r * np.cos(a) + .006 * (q_ / .08) ** 2, r * np.sin(a), np.full(48, q_)], 1) for r, q_ in fl]) * s; F = [(i * 48 + j, i * 48 + (j + 1) % 48, (i + 1) * 48 + (j + 1) % 48, (i + 1) * 48 + j) for i in range(len(fl) - 1) for j in range(48)]; o = mesh('Flame', V, F, hot); o.location = (x, y - .095 * s, z + .088 * s); l = bpy.data.lights.new('l', 'POINT'); l.energy = 2.6 * s; l.color = (1, .50, .17); l.shadow_soft_size = .012; q = bpy.data.objects.new('l', l); q.location = (x, y - .10 * s, z + .17 * s); COL.objects.link(q)
for x, y, s in ((-.62, 2.55, 1.), (.86, 2.75, 1.), (-.72, 5.0, 1.), (1.02, 5.3, 1.), (-.60, 8.2, 1.1), (1.25, 8.6, 1.1)): lamp(x, y, s)
# the door of the first pyramid stands open, and somebody is paying for that
w = math.radians(52); c_, s_ = math.cos(.42), math.sin(.42); half = 17 / math.tan(w); zf = 2.2
def onface(u, zz, out_): k = half * (1 - zz / 17.0) + out_; lx, ly = u, -k; return (-15.5 + lx * c_ - ly * s_, 78 + lx * s_ + ly * c_, float(high(-15.5, 78)) - .5 + zz)
mesh('Open', [onface(-.55, zf, .12), onface(.55, zf, .12), onface(.45, zf + 1.7, .25), onface(-.45, zf + 1.7, .25)], [(0, 1, 2, 3)], win, False); l = bpy.data.lights.new('l', 'AREA'); l.energy = 520; l.color = (1, .50, .18); l.size = 1.4; q = bpy.data.objects.new('l', l); q.location = onface(0, zf + .9, 1.3); q.rotation_euler = (math.radians(68), 0, .42); COL.objects.link(q)
# ---------------------------------------------------------------- a moon behind the house, and the sky
L = bpy.data.lights.new('moon', 'SUN'); L.energy = 2.5; L.angle = .012; L.color = (.44, .63, 1.); o = bpy.data.objects.new('moon', L); o.rotation_euler = (math.radians(74), 0, math.radians(98)); COL.objects.link(o)
W = bpy.data.worlds.new('w'); S.world = W; W.use_nodes = True; W.node_tree.nodes['Background'].inputs[0].default_value = (.10, .17, .36, 1); W.node_tree.nodes['Background'].inputs[1].default_value = .26
C = bpy.data.cameras.new('c'); C.type = 'PANO'; C.panorama_type = 'EQUIRECTANGULAR'; o = bpy.data.objects.new('c', C); o.location = (0, 0, 1.72 + float(high(0, 0))); o.rotation_euler = (math.pi / 2, 0, 0); COL.objects.link(o); S.camera = o; C.clip_end = 400; S.render.film_transparent = True
S.render.engine = 'CYCLES'; S.cycles.samples = SPP; S.cycles.use_denoising = True; S.cycles.max_bounces = 3; S.render.resolution_x = WID; S.render.resolution_y = WID // 2; S.render.use_border = True; S.render.border_min_x, S.render.border_max_x = .5 - 80 / 360, .5 + 80 / 360; S.render.border_min_y, S.render.border_max_y = .06, .97; S.view_settings.view_transform = 'Raw'; S.view_layers[0].use_pass_z = True; S.render.image_settings.media_type = 'MULTI_LAYER_IMAGE'; S.render.image_settings.file_format = 'OPEN_EXR_MULTILAYER'; S.render.image_settings.color_depth = '16'; S.render.filepath = OUT; print('BUILT', round(time.time() - T0), flush=True); bpy.ops.render.render(write_still=True)
import OpenImageIO as oiio
i = oiio.ImageInput.open(OUT + '.exr'); C_ = {}; k = 0
while i.seek_subimage(k, 0):
    sp = i.spec(); q = i.read_image('float'); [C_.setdefault((sp.getattribute('name') or '') + '/' + e, q[..., j]) for j, e in enumerate(sp.channelnames)]; k += 1
i.close(); os.remove(OUT + '.exr'); ch = lambda *e: next(v for n, v in C_.items() if any(n.endswith(x) for x in e))
np.savez(OUT + '.npz', c=np.stack([ch('Combined.' + x, x) for x in 'RGB'], -1).astype(f32), a=ch('Combined.A', 'A').astype(f32), z=ch('Depth.Z', 'Depth.V', 'Z', 'V').astype(f32)); print('DESERT', round(time.time() - T0), q.shape)
