"""One poppy, for a whole field.   blender -b --factory-startup --python tools/blender/build_poppy.py  ->  public/assets/models/poppy.glb  (colours in the vertices)"""
import bpy, sys, os, math, numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); from bakekit import *; ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
bpy.ops.wm.read_factory_settings(use_empty=True); L = []; H = .30
def col(o, f): a = o.data.color_attributes.new('Col', 'FLOAT_COLOR', 'POINT'); c = np.ones((len(o.data.vertices), 4), f32); c[:, :3] = f(co(o)); a.data.foreach_set('color', c.ravel()); L.append(o)
t = np.linspace(0, 1, 9); path = np.stack([.020 * np.sin(t * 2.2), .012 * np.sin(t * 3), t * H], -1); col(tube('stem', path, .0017, 5), lambda v: np.array([.055, .10, .028]) * (.6 + .8 * v[:, 2:3] / H)); top = path[-1]
for k in range(4):
    a0 = k / 4 * 2 * math.pi; P = np.zeros((6, 7, 3))
    for i, s in enumerate(np.linspace(.06, 1, 6)):
        for j, b in enumerate(np.linspace(-1, 1, 7)): a = a0 + b * .95 * s ** .4; x = .036 * s * (1 - .12 * abs(b) ** 3 + .05 * math.sin(b * 8 + k)); P[i, j] = top + [x * math.cos(a), x * math.sin(a), .0012 * (k % 2) + .036 * (.62 * s ** 2 - .16 * s) + .0022 * math.sin(b * 9 + s * 5 + k) * s]
    col(grid('p', P), lambda v: np.array([.62, .030, .014]) * (np.clip(np.linalg.norm(v - top, axis=1) / .036, .10, 1)[:, None] ** 1.5 * .9 + .1))
c = lathe('c', [(0, .007), (.0045, .006), (.0055, .002), (.003, -.002)], 8); c.location = top; bpy.context.view_layer.update(); c.data.transform(c.matrix_world); c.location = (0, 0, 0); col(c, lambda v: np.array([[.012, .014, .010]]).repeat(len(v), 0))
for k in range(6):                                                              # thin torn leaves near the ground
    a = k * 2.4; l = .09 + .03 * (k % 3); P = np.array([[np.array([math.cos(a) * l * s + math.sin(a) * w * (1 - s) ** .6 * (.6 + .4 * math.sin(s * 22)), math.sin(a) * l * s - math.cos(a) * w * (1 - s) ** .6 * (.6 + .4 * math.sin(s * 22)), .02 * k / 6 + l * (1.1 * s - .75 * s * s)]) for w in (-.011, 0, .011)] for s in np.linspace(0, 1, 7)]); col(grid('l', P), lambda v: np.array([.060, .115, .030]) * (.55 + 6 * v[:, 2:3]))
o = join('POPPY', L); m = bpy.data.materials.new('POPPY'); m.use_nodes = True; o.data.materials.clear(); o.data.materials.append(m); o.data.color_attributes.active_color_index = 0; o.data.color_attributes.render_color_index = 0; n = m.node_tree; a = n.nodes.new('ShaderNodeVertexColor'); a.layer_name = 'Col'; n.links.new(a.outputs[0], n.nodes['Principled BSDF'].inputs['Base Color']); print('POPPY', sum(len(p.vertices) - 2 for p in o.data.polygons)); bpy.ops.export_scene.gltf(filepath=f'{ROOT}/public/assets/models/poppy.glb', export_format='GLB', export_yup=True, export_vertex_color='ACTIVE')
