"""Crumbcraft cookie-recipe props: ingredients in their packaging and the baking tools.
    blender -b --factory-startup --python tools/blender/build_props.py  ->  public/assets/models/props.glb
Every prop is modelled from its real construction (profiles, gussets, seams, rolled edges, crimps,
pressed pockets); packaging art comes from assets_src/packaging (tools/make_packaging.py).
Each prop is a root empty 'Prop_<Name>' (origin = resting point, front = -Y), laid out in a gallery
grid for preview renders; the game re-places them by name.
"""
import sys, os, math, random
sys.path.insert(0, os.path.dirname(__file__))
import bpy, bmesh
from mathutils import Vector, Matrix, noise
from blib import reset, mat, img, link, link_parent, empty, mesh_obj, _finish, lathe, tube, cyl, boolean, tag, export_glb, ROOT
from craft import sweep, loft, slab, shell, jitter, join, text_mesh, resample, vcolor, vcol_mat, bevel_mod

reset()
PACK = os.path.join(ROOT, 'assets_src', 'packaging')
OUT = os.path.join(ROOT, 'public', 'assets', 'models', 'props.glb')
rnd = random.Random(11)
TAU = math.pi * 2


def smooth01(t):
    t = max(0.0, min(1.0, t))
    return t * t * (3 - 2 * t)


def lerp(a, b, t):
    return a + (b - a) * t


def print_mat(name, file, rough=0.5, coat=0.0, metal=0.0, sheen=0.0, repeat=False):
    if name in bpy.data.materials:
        return bpy.data.materials[name]
    m = mat(name, (1, 1, 1), rough, metal, coat=coat, sheen=sheen)
    nt = m.node_tree
    bsdf = next(n for n in nt.nodes if n.type == 'BSDF_PRINCIPLED')
    t = nt.nodes.new('ShaderNodeTexImage'); t.image = img(os.path.join(PACK, file)); t.extension = 'REPEAT' if repeat else 'EXTEND'
    nt.links.new(t.outputs['Color'], bsdf.inputs['Base Color'])
    return m


M = dict(
    steel=mat('P_SpunSteel', (0.78, 0.78, 0.79), 0.26, 1.0, tex='spun_steel'),
    satin=mat('P_SteelSatin', (0.72, 0.72, 0.73), 0.36, 1.0),
    chrome=mat('P_Chrome', (0.9, 0.9, 0.91), 0.12, 1.0),
    silicone=mat('P_Silicone', (0.62, 0.30, 0.26), 0.58, sheen=0.3),
    sil_handle=mat('P_SiliconeHandle', (0.84, 0.79, 0.70), 0.55, sheen=0.2),
    beech=mat('P_Beech', tex='white_oak_veneer', tint=(1.0, 0.9, 0.78), normal=0.4),
    hinoki=vcol_mat('P_Hinoki', (1, 1, 1), 0.58, tex='oak_veneer_02', normal=0.3),   # pale, fine straight grain: reads as hinoki against the oak table
    bamboo=vcol_mat('P_Bamboo', (0.86, 0.72, 0.47), 0.48, coat=0.15),
    tray=mat('P_TrayAlu', (0.78, 0.77, 0.75), 0.42, 1.0),
    parchment=mat('P_Parchment', (0.95, 0.93, 0.88), 0.66, sheen=0.25),
    glaze=vcol_mat('P_Kohiki', (1, 1, 1), 0.22, tex='kohiki', coat=0.5),
    bisque=mat('P_Bisque', (0.70, 0.60, 0.50), 0.88),
    scale_body=mat('P_ScaleBody', (0.92, 0.91, 0.88), 0.34, coat=0.3),
    lcd=mat('P_LCD', (0.06, 0.08, 0.07), 0.1, coat=1.0),
    lcd_canvas=mat('P_LCDCanvas', (0.62, 0.68, 0.58), 0.4),
    rubber=mat('P_Rubber', (0.22, 0.22, 0.23), 0.8),
    ink_white=mat('P_InkWhite', (0.93, 0.93, 0.9), 0.5),
    basket=mat('P_BasketRed', (0.66, 0.11, 0.09), 0.42, coat=0.25),
    grip=mat('P_BasketGrip', (0.30, 0.31, 0.33), 0.6),
    wire=mat('P_Wire', (0.8, 0.8, 0.8), 0.3, 1.0),
    pet=mat('P_PET', (0.96, 0.97, 0.98), 0.04, alpha=0.07, coat=1.0),
    egg=vcol_mat('P_EggShell', (1, 1, 1), 0.64, tex='eggshell', normal=0.35),
    butter=mat('P_Butter', (0.94, 0.80, 0.46), 0.4, sheen=0.3),
    cocoa=mat('P_CocoaPowder', (0.29, 0.16, 0.10), 0.95),
    tin=mat('P_TinGold', (0.74, 0.60, 0.36), 0.3, 1.0),
    tin_in=mat('P_TinInside', (0.8, 0.8, 0.78), 0.3, 1.0),
    paper=mat('P_Paper', (0.96, 0.95, 0.92), 0.82),
    kraft=mat('P_Kraft', (0.6, 0.46, 0.32), 0.85),
    magnet=mat('P_Magnet', (0.80, 0.42, 0.30), 0.3, coat=0.6),
    tape=mat('P_Tape', (0.92, 0.88, 0.7), 0.25, alpha=0.55),
    flour=print_mat('P_PrintFlour', 'flour.png', 0.64),
    sugar=print_mat('P_PrintSugar', 'sugar.png', 0.24, coat=0.6),
    wrap=print_mat('P_PrintButter', 'butter.png', 0.38, metal=0.12),
    egglabel=print_mat('P_PrintEgg', 'egg_label.png', 0.72),
    cocoa_lbl=print_mat('P_PrintCocoa', 'cocoa.png', 0.3, coat=0.4, repeat=True),
    choco=print_mat('P_PrintChoco', 'choco_chips.png', 0.22, coat=0.7),
    straw=print_mat('P_PrintStraw', 'strawberry.png', 0.25, coat=0.6),
)


# ------------------------------------------------------------------ mesh builders
def surface(name, P, nu, nv, wrap=True, uvf=None, cap0=False, cap1=False, mat_=None, smooth=60, mats=None, capuv=None):
    """Quad grid from P(u, v) -> (x, y, z); shared verts with per-loop UVs so a wrapped seam keeps
    smooth normals but an unbroken print."""
    bm = bmesh.new()
    cols = nu if wrap else nu + 1
    V = [[bm.verts.new(P(i / nu, j / nv)) for i in range(cols)] for j in range(nv + 1)]
    uvl = bm.loops.layers.uv.new('UVMap')
    for j in range(nv):
        for i in range(nu):
            i1 = (i + 1) % cols if wrap else i + 1
            q = (V[j][i], V[j][i1], V[j + 1][i1], V[j + 1][i])
            if len(set(q)) < 4:
                continue
            try:
                f = bm.faces.new(q)
            except ValueError:
                continue
            if mats:
                f.material_index = mats(i / nu, j / nv)
            for lp, (a, b) in zip(f.loops, ((i, j), (i + 1, j), (i + 1, j + 1), (i, j + 1))):
                lp[uvl].uv = uvf(a / nu, b / nv) if uvf else (a / nu, b / nv)
    for flag, j in ((cap0, 0), (cap1, nv)):
        if not flag:
            continue
        ring = V[j][:nu] if wrap else V[j]
        try:
            f = bm.faces.new(ring if j == nv else list(reversed(ring)))
        except ValueError:
            continue
        for lp in f.loops:
            lp[uvl].uv = capuv(lp.vert.co) if capuv else (0.5, 0.02)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-7)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    o = mesh_obj(name, bm)
    if isinstance(mat_, (list, tuple)):
        for m_ in mat_:
            o.data.materials.append(m_)
        return _finish(o, None, 0, 2, smooth)
    return _finish(o, mat_, 0, 2, smooth)


def lathe2(name, prof, steps=64, mat_=None, segmat=None, uvf=None, rfn=None, zfn=None, smooth=50):
    """Revolve [(r, z)] about Z with arc-length UVs, per-segment material slots and an optional
    angle-dependent radius/height (scalloped rims, handmade wobble)."""
    acc = [0.0]
    for (r0, z0), (r1, z1) in zip(prof[:-1], prof[1:]):
        acc.append(acc[-1] + math.hypot(r1 - r0, z1 - z0))
    n = len(prof)

    def P(u, v):
        j = min(n - 1, int(round(v * (n - 1))))
        r, z = prof[j]
        th = u * TAU
        if rfn:
            r = rfn(th, r, z, j)
        if zfn:
            z = zfn(th, r, z, j)
        return (r * math.cos(th), r * math.sin(th), z)

    def U(u, v):
        j = min(n - 1, int(round(v * (n - 1))))
        return uvf(u, j, prof[j], acc[j]) if uvf else (u, acc[j] * 4)

    mats = (lambda u, v: segmat(min(n - 2, int(round(v * (n - 1)))))) if segmat else None
    return surface(name, P, steps, n - 1, True, U, mat_=mat_, smooth=smooth, mats=mats)


def rr_point(u, hw, hd, rc, bulge=0.0, crease=0.0, bulge_side=0.0):
    """Point at perimeter fraction u on a rounded-rect section: front (-y), right, back, left.
    Panels meet at the 45-degree point of each corner arc; faces bow out by bulge; side panels can fold
    inward along their midline (a gusset)."""
    W, D = 2 * hw, 2 * hd
    per = 2 * (W + D)
    uF, uS = W / per, D / per
    panels = [(0.0, uF, (0, -hd), (1, 0), (0, -1), hw, bulge, 0.0), (uF, uS, (hw, 0), (0, 1), (1, 0), hd, bulge_side, crease),
              (uF + uS, uF, (0, hd), (-1, 0), (0, 1), hw, bulge, 0.0), (2 * uF + uS, uS, (-hw, 0), (0, -1), (-1, 0), hd, bulge_side, crease)]
    for k, (u0, ul, c, t, nn, L, bl, cr) in enumerate(panels):
        if u <= u0 + ul + 1e-12 or k == 3:
            s = max(-1.0, min(1.0, ((u - u0) / ul) * 2 - 1))
            rcl = min(rc, L * 0.49)
            al = abs(s) * L
            sg = 1 if s >= 0 else -1
            if al > L - rcl:
                phi = (al - (L - rcl)) / rcl * math.pi / 4
                cx = c[0] + t[0] * sg * (L - rcl) - nn[0] * rcl
                cy = c[1] + t[1] * sg * (L - rcl) - nn[1] * rcl
                return (cx + rcl * (nn[0] * math.cos(phi) + t[0] * sg * math.sin(phi)),
                        cy + rcl * (nn[1] * math.cos(phi) + t[1] * sg * math.sin(phi)))
            f = al / max(1e-9, L - rcl)
            off = bl * (1 - f * f) - cr * (1 - f)
            return (c[0] + t[0] * s * L + nn[0] * off, c[1] + t[1] * s * L + nn[1] * off)


def rr_ring(w, h, r, n):
    """Rounded rect sampled by ray angle: same count + angular correspondence for lofts."""
    out = []
    for i in range(n):
        a = TAU * i / n
        dx, dy = math.cos(a), math.sin(a)
        lo, hi = 0.0, max(w, h)
        for _ in range(36):
            m = (lo + hi) / 2
            px, py = abs(dx * m) - (w / 2 - r), abs(dy * m) - (h / 2 - r)
            d = math.hypot(max(px, 0), max(py, 0)) + min(max(px, py), 0) - r
            lo, hi = (m, hi) if d < 0 else (lo, m)
        out.append((dx * lo, dy * lo))
    return out


def flat_uv(ob, u, v):
    for l in ob.data.uv_layers[0].data:
        l.uv = (u, v)


def put(ob, root):
    link_parent(ob, root)
    return ob


GALLERY = {}


def prop_root(name, slot, **kw):
    gx, gy = slot
    r = empty('Prop_' + name, (gx * 0.36, gy * 0.36, 0))
    tag(r, prop=name.lower(), **kw)
    GALLERY[name] = r
    return r


def local(root, ob):
    """Objects are modelled at the origin; move them under a root placed in the gallery."""
    ob.parent = root                      # local transform kept as modelled; never depends on a stale matrix_world
    ob.matrix_parent_inverse.identity()
    return ob


# ------------------------------------------------------------------ ingredients
def flour_bag():
    root = prop_root('Flour', (0, 0), kind='ingredient', ingredient='flour', grams=1000)
    w, d, H, top = 0.132, 0.081, 0.28, 0.297

    def sec(z):
        inset = 0.0
        rb = 0.003
        if z < rb:
            inset = rb - math.sqrt(max(0.0, rb * rb - (rb - z) ** 2))
        t = smooth01((z - 0.243) / 0.037)
        hd = lerp(d / 2, 0.0018, t ** 0.85) - inset
        hw = w / 2 - inset - 0.0016 * t
        body = math.sin(math.pi * min(1.0, z / 0.243)) ** 0.6
        return hw, hd, 0.0032 * body * (1 - t), 0.55 * hd * t, 0.0012 * body * (1 - t)

    def P(u, v):
        z = v * top
        hw, hd, bl, cr, bs = sec(z)
        x, y = rr_point(u, hw, hd, 0.0035, bl, cr, bs)
        return (x, y, z)

    bag = surface('Flour_Bag', P, 176, 72, True, lambda u, v: (u, min(1.0, v * top / H)), cap0=True, cap1=True,
                  mat_=M['flour'], capuv=lambda co: (0.15, 0.01))
    jitter(bag, 0.0009, 0.035, 3.1)
    jitter(bag, 0.00035, 0.011, 7.7)
    # folded-over top: the fin bends toward the front and is taped down
    r, th, drop = 0.0034, 0.0006, 0.021
    z1 = top - 0.0015
    outer = [(0.0, z1 - 0.006)] + [(r + r * math.cos(a), z1 + r * math.sin(a)) for a in [math.pi * (1 - k / 10) for k in range(11)]] + [(2 * r, z1 - drop)]
    inner = [(2 * r - th, z1 - drop)] + [(r + (r - th) * math.cos(a), z1 + (r - th) * math.sin(a)) for a in [math.pi * k / 10 for k in range(11)]] + [(th, z1 - 0.006)]
    hwt = w / 2 - 0.0018
    flap = sweep('Flour_Flap', [(-hwt, 0, 0), (hwt, 0, 0)], outer + inner, M['flour'])
    flat_uv(flap, 0.2, 0.995)
    jitter(flap, 0.0004, 0.02, 2.0)
    tape = slab('Flour_Tape', [(-0.016, z1 - drop - 0.004), (0.016, z1 - drop - 0.004), (0.016, z1 + 0.002), (-0.016, z1 + 0.002)],
                0.0003, at=(0, -2 * r - 0.0004, 0), plane='XZ', mat_=M['tape'])
    for o in (bag, flap, tape):
        local(root, o)
    return root


def pillow_bag(name, slot, W0, Ht, seal, art, ingredient, grams, T0=0.058, uvf=None, fin=True, ribs=True):
    root = prop_root(name, slot, kind='ingredient', ingredient=ingredient, grams=grams)

    def body_t(z):
        return (z - seal) / (Ht - 2 * seal)

    def P(u, v):
        z = v * Ht
        insea = z < seal or z > Ht - seal
        t = 0.0 if insea else body_t(z)
        th = 0.0013 + (0.0 if insea else T0 * math.sin(math.pi * t) ** 0.55)
        w = W0 - (0.0 if insea else 0.012 * (1 - math.sin(math.pi * t) ** 0.4) * W0 / 0.14)
        if u <= 0.5:
            s, sg = u / 0.5, -1
            x = w * (s - 0.5)
        else:
            s, sg = (u - 0.5) / 0.5, 1
            x = w * (0.5 - s)
        y = sg * th / 2 * max(0.0, 1 - (2 * s - 1) ** 2) ** 0.5
        if insea and ribs:
            y += 0.00045 * math.sin(TAU * x / 0.0028)
        return (x, y, z)

    bag = surface(name + '_Bag', P, 128, 96, True, uvf, mat_=art)
    jitter(bag, 0.0008, 0.02, slot[0] * 1.3 + 0.4)
    local(root, bag)
    if fin:  # long back seal, folded flat against the back
        def F(u, v):
            z = seal + v * (Ht - 2 * seal)
            t = body_t(z)
            th = 0.0013 + T0 * math.sin(math.pi * t) ** 0.55
            w = W0 - 0.012 * (1 - math.sin(math.pi * t) ** 0.4) * W0 / 0.14
            x = 0.012 + 0.011 * u
            s = 0.5 - x / w
            return (x, th / 2 * max(0.0, 1 - (2 * s - 1) ** 2) ** 0.5 + 0.0005, z)
        f = surface(name + '_Fin', F, 6, 40, False, lambda u, v: (0.75, 0.5), mat_=art)
        local(root, f)
    return root


def butter():
    root = prop_root('Butter', (2, 0), kind='ingredient', ingredient='butter', grams=200)
    L, D, Hh = 0.112, 0.054, 0.034
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    for v in bm.verts:
        v.co = Vector((v.co.x * L, v.co.y * D, v.co.z * Hh + Hh / 2))
    uvl = bm.loops.layers.uv.new('UVMap')
    PX, PY = 1200.0, 800.0

    def uv_of(co, n):
        fx = (co.x / L + 0.5)
        if n.z > 0.5:
            return ((70 + fx * 1060) / PX, 1 - (120 + (0.5 - co.y / D) * 560) / PY)
        if n.y < -0.5:
            return ((70 + fx * 1060) / PX, 1 - (680 + (1 - co.z / Hh) * 120) / PY)
        if n.y > 0.5:
            return ((70 + fx * 1060) / PX, 1 - (120 * co.z / Hh) / PY)
        if n.z < -0.5:
            return (0.03, 0.5)
        return ((10 + (co.y / D + 0.5) * 50) / PX, 1 - (300 + (1 - co.z / Hh) * 200) / PY)

    for f in bm.faces:
        f.normal_update()
        for lp in f.loops:
            lp[uvl].uv = uv_of(lp.vert.co, f.normal)
    wrapb = mesh_obj('Butter_Wrap', bm)
    _finish(wrapb, M['wrap'], 0.0018, 3, 30)
    local(root, wrapb)
    # end folds: top flap tucked down, bottom flap folded up over it (gift-wrap order)
    for sgn, plane in ((1, 'YZ'), (-1, 'ZY')):
        x = sgn * L / 2
        lay1 = [(-D / 2 + 0.0004, Hh - 0.0004), (D / 2 - 0.0004, Hh - 0.0004), (D / 2 - 0.012, Hh * 0.42), (-D / 2 + 0.012, Hh * 0.42)]
        lay2 = [(-D / 2 + 0.0004, 0.0004), (D / 2 - 0.0004, 0.0004), (D / 2 - 0.009, Hh * 0.6), (-D / 2 + 0.009, Hh * 0.6)]
        for k, lay in enumerate((lay1, lay2)):
            s = slab(f'Butter_Fold{sgn:+d}{k}', lay, 0.00028, at=(x + sgn * 0.00005 + sgn * 0.0003 * k, 0, 0), plane=plane, mat_=M['wrap'], bevel=0.00012, segs=1)
            flat_uv(s, (25 + 10 * k) / 1200, 0.5)
            local(root, s)
    # the unwrapped block (shown once the paper comes off)
    blk = slab('Butter_Block', [(-L / 2 + 0.002, -D / 2 + 0.002), (L / 2 - 0.002, -D / 2 + 0.002), (L / 2 - 0.002, D / 2 - 0.002), (-L / 2 + 0.002, D / 2 - 0.002)],
               Hh - 0.002, at=(0, 0, 0.0005), mat_=M['butter'], bevel=0.003, segs=4, angle=60)
    jitter(blk, 0.00025, 0.02, 4.4)
    blk.hide_render = False
    tag(blk, unwrapped=1)
    local(root, blk)
    blk.location.x += 0.14  # beside the wrapped one in the gallery
    return root


def egg_profile(L=0.057, B=0.043, w=0.0045, n=36):
    pts = []
    for k in range(n + 1):
        t = k / n
        x = L / 2 - L * (1 - math.cos(math.pi * t)) / 2
        y = (B / 2) * math.sqrt(max(0.0, (L * L - 4 * x * x) / (L * L + 8 * w * x + 4 * w * w)))
        pts.append((y, L / 2 - x))
    pts[0] = (0.0, pts[0][1]); pts[-1] = (0.0, pts[-1][1])
    return pts


def make_egg(name, seed):
    e = lathe2(name, egg_profile(), 48, M['egg'], uvf=lambda u, j, p, a: (u, a * 6), smooth=80)
    k = 0.90 + 0.12 * ((seed * 7.31) % 1.0)          # no two eggs in a pack share a shade
    warm = 0.03 * math.sin(seed * 2.1)

    def col(p):
        c = Vector(p.center)
        n = 0.96 + 0.04 * noise.noise(c * 90 + Vector((seed, 0, 0)))
        n *= 1.0 - 0.05 * smooth01(-c.z / 0.028)    # blunt end a touch deeper
        return [k * n * (1 + warm), k * n, k * n * (1 - warm)]
    vcolor(e, col)
    return e


def egg_pack():
    root = prop_root('Eggs', (3, 0), kind='ingredient', ingredient='egg', count=6)
    C = [(-0.068 + 0.068 * i, -0.034 + 0.068 * j) for j in range(2) for i in range(3)]
    X0, X1, Y0, Y1 = -0.105, 0.105, -0.071, 0.071

    def edge_dist(x, y):
        return min(x - X0, X1 - x, y - Y0, Y1 - y)

    def tray_z(x, y):
        d, a = min(((math.hypot(x - cx, y - cy), math.atan2(y - cy, x - cx)) for cx, cy in C), key=lambda t: t[0])
        R = 0.0288 * (1 + 0.035 * math.cos(4 * a) * smooth01(1 - d / 0.0288))
        z = 0.0
        if d < R:   # pocket wall with a rounded lip (a vertical tangent here aliases into a sawtooth)
            z = -0.034 * max(0.0, 1 - (d / R) ** 2) ** 0.45 * smooth01((R - d) / 0.0038)
        e = edge_dist(x, y)
        if e < 0.006:
            z -= 0.004 * (1 - e / 0.006) ** 2
        return z

    def lid_z(x, y):
        d = min(math.hypot(x - cx, y - cy) for cx, cy in C)
        z = 0.0012
        if d < 0.0275:
            z += 0.029 * max(0.0, 1 - (d / 0.0275) ** 2) ** 0.5 * smooth01((0.0275 - d) / 0.0032)
        e = edge_dist(x, y)
        if e < 0.006:
            z -= 0.003 * (1 - e / 0.006) ** 2
        return z

    def grid(zf):
        def P(u, v):
            x, y = lerp(X0, X1, u), lerp(Y0, Y1, v)
            return (x, y, zf(x, y))
        return P

    tray = surface('Eggs_Tray', grid(tray_z), 176, 120, False, mat_=M['pet'], smooth=50)
    shell(tray, 0.00035)
    lid = surface('Eggs_Lid', grid(lid_z), 176, 120, False, mat_=M['pet'], smooth=50)
    shell(lid, 0.00035)
    lid.location.z += 0.0003
    tag(lid, hinge='y+')

    def label_z(x, y):
        d = min(math.hypot(x - cx, y - cy) for cx, cy in C)
        return max(lid_z(x, y), 0.0302 - 0.004 * min(1.0, d / 0.034) ** 2) + 0.0004

    lab = surface('Eggs_Label', lambda u, v: (lerp(-0.095, 0.095, u), lerp(-0.038, 0.038, v), label_z(lerp(-0.095, 0.095, u), lerp(-0.038, 0.038, v))),
                  40, 16, False, mat_=M['egglabel'])
    for o in (tray, lid, lab):
        local(root, o)
    for k, (cx, cy) in enumerate(C):
        e = make_egg(f'Egg_{k}', k * 3.3)
        e.location = Vector((cx, cy, -0.031))
        e.rotation_euler = (rnd.uniform(-0.05, 0.05), rnd.uniform(-0.05, 0.05), rnd.uniform(0, TAU))
        tag(e, egg=k)
        local(root, e)
    root.location.z += 0.035
    return root


def cocoa_tin():
    root = prop_root('Cocoa', (4, 0), kind='ingredient', ingredient='cocoa', grams=100)
    prof = [(0.0, 0.0025), (0.033, 0.0025), (0.0345, 0.0012), (0.0362, 0.0), (0.0374, 0.0008), (0.0379, 0.0028), (0.0375, 0.005),
            (0.0370, 0.0065), (0.0370, 0.0110), (0.0373, 0.0120), (0.0370, 0.0130),
            (0.0370, 0.0300), (0.0370, 0.0500), (0.0370, 0.0700),
            (0.0370, 0.0870), (0.0373, 0.0880), (0.0370, 0.0890), (0.0370, 0.0930), (0.0362, 0.0950),
            (0.0362, 0.0975), (0.0368, 0.0985), (0.0362, 0.0995), (0.0358, 0.0975), (0.0358, 0.0040), (0.0, 0.0040)]
    lab0, lab1 = 10, 13  # profile indices of the printed band (z 0.013 .. 0.087)

    def segm(j):
        if lab0 <= j < lab1 + 1:
            return 1
        return 2 if j >= 22 else 0

    def uvf(u, j, p, a):
        if lab0 <= j <= lab1 + 1:
            return (u * 2, (p[1] - 0.013) / 0.074)
        return (u, a * 4)

    body = lathe2('Cocoa_Tin', prof, 72, [M['tin'], M['cocoa_lbl'], M['tin_in']], segmat=segm, uvf=uvf, smooth=40)
    lid_prof = [(0.0, 0.1062), (0.020, 0.1060), (0.0320, 0.1056), (0.0335, 0.1051), (0.0350, 0.1058), (0.0372, 0.1052), (0.0379, 0.1036),
                (0.0379, 0.0946), (0.0375, 0.0944), (0.0372, 0.0948), (0.0372, 0.1046), (0.0, 0.1054)]
    lid = lathe2('Cocoa_Lid', lid_prof, 72, M['tin'], smooth=40)
    tag(lid, lid=1)

    def powder(u, v):
        r = 0.0355 * v
        th = u * TAU
        z = 0.080 + 0.003 * (1 - v * v) + 0.0007 * noise.noise(Vector((math.cos(th) * r * 300, math.sin(th) * r * 300, 1.3)))
        return (r * math.cos(th), r * math.sin(th), z)

    pw = surface('Cocoa_Powder', powder, 48, 12, True, mat_=M['cocoa'], smooth=70)
    for o in (body, lid, pw):
        local(root, o)
    return root


def pouch(name, slot, W, Ht, gusset, art, ingredient, grams, seal_top=0.012):
    root = prop_root(name, slot, kind='ingredient', ingredient=ingredient, grams=grams)
    zz = Ht - 0.024

    def T(z):
        if z > Ht - seal_top:
            return 0.0014
        base = gusset * max(0.0, 1 - z / (Ht * 0.9)) ** 0.8
        bulge = 0.014 * math.sin(math.pi * min(1.0, z / (Ht - seal_top))) ** 0.6
        return max(0.0014, base + bulge)

    def P(u, v):
        z = v * Ht
        th = T(z)
        if u <= 0.5:
            s, sg = u / 0.5, -1
            x = W * (s - 0.5)
        else:
            s, sg = (u - 0.5) / 0.5, 1
            x = W * (0.5 - s)
        y = sg * th / 2 * max(0.0, 1 - (2 * s - 1) ** 2) ** 0.5
        y += sg * 0.0009 * math.exp(-((z - zz) / 0.0012) ** 2)  # zipper track
        if z > Ht - seal_top:
            y += 0.0004 * math.sin(TAU * x / 0.003)
        return (x, y, z)

    bag = surface(name + '_Pouch', P, 128, 90, True, lambda u, v: ((u * 2) % 1.0 if u < 0.5 else 1 - (u - 0.5) * 2, v), cap0=True,
                  mat_=art, capuv=lambda co: (0.5, 0.01))
    jitter(bag, 0.0007, 0.025, slot[0] + 0.7)
    for sgn in (-1, 1):  # side seals
        s = slab(f'{name}_Seal{sgn:+d}', [(-0.0025, 0.002), (0.0025, 0.002), (0.0025, Ht), (-0.0025, Ht)], 0.0014,
                 at=(sgn * (W / 2 + 0.0022), 0.0007, 0), plane='XZ', mat_=art, bevel=0.0003, segs=1)
        flat_uv(s, 0.02 if sgn < 0 else 0.98, 0.5)
        local(root, s)
    local(root, bag)
    return root


# ------------------------------------------------------------------ tools
def bowl():
    root = prop_root('Bowl', (0, 1), kind='tool', tool='bowl', capacity=2.2)
    outer = [(0.0, 0.0012), (0.040, 0.0012), (0.0425, 0.0004), (0.0445, 0.0), (0.0465, 0.0006)]
    wall = [(0.0465 + 0.0565 * math.sin(a), 0.0006 + 0.0814 * (1 - math.cos(a))) for a in [math.pi / 2 * k / 16 for k in range(1, 17)]]
    c, rb = (0.1047, 0.0832), 0.0019
    bead = [(c[0] + rb * math.cos(math.radians(a)), c[1] + rb * math.sin(math.radians(a))) for a in range(215, 531, 15)]
    t = 0.0008
    inner = []
    for k in range(16, -1, -1):
        a = math.pi / 2 * k / 16
        nr, nz = 0.0814 * math.sin(a), -0.0565 * math.cos(a)  # outward normal of the wall ellipse
        ln = math.hypot(nr, nz) or 1
        r = 0.0465 + 0.0565 * math.sin(a) - t * nr / ln
        z = 0.0006 + 0.0814 * (1 - math.cos(a)) - t * nz / ln
        inner.append((r, z))
    prof = outer + wall + bead + inner + [(0.040, 0.002), (0.0, 0.002)]
    b = lathe2('Bowl_Steel', prof, 96, M['steel'], uvf=lambda u, j, p, a: (u, a * 4), smooth=50)
    tag(b, contents_radius=0.098, contents_floor=0.002)
    local(root, b)
    return root


def whisk():
    root = prop_root('Whisk', (1, 1), kind='tool', tool='whisk')
    hp = [(0.0, -0.004), (0.0058, -0.004), (0.0064, -0.002), (0.0066, 0.0), (0.0066, 0.010), (0.0070, 0.011), (0.0062, 0.0125), (0.0066, 0.016),
          (0.0080, 0.04), (0.0094, 0.07), (0.0102, 0.095), (0.0104, 0.105), (0.0098, 0.113), (0.0080, 0.1185), (0.0050, 0.1215), (0.0, 0.1225)]
    h = lathe2('Whisk_Handle', hp, 40, M['satin'], smooth=55)
    ring = tube('Whisk_Ring', [(0.0075 * math.cos(a), 0, 0.1262 + 0.0075 * math.sin(a)) for a in [TAU * k / 16 for k in range(16)]], 0.0011, M['satin'], cyclic=True)
    parts = [h, ring]
    for k in range(5):
        L, W, al = 0.165 - 0.0035 * k, 0.031 - 0.0006 * k, k * math.pi / 5
        psi0 = math.asin(min(0.99, 0.0045 / W))
        pts = [(-0.0045, 0.006)]
        for i in range(61):
            psi = lerp(psi0, TAU - psi0, i / 60)
            q = W * math.sin(psi)
            z = -L * ((1 - math.cos(psi)) / 2) ** 0.72
            pts.append((q, z))
        pts.append((-0.0045 * -1, 0.006))
        pts[0] = (0.0045, 0.006); pts[-1] = (-0.0045, 0.006)
        pts3 = [(q * math.cos(al), q * math.sin(al), z) for q, z in pts]
        parts.append(tube(f'Whisk_Wire{k}', pts3, 0.00085, M['chrome'], res=3, bevel_res=2))
    wk = join(parts, 'Whisk')
    wk.location = (0, 0, 0)
    local(root, wk)
    root.rotation_euler = (0, math.radians(90), 0)
    root.location.z += 0.032                 # rests on the widest wire loop
    return root


def lens(w, t, cx=0.0, n=28, full=0.4):
    return [(cx + (w / 2) * math.cos(TAU * k / n), (t / 2) * math.copysign(abs(math.sin(TAU * k / n)) ** full, math.sin(TAU * k / n))) for k in range(n)]


def spatula():
    root = prop_root('Spatula', (2, 1), kind='tool', tool='spatula')
    blade = [(lens(0.024, 0.012), 0.0), (lens(0.034, 0.009), 0.008), (lens(0.046, 0.0062), 0.02), (lens(0.052, 0.0046), 0.05),
             (lens(0.054, 0.0032), 0.085), (lens(0.050, 0.0023, 0.001), 0.097), (lens(0.040, 0.0016, 0.004), 0.1005)]
    bl = loft('Spatula_Blade', blade, M['silicone'], plane='XZ', cap_bottom=True, cap_top=True, smooth=60)
    hd = [(lens(0.006, 0.004, full=1.0), -0.175), (lens(0.014, 0.008, full=1.0), -0.172), (lens(0.019, 0.011, full=1.0), -0.165),
          (lens(0.0195, 0.0115, full=1.0), -0.12), (lens(0.0175, 0.0105, full=1.0), -0.05), (lens(0.016, 0.010, full=1.0), -0.01), (lens(0.020, 0.012, full=1.0), 0.001)]
    hn = loft('Spatula_Handle', hd, M['sil_handle'], plane='XZ', cap_bottom=True, cap_top=True, smooth=60)
    hole = cyl('cut', 0.0035, 0.04, (0, -0.158, -0.02), verts=24)
    boolean(hn, hole)
    for o in (bl, hn):
        o.location.z += 0.006
        local(root, o)
    return root


def rolling_pin():
    root = prop_root('RollingPin', (3, 1), kind='tool', tool='rolling_pin')
    Lp, R = 0.30, 0.016
    prof = [(0.0, 0.0), (0.011, 0.0), (0.0145, 0.0011), (0.0156, 0.0035), (R, 0.008), (R, Lp / 2), (R, Lp - 0.008), (0.0156, Lp - 0.0035), (0.0145, Lp - 0.0011), (0.011, Lp), (0.0, Lp)]
    rp = lathe2('RollingPin', prof, 48, M['beech'], uvf=lambda u, j, p, a: (u * 0.1, p[1]), smooth=50)
    rp.rotation_euler = (0, math.radians(90), 0)
    rp.location = (-Lp / 2, 0, R)
    local(root, rp)
    return root


def bear_outline(n=200):
    circles = [((0.0, -0.002), 0.026), ((-0.0205, 0.0185), 0.0105), ((0.0205, 0.0185), 0.0105)]
    k = 0.005

    def sdf(x, y):
        res = None
        for (cx, cy), r in circles:
            d = math.hypot(x - cx, y - cy) - r
            if res is None:
                res = d
            else:
                hh = max(k - abs(res - d), 0) / k
                res = min(res, d) - hh * hh * k * 0.25
        return res

    pts = []
    for i in range(n):
        a = TAU * i / n
        dx, dy = math.cos(a), math.sin(a)
        m = 0.07
        while sdf(dx * m, dy * m) > 0 and m > 0:
            m -= 0.0005
        lo, hi = m, m + 0.0005
        for _ in range(30):
            mid = (lo + hi) / 2
            lo, hi = (mid, hi) if sdf(dx * mid, dy * mid) < 0 else (lo, mid)
        pts.append((dx * lo, dy * lo, 0.0))
    return pts


def bear_cutter():
    root = prop_root('CutterBear', (4, 1), kind='tool', tool='cutter', shape='bear')
    path = resample(bear_outline(), 0.0012)
    th, Hc = 0.00026, 0.021
    prof = [(-th, 0.0006), (0.0, 0.0), (th, 0.0006), (th, Hc - 0.0012)]
    c, rb = (0.0006, Hc - 0.0002), 0.0011
    prof += [(c[0] + rb * math.cos(math.radians(a)), c[1] + rb * math.sin(math.radians(a))) for a in range(-100, 201, 20)]
    prof += [(-th, Hc - 0.0008)]
    cu = sweep('Cutter_Bear', [(p[0], p[1], 0) for p in path], prof, M['steel'], closed=True, smooth=50)
    tag(cu, outline=1)
    local(root, cu)
    return root


def baking_tray():
    root = prop_root('Tray', (0, 2), kind='tool', tool='tray')
    n = 112
    # toaster-oven tray (the apartment's oven cavity is 25 cm wide): 23 x 21 cm over the bead
    secs = [(rr_ring(0.148, 0.130, 0.012, n), 0.0012), (rr_ring(0.160, 0.142, 0.014, n), 0.0), (rr_ring(0.198, 0.180, 0.016, n), 0.0),
            (rr_ring(0.204, 0.186, 0.018, n), 0.0015), (rr_ring(0.210, 0.192, 0.021, n), 0.006), (rr_ring(0.220, 0.202, 0.026, n), 0.016),
            (rr_ring(0.229, 0.211, 0.029, n), 0.0178)]
    tr = loft('Tray_Pan', secs, M['tray'], cap_bottom=True, smooth=40)
    shell(tr, 0.0008, offset=1.0)
    bead_path = [(x, y, 0.0178) for x, y in rr_ring(0.232, 0.214, 0.030, n)]
    bead = sweep('Tray_Bead', bead_path, [(0.0016 * math.cos(a), 0.0016 * math.sin(a)) for a in [TAU * k / 10 for k in range(10)]], M['tray'], closed=True)
    pan = join([tr, bead], 'Tray')
    local(root, pan)

    def parch(u, v):
        x, y = lerp(-0.095, 0.095, u), lerp(-0.086, 0.086, v)
        ex = min(u, 1 - u)
        z = 0.0019 + 0.0005 * noise.noise(Vector((x * 60, y * 60, 0.5))) + 0.0002 * noise.noise(Vector((x * 300, y * 300, 2.0))) + 0.004 * max(0.0, 1 - ex / 0.07) ** 2
        return (x, y, z)

    pc = surface('Tray_Parchment', parch, 56, 40, False, mat_=M['parchment'], smooth=60)
    tag(pc, surface='bake')
    local(root, pc)
    return root


def plate():
    root = prop_root('PlateRinka', (1, 2), kind='plate', plate='kohiki_rinka')
    prof = [(0.0, 0.0115), (0.02, 0.0114), (0.04, 0.0112), (0.06, 0.0125), (0.075, 0.016), (0.088, 0.0215), (0.096, 0.0255), (0.0995, 0.0272),
            (0.1005, 0.0268), (0.1003, 0.0258), (0.097, 0.0235), (0.088, 0.018), (0.074, 0.0115), (0.060, 0.0078), (0.056, 0.0062), (0.0555, 0.0012),
            (0.054, 0.0), (0.0505, 0.0), (0.0495, 0.0012), (0.0485, 0.0048), (0.04, 0.0052), (0.0, 0.0055)]
    foot0, foot1 = 14, 19

    def rfn(th, r, z, j):
        w = smooth01((r - 0.07) / 0.03)
        k = 1 - 0.034 * w * (1 - abs(math.cos(4 * th)) ** 0.5)
        k += 0.0035 * noise.noise(Vector((math.cos(th) * 2.2, math.sin(th) * 2.2, 0.3)))
        return r * k

    def zfn(th, r, z, j):
        return z + 0.0007 * smooth01((r - 0.08) / 0.02) * noise.noise(Vector((math.cos(th) * 1.6, math.sin(th) * 1.6, 4.1)))

    pl = lathe2('Plate_Rinka', prof, 128, [M['glaze'], M['bisque']], segmat=lambda j: 1 if foot0 <= j < foot1 else 0,
                uvf=lambda u, j, p, a: (u * 2, a * 4), rfn=rfn, zfn=zfn, smooth=45)

    def col(p):
        r = math.hypot(p.center.x, p.center.y)
        iron = smooth01((r - 0.0975) / 0.003) * (1 if p.center.z > 0.02 else 0)
        pool = smooth01((0.05 - r) / 0.05) * 0.04
        return (lerp(1.0, 0.58, iron) - pool, lerp(1.0, 0.40, iron) - pool * 0.8, lerp(1.0, 0.28, iron) - pool * 1.2)

    vcolor(pl, col)
    tag(pl, food_surface=0.0116, radius=0.088)
    local(root, pl)
    return root


def kitchen_scale():
    root = prop_root('Scale', (2, 2), kind='tool', tool='scale', max_g=2000)
    n = 96
    body = loft('Scale_Body', [(rr_ring(0.150, 0.190, 0.020, n), 0.0), (rr_ring(0.153, 0.193, 0.021, n), 0.004), (rr_ring(0.151, 0.191, 0.021, n), 0.017),
                               (rr_ring(0.146, 0.186, 0.019, n), 0.0205), (rr_ring(0.140, 0.180, 0.016, n), 0.0215)], M['scale_body'], cap_bottom=True, cap_top=True, smooth=45)
    top = loft('Scale_Platform', [(rr_ring(0.128, 0.128, 0.012, n), 0.0235), (rr_ring(0.130, 0.130, 0.013, n), 0.0245), (rr_ring(0.130, 0.130, 0.013, n), 0.0258),
                                  (rr_ring(0.127, 0.127, 0.0115, n), 0.0262)], M['satin'], cap_bottom=True, cap_top=True, smooth=40)
    top.location.y += 0.022
    tag(top, platform=1)
    win = slab('Scale_Window', [(-0.027, -0.0085), (0.027, -0.0085), (0.027, 0.0085), (-0.027, 0.0085)], 0.0006, at=(0, -0.071, 0.0213), mat_=M['lcd'], bevel=0.0004, segs=2)
    lcd = surface('Scale_LCD', lambda u, v: (lerp(-0.024, 0.024, u), lerp(-0.078, -0.064, v), 0.02195), 1, 1, False, mat_=M['lcd_canvas'])
    tag(lcd, lcd=1)
    parts = [body, top, win, lcd]
    for sx, label in ((-0.048, 'ON/OFF'), (0.048, 'TARE')):
        btn = lathe2(f'Scale_Btn{label[:2]}', [(0.0, 0.0242), (0.0045, 0.0240), (0.0062, 0.0232), (0.0068, 0.0215), (0.0, 0.0215)], 32, M['rubber'], smooth=60)
        btn.location = (sx, -0.071, 0)
        tag(btn, button=label)
        parts.append(btn)
        parts.append(text_mesh(f'Scale_Lbl{label[:2]}', label, 'ZenMaruGothic-Bold.ttf', 0.0042, 0.0002, (sx, -0.0815, 0.0217), rot=(0, 0, 0), mat_=M['ink_white']))
    for fx in (-0.06, 0.06):
        for fy in (-0.075, 0.075):
            parts.append(lathe2('Scale_Foot', [(0.0, -0.0012), (0.006, -0.0012), (0.0068, -0.0004), (0.0068, 0.0), (0.0, 0.0)], 20, M['rubber']))
            parts[-1].location = (fx, fy, 0)
    for o in parts:
        o.location.z += 0.0012
        local(root, o)
    return root


def basket():
    root = prop_root('Basket', (3, 2), kind='container', container='basket')
    TW, TD, BW, BD, HB = 0.46, 0.32, 0.38, 0.25, 0.212
    rows = [0.0, 0.012, 0.025]
    for k in range(4):
        z0 = 0.025 + k * 0.046
        rows += [z0 + 0.038, z0 + 0.046] if k < 3 else [z0 + 0.038, HB]
    rows = sorted(set(round(r, 5) for r in rows))
    hole_rows = {i for i in range(len(rows) - 1) if any(abs(rows[i] - (0.025 + k * 0.046)) < 1e-6 for k in range(4))}
    # columns: per straight panel alternating slot / bar, corners solid
    cols, slot_cols = [], set()

    def add_panel(u0, u1, flat0, flat1):
        nonlocal cols
        n_c = 6
        for i in range(n_c):
            cols.append(lerp(u0, flat0, i / n_c))
        L = flat1 - flat0
        pitch = 0.014 / (2 * (TW + TD))
        nslot = int((L - 2 * pitch) / pitch)
        start = flat0 + (L - nslot * pitch) / 2
        cols.append(flat0)
        for s in range(nslot):
            a = start + s * pitch
            b = a + pitch * 0.58
            cols.append(a); slot_cols.add(len(cols) - 1); cols.append(b)
        cols.append(flat1)
        for i in range(1, n_c):
            cols.append(lerp(flat1, u1, i / n_c))

    per = 2 * (TW + TD)
    uF, uS = TW / per, TD / per
    rc_u = 0.05 / per * 0.7
    edges = [0.0, uF, uF + uS, 2 * uF + uS, 1.0]
    for k in range(4):
        add_panel(edges[k], edges[k + 1], edges[k] + rc_u, edges[k + 1] - rc_u)
    cols = sorted(set(round(c, 7) for c in cols if c < 1.0))
    slot_set = set()
    for k in range(4):
        pass
    # rebuild slot membership after sorting: a column interval is a slot if its start was a slot start
    starts = set()
    per_cols = []

    def is_slot(c0):
        return any(abs(c0 - s) < 1e-7 for s in slot_starts)

    slot_starts = []
    for k in range(4):
        flat0, flat1 = edges[k] + rc_u, edges[k + 1] - rc_u
        L = flat1 - flat0
        pitch = 0.014 / per
        nslot = int((L - 2 * pitch) / pitch)
        start = flat0 + (L - nslot * pitch) / 2
        slot_starts += [round(start + s * pitch, 7) for s in range(nslot)]

    def wall_pt(u, z):
        t = z / HB
        hw, hd = lerp(BW, TW, t) / 2, lerp(BD, TD, t) / 2
        x, y = rr_point(u % 1.0, hw, hd, lerp(0.04, 0.05, t))
        return Vector((x, y, z))

    bm = bmesh.new()
    nc = len(cols)
    V = [[bm.verts.new(wall_pt(c, z)) for c in cols] for z in rows]
    for j in range(len(rows) - 1):
        for i in range(nc):
            i1 = (i + 1) % nc
            if j in hole_rows and is_slot(cols[i]):
                continue
            bm.faces.new((V[j][i], V[j][i1], V[j + 1][i1], V[j + 1][i]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    wall = mesh_obj('Basket_Wall', bm)
    _finish(wall, M['basket'], 0, 2, 30)
    shell(wall, 0.0024, offset=0.0)
    # perforated floor
    outline = [(x, y) for x, y in rr_ring(BW, BD, 0.04, 96)]
    holes = []
    for i in range(15):
        for j in range(9):
            cx, cy = -0.14 + i * 0.02, -0.08 + j * 0.02
            hs = 0.006
            holes.append([(cx - hs, cy - hs), (cx - hs, cy + hs), (cx + hs, cy + hs), (cx + hs, cy - hs)])
    floor = slab('Basket_Floor', outline, 0.003, at=(0, 0, 0.0), mat_=M['basket'], bevel=0.0006, segs=1, holes=holes)
    rails = [slab(f'Basket_Rail{s}', [(-0.16, -0.006), (0.16, -0.006), (0.16, 0.006), (-0.16, 0.006)], 0.006, at=(0, s * 0.08, -0.006), mat_=M['basket'], bevel=0.0015, segs=2)
             for s in (-1, 1)]
    rim_prof = [(-0.0012, -0.013), (0.0062, -0.013), (0.0072, -0.010), (0.0074, 0.0015), (0.0045, 0.0048), (-0.0004, 0.0048), (-0.0014, 0.002)]
    rim = sweep('Basket_Rim', [(x, y, HB) for x, y in rr_ring(TW, TD, 0.05, 160)], rim_prof, M['basket'], closed=True, smooth=40)
    body = join([wall, floor, rim] + rails, 'Basket_Body')
    local(root, body)
    # folding wire handles with grips, hinged under the rim on each long side
    for sg, nm in ((-1, 'F'), (1, 'B')):
        y0 = sg * (TD / 2 + 0.006)
        piv = Vector((0, y0, HB - 0.006))
        pts = [(-0.17, y0, HB - 0.006), (-0.168, y0 + sg * 0.012, HB - 0.03), (-0.15, y0 + sg * 0.022, HB - 0.09), (-0.12, y0 + sg * 0.026, HB - 0.11),
               (0.12, y0 + sg * 0.026, HB - 0.11), (0.15, y0 + sg * 0.022, HB - 0.09), (0.168, y0 + sg * 0.012, HB - 0.03), (0.17, y0, HB - 0.006)]
        wire = tube(f'Basket_HandleWire{nm}', pts, 0.0028, M['wire'], res=8, bevel_res=2)
        gp = [(0.0, -0.06), (0.0085, -0.06), (0.0095, -0.055)]
        for kx in range(11):
            x = -0.05 + kx * 0.01
            gp += [(0.0095, x - 0.002), (0.0102, x), (0.0095, x + 0.002)]
        gp += [(0.0095, 0.055), (0.0085, 0.06), (0.0, 0.06)]
        grip = lathe2(f'Basket_Grip{nm}', [(r, z) for r, z in gp], 24, M['grip'], smooth=50)
        grip.rotation_euler = (0, math.radians(90), 0)
        grip.location = (0, y0 + sg * 0.026, HB - 0.11)
        hinge = [slab(f'Basket_Hinge{nm}{sx}', [(-0.008, -0.006), (0.008, -0.006), (0.008, 0.006), (-0.008, 0.006)], 0.014, at=(sx * 0.17, y0 - sg * 0.003, HB - 0.02),
                      mat_=M['basket'], bevel=0.002, segs=2) for sx in (-1, 1)]
        h = join([wire, grip], f'Basket_Handle{nm}')
        from craft import origin_to
        origin_to(h, piv)
        tag(h, hinge_axis='x', fold=sg)
        local(root, h)
        for hg in hinge:
            local(root, hg)
    tag(root, inner_floor=0.003, inner_size=[BW - 0.02, BD - 0.02])
    root.location.z += 0.006
    return root


def notepad():
    root = prop_root('Notepad', (4, 2), kind='ui', ui='notepad')
    W, Hn = 0.105, 0.148
    back = slab('Notepad_Back', [(-W / 2, -Hn / 2), (W / 2, -Hn / 2), (W / 2, Hn / 2), (-W / 2, Hn / 2)], 0.0012, mat_=M['kraft'], bevel=0.0004, segs=1)
    stack = slab('Notepad_Stack', [(-W / 2 + 0.001, -Hn / 2 + 0.001), (W / 2 - 0.001, -Hn / 2 + 0.001), (W / 2 - 0.001, Hn / 2 - 0.006), (-W / 2 + 0.001, Hn / 2 - 0.006)],
                 0.0055, at=(0, 0, 0.0012), mat_=M['paper'], bevel=0.0006, segs=2)
    jitter(stack, 0.00025, 0.01, 1.1)

    def page(u, v):
        x, y = lerp(-W / 2 + 0.001, W / 2 - 0.001, u), lerp(-Hn / 2 + 0.001, Hn / 2 - 0.006, v)
        curl = 0.006 * max(0.0, (u - 0.75) / 0.25) ** 2 * max(0.0, (0.3 - v) / 0.3) ** 2
        return (x, y, 0.0068 + curl + 0.0002 * noise.noise(Vector((x * 80, y * 80, 0))))

    pg = surface('Notepad_Page', page, 24, 32, False, mat_=M['paper'])
    tag(pg, canvas='notepad')
    coils = []
    for k in range(17):
        x0 = -0.048 + k * 0.006
        pts = [(x0 + 0.0018 * a / TAU, Hn / 2 - 0.0035 + 0.0042 * math.cos(a), 0.0035 + 0.0042 * math.sin(a)) for a in [TAU * i / 14 for i in range(15)]]
        coils.append(tube(f'Notepad_Coil{k}', pts, 0.00045, M['wire'], res=2, bevel_res=1))
    spiral = join(coils, 'Notepad_Spiral')
    for o in (back, stack, pg, spiral):
        local(root, o)
    return root


def recipe_card():
    root = prop_root('RecipeCard', (5, 2), kind='ui', ui='recipe')
    W, Hn = 0.105, 0.148

    def card(u, v):
        x, y = lerp(-W / 2, W / 2, u), lerp(-Hn / 2, Hn / 2, v)
        return (x, y, 0.0015 * (1 - (2 * u - 1) ** 2) + 0.002 * max(0.0, (0.15 - v) / 0.15) ** 2)

    cd = surface('Recipe_Card', card, 12, 16, False, mat_=M['paper'])
    tag(cd, canvas='recipe')
    mg = lathe2('Recipe_Magnet', [(0.0, 0.0085), (0.006, 0.0081), (0.0095, 0.0066), (0.011, 0.0042), (0.0112, 0.0012), (0.0108, 0.0), (0.0, 0.0)], 40, M['magnet'], smooth=60)
    mg.location = (0, Hn / 2 - 0.016, 0.002)
    for o in (cd, mg):
        local(root, o)
    return root


def pastry_board():
    """Hinoki pastry board: rounded-rect slab, eased edges, a faint wash of use toward the middle."""
    root = prop_root('Board', (6, 1), kind='tool', tool='board', surface='work')
    W, D, H, e, n = 0.34, 0.25, 0.016, 0.0042, 96
    prof = [(e * 0.72, 0.0), (e * 0.22, 0.0011), (0.0, 0.003), (0.0, H - 0.0042), (e * 0.28, H - 0.0011), (e * 0.74, H - 0.0002), (e, H)]
    secs = [(rr_ring(W - 2 * i, D - 2 * i, 0.012 - i, n), z) for i, z in prof]
    bd = loft('Board_Hinoki', secs, M['hinoki'], cap_bottom=True, cap_top=True, smooth=40, uv=0.42)

    def col(p):
        c = Vector(p.center)
        r = math.hypot(c.x / (W * 0.5), c.y / (D * 0.5))
        w = 0.9 + 0.08 * smooth01((r - 0.25) / 0.6) + 0.02 * noise.noise(c * 40)     # a soft wash of use in the middle
        heart = 0.05 * smooth01(noise.noise(Vector((c.y * 22, 0.3, 1.7))) * 2.2)     # faint pink heartwood streaks along the grain
        side = 0.04 if abs(p.normal.z) < 0.5 else 0.0                                # planed edges catch more light
        return [min(1, w + side), min(1, (w + side) * (0.965 - heart * 0.4)), min(1, (w + side) * (0.86 - heart))]
    vcolor(bd, col)
    local(root, bd)
    return root


def skewer():
    """Bamboo skewer (takegushi) for drawing faces: machined shaft, conical point, eased cut end."""
    root = prop_root('Skewer', (7, 1), kind='tool', tool='skewer')
    L, R = 0.15, 0.00125
    prof = [(0.0, 0.0), (R * 0.75, 0.0), (R, 0.0004)] + [(R, L * t) for t in (0.2, 0.5, 0.8)] + \
           [(R, L - 0.024), (R * 0.82, L - 0.017), (R * 0.5, L - 0.009), (R * 0.18, L - 0.0025), (0.0, L)]
    sk = lathe2('Skewer', prof, 14, M['bamboo'], uvf=lambda u, j, p, a: (u, p[1] * 4), smooth=70)

    def fib(p):
        c = Vector(p.center)
        a = math.atan2(c.y, c.x)
        w = 0.9 + 0.08 * noise.noise(Vector((math.cos(a) * 3, math.sin(a) * 3, c.z * 6))) + 0.05 * math.sin(a * 9)
        tip = smooth01((c.z - (L - 0.02)) / 0.02)
        return [w * (1 - 0.1 * tip), w * (0.98 - 0.12 * tip), w * (0.95 - 0.18 * tip)]
    vcolor(sk, fib)
    sk.rotation_euler = (0, math.radians(90), 0)
    sk.location = (-L / 2, 0, R)
    local(root, sk)
    return root


# ------------------------------------------------------------------ build
flour_bag()
pillow_bag('Sugar', (1, 0), 0.14, 0.21, 0.019, M['sugar'], 'sugar', 1000)
butter()
egg_pack()
cocoa_tin()
pouch('ChocoChips', (5, 0), 0.13, 0.16, 0.045, M['choco'], 'chocolate', 80)
pillow_bag('Strawberry', (6, 0), 0.12, 0.075, 0.008, M['straw'], 'strawberry_powder', 30, T0=0.012,
           uvf=lambda u, v: ((u * 2) % 1.0, v), fin=False, ribs=True)
bowl()
whisk()
spatula()
rolling_pin()
bear_cutter()
baking_tray()
plate()
kitchen_scale()
basket()
notepad()
recipe_card()
pastry_board()
skewer()

bpy.ops.wm.save_as_mainfile(filepath=os.path.join(ROOT, 'assets_src', 'props.blend'))
export_glb(OUT)
print('PROPS', len(GALLERY), 'exported', OUT, os.path.getsize(OUT) // 1024, 'KB')
