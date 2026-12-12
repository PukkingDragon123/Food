"""Seal cream puff kit -> public/assets/models/puff.glb

  Prop_Pan        Poly Haven brass_pan_01 (CC0): the choux paste is cooked in it.
  Prop_CreamJug   Sketchfab "Vintage Porcelain Milk Jug" (kuuttisiitonen, CC BY) holding fresh cream.
  Prop_Cherry     one of iJacques' Cherries (CC BY): the glace cherry on the lid.
  Prop_Cherries   three more in Poly Haven's wooden_bowl_02, waiting on the counter.
  Prop_PipingBag  modelled here: a filled plastic bag, slack and twisted above the cream, on a steel star tip.
                  Its origin is the tip of the nozzle, the bag rising along +z (three.js +y).

run: blender -b --factory-startup --python tools/blender/build_puff.py
"""
import bpy, bmesh, math, os, sys, random
from mathutils import Vector, Matrix, noise
from mathutils.bvhtree import BVHTree
sys.path.insert(0, os.path.dirname(__file__))
from blib import ROOT, export_glb, mat

bpy.ops.wm.read_factory_settings(use_empty=True)
sc = bpy.context.scene
random.seed(7)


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
    bpy.ops.object.select_all(action='DESELECT')
    for o in meshes: o.select_set(True)
    bpy.context.view_layer.objects.active = meshes[0]
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    return meshes


def join(objs, name):
    bpy.ops.object.select_all(action='DESELECT')
    for o in objs: o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]
    if len(objs) > 1: bpy.ops.object.join()
    o = bpy.context.view_layer.objects.active
    o.name = o.data.name = name
    return o


def bounds(o):
    P = [o.matrix_world @ v.co for v in o.data.vertices]
    return Vector([min(p[i] for p in P) for i in range(3)]), Vector([max(p[i] for p in P) for i in range(3)])


def settle(o, scale, at=(0, 0, 0)):
    """scale the mesh, centre its footprint on the origin, lowest point at z=0, then park the object at `at`."""
    o.data.transform(Matrix.Scale(scale, 4))
    mn, mx = bounds(o)
    o.data.transform(Matrix.Translation(-Vector(((mn.x + mx.x) / 2, (mn.y + mx.y) / 2, mn.z))))
    o.location = at
    return o


def root(name, at, **tags):
    r = bpy.data.objects.new('Prop_' + name, None); sc.collection.objects.link(r)
    r.location = at
    for k, v in tags.items(): r[k] = v
    return r


export = []

# ------------------------------------------------------------------ pan
pan = join(imported(os.path.join(ROOT, 'assets_src/models/brass_pan_01/brass_pan_01.gltf')), 'Pan_Mesh')
# the bowl, not the handle, sits on the origin
mn, mx = bounds(pan)
pan.data.transform(Matrix.Scale(0.88, 4))
P = [v.co for v in pan.data.vertices]
bowl_pts = [p for p in P if p.z < 0.012]              # the base ring tells where the bowl is
cx = sum(p.x for p in bowl_pts) / len(bowl_pts); cy = sum(p.y for p in bowl_pts) / len(bowl_pts)
pan.data.transform(Matrix.Translation(Vector((-cx, -cy, -min(p.z for p in P)))))
r_pan = root('Pan', (0.0, 0.0, 0.0), kind='tool', tool='pan')
pan.parent = r_pan
inner = max(abs(v.co.x) for v in pan.data.vertices if v.co.z > 0.03 and abs(v.co.y) < 0.02)
r_pan['rim'] = round(inner, 4)
r_pan['depth'] = round(max(v.co.z for v in pan.data.vertices if abs(v.co.y) < 0.05), 4)
print('PAN rim r', inner, 'depth', r_pan['depth'])
export += [r_pan, pan]

# ------------------------------------------------------------------ cream jug
jug = settle(join(imported(os.path.join(ROOT, 'assets_src/sketchfab/milk_jug/jug.glb')), 'CreamJug_Mesh'), 0.5)
mn, mx = bounds(jug)
H = mx.z
# the cream: a disc that meets the inside wall, found by casting out from the axis at the fill height
jug.data.calc_loop_triangles()
bvh = BVHTree.FromPolygons([v.co.copy() for v in jug.data.vertices], [list(t.vertices) for t in jug.data.loop_triangles])
zf = H * 0.68
# the body's axis: centre of the walls at fill height (the spout and handle stick out to the sides)
ring = []
for a in range(96):
    th = a / 96 * 2 * math.pi
    d = Vector((math.cos(th), math.sin(th), 0))
    hit = bvh.ray_cast(Vector((0, 0, zf)), d)
    ring.append(hit[0] if hit[0] else Vector((0, 0, zf)) + d * 0.02)
bm = bmesh.new()
c = bm.verts.new((0, 0, zf + 0.0004))
vs = []
for p in ring:
    q = Vector((p.x, p.y, 0)); L = q.length
    vs.append(bm.verts.new((q.x * (L - 0.0006) / L, q.y * (L - 0.0006) / L, zf + 0.0012)))   # meniscus creeps up the wall
for i in range(len(vs)):
    bm.faces.new((c, vs[i], vs[(i + 1) % len(vs)]))
cream_me = bpy.data.meshes.new('CreamJug_Cream'); bm.to_mesh(cream_me); bm.free()
cream = bpy.data.objects.new('CreamJug_Cream', cream_me); sc.collection.objects.link(cream)
m = cream.modifiers.new('s', 'SUBSURF'); m.levels = 2
cream.data.materials.append(mat('FreshCream', (0.96, 0.95, 0.9), rough=0.32, sheen=0.3))
r_jug = root('CreamJug', (0.3, 0.0, 0.0), kind='ingredient', ingredient='fresh cream', grams=200)
r_jug['fill'] = round(zf, 4)
# the spout: the farthest point of the rim
rim = [v.co for v in jug.data.vertices if v.co.z > H - 0.01]
sp = max(rim, key=lambda p: Vector((p.x, p.y)).length)
r_jug['spout'] = [round(sp.x, 4), round(sp.z, 4), round(-sp.y, 4)]     # three.js axes
jug.parent = r_jug; cream.parent = r_jug
print('JUG h', H, 'spout', r_jug['spout'])
export += [r_jug, jug, cream]

# ------------------------------------------------------------------ cherries
parts = imported(os.path.join(ROOT, 'assets_src/sketchfab/cherries/cherries.glb'))
src = join(parts, 'CherrySrc')
bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.separate(type='LOOSE'); bpy.ops.object.mode_set(mode='OBJECT')
pieces = [o for o in bpy.data.objects if o.name.startswith('CherrySrc')]
# group each fruit with the stem pieces standing on it
bodies = [o for o in pieces if len(o.data.polygons) == 1024 and (bounds(o)[1].x - bounds(o)[0].x) > 0.5]
groups = {b.name: [b] for b in bodies}
for o in pieces:
    if o in bodies: continue
    mn, mx = bounds(o); cc = (mn + mx) / 2
    best = min(bodies, key=lambda b: ((bounds(b)[0] + bounds(b)[1]) / 2 - Vector((cc.x, cc.y, 0.35))).xy.length)
    groups[best.name].append(o)
cherry_mat = None
def cherry(name, grp, scale=0.0275):
    o = join(grp, name)
    mn, mx = bounds(o)
    o.data.transform(Matrix.Translation(-Vector(((mn.x + mx.x) / 2, (mn.y + mx.y) / 2, mn.z))))
    o.data.transform(Matrix.Scale(scale, 4))
    return o
keys = sorted(groups, key=lambda k: bounds(groups[k][0])[0].y)
# the one with the long, leaning stem goes on the lid
lean = max(keys, key=lambda k: max(bounds(p)[1].x for p in groups[k]) - min(bounds(p)[0].x for p in groups[k]))
top = cherry('Cherry_Mesh', groups.pop(lean))
r_ch = root('Cherry', (0.5, 0.0, 0.0), kind='garnish')
top.parent = r_ch
export += [r_ch, top]

bowl = join(imported(os.path.join(ROOT, 'assets_src/models/wooden_bowl_02/wooden_bowl_02.gltf')), 'Cherries_Bowl')
mn, mx = bounds(bowl)
settle(bowl, 0.085 / (mx.x - mn.x))
bmn, bmx = bounds(bowl)
r_chs = root('Cherries', (0.65, 0.0, 0.0), kind='ingredient', ingredient='glace cherries')
bowl.parent = r_chs
export += [r_chs, bowl]
spots = [(-0.012, -0.006, 0.4), (0.013, -0.004, 2.2), (0.0, 0.014, 4.0)]
for i, (k, (x, y, rz)) in enumerate(zip(list(groups)[:3], spots)):
    o = cherry(f'Cherries_C{i}', groups[k])
    o.data.transform(Matrix.Rotation(math.radians(35 + i * 20), 4, 'Y'))   # lying in the bowl, stems flopped over
    omn, omx = bounds(o)
    o.data.transform(Matrix.Translation(Vector((0, 0, -omn.z))))
    o.rotation_euler = (0, 0, rz)
    o.location = (x, y, bmn.z + 0.008 + i * 0.004)
    o.parent = r_chs
    export.append(o)
for o in [o for o in bpy.data.objects if o.name.startswith('CherrySrc')]:
    bpy.data.objects.remove(o, do_unlink=True)

# ------------------------------------------------------------------ piping bag
steel = mat('NozzleSteel', (0.86, 0.86, 0.85), rough=0.2, metal=1.0)
bagm = mat('PipingBagFilm', (0.9, 0.95, 1.0), rough=0.16, transmission=0.94)
creamm = bpy.data.materials['FreshCream']

# star nozzle: a turned steel cone; its last 6 mm folded into eight teeth
NOZ_L, R_BASE, R_TIP, TEETH = 0.030, 0.0118, 0.0046, 8
bm = bmesh.new()
rings = []
NR, NS = 40, 96
for i in range(NR + 1):
    t = i / NR
    z = t * NOZ_L
    r = R_TIP + (R_BASE - R_TIP) * t ** 1.05
    row = []
    star = max(0.0, 1 - z / 0.0062)                       # 1 at the tip, 0 by 6 mm up
    for j in range(NS):
        th = j / NS * 2 * math.pi
        rr = r * (1 - 0.30 * star * (0.5 + 0.5 * math.cos(TEETH * th)) ** 1.6)
        if i == NR: rr += 0.0004                          # a rolled lip where the bag grips it
        row.append(bm.verts.new((rr * math.cos(th), rr * math.sin(th), z)))
    rings.append(row)
for i in range(NR):
    for j in range(NS):
        bm.faces.new((rings[i][j], rings[i][(j + 1) % NS], rings[i + 1][(j + 1) % NS], rings[i + 1][j]))
nme = bpy.data.meshes.new('PipingBag_Nozzle'); bm.to_mesh(nme); bm.free()
noz = bpy.data.objects.new('PipingBag_Nozzle', nme); sc.collection.objects.link(noz)
noz.data.materials.append(steel)
sol = noz.modifiers.new('t', 'SOLIDIFY'); sol.thickness = 0.0004; sol.offset = 1
for p in noz.data.polygons: p.use_smooth = True

# the bag: a cone of film, round and tight where cream fills it, slack and twisted above
L, ZF = 0.25, 0.135
def bag_r(z):
    if z <= ZF:
        t = z / ZF
        return 0.0108 + 0.031 * math.sin(min(1.0, t * 1.15) * math.pi / 2) ** 0.9
    t = (z - ZF) / (L - ZF)
    return 0.0353 * (1 - t) ** 1.7 + 0.0065 + 0.010 * max(0, t - 0.8) / 0.2   # gathers to a neck, frays out
def twist(z):
    return 0 if z <= ZF else ((z - ZF) / (L - ZF)) ** 1.4 * 3.6 * math.pi
bm = bmesh.new()
BR, BS = 90, 72
rows = []
for i in range(BR + 1):
    z = NOZ_L * 0.72 + i / BR * (L - NOZ_L * 0.72)
    r0 = bag_r(z)
    sl = max(0.0, min(1.0, (z - ZF + 0.012) / 0.05)); slack = sl * sl * (3 - 2 * sl)
    row = []
    for j in range(BS):
        th = j / BS * 2 * math.pi
        tw = twist(z)
        # creases: long folds that wrap with the twist, plus the crinkle of thin film
        fold = math.sin(6 * (th - tw)) * 0.6 + math.sin(11 * (th - tw * 1.1) + 1.3) * 0.25
        crinkle = noise.noise(Vector((math.cos(th) * 3, math.sin(th) * 3, z * 60))) * 0.5
        # where the cream ends the film is pulled smooth; a few soft dimples where the hand squeezes
        squeeze = math.exp(-((z - 0.09) / 0.03) ** 2) * (math.sin(th * 3 + 0.8) * 0.5 + 0.5) * 0.05
        # the film gathers into pleats where it is clamped round the nozzle
        pleat = math.exp(-(z - NOZ_L * 0.72) / 0.018) * (math.sin(14 * th + noise.noise(Vector((th, z * 40, 2))) * 2) * 0.5 + 0.5) * 0.14
        lump = noise.noise(Vector((math.cos(th) * 2.2, math.sin(th) * 2.2, z * 28))) * 0.035
        rr = r0 * (1 + slack * (fold * 0.16 + crinkle * 0.1) + (1 - slack) * (crinkle * 0.012 - squeeze + lump) + pleat)
        sag = slack * 0.004 * math.sin(th * 2 + z * 40)    # slack film sags off round
        bend = 0.012 * (z / L) ** 2                         # a filled bag never stands dead straight
        row.append(bm.verts.new((rr * math.cos(th) + sag + bend, rr * math.sin(th) * (1 - slack * 0.35), z)))
    rows.append(row)
for i in range(BR):
    for j in range(BS):
        bm.faces.new((rows[i][j], rows[i][(j + 1) % BS], rows[i + 1][(j + 1) % BS], rows[i + 1][j]))
bme = bpy.data.meshes.new('PipingBag_Film'); bm.to_mesh(bme); bm.free()
bag = bpy.data.objects.new('PipingBag_Film', bme); sc.collection.objects.link(bag)
bag.data.materials.append(bagm)
bag.modifiers.new('s', 'SUBSURF').levels = 1
sol = bag.modifiers.new('t', 'SOLIDIFY'); sol.thickness = 0.00025; sol.offset = 0
for p in bag.data.polygons: p.use_smooth = True

# the cream seen through the film: fills the tight part, a soft dome where the film starts to slacken
bm = bmesh.new()
rows = []
CR = 50
for i in range(CR + 1):
    t = i / CR
    z = NOZ_L * 0.8 + t * (ZF + 0.012 - NOZ_L * 0.8)
    dome = max(0.0, (z - ZF) / 0.012)
    r = bag_r(min(z, ZF)) * 0.86 * math.sqrt(max(0.0, 1 - dome ** 2))
    bend = 0.012 * (z / L) ** 2
    row = []
    for j in range(48):
        th = j / 48 * 2 * math.pi
        # cream packed by hand: lumpy, with the odd air pocket pressed against the film
        rr = r * (1 + noise.noise(Vector((math.cos(th) * 3, math.sin(th) * 3, z * 45))) * 0.06)
        row.append(bm.verts.new((rr * math.cos(th) + bend, rr * math.sin(th), z)))
    rows.append(row)
for i in range(CR):
    for j in range(48):
        bm.faces.new((rows[i][j], rows[i][(j + 1) % 48], rows[i + 1][(j + 1) % 48], rows[i + 1][j]))
cme = bpy.data.meshes.new('PipingBag_Cream'); bm.to_mesh(cme); bm.free()
bc = bpy.data.objects.new('PipingBag_Cream', cme); sc.collection.objects.link(bc)
bc.data.materials.append(creamm)
for p in bc.data.polygons: p.use_smooth = True

r_bag = root('PipingBag', (0.9, 0.0, 0.0), kind='tool', tool='piping bag', tip='star', teeth=TEETH)
r_bag['length'] = L
for o in (noz, bag, bc):
    o.parent = r_bag
export += [r_bag, noz, bag, bc]

for o in export:
    if o.type == 'MESH':
        for p in o.data.polygons: p.use_smooth = True

bpy.ops.wm.save_as_mainfile(filepath=os.path.join(ROOT, 'assets_src/puff.blend'))
out = os.path.join(ROOT, 'public/assets/models/puff.glb')
export_glb(out, export)
print('PUFF_GLB', os.path.getsize(out))
