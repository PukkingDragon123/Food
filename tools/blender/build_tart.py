"""Animal fruit tart kit -> public/assets/models/tart.glb

  Prop_TartTin      modelled here: a pressed tinplate tart tin, 22 rounded flutes, rolled rim; the pastry is pressed
                    into it. Origin at the centre of the base, the wall rising along +z (three.js +y).
  Prop_FreshStrawberry Sketchfab "Single Strawberry" (Andrei_Alexandrescu, CC BY), hulled: the calyx is cut off and the
                    cut capped with pale flesh. Origin at the cut, the tip along +z.
  Prop_FreshStrawberries six more in Poly Haven's wooden_bowl_01, waiting on the counter.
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
src = join(imported(os.path.join(ROOT, 'assets_src/sketchfab/strawberry/strawberry.glb')), 'Strawberry_Mesh')
mn, mx = bounds(src)
ax = max(range(3), key=lambda i: mx[i] - mn[i])
length = mx[ax] - mn[ax]
# glTF splits vertices at UV seams: weld them so the berry is one piece
bm = bmesh.new(); bm.from_mesh(src.data)
bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=length * 0.0005)
bm.to_mesh(src.data); bm.free()
# turn it so the long axis is z
rot = Matrix.Identity(4)
if ax == 0: rot = Matrix.Rotation(-math.pi / 2, 4, 'Y')
elif ax == 1: rot = Matrix.Rotation(math.pi / 2, 4, 'X')
src.data.transform(Matrix.Translation(-(mn + mx) / 2))
src.data.transform(rot)
# the calyx is where the texture is green: put that end down (it is cut off; the tip points up)
tex = next((n.image for m in src.data.materials if m and m.node_tree for n in m.node_tree.nodes if n.type == 'TEX_IMAGE' and n.image), None)
px = list(tex.pixels); W, Hh = tex.size
uv = src.data.uv_layers.active.data
gz, gn, allz = 0.0, 0, 0.0
for poly in src.data.polygons:
    for li in poly.loop_indices:
        u, v = uv[li].uv; x = min(W - 1, max(0, int(u % 1 * W))); y = min(Hh - 1, max(0, int(v % 1 * Hh)))
        k = (y * W + x) * 4; r, g = px[k], px[k + 1]
        z = src.data.vertices[src.data.loops[li].vertex_index].co.z
        allz += z
        if g > r * 1.1: gz += z; gn += 1
nl = len(src.data.loops)
print('STRAWBERRY green loops', gn, 'of', nl, 'green mean z', round(gz / max(gn, 1), 4), 'all', round(allz / nl, 4))
if gn and gz / gn > allz / nl:
    src.data.transform(Matrix.Rotation(math.pi, 4, 'X'))
mn, mx = bounds(src)
# hull: the scan is one closed skin with the calyx fused onto the shoulders, so the leaves cannot be peeled off as
# faces (that leaves holes). Slice the stem end off flat at 15%, cap it, and iron the leaf relief out of the shoulder;
# the leaves' green texels are recoloured in the shader (props.js) and the shoulder sits in cream anyway.
cut_z = mn.z + (mx.z - mn.z) * 0.15
bm = bmesh.new(); bm.from_mesh(src.data)
geom = bm.verts[:] + bm.edges[:] + bm.faces[:]
res = bmesh.ops.bisect_plane(bm, geom=geom, plane_co=(0, 0, cut_z), plane_no=(0, 0, 1), clear_inner=True)
# leaves and stem pieces floating below the cut plane are gone; loose islands above it are leaf tips: drop small ones
bm.verts.ensure_lookup_table()
islands, seen = [], set()
for v in bm.verts:
    if v.index in seen: continue
    stack, isl = [v], []
    seen.add(v.index)
    while stack:
        a = stack.pop(); isl.append(a)
        for e in a.link_edges:
            b = e.other_vert(a)
            if b.index not in seen: seen.add(b.index); stack.append(b)
    islands.append(isl)
islands.sort(key=len, reverse=True)
for isl in islands[1:]:
    bmesh.ops.delete(bm, geom=isl, context='VERTS')
cut_edges = [e for e in bm.edges if e.is_valid and e.is_boundary]
cap = bmesh.ops.holes_fill(bm, edges=cut_edges, sides=0)
fill_mat_index = 1
for f in cap['faces']:
    f.material_index = fill_mat_index
bmesh.ops.triangulate(bm, faces=cap['faces'])
z_top = max(v.co.z for v in bm.verts)
band = cut_z + (z_top - cut_z) * 0.32
for it in range(10):
    vs = [v for v in bm.verts if v.co.z < band and not v.is_boundary]
    bmesh.ops.smooth_vert(bm, verts=vs, factor=0.5, use_axis_x=True, use_axis_y=True, use_axis_z=False)
# leaf tips the smoothing could not flatten stick out of the shoulder: pull any vertex standing proud of its
# neighbourhood (same height band and bearing) back to that neighbourhood's median radius
from statistics import median
bins = {}
for v in bm.verts:
    if v.co.z >= band * 1.15 or v.is_boundary: continue
    key = (int((v.co.z - cut_z) / ((z_top - cut_z) / 40)), int((math.atan2(v.co.y, v.co.x) + math.pi) / math.tau * 16) % 16)
    bins.setdefault(key, []).append(v)
pulled = 0
for rnd in range(2):
    for vs in bins.values():
        if len(vs) < 4: continue
        med = median(math.hypot(v.co.x, v.co.y) for v in vs)
        for v in vs:
            rr = math.hypot(v.co.x, v.co.y)
            if rr > med * 1.02:
                v.co.x *= med / rr; v.co.y *= med / rr; pulled += 1
    bmesh.ops.smooth_vert(bm, verts=[v for v in bm.verts if v.co.z < band * 1.15 and not v.is_boundary], factor=0.5, use_axis_x=True, use_axis_y=True, use_axis_z=False)
print('STRAWBERRY leaf spikes pulled', pulled)
bm.to_mesh(src.data); bm.free()
# the shoulder still carries the calyx's khaki and green texels: mark them in a vertex colour so the shader paints
# that skin ripe red (seeds there go too: the shoulder sits in cream)
me = src.data
uvl = me.uv_layers.active.data
lp = [0.0] * len(me.vertices); ln = [0] * len(me.vertices)
for poly in me.polygons:
    if poly.material_index != 0: continue
    for li in poly.loop_indices:
        u, v = uvl[li].uv; x = min(W - 1, max(0, int(u % 1 * W))); y = min(Hh - 1, max(0, int(v % 1 * Hh)))
        k = (y * W + x) * 4; r, g = px[k], px[k + 1]
        vi = me.loops[li].vertex_index
        leafy = g > r * 0.85 or (r < 0.7 and g > r * 0.55)     # green, olive, khaki, dead brown; seeds are brighter
        lp[vi] += 1.0 if leafy else 0.0; ln[vi] += 1
zt = max(v.co.z for v in me.vertices)
mask = []
for i, vt in enumerate(me.vertices):
    near = 1.0 - min(1.0, max(0.0, (vt.co.z - cut_z) / (zt - cut_z) - 0.55) / 0.15)
    mask.append((lp[i] / ln[i] if ln[i] else 0.0) * near)
adj = [[] for _ in me.vertices]
for e in me.edges: a_, b_ = e.vertices; adj[a_].append(b_); adj[b_].append(a_)
for it in range(2):
    mask = [max(m, sum(mask[j] for j in adj[i]) / max(1, len(adj[i]))) for i, m in enumerate(mask)]
ca = me.color_attributes.new('Shoulder', 'BYTE_COLOR', 'POINT')
for i, m in enumerate(mask): ca.data[i].color = (m, m, m, 1.0)
me.color_attributes.active_color = ca
print('STRAWBERRY shoulder verts masked', sum(1 for m in mask if m > 0.5), 'of', len(mask))
flesh = mat('StrawberryFlesh', color=(0.6, 0.12, 0.1), rough=0.4, sheen=0.2)     # the cut: wet red flesh
if len(src.data.materials) < 2: src.data.materials.append(flesh)
mn, mx = bounds(src)
S = 0.036 / (mx.z - mn.z)                             # a big 3.6 cm berry after hulling, the kind tarts get
src.data.transform(Matrix.Translation(-Vector(((mn.x + mx.x) / 2, (mn.y + mx.y) / 2, mn.z))))
src.data.transform(Matrix.Scale(S, 4))
for p in src.data.polygons: p.use_smooth = True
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

bpy.ops.wm.save_as_mainfile(filepath=os.path.join(ROOT, 'assets_src/tart.blend'))
out = os.path.join(ROOT, 'public/assets/models/tart.glb')
export_glb(out, export, export_vertex_color='ACTIVE')
print('TART exported', out, os.path.getsize(out))
