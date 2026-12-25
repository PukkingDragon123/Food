"""Honeycomb bee cake kit -> public/assets/models/honey.glb

  Prop_HoneyJar     Sketchfab "Honey Jar" (karam1992mohamed, CC BY): a hexagonal glass jar of honey, its gold lid split
                    off as its own part (HoneyJar_Lid) so it can come off. Origin at the base centre.
  Prop_HoneyDipper  Sketchfab "Honey Dipper" (ligretix, CC BY), scaled to a real 15 cm dipper. Origin at the grip end.
  Prop_HexMold      modelled here: a seven-cell silicone honeycomb mold, soft walls and rounded rims, the cavities a
                    real 35 mm across the flats. Cell centres are tagged (cells, mold-local metres, three.js axes).

run: blender -b --factory-startup --python tools/blender/build_honey.py
"""
import bpy, bmesh, math, os, sys, json
from mathutils import Vector, Matrix
sys.path.insert(0, os.path.dirname(__file__))
from blib import ROOT, export_glb, mat

bpy.ops.wm.read_factory_settings(use_empty=True)
sc = bpy.context.scene
export = []


def imported(path):
    before = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=path)
    new = [o for o in bpy.data.objects if o not in before]
    for o in new:
        if o.type == 'MESH' and o.parent:
            mw = o.matrix_world.copy(); o.parent = None; o.matrix_world = mw
    meshes = [o for o in new if o.type == 'MESH' and len(o.data.polygons)]
    for o in [o for o in new if o not in meshes]:
        bpy.data.objects.remove(o, do_unlink=True)
    for o in meshes:
        bpy.context.view_layer.objects.active = o; o.select_set(True)
        bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
        o.select_set(False)
    return meshes


def join(objs, name):
    bpy.ops.object.select_all(action='DESELECT')
    for o in objs: o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]
    if len(objs) > 1: bpy.ops.object.join()
    o = bpy.context.view_layer.objects.active
    o.name = o.data.name = name
    return o


def bounds(objs):
    P = [o.matrix_world @ v.co for o in objs for v in o.data.vertices]
    return Vector([min(p[i] for p in P) for i in range(3)]), Vector([max(p[i] for p in P) for i in range(3)])


def root(name, at, **tags):
    r = bpy.data.objects.new('Prop_' + name, None); sc.collection.objects.link(r)
    r.location = at
    for k, v in tags.items(): r[k] = v
    return r


def decimate(o, ratio):
    bpy.context.view_layer.objects.active = o
    m = o.modifiers.new('dec', 'DECIMATE'); m.ratio = ratio; m.use_collapse_triangulate = True
    bpy.ops.object.modifier_apply(modifier='dec')


def place(objs, height, at_origin=True):
    """uniform scale so the group is `height` tall, base centre at the origin"""
    mn, mx = bounds(objs)
    S = height / (mx.z - mn.z)
    for o in objs:
        o.data.transform(Matrix.Translation(-Vector(((mn.x + mx.x) / 2, (mn.y + mx.y) / 2, mn.z))))
        o.data.transform(Matrix.Scale(S, 4))
    return S


# ------------------------------------------------------------------ honey jar: 10 cm, hexagonal glass
parts = {o.name: o for o in imported(os.path.join(ROOT, 'assets_src/sketchfab/honey_jar/honey_jar.glb'))}
glass = join([parts['jar_Default_0'], parts['jar_BOTTLE_0']], 'HoneyJar_Glass')
honey = join([parts['jar.001_Default_0'], parts['jar.001_BOTTLE_0']], 'HoneyJar_Honey')
lid = parts['top_SEAL_0']; lid.name = lid.data.name = 'HoneyJar_Lid'
for o, r in ((glass, 0.12), (honey, 0.1), (lid, 0.25)): decimate(o, r)
place([glass, honey, lid], 0.1)
glass.data.materials.clear(); glass.data.materials.append(mat('HoneyGlass', (0.95, 0.95, 0.93), 0.04, transmission=1.0, ior=1.5))
honey.data.materials.clear(); honey.data.materials.append(mat('Honey', (0.86, 0.46, 0.05), 0.08, transmission=0.6, ior=1.49))
lid.data.materials.clear(); lid.data.materials.append(mat('JarLidGold', (0.83, 0.64, 0.3), 0.32, metal=1.0))
for o in (glass, honey, lid):
    for p in o.data.polygons: p.use_smooth = True
lmn, lmx = bounds([lid])
r_j = root('HoneyJar', (0.0, 0.0, 0.0), kind='ingredient', ingredient='honey', lidY=round(lmn.z, 4), grams=120)
for o in (glass, honey, lid): o.parent = r_j
export += [r_j, glass, honey, lid]

# ------------------------------------------------------------------ dipper: 15 cm
dp = join(imported(os.path.join(ROOT, 'assets_src/sketchfab/honey_dipper/honey_dipper.glb')), 'HoneyDipper_Mesh')
decimate(dp, 0.35)
mn, mx = bounds([dp])
# the long axis is z with the grooved head at -z: lie it down along x, head at +x, resting on its side
S = 0.15 / (mx.z - mn.z)
dp.data.transform(Matrix.Translation(-Vector(((mn.x + mx.x) / 2, (mn.y + mx.y) / 2, mn.z))))
dp.data.transform(Matrix.Scale(S, 4))
dp.data.transform(Matrix.Rotation(math.pi / 2, 4, 'Y'))           # +z -> +x... head (was -z, now near x=0)
dp.data.transform(Matrix.Rotation(math.pi, 4, 'Z'))               # head to +x
mn, mx = bounds([dp])
dp.data.transform(Matrix.Translation(Vector((-mn.x, 0, -mn.z))))
for p in dp.data.polygons: p.use_smooth = True
r_d = root('HoneyDipper', (0.25, 0.0, 0.0), kind='tool', tool='dipper', head=[0.135, 0.012, 0.0])
dp.parent = r_d
export += [r_d, dp]

# ------------------------------------------------------------------ silicone honeycomb mold, seven cells
RC = 0.021             # cavity circumradius: 36 mm across the flats, like the little honeycomb cakes in the photo
DEPTH = 0.0235         # squat, like the photo: about two thirds as tall as wide
WALL = 0.004           # silicone between two cavities
OUT = 0.0026           # extra rim around the outside
FLOOR = 0.003
RO = RC + WALL / math.sqrt(3)            # outer hexes meet flat to flat, so the walls are exactly WALL
PITCH = RO * math.sqrt(3)
TOP = FLOOR + DEPTH
cells = [(0.0, 0.0)] + [(PITCH * math.cos(math.radians(30 + 60 * i)), PITCH * math.sin(math.radians(30 + 60 * i))) for i in range(6)]

bm = bmesh.new()
inner = []
for cx, cy in cells:
    I = [bm.verts.new((cx + RC * math.cos(math.radians(60 * k)), cy + RC * math.sin(math.radians(60 * k)), TOP)) for k in range(6)]
    O = [bm.verts.new((cx + RO * math.cos(math.radians(60 * k)), cy + RO * math.sin(math.radians(60 * k)), TOP)) for k in range(6)]
    for k in range(6): bm.faces.new((I[k], I[(k + 1) % 6], O[(k + 1) % 6], O[k]))
    inner.append(I)
bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-6)
bm.verts.ensure_lookup_table(); bm.edges.ensure_lookup_table()
inner_set = set(v for I in inner for v in I)
# outer rim: offset the flower outline outward with mitred corners, then drop it to the table and close the bottom
outer_edges = [e for e in bm.edges if e.is_boundary and not (e.verts[0] in inner_set and e.verts[1] in inner_set)]
def out_normal(e):
    a, b = e.verts[0].co, e.verts[1].co
    n = Vector((b.y - a.y, a.x - b.x, 0)).normalized()
    fc = e.link_faces[0].calc_center_median()
    return n if n.dot((a + b) / 2 - fc) > 0 else -n
vn = {}
for e in outer_edges:
    n = out_normal(e)
    for v in e.verts: vn.setdefault(v, []).append(n)
ret = bmesh.ops.extrude_edge_only(bm, edges=outer_edges)
newv = [g for g in ret['geom'] if isinstance(g, bmesh.types.BMVert)]
for v in newv:
    src = [e.other_vert(v) for e in v.link_edges if e.other_vert(v) in vn][0]
    n1, n2 = vn[src]; n = (n1 + n2).normalized()
    v.co = src.co + n * (OUT / max(0.5, n.dot(n1)))
rim = [g for g in ret['geom'] if isinstance(g, bmesh.types.BMEdge) and all(v in newv for v in g.verts)]
ret = bmesh.ops.extrude_edge_only(bm, edges=rim)
low = [g for g in ret['geom'] if isinstance(g, bmesh.types.BMVert)]
for v in low: v.co.z = 0.0
loop_edges = [g for g in ret['geom'] if isinstance(g, bmesh.types.BMEdge) and all(v in low for v in g.verts)]
bmesh.ops.edgeloop_fill(bm, edges=loop_edges)
# cavities: walls down to the floor, then the floor
for I in inner:
    es = [bm.edges.get((I[k], I[(k + 1) % 6])) for k in range(6)]
    ret = bmesh.ops.extrude_edge_only(bm, edges=es)
    fv = [g for g in ret['geom'] if isinstance(g, bmesh.types.BMVert)]
    for v in fv: v.co.z = FLOOR
    fe = [g for g in ret['geom'] if isinstance(g, bmesh.types.BMEdge) and all(v in fv for v in g.verts)]
    bmesh.ops.edgeloop_fill(bm, edges=fe)
bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
bmesh.ops.triangulate(bm, faces=[f for f in bm.faces if len(f.verts) > 6], ngon_method='BEAUTY')
me = bpy.data.meshes.new('HexMold_Mesh'); bm.to_mesh(me); bm.free()
mold = bpy.data.objects.new('HexMold_Mesh', me); sc.collection.objects.link(mold)
me.materials.append(mat('Silicone', (0.58, 0.27, 0.08), 0.5, sheen=0.2))
bpy.context.view_layer.objects.active = mold
bv = mold.modifiers.new('bv', 'BEVEL'); bv.width = 0.0014; bv.segments = 4; bv.limit_method = 'ANGLE'
bv.angle_limit = math.radians(25); bv.use_clamp_overlap = True; bv.harden_normals = False
bpy.ops.object.modifier_apply(modifier='bv')
for p in mold.data.polygons: p.use_smooth = True
wn = mold.modifiers.new('wn', 'WEIGHTED_NORMAL'); wn.keep_sharp = False; wn.weight = 60
bpy.ops.object.modifier_apply(modifier='wn')
import bmesh as _b; _m = _b.new(); _m.from_mesh(mold.data); print("HEXMOLD faces", len(mold.data.polygons), "nonmanifold", sum(1 for e in _m.edges if not e.is_manifold)); _m.free()
# three.js axes for the game: blender (x, y, z) -> (x, z, -y)
r_m = root('HexMold', (0.45, 0.0, 0.0), kind='tool', tool='mold',
           cells=json.dumps([[round(cx, 5), round(FLOOR, 5), round(-cy, 5)] for cx, cy in cells]), rc=RC, depth=DEPTH, floor=FLOOR)
mold.parent = r_m
export += [r_m, mold]

# ------------------------------------------------------------------ the honeycomb relief on each cavity floor
RS = 0.0052            # small hex circumradius of the relief pattern
RIDGE_H, RIDGE_W = 0.0009, 0.0011
def hex_edge_dist(x, y, rs):
    """distance to the nearest edge of a flat-top hex lattice (vertices on the x axis), positive inside a cell"""
    q = (2 / 3 * x) / rs; r = (-1 / 3 * x + math.sqrt(3) / 3 * y) / rs
    cx_, cz_, cy_ = q, r, -q - r
    rx, rz, ry = round(cx_), round(cz_), round(cy_)
    dx, dz, dy = abs(rx - cx_), abs(rz - cz_), abs(ry - cy_)
    if dx > dz and dx > dy: rx = -ry - rz
    elif dz > dy: rz = -rx - ry
    px = x - rs * 1.5 * rx; py = y - rs * math.sqrt(3) * (rz + rx / 2)
    ap = rs * math.sqrt(3) / 2
    # flats perpendicular to y, 30 and 150 degrees off it
    d = max(abs(py), abs(px * math.sqrt(3) / 2 + py * 0.5), abs(-px * math.sqrt(3) / 2 + py * 0.5))
    return ap - d
relief = []
AP = RC * math.sqrt(3) / 2
STEP = 0.00042
for ci, (cx, cy) in enumerate(cells):
    bm = bmesh.new()
    n = int((AP * 2) / STEP) + 1
    grid = {}
    for j in range(n):
        for i in range(n):
            x = -AP + i * STEP; y = -AP + j * STEP
            lim = AP - 0.0016                           # stay clear of the rounded wall foot
            hx = max(abs(y), abs(x * math.sqrt(3) / 2 + y * 0.5), abs(-x * math.sqrt(3) / 2 + y * 0.5))
            if hx > lim: continue
            e = hex_edge_dist(x, y, RS)
            fade = min(1.0, (lim - hx) / 0.0012)
            hgt = RIDGE_H * (1 - min(1.0, max(0.0, (e - RIDGE_W * 0.35) / (RIDGE_W * 0.65)))) ** 2 * fade
            grid[(i, j)] = bm.verts.new((cx + x, cy + y, FLOOR - 0.00012 + hgt))
    for (i, j), v in grid.items():
        q = [grid.get((i, j)), grid.get((i + 1, j)), grid.get((i + 1, j + 1)), grid.get((i, j + 1))]
        if all(q): bm.faces.new(q)
    bmesh.ops.dissolve_limit(bm, angle_limit=math.radians(0.6), verts=bm.verts, edges=bm.edges)
    bmesh.ops.triangulate(bm, faces=bm.faces)
    me = bpy.data.meshes.new('HexMold_Relief%d' % ci); bm.to_mesh(me); bm.free()
    o = bpy.data.objects.new(me.name, me); sc.collection.objects.link(o)
    for p in me.polygons: p.use_smooth = True
    relief.append(o)
rel = join(relief, 'HexMold_Relief')
decimate(rel, 0.2)
rel.data.materials.clear(); rel.data.materials.append(mold.data.materials[0])
rel.parent = r_m
export += [rel]
print('RELIEF faces', len(rel.data.polygons))

# ------------------------------------------------------------------ white square porcelain plate (the photo's)
HALF, RCORN = 0.1, 0.034
PROF = [(0.034, 0.0072), (0.024, 0.0075), (0.016, 0.0083), (0.010, 0.0094), (0.0058, 0.0102), (0.0030, 0.0106),
        (0.0012, 0.0103), (0.0002, 0.0095), (0.0, 0.0084), (0.0004, 0.0068), (0.0016, 0.0054), (0.0050, 0.0046),
        (0.0120, 0.0042), (0.0190, 0.0040), (0.0208, 0.0026), (0.0218, 0.0008), (0.0232, 0.0), (0.0258, 0.0),
        (0.0272, 0.0008), (0.0282, 0.0024), (0.0300, 0.0029), (0.034, 0.0029)]
NS = 56                              # samples along each straight side; corners get their own
def rrect_loop(u):
    """the outline inset by u: straight runs and quarter arcs, the same sample count for every u"""
    pts = []
    rc = max(0.0015, RCORN - u); a = HALF - u
    for corner in range(4):
        ang0 = corner * math.pi / 2
        ccx = (a - rc) * (1 if corner in (0, 3) else -1); ccy = (a - rc) * (1 if corner in (0, 1) else -1)
        for k in range(14):                                     # arc
            t = ang0 + (k / 14) * (math.pi / 2)
            pts.append((ccx + rc * math.cos(t), ccy + rc * math.sin(t)))
        t = ang0 + math.pi / 2                                    # straight run to the next corner
        nx_, ny_ = math.cos(t), math.sin(t)
        ncx = (a - rc) * (1 if (corner + 1) % 4 in (0, 3) else -1); ncy = (a - rc) * (1 if (corner + 1) % 4 in (0, 1) else -1)
        for k in range(NS):
            f = k / NS
            pts.append((ccx + (ncx - ccx) * f + rc * nx_, ccy + (ncy - ccy) * f + rc * ny_))
    return pts
bm = bmesh.new()
loops = []
for u, z in PROF:
    loops.append([bm.verts.new((x, y, z)) for x, y in rrect_loop(u)])
N = len(loops[0])
for a_, b_ in zip(loops, loops[1:]):
    for k in range(N):
        f = bm.faces.new((a_[k], a_[(k + 1) % N], b_[(k + 1) % N], b_[k]))
top = bm.faces.new(loops[0]); bot = bm.faces.new(loops[-1][::-1])
bmesh.ops.triangulate(bm, faces=[top, bot], ngon_method='BEAUTY')
bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
# thrown by hand, not pressed: the rim breathes a little up and down, the well a hair off flat
for v in bm.verts:
    x, y, z = v.co
    if z > 0.006: v.co.z += 0.00035 * math.sin(math.atan2(y, x) * 3 + 0.7) * min(1, math.hypot(x, y) / HALF)
me = bpy.data.meshes.new('SquarePlate_Body'); bm.to_mesh(me); bm.free()
plate = bpy.data.objects.new('SquarePlate_Body', me); sc.collection.objects.link(plate)
for p in me.polygons: p.use_smooth = True
me.materials.append(mat('Porcelain', (0.9, 0.9, 0.88), 0.08, coat=0.6))
r_p = root('SquarePlate', (0.0, 0.3, 0.0), kind='plate', food_surface=0.0074, radius=0.068)
plate.parent = r_p
export += [r_p, plate]
print('PLATE faces', len(me.polygons))

# ------------------------------------------------------------------ white chocolate bee: body, piped stripes, almond wings
BL = 0.0168
def bee_r(t):
    """body radius along its length: a round head, the widest at the middle, a soft point of a tail"""
    head = math.sqrt(max(0.0, 1 - ((0.18 - t) / 0.18) ** 2)) if t < 0.18 else 1.0
    body = 0.0046 * (1 - ((t - 0.46) / 0.62) ** 2) ** 0.9
    tail = 1 - max(0.0, (t - 0.72) / 0.28) ** 1.6
    return max(0.0, body * head * tail) + (0.00025 if 0 < t < 1 else 0)
bm = bmesh.new()
NT, NA = 40, 28
ring = []
for i in range(NT + 1):
    t = i / NT; r = bee_r(t)
    row = []
    for j in range(NA):
        a = j / NA * math.pi * 2
        y, z = math.cos(a) * r, math.sin(a) * r
        if z < 0: z *= 0.72                                    # it sat on the tray while it set: a flat belly
        row.append(bm.verts.new((t * BL - BL * 0.5, y, z)))
    ring.append(row)
for i in range(NT):
    for j in range(NA):
        bm.faces.new((ring[i][j], ring[i][(j + 1) % NA], ring[i + 1][(j + 1) % NA], ring[i + 1][j]))
bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-6)
bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
for v in bm.verts:                                              # moulded by hand: never quite symmetrical
    x, y, z = v.co
    v.co += v.normal * (0.00012 * math.sin(x * 900 + y * 400) + 0.00008 * math.cos(z * 1300 - x * 300))
me = bpy.data.meshes.new('Bee_Body'); bm.to_mesh(me); bm.free()
body = bpy.data.objects.new('Bee_Body', me); sc.collection.objects.link(body)
sub = body.modifiers.new('sub', 'SUBSURF'); sub.levels = 1
bpy.context.view_layer.objects.active = body; bpy.ops.object.modifier_apply(modifier='sub')
for p in me.polygons: p.use_smooth = True
me.materials.append(mat('BeeChocolate', (0.93, 0.8, 0.42), 0.42))
def surf_pt(t, a, lift):
    r = bee_r(t) + lift
    y, z = math.cos(a) * r, math.sin(a) * r
    if z < 0: z *= 0.72
    return Vector((t * BL - BL * 0.5, y, z))
def tube(name, pts, r0):
    cu = bpy.data.curves.new(name, 'CURVE'); cu.dimensions = '3D'
    sp = cu.splines.new('POLY'); sp.points.add(len(pts) - 1)
    for k, p in enumerate(pts):
        sp.points[k].co = (*p, 1); sp.points[k].radius = 0.55 + 0.45 * math.sin(math.pi * k / (len(pts) - 1)) ** 0.5
    cu.bevel_depth = r0; cu.bevel_resolution = 3; cu.use_fill_caps = True
    o = bpy.data.objects.new(name, cu); sc.collection.objects.link(o)
    bpy.context.view_layer.objects.active = o; o.select_set(True)
    bpy.ops.object.convert(target='MESH'); o.select_set(False)
    return o
stripes = []
for si, t in enumerate((0.43, 0.6, 0.76)):
    pts = []
    for k in range(25):
        a = math.radians(-115 + 230 * k / 24)                 # over the back, side to side
        tt = t + 0.012 * math.sin(k * 0.7 + si) + 0.004 * (k / 24 - 0.5)
        pts.append(surf_pt(tt, a + math.pi / 2, 0.00018))
    stripes.append(tube('Bee_Stripe%d' % si, pts, 0.00052))
for sgn in (-1, 1):                                           # eyes: two dots of chocolate on the head
    pts = [surf_pt(0.085 + 0.004 * k, math.pi / 2 + sgn * 0.95, 0.0001) for k in range(3)]
    stripes.append(tube('Bee_Eye', pts, 0.00058))
deco = join(stripes, 'Bee_Stripes')
deco.data.materials.clear(); deco.data.materials.append(mat('BeeDarkChoc', (0.03, 0.02, 0.015), 0.3))
for p in deco.data.polygons: p.use_smooth = True
# almond slices for wings: a flattened teardrop with its brown skin round the edge (vertex colour 'Skin')
def almond(name):
    bm = bmesh.new()
    out = []
    for k in range(36):
        a = k / 36 * math.pi * 2
        x = math.cos(a) * 0.0042; y = math.sin(a) * 0.0026 * (1 - 0.32 * math.cos(a))
        out.append((x + 0.0042, y))
    top = [bm.verts.new((x, y, 0.0003)) for x, y in out]; bot = [bm.verts.new((x, y, -0.0003)) for x, y in out]
    ft = bm.faces.new(top); fb = bm.faces.new(bot[::-1])
    for k in range(36): bm.faces.new((bot[k], bot[(k + 1) % 36], top[(k + 1) % 36], top[k]))
    bmesh.ops.inset_region(bm, faces=[ft, fb], thickness=0.0005, depth=0.00008)
    bmesh.ops.triangulate(bm, faces=[f for f in bm.faces if len(f.verts) > 4])
    me = bpy.data.meshes.new(name); bm.to_mesh(me); bm.free()
    o = bpy.data.objects.new(name, me); sc.collection.objects.link(o)
    ca = me.color_attributes.new('Skin', 'FLOAT_COLOR', 'POINT')
    for v in me.vertices:
        x, y = v.co.x - 0.0042, v.co.y
        e = math.hypot(x / 0.0042, y / 0.0026)
        s_ = min(1.0, max(0.0, (e - 0.8) / 0.2))
        ca.data[v.index].color = (s_, s_, s_, 1)
    sub = o.modifiers.new('sub', 'SUBSURF'); sub.levels = 1
    bpy.context.view_layer.objects.active = o; bpy.ops.object.modifier_apply(modifier='sub')
    for p in me.polygons: p.use_smooth = True
    me.materials.append(mat('AlmondSlice', (0.9, 0.82, 0.62), 0.55))
    return o
wings = []
for sgn in (-1, 1):
    w = almond('Bee_Wing')
    # pushed into the back: standing up, leaning toward the tail, the pair splayed into a V
    w.data.transform(Matrix.Rotation(math.radians(90), 4, 'X'))
    w.data.transform(Matrix.Rotation(math.radians(-58), 4, 'Y'))
    w.data.transform(Matrix.Rotation(math.radians(-sgn * 30), 4, 'X'))
    w.data.transform(Matrix.Rotation(math.radians(sgn * 8), 4, 'Z'))
    w.data.transform(Matrix.Translation(Vector((-0.0008, sgn * 0.0007, bee_r(0.42) * 0.86))))
    wings.append(w)
wing = join(wings, 'Bee_Wings')
# the bee looks along +x in blender (three.js +x); stand it on z=0
mn, mx = bounds([body])
for o in (body, deco, wing): o.data.transform(Matrix.Translation(Vector((0, 0, -mn.z + 0.0002))))
r_b = root('Bee', (0.0, -0.25, 0.0), kind='decoration', length=BL)
for o in (body, deco, wing): o.parent = r_b
export += [r_b, body, deco, wing]
print('BEE faces', len(body.data.polygons) + len(deco.data.polygons) + len(wing.data.polygons))

bpy.ops.wm.save_as_mainfile(filepath=os.path.join(ROOT, 'assets_src/honey.blend'))
out = os.path.join(ROOT, 'public/assets/models/honey.glb')
export_glb(out, export, export_vertex_color='ACTIVE')
print('HONEY exported', out, os.path.getsize(out))
