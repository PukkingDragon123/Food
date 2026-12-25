"""Fruit for the grape bear and the mango chick tarts -> public/assets/models/fruit.glb

  Prop_Muscat       one Shine Muscat grape: long oval, broad shoulder, stalk scar in a small dimple, faint flats where
                    its neighbours pressed on it. Origin at its middle, stalk end +z. Vertex colour: r scar, g meridian ribs.
  Prop_FreshMuscat  a heap of them with stalks in Poly Haven's wooden_bowl_02.
  Prop_MangoBlock0..2  thick cut blocks of ripe mango: knife-flat faces that lean a little, soft wet edges, fibres.
                    Origin at the middle of the base.
  Prop_MangoBall    a melon-baller scoop with its flat and its ragged lip, for the chick's bonnet.
  Prop_FreshMango   Sketchfab "Mango & Cut Half Mango Fruit" (kuroderuta, CC BY), whole and halved, on Poly Haven's
                    wooden_cutting_board with a row of cut blocks.
  Prop_PetalBlue / Prop_PetalOrange  cornflower florets, toothed at the tip.

run: blender -b --factory-startup --python tools/blender/build_fruit.py
"""
import bpy, bmesh, math, os, sys, random
from mathutils import Vector, Matrix, noise
sys.path.insert(0, os.path.dirname(__file__))
from blib import ROOT, export_glb

bpy.ops.wm.read_factory_settings(use_empty=True)
sc = bpy.context.scene
random.seed(23)
export = []


def imported(path):
    before = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=path)
    new = [o for o in bpy.data.objects if o not in before]
    for o in new:
        if o.type == 'MESH' and o.parent:
            mw = o.matrix_world.copy(); o.parent = None; o.matrix_world = mw
    meshes = [o for o in new if o.type == 'MESH' and len(o.data.polygons)]
    for o in [o for o in new if o not in meshes]: bpy.data.objects.remove(o, do_unlink=True)
    bpy.ops.object.select_all(action='DESELECT')
    for o in meshes: o.select_set(True)
    bpy.context.view_layer.objects.active = meshes[0]
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    return meshes


def bounds(o):
    P = [v.co for v in o.data.vertices]
    return Vector([min(p[i] for p in P) for i in range(3)]), Vector([max(p[i] for p in P) for i in range(3)])


def root(name, at, **tags):
    r = bpy.data.objects.new('Prop_' + name, None); sc.collection.objects.link(r); r.location = at
    for k, v in tags.items(): r[k] = v
    export.append(r)
    return r


def obj(name, bm, material, parent, smooth=True):
    me = bpy.data.meshes.new(name); bm.to_mesh(me); bm.free()
    o = bpy.data.objects.new(name, me); sc.collection.objects.link(o)
    if material: me.materials.append(material)
    for p in me.polygons: p.use_smooth = smooth
    o.parent = parent; export.append(o)
    return o


def plain(name, color, rough):
    m = bpy.data.materials.new(name); m.use_nodes = True
    b = m.node_tree.nodes['Principled BSDF']; b.inputs['Base Color'].default_value = (*color, 1); b.inputs['Roughness'].default_value = rough
    return m


def textured(name, folder, rough):
    m = plain(name, (1, 1, 1), rough); nt = m.node_tree; b = nt.nodes['Principled BSDF']
    d = nt.nodes.new('ShaderNodeTexImage'); d.image = bpy.data.images.load(os.path.join(folder, 'mango_flesh_diff.jpg'))
    n = nt.nodes.new('ShaderNodeTexImage'); n.image = bpy.data.images.load(os.path.join(folder, 'mango_flesh_nor.jpg')); n.image.colorspace_settings.name = 'Non-Color'
    nm = nt.nodes.new('ShaderNodeNormalMap'); nm.inputs['Strength'].default_value = 0.32
    nt.links.new(d.outputs[0], b.inputs['Base Color']); nt.links.new(n.outputs[0], nm.inputs['Color']); nt.links.new(nm.outputs[0], b.inputs['Normal'])
    return m


FLESH = textured('MangoFlesh', os.path.join(ROOT, 'assets_src/textures/mango_flesh'), 0.36)
SKIN, STALK = plain('MuscatSkin', (0.42, 0.5, 0.08), 0.3), plain('MuscatStalk', (0.30, 0.30, 0.09), 0.7)


# ------------------------------------------------------------------ Shine Muscat
def grape_bm(seed, L=0.0118, R=0.0104, nu=44, nv=30):
    """a profile turned round +z: the stalk shoulder is broad, the far end rounder; then flats, dents and ribs"""
    rnd = random.Random(seed)
    flats = [(Vector((math.cos(a), math.sin(a), rnd.uniform(-0.5, 0.4))).normalized(), rnd.uniform(0.93, 0.975)) for a in [rnd.uniform(0, 6.28) for _ in range(3)]]
    bm = bmesh.new(); cl = bm.loops.layers.color.new('Col'); col = {}
    rows = []
    for j in range(nv + 1):
        t = j / nv * math.pi                                            # 0 at the stalk
        z, r = math.cos(t), math.sin(t)
        r *= 1 + 0.045 * math.sin(t) * math.cos(t)                          # broader toward the stalk
        pit = math.exp(-(r / 0.13) ** 2) if z > 0 else 0.0
        tip = math.exp(-(r / 0.07) ** 2) if z < 0 else 0.0
        row = []
        for i in range(nu if 0 < j < nv else 1):
            a = i / nu * math.tau
            d = Vector((math.cos(a) * r, math.sin(a) * r, z))
            k = 1.0
            for n, h in flats:                                          # a soft plane where a neighbour leaned on it
                s = d.dot(n) - h
                if s > 0: k -= s * 0.75
            k += 0.006 * noise.noise(d * 2.1 + Vector((seed, 0, 0))) + 0.0022 * noise.noise(d * 6 + Vector((0, seed, 0)))
            p = Vector((d.x * R * k, d.y * R * k, (d.z - pit * 0.10 + tip * 0.02) * L * k))
            v = bm.verts.new(p); row.append(v)
            rib = 0.5 + 0.5 * math.sin(a * 9 + 2.2 * noise.noise(Vector((math.cos(a), math.sin(a), z)) * 1.7 + Vector((0, 0, seed))))
            col[v] = (min(1, pit * 1.3) if z > 0 else tip * 0.8, rib * r, 0, 1)
        rows.append(row)
    for j in range(nv):
        A, B = rows[j], rows[j + 1]
        for i in range(nu):
            i2 = (i + 1) % nu
            if len(A) == 1: bm.faces.new((A[0], B[i], B[i2]))
            elif len(B) == 1: bm.faces.new((A[i], B[0], A[i2]))
            else: bm.faces.new((A[i], B[i], B[i2], A[i2]))
    for f in bm.faces:
        for lp in f.loops: lp[cl] = col[lp.vert]
    return bm


r_m = root('Muscat', (0, 0, 0), kind='garnish', fruit='muscat')
grape = obj('Muscat_Mesh', grape_bm(3), SKIN, r_m)
variants = [grape.data] + []
for s in (8, 14):
    bm = grape_bm(s, L=0.0113 + s * 0.00004, R=0.0101)
    me = bpy.data.meshes.new('Muscat_V%d' % s); bm.to_mesh(me); bm.free(); me.materials.append(SKIN)
    for p in me.polygons: p.use_smooth = True
    variants.append(me)

bwl = imported(os.path.join(ROOT, 'assets_src/models/wooden_bowl_02/wooden_bowl_02.gltf'))[0]
bwl.name = bwl.data.name = 'Muscats_Bowl'
mn, mx = bounds(bwl); bwl.data.transform(Matrix.Scale(0.135 / (mx.x - mn.x), 4))
mn, mx = bounds(bwl); bwl.data.transform(Matrix.Translation(-Vector(((mn.x + mx.x) / 2, (mn.y + mx.y) / 2, mn.z))))
mn, mx = bounds(bwl)
hit = bwl.ray_cast(Vector((0, 0, mx.z + 0.05)), Vector((0, 0, -1))); floor_z = hit[1].z if hit[0] else mx.z * 0.3
r_ms = root('FreshMuscat', (0.3, 0, 0), kind='ingredient', ingredient='muscat')
bwl.parent = r_ms; export.append(bwl)


def stalk(at, d, L):
    """a green woody stalk: thin, swelling to a disc where the grape sat"""
    bm = bmesh.new(); q = d.to_track_quat('Z', 'Y'); bend = Vector((random.uniform(-1, 1), random.uniform(-1, 1), 0)) * 0.3; rings = []
    for k in range(9):
        t = k / 8; r = 0.0007 + 0.0011 * math.exp(-t * 9) + 0.0004 * t ** 3
        c = Vector((bend.x * t * t * L, bend.y * t * t * L, t * L))
        rings.append([bm.verts.new(at + q @ (c + Vector((math.cos(a) * r, math.sin(a) * r, 0)) * (1 + 0.15 * math.sin(a * 3 + k)))) for a in [i / 8 * math.tau for i in range(8)]])
    for A, B in zip(rings, rings[1:]):
        for i in range(8): bm.faces.new((A[i], A[(i + 1) % 8], B[(i + 1) % 8], B[i]))
    bm.faces.new(rings[-1]); bm.faces.new(rings[0][::-1])
    return bm


D, n = 0.0212, 0
for layer, (rmax, dz) in enumerate(((0.040, 0.0106), (0.038, 0.0262), (0.025, 0.0405))):
    off = (D * 0.5, D * 0.29)[layer - 1] if layer else 0.0
    for iy in range(-3, 4):
        for ix in range(-3, 4):
            x = (ix + (iy % 2) * 0.5) * D + off; y = iy * D * 0.866 + off * 0.5; rr = math.hypot(x, y)
            if rr > rmax: continue
            o = bpy.data.objects.new('Muscats_B%d' % n, variants[n % 3]); sc.collection.objects.link(o); n += 1
            o.parent = r_ms; export.append(o)
            d = Vector((random.uniform(-1, 1), random.uniform(-1, 1), random.uniform(0.0, 0.8))).normalized()
            o.rotation_euler = d.to_track_quat('Z', 'Y').to_euler(); s_ = random.uniform(0.92, 1.04); o.scale = (s_,) * 3
            o.location = (x + random.uniform(-0.001, 0.001), y + random.uniform(-0.001, 0.001), floor_z + dz + rr * rr * 2.4)
            if layer and random.random() < 0.5:
                obj('Muscats_Stalk%d' % n, stalk(Vector(o.location) + d * 0.0106 * s_, d, random.uniform(0.004, 0.008)), STALK, r_ms)
print('MUSCATS', n, 'floor', round(floor_z, 4))


# ------------------------------------------------------------------ mango
def flesh_uv(bm, tile=0.026, du=0.0, dv=0.0):
    """box projection, fibres running up the block"""
    uv = bm.loops.layers.uv.new('UVMap')
    for f in bm.faces:
        n = f.normal; ax = max(range(3), key=lambda i: abs(n[i]))
        for lp in f.loops:
            p = lp.vert.co
            u, v = ((p.y, p.z), (p.x, p.z), (p.x, p.y))[ax]
            lp[uv].uv = (u / tile + du + ax * 0.37, v / tile + dv)


def block_bm(seed, W, DD, HH):
    """knife cuts: six planes, none quite square, the edges softened by juice; one corner keeps the fruit's round back"""
    rnd = random.Random(seed)
    bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1.0)
    for v in bm.verts:
        v.co = Vector((v.co.x * W, v.co.y * DD, (v.co.z + 0.5) * HH))
        v.co += Vector((rnd.uniform(-1, 1) * 0.0008, rnd.uniform(-1, 1) * 0.0007, (rnd.uniform(-1, 1) * 0.0010 if v.co.z > 0.001 else 0)))
    bmesh.ops.bevel(bm, geom=list(bm.edges), offset=0.0010, segments=3, profile=0.62, affect='EDGES')
    bmesh.ops.triangulate(bm, faces=[f for f in bm.faces if len(f.verts) > 4])
    bmesh.ops.subdivide_edges(bm, edges=[e for e in bm.edges if e.calc_length() > 0.003], cuts=9, use_grid_fill=True)
    bm.normal_update()
    N = {v: v.normal.copy() for v in bm.verts}
    for v in bm.verts:
        p = v.co; s = Vector((seed * 3.1, 0, 0))
        fib = noise.noise(Vector((p.x * 900, p.y * 900, p.z * 90)) + s)                    # the knife drags along the fibres
        low = noise.noise(p * 130 + s)
        back = max(0.0, (p.x / W + p.y / DD) - 0.62) * 0.006                              # the round of the cheek
        v.co += N[v] * (fib * 0.00011 + low * 0.00038) - Vector((p.x, p.y, 0)).normalized() * back
    bm.normal_update()
    flesh_uv(bm, du=rnd.random(), dv=rnd.random())
    return bm


blocks = []
for i, (w, d, h) in enumerate(((0.0196, 0.0142, 0.0262), (0.0208, 0.0138, 0.0250), (0.0186, 0.0146, 0.0270))):
    r = root('MangoBlock%d' % i, (0.6 + i * 0.05, 0, 0), kind='garnish', fruit='mango')
    blocks.append(obj('MangoBlock_Mesh%d' % i, block_bm(5 + i * 7, w, d, h), FLESH, r))

# a melon-baller scoop: most of a ball, the flat it was cut from, a torn lip
bm = bmesh.new(); bmesh.ops.create_icosphere(bm, subdivisions=5, radius=0.0078)
for v in bm.verts:
    d = v.co.normalized(); r = 0.0078 * (1 + 0.012 * noise.noise(d * 3) + 0.006 * noise.noise(Vector((d.x * 14, d.y * 14, d.z * 3))))
    z = d.z * r; lip = 0.0004 * noise.noise(d * 9)
    v.co = Vector((d.x * r, d.y * r, max(z, -0.0052 + lip) + 0.0052))
bm.normal_update(); flesh_uv(bm, tile=0.02)
obj('MangoBall_Mesh', bm, FLESH, root('MangoBall', (0.8, 0, 0), kind='garnish', fruit='mango'))

r_fm = root('FreshMango', (1.0, 0, 0), kind='ingredient', ingredient='mango')
brd = imported(os.path.join(ROOT, 'assets_src/models/wooden_cutting_board/wooden_cutting_board.gltf'))
bpy.ops.object.select_all(action='DESELECT')
for o in brd: o.select_set(True)
bpy.context.view_layer.objects.active = brd[0]
if len(brd) > 1: bpy.ops.object.join()
brd = bpy.context.view_layer.objects.active; brd.name = brd.data.name = 'Mangos_Board'
mn, mx = bounds(brd); print('BOARD', [round(mx[i] - mn[i], 3) for i in range(3)])
if mx.y - mn.y > mx.x - mn.x: brd.data.transform(Matrix.Rotation(math.pi / 2, 4, 'Z')); mn, mx = bounds(brd)
brd.data.transform(Matrix.Scale(0.235 / (mx.x - mn.x), 4)); mn, mx = bounds(brd)
brd.data.transform(Matrix.Translation(-Vector(((mn.x + mx.x) / 2, (mn.y + mx.y) / 2, mn.z)))); mn, mx = bounds(brd)
top = max(v.co.z for v in brd.data.vertices); hit = brd.ray_cast(Vector((0.02, 0, top + 0.05)), Vector((0, 0, -1))); top = hit[1].z if hit[0] else top
brd.parent = r_fm; export.append(brd)
for o in imported(os.path.join(ROOT, 'assets_src/sketchfab/mango_cut/mango_cut.glb')):
    half = 'Half' in o.name
    o.modifiers.new('d', 'DECIMATE').ratio = 9000 / len(o.data.polygons)
    bpy.context.view_layer.objects.active = o; bpy.ops.object.modifier_apply(modifier='d')
    mn, mx = bounds(o); L = max(mx[i] - mn[i] for i in range(3))
    o.data.transform(Matrix.Translation(-(mn + mx) / 2)); o.data.transform(Matrix.Scale(0.098 / L, 4)); mn, mx = bounds(o)
    o.data.transform(Matrix.Translation((0, 0, -mn.z)))
    o.name = o.data.name = 'Mangos_Half' if half else 'Mangos_Whole'
    o.location = (-0.052, 0.022, top - 0.0008) if not half else (-0.040, -0.052, top - 0.0006)
    o.rotation_euler = (0, 0, 0.5 if not half else -0.25)
    for p in o.data.polygons: p.use_smooth = True
    for m in o.data.materials: m.name = 'MangoHalf' if half else 'MangoSkin'
    o.parent = r_fm; export.append(o)
k = 0
for (x, y, up) in [(0.030 + i * 0.0235, 0.036 - j * 0.0215, 0) for j in range(3) for i in range(3)] + [(0.041, 0.024, 1), (0.066, 0.004, 1)]:
    o = bpy.data.objects.new('Mangos_B%d' % k, blocks[k % 3].data); sc.collection.objects.link(o); k += 1
    o.parent = r_fm; export.append(o)
    # lying on their long side as they fell from the knife; the last two on top of the others
    o.rotation_euler = (math.pi / 2, 0, random.uniform(-0.22, 0.22) + (0.5 if up else 0))
    o.location = (x + random.uniform(-0.001, 0.001), y + 0.013, top + 0.0071 + up * 0.0141)

# ------------------------------------------------------------------ cornflower florets
def petal(name, color, L, Wd, at):
    """one ray floret: a narrow tube flaring to three pointed teeth, creased down the middle and curling back"""
    m = plain(name, color, 0.75); bm = bmesh.new(); nu, nv = 13, 16; rows = []
    for j in range(nv + 1):
        t = j / nv; w = Wd * (0.14 + 0.86 * t ** 1.5); row = []
        for i in range(nu):
            u = i / (nu - 1) * 2 - 1
            tooth = 0.30 * abs(math.sin(u * math.pi * 1.5)) if True else 0        # three points
            x = u * w / 2; ln = L * t * (1 - (tooth * t ** 5))
            cup = (1 - t) * 0.5 * Wd * u * u * 0.5 + 0.0002 * math.cos(u * 9.4) * t
            curl = -0.35 * L * t ** 2.4 + 0.02 * L * math.sin(t * 7 + u * 2)
            row.append(bm.verts.new((x, ln, cup + curl)))
        rows.append(row)
    for A, B in zip(rows, rows[1:]):
        for i in range(nu - 1): bm.faces.new((A[i], A[i + 1], B[i + 1], B[i]))
    return obj(name + '_Mesh', bm, m, root(name, at, kind='garnish'))


petal('PetalBlue', (0.035, 0.045, 0.30), 0.0088, 0.0036, (1.3, 0, 0))
petal('PetalOrange', (0.72, 0.17, 0.012), 0.0105, 0.0024, (1.35, 0, 0))

bpy.ops.wm.save_as_mainfile(filepath=os.path.join(ROOT, 'assets_src/fruit.blend'))
out = os.path.join(ROOT, 'public/assets/models/fruit.glb')
export_glb(out, export, export_vertex_color='ACTIVE')
print('FRUIT exported', os.path.getsize(out))
