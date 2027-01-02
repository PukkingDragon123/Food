"""Anubis, part one: his shape.   blender -b --factory-startup --python tools/blender/build_anubis.py   -> assets_src/anubis/anubis.blend, w.npz
The body is the realistic man of Blender's human base meshes (CC0), made slimmer and stood with his arms down; the head is the jackal by Emma Johnson
(Sketchfab, CC BY, credited), smoothed, with its own jaw. Linen, collar, gold and tail are made here on his own body."""
import bpy, sys, os, math, time, json, numpy as np
from mathutils import Vector, Matrix
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); from bakekit import *; from mathutils.bvhtree import BVHTree
ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))); WORK = f'{ROOT}/assets_src/anubis'; T0 = time.time(); say = lambda *a: print('ANUBIS', round(time.time() - T0), *a, flush=True); rng = np.random.default_rng(4); V = np.array
bpy.ops.wm.open_mainfile(filepath=f'{WORK}/human.blend'); S = bpy.context.scene; B = bpy.data.objects['GEO-body_male_realistic']; B.name = 'BODY'; B.data.materials.clear(); B.vertex_groups.clear(); [B.modifiers.remove(m) for m in list(B.modifiers)]; B.data.shape_keys and B.shape_key_clear()
# ---------------------------------------------------------------- joints, measured on the mesh
L = dict(arm=(.185, .012, 1.355), fore=(.300, .000, 1.082), hand=(.380, -.066, .870), thigh=(.092, .000, .915), calf=(.140, .012, .468), foot=(.173, .047, .085), f00=(.4085, -.125, .803), f01=(.4187, -.1497, .7793), f02=(.4195, -.160, .759), f10=(.4165, -.111, .788), f11=(.430, -.127, .760), f12=(.4325, -.139, .735), f20=(.416, -.088, .783), f21=(.4293, -.099, .7555), f22=(.428, -.106, .734), f30=(.411, -.0675, .785), f31=(.4206, -.063, .758), f32=(.4235, -.0628, .738), f40=(.378, -.105, .850), f41=(.3685, -.135, .837), f42=(.3694, -.158, .819))
TIPS = dict(f02=(.415, -.172, .746), f12=(.429, -.139, .718), f22=(.425, -.106, .714), f32=(.422, -.059, .723), f42=(.366, -.174, .803), foot=(.215, -.11, .02))
H0 = dict(pelvis=V((0, 0, .955)), chest=V((0, .012, 1.10)), neck=V((0, .020, 1.425)), head=V((0, .010, 1.60))); PAR = dict(pelvis=None, chest='pelvis', neck='chest', head='neck')
for g, s in ((1, 'L'), (-1, 'R')):
    for k, p in L.items(): H0[k + s] = V((p[0] * g, p[1], p[2]), float)
    PAR.update({f'arm{s}': 'chest', f'fore{s}': f'arm{s}', f'hand{s}': f'fore{s}', f'thigh{s}': 'pelvis', f'calf{s}': f'thigh{s}', f'foot{s}': f'calf{s}'}); PAR.update({f'f{i}{j}{s}': f'hand{s}' if j == 0 else f'f{i}{j - 1}{s}' for i in range(5) for j in range(3)})
BN = list(H0)
# ---------------------------------------------------------------- which bone each bit of him follows
A = bpy.data.objects.new('HEAT', bpy.data.armatures.new('HEAT')); S.collection.objects.link(A); bpy.context.view_layer.objects.active = A; bpy.ops.object.mode_set(mode='EDIT'); kid = {}
for k in BN:
    if PAR[k]: kid.setdefault(PAR[k], k)
for k in BN:
    b = A.data.edit_bones.new(k); b.head = Vector(H0[k]); base = k[:-1]; g = 1 if k[-1] == 'L' else -1; end = V(TIPS[base]) * (g, 1, 1) if base in TIPS and k[-1] in 'LR' else H0['f10' + k[-1]] if base == 'hand' else H0['chest'] if k == 'pelvis' else H0['neck'] if k == 'chest' else V((0, .01, 1.66)) if k == 'head' else H0[kid[k]]; b.tail = Vector(end)
bpy.ops.object.mode_set(mode='OBJECT'); [o.select_set(o in (A, B)) for o in S.objects]; bpy.context.view_layer.objects.active = A; bpy.ops.object.parent_set(type='ARMATURE_AUTO')
v0 = co(B); gs = [g.name for g in B.vertex_groups]; W = np.zeros((len(v0), len(BN)))
for x in B.data.vertices:
    for g in x.groups: W[x.index, BN.index(gs[g.group])] = g.weight
say('weights', (W.sum(1) < .5).sum(), 'loose'); W /= np.maximum(W.sum(1, keepdims=True), 1e-6); B.parent = None; B.modifiers.clear(); B.vertex_groups.clear(); bpy.data.objects.remove(A)
# ---------------------------------------------------------------- he stands: arms down, legs under him, fingers together
def to(a, b): return V(Vector(a).rotation_difference(Vector(b)).to_matrix())
def about(ax, t): return V(Matrix.Rotation(t, 3, Vector(ax)))
kids = lambda k: [k] + [c for b in PAR if PAR[b] == k for c in kids(b)]; R = {k: np.eye(3) for k in BN}
for g, s in ((1, 'L'), (-1, 'R')):
    h = lambda k: H0[k + s]; setR = lambda k, r: [R.__setitem__(b, r) for b in kids(k + s)]
    Ra = to(h('fore') - h('arm'), (.13 * g, .02, -1)); Rf = to(Ra @ (h('hand') - h('fore')), (.05 * g, -.14, -1)) @ Ra; Rh = to(Rf @ (h('f10') - h('hand')), (0, -.10, -1)) @ Rf; w = Rh @ (h('f00') - h('f30')); tw = math.atan2(w[0], -w[1]); T_ = about((0, 0, 1), -tw + .30 * g); setR('arm', Ra); setR('fore', about((0, 0, 1), (-tw + .30 * g) * .5) @ Rf); Rh = T_ @ Rh; setR('hand', Rh)
    for j in range(4): a, b, c = (h(f'f{j}{i}') for i in range(3)); d = V((0, -.10 - .09 * (1 - j), -1.)); r0 = to(Rh @ (b - a), d) @ Rh; r1 = to(r0 @ (c - b), d) @ r0; R[f'f{j}0{s}'], R[f'f{j}1{s}'] = r0, r1; R[f'f{j}2{s}'] = to(r1 @ (V(TIPS[f'f{j}2']) * (g, 1, 1) - c), d) @ r1
    Rt = to(h('calf') - h('thigh'), (.020 * g, .015, -1)); setR('thigh', Rt); Rc = to(Rt @ (h('foot') - h('calf')), (.010 * g, .075, -1)) @ Rt; setR('calf', Rc); R['foot' + s] = about((0, 0, 1), .10 * -g)
N1 = {}
def place(k):
    if k not in N1: p = PAR[k]; N1[k] = H0[k].copy() if p is None else place(p) + R[p] @ (H0[k] - H0[p])
    return N1[k]
for k in BN: place(k)
v = sum(W[:, j:j + 1] * ((v0 - H0[k]) @ R[k].T + N1[k]) for j, k in enumerate(BN)); up = -v[:, 2].min(); v[:, 2] += up; J = {k: p + [0, 0, up] for k, p in N1.items()}
# slimmer than a man: every limb drawn in towards its bone, the waist and the shoulders with it
THIN = dict(arm=.84, fore=.88, hand=.95, thigh=.86, calf=.88, foot=.95); q = np.zeros_like(v)
for j, k in enumerate(BN):
    b_ = k[:-1]; w = W[:, j:j + 1]; fac = THIN.get(b_)
    if fac is None: q += w * v; continue
    a_ = J[k]; e_ = J[{'arm': 'fore', 'fore': 'hand', 'hand': 'f10', 'thigh': 'calf', 'calf': 'foot'}[b_] + k[-1]] if b_ != 'foot' else a_ + [0, -.1, -.06]; d_ = (e_ - a_) / np.linalg.norm(e_ - a_); ax = a_ + np.outer((v - a_) @ d_, d_); q += w * (ax + (v - ax) * fac)
v = q; narrow = lambda p: np.stack([p[:, 0] * (1 - .065 * S_(p[:, 2], .70, 1.15)) * (1 - .07 * S_(p[:, 2], .92, 1.02) * (1 - S_(p[:, 2], 1.28, 1.42)) * (np.abs(p[:, 0]) < .19)), .01 + (p[:, 1] - .01) * (1 - .06 * S_(p[:, 2], .92, 1.02) * (1 - S_(p[:, 2], 1.36, 1.44))), p[:, 2]], 1)
low = v[:, 2].min(); v[:, 2] -= low; v = narrow(v); J = {k: narrow((p - [0, 0, low])[None])[0] for k, p in J.items()}; B.data.vertices.foreach_set('co', v.astype(f32).ravel()); B.data.update(); say({k: J[k].round(3).tolist() for k in BN if k[-1] != 'R' and k[0] != 'f' or k == 'footL'})
# ---------------------------------------------------------------- the jackal
old = set(S.objects); bpy.ops.import_scene.gltf(filepath=f'{ROOT}/assets_src/sketchfab/an_body.glb'); bpy.context.view_layer.update(); new = [o for o in S.objects if o not in old and o.type == 'MESH']; part = lambda k: next(o for o in new if o.name.startswith(k)); HK, HB = 1.13e-2, 118.
def world(o): M = V(o.matrix_world); return co(o) @ M[:3, :3].T + M[:3, 3]
hw = world(part('body_low')); r_ = lambda z: hw[(abs(hw[:, 2] - z) < 1.6) & (abs(hw[:, 0]) < 9)]; say('his neck', [(z, r_(z).mean(0).round(1).tolist(), r_(z).min(0).round(1).tolist(), r_(z).max(0).round(1).tolist()) for z in (118, 122, 126, 130, 134, 138)])
nc = r_(124.).mean(0); OFF = V((0, .022, 1.352)) - V((0, nc[1], 124.)) * HK; fit = lambda p: p * HK + OFF
def take(key, name, keep=None):
    o = part(key); p = fit(world(o)); o.parent = None; o.matrix_world = Matrix.Identity(4); o.data.vertices.foreach_set('co', p.astype(f32).ravel()); o.data.update(); o.name = name; o.data.materials.clear()
    if keep is not None:
        k = keep(p); import bmesh; bm = bmesh.new(); bm.from_mesh(o.data); bm.verts.ensure_lookup_table(); bmesh.ops.delete(bm, geom=[bm.verts[i] for i in np.where(~k)[0]], context='VERTS'); bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5); bm.to_mesh(o.data); bm.free(); o.data.update()
    o.data.polygons.foreach_set('use_smooth', [True] * len(o.data.polygons)); return o
zc = fit(V([[0, 0, 121.]]))[0][2]; HEAD = take('body_low', 'HEAD', lambda p: (p[:, 2] > zc - .012 - .25 * np.maximum(0, np.abs(p[:, 0]) - .06)) & (np.abs(p[:, 0]) < .125)); mod(HEAD, 'SUBSURF', levels=1, render_levels=1)
PARTS = {k: take(a, k) for k, a in dict(TEETH1='top_teeth', GUM1='top_jaw', GUM2='bottom_jaw', TEETH2='bottom_teeth', TONGUE='tongue', EYEL='left_eye', EYER='right_eye').items()}
for o in new:
    if o.name not in PARTS and o is not HEAD: bpy.data.objects.remove(o)
for o in [o for o in S.objects if o.type == 'EMPTY']: bpy.data.objects.remove(o)
# his neck goes into the shoulders instead of onto them, and the man's own head comes off
import bmesh
def cut(o, keep):
    bm = bmesh.new(); bm.from_mesh(o.data); bm.verts.ensure_lookup_table(); bmesh.ops.delete(bm, geom=[bm.verts[i] for i in np.where(~keep)[0]], context='VERTS'); bm.to_mesh(o.data); bm.free(); o.data.update(); return keep
W = W[cut(B, v[:, 2] < 1.452 - .42 * np.maximum(0, .04 - v[:, 1]))]; v = co(B); body = tree(B); hv = co(HEAD)
for i in np.where(hv[:, 2] < 1.455)[0]:
    p, n, _, d = body.find_nearest(Vector(hv[i])); k = S_(hv[i, 2], 1.455, 1.395) * (1 if p.z < 1.45 else 0); hv[i] = hv[i] * (1 - k) + V(p - n * .0045) * k
for g in (1, -1):                                                                # the ears come to a point
    k = np.where((hv[:, 0] * g > .02) & (hv[:, 2] > 1.70))[0]; z = hv[k, 2]; top = z.max(); t = (z - 1.70) / (top - 1.70); C_ = np.stack([np.interp(z, zz := np.linspace(1.70, top, 16), [hv[k][np.abs(z - q_) < .012][:, c_].mean() for q_ in zz]) for c_ in (0, 1)], 1); want = np.clip(1 - .58 * S_(t, .48, 1.04) ** 1.5, .40, 1); hv[k, :2] = C_ + (hv[k, :2] - C_) * want[:, None]; hv[k, 2] += .003 * S_(t, .72, 1)
HEAD.data.vertices.foreach_set('co', hv.astype(f32).ravel()); HEAD.data.update(); J['neck'] = V((0, .022, 1.425)); J['head'] = V((0, .018, 1.585)); SKIN = tree(B, HEAD)
# ---------------------------------------------------------------- what he wears. ring(): how far his body reaches, all round, at a height
hips = v[(np.abs(v[:, 0]) < .215) & (W[:, [BN.index(k) for k in BN if k[:3] in ('arm', 'for', 'han') or k[0] == 'f' and k[1].isdigit()]].sum(1) < .3)]; TH = np.arange(264) / 264 * 2 * math.pi
def ring(z, c=(0, .005), th=TH, pts=hips, tol=.012):
    w = pts[np.abs(pts[:, 2] - z) < tol][:, :2] - c; sup = np.max(w @ np.stack([np.sin(th), -np.cos(th)]), 0); d = th[1] - th[0]; r = np.empty(len(th))                                  # from the convex outline: cloth does not follow every hollow
    for i, t in enumerate(th): k = np.cos(th - t); g = k > .2; r[i] = np.min(sup[g] / k[g])
    f = np.fft.rfft(r); f[14:] = 0; return np.fft.irfft(f, len(th))
def put(r, z, c=(0, .005), th=TH): return np.stack([c[0] + np.sin(th) * r, c[1] - np.cos(th) * r, np.broadcast_to(z, len(th))], 1)
def name(o, m): o.data.materials.append(bpy.data.materials.get('T_' + m) or bpy.data.materials.new('T_' + m)); return o
G = {}; WAIST, HEM = 1.018, .545; rows = np.r_[np.linspace(WAIST, HEM, 25), HEM - .002, HEM + .004, HEM + .030]; P = []; base = None; saw = (TH * 46 / (2 * math.pi)) % 1; pleat = np.where(saw < .80, saw / .80, (1 - saw) / .20); ang = (TH + math.pi) % (2 * math.pi) - math.pi
for i, z in enumerate(rows):
    t = np.clip((WAIST - z) / (WAIST - HEM), 0, 1); r = ring(max(z, .56)) + .006; base = r if base is None else np.maximum(base * (1 - .002), r); swing = .030 * t ** 1.3 + .006 * t * np.sin(TH * 3 + 1.1) + .004 * t * np.sin(TH * 7 + .4); pl = (.0012 + .0085 * t ** .8) * (pleat - .5)
    drop = .012 * t * np.sin(TH * 2 + .6) ** 2; inn = [0, 0, 0, .004, .006][max(0, i - len(rows) + 5)] if i >= 24 else 0; P.append(put(base + swing + pl - inn, z - drop))
KILT = name(grid('KILT', np.array(P), True), 'linen'); uv = KILT.data.uv_layers
base = ring(WAIST)
def band(nm, z0, z1, off, mat, th=TH, prof=None):                                 # a hoop round his waist
    pr = prof or [(0, 0), (0, .6), (.12, 1), (.5, 1.1), (.88, 1), (1, .6), (1, 0)]; return name(grid(nm, np.array([put(ring(z0 + (z1 - z0) * a, th=th) + .003 + off * b, z0 + (z1 - z0) * a, th=th) for a, b in pr]), True), mat)
G['BELT'] = band('BELT', .992, 1.036, .0105, 'gold'); G['BELT2'] = band('BELT2', 1.0035, 1.0245, .0135, 'inlay')
# the apron: a stiff strip of linen with a hem of gold, hanging clear of the pleats
def front(x, z): r = ring(max(z, .56), th=TH); i = (np.round(np.arctan2(x, .15) / (TH[1]))).astype(int) % len(TH); return .005 - np.sqrt(np.maximum(0, (r[i] + .002) ** 2 - x ** 2))
def strip(nm, x0, x1, za, zb, w0, w1, off, mat, n=22, m=15):
    Q = []
    for i in range(n): t = i / (n - 1); z = za + (zb - za) * t; w = w0 + (w1 - w0) * t; x = np.linspace(-w, w, m); y = front(x, .80 if z < .80 else z) * (1 - .0) - off - .040 * t ** 1.2 - .006 * np.cos(x / w * 1.45) + .003 * t * np.sin(x / w * 5 + 3 * t); Q.append(np.stack([x, y, np.full(m, z) - .010 * t * (1 - (x / w) ** 2)], 1))
    return name(grid(nm, np.array(Q)), mat)
G['APRON'] = strip('APRON', 0, 0, 1.000, .600, .038, .056, .016, 'stripe'); G['APRON2'] = strip('APRON2', 0, 0, .640, .590, .0548, .0575, .0195, 'gold', 7, 15); mod(G['APRON2'], 'SOLIDIFY', thickness=.0035, offset=0)
bk = [(0, 0, .0), (.55, 0, .002), (.86, 0, .001), (1, 0, -.004)]; a = np.arange(40) / 40 * 2 * math.pi; y0 = front(np.zeros(1), 1.012)[0] - .0155; G['PLAQUE'] = name(grid('PLAQUE', np.array([np.stack([.030 * k * np.cos(a), np.full(40, y0 - h_), 1.013 + .034 * k * np.sin(a)], 1) for k, h_ in ((.02, .0050), (.5, .0046), (.74, .0036), (.80, .0066), (.92, .0070), (1., .004), (1.02, -.006))]), True), 'inlaid')
# a length of linen over his left shoulder, pinned under the collar
def over(path, width, nm, mat, off=.0045, n=80, m=37):
    q = V(path, float); t = np.linspace(0, len(q) - 1, n); i = np.minimum(len(q) - 2, t.astype(int)); f = (t - i)[:, None]; g = lambda k: q[np.clip(k, 0, len(q) - 1)]; c = .5 * (2 * g(i) + (g(i + 1) - g(i - 1)) * f + (2 * g(i - 1) - 5 * g(i) + 4 * g(i + 1) - g(i + 2)) * f ** 2 + (3 * g(i) - g(i - 1) - 3 * g(i + 1) + g(i + 2)) * f ** 3); Q = np.zeros((n, m, 3)); u = np.linspace(-1, 1, m)
    for a_ in range(n):
        d = c[min(n - 1, a_ + 1)] - c[max(0, a_ - 1)]; d /= np.linalg.norm(d); p, nn, *_ = SKIN.find_nearest(Vector(c[a_])); nn = V(nn); s_ = np.cross(d, nn); s_ /= np.linalg.norm(s_)
        for b_ in range(m): p, n2, *_ = SKIN.find_nearest(Vector(c[a_] + s_ * u[b_] * width * (.5 + .06 * math.sin(a_ * .16)))); fold = (.0068 * (.5 + .5 * math.cos(u[b_] * 14.5 + 1.1 * math.sin(a_ * .09))) + .0042 * (.5 + .5 * math.cos(u[b_] * 31 + 2.2 * math.sin(a_ * .07 + 1)))) * (1 - abs(u[b_]) ** 8); Q[a_, b_] = V(p) + V(n2) * (off + fold)
    for _ in range(3): Q[1:-1] = .5 * Q[1:-1] + .25 * (Q[2:] + Q[:-2]); Q[:, 1:-1] = .88 * Q[:, 1:-1] + .06 * (Q[:, 2:] + Q[:, :-2])
    return name(grid(nm, Q), mat)
G['SASH'] = over([(-.10, -.10, 1.015), (-.055, -.125, 1.10), (.010, -.13, 1.20), (.070, -.11, 1.31), (.100, -.02, 1.42), (.085, .08, 1.36), (.030, .12, 1.22), (-.035, .11, 1.10), (-.075, .09, 1.015)], .135, 'SASH', 'linen'); UNDER = tree(B, HEAD, G['SASH'])
# the collar: laid on his shoulders and let fall, row after row of beads
def collar(nm, r0, rows_, step, off, mat, n=168):
    th = np.arange(n) / n * 2 * math.pi; out_ = np.zeros((rows_, n, 3)); pts = []
    for j, t in enumerate(th):
        d = V((math.sin(t), -math.cos(t), 0)); p = V((0, .022, 1.447)) + d * r0 * V((1, 1.02, 1)) + V((0, 0, -.018 * max(0, math.cos(t)))); st = step * (1 + .30 * max(0, math.cos(t)) ** 1.5 - .10 * max(0, -math.cos(t)))
        for i in range(rows_):
            q_, n_, *_ = UNDER.find_nearest(Vector(p)); n_ = V(n_); s_ = V(q_) + n_ * off; out_[i, j] = s_; f_ = d * .62 + V((0, 0, -.78)); f_ -= n_ * (f_ @ n_); f_ /= np.linalg.norm(f_) + 1e-9; p = s_ + f_ * st
    for _ in range(14): out_ = .5 * out_ + .25 * (np.roll(out_, 1, 1) + np.roll(out_, -1, 1)); out_[1:-1] = .6 * out_[1:-1] + .2 * (out_[2:] + out_[:-2])
    for i in range(rows_):
        for j in range(n): q_, n_, _, dd = UNDER.find_nearest(Vector(out_[i, j])); n_ = V(n_); h_ = (out_[i, j] - V(q_)) @ n_; out_[i, j] += n_ * max(0, off * .8 - h_)
    return out_
ROWS = 10; SUB = 4; C0 = collar('COLLAR', .083, ROWS * SUB + 1, .0031, .0085, 'beads'); nrm = np.cross(np.roll(C0, -1, 1) - np.roll(C0, 1, 1), np.gradient(C0, axis=0)); nrm /= np.linalg.norm(nrm, axis=2, keepdims=True); flip = np.sign((nrm * (C0 - [0, .02, 1.2])).sum(2)).mean(); nrm *= flip or 1; from mathutils.kdtree import KDTree; kd = KDTree(C0.shape[0] * C0.shape[1]); [kd.insert(Vector(p), i) for i, p in enumerate(C0.reshape(-1, 3))]; kd.balance(); cut(G['SASH'], V([not (lambda h: h[2] < .030 and h[1] // C0.shape[1] < len(C0) - 7)(kd.find(Vector(p))) for p in co(G['SASH'])]))      # nothing of it under the beads
prof = np.abs(np.sin(np.arange(len(C0)) / SUB * math.pi))[:, None, None] ** .7
G['COLLAR'] = name(grid('COLLAR', np.concatenate([C0[:1] - nrm[:1] * .006, C0 + nrm * (.0005 + .0030 * prof), C0[-1:] - nrm[-1:] * .006]), True), 'beads')
me = G['COLLAR'].data; u_ = me.uv_layers.new(name='k'); nr = len(C0) + 2; n_ = C0.shape[1]
for pl in me.polygons:
    i, j = divmod(pl.index, n_)
    for l, (a_, b_) in zip(pl.loop_indices, ((i, j), (i, j + 1), (i + 1, j + 1), (i + 1, j))): u_.data[l].uv = (b_ / n_, (np.clip(a_ - 1, 0, nr - 3)) / SUB)
e0, en = C0[-1], nrm[-1]; dv, df = [], []; prof_ = [(0, 0), (.0022, .0015), (.0024, .006), (.0038, .012), (.0046, .0175), (.0034, .0225), (0, .0245)]; nd = 56
for k in range(nd):
    j = k / nd * n_; j0 = int(j) % n_; p = e0[j0] + en[j0] * .0016; t_ = C0[-1, j0] - C0[-6, j0]; t_ /= np.linalg.norm(t_); t_ = t_ * .8 + V((0, 0, -.2)); t_ /= np.linalg.norm(t_); nn = en[j0] - t_ * (en[j0] @ t_); nn /= np.linalg.norm(nn); s_ = np.cross(t_, nn); b0 = len(dv)
    for r_, h_ in prof_: dv += [p + t_ * h_ + (s_ * math.cos(a_) + nn * (.55 * math.sin(a_) + .35)) * r_ for a_ in np.arange(8) / 8 * 2 * math.pi]
    df += [(b0 + i * 8 + a_, b0 + i * 8 + (a_ + 1) % 8, b0 + i * 8 + 8 + (a_ + 1) % 8, b0 + i * 8 + 8 + a_) for i in range(len(prof_) - 1) for a_ in range(8)]
G['DROPS'] = name(make('DROPS', dv, df), 'drops')
# gold on his arms, his ankles, his throat: each hoop cut to what it goes round
def hoop(nm, a_, b_, at, wide, mat, off=.0035, prof=((0, -.3), (0, .9), (.08, 1.25), (.2, .9), (.8, .9), (.92, 1.25), (1, .9), (1, -.3)), pts=None, n=72):
    a_, b_ = V(a_), V(b_); d = (b_ - a_) / np.linalg.norm(b_ - a_); u1 = np.cross(d, [0, 1, 0]); u1 /= np.linalg.norm(u1); u2 = np.cross(d, u1); src = LIMB if pts is None else pts; th = np.arange(n) / n * 2 * math.pi; Q = []
    for f_, h_ in prof:
        t_ = at + wide * (f_ - .5); w = src - a_; l = w @ d; k = (np.abs(l - t_) < .009) & (np.linalg.norm(w - np.outer(l, d), axis=1) < .085); w = np.stack([w[k] @ u1, w[k] @ u2], 1); sup = np.max(w @ np.stack([np.cos(th), np.sin(th)]), 0); r = np.array([np.min(sup[np.cos(th - x) > .3] / np.cos(th - x)[np.cos(th - x) > .3]) for x in th]); F = np.fft.rfft(r); F[6:] = 0; r = np.fft.irfft(F, n) + .0012 + off * h_; Q.append(a_ + d * t_ + np.outer(r * np.cos(th), u1) + np.outer(r * np.sin(th), u2))
    return name(grid(nm, np.array(Q), True), mat)
for s, g in (('L', 1), ('R', -1)):
    LIMB = co(B)[W[:, [BN.index(k + s) for k in ('arm', 'fore', 'hand', 'calf', 'foot')]].sum(1) > .5]; la = np.linalg.norm(J['fore' + s] - J['arm' + s]); lf = np.linalg.norm(J['hand' + s] - J['fore' + s]); lc = np.linalg.norm(J['foot' + s] - J['calf' + s])
    G['ARM' + s] = hoop('ARM' + s, J['arm' + s], J['fore' + s], la * .50, .026, 'gold'); G['ARMI' + s] = hoop('ARMI' + s, J['arm' + s], J['fore' + s], la * .50, .012, 'inlay', .0050, ((0, 0), (0, 1), (1, 1), (1, 0)))
    G['CUFF' + s] = hoop('CUFF' + s, J['fore' + s], J['hand' + s], lf * .80, .050, 'gold'); G['CUFFI' + s] = hoop('CUFFI' + s, J['fore' + s], J['hand' + s], lf * .80, .030, 'inlay', .0050, ((0, 0), (0, 1), (1, 1), (1, 0))); G['ANK' + s] = hoop('ANK' + s, J['calf' + s], J['foot' + s], lc * .84, .024, 'gold')
G['CHOKER'] = hoop('CHOKER', (0, .020, 1.44), (0, .020, 1.60), .040, .017, 'gold', .0045, pts=co(HEAD))
# ears: a gold ring through one. Tail: as it should be
ev = co(HEAD); tip = ev[np.argmax(ev[:, 2] * (ev[:, 0] > 0))]; J['earL'] = V((.052, .035, 1.690)); J['earR'] = J['earL'] * [-1, 1, 1]; J['jaw'] = V((0, -.030, 1.562)); say('ear tip', tip.round(3)); TP = [(0, .085, .962), (0, .140, .955), (0, .200, .915), (0, .238, .850), (0, .252, .760), (0, .258, .665), (0, .270, .575), (0, .292, .500)]
def spl(q, n): q = V(q, float); t = np.linspace(0, len(q) - 1, n); i = np.minimum(len(q) - 2, t.astype(int)); f = (t - i)[:, None]; g = lambda k: q[np.clip(k, 0, len(q) - 1)]; return .5 * (2 * g(i) + (g(i + 1) - g(i - 1)) * f + (2 * g(i - 1) - 5 * g(i) + 4 * g(i + 1) - g(i + 2)) * f ** 2 + (3 * g(i) - g(i - 1) - 3 * g(i + 1) + g(i + 2)) * f ** 3)
tp = spl(TP, 40); tt = np.linspace(0, 1, 40); TAIL = tube('TAIL', tp, np.maximum(.0015, (.0185 + .0195 * np.exp(-((tt - .62) / .25) ** 2)) * np.sqrt(np.clip(1 - np.clip((tt - .74) / .262, 0, 1) ** 2, 0, 1))), 20); tv = co(TAIL); TAIL.data.vertices.foreach_set('co', (tv + lump(tv, 22)[:, None] * .0012).astype(f32).ravel()); TN = 7
for i in range(TN): J[f'tail{i}'] = tp[int(i / TN * 39)]
json.dump({'G': list(G), 'J': {k: list(map(float, p)) for k, p in J.items()}}, open(f'{WORK}/gear.json', 'w')); np.savez(f'{WORK}/w.npz', W=W, names=BN); bpy.ops.wm.save_as_mainfile(filepath=f'{WORK}/a1.blend'); say('tris', {o.name: len(o.data.polygons) for o in S.objects if o.type == 'MESH'})
