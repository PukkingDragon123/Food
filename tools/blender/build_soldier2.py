"""The soldier, part two: what he wears, made on his own body.   blender -b --factory-startup --python tools/blender/build_soldier2.py [-- quick]
The human half of his face starts from Blender Studio's Human Base Meshes 1.4.1 (CC0, download.blender.org/demo/asset-bundles/human-base-meshes -> assets_src/soldier/).
Blender space here: z up, he looks along -y, his left is +x.   assets_src/soldier/body.blend -> geared.blend"""
import bpy, bmesh, sys, os, math, time, numpy as np
from mathutils import Vector, Matrix
from mathutils.bvhtree import BVHTree
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); from bakekit import *
ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))); WORK = f'{ROOT}/assets_src/soldier'; T0 = time.time(); say = lambda *a: print('GEAR', round(time.time() - T0), *a, flush=True); rng = np.random.default_rng(11); PI = math.pi
bpy.ops.wm.open_mainfile(filepath=f'{WORK}/body.blend'); S = bpy.context.scene; C, B = bpy.data.objects['CLOTHES'], bpy.data.objects['BODY']; Z = np.load(f'{WORK}/w.npz'); BN = [str(k) for k in Z['names']]; J = dict(zip(BN, Z['J'])); WC, WB = Z['cl'], Z['bo']; cv, bv = co(C), co(B); HEAD = 1.13
MOUTH, NOSE, BROW = -.715, -.40, .165
LINEN = [((.44, .34), (-.5, .33), (-1.5, .24), .24, .0012, .40), ((.10, .40), (-.75, .275), (-1.5, -.05), .17, .0026, .10), ((-1.0, -.42), (-2., -.38), (-3., -.42), .30, .0010, -.98), ((-1.1, -.12), (-2., -.10), (-3., -.12), .30, .0018, -1.12), ((-1.1, -.76), (-2., -.70), (-3., -.75), .30, .0016, -1.05),
         ((.30, -1.04), (-.6, -.96), (-1.5, -.60), .24, .0014, .26), ((.15, -.98), (-.7, -.76), (-1.5, -.24), .165, .0030, .13)]   # three places it passes (round, up), width, thickness, where it ends
K = {}                                                                        # name -> (object, weights function or bone, material kind)
def uvs(o, n, m, su, sv, closed=True):                                         # rows n, columns m of a grid(): u goes round, v along
    l = o.data.uv_layers.new(name='k'); d = np.empty((len(o.data.polygons), 4, 2)); t = 0
    for i in range(n - 1):
        for j in range(m if closed else m - 1): d[t] = ((j / m * su, i / n * sv), ((j + 1) / m * su, i / n * sv), ((j + 1) / m * su, (i + 1) / n * sv), (j / m * su, (i + 1) / n * sv)); t += 1
    l.data.foreach_set('uv', d.astype(f32).ravel()); return o
# ---------------------------------------------------------------- the shape of his head, felt from outside: a radius for every direction
hj = J['head']; HC = hj + (np.array([0, -.004, 1.735]) - hj) * HEAD + np.array([0, 0, .006]); NA, NE = 360, 180; EL0, EL1 = -1.25, PI / 2
# somebody's face: the plain good one that everybody may use, stood where his is
with bpy.data.libraries.load(f'{WORK}/human_base_meshes_bundle.blend') as (a, b): b.objects = [k for k in a.objects if k.startswith('GEO-head_animation_realistic') and 'iris' not in k]
[S.collection.objects.link(o) for o in b.objects]; hu = next(o for o in b.objects if o.name == 'GEO-head_animation_realistic'); hu.modifiers[0].levels = 1; hu.modifiers.new('s', 'SUBSURF').levels = 1; bpy.context.view_layer.update(); dg = bpy.context.evaluated_depsgraph_get(); wo = lambda o: (lambda v, m: v @ m[:3, :3].T + m[:3, 3])(co(o.evaluated_get(dg)), np.array(o.matrix_world)); HE = np.array([1.46257, -.0507, .7667]); fit = lambda v: (v - HE) * 1.12 + np.array([0, .008, 1.748]); hv = fit(wo(hu)); me_ = bpy.data.meshes.new_from_object(hu.evaluated_get(dg)); hum = bpy.data.objects.new('FACE', me_); S.collection.objects.link(hum); me_.vertices.foreach_set('co', hv.astype(f32).ravel()); me_.materials.clear(); [setattr(q_, 'use_smooth', True) for q_ in me_.polygons]
bl = [fit(wo(o)) for o in b.objects if 'sclera' in o.name]; EC = next(v for v in bl if v[:, 0].mean() > 0).mean(0); tr_ = [tris(hum)] + [tris(o) for o in b.objects if 'sclera' in o.name]; of = np.cumsum([0, len(hv)] + [len(v) for v in bl][:-1]); HT = tree(make('ht', np.concatenate([hv] + bl), np.concatenate([np.asarray(t_) + o_ for t_, o_ in zip(tr_, of)]))); [bpy.data.objects.remove(o) for o in list(b.objects) + [bpy.data.objects['ht']]]
def dirs(az, el): az, el = np.broadcast_arrays(np.asarray(az, float), np.asarray(el, float)); return np.stack([np.cos(el) * np.sin(az), -np.cos(el) * np.cos(az), np.sin(el)], -1)
RA = np.zeros((NE, NA)); g_az, g_el = np.meshgrid(np.arange(NA) / NA * 2 * PI, np.linspace(EL0, EL1, NE)); DD = dirs(g_az, g_el)
for i in range(NE):
    for j in range(NA): d = Vector(DD[i, j]); h = HT.ray_cast(Vector(HC) + d * .3, -d, .29); RA[i, j] = .3 - h[3] if h[0] is not None else .10
def blur(a, s): 
    k = np.arange(-int(3 * s), int(3 * s) + 1); w = np.exp(-k * k / (2 * s * s)); w /= w.sum(); a = sum(w_ * np.roll(a, int(q), 1) for q, w_ in zip(k, w)); p = np.pad(a, ((len(k) // 2,) * 2, (0, 0)), 'edge'); return sum(w_ * p[i_:i_ + len(a)] for i_, w_ in enumerate(w))
sharp = RA.copy(); ear = np.exp(-((np.abs((g_az + PI) % (2 * PI) - PI) - 1.66) / .36) ** 2 - ((g_el + .06) / .42) ** 2); flat_ = blur(RA, 26); RA = np.minimum(RA, .17); soft = blur(RA * (1 - ear) + np.minimum(RA, flat_) * ear, 5); hard = blur(soft, 11)
def feel(F, d): d = np.asarray(d, float); el = np.arcsin(np.clip(d[..., 2] / np.linalg.norm(d, axis=-1), -1, 1)); az = np.arctan2(d[..., 0], -d[..., 1]) % (2 * PI); x = az / (2 * PI) * NA; y = np.clip((el - EL0) / (EL1 - EL0) * (NE - 1), 0, NE - 1.001); i, j = np.floor(y).astype(int), np.floor(x).astype(int) % NA; a, b = y - i, x - np.floor(x); q = (j + 1) % NA; return (1 - a) * ((1 - b) * F[i, j] + b * F[i, q]) + a * ((1 - b) * F[i + 1, j] + b * F[i + 1, q])
on = lambda d, off=0., F=None: HC + d * (feel(soft if F is None else F, d) + off)[..., None]
say('head felt', RA.min().round(3), RA.max().round(3), 'front', feel(soft, dirs(0, 0)).round(3)); print('PROFILE', ' '.join(f'{e:+.2f}:{x:.4f}' for e, x in zip(g_el[::3, 0], sharp[::3, 0]) if e < .7))
def ribbon(name, n, c, width, off, F=None, t0=0, t1=2 * PI, rows=150, cols=7, wrinkle=.0009, seed=0, ends=False):   # a strip wound round his head: n its axis, c how far up that axis (-1..1), width in radians
    n = np.array(n, float); n /= np.linalg.norm(n); u = np.cross([0, 1, 0], n); u /= np.linalg.norm(u); v = np.cross(n, u); full = t1 - t0 > 6.28; t = np.linspace(t0, t1, rows, endpoint=not full); s = np.linspace(-1, 1, cols); T_, S_g = np.meshgrid(t, s, indexing='ij'); cc = np.arcsin(np.clip(c + .035 * np.sin(T_ * 2 + seed), -.98, .98)) + S_g * width / 2 * (1 + .10 * np.sin(T_ * 3 + seed * 2)); d = np.cos(cc)[..., None] * (np.cos(T_)[..., None] * u + np.sin(T_)[..., None] * v) + np.sin(cc)[..., None] * n
    h = (off(d) if callable(off) else off) + wrinkle * (np.sin(S_g * 7 + 3 * np.sin(T_ * 5 + seed)) + .8 * lump(d, 6, seed)) + .0011 * (np.abs(S_g) > .8); p = on(d, h, F)
    if full: p = np.concatenate([p, p[:1]]); rows += 1
    return uvs(grid(name, p), rows, cols, 1, 14, False)
# ---------------------------------------------------------------- one half of him is still here, and needs a wash
ed = (EC - HC) / np.linalg.norm(EC - HC); EA, EE = float(np.arctan2(ed[0], -ed[1])), float(np.arcsin(ed[2])); say('eye at', round(EA, 3), round(EE, 3)); polar = lambda p: (lambda d: (np.arctan2(d[:, 0], -d[:, 1]), np.arcsin(np.clip(d[:, 2], -1, 1))))((p - HC) / np.linalg.norm(p - HC, axis=1, keepdims=True))
seam = lambda e: .012 * np.sin(e * 9 + .6) + .007 * np.sin(e * 27) + .004 * np.sin(e * 71 + 1)
calm = blur(sharp, 7); eq = lambda a, e: np.hypot((a - EA) / np.where(a > EA, 1.12, .86), (e - EE) / .92)
def skull_r(a, e):                                                             # a kind skull: everything round, nothing deep, a small smile
    a, e = np.asarray(a, float), np.asarray(e, float); r = feel(hard, dirs(a, e)) - .0035; b = np.abs((a + PI) % (2 * PI) - PI); tb = b; e0 = e; b = np.interp(b, [0, .496, 1.1, PI], [0, .365, .95, PI]); e = np.interp(e, [-1.25, -1.0, -.70, -.42, -.045, .30, PI / 2], [-1.05, -.80, -.455, -.215, .055, .33, PI / 2]); G = lambda ca, ce, wa, we, k=2: np.exp(-(((b - ca) / wa) ** 2 + ((e - ce) / we) ** 2) ** (k / 2)); q = np.hypot((b - .365) / 1.12, e - .055)
    r = r - .0125 * np.exp(-(q / .195) ** 4) + .0042 * np.exp(-((q - .270) / .060) ** 2) + .0035 * G(.30, .33, .30, .10); r = r - .0075 * G(0, -.13, .13, .16) + .0050 * G(.62, -.17, .22, .13) - .0110 * G(.74, -.47, .20, .15) - .0050 * G(1.08, .10, .26, .24) + .0045 * G(0, -.44, .42, .15, 4) + .0040 * G(0, -.80, .24, .13) + .0030 * G(.95, -.62, .26, .16)
    a = (a + PI) % (2 * PI) - PI; side = S_(a, -.02, -.07); m = -.455 + .20 * b ** 2; on_ = S_(b, .56, .47) * side; t = S_(np.abs(e - m), .125, .090) * on_; r = r - .0030 * np.exp(-((e - m) / .017) ** 2) * S_(b, .64, .52) - .0021 * t * np.exp(-((((tb / .078) + .5) % 1 - .5) / .13) ** 2) + .0013 * t; hole = np.exp(-(((b - .052) / .048) ** 2 + ((e + .215 + .55 * (b - .05)) / .078) ** 2) ** 2); k_ = S_(a, -.17, -.015); return (r - .0100 * hole) * (1 - k_) + (feel(sharp, dirs(a, e0)) - .0010) * k_, (1 - .8 * k_) * np.clip(.95 * hole + .34 * np.exp(-(q / .185) ** 4) + .55 * np.exp(-((e - m) / .013) ** 2) * S_(b, .62, .52) + .40 * t * np.exp(-((((tb / .078) + .5) % 1 - .5) / .10) ** 2), 0, 1)
KA, KE = np.meshgrid(np.arange(420) / 420 * 2 * PI, np.linspace(EL0, EL1, 230)); kr, dk = skull_r(KA, KE); sk = grid('SKULL', HC + dirs(KA, KE) * kr[..., None], True)
def dark(o, d): a = o.data.attributes.new('dk', 'FLOAT', 'POINT'); a.data.foreach_set('value', np.asarray(d, f32).ravel()); return o
dark(sk, dk)
def drop(o, gone, faces=False):
    bm = bmesh.new(); bm.from_mesh(o.data); bm.verts.ensure_lookup_table(); g_ = [bm.verts[i] for i in np.where(gone)[0]]; bmesh.ops.delete(bm, geom=g_, context='VERTS'); bm.to_mesh(o.data); bm.free(); return o
a, e = polar(co(sk)); drop(sk, (a > .035) & (a < PI - .25)); mod(sk, 'DECIMATE', ratio=.30); K['SKULL'] = (sk, 'head', 'bone')
v = co(hum); a, e = polar(v); rv = np.linalg.norm(v - HC, axis=1); q = eq(a, e); w_ = S_(q, .34, .20); inside = (rv < feel(sharp, dirs(a, e)) - .0045) & (q < .40); MZ = MOUTH; smile = np.exp(-((a - .235) / .11) ** 2 - ((e - MZ) / .10) ** 2); rv = rv * (1 - w_) + feel(calm, dirs(a, e)) * w_; v = HC + dirs(a, e + .040 * smile + .010 * np.exp(-((a - .30) / .16) ** 2 - ((e - MZ - .16) / .10) ** 2)) * (rv + .0016 * np.exp(-((a - .42) / .16) ** 2 - ((e - MZ - .22) / .13) ** 2))[:, None]; hum.data.vertices.foreach_set('co', v.astype(f32).ravel()); hum.data.update()
paint = lambda o, **k: [o.data.attributes.new(n_, 'FLOAT', 'POINT').data.foreach_set('value', np.asarray(x_, f32).ravel()) for n_, x_ in k.items()]; G_ = lambda a, e, ca, ce, wa, we, k=2: np.exp(-(((a - ca) / wa) ** 2 + ((e - ce) / we) ** 2) ** (k / 2))
def tell(o): a, e = polar(co(o)); b = np.abs(a); line = MZ + .06 * b; paint(o, lip=np.clip(G_(b, e, 0, MZ - .012, .235, .068, 4) * (1 - .0 * b), 0, 1), red=np.clip(G_(b, e, .52, -.17, .24, .17) + .8 * G_(b, e, 0, NOSE, .16, .11) + .9 * G_(b, e, 1.68, -.04, .30, .36) + .4 * G_(b, e, 0, -.72, .2, .12), 0, 1), brow=G_(a, e, .40, BROW, .27, .050, 4), dk=np.clip(.75 * np.exp(-((e - MZ - .040 * np.exp(-((b - .235) / .11) ** 2)) / .010) ** 2) * S_(b, .30, .22) + .35 * np.exp(-(eq(a, e) / .24) ** 4), 0, 1))
gone = (a < seam(e)) | (a > PI - .02) | (v[:, 2] < 1.548) | inside | (q < .165); tell(hum); drop(hum, gone); mod(hum, 'DECIMATE', ratio=.50)
n = 48; rr_ = np.linspace(0, .200, 9); pa = np.array([[(EA + (1.12 if math.cos(t) > 0 else .86) * x * math.cos(t), EE + .92 * x * math.sin(t)) for t in np.arange(n) / n * 2 * PI] for x in rr_]); pt = grid('LID', HC + dirs(pa[..., 0], pa[..., 1]) * (feel(calm, dirs(pa[..., 0], pa[..., 1])) - .0003 * S_(rr_, .15, .2)[:, None])[..., None], True); tell(pt)
hr = rng; hair_ = []
def lock(a0, e0, a1, e1, lift, r0, k=6, F=soft, sag=0.): t = np.linspace(0, 1, k); d = dirs(a0 + (a1 - a0) * t, e0 + (e1 - e0) * t - sag * t * (1 - t)); hair_.append(tube('h', HC + d * (feel(F, d) + lift * np.sin(t * PI * .75) + .0006)[:, None], r0 * np.maximum(.10, 1 - t ** 1.6), 4 if r0 < .001 else 6, ))
for _ in range(150): u = hr.random(); a0 = .115 + u * .52; e0 = BROW + .030 * math.sin(u * PI) - .055 * max(0, u - .55) / .45 + hr.normal(0, .015) * (1 - .5 * u); lock(a0, e0, a0 + .075 + hr.normal(0, .012), e0 + .045 * (1 - 1.7 * u) + hr.normal(0, .01), .0010, .00062, 4, sharp)
for _ in range(210): a0 = hr.uniform(.62, 2.95); e0 = .62 + hr.normal(0, .05) - .35 * S_(a0, 1.7, 2.5); front_ = a0 < 1.25; L_ = hr.uniform(.30, .52) * (1.45 if a0 > 1.95 else 1.); lock(a0, e0, a0 + hr.normal(.05, .07) - (.10 if front_ else 0), e0 - L_ * (.62 if front_ else 1.), .0055 + .004 * hr.random(), hr.uniform(.0022, .0040), 7)
for _ in range(9): a0 = hr.uniform(.02, .60); lock(a0, .64, a0 + hr.uniform(.05, .22), .36 + hr.uniform(-.05, .06), .010, hr.uniform(.0020, .0034), 7)
hm_ = join('HAIR', hair_); K['HAIR'] = (hm_, 'head', 'hair'); K['FACE'] = (join('FACE', [hum, pt]), ('face',), 'skin')
# ---------------------------------------------------------------- the other half is linen, wound round and round by somebody in a hurry, and bone where it has come loose
over_b = lambda k: (lambda d: (lambda a, e: np.where(a < 0, skull_r(a, e)[0] - feel(hard, d), feel(np.maximum(soft, hard), d) - feel(hard, d)) + k)(np.arctan2(d[..., 0], -d[..., 1]), np.arcsin(np.clip(d[..., 2], -1, 1))))
WR = []
for k, (p1, p2, p3, w, o_, ends_) in enumerate(LINEN): d1, d2, d3 = (dirs(*p_) for p_ in (p1, p2, p3)); n_ = np.cross(d2 - d1, d3 - d1); n_ *= np.sign(n_[2]) / np.linalg.norm(n_); WR.append(ribbon(f'b{k}', n_, float(n_ @ d1), w, over_b(o_), F=hard, seed=k * 1.7, rows=170, cols=9))
END = [x[5] for x in LINEN]
for k, o in enumerate(WR):                                                     # it has come off on one side, and nobody put it back
    a, e = polar(co(o)); T_ = END[k] + .030 * np.sin(e * 23 + k) + .018 * np.sin(e * 61 + 2 * k) + .010 * np.sin(e * 140); gone = (a > T_) & (a < 2.7); lift = np.exp(-np.clip(T_ - a, 0, 9) / .05) * (.0012 + .0014 * (k % 3)) * (a < T_ + .02); d = dirs(a, e); q = co(o) + d * lift[:, None]; o.data.vertices.foreach_set('co', q.astype(f32).ravel()); drop(o, gone)
for o in WR: mod(o, 'SOLIDIFY', thickness=.0010, offset=1)
K['GAUZE'] = (join('GAUZE', WR), 'head', 'linen'); u = np.linspace(0, 1, 26); say('face made', {k: len(x[0].data.polygons) for k, x in K.items()}); K['NECK'] = (tube('NECK', np.stack([u * 0, .050 - .014 * u, 1.49 + .155 * u], -1), .053 + .0022 * np.sin(u * 31) + .001 * np.sin(u * 57), 28), ('neck',), 'linen')
def frame(o, n): n = np.array(n, float); n /= np.linalg.norm(n); u = np.cross([0, 0, 1], n); u /= np.linalg.norm(u); return np.array(o, float), u, np.cross(n, u), n
def put(o, fr): O_, u, v, n = fr; q = co(o); q = O_ + q[:, :1] * u + q[:, 1:2] * v + q[:, 2:3] * n; o.data.vertices.foreach_set('co', q.astype(f32).ravel()); o.data.update(); return o
# ---- his bag, high on his chest: string, three buttons, a dog biscuit from another time
CT = tree(C); front = lambda x, z, off=0.: (lambda h: np.array([x, (h[0].y if h[0] is not None else -.12) - off, z]))(CT.ray_cast(Vector((x, -1, z)), Vector((0, 1, 0)))); BZ, BW, BH, BD = 1.292, .098, .092, .031; by = min(front(x, z)[1] for x in (-.08, 0, .08) for z in (1.22, 1.30, 1.37)); bpy.ops.mesh.primitive_cube_add(size=2); bag = bpy.context.object; bag.name = 'BAG'; mod(bag, 'BEVEL', width=.16, segments=3); mod(bag, 'SUBSURF', levels=3, subdivision_type='SIMPLE'); q = co(bag); q = q * [BW, BD, BH]; q[:, 1] *= 1 + .22 * (1 - (q[:, 0] / BW) ** 2) * (1 - (q[:, 2] / BH) ** 2); q += .0032 * lump(q, 14, 3)[:, None] * [1, 1, .6]; q[:, 2] -= .010 * (q[:, 0] / BW) ** 2 * (q[:, 2] > 0); q += [0, by - BD * .86, BZ]
bag.data.vertices.foreach_set('co', q.astype(f32).ravel()); bag.data.update(); mod(bag, 'SMOOTH', factor=.5, iterations=4); K['BAG'] = (bag, 'chest', 'canvas'); BT = tree(bag)
def over(x, z, off): h = BT.ray_cast(Vector((x, -1, z)), Vector((0, 1, 0))); return np.array([x, (h[0].y if h[0] is not None else by - BD * 1.8) - off, z])
fl = []
for i, u in enumerate(np.linspace(0, 1, 22)):
    z_ = BZ + BH * .96 - max(0, u - .22) / .78 * .098; row = []
    for x in np.linspace(-1, 1, 26):
        xx = x * (BW + .003); zz = z_ - (.012 * (1 - x * x) if u > .9 else 0) * (u - .9) / .1
        row.append(np.array([xx, by - BD * .1 - BD * 1.75 * min(1, u / .22), BZ + BH + .004 - .008 * x * x]) if u < .22 else over(xx * .985, min(zz, BZ + BH * .93), .0045 + .002 * math.sin(x * 5 + u * 4)))
    fl.append(row)
fl = grid('FLAP', np.array(fl)); mod(fl, 'SMOOTH', factor=.5, iterations=3); mod(fl, 'SOLIDIFY', thickness=.0026, offset=1); K['FLAP'] = (fl, 'chest', 'canvas'); st = []
for x in (-.052, .052): o_ = over(x, BZ + .012, .0065); st.append(put(lathe('stud', [(0, .0052), (.004, .0046), (.0062, .0026), (.0066, 0)], 20), (o_, np.array([1., 0, 0]), np.array([0, 0, 1.]), np.array([0, -1., 0]))))
K['STUDS'] = (join('STUDS', st), 'chest', 'brass')
# ---------------------------------------------------------------- the helmet, dented, tipped a little back; a poppy under its band
HX, HY, HZ = .121, .141, .098; prof = [(math.sin(a) ** .92, math.cos(a)) for a in np.linspace(0, PI / 2 * .985, 26)]; prof = [(r * 1., z) for r, z in prof] + [(1.03, -.035), (1.10, -.085), (1.20, -.130), (1.29, -.158), (1.345, -.170), (1.360, -.182), (1.345, -.190), (1.29, -.182), (1.19, -.158), (1.08, -.115), (.985, -.055), (.965, .06), (.93, .35), (.80, .62), (.5, .88), (0, .965)]
hm = lathe('HELMET', [(r, z) for r, z in prof], 120); q = co(hm); d = lump(q, .9, 21); q = q * [HX, HY, HZ]; q += (q / np.maximum(np.linalg.norm(q, axis=1, keepdims=True), 1e-6)) * (.0018 * d)[:, None]
for c_, w, dep in (((-.075, -.095, .045), .034, .012), ((.050, -.050, .088), .022, .0065), ((.095, .070, .040), .030, .009)): k_ = np.exp(-(np.linalg.norm(q - c_, axis=1) / w) ** 2); q -= (np.array(c_) / np.linalg.norm(c_)) * (dep * k_)[:, None]
q[:, 2] += .006 * np.sin(np.arctan2(q[:, 0], q[:, 1]) * 2 + 1) * (np.hypot(q[:, 0] / HX, q[:, 1] / HY) > 1.05); HMX = np.array(Matrix.Rotation(-.16, 3, 'X') @ Matrix.Rotation(.075, 3, 'Y')); HO = HC + np.array([0, .012, .062]); inhead = lambda x: x @ HMX.T + HO
hm.data.vertices.foreach_set('co', inhead(q).astype(f32).ravel()); hm.data.update(); K['HELMET'] = (hm, 'head', 'steel'); t = np.linspace(0, 2 * PI, 90, endpoint=False); bnd = np.stack([np.stack([HX * r * np.sin(t), -HY * r * np.cos(t), HZ * z + .0025 * np.sin(t * 3)], -1) for r, z in ((1.012, .16), (1.030, .15), (1.040, .03), (1.050, -.06), (1.034, -.07))]); bd = uvs(grid('BAND', inhead(bnd.reshape(-1, 3)).reshape(bnd.shape), True), 5, 90, 40, 2); K['BAND'] = (bd, 'head', 'burlap')
def poppy(at, n, size, seed, kind='poppy'):
    r = np.random.default_rng(seed); L = []; n = np.array(n, float); n /= np.linalg.norm(n); u = np.cross(n, [.3, .9, .2]); u /= np.linalg.norm(u); w = np.cross(n, u)
    for k in range(5):
        a0 = k / 5 * 2 * PI + r.normal(0, .12); ly = .0012 * (k % 2); P_ = np.zeros((9, 11, 3))
        for i, s in enumerate(np.linspace(.08, 1, 9)):
            for j, b in enumerate(np.linspace(-1, 1, 11)): x = s * size * (1 - .10 * abs(b) ** 3 + .04 * math.sin(b * 9 + k)); a = a0 + b * .78 * s ** .35; h = ly + size * (.55 * s ** 2 - .18 * s) + size * .05 * math.sin(b * 11 + s * 6 + k) * s; P_[i, j] = np.array(at) + x * (math.cos(a) * u + math.sin(a) * w) * (1 - .12 * s) + h * n
        L.append(grid('p', P_))
    f = join('petals', L); mod(f, 'SOLIDIFY', thickness=.0006); c = put(lathe('c', [(0, .0062), (.0030, .0058), (.0046, .0030), (.0042, 0), (.002, -.002)], 14), (np.array(at) + n * .0004, u, w, n)); return f, c
pet, eye, grn = [], [], []; hd = lambda x, y, z: inhead(np.array([[x * HX, y * HY, z * HZ]]))[0]
for (x, y, z), n, sz, sd in (((.86, -.60, .40), (.75, -.72, .55), .027, 1), ((1.03, -.28, .20), (1.0, -.25, .25), .021, 2)): f, c = poppy(hd(x, y, z), n, sz, sd); pet.append(f); eye.append(c); b0 = hd(x * .92, y * .4 + .25, -.02); grn.append(tube('stem', np.array([hd(x, y, z), hd(x * 1.02, y * .8 + .06, z * .7), hd(1.05, .02, .10), hd(1.06, .20, -.06), hd(1.10, .34, -.10)]), .0011, 6))
bud = hd(.98, .28, .42); grn.append(tube('stem', np.array([bud, hd(1.04, .22, .30), hd(1.06, .16, .1), hd(1.05, .14, -.06)]), .0009, 6)); grn.append(put(lathe('bud', [(0, .008), (.0032, .005), (.0038, 0), (.0026, -.005), (0, -.007)], 10), (bud, np.array([1., 0, 0]), np.array([0, 1., 0]), np.array([.3, .1, .95])))); K['PETALS'] = (join('PETALS', pet), 'head', 'petal'); K['EYES0'] = (join('EYES0', eye), 'head', 'pistil'); K['STEMS'] = (join('STEMS', grn), 'head', 'stem')
# chin strap, over the mask and all
over_mask = over_b(.0045)
cs = ribbon('CHIN', (0, -1, -.20), .10, .105, over_mask, F=hard, t0=.02, t1=PI - .02, rows=110, cols=5, wrinkle=.0001); q = co(cs); mod(cs, 'SMOOTH', factor=.5, iterations=6); mod(cs, 'SOLIDIFY', thickness=.0022, offset=1); K['CHIN'] = (cs, 'head', 'strap')
# ---------------------------------------------------------------- a scarf somebody knitted him, too long, twice round and one end over the bag
nk = J['neck']; t = np.linspace(0, 1, 210); a = -.9 + t * 4.35 * PI; rad = .106 + .010 * np.sin(a * 2.3) + .008 * t; zz = 1.572 + .036 * t * 1.0 + .012 * np.sin(a * 1.5 + .5) - .018 * np.cos(a); path = np.stack([nk[0] + rad * np.sin(a), nk[1] - .010 - rad * 1.02 * np.cos(a), zz], -1); r = .0285 + .003 * np.sin(a * 3.1); r[:14] *= np.linspace(.4, 1, 14); r[-14:] *= np.linspace(1, .5, 14); sc = uvs(tube('SC0', path, r, 26, .74), len(path) + 2, 26, 22, 330)
end = []; N_ = 74
for i, u in enumerate(np.linspace(0, 1, N_)):
    z_ = 1.560 - u * .385; x0 = .050 + .008 * math.sin(u * 4 + .4); hw = .034 + .004 * math.sin(u * 7) + .003 * u; row = []; ys = []
    for x in (x0 - hw, x0, x0 + hw): p = front(x, min(z_, 1.52), .012); ys.append(min(p[1], over(min(x, BW * .96), min(max(z_, BZ - BH * .9), BZ + BH * .9), .013)[1] if BZ - BH - .03 < z_ < BZ + BH + .03 else p[1]))
    y0 = min(ys)
    for s in np.linspace(-1, 1, 15): x = x0 + s * hw; y = y0 - .0045 * (1 - s * s) - .0025 * math.sin(s * 6 + u * 5) - .022 * (1 - S_(u, .02, .24)); row.append((x, y, z_ + .006 * math.sin(s * 3)))
    end.append(row)
end = np.array(end)
for _ in range(22): end[1:-1] = .5 * end[1:-1] + .25 * (end[2:] + end[:-2])
en = uvs(grid('SC1', end), N_, 15, 17, 74, False); mod(en, 'SOLIDIFY', thickness=.010, offset=-1); fr = []
for i in range(17): x, y, z_ = end[-1][min(14, int(i / 16 * 14))]; L_ = .030 + .012 * rng.random(); fr.append(tube('f', np.array([(x + (i / 16 * 14 % 1) * .005, y + .004, z_ + .004), (x + rng.normal(0, .003), y - .001, z_ - L_ * .5), (x + rng.normal(0, .005), y + .002, z_ - L_)]), [.0021, .0018, .0010], 6))
K['SCARF'] = (join('SCARF', [sc, en]), ('scarf',), 'knit'); K['FRINGE'] = (join('FRINGE', fr), 'chest', 'wool')
# ---------------------------------------------------------------- a rain cape that has been through all of it. It falls by itself
NR, NS = 46, 150; aa = np.linspace(.30, 2 * PI - .30, NS); rr = np.linspace(.072, .37, NR); P_ = np.stack([np.stack([nk[0] + r * np.sin(aa), nk[1] - .008 - r * np.cos(aa), np.full(NS, 1.562 + .02 * (1 - min(1, (r - .072) / .1)))], -1) for r in rr]); cp = uvs(grid('CAPE', P_), NR, NS, 24, 6, False); g = cp.vertex_groups.new(name='pin'); g.add([j for j in range(NS)] + [NS + j for j in range(NS)], 1, 'REPLACE')
arm = np.isin(np.argmax(WB, 1), [i for i, b in enumerate(BN) if b[0] == 'f' or b[:4] == 'hand' or b == 'head']); 
for o in (C, K['BAG'][0]): m = o.modifiers.new('col', 'COLLISION'); o.collision.thickness_outer = .006; o.collision.cloth_friction = 18
m = cp.modifiers.new('cloth', 'CLOTH'); s = m.settings; s.quality = 5; s.mass = .35; s.tension_stiffness = s.compression_stiffness = 18; s.shear_stiffness = 8; s.bending_stiffness = .9; s.air_damping = 3; s.vertex_group_mass = 'pin'; m.collision_settings.distance_min = .006; m.collision_settings.collision_quality = 3; m.point_cache.frame_end = 46; S.frame_start, S.frame_end = 1, 46
for f in range(1, 47): S.frame_set(f)
dg = bpy.context.evaluated_depsgraph_get(); q = co(cp.evaluated_get(dg)); cp.modifiers.clear(); cp.data.vertices.foreach_set('co', q.ravel()); cp.data.update(); [o.modifiers.clear() for o in (C, bag)]; say('cape fell', q.min(0).round(2), q.max(0).round(2)); q = q.reshape(NR, NS, 3)
rag = .30 + .035 * np.sin(aa * 5 + 1) + .030 * np.sin(aa * 11) + .020 * np.sin(aa * 29 + 2) + .012 * np.sin(aa * 61); holes = [((2.35, .24), (.10, .020)), ((4.6, .27), (.06, .030)), ((3.4, .29), (.14, .016)), ((1.2, .25), (.07, .018))]; ok = np.ones((NR, NS), bool)
for i, r in enumerate(rr): ok[i] = r < rag; [ok.__setitem__((i, slice(None)), ok[i] & (((aa - c[0]) / w[0]) ** 2 + ((r - c[1]) / w[1]) ** 2 > 1 + .5 * np.sin(aa * 90 + r * 300))) for c, w in holes]
bm = bmesh.new(); bm.from_mesh(cp.data); bm.verts.ensure_lookup_table(); bmesh.ops.delete(bm, geom=[bm.verts[i] for i in np.where(~ok.ravel())[0]], context='VERTS'); bm.to_mesh(cp.data); bm.free(); mod(cp, 'SMOOTH', factor=.4, iterations=2); mod(cp, 'SUBSURF', levels=1); mod(cp, 'DECIMATE', ratio=.42); mod(cp, 'SOLIDIFY', thickness=.0024, offset=1); K['CAPE'] = (cp, ('cloth',), 'cape')
# strap of the bag, round his neck and under the cape; and a cord round his waist
AL = []
for g in (-1, 1): u = np.linspace(0, 1, 40)[:, None]; a_, b_ = np.array([g * .093, by - BD * .2, BZ + BH * .72]), np.array([g * .088, nk[1] + .02, 1.545]); m_ = np.array([g * .118, by - .010, 1.485]); path = (1 - u) ** 2 * a_ + 2 * (1 - u) * u * m_ + u * u * b_; path[:, 1] = [min(y, front(x, min(z, 1.50), .005)[1]) if y < -.02 else y for x, y, z in path]; st_ = np.stack([path + [w, 0, .0] for w in np.linspace(-.0135, .0135, 5)], 1); st_ = grid('al', st_); mod(st_, 'SOLIDIFY', thickness=.0026); AL.append(st_)
K['SLING'] = (join('SLING', AL), 'chest', 'webbing')
# ---------------------------------------------------------------- gloves
hands = np.isin(np.argmax(WB, 1), [i for i, b in enumerate(BN) if (b[0] == 'f' and b[1].isdigit() or b[:4] in ('hand', 'fore')) and b[-1] == 'L']); bm = bmesh.new(); bm.from_mesh(B.data); bm.verts.ensure_lookup_table(); idl = bm.verts.layers.int.new('id'); [v.__setitem__(idl, v.index) for v in bm.verts]; bmesh.ops.delete(bm, geom=[bm.verts[i] for i in np.where(~hands)[0]], context='VERTS'); bm.to_mesh(B.data); bm.free(); ids = np.array([a.value for a in B.data.attributes['id'].data]); nm = np.array([v.normal[:] for v in B.data.vertices]); q = co(B) + nm * .0019; B.data.vertices.foreach_set('co', q.astype(f32).ravel()); B.data.update(); np.savez(f'{WORK}/w2.npz', hands=ids); K['GLOVES'] = (B, ('own',), 'glove')
bn, who = [], []; bone_ = lambda a, b, r0, k, name, n=13: (bn.append(tube('bn', np.array(a) + (np.array(b) - np.array(a)) * np.linspace(.03, .97, n)[:, None] + np.array([0, .0018, 0]) * np.sin(np.linspace(0, PI, n))[:, None], r0 * (.62 + .58 * np.abs(np.linspace(-1, 1, n)) ** 3.2) * np.where(np.abs(np.linspace(-1, 1, n)) > .97, .72, 1), 9)), who.append((name, len(bn[-1].data.vertices))))
hR, fR = J['handR'], J['foreR']; ax_ = (hR - fR) / np.linalg.norm(hR - fR); acr = J['f0' + '0R'] - J['f30R']; acr /= np.linalg.norm(acr)
for i, r0 in enumerate((.0082, .0087, .0082, .0070)):
    a, b, c = (J[f'f{i}{k}R'] for k in range(3)); tip = c + (c - b) * .86; w0 = hR + ax_ * .022 + acr * (.0145 - .0100 * i); bone_(w0, a, r0 * 1.02, 0, 'handR'); bone_(a, b, r0, 1, f'f{i}0R'); bone_(b, c, r0 * .90, 2, f'f{i}1R'); bone_(c, tip, r0 * .78, 3, f'f{i}2R')
a, b, c = (J[f'f4{k}R'] for k in range(3)); bone_(hR + ax_ * .014 + acr * .020, a, .0086, 0, 'handR'); bone_(a, b, .0086, 1, 'f40R'); bone_(b, c, .0080, 2, 'f41R'); bone_(c, c + (c - b) * .72, .0070, 3, 'f42R')
for k, (x, y) in enumerate(((-.012, .006), (.001, .004), (.013, .007), (-.007, .016), (.006, .017), (.016, .018))): bpy.ops.mesh.primitive_uv_sphere_add(segments=12, ring_count=8, radius=.0080, location=tuple(hR + acr * x + ax_ * y)); o = bpy.context.object; o.scale = (1, .8, .85); bpy.ops.object.transform_apply(location=True, scale=True); [setattr(p, 'use_smooth', True) for p in o.data.polygons]; bn.append(o); who.append(('handR', len(o.data.vertices)))
for x, r0 in ((-.0105, .0090), (.0110, .0078)): bone_(hR + acr * x - ax_ * .150, hR + acr * x * .9 - ax_ * .002, r0, 0, 'foreR', 17)
bh = join('BONEHAND', bn); K['BONEHAND'] = (bh, ('parts', [[a_, int(n_)] for a_, n_ in who]), 'bone')
# ---------------------------------------------------------------- eyes: two dots, as everybody has here
def dot(name, a, e, rx, rz, off): n = 14; P_ = np.array([[on(dirs(a + rx * r * math.cos(q), e + rz * r * math.sin(q)), np.array(off + .0016 * (1 - r * r))) for q in np.arange(28) / 28 * 2 * PI] for r in np.linspace(0, 1, 6)]); return grid(name, P_, True)
K['EYEL'] = (grid('EYEL', np.array([[HC + dirs(EA + .112 * r_ * math.cos(q), EE - .01 + .142 * r_ * math.sin(q)) * (float(feel(calm, dirs(EA + .112 * r_ * math.cos(q), EE - .01 + .142 * r_ * math.sin(q)))) + .0004 + .0022 * (1 - r_ * r_)) for q in np.arange(28) / 28 * 2 * PI] for r_ in np.linspace(0, 1, 6)]), True), 'eyeL', None); n = 14; K['EYER'] = (grid('EYER', np.array([[HC + dirs(-EA + .112 * r_ * math.cos(q), EE - .01 + .142 * r_ * math.sin(q)) * (float(skull_r(-EA, EE)[0]) + .0030 + .0022 * (1 - r_ * r_)) for q in np.arange(28) / 28 * 2 * PI] for r_ in np.linspace(0, 1, 6)]), True), 'eyeR', None); ey = {s: on(dirs(g * EA, EE), np.array(.007)) for g, s in ((1, 'eyeL'), (-1, 'eyeR'))}
import json; json.dump({k: [w if isinstance(w, str) else [w[0]] + [x if isinstance(x, list) else np.asarray(x).tolist() for x in w[1:]], m] for k, (o, w, m) in K.items()}, open(f'{WORK}/gear.json', 'w')); json.dump({k: v.tolist() for k, v in ey.items()} | {'HC': HC.tolist(), 'HEAD': HEAD, 'mouth': (HC + dirs(0, -.45) * .12).tolist()}, open(f'{WORK}/face.json', 'w'))
for k, (o, w, m) in K.items():
    o.name = k; say(k, len(o.data.vertices), sum(len(p.vertices) - 2 for p in o.data.polygons)); o.data.materials.clear(); mt = bpy.data.materials.get('T_' + str(m)) or bpy.data.materials.new('T_' + str(m)); mt.use_nodes = True; o.data.materials.append(mt); mt.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value = (*dict(linen=(.55, .47, .34), bone=(.72, .62, .44), skin=(.50, .30, .21), hair=(.10, .05, .025), rubber=(.17, .16, .12), brass=(.5, .32, .12), tin=(.2, .2, .2), canvas=(.30, .25, .15), hose=(.12, .10, .08), strap=(.13, .07, .04), steel=(.13, .15, .12), burlap=(.35, .26, .14), petal=(.62, .03, .02), pistil=(.01, .01, .01), stem=(.1, .2, .05), knit=(.60, .33, .07), wool=(.6, .33, .07), cape=(.13, .15, .10), webbing=(.3, .25, .15), glove=(.14, .075, .04), **{'None': (.05, .02, .01)})[str(m)], 1)
bpy.data.materials['T_None'].node_tree.nodes['Principled BSDF'].inputs['Roughness'].default_value = .8; bpy.ops.wm.save_as_mainfile(filepath=f'{WORK}/geared.blend')
