"""The things on the table the night you sign -> public/assets/models/contract.glb   (metres, z up, each at the origin)
  Prop_Contract  Contract_Sheet (uv 0..1, drawn on in the game), Contract_Back
  Prop_Pen       ball point at the origin, standing up +z: Pen_Body, Pen_Nib (slides), Pen_Plunger (slides)
  Prop_Wallet    lies closed, spine along x=0: Wallet_Under, Wallet_Lid (turns about the spine), Wallet_Card (uv 0..1)
  Prop_Moth      Moth_Body, Moth_WingL, Moth_WingR (hinged at the body)
  Prop_Candle    brass holder with a half-burnt candle; tag `flame` = height of the wick
run: blender -b --factory-startup --python tools/blender/build_contract.py [-- look out.png]
"""
import bpy, bmesh, math, os, sys, random
from mathutils import Vector, Matrix, noise
sys.path.insert(0, os.path.dirname(__file__))
from blib import ROOT, reset, lathe, tube, mat, export_glb, box_uv, import_ph, link, empty, set_smooth, mesh_obj, tag
reset(); random.seed(3); export = []; PI = math.pi
LEATHER = mat('WalletLeather', tex='brown_leather', normal=1.0, tint=(0.95, 0.72, 0.55)); LINING = mat('WalletLining', tex='rough_linen', normal=0.8, tint=(0.62, 0.50, 0.38)); THREAD = mat('Thread', (0.80, 0.68, 0.48), 0.85); SNAP = mat('Brass', (0.70, 0.52, 0.26), 0.34, 1.0); PAPER = mat('PaperBack', (0.84, 0.76, 0.62), 0.95)
LACQ = mat('PenLacquer', (0.30, 0.020, 0.018), 0.30, coat=0.5, coat_rough=0.18); STEEL = mat('PenSteel', (0.62, 0.60, 0.57), 0.26, 1.0); RUBBER = mat('PenGrip', (0.028, 0.026, 0.026), 0.72); BALL = mat('PenTip', (0.55, 0.42, 0.22), 0.3, 1.0)
WAX = mat('CandleWax', (0.90, 0.80, 0.60), 0.55); WICK = mat('Wick', (0.03, 0.02, 0.015), 0.95)
def root(name, **k): r = empty('Prop_' + name); tag(r, **k); export.append(r); return r
def own(r, *obs):
    for o in obs: o.parent = r; export.append(o)
    return obs[0]
def join(name, *obs):
    bpy.ops.object.select_all(action='DESELECT')
    for o in obs: o.select_set(True)
    bpy.context.view_layer.objects.active = obs[0]; bpy.ops.object.convert(target='MESH'); bpy.ops.object.join(); o = bpy.context.view_layer.objects.active; o.name = name; o.data.name = name; return o

# ---- the contract: one heavy sheet that has been rolled up in a drawer for years
def sheet(name, w, h, nx, ny, material, dz=0.0, flip=False, curl=1.0):
    bm = bmesh.new(); uv = bm.loops.layers.uv.new('UVMap'); G = []
    for j in range(ny + 1):
        for i in range(nx + 1):
            u, v = i / nx, j / ny; x, y = (u - 0.5) * w, (v - 0.5) * h
            if i in (0, nx): x += 0.00035 * noise.noise(Vector((0.3, y * 260, i))) + 0.0002 * noise.noise(Vector((0.3, y * 900, i)))
            if j in (0, ny): y += 0.00035 * noise.noise(Vector((x * 260, 0.7, j))) + 0.0002 * noise.noise(Vector((x * 900, 0.7, j)))
            z = 0.0007 + 0.0006 * noise.noise(Vector((x * 14, y * 11, 2.0))) + 0.0002 * noise.noise(Vector((x * 60, y * 50, 5.0)))
            for cx, cy, a in ((1, 1, 0.0125), (-1, 1, 0.0035), (1, -1, 0.0030), (-1, -1, 0.0075)):
                d = max(0, ((x * cx) / w + (y * cy) / h) * 1.0 - 0.72) / 0.28; z += curl * a * d ** 1.8
            z += 0.0011 * curl * (abs(v - 0.5) * 2) ** 3; z += 0.00045 * math.exp(-((v - 0.5) * h / 0.0022) ** 2)      # the fold across the middle
            G.append(bm.verts.new((x, y, z + dz)))
    for j in range(ny):
        for i in range(nx):
            q = [G[j * (nx + 1) + i], G[j * (nx + 1) + i + 1], G[(j + 1) * (nx + 1) + i + 1], G[(j + 1) * (nx + 1) + i]]; c = [(i, j), (i + 1, j), (i + 1, j + 1), (i, j + 1)]
            if flip: q.reverse(); c.reverse()
            f = bm.faces.new(q)
            for l, (a, b) in zip(f.loops, c): l[uv].uv = (a / nx, b / ny)
    o = mesh_obj(name, bm); o.data.materials.append(material); set_smooth(o, 180); return o
r = root('Contract', w=0.21, h=0.297); own(r, sheet('Contract_Sheet', 0.210, 0.297, 48, 68, mat('ContractPaper', (0.86, 0.79, 0.66), 0.95))); own(r, sheet('Contract_Back', 0.210, 0.297, 24, 34, PAPER, dz=-0.0004, flip=True))

# ---- the pen: a click pen from some hotel
r = root('Pen', length=0.1415, travel=0.0042)
grip = [(0.0046 + 0.0004 * t - (0.00035 if k % 2 else 0), 0.0200 + 0.032 * t) for k, t in enumerate([i / 26 for i in range(27)])]
body = join('Pen_Body', lathe('a', [(0.0012, 0.0040), (0.0018, 0.0046), (0.0030, 0.0110), (0.0043, 0.0185), (0.0046, 0.0200), (0.0043, 0.0202)], (0, 0, 0), STEEL, 40), lathe('b', grip, (0, 0, 0), RUBBER, 40, smooth=70),
    lathe('c', [(0.0048, 0.0520), (0.0055, 0.0522), (0.0056, 0.0530), (0.0055, 0.0540), (0.0050, 0.0542)], (0, 0, 0), SNAP, 40), lathe('d', [(0.0051, 0.0541), (0.0054, 0.0600), (0.0055, 0.0800), (0.0054, 0.1115)], (0, 0, 0), LACQ, 40),
    lathe('e', [(0.0052, 0.1114), (0.0057, 0.1117), (0.0057, 0.1133), (0.0052, 0.1136)], (0, 0, 0), SNAP, 40), lathe('f', [(0.0053, 0.1135), (0.0053, 0.1200), (0.0050, 0.1265), (0.0043, 0.1298), (0.0028, 0.1304)], (0, 0, 0), LACQ, 40),
    tube('g', [(0.0046, 0, 0.1262), (0.0074, 0, 0.1268), (0.0080, 0, 0.1240), (0.0080, 0, 0.1120), (0.0078, 0, 0.0930), (0.0066, 0, 0.0886), (0.0060, 0, 0.0872)], 0.0009, STEEL, res=8), lathe('h', [(0.0, 0.0), (0.0008, 0.0003), (0.0011, 0.0011), (0.0008, 0.0019), (0.0, 0.0022)], (0.0062, 0, 0.0862), STEEL, 16))
own(r, body); own(r, join('Pen_Nib', lathe('n', [(0.0, 0.0), (0.00032, 0.00012), (0.00042, 0.0006), (0.00095, 0.0024), (0.0011, 0.0060), (0.0011, 0.0110)], (0, 0, 0), BALL, 20)))
own(r, join('Pen_Plunger', lathe('p', [(0.0023, 0.1290), (0.0023, 0.1385), (0.0020, 0.1406), (0.0012, 0.1414), (0.0, 0.1416)], (0, 0, 0), STEEL, 28)))

# ---- the wallet: two fat leaves, whipped round the edge, the corners gone round with years in a back pocket
W, H = 0.056, 0.094                                # one leaf: from the spine out, and along the spine
def rrect(w, h, rad, n=9):
    P = []
    for cx, cy, a0 in ((w - rad, h / 2 - rad, 0), (0.0, h / 2, 90), (0.0, -h / 2, 180), (w - rad, -h / 2 + rad, 270)):
        if cx == 0.0: P.append((0.0, cy)); continue
        P += [(cx + rad * math.cos(math.radians(a0 + 90 * i / n)), cy + rad * math.sin(math.radians(a0 + 90 * i / n))) for i in range(n + 1)]
    return P
def pad(name, outline, z0, t, material, puff=0.0, inset=0.0012, scale=0.13):
    """a slab with soft rolled edges, a little fuller in the middle"""
    bm = bmesh.new(); L = []; c = Vector((W / 2, 0)); rings = [(0.0, 0.0), (inset * 0.6, -0.0), (0, 0)]
    prof = [(inset * 1.6, 0.0), (inset * 0.5, t * 0.10), (0.0, t * 0.34), (0.0, t * 0.66), (inset * 0.5, t * 0.90), (inset * 1.6, t)]
    def at(p, off): d = Vector(p) - c; k = max(0.0, 1 - off / max(1e-6, d.length)); return c + d * k
    for off, z in prof: L.append([bm.verts.new((*at(p, off), z0 + z)) for p in outline])
    for f in (0.72, 0.42, 0.16): L.append([bm.verts.new((*(c + (Vector(p) - c) * f), z0 + t + puff * (1 - f * f))) for p in outline])
    n = len(outline)
    for a, b in zip(L, L[1:]):
        for i in range(n): bm.faces.new((a[i], a[(i + 1) % n], b[(i + 1) % n], b[i]))
    bm.faces.new(L[-1]); bm.faces.new(list(reversed(L[0]))); bm.normal_update(); o = mesh_obj(name, bm); o.data.materials.append(material); set_smooth(o, 60); box_uv(o, scale); return o
def stitches(outline, off, z, up=1, step=0.0036):
    c = Vector((W / 2, 0)); P = [c + (Vector(p) - c) * (1 - off / (Vector(p) - c).length) for p in outline]; out = []; carry = 0.0
    for a, b in zip(P, P[1:]):
        if a.x < 0.004 and b.x < 0.004: continue
        d = (b - a); L = d.length; s = carry
        while s < L: out.append((a + d * (s / L), math.atan2(d.y, d.x))); s += step
        carry = s - L
    obs = []
    for p, ang in out:
        bpy.ops.mesh.primitive_uv_sphere_add(segments=8, ring_count=6, radius=1, location=(p.x, p.y, z)); o = bpy.context.object; o.scale = (0.00125, 0.00034, 0.00034); o.rotation_euler = (0, 0, ang + 0.16); bpy.ops.object.transform_apply(location=False, rotation=True, scale=True); o.data.materials.append(THREAD); obs.append(o)
    return obs
out = rrect(W, H, 0.009)
def leaf(name, card):
    """inside up, lying on the table"""
    T = 0.0052; obs = [pad(name + 'o', out, 0.0, T, LEATHER, puff=0.0006)] + stitches(out, 0.0032, 0.00005) + stitches(out, 0.0032, T + 0.00005)
    inner = [(max(0.0045, p[0] - 0.0055) if p[0] > W / 2 else 0.0045, p[1] * 0.90) for p in out]
    for k in range(3 if card else 1):                      # slots, one behind the other; or one long pocket
        w = (0.0405 - 0.0072 * k) if card else 0.036; o = [(W - 0.0045 - w if p[0] < W / 2 else p[0] - 0.0045, p[1] * 0.915) for p in rrect(W, H, 0.007)]; obs.append(pad(f'{name}s{k}', o, T - 0.0002 + 0.0009 * k, 0.0013, LEATHER, inset=0.0005, scale=0.10))
    obs.append(pad(name + 'l', inner, T - 0.0010, 0.0014, LINING, inset=0.0004, scale=0.05)); return join(name, *obs)
r = root('Wallet', w=W, h=H); under = leaf('Wallet_Under', True); lid = leaf('Wallet_Lid', False)
# as built the wallet lies open: the lid is the other leaf's mirror image, on the far side of the spine; the game folds it over
sn = lathe('Snap', [(0.0, 0.0016), (0.0026, 0.0015), (0.0040, 0.0009), (0.0046, 0.0)], (0, 0, 0), SNAP, 28); sn.rotation_euler = (PI, 0, 0); sn.location = (W - 0.010, 0, 0.0002); lid = join('Wallet_Lid', lid, sn); lid.data.transform(Matrix.Diagonal((-1, 1, 1, 1))); lid.data.flip_normals(); own(r, under); own(r, lid)
card = sheet('Wallet_Card', 0.050, 0.080, 4, 6, mat('CardPaper', (0.9, 0.85, 0.75), 0.8), curl=0.0); card.location = (0.0275, 0.0015, 0.0086); card.rotation_euler = (0, 0, 0.05); own(r, card)

# ---- the lodger
r = root('Moth'); bm = bmesh.new(); bmesh.ops.create_uvsphere(bm, u_segments=20, v_segments=16, radius=1.0)
for v in bm.verts: p = v.co; k = 1 + 0.22 * noise.noise(p * 4.0) + 0.10 * noise.noise(p * 11.0); fat = 0.0024 + 0.0007 * math.cos(p.y * 2.2 - 0.6); v.co = Vector((p.x * fat * k, p.y * 0.0072 * (1 + 0.05 * k), p.z * fat * k))
b = mesh_obj('Moth_Body', bm); b.data.materials.append(mat('MothFur', (0.62, 0.50, 0.34), 1.0)); set_smooth(b, 180)
eye = mat('MothEye', (0.02, 0.012, 0.01), 0.35); bits = [b]
for s in (-1, 1):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=12, ring_count=8, radius=0.00085, location=(s * 0.0013, 0.0066, 0.0009)); e = bpy.context.object; e.data.materials.append(eye); bits.append(e)
    bits.append(tube('ant', [(s * 0.0006, 0.0070, 0.0014), (s * 0.0024, 0.0098, 0.0030), (s * 0.0046, 0.0122, 0.0034)], 0.00022, mat('MothFur2', (0.45, 0.34, 0.22), 1.0)))
own(r, join('Moth_Body', *bits)); wm = mat('MothWing', (1, 1, 1), 0.95)
def wing(name, s):
    bm = bmesh.new(); col = bm.loops.layers.color.new('Color'); N, M = 26, 14; G = []
    for i in range(N + 1):
        a = math.radians(-62 + 128 * i / N); q = i / N; R = (0.0135 + 0.0045 * math.sin(q * PI) ** 0.7) * (1.0 + 0.16 * math.sin(q * PI * 2 + 2.6)) - 0.0028 * math.exp(-((q - 0.44) / 0.06) ** 2)
        for j in range(M + 1): t = j / M; rr = R * t + 0.0006; G.append((bm.verts.new((s * (0.0012 + rr * math.cos(a)), rr * math.sin(a) * 0.98 + 0.0008, 0.0010 + 0.0016 * math.sin(t * PI) + 0.0004 * noise.noise(Vector((q * 9, t * 5, s))))), q, t))
    def shade(q, t):
        base = Vector((0.60, 0.46, 0.30)).lerp(Vector((0.80, 0.68, 0.50)), t); band = math.exp(-((t - 0.80 - 0.02 * math.sin(q * 40)) / 0.035) ** 2) + 0.7 * math.exp(-((t - 0.45 - 0.03 * math.sin(q * 26)) / 0.03) ** 2); c = base.lerp(Vector((0.26, 0.16, 0.09)), min(1, band * 0.8)); d = math.hypot((q - 0.70) * 1.7, (t - 0.62) * 1.0); c = c.lerp(Vector((0.90, 0.80, 0.62)), max(0, 1 - d / 0.10)) if d < 0.10 else c; return c.lerp(Vector((0.10, 0.06, 0.04)), 1.0 if d < 0.05 else 0)
    for i in range(N):
        for j in range(M):
            f = [G[i * (M + 1) + j], G[(i + 1) * (M + 1) + j], G[(i + 1) * (M + 1) + j + 1], G[i * (M + 1) + j + 1]]; f = f if s < 0 else f[::-1]; h = bm.faces.new([v for v, _, _ in f])
            for l, (_, q, t) in zip(h.loops, f): l[col] = (*shade(q, t), 1)
    o = mesh_obj(name, bm); o.data.materials.append(wm); set_smooth(o, 180); return o
nt = wm.node_tree; vc = nt.nodes.new('ShaderNodeVertexColor'); vc.layer_name = 'Color'; nt.links.new(vc.outputs[0], nt.nodes['Principled BSDF'].inputs['Base Color'])
own(r, wing('Moth_WingL', -1)); own(r, wing('Moth_WingR', 1))

# ---- a candle, half gone
before = set(bpy.data.objects); ph = import_ph('brass_candleholders', (0, 0, 0)); bpy.context.view_layer.update(); parts = [o for o in bpy.data.objects if o not in before and o.type == 'MESH']
k = 0.60; keep = next(o for o in parts if o.name.startswith('brass_candleholder_01')); M = Matrix.Scale(k, 4) @ Matrix.Translation((0.400, 0, 0)) @ keep.matrix_world; me = keep.data.copy(); me.transform(M); top = 0
bm = bmesh.new(); bm.from_mesh(me); fl = [i for i, m in enumerate(me.materials) if 'flame' in m.name]; bmesh.ops.delete(bm, geom=[f for f in bm.faces if f.material_index in fl], context='FACES'); lone = [v for v in bm.verts if not v.link_faces]; bmesh.ops.delete(bm, geom=lone, context='VERTS'); top = max(v.co.z for v in bm.verts); bm.to_mesh(me); bm.free()
for m in list(bpy.data.objects):
    if m not in before: bpy.data.objects.remove(m)
candle = bpy.data.objects.new('Candle_Mesh', me); link(candle); set_smooth(candle, 50); r = root('Candle', flame=round(top, 4)); own(r, candle); print('candle top', top)
# ---- cotton candy on a rolled paper stick: drawn by the same sugar shader as your hair, so it is built in that shader's units (1 = 11 cm)
r = root('Floss'); bm = bmesh.new(); bmesh.ops.create_icosphere(bm, subdivisions=6, radius=1.0); col = bm.loops.layers.color.new('Color')
def fl(p):
    a = math.atan2(p.y, p.x); y = p.z; wind = 0.055 * math.sin(a * 1.0 + y * 15.0) + 0.030 * math.sin(a * 2 - y * 23.0 + 1.0); lump = 0.13 * noise.noise(p * 1.9 + Vector((3, 1, 7))) + 0.05 * noise.noise(p * 5.2); w = 1 - 0.30 * max(0, -y) ** 1.5 + 0.05 * y; return Vector((p.x * w, p.y * w, p.z * (1.12 if y > 0 else 0.98))) * (0.80 + wind + lump) + Vector((0, 0, 0.95)), wind + lump
A = {}
for v in bm.verts: v.co, k = fl(v.co.copy()); A[v.index] = max(0.30, min(1.0, 0.72 + k * 2.6 + 0.16 * (v.co.z - 0.95)))
bm.verts.index_update()
for f in bm.faces:
    for l in f.loops: c = A[l.vert.index]; l[col] = (c, c, c, 1)
o = mesh_obj('Floss_Sugar', bm); o.data.materials.append(mat('Sugar', (1, 1, 1), 1.0)); set_smooth(o, 180); own(r, o); print('floss', len(o.data.polygons))
bm = bmesh.new(); uv = bm.loops.layers.uv.new('UVMap'); S = []; N = 40                       # paper rolled up on the slant: the seam winds round it
for j in range(25):
    t = j / 24; z = -1.35 + t * 2.0; ring = []
    for i in range(N + 1): a = i / N * 2 * PI; u = (a / (2 * PI) + t * 2.6) % 1.0; ring.append(bm.verts.new(((0.052 + 0.030 * t + 0.010 * u) * math.cos(a), (0.052 + 0.030 * t + 0.010 * u) * math.sin(a), z)))
    S.append(ring)
for j in range(24):
    for i in range(N): bm.faces.new((S[j][i], S[j][i + 1], S[j + 1][i + 1], S[j + 1][i]))
bm.faces.new(list(reversed(S[0][:-1]))); o = mesh_obj('Floss_Stick', bm); o.data.materials.append(PAPER); set_smooth(o, 40); own(r, o)
out = os.path.join(ROOT, 'public/assets/models/contract.glb'); export_glb(out, export); print('wrote', os.path.getsize(out) // 1024, 'KB')
