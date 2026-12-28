"""The giant as the game wants him: his head (with what moves with the jaw, the brows, a smile), the inside of his mouth, antlers, a jointed hand
that ends at the wrist, the rope wound round what the strings are tied to, and the plants of the wood he is made of.   blender -b --factory-startup --python tools/blender/build_giant.py -> public/assets/models/giant.glb
then node tools/unrotate.mjs public/assets/models/giant.glb && node tools/pack_glb.mjs --float public/assets/models/giant.glb"""
import bpy, bmesh, numpy as np, os, sys, mathutils
R = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))); G = R + '/assets_src/giant/'; f32 = np.float32; bpy.ops.wm.read_factory_settings(use_empty=True); sc = bpy.context.scene; say = lambda *a: print('GIANT', *a, flush=True)
bl = lambda v: np.stack([v[..., 0], -v[..., 2], v[..., 1]], -1).astype(f32); gl = lambda v: np.stack([v[..., 0], v[..., 2], -v[..., 1]], -1)
def mat(n): m = bpy.data.materials.get(n) or bpy.data.materials.new(n); m.use_nodes = True; return m
def mesh(name, v, f, m):
    me = bpy.data.meshes.new(name); me.vertices.add(len(v)); me.vertices.foreach_set('co', bl(v).ravel()); me.loops.add(len(f) * 3); me.polygons.add(len(f)); me.loops.foreach_set('vertex_index', f.ravel().astype('i4')); me.polygons.foreach_set('loop_start', np.arange(0, len(f) * 3, 3, dtype='i4')); me.update(calc_edges=True); me.shade_smooth(); me.materials.append(mat(m)); o = bpy.data.objects.new(name, me); sc.collection.objects.link(o); return o
def co(me): v = np.empty(len(me.vertices) * 3, f32); me.vertices.foreach_get('co', v); return gl(v.reshape(-1, 3))
def tris(me): me.calc_loop_triangles(); f = np.empty(len(me.loop_triangles) * 3, 'i4'); me.loop_triangles.foreach_get('vertices', f); return f.reshape(-1, 3)
def only(*L):
    bpy.ops.object.select_all(action='DESELECT'); [o.select_set(True) for o in L]; bpy.context.view_layer.objects.active = L[-1]
def applied(o, *mods):
    for t, kw in mods: m = o.modifiers.new(t, t); [setattr(m, k, x) for k, x in kw.items()]
    me = bpy.data.meshes.new_from_object(o.evaluated_get(bpy.context.evaluated_depsgraph_get())); o.modifiers.clear(); o.data = me; return o
def ao(L, dist, n):
    """how much sky every point sees"""
    sc.render.engine = 'CYCLES'; sc.cycles.device = 'CPU'; sc.cycles.samples = n; sc.render.bake.target = 'VERTEX_COLORS'; w = sc.world or bpy.data.worlds.new('w'); sc.world = w; w.light_settings.distance = dist; out = []
    for o in L: a = o.data.color_attributes.new('Sky', 'FLOAT_COLOR', 'POINT'); o.data.color_attributes.active_color = a; o.data.color_attributes.render_color_index = o.data.color_attributes.active_color_index
    only(*L); bpy.ops.object.bake(type='AO')
    for o in L: a = o.data.color_attributes['Sky']; q = np.empty(len(o.data.vertices) * 4, f32); a.data.foreach_get('color', q); out.append(q.reshape(-1, 4)[:, 0].copy()); o.data.color_attributes.remove(a)
    return out
def paint(o, *ch): a = o.data.color_attributes.new('Color', 'FLOAT_COLOR', 'POINT'); a.data.foreach_set('color', np.clip(np.stack(ch, -1), 0, 1).astype(f32).ravel()); o.data.color_attributes.active_color = a; o.data.color_attributes.render_color_index = o.data.color_attributes.active_color_index
def noise(P, f, seed=0):
    g = np.random.default_rng(seed); o = 0
    for k in range(4):
        q = P * f * 2 ** k
        for _ in range(3): d = g.normal(size=3); d /= np.linalg.norm(d); o = o + np.sin(q @ d * 6.28 + g.random() * 6.28 + 1.7 * np.sin(q @ np.roll(d, 1) * 4.1 + g.random() * 6.28)) * .5 ** k / 3
    return o

# ------------------------------------------------ the head
d = np.load(G + 'head.npz'); H = mesh('Head', d['v'], d['f'], 'stone'); a = H.data.attributes.new('_W', 'FLOAT_VECTOR', 'POINT'); a.data.foreach_set('vector', d['w'].ravel())
m = np.load(G + 'mouth.npz'); M = mesh('Mouth', m['v'], m['f'], 'mouth'); a = M.data.attributes.new('_W', 'FLOAT_VECTOR', 'POINT'); a.data.foreach_set('vector', m['w'].ravel())
e = np.load(G + 'antlers.npz'); A = applied(mesh('Antlers', e['v'], e['f'], 'wood'), ('DECIMATE', dict(ratio=.42))); A.data.shade_smooth()
sky = ao([H, M, A], .55, 48); paint(H, sky[0], d['moss'], d['cav'] * .5 + .5, d['bare']); paint(M, sky[1] * .6, 0 * sky[1], 0 * sky[1] + .5, 0 * sky[1]); av = co(A.data); n = np.empty(len(av) * 3, f32); A.data.vertex_normals.foreach_get('vector', n); n = gl(n.reshape(-1, 3)); paint(A, sky[2], np.clip(.15 + .75 * n[:, 1] + .45 * noise(av, 1.6, 2), 0, 1), .5 + .5 * noise(av, 5, 3), 0 * sky[2]); say('head', len(d['f']), 'antlers', len(A.data.polygons), 'sky', sky[0].mean())

# ------------------------------------------------ the hand: unit = 200 mm of the person who lent it, then S
S = .92; h = np.load(G + 'open_hand.npz'); v = h['v'].astype('f8'); v = (v - (v.min(0) + v.max(0)) / 2) / 200; f = h['f']; wrist, d_ = np.array([.168, .030, .400]), np.array([.10, .03, 1.0]); d_ /= np.linalg.norm(d_)
end = v[(v - wrist) @ d_ > .055]; q = end - end.mean(0); X = np.array([1, 0, -.10]); X /= np.linalg.norm(X); Y = np.cross(d_, X); rx, ry = np.percentile(np.abs(q @ X), 97), np.percentile(np.abs(q @ Y), 97); say('wrist', end.mean(0), rx, ry); ring = 56; L = [(-.03, .97), (.03, 1.0), (.075, .97), (.105, .84)]; V, F = [], []; th = np.arange(ring) / ring * 2 * np.pi
for t, s in L: V.append(end.mean(0) + d_ * t + s * (np.cos(th)[:, None] * X * rx * 1.02 + np.sin(th)[:, None] * Y * ry * 1.02))
for i in range(len(L) - 1):
    for j in range(ring): k = (j + 1) % ring; a, b, c, e_ = i * ring + j, i * ring + k, (i + 1) * ring + j, (i + 1) * ring + k; F += [(a, b, c), (b, e_, c)]
n0 = len(L) * ring; V.append(V[0].mean(0)[None]); V.append(V[len(L) - 1].mean(0)[None]); F += [(n0, (j + 1) % ring, j) for j in range(ring)] + [(n0 + 1, n0 - ring + j, n0 - ring + (j + 1) % ring) for j in range(ring)]
o = mesh('Hand', np.concatenate([v, *V]), np.concatenate([f, np.array(F) + len(v)]), 'stone'); applied(o, ('REMESH', dict(mode='VOXEL', voxel_size=.0062)), ('SMOOTH', dict(factor=.5, iterations=3))); v = co(o.data).astype('f8')
nn = np.empty(len(v) * 3, f32); o.data.vertex_normals.foreach_get('vector', nn); nn = gl(nn.reshape(-1, 3)); arm = np.clip(((v - wrist) @ d_ - .04) / .10, 0, 1)
v += nn * ((.0035 + .017 * arm) * noise(v * np.array([1, 1, .55]), 2.2, 5) + (.0016 + .004 * arm) * noise(v, 9, 6) - (.006 * np.exp(-(noise(v, 1.7, 9) / .09) ** 2)) * (.6 + arm))[:, None]                 # weather, and a crack here and there
v += d_ * (np.clip(((v - wrist) @ d_ - .14) / .06, 0, 1) * (.055 * noise(v, 3.1, 21) + .022 * noise(v, 9, 22) - .02))[:, None]                 # where it broke off, long ago
o.data.vertices.foreach_set('co', bl(v).ravel()); o.data.update(); applied(o, ('DECIMATE', dict(ratio=min(1, 40000 / (2 * len(o.data.polygons)))))); o.data.shade_smooth(); v = co(o.data).astype('f8')
mid = lambda x, z: (lambda p: (p[:, 1].min() + p[:, 1].max()) / 2)(v[np.hypot(v[:, 0] - x, v[:, 2] - z) < .022]); J = lambda x, z: np.array([x, mid(x, z), z])
FI = dict(index=[(-.037, -.056), (-.139, -.464)], middle=[(.064, -.084), (.066, -.546)], ring=[(.176, -.066), (.262, -.492)], little=[(.280, .000), (.408, -.334)]); B = {'hand': (wrist, None)}; TIP = {}
for k, (a, b) in FI.items():
    a, b = np.array(a), np.array(b); p = None
    for i, t in enumerate((0, .47, .755)): q = a + (b - a) * t; B[f'{k}{i}'] = (J(*q), p or 'hand'); p = f'{k}{i}'
    TIP[k] = J(*(a + (b - a) * .985))
for i, q in enumerate([(.010, .245), (-.170, .150), (-.300, .085)]): B[f'thumb{i}'] = (J(*q), f'thumb{i - 1}' if i else 'hand')
TIP['thumb'] = J(-.424, .066); say('joints', {k: [round(float(c), 3) for c in p] for k, (p, _) in B.items()})
o.data.vertices.foreach_set('co', bl((v - wrist) * S).ravel()); o.data.update(); B = {k: ((p - wrist) * S, u) for k, (p, u) in B.items()}; TIP = {k: (p - wrist) * S for k, p in TIP.items()}
ar = bpy.data.armatures.new('Arm'); rig = bpy.data.objects.new('Arm', ar); sc.collection.objects.link(rig); only(rig); bpy.ops.object.mode_set(mode='EDIT'); kids = {u: k for k, (p, u) in B.items() if u and u != 'hand'}
for k, (p, u) in B.items():
    b = ar.edit_bones.new(k); b.head = bl(p); t = B['middle0'][0] if k == 'hand' else (B[kids[k]][0] if k in kids else TIP[k[:-1]]); b.tail = bl(t); b.roll = 0
    if u: b.parent = ar.edit_bones[u]
bpy.ops.object.mode_set(mode='OBJECT'); only(o, rig); bpy.ops.object.parent_set(type='ARMATURE_AUTO'); W = np.zeros((len(v), len(o.vertex_groups)))
for p in o.data.vertices:
    for g in p.groups: W[p.index, g.group] = g.weight
say('weights', (W.sum(1) < .5).sum(), 'without any', len(v), 'points', len(o.data.polygons), 'faces')
v = co(o.data); nn = np.empty(len(v) * 3, f32); o.data.vertex_normals.foreach_get('vector', nn); nn = gl(nn.reshape(-1, 3)); s2, = ao([o], .30, 48); N = noise(v, 2.4, 11); arm = np.clip((v[:, 2] + .03) / .13, 0, 1); rim = np.clip(1 - np.abs(nn[:, 1]) * 1.3, 0, 1)
mo = np.clip(arm * .80 + .40 * N * (.4 + arm) + .55 * np.clip(nn[:, 1], 0, 1) * (N > -.1) + rim * .30 * (N > .1) - .18, 0, 1); paint(o, s2, mo, .5 + .5 * noise(v, 5, 3), 1 - arm)
T = np.random.default_rng(4); f = tris(o.data); P = v[f]; ar_ = np.linalg.norm(np.cross(P[:, 1] - P[:, 0], P[:, 2] - P[:, 0]), axis=1); p = ar_ * np.clip(mo[f].mean(1) - .35, 0, 1); C = 620; t = T.choice(len(f), C, p=p / p.sum()); b = T.dirichlet((1, 1, 1), C); at = lambda q: np.einsum('ij,ij...->i...', b, q[f[t]]); n = at(nn) + T.normal(0, .25, (C, 3)); n /= np.linalg.norm(n, axis=1, keepdims=True); names = [g.name for g in o.vertex_groups]; bone = np.array([names.index(names[k]) for k in at(W).argmax(1)]); keep = np.array([names[k] == 'hand' for k in at(W).argmax(1)]); np.savez(G + 'moss_hand.npz', tuft=np.c_[at(v), n, .7 + .7 * T.random(C), T.random(C), bone, 0 * bone, 0 * bone, .6 + 0 * bone].astype(f32)[keep]); say('tufts on the hand', keep.sum())
m = np.load(G + 'moss.npz'); L_ = [m['tuft'], m['beard'], m['fern'], np.load(G + 'moss_hand.npz')['tuft']]; os.makedirs(R + '/public/assets/giant', exist_ok=True); open(R + '/public/assets/giant/growth.bin', 'wb').write(np.int32([len(q) for q in L_]).tobytes() + b''.join(q.astype(f32).tobytes() for q in L_))      # x y z, nx ny nz, size, turn, jaw brow smile, light

# ------------------------------------------------ rope: three strands, laid by hand, wound round what the strings are tied to
def rope(C, r, twist=95.0, sides=18):
    C = np.asarray(C, 'f8'); T_ = np.gradient(C, axis=0); T_ /= np.linalg.norm(T_, axis=1, keepdims=True); s_ = np.r_[0, np.cumsum(np.linalg.norm(np.diff(C, axis=0), axis=1))]; U = np.zeros_like(C); u = np.cross(T_[0], [.31, .9, .2]); 
    for i in range(len(C)): u = u - T_[i] * (u @ T_[i]); u /= np.linalg.norm(u); U[i] = u
    Q = np.cross(T_, U); a = np.arange(sides) / sides * 2 * np.pi; k = 1 - .30 + .42 * np.abs(np.cos(1.5 * (a[None] + s_[:, None] * twist))) ** .8; end = np.clip(np.minimum(s_, s_[-1] - s_) / (r * 1.2), .15, 1)[:, None] ** .5; rr = r * k * end
    V = C[:, None] + rr[..., None] * (np.cos(a)[None, :, None] * U[:, None] + np.sin(a)[None, :, None] * Q[:, None]); i, j = np.meshgrid(np.arange(len(C) - 1), np.arange(sides), indexing='ij'); q = np.stack([i * sides + j, i * sides + (j + 1) % sides, (i + 1) * sides + j, (i + 1) * sides + (j + 1) % sides], -1).reshape(-1, 4); return V.reshape(-1, 3), np.concatenate([q[:, [0, 1, 2]], q[:, [1, 3, 2]]]), np.repeat(np.clip((k.reshape(-1) - .7) / .42, 0, 1)[None], 1, 0)[0]
def lash(name, c, ax, X, Y, rx, ry, r, turns, seed):
    """wound round and round, not very tidily, crossed once, two ends left over"""
    g = np.random.default_rng(seed); n = int(turns * 60); t = np.linspace(0, turns, n); w = t * 2 * np.pi; across = np.interp(t, [0, turns * .45, turns * .5, turns], [-1, 1, 1, -.7]) * r * turns * .42 + .35 * r * np.sin(w * .37 + seed); lift = 1 + (r * (1.0 + 1.45 * (t > turns * .47) * np.clip((t - turns * .47) * 3, 0, 1))) / rx + .02 * np.sin(w * 1.3 + seed); C = c + np.cos(w)[:, None] * X * (rx * lift)[:, None] + np.sin(w)[:, None] * Y * (ry * lift)[:, None] + ax * across[:, None]; P = [rope(C, r)]
    for e_ in (0, 1):
        s_ = np.linspace(0, 1, 34)[:, None]; b_ = C[-1] if e_ else C[0]; o_ = (b_ - c) / np.linalg.norm(b_ - c); P.append(rope(b_ + o_ * (r * 1.3 * np.sin(np.minimum(1, s_ * 2) * 1.57) + .10 * s_ * (1 - s_)) + ax * (.05 * s_ * (1 if e_ else -1)) + np.array([.02 * (e_ * 2 - 1), -.20 - .05 * e_, 0]) * s_ ** 1.6, r * .92))
    V, F, K = [], [], []; k = 0
    for a_, b_, c_ in P: V.append(a_); F.append(b_ + k); K.append(c_); k += len(a_)
    V, F, K = np.concatenate(V), np.concatenate(F), np.concatenate(K); o_ = mesh(name, V, F, 'rope'); return o_, K
u = lambda q: np.asarray(q, 'f8') / np.linalg.norm(q); LA = []; c = ((end.mean(0) - d_ * .055) - wrist) * S; LA.append((*lash('LashHand', c, d_, u(X), u(Y), rx * S * 1.0, ry * S * 1.0, .0125, 5.2, 1), o))
for k, s_ in ((0, 'L'), (1, 'R')):
    C = e[f'c{k}']; i = 7; ax = u(C[i + 1, :3] - C[i - 1, :3]); X_ = u(np.cross(ax, [0, 0, 1])); Y_ = np.cross(ax, X_); LA.append((*lash('LashAntler' + s_, C[i, :3], ax, X_, Y_, C[i, 3] * .98, C[i, 3] * .98, .0125, 4.4, 3 + k), A)); say('tied at', C[i, :3].round(3), 'r', C[i, 3].round(3))
for o_, K, by in LA: q, _ = ao([o_, by], .12, 32); paint(o_, q, 0 * K, K, 0 * K); say(o_.name, len(o_.data.polygons))

# ------------------------------------------------ plants, as they were scanned
for n_, pick in (('fern_02', 'abcd'), ('moss_01', ['a_LOD0', 'c_LOD0', 'd_LOD0', 'f_LOD0', 'tall_a_LOD0', 'tall_b_LOD0'])):
    old = set(bpy.data.objects); bpy.ops.import_scene.gltf(filepath=f'{G}models/{n_}/{n_}.gltf'); new = set(bpy.data.objects) - old; w = n_.split('_')[0]
    for q in new:
        k = q.name[len(n_) + 1:].split('.')[0] if q.type == 'MESH' else None
        if k in list(pick): q.parent = None; me = q.data; M_ = np.array(q.matrix_world); me.transform(q.matrix_world); q.matrix_world = mathutils.Matrix(); q.name = f'{w}_{list(pick).index(k)}'; me.materials.clear(); me.materials.append(mat('leaf')); [me.color_attributes.remove(c) for c in list(me.color_attributes)]; c = co(me); say(q.name, len(me.polygons), c.min(0).round(3), c.max(0).round(3))
        else: bpy.data.objects.remove(q)
for o_ in bpy.data.objects:      # measuring light on one thing makes Blender forget which colours the other one wears
    ca = o_.data.color_attributes if o_.type == 'MESH' else None
    if ca and 'Color' in ca: ca.active_color = ca['Color']; ca.render_color_index = ca.active_color_index
out = R + '/public/assets/models/giant.glb'; bpy.ops.export_scene.gltf(filepath=out, export_format='GLB', export_attributes=True, export_vertex_color='ACTIVE', export_all_vertex_colors=False, export_normals=True, export_tangents=False, export_skins=True, export_animations=False, export_yup=True, export_def_bones=False, export_rest_position_armature=True); say('WROTE', os.path.getsize(out) // 1024, 'KB')
