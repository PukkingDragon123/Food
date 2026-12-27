"""The modelled half of the interface: eggs in every state, the mixing bowl from above, the whisk, and small
portraits of every ingredient and tool. Same light as the biscuits.
    blender -b --factory-startup --python tools/blender/build_ui3d.py -- [egg bowl whisk icons ...]
"""
import bpy, os, sys, math
import numpy as np
from mathutils import Vector, Matrix, Euler, noise as mnoise
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import build_ui as U
sc = U.sc; want = U.args or ['egg', 'bowl', 'whisk', 'icons']
sc.cycles.film_transparent_glass = True; sc.cycles.max_bounces = 8; sc.cycles.transmission_bounces = 6

def mat(name, col, rough=0.5, sss=0.0, bump=None, coat=0.0, trans=0.0, ior=1.38, attr=False, radius=(0.12, 0.05, 0.02)):
    m = bpy.data.materials.new(name); m.use_nodes = True; N, L = m.node_tree.nodes, m.node_tree.links; p = N['Principled BSDF']
    p.inputs['Base Color'].default_value = (*col, 1); p.inputs['Roughness'].default_value = rough; p.inputs['Subsurface Weight'].default_value = sss; p.inputs['Subsurface Radius'].default_value = radius; p.inputs['Subsurface Scale'].default_value = 1
    p.inputs['Coat Weight'].default_value = coat; p.inputs['Coat Roughness'].default_value = 0.12; p.inputs['Transmission Weight'].default_value = trans; p.inputs['IOR'].default_value = ior
    if attr: a = N.new('ShaderNodeAttribute'); a.attribute_name = 'Col'; L.new(a.outputs['Color'], p.inputs['Base Color'])
    if bump:
        t = N.new('ShaderNodeTexNoise'); t.inputs['Scale'].default_value = bump[0]; t.inputs['Detail'].default_value = 6; g = N.new('ShaderNodeNewGeometry'); L.new(g.outputs['Position'], t.inputs['Vector'])
        b = N.new('ShaderNodeBump'); b.inputs['Strength'].default_value = bump[1]; b.inputs['Distance'].default_value = bump[2]; L.new(t.outputs[0], b.inputs['Height']); L.new(b.outputs[0], p.inputs['Normal'])
    return m

SHELL = mat('Shell', (0.72, 0.44, 0.27), 0.62, 0.25, (34, 0.35, 0.02), attr=True); INNER = mat('ShellIn', (0.93, 0.88, 0.80), 0.55, 0.2)
YOLK = mat('Yolk', (1.0, 0.36, 0.02), 0.2, 0.45, coat=0.7, radius=(0.3, 0.12, 0.02)); WHITE = mat('EggWhite', (1.0, 0.97, 0.84), 0.06, trans=0.92, ior=1.34)

def grid_mesh(name, P, F, col=None, mats=()):
    me = bpy.data.meshes.new(name); me.from_pydata(P.tolist(), [], F.tolist()); me.validate(); me.polygons.foreach_set('use_smooth', np.ones(len(me.polygons), bool))
    if col is not None: a = me.attributes.new('Col', 'FLOAT_COLOR', 'POINT'); a.data.foreach_set('color', np.c_[col, np.ones(len(col))].astype(np.float32).ravel())
    for m in mats: me.materials.append(m)
    o = bpy.data.objects.new(name, me); sc.collection.objects.link(o); return o

NU, NV = 360, 200
TH, VV = np.meshgrid(np.linspace(0, 2 * np.pi, NU, endpoint=False), np.linspace(0.004, np.pi - 0.004, NV))   # columns: round, rows: top to bottom
def egg_pts(scale=1.0):
    r = np.sin(VV) * (1 + 0.16 * -np.cos(VV) * 1.0) * 0.98; return np.stack([r * np.cos(TH), r * np.sin(TH), np.cos(VV) * 1.30], -1) * scale
def nz(th, k, seed): return sum(np.sin(th * f + seed * 7.3 * f + p) * a for f, a, p in ((k, 0.5, 0.3), (k * 2, 0.3, 1.7), (k * 5, 0.24, 4.1), (k * 9, 0.13, 2.2)))
def break_line(th, seed=1, amp=0.13): return np.pi * 0.47 + amp * nz(th, 3, seed) + amp * 0.55 * (np.abs(((th * 3.7 + seed) % 1) - 0.5) - 0.25) * 2     # latitude of the break, jagged

def crack_map(seed, n, reach):
    """0..1 dark line strength over the shell: the main break plus branches wandering away from it"""
    d = np.full(TH.shape, 9.0); r = np.random.default_rng(seed); face = -np.pi / 2
    ang = lambda a: np.abs((a + np.pi) % (2 * np.pi) - np.pi)
    main = np.abs(VV - break_line(TH, 1)) * 1.25; vis = ang(TH - face) < reach; d = np.where(vis, np.minimum(d, main), d)
    for _ in range(n):
        t = face + r.uniform(-reach, reach) * 0.8; v = float(break_line(np.array(t), 1)); a = r.choice([-1, 1]) * r.uniform(0.7, 2.2); 
        for s in range(int(r.integers(9, 22))):
            a += r.uniform(-0.7, 0.7); t2, v2 = t + np.cos(a) * 0.05, v + np.sin(a) * 0.05
            px, py = ang(TH - t) * np.sign(((TH - t + np.pi) % (2 * np.pi)) - np.pi) * np.sin(VV), VV - v; ex, ey = (t2 - t) * math.sin(v), v2 - v; k = np.clip((px * ex + py * ey) / (ex * ex + ey * ey + 1e-9), 0, 1)
            d = np.minimum(d, np.hypot(px - ex * k, py - ey * k) * (1 + s * 0.09)); t, v = t2, v2
    return d

def shell_col(crack=None):
    base = np.array([0.76, 0.47, 0.30]); P = egg_pts(); f = np.array([mnoise.fractal(Vector(p) * 2.1, 1.0, 2.0, 5) for p in P.reshape(-1, 3)]).reshape(TH.shape); s = np.array([mnoise.noise(Vector(p) * 17) for p in P.reshape(-1, 3)]).reshape(TH.shape)
    c = base * (1 + f[..., None] * 0.13); c = c * (1 - np.clip((s[..., None] - 0.42) * 3, 0, 1) * np.array([0.35, 0.45, 0.5]))
    if crack is not None: k = np.clip(1 - crack / 0.022, 0, 1)[..., None]; c = c * (1 - k) + np.array([0.10, 0.045, 0.02]) * k
    return c

def egg_part(name, keep, crack=None, push=None, thick=0.045):
    P = egg_pts(); nrm = P / np.array([0.98, 0.98, 1.69]); nrm /= np.linalg.norm(nrm, axis=-1, keepdims=True)
    if crack is not None: P = P - nrm * (np.clip(1 - crack / 0.03, 0, 1) * 0.022 + np.clip(1 - crack / 0.12, 0, 1) * 0.008)[..., None]
    if push is not None: P = P + nrm * push[..., None]
    idx = np.arange(NU * NV).reshape(NV, NU); a, b, c, d = idx[:-1], np.roll(idx, -1, 1)[:-1], np.roll(idx, -1, 1)[1:], idx[1:]; q = keep[:-1] & keep[1:]
    F = np.stack([a[q], d[q], c[q], b[q]], 1); used = np.unique(F); re = -np.ones(NU * NV, int); re[used] = np.arange(len(used))
    o = grid_mesh(name, P.reshape(-1, 3)[used], re[F], shell_col(crack).reshape(-1, 3)[used], (SHELL, INNER))
    m = o.modifiers.new('s', 'SOLIDIFY'); m.thickness = thick; m.offset = -1; m.material_offset = 1; m.material_offset_rim = 1; return o

def blob(name, balls, material, res=0.035):
    mb = bpy.data.metaballs.new(name); mb.resolution = mb.render_resolution = res; mb.threshold = 0.32
    for x, y, z, r in balls: e = mb.elements.new(); e.co = (x, y, z); e.radius = r
    o = bpy.data.objects.new(name, mb); sc.collection.objects.link(o); mb.materials.append(material); return o

def rig(d=8, warm=1.0):
    for o in [o for o in sc.objects if o.type == 'LIGHT']: bpy.data.objects.remove(o)
    def a(loc, size, e, col): l = bpy.data.lights.new('a', 'AREA'); l.size = size; l.energy = e; l.color = col; o = bpy.data.objects.new('a', l); sc.collection.objects.link(o); o.location = loc; o.rotation_euler = (-Vector(loc)).to_track_quat('-Z', 'Y').to_euler()
    a((-d * 0.62, -d * 0.55, d * 0.72), d * 0.42, 9.2 * d * d * warm, (1.0, 0.94, 0.84)); a((d * 0.8, -d * 0.25, d * 0.1), d * 0.7, 1.5 * d * d, (0.80, 0.87, 1.0)); a((d * 0.35, d * 0.8, d * 0.55), d * 0.4, 3.6 * d * d, (1.0, 0.86, 0.66))

EXPO = {'whip': -0.62, 'butter': -0.40, 'yolk': -0.35, 'lemon': -0.50, 'choux': -0.25, 'honey': -0.2, 'dough': -0.38, 'slab': -0.42, 'bake': -0.30, 'p': -0.12}
def snap(name, eye, span, px, look=(0, 0, 0), ortho=True, w=1, h=1):
    sc.view_settings.exposure = EXPO.get(name.split('_')[0], 0)
    if not sc.camera: c = bpy.data.objects.new('c', bpy.data.cameras.new('c')); sc.collection.objects.link(c); sc.camera = c
    cam = sc.camera; cam.data.type = 'ORTHO'; cam.data.ortho_scale = span; cam.location = eye; cam.rotation_euler = (Vector(look) - Vector(eye)).to_track_quat('-Z', 'Y').to_euler(); cam.data.clip_end = 200
    sc.render.resolution_x, sc.render.resolution_y = int(px * w), int(px * h); sc.render.filepath = os.path.join(U.OUT, name + '.png'); import time; t = time.time(); bpy.ops.render.render(write_still=True); print('SHOT', name, f'{time.time() - t:.1f}s', flush=True)

def clear(obs):
    for o in obs: bpy.data.objects.remove(o)

EYE = (0, -12, 3.2)
def eggs():
    rig(8); full = np.ones(TH.shape, bool); tilt = Euler((0, math.radians(9), 0))
    for i, (n, reach) in enumerate(((0, 0), (3, 0.55), (9, 1.5))):
        o = egg_part('Egg', full, crack_map(5, n, reach) if n else None); o.rotation_euler = tilt; snap(f'egg_{i}', EYE, 3.3, 560); clear([o])
    ln = break_line(TH, 1); top, bot = egg_part('Top', VV < ln), egg_part('Bot', VV > ln)
    # held open: the halves tip away from each other and the egg hangs between them
    top.location = (-1.02, 0, 0.62); top.rotation_euler = (math.radians(16), math.radians(-58), 0); bot.location = (1.02, 0, 0.62); bot.rotation_euler = (math.radians(16), math.radians(58), 0)
    y = blob('Y', [(0, 0, -0.98, 0.98), (0.02, 0, -0.9, 0.6)], YOLK); w = blob('W', [(0, 0, -1.02, 1.36), (0.1, 0, -0.35, 0.72), (-0.08, 0, 0.1, 0.5), (0.05, 0, 0.45, 0.42), (-0.5, 0, 0.62, 0.36), (0.55, 0, 0.62, 0.38), (-0.28, 0, -1.5, 0.6), (0.3, 0, -1.62, 0.52)], WHITE)
    snap('egg_3', EYE, 5.4, 760, look=(0, 0, -0.15)); clear([top, bot, y, w])
    # dropped too hard: puddle, burst yolk, shell everywhere
    r = np.random.default_rng(4); parts = []
    parts.append(blob('W', [(math.cos(a) * d, math.sin(a) * d * 0.8, 0.02, q) for a, d, q in [(r.uniform(0, 6.28), r.uniform(0.1, 1.35), r.uniform(0.5, 1.0)) for _ in range(20)]], WHITE)); parts[-1].scale.z = 0.24
    parts.append(blob('Y', [(0.1, -0.1, 0.1, 0.95), (0.55, -0.35, 0.06, 0.7), (0.95, -0.55, 0.03, 0.42), (-0.4, 0.1, 0.05, 0.6)], YOLK)); parts[-1].scale.z = 0.42
    for k in range(13):
        t0, v0 = r.uniform(0, 6.28), r.uniform(0.6, 2.4); s = r.uniform(0.2, 0.52); dd = np.abs((TH - t0 + np.pi) % (2 * np.pi) - np.pi) * np.sin(VV) + np.abs(VV - v0) * r.uniform(0.8, 1.6) + 0.07 * nz(TH, 5, k); o = egg_part('Sh', dd < s, thick=0.04)
        c = Vector((math.sin(v0) * math.cos(t0), math.sin(v0) * math.sin(t0), math.cos(v0) * 1.3)); a, dist = r.uniform(0, 6.28), r.uniform(0.3, 1.7); q = c.to_track_quat('Z', 'X').inverted(); o.matrix_world = Matrix.Translation((math.cos(a) * dist, math.sin(a) * dist * 0.8, 0.14 + r.uniform(0, 0.12))) @ Euler((r.uniform(-0.7, 0.7), r.uniform(-0.7, 0.7), r.uniform(0, 6))).to_matrix().to_4x4() @ q.to_matrix().to_4x4() @ Matrix.Translation(-c); parts.append(o)
    snap('egg_x', (0, -9, 9), 4.4, 700); clear(parts)

def batter(t, seed=3):
    """what is in the bowl, seen from above: t 0 = flour and egg in heaps, 1 = one smooth ribbon"""
    n = 300; y, x = np.mgrid[-1:1:n * 1j, -1:1:n * 1j]; r = np.hypot(x, y); a = np.arctan2(y, x); m = r <= 1.0
    sw = a + (3.4 * t + 0.6) * np.log(r + 0.22) * 2.2; q = np.stack([np.cos(sw) * r * 1.0, np.sin(sw) * r * 1.0], -1)
    f = np.array([mnoise.fractal(Vector((u * 3.1, v * 3.1, seed + 0.5)), 0.9, 2.1, 6) for u, v in q.reshape(-1, 2)]).reshape(x.shape); streak = np.clip(f * (2.6 - 1.9 * t) + 0.45, 0, 1); streak = streak * streak * (3 - 2 * streak)
    flour, egg, bat = np.array([0.93, 0.87, 0.76]), np.array([0.97, 0.52, 0.06]), np.array([0.94, 0.70, 0.34]); c = flour * streak[..., None] + egg * (1 - streak[..., None]); k = t ** 0.8; c = c * (1 - k) + (bat * (0.97 + 0.06 * streak[..., None])) * k
    lumps = np.array([mnoise.fractal(Vector((u * 5, v * 5, seed)), 0.7, 2.2, 6) for u, v in np.stack([x, y], -1).reshape(-1, 2)]).reshape(x.shape)
    rib = np.cos(sw * 3 + r * 9) * 0.03 * t * np.clip(r * 3, 0, 1) * np.clip((1 - r) * 5, 0, 1); z = 0.16 * lumps * (1 - t) ** 1.1 * streak + rib - 0.10 * (1 - r * r) * t + 0.08 * (r ** 6)
    idx = np.arange(n * n).reshape(n, n); g = m[:-1, :-1] & m[1:, 1:] & m[:-1, 1:] & m[1:, :-1]; F = np.stack([idx[:-1, :-1][g], idx[:-1, 1:][g], idx[1:, 1:][g], idx[1:, :-1][g]], 1)
    return grid_mesh('Batter', np.stack([x, y, z], -1).reshape(-1, 3), F, c.reshape(-1, 3), (mat('Batter', (1, 1, 1), 0.72 - 0.34 * t, 0.2, (30, 0.25, 0.02), attr=True),))

def imported(glb, prop, size, rot=(0, 0, 0)):
    return U.place(None, [(glb, prop, 0, 0, size, rot)], 0)

def bowl():
    rig(8); g = U.ground(); obs = imported('props', 'Prop_Bowl', 3.1); bpy.context.view_layer.update()
    P = [o.matrix_world @ Vector(b) for o in obs if o.type == 'MESH' for b in o.bound_box]; hz = max(p.z for p in P)
    for i, t in enumerate((0.0, 0.34, 0.7, 1.0)):
        b = batter(t); b.scale = (1.17, 1.17, 1.0); b.location.z = hz * 0.62; snap(f'bowl_{i}', (0, -2.2, 14), 3.7, 720); clear([b])
    clear(obs); clear([g])

def whisk():
    rig(8); obs = imported('props', 'Prop_Whisk', 3.4); hold = obs[0]; bpy.context.view_layer.update()
    P = [o.matrix_world @ Vector(b) for o in obs if o.type == 'MESH' for b in o.bound_box]; e = [max(p[i] for p in P) - min(p[i] for p in P) for i in range(3)]; print('WHISK', [round(v, 2) for v in e], flush=True); snap('whisk', (0, -5, 12), 3.9, 640); clear(obs)

#        name        model    prop                    turn (deg)        view: lift
ICONS = [('egg', 'props', 'Egg_0', (0, 12, 0)), ('butter', 'props', 'Prop_Butter', (0, 0, 28)), ('flour', 'props', 'Prop_Flour', (0, 0, 24)), ('sugar', 'props', 'Prop_Sugar', (0, 0, 20)), ('cocoa', 'props', 'Prop_Cocoa', (0, 0, 10)), ('choco', 'props', 'Prop_ChocoChips', (0, 0, 14)), ('strawpowder', 'props', 'Prop_Strawberry', (0, 0, 10)),
         ('strawberry', 'tart', 'Prop_FreshStrawberry', (0, 14, 20)), ('blueberry', 'tart', 'Prop_FreshBlueberries', (0, 0, 0)), ('tin', 'tart', 'Prop_TartTin', (24, 0, 0)), ('cherry', 'puff', 'Prop_Cherries', (0, 0, 0)), ('jug', 'puff', 'Prop_CreamJug', (0, 0, 30)), ('pan', 'puff', 'Prop_Pan', (18, 0, -40)), ('piping', 'puff', 'Prop_PipingBag', (0, 0, 0)),
         ('honey', 'honey', 'Prop_HoneyJar', (0, 0, 20)), ('dipper', 'honey', 'Prop_HoneyDipper', (0, 0, 40)), ('hexmold', 'honey', 'Prop_HexMold', (30, 0, 20)), ('lemon', 'lemon', 'Prop_Lemon', (0, 0, 30)), ('cheese', 'lemon', 'Prop_CreamCheese', (0, 0, 25)), ('knife', 'lemon', 'Prop_Knife', (0, 0, 40)), ('spoon', 'lemon', 'Prop_Spoon', (0, 0, 40)),
         ('mango', 'fruit', 'Prop_FreshMango', (0, 0, 20)), ('muscat', 'fruit', 'Prop_FreshMuscat', (0, 0, 0)), ('almond', 'almonds', 'Prop_Almonds', (0, 0, 0)), ('bowl', 'props', 'Prop_Bowl', (20, 0, 0)), ('whiskicon', 'props', 'Prop_Whisk', (0, 0, 40)), ('spatula', 'props', 'Prop_Spatula', (0, 0, 40)), ('pin', 'props', 'Prop_RollingPin', (0, 0, 35)),
         ('cutter', 'props', 'Prop_CutterBear', (50, 0, 0)), ('tray', 'props', 'Prop_Tray', (28, 0, 25)), ('scale', 'props', 'Prop_Scale', (0, 0, 20)), ('plate', 'props', 'Prop_PlateRinka', (32, 0, 0)), ('basket', 'props', 'Prop_Basket', (0, 0, 20)), ('board_', 'props', 'Prop_Board', (30, 0, 20)), ('skewer', 'props', 'Prop_Skewer', (0, 0, 45)), ('griddle', 'dora', 'Prop_Griddle', (26, 0, 20)), ('anko', 'paste', 'Prop_ShiroAn', (0, 0, 20))]
def icons(only=None):
    rig(8)
    for name, glb, prop, rot in ICONS:
        if only and name not in only: continue
        try: obs = imported(glb, prop, 2.0, rot)
        except StopIteration: print('MISSING', prop, flush=True); continue
        if name == 'anko':                       # the same canister with its lid off and azuki in it
            for o in list(obs):
                if 'Lid' in o.name: bpy.data.objects.remove(o); obs.remove(o)
                elif 'Paste' in o.name: m = mat('AnkoIcon', (0.052, 0.012, 0.011), 0.36); o.data.materials.clear(); o.data.materials.append(m)
        bpy.context.view_layer.update(); P = [o.matrix_world @ Vector(b) for o in obs if o.type == 'MESH' for b in o.bound_box]; lo = Vector([min(p[i] for p in P) for i in range(3)]); hi = Vector([max(p[i] for p in P) for i in range(3)]); c = (lo + hi) / 2
        d = Vector((0, -10, 6.4)).normalized(); right = Vector((1, 0, 0)); up = right.cross(-d) * -1; up = Vector((0, d.z, -d.y)); sx = [(p - c).dot(right) for p in P]; sy = [(p - c).dot(up) for p in P]; span = max(max(sx) - min(sx), max(sy) - min(sy)) * 1.06; c = c + right * (max(sx) + min(sx)) / 2 + up * (max(sy) + min(sy)) / 2
        for o in [o for o in sc.objects if o.type == 'LIGHT']: o.location += c
        snap('i_' + name, tuple(c + d * 20), span, 300, look=tuple(c)); 
        for o in [o for o in sc.objects if o.type == 'LIGHT']: o.location -= c
        clear(obs)

def bubble():
    """a soap bubble: a film a few hundred nanometres thick, so its colours are real interference"""
    rig(8); bpy.ops.mesh.primitive_uv_sphere_add(segments=128, ring_count=64, radius=1); o = bpy.context.object; bpy.ops.object.shade_smooth()
    m = bpy.data.materials.new('Soap'); m.use_nodes = True; N, L = m.node_tree.nodes, m.node_tree.links; out = N['Material Output']; g = N.new('ShaderNodeBsdfGlossy'); g.inputs['Roughness'].default_value = 0.02
    t = N.new('ShaderNodeBsdfTransparent'); lw = N.new('ShaderNodeLayerWeight'); lw.inputs[0].default_value = 0.28; ns = N.new('ShaderNodeTexNoise'); ns.inputs['Scale'].default_value = 1.3; ns.inputs['Detail'].default_value = 3; ns.inputs['Distortion'].default_value = 1.6
    ad = N.new('ShaderNodeMath'); ad.operation = 'MULTIPLY_ADD'; ad.inputs[1].default_value = 1.5; L.new(ns.outputs[0], ad.inputs[0]); L.new(lw.outputs[1], ad.inputs[2]); ramp = N.new('ShaderNodeValToRGB'); e = ramp.color_ramp; e.interpolation = 'B_SPLINE'
    for i, (p, c) in enumerate(((0.30, (1, 0.93, 0.72)), (0.5, (1, 0.45, 0.62)), (0.7, (0.42, 0.62, 1)), (0.9, (0.42, 1, 0.78)), (1.0, (1, 0.86, 0.42)))): el = e.elements[i] if i < 2 else e.elements.new(p); el.position = p; el.color = (*c, 1)
    em = N.new('ShaderNodeEmission'); em.inputs[1].default_value = 0.95; L.new(ad.outputs[0], ramp.inputs[0]); L.new(ramp.outputs[0], em.inputs[0]); L.new(ramp.outputs[0], g.inputs[0])
    pw = N.new('ShaderNodeMath'); pw.operation = 'POWER'; pw.inputs[1].default_value = 1.7; L.new(lw.outputs[1], pw.inputs[0]); mx = N.new('ShaderNodeMixShader'); L.new(pw.outputs[0], mx.inputs[0]); L.new(t.outputs[0], mx.inputs[1]); L.new(em.outputs[0], mx.inputs[2]); fz = N.new('ShaderNodeMixShader'); fz.inputs[0].default_value = 0.10; L.new(mx.outputs[0], fz.inputs[1]); L.new(g.outputs[0], fz.inputs[2]); L.new(fz.outputs[0], out.inputs[0])
    o.data.materials.append(m); snap('bubble', EYE, 2.08, 420); clear([o])

def cloud(i, seed, W=9.0, H=4.2, n=26):
    """a real volume: heaped puffs eaten into by noise, sun from the upper left, blue in its own shade"""
    for o in [o for o in sc.objects if o.type == 'LIGHT']: bpy.data.objects.remove(o)
    l = bpy.data.lights.new('s', 'SUN'); l.energy = 9.5; l.angle = 0.12; l.color = (1, 0.90, 0.78); o = bpy.data.objects.new('s', l); sc.collection.objects.link(o); o.rotation_euler = (Vector((0.55, 0.62, -0.85))).to_track_quat('-Z', 'Y').to_euler()
    r = np.random.default_rng(seed); balls = []
    for k in range(n): t = r.uniform(-1, 1); hgt = (1 - t * t) ** 0.8; R = r.uniform(0.45, 1.15) * (0.55 + 0.6 * hgt); balls.append((t * W * 0.40, r.uniform(-0.5, 0.5), -H * 0.22 + r.uniform(0, 1) ** 1.3 * hgt * H * 0.42, R))
    bpy.ops.mesh.primitive_cube_add(size=1); box = bpy.context.object; box.scale = (W * 1.1, 3.6, H * 1.15); bpy.ops.object.transform_apply(scale=True)
    m = bpy.data.materials.new('Cloud'); m.use_nodes = True; N, L = m.node_tree.nodes, m.node_tree.links; N.remove(N['Principled BSDF']); out = N['Material Output']; geo = N.new('ShaderNodeNewGeometry'); prev = None
    for x, y, z, R in balls:
        d = N.new('ShaderNodeVectorMath'); d.operation = 'DISTANCE'; d.inputs[1].default_value = (x, y, z); L.new(geo.outputs['Position'], d.inputs[0]); q = N.new('ShaderNodeMath'); q.operation = 'MULTIPLY_ADD'; q.inputs[1].default_value = -1 / R; q.inputs[2].default_value = 1.0; L.new(d.outputs['Value'], q.inputs[0])
        if prev is None: prev = q
        else: mxx = N.new('ShaderNodeMath'); mxx.operation = 'SMOOTH_MAX'; mxx.inputs[2].default_value = 0.28; L.new(prev.outputs[0], mxx.inputs[0]); L.new(q.outputs[0], mxx.inputs[1]); prev = mxx
    ns = N.new('ShaderNodeTexNoise'); ns.inputs['Scale'].default_value = 1.15; ns.inputs['Detail'].default_value = 8; ns.inputs['Roughness'].default_value = 0.6; L.new(geo.outputs['Position'], ns.inputs['Vector'])
    er = N.new('ShaderNodeMath'); er.operation = 'MULTIPLY_ADD'; er.inputs[1].default_value = 1.5; er.inputs[2].default_value = -0.82; L.new(ns.outputs[0], er.inputs[0]); sm = N.new('ShaderNodeMath'); sm.operation = 'ADD'; L.new(prev.outputs[0], sm.inputs[0]); L.new(er.outputs[0], sm.inputs[1])
    mr = N.new('ShaderNodeMapRange'); mr.interpolation_type = 'SMOOTHSTEP'; mr.inputs[1].default_value = 0.02; mr.inputs[2].default_value = 0.42; mr.inputs[4].default_value = 9.0; L.new(sm.outputs[0], mr.inputs[0])
    v = N.new('ShaderNodeVolumePrincipled'); v.inputs['Color'].default_value = (0.985, 0.985, 0.99, 1); v.inputs['Anisotropy'].default_value = 0.25; v.inputs['Emission Color'].default_value = (0.70, 0.80, 1.0, 1); L.new(mr.outputs[0], v.inputs['Density']); e = N.new('ShaderNodeMath'); e.operation = 'MULTIPLY'; e.inputs[1].default_value = 0.035; L.new(mr.outputs[0], e.inputs[0]); L.new(e.outputs[0], v.inputs['Emission Strength']); L.new(v.outputs[0], out.inputs['Volume'])
    box.data.materials.clear(); box.data.materials.append(m); sc.cycles.volume_bounces = 5; sc.cycles.max_bounces = 8; s0 = sc.cycles.samples; sc.cycles.samples = int(os.environ.get('CSPP', 36)); snap(f'cloud_{i}', (0, -14, 1.2), W * 1.12, 1000, w=1, h=0.5); sc.cycles.samples = s0; clear([box])
def clouds():
    for i, (s, W, H, n) in enumerate(((3, 9, 4.2, 26), (11, 9, 3.4, 22), (29, 7.4, 3.8, 18))): cloud(i, s, W, H, n)


# ---------------------------------------------------------------- pictures for the kitchen games
def lerp3(stops, t):
    """colour along a list of (position, rgb), t an array"""
    xs = [a for a, _ in stops]; return np.stack([np.interp(t, xs, [c[i] for _, c in stops]) for i in range(3)], -1)
def fbm(P, k, seed=0.0, oct=5, h=0.9): return np.array([mnoise.fractal(Vector((p[0] * k + seed, p[1] * k - seed, p[2] * k + seed * 2)), h, 2.1, oct) for p in P])

#          a (streaks)         b (the other)       both together        ribs   gloss
MIXES = {'butter': ((0.97, 0.95, 0.90), (0.98, 0.72, 0.24), (0.97, 0.87, 0.62), 0.05, 0.30), 'yolk': ((0.97, 0.87, 0.62), (0.97, 0.46, 0.04), (0.97, 0.80, 0.42), 0.045, 0.34),
         'whip': ((0.99, 0.97, 0.93), (0.95, 0.92, 0.86), (1.0, 0.975, 0.93), 0.15, 0.30), 'lemon': ((0.98, 0.96, 0.92), (0.98, 0.74, 0.12), (0.99, 0.91, 0.60), 0.05, 0.42),
         'choux': ((0.90, 0.80, 0.60), (0.96, 0.58, 0.12), (0.93, 0.72, 0.34), 0.07, 0.42), 'honey': ((0.95, 0.88, 0.74), (0.84, 0.42, 0.05), (0.90, 0.64, 0.26), 0.035, 0.46)}
def mixture(kind, t):
    n = 320; y, x = np.mgrid[-1:1:n * 1j, -1:1:n * 1j]; r = np.hypot(x, y); a = np.arctan2(y, x); m = r <= 1.0; A, B_, M_, ribs, gloss = MIXES[kind]
    sw = a + (3.4 * t + 0.6) * np.log(r + 0.22) * 2.2; q = np.stack([np.cos(sw) * r, np.sin(sw) * r, np.zeros_like(r)], -1).reshape(-1, 3)
    f = fbm(q, 3.1, 4.5, 6).reshape(x.shape); st = np.clip(f * (2.6 - 1.9 * t) + 0.45, 0, 1); st = st * st * (3 - 2 * st)
    c = np.array(A) * st[..., None] + np.array(B_) * (1 - st[..., None]); k = t ** 0.8; c = c * (1 - k) + np.array(M_) * (0.97 + 0.05 * st[..., None]) * k
    lumps = fbm(np.stack([x, y, 0 * x], -1).reshape(-1, 3), 4.6, 2.0, 6).reshape(x.shape); wet = kind in ('whip',)
    rib = (np.abs(np.cos(sw * 2.5 + r * 7)) ** 0.7 - 0.5) * ribs * (t if not wet else t ** 1.6) * np.clip(r * 4, 0, 1) * np.clip((1 - r) * 5, 0, 1)
    z = (0.02 if wet else 0.15) * lumps * (1 - t) ** 1.1 * st + rib - 0.09 * (1 - r * r) * t + 0.08 * r ** 6
    if wet: z += 0.40 * t ** 3 * np.exp(-((x - 0.10 * np.exp(-r * 3)) ** 2 + y * y) / 0.035) + 0.05 * lumps * t ** 2                          # it stands up in a peak at the end
    if kind == 'butter': z += 0.10 * (1 - t) * (st > 0.5) * np.clip((0.75 - r) * 4, 0, 1)
    idx = np.arange(n * n).reshape(n, n); g = m[:-1, :-1] & m[1:, 1:] & m[:-1, 1:] & m[1:, :-1]; F = np.stack([idx[:-1, :-1][g], idx[:-1, 1:][g], idx[1:, 1:][g], idx[1:, :-1][g]], 1)
    return grid_mesh('Mix', np.stack([x, y, z], -1).reshape(-1, 3), F, c.reshape(-1, 3), (mat('Mix', (1, 1, 1), 0.70 - gloss * t, 0.25, (30, 0.22, 0.02), attr=True),))
def mixes(only=None):
    rig(8); g = U.ground(); obs = imported('props', 'Prop_Bowl', 3.1); bpy.context.view_layer.update(); hz = max((o.matrix_world @ Vector(b)).z for o in obs if o.type == 'MESH' for b in o.bound_box)
    for kind in only or MIXES:
        for i, t in enumerate((0.0, 0.34, 0.7, 1.0)): b = mixture(kind, t); b.scale = (1.17, 1.17, 1.0); b.location.z = hz * 0.62; snap(f'{kind}_{i}', (0, -3.4, 14), 3.7, 576); clear([b])
    clear(obs); clear([g])

DOUGH = (0.82, 0.56, 0.27)
def sphere(n=6):
    bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=n, radius=1); o = bpy.context.object; P = np.empty(len(o.data.vertices) * 3); o.data.vertices.foreach_get('co', P); bpy.ops.object.shade_smooth(); return o, P.reshape(-1, 3)
def paint(o, P, col, m):
    o.data.vertices.foreach_set('co', P.ravel()); a = o.data.attributes.new('Col', 'FLOAT_COLOR', 'POINT'); a.data.foreach_set('color', np.c_[np.clip(col, 0, 1.2), np.ones(len(col))].astype(np.float32).ravel()); o.data.materials.append(m); o.data.update(); return o
def dough():
    """kneading: crumbs that hardly hold together, to a cushion as smooth as a cheek"""
    rig(8); g = U.ground()
    for i, t in enumerate((0.0, 0.36, 0.7, 1.0)):
        o, P = sphere(7); D = P.copy(); f = fbm(D, 1.7, 3.1, 7, 0.75); f2 = fbm(D, 5.2, 9.0, 6, 0.6); fold = np.abs(fbm(D, 1.15, 14.2, 3)); crease = np.exp(-(fold / 0.035) ** 2)
        R = 1 + (0.20 * f + 0.10 * f2) * (1 - t) ** 1.3 - crease * 0.13 * (1 - t) ** 0.7 + 0.018 * f * t; Z = np.array([1.0, 1.0, 0.70 + 0.03 * t]); Q = D * R[:, None] * Z; lo = -0.50; Q[:, 2] = np.where(Q[:, 2] < lo, lo + (Q[:, 2] - lo) * 0.14, Q[:, 2]); Q[:, 2] -= Q[:, 2].min()
        flour = np.clip(f2 * 1.8 + 0.15, 0, 1) * (0.55 * (1 - t) + 0.10) * np.clip(D[:, 2] + 0.5, 0, 1); col = np.array(DOUGH) * (1 - 0.34 * crease[:, None] * (1 - t)) * (0.97 + 0.07 * f[:, None]); col = col * (1 - flour[:, None]) + np.array([0.97, 0.93, 0.85]) * flour[:, None]
        paint(o, Q, col, mat('Dough', (1, 1, 1), 0.66 - 0.12 * t, 0.3, (34, 0.35 * (1 - t) + 0.10, 0.02), attr=True)); parts = [o]; r = np.random.default_rng(3)
        for k in range(int(16 * (1 - t))):
            q, T = sphere(3); a, d, w = r.uniform(0, 6.28), r.uniform(1.12, 1.55), r.uniform(0.03, 0.10); T = T * (1 + 0.35 * fbm(T, 1.6, k * 3.0, 3))[:, None] * w; T += [math.cos(a) * d, math.sin(a) * d * 0.8, w * 0.7]; paint(q, T, np.tile(np.array(DOUGH) * 1.02, (len(T), 1)), o.data.materials[0]); parts.append(q)
        snap(f'dough_{i}', (0, -10, 7.4), 3.35, 576, look=(0, 0, 0.55)); clear(parts)
    clear([g])

def field(z, col, inside, span, material, base=0.0):
    """a height field with a skirt down to the table: a biscuit, a slab, a cake"""
    n = z.shape[0]; y, x = np.mgrid[-1:1:n * 1j, -1:1:n * 1j] * span; idx = np.arange(n * n).reshape(n, n); g = inside[:-1, :-1] | inside[1:, 1:] | inside[:-1, 1:] | inside[1:, :-1]
    F = np.stack([idx[:-1, :-1][g], idx[:-1, 1:][g], idx[1:, 1:][g], idx[1:, :-1][g]], 1); used = np.unique(F); re = -np.ones(n * n, int); re[used] = np.arange(len(used)); P = np.stack([x, y, np.where(inside, z, base)], -1).reshape(-1, 3)
    return grid_mesh('Field', P[used], re[F], col.reshape(-1, 3)[used], (material,))
def rounding(d, w, h): k = np.clip(d / w, 0, 1); return h * np.sqrt(np.clip(1 - (1 - k) ** 2, 0, 1))

def slab():
    """rolling: the same dough, thick to thin"""
    rig(8); g = U.ground(); n = 420; span = 1.75; y, x = np.mgrid[-1:1:n * 1j, -1:1:n * 1j] * span; P = np.stack([x, y, 0 * x], -1).reshape(-1, 3); f = fbm(P, 1.4, 2.0, 5).reshape(n, n); f2 = fbm(P, 7.0, 5.0, 5).reshape(n, n); a = np.arctan2(y, x); r = np.hypot(x, y)
    for i, (h, R) in enumerate(((0.62, 0.86), (0.36, 1.12), (0.20, 1.40), (0.10, 1.60))):
        edge = R * (1 + 0.022 * np.sin(a * 3 + 1) + 0.016 * np.sin(a * 7 + 2) + 0.03 * fbm(np.stack([np.cos(a), np.sin(a), 0 * a], -1).reshape(-1, 3), 3.2, 1.0, 4).reshape(n, n)); d = edge - r; z = rounding(d, h * 0.55, h) + f * 0.012
        fl = np.clip(f2 * 2.2 - 0.1, 0, 1) * 0.42 * np.clip((z / h - 0.75) * 5, 0.10, 1); col = np.array(DOUGH) * (1 + 0.05 * f[..., None]); col = col * (1 - fl[..., None]) + np.array([0.98, 0.94, 0.86]) * fl[..., None]
        o = field(z, col, d > 0, span, mat('Slab', (1, 1, 1), 0.64, 0.3, (30, 0.12, 0.02), attr=True)); snap(f'slab_{i}', (0, -10, 7.4), 3.5, 576, look=(0, 0, 0.15)); clear([o])
    clear([g])

BAKED = [(0.0, (0.95, 0.78, 0.50)), (0.5, (0.93, 0.68, 0.34)), (1.0, (0.80, 0.44, 0.15)), (1.35, (0.50, 0.21, 0.065)), (1.8, (0.13, 0.055, 0.028)), (2.4, (0.035, 0.022, 0.018))]
def bakes(only=None):
    """in the oven: raw, gold, brown, gone. The edges always go first."""
    rig(8); g = U.ground(); n = 460; span = 1.6; y, x = np.mgrid[-1:1:n * 1j, -1:1:n * 1j] * span; P = np.stack([x, y, 0 * x], -1).reshape(-1, 3); f = fbm(P, 2.2, 3.0, 6).reshape(n, n); f2 = fbm(P, 11.0, 6.0, 5).reshape(n, n); r = np.hypot(x, y); a = np.arctan2(y, x)
    circ = lambda cx, cy, rx, ry=None: (1 - np.hypot((x - cx) / rx, (y - cy) / (ry or rx))) * min(rx, ry or rx); smax = lambda p, q, k: np.logaddexp(p / k, q / k) * k; dot = lambda cx, cy, rx, ry, w=0.03: np.clip(circ(cx, cy, rx, ry) / w, 0, 1)
    def bear():
        d = smax(smax(circ(0, -0.10, 1.14, 1.0), circ(-0.80, 0.78, 0.40), 0.03), circ(0.80, 0.78, 0.40), 0.03); z = rounding(d, 0.16, 0.24); z += rounding(circ(0, -0.36, 0.42, 0.31), 0.12, 0.10); ears = np.maximum(circ(-0.80, 0.80, 0.21), circ(0.80, 0.80, 0.21)); z -= np.clip(ears / 0.08, 0, 1) * 0.05
        ink = np.maximum.reduce([dot(-0.40, 0.03, 0.085, 0.10), dot(0.40, 0.03, 0.085, 0.10), dot(0, -0.24, 0.115, 0.08)]); m = np.abs(np.hypot(np.abs(x) - 0.10, y + 0.36) - 0.10); ink = np.maximum(ink, np.clip((0.026 - m) / 0.012, 0, 1) * (y < -0.36)); return d, z + ink * 0.02, ink
    def hog():
        d = smax(circ(0.16, 0, 1.10, 0.92), circ(-0.86, -0.22, 0.52, 0.36), 0.08); z = rounding(d, 0.62, 0.66); back = np.clip((x + 0.50 - 0.2 * y) * 6, 0, 1); q = np.cos(x * 15 + np.round(y * 4.4) * 1.7) * np.cos(y * 13.8); z += back * np.clip(q, 0, 1) ** 1.5 * 0.20 * np.clip(d * 5, 0, 1)
        ink = np.maximum(dot(-0.62, 0.02, 0.07, 0.085), dot(-1.30, -0.22, 0.11, 0.10)); return d, z + ink * 0.03, ink
    def puff():
        d = circ(0, 0, 1.18) + 0.022 * np.sin(a * 5 + 1) + 0.018 * np.sin(a * 8); z = rounding(d, 0.95, 0.98) * (1 + 0.05 * f); cr = np.abs(fbm(P, 2.6, 8.0, 3).reshape(n, n)); k = np.exp(-(cr / 0.045) ** 2) * np.clip(d * 2.5, 0, 1); return d, z - k * 0.09 + f2 * 0.02, -k
    def tart():
        fl = 0.045 * np.abs(np.sin(a * 14)); d = 1.30 - fl - r; wall = np.clip((0.20 - np.abs(d - 0.12)) / 0.05, 0, 1); z = np.where(d > 0.24, 0.10, 0.0) + rounding(d, 0.05, 0.42) * np.clip((0.27 - d) / 0.06, 0, 1); z = np.maximum(z, np.where(d > 0, 0.10, 0)); holes = np.maximum(0, np.cos(x * 15) * np.cos(y * 15) - 0.93) * 14; return d, z - np.clip(holes, 0, 1) * 0.05 * (d > 0.3) + f * 0.012, np.clip(holes, 0, 1) * 0.0
    def cake():
        q = np.maximum.reduce([np.abs(x * math.cos(t) + y * math.sin(t)) for t in (math.pi / 6, math.pi / 2, math.pi * 5 / 6)]); d = 1.12 - q; z = rounding(d, 0.34, 0.62) + 0.10 * np.clip(1 - r, 0, 1) + f * 0.015
        s3 = 0.44; hx = np.stack([np.cos(2 * math.pi / s3 * (x * math.cos(t) + y * math.sin(t))) for t in (0, 2 * math.pi / 3, 4 * math.pi / 3)]).sum(0); return d, z + np.clip(hx, -1.5, 3) * 0.016 * np.clip(d * 5, 0, 1), 0 * x
    for name, fn in (('bear', bear), ('hog', hog), ('puff', puff), ('tart', tart), ('cake', cake)):
        if only and name not in only: continue
        d, z, ink = fn(); inside = d > 0; e = np.exp(-np.clip(d, 0, 9) / 0.16); top = np.clip(z / z.max(), 0, 1)
        for i, b in enumerate((0.0, 0.78, 1.28, 1.95)):
            T = b * (1 + 0.32 * e * (name != 'puff') + 0.20 * top * (name in ('puff', 'hog', 'cake')) + 0.16 * f + 0.10 * f2) if b else 0.05 * np.ones_like(d); col = lerp3(BAKED, T) * (1 + 0.05 * f2[..., None]); pos = np.clip(ink, 0, 1)[..., None]; neg = np.clip(-ink, 0, 1)[..., None]; col = col * (1 - pos) + np.array([0.055, 0.026, 0.018]) * pos; col = col * (1 - neg * 0.1) + np.array([0.05, 0.035, 0.012]) * neg * (0.4 if b < 1.5 else 0)
            o = field(z, col, inside, span, mat('Baked', (1, 1, 1), 0.62 if b else 0.5, 0.22, (30, 0.45, 0.02), attr=True)); snap(f'bake_{name}_{i}', (0, -7.4, 10.4), 3.15, 480, look=(0, 0, 0.25)); clear([o])
    clear([g])

DORA = os.path.join(U.SRC, '../dora') + '/'
def dora_mat(face, big=1.0, off=(0.0, 0.0), skin_='skin.png'):
    """his skin is a photographed one, the face is two dots and a line of piped chocolate (tools/ui/dora.py)"""
    m = mat('Dora', (1, 1, 1), 0.46, 0.18, radius=(0.10, 0.04, 0.015)); N, L = m.node_tree.nodes, m.node_tree.links; p = N['Principled BSDF']; new = lambda t, **k: (lambda n: [setattr(n, a, b) for a, b in k.items()] and n or n)(N.new(t))
    def math_(op, a, b=None, c=None):
        n = N.new('ShaderNodeMath'); n.operation = op
        for i, v in enumerate((a, b, c)):
            if v is None: continue
            if isinstance(v, (int, float)): n.inputs[i].default_value = v
            else: L.new(v, n.inputs[i])
        return n.outputs[0]
    def mix(f, a, b, blend='MIX'):
        n = N.new('ShaderNodeMix'); n.data_type = 'RGBA'; n.blend_type = blend; f = f if not isinstance(f, (int, float)) else f
        if isinstance(f, (int, float)): n.inputs[0].default_value = f
        else: L.new(f, n.inputs[0])
        for i, v in ((6, a), (7, b)):
            if isinstance(v, tuple): n.inputs[i].default_value = (*v, 1)
            else: L.new(v, n.inputs[i])
        return n.outputs[2]
    at = lambda k: (lambda n: (setattr(n, 'attribute_name', k), n)[1])(N.new('ShaderNodeAttribute')); col, msk = at('Col').outputs['Color'], N.new('ShaderNodeSeparateColor'); L.new(at('Mask').outputs['Color'], msk.inputs[0]); sk, bean = msk.outputs[0], msk.outputs[1]
    tc = N.new('ShaderNodeTexCoord'); sp = N.new('ShaderNodeSeparateXYZ'); L.new(tc.outputs['Object'], sp.inputs[0]); uv = N.new('ShaderNodeCombineXYZ'); L.new(math_('MULTIPLY_ADD', sp.outputs[0], 0.5, 0.5), uv.inputs[0]); L.new(math_('MULTIPLY_ADD', sp.outputs[2], 0.5, 0.5), uv.inputs[1])
    uf = N.new('ShaderNodeCombineXYZ'); L.new(math_('MULTIPLY_ADD', sp.outputs[0], 0.5 / big, 0.5 - 0.5 * off[0] / big), uf.inputs[0]); L.new(math_('MULTIPLY_ADD', sp.outputs[2], 0.5 / big, 0.5 - 0.5 * off[1] / big), uf.inputs[1])
    img = lambda f, u=uv: (lambda n: (setattr(n, 'image', bpy.data.images.load(DORA + f, check_existing=True)), setattr(n, 'extension', 'EXTEND'), setattr(n.image.colorspace_settings, 'name', 'Non-Color'), L.new(u.outputs[0], n.inputs[0]), n)[4])(N.new('ShaderNodeTexImage'))
    skin = img(skin_).outputs[0]; dbl = N.new('ShaderNodeVectorMath'); dbl.operation = 'SCALE'; dbl.inputs[3].default_value = 2.0; L.new(skin, dbl.inputs[0]); c = mix(sk, col, mix(1.0, col, dbl.outputs[0], 'MULTIPLY')); front = math_('LESS_THAN', sp.outputs[1], -0.1); ink = None
    lum = N.new('ShaderNodeRGBToBW'); L.new(skin, lum.inputs[0]); h = math_('MULTIPLY', lum.outputs[0], math_('MULTIPLY', sk, 0.9))
    if face:
        fs = N.new('ShaderNodeSeparateColor'); L.new(img('face.png', uf).outputs[0], fs.inputs[0]); ink, thick = math_('MULTIPLY', fs.outputs[0], front), math_('MULTIPLY', fs.outputs[1], front); smooth = math_('SUBTRACT', 1.0, ink); c = mix(math_('MULTIPLY', math_('MULTIPLY', fs.outputs[2], front), 0.55), c, mix(1.0, c, (0.42, 0.25, 0.16), 'MULTIPLY')); c = mix(ink, c, (0.082, 0.0215, 0.0062))
        for k_ in ('Specular Tint', 'Coat Tint'): L.new(mix(ink, (1, 1, 1), (1.0, 0.70, 0.48)), p.inputs[k_])          # the shine on chocolate is warm, never grey
        L.new(math_('MULTIPLY_ADD', ink, -0.24, 0.5), p.inputs['Specular IOR Level'])
    n = N.new('ShaderNodeTexNoise'); n.inputs['Scale'].default_value = 17; n.inputs['Detail'].default_value = 7; n.inputs['Roughness'].default_value = 0.62; L.new(tc.outputs['Object'], n.inputs['Vector']); h = math_('ADD', h, math_('MULTIPLY', n.outputs[0], math_('MULTIPLY_ADD', sk, -0.62, 0.70)))
    if face: h = math_('ADD', math_('MULTIPLY', h, smooth), math_('MULTIPLY', thick, 2.7))          # chocolate lies smooth over the pores, rounded at its edge
    b = N.new('ShaderNodeBump'); b.inputs['Strength'].default_value = 0.62; b.inputs['Distance'].default_value = 0.026; L.new(h, b.inputs['Height']); L.new(b.outputs[0], p.inputs['Normal']); L.new(c, p.inputs['Base Color'])
    ro = math_('ADD', math_('MULTIPLY_ADD', sk, -0.30, 0.74), math_('MULTIPLY', bean, -0.42)); L.new(ro if ink is None else math_('MULTIPLY', ro, math_('MULTIPLY_ADD', ink, -0.45, 1.0)), p.inputs['Roughness']); ct = math_('MULTIPLY_ADD', sk, 0.26, math_('MULTIPLY', bean, 0.4)); L.new(ct if ink is None else math_('ADD', math_('MULTIPLY', ct, smooth), math_('MULTIPLY', ink, 0.45)), p.inputs['Coat Weight']); L.new(math_('MULTIPLY', math_('SUBTRACT', 1.0, ink), 0.18), p.inputs['Subsurface Weight']) if ink is not None else None; L.new(math_('MULTIPLY_ADD', ink, -0.17, 0.30), p.inputs['Coat Roughness']) if ink else setattr(p.inputs['Coat Roughness'], 'default_value', 0.30)
    return m

def dora(pose, face, big=1.0, **k):
    d = np.load(DORA + f'pose_{pose}.npz'); o = grid_mesh('Dora', d['P'], d['F'], d['C']); a = o.data.attributes.new('Mask', 'FLOAT_COLOR', 'POINT'); a.data.foreach_set('color', np.c_[d['M'], np.ones(len(d['M']))].astype(np.float32).ravel()); o.data.materials.append(dora_mat(face, big, **k)); return o

def turn(o, yaw=0, lean=0, roll=0, at=(0, 0, 0), sq=1.0):
    R = math.radians; o.rotation_euler = (Matrix.Rotation(R(yaw), 3, 'Z') @ Matrix.Rotation(R(lean), 3, 'X') @ Matrix.Rotation(R(roll), 3, 'Y')).to_euler(); o.location = at; o.scale = (2 - sq, 1, sq); bpy.context.view_layer.update()

SHOTS = os.environ.get('SHOTS', '').split(',') if os.environ.get('SHOTS') else None
def stirrers():
    """what stands in the pot of the whisk gauge: a balloon whisk and a spatula, leaning to the upper right, the working end at the lower left"""
    def mat(rgb, rough, metal=0.0, img=None, coat=0.0):
        m = bpy.data.materials.new('st'); m.use_nodes = True; b = m.node_tree.nodes['Principled BSDF']; b.inputs['Base Color'].default_value = (*rgb, 1); b.inputs['Roughness'].default_value = rough; b.inputs['Metallic'].default_value = metal; b.inputs['Coat Weight'].default_value = coat
        if img: N = m.node_tree; t = N.nodes.new('ShaderNodeTexImage'); t.image = bpy.data.images.load(os.path.join(U.ROOT, 'assets_src', 'textures', img)); t.projection = 'BOX'; t.projection_blend = 0.3; c = N.nodes.new('ShaderNodeTexCoord'); v = N.nodes.new('ShaderNodeMapping'); v.inputs['Scale'].default_value = (0.8, 0.8, 0.8); v.inputs['Rotation'].default_value = (0, math.pi / 2, 0); x = N.nodes.new('ShaderNodeMix'); x.data_type = 'RGBA'; x.blend_type = 'MULTIPLY'; x.inputs[0].default_value = 1.0; x.inputs[7].default_value = (*rgb, 1); N.links.new(c.outputs['Object'], v.inputs[0]); N.links.new(v.outputs[0], t.inputs[0]); N.links.new(t.outputs[0], x.inputs[6]); N.links.new(x.outputs[2], b.inputs['Base Color'])
        return m
    wood, teal, gold, wire, red = mat((1.0, 0.80, 0.52), 0.5, img='teak_veneer/diff.jpg'), mat((0.02, 0.36, 0.38), 0.28, coat=0.4), mat((0.95, 0.60, 0.20), 0.28, 1.0), mat((0.36, 0.37, 0.40), 0.20, 1.0), mat((0.72, 0.075, 0.055), 0.42)
    def lathe(pts, m, seg=40, sy=1.0):
        me = bpy.data.meshes.new('l'); V = [(r * math.cos(6.28318 * k / seg), r * sy * math.sin(6.28318 * k / seg), z) for r, z in pts for k in range(seg)]; F = [(i * seg + k, i * seg + (k + 1) % seg, (i + 1) * seg + (k + 1) % seg, (i + 1) * seg + k) for i in range(len(pts) - 1) for k in range(seg)]
        me.from_pydata(V, [], F); [setattr(q, 'use_smooth', True) for q in me.polygons]; me.materials.append(m); o = bpy.data.objects.new('l', me); sc.collection.objects.link(o); o.parent = root; return o
    def handle(z0): return [lathe([(0.001, z0), (0.10, z0 + 0.005), (0.125, z0 + 0.05), (0.125, z0 + 0.20), (0.10, z0 + 0.235), (0.001, z0 + 0.24)], gold), lathe([(0.001, z0 + 0.2), (0.115, z0 + 0.21), (0.150, z0 + 0.40), (0.158, z0 + 0.62), (0.135, z0 + 0.80), (0.001, z0 + 0.81)], wood), lathe([(0.001, z0 + 0.78), (0.140, z0 + 0.785), (0.152, z0 + 0.84), (0.140, z0 + 0.895), (0.001, z0 + 0.90)], teal), lathe([(0.001, z0 + 0.88), (0.132, z0 + 0.885), (0.148, z0 + 1.10), (0.150, z0 + 1.26), (0.118, z0 + 1.39), (0.055, z0 + 1.45), (0.001, z0 + 1.46)], wood)]
    for nm in ('whisk_in', 'spat_in'):
        rig(6, 1.15); root = bpy.data.objects.new('root', None); sc.collection.objects.link(root); obs = []
        if nm[0] == 'w':
            for k in range(6):
                cu = bpy.data.curves.new('w', 'CURVE'); cu.dimensions = '3D'; cu.bevel_depth = 0.0185; cu.bevel_resolution = 4; sp = cu.splines.new('NURBS'); q = [(0.055, 1.10), (0.10, 0.86), (0.35, 0.52), (0.44, 0.24), (0.30, 0.02), (0.0, -0.035), (-0.30, 0.02), (-0.44, 0.24), (-0.35, 0.52), (-0.10, 0.86), (-0.055, 1.10)]; sp.points.add(len(q) - 1); f = 1 - 0.05 * (k % 3)
                for i, (r, z) in enumerate(q): sp.points[i].co = (r * f, 0, z + 0.03 * (k % 3), 1)
                sp.order_u = 4; sp.use_endpoint_u = True; sp.resolution_u = 10; cu.materials.append(wire); o = bpy.data.objects.new('w', cu); sc.collection.objects.link(o); o.parent = root; o.rotation_euler = (0, 0, math.pi * k / 6 + 0.2); obs.append(o)
            obs += handle(0.98)
        else:
            bpy.ops.mesh.primitive_cube_add(size=1); o = bpy.context.object; o.scale = (0.62, 0.13, 0.86); o.location = (0, 0, 0.40); bpy.ops.object.transform_apply(location=False, scale=True); v = o.modifiers.new('b', 'BEVEL'); v.width = 0.055; v.segments = 6; o.data.materials.append(red); [setattr(q, 'use_smooth', True) for q in o.data.polygons]; o.parent = root; obs.append(o)
            for q in o.data.vertices: q.co.x *= 1.0 if q.co.z < 0 else 0.78; q.co.z -= 0.16 if q.co.z < 0 and q.co.x > 0 else 0
            obs += handle(0.80)
        root.rotation_euler = (math.radians(-24), math.radians(42), 0); bpy.context.view_layer.update(); tip = root.matrix_world @ Vector((0, 0, 0.12)); snap(nm, (tip.x + 0.3 * 2.75, -12, tip.z + 0.3 * 2.75), 2.75, 512, look=(tip.x + 0.3 * 2.75, 0, tip.z + 0.3 * 2.75)); clear([*obs, root])

def pointer():
    """the mouse pointer: a dorayaki cut to an arrow, the one face on it, nothing else"""
    from bpy_extras.object_utils import world_to_camera_view
    rig(6); o = dora('mouse', True, 1.0, off=(-0.16, 0.13), skin_='skin2.png'); turn(o, -15, 0, 0); snap('mouse', (0, -12, 2.2), 2.5, 512, look=(0.0, 0, 0.0))
    P = np.array([world_to_camera_view(sc, sc.camera, o.matrix_world @ v.co)[:2] for v in o.data.vertices]); q = P[np.argmin(P[:, 0] - P[:, 1])]; print('HOT', round(float(q[0]) * 100, 1), round(100 - float(q[1]) * 100, 1), flush=True)

def chase():
    """the loading screen: one runs after the other, who rolls away like a wheel and finds it very funny"""
    rig(6); S = math.sin
    def shot(name, pose, **k):
        if SHOTS and name not in SHOTS: return
        o = dora(pose, True, 1.26); turn(o, **k); snap(name, (0, -12, 1.6), 3.3 if name[1] == 'u' else 2.6, 288 if name[1] == 'u' else 224, look=(0, 0, 0.02)); clear([*o.children, o])
    for i in range(10): a = 2 * math.pi * i / 10; shot(f'run_{i:02d}', f'run{i}', yaw=36, lean=9 + 3 * S(2 * a), roll=7 * math.cos(a), at=(0, 0, 0.02 + 0.15 * abs(S(a + 0.4))), sq=1 + 0.055 * S(2 * a + 0.6))
    shot('run_10', 'trip', yaw=38, lean=30, roll=6, at=(0, 0, 0.2)); shot('run_11', 'sit', yaw=32, lean=-12, roll=-5, at=(0, 0, -0.19), sq=0.95)
    for i in range(16): shot(f'roll_{i:02d}', 'roll', yaw=26, roll=360 * i / 16)

for k in want:
    if k in globals() and callable(globals()[k if k != 'egg' else 'eggs']): globals()[k if k != 'egg' else 'eggs']()
    elif k == 'egg': eggs()
    elif k.startswith('i:'): icons(k[2:].split(','))
    elif ':' in k: globals()[k.split(':')[0]](k.split(':')[1].split(','))
