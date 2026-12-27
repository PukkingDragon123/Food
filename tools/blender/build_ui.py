"""Photograph the interface: carved wood, brass, enamel and stoneware (tools/ui/craft.py) by one soft window from the upper left,
with a real room to reflect.
    blender -b --factory-startup --python tools/blender/build_ui.py -- [name ...]   ->  assets_src/ui/out/<name>.png
"""
import bpy, os, sys, math, glob, time
import numpy as np
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..')); SRC = os.path.join(ROOT, 'assets_src', 'ui'); OUT = os.path.join(SRC, 'out'); os.makedirs(OUT, exist_ok=True)
args = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
#         cream            strawberry       honey            matcha           piping white     cocoa           milk chocolate   blueberry
PAL = [(255, 243, 220), (226, 104, 100), (243, 176, 58), (160, 182, 92), (255, 250, 238), (92, 52, 34), (196, 122, 58), (116, 128, 198)]
lin = lambda c: tuple(((v / 255) / 12.92 if v / 255 <= 0.04045 else ((v / 255 + 0.055) / 1.055) ** 2.4) for v in c)
PALL = np.array([lin(c) for c in PAL], np.float32)

bpy.ops.wm.read_factory_settings(use_empty=True)
sc = bpy.context.scene; sc.render.engine = 'CYCLES'; cy = sc.cycles
cy.device = 'CPU'; cy.samples = int(os.environ.get('SPP', 26)); cy.use_denoising = True; cy.denoiser = 'OPENIMAGEDENOISE'; cy.max_bounces = 5; cy.use_adaptive_sampling = True
sc.render.film_transparent = True; sc.view_settings.view_transform = 'Standard'; sc.view_settings.exposure = 0.22; sc.render.image_settings.file_format = 'PNG'; sc.render.image_settings.color_mode = 'RGBA'
w = sc.world = bpy.data.worlds.new('w'); w.use_nodes = True; w.node_tree.nodes['Background'].inputs[0].default_value = (0.98, 0.93, 0.88, 1); w.node_tree.nodes['Background'].inputs[1].default_value = 0.74

def area(loc, size, e, col):
    l = bpy.data.lights.new('a', 'AREA'); l.size = size; l.energy = e; l.color = col; o = bpy.data.objects.new('a', l); sc.collection.objects.link(o); o.location = loc
    from mathutils import Vector
    o.rotation_euler = (-Vector(loc)).to_track_quat('-Z', 'Y').to_euler(); return o

def rig(span):
    for o in [o for o in sc.objects if o.type == 'LIGHT']: bpy.data.objects.remove(o)
    k = max(3.0, span); area((-0.75 * k, 0.8 * k, 0.72 * k), k * 0.55, 84 * k * k / 9, (1.0, 0.945, 0.86)); area((0.9 * k, -0.5 * k, 0.6 * k), k * 0.9, 9 * k * k / 9, (0.80, 0.86, 1.0))

def dough_mat():
    m = bpy.data.materials.new('Biscuit'); m.use_nodes = True; nt = m.node_tree; N, L = nt.nodes, nt.links; p = N['Principled BSDF']
    img = bpy.data.images.load(os.path.join(ROOT, 'public', 'assets', 'food', 'alb.webp')); uv = N.new('ShaderNodeUVMap'); tx = N.new('ShaderNodeTexImage'); tx.image = img; tx.interpolation = 'Cubic'; L.new(uv.outputs[0], tx.inputs[0])
    at = lambda n: (lambda a: (setattr(a, 'attribute_name', n), a)[1])(N.new('ShaderNodeAttribute'))
    edge, ice, col = at('edge'), at('ice'), at('Col')
    ramp = N.new('ShaderNodeValToRGB'); e = ramp.color_ramp.elements; e[0].position = 0.0; e[0].color = (0.55, 0.30, 0.13, 1); e[1].position = 1.0; e[1].color = (1.42, 1.34, 1.3, 1); L.new(edge.outputs['Fac'], ramp.inputs[0])
    mul = N.new('ShaderNodeMix'); mul.data_type = 'RGBA'; mul.blend_type = 'MULTIPLY'; mul.inputs[0].default_value = 1; L.new(tx.outputs[0], mul.inputs[6]); L.new(ramp.outputs[0], mul.inputs[7])
    mix = N.new('ShaderNodeMix'); mix.data_type = 'RGBA'; L.new(ice.outputs['Fac'], mix.inputs[0]); L.new(mul.outputs[2], mix.inputs[6]); L.new(col.outputs['Color'], mix.inputs[7]); L.new(mix.outputs[2], p.inputs['Base Color'])
    # sugar: fine grain on the icing, crumb on the biscuit; matt, never glassy
    tc = N.new('ShaderNodeNewGeometry'); n1 = N.new('ShaderNodeTexNoise'); n1.inputs['Scale'].default_value = 26; n1.inputs['Detail'].default_value = 5; L.new(tc.outputs['Position'], n1.inputs['Vector'])
    bw = N.new('ShaderNodeRGBToBW'); L.new(tx.outputs[0], bw.inputs[0]); hm = N.new('ShaderNodeMix'); L.new(ice.outputs['Fac'], hm.inputs[0]); L.new(bw.outputs[0], hm.inputs[2])
    sc1 = N.new('ShaderNodeMath'); sc1.operation = 'MULTIPLY'; sc1.inputs[1].default_value = 0.16; L.new(n1.outputs[0], sc1.inputs[0]); L.new(sc1.outputs[0], hm.inputs[3])
    b = N.new('ShaderNodeBump'); b.inputs['Strength'].default_value = 0.7; b.inputs['Distance'].default_value = 0.05; L.new(hm.outputs[0], b.inputs['Height']); L.new(b.outputs[0], p.inputs['Normal'])
    r = N.new('ShaderNodeMapRange'); r.inputs[3].default_value = 0.86; r.inputs[4].default_value = 0.43; L.new(ice.outputs['Fac'], r.inputs[0]); L.new(r.outputs[0], p.inputs['Roughness'])
    p.inputs['Specular IOR Level'].default_value = 0.36
    s = N.new('ShaderNodeMath'); s.operation = 'MULTIPLY'; s.inputs[1].default_value = 0.22; L.new(ice.outputs['Fac'], s.inputs[0]); L.new(s.outputs[0], p.inputs['Subsurface Weight']); p.inputs['Subsurface Radius'].default_value = (0.10, 0.06, 0.04); p.inputs['Subsurface Scale'].default_value = 0.6
    return m
MAT = dough_mat()

def craft_mat():
    """everything about the surface comes per point from the piece itself"""
    m = bpy.data.materials.new('Craft'); m.use_nodes = True; N, L = m.node_tree.nodes, m.node_tree.links; p = N['Principled BSDF']
    for n, o, i in (('Col', 'Color', 'Base Color'), ('rough', 'Fac', 'Roughness'), ('metal', 'Fac', 'Metallic')): a = N.new('ShaderNodeAttribute'); a.attribute_name = n; L.new(a.outputs[o], p.inputs[i])
    p.inputs['Specular IOR Level'].default_value = 0.45; return m
CRAFT = craft_mat()

def room(on):
    """brass needs something to mirror: a Japanese house, seen softly"""
    nt = w.node_tree; bg = nt.nodes['Background']
    if 'env' not in nt.nodes:
        e = nt.nodes.new('ShaderNodeTexEnvironment'); e.name = 'env'; e.image = bpy.data.images.load(os.path.join(ROOT, 'assets_src', 'hdri', 'studio_kominka_02_2k.hdr')); t = nt.nodes.new('ShaderNodeTexCoord'); mp = nt.nodes.new('ShaderNodeMapping'); mp.inputs['Rotation'].default_value = (math.radians(62), 0, math.radians(150))
        hs = nt.nodes.new('ShaderNodeMix'); hs.name = 'soft'; hs.data_type = 'RGBA'; hs.inputs[0].default_value = 0.16; hs.inputs[7].default_value = (0.98, 0.93, 0.86, 1); nt.links.new(t.outputs['Generated'], mp.inputs[0]); nt.links.new(mp.outputs[0], e.inputs[0]); nt.links.new(e.outputs[0], hs.inputs[6])
    for l in list(bg.inputs[0].links): nt.links.remove(l)
    if on: nt.links.new(nt.nodes['soft'].outputs[2], bg.inputs[0]); bg.inputs[1].default_value = 0.95
    else: bg.inputs[0].default_value = (0.98, 0.93, 0.88, 1); bg.inputs[1].default_value = 0.74

def relief(name):
    f = np.load(os.path.join(SRC, name + '.npz')); craft = 'c' in f; z, d, W, H, G = f['z'], f['d'], int(f['w']), int(f['h']), float(f['G']); room(craft)
    if not craft: ice, pipe, tint = f['ice'], f['pipe'], f['tint']
    h_, w_ = z.shape; y, x = np.mgrid[0:h_, 0:w_].astype(np.float32); gy, gx = np.gradient(d); gl = np.hypot(gx, gy) + 1e-6
    rim = (d < 0) & (d > -2.2); k = np.where(rim, -d / G / np.maximum(gl, 0.35) * 1.0, 0); x = x + gx / gl * k * G; y = y + gy / gl * k * G      # the outline runs exactly along the edge, not along the grid
    keep = d > -1.45; idx = -np.ones((h_, w_), np.int64)
    a, b, c, e = keep[:-1, :-1], keep[:-1, 1:], keep[1:, 1:], keep[1:, :-1]; q = a & b & c & e
    # quads with at least one corner on the biscuit
    pos = d > 0; q &= pos[:-1, :-1] | pos[:-1, 1:] | pos[1:, 1:] | pos[1:, :-1]
    use = np.zeros_like(keep); use[:-1, :-1] |= q; use[:-1, 1:] |= q; use[1:, 1:] |= q; use[1:, :-1] |= q
    idx[use] = np.arange(use.sum()); n = int(use.sum()); V = np.zeros((n, 3), np.float32); V[:, 0] = (x[use] / G - W / 2 + 0.5 / G) / 100; V[:, 1] = -(y[use] / G - H / 2 + 0.5 / G) / 100; V[:, 2] = np.where(d[use] < 0, 0, z[use]) / 100
    F = np.stack([idx[1:, :-1][q], idx[1:, 1:][q], idx[:-1, 1:][q], idx[:-1, :-1][q]], 1)
    me = bpy.data.meshes.new(name); me.vertices.add(n); me.vertices.foreach_set('co', V.ravel()); me.loops.add(F.size); me.loops.foreach_set('vertex_index', F.ravel().astype(np.int32)); me.polygons.add(len(F)); me.polygons.foreach_set('loop_start', np.arange(0, F.size, 4, dtype=np.int32)); me.update(); me.validate()
    me.polygons.foreach_set('use_smooth', np.ones(len(F), bool))
    if craft:
        A = me.attributes.new('Col', 'FLOAT_COLOR', 'POINT'); A.data.foreach_set('color', np.c_[f['c'][use].astype(np.float32), np.ones(n, np.float32)].astype(np.float32).ravel())
        for k, q_ in (('rough', 'r'), ('metal', 'm')): A = me.attributes.new(k, 'FLOAT', 'POINT'); A.data.foreach_set('value', f[q_][use].astype(np.float32))
        me.uv_layers.new(name='UVMap'); me.materials.append(CRAFT); ob = bpy.data.objects.new(name, me); sc.collection.objects.link(ob); return ob, W, H, G
    tt = tint[use].astype(int); col = PALL[tt].copy(); rng = np.random.default_rng(len(name)); 
    A = me.attributes.new('Col', 'FLOAT_COLOR', 'POINT'); A.data.foreach_set('color', np.c_[col, np.ones(n)].astype(np.float32).ravel())
    A = me.attributes.new('ice', 'FLOAT', 'POINT'); A.data.foreach_set('value', np.maximum(ice, pipe)[use].astype(np.float32)); A = me.attributes.new('edge', 'FLOAT', 'POINT'); A.data.foreach_set('value', np.clip(d[use] / 15, 0, 1).astype(np.float32))
    uvl = me.uv_layers.new(name='UVMap'); vi = F.ravel(); o = (len(name) * 0.17) % 1; U = np.c_[(V[vi, 0] / 3.4 + o) % 8, (V[vi, 1] / 3.4 + 0.5)]; U[:, 1] = (np.mod(U[:, 1], 1) * 0.98 + 0.01) / 8 + 7 / 8; uvl.data.foreach_set('uv', U.astype(np.float32).ravel())
    me.materials.append(MAT); ob = bpy.data.objects.new(name, me); sc.collection.objects.link(ob); return ob, W, H, G

def shoot(name, W, H, scale=2, lamps=True):
    cam = sc.camera
    if not cam: c = bpy.data.cameras.new('c'); c.type = 'ORTHO'; cam = bpy.data.objects.new('c', c); sc.collection.objects.link(cam); sc.camera = cam; cam.location = (0, 0, 20)
    cam.data.ortho_scale = max(W, H) / 100; sc.render.resolution_x = int(W * scale); sc.render.resolution_y = int(H * scale); (rig(max(W, H) / 100) if lamps else [bpy.data.objects.remove(o) for o in [o for o in sc.objects if o.type == 'LIGHT']]); sc.render.filepath = os.path.join(OUT, name + '.png'); t = time.time(); bpy.ops.render.render(write_still=True); print('SHOT', name, f'{time.time() - t:.1f}s', flush=True)

def ground():
    me = bpy.data.meshes.new('g'); s = 40; me.from_pydata([(-s, -s, 0), (s, -s, 0), (s, s, 0), (-s, s, 0)], [], [(0, 1, 2, 3)]); o = bpy.data.objects.new('g', me); o.is_shadow_catcher = True; sc.collection.objects.link(o); return o

# real fruit on the big pieces: the kitchen's own models (glb, prop), where, how wide, turned how
MODELS = os.path.join(ROOT, 'public', 'assets', 'models')
TOP = {
    'title': [],
    'board_r': [('tart', 'Prop_FreshStrawberry', -2.72, 2.50, 0.62, (74, 0, 40)), ('tart', 'Prop_Blueberry', -2.20, 2.64, 0.30, (20, 10, 0)), ('puff', 'Prop_Cherry', 2.70, -2.40, 0.58, (24, 0, 30))],
    'board': [('tart', 'Prop_FreshStrawberry', -4.52, 2.55, 0.66, (74, 0, 40)), ('tart', 'Prop_Blueberry', -3.98, 2.69, 0.32, (20, 10, 0)), ('tart', 'Prop_Blueberry', -4.66, 1.98, 0.30, (0, 40, 0)), ('puff', 'Prop_Cherry', 4.50, -2.45, 0.62, (24, 0, 30))],
}
CACHE = {}
def topper(glb, prop):
    if glb not in CACHE:
        before = set(bpy.data.objects); bpy.ops.import_scene.gltf(filepath=os.path.join(MODELS, glb + '.glb')); CACHE[glb] = [o for o in bpy.data.objects if o not in before]
        for o in CACHE[glb]: o.hide_render = True
    return next(o for o in CACHE[glb] if o.name.split('.')[0] == prop)

def place(ob, items, z):
    from mathutils import Vector, Euler
    made = []
    for glb, prop, x, y, size, rot in items:
        src = topper(glb, prop); hold = bpy.data.objects.new('hold', None); sc.collection.objects.link(hold); made.append(hold); parts = []
        inv = src.matrix_world.inverted()
        for c in [src, *src.children_recursive]:
            if c.type != 'MESH' or c.get('hidden'): continue
            o = bpy.data.objects.new('t', c.data); sc.collection.objects.link(o); o.parent = hold; o.matrix_basis = inv @ c.matrix_world; parts.append(o); made.append(o)
        hold.rotation_euler = Euler([math.radians(a) for a in rot]); bpy.context.view_layer.update()
        P = [o.matrix_world @ Vector(b) for o in parts for b in o.bound_box]; lo = Vector([min(p[i] for p in P) for i in range(3)]); hi = Vector([max(p[i] for p in P) for i in range(3)]); k = size / max(hi.x - lo.x, hi.y - lo.y)
        hold.scale = (k, k, k); c = (lo + hi) / 2 * k; hold.location = (x - c.x, y - c.y, z - lo.z * k); bpy.context.view_layer.update()
    return made

def finish(name):
    """the soft shadow fades out before the picture ends, so a piece never shows its own frame"""
    im = bpy.data.images.load(os.path.join(OUT, name + '.png')); w, h = im.size; a = np.empty(w * h * 4, np.float32); im.pixels.foreach_get(a); a = a.reshape(h, w, 4)
    y, x = np.mgrid[0:h, 0:w]; e = np.minimum(np.minimum(x, w - 1 - x), np.minimum(y, h - 1 - y)) / 20.0; dark = np.clip(1 - a[..., :3].max(-1) / 0.12, 0, 1) * (a[..., 3] < 0.7)
    a[..., 3] *= 1 - dark * (1 - np.clip(e, 0, 1) ** 1.2);
    f = np.load(os.path.join(SRC, name + '.npz'))
    if 'bed' in f:                                                                            # a frame: its empty bed becomes only the shade that falls into it
        b = f['bed'][::-1][:h, :w]; L = a[..., :3].max(-1); mid = np.percentile(L[b], 80); k = np.clip(1 - L / mid, 0, 1) ** 0.9; a[b, :3] = (0.05, 0.02, 0.01); a[b, 3] = k[b] * 0.9
    im.pixels.foreach_set(a.ravel()); im.filepath_raw = os.path.join(OUT, name + '.png'); im.file_format = 'PNG'; im.save(); bpy.data.images.remove(im)

def export(name):
    """the same biscuit as a real object for the fridge door: light mesh, flat map of its colours with the baked-in shade of its own piping"""
    ob, W, H, _ = relief(name); room(False); w.node_tree.nodes['Background'].inputs[0].default_value = (1, 1, 1, 1); w.node_tree.nodes['Background'].inputs[1].default_value = 1.0
    shoot(name + '_flat', W, H, 1.6, lamps=False); w.node_tree.nodes['Background'].inputs[0].default_value = (0.98, 0.93, 0.88, 1); w.node_tree.nodes['Background'].inputs[1].default_value = 0.74
    me = ob.data; co = np.empty(len(me.vertices) * 3, np.float32); me.vertices.foreach_get('co', co); co = co.reshape(-1, 3); uv = np.c_[co[:, 0] * 100 / W + 0.5, co[:, 1] * 100 / H + 0.5]
    li = np.empty(len(me.loops), np.int32); me.loops.foreach_get('vertex_index', li); me.uv_layers[0].data.foreach_set('uv', uv[li].astype(np.float32).ravel())
    for a in [a for a in me.attributes if a.name in ('Col', 'ice', 'edge', 'rough', 'metal')]: me.attributes.remove(me.attributes[a.name] if hasattr(a, 'name') else a)
    m = ob.modifiers.new('d', 'DECIMATE'); m.ratio = 0.085; ob.scale = (0.1, 0.1, 0.1); mt = bpy.data.materials.new('Magnet'); me.materials.clear(); me.materials.append(mt); ob.name = 'Magnet'
    bpy.ops.object.select_all(action='DESELECT'); ob.select_set(True); bpy.ops.export_scene.gltf(filepath=os.path.join(MODELS, 'magnet.glb'), use_selection=True, export_apply=True, export_yup=True, export_materials='PLACEHOLDER'); print('EXPORT', name, flush=True); bpy.data.objects.remove(ob)

if __name__ == '__main__':
    for n in [a for a in args if a.startswith('export:')]: args.remove(n); export(n[7:]); args = args or ['NONE']
    if args == ['NONE']: sys.exit()
    names = args or [os.path.basename(p)[:-4] for p in sorted(glob.glob(os.path.join(SRC, '*.npz')))]
    g = ground(); FLAT = {'dial_good', 'dial_best', 'dial_bad', 'pot_on', 'bar_fill', 'check'}
    for n in names:
        ob, W, H, G = relief(n); g.hide_render = n in FLAT; tops = place(ob, TOP[n], 0.22) if n in TOP else []; shoot(n, W, H, G); finish(n)
        for o in tops: bpy.data.objects.remove(o)
        bpy.data.objects.remove(ob)
