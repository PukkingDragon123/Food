"""Kuma's bees: round as a bun, felted, chocolate eyes; and what drips behind them.   blender -b --factory-startup --python tools/blender/build_bee.py [-- shot out.png]
Nodes: Bee (body, faces +Y in Blender, back up +Z, 1 unit = 1 cm), Bee_WingL / Bee_WingR (origin at the shoulder), Bee_Pail, Drop (origin at its top, 1 long), Thread (1 long, hangs down)
"""
import bpy, bmesh, math, os, sys, random
sys.path.insert(0, os.path.dirname(__file__))
import blib
from blib import ROOT, reset, mat, link, export_glb, mesh_obj, tube, lathe
from craft import join
from mathutils import Vector as V, Matrix, noise
A = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []; R = random.Random(7); reset(); pi, tau, sin, cos = math.pi, math.tau, math.sin, math.cos
sm = lambda x, a, b: (lambda t: t * t * (3 - 2 * t))(min(1, max(0, (x - a) / (b - a)))); mix = lambda a, b, t: tuple(p + (q - p) * t for p, q in zip(a, b))
HONEY, CREAM, CHOC, BLUSH = (.96, .66, .16), (.99, .87, .58), (.165, .078, .043), (.93, .46, .26)
felt = mat('Felt', (1, 1, 1), 1.0); wing = mat('Wing', (1, 1, 1), .5); wood = mat('Wood', (.62, .40, .20), .8); hon = mat('Honey', (.96, .55, .08), .15)
def vc(o, fn):
    me = o.data; ca = me.color_attributes.get('Color') or me.color_attributes.new('Color', 'BYTE_COLOR', 'CORNER')
    for l in me.loops: ca.data[l.index].color_srgb = (*[min(1, max(0, x)) for x in fn(me.vertices[l.vertex_index].co)], 1)
    return o
def blob(name, c, r, fn, u=26, v=18, wob=.02):
    bm = bmesh.new(); bmesh.ops.create_uvsphere(bm, u_segments=u, v_segments=v, radius=1, matrix=Matrix.Rotation(pi / 2, 4, 'X'))
    for q in bm.verts: k = 1 + wob * noise.noise(q.co * 3.1 + V(c)); q.co = V((q.co.x * r[0], q.co.y * r[1], q.co.z * r[2])) * k + V(c)
    o = mesh_obj(name, bm); o.data.materials.append(felt); o.data.polygons.foreach_set('use_smooth', [True] * len(o.data.polygons)); return vc(o, fn)
# plump behind, with two bands of chocolate; its tip a small round bump
def band(p): t = -p.y; k = 1 + .10 * noise.noise(p * 9); w = .035 * noise.noise(p * 5); s = max(sm(t + w, .62, .70) * (1 - sm(t + w, 1.02, 1.10)), sm(t + w, 1.46, 1.54) * (1 - sm(t + w, 1.80, 1.88))); return tuple(x * k for x in mix(mix(HONEY, CREAM, .25 * sm(p.z, .1, .9)), CHOC, s))
ob = [blob('abdomen', (0, -1.05, -.10), (.98, 1.16, .92), band, 30, 22), blob('sting', (0, -2.18, -.16), (.13, .16, .13), lambda p: CHOC, 10, 8)]
FACE = V((0, .92, .10)); FR = (.86, .74, .80)
ob.append(blob('head', FACE, FR, lambda p: tuple(x * (1 + .08 * noise.noise(p * 9)) for x in mix(mix(HONEY, CREAM, .86), BLUSH, .55 * (max(0, 1 - ((abs(p.x) - .54) ** 2 + (p.z + .10) ** 2) / .030)) * (p.y > 1)))))
on = lambda x, z, k=1.0: FACE + V((x, FR[1] * math.sqrt(max(0, 1 - (x / FR[0]) ** 2 - (z / FR[2]) ** 2)), z)) * k
# the face everybody here has: two dots and a short straight line
def flat(name, pts, c=CHOC, lift=.022):
    bm = bmesh.new(); m = bm.verts.new(on(sum(p[0] for p in pts) / len(pts), sum(p[1] for p in pts) / len(pts)) + V((0, lift, 0))); r = [bm.verts.new(on(*p) + V((0, lift, 0))) for p in pts]; 
    for i in range(len(r)): bm.faces.new((m, r[i], r[(i + 1) % len(r)]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces); o = mesh_obj(name, bm); o.data.materials.append(felt)
    if sum(p.normal.y for p in o.data.polygons) < 0: o.data.flip_normals()
    return vc(o, lambda p: c)
for s in (-1, 1): ob.append(flat('eye', [(s * .30 + cos(a / 16 * tau) * .102, .10 + sin(a / 16 * tau) * .128) for a in range(16)]))
ob.append(flat('mouth', [(cos(a / 12 * tau) * .145, -.115 + sin(a / 12 * tau) * .034) for a in range(12)]))
def tufts(n, at, L, w, c, bend=.3, sweep=.7):
    """felt that has been combed: short hairs, each its own way"""
    bm = bmesh.new(); cl = bm.loops.layers.color.new('Color')
    for i in range(n):
        p, d = at(); d = (d + V((R.random() - .5, R.random() - .5, R.random() - .5)) * .5 + V((0, -sweep, 0))).normalized(); s = d.cross(V((R.random(), R.random(), R.random() + .1))).normalized(); l = L * (.6 + .7 * R.random()); q = [bm.verts.new(p + s * w), bm.verts.new(p - s * w), bm.verts.new(p + d * l * .6 - s * w * .7 - V((0, 0, bend * l * .2))), bm.verts.new(p + d * l - V((0, 0, bend * l)))]; k = .82 + .3 * R.random(); col = c(p)
        f = bm.faces.new((q[0], q[1], q[2], q[3])); f.smooth = True
        for l_, t in zip(f.loops, (.74, .74, 1, 1.12)): l_[cl] = (*[min(1, x * k * t) for x in col], 1)
    o = mesh_obj('tuft', bm); o.data.materials.append(felt); return o
def collar(): a = R.random() * tau; r = .60 + .20 * R.random(); y = .10 + .42 * R.random(); return V((cos(a) * r * .98, y, sin(a) * r * .94 + .02)), V((cos(a), .25 + .5 * (y - .3), sin(a)))
def back(): a = R.random() * tau; b = R.random() * 2 - 1; e = math.sqrt(1 - b * b); d = V((cos(a) * e, b, sin(a) * e)); return V((d.x * .97, -1.05 + d.y * 1.14, -.10 + d.z * .91)), d
def crown(): a = R.random() * tau; b = R.random() * .9 + .1; d = V((cos(a) * math.sqrt(1 - b * b), -.35 * R.random(), b)); return FACE + V((d.x * .84, d.y * .7, d.z * .78)), d
ob += [blob('thorax', (0, .18, .02), (.80, .56, .78), lambda p: CREAM, 20, 12), tufts(640, collar, .30, .034, lambda p: CREAM), tufts(900, back, .15, .034, lambda p: band(p), .1, 1.5), tufts(150, crown, .16, .028, lambda p: mix(HONEY, CREAM, .55), .1, 1.6)]
for s in (-1, 1):
    ob.append(vc(tube('feeler', [(s * .20, 1.18, .80), (s * .28, 1.34, 1.10), (s * .42, 1.56, 1.22), (s * .50, 1.72, 1.16)], .030, felt, bevel_res=2, res=4), lambda p: CHOC)); ob.append(blob('knob', (s * .51, 1.74, 1.15), (.085, .085, .085), lambda p: CHOC, 10, 8))
    for y, z in ((.42, -.62), (.10, -.70), (-.24, -.68)): ob.append(vc(tube('leg', [(s * .34, y, z + .06), (s * .50, y + .02, z - .16), (s * .50, y + .08, z - .36)], .075, felt, bevel_res=2, res=3), lambda p: CHOC)); ob.append(blob('foot', (s * .50, y + .10, z - .38), (.10, .13, .075), lambda p: CHOC, 10, 6))
for o in ob: blib.apply_mods(o); mw = o.matrix_world.copy(); o.data.transform(mw); o.matrix_world = Matrix()
for o in ob:
    if o.type == 'CURVE': bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.context.view_layer.objects.active = o; bpy.ops.object.convert(target='MESH')
bee = join(ob, 'Bee')
def wingset(s):                                                              # two leaves of paper a side, veins by uv
    bm = bmesh.new(); ul = bm.loops.layers.uv.new('UVMap')
    for L, w, a0, dz in ((2.05, .62, .28, .02), (1.35, .48, -.42, -.02)):
        n = 12; mid = [V((s * cos(a0) * L * t, sin(a0) * L * t, dz + .10 * sin(t * pi))) for t in [i / n for i in range(n + 1)]]; nr = V((-s * sin(a0), cos(a0), 0)); g = []
        for i, p in enumerate(mid): t = i / n; h = w * sin(pi * min(1, t ** .62 * .96 + .02)) ** .8; g.append([bm.verts.new(p + nr * h * k * (.62 if k < 0 else .5) * 1.1) for k in (-1, 0, 1)])
        for i in range(n):
            for k in range(2):
                f = bm.faces.new((g[i][k], g[i][k + 1], g[i + 1][k + 1], g[i + 1][k])); f.smooth = True
                for l, (x, y) in zip(f.loops, ((i, k), (i, k + 1), (i + 1, k + 1), (i + 1, k))): l[ul].uv = (y / 2, x / n)
    o = mesh_obj('Bee_Wing' + ('L' if s < 0 else 'R'), bm); o.data.materials.append(wing); o.location = (s * .30, .02, .74); return o
WL, WR = wingset(-1), wingset(1)
pl = lathe('pail', [(0, -1.0), (.34, -1.0), (.42, -.42), (.38, -.42), (.33, -.62), (0, -.60)], (0, 0, 0), wood, 18, smooth=40); fl = lathe('fill', [(0, -.555), (.20, -.56), (.345, -.60)], (0, 0, 0), hon, 18, smooth=60); hd = tube('string', [(-.40, 0, -.45), (-.22, 0, -.12), (0, 0, 0), (.22, 0, -.12), (.40, 0, -.45)], .022, wood, bevel_res=1, res=4); hoop = lathe('hoop', [(.375, -.80), (.40, -.80), (.405, -.72), (.382, -.72)], (0, 0, 0), wood, 18)
for o in (pl, fl, hd, hoop):
    blib.apply_mods(o); bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.context.view_layer.objects.active = o; bpy.ops.object.convert(target='MESH')
    vc(o, lambda p, o=o: (.98, .60, .10) if o is fl else (.58, .44, .28) if o is hd else (.40, .25, .12) if o is hoop else tuple(x * (1 + .3 * noise.noise(V((math.atan2(p.y, p.x) * 4, 0, 1)))) for x in (.80, .58, .34))); o.data.materials.clear(); o.data.materials.append(felt)
pail = join([pl, fl, hd, hoop], 'Bee_Pail'); pail.location = (4, 0, 0)
dr = lathe('Drop', [(0, 0), (.035, -.04), (.055, -.14), (.09, -.30), (.17, -.50), (.255, -.70), (.27, -.80), (.22, -.92), (.12, -.985), (0, -1)], (6, 0, 0), hon, 14, smooth=80); th = lathe('Thread', [(.5, 0), (.36, -.06), (.28, -.2), (.24, -.5), (.24, -1)], (8, 0, 0), hon, 8, smooth=80)
for o in (dr, th): blib.apply_mods(o)
print('TRIS', {o.name: sum(len(p.vertices) - 2 for p in o.data.polygons) for o in (bee, WL, WR, pail, dr, th)})
if A[:1] == ['shot']:
    SC = bpy.context.scene; SC.render.engine = 'CYCLES'; SC.cycles.samples = 40; SC.render.resolution_x, SC.render.resolution_y = 1200, 600; SC.view_settings.view_transform = 'AgX'; W = bpy.data.worlds.new('w'); SC.world = W; W.use_nodes = True; W.node_tree.nodes['Background'].inputs[0].default_value = (.8, .62, .45, 1); W.node_tree.nodes['Background'].inputs[1].default_value = .7
    nt = felt.node_tree; v = nt.nodes.new('ShaderNodeVertexColor'); v.layer_name = 'Color'; nt.links.new(v.outputs[0], nt.nodes['Principled BSDF'].inputs['Base Color'])
    l = bpy.data.lights.new('s', 'AREA'); l.energy = 900; l.size = 4; l.color = (1, .85, .65); lo = bpy.data.objects.new('s', l); lo.location = (4, 5, 7); link(lo); lo.rotation_euler = (-lo.location).to_track_quat('-Z', 'Y').to_euler(); cam = bpy.data.cameras.new('c'); co = bpy.data.objects.new('c', cam); link(co); SC.camera = co
    b2 = bee.copy(); link(b2); b2.location = (-4.2, 0, 0); b2.rotation_euler = (0, 0, -pi / 2 + .5); pail.location = (2.6, 0, 0); co.location = (-.8, 10.5, 2.2); co.rotation_euler = (V((-.9, 0, 0)) - co.location).to_track_quat('-Z', 'Y').to_euler(); cam.angle = math.radians(52); SC.render.filepath = os.path.abspath(A[1]); bpy.ops.render.render(write_still=True); pail.location = (4, 0, 0); bpy.data.objects.remove(b2); bpy.data.objects.remove(lo); bpy.data.objects.remove(co)
[bpy.data.objects.remove(o) for o in (bee, WL, WR)]                    # they are real ones now (tools/make_bee.py); only what they carry and what drips is from here
export_glb(os.path.join(ROOT, 'public', 'assets', 'models', 'bee.glb'), export_vertex_color='ACTIVE')
