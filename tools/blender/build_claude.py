"""The old terminals on the hill behind Claude's door (build_screens.py takes them from the .blend this leaves in assets_src/claude/work).
It began as my own Claude with one strapped to his head; the Claude in the game is the real one, see tools/pack_claude.mjs. Do not copy
its .glb to public/assets/models. z up.

    blender -b --factory-startup --python tools/blender/build_claude.py [-- quick]
"""
import bpy, sys, os, math, time, numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from bakekit import *
from bakery import *
A = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []; QUICK = 'quick' in A; T0 = time.time(); say = lambda *a: print(f'[{time.time() - T0:.0f}s]', *a, flush=True)
SRC = f'{ROOT}/assets_src/claude'; WORK = f'{SRC}/work'; os.makedirs(WORK, exist_ok=True); PH = f'{SRC}/textures'
bpy.ops.wm.read_factory_settings(use_empty=True); S = bpy.context.scene; mats = {}
def dress(o, k): m = mats.get(k) or mats.setdefault(k, bpy.data.materials.new('T_' + k)); m.use_nodes = True; o.data.materials.clear(); o.data.materials.append(m); return o
AX = [(0, 1, 2, 1), (0, 1, 2, -1), (1, 2, 0, 1), (1, 2, 0, -1), (2, 0, 1, 1), (2, 0, 1, -1)]                # u, v, out, sign
def rbox(name, c, h, r, n=12, puff=0., seam=0., wob=0., seed=0, sag=0., tile=None):
    """a soft box: rounded, blown up a little, pulled in where it was sewn (front and back panel, with a strip around)"""
    c, h = np.array(c, float), np.array(h, float); V, F, U, k = [], [], [], 0
    for iu, iv, io, sg in AX:
        # rows closer together at the rounded edge
        t = np.linspace(-1, 1, n + 1); t = np.sin(t * math.pi / 2) * .55 + t * .45; u, v = np.meshgrid(t, t, indexing='ij'); p = np.zeros((n + 1, n + 1, 3)); p[..., iu] = u * h[iu]; p[..., iv] = v * h[iv]; p[..., io] = sg * h[io]
        q = np.clip(p, -(h - r), h - r); d = p - q; d /= np.maximum(np.linalg.norm(d, axis=-1, keepdims=True), 1e-9); w = q + d * r; w += d * (puff * (1 - u ** 2) * (1 - v ** 2))[..., None]
        V.append(w.reshape(-1, 3)); s = 1. / (tile or 1); uv = np.stack([(u * h[iu] + iu * .37) * s, (v * h[iv] + io * .21) * s], -1).reshape(-1, 2)
        for i in range(n):
            for j in range(n): a = k + i * (n + 1) + j; q4 = (a, a + n + 1, a + n + 2, a + 1); F.append(q4 if (sg > 0) == ((iu + 1) % 3 == iv) else q4[::-1])
        U.append(uv); k += (n + 1) ** 2
    V, U = np.concatenate(V), np.concatenate(U); D = V / np.maximum(np.linalg.norm(V, axis=1, keepdims=True), 1e-9)
    if seam:                                                                    # the two seams run round the front and round the back
        e = np.abs(np.abs(V[:, 1]) - (h[1] - r * .42)); g = np.exp(-(e / (r * .17)) ** 2); ang = np.arctan2(V[:, 2] / h[2], V[:, 0] / h[0]); V -= D * (seam * g)[:, None]; V += D * (seam * .42 * np.sin(ang * 46 + 2 * np.sin(ang * 3)) * np.exp(-(e / (r * .55)) ** 2))[:, None]
    if wob: V += D * (wob * lump(V, 5 / max(h), seed))[:, None]
    if sag: k_ = S_(-V[:, 2] / h[2], -.6, 1); V[:, 0] *= 1 + sag * k_; V[:, 1] *= 1 + sag * k_
    o = make(name, V + c, F); l = o.data.uv_layers.new(name='a'); idx = np.empty(len(o.data.loops), np.int32); o.data.loops.foreach_get('vertex_index', idx); l.data.foreach_set('uv', U[idx].astype(f32).ravel()); mod(o, 'WELD', merge_threshold=min(h) * 1e-3); return o
def text(name, s, size, at, rx=math.pi / 2, rz=0., depth=.0008, font='/usr/share/fonts/truetype/dejavu/DejaVuSansMono-Bold.ttf'):
    c = bpy.data.curves.new(name, 'FONT'); c.body = s; c.size = size; c.extrude = depth; c.align_x = 'CENTER'; c.align_y = 'CENTER'; c.resolution_u = 2
    if os.path.exists(font): c.font = bpy.data.fonts.load(font, check_existing=True)
    o = bpy.data.objects.new(name, c); S.collection.objects.link(o); o.location = at; o.rotation_euler = (rx, 0, rz); bpy.context.view_layer.update(); me = bpy.data.meshes.new_from_object(o.evaluated_get(bpy.context.evaluated_depsgraph_get())); me.transform(o.matrix_world); bpy.data.objects.remove(o); q = bpy.data.objects.new(name, me); S.collection.objects.link(q); return q
def ringpath(o, x=None, y=None, z=None, off=0., n=160):                           # round him at one height, or over and under him: where a string would lie
    T = tree(o); c = co(o); mid = (c.min(0) + c.max(0)) / 2; P = []
    for a in np.linspace(0, 2 * math.pi, n + 1):
        d = Vector((math.cos(a), 0, math.sin(a))) if y is not None else Vector((0, math.cos(a), math.sin(a))) if x is not None else Vector((math.cos(a), math.sin(a), 0)); m = Vector((x if x is not None else mid[0], y if y is not None else mid[1], z if z is not None else mid[2])); hit = T.ray_cast(m + d * 2, -d); p = np.array(hit[0]) if hit[0] else np.array(m); P.append(p + np.array(d) * off)
    P = np.array(P)
    for _ in range(4): P[1:-1] = (P[:-2] + 2 * P[1:-1] + P[2:]) / 4
    P[0] = P[-1] = (P[1] + P[-2]) / 2; return P
def cord(name, P, r, turns, sides=6, two=True):                                  # two strands round each other
    P = P[:-1] if np.linalg.norm(P[0] - P[-1]) < 1e-5 else P; P = np.vstack([P, P[:1]]); t = np.gradient(P, axis=0); t /= np.linalg.norm(t, axis=1, keepdims=True); u = np.cross(t, np.array([.0, 1., .0]) if abs(t[:, 1]).max() < .5 else np.array([1., 0, 0])); u /= np.linalg.norm(u, axis=1, keepdims=True); w = np.cross(t, u); s = np.linspace(0, 2 * math.pi * turns, len(P))[:, None]
    if not two: return [tube(name, P, r, sides, cap=False)]
    return [tube(f'{name}{k}', P + r * .52 * (np.cos(s + k * math.pi) * u + np.sin(s + k * math.pi) * w), r * .62, sides, cap=False) for k in (0, 1)]
def band(name, P, wide, th, axis):                                               # a strap along a path, lying flat
    n = len(P); t = np.gradient(P, axis=0); t /= np.linalg.norm(t, axis=1, keepdims=True); a = np.array(axis, float); o = np.cross(t, a); o /= np.linalg.norm(o, axis=1, keepdims=True); c = P.mean(0); o *= np.sign(((P - c) * o).sum(1, keepdims=True)); R = [P + a * x * wide / 2 + o * y * th for x, y in ((-1, 0), (-1, .7), (-.9, 1), (0, 1.12), (.9, 1), (1, .7), (1, 0))]; return grid(name, np.array(R), False)
def flat(name, body, x, z, rx, rz, n=2.6, lift=.0004, dome=.0016, m=36):             # a patch of felt laid on his face
    T = tree(body); R = []
    for k, h in ((1.0, -.002), (1.0, dome * .5), (.90, dome * .92), (.5, dome), (0, dome)):
        row = []
        for a in np.linspace(0, 2 * math.pi, m, endpoint=False): c_, s_ = math.cos(a), math.sin(a); px, pz = x + k * rx * np.sign(c_) * abs(c_) ** (2 / n), z + k * rz * np.sign(s_) * abs(s_) ** (2 / n); hit = T.ray_cast(Vector((px, -3, pz)), Vector((0, 1, 0))); row.append((px, hit[0].y - lift - h, pz))
        R.append(row)
    return grid(name, np.array(R), True)

# ---------------------------------------------------------------- the big one
Z0, H = .350, (.285, .180, .220); FUR = .0075
body = rbox('body', (0, 0, Z0), H, .088, 26, puff=.020, seam=.0085, wob=.0035, seed=2, sag=.045, tile=.40); TOPZ = co(body)[:, 2].max()
arms = [rbox(f'arm{s}', (g * .322, -.012, .345), (.062, .062, .056), .040, 10, puff=.006, seam=.003, wob=.001, seed=4 + g, tile=.40) for s, g in (('L', 1), ('R', -1))]
LEG = {s: (gx * .182, gy * .092) for s, gx, gy in (('FL', 1, -1), ('FR', -1, -1), ('BL', 1, 1), ('BR', -1, 1))}
legs = [rbox('leg' + s, (x, y, .092), (.056, .056, .092), .036, 9, puff=.004, wob=.001, seed=8 + i, tile=.40) for i, (s, (x, y)) in enumerate(LEG.items())]
yy = H[1] - .088 * .42; pipe = cord('pf', ringpath(body, y=-yy, off=.0035, n=300), .0058, 95) + cord('pb', ringpath(body, y=yy, off=.0035, n=300), .0058, 95)
for g, a in ((1, arms[0]), (-1, arms[1])): pipe += cord('pa', ringpath(a, x=g * .300, off=.003, n=70), .0042, 22)
for k, (s, (x, y)) in enumerate(LEG.items()): pipe += cord('pl', ringpath(legs[k], z=.020, off=.0015, n=70), .0036, 22)
[dress(o, 'cord') for o in pipe]; say('wool', len(body.data.polygons))
# a board, and two belts that go right round him
BZ = TOPZ - .004; board = dress(rbox('board', (0, .004, BZ + .009), (.232, .128, .0095), .006, 8, wob=.0007, seed=3), 'walnut'); XB = .196; belts = []
for g in (1, -1):
    P = ringpath(body, x=g * XB, off=.0058, n=220); c = P.mean(0); up = P[:, 2] > BZ - .03; P[:, 2] = np.where((np.abs(P[:, 1]) < .150) & up, BZ + .0195, P[:, 2]); 
    for _ in range(5): P[1:-1] = (P[:-2] + P[1:-1] * 2 + P[2:]) / 4; P[0] = P[-1] = (P[1] + P[-2]) / 2
    belts.append(dress(band('belt', P, .027, .0032, (1, 0, 0)), 'leather')); i = np.argmin(np.where(P[:, 1] < 0, np.abs(P[:, 2] - .235), 9)); b = P[i]; e = lambda a, rx, rz: b + np.array([rx * math.cos(a), -.0058, rz * math.sin(a)]); q = np.array([e(a, .0205 * min(1, 1.25 / max(abs(math.cos(a)) ** .5, .8)), .0165) for a in np.linspace(0, 2 * math.pi, 40)]); belts += [dress(tube('buckle', q, .0024, 7, cap=False), 'brass'), dress(tube('pin', [b + (0, -.0062, .016), b + (0, -.0085, 0), b + (0, -.0066, -.017)], .0017, 6), 'brass')]
    tip = P[(np.abs(P[:, 2] - .188) < .032) & (P[:, 1] < 0)] + np.array([0, -.0042, 0]); belts.append(dress(band('tongue', tip, .024, .0028, (1, 0, 0)), 'leather')); belts += [dress(rbox('hole', (g * XB, tip[:, 1].min() - .0030, z), (.0021, .0012, .0021), .0011, 3), 'dark') for z in (.206, .190, .174)]
# ---- the terminal: cream case, walnut cheeks, a deep dark mouth with a curved glass in it
TW, TD, TH = .152, .118, .112; TY, TZ = .004, BZ + .0185 + TH + .004; F_ = TY - TD
case = rbox('case', (0, TY, TZ), (TW - .010, TD, TH), .026, 14, puff=.0035); mats['bezel'] = bpy.data.materials.new('T_bezel'); mats['bezel'].use_nodes = True; dress(case, 'cream')
cut = rbox('cut', (0, F_, TZ + .020), (.112, .020, .080), .017, 14); dress(cut, 'bezel'); case.data.materials.append(mats['bezel']); mod(case, 'BOOLEAN', operation='DIFFERENCE', object=cut, solver='EXACT', material_mode='TRANSFER'); bpy.data.objects.remove(cut); case.data.set_sharp_from_angle(angle=.7)
lip = dress(tube('lip', np.array([(.1135 * np.sign(math.cos(a)) * abs(math.cos(a)) ** .30, F_ - .0018, TZ + .020 + .0815 * np.sign(math.sin(a)) * abs(math.sin(a)) ** .30) for a in np.linspace(0, 2 * math.pi, 120)]), .0032, 8, cap=False), 'bezel')
n = 22; u, v = np.meshgrid(np.linspace(-1, 1, n), np.linspace(-1, 1, n), indexing='ij'); G = np.stack([u * .109, F_ + .0145 - .0105 * (1 - .5 * u ** 2 - .5 * v ** 2), TZ + .020 + v * .077], -1); screen = grid('SCREEN', G); 
if screen.data.polygons[0].normal.y > 0: screen.data.flip_normals()
l = screen.data.uv_layers.new(name='a')
for i, lo in enumerate(screen.data.loops): p = screen.data.vertices[lo.vertex_index].co; l.data[i].uv = (p.x / .218 + .5, (p.z - TZ - .020) / .154 + .5)
T_ = [case, lip] + [dress(rbox('cheek', (g * (TW - .001), TY + .002, TZ - .002), (.0095, TD - .004, TH - .003), .008, 10, wob=.0004), 'walnut') for g in (1, -1)]
T_ += [dress(rbox('foot', (gx * .11, TY + gy * .08, BZ + .0205), (.013, .013, .005), .003, 5), 'dark') for gx in (1, -1) for gy in (1, -1)]
PZ = TZ - TH + .0265; T_.append(dress(rbox('plate', (-.022, F_ - .0030, PZ), (.072, .0016, .0145), .0015, 8), 'brass')); T_.append(dress(text('name', 'claude term', .0205, (-.022, F_ - .0052, PZ + .0004), depth=.0010), 'ink'))
T_ += [dress(tube('screw', [(-.022 + x, F_ - .0042, PZ), (-.022 + x, F_ - .0058, PZ)], [.0022, .0019], 10), 'brass') for x in (-.0672, .0672)]
def knob(x, r): o = lathe('knob', [(0, .013), (r * .7, .013), (r * .92, .0118), (r, .009), (r, .002), (r * 1.18, .001), (r * 1.18, -.002)], 28); c = co(o); a = np.arctan2(c[:, 1], c[:, 0]); k = 1 - .045 * (np.sin(a * 14) > 0) * (c[:, 2] > .002); o.data.vertices.foreach_set('co', np.c_[c[:, 0] * k + x, F_ - .002 - c[:, 2], c[:, 1] * k + PZ].astype(f32).ravel()); o.data.update(); return dress(o, 'walnut')
T_ += [knob(.075, .0108), knob(.103, .0108)]; lamp = dress(rbox('lamp', (-.114, F_ - .003, PZ), (.0048, .0030, .0048), .0028, 6), 'lamp')
T_ += [dress(rbox('slat', (0, TY + TD + .0025, TZ - .055 + i * .017), (.085, .0035, .0036), .002, 6), 'dark') for i in range(8)]
# paper: a roll at the back, over the top, and up out of the slot
RY, RZ = TY + .062, TZ + TH + .036; T_ += [dress(lathe('roll', [(.0075, -.074), (.0325, -.0745), (.0325, .0745), (.0075, .074)], 48), 'paper'), dress(tube('dowel', [(-.094, RY, RZ), (.094, RY, RZ)], .0062, 14), 'walnut')]; o = T_[-2]; c = co(o); o.data.vertices.foreach_set('co', np.c_[c[:, 2], c[:, 0] * (1 + .02 * np.sin(3 * np.arctan2(c[:, 1], c[:, 0]))) + RY, c[:, 1] + RZ].astype(f32).ravel()); o.data.update(); o.data.set_sharp_from_angle(angle=.8)
T_ += [dress(tube('horn', [(g * .086, RY, TZ + TH - .010), (g * .086, RY, TZ + TH + .015), (g * .086, RY, RZ + .009)], [.0062, .0050, .0078], 10), 'brass') for g in (1, -1)]
pp = [(RY - .030, RZ - .012), (RY - .044, TZ + TH + .011), (RY - .070, TZ + TH + .0065), (RY - .098, TZ + TH + .012), (RY - .112, TZ + TH + .034), (RY - .113, TZ + TH + .060), (RY - .103, TZ + TH + .082)]; t = np.linspace(0, 1, 40); PP = np.array([[np.interp(x, np.linspace(0, 1, 7), [q[k] for q in pp]) for k in (0, 1)] for x in t])
for _ in range(14): PP[1:-1] = (PP[:-2] + 2 * PP[1:-1] + PP[2:]) / 4
w = np.linspace(-.070, .070, 29); sh = np.array([[(x, a + .0012 * math.sin(x * 60 + i * .2), b + (.0022 * (k % 2) if i == 39 else 0)) for k, x in enumerate(w)] for i, (a, b) in enumerate(PP)]); T_.append(dress(mod(grid('sheet', sh), 'SOLIDIFY', thickness=.0004), 'paper'))
T_.append(dress(rbox('slot', (0, RY - .101, TZ + TH + .004), (.082, .0085, .0055), .004, 8), 'dark'))
# a cable that goes nowhere, and swings
tail = np.array([(.060, TY + TD, TZ - .075), (.064, TY + TD + .050, TZ - .076), (.072, TY + TD + .094, TZ - .110), (.078, TY + TD + .106, TZ - .200), (.074, TY + TD + .108, TZ - .300)]); t = np.linspace(0, 4, 200); C = np.stack([np.interp(t, range(5), tail[:, k]) for k in range(3)], 1)
for _ in range(160): C[1:-1] = (C[:-2] + 2 * C[1:-1] + C[2:]) / 4
cable = [dress(tube('cable', C, .0040, 8), 'cloth'), dress(rbox('plug', (C[-1][0], C[-1][1], C[-1][2] - .014), (.015, .009, .016), .006, 8), 'dark')] + [dress(tube('prong', [(C[-1][0] + g * .006, C[-1][1], C[-1][2] - .030), (C[-1][0] + g * .006, C[-1][1], C[-1][2] - .046)], .0019, 6, 1.6), 'brass') for g in (1, -1)]
say('terminal')
# ---- a label in the seam, a mended corner
lx, ly, lz = co(body)[:, 0].max(), -yy, .235; L = np.array([[(H[0] + .012 + .046 * s_ + .001 * math.sin(s_ * 5), ly - .004 - .007 * s_ ** 2 + .0008 * math.sin(q * 90), lz + q - .010 * s_) for q in np.linspace(-.017, .017, 9)] for s_ in np.linspace(0, 1, 12)]); label = dress(mod(grid('label', L), 'SOLIDIFY', thickness=.0008, offset=0), 'cotton')
lt = [text('lt', s, sz, (H[0] + .037, 0, lz + z - .0045), depth=.0002) for s, sz, z in (('claude', .0098, .0085), ('term', .0098, -.0015), ('100% wool', .0046, -.0105))]
for o in lt: c = co(o); s_ = (c[:, 0] - H[0] - .012) / .046; o.data.vertices.foreach_set('co', np.c_[c[:, 0], ly - .004 - .007 * s_ ** 2 - .0009 - c[:, 1] * 0 - (c[:, 1] < 0) * .0002, c[:, 2] - .006 * (s_ - .5)].astype(f32).ravel()); o.data.update(); dress(o, 'ink')
pt = dress(flat('patch', body, -.078, .205, .047, .037, 7., .0065, .0022, 64), 'patch'); T = tree(body); st = []
for i, (ex, ez, nx, nz) in enumerate([(s * (j - 2.5) / 2.9, s2, 0, s2) for s2 in (-1, 1) for j in range(6) for s in (1,)] + [(s2, (j - 1.5) / 2.0, s2, 0) for s2 in (-1, 1) for j in range(4)]):
    jx, jz = .0016 * math.sin(i * 7.1), .0016 * math.sin(i * 4.3 + 1); P = []
    for k, d in ((-.0072, .0088), (-.0025, .0106), (.0030, .0102), (.0074, .0070)): x, z = -.078 + ex * .047 + nx * k + (jx if nz else 0) * (1 if k > 0 else -1), .205 + ez * .037 + nz * k + (jz if nx else 0) * (1 if k > 0 else -1); P.append((x, T.ray_cast(Vector((x, -3, z)), Vector((0, 1, 0)))[0].y - d, z))
    st.append(dress(tube('st', P, .0015, 6), 'thread'))
eyes = [flat('eyeL', body, .098, .452, .0205, .0335, 3.2, .0062, .0022), flat('eyeR', body, -.098, .452, .0205, .0335, 3.2, .0062, .0022)]; mouth = flat('mouth', body, 0, .388, .0200, .0125, 2.2, .0068, .0016)
# ---------------------------------------------------------------- the little ones
h, hz = (.066, .050, .052), .076; sb = rbox('sbody', (0, 0, hz), h, .029, 13, puff=.0055, seam=.0022, wob=.0010, seed=6, sag=.05, tile=.155); sarm = [rbox(f'sarm{s}', (g * .0745, -.004, .074), (.0155, .0155, .0145), .0105, 5, puff=.001, tile=.155) for s, g in (('L', 1), ('R', -1))]
SLEG = {s: (gx * .041, gy * .026) for s, gx, gy in (('FL', 1, -1), ('FR', -1, -1), ('BL', 1, 1), ('BR', -1, 1))}; sleg = [rbox('sleg' + s, (x, y, .019), (.0145, .0145, .019), .0095, 5, tile=.155) for s, (x, y) in SLEG.items()]
sy_ = h[1] - .029 * .42; spipe = [dress(o, 'cord') for y in (-sy_, sy_) for o in cord('sp', ringpath(sb, y=y, off=.0012, n=90), .0021, 34, 5)]
seyes = [flat(k, sb, g * .0255, .0905, .0072, .0112, 3.0, .0021, .0008, 24) for k, g in (('eyeL', 1), ('eyeR', -1))]; smouth = flat('mouth', sb, 0, .0725, .0072, .0050, 2.2, .0024, .0006, 20); ST = co(sb)[:, 2].max()
# ---- what they found to put on: made at the origin, put on the top bone in the game
hats = {}
def hat(k, *L): hats[k] = join('HAT_' + k, list(L)); return hats[k]
prof = [(0, .0385), (.010, .0382), (.0155, .0362), (.0180, .0320), (.0222, .0040), (.0236, .0030), (.0240, .0012), (.0234, -.0004), (.0218, -.0002), (.0200, .0030), (.0165, .0300)]; o = lathe('thimble', prof, 40); hat('thimble', dress(o, 'dimple'))
def knit(P, seg=60, rib=30, d=.0011): o = lathe('knit', P, seg); c = co(o); a = np.arctan2(c[:, 1], c[:, 0]); r = np.hypot(c[:, 0], c[:, 1]); k = 1 + d / np.maximum(r, .004) * np.sin(a * rib); o.data.vertices.foreach_set('co', np.c_[c[:, 0] * k * 1.12, c[:, 1] * k * .94, c[:, 2]].astype(f32).ravel()); o.data.update(); return o
z_ = np.linspace(0, 1, 26); hb = [(.0385 * math.cos(x * 1.5) ** .72 + .0006 * math.sin(x * 70), .004 + .040 * math.sin(x * 1.5)) for x in z_]; brim = [(.036, -.004), (.0415, -.0045), (.0440, -.001), (.0440, .005), (.0415, .0085), (.037, .0085)]
pom = make('pom', *(lambda s: (np.array([v.co for v in s.data.vertices]), [tuple(p.vertices) for p in s.data.polygons]))(rbox('t', (0, 0, 0), (.0125,) * 3, .0124, 8))); c = co(pom); c *= (1 + .16 * lump(c, 160, 3) + .10 * lump(c, 420, 4))[:, None]; pom.data.vertices.foreach_set('co', (c + np.array([0, 0, .052])).astype(f32).ravel()); hat('bobble', dress(knit(hb), 'red'), dress(knit(brim, d=.0018), 'white'), dress(pom, 'white')); bpy.data.objects.remove(bpy.data.objects['t'])
o = lathe('acorn', [(0, .030), (.0030, .0300), (.0034, .0225), (.0100, .0205), (.0220, .0160), (.0310, .0080), (.0345, .0010), (.0335, -.0030), (.0300, -.0025), (.0270, .0030), (.0120, .0120), (0, .0135)], 48); hat('acorn', dress(o, 'acorn'))
# paper boat, folded out of the morning news
bw, bd, bh = .046, .030, .040; v = [(-bw, 0, .012), (bw, 0, .012), (0, -.0015, bh), (0, .0015, bh), (0, -bd, 0), (0, bd, 0), (-bw * .80, -bd * .45, 0), (bw * .80, -bd * .45, 0), (-bw * .80, bd * .45, 0), (bw * .80, bd * .45, 0), (-bw * .30, -bd * .80, .016), (bw * .30, -bd * .80, .016), (-bw * .30, bd * .80, .016), (bw * .30, bd * .80, .016), (0, -bd * .80, .0165), (0, bd * .80, .0165)]
o = make('boat', v, [(0, 6, 10), (6, 4, 14, 10), (4, 7, 11, 14), (7, 1, 11), (0, 10, 2), (10, 14, 2), (14, 11, 2), (11, 1, 2), (0, 12, 8), (8, 12, 15, 5), (5, 15, 13, 9), (9, 13, 1), (0, 3, 12), (12, 3, 15), (15, 3, 13), (13, 3, 1)], False); mod(o, 'SOLIDIFY', thickness=.0012); hat('boat', dress(o, 'news'))
tp = [(0, .058), (.020, .0575), (.031, .052), (.0345, .043), (.031, .034), (.0265, .029), (.0265, .010), (.0285, .004), (.0285, 0), (.0255, -.001)]; o = lathe('toque', tp, 72); c = co(o); a = np.arctan2(c[:, 1], c[:, 0]); r = np.hypot(c[:, 0], c[:, 1]); k = 1 + .085 * S_(c[:, 2], .026, .046) * np.sin(a * 9 + 1.2 * np.sin(a * 2)) ; o.data.vertices.foreach_set('co', np.c_[c[:, 0] * k + .004 * S_(c[:, 2], .03, .06), c[:, 1] * k, c[:, 2] + .003 * np.sin(a * 4 + 1) * S_(c[:, 2], .03, .05)].astype(f32).ravel()); o.data.update(); hat('toque', dress(o, 'cotton'))
# a scarf goes round the middle of him, under the eyes
P = ringpath(sb, z=.0560, off=.0045, n=90); o = [tube('sc', P + np.array([0, 0, z]) + .0006 * np.sin(np.arange(91) * 1.1 + z * 900)[:, None], .0052, 9, cap=False) for z in (-.0036, .0040)]; e = np.array([.030, P[np.argmin(np.abs(P[:, 0] - .030) + (P[:, 1] > 0)), 1] - .005, .054]); o += [tube('sd', [e + (dx * t_, -.004 * math.sin(t_ * 3), -.036 * t_ * ln) for t_ in np.linspace(0, 1, 12)], np.r_[.0045, np.full(10, .0062), .005], 9, .45) for dx, ln in ((.010, 1.), (-.007, .78))] + [rbox('kn', e, (.0085, .0055, .0080), .005, 5)]; o = [dress(x, 'blue') for x in o]; hat('scarf', *o); c = co(hats['scarf']); hats['scarf'].data.vertices.foreach_set('co', (c - np.array([0, 0, ST])).astype(f32).ravel())
# a pencil, held on with a rubber band
o = tube('wood', [(-.052, 0, .0052), (-.050, 0, .0052), (.040, 0, .0052), (.0405, 0, .0052)], .0052, 6); o2 = tube('tip', [(.0400, 0, .0052), (.0540, 0, .0052)], [.0051, .0012], 6); o3 = tube('lead', [(.0530, 0, .0052), (.0575, 0, .0052)], [.0014, .0003], 6); o4 = tube('rub', [(-.052, 0, .0052), (-.060, 0, .0052)], .0049, 12); [o_.data.polygons.foreach_set('use_smooth', [False] * len(o_.data.polygons)) for o_ in (o, o2)]
hat('pencil', dress(o, 'yellow'), dress(o2, 'raw'), dress(o3, 'ink'), dress(o4, 'pink')); say('hats', list(hats))
# ---------------------------------------------------------------- paint
def tint(n, g, a, b, lo=.25, hi=.75): return n.mix(n.ramp(g, lo, hi), a, b)
def setup(m):
    k = m.name[2:].split('.')[0]; n = M(m, ao=.016, seed=hash(k) % 7 if 0 else len(k)); ph = lambda t, s: n.add('RGBToBW', i={0: n.img(f'{PH}/{t}/diff.jpg', s, False)}).outputs[0]
    if k == 'cream': c = n.mix(n.ramp(n.big_, .3, .75), (.600, .470, .285), (.700, .585, .395)); c = n.mix(n.mul(n.ramp(n.mid, .50, .74), .35), c, (.45, .32, .17)); c = n.mix(n.mul(n.edge, .55), c, (.80, .71, .54)); c = n.mix(n.mul(n.dirt, .72), c, (.13, .080, .040)); return c, n.f(n.ramp(n.mid, .3, .7), .46, .64), 0., n.bump(n.fine, .0003, .25)
    if k in ('bezel', 'dark'): c = n.mix(n.ramp(n.mid, .3, .7), (.040, .026, .019), (.075, .052, .038)); c = n.mix(n.mul(n.edge, .5), c, (.17, .12, .085)); return c, n.f(n.mid, .55, .75), 0., n.bump(n.fine, .0003, .3)
    if k == 'walnut': g = ph('dark_wood', 3.4); c = tint(n, g, (.085, .036, .014), (.330, .165, .072), .06, .40); c = n.mix(n.mul(n.edge, .55), c, (.48, .29, .15)); c = n.mix(n.mul(n.dirt, .6), c, (.030, .014, .006)); return c, n.f(g, .62, .44), 0., n.bump(g, .0006, .5)
    if k == 'leather': return leather(n, (.120, .048, .020), (.235, .104, .045), (.42, .24, .12), .7)
    if k == 'brass': return metal(n, (.42, .245, .080), (.72, .50, .21), (.16, .085, .030), (.95, .76, .44))
    if k == 'dimple': v = n.add('TexVoronoi', i={'Vector': n.co, 'Scale': 330., 'Randomness': .25}).outputs[0]; c, r, me, _ = metal(n, (.50, .47, .42), (.74, .71, .65), (.17, .14, .11), (.92, .90, .84)); return n.mix(n.ramp(v, .32, .10), c, (.20, .17, .14)), r, me, n.bump(n.ramp(v, .34, .08), -.0012, .8)
    if k == 'paper': c = n.mix(n.ramp(n.big_, .3, .7), (.72, .63, .46), (.80, .73, .57)); return n.mix(n.mul(n.dirt, .45), c, (.35, .26, .15)), .93, 0., n.bump(n.fine, .0002, .2)
    if k == 'news':
        w = n.add('TexWave', bands_direction='Z', i={'Vector': n.co, 'Scale': 95., 'Distortion': 0.}).outputs[1]; t = n.ramp(n.add('TexNoise', i={'Vector': n.add('Mapping', i={0: n.co, 3: (420., 420., 60.)}).outputs[0], 'Scale': 1.}).outputs[0], .46, .56); g = n.mul(n.mul(n.ramp(w, .5, .7), t), .78); c = n.mix(n.ramp(n.big_, .3, .7), (.62, .54, .41), (.70, .63, .50)); return n.mix(n.mul(n.dirt, .5), n.mix(g, c, (.09, .08, .075)), (.30, .23, .15)), .94, 0., n.bump(n.mid, .0004, .3)
    if k == 'cotton': c = n.mix(n.ramp(n.big_, .3, .7), (.70, .64, .54), (.80, .75, .66)); return n.mix(n.mul(n.dirt, .6), c, (.36, .28, .20)), .95, 0., n.bump(n.fine, .0004, .5)
    if k == 'ink': return (.030, .022, .020), .85, 0., None
    if k == 'lamp': return (.42, .030, .015), .30, 0., None
    if k == 'acorn': v = n.add('TexVoronoi', i={'Vector': n.co, 'Scale': 250.}).outputs[0]; c = n.mix(n.ramp(v, .05, .55), (.33, .20, .095), (.090, .046, .020)); return n.mix(n.mul(n.edge, .3), c, (.44, .30, .16)), .86, 0., n.bump(n.ramp(v, .6, .05), .0016, .9)
    if k in ('yellow', 'pink', 'raw'): a, b = dict(yellow=((.62, .30, .030), (.74, .40, .055)), pink=((.55, .22, .19), (.64, .30, .26)), raw=((.58, .38, .20), (.70, .50, .29)))[k]; c = n.mix(n.ramp(n.mid, .3, .7), a, b); return n.mix(n.mul(n.edge, .55), c, (.70, .52, .32)), .55 if k == 'yellow' else .85, 0., None
    a, b = dict(cord=((.215, .062, .024), (.400, .135, .058)), red=((.300, .030, .022), (.500, .070, .048)), white=((.66, .60, .50), (.82, .77, .68)), blue=((.045, .098, .165), (.110, .200, .300)), patch=((.420, .230, .040), (.640, .390, .095)), thread=((.60, .52, .40), (.75, .68, .56)), cloth=((.105, .030, .020), (.210, .072, .046)))[k]
    g = ph('knitted_fleece', dict(patch=9., red=13., blue=13., white=13.).get(k, 11.)); c = n.mix(n.ramp(g, .12, .62), tuple(x * .55 for x in a), b); c = n.mix(n.mul(n.ramp(n.fine, .5, .8), .3), c, tuple(min(1, x * 1.4) for x in b)); return n.mix(n.mul(n.dirt, .7), c, tuple(x * .3 for x in a)), .95, 0., n.bump(n.sum(g, n.mul(n.fine, .4)), .0014, .8)
gear = join('GEAR', [*pipe, board, *belts, *T_, *cable, label, *lt, pt, *st]); gear2 = join('CORD', spipe); vg = lambda o: co(o)
# which bone each piece hangs on, before everything is one mesh: by where it is
allg = [gear, gear2, *hats.values()]
for i, o in enumerate(hats.values()): o.location = (1 + i * .25, 0, 0)
gear2.location = (0, 1.2, 0); sb_ = sb.copy(); S.collection.objects.link(sb_); sb_.location = (0, 1.2, 0); bpy.context.view_layer.update()
for o in S.objects: o.select_set(o in allg)
bpy.context.view_layer.objects.active = gear
for o in allg:
    for l in list(o.data.uv_layers): o.data.uv_layers.remove(l)
    o.data.uv_layers.new(name='a')
bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.uv.smart_project(angle_limit=1.15, island_margin=.0014, area_weight=.45); bpy.ops.object.mode_set(mode='OBJECT'); say('unwrapped', sum(len(o.data.polygons) for o in allg))
if 'nobake' not in A: S.render.bake.margin = 3; bake(allg, 'CLAUDE', 1024 if QUICK else 2048, setup, WORK, samples=6 if QUICK else 14, say=say)
bpy.data.objects.remove(sb_)
for o in allg: o.location = (0, 0, 0)
# ---------------------------------------------------------------- joints and skin
lampm, wool, eyem, scr = plain('LAMP', (.8, .05, .02), .3), plain('WOOL', (.62, .24, .12), .95), plain('EYE', (.030, .013, .008), .9), plain('GLASS', (.01, .01, .01), .15)
def shade(o, zf, zl, js):                                                           # his own shadow on himself: under him, in the seams, beside arms, legs and belts
    c = co(o); g = np.ones(len(c)); 
    for p, r, d in js: g *= 1 - d * np.exp(-(np.linalg.norm((c - np.array(p)) / np.array(r), axis=1)) ** 2)
    g *= 1 - .42 * S_(c[:, 2], zf + zl, zf); a = o.data.color_attributes.new('Col', 'FLOAT_COLOR', 'POINT'); a.data.foreach_set('color', np.c_[g, g, g, np.ones(len(c))].astype(f32).ravel()); o.data.color_attributes.active_color = a; o.data.color_attributes.render_color_index = 0
def person(name, B, limbs, legs_, EY, MO, extra, arm, LG, dims, order, par, J, bend):
    N_ = {k: i for i, k in enumerate(order)}; one = lambda o, k: skin(o, np.eye(len(order))[np.full(len(o.data.vertices), N_[k])], order); mixw = lambda o: (lambda z, W: (W.__setitem__((slice(None), N_['base']), 1 - z), W.__setitem__((slice(None), N_['top']), z), skin(o, W, order)))(S_(co(o)[:, 2], *bend), np.zeros((len(o.data.vertices), len(order))))
    mixw(B); [one(o, 'arm' + 'LR'[i]) for i, o in enumerate(limbs)]; [one(o, 'leg' + s) for o, s in zip(legs_, LG)]; [one(o, k) for o, k in zip((*EY, MO), ('eyeL', 'eyeR', 'mouth'))]
    zf, zl = dims; shade(B, zf, zl, [((g * arm[0], arm[1], arm[2]), (arm[3],) * 3, .5) for g in (1, -1)]); [shade(o, 0, .001, [((g * arm[0], arm[1], arm[2]), (arm[3],) * 3, .5) for g in (1, -1)]) for o in limbs]; [shade(o, 0, .001, [((x, y, zf + zl * .25), (zl * 1.2,) * 3, .55) for x, y in LG.values()]) for o in legs_]
    for o in (B, *limbs, *legs_): o.data.materials.clear(); o.data.materials.append(wool)
    for o in (*EY, MO): o.data.materials.clear(); o.data.materials.append(eyem)
    w = join('WOOL_' + name, [B, *limbs, *legs_]); e = join('EYES_' + name, [*EY, MO]); R = rig(name, order, par, J)
    for o in (w, e, *extra): m = o.modifiers.new('a', 'ARMATURE'); m.object = R; o.parent = R
    return N_, mixw, one
par = lambda extra: {k: (None if k == 'base' or k.startswith('leg') else 'base' if k in ('top', 'tag') else 'top') for k in extra}
order = ['base', 'top', 'armL', 'armR', 'eyeL', 'eyeR', 'mouth', 'legFL', 'legFR', 'legBL', 'legBR', 'term', 'wire', 'tag']; c_ = lambda o: co(o).mean(0)
J = dict(base=(0, 0, .15), top=(0, 0, .33), armL=(.285, -.012, .345), armR=(-.285, -.012, .345), eyeL=c_(eyes[0]), eyeR=c_(eyes[1]), mouth=c_(mouth), term=(0, .004, BZ), wire=tuple(C[0]), tag=(H[0] + .006, ly, lz), **{'leg' + s: (x, y, .16) for s, (x, y) in LEG.items()}); P_ = par(order); P_['wire'] = 'term'
gz = co(gear); N_ = {k: i for i, k in enumerate(order)}; W = np.zeros((len(gz), len(order))); z = S_(gz[:, 2], .17, .42); W[:, 0] = 1 - z; W[:, 1] = z
isT = (gz[:, 2] > BZ - .0005) & (np.abs(gz[:, 1]) < .30) & (gz[:, 2] > BZ + .001); isT |= (gz[:, 2] > BZ - .002) & (np.abs(gz[:, 0]) < .235) & (np.abs(gz[:, 1]) < .134); W[isT] = 0; W[isT, N_['term']] = 1
wr = (gz[:, 1] > TY + TD + .0045) & (np.abs(gz[:, 0] - .075) < .03) & (gz[:, 2] < TZ - .06); k = np.clip((gz[:, 1] - TY - TD) / .05, 0, 1); W[wr] = 0; W[wr, N_['wire']] = k[wr]; W[wr, N_['term']] = 1 - k[wr]
tg = gz[:, 0] > H[0] + .0145; tg &= np.abs(gz[:, 2] - lz) < .04; tg &= gz[:, 1] < -yy + .004; tg &= gz[:, 1] > -yy - .02; W[tg] = 0; W[tg, N_['tag']] = 1
for g, s in ((1, 'armL'), (-1, 'armR')): m = (np.abs(gz[:, 0] - g * .300) < .008) & (np.abs(gz[:, 2] - .345) < .075) & (np.abs(gz[:, 1] + .012) < .078) & ~tg & (np.linalg.norm((gz - np.array([g * .3, -.012, .345]))[:, 1:], axis=1) > .045); W[m] = 0; W[m, N_[s]] = 1
for s, (x, y) in LEG.items(): m = (gz[:, 2] < .032) & (np.sign(gz[:, 0]) == np.sign(x)) & (np.sign(gz[:, 1]) == np.sign(y)); W[m] = 0; W[m, N_['leg' + s]] = 1
skin(gear, W, order); skin(screen, np.eye(len(order))[np.full(len(screen.data.vertices), N_['term'])], order); skin(lamp, np.eye(len(order))[np.full(len(lamp.data.vertices), N_['term'])], order)
screen.data.materials.clear(); screen.data.materials.append(scr); lamp.name = 'LAMP'; lamp.data.materials.clear(); lamp.data.materials.append(lampm)
person('Claude', body, arms, legs, eyes, mouth, [gear, screen, lamp], (.292, -.012, .345, .085), LEG, (.13, .11), order, P_, J, (.17, .42))
o2 = order[:11]; JS = dict(base=(0, 0, .030), top=(0, 0, .072), armL=(.066, -.004, .074), armR=(-.066, -.004, .074), eyeL=c_(seyes[0]), eyeR=c_(seyes[1]), mouth=c_(smouth), **{'leg' + s: (x, y, .034) for s, (x, y) in SLEG.items()}); gz = co(gear2); W = np.zeros((len(gz), 11)); z = S_(gz[:, 2], .035, .085); W[:, 0] = 1 - z; W[:, 1] = z; skin(gear2, W, o2)
person('Little', sb, sarm, sleg, seyes, smouth, [gear2], (.068, -.004, .074, .021), SLEG, (.026, .026), o2, par(o2), JS, (.035, .085))
print('TOP', round(TOPZ, 4), 'BZ', round(BZ, 4), 'ST', round(float(ST), 4), 'SCREEN', round(TZ + .02, 4), round(F_, 4), 'SHEET', PP[-1].round(4), 'TRI', {o.name: sum(len(p.vertices) - 2 for p in o.data.polygons) for o in S.objects if o.type == 'MESH'})
[i.pack() for i in bpy.data.images if i.name.startswith('CLAUDE_')]; bpy.ops.wm.save_as_mainfile(filepath=f'{WORK}/claude.blend'); bpy.ops.export_scene.gltf(filepath=f'{ROOT}/public/assets/models/claude.glb', export_format='GLB', export_animations=False, export_image_format='WEBP', export_image_quality=88, export_yup=True, export_skins=True, export_def_bones=False, export_rest_position_armature=True, export_vertex_color='ACTIVE', export_active_vertex_color_when_no_material=True); print('WROTE')
