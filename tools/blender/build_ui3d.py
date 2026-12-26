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

def snap(name, eye, span, px, look=(0, 0, 0), ortho=True, w=1, h=1):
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
         ('cutter', 'props', 'Prop_CutterBear', (50, 0, 0)), ('tray', 'props', 'Prop_Tray', (28, 0, 25)), ('scale', 'props', 'Prop_Scale', (0, 0, 20)), ('plate', 'props', 'Prop_PlateRinka', (32, 0, 0)), ('basket', 'props', 'Prop_Basket', (0, 0, 20)), ('board_', 'props', 'Prop_Board', (30, 0, 20)), ('skewer', 'props', 'Prop_Skewer', (0, 0, 45))]
def icons(only=None):
    rig(8)
    for name, glb, prop, rot in ICONS:
        if only and name not in only: continue
        try: obs = imported(glb, prop, 2.0, rot)
        except StopIteration: print('MISSING', prop, flush=True); continue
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

for k in want:
    if k in globals() and callable(globals()[k if k != 'egg' else 'eggs']): globals()[k if k != 'egg' else 'eggs']()
    elif k == 'egg': eggs()
    elif k.startswith('i:'): icons(k[2:].split(','))
