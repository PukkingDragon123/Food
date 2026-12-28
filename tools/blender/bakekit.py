"""Small words for Blender: shader nodes by name (N), and what people wear."""
import bpy, math, numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree
class N:
    def __init__(s, m): s.t = m.node_tree; s.n = s.t.nodes; s.l = s.t.links
    def add(s, k, **a):
        x = s.n.new('ShaderNode' + k); ins = a.pop('i', {}); [setattr(x, q, v) for q, v in a.items()]
        for q, v in ins.items(): s.link(v, x.inputs[q])
        return x
    def link(s, v, sock): s.l.new(v, sock) if hasattr(v, 'links') else setattr(sock, 'default_value', v)
    def noise(s, scale, det=6, rough=.6, dist=0): return s.add('TexNoise', i={'Vector': s.co, 'Scale': scale, 'Detail': det, 'Roughness': rough, 'Distortion': dist}).outputs[0]
    def ramp(s, v, a, b): return s.add('MapRange', interpolation_type='SMOOTHSTEP', i={0: v, 1: a, 2: b, 3: 0., 4: 1.}).outputs[0]
    def mul(s, a, b): return s.add('Math', operation='MULTIPLY', i={0: a, 1: b}).outputs[0]
    def big(s, a, b): return s.add('Math', operation='MAXIMUM', i={0: a, 1: b}).outputs[0]
    def mix(s, f, a, b): c = lambda v: (*v, 1.) if isinstance(v, tuple) and len(v) == 3 else v; return s.add('MixRGB', i={0: f, 1: c(a), 2: c(b)}).outputs[0]
    def f(s, k, a, b): return s.add('Mix', i={0: k, 2: a, 3: b}).outputs[0]
    def img(s, file, scale=None, data=True):
        im = bpy.data.images.load(file, check_existing=True); im.colorspace_settings.name = 'Non-Color' if data else 'sRGB'
        return s.add('TexImage', image=im, projection='BOX', projection_blend=.3, i={'Vector': s.add('Mapping', i={0: s.co, 3: (scale,) * 3}).outputs[0]}).outputs[0]

f32 = np.float32
S_ = lambda x, a, b: (lambda t: t * t * (3 - 2 * t))(np.clip((np.asarray(x, float) - a) / (b - a), 0, 1))
def co(o): a = np.empty(len(o.data.vertices) * 3, f32); o.data.vertices.foreach_get('co', a); return a.reshape(-1, 3)
def tris(o): o.data.calc_loop_triangles(); a = np.empty(len(o.data.loop_triangles) * 3, np.int32); o.data.loop_triangles.foreach_get('vertices', a); return a.reshape(-1, 3)
def tree(*L):
    V, F, k = [], [], 0
    for o in L: v = co(o); V += [Vector(p) for p in v]; F += [tuple(int(x) + k for x in t) for t in tris(o)]; k += len(v)
    return BVHTree.FromPolygons(V, F)
def make(name, v, f, smooth=True, uv=None):
    me = bpy.data.meshes.new(name); me.from_pydata([tuple(map(float, p)) for p in v], [], [tuple(map(int, q)) for q in f]); me.update(); o = bpy.data.objects.new(name, me); bpy.context.scene.collection.objects.link(o); me.polygons.foreach_set('use_smooth', [smooth] * len(me.polygons)); return o
def grid(name, P, closed=False, uv=None):                                       # P: rows x columns x 3
    n, m = P.shape[:2]; f = [(i * m + j, i * m + (j + 1) % m, (i + 1) * m + (j + 1) % m, (i + 1) * m + j) for i in range(n - 1) for j in range(m if closed else m - 1)]; return make(name, P.reshape(-1, 3), f)
def mod(o, kind, **a):
    m = o.modifiers.new(kind, kind); [setattr(m, k, v) for k, v in a.items()]; bpy.context.view_layer.objects.active = o; o.select_set(True); bpy.ops.object.modifier_apply(modifier=m.name); return o
def tube(name, path, r, sides=10, flat=1., cap=True):                            # a round thing along a line; r a number or one per point
    p = np.asarray(path, float); n = len(p); r = np.broadcast_to(r, n); t = np.gradient(p, axis=0); t /= np.linalg.norm(t, axis=1, keepdims=True); u = np.cross(t[0], [.31, .2, .93]); u /= np.linalg.norm(u); R = []
    for i in range(n):
        u = u - t[i] * (u @ t[i]); u /= np.linalg.norm(u); w = np.cross(t[i], u); a = np.arange(sides) / sides * 2 * math.pi; R.append(p[i] + r[i] * (np.cos(a)[:, None] * u + flat * np.sin(a)[:, None] * w))
    if cap: R = [np.repeat(p[:1], sides, 0)] + R + [np.repeat(p[-1:], sides, 0)]
    return grid(name, np.array(R), True)
def lathe(name, prof, seg=64, sx=1., sy=1.): p = np.asarray(prof, float); a = np.arange(seg) / seg * 2 * math.pi; return grid(name, np.stack([p[:, :1] * np.cos(a) * sx, p[:, :1] * np.sin(a) * sy, np.repeat(p[:, 1:2], seg, 1)], -1), True)
def join(name, L):
    for o in bpy.context.scene.objects: o.select_set(o in L)
    bpy.context.view_layer.objects.active = L[0]
    if len(L) > 1: bpy.ops.object.join()
    o = L[0]; o.name = name; return o
def lump(p, s=1., seed=0):                                                      # soft noise, a sum of sines with no rhythm
    p = np.asarray(p, float) * s; r = np.random.default_rng(int(seed * 10)); o = 0.
    for k in range(6): d = r.normal(size=p.shape[-1]); d *= (1.7 ** k) / np.linalg.norm(d); o = o + np.sin(p @ d * 2 * math.pi + r.random() * 6.28 + 1.3 * np.sin(p @ r.normal(size=p.shape[-1]) * 2)) / 1.6 ** k
    return o / 2.2
