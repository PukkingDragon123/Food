"""The main-menu café: a sunlit window corner of a small Japanese kissaten.
run: blender -b --factory-startup --python tools/blender/build_cafe.py  -> public/assets/models/cafe.glb

Coordinates: Blender Z-up metres. The window wall's inside face is the plane y = WY; the room is y < WY.
Dark oak wainscot below hand-troweled plaster, a paned oak window with sheer café curtains, a shelf
of ceramics, a brass-and-enamel pendant, and a round table set with Poly Haven (CC0) desserts and a tea
set. Empties tag where Hana sleeps and where the camera starts and pushes in.
"""
import sys, os, math
sys.path.insert(0, os.path.dirname(__file__))
import bpy, bmesh
from mathutils import Vector, Matrix
from blib import *
from craft import slab, sweep, rrect, vcolor, jitter

reset()
OUT = os.path.join(ROOT, 'public', 'assets', 'models', 'cafe.glb')
WY, H = 1.0, 2.7
WX0, WX1, WZ0, WZ1 = -0.86, 0.86, 0.92, 2.18      # window opening
TOP = 0.72                                         # table top height

M = dict(
    plaster=mat('Wall', (0.94, 0.905, 0.84), 0.85, tex=None),        # the same hand-trowelled finish as the flat (surfaces.js)
    wains=mat('CafeWainscot', tex='oak_veneer_01', normal=0.6, tint=(0.44, 0.31, 0.23)),
    floor=mat('CafeFloor', tex='wood_floor', normal=0.8, tint=(0.82, 0.7, 0.58)),
    frame=mat('CafeWindowOak', tex='oak_veneer_01', normal=0.5, tint=(0.62, 0.45, 0.31)),
    sill=mat('CafeSill', tex='oak_veneer_02', normal=0.5, tint=(0.7, 0.52, 0.37)),
    glass=mat('CafeGlass', (0.9, 0.95, 0.95), 0.02, alpha=0.12),
    linen=mat('CafeCurtain', tex='linen_cream', normal=0.8),
    brass=mat('CafeBrass', (0.78, 0.6, 0.33), 0.26, 1.0),
    enamel=mat('CafeShadeEnamel', (0.16, 0.24, 0.2), 0.32, coat=0.6, coat_rough=0.1),
    enamel_in=mat('CafeShadeInside', (0.95, 0.93, 0.88), 0.4),
    bulb=mat('BulbWarm', (1, 0.9, 0.7), 0.3, emission=(1.0, 0.78, 0.5), emit_strength=6.0),
    cord=mat('CafeCord', (0.08, 0.07, 0.06), 0.7),
    shelf=mat('CafeShelf', tex='oak_veneer_02', normal=0.5, tint=(0.6, 0.43, 0.3)),
    ceil=mat('CafeCeiling', (0.93, 0.9, 0.84), 0.9),
    beam=mat('CafeBeam', tex='oak_veneer_01', normal=0.6, tint=(0.4, 0.28, 0.2)),
)


def import_ph(name, loc, rot=0.0, scale=(1, 1, 1), keep=None, place=None):
    """Import a Poly Haven glTF under an empty. keep: name substrings to keep. place: {substr: (x, y, rotz)}
    moves individual pieces (in the asset's own frame) before the whole group is placed."""
    path = os.path.join(ROOT, 'assets_src', 'models', name, name + '.gltf')
    if not os.path.exists(path):
        print('missing', name); return None
    before = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=path)
    new = [o for o in bpy.data.objects if o not in before]
    root = empty('PH_' + name, loc)
    for o in new:
        if keep and o.type == 'MESH' and not any(k in o.name for k in keep):
            bpy.data.objects.remove(o, do_unlink=True); continue
        if place and o.type == 'MESH':
            for k, (x, y, rz) in place.items():
                if k in o.name:
                    o.location = (x, y, o.location.z); o.rotation_euler = (0, 0, rz)
        if o.parent is None:
            o.parent = root
    root.rotation_euler = (0, 0, rot)
    root.scale = scale
    return root


# ------------------------------------------------------------------ room shell
floor = slab('Cafe_Floor', rrect(4.2, 3.4, 0.0, 1), 0.02, at=(0.0, -0.7, -0.02), plane='XY', mat_=M['floor'], uv=1.2)
slab('Cafe_Ceiling', rrect(4.2, 3.4, 0.0, 1), 0.02, at=(0.0, -0.7, H), plane='XY', mat_=M['ceil'], uv=1.0)
for k, x in enumerate((-1.3, -0.1, 1.1)):          # exposed beams, the warm dark of an old house
    box(f'Cafe_Beam{k}', (0.14, 3.4, 0.16), (x - 0.07, -2.4, H - 0.16), M['beam'], bevel=0.01)
# window wall with the opening, plaster above the wainscot
wall_out = [(-2.1, 0.0), (2.1, 0.0), (2.1, H), (-2.1, H)]
hole = [(WX0, WZ0), (WX1, WZ0), (WX1, WZ1), (WX0, WZ1)][::-1]
slab('Cafe_WallBack', wall_out, 0.14, at=(0.0, WY, 0.0), plane='XZ', mat_=M['plaster'], holes=[hole], uv=1.4)
# side wall (left) and a short return on the right so the corner reads as a room
slab('Cafe_WallLeft', [(-2.4, 0.0), (WY, 0.0), (WY, H), (-2.4, H)], 0.14, at=(-2.1, 0.0, 0.0), plane='YZ', mat_=M['plaster'], uv=1.4)
# wainscot: vertical boards with a capping rail, below the sill and along the left wall
WZ = 0.86
import random
random.seed(7)
def shift_uv(o):
    # every board cut from a different part of the plank: no repeating grain
    du, dv = random.random(), random.random()
    if not o.data.uv_layers: return
    for l in o.data.uv_layers.active.data:
        l.uv = (l.uv[0] + du, l.uv[1] + dv)
def beadboard(name, length, n, to_world, mat_):
    """One continuous tongue-and-groove panel: flat boards with a small V-groove at each joint, so no light can
    leak between separate pieces. Every board is its own UV island with an offset, so the grain never repeats."""
    bm = bmesh.new()
    uvl = bm.loops.layers.uv.new('UVMap')
    w, g, d, T = length / n, 0.0032, 0.0026, 0.8          # board width, groove half-width, groove depth, texture tile (m)
    for i in range(n):
        x0, x1 = i * w, (i + 1) * w
        du, dv = random.random(), random.random()
        lean = random.uniform(-0.0006, 0.0006)             # boards are never perfectly coplanar
        prof = [(x0, d), (x0 + g, lean), (x1 - g, lean * 0.6), (x1, d)]
        for (sa, ta), (sb, tb) in zip(prof, prof[1:]):
            corners = [(sa, ta, 0.0), (sb, tb, 0.0), (sb, tb, WZ), (sa, ta, WZ)]
            f = bm.faces.new([bm.verts.new(to_world(*c)) for c in corners])
            for lp, (s_, _, z_) in zip(f.loops, corners):
                lp[uvl].uv = (s_ / T + du, z_ / T + dv)
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me); bm.free()
    o = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(o)
    o.data.materials.append(mat_)
    return o


# back wall: boards face the room (-y), grooves recess toward the wall
beadboard('Cafe_Wainscot_back', 4.2, 18, lambda s_, t, z: (-2.1 + s_, WY - 0.016 + t, z), M['wains'])
# left wall: boards face +x
beadboard('Cafe_Wainscot_left', WY + 2.4, 16, lambda s_, t, z: (-2.1 + 0.016 - t, -2.4 + s_, z), M['wains'])
cap = [(0.0, 0.0), (0.034, 0.0), (0.038, 0.006), (0.036, 0.014), (0.03, 0.02), (0.0, 0.022)]
sweep('Cafe_WainscotCap', [(-2.1, WY - 0.018, WZ), (2.1, WY - 0.018, WZ)], [(-s, t) for s, t in cap], M['wains'], up=(0, 0, 1))
sweep('Cafe_WainscotCapL', [(-2.082, -2.4, WZ), (-2.082, WY, WZ)], cap, M['wains'], up=(0, 0, 1))
skirt = [(0.0, 0.0), (0.016, 0.0), (0.016, 0.07), (0.01, 0.08), (0.0, 0.082)]
sweep('Cafe_Skirting', [(-2.1, WY - 0.036, 0.0), (2.1, WY - 0.036, 0.0)], [(-s, t) for s, t in skirt], M['wains'], up=(0, 0, 1))

# ------------------------------------------------------------------ the window: oak frame, mullions, sill
FR = [(0.0, 0.0), (0.07, 0.0), (0.07, 0.03), (0.062, 0.036), (0.062, 0.12), (0.0, 0.12)]
sweep('Cafe_WinFrame', [(WX0, WY, WZ0), (WX1, WY, WZ0), (WX1, WY, WZ1), (WX0, WY, WZ1)], FR, M['frame'], closed=True, up=(0, 1, 0))
MU = [(-0.018, 0.0), (0.018, 0.0), (0.018, 0.05), (0.012, 0.058), (-0.012, 0.058), (-0.018, 0.05)]
for k, x in enumerate((-0.29, 0.29)):
    sweep(f'Cafe_WinMullion{k}', [(x, WY + 0.03, WZ0 + 0.07), (x, WY + 0.03, WZ1 - 0.07)], MU, M['frame'], up=(0, -1, 0))
sweep('Cafe_WinTransom', [(WX0 + 0.07, WY + 0.03, 1.56), (WX1 - 0.07, WY + 0.03, 1.56)], MU, M['frame'], up=(0, -1, 0))
g = slab('Cafe_WinGlass', rrect(WX1 - WX0 - 0.1, WZ1 - WZ0 - 0.1, 0.0, 1), 0.004, at=(0.0, WY + 0.06, (WZ0 + WZ1) / 2), plane='XZ', mat_=M['glass'])
tag(g, glass='clear')
sill = [(0.0, 0.0), (0.2, 0.0), (0.205, 0.006), (0.205, 0.026), (0.2, 0.032), (0.0, 0.032)]
sweep('Cafe_WinSill', [(WX0 - 0.09, WY + 0.04, WZ0 - 0.032), (WX1 + 0.09, WY + 0.04, WZ0 - 0.032)], [(-s, t) for s, t in sill], M['sill'], up=(0, 0, 1))

# café curtains: sheer linen on a brass rod across the transom, parted in the middle
tube('Cafe_CurtainRod', [(WX0 + 0.02, WY - 0.03, 1.58), (WX1 - 0.02, WY - 0.03, 1.58)], 0.0065, M['brass'])
for xx in (WX0 + 0.02, WX1 - 0.02):
    lathe(f'Cafe_RodFinial{xx:+.2f}', [(0, 0), (0.011, 0), (0.014, 0.008), (0.011, 0.018), (0.006, 0.024), (0, 0.026)], (0, 0, 0), M['brass'], steps=20).matrix_world = \
        Matrix.Translation((xx, WY - 0.03, 1.58)) @ Matrix.Rotation(math.pi / 2 * (1 if xx > 0 else -1), 4, 'Y')


def curtain(name, x0, x1, y, ztop, zbot, material, folds=8, depth=0.02, gather=0.0):
    """Pleated panel: sine folds, gathered top, soft hem; gather pulls the hem toward one side."""
    bm = bmesh.new()
    nu, nv = folds * 8, 22
    rows = []
    for j in range(nv + 1):
        v = j / nv
        z = zbot + (ztop - zbot) * v
        row = []
        for i in range(nu + 1):
            u = i / nu
            amp = depth * (0.55 + 0.45 * v) * (1 + 0.18 * math.sin(u * 6.1 + 1.3))
            off = math.sin(u * folds * 2 * math.pi) * amp
            hem = (0.05 - v) * 0.06 if v < 0.05 else 0.0
            a = x0 + (x1 - x0) * u
            a += gather * (1 - v) ** 2 * (u - 0.5) * (x1 - x0) * -0.25
            row.append(bm.verts.new((a, y + off + hem, z)))
        rows.append(row)
    for j in range(nv):
        for i in range(nu):
            bm.faces.new((rows[j][i], rows[j][i + 1], rows[j + 1][i + 1], rows[j + 1][i]))
    o = mesh_obj(name, bm)
    me = o.data
    me.uv_layers.new(name='UVMap')
    uv = me.uv_layers[0].data
    for p in me.polygons:
        for li in p.loop_indices:
            co = me.vertices[me.loops[li].vertex_index].co
            uv[li].uv = (co.x * 1.6, co.z * 1.6)
    o.data.materials.append(material)
    for p in me.polygons:
        p.use_smooth = True
    tag(o, cloth='curtain')
    return o


curtain('Curtain_CafeL', WX0 + 0.04, -0.4, WY - 0.032, 1.57, WZ0 + 0.01, M['linen'], folds=6, depth=0.02, gather=0.75)
curtain('Curtain_CafeR', 0.4, WX1 - 0.04, WY - 0.032, 1.57, WZ0 + 0.01, M['linen'], folds=6, depth=0.02, gather=-0.75)

# ------------------------------------------------------------------ pendant: green enamel shade on a cloth cord
PX, PY, PZ = 0.04, 0.44, 1.56
tube('Cafe_PendantCord', [(PX, PY, H - 0.01), (PX, PY, PZ + 0.07)], 0.0028, M['cord'])
lathe('Cafe_PendantCanopy', [(0, 0), (0.05, 0), (0.05, 0.012), (0.035, 0.025), (0, 0.025)], (PX, PY, H - 0.025), M['brass'], steps=32)
shade = [(0.0, 0.17), (0.018, 0.17), (0.02, 0.15), (0.03, 0.135), (0.07, 0.11), (0.13, 0.06), (0.16, 0.02), (0.168, 0.0), (0.165, -0.004)]
lathe('Cafe_PendantShade', shade, (PX, PY, PZ - 0.1), M['enamel'], steps=64)
lathe('Cafe_PendantShadeIn', [(0.163, -0.002), (0.155, 0.018), (0.125, 0.056), (0.066, 0.104), (0.026, 0.13), (0.0, 0.14)], (PX, PY, PZ - 0.1), M['enamel_in'], steps=64)
lathe('Cafe_PendantSocket', [(0, 0), (0.016, 0), (0.016, 0.04), (0.012, 0.045), (0, 0.045)], (PX, PY, PZ - 0.02), M['brass'], steps=24)
lathe('Cafe_PendantBulb', [(0, 0), (0.012, 0.004), (0.026, 0.024), (0.03, 0.045), (0.022, 0.07), (0.012, 0.08), (0, 0.08)], (PX, PY, PZ - 0.1), M['bulb'], steps=32).rotation_euler = (math.pi, 0, 0)

# ------------------------------------------------------------------ shelf of ceramics on the left wall
box('Cafe_Shelf', (0.2, 1.1, 0.03), (-2.08, -0.65, 1.46), M['shelf'], bevel=0.005)
for k, yy in enumerate((-0.55, 0.35)):
    sweep(f'Cafe_ShelfBracket{k}', [(-2.08, yy, 1.30), (-2.08, yy, 1.46), (-1.92, yy, 1.46)], [(-0.006, 0.0), (0.006, 0.0), (0.006, 0.012), (-0.006, 0.012)], M['brass'], up=(0, 1, 0))
import_ph('jug_01', (-1.98, -0.42, 1.49), rot=1.2, scale=(0.75,) * 3)
import_ph('wooden_bowl_01', (-1.97, 0.02, 1.49), rot=0.3, scale=(0.6,) * 3)
import_ph('ceramic_vase_01', (-1.98, 0.3, 1.49), rot=0.0, scale=(0.42,) * 3)
import_ph('potted_plant_02', (1.55, 0.55, 0.0), rot=2.4, scale=(1.0,) * 3)
import_ph('ceramic_vase_01', (-0.62, WY + 0.0, WZ0), rot=0.7, scale=(0.3,) * 3)    # a little vase on the sill
for nm, x, sc, ro in (('potted_plant_01', 0.03, 0.24, 0.4), ('potted_plant_04', 0.5, 0.16, 1.9)):     # greenery against the light
    pr = import_ph(nm, (0.0, 0.0, 0.0), rot=ro)
    if pr:
        bpy.context.view_layer.update()
        ms = [o for o in pr.children_recursive if o.type == 'MESH']
        cs = [o.matrix_world @ Vector(c) for o in ms for c in o.bound_box]
        k = sc / (max(c.z for c in cs) - min(c.z for c in cs))
        print('SILL', nm, [round(max(c[i] for c in cs) - min(c[i] for c in cs), 3) for i in range(3)], [m.name for o in ms for m in o.data.materials])
        pr.scale = (k,) * 3; pr.location = (x, WY - 0.05, WZ0 - k * min(c.z for c in cs))

# ------------------------------------------------------------------ the table and its desserts
import_ph('round_wooden_table_01', (0.05, 0.4, 0.0), rot=0.4, scale=(0.6, 0.6, TOP / 1.004))
# (the middle of the table stays clear: the game sets its own finished dishes there, see cafe.js)
import_ph('tea_set_01', (0.0, 0.0, TOP), keep=['teapot_01'], place={'teapot_01': (0.21, 0.66, 2.3)})
import_ph('tea_set_01', (0.0, 0.0, TOP), keep=['saucer_circular_04', 'cup_small_01'], place={'saucer_circular_04': (0.22, 0.27, 0.0), 'cup_small_01': (0.22, 0.27, 0.9)})
import_ph('tea_set_01', (0.0, 0.0, TOP), keep=['plate_large_square_01'], place={'plate_large_square_01': (0.31, 0.47, 0.45)})
import_ph('croissant', (0.31, 0.47, TOP + 0.017), rot=0.9, scale=(0.62,) * 3)

# ------------------------------------------------------------------ anchors for the game
for nm, loc in (('Cafe_HanaSpot', (-0.25, 0.25, TOP)), ('Cafe_HanaLook', (-0.12, 0.49, TOP + 0.05)),
                ('Cafe_Cam', (0.62, -0.92, 1.14)), ('Cafe_CamTarget', (-0.06, 0.46, 0.84)),
                ('Cafe_CamPush', (0.12, -0.12, 0.98)), ('Cafe_CamPushTarget', (-0.14, 0.42, 0.78)),
                ('Cafe_SunTarget', (0.0, 0.4, TOP))):
    empty(nm, loc)

bpy.ops.wm.save_as_mainfile(filepath=os.path.join(ROOT, 'assets_src', 'cafe.blend'))
export_glb(OUT)
print('CAFE written', OUT)
