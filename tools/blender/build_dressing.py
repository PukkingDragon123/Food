"""Lived-in layer of the flat (public/assets/models/dressing.glb), kept apart from the architecture so it can be
restyled quickly. Objects are photoscans / artist models (Poly Haven CC0, Sketchfab CC-BY, see CREDITS_*.tsv);
only joinery (shelf, rail, hooks, beams) is modelled here. Coordinates are the flat's, metres, z up."""
import bpy, os, sys, math, random
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from mathutils import Vector, Matrix, Euler
import blib
from blib import mat, tube, lathe, empty, export_glb, ROOT, _rgb_images
from craft import rrect, slab, sweep, jitter, screw

bpy.ops.wm.read_factory_settings(use_empty=True)
R = random.Random(21)
oak = mat('OakWarm', tex='oak_veneer_01', normal=0.6)
brass = mat('BurnerBrass', (0.62, 0.45, 0.20), 0.35, 1.0)
iron = mat('WireBlack', (0.03, 0.03, 0.03), 0.5, 0.6)
twine = mat('TwineCord', (0.62, 0.50, 0.33), 0.95)


def put(name, loc, rz=0.0, scale=1.0, only=None, rot=None, anchor='base', as_=None):
    """Bring in a model. only: keep parts whose name holds one of these. anchor: which point sits on loc:
    base = footprint centre on the lowest point, top = highest point, origin = the model's own origin."""
    p = os.path.join(ROOT, 'assets_src', 'models', name, name + '.gltf')
    if not os.path.exists(p): p = os.path.join(ROOT, 'assets_src', 'sketchfab', name, 'scene.gltf')
    o0, i0 = set(bpy.data.objects), set(bpy.data.images)
    bpy.ops.import_scene.gltf(filepath=p)
    new = [o for o in bpy.data.objects if o not in o0]
    _rgb_images([i for i in bpy.data.images if i not in i0])
    bpy.context.view_layer.update()
    keep = [o for o in new if o.type == 'MESH' and 'Icosphere' not in o.name and (not only or any(k in o.name for k in only))]
    for o in keep:
        m = o.matrix_world.copy(); o.parent = None; o.animation_data_clear(); o.matrix_world = m
    for o in new:
        if o not in keep: bpy.data.objects.remove(o, do_unlink=True)
    root = empty(as_ or f'DR_{name}_{len(o0)}', (0, 0, 0))
    bpy.context.view_layer.update()
    pts = [o.matrix_world @ v.co for o in keep for v in o.data.vertices]
    mn = Vector([min(q[i] for q in pts) for i in range(3)]); mx = Vector([max(q[i] for q in pts) for i in range(3)])
    c = {'base': Vector(((mn.x + mx.x) / 2, (mn.y + mx.y) / 2, mn.z)), 'origin': Vector(), 'top': Vector(((mn.x + mx.x) / 2, (mn.y + mx.y) / 2, mx.z)),
         'yend': Vector(((mn.x + mx.x) / 2, mx.y, mn.z))}[anchor]
    for o in keep:
        o.matrix_world = Matrix.Translation(-c) @ o.matrix_world
        m = o.matrix_world.copy(); o.parent = root; o.matrix_parent_inverse = Matrix(); o.matrix_basis = m
    root.location = loc; root.rotation_euler = rot or (0, 0, rz); root.scale = (scale,) * 3
    return root


def pot_with(plant, part, at, pot=1.0, grow=1.0, rz=0.0, name='planter_pot_clay', rim=0.8):
    h = {'planter_pot_clay': 0.222, 'ceramic_vase_02': 0.31, 'ceramic_vase_04': 0.342, 'wicker_basket_01': 0.117}[name] * pot
    put(name, at, rz, pot)
    if name in ('planter_pot_clay', 'wicker_basket_01'):          # potting soil, crumbly, just under the rim
        r = 0.112 * pot if name == 'planter_pot_clay' else 0.12 * pot
        d = lathe(f'Soil_{plant}_{R.random():.3f}', [(0, 0.008 * pot), (r * 0.5, 0.010 * pot), (r * 0.9, 0.002), (r, -0.004), (r * 0.9, -0.02), (0, -0.02)], (at[0], at[1], at[2] + h * rim), mat('PottingSoil', (0.075, 0.05, 0.035), 0.98), steps=40)
        jitter(d, 0.006 * pot, 0.012, seed=R.random() * 9)
    put(plant, (at[0], at[1], at[2] + h * (rim if 'vase' not in name else 0.62)), rz, grow, only=[part])


def s_hook(x, y, z, drop=0.045):
    tube(f'Hook_{x:.2f}', [(x, y - 0.012, z - 0.012), (x, y - 0.013, z + 0.003), (x, y, z + 0.0085), (x, y + 0.012, z + 0.001), (x, y + 0.006, z - drop * 0.5),
                           (x, y - 0.006, z - drop), (x, y - 0.018, z - drop + 0.002), (x, y - 0.021, z - drop + 0.014)], 0.0016, brass, res=6)


# ---------------------------------------------------------------- kitchen wall: two oak shelves on forged brackets
for zz in (1.60, 1.89):
    s = slab(f'WallShelf_{zz:.2f}', rrect(0.37, 0.15, 0.006, 3), 0.021, at=(1.315, 3.115, zz - 0.021), plane='XY', mat_=oak, bevel=0.004, segs=4, uv=0.9)
    for x in (1.19, 1.44):
        tube(f'WallShelf_Br{x}{zz}', [(x, 3.186, zz - 0.115), (x, 3.183, zz - 0.07), (x, 3.165, zz - 0.040), (x, 3.12, zz - 0.0275), (x, 3.055, zz - 0.0255), (x, 3.047, zz - 0.032), (x, 3.052, zz - 0.0385)], 0.0042, iron, res=8)
        slab(f'WallShelf_Pl{x}{zz}', rrect(0.017, 0.125, 0.008, 5), 0.0035, at=(x, 3.1855, zz - 0.077), plane='XZ', mat_=iron, bevel=0.001)
        for dz in (-0.03, -0.122): screw(f'WallShelf_Sc{x}{zz}{dz}', (x, 3.1853, zz + dz), (0, -1, 0), 0.0034, iron)
put('yunomi_komoga', (1.185, 3.10, 1.60), 0.4, 4.3)
put('yunomi_momo', (1.272, 3.125, 1.60), 1.9, 4.6)
put('wooden_bowl_02', (1.395, 3.11, 1.60), 0.3, 1.15)
put('food_lime_01', (1.385, 3.105, 1.622), 0.9, 0.85); put('food_lime_01', (1.418, 3.128, 1.625), 2.4, 0.8)
put('oil_tin', (1.205, 3.115, 1.89), 1.75, 0.92)
pot_with('periwinkle_plant', '03_LOD0', (1.315, 3.105, 1.89), 0.5, 0.52, 0.6, 'ceramic_vase_04')
put('ceramic_vase_02', (1.425, 3.115, 1.89), 0.0, 0.46)

# ---------------------------------------------------------------- brass rail under the hood
rail_y, rail_z = 3.148, 1.742
tube('PanRail', [(1.60, rail_y, rail_z), (2.20, rail_y, rail_z)], 0.0052, brass, res=1)
for x in (1.625, 2.175):
    tube(f'PanRail_Post{x}', [(x, 3.19, rail_z), (x, rail_y, rail_z)], 0.0045, brass, res=1)
    f = lathe(f'PanRail_Rose{x}', [(0, 0), (0.016, 0), (0.016, 0.0016), (0.012, 0.0042), (0.0065, 0.0065), (0, 0.0065)], (0, 0, 0), brass, steps=36)
    f.matrix_world = Matrix.Translation((x, 3.1905, rail_z)) @ Matrix.Rotation(math.pi / 2, 4, 'X')
for x in (1.60, 2.20):
    f = lathe(f'PanRail_Finial{x}', [(0, 0), (0.0062, 0.0), (0.0052, 0.003), (0.0085, 0.008), (0.009, 0.0125), (0.006, 0.017), (0, 0.0185)], (0, 0, 0), brass, steps=28)
    f.matrix_world = Matrix.Translation((x, rail_y, rail_z)) @ Matrix.Rotation(math.pi / 2 * (1 if x > 2 else -1), 4, 'Y')
up = math.pi / 2
for x, s in ((2.115, 0.96), (1.945, 0.74)):
    s_hook(x, rail_y, rail_z); put('brass_pan_01', (x, 3.176, rail_z - 0.030), scale=s, rot=(up, 0.03 if s > 0.8 else -0.05, 0), anchor='yend')
for x, tilt in ((1.70, 0.05), (1.79, -0.04)):
    s_hook(x, rail_y, rail_z); put('wooden_spoon', (x, 3.165, rail_z - 0.032), scale=1.05, rot=(up, tilt, 0), anchor='yend')

# ---------------------------------------------------------------- sill, worktop, fridge and pantry tops
pot_with('periwinkle_plant', '04_LOD0', (0.43, 3.163, 1.2505), 0.27, 0.42, 0.4)
pot_with('flower_empodium', 'c_LOD0', (0.545, 3.164, 1.2505), 0.26, 0.62, 1.4)
pot_with('periwinkle_plant', '05_LOD0', (0.655, 3.163, 1.2505), 0.25, 0.46, 2.4)
put('ceramic_vase_02', (0.292, 3.085, 0.851), 0.4, 0.5)
for k, (a, t) in enumerate(((0.3, 0.17), (2.2, 0.21), (4.3, 0.15), (5.4, 0.24))):
    put('wooden_spoon', (0.292 + 0.012 * math.cos(a), 3.085 + 0.012 * math.sin(a), 1.145), scale=1.05,
        rot=Euler((-up, 0, 0)).to_matrix().to_4x4().to_euler() if False else (Matrix.Rotation(a, 4, 'Z') @ Matrix.Rotation(t, 4, 'Y') @ Matrix.Rotation(-up, 4, 'X')).to_euler(), anchor='origin')
put('wicker_basket_01', (0.298, 2.845, 0.851), up + 0.06, 0.58)
for n, x, y, z, r, s in (('yellow_onion', 0.268, 2.785, 0.868, 0.4, 0.95), ('yellow_onion', 0.335, 2.80, 0.866, 2.0, 0.86), ('sweet_potato', 0.272, 2.875, 0.864, 0.5, 1.0),
                         ('sweet_potato', 0.330, 2.885, 0.866, 2.6, 0.9), ('food_pomegranate_01', 0.300, 2.915, 0.892, 1.1, 0.72), ('food_lime_01', 0.300, 2.835, 0.905, 0.2, 0.9)):
    put(n, (x, y, z), scale=s, rot=(0.5 if 'potato' in n else 0.18, 1.35 if 'potato' in n else 0.1, r))
put('modified_thermos', (2.435, 3.06, 1.452), 2.4, 0.86)
put('wooden_crate_01', (0.225, 1.70, 2.0), up, 0.55)
pot_with('fern_02', 'fern_02_b', (0.235, 2.14, 2.0), 0.74, 0.46, 0.3, 'wicker_basket_01', 0.7)

# ---------------------------------------------------------------- dining corner
pot_with('calathea_orbifolia_01', '01_a', (0.215, 1.165, 0.0), 1.32, 1.12, 0.8)
put('hanging_picture_frame_03', (0.001, 1.19, 1.56), up, 0.92, anchor='origin')
put('wooden_broom', (2.05, 0.062, 0.20), 0.0, 0.92)
put('fishermans_hat', (1.80, 0.045, 1.55), rot=(-up + 0.12, 0, 0.0), scale=0.92, anchor='origin')
for x, z in ((2.05, 1.46), (1.80, 1.67)):
    lathe(f'Peg_{x}', [(0, 0), (0.017, 0), (0.017, 0.004), (0.007, 0.008), (0.006, 0.040), (0.0105, 0.048), (0.010, 0.056), (0, 0.059)], (0, 0, 0), oak, steps=28).matrix_world = Matrix.Translation((x, 0.0, z)) @ Matrix.Rotation(-up, 4, 'X')

# ---------------------------------------------------------------- living room
put('boombox', (4.60, 2.99, 0.4205), 0.12, 0.56)
pot_with('periwinkle_plant', '02_LOD0', (4.98, 2.97, 0.4205), 0.72, 0.72, 0.5, 'ceramic_vase_02')
put('wicker_basket_01', (4.40, 2.965, 0.0305), 0.03, 0.98)
put('wooden_crate_01', (4.86, 2.975, 0.0305), 0.0, 0.46)
put('painted_wooden_stool', (3.70, 2.55, 0.0), 0.2, 0.86)
pot_with('calathea_orbifolia_01', '01_b', (3.70, 2.545, 0.4975), 0.86, 0.95, 2.0)
put('watering_can_metal_01', (5.33, 2.60, 0.007), 0.7, 1.0)

# ---------------------------------------------------------------- old timber beams, hewn a little uneven
for k, (y, x0, x1) in enumerate(((0.72, 0.0, 3.40), (1.90, 0.0, 3.40), (0.72, 3.42, 7.0), (2.36, 3.42, 7.0))):
    b = slab(f'Beam_{k}', rrect(0.105, 0.115, 0.012, 3), x1 - x0, at=(x0, y, 2.3575), plane='YZ', mat_=oak, bevel=0.0, uv=0.7)

# ---------------------------------------------------------------- glass wind chime in the window light
put('furin', (0.74, 3.085, 1.79), 0.4, 0.60, only=['Object_9'], anchor='top', as_='Furin')
tube('Furin_Cord', [(0.74, 3.085, 1.785), (0.74, 3.09, 1.83), (0.74, 3.17, 1.834)], 0.0009, twine, res=4)

out = os.path.join(ROOT, 'public/assets/models/dressing.glb')
export_glb(out)
t = sum(len(p.vertices) - 2 for o in bpy.data.objects if o.type == 'MESH' for p in o.data.polygons)
print('EXPORTED dressing', t, 'tris', os.path.getsize(out) >> 20, 'MB')
if '--save' in sys.argv: bpy.ops.wm.save_as_mainfile(filepath=os.path.join(ROOT, 'assets_src', 'dressing.blend'))
