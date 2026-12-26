"""Grocery bag for the opening: the crumpled tube from tools/ui/bag_shape.py, closed at the bottom, two paper thicknesses.
    blender -b --factory-startup --python tools/blender/build_bag.py -> public/assets/models/bag.glb"""
import bpy, os, sys, numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..')); bpy.ops.wm.read_factory_settings(use_empty=True)
f = np.load(os.path.join(ROOT, 'assets_src', 'ui', 'bag.npz')); P, u, v, cr = f['P'], f['u'], f['v'], f['f']; NV, NU, _ = P.shape
inner = P.copy(); c = np.array([0, 0]); L = np.linalg.norm(inner[..., :2], axis=-1, keepdims=True); inner[..., :2] *= 1 - 0.0007 / np.maximum(L, 0.01); inner[..., 2] += 0.0006 * (v == 0)
V = np.concatenate([P.reshape(-1, 3), inner.reshape(-1, 3), [[0, 0, 0.0004], [0, 0, 0.0012]]]); n = NV * NU; idx = np.arange(n).reshape(NV, NU); a, b, cc, d = idx[:-1], np.roll(idx, -1, 1)[:-1], np.roll(idx, -1, 1)[1:], idx[1:]
F = [tuple(q) for q in np.stack([a, b, cc, d], -1).reshape(-1, 4)] + [tuple(q) for q in (np.stack([d, cc, b, a], -1).reshape(-1, 4) + n)] + [(int(idx[-1, i]), int(idx[-1, (i + 1) % NU]), int(idx[-1, (i + 1) % NU] + n), int(idx[-1, i] + n)) for i in range(NU)] + [(2 * n, int(idx[0, (i + 1) % NU]), int(idx[0, i])) for i in range(NU)] + [(2 * n + 1, int(idx[0, i] + n), int(idx[0, (i + 1) % NU] + n)) for i in range(NU)]
me = bpy.data.meshes.new('GroceryBag'); me.from_pydata(V.tolist(), [], [tuple(int(k) for k in q) for q in F]); me.validate(); me.polygons.foreach_set('use_smooth', np.ones(len(me.polygons), bool))
# the paper is paler where it has been creased, darker inside
gy, gx = np.gradient(cr); crease = np.hypot(np.gradient(gx, axis=1), np.gradient(gy, axis=0)); crease = np.clip(crease / np.percentile(crease, 98), 0, 1); base = np.array([0.60, 0.385, 0.205]); col = base * (0.94 + 0.34 * crease[..., None]); C = np.concatenate([col.reshape(-1, 3), (base * 0.72 * np.ones_like(col)).reshape(-1, 3), [base * 0.7, base * 0.6]])
at = me.color_attributes.new('Col', 'FLOAT_COLOR', 'POINT'); at.data.foreach_set('color', np.c_[C, np.ones(len(C))].astype(np.float32).ravel())
uvl = me.uv_layers.new(name='UVMap'); li = np.empty(len(me.loops), np.int32); me.loops.foreach_get('vertex_index', li); UV = np.concatenate([np.c_[u.ravel() * 2.4, v.ravel()], np.c_[u.ravel() * 2.4, v.ravel()], [[0, 0], [0, 0]]]); uvl.data.foreach_set('uv', UV[li].astype(np.float32).ravel())
m = bpy.data.materials.new('KraftPaper'); m.use_nodes = True; p = m.node_tree.nodes['Principled BSDF']; p.inputs['Roughness'].default_value = 0.86; vc = m.node_tree.nodes.new('ShaderNodeVertexColor'); vc.layer_name = 'Col'; m.node_tree.links.new(vc.outputs[0], p.inputs['Base Color']); me.materials.append(m)
o = bpy.data.objects.new('GroceryBag_Paper', me); root = bpy.data.objects.new('Prop_GroceryBag', None); sc = bpy.context.scene; sc.collection.objects.link(root); sc.collection.objects.link(o); o.parent = root; mod = o.modifiers.new('d', 'DECIMATE'); mod.ratio = 0.3
bpy.ops.object.select_all(action='SELECT'); bpy.ops.export_scene.gltf(filepath=os.path.join(ROOT, 'public', 'assets', 'models', 'bag.glb'), use_selection=True, export_apply=True, export_vertex_color='ACTIVE', export_all_vertex_colors=False); print('BAG', len(me.polygons), flush=True)
