"""Hand-modeling helpers on top of blib: profile sweeps, lofts, outlined slabs with holes,
planar decal UVs, organic jitter, joins. Everything Z-up, meters."""
import bpy, bmesh, math, os, random
from mathutils import Vector, Matrix, noise
from blib import link, link_parent, mat, _finish, box_uv, mesh_obj, apply_mods, tag, img, ROOT

DECALS = os.path.join(ROOT, 'assets_src', 'decals')
PLANES = {
    'XY': (Vector((1, 0, 0)), Vector((0, 1, 0)), Vector((0, 0, 1))),
    'XZ': (Vector((1, 0, 0)), Vector((0, 0, 1)), Vector((0, 1, 0))),   # front faces -Y, extrudes toward +Y (into the wall)
    'YZ': (Vector((0, 1, 0)), Vector((0, 0, 1)), Vector((1, 0, 0))),
    'ZY': (Vector((0, -1, 0)), Vector((0, 0, 1)), Vector((-1, 0, 0))),
}


# ------------------------------------------------------------------ 2D outlines
def rrect(w, h, r, seg=5, cx=0.0, cy=0.0, radii=None):
    """Rounded rectangle, CCW from +x/+y corner. radii=(tr, tl, bl, br) for per-corner radius."""
    rs = radii or (r, r, r, r)
    pts = []
    corners = [((w / 2, h / 2), 0), ((-w / 2, h / 2), 90), ((-w / 2, -h / 2), 180), ((w / 2, -h / 2), 270)]
    for ((x, y), a0), rr in zip(corners, rs):
        rr = min(rr, w / 2 - 1e-5, h / 2 - 1e-5)
        sx, sy = (-1 if x > 0 else 1), (-1 if y > 0 else 1)
        ccx, ccy = x + sx * rr, y + sy * rr
        if rr < 1e-5:
            pts.append((cx + x, cy + y)); continue
        for i in range(seg + 1):
            a = math.radians(a0 + 90 * i / seg)
            pts.append((cx + ccx + rr * math.cos(a), cy + ccy + rr * math.sin(a)))
    return pts


def circle2(r, n=32, cx=0.0, cy=0.0, a0=0.0):
    return [(cx + r * math.cos(a0 + i * math.tau / n), cy + r * math.sin(a0 + i * math.tau / n)) for i in range(n)]


def resample(pts, step):
    """Densify a closed outline so it can bend/jitter smoothly."""
    out = []
    n = len(pts)
    for i in range(n):
        a, b = Vector(pts[i]), Vector(pts[(i + 1) % n])
        k = max(1, int((b - a).length / step))
        for j in range(k):
            p = a.lerp(b, j / k); out.append((p.x, p.y))
    return out


# ------------------------------------------------------------------ solids
def slab(name, outline, depth, at=(0, 0, 0), plane='XY', mat_=None, bevel=0.0, segs=3, parent=None,
         uv=None, smooth=40, holes=(), angle=40):
    """Extrude a 2D outline (optionally with holes) by depth along the plane normal."""
    U, V, W = PLANES[plane]
    o = Vector(at)
    bm = bmesh.new()
    loops = [outline] + list(holes)
    edges = []
    for lp in loops:
        vs = [bm.verts.new(o + U * p[0] + V * p[1]) for p in lp]
        for i in range(len(vs)):
            edges.append(bm.edges.new((vs[i], vs[(i + 1) % len(vs)])))
    if holes:
        res = bmesh.ops.triangle_fill(bm, use_beauty=True, use_dissolve=True, edges=edges)
        faces = [f for f in res['geom'] if isinstance(f, bmesh.types.BMFace)]
    else:
        faces = [bm.faces.new(bm.verts[:])]
    ext = bmesh.ops.extrude_face_region(bm, geom=faces)
    nv = [g for g in ext['geom'] if isinstance(g, bmesh.types.BMVert)]
    bmesh.ops.translate(bm, verts=nv, vec=W * depth)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    ob = mesh_obj(name, bm)
    if parent is not None:
        link_parent(ob, parent)
    _finish(ob, mat_, 0, segs, smooth)
    if bevel > 0:
        md = ob.modifiers.new('Bevel', 'BEVEL'); md.width = bevel; md.segments = segs
        md.limit_method = 'ANGLE'; md.angle_limit = math.radians(angle); md.harden_normals = True
    box_uv(ob, uv or 0.5)
    return ob


def sweep(name, path, profile, mat_=None, closed=False, up=(0, 0, 1), parent=None, caps=True,
          smooth=40, uv=0.5, scale_fn=None):
    """Sweep a closed 2D profile [(s, t)] along a polyline. s runs along (tangent x up), t along up.
    Mitred corners keep molding widths constant around bends."""
    P = [Vector(p) for p in path]
    n = len(P)
    upv = Vector(up).normalized()
    bm = bmesh.new()
    rings = []
    for i in range(n):
        if closed:
            tin = (P[i] - P[i - 1]).normalized(); tout = (P[(i + 1) % n] - P[i]).normalized()
        else:
            tin = (P[i] - P[i - 1]).normalized() if i > 0 else (P[1] - P[0]).normalized()
            tout = (P[i + 1] - P[i]).normalized() if i < n - 1 else tin
        t = tin + tout
        t = t.normalized() if t.length > 1e-6 else tout
        u = upv - t * upv.dot(t)
        u = u.normalized() if u.length > 1e-6 else Vector((0, 0, 1))
        side = t.cross(u).normalized()
        miter = 1.0 / max(0.3, tin.dot(t))
        k = scale_fn(i / max(1, n - 1)) if scale_fn else 1.0
        rings.append([bm.verts.new(P[i] + side * (s * miter * k) + u * (tt * k)) for (s, tt) in profile])
    m = len(profile)
    segs = n if closed else n - 1
    for i in range(segs):
        r0, r1 = rings[i], rings[(i + 1) % n]
        for j in range(m):
            jj = (j + 1) % m
            try:
                bm.faces.new((r0[j], r0[jj], r1[jj], r1[j]))
            except ValueError:
                pass
    if caps and not closed:
        bm.faces.new(rings[0][::-1]); bm.faces.new(rings[-1])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    ob = mesh_obj(name, bm)
    if parent is not None:
        link_parent(ob, parent)
    _finish(ob, mat_, 0, 2, smooth)
    box_uv(ob, uv)
    return ob


def loft(name, sections, mat_=None, parent=None, cap_bottom=True, cap_top=False, smooth=60, uv=0.5,
         plane='XY', at=(0, 0, 0), hole_bottom=None):
    """Connect same-count 2D outlines placed at heights: sections=[(outline, z)]."""
    U, V, W = PLANES[plane]
    o = Vector(at)
    bm = bmesh.new()
    rings = [[bm.verts.new(o + U * p[0] + V * p[1] + W * z) for p in pts] for pts, z in sections]
    m = len(rings[0])
    for a, b in zip(rings[:-1], rings[1:]):
        for j in range(m):
            jj = (j + 1) % m
            bm.faces.new((a[j], a[jj], b[jj], b[j]))
    if cap_bottom:
        if hole_bottom is not None:
            # annulus to an inner ring (drain opening)
            pts, z = hole_bottom
            inner = [bm.verts.new(o + U * p[0] + V * p[1] + W * z) for p in pts]
            res = bmesh.ops.bridge_loops(bm, edges=[e for e in bm.edges if all(v in rings[0] for v in e.verts)] +
                                         _ring_edges(bm, inner))
        else:
            bm.faces.new(rings[0][::-1])
    if cap_top:
        bm.faces.new(rings[-1])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    ob = mesh_obj(name, bm)
    if parent is not None:
        link_parent(ob, parent)
    _finish(ob, mat_, 0, 2, smooth)
    box_uv(ob, uv)
    return ob


def _ring_edges(bm, vs):
    return [bm.edges.new((vs[i], vs[(i + 1) % len(vs)])) for i in range(len(vs))]


def shell(ob, t, offset=-1.0):
    md = ob.modifiers.new('Shell', 'SOLIDIFY'); md.thickness = t; md.offset = offset
    md.use_even_offset = True
    return md


def bevel_mod(ob, w, segs=3, angle=40, profile=0.5):
    md = ob.modifiers.new('Bevel', 'BEVEL'); md.width = w; md.segments = segs
    md.limit_method = 'ANGLE'; md.angle_limit = math.radians(angle); md.harden_normals = True; md.profile = profile
    return md


def subsurf(ob, lv=2):
    md = ob.modifiers.new('Subsurf', 'SUBSURF'); md.levels = lv; md.render_levels = lv
    return md


# ------------------------------------------------------------------ surface character
def jitter(ob, amp, scale=0.08, seed=0.0, axis=None):
    """Low-frequency organic displacement (handmade wobble). Apply after modifiers."""
    apply_mods(ob)
    me = ob.data
    for v in me.vertices:
        p = v.co * (1.0 / scale) + Vector((seed, seed * 1.7, seed * 2.3))
        d = Vector((noise.noise(p), noise.noise(p + Vector((5.2, 1.3, 2.8))), noise.noise(p + Vector((1.7, 9.2, 3.1)))))
        if axis is not None:
            d = Vector(axis) * d.x
        v.co += d * amp
    me.update()
    return ob


def crown(ob, axis_u, axis_n, half, amt):
    """Bulge a panel: offset along axis_n by amt*(1-(u/half)^2) — fridge doors, cushion faces."""
    apply_mods(ob)
    U, N = Vector(axis_u), Vector(axis_n)
    c = sum((v.co for v in ob.data.vertices), Vector()) / max(1, len(ob.data.vertices))
    for v in ob.data.vertices:
        u = (v.co - c).dot(U) / half
        v.co += N * amt * max(0.0, 1 - u * u)
    ob.data.update()


def vcolor(ob, rgb_fn, name='Color'):
    """Per-face-island color variation (tile glaze, ceramic batches)."""
    me = ob.data
    if name not in me.color_attributes:
        me.color_attributes.new(name, 'BYTE_COLOR', 'CORNER')
    ca = me.color_attributes[name]
    for p in me.polygons:
        c = rgb_fn(p)
        for li in p.loop_indices:
            ca.data[li].color = (c[0], c[1], c[2], 1.0)


def planar_uv(ob, origin, u_axis, v_axis, size):
    """Map world rect origin + u*U + v*V (size=(w,h)) to UV 0..1 — decals and printed panels."""
    me = ob.data
    if not me.uv_layers:
        me.uv_layers.new(name='UVMap')
    uvd = me.uv_layers[0].data
    mw = ob.matrix_world
    O, U, V = Vector(origin), Vector(u_axis), Vector(v_axis)
    for li, lp in enumerate(me.loops):
        p = mw @ me.vertices[lp.vertex_index].co - O
        uvd[li].uv = (p.dot(U) / size[0], p.dot(V) / size[1])


def decal_mat(name, file, rough=0.45, metal=0.0, coat=0.0):
    """Opaque printed texture material (control panels, labels)."""
    if name in bpy.data.materials:
        return bpy.data.materials[name]
    m = mat(name, (1, 1, 1), rough, metal, coat=coat)
    nt = m.node_tree
    bsdf = next(n for n in nt.nodes if n.type == 'BSDF_PRINCIPLED')
    tex = nt.nodes.new('ShaderNodeTexImage')
    tex.image = img(os.path.join(DECALS, file))
    tex.extension = 'EXTEND'
    nt.links.new(tex.outputs['Color'], bsdf.inputs['Base Color'])
    return m


def vcol_mat(name, color, rough, tex=None, normal=1.0, metal=0.0, coat=0.0):
    """Material whose base color is multiplied by the 'Color' attribute (exported as COLOR_0)."""
    if name in bpy.data.materials:
        return bpy.data.materials[name]
    m = mat(name, color, rough, metal, tex=tex, normal=normal, coat=coat)
    nt = m.node_tree
    bsdf = next(n for n in nt.nodes if n.type == 'BSDF_PRINCIPLED')
    src = bsdf.inputs['Base Color'].links[0].from_socket if bsdf.inputs['Base Color'].links else None
    ca = nt.nodes.new('ShaderNodeVertexColor'); ca.layer_name = 'Color'
    mix = nt.nodes.new('ShaderNodeMix'); mix.data_type = 'RGBA'; mix.blend_type = 'MULTIPLY'
    mix.inputs['Factor'].default_value = 1.0
    if src is not None:
        nt.links.new(src, mix.inputs['A'])
    else:
        mix.inputs['A'].default_value = (*color, 1.0)
    nt.links.new(ca.outputs['Color'], mix.inputs['B'])
    nt.links.new(mix.outputs['Result'], bsdf.inputs['Base Color'])
    return m


# ------------------------------------------------------------------ assembly
def join(objs, name, parent=None):
    """Join meshes (modifiers applied) into one draw call; keeps materials."""
    objs = [o for o in objs if o is not None and o.type == 'MESH']
    if not objs:
        return None
    for o in objs:
        apply_mods(o)
    base = objs[0]
    mws = {o: o.matrix_world.copy() for o in objs}
    with bpy.context.temp_override(active_object=base, object=base, selected_editable_objects=objs, selected_objects=objs):
        bpy.ops.object.join()
    base.name = name
    base.data.name = name
    if parent is not None:
        link_parent(base, parent)
    return base


def origin_to(ob, world_pt):
    """Move object origin to a world point without moving geometry (hinge pivots)."""
    mw = ob.matrix_world.copy()
    local = mw.inverted() @ Vector(world_pt)
    ob.data.transform(Matrix.Translation(-local))
    ob.matrix_world = mw @ Matrix.Translation(local)


def screw(name, at, normal=(0, -1, 0), r=0.0028, mat_=None, parent=None):
    """Pan-head Phillips screw: domed head with a real cross recess."""
    from blib import lathe
    prof = [(0, 0), (r, 0), (r, r * 0.25), (r * 0.8, r * 0.6), (r * 0.35, r * 0.75), (0, 0.76 * r)]
    s = lathe(name, prof, (0, 0, 0), mat_, steps=16)
    bm = bmesh.new(); bm.from_mesh(s.data)
    for v in bm.verts:
        x, y, z = v.co
        if z > r * 0.45 and (abs(x) < r * 0.16 or abs(y) < r * 0.16) and math.hypot(x, y) < r * 0.62:
            v.co.z -= r * 0.4
    bm.to_mesh(s.data); bm.free()
    n = Vector(normal).normalized()
    s.matrix_world = Matrix.Translation(Vector(at)) @ Vector((0, 0, 1)).rotation_difference(n).to_matrix().to_4x4()
    if parent is not None:
        link_parent(s, parent)
    return s


def bar_pull(name, a, b, standoff=0.03, r=0.0055, mat_=None, parent=None, axis=(0, -1, 0)):
    """D-shaped bar handle with turned standoff posts and rounded bends."""
    from blib import tube, lathe
    A, Bv, N = Vector(a), Vector(b), Vector(axis).normalized()
    d = (Bv - A)
    L = d.length; t = d.normalized()
    rb = min(0.012, standoff * 0.45)
    pts = [A, A + N * (standoff - rb), A + N * standoff + t * rb, Bv + N * standoff - t * rb, Bv + N * (standoff - rb), Bv]
    parts = [tube(name + '_bar', [tuple(p) for p in pts], r, mat_, res=10, bevel_res=4)]
    for i, p in enumerate((A, Bv)):
        rose = lathe(f'{name}_rose{i}', [(0, 0), (r * 1.9, 0), (r * 1.9, r * 0.5), (r * 1.4, r * 1.2), (r * 1.05, r * 2.0), (0, r * 2.0)], (0, 0, 0), mat_, steps=20)
        rose.matrix_world = Matrix.Translation(p) @ Vector((0, 0, 1)).rotation_difference(N).to_matrix().to_4x4()
        parts.append(rose)
    return join(parts, name, parent)


def text_mesh(name, s, font_file, size, depth, at, rot=(math.pi / 2, 0, 0), mat_=None, align='CENTER', parent=None, res=None):
    """Raised lettering (embossed logos, cast markings)."""
    cu = bpy.data.curves.new(name + '_t', 'FONT')
    cu.body = s
    cu.font = bpy.data.fonts.load(os.path.join(ROOT, 'assets_src', 'fonts', font_file), check_existing=True)
    cu.size = size; cu.extrude = depth / 2; cu.align_x = align; cu.align_y = 'CENTER'
    cu.bevel_depth = min(depth * 0.3, size * 0.02); cu.bevel_resolution = 1
    if res: cu.resolution_u = res; cu.bevel_depth = 0
    ob = bpy.data.objects.new(name, cu)
    link(ob)
    ob.location = at; ob.rotation_euler = rot
    me = bpy.data.meshes.new_from_object(ob.evaluated_get(bpy.context.evaluated_depsgraph_get()))
    mw = ob.matrix_world.copy()
    bpy.data.objects.remove(ob)
    o2 = bpy.data.objects.new(name, me); link(o2)
    o2.matrix_world = mw
    if parent is not None:
        link_parent(o2, parent)
    if not me.uv_layers:
        me.uv_layers.new(name='UVMap')
    return _finish(o2, mat_, 0, 2, 30)


def array_objs(make, n):
    return [make(i) for i in range(n)]
