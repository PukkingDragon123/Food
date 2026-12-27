"""Your market basket -> public/assets/models/basket.glb. Split bamboo, really woven: stakes, wefts that go over and under them, a laced rim, a bound handle that folds down, a cloth to line it.
Nodes: Weave (rim and all), Handle (its hinge at the origin, long axis x), Cloth (uv in metres). COLOR_0 = colour x shade. uv of the bamboo: metres along the strip, across it.
run: blender -b --factory-startup --python tools/blender/build_basket.py
"""
import bpy, os, math, random
import numpy as np
from mathutils import noise, Vector
ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))); OUT = os.path.join(ROOT, 'public/assets/models/basket.glb')
bpy.ops.wm.read_factory_settings(use_empty=True); R = random.Random(5); TAU = math.tau
LX, LY, H, N = 0.150, 0.098, 0.118, 44                                        # half length, half width, height, stakes

def ring(t, z, off=0.0):
    """round the basket: a soft oblong, wider at the mouth. t 0..1 by length, z 0..1 up. Returns (point, outward)"""
    a = t * TAU; g = 0.86 + 0.14 * z ** 0.8; p = 3.2; c, s = math.cos(a), math.sin(a); r = (abs(c) ** p + abs(s) ** p) ** (-1 / p)
    x, y = LX * g * c * r, LY * g * s * r; n = np.array([math.copysign(abs(c * r) ** (p - 1), c) / LX, math.copysign(abs(s * r) ** (p - 1), s) / LY, 0]); n /= np.linalg.norm(n); return np.array([x, y, H * z]) + n * off, n
# even steps by length
_T = np.linspace(0, 1, 1601); _P = np.array([ring(t, 1)[0] for t in _T]); _L = np.r_[0, np.cumsum(np.linalg.norm(np.diff(_P, axis=0), axis=1))]; PER = _L[-1]
T = lambda u: float(np.interp((u % 1.0) * PER, _L, _T))
V, F, C, UV = [], [], [], []
TONES = [(0.80, 0.62, 0.36), (0.74, 0.55, 0.30), (0.86, 0.69, 0.43), (0.68, 0.49, 0.26), (0.78, 0.60, 0.37)]
def strip(pts, nor, w, th, col, closed=False, side=None):
    """a flat split of bamboo along pts, its broad face looking along nor: slightly domed skin side"""
    pts = np.array(pts, float); nor = np.array(nor, float); n = len(pts); tan = np.roll(pts, -1, 0) - np.roll(pts, 1, 0) if closed else np.gradient(pts, axis=0); tan /= np.linalg.norm(tan, axis=1)[:, None]; nor = nor - tan * (nor * tan).sum(1)[:, None]; nor /= np.linalg.norm(nor, axis=1)[:, None]; bi = np.cross(tan, nor)
    prof = [(-.5, -.42), (-.46, .30), (-.22, .50), (.22, .50), (.46, .30), (.5, -.42), (.0, -.5)]; b = len(V); m = len(prof); L = np.r_[0, np.cumsum(np.linalg.norm(np.diff(pts, axis=0), axis=1))]; sh = R.random() * 9
    for i in range(n):
        for (a, c) in prof: V.append(pts[i] + bi[i] * a * w + nor[i] * c * th); k = 0.90 + 0.16 * noise.noise(Vector((L[i] * 9 + sh, a * 1.4, sh))) + (0.05 if c > 0 else -0.10); C.append([q * k for q in col]); UV.append((L[i] + sh, a * w + sh))
    for i in range(n if closed else n - 1):
        j = (i + 1) % n
        for a in range(m): F.append((b + i * m + a, b + j * m + a, b + j * m + (a + 1) % m, b + i * m + (a + 1) % m))
    if not closed: F.append(tuple(b + a for a in range(m))[::-1]); F.append(tuple(b + (n - 1) * m + a for a in range(m)))
def mesh(name, smooth=0.9):
    global V, F, C, UV
    me = bpy.data.meshes.new(name); me.from_pydata([tuple(v) for v in V], [], F); o = bpy.data.objects.new(name, me); bpy.context.scene.collection.objects.link(o)
    ca = me.color_attributes.new('Color', 'FLOAT_COLOR', 'POINT'); ca.data.foreach_set('color', np.c_[np.clip(np.array(C), 0, 1), np.ones(len(C))].astype(np.float32).ravel()); uv = me.uv_layers.new(name='UVMap'); li = np.array([l.vertex_index for l in me.loops]); uv.data.foreach_set('uv', np.array(UV, np.float32)[li].ravel())
    import bmesh; bm = bmesh.new(); bm.from_mesh(me); bmesh.ops.recalc_face_normals(bm, faces=bm.faces); bm.to_mesh(me); bm.free(); me.polygons.foreach_set('use_smooth', [True] * len(me.polygons)); me.set_sharp_from_angle(angle=smooth); V, F, C, UV = [], [], [], []; return o

# ---- the weave. Wefts pass in front of one stake and behind the next, the row above the other way round
ROWS = 15; step = 1 / (ROWS + 0.6); tone = lambda: tuple(c * (0.90 + R.random() * 0.2) for c in R.choice(TONES))
for r in range(ROWS):
    z = (r + 0.62) * step; n = N * 6; P, Q = [], []; ph = R.random() * 0.4; green = r in (4, 5, 10)
    for i in range(n):
        u = i / n; w = math.cos(u * N * math.pi + r * math.pi); s = math.copysign(abs(w) ** 0.7, w); p, o = ring(T(u), z + 0.004 * noise.noise(Vector((u * 14, r * 3.1, 2))), 0.0017 * s); P.append(p); Q.append(o)
    strip(P, Q, H * step * 0.97, 0.0011, tuple(c * k for c, k in zip(tone(), (0.60, 0.66, 0.62))) if green else tone(), True)
for i in range(N):
    P, Q = [], []; t = T((i + R.uniform(-.06, .06)) / N); c = tone()
    for k in range(-5, 15): z = k / 14; p, o = ring(t, max(z, 0.0)); P.append(p if k >= 0 else np.array([p[0] * (1 + k * .19), p[1] * (1 + k * .19), 0.0005 * k])); Q.append(o if k > 0 else (o + np.array([0, 0, -1.4 if k == 0 else -9])))
    strip(P, Q, 0.0076, 0.0011, c)
for k in range(-7, 8):                                                        # the floor, plaited
    y = k * 0.0118; hw = LX * 0.86 * (1 - min(1, abs(y) / (LY * 0.86)) ** 3.2) ** (1 / 3.2) - .004; n = 40
    if hw > 0.03: strip([(-hw + 2 * hw * i / n, y, 0.0016 * math.sin(i * 1.9 + k * math.pi)) for i in range(n + 1)], [(0, 0, 1)] * (n + 1), 0.0108, 0.0011, tone())
# the rim: a broad band outside, one inside, a round one on top, all laced together
n = 220
for off, z, w, th, prof in ((0.0042, 0.975, 0.0140, 0.0026, 0), (-0.0040, 0.975, 0.0140, 0.0024, 0)): P = [ring(T(i / n), z, off) for i in range(n)]; strip([p for p, _ in P], [o * (1 if off > 0 else -1) for _, o in P], w, th, (0.72, 0.52, 0.27) if off > 0 else (0.78, 0.60, 0.36), True)
P = [ring(T(i / n), 1.035, 0.0) for i in range(n)]; strip([p for p, _ in P], [(0, 0, 1)] * n, 0.0076, 0.0046, (0.66, 0.46, 0.23), True)
LACE = 36
for i in range(LACE):
    u = (i + .5) / LACE; q = []; Nn = []
    for k in range(15):
        a = k / 14 * TAU; t = T(u + 0.0042 * (k / 14 - .5)); p, o = ring(t, 0.985, 0); r1, r2 = 0.0078, 0.0098; q.append(p + o * r1 * math.cos(a) + np.array([0, 0, r2 * math.sin(a)])); Nn.append(o * math.cos(a) + np.array([0, 0, math.sin(a)]))
    strip(q, Nn, 0.0034, 0.0009, (0.86, 0.70, 0.44))
weave = mesh('Weave')

# ---- the handle: three splits side by side over the top, bound with cord where the hand goes and where it meets the rim. Folds about x
HX = LX + 0.0065; HH = 0.150; n = 72
arch = lambda s: (np.array([HX * math.cos(s * math.pi) * (1.0 if .12 < s < .88 else 1.0), 0, HH * math.sin(s * math.pi) ** 0.62]), None)
def arc(d, off=0.0):
    P = np.array([arch(i / n)[0] for i in range(n + 1)]); t = np.gradient(P, axis=0); t /= np.linalg.norm(t, axis=1)[:, None]; o = np.c_[t[:, 2], np.zeros(n + 1), -t[:, 0]]; o *= np.sign((o * (P - (0, 0, HH * .3))).sum(1))[:, None]; return P + o * off + (0, d, 0), o
for d, off in ((-0.0062, 0), (0, 0.0014), (0.0062, 0)): P, o = arc(d, off); strip(P, o, 0.0066, 0.0030, tone())
P, o = arc(0); seg = np.r_[0, np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=1))]
def bind(a, b, col, pitch=0.0023, rad=(0.0112, 0.0034), r=0.0013):
    turns = (b - a) / pitch; m = int(turns * 12); q, nn = [], []
    for k in range(m + 1):
        s = a + (b - a) * k / m; c = np.array([np.interp(s, seg, P[:, j]) for j in range(3)]); u = np.array([np.interp(s, seg, o[:, j]) for j in range(3)]); u /= np.linalg.norm(u); th = k / 12 * TAU; e = 2.6; cc, ss = math.cos(th), math.sin(th); f = (abs(cc) ** e + abs(ss) ** e) ** (-1 / e); q.append(c + np.array([0, 1, 0]) * cc * f * rad[0] + u * (ss * f * rad[1] + 0.0004)); nn.append(np.array([0, 1, 0]) * cc / rad[0] + u * ss / rad[1])
    strip(q, nn, r * 1.9, r, col)
mid = seg[-1] / 2; bind(mid - 0.052, mid + 0.052, (0.11, 0.15, 0.27)); bind(0.016, 0.034, (0.86, 0.70, 0.44)); bind(seg[-1] - 0.034, seg[-1] - 0.016, (0.86, 0.70, 0.44))
handle = mesh('Handle')

# ---- the cloth: laid in, folded over the rim, its hem hanging where it likes
nu, nv = 200, 46; hem = lambda u: 0.030 + 0.010 * math.sin(u * TAU * 4 + .6) + 0.007 * noise.noise(Vector((u * 9, 3, 1))); s_ = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(min(1, max(0, (x - a) / (b - a))))
for j in range(nv):
    v = j / (nv - 1)
    for i in range(nu):
        u = i / nu; t = T(u); wr = noise.noise(Vector((math.cos(u * TAU) * 3.4, math.sin(u * TAU) * 3.4, v * 1.6))); fold = math.sin(u * TAU * 23 + 2.2 * wr * 3) * 0.5 + 0.5
        if v < .30: k = v / .30; h = hem(u); p, o = ring(t, 1.05 - (1 - k) * h / H, 0.0100 + (1 - k) * (0.0045 + 0.0075 * fold) + 0.0012 * wr); q = p
        elif v < .42: a = (v - .30) / .12 * math.pi; p, o = ring(t, 1.05, 0.0100 * math.cos(a)); q = p + np.array([0, 0, 0.0088 * math.sin(a) + 0.0010 * fold])
        elif v < .74: k = (v - .42) / .32; p, o = ring(t, 1.05 - k * 0.93, -0.0100 - 0.0060 * fold * s_(0, .5, k) - 0.003 * k); q = p
        else: k = (v - .74) / .26; p, o = ring(t, 0.12 - 0.05 * math.sin(min(1, k * 3) * math.pi / 2), -0.0130 - 0.0060 * fold * (1 - k)); g = 1 - k; q = np.array([p[0] * g, p[1] * g, p[2] + 0.004 * wr * (1 + math.sin(k * 11)) * s_(0, .3, k)])
        V.append(q); C.append((1, 1, 1)); L = {0: 0}; d = v * 0.30; UV.append((u * PER, d))
    if j:
        for i in range(nu): a, b = (j - 1) * nu + i, (j - 1) * nu + (i + 1) % nu; F.append((a, b, b + nu, a + nu))
cloth = mesh('Cloth', 3.0)
li = cloth.data.uv_layers[0].data                                             # the seam of the uv, closed
for p in cloth.data.polygons:
    us = [li[k].uv[0] for k in p.loop_indices]
    if max(us) - min(us) > PER / 2:
        for k in p.loop_indices:
            if li[k].uv[0] < PER / 2: li[k].uv[0] += PER

# ---- shade: how much sky each point sees, soaked into the colours
sc = bpy.context.scene; sc.render.engine = 'CYCLES'; sc.cycles.samples = 48; sc.world = bpy.data.worlds.new('w'); sc.world.light_settings.distance = 0.07; bm_ = bpy.data.materials.new('m'); O = [weave, handle, cloth]
handle.location = (0, 0, 0.6)
for o in O: o.data.materials.append(bm_); a = o.data.color_attributes.new('AO', 'FLOAT_COLOR', 'POINT')
for o in O:
    for q in O: q.select_set(q is o)
    bpy.context.view_layer.objects.active = o; o.data.color_attributes.active_color = o.data.color_attributes['AO']; bpy.ops.object.bake(type='AO', target='VERTEX_COLORS'); n = len(o.data.vertices); ao = np.empty(n * 4, np.float32); o.data.color_attributes['AO'].data.foreach_get('color', ao); ao = ao.reshape(-1, 4)[:, 0]; c = np.empty(n * 4, np.float32); o.data.color_attributes['Color'].data.foreach_get('color', c); c = c.reshape(-1, 4); k = np.clip(ao * 1.08, 0, 1) ** 1.15; k = 0.16 + 0.84 * k; warm = np.stack([k ** 0.86, k, k ** 1.12], 1); c[:, :3] *= warm; o.data.color_attributes['Color'].data.foreach_set('color', c.ravel()); o.data.color_attributes.remove(o.data.color_attributes['AO']); o.data.color_attributes.active_color = o.data.color_attributes['Color']; o.data.color_attributes.render_color_index = 0; print(o.name, n, len(o.data.polygons), 'shade', ao.min(), ao.mean())
handle.location = (0, 0, 0)
m = bpy.data.materials.new('Basket'); m.use_nodes = True; nt = m.node_tree; b = next(x for x in nt.nodes if x.type == 'BSDF_PRINCIPLED'); ca = nt.nodes.new('ShaderNodeVertexColor'); ca.layer_name = 'Color'; nt.links.new(ca.outputs['Color'], b.inputs['Base Color'])
for o in O: o.data.materials[0] = m
bpy.ops.object.select_all(action='SELECT'); bpy.ops.export_scene.gltf(filepath=OUT, export_format='GLB', use_selection=True, export_apply=True, export_normals=True, export_texcoords=True, export_materials='EXPORT', export_vertex_color='MATERIAL'); print('WROTE', os.path.getsize(OUT) // 1024, 'KB', 'rim z', H * 1.05)
