"""Two scans cut down to what a giant needs: a head (after Michelangelo) and an open hand, as clean triangles.
    blender -b --factory-startup --python tools/blender/scan_giant.py -- moses_head 420000   ->  assets_src/giant/<name>.npz (x right, y up, z towards you)"""
import bpy, sys, numpy as np, os
n, N = sys.argv[sys.argv.index('--') + 1:][:2]; R = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
bpy.ops.wm.read_factory_settings(use_empty=True); bpy.ops.import_scene.gltf(filepath=f'{R}/assets_src/sketchfab/{n}.glb'); M = [o for o in bpy.data.objects if o.type == 'MESH']
V, F, k = [], [], 0
for o in M:
    me = o.data; me.calc_loop_triangles(); v = np.empty(len(me.vertices) * 3, 'f4'); me.vertices.foreach_get('co', v); v = v.reshape(-1, 3); m = np.array(o.matrix_world); V.append(v @ m[:3, :3].T + m[:3, 3]); f = np.empty(len(me.loop_triangles) * 3, 'i4'); me.loop_triangles.foreach_get('vertices', f); F.append(f.reshape(-1, 3) + k); k += len(v)
V, F = np.concatenate(V), np.concatenate(F); s = np.ptp(V, axis=0).max(); _, a, b = np.unique(np.round(V / s * 2e5).astype('i8'), axis=0, return_index=True, return_inverse=True); V = V[a]; F = b.reshape(-1)[F]; F = F[(F[:, 0] != F[:, 1]) & (F[:, 1] != F[:, 2]) & (F[:, 0] != F[:, 2])]
me = bpy.data.meshes.new('m'); me.from_pydata(V.tolist(), [], F.tolist()); me.update(); o = bpy.data.objects.new('m', me); bpy.context.scene.collection.objects.link(o); print('IN', len(V), len(F))
if len(F) > int(N):
    d = o.modifiers.new('d', 'DECIMATE'); d.ratio = int(N) / len(F); me = o.evaluated_get(bpy.context.evaluated_depsgraph_get()).to_mesh()
me.calc_loop_triangles(); v = np.empty(len(me.vertices) * 3, 'f4'); me.vertices.foreach_get('co', v); v = v.reshape(-1, 3); f = np.empty(len(me.loop_triangles) * 3, 'i4'); me.loop_triangles.foreach_get('vertices', f); f = f.reshape(-1, 3)
v = np.stack([v[:, 0], v[:, 2], -v[:, 1]], -1); np.savez_compressed(f'{R}/assets_src/giant/{n}.npz', v=v, f=f); print('OUT', n, len(v), len(f), v.min(0), v.max(0))
