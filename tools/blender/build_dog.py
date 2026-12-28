"""His dog. Bones by ahnaftauseef (Sketchfab, CC BY, credited), sorted by tools/make_bones.py; collar and tag made here.   blender -b --factory-startup --python tools/blender/build_dog.py [-- quick]"""
import bpy, sys, os, time, math, numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); from bakery import *
WORK = f'{ROOT}/assets_src/soldier'; T0 = time.time(); say = lambda *a: print('DOG', round(time.time() - T0), *a, flush=True); Q = 'quick' in sys.argv
bpy.ops.wm.read_factory_settings(use_empty=True); S = bpy.context.scene; d = np.load(f'{WORK}/dog.npz'); z = lambda p: np.stack([p[..., 0], -p[..., 2], p[..., 1]], -1); v, f, bone, names, par = z(d['v']), d['f'], d['bone'], [str(k) for k in d['names']], [str(k) for k in d['parent']]; J = dict(zip(names, z(d['joint']))); IX = {k: i for i, k in enumerate(names)}
bl = make('BONES', v, f); W = np.zeros((len(v), len(names) + 2)); W[np.arange(len(v)), bone] = 1; HT = tree(bl)
# where his eyes were: the deepest place behind each brow
E = {}
for g, s in ((1, 'eyeL'), (-1, 'eyeR')):
    sk = v[np.isin(bone, [IX['head']])]; lo, hi = sk.min(0), sk.max(0); best = None; dr = Vector((-g * .80, .52, -.12)).normalized()
    for y in np.linspace(lo[1] + .42 * (hi[1] - lo[1]), lo[1] + .74 * (hi[1] - lo[1]), 26):
        for h in np.linspace(lo[2] + .40 * (hi[2] - lo[2]), lo[2] + .72 * (hi[2] - lo[2]), 20):
            ds = []
            for a, b in ((0, 0), (.010, 0), (-.010, 0), (0, .009), (0, -.009)):
                h_ = HT.ray_cast(Vector((g * .020, y + a, h + b)) - dr * .3, dr, .6); ds.append(h_[3] if h_[0] is not None else .28)
            m = min(ds[1:]) * .4 + ds[0] * .6
            if best is None or m > best[0]: best = (m, y, h, ds)
    say(s, [np.round(x, 3) for x in best[1:3]], np.round(best[3], 3)); E[s] = np.array(Vector((g * .020, best[1], best[2])) - dr * .3 + dr * (best[3][0] - .0125)); say(E[s].round(3))
m_ = (E['eyeL'] + E['eyeR'] * [-1, 1, 1]) / 2; E = {'eyeL': m_, 'eyeR': m_ * [-1, 1, 1]}
def ball(name, at, r): bpy.ops.mesh.primitive_uv_sphere_add(segments=24, ring_count=14, radius=r, location=at); o = bpy.context.object; o.name = name; o.scale = (.62, 1, 1.12); bpy.ops.object.transform_apply(location=True, scale=True); [setattr(p, 'use_smooth', True) for p in o.data.polygons]; return o
ey = [ball(k, E[k], .0120) for k in ('eyeL', 'eyeR')]
# ---- the collar: his master's belt, three holes shorter, and a tag with his name
n3 = (J['n2'] + J['n3']) / 2; ax = J['n5'] - J['n1']; ax /= np.linalg.norm(ax); u = np.array([1., 0, 0]); w = np.cross(ax, u); near = v[np.isin(bone, [IX[f'n{k}'] for k in range(1, 5)])]; near = near[np.abs((near - n3) @ ax) < .022]; cx = np.array([0, *near.mean(0)[1:]]); rx = np.abs((near - cx) @ u).max() + .011; rw = np.abs((near - cx) @ w).max() + .011; say('collar', round(rx, 3), round(rw, 3)); t = np.linspace(0, 2 * math.pi, 96, endpoint=False)
drop = -.010 * w * np.sign(w[2]); ringp = lambda r, h, k=0.: cx + drop + (rx + r) * np.cos(t)[:, None] * u + (rw + r) * np.sin(t)[:, None] * w + (h + .0012 * np.sin(t * 5 + k))[:, None] * ax
col = grid('COLLAR', np.stack([ringp(-.0012, -.0125), ringp(.0012, -.0128), ringp(.0022, -.010), ringp(.0024, 0), ringp(.0022, .010), ringp(.0012, .0128), ringp(-.0012, .0125), ringp(-.0012, 0), ringp(-.0012, -.0125)]), True)
low = -np.sign(w[2]); a0 = low * math.pi / 2; at = lambda a, r, h=0.: cx + drop + (rx + r) * math.cos(a) * u + (rw + r) * math.sin(a) * w + h * ax
def loop(name, c, e1, e2, r1, r2, th, n=40, sides=8): a = np.linspace(0, 2 * math.pi, n + 1); return tube(name, c + r1 * np.cos(a)[:, None] * e1 + r2 * np.sin(a)[:, None] * e2, th, sides, cap=False)
ot = lambda a: math.cos(a) * u + math.sin(a) * w; tg = lambda a: -math.sin(a) * u + math.cos(a) * w; met = [loop('ring', at(a0, .0095), ax, ot(a0), .0065, .0065, .0011)]; bk = a0 + .95; met += [loop('buckle', at(bk, .0040), ax, tg(bk), .0165, .0120, .0017, 4 * 12), tube('pin', np.array([at(bk - .16, .0050), at(bk, .0062), at(bk + .17, .0046)]), .0012, 6)]; met += [put_ for put_ in [ball(f'rv{i}', at(bk - .38 - .24 * i, .0026), .0022) for i in range(3)]]; met = join('BRASS', met)
tc = at(a0, .0095 + .0065 + .0150); dn = np.array([0, 0, -1.]); fr_ = np.array([0, -1., 0]); tagp = lambda q: tc + q[:, :1] * u + q[:, 1:2] * -dn + q[:, 2:3] * fr_
bn = []                                                                       # a tag in the shape of a bone, naturally
for i, a in enumerate(np.linspace(0, 2 * math.pi, 72, endpoint=False)): c, s_ = math.cos(a), math.sin(a); r = .0065 + .0085 * abs(c) ** 1.2 ; x = c * (r + .006); y = s_ * (.0052 + .0045 * min(1, abs(c) * 1.5) ** 2); y *= 1 - .28 * math.exp(-(s_ / .22) ** 2) if abs(c) > .8 else 1; bn.append((x * 1.15, y * 1.25))
bn = np.array(bn); L = []
for r, h in ((0, .0014), (.55, .0014), (.93, .0014), (1, .0008), (1, -.0008), (.93, -.0014), (0, -.0014)): L.append(tagp(np.c_[bn * r, np.full(len(bn), h)]))
tag = grid('TAG', np.array(L), True)
# ---- skin: every bone is stiff; the collar lies on his neck, the tag swings by itself
order = names + ['eyeL', 'eyeR', 'collar', 'tag']; P = dict(zip(names, [p or None for p in par])) | {'eyeL': 'head', 'eyeR': 'head', 'collar': 'n3', 'tag': 'collar'}; J |= E | {'collar': cx + drop, 'tag': at(a0, .0095)}; NI = {k: i for i, k in enumerate(order)}
def one(o, k): w_ = np.zeros((len(o.data.vertices), len(order))); w_[:, NI[k]] = 1; skin(o, w_, order)
skin(bl, np.pad(W, ((0, 0), (0, 2))), order); [one(o, k) for o, k in ((col, 'collar'), (met, 'collar'), (tag, 'tag'), (ey[0], 'eyeL'), (ey[1], 'eyeR'))]
for o, k in ((bl, 'bone'), (col, 'leather'), (met, 'brass'), (tag, 'brass')): o.data.materials.clear(); m = bpy.data.materials.get('T_' + k) or bpy.data.materials.new('T_' + k); m.use_nodes = True; o.data.materials.append(m)
def setup(mat):
    k = mat.name[2:]; n = M(mat, ao=.022)
    if k == 'brass': return metal(n, (.42, .245, .080), (.72, .50, .21), (.16, .085, .030), (.95, .76, .44))
    if k == 'leather': return leather(n, (.150, .030, .020), (.290, .070, .042), (.45, .22, .13), .7)     # it was red once
    return oldbone(n)
for o in S.objects: o.select_set(False)
ob = join('DOG', [bl, col, met, tag]); bpy.context.view_layer.objects.active = ob; [ob.data.uv_layers.remove(l) for l in list(ob.data.uv_layers)]; ob.data.uv_layers.new(name='a'); bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.uv.smart_project(angle_limit=1.15, island_margin=.001, area_weight=.2); bpy.ops.object.mode_set(mode='OBJECT'); say('unwrapped', len(ob.data.polygons)); bake([ob], 'BONE', 1024 if Q else 2048, setup, WORK, 8, say); eyem = plain('EYE', (.045, .017, .008), .78)
for o in ey: o.data.materials.clear(); o.data.materials.append(eyem)
A = rig('Dog', order, P, J)
for o in (ob, *ey): m = o.modifiers.new('a', 'ARMATURE'); m.object = A; o.parent = A
[i.pack() for i in bpy.data.images if i.name.startswith('BONE_')]; bpy.ops.wm.save_as_mainfile(filepath=f'{WORK}/dog.blend'); out(f'{ROOT}/public/assets/models/dog.glb')
