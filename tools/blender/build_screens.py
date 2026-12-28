"""What lies behind the front door when Claude knocks: a hill at dusk where old terminals stand in the grass, all of them still on.
The hill is a photograph (Qwantani Dusk 2, Poly Haven, CC0); the terminals are his (tools/blender/build_claude.py), and what their light
and their shadow do to the hill is measured on a plain floor, once with and once without them.

    python3 -I tools/fetch_polyhaven.py assets_src/claude hdri:qwantani_dusk_2:4k
    blender -b --factory-startup --python tools/blender/build_screens.py -- 3072 40   &&  python3 tools/make_doorstep.py screens
"""
import bpy, sys, os, math, random, time, numpy as np
from mathutils import Vector
ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))); A = sys.argv[sys.argv.index('--') + 1:]; WID, SPP = int(A[0]), int(A[1]); W_ = f'{ROOT}/assets_src/claude/work'; T0 = time.time(); R = random.Random(11); U0 = .60
bpy.ops.wm.open_mainfile(filepath=f'{W_}/claude.blend'); S = bpy.context.scene; g, sc = bpy.data.objects['GEAR'], bpy.data.objects['SCREEN']
for o in list(S.objects):
    if o not in (g, sc): bpy.data.objects.remove(o)
import bmesh
gi = g.vertex_groups['term'].index; bm = bmesh.new(); bm.from_mesh(g.data); dl = bm.verts.layers.deform.active; bmesh.ops.delete(bm, geom=[v for v in bm.verts if v[dl].get(gi, 0) < .5 or v.co.z < .6105], context='VERTS'); bm.to_mesh(g.data); bm.free()
for o in (g, sc): o.parent = None; o.modifiers.clear(); o.data.transform(__import__('mathutils').Matrix.Translation((0, -.004, -.6105))); o.hide_render = True
print('terminal', len(g.data.polygons), flush=True)
# ---- what they are all still saying
def glow(n): m = bpy.data.materials.new(f'scr{n}'); m.use_nodes = True; t = m.node_tree; t.nodes.clear(); o = t.nodes.new('ShaderNodeOutputMaterial'); e = t.nodes.new('ShaderNodeEmission'); i = t.nodes.new('ShaderNodeTexImage'); i.image = bpy.data.images.load(f'{W_}/scr{n}.png'); e.inputs[1].default_value = 2.3; t.links.new(i.outputs[0], e.inputs[0]); t.links.new(e.outputs[0], o.inputs[0]); return m
scr = []
for n in range(8): d = sc.data.copy(); d.materials.clear(); d.materials.append(glow(n)); scr.append(d)
def term(x, y, s, yaw, z=0., tilt=(0, 0), n=None):
    for d in (g.data, scr[R.randrange(8) if n is None else n]): o = bpy.data.objects.new('t', d); o.scale = (s,) * 3; o.location = (x, y, z); o.rotation_euler = (tilt[0], tilt[1], yaw); S.collection.objects.link(o); objs.append(o)
objs = []; H_ = .270; face = lambda x, y, k=.35: math.atan2(-x, y) * .8 + R.gauss(0, k)                       # the front looks at whoever stands at the door, more or less
def pile(x, y, s, n):
    z = 0
    for i in range(n): q = s * (.92 ** i); term(x + R.gauss(0, .02) * s, y + R.gauss(0, .02) * s, q, face(x, y, .22), z, (R.gauss(0, .015), R.gauss(0, .015))); z += H_ * q
for x, y, s, n in ((-1.75, 3.5, 1.25, 4), (2.15, 4.2, 1.35, 3), (-.95, 5.6, 1.3, 1), (1.30, 6.3, 1.2, 2), (-3.4, 5.6, 1.5, 5), (3.9, 6.6, 1.6, 4), (-2.1, 8.2, 1.4, 2), (.35, 9.3, 1.5, 3), (3.0, 10.5, 1.6, 6), (-4.7, 10.2, 1.7, 3), (6.2, 9.0, 1.7, 2), (-6.6, 7.6, 1.6, 2)): pile(x, y, s, n)
for _ in range(120):
    a, d = R.uniform(-1.25, 1.25), 7.5 + 26 * R.random() ** 1.3; x, y = math.sin(a) * d, math.cos(a) * d
    if abs(x) < .7 and y < 9: continue
    pile(x, y, R.uniform(1.2, 2.2), R.choice((1, 1, 1, 2, 2, 3, 5)))
for x, y, s in ((-17, 44, 26), (13, 58, 34), (36, 52, 24), (-44, 60, 38), (-4, 88, 40), (60, 70, 44)): term(x, y, s, face(x, y, .12), -s * .02, (R.gauss(0, .05), R.gauss(0, .05)))
# ---- grass that grew up around the ones close by
bl = []; v, f = [], []
for k in range(26):
    a, l, b, r0 = R.uniform(0, 6.28), R.uniform(.10, .30), R.uniform(.03, .16), R.uniform(0, .05); c, s_ = math.cos(a), math.sin(a); w = R.uniform(.0014, .0028); i0 = len(v)
    for j in range(5): t = j / 4; r = r0 + b * t ** 1.8; q = w * (1 - t * .92); v += [(c * r - s_ * q, s_ * r + c * q, l * t * (1 - .25 * t * b / .16)), (c * r + s_ * q, s_ * r - c * q, l * t * (1 - .25 * t * b / .16))]
    f += [(i0 + j * 2, i0 + j * 2 + 1, i0 + j * 2 + 3, i0 + j * 2 + 2) for j in range(4)]
me = bpy.data.meshes.new('tuft'); me.from_pydata(v, [], f); m = bpy.data.materials.new('straw'); m.use_nodes = True; t = m.node_tree; b = t.nodes['Principled BSDF']; oi = t.nodes.new('ShaderNodeObjectInfo'); cr = t.nodes.new('ShaderNodeMixRGB'); cr.inputs[1].default_value = (.235, .095, .050, 1); cr.inputs[2].default_value = (.430, .215, .110, 1); t.links.new(oi.outputs['Random'], cr.inputs[0]); t.links.new(cr.outputs[0], b.inputs['Base Color']); b.inputs['Roughness'].default_value = .85; me.materials.append(m)
def tuft(x, y, s): o = bpy.data.objects.new('g', me); o.location = (x, y, -.01); o.scale = (s, s, s * R.uniform(.7, 1.25)); o.rotation_euler = (0, 0, R.uniform(0, 6.3)); S.collection.objects.link(o); objs.append(o)
bases = [(o.location.x, o.location.y, o.scale.x) for o in objs if o.location.z == 0 and o.data is g.data and math.hypot(o.location.x, o.location.y) < 24]
for x, y, s in bases:
    for _ in range(9): a = R.uniform(0, 6.28); tuft(x + math.cos(a) * s * R.uniform(.17, .34), y + math.sin(a) * s * R.uniform(.15, .30), s * R.uniform(.45, .85))
# ---- the hill itself, as light, and as a floor of about its colour
os.environ['OPENCV_IO_ENABLE_OPENEXR'] = '1'; import OpenImageIO as oiio
hd = f'{ROOT}/assets_src/claude/hdri/qwantani_dusk_2_4k.hdr'; i = oiio.ImageInput.open(hd); sp = i.spec(); px = i.read_image('float')[..., :3]; i.close(); H, W = px.shape[:2]; k = .42 / np.percentile(px[:H // 2].mean(-1), 60); px = px * k; print('hdri', W, H, 'x', round(float(k), 3))
wl = np.roll(px, int(round((.75 - U0) * W)), 1)[::4, ::4]; im = bpy.data.images.new('sky', wl.shape[1], wl.shape[0], float_buffer=True); im.colorspace_settings.name = 'Linear Rec.709'; im.pixels.foreach_set(np.concatenate([wl[::-1], np.ones((*wl.shape[:2], 1), np.float32)], -1).astype(np.float32).ravel()); w = bpy.data.worlds.new('w'); S.world = w; w.use_nodes = True; e = w.node_tree.nodes.new('ShaderNodeTexEnvironment'); e.image = im; w.node_tree.links.new(e.outputs[0], w.node_tree.nodes['Background'].inputs[0])
bpy.ops.mesh.primitive_plane_add(size=400); fl = bpy.context.object; m = bpy.data.materials.new('floor'); m.use_nodes = True; m.node_tree.nodes['Principled BSDF'].inputs[0].default_value = (.30, .20, .15, 1); m.node_tree.nodes['Principled BSDF'].inputs['Roughness'].default_value = 1; fl.data.materials.append(m)
C = bpy.data.cameras.new('c'); C.type = 'PANO'; C.panorama_type = 'EQUIRECTANGULAR'; o = bpy.data.objects.new('c', C); o.location = (0, 0, 1.72); o.rotation_euler = (math.pi / 2, 0, 0); S.collection.objects.link(o); S.camera = o; C.clip_end = 500
S.render.engine = 'CYCLES'; S.cycles.device = 'CPU'; S.cycles.samples = SPP; S.cycles.use_denoising = True; S.cycles.max_bounces = 3; S.render.resolution_x = WID; S.render.resolution_y = WID // 2; S.render.resolution_percentage = 100; S.render.use_border = True; S.render.border_min_x, S.render.border_max_x = .5 - 80 / 360, .5 + 80 / 360; S.render.border_min_y, S.render.border_max_y = .16, .80; S.view_settings.view_transform = 'Raw'; S.view_layers[0].use_pass_z = True; S.render.image_settings.media_type = 'MULTI_LAYER_IMAGE'; S.render.image_settings.file_format = 'OPEN_EXR_MULTILAYER'; S.render.image_settings.color_depth = '16'; D = {}
def shoot(n):
    S.render.filepath = f'{W_}/{n}'; bpy.ops.render.render(write_still=True); i = oiio.ImageInput.open(f'{W_}/{n}.exr'); C_ = {}; k = 0
    while i.seek_subimage(k, 0): sp = i.spec(); q = i.read_image('float'); [C_.setdefault((sp.getattribute('name') or '') + '/' + e, q[..., j]) for j, e in enumerate(sp.channelnames)]; k += 1
    i.close(); os.remove(f'{W_}/{n}.exr'); ch = lambda *e: next(v for a, v in C_.items() if any(a.endswith(x) for x in e)); print(n, round(time.time() - T0), flush=True); return np.stack([ch('Combined.' + x, x) for x in 'RGB'], -1), ch('Combined.A', 'A'), ch('Depth.Z', 'Depth.V', 'Z', 'V')
D['a'], _, D['z'] = shoot('all')
for q in objs: q.hide_render = True
S.cycles.samples = 12; D['b'] = shoot('floor')[0]
for q in objs: q.hide_render = False
fl.hide_render = True; S.render.film_transparent = True; S.cycles.samples = max(16, SPP // 2); S.cycles.max_bounces = 0; D['m'] = shoot('mask')[1]
np.savez_compressed(f'{W_}/screens.npz', **{k: v.astype(np.float16) for k, v in D.items()}, sky=np.roll(px, int(round((.5 - U0) * W)), 1).astype(np.float16)); print('SCREENS', round(time.time() - T0))
