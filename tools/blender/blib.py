"""Crumbcraft Blender helper library (Blender 5.x, background mode).
Modeling helpers produce real meshes with bevels, smooth-by-angle shading,
world-scale box UVs (uv0) and PBR materials wired so the glTF exporter
writes baseColor / metallicRoughness / normal / occlusion textures.
"""
import bpy, bmesh, math, os, random
from mathutils import Vector, Matrix, Euler

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
TEX = os.path.join(ROOT, 'assets_src', 'textures')
rng = random.Random(7)


def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    for c in list(bpy.data.collections):
        bpy.data.collections.remove(c)


def link(obj, parent=None):
    bpy.context.scene.collection.objects.link(obj)
    if parent is not None:
        obj.parent = parent
        obj.matrix_parent_inverse = parent.matrix_world.inverted()
    return obj


def empty(name, loc=(0, 0, 0), parent=None):
    e = bpy.data.objects.new(name, None)
    e.location = loc
    link(e, parent)
    return e


# ------------------------------------------------------------------ materials
_img_cache = {}


def img(path, non_color=False):
    key = (path, non_color)
    if key in _img_cache:
        return _img_cache[key]
    im = bpy.data.images.load(path, check_existing=True)
    if non_color:
        im.colorspace_settings.name = 'Non-Color'
    _img_cache[key] = im
    return im


def _gltf_output_group():
    name = 'glTF Material Output'
    if name in bpy.data.node_groups:
        return bpy.data.node_groups[name]
    g = bpy.data.node_groups.new(name, 'ShaderNodeTree')
    # the same inputs the glTF importer's own group has: imports later in the build reuse this group by name
    for sock in ('Occlusion', 'Thickness', 'Dispersion', 'Iridescence Factor', 'Iridescence Thickness Minimum'):
        g.interface.new_socket(sock, in_out='INPUT', socket_type='NodeSocketFloat')
    g.nodes.new('NodeGroupInput')
    return g


def mat(name, color=(0.8, 0.8, 0.8), rough=0.5, metal=0.0, tex=None, normal=1.0,
        emission=None, emit_strength=1.0, alpha=1.0, coat=0.0, coat_rough=0.05,
        sheen=0.0, transmission=0.0, ior=1.45, tint=None, ao=True):
    """tex: folder in public/assets/textures (diff/nor/arm|rough)."""
    if name in bpy.data.materials:
        return bpy.data.materials[name]
    m = bpy.data.materials.new(name)
    try:
        m.use_nodes = True
    except Exception:
        pass
    nt = m.node_tree
    b = nt.nodes.get('Principled BSDF')
    b.inputs['Base Color'].default_value = (*color, 1)
    b.inputs['Roughness'].default_value = rough
    b.inputs['Metallic'].default_value = metal
    b.inputs['IOR'].default_value = ior
    if coat > 0:
        b.inputs['Coat Weight'].default_value = coat
        b.inputs['Coat Roughness'].default_value = coat_rough
    if sheen > 0:
        b.inputs['Sheen Weight'].default_value = sheen
    if transmission > 0:
        b.inputs['Transmission Weight'].default_value = transmission
    if alpha < 1:
        b.inputs['Alpha'].default_value = alpha
        try:
            m.surface_render_method = 'BLENDED'
        except Exception:
            pass
    if emission is not None:
        b.inputs['Emission Color'].default_value = (*emission, 1)
        b.inputs['Emission Strength'].default_value = emit_strength
    if tex:
        d = os.path.join(TEX, tex)
        diff = os.path.join(d, 'diff.jpg')
        if os.path.exists(diff):
            n = nt.nodes.new('ShaderNodeTexImage'); n.image = img(diff); n.location = (-700, 300)
            if tint is not None:
                mix = nt.nodes.new('ShaderNodeMix'); mix.data_type = 'RGBA'; mix.blend_type = 'MULTIPLY'
                mix.inputs['Factor'].default_value = 1.0
                mix.inputs[7].default_value = (*tint, 1)
                nt.links.new(n.outputs['Color'], mix.inputs[6])
                nt.links.new(mix.outputs[2], b.inputs['Base Color'])
            else:
                nt.links.new(n.outputs['Color'], b.inputs['Base Color'])
        arm = os.path.join(d, 'arm.jpg')
        rgh = os.path.join(d, 'rough.jpg')
        if os.path.exists(arm):
            n = nt.nodes.new('ShaderNodeTexImage'); n.image = img(arm, True); n.location = (-900, 0)
            sep = nt.nodes.new('ShaderNodeSeparateColor'); sep.location = (-600, 0)
            nt.links.new(n.outputs['Color'], sep.inputs['Color'])
            nt.links.new(sep.outputs['Green'], b.inputs['Roughness'])
            nt.links.new(sep.outputs['Blue'], b.inputs['Metallic'])
            if ao:
                g = nt.nodes.new('ShaderNodeGroup'); g.node_tree = _gltf_output_group(); g.location = (200, -300)
                nt.links.new(sep.outputs['Red'], g.inputs['Occlusion'])
        elif os.path.exists(rgh):
            n = nt.nodes.new('ShaderNodeTexImage'); n.image = img(rgh, True); n.location = (-900, 0)
            nt.links.new(n.outputs['Color'], b.inputs['Roughness'])
        nor = os.path.join(d, 'nor.jpg')
        if os.path.exists(nor) and normal > 0:
            n = nt.nodes.new('ShaderNodeTexImage'); n.image = img(nor, True); n.location = (-900, -300)
            nm = nt.nodes.new('ShaderNodeNormalMap'); nm.location = (-500, -300)
            nm.inputs['Strength'].default_value = normal
            nt.links.new(n.outputs['Color'], nm.inputs['Color'])
            nt.links.new(nm.outputs['Normal'], b.inputs['Normal'])
    return m


# ------------------------------------------------------------------ mesh utils
def _finish(obj, material=None, bevel=0.0, segs=3, smooth_angle=35, uv_scale=None, weld=False):
    if material is not None:
        obj.data.materials.clear()
        obj.data.materials.append(material)
    if uv_scale:
        box_uv(obj, uv_scale)
    if bevel > 0:
        md = obj.modifiers.new('Bevel', 'BEVEL')
        md.width = bevel
        md.segments = segs
        md.limit_method = 'ANGLE'
        md.angle_limit = math.radians(40)
        md.harden_normals = True
    set_smooth(obj, smooth_angle)
    return obj


def set_smooth(obj, angle=35):
    me = obj.data
    for p in me.polygons:
        p.use_smooth = True
    bm = bmesh.new(); bm.from_mesh(me)
    lim = math.radians(angle)
    for e in bm.edges:
        if len(e.link_faces) == 2:
            e.smooth = e.calc_face_angle(0) < lim
        else:
            e.smooth = True
    bm.to_mesh(me); bm.free()


def box_uv(obj, scale=1.0, layer='UVMap'):
    """World-space cube projection: uv in meters/scale. Keeps textures at real size."""
    me = obj.data
    if not me.uv_layers:
        me.uv_layers.new(name=layer)
    uv = me.uv_layers[0].data
    mw = obj.matrix_world
    nm = mw.to_3x3().inverted().transposed()
    for p in me.polygons:
        n = (nm @ p.normal).normalized()
        ax = max(range(3), key=lambda i: abs(n[i]))
        for li in p.loop_indices:
            v = mw @ me.vertices[me.loops[li].vertex_index].co
            if ax == 0:
                u, w = v.y * (1 if n.x > 0 else -1), v.z
            elif ax == 1:
                u, w = v.x * (-1 if n.y > 0 else 1), v.z
            else:
                u, w = v.x, v.y * (1 if n.z > 0 else -1)
            uv[li].uv = (u / scale, w / scale)


def mesh_obj(name, bm, parent=None, loc=(0, 0, 0)):
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me); bm.free()
    o = bpy.data.objects.new(name, me)
    o.location = loc
    link(o, parent)
    return o


def box(name, size, at, mat_=None, pivot=None, bevel=0.004, segs=3, parent=None, uv=None, smooth=35):
    """size=(sx,sy,sz); at=min corner (world). pivot=world point used as object origin."""
    sx, sy, sz = size
    piv = Vector(pivot) if pivot is not None else Vector((at[0] + sx / 2, at[1] + sy / 2, at[2] + sz / 2))
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    off = Vector((at[0] + sx / 2, at[1] + sy / 2, at[2] + sz / 2)) - piv
    for v in bm.verts:
        v.co = Vector((v.co.x * sx, v.co.y * sy, v.co.z * sz)) + off
    o = mesh_obj(name, bm, None, piv)
    if parent is not None:
        link_parent(o, parent)
    return _finish(o, mat_, bevel, segs, smooth, uv)


def link_parent(o, parent):
    bpy.context.view_layer.update()            # a parent made a moment ago still reports the origin
    mw = o.matrix_world.copy()
    o.parent = parent
    o.matrix_world = mw


def cyl(name, r, h, at, mat_=None, verts=32, axis='Z', bevel=0.0, segs=2, parent=None, r2=None, cap=True, uv=None):
    """at = center of base. axis = Z/X/Y direction of height."""
    bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=cap, cap_tris=False, segments=verts, radius1=r,
                          radius2=r if r2 is None else r2, depth=h)
    for v in bm.verts:
        v.co.z += h / 2
    rot = {'Z': Matrix(), 'X': Matrix.Rotation(math.radians(90), 4, 'Y'), 'Y': Matrix.Rotation(math.radians(-90), 4, 'X')}[axis]
    bmesh.ops.transform(bm, matrix=rot, verts=bm.verts)
    o = mesh_obj(name, bm, None, at)
    if parent is not None:
        link_parent(o, parent)
    return _finish(o, mat_, bevel, segs, 30, uv)


def lathe(name, prof, at, mat_=None, steps=48, parent=None, smooth=60, uv=None, close_top=False):
    """prof: list of (r, z) from bottom center outward/up. Revolve around Z."""
    bm = bmesh.new()
    rings = []
    for i in range(steps):
        a = 2 * math.pi * i / steps
        ca, sa = math.cos(a), math.sin(a)
        rings.append([bm.verts.new((r * ca, r * sa, z)) for (r, z) in prof])
    n = len(prof)
    for i in range(steps):
        r0, r1 = rings[i], rings[(i + 1) % steps]
        for j in range(n - 1):
            try:
                bm.faces.new((r0[j], r1[j], r1[j + 1], r0[j + 1]))
            except ValueError:
                pass
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    o = mesh_obj(name, bm, None, at)
    if parent is not None:
        link_parent(o, parent)
    # cylindrical uv
    me = o.data
    me.uv_layers.new(name='UVMap')
    uvd = me.uv_layers[0].data
    for p in me.polygons:
        for li in p.loop_indices:
            co = me.vertices[me.loops[li].vertex_index].co
            u = (math.atan2(co.y, co.x) / (2 * math.pi)) % 1.0
            uvd[li].uv = (u, co.z * 2 + math.hypot(co.x, co.y))
    return _finish(o, mat_, 0, 2, smooth, uv)


def tube(name, pts, radius, mat_=None, parent=None, res=6, bevel_res=4, cyclic=False):
    cu = bpy.data.curves.new(name + '_c', 'CURVE')
    cu.dimensions = '3D'
    cu.bevel_depth = radius
    cu.bevel_resolution = bevel_res
    cu.use_fill_caps = True
    sp = cu.splines.new('BEZIER')
    sp.bezier_points.add(len(pts) - 1)
    for bp, p in zip(sp.bezier_points, pts):
        bp.co = p
        bp.handle_left_type = bp.handle_right_type = 'AUTO'
    sp.use_cyclic_u = cyclic
    cu.resolution_u = res
    o = bpy.data.objects.new(name, cu)
    link(o)
    me = bpy.data.meshes.new_from_object(o.evaluated_get(bpy.context.evaluated_depsgraph_get()))
    bpy.data.objects.remove(o)
    ob = bpy.data.objects.new(name, me)
    link(ob)
    if parent is not None:
        link_parent(ob, parent)
    if not me.uv_layers:
        me.uv_layers.new(name='UVMap')
    return _finish(ob, mat_, 0, 2, 60)


def apply_mods(o):
    bpy.context.view_layer.objects.active = o
    for m in list(o.modifiers):
        try:
            bpy.ops.object.modifier_apply(modifier=m.name)
        except Exception as e:
            print('apply fail', o.name, m.name, e)


def boolean(target, cutter, op='DIFFERENCE', apply=True, remove_cutter=True):
    md = target.modifiers.new('Bool', 'BOOLEAN')
    md.operation = op
    md.object = cutter
    md.solver = 'EXACT'
    if apply:
        bpy.context.view_layer.objects.active = target
        # move bool first so bevel applies after
        while target.modifiers[0].name != md.name:
            bpy.ops.object.modifier_move_up(modifier=md.name)
        bpy.ops.object.modifier_apply(modifier=md.name)
    if remove_cutter:
        bpy.data.objects.remove(cutter)


def subdiv(o, levels=2):
    md = o.modifiers.new('Subd', 'SUBSURF')
    md.levels = levels
    md.render_levels = levels
    return md


def solidify(o, t, offset=-1):
    md = o.modifiers.new('Solid', 'SOLIDIFY')
    md.thickness = t
    md.offset = offset
    return md


def tag(o, **kw):
    for k, v in kw.items():
        o[k] = v
    return o


def export_glb(path, objects=None, draco=False, **kw):
    bpy.ops.object.select_all(action='DESELECT')
    if objects:
        for o in objects:
            o.select_set(True)
    bpy.ops.export_scene.gltf(
        filepath=path, export_format='GLB', use_selection=bool(objects), export_apply=True,
        export_texcoords=True, export_normals=True, export_extras=True, export_yup=True,
        export_lights=False, export_cameras=False, export_image_format='WEBP', export_image_quality=88,
        export_draco_mesh_compression_enable=draco, **kw)


def import_ph(name, loc, rot=0.0, scale=1.0, tagname=None):
    """Import a Poly Haven glTF, parent under an empty at loc (blender coords)."""
    path = os.path.join(ROOT, 'assets_src', 'models', name, name + '.gltf')
    if not os.path.exists(path):
        print('missing', name); return None
    before = set(bpy.data.objects)
    imgs0 = set(bpy.data.images)
    bpy.ops.import_scene.gltf(filepath=path)
    new = [o for o in bpy.data.objects if o not in before]
    _rgb_images([i for i in bpy.data.images if i not in imgs0])
    root = empty('PH_' + name + f'_{len(before)}', loc)
    for o in new:
        if o.parent is None:
            o.parent = root
    root.rotation_euler = (0, 0, rot)
    root.scale = (scale, scale, scale)
    if tagname: tag(root, prop=tagname)
    return root


def _rgb_images(imgs):
    """The WebP exporter cannot write 1-channel images (greyscale PNGs some downloads ship): copy them into RGB."""
    import numpy as np
    for img in imgs:
        try:
            img.pixels[0]                      # images load lazily; depth is only known once loaded
        except Exception:
            continue
        if img.depth not in (8, 16):           # 8 = grey, 16 = grey+alpha (byte buffers report channels=4)
            continue
        w, h = img.size
        rgba = np.empty(w * h * 4, np.float32); img.pixels.foreach_get(rgba)
        rgba = rgba.reshape(-1, 4)
        if img.depth == 8:
            rgba[:, 3] = 1.0
        rgb = bpy.data.images.new(img.name + '_rgb', w, h, alpha=img.depth == 16)
        rgb.colorspace_settings.name = img.colorspace_settings.name
        rgb.pixels.foreach_set(rgba.ravel()); rgb.pack()
        img.user_remap(rgb)
        print('RGB-FIXED', img.name, img.depth, '->', rgb.depth)


def import_glb(rel, loc, rot=0.0, scale=1.0, drop=(), name=None, pre=None):
    """Import a downloaded model (assets_src/<rel>, e.g. Sketchfab GLB), drop unwanted parts by name, then sit it
    at loc: footprint centred on loc.xy, lowest point at loc.z. Downloads come in any unit and pivot."""
    path = os.path.join(ROOT, 'assets_src', rel)
    if not os.path.exists(path):
        print('missing', rel); return None
    before = set(bpy.data.objects)
    imgs0 = set(bpy.data.images)
    bpy.ops.import_scene.gltf(filepath=path)
    new = [o for o in bpy.data.objects if o not in before]
    _rgb_images([i for i in bpy.data.images if i not in imgs0])
    for o in [o for o in new if any(d in o.name for d in drop)]:
        new.remove(o); bpy.data.objects.remove(o, do_unlink=True)
    if pre:
        bpy.context.view_layer.update()
        pre(new)                               # pose parts in the model's own space (close a lid, open a door)
    root = empty(name or ('SK_' + os.path.splitext(os.path.basename(path))[0]), (0, 0, 0))
    for o in new:
        if o.parent is None:
            o.parent = root
    root.rotation_euler = (0, 0, rot)
    root.scale = (scale, scale, scale)
    bpy.context.view_layer.update()
    pts = [o.matrix_world @ Vector(c) for o in new if o.type == 'MESH' for c in o.bound_box]
    mn = Vector([min(p[i] for p in pts) for i in range(3)]); mx = Vector([max(p[i] for p in pts) for i in range(3)])
    root.location = (loc[0] - (mn.x + mx.x) / 2, loc[1] - (mn.y + mx.y) / 2, loc[2] - mn.z)
    print('PLACED', root.name, 'size', tuple(round(v, 3) for v in (mx - mn)))
    return root
