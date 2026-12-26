"""The game's icons are photographs of real things: an eraser takes a move back, a pencil draws it again, a rubber stamp
makes a second one, a box puts things away. Licensed models (see public/assets/CREDITS_sketchfab.tsv), one light, one table.
    blender -b --factory-startup --python tools/blender/build_objects.py -- [name ...]   ->  assets_src/ui/out/<name>.png
"""
import bpy, os, sys, math
import numpy as np
from mathutils import Vector, Euler, Matrix
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); want = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []; sys.argv = sys.argv[:1]
import build_ui as U
sc = U.sc; SRC = os.path.join(U.ROOT, 'assets_src', 'models', 'objects'); PX = 300

def bring(name):
    before = set(bpy.data.objects); bpy.ops.import_scene.gltf(filepath=os.path.join(SRC, name, 'scene.gltf')); new = [o for o in bpy.data.objects if o not in before]; bpy.context.view_layer.update(); out = []
    for o in new:
        if o.type == 'MESH': m = o.matrix_world.copy(); o.parent = None; o.data = o.data.copy(); o.data.transform(m); o.matrix_world = Matrix(); out.append(o)
    for o in new:
        if o.type != 'MESH': bpy.data.objects.remove(o)
    return out
def points(o): a = np.empty(len(o.data.vertices) * 3, np.float32); o.data.vertices.foreach_get('co', a); return a.reshape(-1, 3)
def keep(o, mask):
    """keep only the faces all of whose corners are in the mask"""
    import bmesh
    b = bmesh.new(); b.from_mesh(o.data); b.verts.ensure_lookup_table(); bmesh.ops.delete(b, geom=[v for v in b.verts if not mask[v.index]], context='VERTS'); b.to_mesh(o.data); b.free()
def island(o, seed):
    """the one loose piece nearest to a point"""
    e = np.empty(len(o.data.edges) * 2, np.int32); o.data.edges.foreach_get('vertices', e); e = e.reshape(-1, 2); P = points(o); _, i = np.unique(np.round(P, 5), axis=0, return_inverse=True); i = i.ravel(); n = i.max() + 1; l = np.arange(n); a, b = i[e[:, 0]], i[e[:, 1]]
    while True:
        m = np.minimum(l[a], l[b]); q = l.copy(); np.minimum.at(q, a, m); np.minimum.at(q, b, m); q = q[q]
        if np.array_equal(q, l): break
        l = q
    l = l[i]; keep(o, l == l[np.argmin(np.linalg.norm(P - np.array(seed), axis=1))])
def paint(o, col=None, rough=None, metal=None, mul=None, grime=0.0, spec=None):
    for m in o.data.materials:
        if not m or not m.use_nodes: continue
        N, L = m.node_tree.nodes, m.node_tree.links; p = next((n for n in N if n.type == 'BSDF_PRINCIPLED'), None)
        if not p: continue
        for k, v in (('Roughness', rough), ('Metallic', metal)):
            if v is not None: [L.remove(l) for l in list(p.inputs[k].links)]; p.inputs[k].default_value = v
        c = p.inputs['Base Color']
        if col: [L.remove(l) for l in list(c.links)]; c.default_value = (*col, 1)
        if mul:
            x = N.new('ShaderNodeMix'); x.data_type = 'RGBA'; x.blend_type = 'MULTIPLY'; x.inputs[0].default_value = 1; x.inputs[7].default_value = (*mul, 1)
            if c.links: L.new(c.links[0].from_socket, x.inputs[6])
            else: x.inputs[6].default_value = c.default_value
            L.new(x.outputs[2], c)
        if grime:                                            # handled for years: tarnish in the hollows, rubbed bright on the edges
            t = N.new('ShaderNodeTexNoise'); t.inputs['Scale'].default_value = 2.2; t.inputs['Detail'].default_value = 9; r = N.new('ShaderNodeValToRGB'); r.color_ramp.elements[0].position = 0.30; r.color_ramp.elements[0].color = (0.26, 0.145, 0.05, 1); r.color_ramp.elements[1].position = 0.62; r.color_ramp.elements[1].color = (*(col or (1, 1, 1)), 1); g = N.new('ShaderNodeNewGeometry'); L.new(g.outputs['Position'], t.inputs['Vector']); L.new(t.outputs[0], r.inputs[0]); L.new(r.outputs[0], c)
            q = N.new('ShaderNodeMapRange'); q.inputs[3].default_value = 0.62; q.inputs[4].default_value = 0.26; L.new(t.outputs[0], q.inputs[0]); L.new(q.outputs[0], p.inputs['Roughness'])
def pose(obs, rot, size, lift=0.0, at=(0, 0)):
    """turn it, make it fit, set it down"""
    R = (Matrix.Rotation(math.radians(rot[1]), 4, 'X') @ Matrix.Rotation(math.radians(rot[0]), 4, 'Z')) if len(rot) == 2 else Euler([math.radians(a) for a in rot]).to_matrix().to_4x4()      # (spin, tip towards us) or three angles
    P = np.concatenate([points(o) for o in obs]); Q = P @ np.array(R.to_3x3()).T; lo, hi = Q.min(0), Q.max(0); c = (lo + hi) / 2; k = size / max(hi[0] - lo[0], hi[1] - lo[1])
    for o in obs: o.matrix_world = Matrix.Translation((at[0], at[1], 0)) @ Matrix.Scale(k, 4) @ Matrix.Translation((-c[0], -c[1], -lo[2] + lift / k)) @ R; o.data.polygons.foreach_set('use_smooth', np.ones(len(o.data.polygons), bool)) if len(o.data.polygons) > 900 else None
    return obs
def smooth(o, a=40): bpy.context.view_layer.objects.active = o; o.select_set(True); bpy.ops.object.shade_auto_smooth(angle=math.radians(a)); o.select_set(False)

def anise():
    """one star out of the scanned heap. Its neighbours cover some of the arms, so the three that lie free are grafted round to make all eight"""
    C = np.array((-11.31, -3.60)); ARMS = ((170, 23, 0.95), (-139, 19, 1.0), (-101, 19, 1.0)); order = (0, 1, 2, 1, 0, 2, 1, 2); out = []; src = bring('anise')
    def cut(test, turn, k, z):
        for o0 in src:
            P = points(o0); d = P[:, :2] - C; r = np.hypot(d[:, 0], d[:, 1]); a = np.degrees(np.arctan2(d[:, 1], d[:, 0])); m = test(r, a, P[:, 2])
            if m.sum() < 12: continue
            o = o0.copy(); o.data = o0.data.copy(); sc.collection.objects.link(o); keep(o, m)
            if len(o.data.polygons) < 8: bpy.data.objects.remove(o); continue
            Q = points(o); q = Q - np.array((*C, 0)); t = math.radians(turn); c, s_ = math.cos(t), math.sin(t); Q[:, 0] = (q[:, 0] * c - q[:, 1] * s_) * k; Q[:, 1] = (q[:, 0] * s_ + q[:, 1] * c) * k; Q[:, 2] = q[:, 2] + z; o.data.vertices.foreach_set('co', Q.astype(np.float32).ravel()); o.data.update(); out.append(o)
    for i, j in enumerate(order):
        mid, half, k = ARMS[j]; goal = 90 + i * 45 + (0, 4, -3, 2, -4, 3, 0, -2)[i]
        cut(lambda r, a, z: (np.abs((a - mid + 180) % 360 - 180) < np.minimum(half, 10 + 42 / np.maximum(r, 0.5))) & (r > 0.7) & (r < 8.5) & (z > -5.6) & (z < -2.0), goal - mid, k * (1, 0.95, 1.03, 0.98, 0.97, 1.02, 0.96, 1)[i], 0.012 * i)
    cut(lambda r, a, z: (r < 1.5) & (z > -5) & (z < -2), 0, 1, 0.10)
    for o in src: bpy.data.objects.remove(o)
    lit = {}
    for o in out:                                            # the scan glows by itself: give it a real surface, dry and woody
        island_max(o); old = o.data.materials[0]
        if old.name not in lit:
            m = lit[old.name] = bpy.data.materials.new('Anise'); m.use_nodes = True; N, L = m.node_tree.nodes, m.node_tree.links; p = N['Principled BSDF']; t = N.new('ShaderNodeTexImage'); t.image = next(n.image for n in old.node_tree.nodes if n.type == 'TEX_IMAGE' and n.image); x = N.new('ShaderNodeMix'); x.data_type = 'RGBA'; x.blend_type = 'MULTIPLY'; x.inputs[0].default_value = 1; x.inputs[7].default_value = (3.6, 2.0, 1.05, 1); L.new(t.outputs[0], x.inputs[6]); L.new(x.outputs[2], p.inputs['Base Color']); p.inputs['Roughness'].default_value = 0.55; b = N.new('ShaderNodeBump'); b.inputs['Strength'].default_value = 0.35; b.inputs['Distance'].default_value = 0.05; L.new(t.outputs[0], b.inputs['Height']); L.new(b.outputs[0], p.inputs['Normal'])
        o.data.materials.clear(); o.data.materials.append(lit[old.name])
    return out
def island_max(o):
    """drop the crumbs that came along with a cut"""
    import bmesh
    b = bmesh.new(); b.from_mesh(o.data); bmesh.ops.remove_doubles(b, verts=b.verts, dist=1e-4); seen = set(); best = []
    for v in b.verts:
        if v in seen: continue
        st, g = [v], []; seen.add(v)
        while st:
            x = st.pop(); g.append(x)
            for e in x.link_edges:
                y = e.other_vert(x)
                if y not in seen: seen.add(y); st.append(y)
        if len(g) > len(best): best = g
    best = set(best); bmesh.ops.delete(b, geom=[v for v in b.verts if v not in best], context='VERTS'); b.to_mesh(o.data); b.free()
def coin():
    o = bring('coins')[0]; P = points(o); i = int(np.argmin(P[:, 1] + P[:, 2] * 0.5 - 0 * P[:, 0])); island(o, P[i]); paint(o, mul=(1.05, 1.0, 0.80)); return [o]
def plank():
    """the arrow off a signpost, sanded back to pale oak, with the two nails that held it"""
    obs = bring('post'); obs.sort(key=lambda o: np.ptp(points(o)[:, 0]) - np.ptp(points(o)[:, 2])); [bpy.data.objects.remove(o) for o in obs[:-1]]; o = obs[-1]; P = points(o); c, w_ = (P.max(0) + P.min(0)) / 2, np.ptp(P, axis=0)
    b = o.modifiers.new('b', 'BEVEL'); b.width = 2.2; b.segments = 3; b.limit_method = 'ANGLE'; bpy.context.view_layer.objects.active = o; bpy.ops.object.modifier_apply(modifier='b'); r = o.modifiers.new('r', 'SUBSURF'); r.subdivision_type = 'SIMPLE'; r.levels = 3; bpy.ops.object.modifier_apply(modifier='r')
    P = points(o); rng = np.random.default_rng(4); h = 0.5 * np.sin(P[:, 0] * 0.11 + 1) + 0.7 * np.sin(P[:, 2] * 0.33 + P[:, 0] * 0.03) + 0.35 * np.sin(P[:, 2] * 1.7 + np.sin(P[:, 0] * 0.05) * 3); P[:, 1] -= h * 0.55 * (P[:, 1] < c[1]); P[:, 2] += 1.1 * np.sin(P[:, 0] * 0.075 + 2) + 0.5 * np.sin(P[:, 0] * 0.21); o.data.vertices.foreach_set('co', P.ravel())
    uv = o.data.uv_layers[0] if o.data.uv_layers else o.data.uv_layers.new(); li = np.empty(len(o.data.loops), np.int32); o.data.loops.foreach_get('vertex_index', li); uv.data.foreach_set('uv', np.c_[(P[li, 2]) / 95 + 0.13, P[li, 0] / 150].astype(np.float32).ravel())
    m = bpy.data.materials.new('Oak'); m.use_nodes = True; N, L = m.node_tree.nodes, m.node_tree.links; p = N['Principled BSDF']; t = N.new('ShaderNodeTexImage'); t.image = bpy.data.images.load(WOOD); L.new(t.outputs[0], p.inputs['Base Color']); p.inputs['Roughness'].default_value = 0.7; bw = N.new('ShaderNodeBump'); bw.inputs['Strength'].default_value = 0.5; L.new(t.outputs[0], bw.inputs['Height']); L.new(bw.outputs[0], p.inputs['Normal']); o.data.materials.clear(); o.data.materials.append(m); o.data.polygons.foreach_set('material_index', np.zeros(len(o.data.polygons), np.int32)); out = [o]
    for dx in (0.02, 0.17):
        bpy.ops.mesh.primitive_uv_sphere_add(segments=24, ring_count=12, radius=3.4, location=(c[0] + w_[0] * dx, c[1] - w_[1] / 2 + 0.6, c[2] + 1.5 * (dx > 0.1))); n = bpy.context.object; q = points(n); q[:, 1] *= 0.55; q += np.array(n.location); q += 0.18 * np.sin(q * 2.1); n.data.vertices.foreach_set('co', q.ravel()); n.location = (0, 0, 0); mm = bpy.data.materials.new('Nail'); mm.use_nodes = True; n.data.materials.append(mm); paint(n, col=(0.70, 0.44, 0.16), metal=1.0, grime=1.0); n.data.polygons.foreach_set('use_smooth', np.ones(len(n.data.polygons), bool)); out.append(n)
    return out
import glob
WOOD = sorted(glob.glob(os.path.join(U.ROOT, 'assets_src/textures/white_oak_veneer/*diff*')) + glob.glob(os.path.join(U.ROOT, 'assets_src/textures/oak_veneer_01/*diff*')))[0]
def lens():
    o = bring('lens'); gl = min(o, key=lambda x: len(x.data.polygons)); m = bpy.data.materials.new('Glass'); m.use_nodes = True; p = m.node_tree.nodes['Principled BSDF']; p.inputs['Base Color'].default_value = (0.92, 0.97, 1, 1); p.inputs['Alpha'].default_value = 0.20; p.inputs['Roughness'].default_value = 0.04; p.inputs['Coat Weight'].default_value = 1; gl.data.materials.clear(); gl.data.materials.append(m); gl.data.polygons.foreach_set('material_index', np.zeros(len(gl.data.polygons), np.int32)); return o
def key(): o = bring('key'); [paint(x, col=(0.78, 0.50, 0.17), metal=1.0, grime=1.0) for x in o]; return o
def scroll(): o = bring('scroll'); [paint(x, mul=(0.16, 0.34, 0.78)) for x in o]; return o
def one(n, **k):
    def f(): o = bring(n); [paint(x, **k) for x in o] if k else None; return o
    return f
def part(n, i, **k):
    def f(): o = sorted(bring(n), key=lambda x: points(x)[:, 0].mean()); [bpy.data.objects.remove(x) for j, x in enumerate(o) if j != i]; paint(o[i], **k); return [o[i]]
    return f
# name: what, how it lies (degrees), how big (3.0 = the whole picture)
SHOTS = {
    'g_undo': (one('eraser'), (32, 0, 28), 2.45), 'g_redo': (one('pencil'), (0, 0, 0), 2.7), 'g_lens': (lens, (0, 0, -38), 2.6), 'g_grid': (one('ruler', mul=(2.3, 2.0, 1.55)), (20, 0, 34), 2.75),
    'g_copy': (one('stamp'), (-58, 0, -24), 2.4), 'g_brush': (part('brush', 0, mul=(3.4, 2.2, 1.45)), (0, 0, -38), 2.6), 'g_away': (one('box'), (-34, -52), 2.4), 'g_iso': (one('house', mul=(0.90, 0.86, 0.72)), (-32, -58), 2.5), 'g_plan': (scroll, (0, 0, 32), 2.7),
    'g_turn': (key, (-90, 0, -28), 2.35), 'back': (plank, (-90, 0, 0), 2.6), 'seal': (one('wax'), (0, 0, 20), 2.5), 'coin': (coin, (0, 0, -84), 2.6), 'star': (anise, (0, 0, 0), 2.7), 
}
if __name__ == '__main__':
    g = U.ground(); s = PX / 100
    for n in want or SHOTS:
        f, rot, size = SHOTS[n]; obs = pose(f(), rot, size); g.hide_render = False; U.shoot(n, PX, PX, 1.2 if os.environ.get('DRAFT') else 2); b = [o for o in obs]
        print('OBJ', n, [tuple(round(v, 3) for v in np.ptp(points(o), axis=0)) for o in b][:3], flush=True)
        for o in b: bpy.data.objects.remove(o)
