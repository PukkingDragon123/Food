"""Lemon-cup seal cheesecake kit: a whole lemon, the half-lemon cup it becomes, a kitchen knife, a silver spoon and
a foil-wrapped block of cream cheese.

blender -b --factory-startup --python tools/blender/build_lemon.py
Source: Poly Haven "lemon" (CC0), 2k scan: assets_src/hires/models/lemon/lemon.gltf.
The scan is laid on its side and halved lengthwise through the middle: two boats, one per seal. The
peel is given its real thickness by an inward shell: a thin yellow zest band at the cut edge, then white pith
(about 4 mm) that lines the hollow. The hollow's signed distance field is baked to lemon_cavity.bin so the game
can fill the cup exactly with flesh to scoop out, and later with cheesecake.
Knife: Sketchfab "Kitchen Knife" by LucasPresoto (CC BY). Spoon: Sketchfab "Silve Spoon" by kukwru (CC BY).
Output: public/assets/models/lemon.glb (Prop_Lemon, Prop_LemonCup, Prop_Knife, Prop_Spoon, Prop_CreamCheese).
"""
import bpy, bmesh, math, os, sys, struct, json, random
from mathutils import Vector, Matrix, noise
from mathutils.bvhtree import BVHTree

sys.path.insert(0, os.path.dirname(__file__))
from blib import ROOT, export_glb, mat

bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=os.path.join(ROOT, 'assets_src/hires/models/lemon/lemon.gltf'))
sc = bpy.context.scene
src = next(o for o in bpy.data.objects if o.type == 'MESH')
bpy.context.view_layer.objects.active = src; src.select_set(True)
bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
bm = bmesh.new(); bm.from_mesh(src.data)
bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=0.00022)   # the scan is split along its UV seams; weld it whole
bm.to_mesh(src.data); bm.free()
# lay it down: long axis along x, then rest it on z=0, centred
src.data.transform(Matrix.Rotation(math.radians(90), 4, 'Y'))
P = [v.co for v in src.data.vertices]
mn = Vector((min(p.x for p in P), min(p.y for p in P), min(p.z for p in P)))
mx = Vector((max(p.x for p in P), max(p.y for p in P), max(p.z for p in P)))
src.data.transform(Matrix.Translation(-Vector(((mn.x + mx.x) / 2, (mn.y + mx.y) / 2, mn.z))))
H = mx.z - mn.z
print('LEMON', [round(mx[i] - mn[i], 4) for i in range(3)])
lemon_mat = src.data.materials[0]

# whole lemon: as scanned, smoothed once so its silhouette is round up close
whole = src.copy(); whole.data = src.data.copy(); sc.collection.objects.link(whole)
whole.name = whole.data.name = 'Lemon_Whole'
m = whole.modifiers.new('sub', 'SUBSURF'); m.levels = 1; m.render_levels = 1

# --- the cup
cup = src; cup.name = cup.data.name = 'LemonCup_Peel'
bpy.ops.object.select_all(action='DESELECT'); cup.select_set(True); bpy.context.view_layer.objects.active = cup
m = cup.modifiers.new('sub', 'SUBSURF'); m.levels = 1; m.render_levels = 1
bpy.ops.object.convert(target='MESH')
CUT = H * 0.5
bm = bmesh.new(); bm.from_mesh(cup.data)
bmesh.ops.bisect_plane(bm, geom=bm.verts[:] + bm.edges[:] + bm.faces[:], plane_co=(0, 0, CUT), plane_no=(0, 0, 1), clear_outer=True)
# a sliver off the bottom so it sits without rocking
bmesh.ops.bisect_plane(bm, geom=bm.verts[:] + bm.edges[:] + bm.faces[:], plane_co=(0, 0, 0.0022), plane_no=(0, 0, -1), clear_outer=True)
edges = [e for e in bm.edges if e.is_boundary and all(abs(v.co.z - 0.0022) < 1e-4 for v in e.verts)]
if edges:
    f = bmesh.ops.edgeloop_fill(bm, edges=edges)
bm.to_mesh(cup.data); bm.free()
for v in cup.data.vertices: v.co.z -= 0.0022
CUT -= 0.0022

pith = bpy.data.materials.new('LemonPith'); pith.use_nodes = True
cup.data.materials.append(pith)    # index 1: rim and inner wall
# a sliver off the underside, so the boat sits instead of rolling
FLAT = 0.0034
for v in cup.data.vertices:
    if v.co.z < FLAT: v.co.z = FLAT - (FLAT - v.co.z) * 0.12
DROP = min(v.co.z for v in cup.data.vertices)
for v in cup.data.vertices: v.co.z -= DROP
CUT -= DROP
# the peel thins toward the two tips: a full 4 mm shell would fold through itself inside the narrow nipple
HALF = max(abs(v.co.x) for v in cup.data.vertices)
vg = cup.vertex_groups.new(name='thick')
for v in cup.data.vertices:
    w = max(0.0, min(1.0, (HALF - abs(v.co.x)) / 0.016))
    vg.add([v.index], 0.18 + 0.82 * (w * w * (3 - 2 * w)), 'REPLACE')
sol = cup.modifiers.new('peel', 'SOLIDIFY')
sol.thickness = 0.0068; sol.offset = -1; sol.use_rim = True; sol.use_even_offset = True; sol.use_quality_normals = True
sol.vertex_group = 'thick'; sol.thickness_vertex_group = 0.18
sol.material_offset = 1; sol.material_offset_rim = 1
bpy.ops.object.convert(target='MESH')
bpy.ops.object.shade_smooth()
me = cup.data
# how far through the peel each vertex is: 0 on the skin, 1 on the inner wall (the shader draws the zest band)
# measured as the distance to the skin itself, so bevel and rim vertices get a true value too
me.calc_loop_triangles()
skin_t = [t for t in me.loop_triangles if t.material_index == 0]
skin_bvh = BVHTree.FromPolygons([v.co.copy() for v in me.vertices], [list(t.vertices) for t in skin_t])
col = me.color_attributes.new('Col', 'BYTE_COLOR', 'POINT')
depth = []
for v in me.vertices:
    d = skin_bvh.find_nearest(v.co)[3] or 0.0
    t = max(0.0, min(1.0, d / 0.0068)) ** 0.8
    depth.append(t)
    col.data[v.index].color = (t, t, t, 1)
inner_ids = [i for i, t in enumerate(depth) if t > 0.03]
for ca in [c for c in me.color_attributes if c.name != 'Col']:     # the scan's own attribute would export as COLOR_0
    me.color_attributes.remove(ca)
me.color_attributes.active_color = me.color_attributes['Col']
me.color_attributes.render_color_index = me.color_attributes.active_color_index
# a knife leaves the peel's edge soft: relax the cut face and the wall so no facet or nick of the shell survives
nb = [[] for _ in me.vertices]
for e in me.edges:
    a, b = e.vertices; nb[a].append(b); nb[b].append(a)
for _ in range(5):
    co = [v.co.copy() for v in me.vertices]
    for v in me.vertices:
        t = depth[v.index]
        if t > 0.12 and nb[v.index]:
            m = sum((co[i] for i in nb[v.index]), Vector()) / len(nb[v.index])
            v.co = co[v.index].lerp(m, 0.5 * min(1.0, (t - 0.12) * 4))
me.update()
# pith is a sponge, not card: its cut face and wall wander a little in and out
me.calc_normals_split() if hasattr(me, 'calc_normals_split') else None
for v in me.vertices:
    t = depth[v.index]
    if t > 0.05:
        n = noise.noise(v.co * 320.0) * 0.7 + noise.noise(v.co * 760.0 + Vector((3, 1, 7))) * 0.3
        v.co += v.normal * n * 0.00030 * min(1.0, t * 2)

# --- the hollow, as a signed distance field: the game fills it with flesh, then with cheesecake
# Grid axes are three.js axes (x = blender x, y = blender z, z = -blender y), so the game samples it directly.
tris = []
me.calc_loop_triangles()
verts = [v.co.copy() for v in me.vertices]
polys = [list(t.vertices) for t in me.loop_triangles]
inner_mat = [t.material_index == 1 for t in me.loop_triangles]
bvh = BVHTree.FromPolygons(verts, polys)
# outside the hollow, distance is measured to the inner wall only: measured to the skin, cells just outside the
# peel read as 'near the hollow' and the cake's growth margin would coat the outside of the lemon
wall_bvh = BVHTree.FromPolygons(verts, [pl for pl, im in zip(polys, inner_mat) if im])
iv = [me.vertices[i].co for i in inner_ids]
imn = Vector((min(p.x for p in iv), min(p.y for p in iv), min(p.z for p in iv)))
imx = Vector((max(p.x for p in iv), max(p.y for p in iv), max(p.z for p in iv)))
GH = 0.0008
PAD = 0.003
ox, oy, oz = imn.x - PAD, max(0.0, imn.z - PAD), -(imx.y + PAD)          # three-space origin
nx = int((imx.x - imn.x + 2 * PAD) / GH) + 1
ny = int((CUT + PAD - oy) / GH) + 1
nz = int((imx.y - imn.y + 2 * PAD) / GH) + 1
UNIT = 1e-5
data = bytearray(nx * ny * nz * 2)
inside_n = 0
for k in range(nz):
    for j in range(ny):
        for i in range(nx):
            X, Y, Z = ox + i * GH, oy + j * GH, oz + k * GH
            p = Vector((X, -Z, Y))
            inside = False
            if Y < CUT:
                up = bvh.ray_cast(p, Vector((0, 0, 1)))
                if up[0] is None:
                    dn = bvh.ray_cast(p, Vector((0, 0, -1)))
                    inside = dn[0] is not None and dn[1].z > 0.0 and inner_mat[dn[2]]
            dist = (bvh if inside else wall_bvh).find_nearest(p)[3]
            d = dist if dist is not None else 0.03
            v = -d if inside else d
            inside_n += inside
            struct.pack_into('<h', data, ((k * ny + j) * nx + i) * 2, max(-32000, min(32000, int(round(v / UNIT)))))
open(os.path.join(ROOT, 'public/assets/models/lemon_cavity.bin'), 'wb').write(bytes(data))
print('CAVITY grid', nx, ny, nz, 'inside', inside_n, 'vol cm3', round(inside_n * GH ** 3 * 1e6, 1), 'cut', round(CUT, 4))

root = bpy.data.objects.new('Prop_LemonCup', None); sc.collection.objects.link(root)
root['kind'] = 'cup'
root['cut'] = round(CUT, 5)
root['grid'] = json.dumps({'dims': [nx, ny, nz], 'origin': [round(ox, 6), round(oy, 6), round(oz, 6)], 'h': GH, 'unit': UNIT, 'file': 'lemon_cavity.bin'})
cup.parent = root
wroot = bpy.data.objects.new('Prop_Lemon', None); sc.collection.objects.link(wroot)
wroot['kind'] = 'ingredient'; wroot['ingredient'] = 'lemon'; wroot['grams'] = 120
wroot['cut'] = round(CUT + DROP, 5)
whole.parent = wroot
bpy.ops.object.select_all(action='DESELECT'); whole.select_set(True); bpy.context.view_layer.objects.active = whole
bpy.ops.object.convert(target='MESH')
wroot.location = (0.15, 0, 0)
export = [root, cup, wroot, whole]


# ------------------------------------------------------------------ sourced utensils
def import_glb(path):
    before = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=path)
    new = [o for o in bpy.data.objects if o not in before]
    meshes = [o for o in new if o.type == 'MESH']
    bpy.ops.object.select_all(action='DESELECT')
    for o in meshes:
        o.select_set(True)
    bpy.context.view_layer.objects.active = meshes[0]
    for o in meshes:
        if o.parent:
            mw = o.matrix_world.copy(); o.parent = None; o.matrix_world = mw
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    if len(meshes) > 1:
        bpy.ops.object.join()
    ob = bpy.context.view_layer.objects.active
    for o in new:
        if o.name in bpy.data.objects and o != ob and o.type != 'MESH':
            bpy.data.objects.remove(o)
    return ob


def principal_align(ob):
    """Rotate the mesh so its longest extent lies along x (search the in-plane angle that minimises the bbox)."""
    P = [v.co.copy() for v in ob.data.vertices]
    ext = [max(p[i] for p in P) - min(p[i] for p in P) for i in range(3)]
    thin = ext.index(min(ext))
    # bring the thin axis to y
    if thin == 0:
        ob.data.transform(Matrix.Rotation(math.radians(90), 4, 'Z'))
    elif thin == 2:
        ob.data.transform(Matrix.Rotation(math.radians(90), 4, 'X'))
    P = [v.co.copy() for v in ob.data.vertices]
    best = None
    for a in range(0, 180):
        r = math.radians(a)
        c, s_ = math.cos(r), math.sin(r)
        xs = [p.x * c - p.z * s_ for p in P]
        w = max(xs) - min(xs)
        if best is None or w > best[0]:
            best = (w, r)
    ob.data.transform(Matrix.Rotation(-best[1], 4, "Y"))


def bbox(ob):
    P = [v.co for v in ob.data.vertices]
    return (Vector((min(p.x for p in P), min(p.y for p in P), min(p.z for p in P))),
            Vector((max(p.x for p in P), max(p.y for p in P), max(p.z for p in P))))


def ends(ob, axis=0, frac=0.12):
    """y-thickness and z-extent of the slice at each end of an axis."""
    mn, mx = bbox(ob)
    L = mx[axis] - mn[axis]
    out = []
    for lo in (True, False):
        sel = [v.co for v in ob.data.vertices if (v.co[axis] < mn[axis] + L * frac if lo else v.co[axis] > mx[axis] - L * frac)]
        out.append((max(p.y for p in sel) - min(p.y for p in sel), min(p.z for p in sel), max(p.z for p in sel), sum(p.z for p in sel) / len(sel)))
    return out


SK = os.path.join(ROOT, 'assets_src/sketchfab')

# knife: blade along +x, edge down, flat face toward -y; origin at the middle of the edge
knife = import_glb(os.path.join(SK, 'kitchen_knife/knife.glb'))
principal_align(knife)
lo, hi = ends(knife)
if lo[0] < hi[0]:                                     # the handle is the thick end: put it at -x
    knife.data.transform(Matrix.Rotation(math.pi, 4, 'Z'))
    lo, hi = hi, lo
mn, mx = bbox(knife)
handle_mid = lo[3]
blade = [v.co for v in knife.data.vertices if v.co.x > mn.x + (mx.x - mn.x) * 0.5]
if (handle_mid - min(p.z for p in blade)) < (max(p.z for p in blade) - handle_mid):   # edge must hang below the handle
    knife.data.transform(Matrix.Rotation(math.pi, 4, 'X'))
mn, mx = bbox(knife)
sc_ = 0.27 / (mx.x - mn.x)
knife.data.transform(Matrix.Scale(sc_, 4))
mn, mx = bbox(knife)
blade = [v.co for v in knife.data.vertices if v.co.x > mn.x + (mx.x - mn.x) * 0.45]
bx0 = min(p.x for p in blade); bx1 = max(p.x for p in blade)
edge_z = min(p.z for p in blade)
mid = (bx0 + bx1) / 2
knife.data.transform(Matrix.Translation(Vector((-mid, -(mn.y + mx.y) / 2, -edge_z))))
mn, mx = bbox(knife)
knife.name = knife.data.name = 'Knife_Mesh'
kroot = bpy.data.objects.new('Prop_Knife', None); sc.collection.objects.link(kroot)
kroot['kind'] = 'tool'; kroot['thick'] = round((mx.y - mn.y) / 2, 5); kroot['tip'] = round(mx.x, 5); kroot['butt'] = round(mn.x, 5)
kroot['spine'] = round(mx.z, 5)
knife.parent = kroot
bpy.ops.object.select_all(action='DESELECT'); knife.select_set(True); bpy.context.view_layer.objects.active = knife
bpy.ops.object.shade_smooth_by_angle(angle=math.radians(40))
kroot.location = (0.0, 0.2, 0)
print('KNIFE', [round(x, 4) for x in (mx - mn)], 'tris', len(knife.data.polygons))
export += [kroot, knife]

# spoon: bowl at +x, concave side up, lying on the table; origin under the bowl
spoon = import_glb(os.path.join(SK, 'silver_spoon/spoon.glb'))
principal_align(spoon)
mn, mx = bbox(spoon)
# the bowl is the wide end: measure width (in y after the thin axis went to y... here the flat spoon's width is z)
def width_at(lo_end):
    L = mx.x - mn.x
    sel = [v.co for v in spoon.data.vertices if (v.co.x < mn.x + L * 0.2 if lo_end else v.co.x > mx.x - L * 0.2)]
    return max(max(p.y for p in sel) - min(p.y for p in sel), max(p.z for p in sel) - min(p.z for p in sel))
if width_at(True) > width_at(False):
    spoon.data.transform(Matrix.Rotation(math.pi, 4, 'Z'))
mn, mx = bbox(spoon)
# lie it flat: the spoon's width should run along y, its thickness along z
P = [v.co for v in spoon.data.vertices if v.co.x > mx.x - (mx.x - mn.x) * 0.3]
wy = max(p.y for p in P) - min(p.y for p in P); wz = max(p.z for p in P) - min(p.z for p in P)
if wz > wy:
    spoon.data.transform(Matrix.Rotation(math.radians(90), 4, 'X'))
mn, mx = bbox(spoon)
# concave up: the bowl's middle sits lower than its rim
L = mx.x - mn.x
bowl = [v.co for v in spoon.data.vertices if v.co.x > mx.x - L * 0.3]
bcx = sum(p.x for p in bowl) / len(bowl); bcy = sum(p.y for p in bowl) / len(bowl)
centre = [p.z for p in bowl if abs(p.x - bcx) < L * 0.03 and abs(p.y - bcy) < L * 0.03]
rim = [p.z for p in bowl if abs(p.y - bcy) > (max(q.y for q in bowl) - bcy) * 0.85]
if centre and rim and sum(centre) / len(centre) > sum(rim) / len(rim):
    spoon.data.transform(Matrix.Rotation(math.pi, 4, 'X'))
mn, mx = bbox(spoon)
spoon.data.transform(Matrix.Scale(0.165 / (mx.x - mn.x), 4))
mn, mx = bbox(spoon)
L = mx.x - mn.x
bowl = [v.co for v in spoon.data.vertices if v.co.x > mx.x - L * 0.3]
bcx = sum(p.x for p in bowl) / len(bowl)
spoon.data.transform(Matrix.Translation(Vector((-bcx, -(mn.y + mx.y) / 2, -mn.z))))
mn, mx = bbox(spoon)
spoon.name = spoon.data.name = 'Spoon_Mesh'
sroot = bpy.data.objects.new('Prop_Spoon', None); sc.collection.objects.link(sroot)
sroot['kind'] = 'tool'; sroot['tip'] = round(mx.x, 5); sroot['end'] = round(mn.x, 5)
spoon.parent = sroot
bpy.ops.object.select_all(action='DESELECT'); spoon.select_set(True); bpy.context.view_layer.objects.active = spoon
bpy.ops.object.shade_smooth()
sroot.location = (0.0, 0.32, 0)
print('SPOON', [round(x, 4) for x in (mx - mn)], 'tris', len(spoon.data.polygons))
export += [sroot, spoon]


# ------------------------------------------------------------------ cream cheese: a soft block in crinkled foil
def crinkle(bm, amp, cell, seed):
    """Foil: sharp ridges where facets of a Voronoi pattern meet, plus a fine wrinkle."""
    off = Vector((seed * 7.1, seed * 3.3, seed * 1.7))
    bm.normal_update()
    for v in bm.verts:
        p = v.co / cell + off
        d = noise.voronoi(p, distance_metric='DISTANCE')[0]
        ridge = max(0.0, 1.0 - (d[1] - d[0]) * 3.2) ** 2
        fine = noise.noise(v.co * 900 + off) * 0.25
        v.co += v.normal * amp * (ridge + fine)


CHEESE = mat('CreamCheese', (0.83, 0.80, 0.69), 0.48, sheen=0.35)
FOIL = mat('Foil', (0.80, 0.81, 0.82), 0.3, metal=1.0)
FOIL_IN = mat('FoilPaper', (0.95, 0.95, 0.93), 0.55)
cr = bpy.data.objects.new('Prop_CreamCheese', None); sc.collection.objects.link(cr)
cr['kind'] = 'ingredient'; cr['ingredient'] = 'cream cheese'; cr['grams'] = 100
L_, D_, H_ = 0.074, 0.044, 0.027

def block(name, L, D, H, bev, sag, seed, m, levels=2):
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    for v in bm.verts:
        v.co = Vector((v.co.x * L, v.co.y * D, v.co.z * H + H / 2))
    bmesh.ops.bevel(bm, geom=bm.edges[:], offset=bev, segments=3, affect='EDGES', profile=0.5)
    bmesh.ops.subdivide_edges(bm, edges=bm.edges[:], cuts=2, use_grid_fill=True, smooth=0.0)
    me0 = bpy.data.meshes.new('tmp'); bm.to_mesh(me0); bm.free()
    t = bpy.data.objects.new('tmp', me0); sc.collection.objects.link(t)
    sm = t.modifiers.new('s', 'SUBSURF'); sm.levels = levels
    dg = bpy.context.evaluated_depsgraph_get()
    bm = bmesh.new(); bm.from_object(t, dg)
    bpy.data.objects.remove(t); bpy.data.meshes.remove(me0)
    rnd = random.Random(seed)
    for v in bm.verts:
        u, w = v.co.x / (L / 2), v.co.y / (D / 2)
        top = max(0.0, (v.co.z - H * 0.55) / (H * 0.45))
        # soft cheese slumps: the top edges round over, the sides belly out a touch low down
        edge = max(abs(u), abs(w)) ** 6
        v.co.z -= sag * top * edge
        belly = math.sin(math.pi * min(1.0, v.co.z / H)) * sag * 0.35
        v.co.x += belly * (1 if v.co.x > 0 else -1) * abs(u) ** 4
        v.co.y += belly * (1 if v.co.y > 0 else -1) * abs(w) ** 4
        v.co += Vector((noise.noise(v.co * 260 + Vector((seed, 0, 0))), noise.noise(v.co * 260 + Vector((0, seed, 0))), noise.noise(v.co * 260 + Vector((0, 0, seed))))) * 0.00018
    me_ = bpy.data.meshes.new(name); bm.to_mesh(me_); bm.free()
    o = bpy.data.objects.new(name, me_); sc.collection.objects.link(o)
    o.data.materials.append(m)
    for p in o.data.polygons: p.use_smooth = True
    return o

cheese = block('CreamCheese_Block', L_, D_, H_, 0.006, 0.0022, 3, CHEESE, levels=1)
cheese.parent = cr
# a few knife-smooth facets on the top from the factory wrap press, and the faint imprint of the foil seam
bm = bmesh.new(); bm.from_mesh(cheese.data)
for v in bm.verts:
    if v.co.z > H_ * 0.8:
        v.co.z += noise.noise(Vector((v.co.x * 180, v.co.y * 180, 5))) * 0.00022 - max(0, 0.0004 - abs(v.co.y - 0.004) * 0.05)
bm.to_mesh(cheese.data); bm.free()

# wrapped: foil hugging the block, the long seam folded over on top, the ends folded in like a parcel
def foil_wrap():
    o = block('CreamCheese_Wrap', L_ + 0.0012, D_ + 0.0012, H_ + 0.0008, 0.0052, 0.0016, 9, FOIL)
    o.data.materials.append(FOIL_IN)
    bm = bmesh.new(); bm.from_mesh(o.data)
    crinkle(bm, 0.0007, 0.009, 2)
    crinkle(bm, 0.00028, 0.0035, 4)
    bm.to_mesh(o.data); bm.free()
    o.parent = cr
    # the seam flap along the top: a crinkled strip lying slightly proud
    bm = bmesh.new()
    nxs, nys = 60, 8
    vs = [[bm.verts.new(Vector((-L_ / 2 + 0.002 + (L_ - 0.004) * i / nxs, -0.002 + 0.011 * j / nys, H_ + 0.0011 + 0.0006 * math.sin(math.pi * j / nys)))) for j in range(nys + 1)] for i in range(nxs + 1)]
    for i in range(nxs):
        for j in range(nys):
            bm.faces.new((vs[i][j], vs[i + 1][j], vs[i + 1][j + 1], vs[i][j + 1]))
    crinkle(bm, 0.0004, 0.005, 5)
    flap = bpy.data.meshes.new('CreamCheese_Seam'); bm.to_mesh(flap); bm.free()
    fo = bpy.data.objects.new('CreamCheese_Seam', flap); sc.collection.objects.link(fo)
    fo.data.materials.append(FOIL)
    sol = fo.modifiers.new('t', 'SOLIDIFY'); sol.thickness = 0.00012
    for p in fo.data.polygons: p.use_smooth = True
    fo.parent = o
    return o

wrap = foil_wrap()

# opened: the foil lies flat under the block, its four flaps folded back, still creased where it was folded
def foil_open():
    bm = bmesh.new()
    W, Dd = L_ + 2 * H_ + 0.03, D_ + 2 * H_ + 0.02
    nxs, nys = 80, 58
    vs = []
    for i in range(nxs + 1):
        row = []
        for j in range(nys + 1):
            x = -W / 2 + W * i / nxs; y = -Dd / 2 + Dd * j / nys
            # flaps lift a little where they were bent up the sides, curling back toward the table
            ox_ = max(0.0, abs(x) - L_ / 2); oy_ = max(0.0, abs(y) - D_ / 2)
            o_ = max(ox_, oy_)
            z = 0.00015 + 0.004 * math.sin(min(math.pi, o_ / (H_ * 0.9) * math.pi)) * (1 - o_ / (H_ * 2.2)) if o_ > 0 else 0.00015
            row.append(bm.verts.new(Vector((x, y, max(0.00015, z)))))
        vs.append(row)
    for i in range(nxs):
        for j in range(nys):
            bm.faces.new((vs[i][j], vs[i + 1][j], vs[i + 1][j + 1], vs[i][j + 1]))
    # creases along the fold lines of the block's footprint
    for v in bm.verts:
        for edge_ in (abs(v.co.x) - L_ / 2, abs(v.co.y) - D_ / 2):
            v.co.z += 0.0006 * math.exp(-(edge_ / 0.0012) ** 2)
    crinkle(bm, 0.0008, 0.01, 11)
    crinkle(bm, 0.0003, 0.004, 13)
    me_ = bpy.data.meshes.new('CreamCheese_Foil'); bm.to_mesh(me_); bm.free()
    o = bpy.data.objects.new('CreamCheese_Foil', me_); sc.collection.objects.link(o)
    o.data.materials.append(FOIL)
    sol = o.modifiers.new('t', 'SOLIDIFY'); sol.thickness = 0.00012
    for p in o.data.polygons: p.use_smooth = True
    o['hidden'] = 1
    o.parent = cr
    return o

foil = foil_open()
for o in (cheese, wrap, foil):
    bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.context.view_layer.objects.active = o
    bpy.ops.object.convert(target='MESH')
cr.location = (0.0, -0.15, 0)
export += [cr, cheese, wrap, foil] + list(wrap.children)
for o in list(wrap.children):
    bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.context.view_layer.objects.active = o
    bpy.ops.object.convert(target='MESH')

out = os.path.join(ROOT, 'public/assets/models/lemon.glb')
bpy.ops.wm.save_as_mainfile(filepath=os.path.join(ROOT, 'assets_src/lemon.blend'))
export_glb(out, export, export_vertex_color='ACTIVE')
print('LEMON_GLB', os.path.getsize(out))
