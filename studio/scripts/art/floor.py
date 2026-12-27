"""Measures where the small helpers can run in the flat, and which tops they can sit on. python3 scripts/art/floor.py <room.glb before pressing> [--list] -> src/three/floor.json"""
import bpy, sys, os, json; from mathutils import Vector
A = sys.argv[1:]; OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../src/three/floor.json'); bpy.ops.wm.read_factory_settings(use_empty=True); bpy.ops.import_scene.gltf(filepath=A[0]); sc = bpy.context.scene; dg = bpy.context.evaluated_depsgraph_get()
X0, Z0, C, NX, NZ = -3.44, -1.36, .08, 86, 40
def top(x, z, y):  # three's x, y, z are Blender's x, z, -y
    ok, p, n, *_ = sc.ray_cast(dg, Vector((x, -z, y)), Vector((0, 0, -1))); return (p.z, n.z) if ok else (None, 0)
def cell(i, j): return X0 + (i + .5) * C, Z0 + (j + .5) * C
grid, high = [], []
for j in range(NZ):
    row, hr = '', []
    for i in range(NX):
        x, z = cell(i, j); q = [top(x + a * C, z + b * C, .52)[0] for a in (-.38, 0, .38) for b in (-.38, 0, .38)]; free = all(h is not None and -.03 < h < .09 for h in q); row += ('.' if max(q) < .03 else ':') if free else '#'; h, n = top(x, z, 2.25); hr.append(h if h is not None and n > .8 else None)
    grid.append(row); high.append(hr)
if '--list' in A:
    print('\n'.join(grid)); seen = set()
    for j in range(1, NZ - 1):
        for i in range(1, NX - 1):
            h = high[j][i]
            if h is None or h < .15 or (i, j) in seen or any(high[j + b][i + a] is None or abs(high[j + b][i + a] - h) > .018 for a in (-1, 0, 1) for b in (-1, 0, 1)): continue
            seen |= {(i + a, j + b) for a in range(-3, 4) for b in range(-3, 4)}; x, z = cell(i, j); print('top', round(x, 2), round(h, 3), round(z, 2))
json.dump({'x': X0, 'z': Z0, 'c': C, 'rows': grid}, open(OUT, 'w'), separators=(',', ':'))
