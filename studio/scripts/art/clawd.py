"""Sculpts the mascot: a plush critter after the user's own plush, with a kimono, an obi and a chef's hat.
Everything is a field turned into a surface, so cloth sits on the body exactly. Writes art/clawd.glb. Needs: pip install bpy scikit-image scipy numpy."""
import bpy, numpy as np, sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); import toque; from sew import shade, smooth
from skimage.measure import marching_cubes
from scipy.ndimage import gaussian_filter
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '../..')); OUT = os.path.join(ROOT, 'art/clawd.glb')
S = 0.0085 if '--draft' in sys.argv else 0.0062
ss = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))
def smin(a, b, k): h = np.clip(.5 + .5 * (b - a) / k, 0, 1); return b * (1 - h) + a * h - k * h * (1 - h)
def rbox(x, y, cx, cy, hx, hy, r): qx, qy = np.abs(x - cx) - hx + r, np.abs(y - cy) - hy + r; return np.minimum(np.maximum(qx, qy), 0) + np.hypot(np.maximum(qx, 0), np.maximum(qy, 0)) - r
def pillow(d2, z, H, R): t = np.minimum(-d2 / R, 1); return (np.sqrt((1 - t) ** 2 + (z / H) ** 2) - 1) * np.minimum(R, H)
def grid(x0, x1, y0, y1, z0, z1, s=S): ax = [np.arange(a, b, s) for a, b in ((x0, x1), (y0, y1), (z0, z1))]; return ax, np.meshgrid(*ax, indexing='ij')
def surf(f, ax, s=S, blur=.8):
    f = gaussian_filter(f.astype(np.float32), blur) if blur else f
    v, t, _, _ = marching_cubes(f, 0, spacing=(s, s, s)); return v + np.array([a[0] for a in ax]), t
LEGS = (-.335, -.115, .115, .335)
def soft(d, s=S): return gaussian_filter(d, .016 / s)
def body2(x, y, o=0): return soft(rbox(x, y, 0, .56, .45, .37, .145)) - o
def field_body(X, Y, Z, o=0):
    x, y = X[:, :, 0], Y[:, :, 0]; up = lambda a: a[:, :, None]
    H = .262 + .030 * np.exp(-((x / .40) ** 2 + ((y - .42) / .30) ** 2)); f = pillow(up(body2(x, y, o)), Z, up(H) + o, .215)
    for s in (-1, 1): f = smin(f, pillow(up(rbox(x, y, s * .535, .565, .165, .150, .105) - o), Z, .165 + o, .125), .055)
    for c in LEGS: f = smin(f, pillow(up(rbox(x, y, c, .165, .092, .165, .080) - o), Z, .150 + o, .090), .035)
    return f
def make(name, v, t, tris, smooth=2, holes=False):
    me = bpy.data.meshes.new(name); me.from_pydata(v.tolist(), [], t.tolist()); me.update(); ob = bpy.data.objects.new(name, me); bpy.context.collection.objects.link(ob); bpy.context.view_layer.objects.active = ob; ob.select_set(True)
    m = ob.modifiers.new('s', 'SMOOTH'); m.factor = .5; m.iterations = smooth; bpy.ops.object.modifier_apply(modifier='s')
    if len(t) > tris: m = ob.modifiers.new('d', 'DECIMATE'); m.ratio = tris / len(t); bpy.ops.object.modifier_apply(modifier='d')
    for p in ob.data.polygons: p.use_smooth = True
    ob.select_set(False); print(name, len(ob.data.vertices), len(ob.data.polygons)); return ob
def rig(ob, arms=True, legs=True, only=None):
    """How far each point follows an arm (x) or a leg (y); which one is told by its place."""
    me = ob.data; n = len(me.vertices); p = np.zeros(n * 3, np.float32); me.vertices.foreach_get('co', p); p = p.reshape(-1, 3); ax = np.abs(p[:, 0])
    a = ss(.41, .56, ax) * ss(.20, .34, p[:, 1]) if arms else np.zeros(n); a = np.full(n, only) if only is not None else a
    l = ss(.25, .10, p[:, 1]) * (1 - a) if legs else np.zeros(n)
    for k, d in (('_ARM', a), ('_LEG', l)): at = me.attributes.new(k, 'FLOAT', 'POINT'); at.data.foreach_set('value', d.astype(np.float32))
bpy.ops.wm.read_factory_settings(use_empty=True)
# ---- the critter
ax, (X, Y, Z) = grid(-.76, .76, -.05, 1.0, -.36, .36); F = field_body(X, Y, Z); body = make('body', *surf(F, ax), 15000); rig(body)
def covered(ob):
    """Where the clothes lie on him: the pile is pressed flat there."""
    me = ob.data; n = len(me.vertices); p = np.zeros(n * 3, np.float32); me.vertices.foreach_get('co', p); x, y, z = p.reshape(-1, 3).T; ax = np.abs(x)
    nk = .468 + .5217 * ax - .046; top = np.where(z > .02, nk, .748); c = ss(.0, .03, top - y) * ss(.128, .150, y) * (ax < .47); c = np.maximum(c, ss(.445, .47, ax) * ss(.612, .592, ax) * ss(.20, .24, y)); at = me.attributes.new('_COV', 'FLOAT', 'POINT'); at.data.foreach_set('value', c.astype(np.float32))
covered(body)
# ---- the kimono: a robe that wraps left over right, sleeves with pouches, two collars, an obi with its cord and a bow
x, y = X[:, :, 0], Y[:, :, 0]; up = lambda a: a[:, :, None]
def robe(o):
    fl = .030 * ss(.42, .09, y); H = .284 + .034 * ss(.45, .09, y); rip = .0085 * np.sin(x * 30 + 1.1) * ss(.30, .09, y) + .0060 * np.sin(x * 50 + 1.7 * np.sin(x * 7 + .5)) * (np.exp(-((y - .412) / .042) ** 2) + np.exp(-((y - .232) / .040) ** 2)) + .0030 * np.sin(x * 17 + y * 21 + 2 * np.sin(y * 9)); return pillow(up(soft(rbox(x, y, 0, .43, .458 + 0 * y, .345, .11) - fl) - o), Z, up(H + rip) + o, .20)
def sleeve(o):
    a = np.abs(x); d = rbox(a, y, .525, .485, .115, .285, .055); H = .088 + .112 * ss(.33, .47, y) + .0075 * np.sin(y * 40 + a * 26 + 1.4 * np.sin(a * 30)) * ss(.22, .40, y) + .0050 * np.sin(a * 52 + 1) * ss(.36, .22, y); return pillow(up(soft(d) - o), Z, up(H) + o, .10)
RL, RT = .5217, .468; right = lambda X: RT + RL * X; left = lambda X: RT - RL * X       # the two edges of the neck, crossing in front like a letter y
front = ss(-.10, .10, Z); neck = np.maximum(right(X), left(X)); neck = np.where(X < 0, left(X), right(X)); cut = .775 * (1 - front) + neck * front
edge = np.where(Y > .36, (Y - RT) / RL, -.207 + (.36 - Y) * .12); lap = .010 * ss(-.004, .004, X - edge) * ss(-.02, .06, Z)
hem = .150 + .010 * np.sin(X * 9 + .6)
sl_out, sl_in = sleeve(.016), sleeve(-.004); op = np.abs(X) - .630
def shell(out, inn, *cuts): f = np.maximum(out, -inn); [f := np.maximum(f, c) for c in cuts]; return f
rb = robe(.012) - lap; f = shell(rb, robe(-.014), Y - cut, hem - Y); g = shell(sl_out, sl_in, op, .452 - np.abs(X), Y - .752)
sl = make('sleeves', *surf(g, ax, blur=.6), 5200); rig(sl, legs=False); ro = make('robe', *surf(f, ax, blur=.6), 9000); rig(ro, legs=True); at = ro.data.attributes['_ARM']; at.data.foreach_set('value', np.zeros(len(ro.data.vertices), np.float32))
lg = ro.data.attributes['_LEG']; q = np.zeros(len(ro.data.vertices), np.float32); lg.data.foreach_get('value', q); lg.data.foreach_set('value', q * .45)
rn, ln = (right(X) - Y) / np.hypot(1, RL), (left(X) - Y) / np.hypot(1, RL)      # how far below each edge
def strip(wd, o, above=0):
    r = np.maximum(-rn - above, rn - wd); r = np.maximum(r, -.24 - X); l = np.maximum(-ln - above, ln - wd); l = np.maximum(np.maximum(l, X), right(X) - Y); fr = np.minimum(np.where(X > -.24, r, 9), l)
    bk = np.maximum(.775 - wd - Y, Y - .775 - above); side = np.where(Z > .03, fr, bk); return np.maximum(np.maximum(robe(o), -robe(-.012)), side)
co = make('collar', *surf(strip(.060, .030), ax, blur=.7), 3600); rig(co, False, False); ci = make('collar_in', *surf(strip(.006, .017, .020), ax, blur=.6), 2600); rig(ci, False, False)
ob = make('obi', *surf(shell(robe(.034), robe(-.01), Y - .400, .245 - Y), ax, blur=.8), 3200); rig(ob, False, False)
cd = make('cord', *surf(shell(robe(.046), robe(.0), np.abs(Y - .322) - .0125), ax, blur=.9), 2200); rig(cd, False, False)
ax2, (A, B, C) = grid(-.34, .34, .08, .60, -.52, -.24)                                       # the bow behind
def ell(cx, cy, cz, rx, ry, rz): return (np.sqrt(((A - cx) / rx) ** 2 + ((B - cy) / ry) ** 2 + ((C - cz) / rz) ** 2) - 1) * min(rx, ry, rz)
def rot(px, py, an): c, s = np.cos(an), np.sin(an); return (A - px) * c + (B - py) * s, -(A - px) * s + (B - py) * c
def slab(px, py, an, hx, hy, cz, hz, r): u, v = rot(px, py, an); q = [np.abs(u) - hx + r, np.abs(v) - hy + r, np.abs(C - cz) - hz + r]; return np.minimum(np.maximum(np.maximum(q[0], q[1]), q[2]), 0) + np.sqrt(sum(np.maximum(k, 0) ** 2 for k in q)) - r
b = smin(slab(-.135, .355, -.18, .125, .070, -.385, .050, .045), slab(.135, .355, .18, .125, .070, -.385, .050, .045), .02); b = np.minimum(b, np.minimum(slab(-.060, .215, .14, .050, .120, -.352, .018, .016), slab(.060, .215, -.14, .050, .120, -.352, .018, .016))); b = np.minimum(b, slab(0, .345, 0, .046, .066, -.415, .045, .030))
bo = make('bow', *surf(b, ax2), 3200); rig(bo, False, False)
# ---- how much light reaches each fold, and the hat
shade([o for o in bpy.data.objects if o.type == 'MESH'], rays=28 if '--draft' in sys.argv else 72, far=.26)
hat = toque.build('--draft' in sys.argv)
for o in bpy.data.objects: o.select_set(True)
bpy.ops.export_scene.gltf(filepath=OUT, export_format='GLB', export_attributes=True, export_yup=False, export_materials='NONE', export_animations=False, export_texcoords=True); print(os.path.getsize(OUT))
if '--look' in sys.argv:
    import math; sc = bpy.context.scene; sc.render.engine = 'CYCLES'; sc.cycles.samples = 24; sc.cycles.use_denoising = True; sc.render.resolution_x = 760; sc.render.resolution_y = 860; W = bpy.data.worlds.new('w'); sc.world = W; W.use_nodes = True; W.node_tree.nodes['Background'].inputs[0].default_value = (.9, .85, .8, 1); W.node_tree.nodes['Background'].inputs[1].default_value = .7
    for n, c in dict(body=(.80, .13, .035), robe=(.035, .06, .17), sleeves=(.035, .06, .17), collar=(.02, .03, .09), collar_in=(.9, .88, .82), obi=(.85, .45, .10), cord=(.7, .08, .05), bow=(.85, .45, .10), toque_band=(.92, .9, .86), toque_puff=(.95, .93, .9), toque_thread=(.8, .7, .6), toque_mark=(.7, .12, .04)).items():
        m = bpy.data.materials.new(n); m.use_nodes = True; p = m.node_tree.nodes['Principled BSDF']; p.inputs['Base Color'].default_value = (*c, 1); p.inputs['Roughness'].default_value = .85; o = bpy.data.objects[n]; o.data.materials.append(m); o.rotation_euler = (0, 0, 0)
        if 'toque' in n: o.location = (0, .885, 0)
    L = bpy.data.lights.new('k', 'AREA'); L.energy = 90; L.size = 1.5; lo = bpy.data.objects.new('k', L); lo.location = (1.6, 2.2, 2.2); lo.rotation_euler = (math.radians(-42), math.radians(33), 0); bpy.context.collection.objects.link(lo)
    cam = bpy.data.cameras.new('c'); cam.lens = 70; co = bpy.data.objects.new('c', cam); bpy.context.collection.objects.link(co); sc.camera = co
    from mathutils import Vector
    for i, (px, pz) in enumerate(((.0, 3.9), (2.2, 3.2), (-1.6, -3.5))): co.location = (px, 1.05, pz); f = (Vector((0, .60, 0)) - co.location).normalized(); r = f.cross(Vector((0, 1, 0))).normalized(); u = r.cross(f); from mathutils import Matrix as Mx; co.matrix_world = Mx(((r.x, u.x, -f.x, co.location.x), (r.y, u.y, -f.y, co.location.y), (r.z, u.z, -f.z, co.location.z), (0, 0, 0, 1))); sc.render.filepath = f'{sys.argv[-1]}_{i}.png'; bpy.ops.render.render(write_still=True)
