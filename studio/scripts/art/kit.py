"""A small modelling kit for the studio's own pictures. x is right, y is away from you, z is up. Needs: pip install bpy numpy pillow."""
import bpy, math, os
from mathutils import Vector, Matrix
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '../..')); GAME = os.path.join(ROOT, '../public/assets')
PAL = dict(paper='f6eddb', cream='efe0c2', wood='c98f4e', pine='e0b77c', dark='6b4022', night='2b2430', persimmon='dd6438', clay='b7461f', indigo='2c4b8c', navy='1b2f5c', sky='6fa9d8', matcha='7d9a45', leaf='4f7034', honey='eeb03c', gold='f0bc4a', red='c8372c', pink='ec98a4', white='fbf7ef', steel='c3c7cd', glass='a9d4e6', black='221d22', cork='c99560', teal='3f9a94', plum='7a4a78')
def lin8(h): return [int(hexof(h)[i:i + 2], 16) for i in (0, 2, 4)]
def lin(h): return [((c / 12.92) if c <= .04045 else ((c + .055) / 1.055) ** 2.4) for c in (int(h[i:i + 2], 16) / 255 for i in (0, 2, 4))]
def hexof(c): return PAL.get(c, c).lstrip('#')
mats = {}
def mat(c, rough=.5, metal=0, glow=0, coat=.25, alpha=1, sss=.0):
    k = (c, rough, metal, glow, coat, alpha, sss)
    if k in mats: return mats[k]
    m = bpy.data.materials.new(str(k)); m.use_nodes = True; p = m.node_tree.nodes['Principled BSDF']; L = (*lin(hexof(c)), 1); p.inputs['Base Color'].default_value = L; p.inputs['Roughness'].default_value = rough; p.inputs['Metallic'].default_value = metal; p.inputs['Coat Weight'].default_value = coat; p.inputs['Coat Roughness'].default_value = .35; p.inputs['Alpha'].default_value = alpha; p.inputs['Subsurface Weight'].default_value = sss; p.inputs['Subsurface Radius'].default_value = (.12, .06, .03)
    if glow: p.inputs['Emission Color'].default_value = L; p.inputs['Emission Strength'].default_value = glow
    mats[k] = m; return m
def _put(o, m, bevel=0, seg=3, sub=0, smooth=True):
    if bevel: b = o.modifiers.new('b', 'BEVEL'); b.width = bevel; b.segments = seg; b.limit_method = 'ANGLE'; b.angle_limit = .6; b.harden_normals = False
    if sub: s = o.modifiers.new('s', 'SUBSURF'); s.levels = s.render_levels = sub
    o.data.materials.append(m if not isinstance(m, str) else mat(m))
    if smooth and hasattr(o.data, 'polygons'):
        for p in o.data.polygons: p.use_smooth = True
        w = o.modifiers.new('w', 'WEIGHTED_NORMAL') if bevel else None
    return o
def rot(o, r): o.rotation_euler = [math.radians(a) for a in r]; return o
def box(x, y, z, sx, sy, sz, m, b=.06, r=(0, 0, 0), seg=4): bpy.ops.mesh.primitive_cube_add(size=1, location=(x, y, z)); o = bpy.context.object; o.scale = (sx, sy, sz); bpy.ops.object.transform_apply(location=False, rotation=False, scale=True); return rot(_put(o, m, min(b, sx * .49, sy * .49, sz * .49), seg), r)
def cyl(x, y, z, rad, h, m, b=.04, r=(0, 0, 0), v=48, top=None): bpy.ops.mesh.primitive_cone_add(vertices=v, radius1=rad, radius2=rad if top is None else top, depth=h, location=(x, y, z)); return rot(_put(bpy.context.object, m, min(b, h * .45), 4), r)
def ball(x, y, z, rad, m, s=(1, 1, 1), r=(0, 0, 0)): bpy.ops.mesh.primitive_uv_sphere_add(segments=48, ring_count=28, radius=rad, location=(x, y, z)); o = bpy.context.object; o.scale = s; return rot(_put(o, m), r)
def ring(x, y, z, rad, th, m, r=(0, 0, 0)): bpy.ops.mesh.primitive_torus_add(major_radius=rad, minor_radius=th, major_segments=56, minor_segments=20, location=(x, y, z)); return rot(_put(bpy.context.object, m), r)
def poly(pts, d, m, at=(0, 0, 0), b=.05, r=(0, 0, 0)):
    """A flat outline in x and z, given some body along y."""
    c = bpy.data.curves.new('p', 'CURVE'); c.dimensions = '2D'; c.fill_mode = 'BOTH'; c.extrude = max(.001, d / 2 - b); c.bevel_depth = b; c.bevel_resolution = 4; c.offset = -b
    for ring_ in (pts if isinstance(pts[0][0], (list, tuple)) else [pts]):
        s = c.splines.new('POLY'); s.points.add(len(ring_) - 1); s.use_cyclic_u = True
        for i, (x, y) in enumerate(ring_): s.points[i].co = (x, y, 0, 1)
    o = bpy.data.objects.new('p', c); bpy.context.collection.objects.link(o); o.data.materials.append(m if not isinstance(m, str) else mat(m)); o.location = at; o.rotation_euler = [math.radians(90 + r[0]), math.radians(r[2]) * 0, 0]; o.matrix_world = Matrix.Translation(at) @ Matrix.Rotation(math.radians(r[2]), 4, 'Z') @ Matrix.Rotation(math.radians(r[1]), 4, 'Y') @ Matrix.Rotation(math.radians(90 + r[0]), 4, 'X'); return o
def tube(pts, th, m, closed=False, smooth=True):
    c = bpy.data.curves.new('t', 'CURVE'); c.dimensions = '3D'; c.bevel_depth = th; c.bevel_resolution = 6; c.use_fill_caps = True; s = c.splines.new('NURBS' if smooth else 'POLY'); s.points.add(len(pts) - 1); s.use_cyclic_u = closed; s.use_endpoint_u = True; s.order_u = 3; s.resolution_u = 12
    for i, p in enumerate(pts): s.points[i].co = (*p, 1)
    o = bpy.data.objects.new('t', c); bpy.context.collection.objects.link(o); o.data.materials.append(m if not isinstance(m, str) else mat(m)); return o
fonts = {}
def word(t, x, y, z, size, d, m, font='YoungSerif-Regular', b=.02, r=(0, 0, 0)):
    if font not in fonts: fonts[font] = bpy.data.fonts.load(os.path.join(ROOT, 'art/src', font + '.ttf')) if os.path.exists(os.path.join(ROOT, 'art/src', font + '.ttf')) else None
    c = bpy.data.curves.new('w', 'FONT'); c.body = t; c.size = size; c.extrude = d / 2; c.bevel_depth = b; c.bevel_resolution = 3; c.align_x = 'CENTER'; c.align_y = 'CENTER'
    if fonts[font]: c.font = fonts[font]
    o = bpy.data.objects.new('w', c); bpy.context.collection.objects.link(o); o.data.materials.append(m if not isinstance(m, str) else mat(m)); o.location = (x, y, z); o.rotation_euler = [math.radians(90 + r[0]), math.radians(r[1]), math.radians(r[2])]; return o
def arc(cx, cy, rad, a, b, n=18): return [(cx + rad * math.cos(math.radians(a + (b - a) * i / n)), cy + rad * math.sin(math.radians(a + (b - a) * i / n))) for i in range(n + 1)]
def rrect(x, y, w, h, r): return arc(x + w / 2 - r, y + h / 2 - r, r, 0, 90, 6) + arc(x - w / 2 + r, y + h / 2 - r, r, 90, 180, 6) + arc(x - w / 2 + r, y - h / 2 + r, r, 180, 270, 6) + arc(x + w / 2 - r, y - h / 2 + r, r, 270, 360, 6)
def group(objs, at=(0, 0, 0), r=(0, 0, 0), s=1):
    M = Matrix.Translation(at) @ Matrix.Rotation(math.radians(r[2]), 4, 'Z') @ Matrix.Rotation(math.radians(r[0]), 4, 'X') @ Matrix.Rotation(math.radians(r[1]), 4, 'Y') @ Matrix.Scale(s, 4); bpy.context.view_layer.update()
    for o in objs: o.matrix_world = M @ o.matrix_world
    return objs
def bounds(objs):
    bpy.context.view_layer.update(); dg = bpy.context.evaluated_depsgraph_get(); P = []
    for o in objs:
        e = o.evaluated_get(dg)
        if e.type in ('MESH', 'CURVE', 'FONT'): P += [o.matrix_world @ Vector(c) for c in e.bound_box]
    lo, hi = Vector([min(p[i] for p in P) for i in range(3)]), Vector([max(p[i] for p in P) for i in range(3)]); return lo, hi
def light(kind, at, to, e, size=1, c=(1, 1, 1)): d = bpy.data.lights.new('l', kind); d.energy = e; d.color = c; (setattr(d, 'size', size) if kind == 'AREA' else None); o = bpy.data.objects.new('l', d); bpy.context.collection.objects.link(o); o.location = at; o.rotation_euler = (Vector(to) - Vector(at)).to_track_quat('-Z', 'Y').to_euler(); return o
def camera(at, to, lens=80, ortho=0): d = bpy.data.cameras.new('c'); d.lens = lens; (setattr(d, 'type', 'ORTHO'), setattr(d, 'ortho_scale', ortho)) if ortho else None; o = bpy.data.objects.new('c', d); bpy.context.collection.objects.link(o); o.location = at; o.rotation_euler = (Vector(to) - Vector(at)).to_track_quat('-Z', 'Y').to_euler(); bpy.context.scene.camera = o; return o
def scene(w, h, samples=40, clear=True, world=(.95, .92, .88), power=.55, threads=0, look='AgX - Medium High Contrast', view='AgX'):
    s = bpy.context.scene; s.render.engine = 'CYCLES'; s.cycles.samples = samples; s.cycles.use_denoising = True; s.cycles.max_bounces = 6; s.render.resolution_x = w; s.render.resolution_y = h; s.render.film_transparent = clear; s.render.image_settings.file_format = 'PNG'; s.render.image_settings.color_mode = 'RGBA' if clear else 'RGB'; s.view_settings.view_transform = view; s.view_settings.look = look
    if threads: s.render.threads_mode = 'FIXED'; s.render.threads = threads
    W = bpy.data.worlds.new('w'); s.world = W; W.use_nodes = True; b = W.node_tree.nodes['Background']; b.inputs[0].default_value = (*world, 1); b.inputs[1].default_value = power; return s
def shot(path): bpy.context.scene.render.filepath = path; bpy.ops.render.render(write_still=True)
def fresh(): bpy.ops.wm.read_factory_settings(use_empty=True); mats.clear(); fonts.clear()
def wipe(keep): [bpy.data.objects.remove(o, do_unlink=True) for o in list(bpy.context.scene.objects) if o not in keep]
def glb(name, at=(0, 0, 0), turn=0, s=1, fit=None):
    """Brings in one of the game's props, standing on its own foot."""
    was = set(bpy.context.scene.objects); bpy.ops.import_scene.gltf(filepath=os.path.join(GAME, name)); new = [o for o in bpy.context.scene.objects if o not in was]; root = bpy.data.objects.new(name, None); bpy.context.collection.objects.link(root); lo, hi = bounds([o for o in new if o.type == 'MESH']); k = s * (fit / (hi.z - lo.z) if fit else 1); bpy.context.view_layer.update(); M = Matrix.Translation(at) @ Matrix.Rotation(math.radians(turn), 4, 'Z') @ Matrix.Scale(k, 4) @ Matrix.Translation((-(lo.x + hi.x) / 2, -(lo.y + hi.y) / 2, -lo.z))
    for o in new:
        if o.parent is None: o.matrix_world = M @ o.matrix_world
    return new
