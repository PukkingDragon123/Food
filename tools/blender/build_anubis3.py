"""What Anubis brings along: the balance, and a scarab that knows the way.   blender -b --factory-startup --python tools/blender/build_anubis3.py [-- quick]
-> public/assets/models/anubis_kit.glb : Scale_Base, Scale_Beam (turns about its middle), Scale_Pan (hangs from its top), Scarab, Scarab_WingL/R, Scarab_Leg0..5 (each at its joint)"""
import bpy, sys, os, math, time, numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); from bakery import *
WORK = f'{ROOT}/assets_src/anubis'; T0 = time.time(); say = lambda *a: print('KIT', round(time.time() - T0), *a, flush=True); Q = 'quick' in sys.argv; V = np.array; bpy.ops.wm.read_factory_settings(use_empty=True); S = bpy.context.scene
def name(o, m): o.data.materials.clear(); o.data.materials.append(bpy.data.materials.get('T_' + m) or bpy.data.materials.new('T_' + m)); return o
def turned(nm, prof, n=48, at=(0, 0, 0), dent=0., m='brass', lobes=0):
    a = np.arange(n) / n * 2 * math.pi; P = V(prof, float); G = []
    for r, z in P: q = np.stack([np.cos(a), np.sin(a), 0 * a + z * 30], 1); k = 1 + dent * (lump(q * .9, 2.3) * 1.2) + (lobes and .06 * np.cos(a * lobes)); G.append(np.stack([at[0] + r * k * np.cos(a), at[1] + r * k * np.sin(a), at[2] + z + 0 * a], 1))
    return name(grid(nm, np.array(G), True), m)
def wire(nm, pts, r, n=10, m='brass'): return name(tube(nm, V(pts, float), np.broadcast_to(r, len(pts)).astype(float), n), m)
# ---------------------------------------------------------------- the balance
base = [turned('b0', [(.0005, 0), (.050, 0), (.0535, .0015), (.0540, .0050), (.0520, .0075), (.0440, .0088), (.0420, .0105), (.0415, .0140), (.0385, .0158), (.0260, .0190), (.0160, .0250), (.0115, .0330), (.0095, .0400)], 64, dent=.010),
  turned('b1', [(.0095, .0395), (.0118, .0410), (.0118, .0440), (.0092, .0455)], 40), turned('b2', [(.0070, .0440), (.0066, .0900), (.0060, .1500), (.0058, .2050), (.0064, .2150)], 36, lobes=8), turned('b3', [(.0066, .0880), (.0090, .0892), (.0090, .0915), (.0066, .0928)], 36), turned('b4', [(.0062, .1500), (.0083, .1512), (.0083, .1534), (.0062, .1546)], 36),
  turned('b5', [(.0060, .2080), (.0080, .2110), (.0125, .2200), (.0165, .2270), (.0172, .2300), (.0150, .2315), (.0060, .2320)], 40, lobes=10), turned('b6', [(.0042, .2315), (.0042, .2480), (.0058, .2500), (.0058, .2520), (.0030, .2545), (.0030, .2800), (.0046, .2812), (.0046, .2832), (.0005, .2850)], 28)]
for s in (-1, 1): base.append(wire('fork', [(0, s * .0052, .250), (0, s * .0056, .262), (0, s * .0050, .274), (0, s * .0020, .2815)], .0017))                                     # the beam lives between these two
a = np.linspace(-.5 * math.pi, 1.5 * math.pi, 40); base.append(wire('ring', np.stack([.0115 * np.cos(a), 0 * a, .2955 + .0115 * np.sin(a)], 1), .0017, 12)); BASE = join('Scale_Base', base)
t = np.linspace(-1, 1, 61); L = .148; beam = [wire('arm', np.stack([t * L, 0 * t, .0035 * (1 - t ** 2) - .0015], 1), .0021 + .0022 * (1 - np.abs(t)) ** 1.4, 14), turned('hub', [(.0005, -.0032), (.0062, -.0032), (.0070, -.0016), (.0070, .0016), (.0062, .0032), (.0005, .0032)], 28)]; hv = co(beam[1]); beam[1].data.vertices.foreach_set('co', hv[:, [0, 2, 1]].astype(f32).ravel())
for s in (-1, 1):
    fl = turned('bell', [(.0020, 0), (.0024, .006), (.0034, .012), (.0062, .018), (.0070, .0195), (.0058, .0200), (.0010, .0165)], 24, lobes=6); v = co(fl); fl.data.vertices.foreach_set('co', np.stack([s * (L - .006 + v[:, 2]), v[:, 1], v[:, 0] * s - .0015], 1).astype(f32).ravel()); beam.append(fl); q = np.linspace(-.4 * math.pi, 1.35 * math.pi, 20); beam.append(wire('hook', np.stack([s * (L + .0125) + 0 * q, .0030 * np.sin(q), -.0075 + .0032 * np.cos(q)], 1), .0008, 8))
beam.append(wire('tongue', [(0, 0, -.004), (0, 0, -.020), (0, 0, -.036)], V([.0016, .0011, .0005]), 8)); beam.append(turned('plumb', [(.0004, -.046), (.0030, -.041), (.0032, -.038), (.0010, -.034)], 16)); BEAM = join('Scale_Beam', beam)
DROP = .176; pan = [turned('pan', [(.0005, -.0112), (.022, -.0106), (.044, -.0078), (.060, -.0022), (.0672, .0012), (.0684, .0006), (.0684, -.0006), (.0612, -.0040), (.045, -.0094), (.022, -.0120), (.0005, -.0126)], 72, at=(0, 0, -DROP), dent=.006, m='panbrass'), turned('spread', [(.0005, .0022), (.0150, .0012), (.0166, 0), (.0150, -.0012), (.0005, -.0018)], 30, at=(0, 0, -.0150))]
for k in range(3):
    u = (k + .5) / 3 * 2 * math.pi; d = V((math.cos(u), math.sin(u), 0)); e = V((0, 0, 1.)); p0, p1 = d * .0155 + e * -.0158, d * .0670 + e * (-DROP + .0006); n_ = 74; w = V([-math.sin(u), math.cos(u), 0]); out_ = []
    for g in (0, math.pi): ph = np.linspace(0, 1, n_ * 3); tw = ph * 2 * math.pi * 16 + g; f_ = np.cross(w, (p1 - p0) / np.linalg.norm(p1 - p0)); out_.append(wire('cord', p0 + np.outer(ph, p1 - p0) + np.outer(np.cos(tw), w) * .00050 + np.outer(np.sin(tw), f_) * .00050, .00058, 5, 'cord'))
    pan += out_; pan.append(wire('knot', [p1 + e * .0035, p1 + e * .0012, p1 - e * .0022, p1 - e * .0048], V([.0007, .0016, .0015, .0005]), 8, 'cord')); pan.append(wire('up', [p0, d * .008 + e * -.0065, e * -.0010], .00045, 5, 'cord'))
PAN = join('Scale_Pan', pan)
# ---------------------------------------------------------------- the scarab: blue glaze over sand, gold where it bends
def shell(nm, f, n, m, closed=False): u, w = np.meshgrid(np.linspace(0, 1, n), np.linspace(0, 1, n), indexing='ij'); return name(grid(nm, f(u, w)), m)
def back(s):                                                                     # one wing case: half an egg with seven furrows
    def f(u, w): y = .0045 + .0160 * u; wd = .0098 * np.sqrt(np.clip(1 - ((u - .18) / .84) ** 2, 0, 1)); a_ = w * math.pi * .5; fur = .00022 * np.cos(w * 7 * 2 * math.pi) * S_(u, .02, .12) * (1 - S_(u, .86, .98)); r = 1 + fur / .009; return np.stack([s * wd * np.sin(a_) * r + s * .00012, y, .0022 + .0078 * np.cos(a_) * np.clip(1 - ((u - .25) / .80) ** 2, 0, 1) ** .5 * r], 2)
    o = shell('w', f, 44, 'glaze'); mod(o, 'SOLIDIFY', thickness=.0007, offset=-1); return o
WL, WR = back(1), back(-1); WL.name = WL.data.name = 'Scarab_WingL'; WR.name = WR.data.name = 'Scarab_WingR'
def blob(nm, c, r, m, n=30, k=2.0, cut_=None):
    th, ph = np.meshgrid(np.linspace(0, math.pi, n), np.arange(n * 2) / (n * 2) * 2 * math.pi, indexing='ij'); sg = lambda x: np.sign(x) * np.abs(x) ** (2 / k); p = np.stack([c[0] + r[0] * sg(np.sin(th)) * sg(np.cos(ph)), c[1] + r[1] * sg(np.sin(th)) * sg(np.sin(ph)), c[2] + r[2] * np.cos(th)], 2); p = cut_(p) if cut_ else p; return name(grid(nm, p, True), m)
def teeth(p): a_ = np.arctan2(p[..., 0], -(p[..., 1] + .0060)); k = (p[..., 1] < -.0060); p[..., 1] -= k * .0011 * np.maximum(0, np.cos(a_ * 9)) * (np.abs(a_) < 1.25); return p
body = [blob('belly', (0, .0098, .0026), (.0092, .0108, .0030), 'gilt'), blob('neck', (0, .0012, .0046), (.0092, .0050, .0052), 'glaze', 36, 2.5), blob('head', (0, -.0052, .0034), (.0062, .0042, .0026), 'glaze', 34, 2.2, teeth), blob('eyeL', (.0048, -.0042, .0044), (.0011, .0014, .0011), 'ink', 12), blob('eyeR', (-.0048, -.0042, .0044), (.0011, .0014, .0011), 'ink', 12)]
q = np.linspace(-1, 1, 30); body += [wire('seam', np.stack([q * .0095, .0052 + .0011 * (1 - q ** 2) * -1, .0030 + .0072 * np.sqrt(np.clip(1 - q ** 2, 0, 1))], 1), .00052, 8, 'gilt'), wire('seam2', np.stack([q * .0064, -.0022 - .0004 * (1 - q ** 2), .0030 + .0040 * np.sqrt(np.clip(1 - q ** 2, 0, 1))], 1), .00042, 8, 'gilt')]
body += [name(wire('feel', [(s * .0050, -.0080, .0034), (s * .0074, -.0098, .0040), (s * .0092, -.0094, .0044), (s * .0100, -.0082, .0044)], V([.0004, .0003, .0005, .0007]), 7), 'gilt') for s in (1, -1)]; BUG = join('Scarab', body); LEGS = []
for i, (y, f_) in enumerate(((-.0010, -.75), (.0058, .10), (.0118, .80))):
    for s in (1, -1):
        j = V((s * .0070, y, .0030)); d = V((s * math.cos(f_), math.sin(f_), 0)); k1, k2, k3 = d * .0052 + V((0, 0, .0016)), d * .0092 + V((0, s * 0, -.0012)) + V((0, .0022 * np.sign(f_ + .01), 0)), d * .0112 + V((0, .0062 * np.sign(f_ + .01), -.0029)); o = wire('leg', [(0, 0, 0), k1 * .5 + V((0, 0, .0006)), k1, (k1 + k2) / 2, k2, (k2 + k3) / 2, k3], V([.0009, .00115, .0008, .0010, .0009, .00045, .0003]), 9, 'gilt'); o.name = f'Scarab_Leg{i * 2 + (s < 0)}'; o.location = j; LEGS.append(o)
# ---------------------------------------------------------------- paint
def setup(mat):
    k = mat.name[2:]; n = M(mat); n.add('OutputMaterial') if not any(x.type == 'OUTPUT_MATERIAL' for x in n.n) else None
    if k in ('brass', 'panbrass'):
        v = n.add('TexVoronoi', feature='SMOOTH_F1', i={'Vector': n.co, 'Scale': 210. if k == 'panbrass' else 300., 'Smoothness': .3}).outputs[0]; c, r, m, _ = metal(n, (.560, .345, .100), (.800, .550, .215), (.240, .128, .042), (.95, .76, .40), (.44, .68)); ve = n.mul(n.mul(n.ramp(n.noise(26, 8, .74, 1.0), .54, .66), n.sum(.25, n.dirt)), .75); c = n.mix(ve, c, n.mix(n.ramp(n.fine, .3, .7), (.060, .165, .125), (.145, .300, .230))); pn = k == 'panbrass'; c = n.mix(.62, c, n.mix(n.ramp(n.fine, .25, .75), (.46, .285, .085), (.74, .50, .19))) if pn else c; return c, n.f(ve, r, .86), n.f(ve, n.mul(m, .42 if pn else .80), .12), n.bump(n.sum(v, n.mul(n.fine, .3)), .0011, .75)
    if k == 'cord': return n.times(n.mix(n.ramp(n.mid, .3, .7), (.300, .195, .090), (.520, .380, .205)), n.fine, .6, 1.25), .95, 0., None
    if k == 'glaze':
        cr = n.ramp(n.add('TexVoronoi', feature='DISTANCE_TO_EDGE', i={'Vector': n.co, 'Scale': 620.}).outputs[0], .045, .0); c = n.mix(n.ramp(n.noise(150, 6, .68, 1.4), .36, .64), (.014, .070, .235), (.040, .270, .330)); c = n.times(c, n.noise(420, 4), .7, 1.3); c = n.mix(n.mul(cr, .55), c, (.012, .030, .060)); c = n.mix(n.mul(n.edge, .55), c, (.42, .46, .34)); c = n.mix(n.mul(n.dirt, .8), c, (.050, .032, .016)); return c, n.f(cr, .50, .70), 0., n.bump(n.noise(300, 5), .0003, .6)
    if k == 'ink': return (.012, .010, .010), .8, 0., None
    c, r, m, b = metal(n, (.50, .285, .070), (.80, .52, .17), (.20, .095, .025), (.95, .74, .36), (.40, .62)); return c, r, m, b
ALL = [BASE, BEAM, PAN, WL, WR, BUG] + LEGS
for o in S.objects: o.select_set(o in ALL)
# spread out while they are painted, so that no one of them stands in another's shade
for i, o in enumerate(ALL): o['home'] = list(o.location); o.location = V(o.location) + V((.5 * (i if i < 3 else 3), .08 * max(0, i - 3), 0))
bpy.context.view_layer.update(); bpy.context.view_layer.objects.active = BASE
for o in ALL: [o.data.uv_layers.remove(l) for l in list(o.data.uv_layers)]; l = o.data.uv_layers.new(name='UV'); o.data.uv_layers.active = l; l.active_render = True
bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.uv.smart_project(angle_limit=math.radians(64), island_margin=.002, area_weight=.3); bpy.ops.uv.select_all(action='SELECT'); bpy.ops.uv.average_islands_scale(); bpy.ops.object.mode_set(mode='OBJECT')
for o in [WL, WR, BUG] + LEGS: u = o.data.uv_layers['UV'].data; a = np.empty(len(u) * 2, f32); u.foreach_get('uv', a); u.foreach_set('uv', a * 3.2)                                     # it is small, and looked at closely
bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.uv.select_all(action='SELECT'); bpy.ops.uv.pack_islands(margin=.002); bpy.ops.object.mode_set(mode='OBJECT'); bake(ALL, 'KIT', 512 if Q else 1024, setup, WORK, 6 if Q else 12, say)
for o in ALL: o.location = o['home']; del o['home']; o.data.polygons.foreach_set('use_smooth', [True] * len(o.data.polygons))
m = bpy.data.materials['KIT']; m.use_nodes = True; n = N(m); n.n.clear(); ou = n.add('OutputMaterial'); b = n.add('BsdfPrincipled'); n.link(b.outputs[0], ou.inputs[0]); im = {k: bpy.data.images.load(f'{WORK}/KIT_{k}.png', check_existing=True) for k in ('base', 'orm', 'nor')}; im['orm'].colorspace_settings.name = im['nor'].colorspace_settings.name = 'Non-Color'; n.link(n.add('TexImage', image=im['base']).outputs[0], b.inputs['Base Color']); sp = n.add('SeparateColor', i={0: n.add('TexImage', image=im['orm']).outputs[0]}); n.link(sp.outputs[1], b.inputs['Roughness']); n.link(sp.outputs[2], b.inputs['Metallic']); n.link(n.add('NormalMap', i={'Color': n.add('TexImage', image=im['nor']).outputs[0]}).outputs[0], b.inputs['Normal'])
say({o.name: len(o.data.polygons) for o in ALL}); out(f'{ROOT}/public/assets/models/anubis_kit.glb')
