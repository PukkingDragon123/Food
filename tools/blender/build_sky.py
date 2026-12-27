"""The night sky over the market has another earth in it, hanging upside down and a long way off. tools/make_sky_map.py says what grows where;
here it is planted and built (every tree, house, boat, a castle, pagodas), and photographed once from the street below.
    blender -b --factory-startup --python tools/blender/build_sky.py -- [px] [spp] [out.png]
You stand at the origin. +y is up the street and west over there; their north is your left. 1 unit = 3 km; heights are drawn
steeper than they are, the way Hokusai did it. Also writes the lamps of their towns (public/assets/market/lamps.json).
"""
import bpy, bmesh, json, math, os, sys, numpy as np
A = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []; PX = int(A[0]) if A else 1024; SPP = int(A[1]) if len(A) > 1 else 24; OUT = os.path.abspath(A[2] if len(A) > 2 else 'assets_src/sky/earth.png')
U, H, CURVE, STEEP, N0, E0 = 3.0, 5.6, 31.0, 1.05, 4.4, 1.1; LIMB = math.sqrt(2 * CURVE * H); rng = np.random.default_rng(7); f32 = np.float32
sm = lambda x, a, b: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1)); C3 = lambda *c: np.array(c, f32)
M = np.load('assets_src/sky/map.npz'); KM = float(M['km']); G, g, col, wet, sea, water, glow, snow, wood, shore, deep, n1, n2, n3, homes, lamps = (M[k] for k in 'G g col wet sea water glow snow wood shore deep n1 n2 n3 homes lamps'.split()); N = len(G); px = 2 * KM / (N - 1)
def at(A_, e, s):
    r, c = np.clip((np.asarray(s, np.float64) + KM) / px, 0, N - 1.001), np.clip((np.asarray(e, np.float64) + KM) / px, 0, N - 1.001); i, j = r.astype(int), c.astype(int); u, v = (r - i).astype(f32), (c - j).astype(f32); return A_[i, j] * (1 - u) * (1 - v) + A_[i + 1, j] * u * (1 - v) + A_[i, j + 1] * (1 - u) * v + A_[i + 1, j + 1] * u * v
def place(e, s, up=0.0):
    """map (km) -> where that spot hangs over the street"""
    e, s = np.asarray(e, np.float64), np.asarray(s, np.float64); x, y = (s + N0) / U, -(e + E0) / U; return np.stack([x, y, H + (x * x + y * y) / (2 * CURVE) - np.maximum(at(G, e, s), 0) * STEEP - up], -1)

# ---------------------------------------------------------------- the land as a mesh: as fine as the eye below can see, everywhere
bpy.ops.wm.read_factory_settings(use_empty=True); sc = bpy.context.scene; q_ = min(1.0, PX / 3000); NA, NR = int(3600 * q_), int(1250 * q_)
th = np.linspace(0.002, math.radians(80.6), NR); ph = np.linspace(0, 2 * np.pi, NA, endpoint=False); r = H * np.tan(th); X, Y = (r[:, None] * np.cos(ph)).ravel(), (r[:, None] * np.sin(ph)).ravel(); e, s = -Y * U - E0, X * U - N0; V_ = place(e, s)
i = (np.arange(NR - 1)[:, None] * NA + np.arange(NA)).ravel(); j = (np.arange(NR - 1)[:, None] * NA + (np.arange(NA) + 1) % NA).ravel(); F = np.stack([i, i + NA, j + NA, j], -1).astype(np.int32)
def mesh(name, v, f=None, **at_):
    m = bpy.data.meshes.new(name); m.vertices.add(len(v)); m.vertices.foreach_set('co', np.asarray(v, f32).ravel())
    if f is not None: m.loops.add(f.size); m.loops.foreach_set('vertex_index', f.ravel()); m.polygons.add(len(f)); m.polygons.foreach_set('loop_start', np.arange(len(f)) * f.shape[1]); m.polygons.foreach_set('use_smooth', np.ones(len(f), bool)) if len(f) > 200000 else None
    for k, a in at_.items():
        t = {1: 'FLOAT', 3: 'FLOAT_VECTOR'}[1 if a.ndim == 1 else 3]; a_ = m.attributes.new(k, t, 'POINT'); a_.data.foreach_set('value' if a.ndim == 1 else 'vector', a.astype(f32).ravel())
    m.update(); m.validate() if f is not None and len(f) < 200000 else None; o = bpy.data.objects.new(name, m); sc.collection.objects.link(o); return o
land = mesh('Land', V_, F, col=np.stack([at(col[..., c], e, s) for c in range(3)], -1), wet=at(wet, e, s), glow=at(glow, e, s), snow=at(snow, e, s))

# ---------------------------------------------------------------- paint
def tree_(name, build):
    m = bpy.data.materials.new(name); m.use_nodes = True; t = m.node_tree; t.nodes.clear(); n = lambda k, **p: [x := t.nodes.new(k), [setattr(x, a, b) for a, b in p.items()]][0]; ln = t.links.new; sh = build(t, n, ln)
    # air: the further away, the more of the night lies in between, with the moon in it (it goes with the sky in src/market/sky.js)
    cam = n('ShaderNodeCameraData'); k = n('ShaderNodeMath', operation='MULTIPLY'); ln(cam.outputs['View Distance'], k.inputs[0]); k.inputs[1].default_value = -1 / 40; x = n('ShaderNodeMath', operation='EXPONENT'); ln(k.outputs[0], x.inputs[0]); inv = n('ShaderNodeMath', operation='SUBTRACT'); inv.inputs[0].default_value = 1; ln(x.outputs[0], inv.inputs[1])
    geo = n('ShaderNodeNewGeometry'); nz = n('ShaderNodeVectorMath', operation='NORMALIZE'); ln(geo.outputs['Position'], nz.inputs[0]); sp = n('ShaderNodeSeparateXYZ'); ln(nz.outputs[0], sp.inputs[0]); rmp = n('ShaderNodeValToRGB'); ln(sp.outputs['Z'], rmp.inputs[0]); el = rmp.color_ramp.elements; el[0].position, el[1].position = 0.0, 0.92
    for p_, c in ((0.0, (.17, .25, .46)), (0.34, (.16, .24, .45)), (0.52, (.13, .20, .40)), (0.70, (.075, .12, .27)), (0.92, (.035, .06, .16))): q = el[0] if p_ == 0 else el[-1] if p_ == 0.92 else el.new(p_); q.color = (*[v * .66 for v in c], 1)
    em = n('ShaderNodeEmission'); ln(rmp.outputs[0], em.inputs['Color']); lp = n('ShaderNodeLightPath'); mu = n('ShaderNodeMath', operation='MULTIPLY'); ln(inv.outputs[0], mu.inputs[0]); ln(lp.outputs['Is Camera Ray'], mu.inputs[1]); mx = n('ShaderNodeMixShader'); ln(mu.outputs[0], mx.inputs[0]); ln(sh, mx.inputs[1]); ln(em.outputs[0], mx.inputs[2]); o = n('ShaderNodeOutputMaterial'); ln(mx.outputs[0], o.inputs['Surface']); m.cycles.emission_sampling = 'NONE'; return m
def ground(t, n, ln):
    A_ = lambda k: n('ShaderNodeAttribute', attribute_name=k); c, w, g_, s_ = A_('col'), A_('wet'), A_('glow'), A_('snow'); tc = n('ShaderNodeNewGeometry'); ns = n('ShaderNodeTexNoise'); ln(tc.outputs['Position'], ns.inputs['Vector']); ns.inputs['Scale'].default_value = 9; ns.inputs['Detail'].default_value = 7; ns.inputs['Roughness'].default_value = 0.65
    b = n('ShaderNodeBump'); ln(ns.outputs[0], b.inputs['Height']); b.inputs['Distance'].default_value = 0.05; b.inputs['Strength'].default_value = 0.75; vary = n('ShaderNodeMapRange'); ln(ns.outputs[0], vary.inputs[0]); vary.inputs[1].default_value, vary.inputs[2].default_value, vary.inputs[3].default_value, vary.inputs[4].default_value = 0.3, 0.7, 0.65, 1.3; mc = n('ShaderNodeVectorMath', operation='SCALE'); ln(c.outputs['Vector'], mc.inputs[0]); ln(vary.outputs[0], mc.inputs['Scale'])
    p = n('ShaderNodeBsdfPrincipled'); ln(mc.outputs[0], p.inputs['Base Color']); p.inputs['Roughness'].default_value = 0.92; p.inputs['Specular IOR Level'].default_value = 0.15; ln(b.outputs[0], p.inputs['Normal']); p.inputs['Emission Color'].default_value = (1.0, 0.40, 0.10, 1); ge = n('ShaderNodeMath', operation='MULTIPLY'); ln(g_.outputs['Fac'], ge.inputs[0]); ge.inputs[1].default_value = 0.95; ln(ge.outputs[0], p.inputs['Emission Strength'])
    wn = n('ShaderNodeTexNoise'); mp = n('ShaderNodeMapping'); ln(tc.outputs['Position'], mp.inputs[0]); mp.inputs['Scale'].default_value = (14, 44, 14); mp.inputs['Rotation'].default_value = (0, 0, 0.5); ln(mp.outputs[0], wn.inputs['Vector']); wn.inputs['Detail'].default_value = 4; wb = n('ShaderNodeBump'); ln(wn.outputs[0], wb.inputs['Height']); wb.inputs['Distance'].default_value = 0.010; wb.inputs['Strength'].default_value = 0.6
    wp = n('ShaderNodeBsdfPrincipled'); ln(c.outputs['Color'], wp.inputs['Base Color']); wp.inputs['Roughness'].default_value = 0.24; wp.inputs['IOR'].default_value = 1.6; ln(wb.outputs[0], wp.inputs['Normal']); mx = n('ShaderNodeMixShader'); ln(w.outputs['Fac'], mx.inputs[0]); ln(p.outputs[0], mx.inputs[1]); ln(wp.outputs[0], mx.inputs[2]); return mx.outputs[0]
land.data.materials.append(tree_('Land', ground))
def plainmat(name, c, rough=0.9, tint=None, emit=0, trans=0):
    def b(t, n, ln):
        p = n('ShaderNodeBsdfPrincipled'); p.inputs['Base Color'].default_value = (*c, 1); p.inputs['Roughness'].default_value = rough; p.inputs['Specular IOR Level'].default_value = 0.2
        if tint: a = n('ShaderNodeAttribute', attribute_name=tint, attribute_type='INSTANCER'); ln(a.outputs['Color'], p.inputs['Base Color'])
        if emit: p.inputs['Emission Color'].default_value = (1.0, 0.52, 0.18, 1); p.inputs['Emission Strength'].default_value = emit
        return p.outputs[0]
    return tree_(name, b)
LEAF, BARK, TILE, THATCH, WALL, LIT, RED, SAIL, STONE = plainmat('Leaf', (.05, .1, .04), tint='tint'), plainmat('Bark', (.10, .06, .04)), plainmat('Tile', (.075, .085, .115), 0.55, tint='tint'), plainmat('Thatch', (.23, .16, .08)), plainmat('Wall', (.62, .54, .42)), plainmat('Lit', (.9, .5, .2), emit=5.0), plainmat('Red', (.52, .055, .025), 0.6), plainmat('Sail', (.85, .78, .66)), plainmat('Stone', (.24, .22, .21))
class Build:
    """small things put together from boxes, roofs and cones, standing up the ordinary way; they are hung upside down later"""
    def __init__(s, name): s.n, s.bm, s.m = name, bmesh.new(), []
    def slot(s, m): s.m.append(m) if m not in s.m else None; return s.m.index(m)
    def loft(s, rings, m, cap=True, smooth=False):
        k = s.slot(m); vs = [[s.bm.verts.new(p) for p in r_] for r_ in rings]; c = len(vs[0])
        for a, b in zip(vs, vs[1:]):
            for i in range(c): f = s.bm.faces.new((a[i], a[(i + 1) % c], b[(i + 1) % c], b[i])); f.material_index = k; f.smooth = smooth
        if cap: f = s.bm.faces.new(vs[-1]); f.material_index = k
    def box(s, x, y, z, w, d, h, m): q = [(-1, -1), (1, -1), (1, 1), (-1, 1)]; s.loft([[(x + a * w / 2, y + b * d / 2, z + k * h) for a, b in q] for k in (0, 1)], m)
    def eave(s, z, w, d, h, over, m, top=0.0, lift=0.10, n=6):
        """a hipped roof with the corners turned up"""
        def ring(t):
            k = (1 - t) ** 1.7; W, D_ = w * top + (w * (1 - top) + 2 * over) * k, d * top + (d * (1 - top) + 2 * over) * k; o = []
            for a, b in ((-1, -1), (1, -1), (1, 1), (-1, 1)):
                c = {(-1, -1): (1, 0), (1, -1): (0, 1), (1, 1): (-1, 0), (-1, 1): (0, -1)}[(a, b)]
                for i in range(4): u = i / 4; e_ = (abs(2 * u - 1)) ** 3; o.append((a * W / 2 + c[0] * W * u, b * D_ / 2 + c[1] * D_ * u, z + h * t + lift * h * e_ * (1 - t) ** 2))
            return o
        s.loft([ring(i / n) for i in range(n + 1)], m)
    def done(s): me = bpy.data.meshes.new(s.n); s.bm.to_mesh(me); s.bm.free(); [me.materials.append(m) for m in s.m]; o = bpy.data.objects.new(s.n, me); return o
def sets(name, obs): c = bpy.data.collections.new(name); [c.objects.link(o) for o in obs]; return c
def cone(n, rr, zz, m, jag=0.0, sd=1): b = Build('t'); r_ = np.random.default_rng(sd); b.loft([[(math.cos(a_ / n * 6.283) * q * (1 + jag * r_.uniform(-1, 1)), math.sin(a_ / n * 6.283) * q * (1 + jag * r_.uniform(-1, 1)), z * (1 + 0.3 * jag * r_.uniform(-1, 1))) for a_ in range(n)] for q, z in zip(rr, zz)], m, smooth=False); return b.done()
cedar = [cone(7, (0.02, 0.30, 0.16, 0.23, 0.10, 0.14, 0.01), (0.05, 0.10, 0.42, 0.44, 0.70, 0.72, 1.05), LEAF, 0.22, k) for k in range(3)]; bush = [cone(8, (0.10, 0.34, 0.42, 0.33, 0.06), (0.05, 0.16, 0.40, 0.64, 0.80), LEAF, 0.28, 9 + k) for k in range(3)]
def minka(w, d, roof, k):
    b = Build('home'); b.box(0, 0, 0, w, d, 0.42, WALL); b.box(0, -d / 2 - 0.012, 0.08, w * 0.62, 0.02, 0.26, LIT); b.box(0, d / 2 + 0.012, 0.08, w * 0.40, 0.02, 0.26, LIT); b.eave(0.40, w, d, 0.55 if roof is THATCH else 0.38, 0.16, roof, top=0.35 if roof is THATCH else 0.5); b.box(0, 0, 0.92 if roof is THATCH else 0.76, w * 0.42, 0.07, 0.06, TILE); return b.done()
town = [minka(1.0, 0.72, TILE, 0), minka(1.4, 0.74, TILE, 1), minka(1.05, 0.85, THATCH, 2), minka(0.8, 0.8, TILE, 3)]
def pagoda(n=5, m=TILE):
    b = Build('pagoda'); z = 0.0; b.box(0, 0, 0, 1.25, 1.25, 0.12, STONE); z = 0.12
    for i in range(n): w = 0.86 - 0.09 * i; b.box(0, 0, z, w, w, 0.36, RED); b.box(0, 0, z + 0.05, w * 1.012, w * 0.24, 0.20, LIT); b.box(0, 0, z + 0.05, w * 0.24, w * 1.012, 0.20, LIT); b.eave(z + 0.36, w, w, 0.26, 0.30, m, top=0.72 if i < n - 1 else 0.05, lift=0.35); z += 0.36 + 0.20
    b.loft([[(math.cos(a_) * q, math.sin(a_) * q, z + h) for a_ in np.linspace(0, 6.28, 8, endpoint=False)] for q, h in ((0.05, 0), (0.03, 0.4), (0.07, 0.42), (0.02, 0.5), (0.06, 0.55), (0.005, 0.95))], RED); return b.done()
def castle():
    b = Build('castle'); sq = lambda w, d, z: [(-w, -d, z), (w, -d, z), (w, d, z), (-w, d, z)]; b.loft([sq(1.25, 1.05, 0), sq(1.10, 0.92, 0.25), sq(1.0, 0.84, 0.62)], STONE); z = 0.62
    for i, (w, d) in enumerate(((1.75, 1.45), (1.40, 1.15), (1.08, 0.86), (0.78, 0.60))):
        b.box(0, 0, z, w, d, 0.40, SAIL)
        for k in range(5 - i): x = (k - (4 - i) / 2) * 0.30; b.box(x, 0, z + 0.14, 0.11, d * 1.012, 0.15, LIT if (k + i) % 3 == 1 else TILE)
        for k in range(4 - i): y = (k - (3 - i) / 2) * 0.30; b.box(0, y, z + 0.14, w * 1.012, 0.11, 0.15, LIT if (k + i) % 3 == 0 else TILE)
        b.eave(z + 0.40, w, d, 0.26 if i < 3 else 0.52, 0.20, TILE, top=0.74 if i < 3 else 0.42, lift=0.25); z += 0.56
    b.box(0, 0, z + 0.36, 0.44, 0.05, 0.10, LIT); return b.done()
def torii():
    b = Build('torii'); [b.box(x, 0, 0, 0.13, 0.13, 1.5, RED) for x in (-0.62, 0.62)]; b.box(0, 0, 1.12, 1.6, 0.09, 0.11, RED); b.box(0, 0, 1.24, 0.12, 0.08, 0.26, RED)
    b.loft([[(-1.0 - 0.1 * k, y, 1.5 + 0.16 * k + 0.10), (-0.4, y, 1.5 + 0.16 * k), (0.4, y, 1.5 + 0.16 * k), (1.0 + 0.1 * k, y, 1.5 + 0.16 * k + 0.10), (1.0 + 0.1 * k, y + 0.16, 1.5 + 0.16 * k + 0.10), (0.4, y + 0.16, 1.5 + 0.16 * k), (-0.4, y + 0.16, 1.5 + 0.16 * k), (-1.0 - 0.1 * k, y + 0.16, 1.5 + 0.16 * k + 0.10)] for k, y in ((0, -0.08), (1, -0.08))], TILE); return b.done()
def boat(): b = Build('boat'); b.loft([[(-0.10, -0.4, 0), (0.10, -0.4, 0), (0.12, 0.3, 0), (0, 0.55, 0.05), (-0.12, 0.3, 0)], [(-0.17, -0.55, 0.16), (0.17, -0.55, 0.16), (0.2, 0.35, 0.16), (0, 0.78, 0.26), (-0.2, 0.35, 0.16)]], BARK); b.box(0, 0.05, 0.16, 0.03, 0.03, 1.15, BARK); b.box(0, 0.10, 0.38, 0.66, 0.05, 0.82, SAIL); b.box(0, -0.42, 0.16, 0.10, 0.10, 0.14, LIT); return b.done()

def strew(name, pts, coll, size, rot, tint=None):
    """hang copies of a set of things from the land, upside down"""
    n = len(pts); o = mesh(name, pts, size=np.broadcast_to(size, (n,)).astype(f32), turn=np.stack([np.full(n, math.pi), np.zeros(n), rot], -1), pick=rng.integers(0, len(coll.objects), n).astype(f32), tint=tint if tint is not None else np.full((n, 3), 0.1)); g_ = bpy.data.node_groups.new(name, 'GeometryNodeTree'); g_.interface.new_socket('G', in_out='INPUT', socket_type='NodeSocketGeometry'); g_.interface.new_socket('G', in_out='OUTPUT', socket_type='NodeSocketGeometry'); nd = g_.nodes.new; ln = g_.links.new
    i_, o_, ins, ci = nd('NodeGroupInput'), nd('NodeGroupOutput'), nd('GeometryNodeInstanceOnPoints'), nd('GeometryNodeCollectionInfo'); ci.inputs['Collection'].default_value = coll; ci.inputs['Separate Children'].default_value = True; ci.inputs['Reset Children'].default_value = True
    def at_(k, t): a = nd('GeometryNodeInputNamedAttribute'); a.data_type = t; a.inputs['Name'].default_value = k; return next(x for x in a.outputs if x.enabled)
    ln(i_.outputs[0], ins.inputs['Points']); ln(ci.outputs[0], ins.inputs['Instance']); ins.inputs['Pick Instance'].default_value = True; ln(at_('pick', 'FLOAT'), ins.inputs['Instance Index']); ln(at_('turn', 'FLOAT_VECTOR'), ins.inputs['Rotation']); ln(at_('size', 'FLOAT'), ins.inputs['Scale']); ln(ins.outputs[0], o_.inputs[0]); m = o.modifiers.new('G', 'NODES'); m.node_group = g_; return o
# the woods: every tree is a tree
n = int(1500000 * min(1, PX / 2000)); rr = np.sqrt(rng.uniform(0, 1, n)) * 21.0; aa = rng.uniform(0, 2 * np.pi, n); x, y = rr * np.cos(aa), rr * np.sin(aa); e, s = -y * U - E0, x * U - N0; w = at(wood, e, s); ok = rng.uniform(0, 1, n) < w * (0.35 + 0.65 * sm(at(n2, e, s), -1.6, 0.2)); e, s = e[ok], s[ok]; g_ = at(g, e, s); n1_, n2_, n3_ = at(n1, e, s), at(n2, e, s), at(n3, e, s); print('trees', len(e), flush=True)
leafy = (g_ < 0.55 + 0.2 * n1_) & (rng.random(len(e)) < 0.62); T1, T2, T3, T4, T5 = C3(.022, .062, .040), C3(.050, .105, .040), C3(.090, .150, .038), C3(.34, .105, .030), C3(.62, .30, .34); k = rng.random(len(e)); c = T1 + (T2 - T1) * k[:, None]; c[leafy] = (T2 + (T3 - T2) * k[:, None])[leafy]; fall = leafy & (np.hypot(e + 46.1, s + 6.95) > 17) & (n3_ + 0.5 * n2_ + 0.5 * k > 1.5); c[fall] = (T4 * (0.7 + 0.6 * k[:, None]))[fall]; pink = leafy & (at(shore, e, s) < 9) & (n1_ - 0.4 * n2_ + 0.7 * k > 1.35); c[pink] = (T5 * (0.75 + 0.4 * k[:, None]))[pink]; c = c * (1 + 0.25 * n2_[:, None].clip(-1, 1)); size = (0.050 + 0.034 * rng.random(len(e))) * (1 - 0.35 * sm(g_, 1.1, 2.1)); P3 = place(e, s, -0.004)
strew('Cedars', P3[~leafy], sets('Cedar', cedar), size[~leafy] * 1.12, rng.uniform(0, 6.28, (~leafy).sum()), c[~leafy]); strew('Leafy', P3[leafy], sets('Bush', bush), size[leafy], rng.uniform(0, 6.28, leafy.sum()), c[leafy])
roofs = np.array([[.115, .135, .19], [.15, .16, .19], [.095, .115, .16], [.20, .14, .115]], f32)[rng.integers(0, 4, len(homes))]; strew('Homes', place(homes[:, 0], homes[:, 1], -0.003), sets('Home', town), 0.050 + 0.022 * rng.random(len(homes)), rng.integers(0, 4, len(homes)) * 1.5708 + 0.5 * at(n1, homes[:, 0], homes[:, 1]), roofs)
def hero(o, x, y, size, rot, col_=(.07, .08, .11), up=0.0):
    """one of the few big things, where you will look: x to your right, y up the street (units)"""
    p = place(-y * U - E0, x * U - N0)[None] - [[0, 0, up]]; strew(o.name, p, sets(o.name, [o]), np.array([size]), np.array([rot]), np.array([col_])); return p[0]
HERO = [('castle', castle(), 0.2, -5.7, 0.30, 0.45), ('pagoda', pagoda(), 1.75, 11.8, 0.24, 0.3), ('pagoda2', pagoda(3), -1.7, 9.5, 0.20, 0.9), ('pagoda3', pagoda(), -1.3, -3.8, 0.26, 0.2), ('torii', torii(), 1.75, 5.5, 0.20, 0.5), ('torii2', torii(), 1.75, -7.8, 0.34, 0.1), ('pagoda4', pagoda(), -1.2, 6.1, 0.17, 0.6)]
for name, o, x, y, z, a_ in HERO: o.name = name; print(name, at(shore, -y * U - E0, x * U - N0).round(1), hero(o, x, y, z, a_).round(2), 'water' if at(water, -y * U - E0, x * U - N0) > 0.5 else 'land', flush=True)
q = rng.uniform(-45, 45, (3000, 2)); q = q[(at(sea, q[:, 0], q[:, 1]) > 0.9) & (at(deep, q[:, 0], q[:, 1]) > 0.8)][:130]; strew('Boats', place(q[:, 0], q[:, 1]), sets('Boat', [boat()]), 0.10 + 0.05 * rng.random(len(q)), 0.6 + rng.standard_normal(len(q)) * 0.5); lamps = np.concatenate([lamps, q])

# ---------------------------------------------------------------- light: a clear night on both sides, and the moon low behind you
def light(sc_):
    w = bpy.data.worlds.new('W'); sc_.world = w; w.use_nodes = True; t = w.node_tree; bg = t.nodes['Background']; tc = t.nodes.new('ShaderNodeTexCoord'); sp = t.nodes.new('ShaderNodeSeparateXYZ'); r_ = t.nodes.new('ShaderNodeValToRGB'); mr = t.nodes.new('ShaderNodeMapRange'); t.links.new(tc.outputs['Generated'], sp.inputs[0]); t.links.new(sp.outputs['Z'], mr.inputs[0]); mr.inputs[1].default_value, mr.inputs[2].default_value = -1, 1; t.links.new(mr.outputs[0], r_.inputs[0]); el = r_.color_ramp.elements; el[0].position, el[0].color = 0.0, (.060, .085, .190, 1); el[1].position, el[1].color = 1.0, (.020, .032, .090, 1)
    for p_, c in ((0.30, (.085, .115, .235, 1)), (0.46, (.150, .200, .370, 1)), (0.55, (.110, .150, .300, 1))): el.new(p_).color = c
    t.links.new(r_.outputs[0], bg.inputs[0]); bg.inputs[1].default_value = 0.85
    s_ = bpy.data.lights.new('Sun', 'SUN'); s_.energy = 3.7; s_.color = (0.60, 0.76, 1.0); s_.angle = 0.02; o = bpy.data.objects.new('Sun', s_); sc_.collection.objects.link(o); from mathutils import Vector as Vec; a_, e_ = math.radians(142), math.radians(-24); d = Vec((math.sin(a_) * math.cos(e_), math.cos(a_) * math.cos(e_), math.sin(e_))); o.rotation_euler = d.to_track_quat('Z', 'Y').to_euler()
light(sc); cd = bpy.data.cameras.new('Eye'); cam = bpy.data.objects.new('Eye', cd); sc.collection.objects.link(cam); sc.camera = cam; cam.rotation_euler = (math.pi, 0, 0); cd.type = 'PANO'
for own in (cd, getattr(cd, 'cycles', None)):
    try: own.panorama_type = 'FISHEYE_EQUIDISTANT'; own.fisheye_fov = math.pi; break
    except Exception as ex: print(ex)
sc.render.engine = 'CYCLES'; c = sc.cycles; c.device = 'CPU'; c.samples = SPP; c.use_adaptive_sampling = True; c.adaptive_threshold = 0.03; c.use_denoising = True; c.denoiser = 'OPENIMAGEDENOISE'; c.max_bounces = 2; c.diffuse_bounces = 1; c.glossy_bounces = 1; c.sample_clamp_indirect = 2; sc.render.film_transparent = True; sc.render.resolution_x = sc.render.resolution_y = PX; sc.view_settings.view_transform = 'Standard'; sc.render.image_settings.file_format = 'PNG'; sc.render.image_settings.color_mode = 'RGBA'; sc.render.filepath = OUT; sc.render.use_persistent_data = False
P3 = place(lamps[:, 0], lamps[:, 1], 0.03); P3 = P3[np.linalg.norm(P3[:, :2], axis=1) < LIMB]; far = np.linalg.norm(P3, axis=1); P3 = P3 / far[:, None]
seen = [(lambda h: not h[0] or (h[1].length > f_ * 0.985))(land.ray_cast((0, 0, 0), tuple(p))) for p, f_ in zip(P3, far)]; P3 = P3[np.array(seen)]                      # not those behind a mountain or round the edge
json.dump([round(float(v), 4) for p in P3 for v in (p[0], p[2], -p[1])], open('public/assets/market/lamps.json', 'w'), separators=(',', ':')); print('lamps out', len(P3), flush=True)
bpy.ops.render.render(write_still=True); print('SKY', OUT, flush=True)
