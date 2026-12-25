"""Hand-modeled furniture and soft furnishings. Soft goods are radial lofts with seams, piping, tufts;
the duvet is a real cloth simulation draped over the mattress."""
import bpy, bmesh, math, random
from mathutils import Vector, Matrix, noise
from blib import mat, box, lathe, tube, empty, tag, link_parent, apply_mods, box_uv, mesh_obj, _finish
from craft import rrect, circle2, slab, sweep, loft, shell, bevel_mod, jitter, join, text_mesh, bar_pull, screw, planar_uv
import kitchen

R = random.Random(11)
M = kitchen.M
H = 2.4


# ------------------------------------------------------------------ soft-goods primitive
def rag_rug(name, w, d, at, rot=0.0, seed=7):
    """Sakiori rag rug: a thick woven slab with hand-beaten edges, relaxed ripples and a knotted cotton warp fringe."""
    rng = random.Random(seed)
    nx, ny = 72, 40
    nz = lambda x, y, k: noise.noise(Vector((x * k + seed, y * k, seed * 0.31)))
    bm = bmesh.new(); uvl = bm.loops.layers.uv.new('UVMap'); uv = {}
    def grid(top):
        g = []
        for j in range(ny + 1):
            row = []
            for i in range(nx + 1):
                u, v = i / nx, j / ny
                x, y = (u - 0.5) * w, (v - 0.5) * d
                y += (v - 0.5) * 2 * (0.0035 * nz(x, 0, 9) + 0.0016 * math.sin(x * 210 + seed))      # each weft turns back at its own length
                x += (u - 0.5) * 2 * 0.003 * nz(0, y, 11)
                e = min(u * w, (1 - u) * w, v * d, (1 - v) * d)
                k = min(1.0, e / 0.007); k = math.sqrt(max(0.0, 1 - (1 - k) ** 2))
                ripple = 0.0022 * max(0.0, nz(x, y, 5)) + 0.0010 * nz(x, y, 17)
                z = 0.0012 + (0.0062 + ripple) * k if top else 0.0006
                q = bm.verts.new((x, y, z)); uv[q] = (u, v); row.append(q)
            g.append(row)
        return g
    T, U = grid(True), grid(False)
    for j in range(ny):
        for i in range(nx):
            bm.faces.new((T[j][i], T[j][i + 1], T[j + 1][i + 1], T[j + 1][i])); bm.faces.new((U[j][i], U[j + 1][i], U[j + 1][i + 1], U[j][i + 1]))
    rim = lambda g: [g[0][i] for i in range(nx)] + [g[j][nx] for j in range(ny)] + [g[ny][i] for i in range(nx, 0, -1)] + [g[j][0] for j in range(ny, 0, -1)]
    a, b = rim(T), rim(U)
    for i in range(len(a)):
        k = (i + 1) % len(a); bm.faces.new((a[i], b[i], b[k], a[k]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    for f in bm.faces:
        for l in f.loops: l[uvl].uv = uv[l.vert]
    ob = mesh_obj(name, bm)
    _finish(ob, mat('RagRugFabric', tex='rag_rug', normal=1.0), 0, 2, 60)
    parts, cotton = [ob], mat('WarpFabric', (0.72, 0.64, 0.50), 0.93)
    n = 23
    for sx in (-1, 1):
        for t in range(n):
            y0 = (t + 0.5) / n * d - d / 2 + rng.uniform(-0.002, 0.002); x0 = sx * (w / 2 - 0.002); tw = rng.uniform(-0.25, 0.25)
            kx = x0 + sx * rng.uniform(0.007, 0.010)
            parts.append(tube(f'{name}_Knot{sx}{t}', [(x0, y0, 0.0034), (kx - sx * 0.002, y0, 0.0040), (kx + sx * 0.0025, y0 + 0.0004, 0.0038)], 0.0026, cotton, res=2, bevel_res=1))
            for c in range(3):
                L, bend, sp = rng.uniform(0.026, 0.040), rng.uniform(-0.007, 0.007), (c - 1) * 0.0022
                parts.append(tube(f'{name}_Fr{sx}{t}{c}', [(kx, y0 + sp * 0.4, 0.0036), (kx + sx * L * 0.45, y0 + sp + tw * L * 0.4, 0.0022 + rng.uniform(0, 0.0012)), (kx + sx * L, y0 + sp * 1.9 + tw * L + bend, 0.0011)], 0.00085, cotton, res=2, bevel_res=0))
    o = join(parts, name)
    o.matrix_world = Matrix.Translation(Vector(at)) @ Matrix.Rotation(rot, 4, 'Z')
    return o


def pillow(name, w, d, r, top, bot, at, mat_, rings=16, seg=6, rot=0.0, wrinkle=0.0, wscale=0.05, piping=None, seed=0.0):
    """Radial loft between a rounded-rect seam (s=1) and the center (s=0).
    top(s, x, y)/bot(s, x, y) give z offsets; the seam sits at z=0."""
    bm = bmesh.new()
    ss = [math.sin((k / rings) * math.pi / 2) ** 0.7 for k in range(1, rings + 1)]
    outline = rrect(w, d, r, seg)
    n = len(outline)

    def zf(fn, s, x, y):
        z = fn(s, x, y)
        if wrinkle:
            p = Vector((x / wscale + seed, y / wscale, seed * 0.37))
            z += wrinkle * noise.noise(p) * (0.4 + s)
        return z
    ringsT, ringsB = [], []
    for k, s in enumerate(ss):
        pts = [(px * s, py * s) for px, py in outline]
        if k == len(ss) - 1:
            seam = [bm.verts.new((x, y, 0.0)) for x, y in pts]
            ringsT.append(seam); ringsB.append(seam)
        else:
            ringsT.append([bm.verts.new((x, y, zf(top, s, x, y))) for x, y in pts])
            ringsB.append([bm.verts.new((x, y, zf(bot, s, x, y))) for x, y in pts])
    cT = bm.verts.new((0, 0, top(0, 0, 0))); cB = bm.verts.new((0, 0, bot(0, 0, 0)))
    for rings_, c, flip in ((ringsT, cT, False), (ringsB, cB, True)):
        for j in range(n):
            f = (c, rings_[0][j], rings_[0][(j + 1) % n])
            bm.faces.new(f[::-1] if flip else f)
        for a, b in zip(rings_[:-1], rings_[1:]):
            for j in range(n):
                jj = (j + 1) % n
                f = (a[j], b[j], b[jj], a[jj])
                bm.faces.new(f[::-1] if flip else f)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-6)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    ob = mesh_obj(name, bm)
    _finish(ob, mat_, 0, 2, 75)
    box_uv(ob, 0.35)
    parts = [ob]
    if piping is not None:
        parts.append(tube(name + '_Piping', [(x, y, 0.0) for x, y in resample_closed(outline, 0.03)], 0.0045, piping, res=2, bevel_res=2, cyclic=True))
    o = join(parts, name) if len(parts) > 1 else ob
    o.matrix_world = Matrix.Translation(Vector(at)) @ Matrix.Rotation(rot, 4, 'Z')
    return o


def resample_closed(pts, step):
    out = []
    for i in range(len(pts)):
        a, b = Vector(pts[i]), Vector(pts[(i + 1) % len(pts)])
        k = max(1, int((b - a).length / step))
        out += [tuple(a.lerp(b, j / k)) for j in range(k)]
    return out


def dome(h, p=3.0, q=0.45):
    return lambda s, x, y: h * max(0.0, 1 - s ** p) ** q


# ------------------------------------------------------------------ dining set
def dining():
    x0, y0, w, d, h = 1.0, 0.92, 1.2, 0.75, 0.72
    cx, cy = x0 + w / 2, y0 + d / 2
    top = slab('Table_Top', rrect(w, d, 0.018, 5), 0.028, at=(cx, cy, h - 0.028), plane='XY', mat_=M['oak'], bevel=0.0065, segs=4, uv=0.9)
    tag(top, surface='table')
    parts = []
    lx, ly = w / 2 - 0.06, d / 2 - 0.06
    for sx in (-1, 1):
        for sy in (-1, 1):
            secs = []
            for t in (0.0, 0.08, 0.6, 1.0):
                z = (h - 0.028) * (1 - t)
                s = 0.043 - 0.013 * t
                secs.append((rrect(s, s, 0.005, 3, cx + sx * (lx - 0.012 * (1 - t)), cy + sy * (ly - 0.012 * (1 - t))), z))
            parts.append(loft(f'Table_Leg{sx}{sy}', secs[::-1], M['oak'], cap_bottom=True, cap_top=True, smooth=40, uv=0.6))
    # aprons with a softly arched lower edge
    for nm, L, at, plane in (('Table_ApronS', w - 0.16, (cx, cy - ly + 0.004, h - 0.028), 'XZ'), ('Table_ApronN', w - 0.16, (cx, cy + ly - 0.024, h - 0.028), 'XZ'),
                             ('Table_ApronW', d - 0.16, (cx - lx + 0.004, cy, h - 0.028), 'YZ'), ('Table_ApronE', d - 0.16, (cx + lx - 0.024, cy, h - 0.028), 'YZ')):
        arch = [(-L / 2, -0.07)] + [(-L / 2 + L * k / 16, -0.07 + 0.014 * math.sin(math.pi * k / 16)) for k in range(1, 16)] + [(L / 2, -0.07), (L / 2, 0.0), (-L / 2, 0.0)]
        parts.append(slab(nm, arch, 0.02, at=at, plane=plane, mat_=M['oak'], bevel=0.002, uv=0.6))
    join(parts, 'Table_Base')
    for i, (ccx, ccy, rot) in enumerate([(0.62, 1.12, -math.pi / 2 + 0.25), (1.85, 1.9, math.pi)]):
        chair(f'Chair{i}', ccx, ccy, rot)
    pendant(1.6, 1.3)


def chair(name, cx, cy, rot):
    """Café chair: saddle-carved seat, splayed turned legs, steam-bent back rail on spindles, tie-on cushion."""
    e = empty(name, (cx, cy, 0))
    wood = M['oak2']
    parts = []
    seat = pillow(name + '_Seat', 0.42, 0.4, 0.07, lambda s, x, y: 0.016 - 0.007 * (1 - s ** 2) * (1 - min(1, abs(x) / 0.06)) * 0 - 0.006 * max(0.0, 1 - s ** 2) + 0.004 * (1 - s ** 6),
                  lambda s, x, y: -0.018 * max(0.0, 1 - s ** 8) ** 0.3, (cx, cy, 0.44), wood, rings=12)
    parts.append(seat)
    for sx in (-1, 1):
        for sy in (-1, 1):
            top_ = Vector((cx + sx * 0.16, cy + sy * 0.15, 0.425))
            foot = Vector((cx + sx * 0.19, cy + sy * 0.18, 0.0))
            prof = [(0.0, 0.0), (0.0125, 0.0), (0.013, 0.01), (0.0155, 0.2), (0.017, 0.33), (0.016, 0.41), (0.012, 0.425), (0.0, 0.425)]
            leg = lathe(f'{name}_Leg{sx}{sy}', prof, (0, 0, 0), wood, steps=16)
            dvec = (top_ - foot)
            leg.matrix_world = Matrix.Translation(foot) @ Vector((0, 0, 1)).rotation_difference(dvec.normalized()).to_matrix().to_4x4() @ Matrix.Scale(dvec.length / 0.425, 4, (0, 0, 1))
            parts.append(leg)
    for sx in (-1, 1):  # side stretchers
        parts.append(tube(f'{name}_Str{sx}', [(cx + sx * 0.177, cy - 0.165, 0.16), (cx + sx * 0.18, cy, 0.158), (cx + sx * 0.177, cy + 0.165, 0.16)], 0.008, wood, res=4, bevel_res=2))
    # back: two posts continuing from rear legs, curved crest rail, three spindles
    for sx in (-1, 1):
        parts.append(tube(f'{name}_Post{sx}', [(cx + sx * 0.16, cy + 0.15, 0.44), (cx + sx * 0.163, cy + 0.17, 0.62), (cx + sx * 0.165, cy + 0.19, 0.8)], 0.012, wood, res=8, bevel_res=3))
    crest = []
    for k in range(13):
        t = k / 12
        x = cx - 0.18 + 0.36 * t
        crest.append((x, cy + 0.19 + 0.035 * math.sin(math.pi * t) * -1 + 0.035, 0.79))
    cr = sweep(f'{name}_Crest', crest, [(-0.009, -0.035), (0.009, -0.035), (0.011, 0.0), (0.009, 0.03), (-0.009, 0.03), (-0.011, 0.0)], wood, uv=0.5)
    parts.append(cr)
    for k in (-1, 0, 1):
        parts.append(tube(f'{name}_Spindle{k}', [(cx + k * 0.07, cy + 0.165, 0.46), (cx + k * 0.072, cy + 0.19, 0.62), (cx + k * 0.075, cy + 0.215, 0.76)], 0.0065, wood, res=6, bevel_res=2))
    cush = pillow(name + '_Cushion', 0.36, 0.34, 0.06, dome(0.024, 2.5, 0.5), dome(-0.006, 4, 0.4), (cx, cy - 0.005, 0.456), M['mustard'], rings=12, wrinkle=0.0016, wscale=0.04, piping=M['mustard'], seed=cx)
    parts.append(cush)
    for sx in (-1, 1):
        parts.append(tube(f'{name}_Tie{sx}', [(cx + sx * 0.15, cy + 0.165, 0.465), (cx + sx * 0.16, cy + 0.168, 0.5), (cx + sx * 0.165, cy + 0.155, 0.49), (cx + sx * 0.17, cy + 0.13, 0.46), (cx + sx * 0.175, cy + 0.12, 0.43)], 0.003, M['mustard'], res=6, bevel_res=1))
    ob = join(parts, name + '_Mesh')
    link_parent(ob, e)
    e.rotation_euler = (0, 0, rot)


def pendant(px, py):
    """Washi lantern on a helical bamboo rib: paper sags between rib turns, crinkled by hand."""
    top, hgt, R0 = 1.56, 0.32, 0.17
    turns = 11
    prof = []
    N = 120
    for k in range(N + 1):
        t = k / N
        r = R0 * (math.sin(math.pi * (0.06 + 0.88 * t)) ** 0.75)
        prof.append((r, -hgt * t))
    rings = []
    bm = bmesh.new()
    steps = 72
    for i in range(steps):
        a = i / steps * math.tau
        ring = []
        for k, (r, z) in enumerate(prof):
            t = k / N
            phase = t * turns - a / math.tau
            sag = 1 - 0.035 * abs(math.sin(math.pi * phase)) * (0.3 + math.sin(math.pi * t))
            ring.append(bm.verts.new((px + r * sag * math.cos(a), py + r * sag * math.sin(a), top + z)))
        rings.append(ring)
    for i in range(steps):
        a_, b_ = rings[i], rings[(i + 1) % steps]
        for k in range(N):
            bm.faces.new((a_[k], b_[k], b_[k + 1], a_[k + 1]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    shade = mesh_obj('Pendant_Shade', bm)
    _finish(shade, M['lampshade'], 0, 2, 80)
    box_uv(shade, 0.2)
    jitter(shade, 0.0012, 0.025, seed=3.1)
    shell(shade, 0.0012, 0.0)
    pts = []
    for k in range(turns * 24 + 1):
        t = k / (turns * 24)
        r = R0 * (math.sin(math.pi * (0.06 + 0.88 * t)) ** 0.75) + 0.0009
        a = t * turns * math.tau
        pts.append((px + r * math.cos(a), py + r * math.sin(a), top - hgt * t))
    rib = tube('Pendant_Rib', pts, 0.0011, mat('Bamboo', (0.55, 0.42, 0.26), 0.6), res=2, bevel_res=1)
    for nm, zz, rr in (('Pendant_RingT', top - 0.004, R0 * math.sin(math.pi * 0.07) ** 0.75), ('Pendant_RingB', top - hgt + 0.004, R0 * math.sin(math.pi * 0.93) ** 0.75)):
        tube(nm, [(px + rr * math.cos(a), py + rr * math.sin(a), zz) for a in [j * math.tau / 24 for j in range(24)]], 0.0016, M['wire'], res=2, bevel_res=1, cyclic=True)
    tube('Pendant_Cord', [(px, py, H), (px, py, top + 0.06)], 0.0025, M['blackmatte'], bevel_res=1)
    lathe('Pendant_Rose', [(0, 0), (0.05, 0), (0.05, -0.012), (0.045, -0.018), (0.012, -0.024), (0, -0.024)], (px, py, H), M['plastic_w'], steps=32)
    lathe('Pendant_Socket', [(0, 0), (0.016, 0), (0.017, -0.004), (0.017, -0.05), (0.014, -0.055), (0, -0.055)], (px, py, top + 0.06), M['blackmatte'], steps=20)
    lathe('Pendant_Bulb', [(0, 0), (0.013, 0), (0.014, -0.01), (0.03, -0.045), (0.032, -0.07), (0.022, -0.095), (0, -0.102)], (px, py, top - 0.0), M['warmlight'], steps=24)
    tag(empty('Light_Pendant', (px, py, top - 0.12)), light='pendant')


# ------------------------------------------------------------------ cupboard (shokkidana)
def door_mesh(name, w, h, t, rail, mat_, glass=None, knob_x=None, knob_z=0.0, knob_mat=None):
    """Frame-and-panel (or glazed) door built at origin, face at y=0 toward -y, depth +y."""
    hw, hh = w / 2 - rail / 2, h / 2 - rail / 2
    path = [(-hw, 0, -hh), (hw, 0, -hh), (hw, 0, hh), (-hw, 0, hh)]
    parts = [sweep(name + '_Frame', path, kitchen.frame_profile(rail / 2, t), mat_, closed=True, up=(0, 1, 0), uv=0.5)]
    if glass is not None:
        g = slab(name + '_Pane', rrect(w - 2 * rail + 0.012, h - 2 * rail + 0.012, 0.001, 1), 0.004, at=(0, 0.009, 0), plane='XZ', mat_=glass)
        parts.append(g)
        # glazing bead
        bh, bv = w / 2 - rail + 0.004, h / 2 - rail + 0.004
        parts.append(sweep(name + '_Bead', [(-bh, 0.013, -bv), (bh, 0.013, -bv), (bh, 0.013, bv), (-bh, 0.013, bv)], [(0.0, 0.0), (0.006, 0.0), (0.0, 0.006)], mat_, closed=True, up=(0, 1, 0)))
    else:
        parts.append(slab(name + '_Panel', rrect(w - 2 * rail + 0.012, h - 2 * rail + 0.012, 0.002, 2), 0.009, at=(0, 0.007, 0), plane='XZ', mat_=mat_, bevel=0.003))
    if knob_x is not None:
        kn = lathe(name + '_Knob', [(0, 0), (0.009, 0), (0.0095, 0.002), (0.005, 0.009), (0.0055, 0.014), (0.0115, 0.02), (0.012, 0.024), (0.008, 0.028), (0, 0.0285)], (0, 0, 0), knob_mat or M['brass'], steps=28)
        kn.matrix_world = Matrix.Translation((knob_x, 0, knob_z)) @ Matrix.Rotation(math.pi / 2, 4, 'X')
        parts.append(kn)
    return join(parts, name)


def place(ob, center, facing):
    """Rotate a door built facing -y to face +y/-x/+x and move its face center to `center`."""
    rz = {'-y': 0.0, '+y': math.pi, '+x': math.pi / 2, '-x': -math.pi / 2}[facing]
    ob.matrix_world = Matrix.Translation(Vector(center)) @ Matrix.Rotation(rz, 4, 'Z')
    apply_mods(ob)
    me = ob.data
    me.transform(ob.matrix_world)
    ob.matrix_world = Matrix.Identity(4)


def shokkidana():
    x0, x1, y0, y1 = 2.3, 3.3, 0.0, 0.42
    cx = (x0 + x1) / 2
    box('Shokki_Lower', (x1 - x0 - 0.04, y1 - y0 - 0.02, 0.77), (x0 + 0.02, y0, 0.08), M['oak'], bevel=0.002, uv=0.8)
    for sx in (x0, x1 - 0.022):
        slab(f'Shokki_Side{sx:.2f}', rrect(y1 - y0, 0.85, 0.002, 2), 0.022, at=(sx, (y0 + y1) / 2, 0.425), plane='YZ', mat_=M['oak'], bevel=0.002, uv=0.8)
    box('Shokki_Plinth', (x1 - x0 - 0.06, 0.02, 0.075), (x0 + 0.03, y1 - 0.06, 0.0), M['plinth'], bevel=0.001)
    for i, (xa, xb, hg) in enumerate([(x0 + 0.022, cx, 'L'), (cx, x1 - 0.022, 'R')]):
        root = empty(f'Shokki_LowDoor{i}', (xa + 0.0015 if hg == 'L' else xb - 0.0015, y1 - 0.0, 0.4))
        w = xb - xa - 0.003
        dm = door_mesh(f'Shokki_LowDoor{i}_Mesh', w, 0.6, 0.019, 0.06, M['oak'], knob_x=(w / 2 - 0.04) * (1 if hg == 'L' else -1) * -1, knob_z=0.2)
        place(dm, ((xa + xb) / 2, y1 + 0.019, 0.4), '+y')
        link_parent(dm, root)
        tag(root, hinge=hg, interact='cabinet')
    dr = slab('Shokki_Drawer', rrect(x1 - x0 - 0.048, 0.13, 0.003, 2), 0.019, at=(cx, y1 + 0.019 - 0.019, 0.775), plane='XZ', mat_=M['oak'], bevel=0.0025, uv=0.8)
    for k in (-1, 1):
        kb = lathe(f'Shokki_DrawerKnob{k}', [(0, 0), (0.009, 0), (0.0095, 0.002), (0.005, 0.009), (0.0055, 0.014), (0.0115, 0.02), (0.012, 0.024), (0.008, 0.028), (0, 0.0285)], (0, 0, 0), M['brass'], steps=24)
        kb.matrix_world = Matrix.Translation((cx + k * 0.24, y1 + 0.019, 0.775)) @ Matrix.Rotation(-math.pi / 2, 4, 'X')
    top = slab('Shokki_Counter', rrect(x1 - x0 + 0.02, y1 - y0 + 0.025, 0.008, 3), 0.026, at=(cx, (y0 + y1) / 2 + 0.0125, 0.85), plane='XY', mat_=M['oak2'], bevel=0.005, segs=4, uv=0.8)
    tag(empty('Surf_Shokki', (cx, 0.22, 0.876)), surface='shokki')
    uy1 = 0.32
    box('Shokki_UpperBack', (x1 - x0, 0.02, 0.95), (x0, 0.0, 1.05), M['oak'], bevel=0.002)
    slab('Shokki_UpperTop', rrect(x1 - x0 + 0.03, uy1 + 0.02, 0.006, 3), 0.03, at=(cx, uy1 / 2 + 0.01, 2.0), plane='XY', mat_=M['oak'], bevel=0.004, uv=0.8)
    cprof = [(0.0, 0.0), (0.004, 0.0), (0.006, 0.006), (0.012, 0.01), (0.018, 0.012), (0.02, 0.016), (0.02, 0.022), (0.0, 0.022)]
    sweep('Shokki_Crown', [(x0 - 0.015, 0.0, 2.03), (x0 - 0.015, uy1 + 0.02, 2.03), (x1 + 0.015, uy1 + 0.02, 2.03), (x1 + 0.015, 0.0, 2.03)], cprof[::-1], M['oak'])
    box('Shokki_UpperBot', (x1 - x0, uy1, 0.03), (x0, 0.0, 1.05), M['oak'], bevel=0.003)
    for sx in (x0, x1 - 0.022):
        slab(f'Shokki_UpperSide{sx:.2f}', rrect(uy1, 0.98, 0.002, 2), 0.022, at=(sx, uy1 / 2, 1.05 + 0.49), plane='YZ', mat_=M['oak'], bevel=0.002, uv=0.8)
    for i, z in enumerate([1.38, 1.7]):
        slab(f'Shokki_GlassShelf{i}', rrect(x1 - x0 - 0.05, uy1 - 0.04, 0.004, 2), 0.006, at=(cx, uy1 / 2, z), plane='XY', mat_=mat('ShelfGlass', (0.85, 0.92, 0.9), 0.03, alpha=0.3), bevel=0.0015)
    for k, z in enumerate([1.08, 1.388, 1.708]):
        tag(empty(f'Shokki_Slot{k}', (cx, 0.16, z)), slot='plates')
    glass = mat('CabinetGlass', (0.9, 0.95, 0.94), 0.02, alpha=0.18)
    for i, (xa, xb, hg) in enumerate([(x0 + 0.022, cx, 'L'), (cx, x1 - 0.022, 'R')]):
        root = empty(f'Shokki_GlassDoor{i}', (xa + 0.0015 if hg == 'L' else xb - 0.0015, uy1 + 0.01, 1.53))
        w = xb - xa - 0.003
        dm = door_mesh(f'Shokki_GlassDoor{i}_Mesh', w, 0.93, 0.02, 0.045, M['oak'], glass=glass, knob_x=(w / 2 - 0.035) * (1 if hg == 'L' else -1) * -1, knob_z=-0.1)
        place(dm, ((xa + xb) / 2, uy1 + 0.02, 1.535), '+y')
        link_parent(dm, root)
        tag(root, hinge=hg, interact='plates')


# ------------------------------------------------------------------ entrance
def entrance():
    A = M['alu']
    # steel door frame: rebated aluminium section swept around the opening
    fprof = [(0.0, 0.0), (0.045, 0.0), (0.045, 0.012), (0.03, 0.012), (0.03, 0.14), (0.0, 0.14)]
    sweep('Door_Frame', [(0.252, -0.13, -0.14), (0.252, -0.13, 1.898), (1.048, -0.13, 1.898), (1.048, -0.13, -0.14)], [(s, t) for s, t in fprof], A, up=(0, 1, 0))
    d = empty('Entrance_Door', (1.05, -0.08, 0.9))
    tag(d, hinge='R', interact='front_door')
    leaf = slab('Door_Leaf', rrect(0.8, 2.02, 0.004, 2), 0.045, at=(0.65, -0.1, 0.88), plane='XZ', mat_=M['door'], bevel=0.003, uv=0.8)
    # pressed panel lines + edge
    grooves = [sweep(f'Door_Groove{k}', [(0.33, 0.0 - 0.0995 + 0.045, z), (0.97, -0.0995 + 0.045, z)], [(0.0, 0.0), (0.003, 0.0), (0.0015, 0.0015)], M['steel_dark'], uv=0.5) for k, z in enumerate((0.3, 1.55))]
    lv = empty('Door_Lever', (0.33, -0.05, 0.85))
    link_parent(lv, d)
    rose = lathe('Door_LeverRose', [(0, 0), (0.026, 0), (0.027, 0.003), (0.024, 0.009), (0.012, 0.012), (0, 0.012)], (0, 0, 0), M['chrome'], steps=32)
    rose.matrix_world = Matrix.Translation((0.33, -0.055, 0.85)) @ Matrix.Rotation(-math.pi / 2, 4, 'X')
    arm = sweep('Door_LeverArm', [(0.33, -0.043, 0.85), (0.33, -0.02, 0.85), (0.35, -0.012, 0.85), (0.45, -0.014, 0.846), (0.47, -0.02, 0.844)],
                [(-0.007, -0.009), (0.007, -0.009), (0.009, 0.0), (0.007, 0.009), (-0.007, 0.009), (-0.009, 0.0)], M['chrome'], up=(0, 0, 1))
    link_parent(join([rose, arm], 'Door_LeverMesh'), lv)
    bolt = lathe('Door_Deadbolt', [(0, 0), (0.022, 0), (0.023, 0.003), (0.02, 0.01), (0, 0.011)], (0, 0, 0), M['chrome'], steps=32)
    bolt.matrix_world = Matrix.Translation((0.33, -0.055, 1.02)) @ Matrix.Rotation(-math.pi / 2, 4, 'X')
    turn = slab('Door_Thumbturn', rrect(0.012, 0.042, 0.005, 3), 0.014, at=(0.33, -0.046, 1.02), plane='XZ', mat_=M['chrome'], bevel=0.003)
    scope = lathe('Door_Peephole', [(0, 0), (0.012, 0), (0.0125, 0.004), (0.009, 0.012), (0.006, 0.013), (0, 0.012)], (0, 0, 0), M['chrome'], steps=24)
    scope.matrix_world = Matrix.Translation((0.65, -0.055, 1.5)) @ Matrix.Rotation(-math.pi / 2, 4, 'X')
    # U-guard (door guard) folded open
    ug = [tube('Door_UGuard', [(0.29, -0.047, 1.25), (0.27, -0.03, 1.25), (0.27, -0.03, 1.31), (0.29, -0.047, 1.31)], 0.004, M['chrome'], res=6, bevel_res=2)]
    ug.append(slab('Door_UGuardBase', rrect(0.026, 0.08, 0.006, 3), 0.008, at=(0.29, -0.055, 1.28), plane='XZ', mat_=M['chrome'], bevel=0.002))
    # mail slot box inside with hinged lid
    mb = slab('Mailbox_Inner', rrect(0.34, 0.13, 0.01, 3), 0.09, at=(0.65, -0.055, 0.985), plane='XZ', mat_=M['door'], bevel=0.004)
    tag(mb, interact='mailbox')
    lid = slab('Mailbox_Lid', rrect(0.32, 0.11, 0.008, 3), 0.01, at=(0.65, 0.033, 0.985), plane='XZ', mat_=mat('MailboxLid', (0.48, 0.46, 0.43), 0.4, 0.5), bevel=0.003)
    # door closer at the head
    closer = slab('Door_CloserBody', rrect(0.26, 0.055, 0.02, 4), 0.045, at=(0.55, -0.055, 1.84), plane='XZ', mat_=M['alu'], bevel=0.006)
    carm = tube('Door_CloserArm', [(0.45, -0.03, 1.86), (0.38, 0.0, 1.875), (0.3, 0.005, 1.885)], 0.007, M['alu'], res=4)
    link_parent(join([leaf] + grooves + [bolt, turn, scope] + ug + [mb, lid, closer, carm], 'Door_LeafMesh'), d)
    tag(empty('Station_Mailbox', (0.65, 0.6, 1.0)), station='mailbox')
    # getabako: frame doors, oak top, ceramic key tray
    box('Getabako', (0.34, 0.7, 0.9), (0.0, 0.12, -0.12), M['oak'], bevel=0.002, uv=0.8)
    for i, (ya, yb, hg) in enumerate([(0.12, 0.47, 'L'), (0.47, 0.82, 'R')]):
        w = yb - ya - 0.003
        dm = door_mesh(f'Getabako_Door{i}', w, 0.8, 0.019, 0.05, M['oak'], knob_x=(w / 2 - 0.035) * (1 if i == 0 else -1), knob_z=0.3)
        place(dm, (0.36, (ya + yb) / 2, 0.33), '+x')
    slab('Getabako_Top', rrect(0.38, 0.72, 0.008, 3), 0.022, at=(0.19, 0.47, 0.78), plane='XY', mat_=M['oak2'], bevel=0.004, uv=0.8)
    lathe('KeyTray', [(0.0, 0.0), (0.06, 0.0), (0.066, 0.004), (0.068, 0.013), (0.064, 0.0145), (0.057, 0.006), (0.0, 0.005)], (0.18, 0.3, 0.802), mat('CeramicSpeckle', (0.85, 0.82, 0.76), 0.35), steps=48)
    pillow('Genkan_Mat', 0.6, 0.42, 0.03, dome(0.006, 6, 0.3), dome(-0.001, 6, 0.3), (0.62, 0.52, -0.12 + 0.002), mat('DoorMat', tex='rough_linen', tint=(0.50, 0.40, 0.29), normal=1.4), rings=6, wrinkle=0.0015)
    rag_rug('Kitchen_Mat', 0.9, 0.5, (0.93, 2.31, 0.0), rot=math.radians(-1.6))


# ------------------------------------------------------------------ main room
def drape_duvet(mattress_objs, x0, x1, y0, y1, ztop):
    """Real cloth simulation: a quilted duvet falls onto the bed and settles."""
    w, d = x1 - x0, y1 - y0
    bpy.ops.mesh.primitive_grid_add(x_subdivisions=56, y_subdivisions=34, size=1, location=((x0 + x1) / 2, (y0 + y1) / 2, ztop + 0.08))
    cl = bpy.context.active_object
    cl.name = 'Bed_Duvet'
    cl.scale = (w, d, 1)
    apply_mods(cl)
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    for o in mattress_objs:
        o.modifiers.new('Col', 'COLLISION')
        o.collision.thickness_outer = 0.006
    md = cl.modifiers.new('Cloth', 'CLOTH')
    st = md.settings
    st.quality = 6; st.mass = 0.6; st.tension_stiffness = 22; st.compression_stiffness = 22; st.bending_stiffness = 1.2
    st.air_damping = 2.0
    md.collision_settings.distance_min = 0.006
    md.collision_settings.use_self_collision = False
    sc = bpy.context.scene
    sc.frame_start = 1; sc.frame_end = 48
    md.point_cache.frame_end = 48
    for f in range(1, 49):
        sc.frame_set(f)
    bpy.context.view_layer.objects.active = cl
    with bpy.context.temp_override(object=cl, active_object=cl):
        bpy.ops.object.modifier_apply(modifier='Cloth')
    for o in mattress_objs:
        o.modifiers.remove(o.modifiers['Col'])
    sc.frame_set(1)
    # quilt stitching: shallow channels every 0.25 m, puff between, then thickness
    for v in cl.data.vertices:
        u = (v.co.x - x0) / 0.25
        v.co.z += 0.004 * abs(math.sin(math.pi * u)) - 0.002
    shell(cl, 0.035, -1.0)
    sub = cl.modifiers.new('Sub', 'SUBSURF'); sub.levels = 1
    _finish(cl, mat('DuvetGingham', tex='gingham_blue', normal=0.8), 0, 2, 80)
    box_uv(cl, 0.5)
    return cl


def main_room():
    cx, cy = 5.15, 1.65
    # round chabudai on folding legs
    top = slab('LowTable_Top', circle2(0.42, 72), 0.026, at=(cx, cy, 0.31), plane='XY', mat_=M['oak'], bevel=0.007, segs=4, uv=0.8)
    ring = slab('LowTable_Apron', circle2(0.3, 64), 0.05, at=(cx, cy, 0.26), plane='XY', mat_=M['oak'], holes=[circle2(0.28, 64)[::-1]], bevel=0.002)
    legs = []
    for k in range(4):
        a = k * math.pi / 2 + math.pi / 4
        lx, ly = cx + 0.24 * math.cos(a), cy + 0.24 * math.sin(a)
        legs.append(loft(f'LowTable_Leg{k}', [(rrect(0.036, 0.036, 0.005, 2, lx, ly), 0.0), (rrect(0.045, 0.045, 0.005, 2, lx, ly), 0.26)], M['oak'], cap_bottom=True, cap_top=True, smooth=30))
    join([ring] + legs, 'LowTable_Base')
    # zabuton: tufted centre, corner tassels, piped seam
    for i, (zx, zy, m_, rot) in enumerate([(cx - 0.05, cy - 0.68, M['mustard'], 0.08), (cx + 0.7, cy + 0.12, M['indigo'], 1.4)]):
        def topf(s, x, y):
            return 0.034 * max(0.0, 1 - s ** 3) ** 0.45 - 0.014 * math.exp(-(x * x + y * y) / 0.0012)
        z = pillow(f'Zabuton{i}', 0.55, 0.59, 0.07, topf, dome(-0.022, 3, 0.45), (zx, zy, 0.023), m_, rings=16, rot=rot, wrinkle=0.0025, wscale=0.07, seed=i * 3.0)
        extras = []
        for sx in (-1, 1):
            for sy in (-1, 1):
                px, py = sx * 0.262, sy * 0.282
                extras.append(tube(f'Zabuton{i}_Tassel{sx}{sy}', [(px, py, 0.0), (px + sx * 0.012, py + sy * 0.012, -0.004), (px + sx * 0.02, py + sy * 0.02, -0.016)], 0.0035, m_, res=4, bevel_res=1))
        for a in (0.0, math.pi / 3, -math.pi / 3):
            extras.append(tube(f'Zabuton{i}_Tuft{a:.1f}', [(-0.012 * math.cos(a), -0.012 * math.sin(a), 0.021), (0, 0, 0.0235), (0.012 * math.cos(a), 0.012 * math.sin(a), 0.021)], 0.0018, m_, res=3, bevel_res=1))
        ex = join(extras, f'Zabuton{i}_Details')
        ex.matrix_world = z.matrix_world.copy()
    # bed: slatted oak frame, piped mattress, cloth-draped duvet, wrinkled pillow
    bx0, bx1, by0, by1 = 4.85, 6.85, 0.04, 1.04
    frame = []
    frame.append(slab('Bed_RailS', rrect(bx1 - bx0, 0.03, 0.004, 2), 0.16, at=((bx0 + bx1) / 2, by0 + 0.015, 0.06), plane='XY', mat_=M['oak'], bevel=0.004))
    frame.append(slab('Bed_RailN', rrect(bx1 - bx0, 0.03, 0.004, 2), 0.16, at=((bx0 + bx1) / 2, by1 - 0.015, 0.06), plane='XY', mat_=M['oak'], bevel=0.004))
    frame.append(slab('Bed_RailE', rrect(0.03, by1 - by0, 0.004, 2), 0.16, at=(bx1 - 0.015, (by0 + by1) / 2, 0.06), plane='XY', mat_=M['oak'], bevel=0.004))
    for sx in (bx0 + 0.03, bx1 - 0.03):
        for sy in (by0 + 0.03, by1 - 0.03):
            frame.append(slab(f'Bed_Foot{sx:.2f}{sy:.2f}', rrect(0.06, 0.06, 0.008, 2), 0.07, at=(sx, sy, 0.0), plane='XY', mat_=M['oak'], bevel=0.004))
    head = [(-0.5, 0.0), (0.5, 0.0), (0.5, 0.5)] + [(0.5 - k / 20, 0.5 + 0.06 * math.sin(math.pi * k / 20)) for k in range(1, 20)] + [(-0.5, 0.5)]
    frame.append(slab('Bed_Headboard', head, 0.03, at=(bx0 - 0.03, (by0 + by1) / 2, 0.0), plane='YZ', mat_=M['oak'], bevel=0.006, segs=4))
    join(frame, 'Bed_Frame')
    mat_o = slab('Bed_Mattress', rrect(bx1 - bx0 - 0.04, by1 - by0 - 0.04, 0.06, 6), 0.17, at=((bx0 + bx1) / 2, (by0 + by1) / 2, 0.21), plane='XY', mat_=M['duvet'], bevel=0.035, segs=6, uv=0.5)
    apply_mods(mat_o)
    for z in (0.215, 0.375):
        tube(f'Bed_MattressPiping{z:.2f}', [(x, y, z) for x, y in resample_closed(rrect(bx1 - bx0 - 0.045, by1 - by0 - 0.045, 0.058, 6, (bx0 + bx1) / 2, (by0 + by1) / 2), 0.05)], 0.004, M['duvet'], res=1, bevel_res=2, cyclic=True)
    duvet = drape_duvet([mat_o, bpy.data.objects['Bed_Frame']], bx0 + 0.45, bx1 + 0.08, by0 + 0.005, by1 + 0.16, 0.38)
    pillow('Bed_Pillow', 0.6, 0.4, 0.09, dome(0.055, 2.2, 0.6), dome(-0.03, 2.5, 0.55), (bx0 + 0.25, (by0 + by1) / 2, 0.42), mat('PillowCream', (0.94, 0.9, 0.82), 0.8), rot=math.pi / 2 + 0.06, wrinkle=0.006, wscale=0.06, seed=4.0)
    # low shelf with books
    shelf = slab('LowShelf', rrect(1.4, 0.36, 0.004, 2), 0.42, at=(4.4, 2.98, 0.0), plane='XY', mat_=M['oak'], bevel=0.003, uv=0.8)
    apply_mods(shelf)
    for i in range(3):
        c = slab('cub', rrect(0.42, 0.36, 0.006, 2), 0.36, at=(3.94 + i * 0.46, 2.94, 0.03), plane='XY')
        kitchen.cut(shelf, c, False)
    tag(empty('Surf_LowShelf', (4.4, 2.98, 0.42)), surface='lowshelf')
    cols = [(0.62, 0.2, 0.18), (0.18, 0.3, 0.42), (0.85, 0.78, 0.6), (0.3, 0.42, 0.3), (0.72, 0.52, 0.28), (0.9, 0.88, 0.84), (0.42, 0.25, 0.3)]
    books = []
    x = 3.745
    k = 0
    while x < 4.13:
        bw = R.uniform(0.016, 0.034); bh = R.uniform(0.2, 0.3); bd = R.uniform(0.15, 0.21)
        lean = 0.0 if x < 4.06 else -0.25
        b = slab(f'Book{k}', rrect(bw, bd, 0.003, 2), bh, at=(0, 0, 0), plane='XY', mat_=mat(f'BookCloth{k % 7}', cols[k % 7], 0.7), bevel=0.0015)
        apply_mods(b)
        b.matrix_world = Matrix.Translation((x + bw / 2, 2.98 - 0.0 + (0.18 - bd) / 2, 0.03)) @ Matrix.Rotation(lean, 4, 'Y')
        books.append(b)
        x += bw + 0.001
        k += 1
    join(books, 'LowShelf_Books')
    # gallery wall: framed cork + photo slots
    box('Gallery_Cork', (1.6, 0.012, 0.8), (3.75, 3.178, 1.0), M['cork'], bevel=0.002, uv=0.42)
    gp = [(3.75, 3.17, 1.0), (5.35, 3.17, 1.0), (5.35, 3.17, 1.8), (3.75, 3.17, 1.8)]
    sweep('Gallery_Frame', gp, [(-0.02, 0.0), (0.0, 0.0), (0.002, 0.012), (-0.018, 0.016), (-0.022, 0.012)][::-1], M['oak2'], closed=True, up=(0, -1, 0))
    for k in range(12):
        tag(empty(f'PhotoSlot_{k}', (3.9 + (k % 6) * 0.25, 3.165, 1.6 - (k // 6) * 0.36)), slot='photo')
    tag(empty('Station_Gallery', (4.55, 2.2, 1.3)), station='gallery')
    air_conditioner(3.45, 1.0, 2.04)
    # ceiling light: adapter, acrylic diffuser with moulded ring
    lathe('CeilingLight', [(0.0, 0.0), (0.27, 0.0), (0.275, -0.008), (0.27, -0.03), (0.25, -0.07), (0.2, -0.09), (0.12, -0.098), (0.0, -0.1)], (5.2, 1.6, H),
          mat('Acrylic', (0.97, 0.97, 0.95), 0.3, emission=(1.0, 0.95, 0.88), emit_strength=0.0), steps=96)
    lathe('CeilingLight_Ring', [(0.18, -0.092), (0.2, -0.089), (0.2, -0.0875), (0.18, -0.0905)], (5.2, 1.6, H), M['plastic_w'], steps=96)
    tag(empty('Light_Ceiling', (5.2, 1.6, H - 0.12)), light='ceiling')
    lathe('SmokeDetector', [(0, 0), (0.05, 0), (0.05, -0.012), (0.045, -0.03), (0.02, -0.036), (0, -0.036)], (2.0, 1.8, H), M['plastic_w'], steps=40)


def air_conditioner(x0, y0, z0):
    """Wall split unit: rounded body, seam-split front panel, motorised louvre, top intake grille, status LEDs."""
    L = 0.8
    side = [(0.0, 0.0), (0.0, 0.28), (0.16, 0.28), (0.2, 0.272), (0.226, 0.25), (0.238, 0.21), (0.24, 0.12), (0.232, 0.07), (0.215, 0.045), (0.17, 0.02), (0.1, 0.004), (0.04, 0.0)]
    bm = bmesh.new()
    a = [bm.verts.new((x0 + px, y0, z0 + pz)) for px, pz in side]
    b = [bm.verts.new((x0 + px, y0 + L, z0 + pz)) for px, pz in side]
    bm.faces.new(a[::-1]); bm.faces.new(b)
    for i in range(len(side)):
        j = (i + 1) % len(side)
        bm.faces.new((a[i], a[j], b[j], b[i]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    body = mesh_obj('AC_Body', bm)
    _finish(body, M['ac'], 0, 2, 35); bevel_mod(body, 0.012, 5, 35)
    seam = sweep('AC_Seam', [(x0 + 0.241, y0 + 0.01, z0 + 0.15), (x0 + 0.241, y0 + L - 0.01, z0 + 0.15)], [(0.0, -0.0008), (0.0012, -0.0008), (0.0012, 0.0008), (0.0, 0.0008)], M['plastic_g'], up=(0, 0, 1))
    flap = []
    for k in range(9):
        t = k / 8
        flap.append((x0 + 0.17 + 0.05 * t, y0 + 0.02, z0 + 0.012 - 0.012 * math.sin(math.pi * t)))
    lv = sweep('AC_Louvre', [(x0 + 0.2, y0 + 0.03, z0 + 0.004), (x0 + 0.2, y0 + L - 0.03, z0 + 0.004)],
               [(-0.035, 0.0), (0.035, -0.004), (0.038, -0.0015), (-0.033, 0.0025)], M['ac'], up=(0, 0, 1))
    grille = [slab(f'AC_Slot{k}', rrect(0.006, L - 0.08, 0.003, 2), 0.002, at=(x0 + 0.04 + k * 0.012, y0 + L / 2, z0 + 0.2795), plane='XY', mat_=M['plastic_g']) for k in range(9)]
    leds = [lathe(f'AC_LED{k}', [(0, 0), (0.0022, 0), (0.0018, 0.0012), (0, 0.0014)], (0, 0, 0), mat('ACLed', (0.3, 0.8, 0.5), 0.3, emission=(0.4, 1.0, 0.6), emit_strength=2.0 if k == 0 else 0.0), steps=10) for k in range(2)]
    for k, l in enumerate(leds):
        l.matrix_world = Matrix.Translation((x0 + 0.2395, y0 + L - 0.08 - k * 0.012, z0 + 0.13)) @ Matrix.Rotation(math.pi / 2, 4, 'Y')
    logo = text_mesh('AC_Logo', 'kaze', 'Fraunces-VF.ttf', 0.018, 0.0006, (x0 + 0.2405, y0 + 0.1, z0 + 0.17), rot=(math.pi / 2, 0, math.pi / 2), mat_=M['plastic_g'])
    join([body, seam, lv, logo] + grille + leds, 'AC_Unit')


# ------------------------------------------------------------------ hedgehog's cabin
def hedgehog_home(cx, cy):
    e = empty('HedgehogHome', (cx, cy, 0))
    tag(e, interact='hh_home')
    wood = M['oak2']
    parts = [slab('HHome_Base', rrect(0.5, 0.36, 0.02, 4), 0.02, at=(cx, cy, 0.0), plane='XY', mat_=wood, bevel=0.004)]
    # log-cabin walls: stacked rounded logs with notched corners
    for k in range(6):
        z = 0.02 + k * 0.033 + 0.0165
        for (ax, ay, bx, by) in ((-0.18, -0.12, 0.18, -0.12), (-0.18, 0.11, 0.18, 0.11)):
            if ay < 0 and z < 0.125:  # leave the round doorway open
                for (a_, b_) in ((ax - 0.02, -0.072), (0.072, bx + 0.02)):
                    parts.append(tube(f'HHome_Log{k}{a_:.2f}', [(cx + a_, cy + ay, z), (cx + b_, cy + ay, z)], 0.0165, wood, res=2, bevel_res=3))
                continue
            parts.append(tube(f'HHome_Log{k}{ay:.2f}', [(cx + ax - 0.02, cy + ay, z), (cx + bx + 0.02, cy + by, z)], 0.0165, wood, res=2, bevel_res=3))
        for sx in (-0.17, 0.17):
            parts.append(tube(f'HHome_LogS{k}{sx:.2f}', [(cx + sx, cy - 0.14, z + 0.0165 * 0.0), (cx + sx, cy + 0.13, z)], 0.0165, wood, res=2, bevel_res=3))
    walls = join(parts, 'HHome_Walls')
    arch = sweep('HHome_DoorArch', [(cx + 0.068 * math.cos(a), cy - 0.14, 0.04 + 0.068 * math.sin(a)) for a in [math.pi * k / 16 for k in range(17)]],
                 [(-0.008, -0.01), (0.008, -0.01), (0.008, 0.01), (-0.008, 0.01)], mat('HHomeTrim', (0.92, 0.88, 0.8), 0.6), up=(0, -1, 0))
    roof = []
    for s in (-1, 1):
        r = slab(f'HHome_Roof{s}', rrect(0.25, 0.31, 0.01, 3), 0.014, at=(0, 0, 0), plane='XY', mat_=mat('RoofTeal', (0.36, 0.55, 0.52), 0.6), bevel=0.003)
        apply_mods(r)
        r.matrix_world = Matrix.Translation((cx + s * 0.095, cy - 0.005, 0.3)) @ Matrix.Rotation(s * math.radians(36), 4, 'Y')
        roof.append(r)
        # shingle rows
        for k in range(5):
            sh = sweep(f'HHome_Shingle{s}{k}', [(-0.115, -0.155, 0.014), (-0.115, 0.155, 0.014)], [(0.0, 0.0), (0.004, 0.0), (0.0, 0.004)], mat('RoofTeal', (0.36, 0.55, 0.52), 0.6), up=(0, 0, 1))
            apply_mods(sh)
            sh.matrix_world = Matrix.Translation((cx + s * 0.095, cy - 0.005, 0.3)) @ Matrix.Rotation(s * math.radians(36), 4, 'Y') @ Matrix.Translation((k * 0.05, 0, 0))
            roof.append(sh)
    gable = slab('HHome_Gable', [(-0.17, 0.0), (0.17, 0.0), (0.0, 0.11)], 0.012, at=(cx, cy - 0.125, 0.22), plane='XZ', mat_=wood, bevel=0.002)
    bowl = lathe('HHome_Bowl', [(0.0, 0.0), (0.035, 0.0), (0.042, 0.006), (0.046, 0.02), (0.043, 0.022), (0.038, 0.009), (0.0, 0.007)], (cx + 0.15, cy - 0.25, 0.0), mat('BowlBlue', (0.32, 0.45, 0.62), 0.25), steps=40)
    bed = pillow('HHome_Bed', 0.2, 0.15, 0.06, dome(0.02, 2.5, 0.5), dome(-0.004, 4, 0.4), (cx, cy - 0.0, 0.026), mat('HHomeBedPink', (0.92, 0.7, 0.72), 0.9), rings=10, wrinkle=0.0015, piping=mat('HHomeBedPink', (0.92, 0.7, 0.72), 0.9))
    for o in [walls, arch, gable, bowl, bed] + roof:
        link_parent(o, e)
    tag(empty('Station_HedgehogHome', (cx - 0.5, cy - 0.9, 0.7)), station='hh_home')


def build():
    dining()
    shokkidana()
    entrance()
    main_room()
    hedgehog_home(6.35, 2.75)
