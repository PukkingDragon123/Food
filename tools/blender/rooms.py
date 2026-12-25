"""Room shell details: swept skirting/cornice/casings, aluminium sash windows with crescent locks,
wall plates (switches, outlets, intercom, breaker), real tatami mats with cloth borders, balcony."""
import bpy, bmesh, math, random
from mathutils import Vector, Matrix
from blib import mat, box, lathe, tube, empty, tag, link_parent, apply_mods, box_uv, mesh_obj, _finish
from craft import rrect, circle2, slab, sweep, loft, shell, bevel_mod, jitter, join, text_mesh, screw
import kitchen

R = random.Random(5)
M = kitchen.M
H = 2.4


def remove(prefixes):
    for o in list(bpy.data.objects):
        if any(o.name.startswith(p) for p in prefixes):
            bpy.data.objects.remove(o)


# ------------------------------------------------------------------ trims
SKIRT = [(0.0, 0.0), (0.011, 0.0), (0.011, 0.048), (0.0095, 0.055), (0.0055, 0.0592), (0.0, 0.06)]
CORNICE = [(0.0, 0.0), (0.03, 0.04), (0.026, 0.03), (0.02, 0.017), (0.012, 0.0075), (0.004, 0.001)]
CASING = [(0.0, 0.0), (0.062, 0.0), (0.062, 0.007), (0.058, 0.0115), (0.012, 0.014), (0.005, 0.0175), (0.0, 0.018)]


def trims():
    remove(['Base_', 'Cornice_'])
    sk = mat('SkirtingWhite', (0.9, 0.89, 0.86), 0.4)
    runs = [[(0.0, 0.95, 0), (0.0, 1.45, 0)], [(0.0, 2.35, 0), (0.0, 2.6, 0)], [(2.3, 0.0, 0), (1.05, 0.0, 0)],
            [(7.0, 0.0, 0), (3.45, 0.0, 0)], [(3.45, 3.2, 0), (7.0, 3.2, 0)], [(3.45, 0.0, 0), (3.45, 0.6, 0)], [(3.45, 2.4, 0), (3.45, 3.2, 0)],
            [(3.35, 0.6, 0), (3.35, 0.42, 0)], [(3.35, 3.2, 0), (3.35, 2.4, 0)]]
    join([sweep(f'Skirting{k}', r, SKIRT, sk) for k, r in enumerate(runs)], 'Skirting')
    cw = [(0.0, 0.0, H - 0.04), (0.0, 3.2, H - 0.04), (3.35, 3.2, H - 0.04), (3.35, 0.0, H - 0.04)]
    mw = [(3.45, 0.0, H - 0.04), (3.45, 3.2, H - 0.04), (7.0, 3.2, H - 0.04), (7.0, 0.0, H - 0.04)]
    join([sweep('CorniceDK', cw, CORNICE, sk, closed=True), sweep('CorniceMain', mw, CORNICE, sk, closed=True)], 'Cornice')
    oak = M['oak2']
    join([sweep('Casing_E', [(3.45, 2.4, 0.0), (3.45, 2.4, 2.05), (3.45, 0.6, 2.05), (3.45, 0.6, 0.0)], CASING, oak, up=(1, 0, 0)),
          sweep('Casing_W', [(3.35, 0.6, 0.0), (3.35, 0.6, 2.05), (3.35, 2.4, 2.05), (3.35, 2.4, 0.0)], CASING, oak, up=(-1, 0, 0))], 'Partition_Casing')


def wall_plate(name, at, facing, kind):
    """Japanese wide-rocker switch plate / duplex outlet plate, built facing -y then rotated."""
    W, Hh = 0.072, 0.12
    parts = [slab(name + '_Plate', rrect(W, Hh, 0.006, 3), 0.006, at=(0, -0.006, 0), plane='XZ', mat_=M['plastic_w'], bevel=0.0018)]
    if kind == 'switch':
        for k in range(3):
            parts.append(slab(f'{name}_Rocker{k}', rrect(0.05, 0.03, 0.004, 3), 0.005, at=(0, -0.0105, -0.034 + k * 0.034), plane='XZ', mat_=M['plastic_w'], bevel=0.0015))
            parts.append(slab(f'{name}_Pilot{k}', rrect(0.006, 0.0025, 0.001, 1), 0.0006, at=(0.017, -0.011, -0.034 + k * 0.034 - 0.008), plane='XZ',
                              mat_=mat('PilotLamp', (0.95, 0.5, 0.2), 0.3, emission=(1, 0.5, 0.2), emit_strength=1.5)))
    elif kind == 'outlet':
        for zz in (-0.028, 0.028):
            parts.append(slab(f'{name}_Face{zz:.2f}', rrect(0.04, 0.034, 0.008, 3), 0.004, at=(0, -0.0095, zz), plane='XZ', mat_=M['plastic_w'], bevel=0.0012))
            for sx, hgt in ((-0.0063, 0.0072), (0.0063, 0.0091)):
                parts.append(slab(f'{name}_Slot{zz:.2f}{sx}', rrect(0.0018, hgt, 0.0007, 1), 0.0008, at=(sx, -0.0098, zz + 0.002), plane='XZ', mat_=M['blackmatte']))
            parts.append(slab(f'{name}_Gnd{zz:.2f}', circle2(0.0022, 10), 0.0008, at=(0, -0.0098, zz - 0.0095), plane='XZ', mat_=M['blackmatte']))
    if kind in ('intercom', 'breaker'):
        bpy.data.objects.remove(parts.pop())
    if kind == 'intercom':
        parts = [slab(name + '_Body', rrect(0.16, 0.12, 0.012, 4), 0.026, at=(0, -0.026, 0), plane='XZ', mat_=M['plastic_w'], bevel=0.005)]
        parts.append(slab(name + '_Screen', rrect(0.07, 0.052, 0.004, 3), 0.001, at=(-0.03, -0.0268, 0.012), plane='XZ', mat_=mat('LCD', (0.05, 0.06, 0.05), 0.2)))
        for k, s in enumerate(('通話', '解錠')):
            parts.append(slab(f'{name}_Btn{k}', rrect(0.034, 0.018, 0.006, 3), 0.004, at=(0.045, -0.029, 0.018 - k * 0.03), plane='XZ', mat_=M['plastic_g'], bevel=0.0015))
        parts.append(text_mesh(name + '_Label', 'Intercom', 'Fraunces-VF.ttf', 0.007, 0.0003, (-0.03, -0.0268, -0.032), mat_=M['plastic_g']))
    elif kind == 'breaker':
        parts = [slab(name + '_Box', rrect(0.36, 0.24, 0.01, 3), 0.09, at=(0, -0.09, 0), plane='XZ', mat_=M['plastic_w'], bevel=0.004)]
        parts.append(slab(name + '_Cover', rrect(0.34, 0.22, 0.008, 3), 0.006, at=(0, -0.096, 0), plane='XZ', mat_=M['plastic_w'], bevel=0.002))
        parts.append(slab(name + '_Grip', rrect(0.06, 0.012, 0.006, 3), 0.008, at=(0, -0.104, -0.09), plane='XZ', mat_=M['plastic_g'], bevel=0.003))
    ob = join(parts, name)
    rz = {'-y': 0.0, '+y': math.pi, '+x': math.pi / 2, '-x': -math.pi / 2}[facing]
    ob.data.transform(Matrix.Translation(Vector(at)) @ Matrix.Rotation(rz, 4, 'Z'))
    return ob


def wall_details():
    wall_plate('Switch_Genkan', (1.12, 0.0, 1.2), '+y', 'switch')
    wall_plate('Switch_Main', (3.45, 0.5, 1.2), '+x', 'switch')
    wall_plate('Outlet_Counter', (1.32, 3.193, 1.08), '-y', 'outlet')
    wall_plate('Outlet_Bed', (4.7, 0.0, 0.25), '+y', 'outlet')
    wall_plate('Outlet_Shelf', (5.3, 3.2, 0.25), '-y', 'outlet')
    wall_plate('Outlet_Dining', (0.0, 1.2, 0.25), '+x', 'outlet')
    wall_plate('Intercom', (1.5, 0.0, 1.45), '+y', 'intercom')
    wall_plate('Breaker', (0.0, 0.62, 1.95), '+x', 'breaker')


# ------------------------------------------------------------------ windows
SASH = [(0.0, 0.0), (0.03, 0.0), (0.03, 0.006), (0.026, 0.009), (0.026, 0.021), (0.03, 0.024), (0.03, 0.03), (0.0, 0.03)]
FRAME = [(0.0, 0.0), (0.042, 0.0), (0.042, 0.004), (0.036, 0.006), (0.036, 0.094), (0.042, 0.096), (0.042, 0.1), (0.0, 0.1)]


def crescent(name, at, facing):
    """Crescent sash lock: cast base, rotating crescent cam, finger lever."""
    parts = [slab(name + '_Base', rrect(0.022, 0.06, 0.008, 3), 0.008, at=(0, -0.008, 0), plane='XZ', mat_=M['chrome'], bevel=0.003)]
    arc = [(0.03 * math.cos(a), 0.03 * math.sin(a) * 0.6) for a in [math.pi * (0.5 + k / 14) for k in range(15)]]
    arc += [(0.024 * math.cos(a), 0.024 * math.sin(a) * 0.6) for a in [math.pi * (1.5 - k / 14) for k in range(15)]]
    cam = slab(name + '_Cam', arc, 0.006, at=(0.0, -0.016, 0.0), plane='XZ', mat_=M['chrome'], bevel=0.0015)
    lev = sweep(name + '_Lever', [(0.0, -0.018, 0.012), (0.016, -0.02, 0.022), (0.03, -0.021, 0.024)], [(-0.004, -0.003), (0.004, -0.003), (0.0045, 0.003), (-0.0045, 0.003)], M['chrome'], up=(0, -1, 0))
    ob = join(parts + [cam, lev], name)
    rz = {'-y': 0.0, '+y': math.pi, '+x': math.pi / 2, '-x': -math.pi / 2}[facing]
    ob.data.transform(Matrix.Translation(Vector(at)) @ Matrix.Rotation(rz, 4, 'Z'))
    return ob


def sash(name, glass_name, rect, plane_y=None, plane_x=None, facing='-y'):
    """Sliding sash: mitred extrusion around the glazing, glass named for the rain shader."""
    (a0, a1), (z0, z1) = rect
    A = M['alu']
    if plane_y is not None:
        y = plane_y
        e = empty(name, ((a0 + a1) / 2, y, z0))
        path = [(a0, y, z0), (a1, y, z0), (a1, y, z1), (a0, y, z1)]
        fr = sweep(name + '_Frame', path, SASH, A, closed=True, up=(0, 1, 0))
        g = slab(glass_name, rrect(a1 - a0 - 0.05, z1 - z0 - 0.05, 0.0, 1), 0.004, at=((a0 + a1) / 2, y + 0.013, (z0 + z1) / 2), plane='XZ', mat_=M['glass'])
    else:
        x = plane_x
        e = empty(name, (x, (a0 + a1) / 2, z0))
        path = [(x, a1, z0), (x, a0, z0), (x, a0, z1), (x, a1, z1)]
        fr = sweep(name + '_Frame', path, SASH, A, closed=True, up=(1, 0, 0))
        g = slab(glass_name, rrect(a1 - a0 - 0.05, z1 - z0 - 0.05, 0.0, 1), 0.004, at=(x + 0.013, (a0 + a1) / 2, (z0 + z1) / 2), plane='YZ', mat_=M['glass'])
    link_parent(fr, e)
    link_parent(g, e)
    tag(g, glass='rain')
    return e


def kitchen_window(curtain):
    remove(['KWin_', 'RainGlass_K', 'Curtain_Kitchen'])
    x0, x1, z0, z1, y = 0.35, 1.05, 1.25, 1.9, 3.2
    A = M['alu']
    sweep('KWin_Frame', [(x0, y, z0), (x1, y, z0), (x1, y, z1), (x0, y, z1)], FRAME, A, closed=True, up=(0, 1, 0))
    for k, yy in enumerate((y + 0.03, y + 0.065)):
        sweep(f'KWin_Rail{k}', [(x0 + 0.04, yy, z0 + 0.04), (x1 - 0.04, yy, z0 + 0.04)], [(-0.0015, 0.0), (0.0015, 0.0), (0.001, 0.006), (-0.001, 0.006)], A, up=(0, 0, 1))
    w = (x1 - x0 - 0.084) / 2 + 0.015
    sl = sash('KWin_SashL', 'RainGlass_KL', ((x0 + 0.042, x0 + 0.042 + w), (z0 + 0.042, z1 - 0.042)), plane_y=y + 0.022)
    sr = sash('KWin_SashR', 'RainGlass_KR', ((x1 - 0.042 - w, x1 - 0.042), (z0 + 0.042, z1 - 0.042)), plane_y=y + 0.058)
    crescent('KWin_Lock', (x0 + 0.042 + w - 0.015, y + 0.022, z0 + 0.3), '-y')
    # tiled sill with bullnose
    sweep('KWin_Sill', [(x0 - 0.04, y + 0.002, z0 - 0.002), (x1 + 0.04, y + 0.002, z0 - 0.002)], [(0.0, -0.02), (0.06, -0.02), (0.066, -0.016), (0.068, -0.008), (0.065, -0.002), (0.06, 0.0), (0.0, 0.0)], M['plaster_sill'])
    tube('KWin_Rod', [(x0 + 0.01, y - 0.03, z1 - 0.08), (x1 - 0.01, y - 0.03, z1 - 0.08)], 0.006, M['chrome'])
    for xx in (x0 + 0.006, x1 - 0.006):
        lathe(f'KWin_RodEnd{xx:.2f}', [(0, 0), (0.012, 0), (0.012, 0.01), (0.008, 0.014), (0, 0.014)], (0, 0, 0), M['plastic_w'], steps=20).matrix_world = \
            Matrix.Translation((xx, y - 0.03, z1 - 0.08)) @ Matrix.Rotation(math.pi / 2 * (1 if xx < 0.7 else -1), 4, 'Y')
    curtain('Curtain_Kitchen', x0 + 0.02, x1 - 0.02, y - 0.035, z1 - 0.09, z1 - 0.40, M['linen'], folds=9, depth=0.012)


def balcony_windows(curtain):
    remove(['BWin_', 'RainGlass_B', 'Curtain_Balcony'])
    A = M['alu']
    x = 7.0
    sweep('BWin_Frame', [(x, 0.4, 0.0), (x, 0.4, 2.05), (x, 2.8, 2.05), (x, 2.8, 0.0)], [(s, t * 1.2) for s, t in FRAME], A, closed=True, up=(1, 0, 0))
    for k, xx in enumerate((x + 0.03, x + 0.07, x + 0.105)):
        sweep(f'BWin_Rail{k}', [(xx, 0.44, 0.04), (xx, 2.76, 0.04)], [(-0.0015, 0.0), (0.0015, 0.0), (0.001, 0.007), (-0.001, 0.007)], A, up=(0, 0, 1))
    w = 1.21
    for i, (ya, xo) in enumerate([(0.442, x + 0.068), (1.548, x + 0.028)]):
        e = sash(f'BWin_Sash{i}', f'RainGlass_B{i}', ((ya, ya + w), (0.045, 2.0)), plane_x=xo)
        tag(e, interact='window')
        hy = ya + (w - 0.03 if i == 0 else 0.03)
        hd = slab(f'BWin_Sash{i}_Pull', rrect(0.022, 0.14, 0.01, 3), 0.014, at=(xo - 0.014, hy, 1.0), plane='YZ', mat_=M['chrome'], bevel=0.004)
        link_parent(hd, e)
    crescent('BWin_Lock', (x + 0.028, 1.548 + 0.015, 1.0), '+x')
    # insect screen on the outer track
    scr = slab('BWin_Screen', rrect(1.17, 1.9, 0.0, 1), 0.002, at=(x + 0.106, 2.15, 1.02), plane='YZ', mat_=mat('ScreenMesh', (0.18, 0.18, 0.2), 0.8, alpha=0.45))
    sweep('BWin_ScreenFrame', [(x + 0.105, 2.74, 0.06), (x + 0.105, 2.74, 1.98), (x + 0.105, 1.56, 1.98), (x + 0.105, 1.56, 0.06)], [(0.0, 0.0), (0.02, 0.0), (0.02, 0.012), (0.0, 0.012)], A, closed=True, up=(1, 0, 0))
    # curtain box + rail with runners
    box('BWin_CurtainBox', (0.14, 2.9, 0.012), (6.86, 0.15, H - 0.11), M['plastic_w'], bevel=0.002)
    tube('BWin_CurtainRail', [(6.93, 0.25, 2.12), (6.93, 2.95, 2.12)], 0.009, M['plastic_w'])
    curtain('Curtain_BalconyS', 0.28, 0.85, 6.9, 2.1, 0.03, M['sage'], folds=7, depth=0.045, axis='Y')
    curtain('Curtain_BalconyN', 2.35, 2.92, 6.9, 2.1, 0.03, M['sage'], folds=7, depth=0.045, axis='Y')
    for y0, y1 in ((0.28, 0.85), (2.35, 2.92)):  # tie-back tassels
        tube(f'BWin_TieBack{y0:.2f}', [(6.9, y0 + (y1 - y0) * 0.5 - 0.12, 1.0), (6.86, (y0 + y1) / 2, 0.96), (6.9, (y0 + y1) / 2 + 0.12, 1.0)], 0.006, mat('TieBackCord', (0.82, 0.74, 0.55), 0.6), res=8)


# ------------------------------------------------------------------ tatami
def tatami():
    remove(['Floor_Tatami'])
    heri = mat('TatamiHeri', (0.1, 0.13, 0.11), 0.65, tex='rough_linen', tint=(0.16, 0.2, 0.17), sheen=0.6)
    tat = M['tatami']
    x0, x1, y0, y1 = 3.45, 7.0, 0.0, 3.2
    L, W = (x1 - x0) / 2, (y1 - y0) / 4
    mats, borders = [], []
    for row in range(4):
        segs = [L, L] if row % 2 == 0 else [L / 2, L, L / 2]
        xx = x0
        for k, ln in enumerate(segs):
            cx, cy = xx + ln / 2, y0 + W * row + W / 2
            m_ = slab(f'Tatami_{row}_{k}', rrect(ln - 0.003, W - 0.003, 0.004, 2), 0.05, at=(cx, cy, -0.05), plane='XY', mat_=tat, bevel=0.007, segs=3, uv=1.0)
            box_uv(m_, ln if ln > 1 else ln * 2)
            mats.append(m_)
            for sy in (-1, 1):
                ey = cy + sy * (W / 2 - 0.0015)
                prof = [(-0.032, 0.0), (0.0, 0.0), (0.0018, -0.0012), (0.0026, -0.004), (0.0026, -0.03), (0.0, -0.03), (-0.0005, -0.003), (-0.032, -0.0006)]
                pth = [(xx + 0.0015, ey, 0.0006), (xx + ln - 0.0015, ey, 0.0006)]
                b = sweep(f'Tatami_Heri_{row}_{k}{sy}', pth if sy < 0 else pth[::-1], prof, heri, uv=0.15)
                borders.append(b)
            xx += ln
    join(mats, 'Floor_Tatami')
    join(borders, 'Tatami_Heri')


# ------------------------------------------------------------------ balcony
def balcony():
    remove(['Balcony_', 'AC_Outdoor', 'AC_Pipe'])
    con = M['concrete']
    box('Balcony_Slab', (1.3, 3.5, 0.15), (7.12, -0.15, -0.3), con, bevel=0.004, uv=1.5)
    # 300 mm pavers with open joints
    pv = mat('BalconyPaver', (0.55, 0.53, 0.5), 0.85, tex='concrete_floor_02', normal=0.8)
    pav = []
    for i in range(4):
        for j in range(11):
            pav.append(slab(f'Paver{i}{j}', rrect(0.292, 0.292, 0.004, 2), 0.02, at=(7.12 + 0.15 + i * 0.3, -0.15 + 0.17 + j * 0.31, -0.15), plane='XY', mat_=pv, bevel=0.003))
    join(pav, 'Balcony_Pavers')
    par = slab('Balcony_Parapet', rrect(0.12, 3.5, 0.002, 2), 1.0, at=(8.38, 1.6, -0.15), plane='XY', mat_=con, bevel=0.004, uv=1.5)
    sweep('Balcony_Coping', [(8.31, -0.15, 0.85), (8.31, 3.35, 0.85)], [(0.0, 0.0), (0.14, 0.0), (0.14, 0.03), (0.135, 0.035), (0.0, 0.035)], M['alu'])
    for y in (0.0, 1.0, 2.0, 3.0):
        tube(f'Balcony_RailPost{y:.0f}', [(8.38, y, 0.885), (8.38, y, 1.1)], 0.012, M['alu'], res=1)
    tube('Balcony_Handrail', [(8.38, -0.15, 1.1), (8.38, 3.35, 1.1)], 0.022, M['alu'], res=1, bevel_res=4)
    box('Balcony_WallS', (1.3, 0.12, 2.6), (7.12, -0.27, -0.15), con, bevel=0.004, uv=1.5)
    box('Balcony_WallN', (1.3, 0.12, 2.6), (7.12, 3.35, -0.15), con, bevel=0.004, uv=1.5)
    box('Balcony_Ceiling', (1.42, 3.74, 0.14), (7.0, -0.27, 2.45), con, bevel=0.004, uv=1.5)
    lathe('Balcony_Drain', [(0, 0), (0.06, 0), (0.06, 0.004), (0.0, 0.004)], (8.2, 3.2, -0.13), M['steel_dark'], steps=24)
    # outdoor AC unit: louvred body, fan guard rings, service valves, insulated pipe run
    ox, oy, oz = 7.95, 0.1, -0.12
    body = slab('AC_Outdoor', rrect(0.28, 0.75, 0.012, 3), 0.55, at=(ox + 0.14, oy + 0.375, oz), plane='XY', mat_=M['ac'], bevel=0.006)
    guard = [tube(f'AC_Guard{k}', [(ox - 0.004, oy + 0.32 + r * math.cos(a), oz + 0.27 + r * math.sin(a)) for a in [j * math.tau / 40 for j in range(40)]], 0.0016, M['plastic_g'], res=1, bevel_res=1, cyclic=True)
             for k, r in enumerate((0.05, 0.09, 0.13, 0.17, 0.2))]
    for k in range(8):
        a = k * math.pi / 8
        guard.append(tube(f'AC_GuardSpoke{k}', [(ox - 0.004, oy + 0.32 - 0.2 * math.cos(a), oz + 0.27 - 0.2 * math.sin(a)), (ox - 0.004, oy + 0.32 + 0.2 * math.cos(a), oz + 0.27 + 0.2 * math.sin(a))], 0.0014, M['plastic_g'], res=1, bevel_res=1))
    fan = lathe('AC_FanHub', [(0, 0), (0.04, 0), (0.035, 0.02), (0, 0.03)], (0, 0, 0), M['plastic_g'], steps=24)
    fan.matrix_world = Matrix.Translation((ox + 0.06, oy + 0.32, oz + 0.27)) @ Matrix.Rotation(-math.pi / 2, 4, 'Y')
    louv = [slab(f'AC_Louvre{k}', rrect(0.004, 0.16, 0.002, 1), 0.006, at=(ox - 0.002, oy + 0.62, oz + 0.08 + k * 0.025), plane='YZ', mat_=M['plastic_g']) for k in range(16)]
    join([body, fan] + guard + louv, 'AC_OutdoorUnit')
    tube('AC_Pipe', [(ox + 0.1, oy + 0.72, oz + 0.3), (ox, oy + 0.85, oz + 0.6), (7.6, 1.0, 1.4), (7.13, 1.2, 2.2)], 0.022, mat('PipeTape', (0.88, 0.87, 0.82), 0.5), res=12)
    # laundry poles on wall hangers, wooden pegs basket
    tube('Balcony_Pole', [(7.55, -0.15, 1.95), (7.55, 3.35, 1.95)], 0.016, M['alu'], res=1)
    for y in (0.3, 2.9):
        tube(f'Balcony_PoleHanger{y:.1f}', [(7.12, y, 2.2), (7.4, y, 2.1), (7.55, y, 1.97)], 0.01, M['alu'], res=4)
    for k in range(3):
        y = 0.9 + k * 0.12
        tube(f'Balcony_Hanger{k}', [(7.55, y, 1.95), (7.55, y, 1.98), (7.57, y, 1.99), (7.55, y + 0.0, 1.9), (7.4, y, 1.82), (7.7, y, 1.82), (7.55, y, 1.9)], 0.003, mat('HangerPlastic', (0.75, 0.86, 0.9), 0.4), res=6)
    tag(empty('Station_Balcony', (6.4, 1.6, 1.4)), station='balcony')


def build(curtain):
    trims()
    wall_details()
    kitchen_window(curtain)
    balcony_windows(curtain)
    tatami()
    balcony()
