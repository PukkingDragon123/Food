"""Two sets for Decorate & Customize:  stall.glb (Daifuku's night stall) and toolshelf.glb (the tool wall at home).
    blender -b --factory-startup --python tools/blender/build_stall.py -- stall|shelf
Metres, Z up, the customer stands at -Y. Boards are sawn one by one: cupped, worn at the edges, none of them straight.
"""
import sys, os, math
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy, bmesh
import numpy as np
from mathutils import Vector, Matrix, noise
from blib import *
from craft import jitter
WHAT = sys.argv[sys.argv.index('--') + 1] if '--' in sys.argv else 'stall'
reset(); R = np.random.default_rng(7)
M = dict(post=mat('StallPost', tex='oak_veneer_01', normal=0.9, tint=(0.33, 0.225, 0.160)), board=mat('StallBoard', tex='oak_veneer_02', normal=0.9, tint=(0.46, 0.335, 0.235)), pale=mat('StallPale', tex='white_oak_veneer', normal=0.8, tint=(0.80, 0.62, 0.42)), top=mat('StallTop', tex='oak_veneer_01', normal=0.8, tint=(0.58, 0.41, 0.28)), back=mat('StallBack', tex='oak_veneer_01', normal=0.9, tint=(0.235, 0.165, 0.120)),
         noren=mat('StallNoren', tex='rough_linen', normal=1.0, tint=(0.050, 0.080, 0.185)), white=mat('StallWhite', tex='rough_linen', normal=1.0, tint=(0.92, 0.87, 0.76)), red=mat('StallRed', tex='rough_linen', normal=1.0, tint=(0.56, 0.10, 0.07)), paper=mat('StallPaper', (0.96, 0.86, 0.66), 0.9), rib=mat('Bamboo', (0.42, 0.29, 0.16), 0.6), lac=mat('StallLacquer', (0.028, 0.018, 0.015), 0.32, coat=0.4, coat_rough=0.2), brass=mat('StallBrass', tex='metal_brushed', normal=0.4, tint=(0.80, 0.56, 0.24), metal=1.0), iron=mat('StallIron', (0.05, 0.045, 0.042), 0.55, 0.9), rope=mat('StallRope', (0.52, 0.38, 0.21), 0.95), washi=mat('StallWashi', (0.90, 0.84, 0.70), 0.95), bulb=mat('BulbWarm', (1, 0.9, 0.7), 0.3, emission=(1.0, 0.72, 0.40), emit_strength=6.0), wall=mat('Wall', (0.93, 0.89, 0.80), 0.9))

def grid(name, fn, nu, nv, m, uv=None, thick=0, smooth=True, flip=False):
    """a sheet from a function (u, v) -> point; uv in metres"""
    bm = bmesh.new(); L = bm.loops.layers.uv.new('UVMap'); P = [[bm.verts.new(fn(i / nu, j / nv)) for i in range(nu + 1)] for j in range(nv + 1)]
    for j in range(nv):
        for i in range(nu):
            q = ((i, j), (i + 1, j), (i + 1, j + 1), (i, j + 1)); q = q[::-1] if flip else q; f = bm.faces.new([P[b][a] for a, b in q]); f.smooth = smooth
            for l, (a, b) in zip(f.loops, q): l[L].uv = uv(a / nu, b / nv) if uv else (a / nu, b / nv)
    o = mesh_obj(name, bm); 
    if m: o.data.materials.append(m)
    if thick: solidify(o, thick, 0); apply_mods(o)
    return o
K = [0]
def plank(name, a, b, w, t, m, up=(0, 0, 1), wear=1.0, cup=0.0):
    """a sawn board from a to b: w wide, t thick, `up` is its face. Rounded by hands, dented, slightly cupped, end grain rough."""
    K[0] += 1; s = K[0] * 3.71; a, b = Vector(a), Vector(b); d = b - a; L = d.length; d.normalize(); up = Vector(up); up = (up - d * up.dot(d)).normalized(); sd = d.cross(up); n = max(6, int(L / 0.045)); prof = []; e = min(0.006, t * 0.32, w * 0.2)
    for (x, y) in ((-1, -1), (1, -1), (1, 1), (-1, 1)):
        for k in range(4): an = {(-1, -1): math.pi, (1, -1): 1.5 * math.pi, (1, 1): 0, (-1, 1): 0.5 * math.pi}[(x, y)] + k / 3 * math.pi / 2; prof.append((x * (w / 2 - e) + math.cos(an) * e, y * (t / 2 - e) + math.sin(an) * e))
        if y == 1 and x == 1: prof += [(w / 2 * (1 - 2 * q / 6) , t / 2) for q in range(1, 6)]
    c = len(prof); bm = bmesh.new(); UV = bm.loops.layers.uv.new('UVMap'); rings = []; per = [0]
    for i in range(c): p, q = prof[i], prof[(i + 1) % c]; per.append(per[-1] + math.hypot(q[0] - p[0], q[1] - p[1]))
    ds = sorted({0, 0.0012, 0.0035, 0.007, L, L - 0.0012, L - 0.0035, L - 0.007, *[0.012 + (L - 0.024) * k / n for k in range(n + 1)]}); n = len(ds) - 1
    for i in range(n + 1):
        q = ds[i] / L; r = []; h = min(ds[i], L - ds[i]) / 0.007; ins = 0.0055 * (1 - math.sqrt(max(0, 1 - (1 - h) ** 2))) if h < 1 else 0; ex, ey = 1 - 2 * ins / w, 1 - 1.3 * ins / t
        for (x, y) in prof:
            f = noise.noise(Vector((q * L * 3.1, x * 9, s))) * 0.0022 + noise.noise(Vector((q * L * 17, x * 30, s + 5 + y * 40))) * 0.0009; edge = max(0, abs(x) / (w / 2) - 0.75) * 4; bite = max(0, noise.noise(Vector((q * L * 9, s * 2, x * 3))) - 0.25) * 0.012 * edge * wear
            p = a + d * (q * L + noise.noise(Vector((x * 25, y * 25, s))) * 0.003 * (i in (0, n))) + sd * (x * ex + noise.noise(Vector((q * L * 1.3, s, 1))) * 0.003) + up * (y * ey + f * wear + cup * (1 - (2 * x / w) ** 2) - bite * (1 if y > 0 else -1) + noise.noise(Vector((q * L * 0.9, s, 7))) * 0.0025); r.append(bm.verts.new(p))
        rings.append(r)
    ou, ov = R.uniform(0, 5), R.uniform(0, 5)
    for i in range(n):
        for j in range(c):
            j2 = (j + 1) % c; f = bm.faces.new((rings[i][j], rings[i][j2], rings[i + 1][j2], rings[i + 1][j])); f.smooth = True
            for l, (u, v) in zip(f.loops, ((per[j], i), (per[j + 1], i), (per[j + 1], i + 1), (per[j], i + 1))): l[UV].uv = (ou + u * 1.6, ov + ds[v] * 0.9)
    for r in (rings[0][::-1], rings[-1]):
        f = bm.faces.new(r)
        for l in f.loops: co = l.vert.co; l[UV].uv = (ou + co.dot(sd) * 1.6, ov + co.dot(up) * 1.6)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces); o = mesh_obj(name, bm); o.data.materials.append(m); set_smooth(o, 42); return o

def ph(name, loc, rot=0.0, h=None, keep=None, scale=1.0, lie=None):
    """a Poly Haven piece standing on `loc`, scaled to height h"""
    r = import_ph(name, (0, 0, 0), 0, 1)
    if not r: return None
    if keep:
        for o in list(r.children_recursive):
            if o.type == 'MESH' and not any(k in o.name for k in keep): bpy.data.objects.remove(o)
    r.rotation_euler = (*(lie or (0, 0)), rot); bpy.context.view_layer.update(); ms = [o for o in r.children_recursive if o.type == 'MESH']; P = [o.matrix_world @ Vector(c) for o in ms for c in o.bound_box]; lo = [min(p[i] for p in P) for i in range(3)]; hi = [max(p[i] for p in P) for i in range(3)]; k = h / (hi[2] - lo[2]) if h else scale
    r.scale = (k,) * 3; r.location = (loc[0] - k * (lo[0] + hi[0]) / 2, loc[1] - k * (lo[1] + hi[1]) / 2, loc[2] - k * lo[2]); return r

def rope(name, pts, r=0.006, m='rope', tw=60):
    """laid rope: three strands round a path"""
    P = [Vector(p) for p in pts]; L = sum((P[i + 1] - P[i]).length for i in range(len(P) - 1)); n = max(12, int(L / 0.006)); out = []
    def at(q):
        d = q * L
        for i in range(len(P) - 1):
            l = (P[i + 1] - P[i]).length
            if d <= l or i == len(P) - 2: return P[i].lerp(P[i + 1], min(1, d / l)), (P[i + 1] - P[i]).normalized()
            d -= l
    for s in range(3):
        q = []
        for i in range(n + 1): p, t = at(i / n); x = t.cross(Vector((0.13, 1, 0.21))).normalized(); y = t.cross(x); a = i / n * L * tw * 2 + s * 2.094; q.append(tuple(p + (x * math.cos(a) + y * math.sin(a)) * r * 0.55))
        tube(f'{name}_{s}', q, r * 0.58, M[m], res=1, bevel_res=2)

def chochin(name, x, y, z, R0=0.115, H0=0.30, m=None):
    """barrel lantern: paper pulled over a spiral of split bamboo, sagging between the turns, scorched a little at the mouths"""
    turns = 13
    def rad(t): return R0 * (0.50 + 0.50 * math.sin(math.pi * min(1, max(0, t))) ** 0.62)
    def f(u, v): a = u * math.tau; ph_ = v * turns - u; rr = rad(v) * (1 - 0.040 * abs(math.sin(math.pi * ph_))) + noise.noise(Vector((math.cos(a) * 4, math.sin(a) * 4, v * 9 + x))) * 0.0018; return (x + rr * math.cos(a), y + rr * math.sin(a), z - v * H0)
    o = grid(name + '_Paper', f, 64, 130, m or M['paper'], thick=0)
    tube(name + '_Rib', [(x + (rad(t) + 0.0012) * math.cos(t * turns * math.tau), y + (rad(t) + 0.0012) * math.sin(t * turns * math.tau), z - t * H0) for t in np.linspace(0, 1, turns * 26)], 0.0013, M['rib'], res=1, bevel_res=1)
    for s, zz in ((1, z), (-1, z - H0)): lathe(name + '_Cap' + 'BT'[s > 0], [(R0 * 0.40, 0), (R0 * 0.57, 0), (R0 * 0.585, 0.004 * s), (R0 * 0.575, 0.022 * s), (R0 * 0.52, 0.027 * s), (R0 * 0.40, 0.026 * s), (R0 * 0.40, 0)], (x, y, zz), M['lac'], steps=40)
    tube(name + '_Bail', [(x - R0 * 0.5, y, z + 0.015), (x - R0 * 0.42, y, z + 0.075), (x, y, z + 0.105), (x + R0 * 0.42, y, z + 0.075), (x + R0 * 0.5, y, z + 0.015)], 0.0024, M['iron'], res=8); lathe(name + '_Bulb', [(0, 0), (0.016, -0.004), (0.028, -0.030), (0.026, -0.052), (0.012, -0.070), (0, -0.072)], (x, y, z - H0 * 0.32), M['bulb'], steps=20); return o

if WHAT == 'stall':
    Z0 = 0.92
    for i, (y, w) in enumerate(((-0.385, 0.155), (-0.228, 0.150), (-0.076, 0.150))): plank(f'Counter_Top{i}', (-1.36, y, Z0 - 0.02), (1.36, y, Z0 - 0.02), w, 0.040, M['top'], wear=1.2, cup=0.0012)
    plank('Counter_Lip', (-1.37, -0.475, Z0 - 0.034), (1.37, -0.475, Z0 - 0.034), 0.075, 0.022, M['post'], up=(0, -1, 0))
    x = -1.33
    while x < 1.33: w = R.uniform(0.10, 0.15); plank('Counter_Front', (x + w / 2, -0.44, 0.02), (x + w / 2, -0.44, Z0 - 0.045), w - 0.004, 0.018, M['board'], up=(0, -1, 0)); x += w
    for i, sx in enumerate((-1, 1)):
        plank(f'Post_F{i}', (sx * 1.24, -0.40, -0.02), (sx * 1.24, -0.40, 2.22), 0.085, 0.080, M['post'], up=(0, -1, 0)); plank(f'Post_B{i}', (sx * 1.24, 1.02, -0.02), (sx * 1.24, 1.02, 2.30), 0.085, 0.080, M['post'], up=(0, -1, 0)); plank(f'Rail{i}', (sx * 1.24, -0.50, 2.03), (sx * 1.24, 1.10, 2.10), 0.060, 0.050, M['post'])
    plank('Beam', (-1.50, -0.40, 2.05), (1.50, -0.40, 2.05), 0.085, 0.075, M['post'], up=(0, -1, 0)); plank('NorenRail', (-1.20, -0.452, 1.955), (1.20, -0.452, 1.955), 0.022, 0.022, M['pale'], up=(0, -1, 0))
    # back wall of boards, three shelves on iron brackets
    x = -1.5
    while x < 1.5: w = R.uniform(0.11, 0.19); plank('BackBoard', (x + w / 2, 1.12 + R.uniform(-0.003, 0.003), 0.0), (x + w / 2, 1.12, 2.4), w - 0.003, 0.020, M['back'], up=(0, -1, 0)); x += w
    for i, z in enumerate((1.05, 1.43, 1.80)):
        plank(f'Shelf{i}', (-1.20, 0.965, z), (1.20, 0.965, z), 0.225, 0.026, M['board'], wear=1.1)
        for sx in (-0.80, 0.02, 0.84): tube(f'Bracket{i}', [(sx, 1.105, z - 0.20), (sx, 1.09, z - 0.14), (sx, 1.02, z - 0.045), (sx, 0.90, z - 0.018)], 0.0055, M['iron'], res=8); tube(f'BracketB{i}', [(sx, 1.108, z - 0.21), (sx, 1.108, z - 0.015), (sx, 0.88, z - 0.0145)], 0.0050, M['iron'], res=1)
    # noren: heavy indigo cotton, split in five, each half lifting on its own; a white dye line and a round moon on every piece
    W = 2.30 / 5
    for i in range(5):
        x0 = -1.15 + i * W
        def f(u, v, o=0.0, i=i, x0=x0): a = u * W * 0.985; sw = math.sin(u * 7 + i * 2.1) * 0.011 * (0.25 + v) + math.sin(u * 17 + i) * 0.004 * v + 0.035 * v * v * math.sin(i * 1.7 + 0.4); return (x0 + a + 0.010 * v * math.sin(i * 2.3), -0.452 - 0.013 + sw - o, 1.945 - v * 0.315 + 0.006 * math.sin(u * 5 + i) * v)
        grid(f'Noren{i}', f, 34, 24, M['noren'], uv=lambda u, v, i=i: (i * 0.7 + u * W * 2.4, -v * 0.31 * 2.4), thick=0.0022, flip=True)
        grid(f'NorenLine{i}', lambda u, v, f=f: f(u, 0.86 + v * 0.055, 0.0021), 34, 2, M['white'], uv=lambda u, v: (u * W * 2.4, v * 0.04), flip=True)
        def disc(u, v, f=f): r = v * 0.29; a = u * math.tau; return f(0.5 + r * math.cos(a) * 0.62, 0.45 + r * math.sin(a) * 0.90, 0.0021)
        if i % 2 == 0: grid(f'NorenMoon{i}', disc, 40, 8, M['white'], uv=lambda u, v: (0.5 + v * 0.2 * math.cos(u * math.tau), 0.5 + v * 0.2 * math.sin(u * math.tau)))
        for k in range(3): cx = x0 + W * (0.12 + 0.38 * k); grid('NorenLoop', lambda u, v, cx=cx: (cx - 0.016 + v * 0.032, -0.452 - 0.0165 * math.cos(u * math.tau), 1.955 + 0.0165 * math.sin(u * math.tau) - 0.004), 18, 1, M['noren'], thick=0.0018)
    chochin('LanternL', -1.02, -0.42, 1.86, 0.105, 0.27); chochin('LanternR', 1.02, -0.42, 1.86, 0.105, 0.27); chochin('LanternB', -0.14, 0.52, 2.02, 0.085, 0.20)
    # the turntable things are shown on
    TX, TY = -0.44, -0.215; lathe('Turn_Foot', [(0, 0), (0.105, 0), (0.108, 0.003), (0.106, 0.010), (0.080, 0.014), (0, 0.014)], (TX, TY, Z0), M['lac'], steps=64); lathe('Turn_Collar', [(0, 0.013), (0.062, 0.013), (0.064, 0.016), (0.062, 0.021), (0, 0.021)], (TX, TY, Z0), M['brass'], steps=64)
    t = lathe('Turntable', [(0, 0), (0.196, 0), (0.202, 0.004), (0.203, 0.013), (0.200, 0.017), (0.190, 0.0185), (0.182, 0.0168), (0, 0.0168)], (0, 0, 0), M['pale'], steps=96); box_uv(t, 1.4); jitter(t, 0.0007, 0.05, 2.0); t.location = (TX, TY, Z0 + 0.021)
    # stock on the shelves: other people's treasures
    for a in (('book_encyclopedia_set_01', (-0.86, 0.96, 1.063), 0.05, 0.20), ('mantel_clock_01', (-0.42, 0.96, 1.063), 0.06, 0.21), ('ceramic_vase_02', (0.80, 0.98, 1.063), 0.4, 0.27), ('ceramic_vase_04', (0.98, 0.94, 1.063), 0.9, 0.19), ('boombox', (-0.82, 0.97, 1.443), 0.03, 0.20), ('alarm_clock_01', (-0.40, 0.93, 1.443), -0.25, 0.125), ('concrete_cat_statue', (-0.20, 0.95, 1.443), 0.35, 0.21), ('vintage_oil_lamp', (0.84, 0.95, 1.443), 0, 0.31), ('modified_thermos', (1.03, 0.96, 1.443), 1.0, 0.26), ('Camera_01', (0.60, 0.92, 1.443), -0.30, 0.095), ('wicker_basket_02', (-0.85, 0.97, 1.813), 0.2, 0.20), ('wooden_bowl_01', (-0.44, 0.96, 1.813), 0.6, 0.085), ('jug_01', (0.62, 0.96, 1.813), 0.7, 0.21), ('metal_jug', (0.92, 0.95, 1.813), 2.4, 0.22), ('rubber_duck_toy', (-0.60, 0.90, 1.063), 0.5, 0.075), ('carved_wooden_elephant', (0.42, 0.93, 1.443), 0.9, 0.12)): ph(a[0], a[1], a[2], a[3])
    ph('wooden_lantern_01', (1.02, -0.20, Z0), 0.5, 0.30)
    # what he is really selling: whatever he has not finished yet
    ph('croissant', (0.66, -0.30, Z0 + 0.004), 0.5, 0.050); ph('croissant', (0.74, -0.215, Z0 + 0.004), 2.3, 0.048); ph('carrot_cake', (0.84, -0.33, Z0 + 0.003), -0.4, 0.085); ph('strawberry_chocolate_cake', (-0.92, -0.22, Z0 + 0.003), 0.3, 0.115); ph('food_apple_01', (-1.13, -0.31, Z0), 0.2, 0.070); ph('food_pears_asian_01', (-1.08, -0.38, Z0), 1.2, 0.075); [plank(f'Side{k}', (-1.20, 0.50 + 0.155 * k, 0.845), (-0.34, 0.50 + 0.155 * k, 0.845), 0.15, 0.028, M['board'], wear=1.2) for k in range(2)]; [plank('SideLeg', (sx, 0.58, 0), (sx, 0.58, 0.83), 0.06, 0.05, M['post'], up=(0, -1, 0)) for sx in (-1.12, -0.42)]; ph('brass_pot_01', (-0.98, 0.58, 0.860), 0.4, 0.22); ph('wicker_basket_01', (-0.58, 0.58, 0.860), 0.25, 0.115)
    # crates he stands on, sacks and jars behind him
    ph('wooden_crate_01', (0.30, 0.34, 0.0), 0.06, 0.40); plank('Step', (0.02, 0.34, 0.545), (0.58, 0.34, 0.545), 0.44, 0.03, M['board'])
    # paper strips with nothing for sale on them yet, stuck along the shelf edge, curling
    im = bpy.data.materials.new('StallStrips'); im.use_nodes = True; tn = im.node_tree.nodes.new('ShaderNodeTexImage'); tn.image = bpy.data.images.load(os.environ['STRIPS']); im.node_tree.links.new(tn.outputs[0], im.node_tree.nodes['Principled BSDF'].inputs['Base Color']); im.node_tree.nodes['Principled BSDF'].inputs['Roughness'].default_value = 0.95
    for i, (px, z) in enumerate(((-1.02, 1.36), (-0.64, 1.37), (0.98, 1.35), (0.70, 1.73), (-0.98, 1.74))): grid(f'Strip{i}', lambda u, v, px=px, z=z, i=i: (px + (u - 0.5) * 0.062, 0.848 - 0.018 * v * v * (1 + 0.5 * math.sin(i)) - 0.004 * math.sin(u * 3.1), z + 0.055 - v * 0.17), 5, 10, im, uv=lambda u, v, i=i: ((i + u) / 5, 1 - v), flip=True)
    # a garland of small bulbs along the beam
    pts = [(-1.24 + 2.48 * q, -0.47 - 0.01 * math.sin(q * 9), 2.00 - 0.085 * (1 - (((q * 4) % 1) * 2 - 1) ** 2)) for q in np.linspace(0, 1, 90)]; tube('Flex', pts, 0.0026, M['lac'], res=2)
    for i in range(3, 90, 11): p = pts[i]; lathe('FlexCap', [(0, 0), (0.0075, 0), (0.0085, -0.004), (0.0080, -0.020), (0, -0.020)], p, M['lac'], steps=14); lathe('FlexBulb', [(0, 0), (0.0060, -0.001), (0.0125, -0.014), (0.0130, -0.024), (0.0080, -0.034), (0, -0.0365)], (p[0], p[1], p[2] - 0.019), M['bulb'], steps=16)
    for nm, loc in (('Stall_Raccoon', (0.30, 0.34, 0.560)), ('Stall_Turn', (TX, TY, Z0 + 0.0378)), ('Stall_LampL', (-1.02, -0.42, 1.73)), ('Stall_LampR', (1.02, -0.42, 1.73)), ('Stall_LampB', (-0.14, 0.52, 1.92)), ('Stall_Candle', (1.02, -0.20, Z0 + 0.12))): empty(nm, loc)
else:
    # the tool wall: a walnut board on warm plaster, brass rail and hooks, a deep maple bench under it
    grid('Wall', lambda u, v: (-1.7 + u * 3.4, 0.30 + 0.004 * noise.noise(Vector((u * 9, v * 7, 1))), 0.4 + v * 2.2), 80, 56, M['wall'], uv=lambda u, v: (u * 3.4, v * 2.2))
    x = -0.93
    for zz in (1.12, 1.85): plank('Batten', (-0.92, 0.291, zz), (0.92, 0.291, zz), 0.07, 0.012, M['post'], up=(0, -1, 0))
    for i, w in enumerate((0.31, 0.34, 0.28, 0.33, 0.30, 0.30)): plank(f'Panel{i}', (x + w / 2, 0.275, 1.045 + 0.004 * math.sin(i * 2.3)), (x + w / 2, 0.275, 1.925), w - 0.0015, 0.026, M['post'], up=(0, -1, 0)); x += w
    plank('Panel_Cap', (-0.97, 0.262, 1.937), (0.97, 0.262, 1.937), 0.070, 0.026, M['post']); plank('Ledge', (-0.95, 0.205, 1.325), (0.95, 0.205, 1.325), 0.135, 0.024, M['pale'], wear=1.2)
    for i, (y, w) in enumerate(((-0.26, 0.20), (-0.055, 0.20), (0.15, 0.205))): plank(f'Bench{i}', (-1.7, y, 0.90), (1.7, y, 0.90), w, 0.045, M['pale'], wear=1.2, cup=0.001)
    plank('Bench_Lip', (-1.7, -0.368, 0.872), (1.7, -0.368, 0.872), 0.085, 0.020, M['pale'], up=(0, -1, 0))
    pts = [(-0.86 + 1.72 * q, 0.205, 1.800 + 0.0012 * math.sin(q * 21)) for q in np.linspace(0, 1, 40)]; tube('Rail', pts, 0.0062, M['brass'], res=2, bevel_res=5)
    for sx in (-0.86, -0.29, 0.29, 0.86): lathe('Rail_Rose', [(0, 0), (0.021, 0), (0.0225, 0.0025), (0.019, 0.006), (0.010, 0.009), (0.0085, 0.05), (0.011, 0.057), (0, 0.060)], (0, 0, 0), M['brass'], steps=32).matrix_world = Matrix.Translation((sx, 0.2615, 1.800)) @ Matrix.Rotation(math.pi / 2, 4, 'X')
    for i, sx in enumerate((-0.72, -0.50, -0.14, 0.10, 0.52, 0.74)): tube(f'Hook{i}', [(sx, 0.205 + 0.0095 * math.cos(a), 1.800 + 0.0095 * math.sin(a)) for a in np.linspace(-0.5, 3.4, 12)] + [(sx, 0.194, 1.780), (sx, 0.194, 1.755), (sx, 0.190, 1.741), (sx, 0.180, 1.735), (sx, 0.170, 1.741), (sx, 0.167, 1.752)], 0.0024, M['brass'], res=4)
    for sx in (-0.70, 0.70): tube('Ledge_Bracket', [(sx, 0.258, 1.215), (sx, 0.250, 1.262), (sx, 0.205, 1.303), (sx, 0.150, 1.311)], 0.0050, M['brass'], res=8)
    ph('potted_plant_04', (1.22, 0.10, 0.9225), 0.4, 0.36); ph('ceramic_vase_02', (-1.20, 0.12, 0.9225), 0.2, 0.26); ph('oil_tin', (-1.02, 0.03, 0.9225), 0.5, 0.15) if False else None
    ph('wooden_bowl_02', (0.80, 0.20, 1.3385), 0.3, 0.075); ph('potted_plant_04', (-0.80, 0.205, 1.3385), 0.3, 0.17)
    for nm, loc in (('Slot_whisk', (-0.50, 0.168, 1.741)), ('Slot_spatula', (-0.14, 0.168, 1.741)), ('Slot_knife', (0.10, 0.168, 1.741)), ('Slot_cutter', (0.52, 0.168, 1.741)), ('Slot_board', (0.52, 0.165, 0.9225)), ('Slot_bowl', (-0.05, -0.05, 0.9225)), ('Slot_pin', (-0.48, 0.02, 0.9225))): empty(nm, loc)
name = {'stall': 'stall', 'shelf': 'toolshelf'}[WHAT]; out = os.path.join(ROOT, 'public/assets/models', name + '.glb'); export_glb(out); print('SET', name, len(bpy.data.objects), 'objects', os.path.getsize(out) // 1024, 'KB', flush=True)
