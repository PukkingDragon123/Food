"""Hand-modeled Japanese apartment kitchen: system kitchen, gas table, hood, fridge, wire rack,
microwave, toaster oven, rice cooker, pantry. Object names/pivots are read by src/world/apartment.js."""
import bpy, bmesh, math, random
from mathutils import Vector, Matrix
from blib import mat, box, cyl, lathe, tube, empty, tag, link_parent, apply_mods, box_uv, mesh_obj, _finish, import_ph, import_glb
from craft import (rrect, circle2, slab, sweep, loft, shell, bevel_mod, jitter, vcolor, planar_uv, decal_mat,
                   vcol_mat, join, origin_to, screw, bar_pull, text_mesh, resample)

R = random.Random(7)
M = {}


def materials(base):
    M.update(base)
    M.update(
        enamel=mat('EnamelBlack', (0.025, 0.025, 0.027), 0.28, coat=0.5, coat_rough=0.15),
        enamel_g=mat('EnamelGraphite', (0.12, 0.12, 0.125), 0.35, 0.2),
        burner=mat('BurnerAlloy', (0.62, 0.6, 0.56), 0.42, 0.85),
        glass_dark=mat('SmokedGlass', (0.02, 0.02, 0.025), 0.05, coat=1.0, coat_rough=0.02),
        gasket=mat('GasketRubber', (0.78, 0.78, 0.76), 0.6),
        liner=mat('FridgeLiner', (0.94, 0.95, 0.95), 0.22),
        led=mat('FridgeLED', (1, 1, 1), 0.3, emission=(0.86, 0.93, 1.0), emit_strength=0.0),
        wire=mat('WireBlack', (0.03, 0.03, 0.03), 0.42, 0.6),
        ovenbody=mat('OvenWhite', (0.9, 0.88, 0.83), 0.32, coat=0.3, coat_rough=0.2),
        knob=mat('OvenKnob', (0.1, 0.095, 0.09), 0.38),
        pointer=mat('OvenPointer', (0.85, 0.32, 0.18), 0.4),
        quartz=mat('QuartzTube', (0.95, 0.93, 0.9), 0.05, transmission=0.9, alpha=0.5),
        coil=mat('OvenElement', (0.2, 0.06, 0.03), 0.6, emission=(1.0, 0.35, 0.08), emit_strength=0.0),
        cavity=mat('OvenCavity', (0.16, 0.15, 0.14), 0.55, 0.8),
        hose=mat('GasHoseOrange', (0.85, 0.36, 0.1), 0.55),
        valve=mat('GasValveYellow', (0.9, 0.7, 0.12), 0.4),
        grout=mat('Grout', (0.74, 0.73, 0.7), 0.95),
        tileglaze=vcol_mat('TileGlaze', (0.95, 0.94, 0.91), 0.12, coat=0.0),
        p_toaster=decal_mat('PrintToasterPanel', 'toaster_panel.png', 0.4),
        p_micro=decal_mat('PrintMicrowavePanel', 'microwave_panel.png', 0.35),
        p_microdoor=decal_mat('PrintMicrowaveDoor', 'microwave_door.png', 0.08, coat=1.0),
        p_stove=decal_mat('PrintStovePanel', 'stove_panel.png', 0.3),
        p_gastop=decal_mat('PrintGasGlassTop', 'gas_glass_top.png', 0.06, coat=1.0),
        p_hood=decal_mat('PrintHoodPanel', 'hood_panel.png', 0.4),
        p_fridge=decal_mat('PrintFridgePanel', 'fridge_panel.png', 0.3),
        p_rice=decal_mat('PrintRicePanel', 'rice_panel.png', 0.3),
        ricebody=mat('RiceCookerBody', (0.93, 0.92, 0.89), 0.3, coat=0.4, coat_rough=0.2),
        ricelid=mat('RiceCookerLid', (0.78, 0.76, 0.72), 0.35, 0.6),
        pocket=mat('PocketPlastic', (0.9, 0.93, 0.95), 0.12, alpha=0.55),
        crisper=mat('CrisperPlastic', (0.86, 0.9, 0.9), 0.1, alpha=0.5),
        fglass=mat('FridgeGlass', (0.85, 0.92, 0.95), 0.03, alpha=0.3),
    )


def cut(target, cutter, transfer=True):
    md = target.modifiers.new('Cut', 'BOOLEAN'); md.operation = 'DIFFERENCE'; md.object = cutter
    md.solver = 'EXACT'
    if transfer:
        md.material_mode = 'TRANSFER'
    bpy.context.view_layer.objects.active = target
    while target.modifiers[0].name != md.name:
        bpy.ops.object.modifier_move_up(modifier=md.name)
    bpy.ops.object.modifier_apply(modifier=md.name)
    bpy.data.objects.remove(cutter)


def rbox(name, w, d, h, at, r=0.004, mat_=None, bevel=0.0, segs=3, radii=None):
    """Rounded-corner block (top-view rounded rect extruded up). at = bottom center."""
    return slab(name, rrect(w, d, r, 4, radii=radii), h, at=at, plane='XY', mat_=mat_, bevel=bevel, segs=segs)


# =================================================================== system kitchen
def panel_front(name, xa, xb, za, zb, yf, mat_, t=0.019, rail=0.05, boards=True):
    """Painted joinery front: moulded stiles and rails around a tongue-and-groove (or plain recessed) panel."""
    w, h = xb - xa, zb - za
    cx, cz = (xa + xb) / 2, (za + zb) / 2
    hw, hh = w / 2 - rail / 2, h / 2 - rail / 2
    fr = sweep(name + '_Frame', [(cx - hw, yf, cz - hh), (cx + hw, yf, cz - hh), (cx + hw, yf, cz + hh), (cx - hw, yf, cz + hh)],
               frame_profile(rail / 2, t), mat_, closed=True, up=(0, 1, 0), uv=0.5)
    pw, ph = w - 2 * rail + 0.012, h - 2 * rail + 0.012
    n = max(1, round(pw / 0.062)) if boards else 1
    parts = [fr]
    for i in range(n):
        bw = pw / n
        parts.append(slab(f'{name}_Bd{i}', rrect(bw - (0.0006 if n > 1 else 0), ph, 0.001, 1), 0.0095, at=(cx - pw / 2 + bw * (i + 0.5), yf + 0.0078 + R.uniform(-1, 1) * 0.0003, cz),
                          plane='XZ', mat_=mat_, bevel=0.0046 if n > 1 else 0.002, segs=3, uv=0.5))
    return parts


def cab_door(name, xa, xb, za, zb, yf, hinge, pull='top', t=0.019, mat_=None):
    g = 0.0016
    w, h = xb - xa - 2 * g, zb - za - 2 * g
    cx, cz = (xa + xb) / 2, (za + zb) / 2
    piv = (xa + g if hinge == 'L' else xb - g, yf + t, cz) if hinge in 'LR' else (cx, yf + t, cz)
    root = empty(name, piv)
    parts = panel_front(name, xa + g, xb - g, za + g, zb - g, yf, mat_ or M['cream'], t)
    if pull == 'top':
        zz = zb - g - 0.032
        parts.append(bar_pull(name + '_Pull', (xa + 0.06, yf, zz), (xb - 0.06, yf, zz), 0.026, 0.0052, M['brass']))
    elif pull == 'side':
        xx = (xb - 0.04) if hinge == 'L' else (xa + 0.04)
        parts.append(bar_pull(name + '_Pull', (xx, yf, zb - 0.06), (xx, yf, zb - 0.2), 0.026, 0.0052, M['brass']))
    d = join(parts, name + '_Mesh')
    link_parent(d, root)
    tag(root, hinge=hinge, interact='cabinet')
    return root


def counter():
    x0, x1, y0, y1 = 0.2, 2.3, 2.6, 3.2
    ztop = 0.85
    # carcass + recessed toe kick with a soft vinyl kick strip
    # the carcass stops under the sink and stands around it, so the basin is really open
    box('Counter_Carcass', (x1 - x0, y1 - y0 - 0.02, 0.48), (x0, y0 + 0.02, 0.1), M['cream_dk'], bevel=0.001)
    for nm, (ax, bx, ay, by) in {'L': (x0, 0.405, y0 + 0.02, y1), 'R': (0.995, x1, y0 + 0.02, y1), 'F': (0.405, 0.995, y0 + 0.02, 2.695), 'B': (0.405, 0.995, 3.105, y1)}.items():
        box('Counter_Carcass_' + nm, (bx - ax, by - ay, 0.23), (ax, ay, 0.58), M['cream_dk'], bevel=0.001)
    box('Counter_Plinth', (x1 - x0, 0.02, 0.098), (x0, y0 + 0.066, 0.0), M['plinth'], bevel=0.001)
    sweep('Counter_KickSeal', [(x0, y0 + 0.064, 0.004), (x1, y0 + 0.064, 0.004)],
          [(0, -0.004), (0.004, -0.004), (0.005, 0.0), (0.004, 0.004), (0, 0.004)], M['rubber'])
    slab('Counter_EndPanel', rrect(y1 - y0 - 0.02, 0.82, 0.002, 2), 0.018, at=(x1 - 0.018, y0 + 0.02 + (y1 - y0 - 0.02) / 2, 0.41), plane='YZ',
         mat_=M['cream'], bevel=0.002, uv=0.6)
    # doors and drawers (slab fronts, eased edges, turned-post bar pulls)
    cab_door('Cab_SinkL', 0.2, 0.7, 0.115, 0.795, y0, 'L')
    cab_door('Cab_SinkR', 0.7, 1.2, 0.115, 0.795, y0, 'R')
    for i, (za, zb) in enumerate([(0.605, 0.795), (0.36, 0.6), (0.115, 0.355)]):
        dr = empty(f'Drawer_Mid{i}', (1.35, y0, (za + zb) / 2))
        f = panel_front(f'Drawer_Mid{i}_Front', 1.2016, 1.4984, za + 0.0016, zb - 0.0016, y0, M['cream'], rail=0.036, boards=False)
        pl = bar_pull(f'Drawer_Mid{i}_Pull', (1.29, y0 + 0.007, (za + zb) / 2), (1.41, y0 + 0.007, (za + zb) / 2), 0.026, 0.005, M['brass'])
        link_parent(join(f + [pl], f'Drawer_Mid{i}_Mesh'), dr)
        tag(dr, interact='drawer')
    dr = empty('Drawer_Stove', (1.9, y0, 0.70))
    f = panel_front('Drawer_Stove_Front', 1.5016, 2.2984, 0.6071, 0.7939, y0, M['cream'], rail=0.036, boards=False)
    pl = [bar_pull(f'Drawer_Stove_Pull{k}', (xx - 0.07, y0 + 0.007, 0.7005), (xx + 0.07, y0 + 0.007, 0.7005), 0.026, 0.0052, M['brass']) for k, xx in enumerate((1.71, 2.09))]
    link_parent(join(f + pl, 'Drawer_Stove_Mesh'), dr)
    tag(dr, interact='drawer')
    cab_door('Cab_Stove', 1.5, 2.3, 0.115, 0.605, y0, 'R')

    # ---- stainless worktop: 8 mm deck with sink opening, rolled marine front edge, coved back upstand
    sx, sy, sw, sd, sr = 0.70, 2.90, 0.56, 0.38, 0.045
    top = slab('Countertop', [(x0 - 0.015, y0 - 0.02), (x1 + 0.015, y0 - 0.02), (x1 + 0.015, y1), (x0 - 0.015, y1)], 0.008,
               at=(0, 0, ztop - 0.008), plane='XY', mat_=M['steel'], holes=[rrect(sw, sd, sr, 6, sx, sy)[::-1]], uv=0.8)
    edge = [(-0.014, 0.0), (-0.004, 0.0), (-0.0012, 0.0032), (0.0016, 0.0044), (0.0046, 0.003), (0.0068, 0.0), (0.0078, -0.004),
            (0.0078, -0.034), (0.0068, -0.0372), (0.0042, -0.0384), (0.0022, -0.0366), (0.0022, -0.006), (-0.014, -0.006)]
    sweep('Countertop_Edge', [(x0 - 0.015, y1, ztop), (x0 - 0.015, y0 - 0.02, ztop), (x1 + 0.015, y0 - 0.02, ztop), (x1 + 0.015, y1, ztop)],
          edge, M['steel'], uv=0.8)
    up = [(0.0, 0.0), (0.016, 0.0), (0.0105, 0.0016), (0.006, 0.006), (0.0035, 0.012), (0.0032, 0.046), (0.0022, 0.0495), (0.0, 0.05)]
    sweep('Countertop_Upstand', [(x0 - 0.015, y1 - 0.0001, ztop), (x1 + 0.015, y1 - 0.0001, ztop)], up, M['steel'], uv=0.8)
    # ---- pressed sink bowl: drafted walls, generous floor radius, sloped floor to the drain
    secs = [(rrect(sw, sd, sr, 6, sx, sy), ztop - 0.008), (rrect(sw - 0.004, sd - 0.004, sr - 0.002, 6, sx, sy), ztop - 0.014),
            (rrect(sw - 0.024, sd - 0.024, 0.04, 6, sx, sy), 0.69), (rrect(sw - 0.036, sd - 0.036, 0.034, 6, sx, sy), 0.672),
            (rrect(sw - 0.06, sd - 0.06, 0.024, 6, sx, sy), 0.6655)]
    n = len(secs[0][0])
    drain = [(sx + 0.052 * math.cos(math.atan2(p[1] - sy, p[0] - sx)), sy + 0.052 * math.sin(math.atan2(p[1] - sy, p[0] - sx))) for p in secs[-1][0]]
    secs.append((drain, 0.6615))
    basin = loft('Sink_Basin', secs, mat('SinkSatin', (0.78, 0.78, 0.77), 0.3, 1.0), cap_bottom=False, smooth=70, uv=0.6)
    shell(basin, 0.0012, 1.0)
    # drain: flange, perforated basket, lift knob
    lathe('Sink_DrainFlange', [(0.04, 0.0), (0.054, 0.0), (0.0555, 0.0025), (0.052, 0.0045), (0.043, 0.0035), (0.04, 0.0)], (sx, sy, 0.6605), M['chrome'], steps=48)
    holes = []
    for ring_r, cnt in ((0.012, 8), (0.021, 14), (0.03, 20)):
        for k in range(cnt):
            a = k / cnt * math.tau + ring_r * 40
            holes.append(circle2(0.0019, 8, ring_r * math.cos(a), ring_r * math.sin(a))[::-1])
    slab('Sink_Basket', circle2(0.039, 48), 0.0012, at=(sx, sy, 0.657), plane='XY', mat_=M['steel_dark'], holes=holes)
    lathe('Sink_BasketCup', [(0.0, -0.055), (0.03, -0.055), (0.036, -0.03), (0.039, 0.0)], (sx, sy, 0.657), mat('DrainDark', (0.05, 0.05, 0.05), 0.6), steps=32)
    lathe('Sink_BasketKnob', [(0.0, 0.0), (0.007, 0.0), (0.0065, 0.006), (0.004, 0.009), (0.0, 0.0095)], (sx, sy, 0.6582), M['chrome'], steps=20)

    # ---- single-lever gooseneck faucet
    fx, fy = 0.70, 3.12
    lathe('Faucet_Rose', [(0.0, 0.0), (0.031, 0.0), (0.032, 0.002), (0.029, 0.007), (0.024, 0.0105), (0.0, 0.0105)], (fx, fy, ztop), M['chrome'], steps=48)
    lathe('Faucet_Body', [(0.0, 0.0), (0.0215, 0.0), (0.0215, 0.072), (0.0205, 0.08), (0.0178, 0.086), (0.0, 0.086)], (fx, fy, ztop + 0.01), M['chrome'], steps=48)
    tube('Faucet_Neck', [(fx, fy - 0.002, ztop + 0.07), (fx, fy - 0.004, ztop + 0.2), (fx, fy - 0.03, ztop + 0.28), (fx, fy - 0.11, ztop + 0.29),
                         (fx, fy - 0.165, ztop + 0.24), (fx, fy - 0.172, ztop + 0.2)], 0.0105, M['chrome'], res=16, bevel_res=6)
    lathe('Faucet_Aerator', [(0.0, 0.0), (0.0118, 0.0), (0.0125, 0.003), (0.0122, 0.018), (0.0105, 0.02), (0.0, 0.02)], (fx, fy - 0.172, ztop + 0.18), M['chrome'], steps=32)
    lathe('Faucet_AeratorMesh', [(0.0, 0.0), (0.0095, 0.0), (0.0095, 0.0006), (0.0, 0.0006)], (fx, fy - 0.172, ztop + 0.1795), mat('AeratorMesh', (0.25, 0.25, 0.26), 0.7, 0.8), steps=24)
    lv = empty('Faucet_LeverPivot', (fx, fy, ztop + 0.096))
    lev = slab('Faucet_Lever', [(-0.004, -0.006), (0.004, -0.006), (0.006, 0.02), (0.009, 0.075), (0.007, 0.112), (0.0, 0.118), (-0.007, 0.112), (-0.009, 0.075), (-0.006, 0.02)],
               0.009, at=(0, 0, -0.0045), plane='XY', mat_=M['chrome'], bevel=0.003, segs=3)
    apply_mods(lev)
    lev.matrix_world = Matrix.Translation((fx, fy + 0.004, ztop + 0.1)) @ Matrix.Rotation(math.pi, 4, 'Z') @ Matrix.Rotation(math.radians(8), 4, 'X')
    link_parent(lev, lv)
    tag(lv, interact='faucet')

    # ---- handmade subway tiles with real grout joints and glaze variation
    regions = [(0.2, 0.35, ztop, 1.75), (0.35, 1.05, ztop, 1.25), (1.05, 2.3, ztop, 1.80)]
    for xa, xb, za, zb in regions:
        box(f'Backsplash_Grout{xa:.2f}', (xb - xa, 0.004, zb - za), (xa, 3.196, za), M['grout'], bevel=0)
    bm = bmesh.new()
    cl = bm.loops.layers.color.new('Color')
    TW, TH, J = 0.15, 0.075, 0.0028
    zi = 0
    z = ztop + 0.002
    while z < 1.8:
        off = (TW / 2) if zi % 2 else 0.0
        x = 0.2 - off
        while x < 2.3:
            for xa, xb, za, zb in regions:
                ta, tb = max(x + J / 2, xa + J / 2), min(x + TW - J / 2, xb - J / 2)
                za2, zb2 = max(z + J / 2, za + J / 2), min(z + TH - J / 2, zb - J / 2)
                if tb - ta > 0.01 and zb2 - za2 > 0.01:
                    proud = 0.0062 + R.uniform(-0.0004, 0.0004)
                    tilt = R.uniform(-0.0004, 0.0004)
                    shade = 0.93 + R.random() * 0.07
                    tint = (shade, shade * (0.995 + R.random() * 0.01), shade * (0.98 + R.random() * 0.02))
                    vs = []
                    for (px, pz) in [(ta, za2), (tb, za2), (tb, zb2), (ta, zb2)]:
                        vs.append(bm.verts.new((px, 3.196 - proud - tilt * (pz - za2) / TH, pz)))
                    bk = [bm.verts.new((v.co.x, 3.196, v.co.z)) for v in vs]
                    fs = [bm.faces.new(vs[::-1])]
                    for i in range(4):
                        j = (i + 1) % 4
                        fs.append(bm.faces.new((vs[i], vs[j], bk[j], bk[i])))
                    for f in fs:
                        for lp in f.loops:
                            lp[cl] = (*tint, 1.0)
            x += TW
        z += TH
        zi += 1
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    tiles = mesh_obj('Backsplash_Tiles', bm)
    _finish(tiles, M['tileglaze'], 0, 2, 40)
    bevel_mod(tiles, 0.0022, 3, 35)
    box_uv(tiles, 0.3)


# =================================================================== gas table
def gas_table():
    x0, x1, y0, y1, z0 = 1.58, 2.22, 2.70, 3.16, 0.85
    W, D = x1 - x0, y1 - y0
    cx, cy = (x0 + x1) / 2, (y0 + y1) / 2
    for fx in (x0 + 0.05, x1 - 0.05):
        for fy in (y0 + 0.05, y1 - 0.05):
            lathe(f'Stove_Foot{fx:.2f}{fy:.2f}', [(0, 0), (0.014, 0), (0.015, 0.006), (0.012, 0.012), (0, 0.012)], (fx, fy, z0), M['rubber'], steps=16)
    body = rbox('Stove_Body', W - 0.006, D - 0.006, 0.128, (cx, cy, z0 + 0.012), 0.018, M['enamel_g'], bevel=0.003)
    burners = [(x0 + 0.16, cy + 0.02), (x1 - 0.16, cy + 0.02)]
    top = slab('Stove_GlassTop', rrect(W, D, 0.022, 6), 0.006, at=(cx, cy, z0 + 0.14), plane='XY', mat_=M['p_gastop'], bevel=0.0022, segs=3,
               holes=[circle2(0.078, 48, bx - cx, by - cy)[::-1] for bx, by in burners])
    planar_uv(top, (x0, y0, 0), (1, 0, 0), (0, 1, 0), (W, D))
    # front fascia with printed scales, framed fish-grill door
    fz0, fz1 = z0 + 0.018, z0 + 0.136
    fas = slab('Stove_Fascia', rrect(W - 0.02, fz1 - fz0, 0.006, 3), 0.004, at=(cx, y0 - 0.001, (fz0 + fz1) / 2), plane='XZ', mat_=M['p_stove'], bevel=0.0015)
    planar_uv(fas, (x0 + 0.01, 0, fz0), (1, 0, 0), (0, 0, 1), (W - 0.02, fz1 - fz0))
    gd = slab('Stove_GrillDoor', rrect(0.3, 0.078, 0.012, 4), 0.014, at=(cx, y0 - 0.014, z0 + 0.07), plane='XZ', mat_=M['enamel'], bevel=0.003)
    gw = slab('Stove_GrillWindow', rrect(0.2, 0.034, 0.006, 4), 0.004, at=(cx, y0 - 0.0155, z0 + 0.062), plane='XZ', mat_=M['glass_dark'], bevel=0.0012)
    gh = bar_pull('Stove_GrillHandle', (cx - 0.09, y0 - 0.014, z0 + 0.097), (cx + 0.09, y0 - 0.014, z0 + 0.097), 0.016, 0.0045, M['steel'])
    join([gd, gw, gh], 'Stove_Grill')
    # push-turn knobs aligned to printed rings
    for i, kx in enumerate([x0 + 0.01 + (W - 0.02) * 175 / 1600, x0 + 0.01 + (W - 0.02) * 1425 / 1600]):
        kz = fz1 - (fz1 - fz0) * 175 / 400
        k = empty(f'Stove_Knob{i}', (kx, y0 - 0.005, kz))
        disc = lathe(f'Stove_Knob{i}_Disc', [(0, 0), (0.028, 0), (0.0285, 0.004), (0.027, 0.011), (0.024, 0.014), (0, 0.014)], (0, 0, 0), M['enamel'], steps=40)
        disc.matrix_world = Matrix.Translation((kx, y0 - 0.005, kz)) @ Matrix.Rotation(math.pi / 2, 4, 'X')
        grip = slab(f'Stove_Knob{i}_Grip', [(-0.0055, -0.024), (0.0055, -0.024), (0.0065, 0.0), (0.0055, 0.024), (-0.0055, 0.024), (-0.0065, 0.0)], 0.022,
                    at=(kx, y0 - 0.0335, kz), plane='XZ', mat_=M['steel'], bevel=0.0035, segs=4)
        tick = slab(f'Stove_Knob{i}_Tick', rrect(0.0022, 0.014, 0.001, 2), 0.0008, at=(kx, y0 - 0.0343, kz + 0.012), plane='XZ', mat_=M['pointer'])
        dk = join([disc, grip, tick], f'Stove_Knob{i}_Mesh')
        link_parent(dk, k)
        tag(k, interact='stove_knob')
    # burners: enamel spill cup, cast crown with 36 flame ports, enamel cap, spring Si sensor, cast trivet
    for i, (bx, by) in enumerate(burners):
        zt = z0 + 0.146
        cup = lathe(f'Stove_Cup{i}', [(0.0, -0.012), (0.03, -0.012), (0.05, -0.006), (0.072, -0.002), (0.078, 0.0), (0.0795, 0.002), (0.0, 0.002)], (bx, by, zt - 0.004), M['enamel'], steps=56)
        pts = []
        for k in range(36):
            a0 = k / 36 * math.tau
            for da, r in ((0.0, 0.043), (0.55, 0.043), (0.6, 0.0395), (0.95, 0.0395)):
                a = a0 + da / 36 * math.tau
                pts.append((r * math.cos(a), r * math.sin(a)))
        crown = slab(f'Stove_Crown{i}', pts, 0.013, at=(bx, by, zt - 0.006), plane='XY', mat_=M['burner'], holes=[circle2(0.029, 36)[::-1]], bevel=0.0006, segs=1)
        cap = lathe(f'Stove_Cap{i}', [(0.0, 0.0), (0.0405, 0.0), (0.041, 0.003), (0.037, 0.008), (0.024, 0.0115), (0.0, 0.0125)], (bx, by, zt + 0.007), M['enamel'], steps=48)
        sen = lathe(f'Stove_Sensor{i}', [(0.0, 0.0), (0.0085, 0.0), (0.0085, 0.022), (0.0078, 0.026), (0.0, 0.027)], (bx, by, zt + 0.009), M['chrome'], steps=24)
        helix = [(bx + 0.0068 * math.cos(t * 0.9), by + 0.0068 * math.sin(t * 0.9), zt + 0.012 + t * 0.0009) for t in range(18)]
        spr = tube(f'Stove_Spring{i}', helix, 0.0009, M['steel_dark'], res=4, bevel_res=1)
        ring = tube(f'Stove_TrivetRing{i}', [(bx + 0.112 * math.cos(a), by + 0.112 * math.sin(a), zt + 0.004) for a in [j * math.tau / 20 for j in range(20)]], 0.0042, M['enamel'], res=4, cyclic=True)
        prongs = []
        for j in range(5):
            a = j * math.tau / 5 + math.pi / 2
            prof = [(0.116, 0.0), (0.116, 0.008), (0.104, 0.03), (0.07, 0.034), (0.058, 0.03), (0.058, 0.026), (0.07, 0.026), (0.1, 0.022), (0.106, 0.0)]
            pr = slab(f'Stove_Prong{i}_{j}', prof, 0.0062, at=(0, -0.0031, 0), plane='XZ', mat_=M['enamel'], bevel=0.0012, segs=2)
            apply_mods(pr)
            pr.matrix_world = Matrix.Translation((bx, by, zt + 0.0)) @ Matrix.Rotation(a, 4, 'Z')
            prongs.append(pr)
        join([cup, crown, cap, sen, spr, ring] + prongs, f'Stove_Burner{i}')
    # wall gas tap + braided orange hose (ガス栓)
    gx, gy, gz = x1 + 0.05, 3.19, z0 + 0.12
    gt = lathe('GasTap_Body', [(0, 0), (0.018, 0), (0.019, 0.004), (0.014, 0.012), (0.012, 0.05), (0.0, 0.05)], (0, 0, 0), M['chrome'], steps=24)
    gt.matrix_world = Matrix.Translation((gx, gy, gz)) @ Matrix.Rotation(math.pi / 2, 4, 'X')
    lev = slab('GasTap_Lever', rrect(0.012, 0.05, 0.005, 3), 0.008, at=(gx, gy - 0.03, gz + 0.022), plane='XZ', mat_=M['valve'], bevel=0.003)
    join([gt, lev], 'GasTap')
    tube('Stove_Hose', [(gx, gy - 0.05, gz), (gx - 0.01, gy - 0.07, gz - 0.03), (x1 - 0.01, y1 - 0.02, z0 + 0.02), (x1 - 0.04, y1 - 0.03, z0 + 0.04)], 0.0068, M['hose'], res=12)


# =================================================================== hood + upper cabinet
def frame_profile(s0, t):
    """Stile/rail section (s: outer edge -s0 .. inner edge +s0, d: depth from the face): eased outer arris,
    flat face, ovolo-moulded inner edge stepping down to the panel groove."""
    return [(-s0, 0.0022), (-s0 + 0.0008, 0.0006), (-s0 + 0.0025, 0.0), (s0 - 0.012, 0.0), (s0 - 0.0075, 0.0012), (s0 - 0.0042, 0.0035),
            (s0 - 0.0018, 0.0068), (s0 - 0.0004, 0.0105), (s0, 0.013), (s0, t), (-s0, t)]


def frame_door(name, xa, xb, za, zb, yf, hinge, mat_, t=0.019, rail=0.052, knob='brass'):
    g = 0.0016
    w, h = xb - xa - 2 * g, zb - za - 2 * g
    cx, cz = (xa + xb) / 2, (za + zb) / 2
    root = empty(name, (xa + g if hinge == 'L' else xb - g, yf + t, cz))
    hw, hh = w / 2 - rail / 2, h / 2 - rail / 2
    path = [(cx - hw, yf, cz - hh), (cx + hw, yf, cz - hh), (cx + hw, yf, cz + hh), (cx - hw, yf, cz + hh)]
    # stile/rail section: flat outer face, ovolo-rounded inner edge, square back
    s0 = rail / 2
    fr = sweep(name + '_Frame', path, frame_profile(s0, t), mat_, closed=True, up=(0, 1, 0), uv=0.5)
    pn = slab(name + '_Panel', rrect(w - 2 * rail + 0.012, h - 2 * rail + 0.012, 0.002, 2), 0.009, at=(cx, yf + 0.007, cz), plane='XZ', mat_=mat_, bevel=0.003, segs=3)
    kx = (xb - 0.035) if hinge == 'L' else (xa + 0.035)
    kn = lathe(name + '_Knob', [(0, 0), (0.009, 0), (0.0095, 0.002), (0.005, 0.009), (0.0055, 0.014), (0.0115, 0.02), (0.012, 0.024), (0.008, 0.028), (0, 0.0285)],
               (0, 0, 0), M['brass'], steps=32)
    kn.matrix_world = Matrix.Translation((kx, yf, za + 0.05)) @ Matrix.Rotation(math.pi / 2, 4, 'X')
    d = join([fr, pn, kn], name + '_Mesh')
    link_parent(d, root)
    tag(root, hinge=hinge, interact='cabinet')
    return root


def hood_and_upper():
    x0, x1 = 1.55, 2.25
    side = [(3.2, 2.12), (2.718, 2.12), (2.703, 2.112), (2.7, 2.1), (2.7, 1.842), (2.704, 1.828), (2.716, 1.82), (3.2, 1.82)]
    bm = bmesh.new()
    a = [bm.verts.new((x0, y, z)) for y, z in side]
    b = [bm.verts.new((x1, y, z)) for y, z in side]
    bm.faces.new(a); bm.faces.new(b[::-1])
    for i in range(len(side)):
        j = (i + 1) % len(side)
        bm.faces.new((a[i], b[i], b[j], a[j]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    hb = mesh_obj('Hood_Body', bm)
    _finish(hb, M['steel'], 0, 2, 40); bevel_mod(hb, 0.003, 3, 35); box_uv(hb, 0.6)
    # underside: rectifier plate with a dark suction slot around it, lamp lens, button strip
    slab('Hood_Slot', rrect(x1 - x0 - 0.03, 0.47, 0.01, 4), 0.002, at=((x0 + x1) / 2, 2.955, 1.8195), plane='XY', mat_=M['blackmatte'])
    slab('Hood_Plate', rrect(x1 - x0 - 0.07, 0.42, 0.012, 4), 0.004, at=((x0 + x1) / 2, 2.958, 1.811), plane='XY', mat_=M['steel_dark'], bevel=0.0015)
    slab('Hood_LightLens', rrect(0.16, 0.05, 0.01, 4), 0.003, at=((x0 + x1) / 2, 2.78, 1.809), plane='XY',
         mat_=mat('HoodLens', (1, 0.98, 0.94), 0.4, emission=(1, 0.95, 0.85), emit_strength=0.0), bevel=0.001)
    pn = slab('Hood_Buttons', rrect(0.2, 0.0375, 0.004, 3), 0.003, at=((x0 + x1) / 2 + 0.16, 2.6985, 1.86), plane='XZ', mat_=M['p_hood'], bevel=0.0008)
    planar_uv(pn, ((x0 + x1) / 2 + 0.06, 0, 1.86 - 0.01875), (1, 0, 0), (0, 0, 1), (0.2, 0.0375))
    # upper cabinet over the hood: frame-and-panel oak doors with turned brass knobs
    box('Upper_Hood_Carcass', (0.8, 0.35, 0.27), (1.5, 2.85, 2.12), M['cream_dk'], bevel=0.001)
    for i, (xa, xb, hg) in enumerate([(1.5, 1.9, 'L'), (1.9, 2.3, 'R')]):
        frame_door(f'Cab_Upper{i}', xa, xb, 2.124, 2.388, 2.831, hg, M['oak2'])


def close_hinged_lid(objs, prefixes=('FutaMetal', 'FutaPlastic', 'FutaTop', 'Uchibuta')):
    """The downloaded rice cooker is modelled with its lid flung open. Swing it shut about its hinge: the lid's
    axis is the least-variance direction of its vertices (outer side faces back while open), the hinge is the
    lowest band of the open lid; rotate so the axis points straight up again."""
    import numpy as np
    from mathutils import Matrix
    lid = [o for o in objs if o.type == 'MESH' and o.name.startswith(prefixes)]
    if not lid:
        return
    P = np.array([tuple(o.matrix_world @ v.co) for o in lid for v in o.data.vertices])
    w, V = np.linalg.eigh(np.cov((P - P.mean(0)).T))
    n = Vector(V[:, 0])
    if n.y < 0:
        n = -n
    piv = Vector(P[P[:, 2] < P[:, 2].min() + 0.04 * (P[:, 2].max() - P[:, 2].min())].mean(0))
    M_ = Matrix.Translation(piv) @ n.rotation_difference(Vector((0, 0, 1))).to_matrix().to_4x4() @ Matrix.Translation(-piv)
    for o in lid:
        o.matrix_world = M_ @ o.matrix_world
    bpy.context.view_layer.update()
    Q = [o.matrix_world @ Vector(c) for o in lid for c in o.bound_box]
    print('LID closed', [round(min(q[i] for q in Q), 3) for i in range(3)], [round(max(q[i] for q in Q), 3) for i in range(3)])


# =================================================================== fridge
def fridge():
    x0, x1, y0, y1, H = 2.36, 2.92, 2.58, 3.2, 1.45
    W = x1 - x0
    cx = (x0 + x1) / 2
    yb = y0 + 0.04
    body = slab('Fridge_Body', rrect(W, y1 - yb, 0.0, 4, radii=(0.004, 0.004, 0.02, 0.02)), H - 0.02, at=(cx, (yb + y1) / 2, 0.02), plane='XY', mat_=M['fridge'], uv=0.7)
    bevel_mod(body, 0.008, 4, 40)
    apply_mods(body)
    for nm, za, zb in (('main', 0.06, 0.94), ('frz', 1.0, 1.415)):
        c = slab('cav_' + nm, rrect(W - 0.06, 0.6, 0.03, 5), zb - za, at=(cx, yb - 0.1 + 0.3 + 0.0, za), plane='XY', mat_=M['liner'], bevel=0.02, segs=4)
        apply_mods(c)
        cut(body, c)
    # kick grille: horizontal louvres
    gr = slab('Fridge_Grille', rrect(W - 0.03, 0.04, 0.006, 3), 0.008, at=(cx, yb - 0.006, 0.042), plane='XZ', mat_=M['blackmatte'], bevel=0.0015,
              holes=[rrect(W - 0.08, 0.0035, 0.0017, 2, 0, -0.012 + k * 0.008)[::-1] for k in range(4)])
    for fx in (x0 + 0.04, x1 - 0.04):
        lathe(f'Fridge_Foot{fx:.2f}', [(0, 0), (0.016, 0), (0.016, 0.006), (0.009, 0.01), (0.009, 0.02), (0, 0.02)], (fx, yb + 0.03, 0.0), M['plastic_g'], steps=20)
    # interior: glass shelves with trims, crisper drawer, LED bar
    for i, z in enumerate([0.32, 0.56, 0.78]):
        g = slab(f'Fridge_Shelf{i}', rrect(W - 0.07, 0.48, 0.006, 3), 0.005, at=(cx, yb + 0.27, z), plane='XY', mat_=M['fglass'], bevel=0.0015)
        sweep(f'Fridge_ShelfTrim{i}', [(x0 + 0.036, yb + 0.03, z + 0.0025), (x1 - 0.036, yb + 0.03, z + 0.0025)],
              [(0.0, -0.006), (0.006, -0.006), (0.008, 0.0), (0.006, 0.008), (0.0, 0.008)], M['plastic_w'])
    cr = slab('Fridge_Crisper', [(x0 + 0.035, yb + 0.02), (x1 - 0.035, yb + 0.02), (x1 - 0.035, yb + 0.5), (x0 + 0.035, yb + 0.5)], 0.19, at=(0, 0, 0.075), plane='XY', mat_=M['crisper'], bevel=0.008)
    inner = slab('cr_in', [(x0 + 0.04, yb + 0.025), (x1 - 0.04, yb + 0.025), (x1 - 0.04, yb + 0.495), (x0 + 0.04, yb + 0.495)], 0.2, at=(0, 0, 0.08), plane='XY')
    apply_mods(cr); cut(cr, inner, False)
    slab('Fridge_LED', rrect(W - 0.12, 0.012, 0.004, 2), 0.003, at=(cx, yb + 0.05, 0.935), plane='XY', mat_=M['led'])
    tag(empty('Fridge_InnerLight', (cx, y0 + 0.3, 0.9)), light='fridge')
    # doors: thick insulated, eased front, full-height finger groove on the latch side, magnetic gasket, liner pockets
    t = 0.052
    for nm, za, zb in [('Fridge_Door', 0.03, 0.965), ('Fridge_FreezerDoor', 0.978, 1.44)]:
        hgt = zb - za
        root = empty(nm, (x1 - 0.002, yb + 0.002, (za + zb) / 2))
        r = 0.014
        hw = W / 2 - 0.002
        pts = [(hw, t), (-hw, t), (-hw, 0.047), (-hw + 0.011, 0.044), (-hw + 0.0135, 0.039), (-hw + 0.011, 0.034), (-hw, 0.030), (-hw, r)]
        pts += [(-hw + r + r * math.cos(a), r + r * math.sin(a)) for a in [math.pi + k * math.pi / 12 for k in range(1, 7)]]
        pts += [(hw - r + r * math.cos(a), r + r * math.sin(a)) for a in [1.5 * math.pi + k * math.pi / 12 for k in range(0, 7)]]
        door = slab(nm + '_Shell', pts, hgt - 0.003, at=(cx, y0 - 0.008, za + 0.0015), plane='XY', mat_=M['fridge'], uv=0.7)
        bevel_mod(door, 0.007, 4, 40)
        gpath = [(x0 + 0.018, yb + 0.004, za + 0.018), (x1 - 0.018, yb + 0.004, za + 0.018), (x1 - 0.018, yb + 0.004, zb - 0.018), (x0 + 0.018, yb + 0.004, zb - 0.018)]
        gk = sweep(nm + '_Gasket', gpath, [(-0.009, 0.0), (0.009, 0.0), (0.0095, 0.004), (0.006, 0.0085), (-0.006, 0.0085), (-0.0095, 0.004)], M['gasket'], closed=True, up=(0, 1, 0))
        lin = slab(nm + '_Liner', rrect(W - 0.05, hgt - 0.05, 0.02, 4), 0.006, at=(cx, yb + 0.002, (za + zb) / 2), plane='XZ', mat_=M['liner'], bevel=0.004)
        parts = [door, gk, lin]
        if nm == 'Fridge_Door':
            for k, z in enumerate([0.16, 0.44, 0.72]):
                pk = slab(f'{nm}_Pocket{k}', [(x0 + 0.04, yb + 0.008), (x1 - 0.04, yb + 0.008), (x1 - 0.04, yb + 0.085), (x0 + 0.04, yb + 0.085)], 0.075 if k else 0.12, at=(0, 0, z), plane='XY', mat_=M['pocket'], bevel=0.006)
                inn = slab('pk_in', [(x0 + 0.044, yb + 0.006), (x1 - 0.044, yb + 0.006), (x1 - 0.044, yb + 0.081), (x0 + 0.044, yb + 0.081)], 0.2, at=(0, 0, z + 0.004), plane='XY')
                apply_mods(pk); cut(pk, inn, False)
                parts.append(pk)
            cups = [(x0 + 0.085 + k * 0.07, yb + 0.03 + m_ * 0.03) for k in range(6) for m_ in range(2)]
            egg = slab(f'{nm}_EggTray', [(x0 + 0.045, yb + 0.012), (x1 - 0.045, yb + 0.012), (x1 - 0.045, yb + 0.08), (x0 + 0.045, yb + 0.08)], 0.008, at=(0, 0, 0.726), plane='XY', mat_=M['plastic_w'], bevel=0.002,
                       holes=[circle2(0.0136, 16, ex, ey)[::-1] for ex, ey in cups])
            parts.append(egg)
            for k in range(6):
                for m_ in range(2):
                    parts.append(lathe(f'{nm}_EggCup{k}{m_}', [(0, -0.013), (0.008, -0.012), (0.012, -0.007), (0.0136, 0.0)], (x0 + 0.085 + k * 0.07, yb + 0.03 + m_ * 0.03, 0.734), M['plastic_w'], steps=16))
            pn = slab(nm + '_Panel', rrect(0.075, 0.05, 0.006, 3), 0.0015, at=(x0 + 0.1, y0 - 0.0095, zb - 0.09), plane='XZ', mat_=M['p_fridge'], bevel=0.0006)
            planar_uv(pn, (x0 + 0.1 - 0.0375, 0, zb - 0.09 - 0.025), (1, 0, 0), (0, 0, 1), (0.075, 0.05))
            parts.append(pn)
            tag(empty('Fridge_EggTray', (x0 + 0.28, yb + 0.045, 0.735), root), slot='eggs')
        else:
            pass
        dm = join(parts, nm + '_Mesh')
        link_parent(dm, root)
        tag(root, hinge='R', interact='fridge')
    # hinge caps
    rbox('Fridge_HingeCapT', 0.05, 0.07, 0.012, (x1 - 0.03, y0 + 0.02, H), 0.01, M['plastic_g'], bevel=0.003)
    slab('Fridge_TopPanel', rrect(W - 0.01, y1 - yb - 0.02, 0.01, 3), 0.002, at=(cx, (yb + y1) / 2, H), plane='XY', mat_=M['plastic_g'])


# =================================================================== wire rack + appliances on it
def rack_post(name, x, y, h):
    prof = [(0.0, 0.0), (0.0095, 0.0)]
    z = 0.004
    while z < h - 0.01:
        prof += [(0.0095, z), (0.0083, z + 0.0035), (0.0095, z + 0.007)]
        z += 0.0254
    prof += [(0.0095, h - 0.004), (0.008, h), (0.0, h)]
    return lathe(name, prof, (x, y, 0.0), M['wire'], steps=12, smooth=80)


def wire_shelf(name, x0, x1, y0, y1, z):
    # bent wire: straight runs with tight rounded corners (points along the runs keep the spline from bowing out)
    fx0, fx1, fy0, fy1, r = x0 + 0.012, x1 - 0.012, y0 + 0.012, y1 - 0.012, 0.014
    loop = []
    for cx, cy, a0 in ((fx1 - r, fy0 + r, -90), (fx1 - r, fy1 - r, 0), (fx0 + r, fy1 - r, 90), (fx0 + r, fy0 + r, 180)):
        for d in (0, 30, 60, 90):
            t = math.radians(a0 + d); loop.append((cx + r * math.cos(t), cy + r * math.sin(t), z + 0.014))
    pts = []
    for i, p in enumerate(loop):
        q = loop[(i + 1) % len(loop)]; pts.append(p)
        if (Vector(q) - Vector(p)).length > 0.05:
            pts += [tuple(Vector(p).lerp(Vector(q), f)) for f in (0.04, 0.5, 0.96)]
    parts = [tube(name + '_Frame', pts,
                  0.0028, M['wire'], res=2, bevel_res=2, cyclic=True)]
    parts.append(tube(name + '_Lip', [(x0 + 0.012, y0 + 0.012, z + 0.003), (x1 - 0.012, y0 + 0.012, z + 0.003)], 0.0028, M['wire'], res=2, bevel_res=2))
    n = int((x1 - x0 - 0.04) / 0.021)
    for k in range(n + 1):
        x = x0 + 0.02 + k * (x1 - x0 - 0.04) / n
        parts.append(tube(f'{name}_Rod{k}', [(x, y0 + 0.012, z + 0.0155), (x, y1 - 0.012, z + 0.0155)], 0.0017, M['wire'], res=1, bevel_res=1))
    for yy in (y0 + 0.12, y1 - 0.12):
        parts.append(tube(f'{name}_Bar{yy:.2f}', [(x0 + 0.012, yy, z + 0.012), (x1 - 0.012, yy, z + 0.012)], 0.0022, M['wire'], res=1, bevel_res=1))
    for xi in (x0 + 0.0, x1 - 0.0):
        for yi in (y0, y1):
            parts.append(lathe(f'{name}_Collar{xi:.2f}{yi:.2f}', [(0.0098, -0.004), (0.0145, 0.0), (0.0145, 0.016), (0.0098, 0.018)], (xi + (0.0095 if xi < (x0 + x1) / 2 else -0.0095), yi + (0.0095 if yi == y0 else -0.0095), z), M['wire'], steps=12))
    return join(parts, name)


def range_rack():
    x0, x1, y0, y1 = 2.95, 3.33, 2.75, 3.2
    for xi in (x0 + 0.0095, x1 - 0.0095):
        for yi in (y0 + 0.0095, y1 - 0.0095):
            rack_post(f'Rack_Post{xi:.2f}{yi:.2f}', xi, yi, 1.64)
    for i, z in enumerate([0.05, 0.45, 0.86, 1.24, 1.6]):
        wire_shelf(f'Rack_Shelf{i}', x0, x1, y0, y1, z)
    toaster_oven(x0 + 0.01, y0 + 0.04, 0.878)
    # retro wood-panel microwave (Poly Haven, CC0) in place of the modelled one
    import_ph('vintage_microwave', ((x0 + x1) / 2, y0 + 0.2, 1.257), 0.0, 0.33)
    # Japanese rice cooker, lid up (Sketchfab, CC-BY) in place of the modelled one
    import_glb('sketchfab/rice_cooker_jp/rice_cooker_jp.glb', (3.14, 2.97, 0.468), 0.0, 0.135, drop=('Cube',), pre=close_hinged_lid)


def microwave(x0, y0, z0):
    W, D, H = 0.36, 0.38, 0.22
    b = slab('Microwave_Body', rrect(W, H, 0.014, 4), D, at=(x0 + W / 2, y0, z0 + 0.012 + H / 2), plane='XZ', mat_=M['plastic_w'], bevel=0.005)
    for fx in (x0 + 0.03, x0 + W - 0.03):
        for fy in (y0 + 0.04, y0 + D - 0.04):
            lathe(f'Microwave_Foot{fx:.2f}{fy:.2f}', [(0, 0), (0.01, 0), (0.011, 0.012), (0, 0.012)], (fx, fy, z0), M['rubber'], steps=12)
    vents = [slab(f'mv{k}', rrect(0.004, 0.06, 0.002, 2), 0.02, at=(x0 + W - 0.01, y0 + 0.12 + k * 0.011, z0 + 0.15), plane='YZ') for k in range(12)]
    vj = join(vents, 'mv_cut')
    apply_mods(b); cut(b, vj, False)
    root = empty('Microwave_Door', (x0 + 0.012, y0 - 0.002, z0 + 0.012 + H / 2))
    df = slab('Microwave_DoorFrame', rrect(0.262, 0.196, 0.01, 4), 0.014, at=(x0 + 0.012 + 0.131, y0 - 0.014, z0 + 0.012 + H / 2), plane='XZ', mat_=M['plastic_w'], bevel=0.003,
              holes=[rrect(0.2, 0.13, 0.008, 4, -0.012, 0.004)[::-1]])
    win = slab('Microwave_Window', rrect(0.204, 0.134, 0.008, 4), 0.004, at=(x0 + 0.131, y0 - 0.006, z0 + 0.012 + H / 2 + 0.004), plane='XZ', mat_=M['p_microdoor'])
    planar_uv(win, (x0 + 0.131 - 0.102, 0, z0 + 0.012 + H / 2 + 0.004 - 0.067), (1, 0, 0), (0, 0, 1), (0.204, 0.134))
    hd = slab('Microwave_Handle', rrect(0.018, 0.17, 0.008, 4), 0.022, at=(x0 + 0.255, y0 - 0.034, z0 + 0.012 + H / 2), plane='XZ', mat_=M['plastic_w'], bevel=0.004)
    link_parent(join([df, win, hd], 'Microwave_DoorMesh'), root)
    tag(root, hinge='L', interact='microwave')
    pn = slab('Microwave_Panel', rrect(0.074, 0.196, 0.006, 3), 0.004, at=(x0 + W - 0.046, y0 - 0.004, z0 + 0.012 + H / 2), plane='XZ', mat_=M['p_micro'], bevel=0.0012)
    planar_uv(pn, (x0 + W - 0.083, 0, z0 + 0.012 + H / 2 - 0.098), (1, 0, 0), (0, 0, 1), (0.074, 0.196))


def toaster_oven(x0, y0, z0):
    W, D, Hh = 0.36, 0.33, 0.235
    o = empty('ToasterOven', (x0, y0, z0))
    tag(o, interact='oven')
    zb = z0 + 0.012
    body = slab('Oven_Body', rrect(W, Hh, 0.0, 6, radii=(0.034, 0.034, 0.008, 0.008)), D, at=(x0 + W / 2, y0, zb + Hh / 2), plane='XZ', mat_=M['ovenbody'], uv=0.6)
    bevel_mod(body, 0.004, 3, 40)
    apply_mods(body)
    cav = slab('cav', rrect(0.25, 0.168, 0.012, 4), D - 0.04, at=(x0 + 0.015 + 0.125, y0 - 0.01, zb + 0.026 + 0.084), plane='XZ', mat_=M['cavity'], bevel=0.006)
    apply_mods(cav)
    cut(body, cav)
    side = [slab(f'sv{k}', rrect(0.006, 0.07, 0.003, 2), 0.03, at=(x0 + W - 0.012, y0 + 0.08 + k * 0.016, zb + 0.13), plane='YZ') for k in range(10)]
    sj = join(side, 'sv_cut'); cut(body, sj, False)
    link_parent(body, o)
    for fx in (x0 + 0.035, x0 + W - 0.035):
        for fy in (y0 + 0.04, y0 + D - 0.04):
            link_parent(lathe(f'Oven_Foot{fx:.2f}{fy:.2f}', [(0, 0), (0.012, 0), (0.013, 0.008), (0.01, 0.012), (0, 0.012)], (fx, fy, z0), M['rubber'], steps=16), o)
    # quartz heaters (glass tube + glowing coil) top and bottom
    for k, zz in enumerate([zb + 0.04, zb + 0.175]):
        for j, yy in enumerate([y0 + 0.09, y0 + 0.22]):
            q = tube(f'Oven_Quartz{k}{j}', [(x0 + 0.02, yy, zz), (x0 + 0.26, yy, zz)], 0.0058, M['quartz'], res=2, bevel_res=3)
            coil = tube(f'Oven_Element{k}{j}', [(x0 + 0.022 + t * 0.0024, yy + 0.0026 * math.cos(t * 1.9), zz + 0.0026 * math.sin(t * 1.9)) for t in range(100)], 0.0007, M['coil'], res=1, bevel_res=1)
            link_parent(q, o); link_parent(coil, o)
    # wire rack + crumb tray
    rk = [tube('Oven_RackFrame', [(x0 + 0.025, y0 + 0.03, zb + 0.083), (x0 + 0.255, y0 + 0.03, zb + 0.083), (x0 + 0.255, y0 + 0.3, zb + 0.083), (x0 + 0.025, y0 + 0.3, zb + 0.083)], 0.002, M['chrome'], res=2, bevel_res=2, cyclic=True)]
    for k in range(10):
        rk.append(tube(f'Oven_Wire{k}', [(x0 + 0.025, y0 + 0.045 + k * 0.026, zb + 0.084), (x0 + 0.255, y0 + 0.045 + k * 0.026, zb + 0.084)], 0.0014, M['chrome'], res=1, bevel_res=1))
    link_parent(join(rk, 'Oven_Rack'), o)
    tag(empty('Oven_TraySlot', (x0 + 0.14, y0 + 0.16, zb + 0.088), o), slot='oven_tray')
    ct = slab('Oven_CrumbTray', rrect(0.245, 0.012, 0.004, 2), 0.01, at=(x0 + 0.14, y0 - 0.006, zb + 0.009), plane='XZ', mat_=M['steel_dark'], bevel=0.002)
    link_parent(ct, o)
    # door: hinge at the bottom front, framed smoked glass, chrome bar handle
    d = empty('Oven_Door', (x0 + 0.135, y0 - 0.004, zb + 0.018))
    link_parent(d, o)
    tag(d, hinge='bottom', interact='oven_door')
    fr = slab('Oven_DoorFrame', rrect(0.266, 0.198, 0.0, 4, radii=(0.026, 0.026, 0.006, 0.006)), 0.016, at=(x0 + 0.137, y0 - 0.016, zb + 0.018 + 0.099), plane='XZ',
              mat_=mat('OvenDoorBlack', (0.04, 0.04, 0.04), 0.22, coat=0.6, coat_rough=0.1), bevel=0.003, holes=[rrect(0.22, 0.13, 0.008, 4, 0, -0.008)[::-1]])
    gl = slab('OvenGlass', rrect(0.226, 0.136, 0.009, 4), 0.004, at=(x0 + 0.137, y0 - 0.009, zb + 0.018 + 0.091), plane='XZ',
              mat_=mat('OvenGlassTint', (0.25, 0.18, 0.12), 0.04, alpha=0.35))
    tag(gl, glass='oven')
    hd = bar_pull('Oven_DoorHandle', (x0 + 0.035, y0 - 0.016, zb + 0.196), (x0 + 0.239, y0 - 0.016, zb + 0.196), 0.024, 0.0052, M['chrome'])
    link_parent(join([fr, hd], 'Oven_DoorMesh'), d)
    link_parent(gl, d)
    # printed control panel with knurled dials
    px0, pz0 = x0 + 0.272, zb + 0.018
    pn = slab('Oven_Panel', rrect(0.082, 0.198, 0.0, 3, radii=(0.026, 0.004, 0.004, 0.006)), 0.008, at=(px0 + 0.041, y0 - 0.008, pz0 + 0.099), plane='XZ', mat_=M['p_toaster'], bevel=0.002)
    planar_uv(pn, (px0, 0, pz0), (1, 0, 0), (0, 0, 1), (0.082, 0.198))
    link_parent(pn, o)
    for nm, zz in (('Oven_DialTemp', pz0 + 0.198 * (1 - 300 / 800)), ('Oven_DialTime', pz0 + 0.198 * (1 - 610 / 800))):
        dl = empty(nm, (px0 + 0.041, y0 - 0.009, zz))
        link_parent(dl, o)
        prof = [(0, 0), (0.0175, 0)]
        prof += [(0.0175 if k % 2 == 0 else 0.0168, 0.002 + k * 0.0007) for k in range(18)]
        prof += [(0.0172, 0.016), (0.0155, 0.0185), (0, 0.019)]
        kn = lathe(nm + '_Knob', prof, (0, 0, 0), M['knob'], steps=40)
        kn.matrix_world = Matrix.Translation((px0 + 0.041, y0 - 0.009, zz)) @ Matrix.Rotation(math.pi / 2, 4, 'X')
        fin = slab(nm + '_Fin', rrect(0.006, 0.03, 0.003, 3), 0.008, at=(px0 + 0.041, y0 - 0.034, zz), plane='XZ', mat_=M['knob'], bevel=0.0025)
        pt = slab(nm + '_Pointer', rrect(0.0018, 0.011, 0.0009, 2), 0.0006, at=(px0 + 0.041, y0 - 0.0346, zz + 0.008), plane='XZ', mat_=M['pointer'])
        link_parent(join([kn, fin, pt], nm + '_Mesh'), dl)
        tag(dl, interact='dial')
    lamp = lathe('Oven_PowerLamp', [(0, 0), (0.0035, 0), (0.0033, 0.0015), (0.002, 0.0028), (0, 0.003)], (0, 0, 0), mat('OvenLamp', (0.5, 0.08, 0.04), 0.3, emission=(1, 0.3, 0.1), emit_strength=0.0), steps=12)
    lamp.matrix_world = Matrix.Translation((px0 + 0.041 - 0.0105, y0 - 0.0085, pz0 + 0.198 * (1 - 730 / 800))) @ Matrix.Rotation(math.pi / 2, 4, 'X')
    link_parent(lamp, o)
    tag(empty('Oven_LampSocket', (x0 + 0.14, y0 + 0.16, zb + 0.17), o), light='oven')


def rice_cooker(cx, cy, z0):
    secs = []
    for z, w, d, r in [(0.0, 0.215, 0.255, 0.06), (0.006, 0.225, 0.265, 0.07), (0.05, 0.24, 0.28, 0.085), (0.13, 0.244, 0.284, 0.09), (0.168, 0.24, 0.28, 0.088)]:
        secs.append((rrect(w, d, r, 6, cx, cy), z0 + z))
    body = loft('RiceCooker_Body', secs, M['ricebody'], cap_bottom=True, cap_top=True, smooth=70)
    lid = []
    for z, w, d, r in [(0.168, 0.236, 0.276, 0.086), (0.19, 0.232, 0.272, 0.086), (0.215, 0.214, 0.254, 0.08), (0.228, 0.18, 0.22, 0.07), (0.232, 0.12, 0.16, 0.05)]:
        lid.append((rrect(w, d, r, 6, cx, cy), z0 + z))
    lb = loft('RiceCooker_Lid', lid, M['ricelid'], cap_bottom=False, cap_top=True, smooth=70)
    vent = lathe('RiceCooker_Vent', [(0, 0), (0.022, 0), (0.022, 0.006), (0.018, 0.01), (0.008, 0.011), (0, 0.009)], (cx, cy + 0.05, z0 + 0.226), M['ricebody'], steps=32)
    hnd = tube('RiceCooker_Handle', [(cx - 0.12, cy + 0.02, z0 + 0.15), (cx - 0.1, cy + 0.02, z0 + 0.25), (cx, cy + 0.02, z0 + 0.272), (cx + 0.1, cy + 0.02, z0 + 0.25), (cx + 0.12, cy + 0.02, z0 + 0.15)], 0.0055, M['ricelid'], res=12)
    # sloped printed front panel
    pn = slab('RiceCooker_Panel', rrect(0.15, 0.075, 0.012, 4), 0.004, at=(cx, cy - 0.142, z0 + 0.1), plane='XZ', mat_=M['p_rice'], bevel=0.0015)
    pn.rotation_euler = (math.radians(-12), 0, 0)
    apply_mods(pn)
    planar_uv(pn, (cx - 0.075, 0, z0 + 0.1 - 0.0375), (1, 0, 0), (0, 0, 1), (0.15, 0.075))
    btn = slab('RiceCooker_Latch', rrect(0.05, 0.016, 0.007, 4), 0.012, at=(cx, cy - 0.15, z0 + 0.168), plane='XZ', mat_=M['ricelid'], bevel=0.004)
    holder = slab('RiceCooker_PaddleHolder', rrect(0.05, 0.05, 0.016, 4), 0.022, at=(cx + 0.123, cy, z0 + 0.12), plane='YZ', mat_=M['ricebody'], bevel=0.005)
    paddle = slab('RiceCooker_Paddle', [(0.0, 0.0), (0.012, 0.0), (0.014, 0.1), (0.032, 0.14), (0.034, 0.17), (0.02, 0.19), (0.0, 0.195), (-0.02, 0.19), (-0.034, 0.17), (-0.032, 0.14), (-0.014, 0.1), (-0.012, 0.0)],
                  0.005, at=(cx + 0.131, cy + 0.003, z0 + 0.06), plane='YZ', mat_=M['plastic_w'], bevel=0.0022)
    join([body, lb, vent, hnd, pn, btn, holder, paddle], 'RiceCooker')


# =================================================================== pantry (tall oak cupboard)
def pantry():
    x0, x1, y0, y1, h = 0.0, 0.44, 1.45, 2.35, 2.0
    box('Pantry_Carcass', (x1 - x0 - 0.02, y1 - y0, h - 0.1), (x0, y0, 0.08), M['oak'], bevel=0.002, uv=0.8)
    box('Pantry_Plinth', (0.02, y1 - y0 - 0.02, 0.078), (x1 - 0.06, y0 + 0.01, 0.0), M['plinth'], bevel=0.001)
    # crown molding (cove + fillet) wrapped around the open sides
    cprof = [(0.0, 0.0), (0.004, 0.0), (0.006, 0.006), (0.012, 0.01), (0.02, 0.012), (0.024, 0.016), (0.026, 0.026), (0.026, 0.032), (0.0, 0.032)]
    sweep('Pantry_Crown', [(x0, y0, h - 0.03), (x1, y0, h - 0.03), (x1, y1, h - 0.03), (x0, y1, h - 0.03)], [(s, t) for s, t in cprof][::-1], M['oak'], uv=0.6)
    box('Pantry_Inner', (0.02, y1 - y0 - 0.04, h - 0.14), (x1 - 0.05, y0 + 0.02, 0.09), mat('PantryShadow', (0.42, 0.35, 0.27), 0.8), bevel=0)
    for i, z in enumerate([0.1, 0.5, 0.9, 1.3, 1.65]):
        slab(f'Pantry_Shelf{i}', rrect(x1 - x0 - 0.06, y1 - y0 - 0.04, 0.003, 2), 0.018, at=((x0 + x1) / 2 - 0.02, (y0 + y1) / 2, z), plane='XY', mat_=M['oak'], bevel=0.002, uv=0.8)
        tag(empty(f'Pantry_ShelfSlot{i}', (x0 + 0.22, (y0 + y1) / 2, z + 0.018)), slot='pantry_shelf')
    ym = (y0 + y1) / 2
    for nm, ya, yb, hg in [('Pantry_DoorL', y0, ym, 'L'), ('Pantry_DoorR', ym, y1, 'R')]:
        g = 0.002
        w, hh = yb - ya - 2 * g, h - 0.1 - 2 * g
        cy, cz = (ya + yb) / 2, 0.08 + (h - 0.1) / 2
        root = empty(nm, (x1, ya + g if hg == 'L' else yb - g, cz))
        rail = 0.06
        parts = []
        # one mitred frame, a middle rail, two raised fields
        hw, hz = w / 2 - rail / 2, hh / 2 - rail / 2
        path = [(x1, cy - hw, cz - hz), (x1, cy + hw, cz - hz), (x1, cy + hw, cz + hz), (x1, cy - hw, cz + hz)]
        parts.append(sweep(f'{nm}_Frame', path, frame_profile(rail / 2, 0.019), M['oak'], closed=True, up=(-1, 0, 0), uv=0.5))
        zm = cz + 0.02
        parts.append(slab(f'{nm}_MidRail', rrect(w - 2 * rail + 0.012, rail * 0.9, 0.002, 2), 0.019, at=(x1 - 0.019, cy, zm), plane='YZ', mat_=M['oak'], bevel=0.004, segs=3))
        for (za, zb) in ((cz - hh / 2 + rail, zm - rail * 0.45), (zm + rail * 0.45, cz + hh / 2 - rail)):
            fld = slab(f'{nm}_Field{za:.2f}', rrect(w - 2 * rail + 0.01, zb - za + 0.01, 0.002, 2), 0.012, at=(x1 - 0.015, cy, (za + zb) / 2), plane='YZ', mat_=M['oak'], bevel=0.006, segs=4)
            parts.append(fld)
        ky = yb - 0.035 if hg == 'L' else ya + 0.035
        kn = lathe(f'{nm}_Knob', [(0, 0), (0.012, 0), (0.0125, 0.003), (0.007, 0.012), (0.0075, 0.018), (0.016, 0.026), (0.0165, 0.031), (0.011, 0.037), (0, 0.038)], (0, 0, 0), M['oak2'], steps=32)
        kn.matrix_world = Matrix.Translation((x1, ky, 1.0)) @ Matrix.Rotation(math.pi / 2, 4, 'Y')
        parts.append(kn)
        link_parent(join(parts, nm + '_Mesh'), root)
        tag(root, hinge=hg, interact='pantry')


def build(base):
    materials(base)
    counter()
    gas_table()
    hood_and_upper()
    fridge()
    range_rack()
    pantry()
