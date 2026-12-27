"""The old market behind the cupboard: one narrow Edo street at dusk, five shops, three of them open tonight.
    blender -b --factory-startup --python tools/blender/build_market.py [-- shot outdir names.. | bake]   (add `walls`: only what hangs behind the three keepers)
Street runs along +Y from the cupboard door at y = 0; shops stand left (-X) and right (+X). Metres, Z up.
Scans: assets_src/market (Poly Haven, CC0). Light is baked in Cycles (sky + every paper lamp) into two atlases.
"""
import bpy, bmesh, math, os, sys, random
sys.path.insert(0, os.path.dirname(__file__))
import blib, craft
from mathutils import Vector, Matrix, noise
from blib import ROOT, reset, mat, box, cyl, lathe, tube, mesh_obj, link, empty, box_uv, set_smooth, apply_mods, export_glb, img
from craft import sweep, text_mesh, vcolor, join
SRC = os.path.join(ROOT, 'assets_src', 'market'); blib.TEX = os.path.join(SRC, 'tex1k'); FONTS = os.path.join(ROOT, 'assets_src', 'fonts')
A = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
R = random.Random(41); reset(); V = Vector


# ---------------------------------------------------------------- stuff
def vm(name, color, rough, tex=None, normal=1.0, tint=None, metal=0.0):
    m = craft.vcol_mat(name, color, rough, tex=tex, normal=normal, metal=metal)
    if tint:                                                   # the scan, a little warmer or darker
        nt = m.node_tree; b = nt.nodes['Principled BSDF']; mix = b.inputs['Base Color'].links[0].from_node; src = mix.inputs['A'].links[0].from_socket
        k = nt.nodes.new('ShaderNodeMix'); k.data_type = 'RGBA'; k.blend_type = 'MULTIPLY'; k.inputs['Factor'].default_value = 1; k.inputs['B'].default_value = (*tint, 1); nt.links.new(src, k.inputs['A']); nt.links.new(k.outputs['Result'], mix.inputs['A'])
    return m
M = dict(
    beam=vm('Mk_Beam', (1, 1, 1), .8, 'dark_wooden_planks', 1.0, (1.55, 1.05, .74)), plank=vm('Mk_Plank', (1, 1, 1), .8, 'weathered_planks', 1.0, (1.6, 1.15, .86)), old=vm('Mk_Old', (1, 1, 1), .8, 'weathered_brown_planks', 1.0, (1.12, .92, .76)),
    raw=vm('Mk_Raw', (1, 1, 1), .75, 'raw_plank_wall', .9, (.84, .80, .74)), plaster=vm('Mk_Plaster', (1, 1, 1), .95, 'clay_plaster', .8, (2.1, 2.5, 3.6)), clay=vm('Mk_Clay', (1, 1, 1), .95, 'clay_plaster', 1.0, (1.55, 1.62, 1.95)),
    ground=vm('Mk_Ground', (1, 1, 1), .95, 'dirt_floor', 1.2, (.62, .56, .54)), stone=vm('Mk_Stone', (1, 1, 1), .85, 'rock_boulder_dry', 1.0, (.92, .96, 1.06)), tile=vm('Mk_Tile', (.105, .112, .128), .52), sack=vm('Mk_Sack', (1, 1, 1), .95, 'hessian_230', 1.0, (1.1, .98, .86)),
    linen=vm('Mk_Linen', (1, 1, 1), .95, 'rough_linen', .8), straw=vm('Mk_Straw', (1, 1, 1), .95, 'bamboo_wall_02', .8, (1.0, .86, .62)), bamboo=vm('Mk_Bamboo', (.62, .47, .24), .55), rope=vm('Mk_Rope', (.50, .37, .21), .95), iron=vm('Mk_Iron', (.035, .034, .036), .6, metal=.4), glaze=vm('Mk_Glaze', (1, 1, 1), .28), food=vm('Mk_Food', (1, 1, 1), .7), lacquer=vm('Mk_Lacquer', (.012, .010, .010), .35))
M['paper'] = mat('Mk_Paper', (.95, .80, .55), .9, emission=(1.0, .60, .24), emit_strength=1.5); M['shoji'] = mat('Mk_Shoji', (.92, .82, .66), .9, emission=(1.0, .62, .30), emit_strength=.9)
ALL = []


def paint(o, c=(1, 1, 1), var=.12, foot=None):
    """every piece of timber is its own shade; foot: darker and damper towards the ground"""
    k = 1 + (R.random() - .5) * 2 * var; w = 1 + (R.random() - .5) * var * .5; c = (c[0] * k * w, c[1] * k, c[2] * k / w); me = o.data; ca = me.color_attributes.get('Color') or me.color_attributes.new('Color', 'BYTE_COLOR', 'CORNER'); mw = o.matrix_world; ca.name = 'Color'
    for l in me.loops:
        q = 1.0
        if foot is not None: z = (mw @ me.vertices[l.vertex_index].co).z; q = .55 + .45 * min(1, max(0, (z - foot) / .45 + .15 * noise.noise(me.vertices[l.vertex_index].co * 7)))
        ca.data[l.index].color_srgb = (*[min(1, max(0, x * q)) for x in c], 1)
    ALL.append(o); return o


def beam(a, b, w, h, m='beam', c=(1, 1, 1), up=(0, 0, 1), bev=.006, var=.14, foot=None, warp=0.0, name='beam'):
    """a squared timber from a to b, grain along it, edges eased by hand"""
    a, b = V(a), V(b); d = b - a; L = d.length; d.normalize(); u = V(up); u = u - d * u.dot(d); u = u.normalized() if u.length > 1e-4 else d.orthogonal().normalized(); s = d.cross(u); n = max(1, round(L / .28))
    bm = bmesh.new(); uvl = bm.loops.layers.uv.new('UVMap'); hw, hh, e = w / 2, h / 2, min(bev, w * .3, h * .3); P = [(hw - e, -hh), (hw, -hh + e), (hw, hh - e), (hw - e, hh), (-hw + e, hh), (-hw, hh - e), (-hw, -hh + e), (-hw + e, -hh)]; ru, rv = R.random() * 3, R.random() * 3; rings = []
    for i in range(n + 1):
        t = i / n; o = a + d * (L * t) + (u * noise.noise(V((ru * 9 + t * 2, 1, 2))) + s * noise.noise(V((ru * 9 + t * 2, 5, 7)))) * warp; rings.append([bm.verts.new(o + s * x + u * y) for x, y in P])
    per = [0]; [per.append(per[-1] + math.dist(P[i], P[(i + 1) % 8])) for i in range(8)]
    for i in range(n):
        for j in range(8):
            f = bm.faces.new((rings[i][j], rings[i][(j + 1) % 8], rings[i + 1][(j + 1) % 8], rings[i + 1][j]))
            for l, (x, y) in zip(f.loops, ((i, j), (i, j + 1), (i + 1, j + 1), (i + 1, j))): q = ((ru + L * x / n) / 1.6, (rv + per[y]) / 1.6); l[uvl].uv = q[::-1] if m == 'plank' else q      # one scan has its boards standing
    for r in (rings[0][::-1], rings[-1]):
        f = bm.faces.new(r)
        for l, q in zip(f.loops, P): l[uvl].uv = (ru + q[0], rv + q[1])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces); o = mesh_obj(name, bm); o.data.materials.append(M[m]); set_smooth(o, 50); return paint(o, c, var, foot)


def boards(x0, x1, z0, z1, at, face, m='plank', c=(1, 1, 1), w=.17, t=.022, foot=None, lay='v', gap=.004):
    """a wall of separate boards, standing (v) or lying (h). face: +1/-1 along X at `at`, x0..x1 runs along Y"""
    n = max(1, round((x1 - x0 if lay == 'v' else z1 - z0) / w)); k = (x1 - x0 if lay == 'v' else z1 - z0) / n
    for i in range(n):
        off = at + face * (R.random() * .004)
        if lay == 'v': y = x0 + k * (i + .5); beam((off, y, z0), (off, y, z1), k - gap, t, m, c, up=(1, 0, 0), bev=.003, foot=foot)
        else: z = z0 + k * (i + .5); beam((off, x0, z), (off, x1, z), t, k - gap, m, c, bev=.003, foot=foot)


def quadsheet(name, fn, nu, nv, m, c=(1, 1, 1), uv=(1, 1), thick=0, var=0.0):
    bm = bmesh.new(); ul = bm.loops.layers.uv.new('UVMap'); g = [[bm.verts.new(fn(i / nu, j / nv)) for i in range(nu + 1)] for j in range(nv + 1)]
    for j in range(nv):
        for i in range(nu):
            f = bm.faces.new((g[j][i], g[j][i + 1], g[j + 1][i + 1], g[j + 1][i])); f.smooth = True
            for l, (a, b) in zip(f.loops, ((i, j), (i + 1, j), (i + 1, j + 1), (i, j + 1))): l[ul].uv = (a / nu * uv[0], b / nv * uv[1])
    o = mesh_obj(name, bm); o.data.materials.append(M[m] if isinstance(m, str) else m)
    if thick: md = o.modifiers.new('t', 'SOLIDIFY'); md.thickness = thick; apply_mods(o)
    return paint(o, c, var)


def roof(y0, y1, x_wall, x_eave, z_wall, z_eave, name='roof', ends=True):
    """smoked clay tiles: a wave across, a lip at every course, round faces along the eave"""
    W, P = y1 - y0, .262; nw = max(2, round(W / P)); P = W / nw; per = 9; run = V((x_eave - x_wall, 0, z_eave - z_wall)); L = run.length; d = run / L; up = V((-d.z, 0, d.x)); up = up if up.z > 0 else -up; nc = max(2, round(L / .235)); bm = bmesh.new(); ul = bm.loops.layers.uv.new('UVMap'); cl = bm.loops.layers.color.new('Color')
    prof = [(.5 - .5 * math.cos(2 * math.pi * (i / per))) for i in range(per)]; hgt = lambda i: .050 * (prof[i % per] ** 1.5)
    shade = {}; col = lambda c, w: shade.setdefault((c, w), (.72 + R.random() * .5) * (1, 1.22, .72)[(R.random() < .08) + (R.random() < .10)])
    for c in range(nc):
        rows = []
        for t, lift in ((0, .008), (1, .030), (1, .004)):
            s = (c + t) / nc * L; rows.append([bm.verts.new(V((x_wall, y0 + W * i / (nw * per), z_wall)) + d * (s + (.012 if t else 0)) + up * (hgt(i) + lift)) for i in range(nw * per + 1)])
        for a, b in zip(rows[:-1], rows[1:]):
            for i in range(nw * per):
                f = bm.faces.new((a[i], a[i + 1], b[i + 1], b[i])); f.smooth = True; k = col(c, i // per); moss = max(0, noise.noise(V((i * .06, c * .9, y0))) - .28) * 1.2
                for l in f.loops: l[cl] = (min(1, k * (.62 + moss * .9)), min(1, k * (.64 + moss * 1.3)), min(1, k * (.70 - moss * .3)), 1)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces); o = mesh_obj(name, bm); o.data.materials.append(M['tile']); n = sum((p.normal.z for p in o.data.polygons)); 
    if n < 0: o.data.flip_normals()
    ALL.append(o); face = V((1 if x_eave > x_wall else -1, 0, 0))
    for w in range(nw + 1):
        p = V((x_eave, y0 + W * w / nw, z_eave)) + up * .034 + d * .012; q = cyl('gato', .046, .022, p, M['tile'], 16, 'X', .006); q.location.x -= .011 if face.x > 0 else .011; paint(q, (.62, .64, .7), .2)
    # rafters and boards under it
    for i in range(round(W / .30) + 1): y = y0 + .06 + (W - .12) * i / round(W / .30); beam((x_wall, y, z_wall - .055), (x_eave - face.x * .05, y, z_eave - .055 + .05 * -d.z), .045, .055, 'beam', (.86, .80, .74))
    quadsheet('soffit', lambda u, v: V((x_wall + (x_eave - x_wall - face.x * .03) * v, y0 + W * u, z_wall + (z_eave - z_wall) * v - .022)), 2, 2, 'old', (.62, .56, .50), (W / 1.4, L / 1.4)); beam((x_eave - face.x * .03, y0 - .02, z_eave - .03), (x_eave - face.x * .03, y1 + .02, z_eave - .03), .03, .075, 'beam')


JP = lambda s, f, size, at, rot, m, depth=.004: paint(text_mesh('ink', s, f, size, depth, at, rot, M[m], res=3 if size > .1 else 1), (1, 1, 1), 0)


def lantern(at, r=.13, h=.34, text='', face=1, name='lamp'):
    """paper on bamboo hoops, black rims, one character brushed on; the light itself is baked"""
    x, y, z = at; n = 13; prof = [(.045, 0)]
    for i in range(n * 2 + 1): t = i / (n * 2); prof.append((r * (math.sin(math.pi * (.13 + .74 * t)) ** .55) * (1 - .035 * abs(math.sin(math.pi * n * t)) ** .6) , .02 + (h - .04) * t))
    prof.append((.045, h)); o = lathe('Lamp_Paper', prof, (x, y, z - h), M['paper'], 28, smooth=80); ALL.append(o); o['lamp'] = 1
    for zz in (z - h - .008, z - .018): paint(lathe('rim', [(.030, 0), (.062, 0), (.066, .013), (.062, .026), (.030, .026)], (x, y, zz), M['lacquer'], 24), var=0)
    paint(tube('cord', [(x, y, z), (x, y, z + .10)], .003, M['rope'], bevel_res=2)); paint(tube('tail', [(x, y, z - h), (x + .004, y, z - h - .05), (x, y, z - h - .10)], .004, M['rope'], bevel_res=2), (.9, .25, .16))
    if text: 
        t = text_mesh('Lamp_Ink', text, 'YujiBoku.ttf', r * 1.25, .002, (0, 0, 0), (0, 0, 0), M['lacquer'], res=2)                       # wrapped round the paper
        for q in t.data.vertices: a = q.co.x / r; k = r * math.sin(math.pi * min(.9, max(.1, .5 + q.co.y / h * .74))) ** .55 + .002; q.co = V((math.sin(a) * k, -math.cos(a) * k, q.co.y))
        t.matrix_world = Matrix.Translation(V((x, y, z - h / 2))) @ Matrix.Rotation(math.pi / 2 if face > 0 else -math.pi / 2, 4, 'Z'); paint(t, var=0)
    LAMPS.append((x, y, z - h / 2, r)); return o
LAMPS = []


def cloth_mat(name, base, mark, text, size=420, h=512, w=1024, font='YujiBoku.ttf', cols=1):
    """dyed linen with the pattern left white, made as a picture: Blender renders nothing here, PIL lays the dye"""
    path = os.path.join(SRC, 'tex1k', name + '.png')
    if name in bpy.data.materials: return bpy.data.materials[name]
    m = mat(name, (1, 1, 1), .95); nt = m.node_tree; b = nt.nodes['Principled BSDF']; t = nt.nodes.new('ShaderNodeTexImage'); t.image = img(path); nt.links.new(t.outputs['Color'], b.inputs['Base Color']); nn = nt.nodes.new('ShaderNodeTexImage'); nn.image = img(os.path.join(blib.TEX, 'rough_linen', 'nor.jpg'), True); nmap = nt.nodes.new('ShaderNodeNormalMap'); nt.links.new(nn.outputs['Color'], nmap.inputs['Color']); nt.links.new(nmap.outputs['Normal'], b.inputs['Normal'])
    mp = nt.nodes.new('ShaderNodeMapping'); tc = nt.nodes.new('ShaderNodeTexCoord'); mp.inputs['Scale'].default_value = (6, 3, 1); nt.links.new(tc.outputs['UV'], mp.inputs['Vector']); nt.links.new(mp.outputs['Vector'], nn.inputs['Vector']); return m


def noren(name, x, y0, y1, z, drop, face, tex, n=4, blow=.05):
    """a split curtain on a bamboo pole; every panel hangs and lifts by itself (nodes Noren_*, moved in the game)"""
    beam_ = cyl('pole', .014, y1 - y0 + .16, (x, y0 - .08, z), M['bamboo'], 12, 'Y'); paint(beam_); W = (y1 - y0) / n; mt = cloth_mat(tex, 0, 0, 0)
    for i in range(n):
        a = y0 + W * i + .006; ph = R.random() * 6
        fn = lambda u, v: V((face * (.014 + .016 * math.sin(u * 9.4 + ph) * (.2 + .8 * v) + blow * .5 * v * v * (1 + .5 * math.sin(ph))), (u - 0) * (W - .012), -.012 - drop * v * (1 - .012 * math.sin(u * 9.4 + ph))))
        o = quadsheet('Noren_%s_%d' % (name, i), fn, 14, 10, mt, (1, 1, 1), (1, 1), .0016); o.location = (x, a, z); u0, u1 = i / n, (i + 1) / n
        for l in o.data.uv_layers[0].data: uu = l.uv[0]; l.uv = ((u0 + (u1 - u0) * uu) if face > 0 else 1 - (u0 + (u1 - u0) * uu), 1 - l.uv[1])
        o['cloth'] = 1
        for q in (.18, .5, .82): yy = a + W * q; paint(quadsheet('loop', lambda u, v: V((x + .0155 * math.cos(v * 6.283), yy + (u - .5) * .05, z + .0155 * math.sin(v * 6.283))), 1, 12, 'linen', (.10, .15, .28)))


# ---------------------------------------------------------------- the street
def street():
    f = lambda x, y: .018 * math.cos(min(1, abs(x) / 1.7) * math.pi / 2) + .012 * noise.noise(V((x * 1.7, y * 1.7, 3))) + .006 * noise.noise(V((x * 6, y * 6, 1)))
    o = quadsheet('Ground', lambda u, v: V((-2.05 + 4.1 * u, -.6 + 18.6 * v, f(-2.05 + 4.1 * u, -.6 + 18.6 * v) - .01)), 60, 240, 'ground', (1, 1, 1), (4.1 / 1.9, 18.6 / 1.9)); paint(quadsheet('Earth', lambda u, v: V((-14 + 28 * u, -3 + 44 * v, -.10 + max(0, v * 44 - 21) * .17)), 28, 44, 'ground', (.62, .58, .56), (14, 22)), (.62, .58, .56), 0); ca = o.data.color_attributes['Color']
    for l in o.data.loops:
        p = o.data.vertices[l.vertex_index].co; wet = max(0, noise.noise(V((p.x * .8, p.y * .5, 9)))); wear = 1 - .30 * min(1, abs(p.x) / 1.7) ** 2 - .35 * wet; ca.data[l.index].color_srgb = (wear, wear * .985, wear * .97, 1)
    # stepping slabs worn down the middle, set by eye
    y = .35
    while y < 16.4:
        row = R.choice(((-.42, .40), (-.38, .44), (0,), (-.44, .38)))
        d = .42 + R.random() * .26
        for cx in row:
            w = (.72 if len(row) > 1 else 1.18) * (.92 + R.random() * .16); pts = []
            for i in range(20): a = i / 20 * math.tau; q = 5.5; r = (abs(math.cos(a) / (w / 2)) ** q + abs(math.sin(a) / (d / 2)) ** q) ** (-1 / q) * (1 + .16 * noise.noise(V((math.cos(a) * 1.3 + cx * 5, math.sin(a) * 1.3 + y * 3, 0))) + .05 * noise.noise(V((math.cos(a) * 4 + cx * 5, math.sin(a) * 4 + y * 3, 5)))); pts.append((cx + r * math.cos(a) + noise.noise(V((y, cx, 1))) * .06, y + d / 2 + r * math.sin(a)))
            zz = f(cx, y) ; bm = bmesh.new(); top = zz + .020 + R.random() * .010; rings = [[bm.verts.new((cx + (px - cx) * k, y + d / 2 + (py - y - d / 2) * k, h + .004 * noise.noise(V((px * 5, py * 5, 2))))) for px, py in pts] for k, h in ((1.0, zz - .02), (1.0, top - .012), (.985, top - .003), (.95, top), (.55, top + .001))]; c = bm.verts.new((cx, y + d / 2, top + .001))
            for A_, B_ in zip(rings[:-1], rings[1:]):
                for i in range(20): bm.faces.new((A_[i], A_[(i + 1) % 20], B_[(i + 1) % 20], B_[i]))
            for i in range(20): bm.faces.new((rings[-1][i], rings[-1][(i + 1) % 20], c))
            o = mesh_obj('slab', bm); o.data.materials.append(M['stone']); set_smooth(o, 50); box_uv(o, .9); paint(o, (.95, .95, .93), .22)
        y += d + .05 + R.random() * .06
    for s in (-1, 1):                                                       # gutters: two rows of dressed stone and dark water between
        y = -.5
        while y < 17.4:
            L = .5 + R.random() * .5
            for x, w in ((1.72, .13), (2.00, .10)): o = box('kerb', (w, L - .012, .16), (s * x - w / 2, y, -.09 + R.random() * .012), M['stone'], bevel=.012, segs=2); box_uv(o, .9); paint(o, (.74, .74, .72), .2)
            y += L
        o = quadsheet('water', lambda u, v: V((s * 1.86 + (u - .5) * .2, -.5 + 18 * v, -.045)), 1, 20, 'glaze', (.035, .045, .05)); o.name = 'Gutter_Water'


def house(s, y0, y1, z2=2.42, h2=1.75, open_=True, up='lattice', wall='plaster', awn=.98):
    """one shop house. s: side (-1 left, +1 right). Its open front faces the street, its floor stands a step above it"""
    xf, xb, w = s * 2.18, s * 4.5, y1 - y0; fx = -s; Fl = .42; c = (.95 + R.random() * .1,) * 3
    for y in (y0 + .07, y1 - .07) + (() if w < 3.0 else ()):
        o = box('foot', (.24, .24, .13), (xf - .12, y - .12, -.03), M['stone'], bevel=.02); box_uv(o, .9); paint(o, (.75, .75, .74)); beam((xf, y, .08), (xf, y, z2 + h2), .14, .14, 'beam', c, up=(1, 0, 0), bev=.010, foot=0.0, warp=.004)
        beam((xb, y, 0), (xb, y, z2 + h2), .14, .14, 'beam', c, up=(1, 0, 0))
    beam((xf, y0, z2 - .10), (xf, y1, z2 - .10), .15, .24, 'beam', c, bev=.012, warp=.006); beam((xf, y0, z2 + h2 - .06), (xf, y1, z2 + h2 - .06), .13, .16, 'beam', c)
    # side walls inside: clay between timbers, boards below
    for y, f_ in ((y0 + .02, 1), (y1 - .02, -1)):
        quadsheet('side', lambda u, v: V((xf + (xb - xf) * u, y + f_ * .02 + .004 * noise.noise(V((u * 9, v * 9, y))), Fl + (z2 - Fl) * v)), 14, 12, 'clay', (.92, .86, .78), ((4.5 - 2.18) / 1.6, 2 / 1.6))
        beam((xf + s * .75, y + f_ * .04, Fl), (xf + s * .75, y + f_ * .04, z2), .09, .05, 'beam', c, up=(0, 1, 0)); beam((xf, y + f_ * .045, 1.12), (xb, y + f_ * .045, 1.12), .035, .10, 'beam', c)
    if open_:
        beam((xf + s * .02, y0 + .14, Fl - .09), (xf + s * .02, y1 - .14, Fl - .09), .16, .18, 'beam', c, foot=0, bev=.014); boards(y0 + .14, y1 - .14, 0, Fl - .18, xf + s * .10, fx, 'old', (.8, .74, .68), .2, foot=0)
        n = round((abs(xb - xf)) / .16)
        for i in range(n): x = xf + s * (.10 + (abs(xb - xf) - .1) * (i + .5) / n); beam((x, y0 + .06, Fl - .012), (x, y1 - .06, Fl - .012), .156, .028, 'raw', (.86, .78, .68), bev=.003)
        quadsheet('back', lambda u, v: V((s * 3.95 + s * .006 * noise.noise(V((u * 7, v * 7, y0))), y0 + w * u, Fl + (z2 - Fl) * v)), 18, 14, 'clay', (1.0, .93, .82), (w / 1.6, 2 / 1.6))
        n = 5
        for i in range(n): y = y0 + .3 + (w - .6) * i / (n - 1); beam((xf, y, z2 - .05), (xb, y, z2 - .05), .07, .10, 'beam', (.85, .8, .75))
        quadsheet('ceil', lambda u, v: V((xf + (xb - xf) * u, y0 + w * v, z2 + .005 + .012 * noise.noise(V((u * 5, v * 9, y0))))), 18, 20, 'old', (.92, .82, .72), (1.6, w / 1.5))
    else:                                                                # shut for the night: heavy boards in a groove, and a bar
        boards(y0 + .14, y1 - .14, .12, z2 - .22, xf + s * .02, fx, 'plank', (.92, .84, .76), .30, .03, foot=0)
        for z in (.62, 1.62): beam((xf - s * .02, y0 + .14, z), (xf - s * .02, y1 - .14, z), .035, .075, 'beam', c)
        beam((xf, y0 + .1, .09), (xf, y1 - .1, .09), .15, .10, 'beam', c, foot=0)
    # upstairs
    zu = z2 + .02
    if up == 'lattice':
        quadsheet('upw', lambda u, v: V((xf + s * .03, y0 + w * u, zu + (h2 - .1) * v)), 10, 8, wall, (.95, .92, .86) if wall == 'plaster' else (.80, .74, .68), (w / 1.6, h2 / 1.6)); a, b = y0 + .42, y1 - .42; za, zb = zu + .52, zu + h2 - .30
        o = quadsheet('Shoji', lambda u, v: V((xf + s * .012, a + (b - a) * u, za + (zb - za) * v)), 1, 1, 'shoji'); o.data.materials[0] = M['shoji']; n = round((b - a) / .075)
        for i in range(n + 1): y = a + (b - a) * i / n; beam((xf - s * .012, y, za), (xf - s * .012, y, zb), .024, .03, 'beam', (.8, .72, .66), up=(1, 0, 0), bev=.002)
        for z in (za - .03, zb + .03, (za + zb) / 2): beam((xf - s * .018, a - .05, z), (xf - s * .018, b + .05, z), .045, .055 if z != (za + zb) / 2 else .025, 'beam', c)
    else:
        boards(y0 + .06, y1 - .06, zu, zu + h2 - .1, xf + s * .02, fx, 'plank' if up == 'board' else 'old', (.86, .78, .70), .21); a, b = (y0 + y1) / 2 - .48, (y0 + y1) / 2 + .48; za, zb = zu + .60, zu + 1.28
        o = quadsheet('Shoji', lambda u, v: V((xf - s * .006, a + (b - a) * u, za + (zb - za) * v)), 1, 1, 'shoji')
        for y in [a + (b - a) * i / 4 for i in range(5)]: beam((xf - s * .02, y, za), (xf - s * .02, y, zb), .028, .035, 'beam', c, up=(1, 0, 0), bev=.002)
        for z in (za, (za + zb) / 2, zb): beam((xf - s * .024, a - .04, z), (xf - s * .024, b + .04, z), .04, .05 if z != (za + zb) / 2 else .024, 'beam', c)
    # two roofs: the low one over the shop front, the high one over everything
    roof(y0 - .02, y1 + .02, xf, xf - s * awn, z2 + .30, z2 - .02); o = beam((xf - s * .03, y0, z2 + .335), (xf - s * .03, y1, z2 + .335), .09, .07, 'beam', (.5, .5, .55))
    roof(y0 - .10, y1 + .10, xf + s * 1.2, xf - s * .62, z2 + h2 + .86, z2 + h2 + .08, 'roof2')
    for y in (y0 + .07, y1 - .07): beam((xf, y, z2 - .26), (xf - s * (awn - .14), y, z2 - .03), .07, .09, 'beam', c)


def counter(s, y0, y1, x=1.98, z=.66, d=.62, lean=.16):
    """a slanting display bench on trestles in front of the shop"""
    x0, x1 = s * (x - d / 2 - .02), s * (x + d / 2 - .02); n = 5; Z = lambda t: z + lean * t
    for i in range(n): t = (i + .5) / n; xx = x0 + (x1 - x0) * t; beam((xx, y0, Z(t)), (xx, y1, Z(t)), d / n - .006, .026, 'raw', (.92, .82, .70), up=(-s * lean, 0, d), bev=.004)
    for y in (y0 + .16, (y0 + y1) / 2, y1 - .16): beam((x0 + s * .05, y, .0), (x0 + s * .05, y, Z(.1) - .04), .05, .06, 'beam', foot=0); beam((x1 - s * .05, y, .0), (x1 - s * .05, y, Z(.9) - .04), .05, .06, 'beam', foot=0); beam((x0, y, Z(0) - .045), (x1, y, Z(1) - .045), .045, .06, 'beam')
    beam((x0 - s * .012, y0 - .02, Z(0) + .012), (x0 - s * .012, y1 + .02, Z(0) + .012), .022, .075, 'beam', (1.1, 1, .9)); return lambda t, u: V((x0 + (x1 - x0) * t, y0 + (y1 - y0) * u, Z(t) + .014))


def basket(at, r=.15, h=.075, s=1, tilt=.25, c=(.86, .66, .36), oval=1.0):
    """a zaru: woven bamboo strips over and under, a bound rim. Returns its floor"""
    n, m = 36, 7; bm = bmesh.new(); 
    def pt(i, j, o): a = i / n * math.tau; t = j / m; rr = r * (.52 + .48 * t ** .6); return V((math.cos(a) * rr * oval, math.sin(a) * rr, h * t ** 1.7 + o * .0035 * (1 if (i // 1 + j) % 2 else -1)))
    g = [[bm.verts.new(pt(i, j, 1)) for i in range(n)] for j in range(m + 1)]; c0 = bm.verts.new((0, 0, 0)); ul = bm.loops.layers.uv.new('UVMap')
    for j in range(m):
        for i in range(n):
            f = bm.faces.new((g[j][i], g[j][(i + 1) % n], g[j + 1][(i + 1) % n], g[j + 1][i])); f.smooth = False
            for l, (a, b) in zip(f.loops, ((i, j), (i + 1, j), (i + 1, j + 1), (i, j + 1))): l[ul].uv = (a / n * 2.2, b / m * .30)
    for i in range(n):
        f = bm.faces.new((c0, g[0][(i + 1) % n], g[0][i]))
        for l in f.loops: l[ul].uv = (l.vert.co.x * 2.4, l.vert.co.y * 2.4)
    o = mesh_obj('zaru', bm); o.data.materials.append(M['straw']); md = o.modifiers.new('s', 'SOLIDIFY'); md.thickness = .004; apply_mods(o); paint(o, (.98, .90, .74), .1); rim = tube('rim', [(math.cos(a / 16 * math.tau) * r * oval, math.sin(a / 16 * math.tau) * r, h) for a in range(16)], .0062, M['bamboo'], bevel_res=2, res=3, cyclic=True); paint(rim, (1, .95, .85)); ob = [o, rim]
    mw = Matrix.Translation(V(at)) @ Matrix.Rotation(s * tilt, 4, 'Y') @ Matrix.Rotation(R.random() * .4, 4, 'Z')
    for q in ob: q.matrix_world = mw @ q.matrix_world
    return mw, h


SOURCES = {}
def source(key, path, names, scale=1.0, size=None, tris=700):
    """one model to copy from: a scan from Poly Haven or a food from our own kitchen, joined, its middle at 0"""
    if key in SOURCES: return SOURCES[key]
    before = set(bpy.data.objects); bpy.ops.import_scene.gltf(filepath=path); new = [o for o in bpy.data.objects if o not in before]; bpy.context.view_layer.update(); mine = [o for o in new if o.type == 'MESH' and (not names or any(o.name.split('.')[0] == n for n in names))]
    blib._rgb_images([i for i in bpy.data.images]); obs = []
    for o in mine: me = o.data.copy(); me.transform(o.matrix_world); q = bpy.data.objects.new(key, me); link(q); obs.append(q)
    for o in new: bpy.data.objects.remove(o, do_unlink=True)
    if len(obs) > 1: join(obs, key)
    q = obs[0]; lo = V([min(v.co[i] for v in q.data.vertices) for i in range(3)]); hi = V([max(v.co[i] for v in q.data.vertices) for i in range(3)]); k = size / max(hi - lo) if size else scale; q.data.transform(Matrix.Scale(k, 4) @ Matrix.Translation(-(lo + hi) / 2)); have = sum(len(p.vertices) - 2 for p in q.data.polygons)
    if have > tris:
        bm = bmesh.new(); bm.from_mesh(q.data); bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5 * max(hi - lo)); bm.to_mesh(q.data); bm.free()
        md = q.modifiers.new('d', 'DECIMATE'); md.ratio = tris / have; apply_mods(q)
    q.hide_render = True; q['src'] = 1; q.location = (0, 0, -50); SOURCES[key] = (q, (hi - lo) * k); return SOURCES[key]


def put(key, mw, parent=None, k=1.0):
    q, d = SOURCES[key]; o = bpy.data.objects.new(key, q.data); link(o); o.matrix_world = mw @ Matrix.Scale(k, 4); 
    if parent: o.parent = parent; o.matrix_parent_inverse = parent.matrix_world.inverted()
    ALL.append(o); return o


def heap(keys, mw, r, h0, n, parent=None, layers=3, squash=1.0, upright=None, k=1.0):
    """fruit piled in a basket: rings, each layer smaller and nested in the one below"""
    d = SOURCES[keys[0]][1]; g = max(d.x, d.y) * .5 * k; step = d.z * .80 * squash * k; made = 0; prof = (.66, .86, .80, .60, .40, .22, .1)
    for l in range(layers):
        rr = r * prof[l] - g * .55; m0 = max(0, round(rr / (g * 1.9))); z = h0 + d.z * .46 * k + step * l * (.92 if l else 1)
        for q in range(m0 + 1):
            ring = rr * q / m0 if m0 else 0; m = max(1, int(math.tau * ring / (g * 1.94))); a0 = R.random() * 6
            for i in range(m):
                a = a0 + i / m * math.tau; p = V((math.cos(a) * ring, math.sin(a) * ring, z + R.random() * g * .16 + (.35 * h0 + r * .20) * (ring / r) ** 3)); tilt = 1.2 if upright is None else upright; rot = Matrix.Rotation(R.random() * 6.28, 4, 'Z') @ Matrix.Rotation((R.random() - .5) * tilt, 4, 'X') @ Matrix.Rotation((R.random() - .5) * tilt, 4, 'Y'); put(R.choice(keys), mw @ Matrix.Translation(p) @ rot, parent, k * (.93 + R.random() * .12)); made += 1


def sell(name, at):
    """what can be bought hangs together under one node (Sell_*): hovered, lifted, handed over"""
    e = empty('Sell_' + name, at); e['sell'] = name; bpy.context.view_layer.update(); return e
def adopt(e, since):
    for o in ALL[since:]:
        if o.parent is None: mw = o.matrix_world.copy(); o.parent = e; o.matrix_parent_inverse = e.matrix_world.inverted(); o.matrix_world = mw


def sack(at, r=.17, h=.34, fill=(.94, .90, .82), name='flour', mound=.09, rough=0.0):
    """a hessian sack, mouth rolled down, filled to a soft heap"""
    x, y, z = at; seed = R.random() * 50; bm = bmesh.new(); n = 40; prof = [(.55, 0), (.93, .012), (1.04, .10), (1.06, .22), (1.0, .27), (.97, h - .04), (1.05, h - .01), (1.10, h + .012), (1.06, h + .022), (.98, h + .006), (.95, h - .03)]
    rings = [[bm.verts.new((x + math.cos(i / n * math.tau) * r * q * (1 + .055 * noise.noise(V((math.cos(i / n * math.tau) * 2.2, math.sin(i / n * math.tau) * 2.2, zz * 6 + seed))) + .015 * math.sin(i * 2.7 + zz * 20)), y + math.sin(i / n * math.tau) * r * q * (1 + .055 * noise.noise(V((math.cos(i / n * math.tau) * 2.2, math.sin(i / n * math.tau) * 2.2, zz * 6 + seed)))), z + zz)) for i in range(n)] for q, zz in prof]; ul = bm.loops.layers.uv.new('UVMap')
    for j, (a, b) in enumerate(zip(rings[:-1], rings[1:])):
        for i in range(n):
            f = bm.faces.new((a[i], a[(i + 1) % n], b[(i + 1) % n], b[i])); f.smooth = True
            for l, (p, q) in zip(f.loops, ((i, j), (i + 1, j), (i + 1, j + 1), (i, j + 1))): l[ul].uv = (p / n * 2.2, prof[q][1] * 2.1 + q * .02)
    o = mesh_obj('sack', bm); o.data.materials.append(M['sack']); paint(o, (1, .95, .86), .1)
    f = quadsheet('fill_' + name, lambda u, v: V((x + math.cos(u * math.tau) * r * .97 * v, y + math.sin(u * math.tau) * r * .97 * v, z + h - .03 + mound * (1 - v * v) ** 1.3 + .008 * noise.noise(V((math.cos(u * math.tau) * v * 4, math.sin(u * math.tau) * v * 4, seed))))), 32, 14, 'food', fill, (1, 1)); return f


def beans(mw, r, z0, dome, color, size, n, parent=None, asp=(1.0, .72, .72)):
    """a heap of real beans over a smooth one of the same colour"""
    bm = bmesh.new(); bmesh.ops.create_icosphere(bm, subdivisions=1, radius=1); base = mesh_obj('bean', bm); base.hide_render = True; obs = []; me = base.data
    out = bmesh.new(); cl = out.loops.layers.color.new('Color')
    for i in range(n):
        t = math.sqrt(R.random()); a = R.random() * math.tau; p = V((math.cos(a) * r * t, math.sin(a) * r * t, z0 + dome * (1 - t * t))); m = Matrix.Translation(p) @ Matrix.Rotation(R.random() * 6.28, 4, V((R.random() - .5, R.random() - .5, R.random() + .1)).normalized()) @ Matrix.Diagonal((size * asp[0], size * asp[1], size * asp[2], 1)); v = [out.verts.new(m @ q.co) for q in me.vertices]; k = .78 + R.random() * .4
        for q in me.polygons:
            f = out.faces.new([v[j] for j in q.vertices]); f.smooth = True
            for l in f.loops: l[cl] = (min(1, color[0] * k), min(1, color[1] * k), min(1, color[2] * k), 1)
    bpy.data.objects.remove(base); o = mesh_obj('beans', out); o.data.materials.append(M['glaze'] if dome < .03 else M['food']); o.matrix_world = mw; ALL.append(o); u = quadsheet('under', lambda a, v: mw @ V((math.cos(a * math.tau) * r * 1.02 * v, math.sin(a * math.tau) * r * 1.02 * v, z0 - size * .4 + dome * (1 - v * v))), 24, 8, 'food', [x * .7 for x in color]); return o


def tag(at, text, price, s, rot=0.0, tilt=.25):
    """a slip of wood with the name brushed on it, stuck in the goods"""
    x, y, z = at; o = box('tag', (.006, .060, .13), (-.003, -.030, 0), M['raw'], bevel=.002); box_uv(o, .5); paint(o, (1.12, 1.0, .82), .05); ts = [o]
    for i, ch in enumerate(text): ts.append(JP(ch, 'YujiBoku.ttf', .036, (-.0045 * 1, 0, .106 - i * .037), (math.pi / 2, 0, -math.pi / 2), 'lacquer', .0012))
    st = box('stick', (.004, .010, .10), (-.002, -.005, -.09), M['bamboo'], bevel=.001); paint(st); ts.append(st); mw = Matrix.Translation(V(at)) @ Matrix.Rotation(math.pi if s < 0 else 0, 4, 'Z') @ Matrix.Rotation(rot, 4, 'Z') @ Matrix.Rotation(-tilt, 4, 'Y')
    for q in ts: q.matrix_world = mw @ q.matrix_world


def sign(s, y, z, text, x=1.60, w=.62, h=.30):
    """a board over the shop: carved, inked, hung under the eave across the street"""
    xx = s * x; o = box('sign', (h * 0 + w, .035, h), (xx - w / 2, y - .0175, z), M['old'], bevel=.008); box_uv(o, 1.1); paint(o, (1.25, 1.08, .86), .05)
    for f in (-1, 1): JP(text, 'YujiBoku.ttf', h * .74 if len(text) < 3 else h * .52, (xx, y + f * .0185, z + h / 2 + .005), (math.pi / 2, 0, 0 if f < 0 else math.pi), 'lacquer', .006)
    for dx in (-w * .38, w * .38): paint(tube('hang', [(xx + dx, y, z + h), (xx + dx, y, z + h + .16)], .004, M['rope'], bevel_res=2))


def jar(at, prof, c, m='glaze', steps=32, drip=None):
    """a pot; drip: a second glaze poured over its shoulders, stopping where it liked"""
    o = lathe('jar', prof, at, M[m], steps, smooth=50); paint(o, c, .06)
    if drip:
        me = o.data; H = prof[-3][1]; ca = me.color_attributes['Color']; sd = R.random() * 40
        for l in me.loops: p = me.vertices[l.vertex_index].co; a = math.atan2(p.y, p.x); lim = H * (.52 + .20 * noise.noise(V((math.cos(a) * 2.6 + sd, math.sin(a) * 2.6, 0)))); t = min(1, max(0, (p.z - lim) / (H * .05))); b = ca.data[l.index].color_srgb; ca.data[l.index].color_srgb = (*[b[i] + (drip[i] - b[i]) * t for i in range(3)], 1)
    return o
def bucket(at, r=.16, h=.24, c=(1.1, .92, .72), fill=None):
    x, y, z = at; n = 14
    for i in range(n): a = (i + .5) / n * math.tau; beam((x + math.cos(a) * r * .94, y + math.sin(a) * r * .94, z), (x + math.cos(a) * r, y + math.sin(a) * r, z + h), math.tau * r / n * 1.02, .016, 'raw', c, up=(math.cos(a), math.sin(a), 0), bev=.002)
    for zz in (.05, h - .06): q = lerp_(r * .94, r, zz / h) + .010; paint(tube('hoop', [(x + math.cos(i / 16 * math.tau) * q, y + math.sin(i / 16 * math.tau) * q, z + zz) for i in range(16)], .006, M['bamboo'], cyclic=True, bevel_res=2, res=3))
    o = cyl('inb', r * .93, .012, (x, y, z + (h - .05 if fill else .01)), M['glaze' if fill else 'raw'], 24); paint(o, fill or c)
lerp_ = lambda a, b, t: a + (b - a) * t


def crate(at, w=.42, d=.30, h=.22, rot=0.0, c=(1, .9, .78)):
    s0 = len(ALL)
    for z in range(3):
        for a, b in (((-w / 2, -d / 2), (w / 2, -d / 2)), ((-w / 2, d / 2), (w / 2, d / 2)), ((-w / 2, -d / 2), (-w / 2, d / 2)), ((w / 2, -d / 2), (w / 2, d / 2))): zz = .035 + z * (h - .05) / 2.2; beam((*a, zz), (*b, zz), .012, h / 3 - .018, 'raw', c, bev=.002)
    for x in (-w / 2 + .012, w / 2 - .012):
        for y in (-d / 2 + .012, d / 2 - .012): beam((x, y, 0), (x, y, h), .026, .026, 'raw', c)
    for i in range(4): y = -d / 2 + d * (i + .5) / 4; beam((-w / 2, y, .012), (w / 2, y, .012), d / 4 - .01, .012, 'raw', c)
    mw = Matrix.Translation(V(at)) @ Matrix.Rotation(rot, 4, 'Z')
    for o in ALL[s0:]: o.matrix_world = mw @ o.matrix_world
    return mw


def barrel(at, r=.24, h=.52, text=''):
    """a sake cask wrapped in straw and rope"""
    x, y, z = at; prof = [(0, 0), (r * .88, 0), (r * .98, .06), (r * 1.03, h * .5), (r * .98, h - .06), (r * .90, h), (0, h - .005)]; o = lathe('komo', prof, at, M['straw'], 40, smooth=40); 
    for l in o.data.uv_layers[0].data: l.uv = (l.uv[0] * 3.4, l.uv[1] * 1.2)
    paint(o, (1.05, .96, .80), .06)
    for zz in (.09, h * .36, h * .64, h - .09): q = r * 1.045; paint(tube('rope', [(x + math.cos(i / 20 * math.tau) * q, y + math.sin(i / 20 * math.tau) * q, z + zz) for i in range(20)], .010, M['rope'], cyclic=True, bevel_res=2, res=3), (1.1, 1, .9))


WALLS = 'walls' in A; A = [a for a in A if a != 'walls']; exec(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'market_walls.py' if WALLS else 'market_shops.py')).read())
