"""Things for the recipes people bring from home -> public/assets/models/more.glb
  Prop_Usu (r, depth, rim) Prop_Kine (origin at the end of the handle, the face looks down at tag `reach`) Prop_Rice Prop_Dates Prop_PyrMold (w, h, top) Prop_Stamp Prop_Sieve (child Sieve_Powder) Prop_Bananas
  Prop_MatchaTin Prop_GoldTin Prop_SquashTin Prop_Soda Prop_Agar  Prop_Glass (r, floor, rim) Prop_BlueSyrup Prop_Sprinkles Prop_LoafTin (w, d, h, t)
run: blender -b --factory-startup --python tools/blender/build_more.py [-- quick] [look out.png]"""
import sys, os, bmesh, random
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); from bakery import *
A = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []; Q = 'quick' in A; WORK = f'{ROOT}/assets_src/more'; bpy.ops.wm.read_factory_settings(use_empty=True); S = bpy.context.scene; rng = np.random.default_rng(6); random.seed(6); KN = {}
def put(o, m): KN.setdefault(m, bpy.data.materials.new('T_' + m)); o.data.materials.clear(); o.data.materials.append(KN[m]); return o
def shift(o, d): p = co(o); o.data.vertices.foreach_set('co', (p + np.asarray(d, f32)).ravel()); return o
def setp(o, p): o.data.vertices.foreach_set('co', np.asarray(p, f32).ravel()); return o
def ico(name, r, sub=3): bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=sub, radius=1); o = bpy.context.object; o.name = name; return setp(o, co(o) * np.asarray(r))
def outward(o):
    bm = bmesh.new(); bm.from_mesh(o.data); bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-6); bmesh.ops.recalc_face_normals(bm, faces=bm.faces); bm.to_mesh(o.data); bm.free(); return o
def box(name, w, d, h, e=.002, seg=3): bpy.ops.mesh.primitive_cube_add(size=1); o = bpy.context.object; o.name = name; setp(o, co(o) * np.array([w, d, h])); mod(o, 'BEVEL', width=e, segments=seg); return shift(o, (0, 0, h / 2))
PR = {}                                                                          # name -> (objects, tags)
# --- a mortar cut from one trunk, hammered out by hand, and its mallet
p = [(0, 0), (.046, 0), (.052, .003), (.0545, .012), (.050, .026), (.0485, .036), (.054, .050), (.0615, .066), (.0645, .078), (.0640, .0825), (.0610, .0845), (.0565, .0835), (.0530, .078), (.0490, .068), (.042, .056), (.030, .0475), (.016, .0440), (0, .0432)]; t = np.linspace(0, len(p) - 1, 90); pp = np.array(p); pp = np.stack([np.interp(t, range(len(p)), pp[:, k]) for k in (0, 1)], 1); usu = lathe('Usu', pp, 120); v = co(usu); n = v.copy(); n[:, 2] = 0; n /= np.linalg.norm(n, axis=1, keepdims=True) + 1e-9
a = np.arctan2(v[:, 1], v[:, 0]); facet = np.cos((a + v[:, 2] * 8) * 26) * .5 + np.cos((a - v[:, 2] * 14) * 17 + 1) * .5; usu = setp(usu, v + n * (.0007 * facet + .0016 * lump(v, 12, 2))[:, None] * S_(np.hypot(v[:, 0], v[:, 1]), .01, .03)[:, None]); put(outward(usu), 'keyaki'); PR['Usu'] = ([usu], dict(r=.049, floor=.0435, rim=.0845))
hd = [(0, -.034), (.0150, -.034), (.0172, -.031), (.0178, -.024), (.0172, 0), (.0178, .024), (.0172, .031), (.0150, .034), (0, .034)]; k1 = lathe('k1', hd, 40); k1 = setp(k1, co(k1) + np.array([-.150, 0, 0])); k2 = tube('k2', [(-.172, 0, 0), (-.150, 0, 0), (-.08, 0, .0008), (-.02, 0, 0), (0, 0, 0)], [.0052, .0056, .0054, .0060, .0064], 14); kine = join('Kine', [put(outward(k1), 'keyaki'), put(outward(k2), 'pale')]); PR['Kine'] = ([kine], dict(reach=.150, face=.034))
# --- sticky rice in a measuring box
W, H, T = .082, .046, .0065; P = []
for sx, sy, w, d in ((0, 1, W, T), (0, -1, W, T), (1, 0, T, W - 2 * T), (-1, 0, T, W - 2 * T)): b = box('w', w, d, H, .0010, 2); P.append(shift(b, (sx * (W - T) / 2, sy * (W - T) / 2, 0)))
P.append(box('f', W - T, W - T, .006, .0008, 1)); masu = put(join('Rice_Box', P), 'hinoki'); g = []
for i in range(560): x, y = rng.uniform(-1, 1, 2) * (W / 2 - T - .003); z = H - .010 + .009 * (1 - (x ** 2 + y ** 2) / .0016) + rng.normal() * .0009; o = None; e = np.array([.0031, .0014, .0013]) * rng.uniform(.85, 1.1); th, ph = rng.random() * 6.28, rng.normal() * .5; g.append((x, y, z, e, th, ph))
bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=1, radius=1); seed = bpy.context.object; sv, sf = co(seed), tris(seed); bpy.data.objects.remove(seed); VV, FF = [], []
for x, y, z, e, th, ph in g: q = sv * e; c, s = math.cos(ph), math.sin(ph); q = np.stack([q[:, 0] * c - q[:, 2] * s, q[:, 1], q[:, 0] * s + q[:, 2] * c], 1); c, s = math.cos(th), math.sin(th); q = np.stack([q[:, 0] * c - q[:, 1] * s, q[:, 0] * s + q[:, 1] * c, q[:, 2]], 1); FF.append(sf + len(VV) * 12); VV.append(q + (x, y, z))
rice = put(make('Rice_Grains', np.vstack(VV), np.vstack(FF)), 'rice'); PR['Rice'] = ([masu, rice], dict(h=H))
# --- a walnut bowl of dates, two walnuts
db = lathe('db', [(0, 0), (.026, 0), (.030, .002), (.040, .014), (.050, .029), (.0525, .0345), (.0515, .0362), (.0490, .0345), (.0455, .028), (.036, .014), (.024, .0068), (0, .0058)], 72); db = put(outward(db), 'walnut'); D = []
for i, (x, y, z, th) in enumerate([(-.020, .010, .0195, .4), (.004, .020, .0190, 2.0), (.022, .004, .0200, 1.2), (-.004, -.014, .0170, 2.8), (-.026, -.012, .0230, 1.9), (.018, -.020, .0210, .7), (.002, .003, .0315, .1), (-.016, .022, .0290, 2.6), (.024, .018, .0300, 2.3)]):
    o = ico(f'd{i}', (.0165, .0088, .0084), 4); v = co(o); u = v / np.array([.0165, .0088, .0084]); wr = np.sin(np.arctan2(u[:, 2], u[:, 1]) * 9 + 2.5 * lump(v, 60, i) + u[:, 0] * 2) * .5 + .5; v *= (1 - .085 * wr * (1 - u[:, 0] ** 2) + .05 * lump(v, 45, i + 4))[:, None]; c, s = math.cos(th), math.sin(th); v = np.stack([v[:, 0] * c - v[:, 1] * s, v[:, 0] * s + v[:, 1] * c, v[:, 2] + .12 * v[:, 0] * rng.normal()], 1) + (x, y, z); D.append(put(setp(o, v), 'date'))
for i, (x, y, z) in enumerate([(-.002, -.028, .0290), (.034, -.008, .0320)]): o = ico(f'n{i}', (.0125, .0108, .0112), 4); v = co(o); v *= (1 + .07 * lump(v, 120, i) + .05 * np.exp(-(v[:, 1] / .0012) ** 2))[:, None]; D.append(put(setp(o, v + (x, y, z)), 'shell'))
PR['Dates'] = ([db, join('Dates_All', D)], dict(h=.036))
# --- a block with a pyramid cut into it, upside down
MW, MH, n = .0225, .034, 4; b = box('PyrMold', .078, .078, .046, .0035, 4); cut = []
for i in range(n): w0 = MW * (1 - i / n) ; h0, h1 = MH * i / n, MH * (i + 1) / n + .0004; c = box('c', 2 * w0 * .985, 2 * w0 * .985, h1 - h0, .0008, 2); cut.append(shift(c, (0, 0, .046 - h1)))
cc = join('cut', cut); shift(cc, (0, 0, .0003)); m = b.modifiers.new('b', 'BOOLEAN'); m.object = cc; m.operation = 'DIFFERENCE'; m.solver = 'EXACT'; bpy.context.view_layer.objects.active = b; bpy.ops.object.modifier_apply(modifier='b'); bpy.data.objects.remove(cc); put(b, 'acacia'); PR['PyrMold'] = ([b], dict(w=MW, h=MH, top=.046))
# --- a stamp with a lion in it: the picture sinks into the block
N_ = 128; im = bpy.data.images.load(f'{WORK}/lion.png'); px = np.empty(len(im.pixels), f32); im.pixels.foreach_get(px); L = px.reshape(512, 512, 4)[::4, ::4, 0]; r = np.linspace(0, 1, 46); th = np.arange(140) / 140 * 2 * math.pi; X = np.outer(r, np.cos(th)) * .0235; Y = np.outer(r, np.sin(th)) * .0235; iu = np.clip(((X / .0235 * .5 + .5) * 127).astype(int), 0, 127); iv = np.clip(((Y / .0235 * .5 + .5) * 127).astype(int), 0, 127); f1 = np.stack([X, -Y, L[iv, iu] * .0016], -1); f1[..., 2] *= (r[:, None] < .97); face = grid('f', f1, True)
bd = lathe('bd', [(.0235, 0), (.0246, .0010), (.0250, .0035), (.0246, .0120), (.0225, .0165), (.0140, .0200), (.0086, .0250), (.0078, .0310), (.0098, .0380), (.0135, .0450), (.0142, .0510), (.0118, .0560), (.0060, .0585), (0, .0590)], 140); st = put(outward(join('Stamp', [face, bd])), 'pear'); PR['Stamp'] = ([st], dict(r=.0235))
# --- a tea strainer: a ring, a net, a handle
ring = tube('r', [(.0290 * math.cos(t), .0290 * math.sin(t), 0) for t in np.linspace(0, 2 * math.pi, 65)], .0013, 8, cap=False); W_ = []
for i in range(22): a = math.pi * i / 22; W_.append(tube('m', [(.0285 * math.cos(u) * math.cos(a), .0285 * math.cos(u) * math.sin(a), -.0190 * math.sin(u)) for u in np.linspace(0, math.pi, 21)], .00016, 3, cap=False))
for u in np.linspace(.10, 1.5, 15): W_.append(tube('m', [(.0285 * math.cos(u) * math.cos(t), .0285 * math.cos(u) * math.sin(t), -.0190 * math.sin(u)) for t in np.linspace(0, 2 * math.pi, 41)], .00016, 3, cap=False))
hn = tube('h', [(.029, 0, 0), (.040, 0, .0012), (.055, 0, .0030), (.060, 0, .0034)], .0015, 8); hw = tube('hw', [(.056, 0, .0031), (.064, 0, .0038), (.085, 0, .0052), (.108, 0, .0060), (.120, 0, .0062)], [.0032, .0044, .0054, .0050, .0036], 14); siv = join('Sieve_Body', [put(join('a', [ring, hn, *W_]), 'steel'), put(hw, 'pale')])
pw = lathe('Sieve_Powder', [(0, -.0035), (.008, -.0042), (.016, -.0068), (.0225, -.0098), (.0240, -.0112), (.0200, -.0140), (.010, -.0176), (0, -.0184)], 40); v = co(pw); setp(pw, v + np.array([0, 0, 1]) * (.0012 * lump(v, 70, 3) * (v[:, 2] > -.011))[:, None]); put(pw, 'powder'); PR['Sieve'] = ([siv, pw], dict(r=.0285))
# --- five tins, one shape
TIN = [(0, .0004), (.0230, 0), (.0248, .0006), (.0252, .0020), (.0252, .0036), (.0250, .0042), (.0250, .0400), (.0252, .0404), (.0262, .0406), (.0264, .0414), (.0264, .0540), (.0258, .0556), (.0240, .0562), (.0236, .0554), (0, .0552)]
for nm, k in (('MatchaTin', 'matcha'), ('GoldTin', 'gold'), ('SquashTin', 'squash'), ('Soda', 'soda'), ('Agar', 'agar')): PR[nm] = ([put(outward(lathe(nm, TIN, 72)), 'tin_' + k)], dict(h=.0556))
# --- three bananas
bn = []
for i, (a0, tl) in enumerate(((-.36, .10), (0, .02), (.36, .12))):
    t = np.linspace(0, 1, 40); ang = -1.15 + 2.0 * t; R_ = .070; P = np.stack([np.cos(ang) * R_ - R_ * .72, np.zeros(40), np.sin(ang) * R_ * 1.05], 1); rad = np.interp(t, [0, .05, .12, .25, .6, .82, .92, .965, 1], [.0030, .0062, .0104, .0140, .0148, .0118, .0066, .0042, .0046]); o = tube(f'b{i}', P, rad, 30); v = co(o); ring_ = np.arange(len(v)) % 30; q = ring_ / 30 * 2 * math.pi; cen = np.repeat(np.concatenate([P[:1], P, P[-1:]]), 30, 0); v = cen + (v - cen) * (1 + .055 * np.cos(q * 5) + .02 * lump(v, 20, i))[:, None]
    c, s = math.cos(a0), math.sin(a0); v = np.stack([v[:, 0] * c - v[:, 1] * s, v[:, 0] * s + v[:, 1] * c, v[:, 2]], 1); v = np.stack([v[:, 0] + .004 * abs(i - 1), v[:, 1] + (i - 1) * .0265, v[:, 2]], 1); bn.append(put(setp(o, v), 'banana'))
al = np.vstack([co(o) for o in bn]); ba = join('Bananas', bn); v = co(ba); v = np.stack([v[:, 2], v[:, 1], -v[:, 0]], 1); v[:, 2] -= v[:, 2].min(); setp(ba, v); PR['Bananas'] = ([ba], dict(h=float(v[:, 2].max())))
# --- glass: a tumbler, a bottle of blue, a jar of hundreds and thousands
gl = lathe('Glass_Body', [(0, .0004), (.0225, 0), (.0262, .0016), (.0272, .0060), (.0288, .0300), (.0305, .0640), (.0311, .0735), (.0306, .0746), (.0299, .0736), (.0290, .0640), (.0273, .0320), (.0256, .0110), (.0225, .0092), (0, .0088)], 80); outward(gl); PR['Glass'] = ([gl], dict(r=.0264, floor=.0092, rim=.0740, r1=.0299))
bl = lathe('Blue_Glass', [(0, 0), (.0190, 0), (.0214, .0020), (.0216, .0060), (.0216, .0560), (.0190, .0680), (.0100, .0780), (.0082, .0860), (.0084, .0960), (.0098, .0975), (.0096, .1010), (.0080, .1012)], 64); li = lathe('Blue_Liquid', [(0, .0025), (.0180, .0025), (.0200, .0045), (.0202, .0558), (.0178, .0668), (.0150, .0700), (0, .0702)], 48); ck = lathe('ck', [(.0076, .0930), (.0078, .1010), (.0088, .1040), (.0090, .1110), (.0080, .1124), (0, .1126)], 28); th = np.linspace(-1.15, 1.15, 30); lab = grid('lab', np.stack([np.stack([.0219 * np.sin(th), -.0219 * np.cos(th), np.full(30, z)], -1) for z in np.linspace(.0150, .0450, 6)]), False); PR['BlueSyrup'] = ([outward(bl), outward(li), join('Blue_Paper', [put(outward(ck), 'cork'), put(lab, 'blue')])], dict(spout=[0., .101, 0.]))
jr = lathe('Jar_Glass', [(0, 0), (.0230, 0), (.0252, .0020), (.0254, .0060), (.0254, .0440), (.0232, .0490), (.0224, .0540)], 64); jl = lathe('jl', [(.0236, .0480), (.0246, .0484), (.0248, .0600), (.0236, .0612), (0, .0614)], 48); G_ = []; cols = ['s0', 's1', 's2', 's3', 's4']; B_ = {c: ([], []) for c in cols}
for i in range(900):
    th, rr = rng.random() * 6.28, .0236 * math.sqrt(rng.uniform(.60, 1)); z = rng.uniform(.003, .037); d = rng.normal(size=3); d -= 0; d /= np.linalg.norm(d); u = np.cross(d, [.3, .5, .8]); u /= np.linalg.norm(u); w = np.cross(d, u); q = sv[:, :1] * d * .0030 + sv[:, 1:2] * u * .00085 + sv[:, 2:] * w * .00085; c = cols[i % 5]; B_[c][1].append(sf + len(B_[c][0]) * 12); B_[c][0].append(q + (rr * math.cos(th), rr * math.sin(th), z))
for i in range(260): th, rr = rng.random() * 6.28, .0236 * math.sqrt(rng.random()); d = rng.normal(size=3) * (1, 1, .3); d /= np.linalg.norm(d); u = np.cross(d, [.3, .5, .8]); u /= np.linalg.norm(u); w = np.cross(d, u); q = sv[:, :1] * d * .0030 + sv[:, 1:2] * u * .00085 + sv[:, 2:] * w * .00085; c = cols[i % 5]; B_[c][1].append(sf + len(B_[c][0]) * 12); B_[c][0].append(q + (rr * math.cos(th), rr * math.sin(th), .0375))
sp = join('Jar_Sprinkles', [put(make(c, np.vstack(a), np.vstack(b)), c) for c, (a, b) in B_.items()] + [put(lathe('core', [(0, .003), (.0185, .003), (.0185, .0365), (0, .0365)], 24), 's0')]); PR['Sprinkles'] = ([outward(jr), join('Jar_Lid', [put(outward(jl), 'cork')]), sp], dict(h=.061))
# --- a loaf tin, folded from one sheet
LW, LD, LH = .060, .0300, .046; LT = .0009
def rr(w, d, r, z, n=8): return np.array([(cx + r * math.cos(a), cy + r * math.sin(a), z) for cx, cy, a0 in ((w - r, d - r, 0), (-w + r, d - r, 90), (-w + r, -d + r, 180), (w - r, -d + r, 270)) for a in np.radians(a0 + 90 * np.arange(n) / (n - 1))])
RG = [rr(.001, .001, .0005, .0002), rr(LW - .006, LD - .006, .006, .0002), rr(LW - .0012, LD - .0012, .0075, .0016), rr(LW - .0005, LD - .0005, .008, .0060), rr(LW + .0035, LD + .0035, .010, LH - .0024), rr(LW + .0066, LD + .0066, .012, LH - .0020), rr(LW + .0076, LD + .0076, .0125, LH - .0006), rr(LW + .0062, LD + .0062, .012, LH + .0006), rr(LW + .0026, LD + .0026, .009, LH - .0006), rr(LW - .0014, LD - .0014, .007, .0062), rr(LW - .0024, LD - .0024, .006, .0026), rr(LW - .0070, LD - .0070, .005, .0013), rr(.001, .001, .0005, .0013)]; lt = put(outward(grid('LoafTin', np.array(RG), True)), 'tinplate'); PR['LoafTin'] = ([lt], dict(w=LW - .0014, d=LD - .0014, h=LH, floor=.0013, w1=LW + .0026, d1=LD + .0026))

def tri(n, name, scale, turn=None):                                              # a photograph laid on from all sides
    c = n.add('Mapping', i={0: n.co, 2: turn or (0, 0, 0), 3: (scale,) * 3}).outputs[0]; im = bpy.data.images.load(f'{TEX}/{name}/diff.jpg', check_existing=True); return n.add('TexImage', image=im, projection='BOX', projection_blend=.25, i={'Vector': c}).outputs[0]
def wood(n, name, scale, lo, hi, d=.0005, turn=None, k=1., ro=.62):
    ph = tri(n, name, scale, turn); g = n.add('RGBToBW', i={0: ph}).outputs[0]; c = n.mix(n.ramp(g, .06, .52), lo, hi); c = n.mix(n.mul(n.ramp(n.big_, .35, .7), .35), c, tuple(x * .68 for x in hi)); c = n.mix(n.mul(n.edge, .5), c, tuple(min(1, x * 1.35) for x in hi)); c = n.mix(n.mul(n.dirt, .72), c, tuple(x * .45 for x in lo)); return c, ro, 0., n.bump(g, d, .6 * k)
# --- a lolly stick, and a small sugar fish
sk = box('Stick', .0098, .0021, .104, .0009, 3); v = co(sk); e = np.clip((abs(v[:, 2] - .052) - .0471) / .0049, 0, 1); v[:, 0] *= np.sqrt(np.clip(1 - e * e, .02, 1)); setp(sk, v); PR['Stick'] = ([put(sk, 'hinoki')], dict(h=.104))
fb = ico('fb', (.0066, .0030, .0038), 4); v = co(fb); t = np.clip((v[:, 0] + .0066) / .0132, 0, 1); k = np.interp(t, [0, .15, .55, .8, 1], [.34, .46, 1, 1.02, .9]); setp(fb, np.stack([v[:, 0], v[:, 1] * k, v[:, 2] * k + .0004 * np.sin(t * 3.1)], 1))
def fin(nm, pts, th=.0005): a = np.array(pts, float); n = len(a); vs = np.vstack([a + (0, th, 0), a - (0, th, 0)]); fs = [list(range(n)), list(range(2 * n - 1, n - 1, -1))] + [[i, n + i, n + (i + 1) % n, (i + 1) % n] for i in range(n)]; me = bpy.data.meshes.new(nm); me.from_pydata([tuple(x) for x in vs], [], fs); o = bpy.data.objects.new(nm, me); S.collection.objects.link(o); mod(o, 'BEVEL', width=.0003, segments=2); bpy.context.view_layer.objects.active = o; mod(o, 'TRIANGULATE'); return o
tf = fin('tf', [(-.0052, 0, .0008), (-.0080, 0, .0034), (-.0104, 0, .0040), (-.0094, 0, .0006), (-.0104, 0, -.0032), (-.0080, 0, -.0026), (-.0052, 0, -.0006)]); df = fin('df', [(.0022, 0, .0030), (-.0006, 0, .0056), (-.0030, 0, .0052), (-.0032, 0, .0026)]); ey = [shift(ico('e', (.00062, .00036, .00066), 2), (.0042, q * .00262, .0009)) for q in (-1, 1)]; FISH = put(join('Fish', [fb, tf, df, *ey]), 'koi'); PR['Fish'] = ([FISH], dict(r=.0066))
def setup(mat):
    k = mat.name[2:].split('.')[0]; n = M(mat, ao=.010)
    if k == 'keyaki': return wood(n, 'weathered_brown_planks', 5.5, (.150, .072, .028), (.560, .335, .160), .0008, (0, 1.57, 0))
    if k == 'pale': return wood(n, 'raw_plank_wall', 6.5, (.420, .270, .130), (.740, .560, .340), .0003, (0, 0, 1.57))
    if k == 'hinoki': return wood(n, 'raw_plank_wall', 5.0, (.520, .345, .180), (.830, .640, .410), .0003, (0, 0, 1.57))
    if k == 'walnut': return wood(n, 'dark_wooden_planks', 5.0, (.060, .030, .015), (.300, .165, .085), .0004, None, 1., .5)
    if k == 'acacia': return wood(n, 'weathered_planks', 5.0, (.190, .095, .040), (.640, .400, .200), .0004)
    if k == 'pear': return wood(n, 'raw_plank_wall', 7.0, (.300, .135, .060), (.600, .335, .170), .0002, (1.57, 0, 0), 1., .5)
    if k == 'rice': c = n.mix(n.ramp(n.fine, .3, .7), (.800, .770, .690), (.910, .890, .830)); return n.mix(n.mul(n.dirt, .8), c, (.470, .400, .300)), .42, 0., None
    if k == 'date': c = n.mix(n.ramp(n.mid, .3, .7), (.085, .026, .010), (.225, .080, .028)); c = n.mix(n.mul(n.edge, .6), c, (.400, .175, .070)); c = n.mix(n.mul(n.dirt, .7), c, (.030, .009, .004)); return c, n.f(n.mid, .28, .46), 0., n.bump(n.fine, .0003, .4)
    if k == 'shell': c = n.mix(n.ramp(n.mid, .3, .7), (.400, .235, .105), (.620, .410, .210)); return n.mix(n.mul(n.dirt, .8), c, (.150, .075, .030)), .7, 0., n.bump(n.mid, .0006, .5)
    if k in ('steel', 'tinplate'): c, r, m, b = metal(n, (.50, .49, .46), (.68, .67, .64), (.25, .20, .15), (.85, .84, .80), (.24, .46)); return c, r, m, b
    if k == 'powder': return (.8, .8, .8), .98, 0., n.bump(n.fine, .0008, .7)
    if k.startswith('tin_'):
        xyz = n.add('SeparateXYZ', i={0: n.co}); ang = n.add('Math', operation='ARCTAN2', i={0: xyz.outputs[0], 1: n.add('Math', operation='MULTIPLY', i={0: xyz.outputs[1], 1: -1.}).outputs[0]}).outputs[0]; u = n.add('MapRange', i={0: ang, 1: -math.pi, 2: math.pi, 3: 0., 4: 1.}).outputs[0]; w = n.add('MapRange', i={0: xyz.outputs[2], 1: .0052, 2: .0392, 3: 0., 4: 1.}).outputs[0]
        im = bpy.data.images.load(f'{WORK}/band_{k[4:]}.png', check_existing=True); pic = n.add('TexImage', image=im, i={'Vector': n.add('CombineXYZ', i={0: u, 1: w}).outputs[0]}).outputs[0]; on = n.mul(n.ramp(xyz.outputs[2], .00510, .00525), n.ramp(xyz.outputs[2], .03935, .03920)); base = {'matcha': (.030, .045, .022), 'gold': (.240, .130, .035), 'squash': (.250, .075, .022), 'soda': (.360, .340, .280), 'agar': (.035, .070, .085)}[k[4:]]
        c = n.mix(n.ramp(n.big_, .3, .7), tuple(x * .85 for x in base), tuple(min(1, x * 1.25) for x in base)); ch = n.mul(n.edge, n.ramp(n.mid, .42, .56)); c = n.mix(ch, c, (.46, .42, .34)); pic = n.mix(n.mul(n.ramp(n.noise(17, 8, .7, .8), .56, .68), .35), pic, (.30, .22, .13)); c = n.mix(on, c, pic); c = n.mix(n.mul(n.dirt, .7), c, tuple(x * .3 for x in base)); return c, n.f(on, n.f(ch, .36, .4), .82), n.f(on, n.f(ch, .1, .8), 0.), None
    if k == 'banana':
        z = n.add('SeparateXYZ', i={0: n.co}).outputs[0]; c = n.mix(n.ramp(n.big_, .3, .7), (.780, .500, .060), (.850, .620, .110)); c = n.mix(n.mul(n.ramp(n.noise(60, 7, .7, .5), .60, .66), .8), c, (.190, .085, .022)); c = n.mix(n.ramp(n.add('Math', operation='ABSOLUTE', i={0: n.add('Math', operation='SUBTRACT', i={0: z, 1: -.001}).outputs[0]}).outputs[0], .058, .070), c, (.330, .310, .060)); return n.mix(n.mul(n.dirt, .5), c, (.300, .150, .030)), .56, 0., n.bump(n.fine, .0002, .3)
    if k == 'cork': c = n.mix(n.ramp(n.fine, .3, .7), (.330, .190, .095), (.600, .410, .240)); return n.mix(n.mul(n.dirt, .6), c, (.14, .07, .03)), .9, 0., n.bump(n.fine, .0008, .7)
    if k == 'blue':
        xyz = n.add('SeparateXYZ', i={0: n.co}); ang = n.add('Math', operation='ARCTAN2', i={0: xyz.outputs[0], 1: n.add('Math', operation='MULTIPLY', i={0: xyz.outputs[1], 1: -1.}).outputs[0]}).outputs[0]; im = bpy.data.images.load(f'{WORK}/label_blue.png', check_existing=True); return n.add('TexImage', image=im, i={'Vector': n.add('CombineXYZ', i={0: n.add('MapRange', i={0: ang, 1: -1.15, 2: 1.15, 3: 0., 4: 1.}).outputs[0], 1: n.add('MapRange', i={0: xyz.outputs[2], 1: .0150, 2: .0450, 3: 0., 4: 1.}).outputs[0]}).outputs[0]}).outputs[0], .85, 0., None
    return {'s0': (.86, .84, .78), 's1': (.80, .16, .18), 's2': (.90, .62, .10), 's3': (.16, .42, .66), 's4': (.34, .60, .22)}[k], .5, 0., None
def unwrap(L, m=.003):
    bpy.ops.object.select_all(action='DESELECT')
    for o in L: o.select_set(True); [o.data.uv_layers.remove(l) for l in list(o.data.uv_layers)]; o.data.uv_layers.new(name='a')
    bpy.context.view_layer.objects.active = L[0]; bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.uv.smart_project(angle_limit=1.1, island_margin=m, area_weight=.3); bpy.ops.object.mode_set(mode='OBJECT')
ALL = [o for L_, _ in PR.values() for o in L_]; GLASS = [o for o in ALL if o.name in ('Glass_Body', 'Blue_Glass', 'Blue_Liquid', 'Jar_Glass')]; BK = [o for o in ALL if o not in GLASS]; tiny = [o for o in BK if o.name in ('Rice_Grains', 'Jar_Sprinkles', 'Fish')]; B1 = [o for o in BK if o not in tiny]
for o in ALL:
    for f in o.data.polygons: f.use_smooth = True
mod(next(o for o in B1 if o.name == 'PyrMold'), 'WEIGHTED_NORMAL', keep_sharp=True)
for i, (nm, (L_, _)) in enumerate(PR.items()):
    for o in L_: o.location = ((i % 5) * .3, (i // 5) * .3, 0)
bpy.context.view_layer.update(); S.cycles.use_denoising = False
for o in tiny: [o.data.uv_layers.remove(l) for l in list(o.data.uv_layers)]; o.data.uv_layers.new(name='a'); nl = len(o.data.loops); uv = rng.random((len(o.data.polygons), 2)) * .9 + .05; o.data.uv_layers[0].data.foreach_set('uv', np.repeat(uv, 3, 0)[:nl].ravel().astype(f32) if nl == 3 * len(uv) else np.zeros(nl * 2, f32))
def flat(o):                                                                     # no picture for things this small: one colour each, in the vertices
    c = o.data.color_attributes.new('Color', 'BYTE_COLOR', 'CORNER'); tab = {'rice': (.95, .935, .885), 's0': (.86, .84, .78), 's1': (.80, .16, .18), 's2': (.90, .62, .10), 's3': (.16, .42, .66), 's4': (.34, .60, .22)}; cols_ = []
    if o.name == 'Fish':                                                         # a koi: orange saddles on cream, black eyes
        v = co(o); a = np.array((.93, .90, .84)); b = np.array((.90, .33, .09)); p = np.array([math.sin(x * 620 + 1.1) + .8 * math.sin(y * 500 + z * 420) for x, y, z in v]); w = np.clip(p * 2.2 - .15, 0, 1) * (v[:, 2] > -.0022); q = a + (b - a) * w[:, None]; q[(abs(v[:, 0] - .0042) < .0007) & (abs(v[:, 1]) > .00225) & (abs(v[:, 2] - .0009) < .00072)] = (.03, .025, .025); cols_ = [(*q[l.vertex_index], 1) for l in o.data.loops]
    for f in ([] if o.name == 'Fish' else o.data.polygons): k = o.data.materials[f.material_index].name[2:].split('.')[0]; q = np.array(tab[k]) * (.90 + .14 * ((f.index // 20 * 7919) % 97) / 97); cols_ += [(*q, 1)] * f.loop_total
    c.data.foreach_set('color', np.array(cols_, f32).ravel()); m = bpy.data.materials.new('Tiny'); m.use_nodes = True; b = m.node_tree.nodes['Principled BSDF']; a = m.node_tree.nodes.new('ShaderNodeVertexColor'); a.layer_name = 'Color'; m.node_tree.links.new(a.outputs[0], b.inputs['Base Color']); b.inputs['Roughness'].default_value = .45; o.data.materials.clear(); o.data.materials.append(m)
    for f in o.data.polygons: f.material_index = 0
for o in tiny: flat(o)
unwrap(B1); m1 = bake(B1, 'MORE', 1024 if Q else 2048, setup, WORK, 3 if Q else 12)
for o in GLASS: o.data.materials.clear(); o.data.materials.append(plain('Glass', (.90, .97, .96), .05, 0, .16) if o.name != 'Blue_Liquid' else plain('BlueLiquid', (.03, .22, .62), .12, 0, .86))
for nm, (L_, tg) in PR.items():
    r = bpy.data.objects.new('Prop_' + nm, None); S.collection.objects.link(r)
    for o in L_: o.location = (0, 0, 0); o.parent = r
    for k, v in tg.items(): r[k] = v
print('TRIS', sum(len(o.data.polygons) for o in ALL)); out(f'{ROOT}/public/assets/models/more.glb', True)
if 'look' in A:
    pth = A[A.index('look') + 1]
    for i, nm in enumerate(PR): bpy.data.objects['Prop_' + nm].location = ((i % 6) * .145 - .36, .22 - (i // 6) * .15, .0)
    bpy.data.objects['Prop_Kine'].location.z = .05; bpy.data.objects['Prop_Sieve'].location.z = .02; bpy.data.objects['Prop_Stamp'].rotation_euler = (2.2, 0, 0); bpy.data.objects['Prop_Stamp'].location.z = .04
    bpy.ops.mesh.primitive_plane_add(size=3); bpy.context.object.data.materials.append(plain('fl', (.36, .27, .18))); w = bpy.data.worlds.new('w'); S.world = w; w.use_nodes = True; w.node_tree.nodes['Background'].inputs[0].default_value = (.70, .66, .62, 1); w.node_tree.nodes['Background'].inputs[1].default_value = .8
    l = bpy.data.lights.new('k', 'AREA'); l.energy = 12; l.size = .4; l.color = (1, .86, .68); lo = bpy.data.objects.new('k', l); S.collection.objects.link(lo); lo.location = (-.6, -.4, .8); lo.rotation_euler = (Vector((0, .05, 0)) - lo.location).to_track_quat('-Z', 'Y').to_euler(); c = bpy.data.cameras.new('c'); c.lens = 50; ca = bpy.data.objects.new('c', c); S.collection.objects.link(ca); ca.location = (.02, -.95, .82); ca.rotation_euler = (Vector((.0, .03, .02)) - ca.location).to_track_quat('-Z', 'Y').to_euler(); S.camera = ca
    S.render.resolution_x, S.render.resolution_y = 1500, 1000; S.cycles.samples = 24; S.cycles.use_denoising = True; S.view_settings.view_transform = 'AgX'; S.render.filepath = pth; bpy.ops.render.render(write_still=True)
