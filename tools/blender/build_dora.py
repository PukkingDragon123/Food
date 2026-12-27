"""Dorayaki kit -> public/assets/models/dora.glb

  Prop_Griddle  a round cast-iron griddle with a low rolled lip and two loop handles; `surface` is the cooking face, `radius` how far it is flat
  Prop_Ladle    steel cup on a long flat handle with a wooden grip; origin at the bottom of the cup, `lip` the point it pours from, `rim` its height
  Prop_Turner   thin steel blade with three slots, riveted into a wooden grip; origin under the middle of the blade, which points along -z

run: blender -b --factory-startup --python tools/blender/build_dora.py  [-- look out.png]
"""
import bpy, bmesh, math, os, sys
from mathutils import Vector, Matrix, noise
sys.path.insert(0, os.path.dirname(__file__))
from blib import ROOT, reset, lathe, tube, mat, export_glb, box_uv, _finish
reset(); sc = bpy.context.scene
IRON = mat('CastIron', tex='cast_iron', normal=0.9); STEEL = mat('BrushedSteel', tex='brushed_steel', normal=0.6); WOOD = mat('GripWood', tex='teak_veneer', normal=0.8, tint=(0.80, 0.62, 0.50)); BRASS = mat('Rivet', (0.62, 0.47, 0.24), 0.36, 1.0)
export = []
def root(name, at, **tags):
    r = bpy.data.objects.new('Prop_' + name, None); sc.collection.objects.link(r); r.location = at
    for k, v in tags.items(): r[k] = v
    export.append(r); return r
def own(r, *obs):
    for o in obs: o.parent = r; export.append(o)
def arc(cx, cz, r, a0, a1, n): return [(cx + r * math.cos(math.radians(a0 + (a1 - a0) * i / n)), cz + r * math.sin(math.radians(a0 + (a1 - a0) * i / n))) for i in range(n + 1)]
def join(name, *obs):
    bpy.ops.object.select_all(action='DESELECT')
    for o in obs: o.select_set(True)
    bpy.context.view_layer.objects.active = obs[0]; bpy.ops.object.convert(target='MESH'); bpy.ops.object.join(); o = bpy.context.view_layer.objects.active; o.name = o.data.name = name; return o

# ---- griddle: 25 cm, flat, seasoned black; the lip only just keeps a cake in
r = root('Griddle', (0, 0, 0), kind='tool', tool='griddle', surface=0.0072, radius=0.112)
prof = [(0.0005, 0.0012), (0.060, 0.0012), (0.092, 0.0012)] + arc(0.092, 0.0002, 0.0022, 60, 0, 3) + arc(0.0975, 0.0002, 0.0022, 180, 120, 3) + [(0.108, 0.0021)] + arc(0.1175, 0.0125, 0.0100, -88, -12, 9) + arc(0.1262, 0.0148, 0.0024, -20, 190, 9) + arc(0.1125, 0.0147, 0.0075, 0, -90, 8) + [(0.090, 0.0072), (0.060, 0.0072), (0.030, 0.0072), (0.0005, 0.0072)]
body = lathe('Griddle_Body', prof, (0, 0, 0), IRON, steps=128, smooth=50); box_uv(body, 0.11); loops = []
for sx in (-1, 1):
    pts = [(sx * (0.1215 + 0.026 * math.sin(t) ** 0.8), 0.036 * -math.cos(t), 0.0118 + 0.0035 * math.sin(t)) for t in [math.pi * i / 14 for i in range(15)]]
    h = tube('L', pts, 0.0052, IRON, res=4, bevel_res=5); bpy.ops.object.select_all(action='DESELECT'); h.select_set(True); bpy.context.view_layer.objects.active = h; bpy.ops.object.convert(target='MESH'); h = bpy.context.view_layer.objects.active; h.data.transform(Matrix.Diagonal((1, 1, 0.80, 1))); h.data.transform(Matrix.Translation((0, 0, 0.0026))); box_uv(h, 0.11); loops.append(h)
g = join('Griddle_Mesh', body, *loops)
for v in g.data.vertices: v.co.z += 0.0006 * noise.noise(v.co * 22) if v.co.xy.length > 0.115 else 0          # a sand casting, never quite true
own(r, g)

def grip(name, length, w, t, at, rot):
    """a riveted grip: two scales of wood, thicker in the palm, rounded all over"""
    bm = bmesh.new(); NS, NA = 40, 28; rows = []
    for i in range(NS + 1):
        u = i / NS; e = min(1, math.sin(math.pi * min(1, max(0.0, u))) ** 0.16) if 0 < u < 1 else 0.0; k = 0.86 + 0.20 * math.sin(math.pi * u * 0.92 + 0.35) ** 2 + 0.10 * u; row = []
        for j in range(NA):
            a = 2 * math.pi * j / NA; c, s = math.cos(a), math.sin(a); sq = 0.62; x = abs(c) ** sq * math.copysign(1, c) * w * k * e; z = abs(s) ** sq * math.copysign(1, s) * t * (0.92 + 0.16 * k - 0.1) * e; row.append(bm.verts.new((x, -u * length, z)))
        rows.append(row)
    for i in range(NS):
        for j in range(NA): bm.faces.new((rows[i][j], rows[i + 1][j], rows[i + 1][(j + 1) % NA], rows[i][(j + 1) % NA]))
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5); bmesh.ops.recalc_face_normals(bm, faces=bm.faces); me = bpy.data.meshes.new(name); bm.to_mesh(me); bm.free(); o = bpy.data.objects.new(name, me); sc.collection.objects.link(o); _finish(o, WOOD, 0, 2, 50)
    uv = me.uv_layers.new(name='UVMap').data if not me.uv_layers else me.uv_layers[0].data
    for p in me.polygons:
        for li in p.loop_indices: co = me.vertices[me.loops[li].vertex_index].co; uv[li].uv = (0.12 + co.x * 5 + co.z * 3, co.y * 5)
    M = Matrix.Translation(at) @ Matrix.Rotation(rot, 4, 'X'); me.transform(M); riv = []
    for u in (0.16, 0.80):
        q = lathe('R', [(0.0001, -t * 1.10), (0.0022, -t * 1.10), (0.0026, -t * 1.06), (0.0026, t * 1.06), (0.0022, t * 1.10), (0.0001, t * 1.10)], (0, 0, 0), BRASS, steps=18); q.data.transform(M @ Matrix.Translation((0, -u * length, 0))); riv.append(q)
    return [o] + riv

def strap(name, pts, w, t, m=STEEL):
    """a flat bar along pts [(y, z, half width)], edges eased"""
    bm = bmesh.new(); rows = []
    for i, (y, z, hw) in enumerate(pts):
        a, b = pts[max(0, i - 1)], pts[min(len(pts) - 1, i + 1)]; d = Vector((b[0] - a[0], b[1] - a[1])).normalized(); n = Vector((-d.y, d.x)); n = n if n.y > 0 else -n; e = min(hw, t); row = []
        for x, k in ((-hw, 0), (-hw + e * .6, .5), (hw - e * .6, .5), (hw, 0), (hw - e * .6, -.5), (-hw + e * .6, -.5)): row.append(bm.verts.new((x, y + n.x * k * t, z + n.y * k * t)))
        rows.append(row)
    for i in range(len(rows) - 1):
        for j in range(6): bm.faces.new((rows[i][j], rows[i][(j + 1) % 6], rows[i + 1][(j + 1) % 6], rows[i + 1][j]))
    bm.faces.new(rows[0]); bm.faces.new(rows[-1]); bmesh.ops.recalc_face_normals(bm, faces=bm.faces); me = bpy.data.meshes.new(name); bm.to_mesh(me); bm.free(); o = bpy.data.objects.new(name, me); sc.collection.objects.link(o); _finish(o, m, 0, 2, 40); box_uv(o, 0.14); return o

# ---- ladle: a cup that holds one cake, the handle standing up from its back edge toward you
RC, HC = 0.0335, 0.0250
r = root('Ladle', (0.3, 0, 0), kind='tool', tool='ladle', rim=HC, radius=RC, lip=[0.0, HC, -RC])
cup = [(0.0003, 0)] + [(RC * math.sin(a), HC * (1 - math.cos(a) ** 1.0)) for a in [math.pi / 2 * i / 16 for i in range(1, 17)]] + arc(RC + 0.0004, HC, 0.0009, 0, 180, 5) + [((RC - 0.0009) * math.sin(a), 0.0009 + (HC - 0.0009) * (1 - math.cos(a))) for a in [math.pi / 2 * (1 - i / 16) for i in range(1, 17)]]
c = lathe('C', cup, (0, 0, 0), STEEL, steps=72, smooth=60); box_uv(c, 0.14)
path = [(-RC + 0.0045, HC - 0.0085, .0085), (-RC - 0.0004, HC - 0.004, .0085), (-RC - 0.0035, HC + 0.004, .0078), (-RC - 0.009, HC + 0.020, .0062)] + [(-RC - 0.009 - 0.055 * t, HC + 0.020 + 0.118 * t, .0056) for t in (.1, .3, .5, .7, .9, 1)]
st = strap('S', path, 0, 0.0017); a = math.atan2(0.118, 0.055)
gr = grip('G', 0.088, 0.0088, 0.0058, (0, path[-1][0] + 0.004, path[-1][1] - 0.008), -a); own(r, join('Ladle_Mesh', c, st, *gr))

# ---- turner: the blade is thin enough to slide under a cake that is only just set
r = root('Turner', (0.6, 0, 0), kind='tool', tool='turner', half=0.037, length=0.086)
W, L, T = 0.074, 0.086, 0.0011; bm = bmesh.new(); NX, NY = 37, 43; V = {}
for sgn in (1, -1):
    for i in range(NX + 1):
        for j in range(NY + 1):
            u, v = i / NX - 0.5, j / NY; taper = 1 - 0.16 * (1 - v) ** 1.6; e = T * 0.5 * (0.35 + 0.65 * min(1, (1 - v) * 7)) * min(1, 0.25 + 6 * (0.5 - abs(u)))
            V[sgn, i, j] = bm.verts.new((u * W * taper, (v - 0.5) * L - 0.006 * (abs(u) * 2) ** 4 * (1 if v > .5 else -0.6) * abs(v - .5) * 2, 0.0008 + 0.0024 * (1 - v) ** 2.2 + 0.0007 * (abs(u) * 2) ** 3 + sgn * e))
hole = lambda i, j: any(abs((i + 0.5) / NX - 0.5 - c_) < 0.030 and 0.20 < (j + 0.5) / NY < 0.80 for c_ in (-0.22, 0.0, 0.22))
for i in range(NX):
    for j in range(NY):
        if hole(i, j): continue
        q = lambda s: [V[s, i, j], V[s, i + 1, j], V[s, i + 1, j + 1], V[s, i, j + 1]]; bm.faces.new(q(1)); bm.faces.new(q(-1)[::-1])
        for (di, dj, a_, b_) in ((-1, 0, (i, j + 1), (i, j)), (1, 0, (i + 1, j), (i + 1, j + 1)), (0, -1, (i, j), (i + 1, j)), (0, 1, (i + 1, j + 1), (i, j + 1))):
            I, J = i + di, j + dj
            if not (0 <= I < NX and 0 <= J < NY) or hole(I, J): bm.faces.new((V[1, *a_], V[-1, *a_], V[-1, *b_], V[1, *b_]))
for v in [v for v in bm.verts if not v.link_faces]: bm.verts.remove(v)
bmesh.ops.recalc_face_normals(bm, faces=bm.faces); me = bpy.data.meshes.new('B'); bm.to_mesh(me); bm.free(); bl = bpy.data.objects.new('B', me); sc.collection.objects.link(bl); _finish(bl, STEEL, 0, 2, 40); box_uv(bl, 0.14)
y0 = -L / 2; path = [(y0 + 0.012, 0.0036, .0085), (y0 + 0.002, 0.0040, .0080), (y0 - 0.008, 0.0085, .0062), (y0 - 0.020, 0.0200, .0052)] + [(y0 - 0.020 - 0.062 * t, 0.0200 + 0.046 * t, .0050) for t in (.15, .4, .7, 1)]
st = strap('S', path, 0, 0.0019); a = math.atan2(0.046, 0.062)
gr = grip('G', 0.112, 0.0098, 0.0066, (0, path[-1][0] + 0.010, path[-1][1] - 0.0075), -a); own(r, join('Turner_Mesh', bl, st, *gr))
out = os.path.join(ROOT, 'public/assets/models/dora.glb')
for o in export: o.location = o.location
if 'look' in sys.argv:
    sc.render.engine = 'CYCLES'; sc.cycles.samples = 40; sc.cycles.use_denoising = True; sc.render.resolution_x, sc.render.resolution_y = 1400, 640; sc.view_settings.view_transform = 'AgX'
    w = bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True; e = w.node_tree.nodes.new('ShaderNodeTexEnvironment'); hd = os.path.join(ROOT, 'assets_src/hdri'); e.image = bpy.data.images.load(os.path.join(hd, sorted(f for f in os.listdir(hd) if f.endswith(('hdr', 'exr')))[0])); w.node_tree.links.new(e.outputs[0], w.node_tree.nodes['Background'].inputs[0]); w.node_tree.nodes['Background'].inputs[1].default_value = 0.7
    for n, p in (('Prop_Griddle', (0, 0, 0)), ('Prop_Ladle', (0.24, -0.02, 0)), ('Prop_Turner', (0.37, 0.05, 0))): bpy.data.objects[n].location = p
    bpy.ops.mesh.primitive_plane_add(size=2); bpy.context.object.data.materials.append(mat('T', tex='wood_table_worn')); box_uv(bpy.context.object, 1.5)
    l = bpy.data.objects.new('k', bpy.data.lights.new('k', 'AREA')); l.data.energy = 9; l.data.size = 0.5; l.location = (-0.5, 0.5, 0.7); l.rotation_euler = (l.location * -1).to_track_quat('-Z', 'Y').to_euler(); sc.collection.objects.link(l)
    c = bpy.data.objects.new('c', bpy.data.cameras.new('c')); c.location = (0.17, -0.62, 0.50); c.rotation_euler = (Vector((0.17, 0, 0.02)) - c.location).to_track_quat('-Z', 'Y').to_euler(); c.data.lens = 48; sc.collection.objects.link(c); sc.camera = c; sc.render.filepath = sys.argv[-1]; bpy.ops.render.render(write_still=True)
else: export_glb(out, export); print('DORA_GLB', os.path.getsize(out) // 1024, 'KB')
