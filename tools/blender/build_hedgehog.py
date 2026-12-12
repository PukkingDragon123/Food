"""Hari, the hedgehog roommate.
    blender -b --factory-startup --python tools/blender/build_hedgehog.py            -> hedgehog.glb + hedgehog_quills.bin
    blender -b --factory-startup --python tools/blender/build_hedgehog.py -- preview -> also Cycles studio renders

An African pygmy hedgehog, about 16 cm nose to rump. Front = -Y, origin on the ground under the belly.
Body: one lofted mesh along a head-to-rump spine (t in 0..1), face sculpted in (t, phi) space: eye sockets
with lid rims, cheek puffs, brow, snout bridge, mouth line, chin. Per-vertex attributes drive the game's
vertex shader so the same skin turns its head, breathes and curls up without seams:
    _HEADW  head weight (rotates about HH_Neck)     _RUMPW  rump weight (tucks about HH_Rump for curling)
    _FUR    fur length in metres (shell fur)         COLOR_0 coat colour
Quills (~3600) are sampled over the mantle and written to hedgehog_quills.bin in three.js space:
    13 floats each: root xyz, direction xyz, surface normal xyz, length, seed, headW, rumpW
"""
import sys, os, math, random, struct
sys.path.insert(0, os.path.dirname(__file__))
import bpy, bmesh
from mathutils import Vector, Matrix, Quaternion, noise
from blib import reset, mat, mesh_obj, ROOT

reset()
rnd = random.Random(23)
TAU = math.pi * 2
OUT = os.path.join(ROOT, 'public', 'assets', 'models', 'hedgehog.glb')
QOUT = os.path.join(ROOT, 'public', 'assets', 'models', 'hedgehog_quills.bin')
ARGS = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
PREVIEW = 'preview' in ARGS

Y0, LB = -0.080, 0.157          # nose tip, spine length


def smooth01(t):
    t = max(0.0, min(1.0, t))
    return t * t * (3 - 2 * t)


def lerp(a, b, t):
    return a + (b - a) * t


def pchip(xs, ys):
    """Monotone cubic through keys: widths never overshoot into bulges."""
    n = len(xs)
    h = [xs[i + 1] - xs[i] for i in range(n - 1)]
    d = [(ys[i + 1] - ys[i]) / h[i] for i in range(n - 1)]
    m = [0.0] * n
    m[0], m[-1] = d[0], d[-1]
    for i in range(1, n - 1):
        if d[i - 1] * d[i] <= 0:
            m[i] = 0.0
        else:
            w1, w2 = 2 * h[i] + h[i - 1], h[i] + 2 * h[i - 1]
            m[i] = (w1 + w2) / (w1 / d[i - 1] + w2 / d[i])

    def f(x):
        if x <= xs[0]:
            return ys[0]
        if x >= xs[-1]:
            return ys[-1]
        i = 0
        while xs[i + 1] < x:
            i += 1
        t = (x - xs[i]) / h[i]
        t2, t3 = t * t, t * t * t
        return (2 * t3 - 3 * t2 + 1) * ys[i] + (t3 - 2 * t2 + t) * h[i] * m[i] + (-2 * t3 + 3 * t2) * ys[i + 1] + (t3 - t2) * h[i] * m[i + 1]
    return f


# ------------------------------------------------------------------ silhouette keys
#        t      half-width  up     down    centre-z   (metres)
KEYS = [(0.000, 0.0021, 0.0021, 0.0020, 0.0213),
        (0.028, 0.0050, 0.0048, 0.0043, 0.0216),
        (0.075, 0.0089, 0.0083, 0.0071, 0.0225),
        (0.135, 0.0137, 0.0126, 0.0097, 0.0244),
        (0.195, 0.0172, 0.0157, 0.0118, 0.0266),
        (0.255, 0.0218, 0.0192, 0.0138, 0.0288),
        (0.320, 0.0262, 0.0224, 0.0158, 0.0305),
        (0.400, 0.0318, 0.0258, 0.0184, 0.0320),
        (0.500, 0.0368, 0.0279, 0.0204, 0.0331),
        (0.620, 0.0398, 0.0290, 0.0214, 0.0336),
        (0.740, 0.0394, 0.0285, 0.0210, 0.0331),
        (0.850, 0.0350, 0.0262, 0.0190, 0.0311),
        (0.930, 0.0262, 0.0203, 0.0151, 0.0282),
        (0.975, 0.0152, 0.0124, 0.0092, 0.0252),
        (1.000, 0.0030, 0.0030, 0.0030, 0.0242)]
_ts = [k[0] for k in KEYS]
A_, BU_, BL_, ZC_ = (pchip(_ts, [k[c] for k in KEYS]) for c in (1, 2, 3, 4))
N_UP = pchip([0, 0.12, 0.35, 0.6, 1], [2.0, 2.05, 2.25, 2.35, 2.2])
N_LO = pchip([0, 0.12, 0.35, 0.6, 1], [2.0, 2.2, 2.6, 2.9, 2.5])


def spow(v, p):
    return math.copysign(abs(v) ** p, v)


def base_point(t, phi):
    """Section point at spine t, ring angle phi (0 = her right side, pi/2 = top)."""
    a, bu, bl, zc = A_(t), BU_(t), BL_(t), ZC_(t)
    c, s = math.cos(phi), math.sin(phi)
    n = N_UP(t) if s >= 0 else N_LO(t)
    x = a * spow(c, 2 / n)
    z = zc + (bu if s >= 0 else bl) * spow(s, 2 / n)
    return Vector((-x, Y0 + t * LB, z - 0.0055))    # her right side is -X when she faces -Y; belly ~7 mm off the floor, legs tucked under the skirt


# ------------------------------------------------------------------ face sculpt in (t, phi)
def gauss(dt, dp, st, sp):
    return math.exp(-((dt / st) ** 2 + (dp / sp) ** 2))


def wrap(dp):
    return (dp + math.pi) % TAU - math.pi


EYE_T, EYE_P = 0.188, 0.40          # eye param (right eye phi; left = pi - phi)
EAR_T, EAR_P = 0.300, 0.98


def sculpt(t, phi):
    d = 0.0
    for side in (EYE_P, math.pi - EYE_P):
        dt, dp = t - EYE_T, wrap(phi - side)
        r = math.hypot(dt / 0.0180, dp / 0.180)
        d += -0.0013 * math.exp(-r * r) + 0.00068 * math.exp(-((r - 1.5) / 0.42) ** 2)     # shallow socket + lid rim: the eye bulges
        d += 0.00045 * gauss(t - (EYE_T + 0.006), wrap(phi - (side + (0.34 if side < 1.5 else -0.34))), 0.014, 0.12)  # brow
    for side in (-0.28, math.pi + 0.28):
        d += 0.0014 * gauss(t - 0.238, wrap(phi - side), 0.034, 0.36)        # cheek puffs
    d += 0.0011 * gauss(t - 0.262, wrap(phi - math.pi / 2), 0.05, 0.55)      # rounded forehead
    if t < 0.17:
        w = smooth01((t - 0.012) / 0.03) * smooth01((0.17 - t) / 0.04)
        d += 0.00042 * w * math.exp(-(wrap(phi - math.pi / 2) / 0.38) ** 2)   # snout bridge
        for side in (-0.95, math.pi + 0.95):                                  # mouth line along the lower jaw
            wm = smooth01((t - 0.032) / 0.012) * smooth01((0.128 - t) / 0.016)
            d -= 0.00048 * wm * math.exp(-(wrap(phi - side) / 0.07) ** 2)
    d += 0.00055 * gauss(t - 0.098, wrap(phi + math.pi / 2), 0.022, 0.5)       # chin
    for side in (-0.9, math.pi + 0.9):
        d -= 0.00035 * gauss(t - 0.13, wrap(phi - side), 0.008, 0.12)         # mouth corner
    # soft lumps everywhere so the silhouette is never a clean solid of revolution
    p = base_point(t, phi)
    d += 0.00042 * noise.noise(p * 70.0) + 0.00018 * noise.noise(p * 190.0 + Vector((3, 1, 7)))
    return d


def elev(phi):
    return math.sin(phi)


def quill_mask(t, phi):
    e = elev(phi)
    if t < 0.262:
        return 0.0
    if t < 0.335:
        eb = lerp(0.95, 0.52, smooth01((t - 0.262) / 0.073))
    elif t < 0.46:
        eb = lerp(0.52, -0.06, smooth01((t - 0.335) / 0.125))
    elif t < 0.9:
        eb = lerp(-0.06, -0.13, (t - 0.46) / 0.44)
    else:
        eb = lerp(-0.13, -0.32, smooth01((t - 0.9) / 0.1))
    m = smooth01((e - eb) / 0.13)
    # the crown parts in the middle of the forehead
    if t < 0.36:
        part = math.exp(-(wrap(phi - math.pi / 2) / 0.09) ** 2) * smooth01((0.36 - t) / 0.05)
        m *= 1 - 0.85 * part
    return m


def head_w(t):
    return 1 - smooth01((t - 0.30) / 0.17)


def rump_w(t):
    return smooth01((t - 0.66) / 0.26)


def srgb(r, g, b):
    """Colours are picked by eye in sRGB; attributes and materials are linear."""
    f = lambda c: c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4
    return Vector((f(r), f(g), f(b)))


COAT = srgb(0.93, 0.87, 0.78)
BELLY = srgb(0.95, 0.91, 0.84)
TAN = srgb(0.74, 0.60, 0.47)
MASK = srgb(0.40, 0.30, 0.24)
SKIN = srgb(0.36, 0.29, 0.25)
PINK = srgb(0.80, 0.60, 0.56)


def coat(t, phi, q):
    e = elev(phi)
    c = COAT.lerp(BELLY, smooth01(-e * 1.6))
    # tan snout bridge, darkening toward the eyes into a soft mask
    bridge = math.exp(-(wrap(phi - math.pi / 2) / 0.55) ** 2) * smooth01((t - 0.02) / 0.05) * smooth01((0.24 - t) / 0.08)
    c = c.lerp(TAN, 0.55 * bridge)
    for side in (EYE_P, math.pi - EYE_P):
        r = math.hypot((t - EYE_T) / 0.024, wrap(phi - side) / 0.25)
        c = c.lerp(MASK, 0.78 * math.exp(-r * r * 1.4))
    c = c.lerp(SKIN * 1.15, smooth01((0.026 - t) / 0.014))                       # bare dark skin around the nose pad
    c = c.lerp(SKIN, smooth01((q - 0.35) / 0.4))                                # dark skin under the quills
    n = noise.noise(base_point(t, phi) * 220.0)
    return c * (0.97 + 0.05 * n)


def fur_len(t, phi, q):
    e = elev(phi)
    f = lerp(0.0016, 0.0042, smooth01(-e * 1.3))                               # face short, belly long
    f = lerp(f, 0.0032, math.exp(-((t - 0.24) / 0.05) ** 2) * smooth01(0.5 - abs(e)))   # cheek ruff
    f *= smooth01((t - 0.035) / 0.07) * 0.75 + 0.25 * smooth01((t - 0.02) / 0.03)     # velvet on the snout
    for side in (EYE_P, math.pi - EYE_P):
        r = math.hypot((t - EYE_T) / 0.016, wrap(phi - side) / 0.17)
        f *= 1 - 0.85 * math.exp(-r * r)
    fringe = math.exp(-((q - 0.3) / 0.18) ** 2)                                 # the skirt of long hair under the mantle
    f = lerp(f, 0.005, fringe * 0.7)
    return f * (1 - smooth01((q - 0.5) / 0.3))


# ------------------------------------------------------------------ body mesh
NS, NR = 96, 72


def t_of(i):
    u = i / (NS - 1)
    return 0.62 * u + 0.38 * (1 - math.cos(math.pi * u)) / 2


def ring_phi(j):
    return -math.pi / 2 + TAU * j / NR


def surf_point(t, phi):
    p = base_point(t, phi)
    zc = ZC_(t)
    rad = Vector((p.x, 0, p.z - zc))
    if rad.length < 1e-6:
        return p
    return p + rad.normalized() * sculpt(t, phi)


def build_body():
    bm = bmesh.new()
    rows = []
    for i in range(NS):
        t = t_of(i)
        rows.append([bm.verts.new(surf_point(t, ring_phi(j))) for j in range(NR)])
    nose = bm.verts.new(Vector((0, Y0 - 0.0012, ZC_(0))))
    tail = bm.verts.new(Vector((0, Y0 + LB + 0.0014, ZC_(1))))
    for a, b in zip(rows[:-1], rows[1:]):
        for j in range(NR):
            jj = (j + 1) % NR
            bm.faces.new((a[j], b[j], b[jj], a[jj]))
    for j in range(NR):
        jj = (j + 1) % NR
        bm.faces.new((nose, rows[0][j], rows[0][jj]))
        bm.faces.new((tail, rows[-1][jj], rows[-1][j]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    params = {}
    for i in range(NS):
        for j in range(NR):
            params[i * NR + j] = (t_of(i), ring_phi(j))
    params[NS * NR] = (0.0, math.pi / 2)
    params[NS * NR + 1] = (1.0, math.pi / 2)
    ob = mesh_obj('HH_Body', bm)
    me = ob.data
    for p in me.polygons:
        p.use_smooth = True
    hw = me.attributes.new('_HEADW', 'FLOAT', 'POINT')
    rw = me.attributes.new('_RUMPW', 'FLOAT', 'POINT')
    fw = me.attributes.new('_FUR', 'FLOAT', 'POINT')
    qm = me.attributes.new('_QUILL', 'FLOAT', 'POINT')
    col = me.color_attributes.new('Color', 'FLOAT_COLOR', 'POINT')
    for v in me.vertices:
        t, phi = params[v.index]
        q = quill_mask(t, phi)
        hw.data[v.index].value = head_w(t)
        rw.data[v.index].value = rump_w(t)
        fw.data[v.index].value = fur_len(t, phi, q)
        qm.data[v.index].value = q
        c = coat(t, phi, q)
        col.data[v.index].color = (c.x, c.y, c.z, 1.0)
    # UVs: arc-length-ish (u along the spine, v around) so a strand texture has even density
    uv = me.uv_layers.new(name='UVMap')
    for p in me.polygons:
        for li in p.loop_indices:
            vi = me.loops[li].vertex_index
            t, phi = params[vi]
            uv.data[li].uv = (t * LB * 12.0, ((phi + math.pi / 2) / TAU) * 0.2 * 12.0)
    ob['params'] = 1
    return ob, params


body, PARAMS = build_body()


def body_frame(t, phi):
    """Surface point, outward normal, and spine-back tangent at (t, phi)."""
    e = 1e-3
    p = surf_point(t, phi)
    pt = surf_point(min(1, t + e), phi) - surf_point(max(0, t - e), phi)
    pp = surf_point(t, phi + e) - surf_point(t, phi - e)
    n = pp.cross(pt).normalized()
    if n.dot(p - Vector((0, p.y, ZC_(t)))) < 0:
        n = -n
    return p, n, pt.normalized()


# ------------------------------------------------------------------ materials
M = dict(
    skin=mat('HH_Skin', (0.86, 0.79, 0.68), 0.78),
    eye=mat('HH_Eye', (0.018, 0.012, 0.010), 0.08, coat=1.0, coat_rough=0.02, ior=1.38),
    nose=mat('HH_Nose', (0.018, 0.013, 0.013), 0.34, coat=0.6, coat_rough=0.18),
    lid=mat('HH_Lid', (0.80, 0.72, 0.62), 0.8),
    ear=mat('HH_Ear', (0.70, 0.55, 0.50), 0.62),
    paw=mat('HH_Paw', (0.72, 0.57, 0.53), 0.55),
    claw=mat('HH_Claw', (0.16, 0.12, 0.10), 0.35, coat=0.4),
    whisker=mat('HH_Whisker', (0.10, 0.08, 0.07), 0.4),
    bow=mat('HH_Bow', (0.40, 0.012, 0.020), 0.34),
)
body.data.materials.append(M['skin'])

# coat colour from the 'Color' attribute in Blender (the game reads COLOR_0 directly)
for _k in ('skin', 'lid', 'ear', 'paw'):
    _nt = M[_k].node_tree
    _b = _nt.nodes['Principled BSDF']
    _at = _nt.nodes.new('ShaderNodeAttribute'); _at.attribute_name = 'Color'; _at.attribute_type = 'GEOMETRY'
    _nt.links.new(_at.outputs['Color'], _b.inputs['Base Color'])


def obj_from_bm(name, bm, mat_=None, smooth=True):
    ob = mesh_obj(name, bm)
    if mat_ is not None:
        ob.data.materials.append(mat_)
    for p in ob.data.polygons:
        p.use_smooth = smooth
    return ob


def set_color(ob, fn):
    me = ob.data
    col = me.color_attributes.new('Color', 'FLOAT_COLOR', 'POINT')
    for v in me.vertices:
        c = fn(v.co)
        col.data[v.index].color = (c[0], c[1], c[2], 1.0)


def add_attr(ob, name, val):
    a = ob.data.attributes.new(name, 'FLOAT', 'POINT')
    for v in ob.data.vertices:
        a.data[v.index].value = val(v.co) if callable(val) else val


def frame_mat(o, x, y, z):
    m = Matrix.Identity(4)
    for r in range(3):
        m[r][0], m[r][1], m[r][2], m[r][3] = x[r], y[r], z[r], o[r]
    return m


def empty_at(name, loc):
    e = bpy.data.objects.new(name, None)
    e.location = loc
    bpy.context.scene.collection.objects.link(e)
    return e


# ------------------------------------------------------------------ eyes and lids
EYE_R = 0.0041                 # big, round, glossy: the single most important cue for 'cute but real'
eyes = []
for side, sx in ((EYE_P, 'R'), (math.pi - EYE_P, 'L')):
    p, n, tb = body_frame(EYE_T, side)
    c = p - n * 0.0005
    bm = bmesh.new()
    bmesh.ops.create_uvsphere(bm, u_segments=32, v_segments=20, radius=EYE_R)
    for v in bm.verts:                       # a little corneal bulge toward the front of the eye
        k = max(0.0, v.co.normalized().dot(Vector((0, 0, 1))))
        v.co *= 1 + 0.06 * k ** 3
    z = n
    up = Vector((0, 0, 1))
    y = (up - z * up.dot(z)).normalized()
    x = y.cross(z)
    bmesh.ops.transform(bm, matrix=frame_mat(c, x, y, z), verts=bm.verts)
    eye = obj_from_bm(f'HH_Eye{sx}', bm, M['eye'])
    add_attr(eye, '_HEADW', 1.0)
    eyes.append(eye)
    piv = empty_at(f'HH_EyePivot{sx}', c)
    piv.rotation_mode = 'QUATERNION'
    piv.rotation_quaternion = frame_mat(Vector((0, 0, 0)), x, y, z).to_quaternion()
    # lids: spherical shells around the eye; open = rotated back into the socket. Dark rim at the lash line.
    for lid, (a0, a1) in (('Up', (0.90, 1.50)), ('Lo', (-1.50, -0.84))):
        bm = bmesh.new()
        R = EYE_R + 0.00035
        rows = []
        NA, NB = 28, 9
        for i in range(NB + 1):
            el = lerp(a0, a1, i / NB)                                    # elevation band of the lid
            rows.append([bm.verts.new(Vector((R * math.cos(el) * math.sin(az), R * math.sin(el), R * math.cos(el) * math.cos(az))))
                         for az in [lerp(-1.75, 1.75, k / NA) for k in range(NA + 1)]])
        for a_, b_ in zip(rows[:-1], rows[1:]):
            for k in range(NA):
                bm.faces.new((a_[k], a_[k + 1], b_[k + 1], b_[k]))
        bmesh.ops.solidify(bm, geom=bm.faces[:], thickness=0.00035)
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        ob = obj_from_bm(f'HH_Lid{lid}{sx}', bm, M['lid'])
        edge_el = a0 if lid == 'Up' else a1
        set_color(ob, lambda co, ee=edge_el: (COAT.lerp(srgb(0.16, 0.11, 0.09), smooth01(1 - abs(math.asin(max(-1, min(1, co.y / (EYE_R + 0.0005)))) - ee) / 0.22))))
        ob.parent = piv
        ob.rotation_mode = 'XYZ'
        ob.rotation_euler = (0.0, 0, 0)       # open; the game rotates about local X to blink
        add_attr(ob, '_HEADW', 1.0)


# ------------------------------------------------------------------ nose pad
def build_nose():
    p0 = Vector((0, Y0 - 0.0006, ZC_(0) + 0.0003))
    bm = bmesh.new()
    NA, NB = 40, 16
    W, Hh, D = 0.0029, 0.0023, 0.0026
    rows = []
    for i in range(NB + 1):
        u = i / NB                                      # 0 = front face centre, 1 = back rim (sunk in the snout)
        ring = []
        for k in range(NA):
            a = TAU * k / NA
            ca, sa = math.cos(a), math.sin(a)
            r = math.sin(min(1.0, u * 1.25) * math.pi / 2)
            x = W * r * spow(ca, 0.8)
            z = Hh * r * spow(sa, 0.85) * (1 - 0.18 * (sa < 0))
            y = -D * (1 - u) ** 0.6 * (1 - 0.12 * r)
            pt = Vector((x, y, z))
            # nostrils: two comma-shaped hollows on the front-sides, philtrum groove down the middle
            for sd in (-1, 1):
                dx, dz = x - sd * 0.0016, z - 0.0002
                g = math.exp(-((dx / 0.0007) ** 2 + (dz / 0.0011) ** 2))
                pt.y += 0.00065 * g * (1 - u)
            pt.y += 0.00025 * math.exp(-(x / 0.00035) ** 2) * smooth01(-z / 0.0015) * (1 - u)
            pt += Vector((0, 0.00007 * noise.noise(pt * 4000.0), 0)) * (1 - u)       # pebbled leather
            ring.append(bm.verts.new(p0 + pt))
        rows.append(ring)
    tip = bm.verts.new(p0 + Vector((0, -D - 0.0001, 0)))
    for k in range(NA):
        bm.faces.new((tip, rows[0][(k + 1) % NA], rows[0][k]))
    for a_, b_ in zip(rows[:-1], rows[1:]):
        for k in range(NA):
            kk = (k + 1) % NA
            bm.faces.new((a_[k], a_[kk], b_[kk], b_[k]))
    bm.faces.new(rows[-1])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    ob = obj_from_bm('HH_Nose', bm, M['nose'])
    add_attr(ob, '_HEADW', 1.0)
    return ob


build_nose()


# ------------------------------------------------------------------ ears
def build_ear(sx, side_phi):
    p, n, tb = body_frame(EAR_T, side_phi)
    up = Vector((0, 0, 1))
    out = n.copy()
    bm = bmesh.new()
    NU, NV = 18, 14
    H, W = 0.0074, 0.0046
    grid = []
    for i in range(NV + 1):
        v = i / NV
        w = W * math.sqrt(max(0.0, 1 - v ** 2.4)) * (0.75 + 0.35 * math.sin(v * math.pi * 0.9))
        row = []
        for k in range(NU + 1):
            u = lerp(-1, 1, k / NU)
            cup = 0.0016 * (1 - u * u) * math.sin(min(1, v * 1.1) * math.pi * 0.95)
            row.append(bm.verts.new(Vector((u * w, -cup, v * H))))
        grid.append(row)
    for a_, b_ in zip(grid[:-1], grid[1:]):
        for k in range(NU):
            bm.faces.new((a_[k], a_[k + 1], b_[k + 1], b_[k]))
    bmesh.ops.solidify(bm, geom=bm.faces[:], thickness=0.00045)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    # orient: ear plane faces forward-out, leaning outward and back
    z = (up * 0.9 + out * 0.42).normalized()
    y = (-tb + out * 0.35).normalized()                 # local -y (the hollow of the cup) opens forward and out
    y = (y - z * y.dot(z)).normalized()
    bmesh.ops.transform(bm, matrix=frame_mat(p - n * 0.0012, y.cross(z), -y, z) if False else frame_mat(p - n * 0.0012, (-y).cross(z), -y, z), verts=bm.verts)
    ob = obj_from_bm(f'HH_Ear{sx}', bm, M['ear'])
    inner = srgb(0.86, 0.64, 0.60); rim = srgb(0.58, 0.47, 0.42)
    pc = p.copy()
    set_color(ob, lambda co: inner.lerp(rim, smooth01(((co - pc).length - 0.0035) / 0.003)))
    add_attr(ob, '_HEADW', 1.0)
    return ob


build_ear('R', EAR_P)
build_ear('L', math.pi - EAR_P)


# ------------------------------------------------------------------ legs and paws
def build_leg(name, t, x, front):
    top = Vector((x, Y0 + t * LB, 0.0138))
    ank = Vector((x * 1.06, top.y - 0.002, 0.0038))
    bm = bmesh.new()
    rings = []
    NA = 16
    for i in range(9):
        u = i / 8
        c = top.lerp(ank, u) + Vector((0, -0.0015 * math.sin(u * math.pi), 0))
        r = lerp(0.0068, 0.0040, smooth01(u))
        rings.append([bm.verts.new(c + Vector((r * math.cos(TAU * k / NA), r * 0.92 * math.sin(TAU * k / NA), 0))) for k in range(NA)])
    # paw: flattened pad reaching forward, five toe lobes on the front edge
    L = 0.0085 if front else 0.0105
    for i in range(1, 9):
        u = i / 8
        cy = ank.y - L * u
        cz = lerp(ank.z, 0.0016, smooth01(u * 1.6))
        wx = lerp(0.0040, 0.0047, math.sin(u * math.pi * 0.8)) * (1 - 0.35 * smooth01((u - 0.75) / 0.25))
        hz = lerp(0.0034, 0.0014, smooth01(u))
        ring = []
        for k in range(NA):
            a = TAU * k / NA
            px = wx * math.cos(a)
            pz = cz + hz * (math.sin(a) if math.sin(a) > 0 else 0.35 * math.sin(a))
            toe = 0.0
            if u > 0.7:
                toe = 0.0007 * max(0.0, math.cos(px / wx * math.pi * 2.0 + 0.0)) * smooth01((u - 0.7) / 0.3)
            ring.append(bm.verts.new(Vector((ank.x + px, cy - toe, max(0.0004, pz)))))
        rings.append(ring)
    for a_, b_ in zip(rings[:-1], rings[1:]):
        for k in range(NA):
            kk = (k + 1) % NA
            bm.faces.new((a_[k], a_[kk], b_[kk], b_[k]))
    bm.faces.new(rings[-1][::-1])
    bm.faces.new(rings[0])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    ob = obj_from_bm(name, bm, M['paw'])
    fur_top = top.z
    set_color(ob, lambda co: COAT.lerp(srgb(0.84, 0.66, 0.62), smooth01((0.012 - co.z) / 0.006)))
    add_attr(ob, '_FUR', lambda co: 0.0022 * smooth01((co.z - 0.008) / 0.006))
    # claws: tiny curved horn hooks at the toe tips
    claws = []
    for k in range(-2, 3):
        cx = ank.x + k * 0.0016 * (1.0 if front else 0.9)
        cy = ank.y - L - 0.0004 + 0.0006 * abs(k) ** 1.5
        pts = [Vector((cx, cy + 0.0006, 0.0012)), Vector((cx, cy - 0.0004, 0.0011)), Vector((cx, cy - 0.0011, 0.0006)), Vector((cx, cy - 0.0013, 0.0002))]
        bmc = bmesh.new()
        prev = None
        segs = []
        for i, q in enumerate(pts):
            r = lerp(0.00042, 0.00008, i / (len(pts) - 1))
            d = (pts[min(i + 1, 3)] - pts[max(i - 1, 0)]).normalized()
            a1 = d.orthogonal().normalized()
            a2 = d.cross(a1)
            segs.append([bmc.verts.new(q + (a1 * math.cos(TAU * j / 6) + a2 * math.sin(TAU * j / 6)) * r) for j in range(6)])
        for a_, b_ in zip(segs[:-1], segs[1:]):
            for j in range(6):
                jj = (j + 1) % 6
                bmc.faces.new((a_[j], a_[jj], b_[jj], b_[j]))
        bmc.faces.new(segs[0][::-1]); bmc.faces.new(segs[-1])
        bmesh.ops.recalc_face_normals(bmc, faces=bmc.faces)
        claws.append(obj_from_bm(f'{name}_Claw{k + 2}', bmc, M['claw']))
    piv = empty_at(f'{name}_Pivot', top)
    for o in [ob] + claws:
        o.data.transform(Matrix.Translation(-top))
        o.parent = piv
    return ob


for nm, t, x, fr in (('HH_LegFR', 0.40, -0.0205, True), ('HH_LegFL', 0.40, 0.0205, True),
                     ('HH_LegBR', 0.80, -0.0245, False), ('HH_LegBL', 0.80, 0.0245, False)):
    build_leg(nm, t, x, fr)


# ------------------------------------------------------------------ whiskers
def build_whiskers():
    objs = []
    for sd, side_phi in ((-1, -0.15), (1, math.pi + 0.15)):
        for k in range(6):
            t = 0.045 + 0.012 * k + 0.004 * rnd.random()
            ph = side_phi + sd * (-0.25 + 0.1 * (k % 3))
            p, n, tb = body_frame(t, ph)
            L = 0.011 + 0.006 * rnd.random()
            d0 = (n * 0.75 + tb * 0.55 + Vector((0, 0, 0.05 * (k % 3 - 1)))).normalized()
            pts = []
            for i in range(8):
                u = i / 7
                droop = Vector((0, 0, -0.004 * u * u))
                pts.append(p - n * 0.0004 + d0 * L * u + tb * 0.003 * u * u + droop)
            bm = bmesh.new()
            segs = []
            for i, q in enumerate(pts):
                r = lerp(0.00011, 0.000025, i / 7)
                d = (pts[min(i + 1, 7)] - pts[max(i - 1, 0)]).normalized()
                a1 = d.orthogonal().normalized(); a2 = d.cross(a1)
                segs.append([bm.verts.new(q + (a1 * math.cos(TAU * j / 4) + a2 * math.sin(TAU * j / 4)) * r) for j in range(4)])
            for a_, b_ in zip(segs[:-1], segs[1:]):
                for j in range(4):
                    jj = (j + 1) % 4
                    bm.faces.new((a_[j], a_[jj], b_[jj], b_[j]))
            objs.append(obj_from_bm(f'HH_Whisker{len(objs)}', bm, M['whisker']))
    for o in objs:
        add_attr(o, '_HEADW', 1.0)
    return objs


build_whiskers()


# ------------------------------------------------------------------ the bow
def ribbon(name, path, width_fn, up_fn, thick=0.00055, n_along=80, n_across=14, notch=0.0, wrinkle=0.0, closed=False):
    """Sweep a satin ribbon: path(s)->point, width_fn(s), up_fn(s)->width direction. notch cuts a dovetail end."""
    bm = bmesh.new()
    grid = []
    for i in range(n_along + (0 if closed else 1)):
        row = []
        for k in range(n_across + 1):
            c = k / n_across
            s = i / n_along
            if notch and not closed:
                s *= 1 - notch * (1 - abs(2 * c - 1))          # the centre runs shorter: a dovetail cut
            p = path(s)
            ds = 1e-3
            tg = (path(min(1, s + ds)) - path(max(0, s - ds))).normalized()
            w = up_fn(s)
            w = (w - tg * w.dot(tg)).normalized()
            nrm = tg.cross(w)
            off = (c - 0.5) * width_fn(s)
            fold = wrinkle * math.sin(c * math.pi * 3 + s * 9) * math.exp(-((s - 0.5) / 0.5) ** 2) if wrinkle else 0.0
            # satin never lies dead flat: a slight crown across the width plus soft folds
            crown = 0.00045 * (1 - (2 * c - 1) ** 2)
            row.append(bm.verts.new(p + w * off + nrm * (crown + fold)))
        grid.append(row)
    rows = grid + ([grid[0]] if closed else [])
    for a_, b_ in zip(rows[:-1], rows[1:]):
        for k in range(n_across):
            bm.faces.new((a_[k], a_[k + 1], b_[k + 1], b_[k]))
    bmesh.ops.solidify(bm, geom=bm.faces[:], thickness=thick)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    ob = obj_from_bm(name, bm, M['bow'])
    return ob


def catmull(pts, closed):
    n = len(pts)

    def f(s):
        if closed:
            x = s * n
            i = int(math.floor(x)) % n
            u = x - math.floor(x)
            p0, p1, p2, p3 = pts[(i - 1) % n], pts[i], pts[(i + 1) % n], pts[(i + 2) % n]
        else:
            x = s * (n - 1)
            i = min(n - 2, int(math.floor(x)))
            u = x - i
            p0, p1, p2, p3 = pts[max(i - 1, 0)], pts[i], pts[i + 1], pts[min(i + 2, n - 1)]
        return 0.5 * ((2 * p1) + (-p0 + p2) * u + (2 * p0 - 5 * p1 + 4 * p2 - p3) * u * u + (-p0 + 3 * p1 - 3 * p2 + p3) * u ** 3)
    return f


def build_bow():
    p, n, tb = body_frame(0.318, math.pi / 2 - 0.30)       # on the crown, tipped toward her right ear
    centre = p + n * 0.0105
    parts = []
    V = Vector
    for sd in (1, -1):                                    # two loops: up and out, a soft teardrop each
        pts = [V((0.0015 * sd, 0, 0.0016)), V((0.010 * sd, 0.0006, 0.0068)), V((0.0205 * sd, 0.0012, 0.0071)),
               V((0.0262 * sd, 0.0010, 0.0022)), V((0.0228 * sd, 0.0004, -0.0042)), V((0.0120 * sd, -0.0002, -0.0040)),
               V((0.0020 * sd, 0, -0.0014))]
        # the loop runs out and back in depth (front layer / back layer) with the satin's width standing
        # vertical, so from the front you see the ribbon's face, as with a real tied bow, not its edge
        pts = [V((q.x, q.z, q.y)) for q in pts]
        path = catmull(pts, True)
        parts.append(ribbon(f'HH_BowLoop{"R" if sd < 0 else "L"}', path,
                            lambda s: 0.0142 * (0.55 + 0.45 * math.sin(math.pi * ((s + 0.0) % 1.0)) ** 0.6),
                            lambda s, sd=sd: V((0.12 * sd * math.sin(s * TAU), 0.15 * math.cos(s * TAU), 1)),
                            n_along=90, wrinkle=0.00035, closed=True))
    # the knot: a short band wrapped round the gathered middle
    kp = [V((0, -0.0040 * math.cos(a), 0.0036 * math.sin(a))) for a in [TAU * k / 10 for k in range(10)]]
    parts.append(ribbon('HH_BowKnot', catmull(kp, True), lambda s: 0.0078, lambda s: V((1, 0, 0)), n_along=48, closed=True, wrinkle=0.0002))
    for sd in (1, -1):                                    # tails: hang back and down, dovetail ends
        pts = [V((0.0012 * sd, -0.0012, -0.0020)), V((0.0052 * sd, -0.0058, -0.0090)), V((0.0090 * sd, -0.0090, -0.0165)),
               V((0.0118 * sd, -0.0105, -0.0222))]
        path = catmull(pts, False)
        parts.append(ribbon(f'HH_BowTail{"R" if sd < 0 else "L"}', path, lambda s: 0.0098 + 0.0016 * s,
                            lambda s, sd=sd: V((1, -0.35 * sd * s, 0.2)), n_along=40, notch=0.22, wrinkle=0.00025))
    # orient the bow on the crown: its depth axis along the spine, tilted with the head
    z = n
    y = (-tb - z * (-tb).dot(z)).normalized()
    x = y.cross(z)
    rot = frame_mat(centre, x, y, z) @ Matrix.Rotation(math.radians(-14), 4, 'Y') @ Matrix.Rotation(math.radians(8), 4, 'Z') @ Matrix.Scale(1.1, 4)
    for o in parts:
        o.data.transform(rot)
        add_attr(o, '_HEADW', 1.0)
    return parts


build_bow()


# ------------------------------------------------------------------ pivots
neck = empty_at('HH_Neck', Vector((0, Y0 + 0.36 * LB, 0.031)))
rump = empty_at('HH_Rump', Vector((0, Y0 + 0.66 * LB, 0.030)))


# ------------------------------------------------------------------ quills
def sample_quills(target=4600, min_d=0.00128):
    me = body.data
    me.calc_loop_triangles()
    qa = me.attributes['_QUILL'].data
    tris = []
    total = 0.0
    for tri in me.loop_triangles:
        vs = [me.vertices[i] for i in tri.vertices]
        m = sum(qa[v.index].value for v in vs) / 3
        if m < 0.05:
            continue
        a = tri.area * m
        total += a
        tris.append((total, tri, vs))
    cell = min_d
    grid = {}
    out = []
    tries = 0
    import bisect
    cums = [x[0] for x in tris]
    while len(out) < target and tries < target * 40:
        tries += 1
        r = rnd.random() * total
        _, tri, vs = tris[bisect.bisect_left(cums, r)]
        a, b = rnd.random(), rnd.random()
        if a + b > 1:
            a, b = 1 - a, 1 - b
        p = vs[0].co + (vs[1].co - vs[0].co) * a + (vs[2].co - vs[0].co) * b
        m = (qa[vs[0].index].value * (1 - a - b) + qa[vs[1].index].value * a + qa[vs[2].index].value * b)
        if rnd.random() > m ** 0.7:
            continue
        key = (int(p.x / cell), int(p.y / cell), int(p.z / cell))
        ok = True
        for dx in (-1, 0, 1):
            for dy in (-1, 0, 1):
                for dz in (-1, 0, 1):
                    for q in grid.get((key[0] + dx, key[1] + dy, key[2] + dz), ()):
                        if (q - p).length < min_d:
                            ok = False
                            break
                    if not ok:
                        break
                if not ok:
                    break
            if not ok:
                break
        if not ok:
            continue
        grid.setdefault(key, []).append(p.copy())
        # param of this root: nearest of the three verts is close enough for weights and flow
        t = sum(PARAMS[v.index][0] for v in vs) / 3
        phis = [PARAMS[v.index][1] for v in vs]
        ph = math.atan2(sum(math.sin(x) for x in phis), sum(math.cos(x) for x in phis))
        out.append((p, t, ph, m))
    return out


def quill_dirs(roots):
    data = []
    for p, t, ph, m in roots:
        _, n, tb = body_frame(t, ph)
        e = elev(ph)
        back = (tb - n * tb.dot(n)).normalized()
        visor = smooth01((0.40 - t) / 0.08)
        lift = math.radians(11 + 9 * max(0.0, e) + 14 * visor + rnd.uniform(-5, 5)) * lerp(0.55, 1.0, m)
        d = (back * math.cos(lift) + n * math.sin(lift)).normalized()
        yaw = math.radians(rnd.gauss(0, 11)) + math.radians(10) * noise.noise(p * 90.0)
        d = Quaternion(n, yaw) @ d
        L = (0.0090 + 0.0055 * smooth01((m - 0.15) / 0.6)) * (1 - 0.30 * visor) * (1 - 0.25 * smooth01((t - 0.92) / 0.08))
        L *= rnd.uniform(0.86, 1.12)
        data.append((p, d, n, L, rnd.random(), head_w(t), rump_w(t)))
    return data


roots = sample_quills()
QUILLS = quill_dirs(roots)
print('QUILLS', len(QUILLS))


def b2t(v):
    return (v.x, v.z, -v.y)


with open(QOUT, 'wb') as f:
    f.write(struct.pack('<I', len(QUILLS)))
    for p, d, n, L, seed, hw, rw in QUILLS:
        f.write(struct.pack('<13f', *b2t(p), *b2t(d), *b2t(n), L, seed, hw, rw))
print('wrote', QOUT, os.path.getsize(QOUT))


# ------------------------------------------------------------------ export
def export(path):
    bpy.ops.object.select_all(action='DESELECT')
    for o in bpy.context.scene.objects:
        if not o.name.startswith('Preview'):
            o.select_set(True)
    bpy.ops.export_scene.gltf(filepath=path, export_format='GLB', use_selection=True, export_apply=True,
                              export_texcoords=True, export_normals=True, export_extras=True, export_yup=True,
                              export_attributes=True, export_vertex_color='ACTIVE', export_lights=False, export_cameras=False)


export(OUT)
print('wrote', OUT, os.path.getsize(OUT))


# ------------------------------------------------------------------ preview (quills as real geometry, Cycles)
if PREVIEW:
    qm = mat('PreviewQuill', (0.5, 0.4, 0.3), 0.42, coat=0.3)
    nt = qm.node_tree
    bsdf = nt.nodes['Principled BSDF']
    vc = nt.nodes.new('ShaderNodeVertexColor'); vc.layer_name = 'Color'
    nt.links.new(vc.outputs['Color'], bsdf.inputs['Base Color'])
    bm = bmesh.new()
    cols = []
    SEG, RS = 7, 5
    for p, d, n, L, seed, hw, rw in QUILLS:
        a1 = d.orthogonal().normalized(); a2 = d.cross(a1)
        allw = seed < 0.12
        prev = None
        rings = []
        for i in range(SEG + 1):
            u = i / SEG
            r = 0.00044 * (1 - u ** 1.8) + 0.00002
            c = p + d * L * u - n * 0.0006
            rings.append([bm.verts.new(c + (a1 * math.cos(TAU * j / RS) + a2 * math.sin(TAU * j / RS)) * r) for j in range(RS)])
            if allw:
                col = (0.80, 0.74, 0.64)
            else:
                band = smooth01((u - 0.17) / 0.07) * (1 - smooth01((u - 0.76) / 0.06))
                tip = Vector((0.62, 0.50, 0.37)).lerp(Vector((0.90, 0.85, 0.76)), smooth01((u - 0.86) / 0.12))
                base = Vector((0.86, 0.82, 0.74)) if u < 0.5 else tip
                col = tuple(base.lerp(Vector((0.055, 0.036, 0.026)), band))
            cols.append(col)
        for a_, b_ in zip(rings[:-1], rings[1:]):
            for j in range(RS):
                jj = (j + 1) % RS
                bm.faces.new((a_[j], a_[jj], b_[jj], b_[j]))
    ob = obj_from_bm('PreviewQuills', bm, qm)
    ca = ob.data.color_attributes.new('Color', 'FLOAT_COLOR', 'POINT')
    # vertices were created ring by ring: SEG+1 rings of RS verts per quill
    vi = 0
    for col in cols:
        for j in range(RS):
            ca.data[vi].color = (*col, 1.0)
            vi += 1
    sc = bpy.context.scene
    sc.render.engine = 'CYCLES'; sc.cycles.device = 'CPU'
    sc.cycles.samples = int(os.environ.get('SAMPLES', 48)); sc.cycles.use_denoising = True
    sc.render.resolution_x, sc.render.resolution_y = 1000, 700
    sc.view_settings.view_transform = 'AgX'
    w = bpy.data.worlds.new('W'); sc.world = w; w.use_nodes = True
    env = w.node_tree.nodes.new('ShaderNodeTexEnvironment')
    env.image = bpy.data.images.load(os.path.join(ROOT, 'public/assets/hdri/comfy_cafe_2k.hdr'))
    w.node_tree.links.new(env.outputs['Color'], w.node_tree.nodes['Background'].inputs['Color'])
    w.node_tree.nodes['Background'].inputs['Strength'].default_value = 0.9
    bpy.ops.mesh.primitive_plane_add(size=2, location=(0, 0, 0))
    bpy.context.object.name = 'PreviewGround'
    gm = bpy.data.materials.new('PreviewTable'); gm.use_nodes = True
    gb = gm.node_tree.nodes['Principled BSDF']; gb.inputs['Base Color'].default_value = (0.52, 0.40, 0.29, 1); gb.inputs['Roughness'].default_value = 0.55
    bpy.context.object.data.materials.append(gm)
    l = bpy.data.lights.new('PreviewKey', 'AREA'); l.size = 0.5; l.energy = 30; l.color = (1, 0.93, 0.84)
    lo = bpy.data.objects.new('PreviewKey', l); lo.location = (-0.35, -0.35, 0.5); lo.rotation_euler = (math.radians(45), 0, math.radians(-40))
    sc.collection.objects.link(lo)
    cam_d = bpy.data.cameras.new('PreviewCam'); cam = bpy.data.objects.new('PreviewCam', cam_d); sc.collection.objects.link(cam); sc.camera = cam
    cam_d.lens = 85
    shots = [('front34', Vector((-0.17, -0.30, 0.13)), Vector((0, -0.01, 0.032))),
             ('side', Vector((-0.40, 0.0, 0.06)), Vector((0, 0.0, 0.032))),
             ('face', Vector((-0.06, -0.21, 0.06)), Vector((0, -0.05, 0.03)))]
    only = [a for a in ARGS if a not in ('preview',)]
    for nme, cp, tp in shots:
        if only and nme not in only:
            continue
        cam.location = cp
        cam.rotation_euler = (tp - cp).to_track_quat('-Z', 'Y').to_euler()
        sc.render.filepath = os.path.join(os.environ.get('OUTDIR', '/tmp'), f'hh_{nme}.png')
        bpy.ops.render.render(write_still=True)
        print('rendered', sc.render.filepath)
