"""Tells the flat's own things apart, so each of them can be moved, turned, copied or put away in the studio.
flat.py joins everything into one model; `flat.py ... --verts verts.npz` writes down which point belongs to which object before it does. Here every point of the finished room is matched to its object again, and the objects are gathered into things.
python3 scripts/art/things.py <verts.npz> <room before pressing.glb> <out.glb> -> out.glb with a number for each point (_THG), shared/parts.json with what stands where, shared/flat.json with the ground each of them takes"""
import json, struct, sys, os, re, math, numpy as np, scipy.sparse as sp
from collections import Counter, defaultdict
from scipy.spatial import cKDTree
from scipy.sparse.csgraph import connected_components
A = sys.argv[1:]; HERE = os.path.dirname(os.path.abspath(__file__)); SH = os.path.join(HERE, '../../shared')
# id, name, how it stands, which objects, and what else there is to know: top = where things can stand on it, r = how it faces now, flat = you can walk over it, pin = stays where it is
W = -math.pi / 2; L = math.pi / 2; T = [
 ('kitchen', 'Kitchen counter', 'floor', r'^(Countertop|Counter_|Cab_Sink|Cab_Stove|Drawer_|Sink_|Dish|Utensil|Faucet_)', dict(top=.85, price=320)),
 ('stove', 'Gas stove', 'small', r'^Stove_', dict(price=90)), ('hood', 'Cooker hood', 'wall', r'^(Hood_|Upper_Hood|Cab_Upper)', dict(price=80)),
 ('fridge', 'Fridge', 'floor', r'^Fridge_', dict(top=1.452, price=260)), ('pantry', 'Pantry', 'floor', r'^Pantry_', dict(top=2.0, r=L, price=220)), ('rack', 'Wire rack', 'floor', r'^Rack_', dict(top=1.62, price=110)),
 ('micro', 'Microwave', 'small', r'^vintage_micro', dict(price=70)), ('oven', 'Toaster oven', 'small', r'^Oven', dict(price=60)), ('ricepot', 'Rice pot', 'small', r'^(pot_enamel|Futa|Totte)', dict(price=40)), ('toolbox', 'Toolbox', 'small', r'^Box004', dict(price=30)), ('mixer', 'Sound mixer', 'small', r'^Object_.*@tools', dict(price=70)),
 ('sponge', 'Soap and sponge', 'small', r'^(Sponge|multi_cleaner)', dict(price=8)), ('chopping', 'Chopping board', 'small', r'^wooden_cutting', dict(price=12)), ('bottles', 'Bottles', 'small', r'^Bottle', dict(price=12)), ('veg', 'Vegetable basket', 'small', r'^(wicker_basket_01$|food_lime_01\.002|food_pome|sweet_|yellow_)', dict(price=24)), ('spoons', 'Jar of spoons', 'small', r'^(ceramic_vase_02\.001|wooden_spoon\.00[2-5])', dict(price=14)),
 ('towelroll', 'Paper towels', 'wall', r'^PaperTowel', dict(price=8)), ('towelrail', 'Towel rail', 'wall', r'^Towel_', dict(price=8)), ('pans', 'Pans on a rail', 'wall', r'^(PanRail|Hook_|brass_pan|wooden_spoon$|wooden_spoon\.001)', dict(price=46)), ('wallshelf', 'Wall shelves', 'wall', r'^WallShelf_', dict(price=30)),
 ('limes', 'Bowl of limes', 'small', r'^(wooden_bowl|food_lime_01(\.001)?$)', dict(price=14)), ('vases', 'Two vases', 'small', r'^(ceramic_vase_02$|ceramic_vase_04|periwinkle_plant_03)', dict(price=28)), ('oil', 'Oil tin', 'small', r'^oil_tin', dict(price=8)),
 ('kcurtain', 'Kitchen curtain', 'hang', r'^(Curtain_Kitchen|KWin_Rod)', dict(pin=1, price=20)), ('herbs', 'Pots on the sill', 'small', r'^(planter_pot_clay(\.00[12])?$|periwinkle_plant_0[45]|flower_empod|Soil_(flower|periw))', dict(price=26)), ('chime', 'Wind chime', 'hang', r'^(Object_9@$|Furin)', dict(price=18)),
 ('lunch', 'Lunch basket', 'small', r'^wicker_basket_02', dict(price=22)), ('thermos', 'Thermos', 'small', r'^modified_thermos', dict(price=16)), ('fern', 'Fern in a basket', 'small', r'^(fern_|Soil_fern|wicker_basket_01\.001)', dict(price=36)), ('oldcrate', 'Little crate', 'small', r'^wooden_crate_01(_latch|_lid)?$', dict(price=18)),
 ('picture', 'Framed picture', 'wall', r'^hanging_picture', dict(r=L, price=40)), ('calathea', 'Calathea', 'floor', r'^(calathea_orbifolia_01_a|planter_pot_clay\.003|Soil_calathea_orbifolia_01_0\.505)', dict(price=60)), ('pstool', 'Painted stool', 'floor', r'^painted_wooden_stool', dict(top=.5, price=50)), ('calathea2', 'Young calathea', 'small', r'^(calathea_orbifolia_01_b|planter_pot_clay\.004|Soil_calathea_orbifolia_01_0\.003)', dict(price=40)),
 ('clock', 'Wall clock', 'wall', r'^wall_clock', dict(r=W, price=46)), ('mat', 'Kitchen mat', 'floor', r'^Kitchen_Mat', dict(flat=1, price=24)),
 ('desk', 'Work desk', 'floor', r'^Table_', dict(top=.72, price=140)), ('pc', 'Old computer', 'small', r'^Object_.*@build', dict(price=180)), ('dlamp', 'Desk lamp', 'small', r'^desk_lamp', dict(price=46)),
 ('lowtable', 'Low table', 'floor', r'^LowTable', dict(top=.336, price=110)), ('tea', 'Tea set', 'small', r'^tea_set', dict(price=50)), ('idea', 'Idea lamp', 'small', r'^(Sphere|Cube_|BezierCurve|Cylinder_).*@muse', dict(price=40)), ('notebook', 'Notebook', 'small', r'^Leather', dict(price=16)), ('cushion1', 'Mustard cushion', 'floor', r'^Zabuton0', dict(flat=1, price=24)), ('cushion2', 'Indigo cushion', 'floor', r'^Zabuton1', dict(flat=1, price=24)),
 ('cork', 'Pinboard', 'wall', r'^CorkBoard', dict(price=70)), ('lowshelf', 'Low shelf', 'floor', r'^(LowShelf|wooden_crate_01.*\.001)', dict(top=.42, price=120)), ('mantel', 'Mantel clock', 'small', r'^mantel_clock', dict(price=60)), ('periwinkle', 'Periwinkle', 'small', r'^(ceramic_vase_02\.002|periwinkle_plant_02)', dict(price=34)), ('books', 'Books', 'small', r'^Object_4\.001@library', dict(price=20)),
 ('catalog', 'Card catalogue', 'floor', r'^Object_5\.001@library', dict(top=.98, price=280)), ('daruma', 'Daruma', 'small', r'^Cube\.004_Material', dict(price=40)), ('trophy', 'Trophy', 'small', r'^BezierCurve\.001_Material', dict(price=60)),
 ('counter', 'Shop cabinet', 'floor', r'^painted_wooden_cabinet', dict(top=.968, r=math.pi, price=200)), ('register', 'Cash register', 'small', r'cash.register', dict(price=120)), ('luckycat', 'Lucky cat', 'small', r'^\d-', dict(price=60)), ('coinpile', 'Pile of coins', 'small', r'^defaultMaterial', dict(price=20)),
 ('camera', 'Film camera', 'floor', r'^Object_.*@create!x>2.28', dict(price=160)), ('bigcrate', 'Wooden crate', 'floor', r'^Box_MPoly', dict(top=.42, price=60)), ('projector', 'Projector', 'small', r'^#?VPL', dict(price=140)), ('clapper', 'Clapperboard', 'small', r'^Clapperb', dict(price=24)), ('megaphone', 'Megaphone', 'small', r'^Object_4\.004@create', dict(price=26)),
 ('plant', 'Big pot plant', 'floor', r'^potted_plant', dict(price=80)), ('hamster', 'Hamster house', 'floor', r'^HHome', dict(price=50)), ('lamp1', 'Paper lamp', 'hang', r'^Pendant_!x<0', dict(price=60)), ('lamp2', 'Paper lamp', 'hang', r'^Pendant_!x>0', dict(price=60)), ('curtains', 'Balcony curtains', 'hang', r'^(Curtain_Balcony|BWin_(TieBack|CurtainRail|CurtainBox))', dict(pin=1, price=40)), ('fairy', 'String of lights', 'hang', r'^(Sphere(\.\d+)?|BezierCurve(\.\d+)?|swag|wire)@$', dict(pin=1, price=40)),
]
z = np.load(A[0]); V, LB, NM = z['v'], z['l'], [str(n) for n in z['n']]; ST = [str(s) for s in z['s']]; LO = [V[LB == i].min(0) for i in range(len(NM))]; HI = [V[LB == i].max(0) for i in range(len(NM))]
def thing(i):
    for k, (_, _, _, rx, _) in enumerate(T):
        rx, _, cond = rx.partition('!'); name = NM[i] + '@' + ST[i]
        if not re.search(rx, name if '@' in rx else NM[i]): continue
        x = (LO[i][0] + HI[i][0]) / 2
        if cond and not (x > float(cond[2:]) if cond[1] == '>' else x < float(cond[2:])): continue
        return k + 1
    return 0
OF = np.array([thing(i) for i in range(len(NM))]); print('shell:', ' '.join(sorted({re.sub(r'[.\d]+$', '', NM[i]) for i in range(len(NM)) if not OF[i]}))); [print('EMPTY', T[k][0]) for k in range(len(T)) if not (OF == k + 1).any()]
b = open(A[1], 'rb').read(); n = struct.unpack('<I', b[12:16])[0]; j = json.loads(b[20:20 + n]); bi = bytearray(b[20 + n + 8:]); KD = cKDTree(V)
def acc(i):
    a = j['accessors'][i]; v = j['bufferViews'][a['bufferView']]; o = v.get('byteOffset', 0) + a.get('byteOffset', 0); t = {5126: np.float32, 5123: np.uint16, 5125: np.uint32}[a['componentType']]; k = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4}[a['type']]; return np.frombuffer(bytes(bi[o:o + a['count'] * k * t().nbytes]), t).reshape(-1, k)
PTS, TRI, WHO = [], [], []; base = 0
for m in j['meshes']:
    for p in m['primitives']:
        P = acc(p['attributes']['POSITION']); q = np.stack([P[:, 0], -P[:, 2], P[:, 1]], 1); d, i = KD.query(q, k=6, distance_upper_bound=.004); I = acc(p["indices"]).reshape(-1, 3).astype(np.int64); assert (d[:, 0] < .0015).all(), 'the room was built from something else'
        c, co = connected_components(sp.coo_matrix((np.ones(len(I) * 2), (np.r_[I[:, 0], I[:, 1]], np.r_[I[:, 1], I[:, 2]])), shape=(len(P), len(P))), False); vote = defaultdict(Counter)
        for k in range(len(P)):
            s = {int(LB[x]) for x, e in zip(i[k], d[k]) if x < len(LB) and e <= max(d[k, 0] + 2e-4, 3e-4)}
            for x in s: vote[co[k]][x] += 1 / len(s)
        w = OF[np.array([vote[k].most_common(1)[0][0] for k in co])].astype(np.float32); o = len(bi); bi += w.tobytes(); j['bufferViews'].append({'buffer': 0, 'byteOffset': o, 'byteLength': w.nbytes}); j['accessors'].append({'bufferView': len(j['bufferViews']) - 1, 'componentType': 5126, 'count': len(w), 'type': 'SCALAR', 'min': [float(w.min())], 'max': [float(w.max())]}); p['attributes']['_THG'] = len(j['accessors']) - 1
        PTS.append(q); TRI.append(I + base); WHO.append(w[I[:, 0]].astype(int)); base += len(P)
while len(bi) % 4: bi += b'\0'
j['buffers'][0]['byteLength'] = len(bi); js = json.dumps(j, separators=(',', ':')).encode(); js += b' ' * (-len(js) % 4); open(A[2], 'wb').write(struct.pack('<III', 0x46546C67, 2, 28 + len(js) + len(bi)) + struct.pack('<II', len(js), 0x4E4F534A) + js + struct.pack('<II', len(bi), 0x004E4942) + bytes(bi))
PTS, TRI, WHO = np.concatenate(PTS), np.concatenate(TRI), np.concatenate(WHO)
# ---- the ground, the tops and the walls, measured once for the bare flat and once for every thing
import bpy; from mathutils import Vector; from mathutils.bvhtree import BVHTree
X0, Z0, C, NX, NZ, WY = -3.44, -1.36, .08, 86, 40, 30; old = json.load(open(os.path.join(SH, 'flat.json'))); BZ, LX = old['back']['at'], old['left']['at']
def rays(tree, lo, hi, first):
    g, r, h, bk, lf = {}, {}, {}, {}, {}
    def hit(o, d): p, nn, *_ = tree.ray_cast(Vector(o), Vector(d)); return (p, nn) if p else (None, None)
    for jj in range(NZ):
        for ii in range(NX):
            x, z_ = X0 + (ii + .5) * C, Z0 + (jj + .5) * C
            if not first and not (lo[0] - C < x < hi[0] + C and lo[1] - C < -z_ < hi[1] + C): continue
            q = [hit((x + a * C, -(z_ + c_ * C), .52), (0, 0, -1))[0] for a in (-.38, 0, .38) for c_ in (-.38, 0, .38)]; k = jj * NX + ii
            if first: g[k] = '#' if any(p is None or not -.03 < p.z < .09 for p in q) else ':' if max(p.z for p in q) >= .03 else '.'
            else:
                s = [p.z for p in q if p is not None]
                if any(v >= .09 for v in s): g[k] = '#'
                elif any(v >= .03 for v in s): g[k] = ':'
            p, nn = hit((x, -z_, 2.25), (0, 0, -1))
            if p is not None and (not first or p.z > .1): h[k] = (1 if nn.z > .8 and p.z >= .12 else -1) * max(1, round(p.z * 100))
    for kk in range(WY):
        y = (kk + .5) * C
        for ii in range(NX):
            p = hit((X0 + (ii + .5) * C, -.45, y), (0, 1, 0))[0]
            if first: bk[kk * NX + ii] = p is not None and abs(-p.y - BZ) < .02
            elif p is not None and -p.y > BZ + .02: bk[kk * NX + ii] = False
        for jj in range(NZ):
            p = hit((-2.05, -(Z0 + (jj + .5) * C), y), (-1, 0, 0))[0]
            if first: lf[kk * NZ + jj] = p is not None and abs(p.x - LX) < .02
            elif p is not None and p.x > LX + .02: lf[kk * NZ + jj] = False
    return g, r, h, bk, lf
def tree(k): t = TRI[WHO == k]; u, inv = np.unique(t, return_inverse=True); return BVHTree.FromPolygons(PTS[u].tolist(), inv.reshape(-1, 3).tolist()), PTS[u]
runs = lambda ks: (lambda l: [v for a in l for v in a])((lambda s: [(s[a], b_ - a) for a, b_ in (lambda e: zip([0] + e, e + [len(s)]))([i for i in range(1, len(s)) if s[i] != s[i - 1] + 1])] if s else [])(sorted(ks)))
bt, _ = tree(0); g0, _, h0, bk0, lf0 = rays(bt, None, None, True); parts, land = [], {}
full, fh, fb, fl = dict(g0), dict(h0), dict(bk0), dict(lf0)
for k, (i, name, kind, _, o) in enumerate(T):
    bt, P = tree(k + 1); lo, hi = P.min(0), P.max(0); g, _, h, bk, lf = rays(bt, lo, hi, False); r = o.get('r', 0.)
    low = P[P[:, 2] < lo[2] + (.16 if kind == 'floor' and i in ('plant', 'calathea', 'camera') else .05 if i in ('calathea2', 'periwinkle', 'fern', 'herbs') else 9)]; a, c_ = low.min(0), low.max(0); w, d = c_[0] - a[0], c_[1] - a[1]
    if abs(math.sin(r)) > .5: w, d = d, w
    top = o.get('top'); parts.append({'id': i, 'name': name, 'kind': kind, 'x': round(float(a[0] + c_[0]) / 2, 3), 'y': round(max(0., float(lo[2])), 3), 'z': round(float(-(a[1] + c_[1]) / 2), 3), 'r': round(r, 4), 'w': round(float(w), 3), 'h': round(float(hi[2] - lo[2]), 3), 'd': round(float(d), 3), 'price': o['price'], **({'top': round(top - max(0., float(lo[2])), 3)} if top else {}), **{q: 1 for q in ('flat', 'pin') if q in o}, 'box': [round(float(v), 3) for v in (lo[0], lo[2], -hi[1], hi[0], hi[2], -lo[1])]})
    land[i] = {**({'g': runs([c for c, v in g.items() if v == '#'])} if '#' in g.values() else {}), **({'r': runs([c for c, v in g.items() if v == ':'])} if ':' in g.values() else {}), 'h': [[c, v] for c, v in sorted(h.items())], **({'b': runs(bk)} if bk else {}), **({'l': runs(lf)} if lf else {})}
    for c, v in g.items(): full[c] = '#' if '#' in (v, full[c]) else ':' if ':' in (v, full[c]) else '.'
    for c, v in h.items(): fh[c] = max(fh.get(c, 0), v, key=abs)
    for c in bk: fb[c] = False
    for c in lf: fl[c] = False
# a top is packed as [first cell, heights...] so the file stays small
def pack(h):
    out, last = [], -9
    for c, v in h:
        if c != last + 1: out.append([c])
        out[-1].append(v); last = c
    return out
for v in land.values(): v['h'] = pack(v['h'])
rows = lambda g, w, n_: [''.join(g[a * w + b_] if isinstance(g[a * w + b_], str) else '.' if g[a * w + b_] else '#' for b_ in range(w)) for a in range(n_)]
now = rows(full, NX, NZ); print('ground differs from the old measuring in', sum(a != b_ for p, q in zip(now, old['rows']) for a, b_ in zip(p, q)), 'cells; back', sum(a != b_ for p, q in zip(rows(fb, NX, WY), old['back']['rows']) for a, b_ in zip(p, q)), 'left', sum(a != b_ for p, q in zip(rows(fl, NZ, WY), old['left']['rows']) for a, b_ in zip(p, q)))
json.dump({'x': X0, 'z': Z0, 'c': C, 'rows': rows(g0, NX, NZ), 'high': pack(sorted((c, v) for c, v in h0.items() if v)), 'back': {'at': BZ, 'rows': rows(bk0, NX, WY)}, 'left': {'at': LX, 'rows': rows(lf0, NZ, WY)}, 'by': land}, open(A[3] if len(A) > 3 else os.path.join(SH, 'flat.json'), 'w'), separators=(',', ':')); open(os.path.join(SH, 'parts.json'), 'w').write('[\n' + ',\n'.join(json.dumps(p, separators=(',', ':')) for p in parts) + '\n]\n'); OH = [[int(v) if v else 0 for v in r_.split(' ')] for r_ in old['high']] if isinstance(old['high'][0], str) else None; OH and print('tops differ in', sum(max(0, fh.get(a * NX + b_, 0)) != OH[a][b_] and abs(max(0, fh.get(a * NX + b_, 0)) - OH[a][b_]) > 1 for a in range(NZ) for b_ in range(NX)), 'cells'); print(len(parts), 'things'); print('\n'.join(rows(g0, NX, NZ)[::3]))
