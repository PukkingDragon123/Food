"""Animal fruit tart kit -> public/assets/models/tart.glb

  Prop_TartTin      modelled here: a pressed tinplate tart tin, 22 rounded flutes, rolled rim; the pastry is pressed
                    into it. Origin at the centre of the base, the wall rising along +z (three.js +y).
  Prop_FreshStrawberry Sketchfab "Strawberry" (rodrigogelmi, CC BY), hulled: the leaves dropped, the shoulder cut off
                    and capped with flesh whose vertex colour carries a heart-to-rim ramp. Origin at the cut, tip along +z.
  Prop_FreshStrawberries nine more in Poly Haven's wooden_bowl_01, in the fridge.
  Prop_FreshBlueberries a heap of blueberries in Poly Haven's wooden_bowl_02, for the cat tart.
  Prop_Blueberry    Sketchfab "Gourmet Blueberry" (inciprocal.com, CC BY), scaled to a real 13 mm berry.

run: blender -b --factory-startup --python tools/blender/build_tart.py
"""
import bpy, bmesh, math, os, sys, random
from mathutils import Vector, Matrix
sys.path.insert(0, os.path.dirname(__file__))
from blib import ROOT, export_glb, mat

bpy.ops.wm.read_factory_settings(use_empty=True)
sc = bpy.context.scene
random.seed(11)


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


def root(name, at, **tags):
    r = bpy.data.objects.new('Prop_' + name, None); sc.collection.objects.link(r)
    r.location = at
    for k, v in tags.items(): r[k] = v
    return r


export = []

# ------------------------------------------------------------------ tart tin
N_FL = 22                       # flutes
R_BASE, R_TOP, H = 0.0305, 0.0362, 0.0205
A_FL = 0.0015                   # flute depth at the rim
FILLET = 0.0026


def profile(t):
    """t 0..1 along the section from the base centre, over the fillet, up the wall: (r, z, flute weight)"""
    L_base = R_BASE - FILLET
    L_fil = math.pi / 2 * FILLET
    L_wall = math.hypot(R_TOP - R_BASE, H - FILLET)
    L = L_base + L_fil + L_wall
    s = t * L
    if s <= L_base:
        return s, 0.0, 0.0
    s -= L_base
    if s <= L_fil:
        a = s / FILLET                                   # 0..pi/2 round the corner
        return L_base + math.sin(a) * FILLET, FILLET - math.cos(a) * FILLET, 0.25 * (a / (math.pi / 2))
    s -= L_fil
    u = s / L_wall
    return R_BASE + (R_TOP - R_BASE) * u, FILLET + (H - FILLET) * u, 0.25 + 0.75 * min(1.0, u * 1.6)


def flute(th):
    return abs(math.sin(N_FL * th / 2)) ** 0.7       # round lobes outward, soft creases inward


bm = bmesh.new()
NT, NS = N_FL * 18, 46
uvl = bm.loops.layers.uv.new('UVMap')
rows = []
for j in range(NS + 1):
    t = j / NS
    r, z, w = profile(t)
    row = []
    for i in range(NT):
        th = i / NT * math.tau
        rr = r + A_FL * w * (flute(th) - 0.5) * (1 if r > 0.001 else 0)
        row.append(bm.verts.new((math.cos(th) * rr, math.sin(th) * rr, z)))
    rows.append(row)
for j in range(NS):
    for i in range(NT):
        i2 = (i + 1) % NT
        f = bm.faces.new((rows[j][i], rows[j][i2], rows[j + 1][i2], rows[j + 1][i]))
        for lp, (u, v) in zip(f.loops, ((i / NT, j / NS), ((i + 1) / NT, j / NS), ((i + 1) / NT, (j + 1) / NS), (i / NT, (j + 1) / NS))):
            lp[uvl].uv = (u * 6, v * 1.2)
bmesh.ops.remove_doubles(bm, verts=rows[0], dist=1e-6)
me = bpy.data.meshes.new('TartTin_Mesh'); bm.to_mesh(me); bm.free()
tin = bpy.data.objects.new('TartTin_Mesh', me); sc.collection.objects.link(tin)
sol = tin.modifiers.new('sol', 'SOLIDIFY'); sol.thickness = 0.00042; sol.offset = 1.0
bpy.context.view_layer.objects.active = tin; tin.select_set(True)
bpy.ops.object.modifier_apply(modifier='sol')
bm = bmesh.new(); bm.from_mesh(tin.data); bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
zmin = min(v.co.z for v in bm.verts)
for v in bm.verts: v.co.z -= zmin                    # the tin stands on its base, not half through the counter
bm.to_mesh(tin.data); bm.free()
# the rolled bead round the rim, following the flutes
rim = []
for i in range(NT):
    th = i / NT * math.tau
    rr = R_TOP + A_FL * (flute(th) - 0.5) + 0.0006
    rim.append(Vector((math.cos(th) * rr, math.sin(th) * rr, H + 0.0004)))
cu = bpy.data.curves.new('TartRim', 'CURVE'); cu.dimensions = '3D'
sp = cu.splines.new('POLY'); sp.points.add(len(rim) - 1)
for p, q in zip(sp.points, rim): p.co = (*q, 1)
sp.use_cyclic_u = True
cu.bevel_depth = 0.00085; cu.bevel_resolution = 3
ro = bpy.data.objects.new('TartRim', cu); sc.collection.objects.link(ro)
bpy.ops.object.select_all(action='DESELECT'); ro.select_set(True); bpy.context.view_layer.objects.active = ro
bpy.ops.object.convert(target='MESH')
tin = join([tin, ro], 'TartTin_Mesh')
for p in tin.data.polygons: p.use_smooth = True
tin.data.materials.clear()
tin.data.materials.append(mat('Tinplate', color=(0.84, 0.83, 0.8), rough=0.36, metal=1.0, tex='metal_smudge', normal=0.3))
r_tin = root('TartTin', (0.0, 0.0, 0.0), kind='tool', tool='tart_tin', diameter=round(R_TOP * 2, 4))
tin.parent = r_tin
export += [r_tin, tin]

# ------------------------------------------------------------------ strawberry, hulled
# rodrigogelmi's berry (CC BY): a glossy conical skin, achenes as their own little islands, the calyx a separate
# set of leaf islands. Drop the green leaves, slice the shoulder off flat as a hull cut, cap it with flesh.
src = join(imported(os.path.join(ROOT, 'assets_src/sketchfab/strawberry2/strawberry.glb')), 'Strawberry_Mesh')
tex = next((n.image for m in src.data.materials if m and m.node_tree for n in m.node_tree.nodes if n.type == 'TEX_IMAGE' and n.image), None)
px = list(tex.pixels); W, Hh = tex.size
for m in src.data.materials:
    if m: m.name = 'StrawberrySkin'
bm = bmesh.new(); bm.from_mesh(src.data); bm.faces.ensure_lookup_table()
uvl = bm.loops.layers.uv.active
def islands(faces):
    seen, out = set(), []
    for f in faces:
        if f.index in seen: continue
        st, cur = [f], []; seen.add(f.index)
        while st:
            a = st.pop(); cur.append(a)
            for e in a.edges:
                for o in e.link_faces:
                    if o.index not in seen: seen.add(o.index); st.append(o)
        out.append(cur)
    return out
def hull_cap(ob, plane_z):
    """Cap the hull cut with a fan from its centre. The vertex colour carries the radial fraction (0 heart, 1 rim) so
    the flesh shader (props.js) can ramp near-white heart -> pale pink -> red rim, the way a cut berry looks."""
    bm = bmesh.new(); bm.from_mesh(ob.data); bm.faces.ensure_lookup_table()
    on = lambda v: abs(v.co.z - plane_z) < 2e-3
    ring = [e for e in bm.edges if e.is_boundary and on(e.verts[0]) and on(e.verts[1])]
    for v in {v for e in ring for v in e.verts}: v.co.z = plane_z
    cap = bmesh.ops.holes_fill(bm, edges=ring, sides=0)
    cf = [f for f in cap['faces'] if f.is_valid]
    for f in cf: f.material_index = 1
    # the ring can pinch at a vertex and fill as a big face plus a sliver: only the big face gets a pale heart
    big = max(cf, key=lambda f: f.calc_area())
    c_big = big.calc_center_median().copy()
    centres = bmesh.ops.poke(bm, faces=cf)['verts']
    bm.verts.index_update()
    hearts = {min(centres, key=lambda v: (v.co - c_big).length).index}
    fl = bm.verts.layers.color.new('Flesh')        # (adding a layer invalidates BMesh references held above)
    for v in bm.verts:
        v[fl] = (0.0, 0.0, 0.0, 1.0) if v.index in hearts else (1.0, 1.0, 1.0, 1.0)
    print('STRAWBERRY cap faces', sum(1 for f in bm.faces if f.material_index == 1), 'ring', len(ring), 'hearts', len(hearts))
    bm.to_mesh(ob.data); bm.free()
    ob.data.color_attributes.active_color = ob.data.color_attributes['Flesh']


def mean_rgb(fs):
    r = g = n = 0
    for f in fs[::max(1, len(fs) // 200)]:
        for l in f.loops:
            u, v = l[uvl].uv; x = min(W - 1, max(0, int(u % 1 * W))); y = min(Hh - 1, max(0, int(v % 1 * Hh)))
            k = (y * W + x) * 4; r += px[k]; g += px[k + 1]; n += 1
    return r / n, g / n
leaf = [f for isl in islands(bm.faces) for f in (isl if (lambda c: c[1] > c[0])(mean_rgb(isl)) else [])]
print('STRAWBERRY leaf faces dropped', len(leaf))
bmesh.ops.delete(bm, geom=leaf, context='FACES')
# glTF splits the skin at UV seams: weld so the cut ring is one loop
bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=0.0004)
mn = Vector([min(v.co[i] for v in bm.verts) for i in range(3)]); mx = Vector([max(v.co[i] for v in bm.verts) for i in range(3)])
# the calyx sat on +z: hull 11% of the length off that end
cut_z = mx.z - (mx.z - mn.z) * 0.11
bmesh.ops.bisect_plane(bm, geom=bm.verts[:] + bm.edges[:] + bm.faces[:], plane_co=(0, 0, cut_z), plane_no=(0, 0, 1), clear_outer=True)
bm.faces.ensure_lookup_table()
isl = sorted(islands(bm.faces), key=len, reverse=True)
# achenes cut through by the plane leave open shells hanging at the rim: drop those islands
for fs in isl[1:]:
    if any(abs(v.co.z - cut_z) < 1e-4 for f in fs for v in f.verts):
        bmesh.ops.delete(bm, geom=fs, context='FACES')
# the scan's thousands of 4-face specks on the skin add nothing at 3.6 cm: drop them
bm.faces.ensure_lookup_table()
specks = [f for fs in islands(bm.faces) if len(fs) <= 12 for f in fs]
bmesh.ops.delete(bm, geom=specks, context='FACES')
bm.to_mesh(src.data); bm.free()
flesh = mat('StrawberryFlesh', color=(0.62, 0.1, 0.09), rough=0.38, sheen=0.2)     # the cut: wet red flesh
if len(src.data.materials) < 2: src.data.materials.append(flesh)
# hull down, tip up; 3.6 cm tall: a big tart berry. ~160k faces is far too many to repeat two dozen times
src.data.transform(Matrix.Rotation(math.pi, 4, 'X'))
# skin and achenes decimate differently: the skin keeps its smooth cone, each achene needs only a few faces.
seeds = src.copy(); seeds.data = src.data.copy(); sc.collection.objects.link(seeds)
for ob, keep_body in ((src, True), (seeds, False)):
    bm = bmesh.new(); bm.from_mesh(ob.data); bm.faces.ensure_lookup_table()
    isl = sorted(islands(bm.faces), key=len, reverse=True)
    bmesh.ops.delete(bm, geom=[f for fs in (isl[1:] if keep_body else isl[:1]) for f in fs], context='FACES')
    bm.to_mesh(ob.data); bm.free()
for ob, ratio in ((src, 0.22), (seeds, 0.05)):
    bpy.context.view_layer.objects.active = ob
    dec = ob.modifiers.new('dec', 'DECIMATE'); dec.ratio = ratio; dec.use_collapse_triangulate = True
    bpy.ops.object.modifier_apply(modifier='dec')
    print('STRAWBERRY part faces', len(ob.data.polygons))
src = join([src, seeds], 'Strawberry_Mesh')
hull_cap(src, -cut_z)
print('STRAWBERRY faces', len(src.data.polygons))
mn, mx = bounds(src)
S = 0.036 / (mx.z - mn.z)
src.data.transform(Matrix.Translation(-Vector(((mn.x + mx.x) / 2, (mn.y + mx.y) / 2, mn.z))))
src.data.transform(Matrix.Scale(S, 4))
for p in src.data.polygons: p.use_smooth = p.material_index != 1     # the cut is flat; a hard edge at its rim
r_sb = root('FreshStrawberry', (0.12, 0.0, 0.0), kind='garnish', fruit='strawberry')
src.parent = r_sb
export += [r_sb, src]

# a bowl of them on the counter
bowl = join(imported(os.path.join(ROOT, 'assets_src/models/wooden_bowl_01/wooden_bowl_01.gltf')), 'Strawberries_Bowl')
mn, mx = bounds(bowl)
bowl.data.transform(Matrix.Scale(0.13 / (mx.x - mn.x), 4))
mn, mx = bounds(bowl)
bowl.data.transform(Matrix.Translation(-Vector(((mn.x + mx.x) / 2, (mn.y + mx.y) / 2, mn.z))))
mn, mx = bounds(bowl)
r_sbs = root('FreshStrawberries', (0.3, 0.0, 0.0), kind='ingredient', ingredient='strawberries')
bowl.parent = r_sbs
export += [r_sbs, bowl]
inner_floor = mx.z * 0.32
for i in range(9):
    o = src.copy(); o.data = src.data; o.name = 'Strawberries_S%d' % i
    sc.collection.objects.link(o)
    lay = i >= 7
    a = (i / 7 * math.tau if not lay else (i - 7) * math.pi + 0.6) + random.uniform(-0.15, 0.15)
    rr = 0.033 if not lay else 0.011
    o.parent = r_sbs
    o.location = (math.cos(a) * rr, math.sin(a) * rr, inner_floor + (0.02 if lay else 0.004))
    o.rotation_euler = (math.radians(random.uniform(70, 100)), 0, a + math.pi / 2 + random.uniform(-0.4, 0.4))
    export.append(o)

# ------------------------------------------------------------------ blueberry
bb = join(imported(os.path.join(ROOT, 'assets_src/sketchfab/blueberry/blueberry.glb')), 'Blueberry_Mesh')
mn, mx = bounds(bb)
bb.data.transform(Matrix.Translation(-Vector(((mn.x + mx.x) / 2, (mn.y + mx.y) / 2, mn.z))))
bb.data.transform(Matrix.Scale(0.0135 / max(mx.x - mn.x, mx.y - mn.y), 4))
r_bb = root('Blueberry', (0.2, 0.0, 0.0), kind='garnish', fruit='blueberry')
bb.parent = r_bb
export += [r_bb, bb]

# a bowl of blueberries for the cat tart: a floor layer packed in hex, a second layer in the hollows above.
# The top layer is listed last so the game takes those first
bwl = join(imported(os.path.join(ROOT, 'assets_src/models/wooden_bowl_02/wooden_bowl_02.gltf')), 'Blueberries_Bowl')
mn, mx = bounds(bwl)
bwl.data.transform(Matrix.Scale(0.115 / (mx.x - mn.x), 4))
mn, mx = bounds(bwl)
bwl.data.transform(Matrix.Translation(-Vector(((mn.x + mx.x) / 2, (mn.y + mx.y) / 2, mn.z))))
mn, mx = bounds(bwl)
# find the bowl's inner floor height by casting down its middle
depsg = bpy.context.evaluated_depsgraph_get()
hit = bwl.ray_cast(Vector((0, 0, mx.z + 0.05)), Vector((0, 0, -1)))
floor_z = hit[1].z if hit[0] else mx.z * 0.3
r_bbs = root('FreshBlueberries', (0.45, 0.0, 0.0), kind='ingredient', ingredient='blueberries')
bwl.parent = r_bbs
export += [r_bbs, bwl]
random.seed(7)
D = 0.0128
spots = []
for layer, (rmax, dz) in enumerate(((0.036, 0.0062), (0.027, 0.0165), (0.016, 0.0268))):
    off = (D * 0.5, D * 0.29)[layer - 1] if layer else 0.0
    for iy in range(-4, 5):
        for ix in range(-4, 5):
            x = (ix + (iy % 2) * 0.5) * D + off; y = iy * D * 0.866 + off * 0.5
            rr = math.hypot(x, y)
            if rr > rmax: continue
            spots.append((x + random.uniform(-0.0012, 0.0012), y + random.uniform(-0.0012, 0.0012), floor_z + dz + rr * rr * 3.2))
for i, (x, y, z) in enumerate(spots):
    o = bb.copy(); o.data = bb.data; o.name = 'Blueberries_B%d' % i
    sc.collection.objects.link(o)
    o.parent = r_bbs
    o.rotation_euler = (random.uniform(0, math.tau), random.uniform(0, math.tau), random.uniform(0, math.tau))
    s_ = random.uniform(0.9, 1.08); o.scale = (s_, s_, s_)
    half = (bounds(bb)[1].z - bounds(bb)[0].z) * 0.5 * s_          # the mesh sits on its base: pivot about its middle
    o.location = Vector((x, y, z)) - o.rotation_euler.to_matrix() @ Vector((0, 0, half))
    export.append(o)
print('BLUEBERRIES in bowl', len(spots), 'floor', round(floor_z, 4))

bpy.ops.wm.save_as_mainfile(filepath=os.path.join(ROOT, 'assets_src/tart.blend'))
out = os.path.join(ROOT, 'public/assets/models/tart.glb')
export_glb(out, export, export_vertex_color='ACTIVE')
print('TART exported', out, os.path.getsize(out))
