"""Build the Crumbcraft 1DK Japanese apartment in Blender and export GLB.
run: blender -b --factory-startup --python tools/blender/build_apartment.py
Coordinates: Blender Z-up meters. DK room x0..3.4 y0..3.2, main room x3.4..7.0, balcony x7.0..8.3
"""
import sys, os, math
sys.path.insert(0, os.path.dirname(__file__))
import bpy, bmesh
from mathutils import Vector, Matrix
from blib import *
from blib import _finish

reset()
OUT = os.path.join(ROOT, 'public', 'assets', 'models', 'apartment.glb')
H = 2.4  # ceiling

# ------------------------------------------------------------------ palette
M = dict(
    wall=mat('Wall', (0.93, 0.91, 0.87), 0.85, tex=None),
    ceil=mat('Ceiling', (0.95, 0.95, 0.94), 0.9),
    floor=mat('FloorWood', tex='laminate_floor_02', normal=0.8),
    tatami=mat('Tatami', tex='tatami_mat', normal=0.9),
    genkan=mat('GenkanTile', tex='marble_01', normal=0.6),
    tile=mat('KitchenTile', tex='long_white_tiles', normal=1.0),
    cream=mat('CabinetCream', (0.86, 0.82, 0.72), 0.42),
    cream_dk=mat('CabinetCreamShadow', (0.62, 0.58, 0.5), 0.6),
    plinth=mat('Plinth', (0.18, 0.17, 0.16), 0.6),
    steel=mat('Stainless', (0.86, 0.86, 0.86), 0.32, 1.0, tex='metal_brushed', normal=0.35),
    steel_dark=mat('StainlessDark', (0.55, 0.55, 0.56), 0.4, 1.0),
    chrome=mat('Chrome', (0.92, 0.92, 0.93), 0.08, 1.0),
    alu=mat('AluminiumSash', (0.62, 0.6, 0.57), 0.35, 1.0),
    black=mat('BlackEnamel', (0.03, 0.03, 0.035), 0.35),
    blackmatte=mat('BlackMatte', (0.05, 0.05, 0.05), 0.7),
    brass=mat('BurnerBrass', (0.55, 0.42, 0.22), 0.35, 1.0),
    oak=mat('Oak', tex='white_oak_veneer', normal=0.6),
    oak2=mat('OakWarm', tex='oak_veneer_01', normal=0.6),
    plaster_sill=mat('Sill', (0.9, 0.88, 0.84), 0.5),
    glass=mat('WindowGlass', (0.9, 0.95, 0.95), 0.02, alpha=0.2),
    fridge=mat('FridgeChampagne', (0.80, 0.78, 0.74), 0.32, 0.25, coat=0.6, coat_rough=0.12),
    fridge_in=mat('FridgeInner', (0.93, 0.94, 0.95), 0.25),
    plastic_w=mat('PlasticWhite', (0.9, 0.9, 0.88), 0.35),
    plastic_g=mat('PlasticGrey', (0.4, 0.41, 0.42), 0.45),
    rubber=mat('Rubber', (0.06, 0.06, 0.06), 0.8),
    linen=mat('CurtainLinen', tex='linen_cream', normal=0.8),
    sage=mat('CurtainSage', tex='linen_sage', normal=0.8),
    towel=mat('TowelPink', tex='towel_pink', normal=1.0),
    matpink=mat('MatPink', tex='mat_pink', normal=1.0),
    duvet=mat('Duvet', tex='duvet_white', normal=1.0),
    mustard=mat('CushionMustard', tex='jersey_mustard', normal=1.0),
    indigo=mat('CushionIndigo', tex='jersey_indigo', normal=1.0),
    door=mat('DoorSteel', (0.42, 0.4, 0.37), 0.45, 0.6),
    cork=mat('Cork', (0.62, 0.45, 0.3), 0.85),
    concrete=mat('Concrete', tex='concrete_floor_02', normal=0.6),
    ac=mat('ACWhite', (0.93, 0.93, 0.91), 0.3),
    lampshade=mat('Washi', (0.97, 0.93, 0.84), 0.8, emission=(1.0, 0.82, 0.55), emit_strength=0.0),
    warmlight=mat('BulbWarm', (1, 0.9, 0.7), 0.3, emission=(1.0, 0.78, 0.5), emit_strength=6.0),
    ovenglow=mat('OvenElement', (0.2, 0.05, 0.02), 0.6, emission=(1.0, 0.35, 0.08), emit_strength=0.0),
    lcd=mat('LCD', (0.05, 0.06, 0.05), 0.2),
    paper=mat('Paper', (0.95, 0.93, 0.88), 0.9),
)


def floorplate():
    # DK wood floor (excluding genkan)
    box('Floor_DK_A', (3.4, 3.2 - 0.95, 0.02), (0, 0.95, -0.02), M['floor'], bevel=0, uv=2.0)
    box('Floor_DK_B', (3.4 - 1.3, 0.95, 0.02), (1.3, 0, -0.02), M['floor'], bevel=0, uv=2.0)
    # genkan (lowered)
    box('Floor_Genkan', (1.3, 0.95, 0.02), (0, 0, -0.14), M['genkan'], bevel=0, uv=1.2)
    box('Genkan_RiserS', (1.3, 0.02, 0.12), (0, 0.93, -0.12), M['wall'], bevel=0.002)
    box('Genkan_RiserE', (0.02, 0.95, 0.12), (1.28, 0, -0.12), M['wall'], bevel=0.002)
    box('Agarikamachi_S', (1.32, 0.06, 0.03), (0, 0.92, -0.01), M['oak2'], bevel=0.004, uv=0.8)
    box('Agarikamachi_E', (0.06, 0.95, 0.03), (1.27, 0, -0.01), M['oak2'], bevel=0.004, uv=0.8)
    # main room tatami: 2 columns x 2 rows of 1.8 x 1.6 tiles (texture tile = 2 mats)
    t = box('Floor_Tatami', (3.6, 3.2, 0.03), (3.4, 0, -0.03), M['tatami'], bevel=0)
    box_uv(t, 1.8)
    box('Tatami_Edge', (0.03, 3.2, 0.035), (3.38, 0, -0.03), M['oak2'], bevel=0.003)
    # ceiling
    box('Ceiling', (7.0, 3.2, 0.02), (0, 0, H), M['ceil'], bevel=0, uv=2.0)


def walls():
    t = 0.12
    W = M['wall']
    # north wall y 3.2..3.32 with kitchen window x0.35..1.05 z1.25..1.9
    box('Wall_N_1', (0.35 + t, t, H), (-t, 3.2, 0), W, bevel=0, uv=1.5)
    box('Wall_N_2', (0.7, t, 1.25), (0.35, 3.2, 0), W, bevel=0, uv=1.5)
    box('Wall_N_3', (0.7, t, H - 1.9), (0.35, 3.2, 1.9), W, bevel=0, uv=1.5)
    box('Wall_N_4', (7.0 - 1.05 + t, t, H), (1.05, 3.2, 0), W, bevel=0, uv=1.5)
    # south wall y -0.12..0 with entrance door x0.25..1.05 z..2.0
    box('Wall_S_1', (0.25 + t, t, H + 0.14), (-t, -t, -0.14), W, bevel=0, uv=1.5)
    box('Wall_S_2', (0.8, t, H - 2.0), (0.25, -t, 2.0), W, bevel=0, uv=1.5)
    box('Wall_S_3', (7.0 - 1.05 + t, t, H + 0.14), (1.05, -t, -0.14), W, bevel=0, uv=1.5)
    # west wall
    box('Wall_W', (t, 3.2 + 2 * t, H + 0.14), (-t, -t, -0.14), W, bevel=0, uv=1.5)
    # partition x3.35..3.45, opening y0.6..2.4 z..2.05
    box('Wall_P_1', (0.1, 0.6, H), (3.35, 0, 0), W, bevel=0.003, uv=1.5)
    box('Wall_P_2', (0.1, 1.8, H - 2.05), (3.35, 0.6, 2.05), W, bevel=0.003, uv=1.5)
    box('Wall_P_3', (0.1, 0.8, H), (3.35, 2.4, 0), W, bevel=0.003, uv=1.5)
    # partition frame (wood trim)
    box('Partition_Head', (0.12, 1.8, 0.04), (3.34, 0.6, 2.01), M['oak2'], bevel=0.003, uv=0.8)
    box('Partition_JambS', (0.12, 0.04, 2.05), (3.34, 0.56, 0), M['oak2'], bevel=0.003, uv=0.8)
    box('Partition_JambN', (0.12, 0.04, 2.05), (3.34, 2.4, 0), M['oak2'], bevel=0.003, uv=0.8)
    box('Partition_Rail', (0.12, 1.8, 0.012), (3.34, 0.6, 0), M['oak2'], bevel=0.002, uv=0.8)
    # east wall x7.0..7.12 with balcony window y0.4..2.8 z..2.05
    box('Wall_E_1', (t, 0.4 + t, H), (7.0, -t, 0), W, bevel=0, uv=1.5)
    box('Wall_E_2', (t, 2.4, H - 2.05), (7.0, 0.4, 2.05), W, bevel=0, uv=1.5)
    box('Wall_E_3', (t, 0.4 + t, H), (7.0, 2.8, 0), W, bevel=0, uv=1.5)
    # baseboards
    BB = M['plastic_w']
    def bb(name, size, at):
        box(name, size, at, BB, bevel=0.002)
    bb('Base_N_DK', (2.0, 0.012, 0.06), (0.0, 3.188, 0))
    bb('Base_W', (0.012, 2.25, 0.06), (0, 0.95, 0))
    bb('Base_S_DK', (2.3, 0.012, 0.06), (1.05, 0, 0))
    bb('Base_N_Main', (3.55, 0.012, 0.06), (3.45, 3.188, 0))
    bb('Base_S_Main', (3.55, 0.012, 0.06), (3.45, 0, 0))
    # ceiling cornice
    for nm, size, at in [('Cornice_N', (7.0, 0.015, 0.03), (0, 3.185, H - 0.03)), ('Cornice_S', (7.0, 0.015, 0.03), (0, 0, H - 0.03)),
                         ('Cornice_W', (0.015, 3.2, 0.03), (0, 0, H - 0.03)), ('Cornice_E', (0.015, 3.2, 0.03), (6.985, 0, H - 0.03))]:
        box(nm, size, at, M['plastic_w'], bevel=0.002)


def kitchen_window():
    x0, x1, z0, z1, y = 0.35, 1.05, 1.25, 1.9, 3.2
    A = M['alu']
    box('KWin_FrameB', (x1 - x0, 0.1, 0.03), (x0, y, z0), A, bevel=0.002)
    box('KWin_FrameT', (x1 - x0, 0.1, 0.03), (x0, y, z1 - 0.03), A, bevel=0.002)
    box('KWin_FrameL', (0.03, 0.1, z1 - z0), (x0, y, z0), A, bevel=0.002)
    box('KWin_FrameR', (0.03, 0.1, z1 - z0), (x1 - 0.03, y, z0), A, bevel=0.002)
    # two sashes (sliding), outer at y+0.06, inner at y+0.03
    w = (x1 - x0 - 0.06) / 2 + 0.02
    for i, (sx, sy) in enumerate([(x0 + 0.03, y + 0.03), (x0 + 0.03 + w - 0.04, y + 0.065)]):
        nm = 'L' if i == 0 else 'R'
        e = empty(f'KWin_Sash{nm}', (sx, sy, z0 + 0.03))
        box(f'KWin_Sash{nm}_T', (w, 0.025, 0.025), (sx, sy, z1 - 0.055), A, bevel=0.002, parent=e)
        box(f'KWin_Sash{nm}_B', (w, 0.025, 0.025), (sx, sy, z0 + 0.03), A, bevel=0.002, parent=e)
        box(f'KWin_Sash{nm}_L', (0.022, 0.025, z1 - z0 - 0.06), (sx, sy, z0 + 0.03), A, bevel=0.002, parent=e)
        box(f'KWin_Sash{nm}_R', (0.022, 0.025, z1 - z0 - 0.06), (sx + w - 0.022, sy, z0 + 0.03), A, bevel=0.002, parent=e)
        g = box(f'RainGlass_K{nm}', (w - 0.044, 0.004, z1 - z0 - 0.11), (sx + 0.022, sy + 0.01, z0 + 0.055), M['glass'], bevel=0, parent=e)
        tag(g, glass='rain')
    box('KWin_Lock', (0.03, 0.02, 0.012), (x0 + 0.03 + w - 0.06, y + 0.045, z0 + 0.32), M['chrome'], bevel=0.002)
    box('KWin_Sill', (x1 - x0 + 0.08, 0.06, 0.02), (x0 - 0.04, y - 0.05, z0 - 0.02), M['plaster_sill'], bevel=0.004)
    # cafe curtain on tension rod
    tube('KWin_Rod', [(x0 + 0.01, y - 0.03, z1 - 0.08), (x1 - 0.01, y - 0.03, z1 - 0.08)], 0.006, M['chrome'])
    curtain('Curtain_Kitchen', x0 + 0.02, x1 - 0.02, y - 0.035, z1 - 0.09, z1 - 0.40, M['linen'], folds=9, depth=0.012)


def curtain(name, x0, x1, y, ztop, zbot, material, folds=10, depth=0.03, axis='X'):
    """Pleated curtain: sine folds with gathered top and soft hem. axis X -> spans x at plane y."""
    bm = bmesh.new()
    nu, nv = folds * 8, 24
    verts = []
    for j in range(nv + 1):
        v = j / nv
        z = zbot + (ztop - zbot) * v
        row = []
        for i in range(nu + 1):
            u = i / nu
            ph = u * folds * 2 * math.pi
            amp = depth * (0.65 + 0.35 * v) * (1 + 0.15 * math.sin(u * 7.3))
            off = math.sin(ph) * amp
            hem = 0.0
            if v < 0.06:
                hem = (0.06 - v) * 0.08
            a = x0 + (x1 - x0) * u
            row.append(bm.verts.new((a, y + off + hem, z)) if axis == 'X' else bm.verts.new((y + off + hem, a, z)))
        verts.append(row)
    for j in range(nv):
        for i in range(nu):
            bm.faces.new((verts[j][i], verts[j][i + 1], verts[j + 1][i + 1], verts[j + 1][i]))
    o = mesh_obj(name, bm)
    me = o.data
    me.uv_layers.new(name='UVMap')
    uv = me.uv_layers[0].data
    for p in me.polygons:
        for li in p.loop_indices:
            co = me.vertices[me.loops[li].vertex_index].co
            a = co.x if axis == 'X' else co.y
            uv[li].uv = (a / 0.6 * 1.25, co.z / 0.6)
    solidify(o, 0.0025, 0)
    _finish(o, material, 0, 2, 70)
    tag(o, cloth='curtain')
    return o


def kitchen_counter():
    x0, x1, y0, y1 = 0.2, 2.3, 2.6, 3.2
    box('Counter_Plinth', (x1 - x0, y1 - y0 - 0.07, 0.1), (x0, y0 + 0.07, 0), M['plinth'], bevel=0.002)
    box('Counter_Carcass', (x1 - x0, y1 - y0 - 0.02, 0.7), (x0, y0 + 0.02, 0.1), M['cream_dk'], bevel=0.002)
    # doors: sink section 0.2..1.2 (2 doors), middle 1.2..1.5 (drawers), stove 1.5..2.3 (drawer + door)
    def door(name, xa, xb, za, zb, hinge='L', handle='top'):
        piv = (xa if hinge == 'L' else xb, y0 + 0.02, (za + zb) / 2)
        d = box(name, (xb - xa - 0.004, 0.02, zb - za), (xa + 0.002, y0, za), M['cream'], pivot=piv, bevel=0.003)
        tag(d, hinge=hinge, interact='cabinet')
        hx0, hx1 = xa + 0.05, xb - 0.05
        zz = zb - 0.035 if handle == 'top' else za + 0.04
        tube(name + '_Handle', [(hx0, y0 - 0.022, zz), (hx0 + 0.01, y0 - 0.03, zz), (hx1 - 0.01, y0 - 0.03, zz), (hx1, y0 - 0.022, zz)], 0.0055, M['chrome'], parent=d)
        for hx in (hx0, hx1):
            cyl(name + f'_Post{hx:.2f}', 0.006, 0.022, (hx, y0 - 0.0, zz), M['chrome'], verts=12, axis='Y', parent=d)
        return d
    door('Cab_SinkL', 0.2, 0.7, 0.12, 0.79, 'L')
    door('Cab_SinkR', 0.7, 1.2, 0.12, 0.79, 'R')
    for i, (za, zb) in enumerate([(0.6, 0.79), (0.36, 0.59), (0.12, 0.35)]):
        d = box(f'Drawer_Mid{i}', (0.296, 0.02, zb - za - 0.004), (1.202, y0, za + 0.002), M['cream'], bevel=0.003)
        tag(d, interact='drawer')
        tube(f'Drawer_Mid{i}_Handle', [(1.28, y0 - 0.02, zb - 0.03), (1.42, y0 - 0.02, zb - 0.03)], 0.005, M['chrome'], parent=d)
    d = box('Drawer_Stove', (0.796, 0.02, 0.17), (1.502, y0, 0.61), M['cream'], bevel=0.003)
    tag(d, interact='drawer')
    tube('Drawer_Stove_Handle', [(1.6, y0 - 0.02, 0.75), (2.2, y0 - 0.02, 0.75)], 0.0055, M['chrome'], parent=d)
    door('Cab_Stove', 1.5, 2.3, 0.12, 0.6, 'R')
    # stainless countertop with integrated sink
    top = box('Countertop', (x1 - x0 + 0.03, y1 - y0 + 0.02, 0.04), (x0 - 0.015, y0 - 0.02, 0.81), M['steel'], bevel=0.006, segs=4)
    box_uv(top, 0.8)
    cut = box('SinkCut', (0.56, 0.38, 0.1), (0.42, 2.71, 0.78), None, bevel=0)
    boolean(top, cut)
    # basin
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1)
    for v in bm.verts:
        v.co = Vector((v.co.x * 0.56 + 0.70, v.co.y * 0.38 + 2.90, v.co.z * 0.19 + 0.755))
    top_faces = [f for f in bm.faces if f.normal.z > 0.9]
    bmesh.ops.delete(bm, geom=top_faces, context='FACES')
    basin = mesh_obj('Sink_Basin', bm)
    bv = basin.modifiers.new('Bevel', 'BEVEL'); bv.width = 0.035; bv.segments = 6; bv.affect = 'EDGES'
    solidify(basin, 0.0015, 1)
    _finish(basin, M['steel'], 0, 2, 50)
    box_uv(basin, 0.6)
    lathe('Sink_Drain', [(0.0, 0.0), (0.045, 0.0), (0.05, 0.004), (0.035, 0.006), (0.0, 0.002)], (0.70, 2.92, 0.662), M['steel_dark'], steps=32)
    # faucet: base + gooseneck + lever
    cyl('Faucet_Base', 0.024, 0.07, (0.70, 3.12, 0.85), M['chrome'], verts=32, bevel=0.004)
    tube('Faucet_Neck', [(0.70, 3.12, 0.91), (0.70, 3.12, 1.08), (0.70, 3.06, 1.14), (0.70, 2.98, 1.10), (0.70, 2.95, 1.04)], 0.011, M['chrome'], res=12)
    cyl('Faucet_Spout', 0.013, 0.03, (0.70, 2.95, 1.01), M['chrome'], verts=24, bevel=0.002)
    lv = empty('Faucet_LeverPivot', (0.70, 3.12, 0.92))
    box('Faucet_Lever', (0.016, 0.11, 0.012), (0.692, 3.03, 0.918), M['chrome'], pivot=(0.70, 3.12, 0.92), bevel=0.004, parent=lv)
    tag(lv, interact='faucet')
    # backsplash tile panels
    for nm, (xa, xb, za, zb) in {'Tile_A': (0.2, 0.35, 0.85, 1.75), 'Tile_B': (0.35, 1.05, 0.85, 1.25), 'Tile_C': (1.05, 2.3, 0.85, 1.80)}.items():
        tl = box('Backsplash_' + nm, (xb - xa, 0.008, zb - za), (xa, 3.192, za), M['tile'], bevel=0.001)
        box_uv(tl, 0.6)


def gas_stove():
    x0, x1, y0, y1, z0, z1 = 1.58, 2.22, 2.70, 3.16, 0.85, 1.01
    body = box('Stove_Body', (x1 - x0, y1 - y0, z1 - z0 - 0.01), (x0, y0, z0), M['steel_dark'], bevel=0.008, segs=4)
    top = box('Stove_Top', (x1 - x0 + 0.006, y1 - y0 + 0.006, 0.012), (x0 - 0.003, y0 - 0.003, z1 - 0.012), M['black'], bevel=0.005, segs=3)
    # grill window + knobs on front face
    box('Stove_Grill', (0.30, 0.012, 0.075), (x0 + 0.17, y0 - 0.008, z0 + 0.03), M['black'], bevel=0.004)
    box('Stove_GrillHandle', (0.16, 0.02, 0.012), (x0 + 0.24, y0 - 0.02, z0 + 0.095), M['steel_dark'], bevel=0.004)
    for i, kx in enumerate([x0 + 0.07, x1 - 0.07]):
        k = empty(f'Stove_Knob{i}', (kx, y0 - 0.002, z0 + 0.07))
        cyl(f'Stove_Knob{i}_Disc', 0.026, 0.02, (kx, y0 - 0.002, z0 + 0.07), M['blackmatte'], verts=32, axis='Y', bevel=0.003, parent=k)
        k.rotation_euler = (0, 0, 0)
        box(f'Stove_Knob{i}_Grip', (0.008, 0.016, 0.04), (kx - 0.004, y0 - 0.026, z0 + 0.05), M['plastic_g'], bevel=0.003, parent=k)
        tag(k, interact='stove_knob')
    # burners
    for i, bx in enumerate([x0 + 0.16, x1 - 0.16]):
        by = (y0 + y1) / 2 + 0.01
        lathe(f'Stove_Burner{i}', [(0.0, 0.0), (0.06, 0.0), (0.062, 0.01), (0.055, 0.016), (0.045, 0.02), (0.035, 0.024), (0.0, 0.024)], (bx, by, z1 - 0.004), M['brass'], steps=40)
        lathe(f'Stove_BurnerCap{i}', [(0.0, 0.0), (0.03, 0.0), (0.032, 0.004), (0.028, 0.009), (0.0, 0.011)], (bx, by, z1 + 0.02), M['black'], steps=32)
        tube(f'Stove_Trivet{i}_Ring', [(bx + 0.105 * math.cos(a), by + 0.105 * math.sin(a), z1 + 0.012) for a in [j * math.pi / 6 for j in range(12)]], 0.0045, M['black'], cyclic=True)
        for j in range(5):
            a = j * 2 * math.pi / 5 + 0.3
            ca, sa = math.cos(a), math.sin(a)
            tube(f'Stove_Trivet{i}_Prong{j}', [(bx + 0.11 * ca, by + 0.11 * sa, z1 + 0.012), (bx + 0.095 * ca, by + 0.095 * sa, z1 + 0.038), (bx + 0.06 * ca, by + 0.06 * sa, z1 + 0.04)], 0.004, M['black'])
    # gas hose
    tube('Stove_Hose', [(x1 - 0.02, y1 - 0.01, z0 + 0.03), (x1 + 0.03, y1 - 0.02, z0 + 0.02), (x1 + 0.05, y1 - 0.02, z0 - 0.1), (x1 + 0.03, 3.19, z0 - 0.2)], 0.007, mat('GasHose', (0.78, 0.55, 0.42), 0.5))


def hood_and_upper():
    x0, x1 = 1.55, 2.25
    body = box('Hood_Body', (x1 - x0, 0.5, 0.3), (x0, 2.7, 1.82), M['blackmatte'], bevel=0.006, segs=3)
    box('Hood_Filter', (x1 - x0 - 0.06, 0.4, 0.006), (x0 + 0.03, 2.75, 1.815), M['steel_dark'], bevel=0.002)
    box('Hood_LightLens', (0.12, 0.05, 0.004), (x0 + 0.29, 2.73, 1.813), mat('HoodLens', (1, 0.98, 0.94), 0.4, emission=(1, 0.95, 0.85), emit_strength=0.0), bevel=0.001)
    for i in range(3):
        box(f'Hood_Btn{i}', (0.018, 0.006, 0.012), (x0 + 0.06 + i * 0.03, 2.695, 1.845), M['plastic_g'], bevel=0.002)
    box('Upper_Hood_Carcass', (0.8, 0.35, 0.27), (1.5, 2.85, 2.12), M['cream_dk'], bevel=0.002)
    for i, (xa, xb, hinge) in enumerate([(1.5, 1.9, 'L'), (1.9, 2.3, 'R')]):
        d = box(f'Cab_Upper{i}', (xb - xa - 0.004, 0.02, 0.26), (xa + 0.002, 2.83, 2.125), M['oak2'], pivot=(xa if hinge == 'L' else xb, 2.85, 2.25), bevel=0.003, uv=0.6)
        tag(d, hinge=hinge, interact='cabinet')
        tube(f'Cab_Upper{i}_Handle', [((xb if hinge == 'L' else xa) + (-0.03 if hinge == 'L' else 0.03), 2.81, 2.14), ((xb if hinge == 'L' else xa) + (-0.03 if hinge == 'L' else 0.03), 2.81, 2.2)], 0.005, M['chrome'], parent=d)
    # duct cover
    box('Hood_Duct', (0.3, 0.3, 0.0001), (1.75, 2.9, 2.12), M['cream_dk'], bevel=0)
    # utensil rail + hanging tools
    tube('Utensil_Rail', [(1.1, 3.17, 1.42), (1.5, 3.17, 1.42)], 0.006, M['chrome'])
    for i, x in enumerate([1.14, 1.2, 1.26, 1.33, 1.4, 1.46]):
        tube(f'Utensil_Hook{i}', [(x, 3.17, 1.425), (x, 3.155, 1.415), (x, 3.152, 1.395), (x, 3.16, 1.385)], 0.0018, M['chrome'], bevel_res=2)
    # ladle
    tube('Utensil_LadleHandle', [(1.14, 3.155, 1.38), (1.14, 3.15, 1.2), (1.14, 3.13, 1.14)], 0.004, M['steel'])
    lathe('Utensil_LadleBowl', [(0.0, 0.0), (0.03, 0.003), (0.042, 0.02), (0.044, 0.035)], (1.14, 3.12, 1.1), M['steel'], steps=24)
    # spatula (wood)
    tube('Utensil_SpatulaHandle', [(1.2, 3.155, 1.38), (1.2, 3.152, 1.22)], 0.006, M['oak2'])
    box('Utensil_SpatulaHead', (0.06, 0.006, 0.08), (1.17, 3.149, 1.14), M['oak2'], bevel=0.003)
    # whisk hanging
    tube('Utensil_WhiskHandle', [(1.26, 3.155, 1.38), (1.26, 3.152, 1.28)], 0.008, M['steel'])
    for j in range(8):
        a = j * math.pi / 8
        pts = []
        for k in range(7):
            t = k / 6
            r = 0.025 * math.sin(t * math.pi) * (1.0 + 0.2 * t)
            pts.append((1.26 + r * math.cos(a), 3.152 + r * math.sin(a) * 0.6, 1.28 - t * 0.13))
        tube(f'Utensil_WhiskWire{j}', pts, 0.0011, M['steel'], bevel_res=1)
    # towel on stove drawer handle
    t = curtain('Towel_Stove', 1.75, 2.0, 2.578, 0.76, 0.52, M['towel'], folds=3, depth=0.006)


def fridge():
    x0, x1, y0, y1, h = 2.36, 2.92, 2.58, 3.2, 1.45
    box('Fridge_Body', (x1 - x0, y1 - y0 - 0.04, h), (x0, y0 + 0.04, 0.0), M['fridge'], bevel=0.012, segs=4, uv=0.7)
    # inner cavity (visible when open) + shelves
    box('Fridge_Inner', (x1 - x0 - 0.05, 0.02, 0.88), (x0 + 0.025, y0 + 0.04, 0.06), M['fridge_in'], bevel=0.01)
    for i, z in enumerate([0.3, 0.55, 0.78]):
        box(f'Fridge_Shelf{i}', (x1 - x0 - 0.06, 0.46, 0.006), (x0 + 0.03, y0 + 0.08, z), mat('FridgeGlass', (0.85, 0.92, 0.95), 0.05, alpha=0.35), bevel=0.002)
    box('Fridge_Crisper', (x1 - x0 - 0.06, 0.44, 0.2), (x0 + 0.03, y0 + 0.08, 0.06), mat('CrisperPlastic', (0.86, 0.9, 0.9), 0.15, alpha=0.55), bevel=0.01)
    tag(empty('Fridge_InnerLight', ((x0 + x1) / 2, y0 + 0.3, 0.92)), light='fridge')
    # main door (hinge right, x1), lower: z0.03..0.96 ; freezer door top z0.98..1.44
    for nm, za, zb in [('Fridge_Door', 0.03, 0.965), ('Fridge_FreezerDoor', 0.98, 1.44)]:
        d = box(nm, (x1 - x0 - 0.006, 0.05, zb - za), (x0 + 0.003, y0 - 0.008, za), M['fridge'], pivot=(x1, y0 + 0.04, (za + zb) / 2), bevel=0.01, segs=4, uv=0.7)
        tag(d, hinge='R', interact='fridge')
        # gasket
        box(nm + '_Gasket', (x1 - x0 - 0.03, 0.012, zb - za - 0.03), (x0 + 0.015, y0 + 0.04, za + 0.015), M['plastic_w'], bevel=0.005, parent=d)
        # recessed grip on left side
        box(nm + '_Grip', (0.018, 0.035, 0.22 if nm == 'Fridge_Door' else 0.12), (x0 + 0.006, y0 - 0.012, zb - (0.3 if nm == 'Fridge_Door' else 0.17)), M['plastic_g'], bevel=0.006, parent=d)
        if nm == 'Fridge_Door':
            # door shelves (egg tray + bottle pocket) on inner face
            for k, z in enumerate([0.2, 0.48, 0.74]):
                box(f'Fridge_DoorPocket{k}', (x1 - x0 - 0.08, 0.08, 0.07), (x0 + 0.04, y0 + 0.045, z), mat('PocketPlastic', (0.9, 0.93, 0.95), 0.2, alpha=0.6), bevel=0.006, parent=d)
            tag(empty('Fridge_EggTray', (x0 + 0.28, y0 + 0.085, 0.77), d), slot='eggs')
    box('Fridge_Logo', (0.07, 0.002, 0.012), (x0 + 0.24, y0 - 0.0095, 1.40), M['chrome'], bevel=0.0005)
    box('Fridge_TopPanel', (x1 - x0 - 0.01, y1 - y0 - 0.05, 0.004), (x0 + 0.005, y0 + 0.045, h), M['plastic_g'], bevel=0.001)


def range_rack():
    x0, x1, y0, y1 = 2.95, 3.33, 2.75, 3.2
    S = M['blackmatte']
    for xi in (x0, x1 - 0.02):
        for yi in (y0, y1 - 0.02):
            box(f'Rack_Post{xi:.2f}{yi:.2f}', (0.02, 0.02, 1.62), (xi, yi, 0), S, bevel=0.003)
    for i, z in enumerate([0.05, 0.45, 0.86, 1.24, 1.6]):
        box(f'Rack_Shelf{i}', (x1 - x0, y1 - y0, 0.018), (x0, y0, z), M['oak'], bevel=0.003, uv=0.6)
    # toaster oven on shelf at 0.878
    toaster_oven(x0 + 0.01, y0 + 0.04, 0.878)
    # microwave on 1.258
    mw = box('Microwave_Body', (0.36, 0.38, 0.22), (x0 + 0.01, y0 + 0.04, 1.258), M['plastic_w'], bevel=0.01, segs=3)
    box('Microwave_Door', (0.26, 0.01, 0.19), (x0 + 0.02, y0 + 0.032, 1.272), mat('MicrowaveGlass', (0.05, 0.05, 0.06), 0.1), bevel=0.005)
    box('Microwave_Panel', (0.07, 0.008, 0.19), (x0 + 0.29, y0 + 0.034, 1.272), M['plastic_g'], bevel=0.004)
    cyl('Microwave_Dial', 0.016, 0.015, (x0 + 0.325, y0 + 0.03, 1.32), M['plastic_w'], axis='Y', verts=24, bevel=0.002)
    # rice storage + baskets bottom
    box('Rack_RiceBin', (0.3, 0.36, 0.3), (x0 + 0.04, y0 + 0.05, 0.068), M['plastic_w'], bevel=0.02, segs=4)
    box('Rack_RiceLid', (0.3, 0.36, 0.03), (x0 + 0.04, y0 + 0.05, 0.37), mat('PlasticMint', (0.62, 0.8, 0.74), 0.4), bevel=0.012)
    wicker = mat('WickerTone', (0.62, 0.48, 0.3), 0.8)
    box('Rack_BasketA', (0.34, 0.36, 0.2), (x0 + 0.02, y0 + 0.04, 0.47), wicker, bevel=0.02, segs=3)


def toaster_oven(x0, y0, z0):
    W, D, Hh = 0.36, 0.33, 0.235
    o = empty('ToasterOven', (x0, y0, z0))
    tag(o, interact='oven')
    box('Oven_Body', (W, D, Hh), (x0, y0, z0 + 0.012), mat('OvenWhite', (0.92, 0.9, 0.86), 0.3), bevel=0.012, segs=4, parent=o)
    for fx in (x0 + 0.03, x0 + W - 0.05):
        for fy in (y0 + 0.03, y0 + D - 0.05):
            cyl(f'Oven_Foot{fx:.2f}{fy:.2f}', 0.012, 0.012, (fx + 0.01, fy + 0.01, z0), M['rubber'], verts=16, parent=o)
    # cavity (dark interior with elements)
    box('Oven_Cavity', (0.25, D - 0.04, 0.17), (x0 + 0.015, y0 + 0.02, z0 + 0.04), mat('OvenCavity', (0.12, 0.11, 0.1), 0.6, 0.7), bevel=0.004, parent=o)
    for k, zz in enumerate([z0 + 0.06, z0 + 0.2]):
        tube(f'Oven_Element{k}', [(x0 + 0.03, y0 + 0.06, zz), (x0 + 0.25, y0 + 0.06, zz), (x0 + 0.25, y0 + 0.13, zz), (x0 + 0.03, y0 + 0.13, zz), (x0 + 0.03, y0 + 0.2, zz), (x0 + 0.25, y0 + 0.2, zz)], 0.004, M['ovenglow'], parent=o)
    # wire rack + tray slot
    tag(empty('Oven_TraySlot', (x0 + 0.14, y0 + 0.16, z0 + 0.1), o), slot='oven_tray')
    for k in range(7):
        tube(f'Oven_Wire{k}', [(x0 + 0.025, y0 + 0.04 + k * 0.035, z0 + 0.095), (x0 + 0.255, y0 + 0.04 + k * 0.035, z0 + 0.095)], 0.0015, M['chrome'], bevel_res=1, parent=o)
    # door: hinge at bottom front
    d = empty('Oven_Door', (x0 + 0.135, y0 - 0.004, z0 + 0.03))
    link_parent(d, o)
    tag(d, hinge='bottom', interact='oven_door')
    box('Oven_DoorFrame_T', (0.27, 0.015, 0.035), (x0, y0 - 0.012, z0 + 0.205), mat('OvenDoorBlack', (0.05, 0.05, 0.05), 0.25), bevel=0.004, parent=d)
    box('Oven_DoorFrame_B', (0.27, 0.015, 0.03), (x0, y0 - 0.012, z0 + 0.03), mat('OvenDoorBlack', (0.05, 0.05, 0.05), 0.25), bevel=0.004, parent=d)
    box('Oven_DoorFrame_L', (0.02, 0.015, 0.15), (x0, y0 - 0.012, z0 + 0.058), mat('OvenDoorBlack', (0.05, 0.05, 0.05), 0.25), bevel=0.003, parent=d)
    box('Oven_DoorFrame_R', (0.02, 0.015, 0.15), (x0 + 0.25, y0 - 0.012, z0 + 0.058), mat('OvenDoorBlack', (0.05, 0.05, 0.05), 0.25), bevel=0.003, parent=d)
    g = box('OvenGlass', (0.232, 0.004, 0.148), (x0 + 0.019, y0 - 0.008, z0 + 0.059), mat('OvenGlassTint', (0.25, 0.18, 0.12), 0.04, alpha=0.35), bevel=0, parent=d)
    tag(g, glass='oven')
    tube('Oven_DoorHandle', [(x0 + 0.04, y0 - 0.014, z0 + 0.225), (x0 + 0.05, y0 - 0.035, z0 + 0.225), (x0 + 0.22, y0 - 0.035, z0 + 0.225), (x0 + 0.23, y0 - 0.014, z0 + 0.225)], 0.005, M['chrome'], parent=d)
    # control panel with two dials
    box('Oven_Panel', (0.085, 0.01, 0.2), (x0 + 0.27, y0 - 0.006, z0 + 0.03), mat('OvenPanel', (0.85, 0.83, 0.79), 0.35), bevel=0.004, parent=o)
    for k, (nm, zz) in enumerate([('Oven_DialTemp', z0 + 0.17), ('Oven_DialTime', z0 + 0.085)]):
        dl = empty(nm, (x0 + 0.3125, y0 - 0.012, zz))
        link_parent(dl, o)
        cyl(nm + '_Knob', 0.024, 0.018, (x0 + 0.3125, y0 - 0.012, zz), mat('OvenKnob', (0.12, 0.11, 0.1), 0.4), axis='Y', verts=32, bevel=0.003, parent=dl)
        box(nm + '_Pointer', (0.004, 0.006, 0.018), (x0 + 0.3105, y0 - 0.032, zz + 0.004), mat('OvenPointer', (0.9, 0.35, 0.2), 0.4), bevel=0.001, parent=dl)
        dl.rotation_euler = (0, 0, 0)
        tag(dl, interact='dial')
    tag(empty('Oven_LampSocket', (x0 + 0.14, y0 + 0.16, z0 + 0.19), o), light='oven')


def pantry():
    x0, x1, y0, y1, h = 0.0, 0.44, 1.45, 2.35, 2.0
    box('Pantry_Carcass', (x1 - x0, y1 - y0, h), (x0, y0, 0), M['oak'], bevel=0.004, uv=0.8)
    box('Pantry_Inner', (0.02, y1 - y0 - 0.04, h - 0.1), (x1 - 0.03, y0 + 0.02, 0.05), mat('PantryShadow', (0.42, 0.35, 0.27), 0.8), bevel=0)
    for i, z in enumerate([0.08, 0.5, 0.9, 1.3, 1.65]):
        box(f'Pantry_Shelf{i}', (x1 - x0 - 0.03, y1 - y0 - 0.04, 0.018), (x0 + 0.01, y0 + 0.02, z), M['oak'], bevel=0.002, uv=0.8)
        tag(empty(f'Pantry_ShelfSlot{i}', (x0 + 0.24, (y0 + y1) / 2, z + 0.018)), slot='pantry_shelf')
    for nm, ya, yb, hinge in [('Pantry_DoorL', y0, (y0 + y1) / 2, 'L'), ('Pantry_DoorR', (y0 + y1) / 2, y1, 'R')]:
        piv = (x1, ya if hinge == 'L' else yb, h / 2)
        d = box(nm, (0.02, yb - ya - 0.004, h - 0.02), (x1, ya + 0.002, 0.01), M['oak'], pivot=piv, bevel=0.003, uv=0.8)
        tag(d, hinge=hinge, interact='pantry')
        hy = yb - 0.035 if hinge == 'L' else ya + 0.035
        tube(nm + '_Knob', [(x1 + 0.02, hy, 1.0), (x1 + 0.045, hy, 1.0)], 0.009, M['oak2'], parent=d)


def dining():
    x0, y0, w, d, h = 1.0, 0.92, 1.2, 0.75, 0.72
    top = box('Table_Top', (w, d, 0.03), (x0, y0, h - 0.03), M['oak'], bevel=0.006, segs=4, uv=0.9)
    tag(top, surface='table')
    for lx in (x0 + 0.05, x0 + w - 0.09):
        for ly in (y0 + 0.05, y0 + d - 0.09):
            box(f'Table_Leg{lx:.2f}{ly:.2f}', (0.04, 0.04, h - 0.03), (lx, ly, 0), M['oak'], bevel=0.004, uv=0.6)
    box('Table_ApronN', (w - 0.1, 0.02, 0.07), (x0 + 0.05, y0 + d - 0.07, h - 0.1), M['oak'], bevel=0.002)
    box('Table_ApronS', (w - 0.1, 0.02, 0.07), (x0 + 0.05, y0 + 0.05, h - 0.1), M['oak'], bevel=0.002)
    for i, (cx, cy, rot) in enumerate([(0.62, 1.12, -math.pi / 2 + 0.25), (1.85, 1.9, math.pi)]):
        chair(f'Chair{i}', cx, cy, rot)
    # pendant lamp (washi shade)
    tube('Pendant_Cord', [(1.6, 1.3, H), (1.6, 1.3, 1.5)], 0.0025, M['blackmatte'], bevel_res=1)
    prof = []
    for k in range(17):
        t = k / 16
        r = 0.165 * math.sin(math.pi * (0.1 + 0.8 * t)) ** 0.8 + 0.003 * math.sin(t * 40)
        prof.append((r, -0.30 * t))
    shade = lathe('Pendant_Shade', prof, (1.6, 1.3, 1.5), M['lampshade'], steps=64)
    solidify(shade, 0.002, 0)
    for k in range(9):  # ribs
        z = -0.30 * (k + 0.5) / 9
        r = 0.165 * math.sin(math.pi * (0.1 + 0.8 * (k + 0.5) / 9)) ** 0.8 + 0.002
        tube(f'Pendant_Rib{k}', [(1.6 + r * math.cos(a), 1.3 + r * math.sin(a), 1.5 + z) for a in [j * math.pi / 12 for j in range(24)]], 0.0012, mat('Bamboo', (0.55, 0.42, 0.26), 0.6), cyclic=True, bevel_res=1)
    cyl('Pendant_Bulb', 0.028, 0.055, (1.6, 1.3, 1.36), M['warmlight'], verts=24)
    tag(empty('Light_Pendant', (1.6, 1.3, 1.3)), light='pendant')


def chair(name, cx, cy, rot):
    e = empty(name, (cx, cy, 0))
    W = 0.42
    box(name + '_Seat', (W, W, 0.035), (cx - W / 2, cy - W / 2, 0.42), M['oak2'], bevel=0.008, segs=4, parent=e, uv=0.6)
    box(name + '_Cushion', (W - 0.04, W - 0.05, 0.03), (cx - W / 2 + 0.02, cy - W / 2 + 0.02, 0.455), M['mustard'], bevel=0.012, segs=4, parent=e, uv=0.4)
    for lx in (cx - W / 2 + 0.02, cx + W / 2 - 0.05):
        for ly in (cy - W / 2 + 0.02, cy + W / 2 - 0.05):
            box(name + f'_Leg{lx:.2f}{ly:.2f}', (0.03, 0.03, 0.42), (lx, ly, 0), M['oak2'], bevel=0.004, parent=e)
    # back (on +y side before rotation)
    for lx in (cx - W / 2 + 0.02, cx + W / 2 - 0.05):
        box(name + f'_BackPost{lx:.2f}', (0.03, 0.03, 0.42), (lx, cy + W / 2 - 0.05, 0.455), M['oak2'], bevel=0.004, parent=e)
    box(name + '_BackRail', (W - 0.02, 0.025, 0.09), (cx - W / 2 + 0.01, cy + W / 2 - 0.05, 0.76), M['oak2'], bevel=0.006, parent=e)
    box(name + '_BackRail2', (W - 0.06, 0.02, 0.04), (cx - W / 2 + 0.03, cy + W / 2 - 0.045, 0.62), M['oak2'], bevel=0.005, parent=e)
    e.rotation_euler = (0, 0, rot)


def shokkidana():
    x0, x1, y0, y1 = 2.3, 3.3, 0.0, 0.42
    box('Shokki_Lower', (x1 - x0, y1 - y0, 0.85), (x0, y0, 0), M['oak'], bevel=0.004, uv=0.8)
    for i, (xa, xb, hinge) in enumerate([(x0, (x0 + x1) / 2, 'L'), ((x0 + x1) / 2, x1, 'R')]):
        d = box(f'Shokki_LowDoor{i}', (xb - xa - 0.004, 0.02, 0.6), (xa + 0.002, y1, 0.08), M['oak'], pivot=(xa if hinge == 'L' else xb, y1, 0.4), bevel=0.003, uv=0.8)
        tag(d, hinge=hinge, interact='cabinet')
        hx = xb - 0.04 if hinge == 'L' else xa + 0.04
        tube(f'Shokki_LowDoor{i}_Pull', [(hx, y1 + 0.022, 0.55), (hx, y1 + 0.022, 0.65)], 0.005, M['brass'], parent=d)
    box('Shokki_Drawer', (x1 - x0 - 0.004, 0.02, 0.13), (x0 + 0.002, y1, 0.7), M['oak'], bevel=0.003, uv=0.8)
    box('Shokki_Counter', (x1 - x0 + 0.02, y1 - y0 + 0.02, 0.025), (x0 - 0.01, y0, 0.85), M['oak2'], bevel=0.005, uv=0.8)
    tag(empty('Surf_Shokki', ((x0 + x1) / 2, 0.22, 0.875)), surface='shokki')
    # upper glass display
    uy1 = 0.32
    box('Shokki_UpperBack', (x1 - x0, 0.02, 0.95), (x0, 0.0, 1.05), M['oak'], bevel=0.002)
    box('Shokki_UpperTop', (x1 - x0, uy1, 0.03), (x0, 0.0, 2.0), M['oak'], bevel=0.003)
    box('Shokki_UpperBot', (x1 - x0, uy1, 0.03), (x0, 0.0, 1.05), M['oak'], bevel=0.003)
    box('Shokki_UpperL', (0.025, uy1, 0.98), (x0, 0.0, 1.05), M['oak'], bevel=0.003)
    box('Shokki_UpperR', (0.025, uy1, 0.98), (x1 - 0.025, 0.0, 1.05), M['oak'], bevel=0.003)
    for i, z in enumerate([1.38, 1.7]):
        box(f'Shokki_GlassShelf{i}', (x1 - x0 - 0.05, uy1 - 0.04, 0.008), (x0 + 0.025, 0.02, z), mat('ShelfGlass', (0.85, 0.92, 0.9), 0.03, alpha=0.3), bevel=0.001)
    for k, z in enumerate([1.08, 1.388, 1.708]):
        tag(empty(f'Shokki_Slot{k}', ((x0 + x1) / 2, 0.16, z)), slot='plates')
    for i, (xa, xb, hinge) in enumerate([(x0, (x0 + x1) / 2, 'L'), ((x0 + x1) / 2, x1, 'R')]):
        d = empty(f'Shokki_GlassDoor{i}', (xa if hinge == 'L' else xb, uy1 + 0.01, 1.53))
        tag(d, hinge=hinge, interact='plates')
        fw = xb - xa - 0.006
        fx = xa + 0.003
        for nm, size, at in [('T', (fw, 0.02, 0.04), (fx, uy1, 1.97)), ('B', (fw, 0.02, 0.04), (fx, uy1, 1.08)),
                             ('L', (0.04, 0.02, 0.85), (fx, uy1, 1.12)), ('R', (0.04, 0.02, 0.85), (fx + fw - 0.04, uy1, 1.12))]:
            box(f'Shokki_GlassDoor{i}_{nm}', size, at, M['oak'], bevel=0.003, parent=d)
        box(f'Shokki_GlassDoor{i}_Pane', (fw - 0.08, 0.004, 0.85), (fx + 0.04, uy1 + 0.008, 1.12), mat('CabinetGlass', (0.9, 0.95, 0.94), 0.02, alpha=0.18), bevel=0, parent=d)
        hx = xb - 0.06 if hinge == 'L' else xa + 0.06
        cyl(f'Shokki_GlassDoor{i}_Knob', 0.01, 0.022, (hx, uy1 + 0.02, 1.4), M['brass'], axis='Y', verts=16, bevel=0.003, parent=d)


def entrance():
    # door frame + steel door (static, opens in cinematic around hinge at x=1.05)
    A = M['alu']
    box('Door_FrameL', (0.04, 0.14, 2.03), (0.21, -0.13, -0.14), A, bevel=0.003)
    box('Door_FrameR', (0.04, 0.14, 2.03), (1.05, -0.13, -0.14), A, bevel=0.003)
    box('Door_FrameT', (0.88, 0.14, 0.05), (0.21, -0.13, 1.89), A, bevel=0.003)
    d = box('Entrance_Door', (0.8, 0.045, 2.02), (0.25, -0.1, -0.13), M['door'], pivot=(1.05, -0.08, 0.9), bevel=0.004)
    tag(d, hinge='R', interact='front_door')
    # lever handle + deadbolt + peephole + chain + mail slot box
    lv = empty('Door_Lever', (0.33, -0.05, 0.85))
    link_parent(lv, d)
    cyl('Door_LeverRose', 0.028, 0.012, (0.33, -0.055, 0.85), M['chrome'], axis='Y', verts=32, bevel=0.003, parent=lv)
    tube('Door_LeverArm', [(0.33, -0.045, 0.85), (0.33, -0.02, 0.85), (0.36, -0.015, 0.85), (0.45, -0.015, 0.848)], 0.009, M['chrome'], parent=lv)
    cyl('Door_Deadbolt', 0.022, 0.015, (0.33, -0.055, 1.02), M['chrome'], axis='Y', verts=32, bevel=0.003, parent=d)
    box('Door_Thumbturn', (0.012, 0.012, 0.04), (0.324, -0.04, 1.0), M['chrome'], bevel=0.003, parent=d)
    cyl('Door_Peephole', 0.011, 0.012, (0.65, -0.055, 1.5), M['chrome'], axis='Y', verts=24, bevel=0.002, parent=d)
    box('Door_ChainPlate', (0.06, 0.012, 0.03), (0.3, -0.06, 1.25), M['chrome'], bevel=0.003, parent=d)
    for k in range(6):
        cyl(f'Door_ChainLink{k}', 0.006, 0.003, (0.3 + 0.012 * k + 0.012, -0.065, 1.25 - 0.012 * math.sin(k / 5 * math.pi)), M['chrome'], axis='Y', verts=10, parent=d)
    mb = box('Mailbox_Inner', (0.34, 0.09, 0.13), (0.48, -0.15 + 0.1, 0.92), M['door'], bevel=0.006, parent=d)
    tag(mb, interact='mailbox')
    box('Mailbox_Lid', (0.32, 0.012, 0.11), (0.49, -0.052 + 0.1 - 0.0, 0.93), mat('MailboxLid', (0.48, 0.46, 0.43), 0.4, 0.5), bevel=0.004, parent=d)
    tag(empty('Station_Mailbox', (0.65, 0.6, 1.0)), station='mailbox')
    # shoe cabinet (getabako)
    box('Getabako', (0.36, 0.7, 0.92), (0.0, 0.12, -0.12), M['oak'], bevel=0.004, uv=0.8)
    for i, (ya, yb) in enumerate([(0.12, 0.47), (0.47, 0.82)]):
        dd = box(f'Getabako_Door{i}', (0.02, yb - ya - 0.004, 0.76), (0.36, ya + 0.002, -0.06), M['oak'], bevel=0.003, uv=0.8)
        tube(f'Getabako_Door{i}_Pull', [(0.385, yb - 0.04 if i == 0 else ya + 0.04, 0.5), (0.385, yb - 0.04 if i == 0 else ya + 0.04, 0.62)], 0.005, M['brass'], parent=dd)
    box('Getabako_Top', (0.38, 0.72, 0.02), (0.0, 0.11, 0.8), M['oak2'], bevel=0.004)
    # small key tray
    lathe('KeyTray', [(0.0, 0.0), (0.06, 0.0), (0.065, 0.012), (0.062, 0.014), (0.055, 0.004), (0.0, 0.004)], (0.18, 0.3, 0.82), mat('CeramicSpeckle', (0.85, 0.82, 0.76), 0.3, coat=0.6), steps=32)
    # entrance mat
    box('Genkan_Mat', (0.6, 0.45, 0.008), (0.4, 0.3, -0.12), mat('DoorMat', (0.35, 0.3, 0.26), 0.95), bevel=0.003)
    box('Kitchen_Mat', (0.9, 0.5, 0.008), (0.3, 2.06, 0.0), M['matpink'], bevel=0.004, uv=0.5)


def main_room():
    # low table (chabudai)
    cx, cy = 5.15, 1.65
    box('LowTable_Top', (0.9, 0.6, 0.03), (cx - 0.45, cy - 0.3, 0.33), M['oak'], bevel=0.008, segs=4, uv=0.8)
    for lx in (cx - 0.4, cx + 0.36):
        for ly in (cy - 0.25, cy + 0.21):
            box(f'LowTable_Leg{lx:.2f}{ly:.2f}', (0.04, 0.04, 0.33), (lx, ly, 0), M['oak'], bevel=0.004)
    for i, (zx, zy, m_) in enumerate([(cx, cy - 0.62, M['mustard']), (cx + 0.75, cy + 0.05, M['indigo'])]):
        z = box(f'Zabuton{i}', (0.5, 0.55, 0.06), (zx - 0.25, zy - 0.27, 0.0), m_, bevel=0.025, segs=5, uv=0.5)
    # bed along south wall
    bx0, bx1 = 4.85, 6.85
    box('Bed_Frame', (bx1 - bx0, 1.0, 0.22), (bx0, 0.04, 0.0), M['oak'], bevel=0.008, uv=0.8)
    box('Bed_Mattress', (bx1 - bx0 - 0.04, 0.96, 0.18), (bx0 + 0.02, 0.06, 0.22), M['duvet'], bevel=0.04, segs=5, uv=0.5)
    box('Bed_Duvet', (1.45, 1.02, 0.07), (bx0 + 0.5, 0.03, 0.38), M['duvet'], bevel=0.035, segs=5, uv=0.4)
    box('Bed_Pillow', (0.36, 0.55, 0.09), (bx0 + 0.07, 0.25, 0.39), mat('PillowCream', (0.94, 0.9, 0.82), 0.8), bevel=0.04, segs=5)
    box('Bed_Headboard', (0.04, 1.0, 0.55), (bx0 - 0.02, 0.04, 0.0), M['oak'], bevel=0.006)
    # sofa-less: low shelf + tv
    box('LowShelf', (1.4, 0.36, 0.42), (3.7, 2.8, 0), M['oak'], bevel=0.005, uv=0.8)
    for i in range(3):
        box(f'LowShelf_Cubby{i}', (0.42, 0.01, 0.36), (3.74 + i * 0.46, 2.795, 0.03), mat('ShelfShadow', (0.35, 0.28, 0.2), 0.8), bevel=0)
    tag(empty('Surf_LowShelf', (4.4, 2.98, 0.42)), surface='lowshelf')
    # gallery wall: cork board + string
    box('Gallery_Cork', (1.6, 0.02, 0.8), (3.75, 3.17, 1.0), M['cork'], bevel=0.004)
    box('Gallery_Frame', (1.64, 0.025, 0.84), (3.73, 3.175, 0.98), M['oak2'], bevel=0.004)
    for k in range(12):
        tag(empty(f'PhotoSlot_{k}', (3.9 + (k % 6) * 0.25, 3.155, 1.6 - (k // 6) * 0.36)), slot='photo')
    tag(empty('Station_Gallery', (4.55, 2.2, 1.3)), station='gallery')
    # air conditioner (main room, above partition)
    ac = box('AC_Body', (0.24, 0.8, 0.28), (3.45, 1.0, 2.04), M['ac'], bevel=0.03, segs=5)
    box('AC_Vent', (0.02, 0.7, 0.05), (3.68, 1.05, 2.06), M['plastic_g'], bevel=0.005)
    # ceiling light (main room disc)
    lathe('CeilingLight', [(0.0, 0.0), (0.26, 0.0), (0.27, -0.02), (0.24, -0.08), (0.0, -0.1)], (5.2, 1.6, H), mat('Acrylic', (0.97, 0.97, 0.95), 0.3, emission=(1, 0.95, 0.88), emit_strength=0.0), steps=48)
    tag(empty('Light_Ceiling', (5.2, 1.6, H - 0.12)), light='ceiling')
    # balcony window: aluminium frame + 2 sliding glass doors
    A = M['alu']
    box('BWin_FrameB', (0.12, 2.4, 0.04), (7.0, 0.4, 0.0), A, bevel=0.003)
    box('BWin_FrameT', (0.12, 2.4, 0.05), (7.0, 0.4, 2.0), A, bevel=0.003)
    box('BWin_FrameS', (0.12, 0.04, 2.05), (7.0, 0.4, 0.0), A, bevel=0.003)
    box('BWin_FrameN', (0.12, 0.04, 2.05), (7.0, 2.76, 0.0), A, bevel=0.003)
    for i, (ya, xo) in enumerate([(0.44, 7.08), (1.55, 7.03)]):
        e = empty(f'BWin_Sash{i}', (xo, ya, 0.04))
        tag(e, interact='window')
        w = 1.21
        for nm, size, at in [('T', (0.03, w, 0.04), (xo, ya, 1.96)), ('B', (0.03, w, 0.05), (xo, ya, 0.04)),
                             ('L', (0.03, 0.04, 1.92), (xo, ya, 0.04)), ('R', (0.03, 0.04, 1.92), (xo, ya + w - 0.04, 0.04))]:
            box(f'BWin_Sash{i}_{nm}', size, at, A, bevel=0.003, parent=e)
        g = box(f'RainGlass_B{i}', (0.005, w - 0.08, 1.87), (xo + 0.012, ya + 0.04, 0.09), M['glass'], bevel=0, parent=e)
        tag(g, glass='rain')
        box(f'BWin_Sash{i}_Handle', (0.015, 0.02, 0.12), (xo - 0.012, ya + (w - 0.08 if i == 0 else 0.06), 0.95), M['chrome'], bevel=0.003, parent=e)
    # curtain rail + curtains (sage, gathered at sides)
    tube('BWin_CurtainRail', [(6.93, 0.25, 2.12), (6.93, 2.95, 2.12)], 0.012, M['plastic_w'])
    curtain('Curtain_BalconyS', 0.28, 0.85, 6.9, 2.1, 0.03, M['sage'], folds=7, depth=0.045, axis='Y')
    curtain('Curtain_BalconyN', 2.35, 2.92, 6.9, 2.1, 0.03, M['sage'], folds=7, depth=0.045, axis='Y')
    # hedgehog home (wooden mini cabin) near the window
    hedgehog_home(6.35, 2.75)


def hedgehog_home(cx, cy):
    e = empty('HedgehogHome', (cx, cy, 0))
    tag(e, interact='hh_home')
    wood = M['oak2']
    box('HHome_Base', (0.5, 0.36, 0.02), (cx - 0.25, cy - 0.18, 0), wood, bevel=0.004, parent=e)
    box('HHome_Back', (0.36, 0.015, 0.2), (cx - 0.18, cy + 0.1, 0.02), wood, bevel=0.003, parent=e)
    for sx in (-0.18, 0.165):
        box(f'HHome_Side{sx:.2f}', (0.015, 0.22, 0.2), (cx + sx, cy - 0.12, 0.02), wood, bevel=0.003, parent=e)
    fr = box('HHome_Front', (0.36, 0.015, 0.2), (cx - 0.18, cy - 0.12, 0.02), wood, bevel=0.003, parent=e)
    door = cyl('HHomeDoorCut', 0.065, 0.1, (cx, cy - 0.16, 0.02), None, axis='Y', verts=40)
    boolean(fr, door)
    # roof
    for s in (-1, 1):
        r = box(f'HHome_Roof{s}', (0.23, 0.27, 0.014), (cx - 0.115, cy - 0.145, 0.0), mat('RoofTeal', (0.36, 0.55, 0.52), 0.6), pivot=(cx, cy - 0.01, 0.0), bevel=0.004, parent=e)
        r.location = (cx + s * 0.1, cy - 0.01, 0.29)
        r.rotation_euler = (0, s * math.radians(38), 0)
    box('HHome_Gable', (0.32, 0.012, 0.09), (cx - 0.16, cy - 0.125, 0.22), wood, bevel=0.002, parent=e)
    lathe('HHome_Bowl', [(0.0, 0.0), (0.035, 0.0), (0.045, 0.02), (0.042, 0.022), (0.03, 0.006), (0.0, 0.006)], (cx + 0.15, cy - 0.25, 0.0), mat('BowlBlue', (0.32, 0.45, 0.62), 0.25, coat=0.8), steps=32, parent=e)
    box('HHome_Bed', (0.2, 0.15, 0.03), (cx - 0.1, cy - 0.06, 0.022), mat('HHomeBedPink', (0.92, 0.7, 0.72), 0.9), bevel=0.012, segs=4, parent=e)
    tag(empty('Station_HedgehogHome', (cx - 0.5, cy - 0.9, 0.7)), station='hh_home')


def balcony():
    box('Balcony_Slab', (1.3, 3.5, 0.15), (7.12, -0.15, -0.3), M['concrete'], bevel=0.004, uv=1.5)
    box('Balcony_Floor', (1.3, 3.5, 0.01), (7.12, -0.15, -0.15), mat('BalconyTile', (0.5, 0.5, 0.48), 0.8), bevel=0, uv=1.0)
    box('Balcony_Parapet', (0.12, 3.5, 1.05), (8.32, -0.15, -0.15), M['concrete'], bevel=0.006, uv=1.5)
    tube('Balcony_Handrail', [(8.38, -0.15, 0.95), (8.38, 3.35, 0.95)], 0.025, M['alu'])
    box('Balcony_WallS', (1.3, 0.12, 2.6), (7.12, -0.27, -0.15), M['concrete'], bevel=0.004, uv=1.5)
    box('Balcony_WallN', (1.3, 0.12, 2.6), (7.12, 3.35, -0.15), M['concrete'], bevel=0.004, uv=1.5)
    box('Balcony_Ceiling', (1.42, 3.74, 0.14), (7.0, -0.27, 2.45), M['concrete'], bevel=0.004, uv=1.5)
    # AC outdoor unit
    box('AC_Outdoor', (0.28, 0.75, 0.55), (7.95, 0.1, -0.12), M['ac'], bevel=0.015)
    cyl('AC_OutdoorFan', 0.2, 0.01, (7.94, 0.42, 0.15), M['plastic_g'], axis='X', verts=40)
    tube('AC_Pipe', [(7.95, 0.15, 0.3), (7.6, 0.15, 1.2), (7.13, 1.2, 2.2)], 0.018, M['plastic_w'])
    # laundry pole
    tube('Balcony_Pole', [(7.5, -0.15, 1.95), (7.5, 3.35, 1.95)], 0.015, M['alu'])
    tag(empty('Station_Balcony', (6.4, 1.6, 1.4)), station='balcony')


def stations():
    for nm, loc, look in [
        ('Overview', (2.9, 0.45, 1.62), (1.2, 2.6, 0.95)),
        ('Fridge', (2.55, 1.6, 1.25), (2.64, 2.9, 0.7)),
        ('Pantry', (1.25, 1.85, 1.3), (0.2, 1.9, 1.0)),
        ('Prep', (1.6, 0.42, 1.18), (1.6, 1.22, 0.72)),
        ('Oven', (3.0, 2.2, 1.12), (3.13, 2.95, 0.97)),
        ('Plates', (2.8, 1.0, 1.45), (2.8, 0.15, 1.35)),
        ('Sink', (0.75, 2.0, 1.45), (0.72, 2.95, 0.9)),
    ]:
        e = empty('Station_' + nm, loc)
        tag(e, station=nm.lower(), look=list(look))



def import_ph(name, loc, rot=0.0, scale=1.0, tagname=None):
    """Import a Poly Haven glTF, parent under an empty at loc (blender coords)."""
    path = os.path.join(ROOT, 'assets_src', 'models', name, name + '.gltf')
    if not os.path.exists(path):
        print('missing', name); return None
    before = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=path)
    new = [o for o in bpy.data.objects if o not in before]
    root = empty('PH_' + name + f'_{len(before)}', loc)
    for o in new:
        if o.parent is None:
            o.parent = root
    root.rotation_euler = (0, 0, rot)
    root.scale = (scale, scale, scale)
    if tagname: tag(root, prop=tagname)
    return root


def props():
    W = M
    # --- Poly Haven dressing
    # the stock texture prints a red flame band that reads as a pot on fire; tools/recolor_pot.py
    # paints it out (keeps the original alongside as *_orig.jpg)
    tex = os.path.join(ROOT, 'assets_src', 'models', 'pot_enamel_01', 'textures', 'pot_enamel_01_diff_1k')
    if os.path.exists(tex + '.jpg') and not os.path.exists(tex + '_orig.jpg'):
        import shutil, subprocess
        shutil.copy(tex + '.jpg', tex + '_orig.jpg')
        subprocess.run(['python3', '-I', os.path.join(ROOT, 'tools', 'recolor_pot.py'), tex + '_orig.jpg', tex + '.jpg'], check=True)
    import_ph('pot_enamel_01', (2.06, 2.94, 1.035), 0.6)
    import_ph('wooden_cutting_board', (1.36, 2.92, 0.851), 1.2)
    import_ph('potted_plant_04', (3.14, 2.98, 1.618), 0.3)
    import_ph('potted_plant_02', (6.7, 0.35, 0.0), 0.0)
    import_ph('alarm_clock_01', (3.16, 0.26, 0.875), -0.5)
    import_ph('wicker_basket_02', (2.64, 2.9, 1.452), 0.2, 0.9)
    import_ph('tea_set_01', (5.15, 1.62, 0.337), 0.4)
    import_ph('jug_01', (2.42, 0.2, 0.875), 0.0)
    import_ph('wooden_bowl_01', (2.72, 0.2, 0.875), 0.0)
    import_ph('food_apple_01', (2.70, 0.19, 0.905), 0.0)
    import_ph('lemon', (2.75, 0.23, 0.9), 1.0)
    import_ph('food_pears_asian_01', (2.68, 0.25, 0.9), 2.0)
    import_ph('mantel_clock_01', (4.0, 2.98, 0.438), 0.0)
    import_ph('hanging_picture_frame_01', (0.01, 0.55, 1.45), -1.5708)
    # --- dish drainer with plates and cups (left end of counter)
    wire = mat('RackWire', (0.85, 0.85, 0.86), 0.25, 1.0)
    rx0, rx1, ry0, ry1, rz = 0.24, 0.43, 2.66, 3.12, 0.851
    for x in (rx0, rx1):
        tube(f'Rack_Side{x:.2f}', [(x, ry0, rz + 0.01), (x, ry0, rz + 0.16), (x, ry1, rz + 0.16), (x, ry1, rz + 0.01)], 0.003, wire, bevel_res=1)
    for k in range(9):
        y = ry0 + (ry1 - ry0) * k / 8
        tube(f'Rack_Bar{k}', [(rx0, y, rz + 0.02), (rx1, y, rz + 0.02)], 0.0025, wire, bevel_res=1)
        tube(f'Rack_Tine{k}', [(rx0 + 0.02, y, rz + 0.02), (rx0 + 0.02, y, rz + 0.1)], 0.002, wire, bevel_res=1)
    box('Rack_Tray', (rx1 - rx0 + 0.02, ry1 - ry0 + 0.02, 0.012), (rx0 - 0.01, ry0 - 0.01, rz), mat('TrayPlastic', (0.92, 0.92, 0.9), 0.3), bevel=0.005)
    plate_w = mat('PlateGlazeWhite', (0.93, 0.92, 0.88), 0.12, coat=0.8, coat_rough=0.05)
    plate_b = mat('PlateGlazeIndigo', (0.22, 0.3, 0.48), 0.15, coat=0.8)
    for k, (y, m_, r) in enumerate([(2.74, plate_w, 0.11), (2.78, plate_b, 0.1), (2.82, plate_w, 0.11), (2.86, plate_w, 0.09)]):
        pl = lathe(f'Rack_Plate{k}', [(0.0, 0.0), (r * 0.55, 0.0), (r * 0.6, 0.003), (r * 0.62, 0.008), (r * 0.95, 0.016), (r, 0.02), (r * 0.98, 0.022), (r * 0.6, 0.012), (0.0, 0.01)], (0, 0, 0), m_, steps=40)
        pl.location = (rx0 + 0.11, y, rz + 0.02 + r); pl.rotation_euler = (math.radians(90 - 8), 0, 0)
    for k, (y, m_) in enumerate([(2.98, plate_w), (3.06, mat('CupMustard', (0.82, 0.6, 0.24), 0.2, coat=0.7))]):
        cup = lathe(f'Rack_Cup{k}', [(0.0, 0.0), (0.03, 0.0), (0.034, 0.004), (0.04, 0.07), (0.042, 0.08), (0.039, 0.08), (0.036, 0.008), (0.0, 0.006)], (0, 0, 0), m_, steps=32)
        cup.location = (rx0 + 0.09, y, rz + 0.1); cup.rotation_euler = (math.radians(180), 0, 0)
    # sink side: dish soap + sponge
    lathe('DishSoap', [(0.0, 0.0), (0.028, 0.0), (0.03, 0.01), (0.03, 0.15), (0.022, 0.17), (0.012, 0.175), (0.012, 0.19), (0.006, 0.2), (0.0, 0.2)], (1.08, 3.12, 0.851), mat('SoapBottle', (0.55, 0.78, 0.62), 0.15, coat=0.5), steps=24)
    box('Sponge', (0.09, 0.06, 0.035), (1.02, 3.0, 0.851), mat('SpongeYellow', (0.95, 0.78, 0.25), 0.9), bevel=0.008, segs=3)
    box('Sponge_Scour', (0.09, 0.06, 0.008), (1.02, 3.0, 0.886), mat('SpongeGreen', (0.2, 0.42, 0.25), 0.95), bevel=0.003)
    # kettle on left burner
    kprof = [(0.0, 0.0), (0.075, 0.0), (0.085, 0.01), (0.09, 0.04), (0.085, 0.1), (0.06, 0.14), (0.035, 0.155), (0.034, 0.16), (0.0, 0.162)]
    lathe('Kettle_Body', kprof, (1.74, 2.94, 1.04), mat('KettleCream', (0.9, 0.86, 0.76), 0.25, coat=0.9, coat_rough=0.08), steps=48)
    lathe('Kettle_Knob', [(0.0, 0.0), (0.012, 0.0), (0.014, 0.012), (0.008, 0.02), (0.0, 0.022)], (1.74, 2.94, 1.2), M['blackmatte'], steps=24)
    tube('Kettle_Spout', [(1.81, 2.94, 1.08), (1.86, 2.94, 1.12), (1.89, 2.94, 1.16)], 0.011, mat('KettleCream', (0.9, 0.86, 0.76), 0.25), res=8)
    tube('Kettle_Handle', [(1.69, 2.94, 1.17), (1.7, 2.94, 1.26), (1.78, 2.94, 1.26), (1.79, 2.94, 1.17)], 0.008, mat('KettleWood', (0.42, 0.28, 0.17), 0.5), res=10)
    # bottles near stove (soy, oil, mirin) + salt pot
    for k, (x, col, h) in enumerate([(1.52, (0.12, 0.05, 0.03), 0.2), (1.465, (0.85, 0.7, 0.3), 0.24), (1.415, (0.65, 0.45, 0.25), 0.18)]):
        lathe(f'Bottle{k}', [(0.0, 0.0), (0.026, 0.0), (0.027, 0.01), (0.027, h * 0.65), (0.012, h * 0.82), (0.011, h), (0.0, h)], (x, 3.13, 0.851), mat(f'BottleGlass{k}', col, 0.08, coat=0.5), steps=24)
        cyl(f'BottleCap{k}', 0.012, 0.02, (x, 3.13, 0.851 + h), mat('CapRed', (0.75, 0.15, 0.12), 0.4), verts=16)
    # paper towel holder under upper cabinet
    tube('Towel_Rod', [(0.862, 3.12, 1.3), (1.138, 3.12, 1.3)], 0.0042, M['chrome'], res=2)
    for k, x in enumerate((0.856, 1.144)):     # bent-wire brackets screwed to the wall
        tube(f'Towel_Bracket{k}', [(x, 3.12, 1.3), (x, 3.16, 1.33), (x, 3.198, 1.335)], 0.0032, M['chrome'], res=4)
    cyl('PaperTowel', 0.055, 0.24, (1.0, 3.12, 1.3), M['paper'], axis='X', verts=32)
    cyl('PaperTowel_Core', 0.02, 0.242, (0.999, 3.12, 1.3), mat('Cardboard', (0.62, 0.48, 0.32), 0.9), axis='X', verts=16)
    # fridge magnets (cute shapes) + a little memo
    mag_cols = [(0.86, 0.22, 0.2), (0.25, 0.58, 0.32), (0.95, 0.75, 0.2), (0.35, 0.55, 0.85), (0.95, 0.6, 0.65), (0.98, 0.98, 0.95)]
    import random as _r
    rr = _r.Random(4)
    for k in range(9):
        x = 2.42 + rr.random() * 0.42; z = 0.25 + rr.random() * 0.65
        if 0.55 < z < 0.75 and x > 2.6: z += 0.2
        shape = k % 3
        c = mag_cols[k % len(mag_cols)]
        if shape == 0:
            o = cyl(f'Magnet{k}', 0.018 + rr.random() * 0.008, 0.008, (x, 2.566, z), mat(f'Magnet{k}', c, 0.3, coat=0.6), axis='Y', verts=24, bevel=0.003)
            o.rotation_euler = (math.radians(180), 0, 0)
        elif shape == 1:
            o = box(f'Magnet{k}', (0.03, 0.01, 0.022), (x, 2.556, z), mat(f'Magnet{k}', c, 0.3, coat=0.6), bevel=0.006, segs=4)
        else:
            o = lathe(f'Magnet{k}', [(0.0, 0.0), (0.016, 0.0), (0.017, 0.004), (0.012, 0.009), (0.0, 0.01)], (x, 2.568, z), mat(f'Magnet{k}', c, 0.25, coat=0.7), steps=20)
            o.rotation_euler = (math.radians(90), 0, 0)
    box('Fridge_Memo', (0.1, 0.002, 0.14), (2.47, 2.564, 1.12), M['paper'], bevel=0.0005)
    tag(empty('Fridge_RecipeSlot', (2.75, 2.562, 1.15)), slot='recipe')
    # wall clock above partition (DK side)
    lathe('WallClock_Rim', [(0.0, 0.0), (0.15, 0.0), (0.155, 0.01), (0.15, 0.035), (0.0, 0.035)], (0, 0, 0), M['oak2'], steps=64).location = (3.34, 1.5, 2.2)
    bpy.data.objects['WallClock_Rim'].rotation_euler = (0, math.radians(-90), 0)
    cyl('WallClock_Face', 0.135, 0.002, (3.305, 1.5, 2.2), mat('ClockFace', (0.96, 0.94, 0.88), 0.4), axis='X', verts=64)
    bpy.data.objects['WallClock_Face'].location = (3.305 - 0.002, 1.5, 2.2)
    # genkan: umbrella stand with wet umbrella, sneakers
    lathe('UmbrellaStand', [(0.0, 0.0), (0.09, 0.0), (0.095, 0.4), (0.09, 0.41), (0.0, 0.41)], (1.15, 0.12, -0.12), mat('StandSteel', (0.25, 0.27, 0.28), 0.35, 0.8), steps=32)
    tube('Umbrella_Shaft', [(1.15, 0.12, -0.08), (1.14, 0.13, 0.75)], 0.006, M['chrome'])
    tube('Umbrella_Handle', [(1.14, 0.13, 0.75), (1.14, 0.13, 0.85), (1.17, 0.13, 0.87), (1.19, 0.13, 0.83)], 0.012, mat('UmbrellaHandle', (0.35, 0.22, 0.12), 0.4))
    lathe('Umbrella_Canopy', [(0.0, 0.0), (0.012, 0.0), (0.045, 0.2), (0.05, 0.45), (0.035, 0.6), (0.008, 0.66), (0.0, 0.67)], (1.145, 0.125, 0.05), mat('UmbrellaFabric', (0.62, 0.17, 0.2), 0.35, coat=0.6, coat_rough=0.15), steps=10)
    for k, (x, rot) in enumerate([(0.62, 0.15), (0.8, -0.1)]):
        sh = box(f'Sneaker{k}', (0.1, 0.27, 0.07), (x - 0.05, 0.45, -0.12), mat('SneakerCanvas', (0.92, 0.9, 0.85), 0.8), bevel=0.03, segs=4)
        sh.rotation_euler = (0, 0, rot)
        box(f'Sneaker{k}_Sole', (0.105, 0.275, 0.02), (x - 0.052, 0.448, -0.12), M['rubber'], bevel=0.008, segs=3).rotation_euler = (0, 0, rot)
    # moving boxes (just moved in!) in main room corner
    card = mat('CardboardBox', (0.66, 0.5, 0.33), 0.85)
    tape = mat('PackTape', (0.78, 0.64, 0.42), 0.35)
    for k, (x, y, z, sx, sy, sz, rot) in enumerate([(3.62, 0.15, 0.0, 0.5, 0.4, 0.35, 0.05), (3.64, 0.17, 0.35, 0.42, 0.34, 0.3, -0.12), (4.2, 0.12, 0.0, 0.45, 0.45, 0.4, 0.2)]):
        e = empty(f'MoveBox{k}', (x + sx / 2, y + sy / 2, z))
        box(f'MoveBox{k}_Body', (sx, sy, sz), (x, y, z), card, bevel=0.006, segs=2, parent=e)
        box(f'MoveBox{k}_Tape', (0.05, sy + 0.002, 0.002), (x + sx / 2 - 0.025, y - 0.001, z + sz), tape, bevel=0.0005, parent=e)
        box(f'MoveBox{k}_TapeF', (0.05, 0.002, 0.08), (x + sx / 2 - 0.025, y - 0.002, z + sz - 0.08), tape, bevel=0.0005, parent=e)
        e.rotation_euler = (0, 0, rot)

import kitchen, furniture, rooms
floorplate(); walls(); kitchen.build(M)
furniture.build()
rooms.build(curtain)
stations(); props()

# lightmap UVs for static meshes are generated in bake step; export now
os.makedirs(os.path.dirname(OUT), exist_ok=True)
bpy.ops.wm.save_as_mainfile(filepath=os.path.join(ROOT, 'assets_src', 'apartment.blend'))
export_glb(OUT)
print('EXPORTED', OUT, len(bpy.data.objects), 'objects')
