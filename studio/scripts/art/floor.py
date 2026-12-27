"""An older check of the free floor: prints a map with --list. The studio itself now works the floor out from shared/flat.json (see things.py). python3 scripts/art/floor.py <room.glb before pressing> --list, or --out file.json"""
import bpy, sys, os, json; from mathutils import Vector
A = sys.argv[1:]; OUT = A[A.index('--out') + 1] if '--out' in A else os.devnull; bpy.ops.wm.read_factory_settings(use_empty=True); bpy.ops.import_scene.gltf(filepath=A[0]); sc = bpy.context.scene; dg = bpy.context.evaluated_depsgraph_get()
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
# where something can hang: the back wall seen from the front, and the left wall seen from the right; one row for every 8 cm from the floor up
def side(o, d, axis): ok, p, n, *_ = sc.ray_cast(dg, Vector(o), Vector(d)); return (p.x if axis == 'x' else -p.y) if ok else None
WY, back, left = 30, [], []
for k in range(WY):
    y = (k + .5) * C; b = [side((X0 + (i + .5) * C, -.45, y), (0, 1, 0), 'z') for i in range(NX)]; l = [side((-2.05, -(Z0 + (j + .5) * C), y), (-1, 0, 0), 'x') for j in range(NZ)]; back.append(b); left.append(l)
flat = lambda g: (lambda v: sorted(v)[len(v) // 2])([round(q, 2) for r in g for q in r if q is not None])
from collections import Counter
bz = Counter(round(q, 2) for r in back[12:] for q in r if q is not None).most_common(4); lx = Counter(round(q, 2) for r in left[12:] for q in r if q is not None).most_common(4); BZ, LX = min(q for q, n in bz if n > 60), min(q for q, n in lx if n > 60)
mark = lambda g, w: [''.join('.' if q is not None and abs(q - w) < .02 else '#' for q in r) for r in g]
if '--list' in A: print('back wall', bz, BZ, 'left wall', lx, LX); print('\n'.join(reversed(mark(back, BZ)))); print(); print('\n'.join(reversed(mark(left, LX))))
json.dump({'x': X0, 'z': Z0, 'c': C, 'rows': grid, 'high': [' '.join('' if h is None or h < .12 else str(round(h * 100)) for h in r) for r in high], 'back': {'at': BZ, 'rows': mark(back, BZ)}, 'left': {'at': LX, 'rows': mark(left, LX)}}, open(os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../shared/flat.json'), 'w'), separators=(',', ':'))
json.dump({'x': X0, 'z': Z0, 'c': C, 'rows': grid}, open(OUT, 'w'), separators=(',', ':'))
