"""The mascot's body as a field, and the tools that turn fields into cloth on it. Shared by clawd.py (him and his kimono) and suits.py (everything else he can wear)."""
import bpy, numpy as np, sys
from skimage.measure import marching_cubes
from scipy.ndimage import gaussian_filter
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
