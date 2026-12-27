"""The curtain the studio opens with: a linen noren of three widths on a wooden pole, the middle one twice as wide so words can lie on whole cloth, in indigo and undyed, so a crest can be left white in it. python3 scripts/art/noren.py <folder with rough_linen_*.jpg and oak_veneer_01_*.jpg from Poly Haven> [share of full size]"""
import bpy, sys, os, math, random
from mathutils import noise, Vector
A = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else sys.argv[1:]; T = os.path.abspath(A[0]); K = float(A[1]) if len(A) > 1 else 1; OUT = os.path.abspath(os.path.join(os.path.dirname(__file__), '../../art/opening')); RAW = A[2] if len(A) > 2 else OUT; os.makedirs(OUT, exist_ok=True); os.makedirs(RAW, exist_ok=True)
W, H, ROD, R, TOP, HEM = 19.2, 10.2, 9.86, .13, 9.5, .22; lin = lambda h: [((c / 12.92) if c <= .04045 else ((c + .055) / 1.055) ** 2.4) for c in (int(h[i:i + 2], 16) / 255 for i in (0, 2, 4))]
bpy.ops.wm.read_factory_settings(use_empty=True); sc = bpy.context.scene; sc.render.engine = 'CYCLES'; sc.cycles.samples = 56; sc.cycles.use_denoising = True; sc.render.threads_mode = 'FIXED'; sc.render.threads = 2; sc.render.film_transparent = True; sc.view_settings.view_transform = 'Standard'; sc.render.resolution_x, sc.render.resolution_y = int(1920 * K), int(1020 * K); sc.render.image_settings.file_format = 'PNG'; sc.render.image_settings.color_mode = 'RGBA'; sc.cycles.max_bounces = 5
cam = bpy.data.cameras.new('c'); cam.type = 'ORTHO'; cam.ortho_scale = W; co = bpy.data.objects.new('c', cam); sc.collection.objects.link(co); co.location = (0, -30, H / 2); co.rotation_euler = (math.pi / 2, 0, 0); sc.camera = co
def area(x, y, z, w, h, e, c, to=(0, 0, 5)): l = bpy.data.lights.new('a', 'AREA'); l.shape = 'RECTANGLE'; l.size, l.size_y, l.energy, l.color = w, h, e, c; o = bpy.data.objects.new('a', l); sc.collection.objects.link(o); o.location = (x, y, z); o.rotation_euler = (Vector(to) - Vector((x, y, z))).to_track_quat('-Z', 'Y').to_euler(); return o
area(-15, -7.5, 15, 5, 5, 4300, (1, .93, .82), (0, 0, 5.5)); area(14, -13, 7, 9, 9, 1500, (.90, .93, 1)); area(0, 7, 4.5, 20, 8, 1500, (1, .80, .55), (0, 0, 4)); w = bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True; w.node_tree.nodes['Background'].inputs[0].default_value = (1, .94, .86, 1); w.node_tree.nodes['Background'].inputs[1].default_value = .24
def img(nt, f, scale, raw=False): i = nt.nodes.new('ShaderNodeTexImage'); i.image = bpy.data.images.load(f'{T}/{f}', check_existing=True); i.image.colorspace_settings.name = 'Non-Color' if raw else 'sRGB'; m = nt.nodes.new('ShaderNodeMapping'); m.inputs['Scale'].default_value = (scale, scale, scale); u = nt.nodes.new('ShaderNodeTexCoord'); nt.links.new(u.outputs['UV'], m.inputs[0]); nt.links.new(m.outputs[0], i.inputs[0]); return i
def cloth(name, dye, thread):
    m = bpy.data.materials.new(name); m.use_nodes = True; nt = m.node_tree; N, L = nt.nodes, nt.links; p = N['Principled BSDF']; out = N['Material Output']; d = img(nt, 'rough_linen_Diffuse.jpg', .36); bw = N.new('ShaderNodeRGBToBW'); L.new(d.outputs[0], bw.inputs[0]); r = N.new('ShaderNodeMapRange'); r.inputs[1].default_value, r.inputs[2].default_value, r.inputs[3].default_value, r.inputs[4].default_value = .16, .62, .42, 1.42; L.new(bw.outputs[0], r.inputs[0])
    def math_(op, a, b=None): n = N.new('ShaderNodeMath'); n.operation = op; [L.new(v, n.inputs[i]) if hasattr(v, 'links') else setattr(n.inputs[i], 'default_value', v) for i, v in enumerate((a, b)) if v is not None]; return n.outputs[0]
    at = N.new('ShaderNodeAttribute'); at.attribute_name = 'edge'; s = N.new('ShaderNodeSeparateXYZ'); L.new(at.outputs['Vector'], s.inputs[0]); along, off = s.outputs[0], s.outputs[1]      # a running stitch beside every edge, and the doubled cloth under it
    dash = math_('LESS_THAN', math_('FRACT', math_('DIVIDE', along, .165)), .6); line = math_('LESS_THAN', math_('ABSOLUTE', math_('SUBTRACT', off, .15)), .0135); st = math_('MULTIPLY', dash, line); fold = math_('LESS_THAN', off, .2)
    c = N.new('ShaderNodeVectorMath'); c.operation = 'SCALE'; c.inputs[0].default_value = lin(dye); L.new(math_('MULTIPLY', r.outputs[0], math_('SUBTRACT', 1, math_('MULTIPLY', fold, .10))), c.inputs['Scale']); mix = N.new('ShaderNodeMix'); mix.data_type = 'RGBA'; L.new(st, mix.inputs[0]); L.new(c.outputs[0], mix.inputs[6]); mix.inputs[7].default_value = (*lin(thread), 1); col = mix.outputs[2]
    nm = N.new('ShaderNodeNormalMap'); nm.inputs[0].default_value = .85; L.new(img(nt, 'rough_linen_nor_gl.jpg', .36, True).outputs[0], nm.inputs[1]); bp = N.new('ShaderNodeBump'); bp.inputs['Strength'].default_value = .5; bp.inputs['Distance'].default_value = .02; L.new(math_('ADD', st, math_('MULTIPLY', fold, .7)), bp.inputs['Height']); L.new(nm.outputs[0], bp.inputs['Normal'])
    L.new(col, p.inputs['Base Color']); p.inputs['Roughness'].default_value = 1; p.inputs['Specular IOR Level'].default_value = .06; L.new(bp.outputs[0], p.inputs['Normal']); tr = N.new('ShaderNodeBsdfTranslucent'); L.new(col, tr.inputs[0]); L.new(bp.outputs[0], tr.inputs['Normal']); x = N.new('ShaderNodeMixShader'); L.new(math_('MULTIPLY', math_('SUBTRACT', 1, math_('MULTIPLY', fold, .45)), .26), x.inputs[0]); L.new(p.outputs[0], x.inputs[1]); L.new(tr.outputs[0], x.inputs[2]); L.new(x.outputs[0], out.inputs[0]); return m
def mesh(name, vs, fs, uv, edge, m):
    me = bpy.data.meshes.new(name); me.from_pydata(vs, [], fs); u = me.uv_layers.new(name='UVMap'); [setattr(u.data[l.index], 'uv', uv[l.vertex_index]) for l in me.loops]; a = me.attributes.new('edge', 'FLOAT_VECTOR', 'POINT'); [setattr(a.data[i], 'vector', e) for i, e in enumerate(edge)]
    for q in me.polygons: q.use_smooth = True
    o = bpy.data.objects.new(name, me); sc.collection.objects.link(o); me.materials.append(m); return o
def fold(x, t, k):  # hanging cloth: held at the loops, freer the further it falls
    n = lambda f, s: noise.noise(Vector((x * f + k * 7.3, t * s, k * 3.1))); a = .035 + .40 * t ** .85; return a * (.62 * math.sin(x * 2.35 + k * 1.7 + n(.35, .7) * 2.6) + .34 * math.sin(x * 4.6 + k * 2.9 + n(.5, .9) * 3.2) + .5 * n(.55, .5)) + .012 * n(4, 9)
def panel(x0, x1, k, m, top):  # one width of cloth, sewn to its neighbour above `top` and open below
    nx, nz = 170 if x1 - x0 < 6 else 340, 330; vs, uv, ed, fs = [], [], [], []
    for j in range(nz + 1):
        t = j / nz; z = TOP - (TOP - HEM) * t
        for i in range(nx + 1):
            s = i / nx; x = x0 + (x1 - x0) * s; sway = .05 * math.sin(k * 2.1 + 1) * t + .035 * t * noise.noise(Vector((s * 1.2, t * 1.5, k * 5))); g = .03 * min(1, max(0, (TOP - z - top) / 1.2)); xx = x + sway + (g if s < .5 else -g) * (abs(s - .5) * 2) ** 8; sag = -.055 * (1 - t) ** 14 * math.sin(math.pi * ((x + 9.6) / 1.2 % 1)) ** 2
            xx += 0 if abs(x0 if s < .5 else x1) < 1 or abs(x0 if s < .5 else x1) > 9 else (-1 if s < .5 else 1) * .042 * (abs(s - .5) * 2) ** 30 * max(0, 1 - max(0, TOP - z - top + .25) / .25); sag += .075 * t ** 6 * (noise.noise(Vector((x * .42, 3.3, k))) + .5 * noise.noise(Vector((x * 1.3, 1.3, k)))); vs.append((xx, fold(x, t, k), z + sag)); uv.append((x, z)); d = [(z, x - x0), (z + 3, x1 - x), (x, z - HEM)] if TOP - z > top else [(x, 9), (x, 9), (x, 9)]; d.append((x, TOP - z + .02)); e = min(d, key=lambda q: q[1]); ed.append((e[0], e[1], 0))
    for j in range(nz):
        for i in range(nx): q = j * (nx + 1) + i; fs.append((q, q + nx + 1, q + nx + 2, q + 1))
    return mesh('panel', vs, fs, uv, ed, m)
def loop(x, m):
    prof = [(-.02, TOP - .12), (-.05, TOP)] + [(-math.cos(a) * (R + .035), ROD + math.sin(a) * (R + .035)) for a in [math.radians(v) for v in range(-20, 200, 12)]] + [(.05, TOP - .1)]; vs, uv, ed, fs = [], [], [], []; n = 8; L = 0
    for j, (y, z) in enumerate(prof):
        L += math.dist(prof[j], prof[j - 1]) if j else 0
        for i in range(n + 1): s = i / n; vs.append((x + (s - .5) * .46, y, z)); uv.append((x + s * .46, L)); ed.append((L, min(s, 1 - s) * .46 + .055, 0))
    for j in range(len(prof) - 1):
        for i in range(n): q = j * (n + 1) + i; fs.append((q, q + 1, q + n + 2, q + n + 1))
    return mesh('loop', vs, fs, uv, ed, m)
def render(f): sc.render.filepath = os.path.join(RAW, f + '.png'); bpy.ops.render.render(write_still=True)
indigo, plain = cloth('indigo', '33486f', 'e9dcc0'), cloth('plain', 'f0e4cb', 'b9a27c'); half = W / 2; things = []; B = .035
for k, (a, b) in enumerate([(-half - .1, -4.8 - B), (-4.8 + B, 4.8 - B), (4.8 + B, half + .1)]): things.append(panel(a, b, k + 1, indigo, 1.5))
for i in range(16): things.append(loop(-9 + i * 1.2, indigo))
rod = bpy.data.materials.new('rod'); rod.use_nodes = True; nt = rod.node_tree; p = nt.nodes['Principled BSDF']; d = img(nt, 'oak_veneer_01_Diffuse.jpg', .3); h = nt.nodes.new('ShaderNodeVectorMath'); h.operation = 'MULTIPLY'; h.inputs[1].default_value = (.50, .36, .25); nt.links.new(d.outputs[0], h.inputs[0]); nt.links.new(h.outputs[0], p.inputs['Base Color']); p.inputs['Roughness'].default_value = .9; p.inputs['Specular IOR Level'].default_value = .15; nm = nt.nodes.new('ShaderNodeNormalMap'); nt.links.new(img(nt, 'oak_veneer_01_nor_gl.jpg', .3, True).outputs[0], nm.inputs[1]); nt.links.new(nm.outputs[0], p.inputs['Normal'])
vs, uv, fs = [], [], []; n = 40; S = 60
for i in range(S + 1):
    for j in range(n): a = j / n * 2 * math.pi; x = -half - .3 + (W + .6) * i / S; vs.append((x, math.cos(a) * R, ROD + math.sin(a) * R)); uv.append((x, j / n * .9))
for i in range(S):
    for j in range(n): fs.append((i * n + j, i * n + (j + 1) % n, (i + 1) * n + (j + 1) % n, (i + 1) * n + j))
pole = mesh('pole', vs, fs, uv, [(0, 9, 0)] * len(vs), rod)
only = A[3].split(',') if len(A) > 3 else ['pole', 'indigo', 'plain']
if 'pole' in only: [setattr(o, 'hide_render', True) for o in things]; render('pole')
pole.visible_camera = False; [setattr(o, 'hide_render', False) for o in things]
for name, m in (('indigo', indigo), ('plain', plain)):
    if name in only:
        for o in things: o.data.materials[0] = m
        render(name)
if 'indigo' in only:
    from PIL import Image; im = Image.open(os.path.join(RAW, 'indigo.png')); q = im.width // 4
    for f, a, b in (('left', 0, q), ('middle', q, q * 3), ('right', q * 3, q * 4)): im.crop((a, 0, b, im.height)).save(os.path.join(OUT, f + '.webp'), quality=88, method=6)
