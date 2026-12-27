"""The room in the box marked "misc.": everything anybody ever put away. An attic under a round window, and a heap of furniture on both
sides of the way through it. Nothing in the heap was placed by hand: each piece is lowered onto what is already there until it
touches, and only stays where it would not fall over.

    node tools/unpack_decor.mjs                                                             (once: the furniture, readable for Blender)
    blender -b --factory-startup --python tools/blender/build_messy.py -- heap              -> assets_src/messy/heap.json, messy.blend
    blender -b --factory-startup --python tools/blender/build_messy.py -- look out.png x y z tx ty tz fov
    blender -b --factory-startup --python tools/blender/build_messy.py -- light [rays] [room]  -> lightmap, light grid, reflections, shell
    python3 tools/pack_messy.py && node tools/pack_messy.mjs                                -> public/assets/messy/
"""
import bpy, sys, os, json, math, random, time, numpy as np
from mathutils import Matrix, Vector, Euler, noise
ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))); OUT = f'{ROOT}/assets_src/messy'; TEX = f'{ROOT}/assets_src/market'; A = sys.argv[sys.argv.index('--') + 1:]; WHAT = A[0]; T0 = time.time(); R = random.Random(11); say = lambda *a: print('MESSY', round(time.time() - T0), *a, flush=True)
HX, LEN, WALL, TOP, FLAT = 2.75, 7.2, 3.15, 4.5, 1.0; HATCH = (0, 1.05, .60, .505); CELL = .02
way = lambda y: .30 * math.sin((y - .6) * 1.05)                                           # the way through
def half(y): return .60 + .55 * math.exp(-((y - 1.05) / .75) ** 2) + .62 * math.exp(-((y - 4.75) / .85) ** 2)

# ================================================================ the heap
np.random.seed(3)
def load(ids):
    out = {}
    for i in ids:
        was = set(bpy.data.objects); bpy.ops.import_scene.gltf(filepath=f'{OUT}/raw/{i}.glb'); new = [o for o in bpy.data.objects if o not in was]; ms = [o for o in new if o.type == 'MESH']; names = [o.name for o in new if o.type != 'MESH']; bpy.context.view_layer.update()
        for o in ms: o.data = o.data.copy() if o.data.users > 1 else o.data; o.data.transform(o.matrix_world)
        for o in ms: o.parent = None; o.matrix_world = Matrix()
        bpy.ops.object.select_all(action='DESELECT'); [o.select_set(True) for o in ms]; bpy.context.view_layer.objects.active = ms[0]
        if len(ms) > 1: bpy.ops.object.join()
        o = ms[0]; o.name = 'I_' + i; [bpy.data.objects.remove(bpy.data.objects[q]) for q in names if q in bpy.data.objects]; o.hide_render = o.hide_viewport = True; out[i] = o
    return out
def dots(o, n=70000):
    me = o.data; me.calc_loop_triangles(); v = np.empty(len(me.vertices) * 3); me.vertices.foreach_get('co', v); v = v.reshape(-1, 3); t = np.empty(len(me.loop_triangles) * 3, int); me.loop_triangles.foreach_get('vertices', t); t = t.reshape(-1, 3); a, b, c = v[t[:, 0]], v[t[:, 1]], v[t[:, 2]]; w = np.linalg.norm(np.cross(b - a, c - a), axis=1) + 1e-12
    r = np.random.default_rng(3); k = r.choice(len(t), n, p=w / w.sum()); p, q = r.random((2, n)); f = p + q > 1; p[f], q[f] = 1 - p[f], 1 - q[f]; return np.vstack([v, a[k] + (b[k] - a[k]) * p[:, None] + (c[k] - a[k]) * q[:, None]])
NX, NY = int(2 * HX / CELL), int(LEN / CELL); H = np.zeros((NY, NX)); XS = (np.arange(NX) + .5) * CELL - HX; YS = (np.arange(NY) + .5) * CELL
END = 6.05                                                                                 # the way through ends here, under the window
for j, y in enumerate(YS):
    if y < END: H[j, np.abs(XS - way(y)) < half(y)] = 99
H[:, np.abs(XS) > HX - .03] = 99; H[YS > LEN - .03] = 99; H[YS < .06] = 99
FREE = H < 50; PUT = []
def low(a): b = np.pad(a, 1, constant_values=np.inf); return np.min([b[1 + i:b.shape[0] - 1 + i, 1 + j:b.shape[1] - 1 + j] for i in (-1, 0, 1) for j in (-1, 0, 1)], 0)
def cap(x, y): e = np.clip((np.abs(x - way(y)) - half(y)) / 1.15, 0, 1); return 1.12 + 2.15 * e ** .8 + (.45 if y > 5.7 else 0)
TILT = {'up': Matrix.Identity(3), 'over': Matrix.Rotation(math.pi, 3, 'X'), 'side': Matrix.Rotation(math.pi / 2, 3, 'Y'), 'back': Matrix.Rotation(-math.pi / 2, 3, 'X')}
def drop(id, pts, sides=(-1, 1), tilt='up', turn=None, jit=.10, where=None, zlim=(0, 9), edge=0, wall=0, low_=1.0, tries=1, flat=1.6):
    """lower it at every place it could go, keep the best"""
    best = None
    for s in sides:
        for _ in range(tries):
            yaw = (s * -math.pi / 2 if turn is None else turn + (0 if s < 0 else math.pi)) + R.gauss(0, jit); M = Matrix.Rotation(yaw, 3, 'Z') @ TILT[tilt] if tilt == 'up' or tilt == 'over' else Matrix.Rotation(yaw, 3, 'Z') @ TILT[tilt]
            if tilt == 'over': M = Matrix.Rotation(yaw + math.pi, 3, 'Z') @ TILT[tilt]
            p = pts @ np.array(M).T; lo = p.min(0); q = p - lo; w, h = int(q[:, 0].max() / CELL) + 1, int(q[:, 1].max() / CELL) + 1; i, j = (q[:, 1] / CELL).astype(int), (q[:, 0] / CELL).astype(int); bot = np.full((h, w), np.inf); top = np.full((h, w), -np.inf); np.minimum.at(bot, (i, j), q[:, 2]); np.maximum.at(top, (i, j), q[:, 2]); bot = low(bot); top = -low(-top); on = np.isfinite(bot)
            half_ = slice(0, NX // 2 + 20) if s < 0 else slice(NX // 2 - 20, NX); G = H[:, half_]; ox = 0 if s < 0 else NX // 2 - 20; st = 3
            if G.shape[0] < h or G.shape[1] < w: continue
            V = np.lib.stride_tricks.sliding_window_view(G, (h, w))[::st, ::st]; b = np.where(on, bot, 1e3); z = (V - b).max((2, 3)); ok = z < 20
            aa, bb = np.nonzero(ok); zz_ = z[aa, bb]; X_ = -HX + (ox + bb * st + w / 2) * CELL; Y_ = (aa * st + h / 2) * CELL; wy = .30 * np.sin((Y_ - .6) * 1.05); hf = np.array([half(v) for v in Y_]); d_ = np.where(Y_ > END + .1, np.maximum(np.abs(X_ - wy) - hf, Y_ - END), np.abs(X_ - wy) - hf)
            c_ = zz_ * low_ + np.random.default_rng(len(PUT) * 7 + _).random(len(aa)) * .12 + edge * np.maximum(0, d_ - w * CELL / 2) + wall * np.maximum(0, HX - np.abs(X_) - w * CELL / 2); good = (zz_ + q[:, 2].max() <= 1.12 + 2.15 * np.clip(d_ / 1.15, 0, 1) ** .8 + .45 * ((Y_ > 5.7) & (Y_ < 6.2))) & ((Y_ < 6.0) | (np.abs(X_) > 1.1) | (zz_ + q[:, 2].max() < 2.25)) & (zz_ >= zlim[0]) & (zz_ <= zlim[1])
            if where: good &= np.array([where(a, b) for a, b in zip(X_, Y_)], bool) if len(X_) else good
            idx = np.nonzero(good)[0]; idx = idx[np.argsort(c_[idx])]
            for k_ in idx[:2500]:
                a_, b_, zz, c = aa[k_], bb[k_], zz_[k_], c_[k_]; y0, x0 = a_ * st, ox + b_ * st
                if best and c > best[0] - .02: break
                gap = np.where(on, zz + bot - G[y0:y0 + h, x0 - ox:x0 - ox + w], 9); t_ = gap < .022; n = t_.sum()
                if n < 6: continue
                ii, jj = np.nonzero(t_); oi, oj = np.nonzero(on & (bot < bot[on].min() + .06)); ci, cj = np.nonzero(on); my, mx = ci.mean(), cj.mean(); qd = {(a > my, b > mx) for a, b in zip(ii, jj)}
                if len(qd) < 3 or abs(ii.mean() - my) > .30 * h or abs(jj.mean() - mx) > .30 * w: continue          # it would tip over
                c += flat * float(np.minimum(gap[oi, oj], .3).mean())
                if best is None or c < best[0]: best = (c, zz, y0, x0, bot, top, on, M, lo, h, w)
    if not best: return False
    c, zz, y0, x0, bot, top, on, M, lo, h, w = best; g = H[y0:y0 + h, x0:x0 + w]; g[on] = np.maximum(g[on], zz + top[on]); m = M.to_4x4(); m.translation = Vector((-HX + x0 * CELL - lo[0], y0 * CELL - lo[1], zz - lo[2])); PUT.append((id, m)); return True
def heap():
    global H
    cat = {c['id']: c for c in json.load(open(f'{ROOT}/src/decor/catalog.json'))}; ids = [f[:-4] for f in sorted(os.listdir(f'{OUT}/raw')) if f.endswith('.glb')]; O = load(ids); P = {i: dots(O[i]) for i in ids}; miss = []; say('loaded', len(ids))

    def go(i, n=1, **k):
        for _ in range(n):
            if not drop(i, P[i], **k): miss.append(i)
    far = lambda x, y: y > 5.75
    # what stands on the floor against the walls
    for i, k in (('grandclock', dict(sides=(1,), where=lambda x, y: 2.2 < y < 3.4)), ('sofa', dict(sides=(-1,), where=lambda x, y: 3.7 < y < 5.4)), ('armchair', dict(sides=(1,), where=lambda x, y: 4.2 < y < 5.6, edge=2)), ('tansu', dict(sides=(-1,), where=lambda x, y: 1.8 < y < 3.2)), ('bookcase', dict(sides=(1,), where=lambda x, y: 1.1 < y < 2.4)), ('daybed', dict(sides=(1,), turn=math.pi / 2, where=lambda x, y: y > 5.6, tries=2)), ('cabinet', dict(sides=(-1,), where=lambda x, y: .3 < y < 1.8)), ('drawers', dict(sides=(1,), where=lambda x, y: 3.2 < y < 4.4)), ('display', dict(sides=(-1,), where=far)), ('console', {}), ('stove', dict(edge=2)), ('barrel', dict(edge=2)), ('rocker', dict(edge=2, tries=2)), ('lounge', dict(edge=2, tries=2)), ('shelves', dict(wall=1)), ('chalkboard', dict(edge=2)), ('screen', dict(wall=2, tries=2)), ('garden', dict(tries=2)), ('planter', dict(edge=2)), ('greenchair', dict(edge=1.5, tries=2)), ('fig', dict(edge=1, zlim=(0, .9))), ('pachira', dict(edge=1, zlim=(0, .9)))): go(i, **{'jit': .05, 'wall': .4, **k})
    say('floor', len(PUT), miss)
    # what was put on top of that, and on top of that
    for i in ('coffee', 'cabinet', 'round_table', 'bench', 'shelves', 'side_table', 'nightstand', 'display', 'console', 'greenchair', 'suitcase', 'suitcase', 'sofa', 'lounge', 'shelves', 'nightstand', 'suitcase', 'bench', 'side_table', 'ottoman'): go(i, tries=2, jit=.09, wall=.2)
    for i, t in (('greenchair', 'over'), ('stool', 'up'), ('side_table', 'over'), ('ottoman', 'up'), ('suitcase', 'back'), ('shelves', 'side'), ('stool', 'side'), ('bucket', 'up'), ('rocker', 'up'), ('greenchair', 'up'), ('bench', 'over'), ('suitcase', 'up'), ('barrel', 'up'), ('tv', 'up'), ('lounge', 'over'), ('nightstand', 'up'), ('suitcase', 'up'), ('greenchair', 'over'), ('side_table', 'up'), ('shelves', 'side'), ('stool', 'up'), ('bucket', 'over'), ('tv', 'up'), ('coffee', 'over'), ('chalkboard', 'back'), ('ottoman', 'up'), ('greenchair', 'side'), ('suitcase', 'up'), ('bench', 'up'), ('screen', 'back'), ('nightstand', 'side'), ('suitcase', 'back'), ('stool', 'over'), ('bucket', 'side'), ('greenchair', 'up'), ('side_table', 'over')): go(i, tilt=t, tries=2, jit=.22, low_=.8)
    for i, t in (('drawers', 'up'), ('tansu', 'up'), ('sofa', 'up'), ('cabinet', 'up'), ('coffee', 'up'), ('barrel', 'up'), ('suitcase', 'up'), ('armchair', 'up'), ('suitcase', 'back'), ('stool', 'up'), ('tv', 'up'), ('nightstand', 'up'), ('ottoman', 'up'), ('greenchair', 'up'), ('chalkboard', 'up'), ('side_table', 'over'), ('rocker', 'up'), ('suitcase', 'up')): go(i, tilt=t, jit=.2, tries=2, turn=math.pi if i in ('drawers', 'tansu', 'sofa', 'cabinet', 'armchair', 'tv') else None, sides=(-1, 1), where=far, wall=.1, low_=.8)
    say('middle', len(PUT), len(miss))
    for i, t in (('drawers', 'up'), ('coffee', 'over'), ('chalkboard', 'up'), ('bookcase', 'side'), ('armchair', 'up'), ('round_table', 'over'), ('barrel', 'up'), ('console', 'up'), ('rocker', 'up'), ('ottoman', 'up'), ('display', 'side'), ('suitcase', 'up'), ('suitcase', 'back'), ('bench', 'up'), ('stool', 'over'), ('side_table', 'up'), ('tv', 'up'), ('cabinet', 'up'), ('suitcase', 'up'), ('greenchair', 'side'), ('shelves', 'back'), ('ottoman', 'up'), ('nightstand', 'side'), ('stool', 'up')): go(i, tilt=t, jit=.35, tries=2, wall=.1, low_=.5, flat=1.2)
    say('more', len(PUT), len(miss))
    # and what is small enough to be put down anywhere, preferably where one can see it
    seen = dict(edge=1.2, jit=.35, tries=2, low_=-.05, zlim=(.35, 1.75), flat=3)
    for i in ('tv', 'desklamp', 'lantern', 'oil_lamp', 'bust', 'horse', 'elephant', 'cat', 'books', 'vase', 'kettle', 'camera', 'cassette', 'urn', 'brassvase', 'blackvase', 'chess', 'duck', 'basket', 'diya', 'shell', 'frame', 'frame2', 'pillows'): go(i, **seen)
    for i in ('vase', 'elephant', 'lantern', 'cat', 'frame', 'bucket', 'pillows', 'urn', 'oil_lamp', 'cassette', 'blackvase', 'frame2', 'duck', 'suitcase', 'basket', 'elephant', 'bust', 'lantern', 'vase', 'tv', 'kettle', 'cat', 'pillows', 'frame', 'books', 'books', 'camera', 'horse', 'basket', 'urn', 'books', 'brassvase', 'shell', 'lantern', 'duck', 'chess', 'cassette', 'oil_lamp', 'books', 'bucket', 'pillows'): go(i, edge=.3, jit=.5, tries=2, low_=.25, zlim=(.35, 2.9), flat=2.5)
    for i in ('lantern', 'books', 'cat', 'elephant', 'vase', 'frame', 'camera', 'pillows', 'urn', 'horse', 'cassette', 'oil_lamp', 'bust', 'basket'): go(i, jit=.5, tries=2, low_=.15, zlim=(.3, 2.2), flat=2.5, where=far)
    # pictures and clocks hang where there is wall left
    def hang(i, x, y, z, yaw): m = Matrix.Rotation(yaw, 4, 'Z'); m.translation = Vector((x, y, z)); PUT.append((i, m))
    back = P['mirror'].max(0)[1]; hang('phoneclock', -1.30, .10, 1.95, math.pi); hang('goldframe', 1.35, .06, 2.05, math.pi); hang('picture', -1.95, .06, 1.55, math.pi); hang('darts', 2.15, .06, 1.75, math.pi); hang('landscape', -.62, .05, 2.6, math.pi); hang('plate', .72, .05, 2.75, math.pi); hang('sconce', -1.35, LEN - .05, 2.35, 0); hang('sconce', 1.35, LEN - .05, 2.35, 0); hang('mirror', 1.55, .06, 1.15, math.pi)
    # and from the ties, on a bit of string
    ropes = []
    for i, x, y, drop_, yaw in (('lantern', .42, 3.6, .30, .4), ('basket', -.72, 3.6, .42, 1.1), ('bucket', .95, 1.9, .34, 2.0), ('oil_lamp', -.35, 1.9, .26, 0), ('kettle', -1.05, 5.3, .30, .7), ('lantern', -.10, 5.3, .22, 2.2), ('basket', 1.1, 5.3, .5, .3), ('greenchair', 1.75, 3.6, .10, 2.6)):
        t = float(P[i][:, 2].max()); z = WALL - .10 - drop_; hang(i, x, y, z - t, yaw); ropes.append([x, y, z - .02, WALL - .06])
    json.dump(ropes, open(f'{OUT}/ropes.json', 'w'))
    # where somebody small could stand: flat, not too high, close to the way through
    from numpy.lib.stride_tricks import sliding_window_view as win
    n = 13; V_ = win(H, (n, n)); fl = np.quantile(V_, .9, axis=(2, 3)) - np.quantile(V_, .1, axis=(2, 3)); hi = V_.max((2, 3)); spots = []
    for a, b in sorted(zip(*np.nonzero((fl < .02) & (hi > .30) & (hi < 1.75) & (V_.max((2, 3)) - np.median(V_, axis=(2, 3)) < .03))), key=lambda q: abs(abs(-HX + (q[1] + n / 2) * CELL - way((q[0] + n / 2) * CELL)) - half((q[0] + n / 2) * CELL) - .28) + abs(hi[q] - 1.0) * .25):
        x, y = -HX + (b + n / 2) * CELL, (a + n / 2) * CELL
        if all(math.hypot(x - u, y - v) > .75 for u, v, _ in spots): spots.append((round(x, 3), round(y, 3), round(float(hi[a, b]), 3)))
    json.dump(spots[:12], open(f'{OUT}/spots.json', 'w')); say('spots', spots[:12]); np.save(f'{OUT}/height.npy', H)
    say('all', len(PUT), 'could not be put anywhere:', miss, 'height', round(float(H[FREE].max()), 2))
    json.dump([dict(id=i, m=[round(v, 5) for r in m for v in r]) for i, m in PUT], open(f'{OUT}/heap.json', 'w'))
    for k, (i, m) in enumerate(PUT): o = bpy.data.objects.new(f'H{k}_{i}', O[i].data); o.matrix_world = m; bpy.context.scene.collection.objects.link(o)
    # the ground you can walk on, for the feet
    np.save(f'{OUT}/ground.npy', (H < .30).astype(np.uint8))

# ================================================================ the room
def mat(name, tex, scale, tint=(1, 1, 1), ro=.85, flat=None):
    m = bpy.data.materials.new(name); m.use_nodes = True; t = m.node_tree; b = t.nodes['Principled BSDF']; b.inputs['Roughness'].default_value = ro
    if not tex: b.inputs['Base Color'].default_value = (*flat, 1); return m
    d = f'{TEX}/tex1k/{tex}' if os.path.isdir(f'{TEX}/tex1k/{tex}') else f'{TEX}/textures/{tex}'; uv = t.nodes.new('ShaderNodeUVMap'); uv.uv_map = 'UVMap'; mp = t.nodes.new('ShaderNodeMapping'); mp.inputs[3].default_value = (scale,) * 3; t.links.new(uv.outputs[0], mp.inputs[0]); i = t.nodes.new('ShaderNodeTexImage'); i.image = bpy.data.images.load(f'{d}/diff.jpg', check_existing=True); t.links.new(mp.outputs[0], i.inputs[0]); mx = t.nodes.new('ShaderNodeMixRGB'); mx.blend_type = 'MULTIPLY'; mx.inputs[0].default_value = 1; mx.inputs[2].default_value = (*tint, 1); t.links.new(i.outputs[0], mx.inputs[1]); t.links.new(mx.outputs[0], b.inputs['Base Color']); return m
SHELL = []
def mesh(name, V, F, U, m):
    me = bpy.data.meshes.new(name); me.from_pydata([tuple(p) for p in V], [], F); me.materials.append(m); l = me.uv_layers.new(name='UVMap'); k = 0
    for f in U:
        for u in f: l.data[k].uv = u; k += 1
    o = bpy.data.objects.new(name, me); bpy.context.scene.collection.objects.link(o); SHELL.append(o); return o
def quad(name, a, b, c, d, m, nu=1, nv=1):
    a, b, c, d = map(Vector, (a, b, c, d)); lu, lv = (b - a).length, (d - a).length; mesh(name, [a, b, c, d], [(0, 1, 2, 3)], [[(0, 0), (lu, 0), (lu, lv), (0, lv)]], m)
def box(name, at, size, m, rot=(0, 0, 0), along=None, bevel=.006, bend=0):
    x, y, z = (s / 2 for s in size); V = [Vector((i * x, j * y, k * z)) for i in (-1, 1) for j in (-1, 1) for k in (-1, 1)]; F = [(0, 1, 3, 2), (4, 6, 7, 5), (0, 4, 5, 1), (2, 3, 7, 6), (0, 2, 6, 4), (1, 5, 7, 3)]; ax = along if along is not None else max(range(3), key=lambda i: size[i]); U = []; off = R.random() * 5
    for f in F:
        n = (V[f[1]] - V[f[0]]).cross(V[f[2]] - V[f[0]]); na = max(range(3), key=lambda i: abs(n[i])); o_ = [i for i in range(3) if i != na]; a_ = ax if ax in o_ else o_[0]; b_ = [i for i in o_ if i != a_][0]; U.append([(V[i][b_] + off, V[i][a_] + off * .7) for i in f])
    o = mesh(name, V, F, U, m); o.matrix_world = Matrix.Translation(at) @ Euler(rot).to_matrix().to_4x4()
    if bevel: b = o.modifiers.new('b', 'BEVEL'); b.width = bevel; b.segments = 2
    return o
def shell():
    fl = mat('M_Floor', 'weathered_planks', .55, (.80, .62, .46), .62); wa = mat('M_Wall', 'weathered_brown_planks', .5, (1.0, .84, .66), .85); pl = mat('M_Plaster', 'clay_plaster', .42, (1.12, .98, .80), .92); be = mat('M_Beam', 'dark_wooden_planks', .7, (.95, .78, .60), .75)
    quad('Floor', (-HX, 0, 0), (HX, 0, 0), (HX, LEN, 0), (-HX, LEN, 0), fl)
    for s in (-1, 1):
        a, b = ((s * HX, 0), (s * HX, LEN)) if s < 0 else ((s * HX, LEN), (s * HX, 0)); quad(f'Dado{s}', (*a, 0), (*b, 0), (*b, 1.1), (*a, 1.1), wa); quad(f'Wall{s}', (*a, 1.1), (*b, 1.1), (*b, WALL), (*a, WALL), pl)
        q = [(s * HX, 0, WALL), (s * HX, LEN, WALL), (s * FLAT, LEN, TOP), (s * FLAT, 0, TOP)]; quad(f'Slope{s}', *(q if s < 0 else (q[1], q[0], q[3], q[2])), wa)
    # the flat part of the ceiling, with the opening in it
    hx, hy, hw, hh = HATCH; [quad(f'Ceil{i}', (x1, y0, TOP), (x0, y0, TOP), (x0, y1, TOP), (x1, y1, TOP), wa) for i, (x0, x1, y0, y1) in enumerate(((-FLAT, FLAT, 0, hy - hh), (-FLAT, hx - hw, hy - hh, hy + hh), (hx + hw, FLAT, hy - hh, hy + hh), (-FLAT, FLAT, hy + hh, LEN)))]
    # both ends; the far one has the window
    def gable(name, y, s, hole=None):
        P = [(-HX, 0), (HX, 0), (HX, WALL), (FLAT, TOP), (-FLAT, TOP), (-HX, WALL)]; bm_ = [Vector((x, y, z)) for x, z in P]
        if not hole: quad(name + 'Dado', (-HX * s, y, 0), (HX * s, y, 0), (HX * s, y, 1.1), (-HX * s, y, 1.1), wa); V = [(x, y, z) for x, z in [(-HX, 1.1), (HX, 1.1)] + P[2:]]; f = tuple(range(6)); f = f if s > 0 else f[::-1]; mesh(name, V, [f], [[(V[i][0], V[i][2]) for i in f]], pl); return
        cx, cz, r = hole; n = 48; ring = [(cx + r * math.cos(a), cz + r * math.sin(a)) for a in (i / n * 2 * math.pi for i in range(n))]; out = []
        for x, z in ring:                                                                    # each rim point looks outwards until it meets the edge of the wall
            dx, dz = x - cx, z - cz; t = 99
            for (ax, az), (bx, bz) in zip(P, P[1:] + P[:1]):
                ex, ez = bx - ax, bz - az; D = dx * ez - dz * ex
                if abs(D) > 1e-9:
                    k = ((ax - cx) * ez - (az - cz) * ex) / D; u = ((ax - cx) * dz - (az - cz) * dx) / D
                    if k > 0 and -1e-6 <= u <= 1 + 1e-6: t = min(t, k)
            out.append((cx + dx * t, cz + dz * t))
        V = [(x, y, z) for x, z in ring] + [(x, y, z) for x, z in out]; F = [(i, i + n, (i + 1) % n + n, (i + 1) % n) for i in range(n)]
        for (px, pz) in P:                                                                    # and the corners it stepped over
            k = min(range(n), key=lambda i: (out[i][0] - px) ** 2 + (out[i][1] - pz) ** 2); a0 = math.atan2(pz - cz, px - cx) % (2 * math.pi); i = int(a0 / (2 * math.pi) * n) % n; V.append((px, y, pz)); F.append((i + n, len(V) - 1, (i + 1) % n + n))
        F = [f if s > 0 else f[::-1] for f in F]; mesh(name, V, F, [[(V[i][0], V[i][2]) for i in f] for f in F], pl)
        V = []; F = []; [V.extend([(cx + r * math.cos(a), y, cz + r * math.sin(a)), (cx + r * math.cos(a), y + .16, cz + r * math.sin(a))]) for a in (i / n * 2 * math.pi for i in range(n))]; F = [(2 * i, 2 * ((i + 1) % n), 2 * ((i + 1) % n) + 1, 2 * i + 1) for i in range(n)]; mesh(name + 'Reveal', V, F, [[(j * .1, (V[k][1] - y)) for j, k in enumerate(f)] for f in F], be)
        for q, w in ((r + .03, .055), (r - .015, .02)):                                       # frame
            V = []; m_ = 8
            for i in range(n * 2): a = i / (n * 2) * 2 * math.pi; V += [(cx + (q + w * math.cos(b)) * math.cos(a), y + .035 * math.sin(b) + (.0 if w > .03 else .09), cz + (q + w * math.cos(b)) * math.sin(a)) for b in (j / m_ * 2 * math.pi for j in range(m_))]
            F = [(i * m_ + j, i * m_ + (j + 1) % m_, ((i + 1) % (n * 2)) * m_ + (j + 1) % m_, ((i + 1) % (n * 2)) * m_ + j) for i in range(n * 2) for j in range(m_)]; o = mesh(name + f'Ring{w}', V, F, [[(V[k][0] * .8 + V[k][2] * .3, V[k][2]) for k in f] for f in F], be); o.data.polygons.foreach_set('use_smooth', [True] * len(o.data.polygons))
        for a in (0, math.pi / 2): box(name + f'Bar{a:.0f}', (cx, y + .09, cz), (2 * r, .035, .045), be, (0, a, 0))
        for a in range(4): a = a * math.pi / 2 + math.pi / 4; box(name + f'Spoke{a:.1f}', (cx + .72 * r * math.cos(a), y + .09, cz + .72 * r * math.sin(a)), (.56 * r, .025, .03), be, (0, -a, 0))
        V = []; F = []; [V.extend([(cx + .44 * r * math.cos(a), y + .075, cz + .44 * r * math.sin(a)), (cx + .50 * r * math.cos(a), y + .075, cz + .50 * r * math.sin(a))]) for a in (i / n * 2 * math.pi for i in range(n))]; mesh(name + 'Inner', V, [(2 * i, 2 * i + 1, 2 * ((i + 1) % n) + 1, 2 * ((i + 1) % n)) for i in range(n)], [[(0, 0), (.05, 0), (.05, .1), (0, .1)]] * n, be)
    gable('Near', 0, -1); gable('Far', LEN, 1, (0, 3.12, .78))
    # timber
    for y in (.02, 1.9, 3.6, 5.3, LEN - .02):
        box(f'Tie{y}', (0, y, WALL - .02), (2 * HX, .13, .15), be, (0, 0, R.gauss(0, .004)))
        for s in (-1, 1): l = math.hypot(HX - FLAT, TOP - WALL); box(f'Rafter{y}{s}', (s * (HX + FLAT) / 2, y, (TOP + WALL) / 2 - .05), (l, .11, .13), be, (0, s * math.atan2(TOP - WALL, HX - FLAT), 0)); box(f'Post{y}{s}', (s * (HX - .04), y, WALL / 2), (.10, .12, WALL), be)
    for s in (-1, 1): box(f'Purlin{s}', (s * FLAT, LEN / 2, TOP - .05), (.12, LEN, .12), be); box(f'Skirt{s}', (s * (HX - .012), LEN / 2, .06), (.024, LEN, .12), be); box(f'Rail{s}', (s * (HX - .012), LEN / 2, 1.1), (.03, LEN, .05), be)
    for y in (.012, LEN - .012): box(f'Skirt{y}', (0, y, .06), (2 * HX, .024, .12), be)
    # the way in: a frame round the opening, cardboard above it, and a ladder
    cb = mat('M_Card', None, 1, flat=(.36, .22, .115), ro=.9)
    for s in (-1, 1): box(f'Hatch{s}', (hx + s * (hw + .03), hy, TOP), (.06, 2 * hh + .12, .14), be); box(f'HatchE{s}', (hx, hy + s * (hh + .03), TOP), (2 * hw, .06, .14), be)
    for s in (-1, 1): quad(f'Card{s}', (s * hw, hy - s * hh, TOP), (s * hw, hy + s * hh, TOP), (s * hw, hy + s * hh, TOP + .75), (s * hw, hy - s * hh, TOP + .75), cb); quad(f'CardE{s}', (s * hw, hy + s * hh, TOP), (-s * hw, hy + s * hh, TOP), (-s * hw, hy + s * hh, TOP + .75), (s * hw, hy + s * hh, TOP + .75), cb)
    foot, head = Vector((0, .34, 0)), Vector((0, hy - hh + .05, TOP + .55)); d = head - foot; l = d.length; a = math.atan2(d.y, d.z)
    for s in (-1, 1): box(f'Ladder{s}', foot + d / 2 + Vector((s * .235, 0, 0)), (.045, .075, l), be, (-a, 0, 0))
    for i in range(15): p = foot + d * ((i + .9) / 15.8); box(f'Rung{i}', p, (.47, .034, .045), be, (-a, 0, R.gauss(0, .008)))
    for q, (x, y, z0, z1) in enumerate(json.load(open(f'{OUT}/ropes.json'))): box(f'Rope{q}', (x, y, (z0 + z1) / 2), (.009, .009, z1 - z0), mat('M_Rope', None, 1, flat=(.42, .30, .17), ro=.95) if not bpy.data.materials.get('M_Rope') else bpy.data.materials['M_Rope'], bevel=0); box(f'Knot{q}', (x, y, WALL - .02), (.022, .150, .172), bpy.data.materials['M_Rope'], bevel=0)
    # a rug, and a smaller one that did not match
    def rug(name, cx, cy, w, h, yaw):
        nx, ny = 36, 26; V = []; F = []; U = []
        for j in range(ny + 1):
            for i in range(nx + 1): u, v = i / nx - .5, j / ny - .5; x, y = u * w, v * h; V.append(Matrix.Rotation(yaw, 3, 'Z') @ Vector((x, y, 0)) + Vector((cx, cy, .010 + .007 * max(0, noise.noise((x * 2.1, y * 2.1, 4 + cx))) + (.012 * max(0, abs(u) * 2 - .93) / .07 * max(0, noise.noise((y * 3, 1, cx)))))))
        for j in range(ny):
            for i in range(nx): a = j * (nx + 1) + i; F.append((a, a + 1, a + nx + 2, a + nx + 1)); U.append([((i + p) / nx, (j + q) / ny) for p, q in ((0, 0), (1, 0), (1, 1), (0, 1))])
        o = mesh(name, V, F, U, mat('M_' + name, 'hessian_230', 1.6 if name == 'Rug' else 1.1, (.62, .20, .13) if name == 'Rug' else (.30, .36, .34), .95)); o.data.polygons.foreach_set('use_smooth', [True] * len(F))
    rug('Rug', way(4.75), 4.75, 1.95, 1.35, .06); rug('Rug2', .02, 1.25, 1.05, .72, -.12)

LAMPS = {'lantern': (.62, 7), 'oil_lamp': (.55, 5), 'desklamp': (.72, 8), 'sconce': (.6, 6), 'diya': (.45, 4)}
def lights(put):
    S = bpy.context.scene; L = bpy.data.lights.new('sun', 'SUN'); L.energy = 26; L.angle = .02; L.color = (1, .76, .48); o = bpy.data.objects.new('sun', L); to = Vector((-.10, 4.35, .2)) - Vector((0, LEN, 3.12)); o.rotation_euler = to.to_track_quat('-Z', 'Y').to_euler(); S.collection.objects.link(o)
    def area(n, at, look, sx, sy, e, c): L = bpy.data.lights.new(n, 'AREA'); L.shape = 'RECTANGLE'; L.size, L.size_y, L.energy, L.color = sx, sy, e, c; o = bpy.data.objects.new(n, L); o.location = at; o.rotation_euler = (Vector(look) - Vector(at)).to_track_quat('-Z', 'Y').to_euler(); S.collection.objects.link(o); o.visible_camera = False
    area('sky', (0, LEN + .3, 3.12), (0, 3, 1.2), 1.5, 1.5, 300, (1, .86, .68)); area('home', (HATCH[0], HATCH[1], TOP + .72), (HATCH[0], HATCH[1], 0), 1.1, .9, 170, (1, .90, .76)); area('fill', (0, 3.4, TOP - .12), (0, 3.4, 0), 1.4, 5.5, 150, (1, .85, .70)); W = bpy.data.worlds.new('w'); S.world = W; W.use_nodes = True; W.node_tree.nodes['Background'].inputs[0].default_value = (0, 0, 0, 1)
    out = []; seen = {}
    for i, m in put:
        if i in LAMPS: f, e = LAMPS[i]; me = bpy.data.objects['I_' + i].data; z = max(v.co.z for v in me.vertices); y = min(v.co.y for v in me.vertices); p = m @ Vector((0, y * .7 if i == 'sconce' else 0, z * f)); fw = (m.to_3x3() @ Vector((0, -.10, .02))); q = p + fw; L = bpy.data.lights.new('lamp', 'POINT'); L.energy = e; L.color = (1, .56, .22); L.shadow_soft_size = .05; o = bpy.data.objects.new('lamp', L); o.location = q; S.collection.objects.link(o); out.append([i, *[round(v, 3) for v in p]])
    return out
def scene_():
    put = [(d['id'], Matrix([d['m'][k * 4:k * 4 + 4] for k in range(4)])) for d in json.load(open(f'{OUT}/heap.json'))]; O = load(sorted({i for i, _ in put}))
    for k, (i, m) in enumerate(put): o = bpy.data.objects.new(f'H{k}_{i}', O[i].data); o.matrix_world = m; bpy.context.scene.collection.objects.link(o)
    shell(); lamps = lights(put); S = bpy.context.scene; S.render.engine = 'CYCLES'; S.cycles.use_denoising = True; S.cycles.max_bounces = 5; S.cycles.diffuse_bounces = 4; S.view_settings.view_transform = 'AgX'; S.view_settings.exposure = .3; say('scene'); return put, lamps

bpy.ops.wm.read_factory_settings(use_empty=True)
if WHAT == 'heap': heap()
elif WHAT == 'look':
    exec(open(f'{ROOT}/tools/blender/messy_light.py').read()); put, lamps, ALL = small_scene(); S = bpy.context.scene; out = A[1]; C = bpy.data.cameras.new('c'); o = bpy.data.objects.new('c', C); S.collection.objects.link(o); S.camera = o; S.render.resolution_x, S.render.resolution_y = 960, 540; S.cycles.samples = 20; C.clip_start = .02
    for k in range(1, len(A) - 1, 8): x, y, z, tx, ty, tz, fov = map(float, A[k + 1:k + 8]); o.location = (x, y, z); o.rotation_euler = (Vector((tx, ty, tz)) - Vector((x, y, z))).to_track_quat('-Z', 'Y').to_euler(); C.sensor_fit = 'VERTICAL'; C.angle = math.radians(fov); S.render.filepath = A[k]; bpy.ops.render.render(write_still=True); say('SHOT', A[k])
elif WHAT == 'clean':                                                                            # what the rays left grainy
    S = bpy.context.scene; a = np.load(f'{OUT}/light.npy').astype('f4'); n = a.shape[0]; a = np.nan_to_num(a)
    # gaps between the islands take the light of what is next to them, or black creeps in over every edge
    has = a[..., 3] > .5; a[~has] = 0
    for _ in range(14):
        s, w = np.zeros_like(a[..., :3]), np.zeros(has.shape, 'f4')
        for ax, d in ((0, 1), (0, -1), (1, 1), (1, -1)): h = np.roll(has, d, ax); s += np.roll(a[..., :3], d, ax) * h[..., None]; w += h
        new = ~has & (w > 0); a[new, :3] = s[new] / w[new][:, None]; has = has | new
    a[..., 3] = 1; im = bpy.data.images.new('L', n, n, float_buffer=True, alpha=True); im.colorspace_settings.name = 'Non-Color'; im.pixels.foreach_set(a.ravel()); im.filepath_raw = f'{OUT}/light.exr'; im.file_format = 'OPEN_EXR'; im.save(); im = bpy.data.images.load(f'{OUT}/light.exr'); im.colorspace_settings.name = 'Non-Color'
    # shown to a camera on a flat plane, one texel a pixel: the renderer's own cleaner takes the grain out (the compositor would want a screen)
    V = [(-.5, -.5, 0), (.5, -.5, 0), (.5, .5, 0), (-.5, .5, 0)]; me = bpy.data.meshes.new('p'); me.from_pydata(V, [], [(0, 1, 2, 3)]); l = me.uv_layers.new(name='UVMap'); [setattr(l.data[k], 'uv', (v[0] + .5, v[1] + .5)) for k, v in enumerate(V)]; o = bpy.data.objects.new('p', me); S.collection.objects.link(o); m = bpy.data.materials.new('m'); m.use_nodes = True; t = m.node_tree; t.nodes.clear(); x, e, u = t.nodes.new('ShaderNodeTexImage'), t.nodes.new('ShaderNodeEmission'), t.nodes.new('ShaderNodeOutputMaterial'); x.image = im; x.interpolation = 'Closest'; t.links.new(x.outputs[0], e.inputs[0]); t.links.new(e.outputs[0], u.inputs[0]); me.materials.append(m)
    c = bpy.data.cameras.new('c'); c.type = 'ORTHO'; c.ortho_scale = 1; S.camera = bpy.data.objects.new('c', c); S.camera.location = (0, 0, 1); S.collection.objects.link(S.camera); S.render.engine = 'CYCLES'; S.cycles.samples = 1; S.cycles.pixel_filter_type = 'BOX'; S.cycles.use_denoising = True; S.cycles.denoiser = 'OPENIMAGEDENOISE'; S.cycles.denoising_input_passes = 'RGB'; S.cycles.denoising_prefilter = 'NONE'; S.render.resolution_x = S.render.resolution_y = n; S.render.use_compositing = False; S.view_settings.view_transform = 'Raw'; S.render.image_settings.file_format = 'OPEN_EXR'; S.render.image_settings.color_depth = '16'; S.render.filepath = f'{OUT}/clean.exr'; bpy.ops.render.render(write_still=True); im = bpy.data.images.load(S.render.filepath); a = np.empty(n * n * 4, 'f4'); im.pixels.foreach_get(a); np.save(f'{OUT}/clean.npy', a.reshape(n, n, 4)[..., :3].astype('f2')); [os.remove(f) for f in (f'{OUT}/clean.exr', f'{OUT}/light.exr')]; say('clean')
elif WHAT == 'light': exec(open(f'{ROOT}/tools/blender/messy_light.py').read())
